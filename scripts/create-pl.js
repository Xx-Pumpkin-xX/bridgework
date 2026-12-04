// Create a Project Lead account:  npm run create-pl -- email@domain "Tên PL"
// The password is read from the PL_PASSWORD environment variable (never from argv, which shells log).
import { SqliteStore } from '../server/store-sqlite.js';
import { hashPassword } from '../server/auth.js';
import { config } from '../server/index.js';
const [email, ...nameParts] = process.argv.slice(2);
const pw = process.env.PL_PASSWORD || '';
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { console.error('usage: PL_PASSWORD=... npm run create-pl -- <email> <name>'); process.exit(2); }
if (pw.length < 12) { console.error('PL_PASSWORD must be set and at least 12 characters'); process.exit(2); }
const cfg = config();
console.log(`[create-pl] database: ${cfg.dbFile}`);
const store = new SqliteStore(cfg.dbFile);
if (store.find('users', { email: email.toLowerCase() }).length) { console.error('[create-pl] that email already has an account'); process.exit(1); }
const u = store.insert('users', { email: email.toLowerCase(), role: 'pl', name: nameParts.join(' ') || email, password_hash: hashPassword(pw), is_demo: false, student_id: '', company_id: '' });
console.log(`[create-pl] created ${u.id} ${u.email}. PL accounts now: ${store.find('users', { role: 'pl' }).length}`);
store.close();
