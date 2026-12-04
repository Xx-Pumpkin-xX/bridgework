// BridgeWork on Node (local or VPS): static files from public/ + the JSON API (server/api.js).
// No dependencies. Configuration: every variable is listed in .env.example.
// On Cloudflare the same API runs in worker/index.js instead.

import http from 'node:http';
import { readFileSync, existsSync, statSync, createReadStream, mkdirSync } from 'node:fs';
import { join, resolve, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SqliteStore } from './store-sqlite.js';
import { handleApi, seedIfEmpty, ensureBootstrapPl, SECURITY_HEADERS } from './api.js';
import { setScryptCost } from './auth.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');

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
    scryptN: Number(env.SCRYPT_N || 16384),
  };
}

function readBuild() {
  try { return JSON.parse(readFileSync(join(ROOT, 'build-info.json'), 'utf8')); } catch { return { commit: 'unknown', branch: 'unknown', built_at: null, dirty: null }; }
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

function send(res, status, body, headers = {}) {
  const data = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(data);
}

// Only public/ is ever served; dotfiles and Cloudflare's _headers are not.
function serveStatic(req, res, pathname) {
  let file;
  try { file = resolve(PUBLIC, '.' + decodeURIComponent(pathname)); } catch { return send(res, 400, 'Bad path'); }
  if (file !== PUBLIC && !file.startsWith(PUBLIC + sep)) return send(res, 404, 'Not found');
  if (/(^|[\\/])[._]/.test(file.slice(PUBLIC.length))) return send(res, 404, 'Not found');
  if (!existsSync(file) || statSync(file).isDirectory()) {
    if (extname(pathname)) return send(res, 404, 'Not found');
    file = join(PUBLIC, 'index.html');
  }
  res.writeHead(200, { ...SECURITY_HEADERS, 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': extname(file) === '.html' ? 'no-cache' : 'public, max-age=300' });
  createReadStream(file).pipe(res);
}

function readBody(req, limit = 3 * 1024 * 1024 + 1) {
  return new Promise((ok, fail) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { req.destroy(); ok('x'.repeat(limit)); } else chunks.push(c); });
    req.on('end', () => ok(Buffer.concat(chunks).toString('utf8')));
    req.on('error', fail);
  });
}

export function createServer(cfg = config(), { log = console.log } = {}) {
  setScryptCost(cfg.scryptN);
  mkdirSync(dirname(cfg.dbFile), { recursive: true });
  const store = new SqliteStore(cfg.dbFile, { log });
  const build = readBuild();
  seedIfEmpty(store, cfg, log);
  ensureBootstrapPl(store, { email: process.env.PL_EMAIL, password: process.env.PL_PASSWORD, name: process.env.PL_NAME }, log);
  const state = { loginAttempts: new Map() };

  const server = http.createServer(async (req, res) => {
    const t0 = Date.now();
    res.on('finish', () => log(`${req.method} ${req.url.split('?')[0]} ${res.statusCode} ${Date.now() - t0}ms`));
    try {
      const proto = cfg.trustProxy ? String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim() : (req.socket.encrypted ? 'https' : 'http');
      const url = new URL(req.url, `${proto}://${req.headers.host || 'localhost'}`);
      if (url.pathname !== '/healthz' && !url.pathname.startsWith('/api/')) {
        if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
        return serveStatic(req, res, url.pathname);
      }
      const ip = (cfg.trustProxy ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : '') || req.socket.remoteAddress || '?';
      const out = await handleApi(
        { method: req.method, url, ip, headers: { get: n => req.headers[n.toLowerCase()] }, readBody: () => readBody(req) },
        { store, cfg, build, state, log },
      );
      return send(res, out.status, out.body, out.headers);
    } catch (e) {
      log(`[error] ${req.method} ${req.url}: ${e && e.stack || e}`);
      if (!res.headersSent) send(res, 500, { error: 'Lỗi máy chủ' });
    }
  });
  const purge = setInterval(() => store.purgeSessions(), 3600_000); purge.unref();
  server.on('close', () => { clearInterval(purge); store.close(); });
  return { server, store, build };
}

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
