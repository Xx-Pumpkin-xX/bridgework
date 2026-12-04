// In-memory store with the same interface as server/store-sqlite.js.
// Used by the browser preview (persisted to localStorage) and by unit tests.

import { SCHEMA, APPEND_ONLY, ID_PREFIX, ID_PAD } from './schema.js';

export function makeId(table, n) {
  const pad = ID_PAD[table] || 3;
  return `${ID_PREFIX[table] || table.toUpperCase() + '-'}${String(n).padStart(pad, '0')}`;
}

export class MemoryStore {
  constructor(snapshot) {
    this.kind = 'memory';
    this.data = {};
    for (const t of Object.keys(SCHEMA)) this.data[t] = [];
    if (snapshot) for (const t of Object.keys(snapshot)) if (this.data[t]) this.data[t] = snapshot[t].map(r => ({ ...r }));
    this.clock = null; // tests may pin time
  }
  now() { return this.clock || new Date().toISOString(); }
  snapshot() { return JSON.parse(JSON.stringify(this.data)); }
  check(t) { if (!this.data[t]) throw new Error(`Unknown table ${t}`); }
  nextId(table) {
    const key = `seq:${table}`;
    let c = this.data.counters.find(r => r.id === key);
    if (!c) { c = { id: key, value: 0 }; this.data.counters.push(c); }
    let id;
    do { c.value += 1; id = makeId(table, c.value); } while (this.data[table].some(r => r.id === id));
    return id;
  }
  insert(table, obj) {
    this.check(table);
    const now = this.now();
    const row = { ...obj, id: obj.id || this.nextId(table), created_at: obj.created_at || now, updated_at: now };
    if (this.data[table].some(r => r.id === row.id)) throw new Error(`Duplicate id ${row.id}`);
    this.data[table].push(row);
    return { ...row };
  }
  get(table, id) { this.check(table); const r = this.data[table].find(x => x.id === id); return r ? { ...r } : null; }
  find(table, where = {}) {
    this.check(table);
    const pred = typeof where === 'function' ? where : r => Object.entries(where).every(([k, v]) => r[k] === v);
    return this.data[table].filter(pred).map(r => ({ ...r }));
  }
  update(table, id, patch) {
    this.check(table);
    if (APPEND_ONLY.has(table)) throw new Error(`${table} is append-only`);
    const r = this.data[table].find(x => x.id === id);
    if (!r) return null;
    Object.assign(r, patch, { id: r.id, created_at: r.created_at, updated_at: this.now() });
    return { ...r };
  }
  remove(table, id) {
    this.check(table);
    if (APPEND_ONLY.has(table)) throw new Error(`${table} is append-only`);
    const i = this.data[table].findIndex(x => x.id === id);
    if (i >= 0) this.data[table].splice(i, 1);
  }
  tx(fn) {
    const before = this.snapshot();
    try { return fn(); } catch (e) { this.data = before; throw e; }
  }
  reset() { for (const t of Object.keys(this.data)) this.data[t] = []; }
}
