/**
 * Vizuly's whole backend: family accounts, sync and stories.
 *
 * Adults sign in with Google. Only an address listed in ALLOWED_EMAILS, or
 * invited by one of those, gets in. A first sign-in creates a family; an
 * invited adult joins the family that invited them, and everyone in a family
 * sees the same children, ratings, favourites, corrections and stories.
 *
 *   POST   /auth/google    { credential }        -> { token, email, name, family, admin }
 *   POST   /auth/signout
 *   GET    /family                               -> { admin, members, invites }
 *   POST   /family/invite  { email }             (admin)
 *   DELETE /family/member  { email }             (admin)
 *   DELETE /family/data                          (admin) removes the whole family
 *   GET    /sync?since=N                         -> { rev, records: [{ key, value }] }
 *   PUT    /sync           { changes }           -> { rev }
 *   POST   /voice-token    (no sign in)          -> { token, expiresIn }
 *   POST   /story          { ... }               -> { title, paragraphs, missing }
 *
 * Secrets: GOOGLE_CLIENT_ID, ALLOWED_EMAILS, GROQ_API_KEY, DEEPGRAM_API_KEY. With none set
 * nobody can sign in, which is the right way for this to fail.
 *
 * Nothing here is load-bearing. The app works from its own storage and a dead
 * Worker costs syncing and new stories, never the pictogram strip.
 */

import { googleKeys, verifyGoogleToken } from './google.js';
import { createStory, StoryError } from './story.js';

const SESSION_MS = 180 * 24 * 60 * 60 * 1000;
const MAX_BODY_BYTES = 1_000_000;
const MAX_CHANGES = 2000;
const MAX_VALUE_CHARS = 60_000;
const KEY = /^(child|rating|favorites|correction|story)\..{1,200}$/u;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

const list = (value) =>
  String(value ?? '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

const isAdmin = (env, email) => list(env.ALLOWED_EMAILS).includes(email);

async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function newToken() {
  return [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function readJson(request) {
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) throw new HttpError(413, 'too_large');
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {
    // Reported below.
  }
  throw new HttpError(400, 'not_json');
}

async function signIn(env, request) {
  if (!env.GOOGLE_CLIENT_ID) throw new HttpError(503, 'sign_in_not_configured');
  const { credential } = await readJson(request);
  const claims = await verifyGoogleToken(credential, {
    clientId: env.GOOGLE_CLIENT_ID,
    keys: await googleKeys(),
  });
  if (!claims) throw new HttpError(401, 'bad_credential');

  const db = env.DB;
  const email = claims.email.toLowerCase();
  const name = String(claims.name ?? '');
  const invite = await db.prepare('SELECT family_id FROM invites WHERE email = ?').bind(email).first();
  const user = await db.prepare('SELECT family_id FROM users WHERE sub = ?').bind(claims.sub).first();

  let family = invite?.family_id ?? user?.family_id;
  if (!family) {
    if (!isAdmin(env, email)) throw new HttpError(403, 'not_invited');
    family = crypto.randomUUID();
    await db.prepare('INSERT INTO families (id, created) VALUES (?, ?)').bind(family, Date.now()).run();
  }

  const token = newToken();
  const now = Date.now();
  await db.batch([
    db
      .prepare(
        `INSERT INTO users (sub, email, name, family_id) VALUES (?, ?, ?, ?)
         ON CONFLICT (sub) DO UPDATE SET email = excluded.email, name = excluded.name, family_id = excluded.family_id`,
      )
      .bind(claims.sub, email, name, family),
    db.prepare('DELETE FROM invites WHERE email = ?').bind(email),
    db.prepare('DELETE FROM sessions WHERE expires < ?').bind(now),
    db
      .prepare('INSERT INTO sessions (token_hash, sub, expires) VALUES (?, ?, ?)')
      .bind(await sha256(token), claims.sub, now + SESSION_MS),
  ]);

  return { token, email, name, family, admin: isAdmin(env, email) };
}

/** The signed-in adult behind the request, or a 401. */
async function session(env, request) {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) throw new HttpError(401, 'signed_out');
  const tokenHash = await sha256(token);
  const row = await env.DB.prepare(
    `SELECT users.sub AS sub, users.email AS email, users.family_id AS family
     FROM sessions JOIN users ON users.sub = sessions.sub
     WHERE sessions.token_hash = ? AND sessions.expires > ?`,
  )
    .bind(tokenHash, Date.now())
    .first();
  if (!row) throw new HttpError(401, 'signed_out');
  return { ...row, tokenHash, admin: isAdmin(env, row.email) };
}

function requireAdmin(user) {
  if (!user.admin) throw new HttpError(403, 'not_allowed');
}

async function readFamily(env, user) {
  const members = await env.DB.prepare('SELECT email, name FROM users WHERE family_id = ? ORDER BY email')
    .bind(user.family)
    .all();
  const invites = await env.DB.prepare('SELECT email FROM invites WHERE family_id = ? ORDER BY email')
    .bind(user.family)
    .all();
  return { admin: user.admin, members: members.results, invites: invites.results.map((r) => r.email) };
}

async function readEmail(request) {
  const email = String((await readJson(request)).email ?? '').trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 200) throw new HttpError(400, 'bad_email');
  return email;
}

async function invite(env, user, request) {
  requireAdmin(user);
  const email = await readEmail(request);
  await env.DB.prepare(
    'INSERT INTO invites (email, family_id) VALUES (?, ?) ON CONFLICT (email) DO UPDATE SET family_id = excluded.family_id',
  )
    .bind(email, user.family)
    .run();
}

async function removeMember(env, user, request) {
  requireAdmin(user);
  const email = await readEmail(request);
  if (email === user.email) throw new HttpError(400, 'cannot_remove_yourself');
  await env.DB.batch([
    env.DB.prepare('DELETE FROM invites WHERE email = ? AND family_id = ?').bind(email, user.family),
    env.DB.prepare('DELETE FROM sessions WHERE sub IN (SELECT sub FROM users WHERE email = ? AND family_id = ?)')
      .bind(email, user.family),
    env.DB.prepare('DELETE FROM users WHERE email = ? AND family_id = ?').bind(email, user.family),
  ]);
}

async function deleteFamily(env, user) {
  requireAdmin(user);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM records WHERE family_id = ?').bind(user.family),
    env.DB.prepare('DELETE FROM invites WHERE family_id = ?').bind(user.family),
    env.DB.prepare('DELETE FROM sessions WHERE sub IN (SELECT sub FROM users WHERE family_id = ?)').bind(user.family),
    env.DB.prepare('DELETE FROM users WHERE family_id = ?').bind(user.family),
    env.DB.prepare('DELETE FROM families WHERE id = ?').bind(user.family),
  ]);
}

/**
 * A short-lived Deepgram token, so the API key never leaves the Worker. It
 * allows speech only, not account management. Ten minutes, and the app only
 * needs it valid while it opens a connection.
 */
async function voiceToken(env) {
  if (!env.DEEPGRAM_API_KEY) throw new HttpError(503, 'voice_not_configured');
  const response = await fetch('https://api.deepgram.com/v1/auth/grant', {
    method: 'POST',
    headers: { authorization: `Token ${env.DEEPGRAM_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ ttl_seconds: 600 }),
  });
  if (!response.ok) {
    // 403 here means the key lacks the Member role. Visible in wrangler tail.
    console.error('voice token error', response.status, await response.text());
    throw new HttpError(502, 'voice_unavailable');
  }
  const { access_token: token, expires_in: expiresIn } = await response.json();
  return { token, expiresIn };
}

async function pull(env, user, url) {
  const since = Number(url.searchParams.get('since') ?? 0);
  if (!Number.isInteger(since) || since < 0) throw new HttpError(400, 'bad_since');
  const { results } = await env.DB.prepare(
    'SELECT key, value, rev FROM records WHERE family_id = ? AND rev > ? ORDER BY rev',
  )
    .bind(user.family, since)
    .all();
  return {
    // From the rows themselves, so a push landing mid-read is never skipped.
    rev: results.at(-1)?.rev ?? since,
    records: results.map(({ key, value }) => ({ key, value })),
  };
}

async function push(env, user, request) {
  const { changes } = await readJson(request);
  const valid =
    Array.isArray(changes) &&
    changes.length > 0 &&
    changes.length <= MAX_CHANGES &&
    changes.every(
      (c) =>
        typeof c?.key === 'string' &&
        KEY.test(c.key) &&
        (c.value === null || (typeof c.value === 'string' && c.value.length <= MAX_VALUE_CHARS)),
    );
  if (!valid) throw new HttpError(400, 'bad_changes');

  // Two statements however many records, run as one transaction.
  await env.DB.batch([
    env.DB.prepare('UPDATE families SET rev = rev + 1 WHERE id = ?').bind(user.family),
    env.DB.prepare(
      `INSERT INTO records (family_id, key, value, rev)
       SELECT ?, json_extract(j.value, '$.key'), json_extract(j.value, '$.value'),
              (SELECT rev FROM families WHERE id = ?)
       FROM json_each(?) AS j WHERE true
       ON CONFLICT (family_id, key) DO UPDATE SET value = excluded.value, rev = excluded.rev`,
    ).bind(user.family, user.family, JSON.stringify(changes)),
  ]);
  const row = await env.DB.prepare('SELECT rev FROM families WHERE id = ?').bind(user.family).first();
  return { rev: row.rev };
}

async function route(env, request, url, origin) {
  const at = `${request.method} ${url.pathname}`;
  if (at === 'POST /auth/google') return signIn(env, request);
  // The microphone and word recordings are for everyone, so no session here.
  if (at === 'POST /voice-token') {
    if (!origin) throw new HttpError(403, 'origin_not_allowed');
    return voiceToken(env);
  }

  const user = await session(env, request);
  switch (at) {
    case 'POST /auth/signout':
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(user.tokenHash).run();
      return { ok: true };
    case 'GET /family':
      return readFamily(env, user);
    case 'POST /family/invite':
      await invite(env, user, request);
      return readFamily(env, user);
    case 'DELETE /family/member':
      await removeMember(env, user, request);
      return readFamily(env, user);
    case 'DELETE /family/data':
      await deleteFamily(env, user);
      return { ok: true };
    case 'GET /sync':
      return pull(env, user, url);
    case 'PUT /sync':
      return push(env, user, request);
    case 'POST /story':
      if (!origin) throw new HttpError(403, 'origin_not_allowed');
      return createStory(env, user.family, await readJson(request));
    default:
      throw new HttpError(404, 'not_found');
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('origin');
    const allowed = list(env.ALLOWED_ORIGINS);
    const headers = { 'content-type': 'application/json', vary: 'origin' };
    const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });

    if (origin) {
      if (!allowed.includes(origin.toLowerCase())) return reply({ error: 'origin_not_allowed' }, 403);
      headers['access-control-allow-origin'] = origin;
      headers['access-control-allow-headers'] = 'content-type, authorization';
      headers['access-control-allow-methods'] = 'GET,PUT,POST,DELETE,OPTIONS';
      headers['access-control-max-age'] = '86400';
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });

    try {
      return reply(await route(env, request, new URL(request.url), origin));
    } catch (error) {
      if (error instanceof HttpError || error instanceof StoryError) {
        return reply({ error: error.code }, error.status);
      }
      console.error(error);
      return reply({ error: 'server_error' }, 500);
    }
  },
};
