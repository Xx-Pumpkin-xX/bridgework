// SQL store over a small driver, so the same code runs on node:sqlite (server/store-sqlite.js)
// and on SQLite inside a Cloudflare Durable Object (worker/index.js). Same interface as
// public/shared/store-memory.js. Every value goes through bound parameters.
//
// driver = { name, all(sql, params) -> rows, get(sql, params) -> row|undefined, run(sql, params),
//            exec(sql), transaction(fn) -> fn() result, rolled back if fn throws, init?() }

import { SCHEMA, APPEND_ONLY } from '../public/shared/schema.js';
import { makeId } from '../public/shared/store-memory.js';

const SQL_TYPE = { text: 'TEXT', int: 'INTEGER', bool: 'INTEGER', json: 'TEXT' };
const IDENT = /^[a-z_]+$/;
const q = name => { if (!IDENT.test(name)) throw new Error(`bad identifier ${name}`); return `"${name}"`; };

const INDEXES = [
  'CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users(email)',
  'CREATE INDEX IF NOT EXISTS students_email ON students(email)',
  'CREATE INDEX IF NOT EXISTS applications_role ON applications(role_id)',
  'CREATE INDEX IF NOT EXISTS applications_student ON applications(student_id)',
  'CREATE INDEX IF NOT EXISTS roles_task ON roles(task_id)',
  'CREATE INDEX IF NOT EXISTS team_members_team ON team_members(team_id)',
  'CREATE INDEX IF NOT EXISTS events_entity ON events(entity, entity_id)',
  'CREATE INDEX IF NOT EXISTS reviews_app ON reviews(application_id)',
];

export class SqlStore {
  constructor(driver, { log = console.log } = {}) {
    this.kind = 'sql';
    this.d = driver;
    this.file = driver.name;
    this.depth = 0;
    this.log = log;
    if (driver.init) driver.init();
    this.migrate();
  }

  /** Create missing tables, then add missing columns (check-then-ALTER). Prints every change. */
  migrate() {
    const changes = [];
    for (const [table, cols] of Object.entries(SCHEMA)) {
      const exists = this.d.get("SELECT name FROM sqlite_master WHERE type='table' AND name=?", [table]);
      if (!exists) {
        const defs = Object.entries(cols).map(([c, t]) => `${q(c)} ${SQL_TYPE[t]}`).join(', ');
        this.d.exec(`CREATE TABLE ${q(table)} (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, ${defs})`);
        changes.push(`create table ${table}`);
        continue;
      }
      const have = new Set(this.d.all(`PRAGMA table_info(${q(table)})`, []).map(r => r.name));
      for (const [c, t] of Object.entries(cols)) {
        if (!have.has(c)) { this.d.exec(`ALTER TABLE ${q(table)} ADD COLUMN ${q(c)} ${SQL_TYPE[t]}`); changes.push(`add column ${table}.${c}`); }
      }
    }
    this.d.exec(`CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL)`);
    for (const s of INDEXES) this.d.exec(s);
    if (changes.length) this.log(`[db] ${this.file}: ${changes.length} schema change(s): ${changes.join('; ')}`);
    else this.log(`[db] ${this.file}: schema up to date`);
    return changes;
  }

  now() { return this.clock || new Date().toISOString(); }
  cols(table) { const c = SCHEMA[table]; if (!c) throw new Error(`Unknown table ${table}`); return c; }

  toRow(table, obj) {
    const cols = this.cols(table); const out = {};
    for (const [c, t] of Object.entries(cols)) {
      if (!(c in obj)) continue;
      const v = obj[c];
      out[c] = v === undefined || v === null ? null : t === 'json' ? JSON.stringify(v) : t === 'bool' ? (v ? 1 : 0) : t === 'int' ? (Number.isFinite(Number(v)) ? Math.round(Number(v)) : null) : String(v);
    }
    return out;
  }
  fromRow(table, row) {
    if (!row) return null;
    const cols = this.cols(table); const out = { id: row.id, created_at: row.created_at, updated_at: row.updated_at };
    for (const [c, t] of Object.entries(cols)) {
      const v = row[c];
      out[c] = t === 'json' ? (v ? JSON.parse(v) : []) : t === 'bool' ? !!v : t === 'int' ? (v === null || v === undefined ? null : Number(v)) : (v ?? '');
    }
    return out;
  }

  nextId(table) {
    const key = `seq:${table}`;
    let n = (this.d.get('SELECT value FROM counters WHERE id = ?', [key]) || {}).value || 0;
    let id;
    do { n += 1; id = makeId(table, n); } while (this.d.get(`SELECT 1 AS x FROM ${q(table)} WHERE id = ?`, [id]));
    const now = this.now();
    this.d.run('INSERT INTO counters (id, created_at, updated_at, value) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at', [key, now, now, n]);
    return id;
  }
  insert(table, obj) {
    const now = this.now();
    const row = { ...this.toRow(table, obj), id: obj.id || this.nextId(table), created_at: obj.created_at || now, updated_at: now };
    const keys = Object.keys(row);
    this.d.run(`INSERT INTO ${q(table)} (${keys.map(q).join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, keys.map(k => row[k]));
    return this.get(table, row.id);
  }
  get(table, id) {
    this.cols(table);
    return this.fromRow(table, this.d.get(`SELECT * FROM ${q(table)} WHERE id = ?`, [String(id)]));
  }
  find(table, where = {}) {
    this.cols(table);
    if (typeof where === 'function') return this.d.all(`SELECT * FROM ${q(table)} ORDER BY rowid`, []).map(r => this.fromRow(table, r)).filter(where);
    const enc = this.toRow(table, where);
    const keys = Object.keys(where);
    for (const k of keys) if (!(k in enc) && k !== 'id') throw new Error(`Unknown column ${table}.${k}`);
    const clause = keys.length ? ' WHERE ' + keys.map(k => `${q(k)} IS ?`).join(' AND ') : '';
    const vals = keys.map(k => (k === 'id' ? where.id : enc[k]));
    return this.d.all(`SELECT * FROM ${q(table)}${clause} ORDER BY rowid`, vals).map(r => this.fromRow(table, r));
  }
  update(table, id, patch) {
    if (APPEND_ONLY.has(table)) throw new Error(`${table} is append-only`);
    const enc = this.toRow(table, patch);
    const keys = Object.keys(enc);
    const now = this.now();
    this.d.run(`UPDATE ${q(table)} SET ${[...keys.map(k => `${q(k)} = ?`), 'updated_at = ?'].join(', ')} WHERE id = ?`, [...keys.map(k => enc[k]), now, String(id)]);
    return this.get(table, id);
  }
  remove(table, id) {
    if (APPEND_ONLY.has(table)) throw new Error(`${table} is append-only`);
    this.cols(table);
    this.d.run(`DELETE FROM ${q(table)} WHERE id = ?`, [String(id)]);
  }
  /** Outermost call opens a transaction; nested calls join it (an error rolls back the whole outer one). */
  tx(fn) {
    if (this.depth > 0) return fn();
    this.depth++;
    try { return this.d.transaction(fn); } finally { this.depth--; }
  }
  /** Wipe every table (demo reset only — guarded by DEMO_MODE in the server). */
  reset() {
    for (const t of Object.keys(SCHEMA)) this.d.exec(`DELETE FROM ${q(t)}`);
    this.d.exec('DELETE FROM sessions');
  }

  // sessions (server only)
  createSession(id, userId, expiresAt) { this.d.run('INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)', [id, userId, this.now(), expiresAt]); }
  getSession(id) { return this.d.get('SELECT * FROM sessions WHERE id = ? AND expires_at > ?', [id, this.now()]) || null; }
  deleteSession(id) { this.d.run('DELETE FROM sessions WHERE id = ?', [id]); }
  purgeSessions() { this.d.run('DELETE FROM sessions WHERE expires_at <= ?', [this.now()]); }
  close() { if (this.d.close) this.d.close(); }
}
