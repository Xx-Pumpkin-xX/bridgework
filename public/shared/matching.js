// Matching and team checks. Pure functions: no store access, no dates from the clock
// unless passed in. Every result carries human-readable reasons so the PL can explain
// why a person was (or was not) matched — spec §3.3 and §3.5.

import { areaLabel, slotLabel } from './constants.js';

/** Fields a student profile needs before it can be matched reliably. */
export function missingProfileFields(s) {
  const miss = [];
  if (!s.available_from) miss.push('ngày có thể bắt đầu');
  if (!s.hours_per_week) miss.push('số giờ/tuần');
  else if (!s.hours_confirmed) miss.push('xác nhận giờ');
  if (!s.checkin_slots || !s.checkin_slots.length) miss.push('khung giờ check-in');
  if (!s.mode) miss.push('hình thức làm việc');
  if ((!s.areas || !s.areas.length) && (!s.skills || !s.skills.length)) miss.push('mảng hoặc kỹ năng');
  return miss;
}

/**
 * Evaluate one student against one role of one task.
 * @param busySlots  map slot -> task id, for teams the student is already locked into
 * @returns {{level:'khop'|'can-xac-nhan'|'vuong', fit:'dung-mang'|'co-ky-nang'|'khac-mang', reasons:{tone,text}[]}}
 */
export function evaluateCandidate(student, role, task, busySlots = {}) {
  const reasons = [];
  let conflict = false, unknown = false;

  // 1. area / skill fit
  const areas = student.areas || [], skills = student.skills || [];
  const minSkills = role.min_skills || [];
  let fit = 'khac-mang';
  if (skills.includes(role.area)) { fit = 'co-ky-nang'; reasons.push({ tone: 'ok', text: `Có kỹ năng ${areaLabel(role.area)}` }); }
  else if (areas.includes(role.area)) { fit = 'dung-mang'; reasons.push({ tone: 'info', text: `Quan tâm ${areaLabel(role.area)} (chưa có kỹ năng ghi nhận)` }); }
  else reasons.push({ tone: 'muted', text: 'Khác mảng' });
  const extra = minSkills.filter(k => skills.includes(k) && k !== role.area);
  if (extra.length) reasons.push({ tone: 'ok', text: `Có thêm: ${extra.map(areaLabel).join(', ')}` });

  // 2. start date
  if (!student.available_from) { unknown = true; reasons.push({ tone: 'warn', text: 'Cần xác nhận ngày bắt đầu' }); }
  else if (task.start_date && student.available_from > task.start_date) {
    conflict = true; reasons.push({ tone: 'bad', text: `Bắt đầu muộn (từ ${fmtDate(student.available_from)})` });
  }

  // 3. hours
  if (!student.hours_per_week) { unknown = true; reasons.push({ tone: 'warn', text: 'Cần xác nhận giờ' }); }
  else if (student.hours_per_week < (role.hours_per_week || 0)) {
    conflict = true; reasons.push({ tone: 'bad', text: `Thiếu giờ (${student.hours_per_week}/${role.hours_per_week} giờ/tuần)` });
  } else if (!student.hours_confirmed) { unknown = true; reasons.push({ tone: 'warn', text: 'Cần xác nhận giờ' }); }

  // 4. check-in slot
  const slots = student.checkin_slots || [];
  if (task.checkin_slot) {
    if (busySlots[task.checkin_slot]) {
      conflict = true; reasons.push({ tone: 'bad', text: `Trùng buổi check-in với ${busySlots[task.checkin_slot]}` });
    } else if (!slots.length) {
      unknown = true; reasons.push({ tone: 'warn', text: 'Cần xác nhận khung check-in' });
    } else if (!slots.includes(task.checkin_slot)) {
      conflict = true; reasons.push({ tone: 'bad', text: `Vướng buổi check-in (${slotLabel(task.checkin_slot)})` });
    }
  }

  // 5. working mode
  if (task.mode === 'offline' && student.mode === 'online') { conflict = true; reasons.push({ tone: 'bad', text: 'Chỉ làm online' }); }
  else if (task.mode && !student.mode) { unknown = true; reasons.push({ tone: 'warn', text: 'Cần xác nhận hình thức' }); }

  const level = conflict ? 'vuong' : unknown ? 'can-xac-nhan' : 'khop';
  if (level === 'khop') reasons.unshift({ tone: 'ok', text: 'Khớp lịch' });
  return { level, fit, reasons };
}

const LEVEL_ORDER = { 'khop': 0, 'can-xac-nhan': 1, 'vuong': 2 };
const FIT_ORDER = { 'co-ky-nang': 0, 'dung-mang': 1, 'khac-mang': 2 };

/** Rank candidates for a role. Students merged into another profile are skipped. */
export function rankCandidates(students, role, task, busyByStudent = {}, { onlyFit = true } = {}) {
  return students
    .filter(s => !s.merged_into)
    .map(s => ({ student: s, ...evaluateCandidate(s, role, task, busyByStudent[s.id] || {}) }))
    .filter(c => !onlyFit || c.fit !== 'khac-mang')
    .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || FIT_ORDER[a.fit] - FIT_ORDER[b.fit]
      || a.student.full_name.localeCompare(b.student.full_name, 'vi'));
}

/**
 * Check a team against its task's roles (spec §3.5).
 * members: [{role_id, kind:'chinh'|'du-phong', confirm, student}]
 * @returns {{complete:boolean, issues:string[], missingRoles:object[], commonSlot:boolean}}
 */
export function checkTeam(task, roles, members) {
  const issues = [];
  const missingRoles = [];
  const primaries = members.filter(m => m.kind === 'chinh');
  for (const r of roles) {
    const filled = primaries.filter(m => m.role_id === r.id).length;
    if (filled < (r.slots || 1)) {
      missingRoles.push(r);
      issues.push(`Thiếu vai ${r.name}${(r.slots || 1) > 1 ? ` (${filled}/${r.slots})` : ''}`);
    } else if (filled > (r.slots || 1)) {
      issues.push(`Dư người ở vai ${r.name} (${filled}/${r.slots}) — chuyển bớt sang dự phòng`);
    }
  }
  for (const m of primaries) {
    const r = roles.find(x => x.id === m.role_id);
    const h = m.student && m.student.hours_per_week;
    if (r && h && h < r.hours_per_week) issues.push(`${m.student.full_name} cam kết ${h}/${r.hours_per_week} giờ/tuần cho vai ${r.name}`);
    if (r && m.student && !h) issues.push(`${m.student.full_name} chưa xác nhận số giờ`);
  }
  let commonSlot = true;
  if (task.checkin_slot && primaries.length) {
    const off = primaries.filter(m => !(m.student && (m.student.checkin_slots || []).includes(task.checkin_slot)));
    if (off.length) {
      commonSlot = false;
      issues.push(`Chưa có giờ check-in chung (${slotLabel(task.checkin_slot)}): ${off.map(m => m.student ? m.student.full_name : '?').join(', ')}`);
    }
  }
  const declined = primaries.filter(m => m.confirm === 'tu-choi');
  for (const m of declined) issues.push(`${m.student ? m.student.full_name : '?'} đã từ chối — chọn người dự phòng hoặc mở lại vai`);
  return { complete: issues.length === 0, issues, missingRoles, commonSlot };
}

/** Derived task phase for display (spec: Nháp → Đang mở → Đang ghép → Đủ người / Còn thiếu vai). */
export function taskPhase(task, team, check) {
  if (task.status !== 'dang-mo') return task.status;
  if (!team) return 'dang-mo';
  if (team.status === 'da-chot') return 'du-nguoi';
  if (check && check.missingRoles.length) return 'thieu-vai';
  return check && check.complete ? 'du-nguoi' : 'dang-ghep';
}

/** All confirmations in? (people invited + project side) */
export function teamReadyToLock(team, members) {
  const primaries = members.filter(m => m.kind === 'chinh');
  return primaries.length > 0 && primaries.every(m => m.confirm === 'dong-y') && team.sme_confirm === 'dong-y';
}

export function fmtDate(d) {
  if (!d) return '—';
  const [y, m, day] = String(d).slice(0, 10).split('-');
  return day && m && y ? `${day}/${m}/${y}` : d;
}
