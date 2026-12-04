// Load a demo scenario into the database named by DB_FILE.
//   npm run seed -- start|matching|locked [--force]
// Prints the database path before and the row counts after, so "nothing happened" is visible.
import { resolve } from 'node:path';
import { SqliteStore } from '../server/store-sqlite.js';
import { seed } from '../public/shared/seed.js';
import { hashPassword, verifyPassword } from '../server/auth.js';
import { config } from '../server/index.js';
const scenario = process.argv[2] || 'matching';
if (!['start', 'matching', 'locked'].includes(scenario)) { console.error('scenario must be start | matching | locked'); process.exit(2); }
const cfg = config();
console.log(`[seed] database: ${cfg.dbFile}`);
const store = new SqliteStore(cfg.dbFile);
const real = store.find('users', u => !u.is_demo);
if (real.length && !process.argv.includes('--force')) {
  console.error(`[seed] REFUSING: ${real.length} non-demo account(s) exist — this would wipe real data. Add --force if you are sure.`);
  process.exit(1);
}
const counts = seed(store, { hash: hashPassword, verify: verifyPassword }, scenario);
console.log(`[seed] scenario "${scenario}" loaded: ${JSON.stringify(counts)}`);
if (!counts.users) { console.error('[seed] no users after seeding — something is wrong'); process.exit(1); }
store.close();
