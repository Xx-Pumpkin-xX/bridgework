// Demo data. Scenarios are built by calling the real API handlers (dispatch), so a
// scenario can never reach a state the real system could not reach.
//   start    — F&B request just arrived; two other sample tasks exist
//   matching — F&B task open, two Content applicants proposed, Research missing
//   locked   — Research added, everyone confirmed, team "Đã chốt"
// Every person, company and figure here is sample data (is_sample / "mẫu").

import { dispatch } from './service.js';

export const DEMO_PASSWORD = 'demo1234';
export const DEMO_ACCOUNTS = [
  { email: 'pl@bridgework.demo', role: 'pl', name: 'Hải (PL demo)', label: 'Project Lead' },
  { email: 'sme@bridgework.demo', role: 'sme', name: 'Chị Lan — Tiệm cà phê Mẫu', label: 'SME (F&B)' },
  { email: 'minhanh@bridgework.demo', role: 'student', name: 'Trần Minh Anh', label: 'Sinh viên — Research' },
  { email: 'thuha@bridgework.demo', role: 'student', name: 'Nguyễn Thu Hà', label: 'Sinh viên — Content' },
];

const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

const STUDENTS = (t) => [
  { full_name: 'Nguyễn Thu Hà', email: 'thuha@bridgework.demo', school: 'ĐH Kinh tế Quốc dân (mẫu)', major: 'Marketing', year: 'Năm 3', areas: ['marketing'], skills: ['marketing'], available_from: t, hours_per_week: 10, checkin_slots: ['T4-toi', 'T7-sang'], mode: 'online', experience: 'Viết content fanpage CLB 1 năm; lịch đăng 3 tháng.', evidence_url: 'https://example.com/portfolio-thuha' },
  { full_name: 'Lê Quốc Bảo', email: 'quocbao@example.com', school: 'ĐH Ngoại thương (mẫu)', major: 'Truyền thông', year: 'Năm 2', areas: ['marketing', 'product'], skills: ['marketing'], available_from: t, hours_per_week: 8, checkin_slots: ['T4-toi'], mode: 'hybrid', experience: 'Quay dựng TikTok cho shop online của gia đình.' },
  { full_name: 'Trần Minh Anh', email: 'minhanh@bridgework.demo', school: 'ĐH Bách khoa Hà Nội (mẫu)', major: 'Quản trị kinh doanh', year: 'Năm 3', areas: ['research'], skills: ['research', 'data'], available_from: t, hours_per_week: 10, checkin_slots: ['T4-toi', 'T6-toi'], mode: 'online', experience: 'Khảo sát 120 sinh viên về thói quen cà phê cho môn Nghiên cứu thị trường.', evidence_url: 'https://example.com/khao-sat-minhanh' },
  { full_name: 'Phạm Gia Huy', email: 'giahuy@example.com', school: 'ĐH Thương mại (mẫu)', major: 'Kinh doanh quốc tế', year: 'Năm 2', areas: ['research'], skills: [], available_from: t, hours_per_week: null, checkin_slots: ['T4-toi'], mode: 'online' },
  { full_name: 'Võ Ngọc Linh', email: 'ngoclinh@example.com', school: 'ĐH Kinh tế TP.HCM (mẫu)', major: 'Marketing', year: 'Năm 4', areas: ['research'], skills: ['research'], available_from: t, hours_per_week: 5, checkin_slots: ['T4-toi'], mode: 'online' },
  { full_name: 'Đặng Khánh Vy', email: 'khanhvy@example.com', school: 'Học viện Ngân hàng (mẫu)', major: 'Tài chính', year: 'Năm 3', areas: ['research', 'marketing'], skills: ['research'], available_from: t, hours_per_week: 12, checkin_slots: ['T2-toi'], mode: 'online' },
  { full_name: 'Bùi Đức Long', email: 'duclong@example.com', school: 'ĐH Giao thông Vận tải (mẫu)', major: 'Logistics', year: 'Năm 4', areas: ['logistics'], skills: ['logistics', 'research'], available_from: t, hours_per_week: 12, checkin_slots: ['T4-toi', 'T5-toi'], mode: 'hybrid' },
  { full_name: 'Hoàng Mai Phương', email: 'maiphuong@example.com', school: 'ĐH Kinh tế Quốc dân (mẫu)', major: 'Hệ thống thông tin', year: 'Năm 3', areas: ['data'], skills: ['data'], available_from: t, hours_per_week: 10, checkin_slots: ['T5-toi'], mode: 'online' },
  { full_name: 'Ngô Thanh Tâm', email: 'thanhtam@example.com', school: 'ĐH Mở (mẫu)', major: 'Quản trị kinh doanh', year: 'Năm 1', areas: [], skills: [], needs_advice: true, hours_per_week: 5, hours_confirmed: false, checkin_slots: [], mode: '', source: 'import CSV' },
  { full_name: 'Lý Tuấn Kiệt', email: 'tuankiet@example.com', school: 'ĐH FPT (mẫu)', major: 'Khoa học dữ liệu', year: 'Năm 3', areas: ['data', 'product'], skills: ['data', 'product'], available_from: t, hours_per_week: 12, checkin_slots: ['T4-toi', 'T5-toi'], mode: 'online' },
];

export function seed(store, auth, scenario = 'start') {
  store.reset();
  const t0 = store.now().slice(0, 10);
  const start = addDays(t0, 10), deadline = addDays(t0, 7);
  const pl = { email: 'pl@bridgework.demo', role: 'pl' };
  const call = (method, path, body = {}, user = pl) => {
    const res = dispatch(method, path, { store, user, body, query: {}, auth: { hash: auth.hash, verify: auth.verify, startSession() {}, endSession() {} }, demoEnabled: true, seed: () => {} });
    if (res.status !== 200) throw new Error(`seed ${method} ${path} → ${res.status} ${JSON.stringify(res.body)}`);
    return res.body;
  };

  // 1. SME request for the demo case arrives through the public form (REQ-001)
  call('POST', '/api/sme-requests', {
    company_name: 'Tiệm cà phê Mẫu (F&B demo)', contact_name: 'Chị Lan (mẫu)', contact_email: 'sme@bridgework.demo', contact_phone: '',
    area: 'research', description: 'Quán mới mở chi nhánh gần các trường đại học, lượng khách sinh viên thấp hơn dự kiến. Muốn hiểu khách Gen Z và có kế hoạch nội dung cho fanpage.',
    desired_output: 'Chân dung khách hàng Gen Z, phân tích 3–5 đối thủ quanh trường, kế hoạch nội dung 4 tuần', available_inputs: 'Doanh thu theo khung giờ 2 tháng gần nhất, menu, ảnh quán, fanpage hiện tại',
    hard_deadline: '', onsite_required: false, start_date: start, duration: '3w', budget_range: '(SME chưa cung cấp)', hiring_after: 'chua-ro',
  }, null);

  // 2. Students (sample profiles)
  for (const s of STUDENTS(t0)) {
    const { hours_confirmed, needs_advice, source, ...rest } = s;
    const st = store.insert('students', { areas: [], skills: [], checkin_slots: [], ...rest, hours_confirmed: hours_confirmed ?? rest.hours_per_week != null, needs_advice: !!needs_advice, source: source || 'mẫu', schedule_updated_at: store.now(), is_sample: true });
    void st;
  }
  const sid = email => store.find('students', { email })[0].id;

  // 3. Accounts
  const company1 = store.find('companies', { contact_email: 'sme@bridgework.demo' })[0];
  const demoHash = auth.hash(DEMO_PASSWORD); // one hash for all demo accounts: hashing is the costly step on small hosts
  for (const a of DEMO_ACCOUNTS) {
    store.insert('users', { email: a.email, role: a.role, name: a.name, password_hash: demoHash, is_demo: true,
      student_id: a.role === 'student' ? sid(a.email) : '', company_id: a.role === 'sme' ? company1.id : '' });
  }

  // 4. Two other sample SMEs, each walked through the real flow.
  //    They take ids BW-T101/BW-T102 so the F&B demo case gets BW-T001 later.
  setCounter(store, 'tasks', 100);
  const sampleTask = (req, brief, roles) => {
    const r = call('POST', '/api/sme-requests', req, null);
    const t = call('POST', `/api/admin/requests/${r.id}/task`);
    call('PUT', `/api/admin/tasks/${t.id}`, brief);
    for (const role of roles) call('POST', `/api/admin/tasks/${t.id}/roles`, role);
    call('POST', `/api/admin/tasks/${t.id}/send-to-sme`);
    const smeUser = { email: req.contact_email, role: 'sme', company_id: store.find('companies', { contact_email: req.contact_email })[0].id };
    call('POST', `/api/me/tasks/${t.id}/confirm-brief`, { answer: 'dong-y' }, smeUser);
    call('POST', `/api/admin/tasks/${t.id}/open`);
    return { task: t, smeUser };
  };
  const common = { review_milestones: 'Cuối tuần 1: bản nháp · Cuối tuần 2: bản hoàn chỉnh', inputs: 'Dữ liệu SME cung cấp (mẫu)', acceptance: 'SME duyệt theo checklist trong brief', mode: 'online', compensation: '(mẫu) Chờ nhóm xác nhận', compensation_confirmed: false };

  const logi = sampleTask(
    { company_name: 'Giao vận Mẫu (demo)', contact_name: 'Anh Tuấn (mẫu)', contact_email: 'giaovan@example.com', area: 'logistics', description: 'Đơn giao nội thành hay trễ vào giờ cao điểm, chưa biết nút thắt nằm ở khâu nào.', desired_output: 'Sơ đồ quy trình hiện tại và 3 đề xuất cải tiến có số liệu', available_inputs: 'Log đơn hàng 1 tháng', start_date: addDays(t0, -3), duration: '3w' },
    { ...common, title: 'Tìm nút thắt giao hàng nội thành (mẫu)', area: 'logistics', objective: 'Giảm tỷ lệ đơn trễ giờ cao điểm', deliverables: 'Sơ đồ quy trình, báo cáo nút thắt, 3 đề xuất', approver: 'Anh Tuấn (mẫu)', start_date: addDays(t0, -3), duration_weeks: 3, checkin_slot: 'T4-toi', apply_deadline: addDays(t0, -5) },
    [
      { name: 'Process Analyst', area: 'logistics', deliverable: 'Sơ đồ quy trình và điểm nghẽn', min_skills: ['logistics'], hours_per_week: 10, slots: 1, mini_task: 'Liệt kê 5 câu hỏi bạn sẽ hỏi tài xế giao hàng trong buổi đầu.' },
      { name: 'Data Analyst', area: 'data', deliverable: 'Phân tích log đơn hàng theo khung giờ', min_skills: ['data'], hours_per_week: 10, slots: 1, mini_task: 'Bạn sẽ kiểm tra chất lượng file log 1 tháng như thế nào?' },
    ]);
  // This sample task's deadline is already past; lift it while seeding its applications, restore after.
  store.update('tasks', logi.task.id, { apply_deadline: '' });
  const [rLog, rData] = store.find('roles', { task_id: logi.task.id }).sort((a, b) => a.sort - b.sort);
  const apply = (taskId, roleId, email, answer) => {
    const s = store.find('students', { email })[0];
    return call('POST', '/api/applications', { task_id: taskId, role_id: roleId, full_name: s.full_name, email, school: s.school, major: s.major, year: s.year, mini_task_answer: answer, confirm_schedule: true, confirm_hours: true, confirm_checkin: true, confirm_compensation: true }, null).id;
  };
  const review = (appId, result, reason) => call('POST', `/api/admin/applications/${appId}/review`, { c_output: true, c_start: true, c_quality: result === 'phu-hop', result, reason });
  const a1 = apply(logi.task.id, rLog.id, 'duclong@example.com', 'Tôi sẽ hỏi: khâu nào hay chờ lâu nhất, đơn trễ thường ở quận nào, giờ nào kẹt xe nhất, ai phân tuyến, có dùng app nào.');
  const a2 = apply(logi.task.id, rData.id, 'tuankiet@example.com', 'Kiểm tra thiếu dữ liệu theo cột, trùng mã đơn, thời gian âm hoặc bất thường, đối chiếu tổng đơn với báo cáo tháng.');
  review(a1, 'phu-hop', 'Câu hỏi bám đúng nút thắt, có ý tách theo khu vực và giờ.');
  review(a2, 'phu-hop', 'Có quy trình kiểm tra dữ liệu rõ ràng, biết đối chiếu nguồn.');
  call('POST', `/api/admin/tasks/${logi.task.id}/team/members`, { application_id: a1, kind: 'chinh' });
  call('POST', `/api/admin/tasks/${logi.task.id}/team/members`, { application_id: a2, kind: 'chinh' });
  const team2 = store.find('teams', { task_id: logi.task.id })[0];
  call('POST', `/api/admin/teams/${team2.id}/request-confirmation`);
  for (const m of store.find('team_members', { team_id: team2.id }))
    call('POST', `/api/me/team-members/${m.id}/confirm`, { answer: 'dong-y' }, { email: 'x', role: 'student', student_id: m.student_id });
  call('POST', `/api/me/teams/${team2.id}/confirm`, { answer: 'dong-y' }, logi.smeUser);
  store.update('tasks', logi.task.id, { apply_deadline: addDays(t0, -5) });

  const data = sampleTask(
    { company_name: 'Bán lẻ Mẫu (demo)', contact_name: 'Chị Hương (mẫu)', contact_email: 'banle@example.com', area: 'data', description: 'Ba cửa hàng nhỏ, đang ghi doanh thu bằng Excel rời rạc, muốn xem nhanh mặt hàng nào bán chạy theo tuần.', desired_output: 'Dashboard doanh thu theo cửa hàng và mặt hàng', available_inputs: 'File Excel doanh thu 6 tháng', start_date: addDays(t0, 12), duration: '2w' },
    { ...common, title: 'Dashboard doanh thu cho 3 cửa hàng (mẫu)', area: 'data', objective: 'Chủ cửa hàng xem doanh thu tuần trong 1 màn hình', deliverables: 'Dashboard + hướng dẫn cập nhật', approver: 'Chị Hương (mẫu)', start_date: addDays(t0, 12), duration_weeks: 2, checkin_slot: 'T5-toi', apply_deadline: addDays(t0, 8) },
    [{ name: 'Data Analyst', area: 'data', deliverable: 'Dashboard doanh thu và file hướng dẫn', min_skills: ['data'], hours_per_week: 8, slots: 1, mini_task: 'Bạn sẽ gộp 3 file Excel có tên cột khác nhau thế nào?' }]);
  const [rData3] = store.find('roles', { task_id: data.task.id });
  apply(data.task.id, rData3.id, 'maiphuong@example.com', 'Chuẩn hóa tên cột bằng bảng ánh xạ, gộp bằng Power Query, kiểm tra tổng doanh thu từng file trước và sau khi gộp.');

  // a second new request, flagged for advice (> 4 weeks)
  call('POST', '/api/sme-requests', { company_name: 'Nhà sách Mẫu (demo)', contact_name: 'Anh Phúc (mẫu)', contact_email: 'nhasach@example.com', area: 'bizdev', description: 'Muốn tìm thêm khách sỉ là trường học và trung tâm tiếng Anh trong khu vực.', desired_output: 'Danh sách khách tiềm năng và kịch bản tiếp cận', duration: 'gt4w' }, null);

  setCounter(store, 'tasks', 0);
  if (scenario === 'start') return counts(store);

  // ---- matching: the F&B request becomes an open task with two Content applicants
  const req1 = store.find('requests', { company_id: company1.id })[0];
  const t1 = call('POST', `/api/admin/requests/${req1.id}/task`);
  call('PUT', `/api/admin/tasks/${t1.id}`, {
    title: 'Chân dung khách Gen Z & kế hoạch nội dung (mẫu)', area: 'research',
    objective: 'Hiểu vì sao sinh viên quanh trường chưa ghé quán và có kế hoạch nội dung 4 tuần để kéo nhóm khách này',
    deliverables: '1) Chân dung khách Gen Z (2–3 persona) · 2) Bảng so sánh 3–5 đối thủ · 3) Kế hoạch nội dung 4 tuần',
    inputs: 'Doanh thu theo khung giờ 2 tháng, menu, ảnh quán, fanpage hiện tại',
    acceptance: 'Persona dựa trên ít nhất 30 phản hồi khảo sát; kế hoạch nội dung bám insight từ research; SME duyệt ở buổi review cuối',
    review_milestones: 'Cuối tuần 1: persona + đối thủ · Cuối tuần 2: insight & ý tưởng · Cuối tuần 3: kế hoạch hoàn chỉnh',
    approver: 'Chị Lan (mẫu)', start_date: start, duration_weeks: 3, mode: 'online', checkin_slot: 'T4-toi', apply_deadline: deadline,
    compensation: '(mẫu) Chờ nhóm xác nhận', compensation_confirmed: false, sme_budget: '(SME chưa cung cấp)',
  });
  call('POST', `/api/admin/tasks/${t1.id}/roles`, { name: 'Market Researcher', area: 'research', deliverable: 'Persona Gen Z và phân tích đối thủ', min_skills: ['research'], hours_per_week: 8, slots: 1, mini_task: 'Thiết kế 5 câu hỏi khảo sát để biết vì sao sinh viên chọn (hoặc không chọn) một quán cà phê gần trường. Bạn sẽ kiểm tra dữ liệu khảo sát có đáng tin không bằng cách nào?' });
  call('POST', `/api/admin/tasks/${t1.id}/roles`, { name: 'Content Strategist', area: 'marketing', deliverable: 'Kế hoạch nội dung 4 tuần dựa trên insight', min_skills: ['marketing'], hours_per_week: 8, slots: 1, mini_task: 'Giả sử research cho thấy sinh viên ghé quán để học nhóm. Đề xuất 3 ý tưởng bài đăng và cách bạn đo bài nào hiệu quả.' });
  call('POST', `/api/admin/tasks/${t1.id}/send-to-sme`);
  const smeUser = { email: 'sme@bridgework.demo', role: 'sme', company_id: company1.id };
  call('POST', `/api/me/tasks/${t1.id}/confirm-brief`, { answer: 'dong-y' }, smeUser);
  call('POST', `/api/admin/tasks/${t1.id}/open`);
  const [rRes, rCon] = store.find('roles', { task_id: t1.id }).sort((a, b) => a.sort - b.sort);
  const c1 = apply(t1.id, rCon.id, 'thuha@bridgework.demo', 'Ý tưởng: (1) "Góc học nhóm" — review chỗ ngồi, ổ cắm; (2) combo thi cử; (3) series hỏi đáp sinh viên. Đo bằng lượt lưu, check-in và mã giảm giá riêng từng bài.');
  const c2 = apply(t1.id, rCon.id, 'quocbao@example.com', 'Làm 3 video TikTok: tour góc học, thử đồ uống mới, phỏng vấn nhanh. Đo bằng view, lượt chia sẻ và hỏi khách đến từ đâu khi gọi món.');
  review(c1, 'phu-hop', 'Ý tưởng bám insight học nhóm, có cách đo bằng mã giảm giá riêng — kiểm chứng được.');
  review(c2, 'phu-hop', 'Mạnh video ngắn, có cách đo; phù hợp làm dự phòng cho vai Content.');
  call('POST', `/api/admin/tasks/${t1.id}/team/members`, { application_id: c1, kind: 'chinh' });
  call('POST', `/api/admin/tasks/${t1.id}/team/members`, { application_id: c2, kind: 'du-phong' });
  if (scenario === 'matching') return counts(store);

  // ---- locked: invite + Research applicant, confirmations from both sides
  const mid = sid('minhanh@bridgework.demo');
  call('POST', `/api/admin/roles/${rRes.id}/invite`, { student_id: mid, note: 'Có minh chứng khảo sát sinh viên, khớp lịch tối thứ 4.' });
  const r1 = apply(t1.id, rRes.id, 'minhanh@bridgework.demo', 'Câu hỏi: tần suất đi cà phê, lý do chọn quán (giá, chỗ ngồi, wifi, bạn bè), quán đang đi, điều khiến bỏ quán, kênh biết quán mới. Kiểm tra: câu hỏi bẫy, loại phản hồi quá nhanh, so tỷ lệ trường/năm học với tổng thể.');
  review(r1, 'phu-hop', 'Bộ câu hỏi bám đầu ra persona, có câu kiểm tra chất lượng dữ liệu; lịch khớp T4 tối.');
  call('POST', `/api/admin/tasks/${t1.id}/team/members`, { application_id: r1, kind: 'chinh' });
  const team1 = store.find('teams', { task_id: t1.id })[0];
  call('POST', `/api/admin/teams/${team1.id}/request-confirmation`);
  for (const m of store.find('team_members', { team_id: team1.id, kind: 'chinh' }))
    call('POST', `/api/me/team-members/${m.id}/confirm`, { answer: 'dong-y' }, { email: 'x', role: 'student', student_id: m.student_id });
  call('POST', `/api/me/teams/${team1.id}/confirm`, { answer: 'dong-y' }, smeUser);
  return counts(store);
}

function setCounter(store, table, value) {
  const id = `seq:${table}`;
  if (store.get('counters', id)) store.update('counters', id, { value });
  else store.insert('counters', { id, value });
}

export function counts(store) {
  const out = {};
  for (const t of ['students', 'companies', 'requests', 'tasks', 'roles', 'applications', 'reviews', 'teams', 'users', 'events']) out[t] = store.find(t).length;
  return out;
}
