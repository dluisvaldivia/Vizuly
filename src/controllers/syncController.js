/**
 * Family sync, against the Cloudflare Worker in worker/.
 *
 * What syncs is what an adult would hate to set up twice: child profiles,
 * ratings, favourites, pinned corrections and stories. NOT the word to
 * pictogram cache, which is derivable and whose whole job is to be local
 * (rule 3).
 *
 * Each of those is its own record, so two devices swiping different words never
 * overwrite each other. This device remembers a fingerprint of every record as
 * it was last agreed with the server; whatever differs from that is a local
 * change still to send, including a deletion, and including everything done
 * while offline.
 *
 * Every background call fails silently and nothing here is load-bearing. The
 * child's app works with no network and no sign in.
 */

import { getInitialChildren, setChildren } from './childrenController.js';
import { getInitialRatings, setRatings } from './ratingsController.js';
import { getInitialFavorites, setFavorites } from './favoritesController.js';
import { getInitialStories, setStories } from './storiesController.js';

const SESSION_KEY = 'vizuly.sync.session.v1';
const STATE_KEY = 'vizuly.sync.state.v1';
const CORRECTION_PREFIX = 'vizuly.correction.v1.';
/** Left behind by the old pairing-code sync. */
const RETIRED_KEYS = ['vizuly.sync.account.v1', 'vizuly.sync.at.v1'];
/** One request stays comfortably under the Worker's limits. */
const BATCH_RECORDS = 1000;
const BATCH_CHARS = 250_000;

const API = (import.meta.env?.VITE_SYNC_URL ?? '').replace(/\/$/, '');
export const GOOGLE_CLIENT_ID = import.meta.env?.VITE_GOOGLE_CLIENT_ID ?? '';

/** Without both settings there is no sync and no sync UI. */
export function syncAvailable() {
  return API !== '' && GOOGLE_CLIENT_ID !== '';
}

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable. Sync is off for this session, nothing else breaks.
  }
}

/** Who is signed in on this device, or null. */
export function getSession() {
  const session = read(SESSION_KEY);
  return session?.token ? session : null;
}

function readState() {
  const state = read(STATE_KEY);
  return state?.base ? state : { family: null, rev: 0, base: {} };
}

/** A short fingerprint of a record's value (cyrb53). */
export function fingerprint(text) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Everything that syncs, as { recordKey: string }. */
export function localRecords() {
  const records = {};
  for (const { id, name, age } of getInitialChildren().children) {
    records[`child.${id}`] = JSON.stringify({ name, age });
  }
  for (const [childId, scores] of Object.entries(getInitialRatings())) {
    for (const [word, score] of Object.entries(scores ?? {})) {
      records[`rating.${childId}.${word}`] = String(score);
    }
  }
  for (const [childId, list] of Object.entries(getInitialFavorites())) {
    if (list.length > 0) records[`favorites.${childId}`] = JSON.stringify(list);
  }
  for (const [childId, stories] of Object.entries(getInitialStories())) {
    for (const [id, story] of Object.entries(stories ?? {})) {
      records[`story.${childId}.${id}`] = JSON.stringify(story);
    }
  }
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key?.startsWith(CORRECTION_PREFIX)) {
        records[`correction.${key.slice(CORRECTION_PREFIX.length)}`] = localStorage.getItem(key);
      }
    }
  } catch {
    // Storage unavailable. Nothing to send.
  }
  return records;
}

/**
 * Decide what to do with records from the server. Pure.
 *
 * A record changed here since the last sync stays as it is here, and is sent
 * afterwards. One this device has never agreed on takes the account's copy,
 * which is how a first sign in merges: what is only here goes up, and where
 * both have it the account wins. Anything else takes the server's.
 */
export function mergeRemote(local, base, remote) {
  const apply = [];
  const next = { ...base };
  for (const { key, value } of remote) {
    const here = local[key] ?? null;
    const agreed = base[key];
    const hereMark = here === null ? undefined : fingerprint(here);

    if (here !== value) {
      const changedHere = agreed !== undefined && hereMark !== agreed;
      // Never delete something this device has not shared yet.
      const unsharedHere = agreed === undefined && value === null;
      if (!changedHere && !unsharedHere) apply.push({ key, value });
    }
    if (value === null) delete next[key];
    else next[key] = fingerprint(value);
  }
  return { apply, base: next };
}

/** Local changes the server does not have, deletions included. Pure. */
export function pendingChanges(local, base) {
  const changes = [];
  for (const [key, value] of Object.entries(local)) {
    if (base[key] !== fingerprint(value)) changes.push({ key, value });
  }
  for (const key of Object.keys(base)) {
    if (!(key in local)) changes.push({ key, value: null });
  }
  return changes;
}

/** Write server records into storage. Returns the kinds that changed. */
export function applyRecords(records) {
  const kinds = new Set();
  const profiles = getInitialChildren();
  let children = profiles.children;
  const ratings = getInitialRatings();
  const favorites = getInitialFavorites();
  const stories = getInitialStories();

  for (const { key, value } of records) {
    const dot = key.indexOf('.');
    const kind = key.slice(0, dot);
    const rest = key.slice(dot + 1);
    const split = rest.indexOf('.');
    const owner = split === -1 ? rest : rest.slice(0, split);
    const item = split === -1 ? '' : rest.slice(split + 1);
    try {
      if (kind === 'child') {
        const found = children.some((c) => c.id === rest);
        const child = value === null ? null : { ...JSON.parse(value), id: rest };
        if (!child) children = children.filter((c) => c.id !== rest);
        else if (found) children = children.map((c) => (c.id === rest ? child : c));
        else children = [...children, child];
      } else if (kind === 'rating') {
        ratings[owner] = { ...ratings[owner] };
        if (value === null) delete ratings[owner][item];
        else ratings[owner][item] = Number(value);
      } else if (kind === 'favorites') {
        if (value === null) delete favorites[rest];
        else favorites[rest] = JSON.parse(value);
      } else if (kind === 'story') {
        stories[owner] = { ...stories[owner] };
        if (value === null) delete stories[owner][item];
        else stories[owner][item] = JSON.parse(value);
      } else if (kind === 'correction') {
        if (value === null) localStorage.removeItem(`${CORRECTION_PREFIX}${rest}`);
        else localStorage.setItem(`${CORRECTION_PREFIX}${rest}`, value);
      } else {
        continue;
      }
      kinds.add(kind);
    } catch {
      // One unreadable record is skipped, never the rest.
    }
  }

  if (kinds.has('child')) setChildren({ active: profiles.active, children });
  if (kinds.has('rating')) setRatings(ratings);
  if (kinds.has('favorites')) setFavorites(favorites);
  if (kinds.has('story')) setStories(stories);
  return kinds;
}

/** One request to the Worker. Throws an Error whose message is its error code. */
async function call(method, path, body, options = {}) {
  const session = getSession();
  const headers = {};
  if (session) headers.authorization = `Bearer ${session.token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  let response;
  try {
    response = await fetch(`${API}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      ...options,
    });
  } catch {
    throw new Error('offline');
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    // An expired or withdrawn session. Everything saved here stays here.
    if (response.status === 401 && session) write(SESSION_KEY, null);
    throw new Error(result.error ?? 'server_error');
  }
  return result;
}

function batches(changes) {
  const all = [[]];
  let size = 0;
  for (const change of changes) {
    const length = change.key.length + (change.value?.length ?? 0);
    if (all.at(-1).length >= BATCH_RECORDS || (size + length > BATCH_CHARS && size > 0)) {
      all.push([]);
      size = 0;
    }
    all.at(-1).push(change);
    size += length;
  }
  return all.filter((batch) => batch.length > 0);
}

/** Mark these as agreed with the server. */
function agree(changes) {
  const state = readState();
  for (const { key, value } of changes) {
    if (value === null) delete state.base[key];
    else state.base[key] = fingerprint(value);
  }
  write(STATE_KEY, state);
}

async function send(options) {
  for (const changes of batches(pendingChanges(localRecords(), readState().base))) {
    // Browsers only let a closing page send a small body.
    const keepalive = options?.keepalive && JSON.stringify(changes).length < 20_000;
    await call('PUT', '/sync', { changes }, keepalive ? { keepalive } : {});
    agree(changes);
  }
}

async function receive() {
  const state = readState();
  const { rev, records } = await call('GET', `/sync?since=${state.rev}`);
  const { apply, base } = mergeRemote(localRecords(), state.base, records);
  const kinds = applyRecords(apply);
  write(STATE_KEY, { ...state, rev, base });
  return kinds;
}

let queue = Promise.resolve();

/**
 * Fetch, then send. Calls run one after another. Resolves to the kinds of data
 * that changed on this device, empty when nothing did or nothing worked.
 */
export function syncNow() {
  const run = async () => {
    if (!syncAvailable() || !getSession()) return new Set();
    const kinds = await receive();
    await send();
    return kinds;
  };
  queue = queue.then(run, run).catch(() => new Set());
  return queue;
}

/** Send only, for the moment the tab is hidden. */
export function flush() {
  if (!syncAvailable() || !getSession()) return Promise.resolve();
  return send({ keepalive: true }).catch(() => {});
}

/** Trade a Google credential for a session on this device. */
export async function signIn(credential) {
  const session = await call('POST', '/auth/google', { credential });
  write(SESSION_KEY, session);
  // Another family's history means nothing here.
  if (readState().family !== session.family) write(STATE_KEY, { family: session.family, rev: 0, base: {} });
  try {
    for (const key of RETIRED_KEYS) localStorage.removeItem(key);
  } catch {
    // Nothing to do.
  }
  return session;
}

/** Everything the account owns on this device, gone. Device settings and the word cache stay. */
function clearAccountData() {
  try {
    const doomed = ['vizuly.children.v1', 'vizuly.ratings.v1', 'vizuly.favorites.v1', 'vizuly.stories.v1', STATE_KEY];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key?.startsWith(CORRECTION_PREFIX)) doomed.push(key);
    }
    for (const key of doomed) localStorage.removeItem(key);
  } catch {
    // Storage unavailable. Nothing was saved to clear.
  }
}

/**
 * Sign out and wipe the account's data from this device. Signing in again
 * downloads it all back. If what is here cannot be sent first (offline), this
 * throws and changes nothing, so an unsynced change is never lost.
 */
export async function signOut() {
  await send();
  await call('POST', '/auth/signout').catch(() => {});
  write(SESSION_KEY, null);
  clearAccountData();
}

export const getFamily = () => call('GET', '/family');
export const inviteAdult = (email) => call('POST', '/family/invite', { email });
export const removeAdult = (email) => call('DELETE', '/family/member', { email });

/** Erase the family from the server. This device keeps its own copy. */
export async function deleteFamilyData() {
  await call('DELETE', '/family/data');
  write(SESSION_KEY, null);
  write(STATE_KEY, null);
}

export const requestStory = (request) => call('POST', '/story', request);

let voice = null;

/** The microphone needs only the Worker's address, not an account. */
export function voiceAvailable() {
  return API !== '';
}

/**
 * A short-lived Deepgram token for the microphone and word recordings, or ''
 * with no Worker configured. Shared between callers and reused until a minute
 * before it expires, so a strip of new words asks once.
 */
export async function voiceToken() {
  if (!voiceAvailable()) return '';
  if (!voice || Date.now() >= voice.until) {
    const next = { until: Infinity };
    next.value = call('POST', '/voice-token').then(
      ({ token, expiresIn }) => {
        next.until = Date.now() + (expiresIn - 60) * 1000;
        return token;
      },
      (error) => {
        next.until = 0;
        throw error;
      },
    );
    voice = next;
  }
  return voice.value;
}
