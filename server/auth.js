// Password hashing (scrypt) and cookie sessions. The session token is random; only
// its SHA-256 is stored, so a copied database does not hand out live sessions.

import { Buffer } from 'node:buffer';
import { scryptSync, randomBytes, timingSafeEqual, createHash } from 'node:crypto';

// Cost is stored in the hash (scrypt$N$salt$hash), so it can be lowered for a CPU-limited host
// (Cloudflare Workers Free) without breaking hashes made at another cost.
let COST_N = 16384;
export function setScryptCost(n) { if ([4096, 8192, 16384, 32768].includes(Number(n))) COST_N = Number(n); return COST_N; }
const opts = N => ({ N, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });

export function hashPassword(pw) {
  const salt = randomBytes(16);
  const h = scryptSync(String(pw), salt, 32, opts(COST_N));
  return `scrypt$${COST_N}$${salt.toString('base64url')}$${h.toString('base64url')}`;
}
export function verifyPassword(pw, stored) {
  if (typeof pw !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts[0] !== 'scrypt') return false;
  const [N, salt, hash] = parts.length === 4 ? [Number(parts[1]), parts[2], parts[3]] : [16384, parts[1], parts[2]];
  if (!salt || !hash || ![4096, 8192, 16384, 32768].includes(N)) return false;
  const want = Buffer.from(hash, 'base64url');
  const got = scryptSync(pw, Buffer.from(salt, 'base64url'), want.length, opts(N));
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
