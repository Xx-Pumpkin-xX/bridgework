// node:sqlite driver for SqlStore (local / VPS hosting).
import { DatabaseSync } from 'node:sqlite';
import { SqlStore } from './sql-store.js';

export function nodeDriver(file) {
  const db = new DatabaseSync(file);
  return {
    name: file,
    db,
    init() { db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;'); },
    all: (sql, p = []) => db.prepare(sql).all(...p),
    get: (sql, p = []) => db.prepare(sql).get(...p),
    run: (sql, p = []) => { db.prepare(sql).run(...p); },
    exec: sql => db.exec(sql),
    transaction(fn) {
      db.exec('BEGIN IMMEDIATE');
      try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    close: () => db.close(),
  };
}

export class SqliteStore extends SqlStore {
  constructor(file, opts) { super(nodeDriver(file), opts); this.db = this.d.db; }
}
