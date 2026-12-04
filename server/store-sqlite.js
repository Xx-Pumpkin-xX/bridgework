// SQLite store (node:sqlite, built into Node 22). Same interface as shared/store-memory.js.
// Every value goes through bound parameters — no string-built SQL with data in it.

import { DatabaseSync } from 'node:sqlite';
import { SCHEMA, APPEND_ONLY } from '../shared/schema.js';
import { makeId } from '../shared/store-memory.js';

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

export class SqliteStore {
  constructor(file, { log = console.log } = {}) {
    this.kind = 'sqlite';
    this.file = file;
    this.db = new DatabaseSync(file);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
    this.depth = 0;
    this.log = log;
    this.migrate();
  }

  /** Create missing tables, then add missing columns (check-then-ALTER). Prints every change. */
  migrate() {
    const changes = [];
    for (const [table, cols] of Object.entries(SCHEMA)) {
      const exists = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table);
      if (!exists) {
        const defs = Object.entries(cols).map(([c, t]) => `${q(c)} ${SQL_TYPE[t]}`).join(', ');
        this.db.exec(`CREATE TABLE ${q(table)} (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, ${defs})`);
        changes.push(`create table ${table}`);
        continue;
      }
      const have = new Set(this.db.prepare(`PRAGMA table_info(${q(table)})`).all().map(r => r.name));
      for (const [c, t] of Object.entries(cols)) {
        if (!have.has(c)) { this.db.exec(`ALTER TABLE ${q(table)} ADD COLUMN ${q(c)} ${SQL_TYPE[t]}`); changes.push(`add column ${table}.${c}`); }
      }
    }
    this.db.exec(`CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL)`);
    for (const s of INDEXES) this.db.exec(s);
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
    const get = this.db.prepare('SELECT value FROM counters WHERE id = ?');
    let n = (get.get(key) || {}).value || 0;
    let id;
    do { n += 1; id = makeId(table, n); } while (this.db.prepare(`SELECT 1 FROM ${q(table)} WHERE id = ?`).get(id));
    const now = this.now();
    this.db.prepare('INSERT INTO counters (id, created_at, updated_at, value) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at').run(key, now, now, n);
    return id;
  }
  insert(table, obj) {
    const now = this.now();
    const row = { ...this.toRow(table, obj), id: obj.id || this.nextId(table), created_at: obj.created_at || now, updated_at: now };
    const keys = Object.keys(row);
    this.db.prepare(`INSERT INTO ${q(table)} (${keys.map(q).join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`).run(...keys.map(k => row[k]));
    return this.get(table, row.id);
  }
  get(table, id) {
    this.cols(table);
    return this.fromRow(table, this.db.prepare(`SELECT * FROM ${q(table)} WHERE id = ?`).get(String(id)));
  }
  find(table, where = {}) {
    this.cols(table);
    if (typeof where === 'function') return this.db.prepare(`SELECT * FROM ${q(table)} ORDER BY rowid`).all().map(r => this.fromRow(table, r)).filter(where);
    const enc = this.toRow(table, where);
    const keys = Object.keys(where);
    for (const k of keys) if (!(k in enc) && k !== 'id') throw new Error(`Unknown column ${table}.${k}`);
    const clause = keys.length ? ' WHERE ' + keys.map(k => `${q(k)} IS ?`).join(' AND ') : '';
    const vals = keys.map(k => (k === 'id' ? where.id : enc[k]));
    return this.db.prepare(`SELECT * FROM ${q(table)}${clause} ORDER BY rowid`).all(...vals).map(r => this.fromRow(table, r));
  }
  update(table, id, patch) {
    if (APPEND_ONLY.has(table)) throw new Error(`${table} is append-only`);
    const enc = this.toRow(table, patch);
    const keys = Object.keys(enc);
    const now = this.now();
    this.db.prepare(`UPDATE ${q(table)} SET ${[...keys.map(k => `${q(k)} = ?`), 'updated_at = ?'].join(', ')} WHERE id = ?`).run(...keys.map(k => enc[k]), now, String(id));
    return this.get(table, id);
  }
  remove(table, id) {
    if (APPEND_ONLY.has(table)) throw new Error(`${table} is append-only`);
    this.cols(table);
    this.db.prepare(`DELETE FROM ${q(table)} WHERE id = ?`).run(String(id));
  }
  tx(fn) {
    const sp = `sp${this.depth}`;
    this.db.exec(this.depth === 0 ? 'BEGIN IMMEDIATE' : `SAVEPOINT ${sp}`);
    this.depth++;
    try {
      const r = fn();
      this.depth--;
      this.db.exec(this.depth === 0 ? 'COMMIT' : `RELEASE ${sp}`);
      return r;
    } catch (e) {
      this.depth--;
      this.db.exec(this.depth === 0 ? 'ROLLBACK' : `ROLLBACK TO ${sp}; RELEASE ${sp}`);
      throw e;
    }
  }
  /** Wipe every table (demo reset only — guarded by DEMO_MODE in the server). */
  reset() {
    for (const t of Object.keys(SCHEMA)) this.db.exec(`DELETE FROM ${q(t)}`);
    this.db.exec('DELETE FROM sessions');
  }

  // sessions (server only)
  createSession(id, userId, expiresAt) { this.db.prepare('INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(id, userId, this.now(), expiresAt); }
  getSession(id) { return this.db.prepare('SELECT * FROM sessions WHERE id = ? AND expires_at > ?').get(id, this.now()) || null; }
  deleteSession(id) { this.db.prepare('DELETE FROM sessions WHERE id = ?').run(id); }
  purgeSessions() { this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(this.now()); }
  close() { this.db.close(); }
}
