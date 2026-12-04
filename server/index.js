// BridgeWork server: static files + JSON API on node:http. No dependencies.
// Configuration: every variable is listed in .env.example.

import http from 'node:http';
import { readFileSync, existsSync, statSync, createReadStream, mkdirSync } from 'node:fs';
import { join, resolve, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SqliteStore } from './store-sqlite.js';
import { dispatch } from '../shared/service.js';
import { seed } from '../shared/seed.js';
import { hashPassword, verifyPassword, readCookie, setCookie, clearCookie, newToken, tokenHash } from './auth.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function config(env = process.env) {
  return {
    port: Number(env.PORT || 3000),
    host: env.HOST || '0.0.0.0',
    dbFile: resolve(ROOT, env.DB_FILE || 'data/bridgework.db'),
    demo: env.DEMO_MODE === '1',
    secureCookie: env.COOKIE_SECURE === '1',
    publicOrigin: (env.PUBLIC_ORIGIN || '').replace(/\/$/, ''),
    sessionDays: Number(env.SESSION_DAYS || 7),
    trustProxy: env.TRUST_PROXY === '1',
  };
}

function readBuild() {
  const f = join(ROOT, 'build-info.json');
  try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return { commit: 'unknown', branch: 'unknown', built_at: null, dirty: null }; }
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.json': 'application/json', '.webp': 'image/webp' };
const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
};
// Only these two folders are ever served.
const STATIC_DIRS = { '/shared/': join(ROOT, 'shared'), '/': join(ROOT, 'public') };

function send(res, status, body, headers = {}) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(data);
}

function serveStatic(req, res, pathname) {
  let base = STATIC_DIRS['/'], rel = pathname;
  if (pathname.startsWith('/shared/')) { base = STATIC_DIRS['/shared/']; rel = pathname.slice('/shared'.length); }
  let file;
  try { file = resolve(base, '.' + decodeURIComponent(rel)); } catch { return send(res, 400, 'Bad path'); }
  if (file !== base && !file.startsWith(base + sep)) return send(res, 404, 'Not found');
  if (!existsSync(file) || statSync(file).isDirectory()) {
    if (extname(pathname)) return send(res, 404, 'Not found');
    file = join(STATIC_DIRS['/'], 'index.html'); // SPA fallback
  }
  res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': extname(file) === '.html' ? 'no-cache' : 'public, max-age=300' });
  createReadStream(file).pipe(res);
}

function readBody(req, limit = 3 * 1024 * 1024) {
  return new Promise((ok, fail) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { fail(Object.assign(new Error('Body too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => ok(Buffer.concat(chunks).toString('utf8')));
    req.on('error', fail);
  });
}

/** Cross-site write protection: JSON content type (forces a CORS preflight we never answer) + Origin match. */
export function writeAllowed(req, cfg) {
  const ct = String(req.headers['content-type'] || '');
  if (!ct.toLowerCase().startsWith('application/json')) return { ok: false, why: 'content-type' };
  const origin = req.headers.origin;
  const site = req.headers['sec-fetch-site'];
  if (site && !['same-origin', 'none'].includes(site)) return { ok: false, why: 'sec-fetch-site' };
  if (origin) {
    const proto = cfg.trustProxy ? String(req.headers['x-forwarded-proto'] || 'http').split(',')[0] : (req.socket.encrypted ? 'https' : 'http');
    const expected = cfg.publicOrigin || `${proto}://${req.headers.host}`;
    if (origin !== expected) return { ok: false, why: 'origin' };
  }
  return { ok: true };
}

export function createServer(cfg = config(), { log = console.log } = {}) {
  mkdirSync(dirname(cfg.dbFile), { recursive: true });
  const store = new SqliteStore(cfg.dbFile, { log });
  const build = readBuild();
  const doSeed = scenario => seed(store, { hash: hashPassword, verify: verifyPassword }, scenario);
  if (store.find('users').length === 0) {
    if (cfg.demo) { const c = doSeed('matching'); log(`[seed] empty database + DEMO_MODE=1 → loaded scenario "matching": ${JSON.stringify(c)}`); }
    else log('[setup] no accounts yet. Create a Project Lead: npm run create-pl -- <email> <name>');
  }
  const loginAttempts = new Map(); // ip -> [timestamps]
  const ipOf = req => (cfg.trustProxy ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : '') || req.socket.remoteAddress || '?';

  const server = http.createServer(async (req, res) => {
    const t0 = Date.now();
    res.on('finish', () => log(`${req.method} ${req.url.split('?')[0]} ${res.statusCode} ${Date.now() - t0}ms`));
    try {
      const url = new URL(req.url, 'http://x');
      const pathname = url.pathname;
      if (pathname === '/healthz') return send(res, 200, { ok: true, build, demo: cfg.demo });
      if (!pathname.startsWith('/api/')) {
        if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
        return serveStatic(req, res, pathname);
      }
      const method = req.method;
      let body = {};
      if (method !== 'GET') {
        const chk = writeAllowed(req, cfg);
        if (!chk.ok) return send(res, 403, { error: 'Yêu cầu bị chặn (cross-site)', why: chk.why });
        const raw = await readBody(req);
        try { body = raw ? JSON.parse(raw) : {}; } catch { return send(res, 400, { error: 'JSON không hợp lệ' }); }
      }
      if (pathname === '/api/auth/login' && method === 'POST') {
        const ip = ipOf(req); const now = Date.now();
        const recent = (loginAttempts.get(ip) || []).filter(t => now - t < 10 * 60_000);
        if (recent.length >= 10) return send(res, 429, { error: 'Thử đăng nhập quá nhiều lần. Đợi 10 phút.' });
        recent.push(now); loginAttempts.set(ip, recent);
      }
      // session
      const token = readCookie(req.headers.cookie);
      let user = null, sessionId = null;
      if (token) {
        const s = store.getSession(tokenHash(token));
        if (s) { user = store.get('users', s.user_id); sessionId = s.id; }
      }
      const headers = {};
      const ctx = {
        store, user, body, query: Object.fromEntries(url.searchParams), demoEnabled: cfg.demo, build,
        seed: scenario => { const c = doSeed(scenario); return c; },
        auth: {
          hash: hashPassword, verify: verifyPassword,
          startSession(u) {
            const tok = newToken();
            const exp = new Date(Date.now() + cfg.sessionDays * 86400_000).toISOString();
            store.createSession(tokenHash(tok), u.id, exp);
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
      return send(res, out.status, out.body, headers);
    } catch (e) {
      log(`[error] ${req.method} ${req.url}: ${e && e.stack || e}`);
      if (!res.headersSent) send(res, e.status || 500, { error: e.status === 413 ? 'Dữ liệu gửi lên quá lớn' : 'Lỗi máy chủ' });
    }
  });
  const purge = setInterval(() => store.purgeSessions(), 3600_000); purge.unref();
  server.on('close', () => { clearInterval(purge); store.close(); });
  return { server, store, build };
}

// Run directly
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.on('unhandledRejection', e => console.error('[unhandledRejection]', e));
  process.on('uncaughtException', e => console.error('[uncaughtException]', e));
  const cfg = config();
  const { server, build } = createServer(cfg);
  server.listen(cfg.port, cfg.host, () => {
    console.log(`[start] BridgeWork build ${build.commit}${build.dirty ? ' (dirty)' : ''} on ${build.branch}, built ${build.built_at}`);
    console.log(`[start] listening on http://${cfg.host}:${cfg.port} · db ${cfg.dbFile} · demo ${cfg.demo ? 'ON' : 'off'}`);
  });
}
