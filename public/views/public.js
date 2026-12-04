// Public pages: home, Hot Tasks, task detail, the three intake forms, proof-of-work example, login/signup.
import { api } from '../api.js';
import { html, raw, chip, sample, toast } from '../ui.js';
import { on, onSubmit, onChange, go, state, refreshUser } from '../app.js';
import { input, textarea, select, checks, slotGrid, radios, checkbox } from '../forms.js';
import { AREAS, areaLabel, slotLabel, modeLabel, MODES, YEARS, DURATIONS, TASK_PHASE } from '../shared/constants.js';
import { fmtDate } from '../shared/matching.js';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../shared/seed.js';

const phaseChip = p => chip(TASK_PHASE[p] || p, p === 'du-nguoi' ? 'ok' : p === 'thieu-vai' ? 'warn' : p === 'dang-mo' ? 'navy' : 'info');

export function taskCard(t) {
  const open = t.roles.filter(r => r.open);
  return html`<article class="card ticket">
    <div class="spread"><span class="code">${t.id}</span>${phaseChip(t.phase)}</div>
    <h3><a href="#/tasks/${t.id}">${t.title}</a>${sample(t.is_sample)}</h3>
    <div class="row small muted"><span>${areaLabel(t.area)}</span>·<span>${t.duration_weeks || '?'} tuần</span>·<span>${modeLabel(t.mode)}</span></div>
    <div class="row">${t.roles.map(r => chip(`${r.name}${r.open ? '' : ' · đủ'}`, r.open ? 'info' : 'muted'))}</div>
    <div class="spread small"><span>Hạn ứng tuyển: <strong>${fmtDate(t.apply_deadline)}</strong></span>
      ${open.length ? html`<a class="btn sm" href="#/tasks/${t.id}">Xem & ứng tuyển</a>` : html`<span class="muted">Đã đủ người</span>`}</div>
  </article>`;
}

// ---- home ---------------------------------------------------------------------------
export async function home() {
  const tasks = await api('GET', '/api/tasks');
  return html`
  <section class="hero"><div class="wrap hero-grid">
    <div>
      <span class="pill">PL đầu tiên giao bạn một việc thật</span>
      <h1>Có task thật, mới có tự tin thật.</h1>
      <p class="lead">BridgeWork giao cho sinh viên những task thật, nhỏ, làm được ngay, có PL review trên sản phẩm. Không thêm lời khuyên — chỉ thêm một việc thật để bạn làm trọn, trong 2–4 tuần cùng một doanh nghiệp thật.</p>
      <div class="row"><a class="btn lg" href="#/tasks">Tìm task / Vào danh sách chờ</a><a class="btn lg secondary" href="#/sme">Gửi nhu cầu dự án</a></div>
    </div>
    <figure class="board" aria-label="Minh họa: Hải, Project Lead, vừa chốt đội cho một task">
      <article class="tk tk-front">
        <span class="pin" aria-hidden="true"></span>
        <div class="spread"><span class="code">BW-T001</span><span class="small muted">3 tuần · online</span></div>
        <h3>Chân dung khách Gen Z &amp; kế hoạch nội dung</h3>
        <ul class="slots">
          <li><span class="av">MA</span><span><strong>Market Researcher</strong><br><span class="small muted">8 giờ/tuần</span></span><span class="ok" aria-label="đã xác nhận">✓</span></li>
          <li><span class="av">TH</span><span><strong>Content Strategist</strong><br><span class="small muted">8 giờ/tuần</span></span><span class="ok" aria-label="đã xác nhận">✓</span></li>
        </ul>
        <div class="small">Check-in chung: <strong>Thứ 4 tối</strong></div>
        <span class="stamp done big">Đã chốt</span>
      </article>
      <p class="bubble-hai"><strong>Hải · PL của bạn</strong><br>Task nè! Làm xong là mình vỗ tay.</p>
      <img class="hai-img" src="brand/hai.webp" width="627" height="640" alt="Hải, hải cẩu vàng đeo thẻ PL, giơ phiếu task BridgeWork">
      <figcaption class="small muted">Minh họa với dữ liệu mẫu</figcaption>
    </figure>
  </div></section>

  <section class="band"><div class="wrap stack">
    <div class="spread"><h2 style="margin:0">Hải · PL của bạn</h2><span class="quote-hai">"Task nè! Làm xong là mình vỗ tay."</span></div>
    <p class="muted" style="margin:0">Từng chỉ "biểu diễn" để được vỗ tay. Giờ Hải giao bạn chuyến bơi thật đầu tiên.</p>
    <ul class="promises"><li>Tin bạn trước</li><li>Giao task rõ ràng</li><li>Review sản phẩm, không phán xét</li><li>Vỗ tay khi bạn DONE</li></ul>
  </div></section>

  <section class="band alt"><div class="wrap stack">
    <h2>Sinh viên đi qua 4 bước</h2>
    <div class="steps">
      <div class="card"><h3>Vào danh sách chờ</h3><p class="small">Cho biết mảng muốn thử, kỹ năng làm được, giờ rảnh và buổi check-in.</p></div>
      <div class="card"><h3>Ứng tuyển một vai</h3><p class="small">Chọn task trên Hot Tasks, làm mini-task ngắn gắn với vai đó.</p></div>
      <div class="card"><h3>PL review & mời</h3><p class="small">PL xem minh chứng theo 3 tiêu chí và báo lý do — phù hợp, cần trao đổi hoặc chưa phù hợp.</p></div>
      <div class="card"><h3>Chốt đội & làm</h3><p class="small">Bạn và doanh nghiệp cùng xác nhận. Kết thúc có hồ sơ Proof-of-Work. <a href="#/proof">Xem ví dụ</a></p></div>
    </div>
  </div></section>

  <section class="band"><div class="wrap stack">
    <div class="spread"><h2>Hot Tasks</h2><a href="#/tasks">Xem tất cả →</a></div>
    ${tasks.length ? html`<div class="grid g3">${tasks.slice(0, 3).map(taskCard)}</div>` : html`<div class="empty">Chưa có task đang mở. <a href="#/waitlist">Vào danh sách chờ</a> để được báo khi có task mới.</div>`}
  </div></section>

  <section class="band alt"><div class="wrap grid g2">
    <div class="stack"><h2>Doanh nghiệp gửi nhu cầu, PL lo phần còn lại</h2>
      <p>Anh/chị cho biết muốn nhận <strong>sản phẩm gì</strong>, có <strong>dữ liệu/tài liệu gì</strong> và có <strong>hạn chót cứng</strong> hay cần làm tại chỗ không. PL chốt brief cùng anh/chị trước khi mở tuyển. Việc dài hơn 4 tuần sẽ được tư vấn chia chặng.</p>
      <div><a class="btn" href="#/sme">Gửi nhu cầu dự án</a></div></div>
    <div class="stack"><h3>9 mảng BridgeWork đang ghép</h3><div class="areas">${AREAS.map(a => chip(a.label))}</div></div>
  </div></section>

  <section class="band"><div class="wrap stack" style="max-width:760px">
    <h2>Câu hỏi thường gặp</h2>
    <details class="card flat"><summary>Một task kéo dài bao lâu?</summary><p>2–4 tuần, có mốc review mỗi tuần và một buổi check-in cố định.</p></details>
    <details class="card flat"><summary>Có thù lao không?</summary><p>Mỗi task ghi rõ thù lao khi đã được xác nhận với doanh nghiệp. Khi chưa xác nhận, trang task ghi "Đang xác nhận".</p></details>
    <details class="card flat"><summary>Chưa biết mình hợp mảng nào?</summary><p>Tích "Chưa rõ, cần tư vấn" trong form danh sách chờ, PL sẽ liên hệ.</p></details>
    <p class="small muted">Nội dung trang chủ là bản nháp — nhóm sẽ thay bằng nội dung chính thức.</p>
  </div></section>`;
}

// ---- tasks --------------------------------------------------------------------------
export async function tasks({ query }) {
  const area = query.area || '';
  const list = await api('GET', '/api/tasks' + (area ? `?area=${encodeURIComponent(area)}` : ''));
  return html`<div class="wrap stack" style="padding-top:32px">
    <h1>Hot Tasks</h1>
    <p class="muted">Task 2–4 tuần đang mở. Mỗi task ghi rõ đầu ra, vai trò, lịch và hạn ứng tuyển.</p>
    <nav class="row" aria-label="Lọc theo mảng">
      <a class="chip ${area ? '' : 'navy'}" href="#/tasks">Tất cả</a>
      ${AREAS.map(a => html`<a class="chip ${area === a.id ? 'navy' : ''}" href="#/tasks?area=${a.id}">${a.label}</a>`)}
    </nav>
    ${list.length ? html`<div class="grid g3">${list.map(taskCard)}</div>`
      : html`<div class="empty">Chưa có task ${area ? `mảng ${areaLabel(area)} ` : ''}đang mở.<br><a href="#/waitlist">Vào danh sách chờ</a> — PL sẽ mời khi có task hợp với bạn.</div>`}
  </div>`;
}

export async function taskDetail({ params }) {
  const t = await api('GET', `/api/tasks/${encodeURIComponent(params.id)}`);
  return html`<div class="wrap stack" style="padding-top:32px">
    <a href="#/tasks">← Hot Tasks</a>
    <div class="spread"><span class="mono">${t.id}</span>${phaseChip(t.phase)}</div>
    <h1>${t.title}${sample(t.is_sample)}</h1>
    <div class="grid g2">
      <div class="card stack">
        <h2>Đầu ra</h2><p class="pre">${t.deliverables}</p>
        ${t.objective ? html`<h3>Mục tiêu</h3><p>${t.objective}</p>` : ''}
        ${t.acceptance ? html`<h3>Tiêu chí nghiệm thu</h3><p class="pre">${t.acceptance}</p>` : ''}
        ${t.review_milestones ? html`<h3>Mốc review</h3><p class="pre">${t.review_milestones}</p>` : ''}
      </div>
      <div class="card paper"><dl class="kv">
        <dt>Mảng</dt><dd>${areaLabel(t.area)}</dd>
        <dt>Bắt đầu</dt><dd>${fmtDate(t.start_date)}${t.dates_confirmed ? '' : html` <span class="chip warn">dự kiến</span>`}</dd>
        <dt>Thời lượng</dt><dd>${t.duration_weeks} tuần</dd>
        <dt>Hình thức</dt><dd>${modeLabel(t.mode)}${t.location ? ` · ${t.location}` : ''}</dd>
        <dt>Check-in</dt><dd>${slotLabel(t.checkin_slot)} hằng tuần</dd>
        <dt>Hạn ứng tuyển</dt><dd><strong>${fmtDate(t.apply_deadline)}</strong></dd>
        <dt>Thù lao</dt><dd>${t.compensation ? t.compensation : html`<span class="chip warn">Đang xác nhận</span>`}</dd>
      </dl></div>
    </div>
    <h2>Vai trò</h2>
    <div class="grid g2">${t.roles.map(r => html`<div class="card stack">
      <div class="spread"><h3>${r.name}</h3>${r.open ? chip(`${r.slots} chỗ`, 'navy') : chip('Đã đủ người', 'ok')}</div>
      <dl class="kv small"><dt>Đầu ra</dt><dd>${r.deliverable}</dd><dt>Kỹ năng tối thiểu</dt><dd>${(r.min_skills || []).map(areaLabel).join(', ')}</dd><dt>Giờ/tuần</dt><dd>${r.hours_per_week} giờ</dd></dl>
      <details><summary>Mini-task</summary><p class="small pre">${r.mini_task}</p></details>
      ${r.open ? html`<div><a class="btn" href="#/apply/${t.id}?role=${r.id}">Ứng tuyển vai ${r.name}</a></div>` : ''}
    </div>`)}</div>
  </div>`;
}

// ---- forms --------------------------------------------------------------------------
function done(title, body) {
  return html`<div class="wrap" style="padding-top:40px;max-width:720px"><div class="card stack">
    <span class="stamp done">Đã nhận</span><h1>${title}</h1>${body}</div></div>`;
}
function setMain(content) { document.getElementById('main').innerHTML = String(content); window.scrollTo(0, 0); }

export async function waitlist() {
  onSubmit('waitlist', async data => {
    const r = await api('POST', '/api/waitlist', data);
    setMain(done('Bạn đã vào danh sách chờ', html`
      <p>Mã hồ sơ: <span class="mono">${r.id}</span>${r.updated ? ' — email này đã có hồ sơ, chúng tôi đã cập nhật thông tin mới.' : ''}</p>
      <p>PL sẽ mời bạn khi có task hợp mảng, kỹ năng và lịch. Trong lúc chờ, bạn có thể ứng tuyển trực tiếp trên Hot Tasks.</p>
      <div class="row"><a class="btn" href="#/tasks">Xem Hot Tasks</a><a class="btn secondary" href="#/signup">Tạo tài khoản để theo dõi lời mời</a></div>`));
  });
  return html`<div class="wrap" style="padding-top:32px;max-width:820px">
    <h1>Vào danh sách chờ</h1>
    <p class="muted">Khoảng 5 phút. Lịch và giờ càng rõ, PL càng mời đúng task.</p>
    <form data-form="waitlist" class="stack" novalidate>
      <fieldset class="stack"><legend>Thông tin liên hệ</legend>
        <div class="grid g2">${input('full_name', 'Họ tên', { req: true })}${input('email', 'Email', { type: 'email', req: true })}</div>
        <div class="grid g2">${input('zalo', 'Zalo / số điện thoại', { type: 'tel' })}${input('school', 'Trường', { req: true })}</div>
        <div class="grid g2">${input('major', 'Ngành')}${select('year', 'Năm học', YEARS.map(y => ({ id: y, label: y })))}</div>
      </fieldset>
      <fieldset class="stack"><legend>Mảng & kỹ năng</legend>
        ${checks('areas', 'Mảng muốn thử', AREAS, [], { hint: 'tối đa 2' })}
        ${checkbox('needs_advice', 'Chưa rõ, cần tư vấn')}
        ${checks('skills', 'Kỹ năng có thể làm ngay', AREAS, [], { hint: 'mảng bạn đã có sản phẩm hoặc kinh nghiệm — dùng khi review vai trò' })}
        ${textarea('experience', 'Kinh nghiệm hoặc sản phẩm từng làm', { rows: 3 })}
        ${input('evidence_url', 'Link minh chứng', { type: 'url', hint: 'không bắt buộc: portfolio, Drive, bài viết…' })}
      </fieldset>
      <fieldset class="stack"><legend>Lịch</legend>
        <div class="grid g2">${input('available_from', 'Có thể bắt đầu từ ngày', { type: 'date' })}${input('hours_per_week', 'Số giờ cam kết mỗi tuần', { type: 'number', attrs: 'min="1" max="40" inputmode="numeric"', hint: 'một con số, ví dụ 8' })}</div>
        ${slotGrid('checkin_slots', 'Buổi có thể check-in hằng tuần', [], { hint: 'chọn mọi buổi bạn rảnh' })}
        ${radios('mode', 'Hình thức làm việc', MODES)}
      </fieldset>
      <fieldset class="stack"><legend>Góp ý (không bắt buộc)</legend>
        ${textarea('challenges', 'Bạn gặp khó khăn gì khi tìm thực tập?', { rows: 3 })}
      </fieldset>
      <div><button class="btn lg" type="submit">Gửi đăng ký</button></div>
    </form></div>`;
}

export async function smeForm() {
  onSubmit('sme', async data => {
    const r = await api('POST', '/api/sme-requests', data);
    setMain(done('Đã nhận nhu cầu của anh/chị', html`
      <p>Mã yêu cầu: <span class="mono">${r.id}</span>.</p>
      <p>PL sẽ liên hệ để chốt brief: mục tiêu, đầu ra, tài liệu đầu vào, tiêu chí nghiệm thu và mốc review. Task chỉ mở tuyển sau khi anh/chị xác nhận brief.</p>
      <div class="row"><a class="btn secondary" href="#/signup">Tạo tài khoản để xác nhận brief online</a><a href="#/">Về trang chủ</a></div>`));
  });
  onChange('duration', el => {
    document.getElementById('dur-note').hidden = !['gt4w', 'unsure'].includes(el.value);
  });
  return html`<div class="wrap" style="padding-top:32px;max-width:820px">
    <h1>Gửi nhu cầu dự án</h1>
    <p class="muted">Dành cho SME và startup. PL sẽ chốt phần còn lại của brief cùng anh/chị.</p>
    <form data-form="sme" class="stack" novalidate>
      <fieldset class="stack"><legend>Doanh nghiệp & đầu mối</legend>
        <div class="grid g2">${input('company_name', 'Tên doanh nghiệp', { req: true })}${input('contact_name', 'Người liên hệ', { req: true })}</div>
        <div class="grid g2">${input('contact_email', 'Email', { type: 'email', req: true })}${input('contact_phone', 'Số điện thoại / Zalo', { type: 'tel' })}</div>
      </fieldset>
      <fieldset class="stack"><legend>Nhu cầu</legend>
        ${select('area', 'Nhóm đầu việc', AREAS, { req: true })}
        ${textarea('description', 'Mô tả nhu cầu', { req: true, hint: 'đang gặp vấn đề gì, muốn đạt điều gì' })}
        ${textarea('desired_output', 'Anh/chị muốn nhận sản phẩm nào?', { req: true, rows: 3, hint: 'ví dụ: báo cáo, bộ nội dung, dashboard' })}
        ${textarea('available_inputs', 'Dữ liệu / tài liệu có thể cung cấp', { rows: 3 })}
        <div class="grid g2">${input('hard_deadline', 'Hạn chót cứng (nếu có)', { hint: 'ví dụ: trước Tết' })}<div class="field"><span class="label">Địa điểm</span>${checkbox('onsite_required', 'Cần làm tại chỗ một phần thời gian')}</div></div>
      </fieldset>
      <fieldset class="stack"><legend>Thời gian & ngân sách</legend>
        <div class="grid g2">${input('start_date', 'Ngày bắt đầu dự kiến', { type: 'date' })}
          <div class="field"><label for="dur">Thời lượng *</label><select id="dur" name="duration" data-change="duration" required><option value="">— Chọn —</option>${DURATIONS.map(d => html`<option value="${d.id}">${d.label}</option>`)}</select></div></div>
        <p id="dur-note" class="notice warn small" hidden>BridgeWork làm dự án 2–4 tuần. Với việc dài hơn hoặc chưa rõ, PL sẽ tư vấn chia thành nhiều chặng.</p>
        <div class="grid g2">${input('budget_range', 'Khoảng ngân sách', { hint: 'chỉ PL xem' })}${select('hiring_after', 'Có nhu cầu tuyển sau dự án?', [{ id: 'co', label: 'Có' }, { id: 'khong', label: 'Không' }, { id: 'chua-ro', label: 'Chưa rõ' }], { value: 'chua-ro' })}</div>
      </fieldset>
      <div><button class="btn lg" type="submit">Gửi nhu cầu</button></div>
    </form></div>`;
}

export async function apply({ params, query }) {
  const t = await api('GET', `/api/tasks/${encodeURIComponent(params.id)}`);
  const open = t.roles.filter(r => r.open);
  if (!open.length) return html`<div class="wrap" style="padding-top:40px"><div class="empty">Task <span class="mono">${t.id}</span> đã đủ người cho mọi vai. <a href="#/tasks">Xem task khác</a></div></div>`;
  let me = null;
  if (state.user && state.user.role === 'student') { try { me = (await api('GET', '/api/me/student')).student; } catch { me = null; } }
  const roleId = open.some(r => r.id === query.role) ? query.role : open[0].id;
  const miniTask = id => { const r = open.find(x => x.id === id); return r ? html`<div class="notice"><strong>Mini-task — ${r.name}</strong><p class="pre" style="margin:6px 0 0">${r.mini_task}</p><p class="small muted" style="margin:6px 0 0">Đầu ra của vai: ${r.deliverable} · ${r.hours_per_week} giờ/tuần</p></div>` : ''; };
  onChange('role', el => { document.getElementById('mini').innerHTML = String(miniTask(el.value)); });
  onSubmit('apply', async data => {
    const r = await api('POST', '/api/applications', { ...data, task_id: t.id });
    setMain(done('Đã nhận đơn ứng tuyển', html`
      <p>Mã đơn: <span class="mono">${r.id}</span> · Task <span class="mono">${t.id}</span>.</p>
      ${r.duplicate ? html`<p class="notice warn">Bạn đã nộp vai này trước đó. PL sẽ xem cả hai đơn và giữ bản phù hợp.</p>` : ''}
      ${r.missing && r.missing.length ? html`<p class="notice">Hồ sơ của bạn còn thiếu: ${r.missing.join(', ')}. <a href="#/waitlist">Bổ sung qua form danh sách chờ</a> (cùng email) để PL kiểm tra lịch nhanh hơn.</p>` : ''}
      <p>PL review theo 3 tiêu chí: hiểu đầu ra, có cách bắt đầu hợp lý, biết tự kiểm tra chất lượng — và báo kết quả kèm lý do.</p>
      <a class="btn secondary" href="#/tasks">Xem task khác</a>`));
  });
  return html`<div class="wrap" style="padding-top:32px;max-width:820px">
    <a href="#/tasks/${t.id}">← ${t.title}</a>
    <h1>Ứng tuyển <span class="mono" style="font-size:.6em">${t.id}</span></h1>
    <form data-form="apply" class="stack" novalidate>
      <div class="field"><label for="role">Vai trò *</label><select id="role" name="role_id" data-change="role">${open.map(r => html`<option value="${r.id}" ${r.id === roleId ? raw('selected') : ''}>${r.name} — ${r.hours_per_week} giờ/tuần</option>`)}</select></div>
      <div id="mini">${miniTask(roleId)}</div>
      ${textarea('mini_task_answer', 'Câu trả lời mini-task', { req: true, rows: 6 })}
      <fieldset class="stack"><legend>Thông tin của bạn</legend>
        ${me ? html`<p class="small muted">Điền sẵn từ hồ sơ <span class="mono">${me.id}</span>.</p>` : html`<p class="small muted">Đã vào danh sách chờ? Dùng đúng email đó để PL nối với hồ sơ có sẵn.</p>`}
        <div class="grid g2">${input('full_name', 'Họ tên', { req: true, value: me?.full_name })}${input('email', 'Email', { type: 'email', req: true, value: me?.email })}</div>
        <div class="grid g2">${input('school', 'Trường', { value: me?.school })}${input('major', 'Ngành', { value: me?.major })}</div>
        <div class="grid g2">${select('year', 'Năm học', YEARS.map(y => ({ id: y, label: y })), { value: me?.year })}${input('zalo', 'Zalo', { value: me?.zalo })}</div>
        ${input('evidence_url', 'CV hoặc link sản phẩm', { type: 'url', value: me?.evidence_url })}
        ${textarea('motivation', 'Vì sao bạn chọn vai này?', { rows: 3 })}
      </fieldset>
      <fieldset class="confirm-list"><legend>Xác nhận lịch & thù lao của task</legend>
        <label><input type="checkbox" name="confirm_schedule"> Tôi bắt đầu được từ ${fmtDate(t.start_date)} và theo đủ ${t.duration_weeks} tuần.</label>
        <label><input type="checkbox" name="confirm_hours"> Tôi dành đủ số giờ/tuần của vai đã chọn.</label>
        <label><input type="checkbox" name="confirm_checkin"> Tôi tham gia check-in ${slotLabel(t.checkin_slot)} hằng tuần (${modeLabel(t.mode)}).</label>
        <label><input type="checkbox" name="confirm_compensation"> Tôi đã đọc thù lao: ${t.compensation || 'đang xác nhận — PL sẽ báo trước khi chốt đội'}.</label>
      </fieldset>
      <div><button class="btn lg" type="submit">Gửi đơn</button></div>
    </form></div>`;
}

// ---- proof-of-work example (sample data) ---------------------------------------------
export async function proof() {
  return html`<div class="wrap stack" style="padding-top:32px;max-width:900px">
    <p class="small muted">Ví dụ minh họa — dữ liệu mẫu</p>
    <h1>Sau khi ghép đội</h1>
    <p>Đội nhận milestone, được PL review hằng tuần, doanh nghiệp nghiệm thu, và mỗi bạn nhận một hồ sơ <strong>Verified Proof-of-Work</strong>.</p>
    <div class="flow" aria-label="Các bước sau khi ghép"><span class="done">Đã chốt đội</span><i>→</i><span class="done">Milestone tuần 1</span><i>→</i><span class="done">Review</span><i>→</i><span class="done">Milestone tuần 2–3</span><i>→</i><span class="done">Nghiệm thu</span><i>→</i><span class="on">Proof-of-Work</span></div>
    <div class="grid g2">
      <div class="card stack"><h2>Milestone & review</h2>
        <ul class="timeline">
          <li><strong>Tuần 1</strong> — Sơ đồ quy trình giao hàng hiện tại. <span class="chip ok">Đạt</span><br><span class="muted">PL: cần thêm thời gian chờ ở kho.</span></li>
          <li><strong>Tuần 2</strong> — Phân tích log 1 tháng theo khung giờ. <span class="chip ok">Đạt</span></li>
          <li><strong>Tuần 3</strong> — 3 đề xuất cải tiến có số liệu. <span class="chip ok">SME nghiệm thu</span></li>
        </ul></div>
      <div class="card paper stack" style="border-width:2px">
        <div class="spread"><strong>Verified Proof-of-Work</strong><span class="stamp done">Verified</span></div>
        <div><span class="mono">BW-T101</span> · Tìm nút thắt giao hàng nội thành <span class="chip sample">Mẫu</span></div>
        <dl class="kv small">
          <dt>Thành viên</dt><dd>Bùi Đức Long — Process Analyst</dd>
          <dt>Sản phẩm</dt><dd>Sơ đồ quy trình 2 trang; báo cáo nút thắt; 3 đề xuất</dd>
          <dt>Đóng góp cá nhân</dt><dd>Phỏng vấn 6 tài xế, vẽ quy trình, đề xuất gom đơn theo cụm quận</dd>
          <dt>Nhận xét SME</dt><dd>"Chỉ ra được điểm nghẽn ở khâu soạn hàng mà chúng tôi chưa thấy." — Anh Tuấn (mẫu)</dd>
          <dt>Nhận xét PL</dt><dd>Chủ động hỏi đúng người, báo cáo đúng hạn cả 3 mốc.</dd>
        </dl>
      </div>
    </div>
    <p class="small muted">Trang này minh họa đầu ra sau ghép đội; phần quản lý milestone và nghiệm thu chưa nằm trong bản đầu.</p>
  </div>`;
}

// ---- auth -----------------------------------------------------------------------------
export async function login({ query }) {
  onSubmit('login', async data => {
    await api('POST', '/api/auth/login', data);
    await refreshUser();
    toast(`Xin chào ${state.user.name}`);
    go(query.next && query.next.startsWith('/') ? query.next : state.user.role === 'pl' ? '/admin' : '/me');
  });
  const demo = state.meta && state.meta.demoEnabled;
  return html`<div class="wrap grid g2" style="padding-top:40px;max-width:900px">
    <div class="card stack"><h1>Đăng nhập</h1>
      <form data-form="login" class="stack">
        ${input('email', 'Email', { type: 'email', req: true, attrs: 'autocomplete="username"' })}
        ${input('password', 'Mật khẩu', { type: 'password', req: true, attrs: 'autocomplete="current-password"' })}
        <button class="btn" type="submit">Đăng nhập</button>
      </form>
      <p class="small">Chưa có tài khoản? <a href="#/signup">Tạo tài khoản sinh viên hoặc doanh nghiệp</a></p></div>
    ${demo ? html`<div class="card paper stack"><h2>Tài khoản demo</h2><p class="small">Mật khẩu chung: <span class="mono">${DEMO_PASSWORD}</span></p>
      <ul class="small" style="padding-left:18px;margin:0">${DEMO_ACCOUNTS.map(a => html`<li><strong>${a.label}</strong>: <span class="mono">${a.email}</span></li>`)}</ul>
      <p class="small muted">Hoặc bấm vai trên thanh vàng ở đầu trang.</p></div>` : ''}
  </div>`;
}

export async function signup() {
  onSubmit('signup', async data => {
    await api('POST', '/api/auth/signup', data);
    await refreshUser();
    toast('Đã tạo tài khoản');
    go('/me');
  });
  return html`<div class="wrap" style="padding-top:40px;max-width:560px"><div class="card stack">
    <h1>Tạo tài khoản</h1>
    <p class="small muted">Dùng đúng email bạn đã điền trong form — tài khoản sẽ tự nối với hồ sơ hoặc yêu cầu đã gửi.</p>
    <form data-form="signup" class="stack" novalidate>
      ${radios('role', 'Bạn là', [{ id: 'student', label: 'Sinh viên' }, { id: 'sme', label: 'Doanh nghiệp' }], 'student')}
      ${input('name', 'Tên hiển thị', { req: true })}
      ${input('email', 'Email', { type: 'email', req: true, attrs: 'autocomplete="email"' })}
      ${input('password', 'Mật khẩu', { type: 'password', req: true, hint: 'ít nhất 8 ký tự', attrs: 'autocomplete="new-password"' })}
      <button class="btn" type="submit">Tạo tài khoản</button>
    </form></div></div>`;
}
