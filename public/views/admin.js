// Project Lead workspace (#/admin/*).
import { api, MODE } from '../api.js';
import { html, raw, chip, sample, toast, fmtDateTime, safeUrl, ask } from '../ui.js';
import { on, onSubmit, onChange, render, go, state } from '../app.js';
import { input, textarea, select, checks, slotGrid, checkbox, radios } from '../forms.js';
import {
  AREAS, MODES, YEARS, SLOT_IDS, areaLabel, slotLabel, modeLabel, REQUEST_STATUS, TASK_PHASE, APP_STATUS, REVIEW_RESULT,
  REVIEW_CRITERIA, TEAM_STATUS, INVITE_STATUS, DURATIONS,
} from '../shared/constants.js';
import { fmtDate } from '../shared/matching.js';

function guard() { if (!state.user || state.user.role !== 'pl') { location.hash = '/login?next=' + encodeURIComponent(location.hash.slice(1)); throw Object.assign(new Error('Cần đăng nhập PL'), { silent: true }); } }

function layout(active, content, counts = {}) {
  const item = (href, label, key, n) => html`<a href="#${href}" ${active === key ? raw('aria-current="page"') : ''}>${label}${n ? html`<span class="n">${n}</span>` : ''}</a>`;
  return html`<div class="wrap admin">
    <nav class="side" aria-label="Khu PL">
      ${item('/admin', 'Việc cần xử lý', 'dash')}
      ${item('/admin/requests', 'Yêu cầu SME', 'req', counts.req)}
      ${item('/admin/tasks', 'Task & đội', 'task')}
      ${item('/admin/students', 'Hồ sơ sinh viên', 'stu')}
      ${item('/admin/import', 'Nhập CSV', 'imp')}
      ${item('/admin/log', 'Nhật ký', 'log')}
    </nav>
    <div class="stack" style="min-width:0">${content}</div></div>`;
}
const reqTone = s => ({ 'moi': 'navy', 'can-lam-ro': 'warn', 'brief-xac-nhan': 'ok' }[s]);
const phaseTone = p => ({ 'du-nguoi': 'ok', 'thieu-vai': 'bad', 'dang-ghep': 'warn', 'dang-mo': 'navy', 'nhap': 'muted', 'cho-sme': 'info' }[p] || '');
const appTone = s => ({ 'de-xuat': 'ok', 'can-trao-doi': 'warn', 'chua-phu-hop': 'bad', 'trung': 'muted', 'rut': 'muted', 'dang-review': 'info', 'da-nhan': 'navy' }[s] || '');
const levelChip = l => ({ 'khop': chip('Khớp', 'ok'), 'can-xac-nhan': chip('Cần xác nhận', 'warn'), 'vuong': chip('Vướng', 'bad') }[l]);

// ---- dashboard ------------------------------------------------------------------------
export async function dashboard() {
  guard();
  const d = await api('GET', '/api/admin/dashboard');
  const draft = d.tasks.filter(t => t.status === 'nhap');
  const waitSme = d.tasks.filter(t => t.status === 'cho-sme' && !t.sme_confirmed_at);
  const readyOpen = d.tasks.filter(t => t.status === 'cho-sme' && t.sme_confirmed_at);
  const gaps = d.tasks.filter(t => t.status === 'dang-mo' && (!t.team || t.issues.length));
  const pendingTeams = d.tasks.filter(t => t.pending.length);
  on('open-task', async el => { await api('POST', `/api/admin/tasks/${el.dataset.id}/open`); toast(`Đã mở tuyển ${el.dataset.id}`); render(); });
  on('reset', async el => {
    const r = await api('POST', '/api/admin/demo/reset', { scenario: el.dataset.scenario });
    toast(`Đã nạp dữ liệu demo "${r.scenario}" — đăng nhập lại`);
    state.user = null;
    try { await api('POST', '/api/auth/login', { email: 'pl@bridgework.demo', password: 'demo1234' }); state.user = (await api('GET', '/api/me')).user; } catch { /* server mode: cookie cleared, log in again */ }
    go(state.user ? '/admin' : '/login');
  });
  const box = (title, items, empty, fn) => html`<div class="card flat stack"><div class="spread"><h3 style="margin:0">${title}</h3>${chip(items.length, items.length ? 'navy' : 'muted')}</div>
    ${items.length ? html`<ul class="todo">${items.map(fn)}</ul>` : html`<p class="small muted" style="margin:0">${empty}</p>`}</div>`;

  return layout('dash', html`
    <div class="spread"><h1 style="margin:0">Việc cần xử lý</h1><span class="small muted">Xin chào ${state.user.name}</span></div>
    <div class="kpi">
      <div class="card"><b>${d.counts.requests}</b>yêu cầu SME</div><div class="card"><b>${d.counts.tasks}</b>task</div>
      <div class="card"><b>${d.counts.students}</b>hồ sơ sinh viên</div><div class="card"><b>${d.counts.applications}</b>đơn ứng tuyển</div>
    </div>
    ${state.meta && state.meta.demoEnabled ? demoGuide() : ''}
    <div class="grid g2">
      ${box('Yêu cầu SME mới / cần làm rõ', d.requests, 'Không có yêu cầu chờ.', r => html`<li><a href="#/admin/requests/${r.id}">${r.id}</a> · ${r.company} · ${chip(REQUEST_STATUS[r.status], reqTone(r.status))}${r.has_task ? '' : html` <span class="small muted">chưa có brief</span>`}${(r.flags || []).map(f => html` ${chip(f, 'warn')}`)}</li>`)}
      ${box('Brief còn thiếu', draft, 'Không có brief nháp.', t => html`<li><a href="#/admin/tasks/${t.id}">${t.id}</a> — ${t.missing.length ? html`thiếu: <span class="small">${t.missing.slice(0, 4).join(', ')}${t.missing.length > 4 ? '…' : ''}</span>` : html`${chip('đủ — gửi SME được', 'ok')}`}</li>`)}
      ${box('Chờ SME xác nhận brief', waitSme, 'Không có brief đang chờ SME.', t => html`<li><a href="#/admin/tasks/${t.id}">${t.id}</a> ${t.title}</li>`)}
      ${box('SME đã xác nhận — mở tuyển', readyOpen, 'Không có task chờ mở.', t => html`<li><a href="#/admin/tasks/${t.id}">${t.id}</a> <button class="btn sm" data-act="open-task" data-id="${t.id}">Mở tuyển</button></li>`)}
      ${box('Vai trò chưa có người', gaps, 'Mọi task đang mở đều đủ vai.', t => html`<li><a href="#/admin/tasks/${t.id}?tab=team">${t.id}</a> — ${t.team ? t.issues.join(' · ') : 'chưa đề xuất đội'}</li>`)}
      ${box('Đơn cần review', d.toReview, 'Không có đơn chờ review.', a => html`<li><a href="#/admin/tasks/${a.task_id}?tab=apps">${a.id}</a> · ${a.student} — ${a.role}${a.duplicate_of ? html` ${chip('trùng ' + a.duplicate_of, 'warn')}` : ''}</li>`)}
      ${box('Đang chờ xác nhận', pendingTeams, 'Không có đội chờ xác nhận.', t => html`<li><a href="#/admin/tasks/${t.id}?tab=team">${t.id}</a> — chờ: ${t.pending.join(', ')}</li>`)}
      ${box('Lời mời chưa phản hồi', d.invites, 'Không có lời mời treo.', i => html`<li>${i.student} — ${i.role} <span class="small muted">(${fmtDate(i.created_at)})</span></li>`)}
      ${box('Hồ sơ thiếu thông tin (hàng chờ xác nhận)', d.incomplete, 'Mọi hồ sơ đủ thông tin để ghép.', s => html`<li><a href="#/admin/students/${s.id}">${s.full_name}</a> — <span class="small">${s.missing.join(', ')}</span></li>`)}
    </div>
    ${state.meta && state.meta.demoEnabled ? html`<div class="card paper stack"><h3>Nạp lại dữ liệu demo</h3>
      <p class="small">Xóa toàn bộ dữ liệu hiện tại và nạp một kịch bản. Chỉ có ở chế độ demo.</p>
      <div class="row"><button class="btn sm secondary" data-act="reset" data-scenario="start">Từ đầu: SME vừa gửi yêu cầu</button>
      <button class="btn sm secondary" data-act="reset" data-scenario="matching">Giữa luồng: thiếu vai Research</button>
      <button class="btn sm secondary" data-act="reset" data-scenario="locked">Cuối: đội đã chốt</button></div></div>` : ''}
  `, { req: d.requests.length });
}

function demoGuide() {
  return html`<details class="card paper" open><summary>Đi qua ca demo F&B (BW-T001)</summary>
    <ol class="small" style="margin:10px 0 0;padding-left:20px">
      <li><strong>Từ đầu</strong> (nạp kịch bản "Từ đầu" bên dưới): mở <a href="#/admin/requests/REQ-001">REQ-001</a> → "Tạo brief" → điền brief, thêm 2 vai Market Researcher + Content Strategist → "Gửi SME xác nhận".</li>
      <li>Bấm vai <strong>SME (F&B)</strong> ở thanh vàng → xác nhận brief. Quay lại vai <strong>Project Lead</strong> → "Mở tuyển".</li>
      <li><strong>Giữa luồng</strong> (kịch bản mặc định): <a href="#/admin/tasks/BW-T001?tab=team">tab Đội của BW-T001</a> báo <em>Thiếu vai Market Researcher</em> dù đã có 2 người Content.</li>
      <li><a href="#/admin/tasks/BW-T001?tab=match">Tìm người</a> cho vai Market Researcher: thấy lý do Khớp lịch / Cần xác nhận giờ / Vướng hoặc Trùng buổi check-in → mời Trần Minh Anh.</li>
      <li>Bấm vai <strong>Sinh viên — Research</strong> → mở lời mời → ứng tuyển. Về vai PL → tab Đơn → review "Phù hợp" → thêm vào đội → "Gửi xác nhận".</li>
      <li>Sinh viên Research và Thu Hà xác nhận; SME đồng ý → đội chuyển <span class="stamp done">Đã chốt</span>.</li>
    </ol></details>`;
}

// ---- requests -------------------------------------------------------------------------
export async function requests() {
  guard();
  const list = await api('GET', '/api/admin/requests');
  return layout('req', html`<h1>Yêu cầu SME</h1>
    ${list.length ? html`<div class="tbl-wrap"><table><thead><tr><th>Mã</th><th>Doanh nghiệp</th><th>Mảng</th><th>Trạng thái</th><th>Brief</th><th>Nhận</th></tr></thead><tbody>
    ${list.map(r => html`<tr><td><a class="mono" href="#/admin/requests/${r.id}">${r.id}</a></td><td>${r.company?.name}${(r.flags || []).map(f => html`<br>${chip(f, 'warn')}`)}</td><td>${areaLabel(r.area)}</td>
      <td>${chip(REQUEST_STATUS[r.status], reqTone(r.status))}</td><td>${r.tasks.length ? r.tasks.map(t => html`<a class="mono" href="#/admin/tasks/${t.id}">${t.id}</a> `) : html`<span class="muted">—</span>`}</td><td class="small">${fmtDate(r.created_at)}<br><span class="muted">${r.source}</span></td></tr>`)}
    </tbody></table></div>` : html`<div class="empty">Chưa có yêu cầu nào.</div>`}`);
}

export async function requestDetail({ params }) {
  guard();
  const d = await api('GET', `/api/admin/requests/${encodeURIComponent(params.id)}`);
  const r = d.request;
  on('make-task', async () => { const t = await api('POST', `/api/admin/requests/${r.id}/task`); toast(`Đã tạo brief nháp ${t.id}`); go(`/admin/tasks/${t.id}`); });
  onSubmit('req-status', async data => { await api('POST', `/api/admin/requests/${r.id}/status`, data); toast('Đã cập nhật trạng thái'); render(); });
  const dur = (DURATIONS.find(x => x.id === r.duration) || {}).label;
  return layout('req', html`<a href="#/admin/requests">← Yêu cầu SME</a>
    <div class="spread"><h1 style="margin:0">${d.company?.name}${sample(r.is_sample)}</h1><span>${chip(REQUEST_STATUS[r.status], reqTone(r.status))} <span class="mono">${r.id}</span></span></div>
    ${(r.flags || []).length ? html`<div class="row">${r.flags.map(f => chip(f, 'warn'))}</div>` : ''}
    <div class="grid g2">
      <div class="card stack"><h2>Nhu cầu</h2><dl class="kv">
        <dt>Mảng</dt><dd>${areaLabel(r.area)}</dd><dt>Mô tả</dt><dd class="pre">${r.description}</dd>
        <dt>Muốn nhận</dt><dd class="pre">${r.desired_output}</dd><dt>Dữ liệu có</dt><dd class="pre">${r.available_inputs || '—'}</dd>
        <dt>Hạn chót cứng</dt><dd>${r.hard_deadline || 'Không'}</dd><dt>Làm tại chỗ</dt><dd>${r.onsite_required ? 'Có' : 'Không'}</dd>
        <dt>Bắt đầu</dt><dd>${fmtDate(r.start_date)}</dd><dt>Thời lượng</dt><dd>${dur || '—'}</dd>
        <dt>Ngân sách SME</dt><dd>${r.budget_range || '—'} <span class="small muted">(nội bộ)</span></dd><dt>Tuyển sau dự án</dt><dd>${{ co: 'Có', khong: 'Không', 'chua-ro': 'Chưa rõ' }[r.hiring_after]}</dd>
      </dl></div>
      <div class="stack">
        <div class="card flat stack"><h3>Đầu mối</h3><dl class="kv small"><dt>Người liên hệ</dt><dd>${d.company?.contact_name}</dd><dt>Email</dt><dd>${d.company?.contact_email}</dd><dt>Điện thoại</dt><dd>${d.company?.contact_phone || '—'}</dd></dl></div>
        <div class="card flat stack"><h3>Brief</h3>
          ${d.tasks.length ? d.tasks.map(t => html`<div><a class="mono" href="#/admin/tasks/${t.id}">${t.id}</a> ${t.title}</div>`) : html`<p class="small">Chưa có brief.</p>`}
          <div><button class="btn" data-act="make-task">${d.tasks.length ? 'Tạo thêm một task' : 'Tạo brief từ yêu cầu này'}</button></div>
          <p class="small muted">Brief nháp được điền sẵn đầu ra, dữ liệu, ngày bắt đầu, thời lượng và ngân sách từ yêu cầu.</p></div>
        <form class="card flat stack" data-form="req-status">
          <h3>Trạng thái</h3>
          ${select('status', 'Đặt trạng thái', [{ id: 'moi', label: 'Mới nhận' }, { id: 'can-lam-ro', label: 'Cần làm rõ' }], { value: r.status === 'brief-xac-nhan' ? '' : r.status })}
          ${textarea('note', 'Ghi chú cần làm rõ', { value: r.clarify_note, rows: 2 })}
          <p class="small muted">"Brief đã xác nhận" được đặt tự động khi SME xác nhận brief.</p>
          <div><button class="btn secondary sm" type="submit">Lưu</button></div></form>
      </div></div>
    ${timeline(d.events)}`);
}

function timeline(events) {
  if (!events || !events.length) return '';
  return html`<div class="card flat"><h3>Nhật ký</h3><ul class="timeline">${[...events].reverse().map(e => html`<li><span class="small muted">${fmtDateTime(e.created_at)} · ${e.actor}</span><br>${e.action}${e.detail ? ` — ${e.detail}` : ''}</li>`)}</ul></div>`;
}

// ---- tasks ----------------------------------------------------------------------------
export async function tasks() {
  guard();
  const list = await api('GET', '/api/admin/tasks');
  return layout('task', html`<h1>Task & đội</h1>
    ${list.length ? html`<div class="tbl-wrap"><table><thead><tr><th>Mã</th><th>Task</th><th>Trạng thái</th><th>Vai</th><th>Vấn đề</th></tr></thead><tbody>
    ${list.map(t => html`<tr><td><a class="mono" href="#/admin/tasks/${t.id}">${t.id}</a></td><td>${t.title}${sample(t.is_sample)}</td><td>${chip(TASK_PHASE[t.phase], phaseTone(t.phase))}</td><td>${t.roles.map(r => html`<div class="small">${r.name}</div>`)}</td>
      <td class="small">${t.status === 'nhap' ? (t.missing.length ? `Brief thiếu ${t.missing.length} mục` : 'Sẵn sàng gửi SME') : t.issues.join(' · ')}</td></tr>`)}
    </tbody></table></div>` : html`<div class="empty">Chưa có task. Tạo brief từ một <a href="#/admin/requests">yêu cầu SME</a>.</div>`}`);
}

function flow(task, phase) {
  const steps = [['nhap', 'Nháp'], ['cho-sme', 'SME xác nhận brief'], ['dang-mo', 'Đang mở'], ['dang-ghep', 'Đang ghép'], ['end', phase === 'thieu-vai' ? 'Còn thiếu vai' : 'Đủ người']];
  const order = { nhap: 0, 'cho-sme': 1, 'dang-mo': 2, 'dang-ghep': 3, 'thieu-vai': 4, 'du-nguoi': 4, dong: 4 };
  const cur = order[phase] ?? 0;
  return html`<div class="flow" aria-label="Tiến trình task">${steps.map(([k, l], i) => html`${i ? html`<i>→</i>` : ''}<span class="${i < cur ? 'done' : i === cur ? 'on' : ''}">${l}</span>`)}</div>`;
}

export async function taskDetail({ params, query }) {
  guard();
  const d = await api('GET', `/api/admin/tasks/${encodeURIComponent(params.id)}`);
  const t = d.task;
  const tab = ['brief', 'match', 'apps', 'team', 'log'].includes(query.tab) ? query.tab : (t.status === 'dang-mo' ? 'team' : 'brief');
  const tabUrl = k => `/admin/tasks/${t.id}?tab=${k}`;
  on('tab', el => go(tabUrl(el.dataset.tab)));
  const pending = d.applications.filter(a => ['da-nhan', 'dang-review'].includes(a.status)).length;
  let body;
  if (tab === 'brief') body = briefTab(d);
  else if (tab === 'match') body = await matchTab(d, query);
  else if (tab === 'apps') body = appsTab(d);
  else if (tab === 'team') body = teamTab(d);
  else body = timeline(d.events) || html`<div class="empty">Chưa có nhật ký.</div>`;
  return layout('task', html`<a href="#/admin/tasks">← Task & đội</a>
    <div class="spread"><h1 style="margin:0">${t.title}${sample(t.is_sample)}</h1><span>${chip(TASK_PHASE[d.phase], phaseTone(d.phase))} <span class="mono">${t.id}</span></span></div>
    <div class="small muted">Từ <a href="#/admin/requests/${t.request_id}">${t.request_id}</a> · ${d.company?.name || ''}</div>
    ${flow(t, d.phase)}
    <div class="tabs" role="tablist">
      ${[['brief', 'Brief & vai trò'], ['match', 'Tìm người'], ['apps', `Đơn ứng tuyển${pending ? ` (${pending})` : ''}`], ['team', 'Đội'], ['log', 'Nhật ký']].map(([k, l]) => html`<button role="tab" aria-selected="${tab === k}" data-act="tab" data-tab="${k}">${l}</button>`)}
    </div>
    <div class="stack">${body}</div>`);
}

function briefTab(d) {
  const t = d.task;
  const editable = t.status !== 'dong';
  onSubmit('brief', async data => { await api('PUT', `/api/admin/tasks/${t.id}`, data); toast('Đã lưu brief'); render(); });
  on('send-sme', async () => { await api('POST', `/api/admin/tasks/${t.id}/send-to-sme`); toast('Đã gửi brief cho SME xác nhận'); render(); });
  on('open', async () => { await api('POST', `/api/admin/tasks/${t.id}/open`); toast('Đã mở tuyển — task hiện trên Hot Tasks'); go(`/admin/tasks/${t.id}?tab=match`); });
  on('close', async () => { if (!await ask('Đóng task này? Task sẽ không còn trên Hot Tasks.')) return; await api('POST', `/api/admin/tasks/${t.id}/close`); toast('Đã đóng task'); render(); });
  on('del-role', async el => { if (!await ask('Xóa vai này?')) return; await api('DELETE', `/api/admin/roles/${el.dataset.id}`); toast('Đã xóa vai'); render(); });
  onSubmit('add-role', async data => { await api('POST', `/api/admin/tasks/${t.id}/roles`, data); toast('Đã thêm vai'); render(); });
  onSubmit('edit-role', async (data, form) => { await api('PUT', `/api/admin/roles/${form.dataset.id}`, data); toast('Đã lưu vai'); render(); });

  const roleForm = (r = {}) => html`
    <div class="grid g2">${input('name', 'Tên vai', { value: r.name, req: true })}${select('area', 'Mảng', AREAS, { value: r.area, req: true })}</div>
    ${textarea('deliverable', 'Đầu ra của vai', { value: r.deliverable, rows: 2 })}
    ${checks('min_skills', 'Kỹ năng tối thiểu', AREAS, r.min_skills || [])}
    <div class="grid g2">${input('hours_per_week', 'Giờ/tuần', { type: 'number', value: r.hours_per_week ?? '', attrs: 'min="1" max="40"' })}${input('slots', 'Số chỗ', { type: 'number', value: r.slots ?? 1, attrs: 'min="1" max="10"' })}</div>
    ${textarea('mini_task', 'Mini-task gắn với vai', { value: r.mini_task, rows: 3 })}`;

  const action = t.status === 'nhap'
    ? html`<button class="btn" data-act="send-sme" ${d.missing.length ? raw('disabled') : ''}>Gửi SME xác nhận brief</button>`
    : t.status === 'cho-sme' && !t.sme_confirmed_at ? html`<span class="stamp wait">Chờ SME xác nhận</span>${state.meta?.demoEnabled ? html` <span class="small muted">Demo: bấm vai "SME (F&B)" trên thanh vàng để xác nhận.</span>` : ''}`
    : t.status === 'cho-sme' ? html`${chip('SME đã xác nhận brief', 'ok')} <button class="btn green" data-act="open">Mở tuyển</button>`
    : t.status === 'dang-mo' ? html`${chip('Đang mở tuyển', 'navy')} <button class="btn sm danger" data-act="close">Đóng task</button>` : chip('Đã đóng', 'muted');

  return html`
    <div class="card paper spread"><div>${d.missing.length && t.status === 'nhap' ? html`<strong>Brief còn thiếu:</strong> <span class="small">${d.missing.join(' · ')}</span>` : html`<strong>Brief đủ thông tin</strong>`}</div><div class="row">${action}</div></div>
    ${t.status === 'dang-mo' || t.status === 'cho-sme' ? html`<p class="notice small">Sửa nội dung brief khi đang chờ SME sẽ yêu cầu SME xác nhận lại. Thù lao, hạn ứng tuyển và ngân sách nội bộ sửa được bất cứ lúc nào.</p>` : ''}
    <form data-form="brief" class="card stack" novalidate>
      <h2>Brief</h2>
      ${input('title', 'Tên task', { value: t.title })}
      ${select('area', 'Mảng chính', AREAS, { value: t.area })}
      ${textarea('objective', 'Mục tiêu', { value: t.objective, rows: 2 })}
      ${textarea('deliverables', 'Đầu ra', { value: t.deliverables, rows: 3 })}
      ${textarea('inputs', 'Tài liệu đầu vào SME cung cấp', { value: t.inputs, rows: 2 })}
      ${textarea('acceptance', 'Tiêu chí nghiệm thu', { value: t.acceptance, rows: 3 })}
      ${textarea('review_milestones', 'Mốc review', { value: t.review_milestones, rows: 2 })}
      <div class="grid g2">${input('approver', 'Người duyệt phía SME', { value: t.approver })}${input('location', 'Địa điểm (nếu offline)', { value: t.location })}</div>
      <div class="grid g2">${input('start_date', 'Ngày bắt đầu', { type: 'date', value: t.start_date })}${input('duration_weeks', 'Thời lượng (tuần, 2–4)', { type: 'number', value: t.duration_weeks ?? '', attrs: 'min="2" max="4"' })}</div>
      <div class="grid g2">${select('mode', 'Hình thức', MODES, { value: t.mode })}${select('checkin_slot', 'Buổi check-in hằng tuần', SLOT_IDS.map(s => ({ id: s, label: slotLabel(s) })), { value: t.checkin_slot })}</div>
      <div class="grid g2">${input('apply_deadline', 'Hạn ứng tuyển', { type: 'date', value: t.apply_deadline })}<div class="field"><span class="label">Xác nhận</span>${checkbox('dates_confirmed', 'Ngày bắt đầu đã chốt (hiện như thông tin thật)', t.dates_confirmed)}</div></div>
      <fieldset class="stack"><legend>Tiền — tách riêng</legend>
        <div class="grid g2">${input('sme_budget', 'Ngân sách SME (chỉ PL thấy)', { value: t.sme_budget })}${input('compensation', 'Thù lao sinh viên', { value: t.compensation })}</div>
        ${checkbox('compensation_confirmed', 'Thù lao đã được nhóm xác nhận — hiện công khai trên Hot Tasks', t.compensation_confirmed)}
      </fieldset>
      ${editable ? html`<div><button class="btn" type="submit">Lưu brief</button></div>` : ''}
    </form>
    <h2>Vai trò (${d.roles.length})</h2>
    ${d.roles.map(r => html`<details class="card flat"><summary>${r.name} — ${areaLabel(r.area)} · ${r.slots} chỗ · ${r.hours_per_week ?? '?'} giờ/tuần ${r.is_open ? '' : chip('đóng', 'muted')}</summary>
      <form data-form="edit-role" data-id="${r.id}" class="stack" style="margin-top:12px" novalidate>${roleForm(r)}
        <div class="row"><button class="btn sm" type="submit">Lưu vai</button><button class="btn sm danger" type="button" data-act="del-role" data-id="${r.id}">Xóa vai</button></div></form></details>`)}
    ${['nhap', 'cho-sme'].includes(t.status) ? html`<details class="card" ${d.roles.length ? '' : raw('open')}><summary>+ Thêm vai trò</summary>
      <form data-form="add-role" class="stack" style="margin-top:12px" novalidate>${roleForm()}<div><button class="btn" type="submit">Thêm vai</button></div></form></details>` : ''}`;
}

async function matchTab(d, query) {
  const t = d.task;
  if (!d.roles.length) return html`<div class="empty">Chưa có vai trò. Thêm vai ở tab Brief.</div>`;
  const roleId = d.roles.some(r => r.id === query.role) ? query.role : (d.check?.missingRoles?.[0]?.id || d.roles[0].id);
  const all = query.all === '1';
  const c = await api('GET', `/api/admin/roles/${roleId}/candidates${all ? '?all=1' : ''}`);
  on('invite', async el => { await api('POST', `/api/admin/roles/${roleId}/invite`, { student_id: el.dataset.id, note: el.dataset.note || '' }); toast('Đã gửi lời mời — sinh viên thấy trong "Hồ sơ của tôi"'); render(); });
  const canInvite = t.status === 'dang-mo';
  const role = c.role;
  const groups = [['khop', 'Khớp — mời được ngay'], ['can-xac-nhan', 'Hàng chờ xác nhận — thiếu thông tin'], ['vuong', 'Vướng điều kiện']];
  return html`
    <div class="row">${d.roles.map(r => html`<a class="chip ${r.id === roleId ? 'navy' : ''}" href="#/admin/tasks/${t.id}?tab=match&role=${r.id}">${r.name}${(d.check?.missingRoles || []).some(m => m.id === r.id) ? ' · thiếu' : ''}</a>`)}</div>
    <div class="card paper small"><strong>${role.name}</strong> · ${areaLabel(role.area)} · cần ${role.hours_per_week} giờ/tuần · kỹ năng: ${(role.min_skills || []).map(areaLabel).join(', ')}<br>
      Task bắt đầu ${fmtDate(t.start_date)} · check-in ${slotLabel(t.checkin_slot)} · ${modeLabel(t.mode)}</div>
    <div class="spread"><span class="small muted">${c.candidates.length} hồ sơ ${all ? '(mọi mảng)' : 'đúng mảng hoặc có kỹ năng'}</span>
      <a class="small" href="#/admin/tasks/${t.id}?tab=match&role=${roleId}${all ? '' : '&all=1'}">${all ? 'Chỉ hiện đúng mảng' : 'Hiện cả hồ sơ khác mảng'}</a></div>
    ${!canInvite ? html`<p class="notice warn small">Task chưa mở tuyển — xem được danh sách nhưng chưa mời được.</p>` : ''}
    ${c.candidates.length ? groups.map(([lv, label]) => {
      const list = c.candidates.filter(x => x.level === lv);
      if (!list.length) return '';
      return html`<section class="card flat"><h3>${label} <span class="chip">${list.length}</span></h3>
        ${list.map(x => html`<div class="cand">
          <div class="stack" style="gap:6px">
            <div class="row">${levelChip(x.level)}<a href="#/admin/students/${x.student.id}"><strong>${x.student.full_name}</strong></a><span class="small muted">${x.student.school} · ${x.student.year || ''}</span></div>
            <div class="reasons">${x.reasons.map(r => chip(r.text, r.tone))}</div>
            ${x.applied ? html`<div class="small">Đã ứng tuyển: ${chip(APP_STATUS[x.applied], appTone(x.applied))}</div>` : ''}
          </div>
          <div>${x.applied ? '' : x.invited === 'da-moi' ? chip('Đã mời', 'info') : x.invited === 'tu-choi' ? chip('Đã từ chối', 'muted')
            : canInvite ? html`<button class="btn sm ${x.level === 'khop' ? '' : 'secondary'}" data-act="invite" data-id="${x.student.id}" data-note="${x.reasons.map(r => r.text).join(', ')}">${x.level === 'can-xac-nhan' ? 'Mời & hỏi lại' : 'Mời'}</button>` : ''}</div>
        </div>`)}</section>`;
    }) : html`<div class="empty">Chưa có hồ sơ phù hợp với vai này. Thử "Hiện cả hồ sơ khác mảng", <a href="#/admin/import">nhập thêm từ CSV</a> hoặc chia sẻ task trên Hot Tasks.</div>`}`;
}

function appsTab(d) {
  const t = d.task;
  const teamDraft = !d.team || d.team.status === 'de-xuat';
  const inTeam = new Set(d.members.map(m => m.application_id));
  onSubmit('review', async (data, form) => { await api('POST', `/api/admin/applications/${form.dataset.id}/review`, data); toast('Đã ghi review'); render(); });
  on('app-status', async el => { await api('POST', `/api/admin/applications/${el.dataset.id}/status`, { status: el.dataset.status }); toast('Đã cập nhật đơn'); render(); });
  on('add-member', async el => { await api('POST', `/api/admin/tasks/${t.id}/team/members`, { application_id: el.dataset.id, kind: el.dataset.kind }); toast('Đã thêm vào đội đề xuất'); go(`/admin/tasks/${t.id}?tab=team`); });
  if (!d.applications.length) return html`<div class="empty">Chưa có đơn. Sinh viên ứng tuyển trên Hot Tasks, hoặc <a href="#/admin/tasks/${t.id}?tab=match">mời người</a>.</div>`;
  return d.roles.map(r => {
    const apps = d.applications.filter(a => a.role_id === r.id);
    return html`<section class="stack"><h2>${r.name} <span class="chip">${apps.length} đơn</span></h2>
      ${apps.length ? apps.map(a => html`<article class="card stack">
        <div class="spread"><div class="row"><a href="#/admin/students/${a.student_id}"><strong>${a.student?.full_name}</strong></a><span class="mono small">${a.id}</span>${a.duplicate_of ? chip(`Trùng với ${a.duplicate_of}`, 'warn') : ''}</div>${chip(APP_STATUS[a.status], appTone(a.status))}</div>
        <div class="small muted">${a.student?.school} · ${a.student?.major || ''} · nộp ${fmtDateTime(a.created_at)}${a.evidence_url ? html` · <a href="${safeUrl(a.evidence_url)}" target="_blank" rel="noopener noreferrer">minh chứng ↗</a>` : ''}</div>
        <div class="notice"><strong class="small">Mini-task</strong><p class="pre small" style="margin:4px 0 0">${a.mini_task_answer}</p></div>
        ${a.motivation ? html`<p class="small"><strong>Lý do chọn vai:</strong> ${a.motivation}</p>` : ''}
        <div class="row small">${['confirm_schedule', 'confirm_hours', 'confirm_checkin', 'confirm_compensation'].map((k, i) => chip(['Lịch', 'Giờ', 'Check-in', 'Thù lao'][i] + (a[k] ? ' ✓' : ' ✗'), a[k] ? 'ok' : 'bad'))}</div>
        ${a.reviews.length ? html`<details><summary>Lịch sử review (${a.reviews.length})</summary><ul class="timeline" style="margin-top:8px">${a.reviews.map(rv => html`<li><span class="small muted">${fmtDateTime(rv.created_at)} · ${rv.reviewer}</span><br><strong>${REVIEW_RESULT[rv.result]}</strong> — ${rv.reason}<br><span class="small">${REVIEW_CRITERIA.map(c => `${c.label}: ${rv[c.id] ? 'có' : 'chưa'}`).join(' · ')}</span></li>`)}</ul></details>` : ''}
        ${['trung', 'rut'].includes(a.status) ? '' : html`<details ${a.status === 'da-nhan' || a.status === 'dang-review' ? raw('open') : ''}><summary>${a.reviews.length ? 'Review lại' : 'Review đơn'}</summary>
          <form data-form="review" data-id="${a.id}" class="stack" style="margin-top:10px" novalidate>
            <fieldset><legend class="label">3 tiêu chí</legend><div class="checks">${REVIEW_CRITERIA.map(c => html`<label><input type="checkbox" name="${c.id}"> ${c.label}</label>`)}</div></fieldset>
            ${radios('result', 'Kết quả', Object.entries(REVIEW_RESULT).map(([id, label]) => ({ id, label })))}
            ${textarea('reason', 'Lý do — vì sao ghép / không ghép được', { req: true, rows: 2 })}
            <div class="row"><button class="btn sm" type="submit">Ghi review</button>
              ${a.status === 'da-nhan' ? html`<button type="button" class="btn sm secondary" data-act="app-status" data-id="${a.id}" data-status="dang-review">Đánh dấu đang review</button>` : ''}
              ${a.duplicate_of ? html`<button type="button" class="btn sm danger" data-act="app-status" data-id="${a.id}" data-status="trung">Loại đơn trùng</button>` : ''}</div>
          </form></details>`}
        ${a.status === 'de-xuat' && t.status === 'dang-mo' ? (inTeam.has(a.id) ? html`<div>${chip('Đã ở trong đội đề xuất', 'ok')}</div>` : teamDraft ? html`<div class="row"><button class="btn sm green" data-act="add-member" data-id="${a.id}" data-kind="chinh">Thêm vào đội — chính</button><button class="btn sm secondary" data-act="add-member" data-id="${a.id}" data-kind="du-phong">Thêm làm dự phòng</button></div>` : html`<p class="small muted">Đội đang chờ xác nhận — mở lại đội để thêm người.</p>`) : ''}
      </article>`) : html`<div class="empty">Chưa có đơn cho vai này. <a href="#/admin/tasks/${t.id}?tab=match&role=${r.id}">Tìm người để mời</a></div>`}
    </section>`;
  });
}

function teamTab(d) {
  const t = d.task, team = d.team, check = d.check;
  on('kind', async el => { await api('PUT', `/api/admin/team-members/${el.dataset.id}`, { kind: el.dataset.kind }); toast('Đã đổi'); render(); });
  on('drop', async el => { await api('DELETE', `/api/admin/team-members/${el.dataset.id}`); toast('Đã bỏ khỏi đội'); render(); });
  on('request-confirm', async () => { const r = await api('POST', `/api/admin/teams/${team.id}/request-confirmation`); toast(r.status === 'da-chot' ? 'Đội đã chốt' : 'Đã gửi xác nhận cho thành viên và SME'); render(); });
  on('reopen', async () => { await api('POST', `/api/admin/teams/${team.id}/reopen`); toast('Đã mở lại đội để điều chỉnh'); render(); });
  on('reopen-role', async el => { await api('POST', `/api/admin/roles/${el.dataset.id}/reopen`); toast('Vai đã mở lại trên Hot Tasks'); go(`/admin/tasks/${t.id}?tab=match&role=${el.dataset.id}`); });
  if (t.status !== 'dang-mo') return html`<div class="empty">Task chưa mở tuyển. Đội được đề xuất sau khi SME xác nhận brief và PL mở tuyển.</div>`;
  if (!team) return html`<div class="empty">Chưa có đội đề xuất. Review đơn ở tab <a href="#/admin/tasks/${t.id}?tab=apps">Đơn ứng tuyển</a>, rồi thêm người "Phù hợp" vào đội.</div>`;
  const draft = team.status === 'de-xuat';
  const confirmChip = m => m.confirm === 'dong-y' ? chip('Đã xác nhận', 'ok') : m.confirm === 'tu-choi' ? chip('Từ chối', 'bad') : team.status === 'de-xuat' ? chip('Chưa gửi', 'muted') : chip('Chờ xác nhận', 'warn');
  return html`
    <div class="teamcheck ${team.status === 'da-chot' ? 'ok' : check.complete ? 'ok' : 'bad'}">
      <div class="spread"><h2 style="margin:0">Kiểm tra đội</h2>${team.status === 'da-chot' ? html`<span class="stamp done">Đã chốt</span>` : check.missingRoles.length ? html`<span class="stamp gap">${check.issues[0]}</span>` : chip(TEAM_STATUS[team.status], team.status === 'cho-xac-nhan' ? 'warn' : 'info')}</div>
      ${check.complete ? html`<p style="margin:8px 0 0">Đủ vai, đủ giờ cam kết và có buổi check-in chung (${slotLabel(t.checkin_slot)}).</p>`
        : html`<ul style="margin:8px 0 0">${check.issues.map(i => html`<li>${i}</li>`)}</ul>`}
      ${check.missingRoles.length && draft ? html`<div class="row" style="margin-top:12px">${check.missingRoles.map(r => html`<a class="btn sm" href="#/admin/tasks/${t.id}?tab=match&role=${r.id}">Tìm người cho ${r.name}</a>${r.is_open ? '' : html`<button class="btn sm secondary" data-act="reopen-role" data-id="${r.id}">Mở lại vai ${r.name}</button>`}`)}
        <span class="small muted">Hoặc chuyển người dự phòng lên, hoặc trao đổi lại lịch/phạm vi với SME.</span></div>` : ''}
    </div>
    ${d.roles.map(r => {
      const ms = d.members.filter(m => m.role_id === r.id);
      return html`<section class="card flat stack"><div class="spread"><h3 style="margin:0">${r.name}</h3><span class="small muted">${r.slots} chỗ · ${r.hours_per_week} giờ/tuần</span></div>
        ${ms.length ? html`<div class="tbl-wrap"><table><tbody>${ms.map(m => html`<tr>
          <td><a href="#/admin/students/${m.student_id}">${m.student?.full_name}</a><br><span class="small muted">${m.student?.hours_per_week ?? '?'} giờ/tuần · ${(m.student?.checkin_slots || []).map(slotLabel).join(', ')}</span></td>
          <td>${m.kind === 'chinh' ? chip('Chính', 'navy') : chip('Dự phòng')}</td><td>${m.kind === 'chinh' ? confirmChip(m) : ''}</td>
          <td>${draft ? html`<div class="row"><button class="btn sm secondary" data-act="kind" data-id="${m.id}" data-kind="${m.kind === 'chinh' ? 'du-phong' : 'chinh'}">${m.kind === 'chinh' ? 'Chuyển dự phòng' : 'Chuyển lên chính'}</button><button class="btn sm danger" data-act="drop" data-id="${m.id}">Bỏ</button></div>` : ''}</td></tr>`)}</tbody></table></div>`
          : html`<p class="small muted" style="margin:0">Chưa có người.</p>`}</section>`;
    })}
    <div class="card paper spread">
      <div class="small">SME: ${team.sme_confirm === 'dong-y' ? chip('Đã đồng ý', 'ok') : team.sme_confirm === 'tu-choi' ? chip('Chưa đồng ý', 'bad') : team.status === 'de-xuat' ? chip('Chưa gửi', 'muted') : chip('Chờ xác nhận', 'warn')}${team.note ? html`<br>Ghi chú: ${team.note}` : ''}</div>
      <div class="row">${draft ? html`<button class="btn green" data-act="request-confirm" ${check.complete ? '' : raw('disabled')}>Gửi xác nhận cho thành viên & SME</button>`
        : team.status === 'cho-xac-nhan' ? html`<button class="btn secondary" data-act="reopen">Mở lại để điều chỉnh</button>` : html`<span class="stamp done">Đã chốt</span>`}</div>
    </div>
    ${team.status === 'cho-xac-nhan' && state.meta?.demoEnabled ? html`<p class="small muted">Demo: bấm vai "Sinh viên — Research"/"Sinh viên — Content" rồi "SME (F&B)" trên thanh vàng để xác nhận.</p>` : ''}`;
}

// ---- students -------------------------------------------------------------------------
export async function students({ query }) {
  guard();
  const q = query.q || '', area = query.area || '';
  const list = await api('GET', `/api/admin/students?q=${encodeURIComponent(q)}&area=${encodeURIComponent(area)}`);
  onSubmit('stu-filter', data => go(`/admin/students?q=${encodeURIComponent(data.q)}&area=${encodeURIComponent(data.area)}`));
  return layout('stu', html`<h1>Hồ sơ sinh viên</h1>
    <form data-form="stu-filter" class="row" style="align-items:flex-end">
      <div style="flex:1;min-width:200px">${input('q', 'Tìm tên, email, trường', { value: q })}</div>
      <div style="min-width:220px">${select('area', 'Mảng / kỹ năng', AREAS, { value: area, placeholder: 'Tất cả' })}</div>
      <button class="btn secondary" type="submit">Lọc</button></form>
    ${list.length ? html`<div class="tbl-wrap"><table><thead><tr><th>Họ tên</th><th>Mảng / kỹ năng</th><th>Lịch</th><th>Hồ sơ</th></tr></thead><tbody>
      ${list.map(s => html`<tr><td><a href="#/admin/students/${s.id}"><strong>${s.full_name}</strong></a>${sample(s.is_sample)}<br><span class="small muted">${s.school} · <span class="mono">${s.id}</span></span></td>
        <td class="small">${(s.areas || []).map(areaLabel).join(', ') || (s.needs_advice ? 'Cần tư vấn' : '—')}<br><span class="muted">KN: ${(s.skills || []).map(areaLabel).join(', ') || '—'}</span></td>
        <td class="small">${s.hours_per_week ?? '?'} giờ/tuần${s.hours_per_week && !s.hours_confirmed ? ' (chưa xác nhận)' : ''}<br>${(s.checkin_slots || []).map(slotLabel).join(', ') || '—'}</td>
        <td>${s.missing.length ? chip(`Thiếu ${s.missing.length}`, 'warn') : chip('Đủ', 'ok')}</td></tr>`)}</tbody></table></div>`
      : html`<div class="empty">Không có hồ sơ khớp bộ lọc.</div>`}`);
}

export async function studentDetail({ params }) {
  guard();
  const d = await api('GET', `/api/admin/students/${encodeURIComponent(params.id)}`);
  const s = d.student;
  onSubmit('stu-edit', async data => { await api('PUT', `/api/admin/students/${s.id}`, data); toast('Đã lưu hồ sơ'); render(); });
  on('merge', async el => { if (!await ask(`Gộp hồ sơ ${s.id} vào ${el.dataset.into}? Đơn và lời mời chuyển sang hồ sơ kia.`)) return; await api('POST', `/api/admin/students/${s.id}/merge`, { into: el.dataset.into }); toast('Đã gộp hồ sơ'); go(`/admin/students/${el.dataset.into}`); });
  return layout('stu', html`<a href="#/admin/students">← Hồ sơ sinh viên</a>
    <div class="spread"><h1 style="margin:0">${s.full_name}${sample(s.is_sample)}</h1><span class="mono">${s.id}</span></div>
    ${s.merged_into ? html`<div class="notice warn">Hồ sơ này đã gộp vào <a href="#/admin/students/${s.merged_into}">${s.merged_into}</a>.</div>` : ''}
    ${d.missing.length ? html`<div class="notice warn">Thiếu: <strong>${d.missing.join(', ')}</strong> — liên hệ ${s.email}${s.zalo ? ` / Zalo ${s.zalo}` : ''} để xác nhận, rồi bổ sung bên dưới.</div>` : ''}
    ${d.possibleDuplicates.length ? html`<div class="notice"><strong>Có thể trùng:</strong> ${d.possibleDuplicates.map(x => html`<div class="row" style="margin-top:6px"><a href="#/admin/students/${x.id}">${x.full_name}</a> <span class="small">${x.email}</span><button class="btn sm secondary" data-act="merge" data-into="${x.id}">Gộp hồ sơ này vào ${x.id}</button></div>`)}</div>` : ''}
    <div class="grid g2">
      <div class="card stack"><h2>Hồ sơ</h2><dl class="kv small">
        <dt>Email</dt><dd>${s.email}</dd><dt>Zalo</dt><dd>${s.zalo || '—'}</dd><dt>Trường</dt><dd>${s.school} · ${s.major || ''} · ${s.year || ''}</dd>
        <dt>Mảng muốn thử</dt><dd>${(s.areas || []).map(areaLabel).join(', ') || '—'}${s.needs_advice ? ' (cần tư vấn)' : ''}</dd><dt>Kỹ năng</dt><dd>${(s.skills || []).map(areaLabel).join(', ') || '—'}</dd>
        <dt>Kinh nghiệm</dt><dd class="pre">${s.experience || '—'}</dd><dt>Minh chứng</dt><dd>${s.evidence_url ? html`<a href="${safeUrl(s.evidence_url)}" target="_blank" rel="noopener noreferrer">${s.evidence_url}</a>` : '—'}</dd>
        <dt>Khó khăn khi tìm thực tập</dt><dd class="pre">${s.challenges || '—'}</dd><dt>Nguồn</dt><dd>${s.source} · lịch cập nhật ${fmtDate(s.schedule_updated_at)}</dd></dl></div>
      <form data-form="stu-edit" class="card stack" novalidate><h2>Bổ sung / xác nhận</h2>
        <div class="grid g2">${input('available_from', 'Bắt đầu từ', { type: 'date', value: s.available_from })}${input('hours_per_week', 'Giờ/tuần', { type: 'number', value: s.hours_per_week ?? '' })}</div>
        ${checkbox('hours_confirmed', 'Đã xác nhận số giờ với sinh viên', s.hours_confirmed)}
        ${slotGrid('checkin_slots', 'Buổi check-in', s.checkin_slots || [])}
        ${radios('mode', 'Hình thức', MODES, s.mode)}
        ${checks('skills', 'Kỹ năng', AREAS, s.skills || [])}
        ${checks('areas', 'Mảng muốn thử (≤ 2)', AREAS, s.areas || [])}
        <div><button class="btn" type="submit">Lưu</button></div></form>
    </div>
    <div class="card flat"><h3>Đơn ứng tuyển</h3>${d.applications.length ? html`<ul>${d.applications.map(a => html`<li><a href="#/admin/tasks/${a.task_id}?tab=apps">${a.task_id}</a> · ${a.role?.name} — ${chip(APP_STATUS[a.status], appTone(a.status))}${a.review ? html` <span class="small">"${a.review.reason}"</span>` : ''}</li>`)}</ul>` : html`<p class="small muted">Chưa có.</p>`}</div>
    ${timeline(d.events)}`);
}

// ---- import -----------------------------------------------------------------------------
const SAMPLE_CSV = {
  waitlist: 'Dấu thời gian,Họ và tên,Email,Số điện thoại / Zalo,Trường,Ngành,Năm học,Mảng bạn quan tâm (tối đa 2),Số giờ rảnh mỗi tuần,Kinh nghiệm hoặc sản phẩm từng làm,Khó khăn khi đi thực tập\n'
    + '01/12/2026 10:02:11,Trịnh Gia Bảo,giabao.import@example.com,0901000001,ĐH Kinh tế Quốc dân,Marketing,Năm 3,"Marketing & Content, Market Research",5-8 giờ,Viết content cho CLB,Ít nơi nhận năm 3\n'
    + '01/12/2026 11:40:05,Mai Thảo Vy,thaovy.import@example.com,0901000002,ĐH Ngoại thương,Kinh tế,Năm 2,Data & Business Analysis,8-12 giờ,Dashboard Excel môn học,Không biết bắt đầu từ đâu\n'
    + '02/12/2026 09:15:00,,thieu-ten@example.com,,ĐH Mở,,Năm 1,Chưa rõ,,,\n',
  sme: 'Dấu thời gian,Tên công ty,Người liên hệ,Email,Số điện thoại,Nhóm đầu việc,Mô tả nhu cầu,Ngày bắt đầu dự kiến,Thời lượng,Khoảng ngân sách,Nhu cầu tuyển sau dự án\n'
    + '01/12/2026 14:00:00,Studio Gốm Mẫu,Chị Ngân,gom@example.com,0902000001,Marketing & Content,"Cần bộ ảnh và nội dung cho bộ sưu tập Tết, đăng Facebook và Instagram",15/12/2026,3 tuần,5-10 triệu,Chưa rõ\n'
    + '01/12/2026 15:30:00,Kho Lạnh Mẫu,Anh Khoa,kholanh@example.com,0902000002,Logistics & Supply Chain,"Muốn chuẩn hóa quy trình nhập xuất kho, hiện ghi tay và hay lệch tồn",05/01/2027,Trên 4 tuần,Chưa xác định,Có\n',
};
export async function importer() {
  guard();
  let last = null;
  const reportHtml = r => html`<div class="card stack"><div class="spread"><h2 style="margin:0">${r.committed ? 'Đã nhập' : 'Kết quả chạy thử'}</h2>
      <div class="row">${chip(`${r.created} mới`, 'ok')}${r.kind === 'waitlist' ? chip(`${r.updated} cập nhật`, 'info') : ''}${chip(`${r.errors.length} lỗi`, r.errors.length ? 'bad' : 'muted')}</div></div>
    <details><summary>Ánh xạ cột</summary><ul class="small">${r.mapping.map(m => html`<li>"${m.header}" → ${m.field ? html`<span class="mono">${m.field}</span>` : html`<span class="muted">bỏ qua</span>`}</li>`)}</ul></details>
    <div class="tbl-wrap"><table><thead><tr><th>Dòng</th><th>Tên</th><th>Email</th><th>Thao tác</th><th>Ghi chú</th></tr></thead><tbody>
      ${r.preview.map(p => html`<tr><td>${p.line}</td><td>${p.name}</td><td class="small">${p.email}</td><td>${p.action}</td><td class="small">${p.areas ? p.areas.map(areaLabel).join(', ') : areaLabel(p.area)}${p.hours ? ` · ${p.hours} giờ${p.hours_confirmed ? '' : ' (cần xác nhận)'}` : ''}${p.duration === 'gt4w' ? ' · trên 4 tuần → tư vấn' : ''}</td></tr>`)}
      ${r.errors.map(e => html`<tr><td>${e.line}</td><td colspan="4">${chip('Lỗi', 'bad')} ${e.message}</td></tr>`)}
    </tbody></table></div>
    ${r.committed ? html`<div><a class="btn secondary" href="#/admin/${r.kind === 'sme' ? 'requests' : 'students'}">Xem ${r.kind === 'sme' ? 'yêu cầu' : 'hồ sơ'}</a></div>`
      : html`<div><button class="btn green" data-act="commit">Nhập thật ${r.created + r.updated} dòng hợp lệ</button></div>`}</div>`;
  onSubmit('import', async data => {
    last = data;
    const r = await api('POST', '/api/admin/import', { kind: data.kind, csv: data.csv, commit: false });
    document.getElementById('report').innerHTML = String(reportHtml(r));
  });
  on('commit', async () => {
    if (!last) return;
    const r = await api('POST', '/api/admin/import', { kind: last.kind, csv: last.csv, commit: true });
    document.getElementById('report').innerHTML = String(reportHtml(r));
    toast(`Đã nhập ${r.created} mới, ${r.updated} cập nhật`);
  });
  on('sample', el => { const f = document.querySelector('form[data-form=import]'); f.kind.value = el.dataset.kind; f.csv.value = SAMPLE_CSV[el.dataset.kind]; });
  onChange('file', el => { const file = el.files[0]; if (!file) return; const rd = new FileReader(); rd.onload = () => { document.querySelector('form[data-form=import]').csv.value = rd.result; }; rd.readAsText(file, 'utf-8'); });
  return layout('imp', html`<h1>Nhập từ Google Forms (CSV)</h1>
    <p class="muted">Trên Google Sheets của form: Tệp → Tải xuống → CSV. Chạy thử trước để xem ánh xạ cột và lỗi; chưa ghi gì cho đến khi bấm "Nhập thật". Email đã có hồ sơ sẽ được cập nhật, không tạo trùng.</p>
    <form data-form="import" class="card stack" novalidate>
      ${radios('kind', 'Loại dữ liệu', [{ id: 'waitlist', label: 'Student Waitlist' }, { id: 'sme', label: 'SME Project Request' }], 'waitlist')}
      <div class="field"><label for="csvfile">Chọn file CSV</label><input id="csvfile" type="file" accept=".csv,text/csv" data-change="file"></div>
      ${textarea('csv', 'Hoặc dán nội dung CSV', { rows: 8 })}
      <div class="row"><button class="btn" type="submit">Chạy thử</button><button type="button" class="linkbtn small" data-act="sample" data-kind="waitlist">Dùng CSV mẫu Waitlist</button><button type="button" class="linkbtn small" data-act="sample" data-kind="sme">Dùng CSV mẫu SME</button></div>
    </form>
    <div id="report"></div>
    <p class="small muted">Dải giờ cũ (ví dụ "5-8 giờ") lấy cận dưới và gắn "cần xác nhận giờ", vì các dải cũ chồng nhau ở mốc 8 giờ. Yêu cầu SME nhập vào ở trạng thái "Cần làm rõ" vì form cũ chưa hỏi sản phẩm mong muốn, dữ liệu có sẵn và hạn chót cứng.</p>`);
}

export async function log() {
  guard();
  const ev = await api('GET', '/api/admin/events');
  on('export', async () => {
    const data = await api('GET', '/api/admin/export');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = `bridgework-backup-${data.exported_at.slice(0, 10)}.json`;
    document.body.append(a); a.click(); a.remove();
    toast('Đã tải bản sao lưu');
  });
  return layout('log', html`<div class="spread"><h1 style="margin:0">Nhật ký thao tác</h1>${MODE === 'server' ? html`<button class="btn sm secondary" data-act="export">Tải bản sao lưu (JSON)</button>` : ''}</div>
    <p class="small muted">Chỉ thêm, không sửa hay xóa. 300 dòng gần nhất.</p>
    <div class="tbl-wrap"><table><thead><tr><th>Lúc</th><th>Ai</th><th>Đối tượng</th><th>Việc</th></tr></thead><tbody>
    ${ev.map(e => html`<tr><td class="small">${fmtDateTime(e.created_at)}</td><td class="small">${e.actor}</td><td class="mono small">${e.entity} ${e.entity_id}</td><td>${e.action}${e.detail ? html` <span class="small muted">— ${e.detail}</span>` : ''}</td></tr>`)}
    </tbody></table></div>`);
}
