// Stamp commit/branch/build time into build-info.json (read by the server, shown at /healthz).
// Refuses to continue if a secret-looking file is tracked; warns loudly on uncommitted changes.
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const sh = c => { try { return execSync(c, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
// Cloudflare Workers Builds exposes the commit and branch as env vars; prefer git when present.
const commit = sh('git rev-parse --short HEAD') || (process.env.WORKERS_CI_COMMIT_SHA || '').slice(0, 7) || 'unknown';
const branch = sh('git rev-parse --abbrev-ref HEAD') || process.env.WORKERS_CI_BRANCH || 'unknown';
const dirty = sh('git status --porcelain') !== '';
const tracked = sh('git ls-files').split('\n');
const secret = tracked.filter(f => /(^|\/)\.env($|\.)(?!example)|\.pem$|\.key$|id_rsa|\.db$|\.sqlite$/.test(f));
if (secret.length) { console.error(`[build] REFUSING: secret/data file tracked in git: ${secret.join(', ')}`); process.exit(1); }
if (dirty) console.warn('[build] WARNING: uncommitted changes — this build does not match any commit.');
const info = { commit, branch, dirty, built_at: new Date().toISOString() };
writeFileSync(new URL('../build-info.json', import.meta.url), JSON.stringify(info, null, 2));
console.log(`[build] ${JSON.stringify(info)}`);
