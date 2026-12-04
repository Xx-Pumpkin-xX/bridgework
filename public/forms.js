import { html, raw } from './ui.js';
import { DAYS, PARTS } from './shared/constants.js';

let uid = 0;
const id = n => `f-${n}-${++uid}`;

export function field(label, control, hint = '', { req = false } = {}) {
  return html`<div class="field"><span class="label">${label}${req ? html` <span aria-hidden="true">*</span>` : ''}${hint ? html` <span class="hint">— ${hint}</span>` : ''}</span>${control}</div>`;
}
export function input(name, label, { type = 'text', value = '', hint = '', req = false, attrs = '' } = {}) {
  const i = id(name);
  return html`<div class="field"><label for="${i}">${label}${req ? ' *' : ''}${hint ? html` <span class="hint">— ${hint}</span>` : ''}</label>
    <input id="${i}" name="${name}" type="${type}" value="${value ?? ''}" ${req ? raw('required') : ''} ${raw(attrs)}></div>`;
}
export function textarea(name, label, { value = '', hint = '', req = false, rows = 4 } = {}) {
  const i = id(name);
  return html`<div class="field"><label for="${i}">${label}${req ? ' *' : ''}${hint ? html` <span class="hint">— ${hint}</span>` : ''}</label>
    <textarea id="${i}" name="${name}" rows="${rows}" ${req ? raw('required') : ''}>${value ?? ''}</textarea></div>`;
}
export function select(name, label, options, { value = '', hint = '', req = false, placeholder = '— Chọn —' } = {}) {
  const i = id(name);
  return html`<div class="field"><label for="${i}">${label}${req ? ' *' : ''}${hint ? html` <span class="hint">— ${hint}</span>` : ''}</label>
    <select id="${i}" name="${name}" ${req ? raw('required') : ''}><option value="">${placeholder}</option>
    ${options.map(o => html`<option value="${o.id}" ${o.id === value ? raw('selected') : ''}>${o.label}</option>`)}</select></div>`;
}
export function checks(name, label, options, selected = [], { hint = '' } = {}) {
  return html`<fieldset class="field"><legend class="label">${label}${hint ? html` <span class="hint">— ${hint}</span>` : ''}</legend>
    <div class="checks">${options.map(o => html`<label><input type="checkbox" data-multi name="${name}" value="${o.id}" ${selected.includes(o.id) ? raw('checked') : ''}> ${o.label}</label>`)}</div></fieldset>`;
}
export function radios(name, label, options, value = '') {
  return html`<fieldset class="field"><legend class="label">${label}</legend>
    <div class="checks">${options.map(o => html`<label><input type="radio" name="${name}" value="${o.id}" ${o.id === value ? raw('checked') : ''}> ${o.label}</label>`)}</div></fieldset>`;
}
export function checkbox(name, label, checked = false) {
  return html`<label class="row" style="gap:8px;font-weight:500"><input type="checkbox" name="${name}" ${checked ? raw('checked') : ''} style="width:18px;height:18px;accent-color:var(--navy)"> ${label}</label>`;
}
export function slotGrid(name, label, selected = [], { hint = '' } = {}) {
  return html`<fieldset class="field"><legend class="label">${label}${hint ? html` <span class="hint">— ${hint}</span>` : ''}</legend>
    <div class="slotgrid" role="group">
      <span></span>${PARTS.map(p => html`<span class="h">${p.label}</span>`)}
      ${DAYS.map(d => html`<span class="h" style="text-align:left">${d.label}</span>${PARTS.map(p => {
        const v = `${d.id}-${p.id}`;
        return html`<label title="${d.label} ${p.label}"><input type="checkbox" data-multi name="${name}" value="${v}" ${selected.includes(v) ? raw('checked') : ''}><span class="sr">${d.label} ${p.label}</span></label>`;
      })}`)}
    </div></fieldset>`;
}
