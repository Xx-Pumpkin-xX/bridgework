// HTTP layer shared by the Node server (server/index.js) and the Cloudflare Durable Object
// (worker/index.js): cross-site write check, JSON parsing, login rate limit, cookie session,
// dispatch into the route table. Runtime-neutral: no node:http, no Request/Response.

import { dispatch } from '../public/shared/service.js';
import { seed } from '../public/shared/seed.js';
import { hashPassword, verifyPassword, readCookie, setCookie, clearCookie, newToken, tokenHash } from './auth.js';

export const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
};

/**
 * Cross-site write protection: JSON content type (forces a CORS preflight we never answer),
 * Sec-Fetch-Site must be same-origin when the browser sends it, and Origin (when sent) must match.
 * @param headers object with get(name)
 * @param expectedOrigin e.g. "https://bridgework.example" — the site's own origin
 */
export function writeAllowed(headers, expectedOrigin) {
  const ct = String(headers.get('content-type') || '');
  if (!ct.toLowerCase().startsWith('application/json')) return { ok: false, why: 'content-type' };
  const site = headers.get('sec-fetch-site');
  if (site && !['same-origin', 'none'].includes(site)) return { ok: false, why: 'sec-fetch-site' };
  const origin = headers.get('origin');
  if (origin && origin !== expectedOrigin) return { ok: false, why: 'origin' };
  return { ok: true };
}

export const demoSeeder = store => scenario => seed(store, { hash: hashPassword, verify: verifyPassword }, scenario);

/** Load the demo scenario into an empty database when demo mode is on. */
export function seedIfEmpty(store, cfg, log) {
  if (store.find('users').length) return;
  if (cfg.demo) { const c = demoSeeder(store)('matching'); log(`[seed] empty database + DEMO_MODE=1 → loaded scenario "matching": ${JSON.stringify(c)}`); }
  else log('[setup] no accounts yet. Create a Project Lead (see docs/RUNBOOK.md).');
}

/**
 * Create the first real Project Lead from configuration (Cloudflare has no shell to run create-pl).
 * Runs at start-up; does nothing if the email already has an account. Password must be a secret.
 */
export function ensureBootstrapPl(store, { email, password, name }, log) {
  if (!email || !password) return;
  const e = String(email).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { log('[setup] PL_EMAIL is not a valid email — skipped'); return; }
  if (String(password).length < 12) { log('[setup] PL_PASSWORD shorter than 12 characters — skipped'); return; }
  if (store.find('users', { email: e }).length) return;
  store.insert('users', { email: e, role: 'pl', name: name || e, password_hash: hashPassword(password), is_demo: false, student_id: '', company_id: '' });
  log(`[setup] created Project Lead ${e} from PL_EMAIL/PL_PASSWORD`);
}

/**
 * Handle one /api/* request.
 * req = { method, url: URL, headers: {get}, readBody: () => Promise<string>, ip }
 * cfg = { demo, secureCookie, publicOrigin, sessionDays }
 * state = { loginAttempts: Map } — kept by the caller between requests
 * @returns {Promise<{status:number, body:object, headers:object}>}
 */
export async function handleApi(req, { store, cfg, build, state, log = () => {} }) {
  const json = (status, body, headers = {}) => ({ status, body, headers });
  const { method, url } = req;
  const pathname = url.pathname;
  if (pathname === '/healthz') return json(200, { ok: true, build, demo: cfg.demo });
  let body = {};
  if (method !== 'GET' && method !== 'HEAD') {
    const chk = writeAllowed(req.headers, cfg.publicOrigin || url.origin);
    if (!chk.ok) return json(403, { error: 'Yêu cầu bị chặn (cross-site)', why: chk.why });
    const raw = await req.readBody();
    if (raw.length > 3 * 1024 * 1024) return json(413, { error: 'Dữ liệu gửi lên quá lớn' });
    try { body = raw ? JSON.parse(raw) : {}; } catch { return json(400, { error: 'JSON không hợp lệ' }); }
  }
  if (pathname === '/api/auth/login' && method === 'POST') {
    const now = Date.now();
    const recent = (state.loginAttempts.get(req.ip) || []).filter(t => now - t < 10 * 60_000);
    if (recent.length >= 10) return json(429, { error: 'Thử đăng nhập quá nhiều lần. Đợi 10 phút.' });
    recent.push(now); state.loginAttempts.set(req.ip, recent);
  }
  const token = readCookie(req.headers.get('cookie'));
  let user = null, sessionId = null;
  if (token) {
    const s = store.getSession(tokenHash(token));
    if (s) { user = store.get('users', s.user_id); sessionId = s.id; }
  }
  const headers = {};
  const ctx = {
    store, user, body, query: Object.fromEntries(url.searchParams), demoEnabled: cfg.demo, build,
    seed: demoSeeder(store),
    auth: {
      hash: hashPassword, verify: verifyPassword,
      startSession(u) {
        const tok = newToken();
        store.createSession(tokenHash(tok), u.id, new Date(Date.now() + cfg.sessionDays * 86400_000).toISOString());
        headers['Set-Cookie'] = setCookie(tok, cfg.sessionDays * 86400, { secure: cfg.secureCookie });
      },
      endSession() {
        if (sessionId) store.deleteSession(sessionId);
        headers['Set-Cookie'] = clearCookie({ secure: cfg.secureCookie });
      },
    },
  };
  const out = dispatch(method, pathname, ctx);
  if (pathname === '/api/admin/demo/reset' && out.status === 200) headers['Set-Cookie'] = clearCookie({ secure: cfg.secureCookie });
  return json(out.status, out.body, headers);
}
