// API client. Two modes, same route table (shared/service.js):
//   server — fetch() to the Node server (cookie session)
//   demo   — no server reachable (static preview): the same handlers run in the browser
//            on a MemoryStore saved in localStorage. Data never leaves this browser.

import { MemoryStore } from './shared/store-memory.js';
import { dispatch } from './shared/service.js';
import { seed } from './shared/seed.js';

export let MODE = 'server';
export class ApiError extends Error { constructor(status, body) { super(body && body.error || `HTTP ${status}`); this.status = status; this.body = body || {}; } }

const KEY = 'bridgework-demo-v1';
let demo = null; // { store, userId }

function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.data) return s; } catch { /* storage unavailable */ }
  return null;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ data: demo.store.snapshot(), userId: demo.userId })); } catch { /* storage full or blocked: keep in memory */ }
}
// Demo-only password check. Clearly not security: everything lives in this browser anyway.
const demoAuth = { hash: p => 'demo$' + p, verify: (p, h) => h === 'demo$' + p };

function demoSeed(scenario) {
  const counts = seed(demo.store, demoAuth, scenario);
  demo.userId = null; save();
  return counts;
}

export async function init() {
  const forced = new URLSearchParams(location.search).get('demo') === '1' || document.querySelector('meta[name=bw-mode][content=demo]') !== null;
  if (!forced) {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 2500);
      const r = await fetch('/api/meta', { signal: ctl.signal, headers: { Accept: 'application/json' } });
      clearTimeout(t);
      if (r.ok && (r.headers.get('content-type') || '').includes('json')) { MODE = 'server'; return r.json(); }
    } catch { /* no server */ }
  }
  MODE = 'demo';
  const saved = load();
  demo = { store: new MemoryStore(saved ? saved.data : null), userId: saved ? saved.userId : null };
  if (!saved) demoSeed('matching');
  return { demoEnabled: true, build: { commit: 'preview' }, today: demo.store.now().slice(0, 10) };
}

export async function api(method, path, body) {
  if (MODE === 'server') {
    const r = await fetch(path, {
      method, credentials: 'same-origin',
      headers: method === 'GET' ? { Accept: 'application/json' } : { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body || {}),
    });
    let data = null; try { data = await r.json(); } catch { data = { error: 'Phản hồi không hợp lệ' }; }
    if (!r.ok) throw new ApiError(r.status, data);
    return data;
  }
  const url = new URL(path, 'http://demo');
  const user = demo.userId ? demo.store.get('users', demo.userId) : null;
  const ctx = {
    store: demo.store, user, body: JSON.parse(JSON.stringify(body || {})), query: Object.fromEntries(url.searchParams), demoEnabled: true,
    build: { commit: 'preview' },
    seed: demoSeed,
    auth: { ...demoAuth, startSession: u => { demo.userId = u.id; }, endSession: () => { demo.userId = null; } },
  };
  const out = dispatch(method, url.pathname, ctx);
  if (method !== 'GET') save();
  if (out.status !== 200) throw new ApiError(out.status, out.body);
  return JSON.parse(JSON.stringify(out.body));
}
