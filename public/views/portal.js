// Logged-in portals for students and SMEs (route #/me).
import { api } from '../api.js';
import { html, chip, sample, toast } from '../ui.js';
import { on, onSubmit, render, state } from '../app.js';
import { input, select, checks, slotGrid, radios, textarea } from '../forms.js';
import { AREAS, MODES, areaLabel, slotLabel, modeLabel, APP_STATUS, REQUEST_STATUS, TEAM_STATUS, TASK_PHASE, INVITE_STATUS, REVIEW_RESULT } from '../shared/constants.js';
import { fmtDate } from '../shared/matching.js';

export async function me() {
  if (!state.user) { location.hash = '/login?next=/me'; return ''; }
  if (state.user.role === 'pl') { location.hash = '/admin'; return ''; }
  return state.user.role === 'sme' ? smePortal() : studentPortal();
}

const appTone = s => ({ 'de-xuat': 'ok', 'can-trao-doi': 'warn', 'chua-phu-hop': 'bad', 'trung': 'muted', 'rut': 'muted' }[s] || 'info');

async function studentPortal() {
  const d = await api('GET', '/api/me/student');
  const s = d.student;
  const pendingInv = d.invitations.filter(i => i.status === 'da-moi');
  const toConfirm = d.memberships.filter(m => m.team && m.team.status === 'cho-xac-nhan' && m.kind === 'chinh' && m.confirm === 'chua');

  on('decline-inv', async el => { await api('POST', `/api/me/invitations/${el.dataset.id}/decline`); toast('Đã từ chối lời mời'); render(); });
  on('confirm-team', async el => {
    const r = await api('POST', `/api/me/team-members/${el.dataset.id}/confirm`, { answer: el.dataset.answer });
    toast(el.dataset.answer === 'dong-y' ? (r.team === 'da-chot' ? 'Đã xác nhận — đội đã chốt!' : 'Đã xác nhận, đang chờ các bên còn lại') : 'Đã từ chối — PL sẽ điều chỉnh đội');
    render();
  });
  onSubmit('schedule', async data => { await api('PUT', '/api/me/student', data); toast('Đã cập nhật lịch'); render(); });

  return html`<div class="wrap stack" style="padding-top:32px">
    <div class="spread"><h1>Xin chào, ${s.full_name}</h1><span class="mono">${s.id}</span></div>
    ${d.missing.length ? html`<div class="notice warn">Hồ sơ còn thiếu: <strong>${d.missing.join(', ')}</strong>. Cập nhật ở mục "Lịch & kỹ năng" để PL kiểm tra lịch nhanh hơn.</div>` : ''}

    ${toConfirm.length ? html`<section class="stack"><h2>Đội cần bạn xác nhận</h2>${toConfirm.map(m => html`<div class="card stack">
      <div class="spread"><span class="mono">${m.task.id}</span><span class="stamp wait">Chờ bạn</span></div>
      <h3>${m.task.title}${sample(m.task.is_sample)}</h3>
      <dl class="kv small"><dt>Vai của bạn</dt><dd>${m.role.name} · ${m.role.hours_per_week} giờ/tuần</dd><dt>Bắt đầu</dt><dd>${fmtDate(m.task.start_date)} · ${m.task.duration_weeks} tuần</dd><dt>Check-in</dt><dd>${slotLabel(m.task.checkin_slot)} · ${modeLabel(m.task.mode)}</dd><dt>Thù lao</dt><dd>${m.task.compensation || 'Đang xác nhận'}</dd></dl>
      <div class="row"><button class="btn green" data-act="confirm-team" data-id="${m.id}" data-answer="dong-y">Tôi xác nhận tham gia</button><button class="btn danger" data-act="confirm-team" data-id="${m.id}" data-answer="tu-choi">Tôi không tham gia được</button></div>
    </div>`)}</section>` : ''}

    <section class="stack"><h2>Lời mời từ PL</h2>
      ${pendingInv.length ? pendingInv.map(i => html`<div class="card flat spread">
        <div><span class="mono">${i.task?.id}</span> · <strong>${i.role?.name}</strong> — ${i.task?.title}${i.note ? html`<br><span class="small muted">PL: ${i.note}</span>` : ''}</div>
        <div class="row"><a class="btn sm" href="#/apply/${i.task_id}?role=${i.role_id}">Xem & ứng tuyển</a><button class="btn sm secondary" data-act="decline-inv" data-id="${i.id}">Từ chối</button></div></div>`)
      : html`<div class="empty">Chưa có lời mời mới. PL mời dựa trên mảng, kỹ năng và lịch trong hồ sơ.</div>`}
    </section>

    <section class="stack"><h2>Đơn ứng tuyển & đội</h2>
      ${d.applications.length ? html`<div class="tbl-wrap"><table><thead><tr><th>Mã đơn</th><th>Task / vai</th><th>Trạng thái</th></tr></thead><tbody>
        ${d.applications.map(a => html`<tr><td class="mono">${a.id}</td><td>${a.task?.title}<br><span class="small muted">${a.role?.name}</span></td><td>${chip(APP_STATUS[a.status], appTone(a.status))}</td></tr>`)}
      </tbody></table></div>` : html`<div class="empty">Chưa có đơn. <a href="#/tasks">Xem Hot Tasks</a></div>`}
      ${d.memberships.filter(m => m.team && m.team.status === 'da-chot').map(m => html`<div class="notice ok"><span class="stamp done">Đã chốt</span> Bạn ở đội <strong>${m.task.title}</strong> — vai ${m.role.name}${m.kind === 'du-phong' ? ' (dự phòng)' : ''}.</div>`)}
    </section>

    <section class="card stack"><h2>Lịch & kỹ năng</h2>
      <p class="small muted">Cập nhật lần cuối: ${fmtDate(s.schedule_updated_at)}</p>
      <form data-form="schedule" class="stack" novalidate>
        <div class="grid g2">${input('available_from', 'Có thể bắt đầu từ', { type: 'date', value: s.available_from })}${input('hours_per_week', 'Giờ cam kết/tuần', { type: 'number', value: s.hours_per_week ?? '', attrs: 'min="1" max="40"' })}</div>
        ${slotGrid('checkin_slots', 'Buổi có thể check-in', s.checkin_slots || [])}
        ${radios('mode', 'Hình thức', MODES, s.mode)}
        ${checks('areas', 'Mảng muốn thử (tối đa 2)', AREAS, s.areas || [])}
        ${checks('skills', 'Kỹ năng có thể làm', AREAS, s.skills || [])}
        ${input('evidence_url', 'Link minh chứng', { type: 'url', value: s.evidence_url })}
        <div><button class="btn" type="submit">Lưu</button></div>
      </form></section>
  </div>`;
}

async function smePortal() {
  const d = await api('GET', '/api/me/sme');
  on('brief-ok', async el => { await api('POST', `/api/me/tasks/${el.dataset.id}/confirm-brief`, { answer: 'dong-y' }); toast('Đã xác nhận brief. PL sẽ mở tuyển.'); render(); });
  onSubmit('brief-change', async (data, form) => { await api('POST', `/api/me/tasks/${form.dataset.id}/confirm-brief`, { answer: 'sua', note: data.note }); toast('Đã gửi yêu cầu sửa brief cho PL'); render(); });
  on('team-ok', async el => { const r = await api('POST', `/api/me/teams/${el.dataset.id}/confirm`, { answer: 'dong-y' }); toast(r.team === 'da-chot' ? 'Đội đã chốt!' : 'Đã xác nhận, chờ thành viên xác nhận'); render(); });
  onSubmit('team-no', async (data, form) => { await api('POST', `/api/me/teams/${form.dataset.id}/confirm`, { answer: 'tu-choi', note: data.note }); toast('Đã gửi phản hồi cho PL'); render(); });

  const briefBlock = t => html`<dl class="kv small">
    <dt>Mục tiêu</dt><dd>${t.objective}</dd><dt>Đầu ra</dt><dd class="pre">${t.deliverables}</dd><dt>Tài liệu đầu vào</dt><dd>${t.inputs}</dd>
    <dt>Nghiệm thu</dt><dd class="pre">${t.acceptance}</dd><dt>Mốc review</dt><dd class="pre">${t.review_milestones}</dd><dt>Người duyệt</dt><dd>${t.approver}</dd>
    <dt>Lịch</dt><dd>${fmtDate(t.start_date)} · ${t.duration_weeks} tuần · check-in ${slotLabel(t.checkin_slot)} · ${modeLabel(t.mode)}</dd>
    <dt>Vai trò</dt><dd>${t.roles.map(r => html`<div>${r.name} (${r.slots} chỗ, ${r.hours_per_week} giờ/tuần) — ${r.deliverable}</div>`)}</dd></dl>`;

  const taskBlock = t => {
    if (t.status === 'cho-sme' && !t.sme_confirmed_at) return html`<div class="card stack"><div class="spread"><span class="mono">${t.id}</span><span class="stamp wait">Chờ anh/chị xác nhận brief</span></div>
      <h3>${t.title}</h3>${briefBlock(t)}
      <div class="row"><button class="btn green" data-act="brief-ok" data-id="${t.id}">Xác nhận brief</button></div>
      <details><summary>Cần sửa brief</summary><form data-form="brief-change" data-id="${t.id}" class="stack">${textarea('note', 'Cần sửa điều gì?', { req: true, rows: 3 })}<div><button class="btn secondary" type="submit">Gửi cho PL</button></div></form></details></div>`;
    if (t.status === 'cho-sme') return html`<div class="card flat"><span class="mono">${t.id}</span> · <strong>${t.title}</strong> — ${chip('Đã xác nhận brief, chờ PL mở tuyển', 'ok')}</div>`;
    const team = t.team;
    return html`<div class="card stack"><div class="spread"><span class="mono">${t.id}</span>${chip(TASK_PHASE[t.phase] || t.phase, t.phase === 'du-nguoi' ? 'ok' : 'info')}</div>
      <h3>${t.title}</h3>
      ${!team ? html`<p class="muted">Đang tìm người cho ${t.roles.length} vai trò.</p>` : html`
        <div class="spread"><strong>Đội đề xuất</strong>${team.status === 'da-chot' ? html`<span class="stamp done">Đã chốt</span>` : chip(TEAM_STATUS[team.status], team.status === 'cho-xac-nhan' ? 'warn' : 'info')}</div>
        <ul class="small">${team.members.map(m => html`<li>${m.name} — ${(t.roles.find(r => r.id === m.role_id) || {}).name} · ${m.school || ''} ${m.confirm === 'dong-y' ? chip('đã xác nhận', 'ok') : m.confirm === 'tu-choi' ? chip('từ chối', 'bad') : chip('chờ xác nhận', 'warn')}</li>`)}</ul>
        ${team.status === 'cho-xac-nhan' && team.sme_confirm !== 'dong-y' ? html`<div class="row"><button class="btn green" data-act="team-ok" data-id="${team.id}">Đồng ý đội này</button></div>
          <details><summary>Chưa đồng ý</summary><form data-form="team-no" data-id="${team.id}" class="stack">${textarea('note', 'Lý do / điều cần trao đổi', { rows: 3 })}<div><button class="btn danger" type="submit">Gửi cho PL</button></div></form></details>` : ''}
        ${team.status === 'cho-xac-nhan' && team.sme_confirm === 'dong-y' ? html`<p class="small muted">Anh/chị đã đồng ý. Đang chờ thành viên xác nhận.</p>` : ''}`}
    </div>`;
  };

  return html`<div class="wrap stack" style="padding-top:32px">
    <div class="spread"><h1>${d.company.name}${sample(d.company.is_sample)}</h1><span class="mono">${d.company.id}</span></div>
    <div class="row"><a class="btn secondary" href="#/sme">Gửi nhu cầu mới</a></div>
    ${d.requests.length ? d.requests.map(r => html`<section class="stack"><div class="spread"><h2 style="margin:0">${areaLabel(r.area)} <span class="mono small">${r.id}</span></h2>${chip(REQUEST_STATUS[r.status], r.status === 'brief-xac-nhan' ? 'ok' : r.status === 'can-lam-ro' ? 'warn' : 'info')}</div>
      <p class="small">${r.description}</p>
      ${r.clarify_note ? html`<p class="notice small">PL / ghi chú: ${r.clarify_note}</p>` : ''}
      ${r.tasks.length ? r.tasks.map(taskBlock) : html`<div class="empty">PL đang chuẩn bị brief từ yêu cầu này.</div>`}
    </section>`) : html`<div class="empty">Chưa có yêu cầu nào. <a href="#/sme">Gửi nhu cầu dự án</a></div>`}
  </div>`;
}
