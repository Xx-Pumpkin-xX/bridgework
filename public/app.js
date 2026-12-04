// BridgeWork SPA shell: hash router, header/footer, demo bar, event delegation.
import { init, api, MODE, ApiError } from './api.js';
import { html, raw, toast, readForm, showErrors } from './ui.js';
import * as pub from './views/public.js';
import * as portal from './views/portal.js';
import * as admin from './views/admin.js';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from './shared/seed.js';

export const state = { meta: null, user: null };
const actions = new Map();
const forms = new Map();
const changes = new Map();
/** Register a change handler for elements with data-change="name". */
export const onChange = (name, fn) => changes.set(name, fn);
/** Register a click handler for elements with data-act="name" (cleared on every render). */
export const on = (name, fn) => actions.set(name, fn);
/** Register a submit handler for <form data-form="name">. fn(data, form) — errors from the API are shown on the form. */
export const onSubmit = (name, fn) => forms.set(name, fn);
export const go = path => { if (location.hash === '#' + path) render(); else location.hash = path; };

const ROUTES = [
  ['/', pub.home], ['/tasks', pub.tasks], ['/tasks/:id', pub.taskDetail],
  ['/waitlist', pub.waitlist], ['/sme', pub.smeForm], ['/apply/:id', pub.apply], ['/proof', pub.proof],
  ['/login', pub.login], ['/signup', pub.signup],
  ['/me', portal.me],
  ['/admin', admin.dashboard], ['/admin/requests', admin.requests], ['/admin/requests/:id', admin.requestDetail],
  ['/admin/tasks', admin.tasks], ['/admin/tasks/:id', admin.taskDetail], ['/admin/students', admin.students],
  ['/admin/students/:id', admin.studentDetail], ['/admin/import', admin.importer], ['/admin/log', admin.log],
];

function match(path) {
  for (const [pattern, view] of ROUTES) {
    const keys = []; const re = new RegExp('^' + pattern.replace(/:([a-z]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
    const m = path.match(re);
    if (m) return { view, params: Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
  }
  return null;
}
function parseHash() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = h.split('?');
  return { path: path || '/', query: Object.fromEntries(new URLSearchParams(qs || '')) };
}

function navLinks(path) {
  const cur = p => (path === p || (p !== '/' && path.startsWith(p + '/')) ? raw('aria-current="page"') : '');
  const u = state.user;
  return html`
    <a href="#/" ${cur('/')}>Trang chủ</a>
    <a href="#/tasks" ${cur('/tasks')}>Hot Tasks</a>
    <a href="#/proof" ${cur('/proof')}>Sau khi ghép</a>
    ${u && u.role === 'pl' ? html`<a href="#/admin" ${path.startsWith('/admin') ? raw('aria-current="page"') : ''}>Khu PL</a>` : ''}
    ${u && u.role !== 'pl' ? html`<a href="#/me" ${cur('/me')}>${u.role === 'sme' ? 'Dự án của tôi' : 'Hồ sơ của tôi'}</a>` : ''}
    ${u ? html`<a href="#/" data-act="logout">Đăng xuất</a>` : html`<a href="#/login" ${cur('/login')}>Đăng nhập</a>`}
    <a class="cta" href="#/waitlist">Vào danh sách chờ</a>`;
}

function demoBar() {
  if (!state.meta || !state.meta.demoEnabled) return '';
  const u = state.user;
  return html`<div class="demo-bar"><div class="wrap">
    <strong>${MODE === 'demo' ? 'Bản preview' : 'Chế độ demo'}</strong>
    <span>${MODE === 'demo' ? 'Dữ liệu mẫu, chỉ lưu trong trình duyệt này.' : 'Dữ liệu mẫu.'} Xem với vai:</span>
    ${DEMO_ACCOUNTS.map(a => html`<button data-act="as" data-email="${a.email}" aria-pressed="${u && u.email === a.email ? 'true' : 'false'}">${a.label}</button>`)}
    <button data-act="as" data-email="" aria-pressed="${u ? 'false' : 'true'}">Khách</button>
  </div></div>`;
}

function shell(path, content) {
  return html`
  ${demoBar()}
  <header class="top"><div class="wrap">
    <a class="brand" href="#/"><img src="brand/logo-light.png" width="565" height="120" alt="BridgeWork"></a>
    <button class="menu-btn" data-act="menu" aria-expanded="false" aria-controls="mainnav">Menu</button>
    <nav class="main" id="mainnav">${navLinks(path)}</nav>
  </div></header>
  <main id="main" tabindex="-1">${content}</main>
  <footer class="site"><div class="wrap spread">
    <div><img src="brand/logo.png" width="565" height="120" alt="BridgeWork" style="height:26px;width:auto;display:block;margin-bottom:6px">Dự án thật 2–4 tuần cho sinh viên, từ SME/startup.<br>
      <span class="muted">Liên hệ & fanpage: <em>nhóm sẽ cung cấp</em>.</span></div>
    <div class="row"><a href="#/sme">Gửi nhu cầu dự án</a><a href="#/waitlist">Vào danh sách chờ</a></div>
  </div></footer>`;
}

const root = () => document.getElementById('app');
let renderSeq = 0;

export async function render() {
  const seq = ++renderSeq;
  actions.clear(); forms.clear(); changes.clear();
  const { path, query } = parseHash();
  const m = match(path);
  let content;
  try {
    if (!m) content = html`<div class="wrap" style="padding-top:40px"><div class="empty">Không có trang này. <a href="#/">Về trang chủ</a></div></div>`;
    else content = await m.view({ params: m.params, query, path });
  } catch (e) {
    if (e && e.silent) return;
    if (e instanceof ApiError && e.status === 401) { go(`/login?next=${encodeURIComponent(path)}`); return; }
    content = html`<div class="wrap" style="padding-top:40px"><div class="notice bad"><strong>${e instanceof ApiError && e.status === 404 ? 'Không tìm thấy' : 'Có lỗi'}</strong><br>${e.message}</div></div>`;
    if (!(e instanceof ApiError)) console.error(e);
  }
  if (seq !== renderSeq) return;
  root().innerHTML = String(shell(path, content));
  document.title = (document.querySelector('main h1')?.textContent?.trim() || 'BridgeWork') + ' · BridgeWork';
}

async function refreshUser() {
  try { state.user = (await api('GET', '/api/me')).user; } catch { state.user = null; }
}

// ---- delegation ---------------------------------------------------------------------
document.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const name = el.dataset.act;
  if (name === 'menu') { const n = document.getElementById('mainnav'); n.classList.toggle('open'); el.setAttribute('aria-expanded', n.classList.contains('open')); return; }
  if (name === 'logout') { ev.preventDefault(); await api('POST', '/api/auth/logout'); state.user = null; toast('Đã đăng xuất'); go('/'); return; }
  if (name === 'as') {
    ev.preventDefault();
    try {
      await api('POST', '/api/auth/logout');
      if (el.dataset.email) await api('POST', '/api/auth/login', { email: el.dataset.email, password: DEMO_PASSWORD });
      await refreshUser();
      const u = state.user;
      toast(u ? `Đang xem với vai ${u.name}` : 'Đang xem như khách');
      go(!u ? '/' : u.role === 'pl' ? '/admin' : '/me');
    } catch (e) { toast(e.message, true); }
    return;
  }
  const fn = actions.get(name);
  if (!fn) return;
  ev.preventDefault();
  el.disabled = true;
  try { await fn(el, ev); } catch (e) { toast(e.message || 'Có lỗi', true); if (!(e instanceof ApiError)) console.error(e); }
  finally { if (el.isConnected) el.disabled = false; }
});

document.addEventListener('submit', async ev => {
  const form = ev.target.closest('form[data-form]');
  if (!form) return;
  ev.preventDefault();
  const fn = forms.get(form.dataset.form);
  if (!fn) return;
  const btn = form.querySelector('[type=submit]');
  if (btn) btn.disabled = true;
  showErrors(form, {});
  try { await fn(readForm(form), form); }
  catch (e) {
    if (e instanceof ApiError && e.body.errors) { showErrors(form, e.body.errors); toast('Kiểm tra lại các mục được đánh dấu', true); }
    else { toast(e.message || 'Có lỗi', true); if (!(e instanceof ApiError)) console.error(e); }
  } finally { if (btn && btn.isConnected) btn.disabled = false; }
});

document.addEventListener('change', ev => {
  const el = ev.target.closest('[data-change]');
  const fn = el && changes.get(el.dataset.change);
  if (fn) fn(el, ev);
});

window.addEventListener('hashchange', () => { render().then(() => { const mn = document.getElementById('main'); if (mn) { mn.focus({ preventScroll: true }); window.scrollTo(0, 0); } }); });

export { refreshUser };

(async () => {
  try { state.meta = await init(); } catch (e) { state.meta = { demoEnabled: false }; }
  await refreshUser();
  await render();
})();
