// BridgeWork on Cloudflare: static assets from public/ (Workers Static Assets) + the JSON API
// running inside one SQLite-backed Durable Object. The DO's SQL API is synchronous, so the
// same SqlStore and route table as the Node server run unchanged (see server/api.js).

import { DurableObject } from 'cloudflare:workers';
import { SqlStore } from '../server/sql-store.js';
import { handleApi, seedIfEmpty, ensureBootstrapPl, SECURITY_HEADERS } from '../server/api.js';
import { setScryptCost } from '../server/auth.js';
import build from '../build-info.json';

const cfgFrom = env => ({
  demo: env.DEMO_MODE === '1',
  secureCookie: env.COOKIE_SECURE !== '0',
  publicOrigin: (env.PUBLIC_ORIGIN || '').replace(/\/$/, ''),
  sessionDays: Number(env.SESSION_DAYS || 7),
  scryptN: Number(env.SCRYPT_N || 8192),
});

function doDriver(storage) {
  const sql = storage.sql;
  return {
    name: 'durable-object:main',
    all: (q, p = []) => sql.exec(q, ...p).toArray(),
    get: (q, p = []) => sql.exec(q, ...p).toArray()[0],
    run: (q, p = []) => { sql.exec(q, ...p); },
    exec: q => { sql.exec(q); },
    transaction: fn => storage.transactionSync(fn),
  };
}

export class BridgeworkDB extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.cfg = cfgFrom(env);
    setScryptCost(this.cfg.scryptN);
    this.state = { loginAttempts: new Map() };
    this.log = l => console.log(l);
    ctx.blockConcurrencyWhile(async () => {
      this.store = new SqlStore(doDriver(ctx.storage), { log: this.log });
      seedIfEmpty(this.store, this.cfg, this.log);
      ensureBootstrapPl(this.store, { email: env.PL_EMAIL, password: env.PL_PASSWORD, name: env.PL_NAME }, this.log);
    });
  }

  async fetch(request) {
    try {
      const url = new URL(request.url);
      const out = await handleApi({
        method: request.method, url, headers: request.headers,
        ip: request.headers.get('cf-connecting-ip') || '?',
        readBody: () => request.text(),
      }, { store: this.store, cfg: this.cfg, build, state: this.state, log: this.log });
      if (url.pathname.startsWith('/api/admin/') && request.method !== 'GET') this.store.purgeSessions();
      return new Response(JSON.stringify(out.body), {
        status: out.status,
        headers: { ...SECURITY_HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...out.headers },
      });
    } catch (e) {
      console.error('[error]', request.method, request.url, e && e.stack || e);
      return new Response(JSON.stringify({ error: 'Lỗi máy chủ' }), { status: 500, headers: { ...SECURITY_HEADERS, 'Content-Type': 'application/json; charset=utf-8' } });
    }
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/healthz' || pathname.startsWith('/api/')) {
      // One database for the whole site: a single named Durable Object. Changing DB_NAME
      // points the site at a new, empty database; the old one is kept, not deleted.
      return env.DB.get(env.DB.idFromName(env.DB_NAME || 'main')).fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
