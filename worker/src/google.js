/**
 * Checking a Google ID token, with WebCrypto and nothing else.
 *
 * The browser gets the token from Google and sends it here. It is only believed
 * after the signature matches one of Google's published keys, it was issued for
 * THIS app, it has not expired and the address is verified.
 */

const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

let cache = { keys: [], expires: 0 };

export async function googleKeys(now = Date.now()) {
  if (now < cache.expires) return cache.keys;
  const response = await fetch(CERTS_URL);
  if (!response.ok) throw new Error('google_keys_unavailable');
  const { keys } = await response.json();
  cache = { keys, expires: now + 60 * 60 * 1000 };
  return keys;
}

function bytes(base64url) {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

function json(part) {
  return JSON.parse(new TextDecoder().decode(bytes(part)));
}

/** The token's claims, or null for anything that does not fully check out. */
export async function verifyGoogleToken(token, { clientId, keys, now = Date.now() }) {
  try {
    const [head, body, signature, extra] = String(token).split('.');
    if (!clientId || !signature || extra !== undefined) return null;

    const header = json(head);
    if (header.alg !== 'RS256') return null;
    const jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) return null;

    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const signed = new TextEncoder().encode(`${head}.${body}`);
    if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(signature), signed))) return null;

    const claims = json(body);
    const valid =
      ISSUERS.includes(claims.iss) &&
      claims.aud === clientId &&
      claims.exp * 1000 > now &&
      typeof claims.sub === 'string' &&
      typeof claims.email === 'string' &&
      (claims.email_verified === true || claims.email_verified === 'true');
    return valid ? claims : null;
  } catch {
    return null;
  }
}
