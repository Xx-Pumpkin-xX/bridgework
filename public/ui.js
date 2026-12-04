// Tiny rendering helpers. Every interpolated value is HTML-escaped unless wrapped in raw().

class Raw { constructor(s) { this.s = String(s); } toString() { return this.s; } }
export const raw = s => new Raw(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const val = v => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(val).join('') : v === false || v === null || v === undefined ? '' : esc(v);
export function html(strings, ...vals) {
  let out = strings[0];
  vals.forEach((v, i) => { out += val(v) + strings[i + 1]; });
  return raw(out);
}

export function toast(msg, bad = false) {
  let box = document.getElementById('toast');
  if (!box) { box = document.createElement('div'); box.id = 'toast'; box.setAttribute('role', 'status'); document.body.append(box); }
  const t = document.createElement('div'); t.className = 't' + (bad ? ' bad' : ''); t.textContent = msg;
  box.append(t); setTimeout(() => t.remove(), bad ? 6000 : 3500);
}

/** Read a form: checkboxes with data-multi → arrays; single checkboxes → booleans. */
export function readForm(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'checkbox') {
      if (el.dataset.multi !== undefined) { (out[el.name] = out[el.name] || []); if (el.checked) out[el.name].push(el.value); }
      else out[el.name] = el.checked;
    } else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; else if (!(el.name in out)) out[el.name] = ''; }
    else out[el.name] = el.value;
  }
  return out;
}

export function showErrors(form, errors = {}) {
  form.querySelectorAll('.err').forEach(e => e.remove());
  form.querySelectorAll('.has-err').forEach(e => e.classList.remove('has-err'));
  let first = null;
  for (const [k, msg] of Object.entries(errors)) {
    const el = form.querySelector(`[name="${k}"]`);
    const field = el ? (el.closest('.field') || el.closest('fieldset') || el.parentElement) : form;
    field.classList.add('has-err');
    const p = document.createElement('div'); p.className = 'err'; p.textContent = msg;
    field.append(p);
    first = first || field;
  }
  if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

export const tone = { ok: 'ok', warn: 'warn', bad: 'bad', info: 'info', muted: 'muted' };
export const chip = (text, t = '') => html`<span class="chip ${t}">${text}</span>`;
export const sample = flag => flag ? html` <span class="chip sample" title="Dữ liệu mẫu, chưa phải thông tin thật">Mẫu</span>` : '';

export function fmtDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Only http(s) links are rendered as links; anything else (javascript:, data:) becomes '#'. */
export const safeUrl = u => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '#');

/** In-page confirm (window.confirm is blocked in sandboxed frames such as the preview). Resolves true/false. */
export function ask(message, okLabel = 'Đồng ý') {
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal card" role="alertdialog" aria-modal="true" aria-labelledby="ask-msg"><p id="ask-msg"></p><div class="row" style="justify-content:flex-end"><button class="btn secondary" data-k="no">Hủy</button><button class="btn" data-k="yes"></button></div></div>`;
    wrap.querySelector('#ask-msg').textContent = message;
    wrap.querySelector('[data-k=yes]').textContent = okLabel;
    const done = v => { wrap.remove(); document.removeEventListener('keydown', key); resolve(v); };
    const key = e => { if (e.key === 'Escape') done(false); };
    wrap.addEventListener('click', e => { const k = e.target.closest('[data-k]'); if (k) { e.stopPropagation(); done(k.dataset.k === 'yes'); } else if (e.target === wrap) done(false); });
    document.addEventListener('keydown', key);
    document.body.append(wrap);
    wrap.querySelector('[data-k=yes]').focus();
  });
}
