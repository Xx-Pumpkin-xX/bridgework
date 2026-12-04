// Password hashing (scrypt) and cookie sessions. The session token is random; only
// its SHA-256 is stored, so a copied database does not hand out live sessions.

import { scryptSync, randomBytes, timingSafeEqual, createHash } from 'node:crypto';

export function hashPassword(pw) {
  const salt = randomBytes(16);
  const h = scryptSync(String(pw), salt, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64url')}$${h.toString('base64url')}`;
}
export function verifyPassword(pw, stored) {
  if (typeof pw !== 'string' || typeof stored !== 'string') return false;
  const [kind, salt, hash] = stored.split('$');
  if (kind !== 'scrypt' || !salt || !hash) return false;
  const want = Buffer.from(hash, 'base64url');
  const got = scryptSync(pw, Buffer.from(salt, 'base64url'), want.length, { N: 16384, r: 8, p: 1 });
  return got.length === want.length && timingSafeEqual(got, want);
}

export const COOKIE = 'bw_sid';
export const tokenHash = t => createHash('sha256').update(String(t)).digest('hex');

/** One function builds the attribute string for both set and clear — they must match exactly. */
export function cookieAttrs({ secure }) {
  return `Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}
export function setCookie(token, maxAgeSec, opts) { return `${COOKIE}=${token}; ${cookieAttrs(opts)}; Max-Age=${maxAgeSec}`; }
export function clearCookie(opts) { return `${COOKIE}=; ${cookieAttrs(opts)}; Max-Age=0`; }

export function readCookie(header) {
  if (typeof header !== 'string') return null;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return v.join('=') || null;
  }
  return null;
}
export const newToken = () => randomBytes(32).toString('base64url');
