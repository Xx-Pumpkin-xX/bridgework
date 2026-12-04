// Input validation shared by forms (browser) and API (server).
// Every value is type-checked: an unauthenticated route must never throw on a
// wrong type (a boolean where a string was expected used to crash Node servers).

import { AREA_IDS, SLOT_IDS, MODES, YEARS, DURATIONS } from './constants.js';

export class ValidationError extends Error {
  constructor(errors) { super('Dữ liệu chưa hợp lệ'); this.errors = errors; this.status = 400; }
}

const str = (v, max = 2000) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const bool = v => v === true || v === 'true' || v === 'on' || v === 1 || v === '1';
const int = v => { const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN); return Number.isFinite(n) ? Math.round(n) : null; };
const arr = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string') : (typeof v === 'string' && v ? [v] : []));
const date = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : '');
export const isEmail = v => typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
export const normEmail = v => str(v, 200).toLowerCase();
export const clean = { str, bool, int, arr, date };

export function validateWaitlist(b) {
  b = b && typeof b === 'object' ? b : {};
  const e = {};
  const out = {
    full_name: str(b.full_name, 120), email: normEmail(b.email), zalo: str(b.zalo, 40),
    school: str(b.school, 160), major: str(b.major, 160), year: str(b.year, 40),
    areas: arr(b.areas).filter(a => AREA_IDS.includes(a)),
    skills: arr(b.skills).filter(a => AREA_IDS.includes(a)),
    needs_advice: bool(b.needs_advice),
    available_from: date(b.available_from),
    hours_per_week: int(b.hours_per_week),
    checkin_slots: arr(b.checkin_slots).filter(s => SLOT_IDS.includes(s)),
    mode: MODES.some(m => m.id === b.mode) ? b.mode : '',
    experience: str(b.experience, 3000), evidence_url: str(b.evidence_url, 500), challenges: str(b.challenges, 3000),
  };
  if (!out.full_name) e.full_name = 'Nhập họ tên';
  if (!isEmail(out.email)) e.email = 'Email chưa đúng định dạng';
  if (!out.school) e.school = 'Nhập trường';
  if (out.year && !YEARS.includes(out.year)) e.year = 'Chọn năm học trong danh sách';
  if (out.areas.length > 2) e.areas = 'Chọn tối đa hai mảng muốn thử';
  if (!out.areas.length && !out.needs_advice) e.areas = 'Chọn ít nhất một mảng, hoặc tích "Chưa rõ, cần tư vấn"';
  if (out.hours_per_week !== null && (out.hours_per_week < 1 || out.hours_per_week > 40)) e.hours_per_week = 'Số giờ/tuần từ 1 đến 40';
  if (out.evidence_url && !/^https?:\/\//i.test(out.evidence_url)) e.evidence_url = 'Link cần bắt đầu bằng http:// hoặc https://';
  if (Object.keys(e).length) throw new ValidationError(e);
  out.hours_confirmed = out.hours_per_week !== null;
  return out;
}

export function validateSmeRequest(b) {
  b = b && typeof b === 'object' ? b : {};
  const e = {};
  const out = {
    company_name: str(b.company_name, 200), contact_name: str(b.contact_name, 120),
    contact_email: normEmail(b.contact_email), contact_phone: str(b.contact_phone, 40),
    area: AREA_IDS.includes(b.area) ? b.area : '',
    description: str(b.description, 4000), desired_output: str(b.desired_output, 2000),
    available_inputs: str(b.available_inputs, 2000), hard_deadline: str(b.hard_deadline, 300),
    onsite_required: bool(b.onsite_required), start_date: date(b.start_date),
    duration: DURATIONS.some(d => d.id === b.duration) ? b.duration : '',
    budget_range: str(b.budget_range, 120), hiring_after: ['co', 'khong', 'chua-ro'].includes(b.hiring_after) ? b.hiring_after : 'chua-ro',
  };
  if (!out.company_name) e.company_name = 'Nhập tên doanh nghiệp';
  if (!out.contact_name) e.contact_name = 'Nhập người liên hệ';
  if (!isEmail(out.contact_email)) e.contact_email = 'Email chưa đúng định dạng';
  if (!out.area) e.area = 'Chọn nhóm đầu việc';
  if (out.description.length < 20) e.description = 'Mô tả nhu cầu ít nhất 20 ký tự';
  if (!out.desired_output) e.desired_output = 'Cho biết anh/chị muốn nhận sản phẩm gì';
  if (!out.duration) e.duration = 'Chọn thời lượng';
  if (Object.keys(e).length) throw new ValidationError(e);
  return out;
}

export function validateApplication(b) {
  b = b && typeof b === 'object' ? b : {};
  const e = {};
  const out = {
    task_id: str(b.task_id, 30), role_id: str(b.role_id, 30),
    full_name: str(b.full_name, 120), email: normEmail(b.email), zalo: str(b.zalo, 40),
    school: str(b.school, 160), major: str(b.major, 160), year: str(b.year, 40),
    motivation: str(b.motivation, 3000), evidence_url: str(b.evidence_url, 500), mini_task_answer: str(b.mini_task_answer, 6000),
    confirm_schedule: bool(b.confirm_schedule), confirm_hours: bool(b.confirm_hours),
    confirm_checkin: bool(b.confirm_checkin), confirm_compensation: bool(b.confirm_compensation),
  };
  if (!out.task_id) e.task_id = 'Thiếu mã task';
  if (!out.role_id) e.role_id = 'Chọn vai trò đang mở';
  if (!out.full_name) e.full_name = 'Nhập họ tên';
  if (!isEmail(out.email)) e.email = 'Email chưa đúng định dạng';
  if (out.mini_task_answer.length < 30) e.mini_task_answer = 'Trả lời mini-task (ít nhất 30 ký tự)';
  if (out.evidence_url && !/^https?:\/\//i.test(out.evidence_url)) e.evidence_url = 'Link cần bắt đầu bằng http:// hoặc https://';
  for (const k of ['confirm_schedule', 'confirm_hours', 'confirm_checkin', 'confirm_compensation'])
    if (!out[k]) e[k] = 'Cần xác nhận mục này';
  if (Object.keys(e).length) throw new ValidationError(e);
  return out;
}

/** Brief completeness (spec §3.2) — what is still missing before SME can confirm. */
export function briefMissing(task, roles) {
  const need = [
    ['objective', 'mục tiêu'], ['deliverables', 'đầu ra'], ['inputs', 'tài liệu đầu vào'],
    ['acceptance', 'tiêu chí nghiệm thu'], ['review_milestones', 'mốc review'], ['approver', 'người duyệt'],
    ['start_date', 'ngày bắt đầu'], ['duration_weeks', 'thời lượng'], ['mode', 'hình thức làm việc'],
    ['checkin_slot', 'buổi check-in'], ['apply_deadline', 'hạn ứng tuyển'],
  ];
  const miss = need.filter(([k]) => !task[k]).map(([, l]) => l);
  if (task.duration_weeks && (task.duration_weeks < 2 || task.duration_weeks > 4)) miss.push('thời lượng phải 2–4 tuần (chia chặng nếu dài hơn)');
  if (!roles.length) miss.push('ít nhất một vai trò');
  for (const r of roles) {
    const m = [];
    if (!r.deliverable) m.push('đầu ra');
    if (!r.min_skills || !r.min_skills.length) m.push('kỹ năng tối thiểu');
    if (!r.hours_per_week) m.push('số giờ');
    if (!r.slots) m.push('số chỗ');
    if (!r.mini_task) m.push('mini-task');
    if (m.length) miss.push(`vai ${r.name || '(chưa đặt tên)'}: ${m.join(', ')}`);
  }
  return miss;
}
