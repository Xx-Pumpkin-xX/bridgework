// HTTP-level tests against a real server on a temporary SQLite file.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createServer, config } from '../server/index.js';
import { SqliteStore } from '../server/store-sqlite.js';
import { ensureBootstrapPl } from '../server/api.js';
import { verifyPassword } from '../server/auth.js';

let srv, base, dir;
const logs = [];
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bw-'));
  const cfg = { ...config({}), dbFile: join(dir, 'test.db'), demo: true, port: 0 };
  ({ server: srv } = createServer(cfg, { log: l => logs.push(l) }));
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${srv.address().port}`;
});
after(() => { srv.close(); rmSync(dir, { recursive: true, force: true }); });

const post = (path, body, headers = {}) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
async function login(email = 'pl@bridgework.demo') {
  const r = await post('/api/auth/login', { email, password: 'demo1234' });
  assert.equal(r.status, 200);
  return r.headers.get('set-cookie').split(';')[0];
}

test('empty DB in demo mode was seeded, and the seed announced itself', () => {
  assert.ok(logs.some(l => l.startsWith('[seed]') && l.includes('"users":4')), logs.join('\n'));
});

test('cross-site write is blocked; same-origin write with the same cookie passes (control)', async () => {
  const cookie = await login();
  const evil = await post('/api/admin/tasks/BW-T001/close', {}, { Cookie: cookie, Origin: 'https://evil.example' });
  assert.equal(evil.status, 403);
  const site = await post('/api/admin/tasks/BW-T001/close', {}, { Cookie: cookie, 'Sec-Fetch-Site': 'cross-site' });
  assert.equal(site.status, 403);
  const form = await fetch(base + '/api/admin/tasks/BW-T001/close', { method: 'POST', headers: { 'Content-Type': 'text/plain', Cookie: cookie }, body: '{}' });
  assert.equal(form.status, 403, 'simple (no-preflight) content type must be refused');
  // control: a legitimate request with matching Origin still works
  const ok = await post('/api/admin/requests/REQ-004/status', { status: 'can-lam-ro', note: 'hỏi lại' }, { Cookie: cookie, Origin: base });
  assert.equal(ok.status, 200);
});

test('logout clears the cookie with identical attributes and the session is dead after reload', async () => {
  const cookie = await login();
  const me1 = await (await fetch(base + '/api/me', { headers: { Cookie: cookie } })).json();
  assert.equal(me1.user.role, 'pl');
  const out = await post('/api/auth/logout', {}, { Cookie: cookie });
  const cleared = out.headers.get('set-cookie');
  assert.match(cleared, /bw_sid=;/); assert.match(cleared, /Max-Age=0/);
  const attrs = s => s.split(';').slice(1).map(x => x.trim()).filter(x => !x.startsWith('Max-Age')).sort().join(';');
  const loginRes = await post('/api/auth/login', { email: 'pl@bridgework.demo', password: 'demo1234' });
  assert.equal(attrs(cleared), attrs(loginRes.headers.get('set-cookie')), 'set and clear attributes must match');
  const me2 = await (await fetch(base + '/api/me', { headers: { Cookie: cookie } })).json();
  assert.equal(me2.user, null, 'old cookie must not work after logout');
});

test('a boolean password does not crash the server', async () => {
  const r = await post('/api/auth/login', { email: true, password: true });
  assert.equal(r.status, 401);
  const h = await fetch(base + '/healthz');
  assert.equal(h.status, 200, 'server still alive');
});

test('malformed JSON → 400, not 500', async () => {
  const r = await fetch(base + '/api/waitlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{nope' });
  assert.equal(r.status, 400);
});

test('static serving cannot escape public/ or expose _headers', async () => {
  for (const p of ['/_headers', '/../package.json', '/%2e%2e/package.json', '/shared/../server/auth.js', '/..%2fdata/test.db']) {
    const r = await fetch(base + p);
    const text = await r.text();
    assert.ok(!text.includes('Content-Security') && !text.includes('"scripts"') && !text.includes('scryptSync') && !text.includes('SQLite format'), `leaked ${p}`);
  }
  const ok = await fetch(base + '/shared/constants.js');
  assert.equal(ok.status, 200, 'control: shared modules are served');
});

test('search input with SQL-looking text is harmless', async () => {
  const cookie = await login();
  const r = await fetch(base + "/api/admin/students?q=" + encodeURIComponent("' OR 1=1; DROP TABLE students; --"), { headers: { Cookie: cookie } });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), []);
  const all = await (await fetch(base + '/api/admin/students', { headers: { Cookie: cookie } })).json();
  assert.ok(all.length >= 10, 'students table still there');
});

test('security headers present', async () => {
  const r = await fetch(base + '/');
  assert.match(r.headers.get('content-security-policy'), /script-src 'self'/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
});

test('migration adds a column missing from an existing database, and says so', () => {
  const f = join(dir, 'old.db');
  const db = new DatabaseSync(f);
  db.exec('CREATE TABLE students (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, full_name TEXT, email TEXT)');
  db.close();
  const out = [];
  const s = new SqliteStore(f, { log: l => out.push(l) });
  const cols = s.db.prepare('PRAGMA table_info(students)').all().map(r => r.name);
  assert.ok(cols.includes('hours_confirmed') && cols.includes('checkin_slots'));
  assert.ok(out.some(l => l.includes('add column students.hours_confirmed')), out.join('\n'));
  s.close();
  const again = []; const s2 = new SqliteStore(f, { log: l => again.push(l) });
  assert.ok(again[0].includes('schema up to date')); s2.close();
});

test('SQLite store round-trips json/bool/int and rolls back a failed transaction', () => {
  const s = new SqliteStore(join(dir, 'rt.db'), { log: () => {} });
  const row = s.insert('students', { full_name: 'A', email: 'a@x.vn', skills: ['data'], hours_confirmed: true, hours_per_week: 7 });
  assert.deepEqual(s.get('students', row.id).skills, ['data']);
  assert.equal(s.get('students', row.id).hours_confirmed, true);
  assert.throws(() => s.tx(() => { s.insert('students', { full_name: 'B', email: 'b@x.vn' }); throw new Error('boom'); }), /boom/);
  assert.equal(s.find('students', { email: 'b@x.vn' }).length, 0);
  assert.throws(() => s.update('events', 'x', {}), /append-only/);
  s.close();
});

test('bootstrap PL is created once from config, and refused with a short password (control)', () => {
  const s = new SqliteStore(join(dir, 'boot.db'), { log: () => {} });
  const out = [];
  ensureBootstrapPl(s, { email: 'Hai@BridgeWork.vn', password: 'short' }, l => out.push(l));
  assert.equal(s.find('users').length, 0); assert.match(out[0], /shorter than 12/);
  ensureBootstrapPl(s, { email: 'Hai@BridgeWork.vn', password: 'a-long-secret-123' }, l => out.push(l));
  ensureBootstrapPl(s, { email: 'hai@bridgework.vn', password: 'a-long-secret-123' }, l => out.push(l));
  const users = s.find('users');
  assert.equal(users.length, 1); assert.equal(users[0].role, 'pl'); assert.equal(users[0].email, 'hai@bridgework.vn');
  assert.ok(verifyPassword('a-long-secret-123', users[0].password_hash));
  s.close();
});
