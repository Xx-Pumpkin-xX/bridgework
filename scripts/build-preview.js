// Build a static preview (no server): public/ (shared/ lives inside it) into dist/preview/, minus Cloudflare's _headers.
// With no /api/meta to answer, the app switches to demo mode and runs shared/service.js in the browser.
import { cpSync, rmSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
const out = new URL('../dist/preview/', import.meta.url);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(new URL('../public/', import.meta.url), out, { recursive: true, filter: src => !src.endsWith('_headers') });
// Mark the copy as a preview so it skips probing for a server.
const idx = new URL('index.html', out);
writeFileSync(idx, readFileSync(idx, 'utf8').replace('<meta charset="utf-8">', '<meta charset="utf-8">\n  <meta name="bw-mode" content="demo">'));
const count = d => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(new URL(e.name + '/', d)) : 1), 0);
console.log(`[preview] ${out.pathname}: ${count(out)} files`);
