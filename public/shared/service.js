// Every API route, as a framework-free table. The server (server/index.js) and the
// browser preview (public/api.js, demo mode) both dispatch into this same table, so
// the preview runs the real business rules.
//
// Handler signature: (ctx) => result
//   ctx = { store, user, params, query, body, auth, demoEnabled, seed }
// Throw HttpError for expected failures. Unknown/forbidden records answer 404 (D9).

import {
  REQUEST_STATUS, APP_STATUS, REVIEW_RESULT, REVIEW_TO_APP, TEAM_STATUS, DURATIONS, AREA_IDS, SLOT_IDS, MODES,
} from './constants.js';
import { rankCandidates, checkTeam, taskPhase, teamReadyToLock, missingProfileFields } from './matching.js';
import {
  ValidationError, validateWaitlist, validateSmeRequest, validateApplication, briefMissing, clean, isEmail, normEmail,
} from './validate.js';
import {
  parseCsv, mapHeaders, WAITLIST_HEADERS, SME_HEADERS, parseAreas, parseHours, parseYear, parseDate, parseMode, parseDuration,
} from './csv.js';

export class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; Object.assign(this, extra || {}); }
}
const notFound = () => new HttpError(404, 'Không tìm thấy');
const today = store => store.now().slice(0, 10);

function log(ctx, entity, entity_id, action, detail = '') {
  ctx.store.insert('events', {
    actor: ctx.user ? ctx.user.email : 'khach', entity, entity_id, action, detail: String(detail).slice(0, 500),
  });
}

// ---------- read helpers ----------------------------------------------------------
function rolesOf(store, taskId) { return store.find('roles', { task_id: taskId }).sort((a, b) => (a.sort || 0) - (b.sort || 0)); }
function teamOf(store, taskId) { return store.find('teams', { task_id: taskId })[0] || null; }
function membersOf(store, team) {
  if (!team) return [];
  return store.find('team_members', { team_id: team.id }).map(m => ({ ...m, student: store.get('students', m.student_id) }));
}
function taskRange(t) {
  if (!t.start_date) return null;
  const end = new Date(t.start_date + 'T00:00:00Z'); end.setUTCDate(end.getUTCDate() + 7 * (t.duration_weeks || 4));
  return [t.start_date, end.toISOString().slice(0, 10)];
}
/** Check-in slots each student is already committed to, in locked teams whose dates overlap `target`. */
function busySlotsByStudent(store, target) {
  const busy = {};
  const tr = taskRange(target);
  for (const team of store.find('teams', { status: 'da-chot' })) {
    if (team.task_id === target.id) continue;
    const task = store.get('tasks', team.task_id);
    if (!task || !task.checkin_slot || task.status === 'dong') continue;
    const r = taskRange(task);
    if (tr && r && (r[1] <= tr[0] || tr[1] <= r[0])) continue;
    for (const m of store.find('team_members', { team_id: team.id, kind: 'chinh' })) {
      (busy[m.student_id] = busy[m.student_id] || {})[task.checkin_slot] = task.id;
    }
  }
  return busy;
}
function latestReview(store, appId) {
  const rs = store.find('reviews', { application_id: appId });
  return rs.length ? rs[rs.length - 1] : null;
}
function taskState(store, task) {
  const roles = rolesOf(store, task.id);
  const team = teamOf(store, task.id);
  const members = membersOf(store, team);
  const check = team ? checkTeam(task, roles, members) : null;
  return { roles, team, members, check, phase: taskPhase(task, team, check) };
}
function publicTask(store, task) {
  const roles = rolesOf(store, task.id);
  const st = taskState(store, task);
  const filledBy = {};
  for (const m of st.members) if (m.kind === 'chinh' && st.team && st.team.status === 'da-chot') filledBy[m.role_id] = (filledBy[m.role_id] || 0) + 1;
  const { sme_budget, request_id, ...pub } = task;
  return {
    ...pub,
    compensation: task.compensation_confirmed ? task.compensation : null,
    phase: st.phase,
    roles: roles.map(r => ({ ...r, open: r.is_open && task.status === 'dang-mo' && (filledBy[r.id] || 0) < r.slots })),
  };
}
function ensureTask(store, id) { const t = store.get('tasks', id); if (!t) throw notFound(); return t; }
function requireBody(ctx) { return ctx.body && typeof ctx.body === 'object' ? ctx.body : {}; }

function upsertStudent(ctx, data, source) {
  const { store } = ctx;
  const existing = store.find('students', s => s.email === data.email && !s.merged_into)[0];
  const now = store.now();
  if (existing) {
    const patch = {};
    for (const [k, v] of Object.entries(data)) {
      if (v === '' || v === null || (Array.isArray(v) && !v.length)) continue;
      patch[k] = v;
    }
    if ('hours_per_week' in patch || 'checkin_slots' in patch || 'available_from' in patch) patch.schedule_updated_at = now;
    const row = store.update('students', existing.id, patch);
    log(ctx, 'students', existing.id, 'cap-nhat', `Cập nhật từ ${source}`);
    return { row, updated: true };
  }
  const row = store.insert('students', {
    areas: [], skills: [], checkin_slots: [], hours_confirmed: false, ...data, source, schedule_updated_at: now,
  });
  log(ctx, 'students', row.id, 'tao', `Hồ sơ mới từ ${source}`);
  return { row, updated: false };
}

// ---------- mutation helpers -----------------------------------------------------
function maybeLockTeam(ctx, team) {
  const members = membersOf(ctx.store, team);
  if (team.status === 'cho-xac-nhan' && teamReadyToLock(team, members)) {
    ctx.store.update('teams', team.id, { status: 'da-chot' });
    log(ctx, 'teams', team.id, 'da-chot', 'Tất cả thành viên và phía dự án đã xác nhận');
    return true;
  }
  return false;
}
function requireDraftTeam(team) {
  if (!team) throw notFound();
  if (team.status !== 'de-xuat') throw new HttpError(409, 'Đội đang chờ xác nhận hoặc đã chốt. Mở lại đội để thay đổi thành viên.');
}

// ---------- handlers ---------------------------------------------------------------
const R = [];
const route = (method, path, auth, handler) => {
  const keys = [];
  const re = new RegExp('^' + path.replace(/:([a-z_]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  R.push({ method, path, auth, handler, re, keys });
};

// public -----------------------------------------------------------------------------
route('GET', '/api/meta', null, ctx => ({ demoEnabled: !!ctx.demoEnabled, build: ctx.build || null, today: today(ctx.store) }));

route('GET', '/api/tasks', null, ctx => {
  const area = clean.str(ctx.query.area, 40);
  return ctx.store.find('tasks', t => t.status === 'dang-mo' && (!area || t.area === area || rolesOf(ctx.store, t.id).some(r => r.area === area)))
    .map(t => publicTask(ctx.store, t))
    .sort((a, b) => (b.roles.some(r => r.open) - a.roles.some(r => r.open)) || String(a.apply_deadline).localeCompare(String(b.apply_deadline)));
});
route('GET', '/api/tasks/:id', null, ctx => {
  const t = ctx.store.get('tasks', ctx.params.id);
  if (!t || !['dang-mo', 'dong'].includes(t.status)) throw notFound();
  return publicTask(ctx.store, t);
});

route('POST', '/api/waitlist', null, ctx => {
  const data = validateWaitlist(ctx.body);
  return ctx.store.tx(() => {
    const { row, updated } = upsertStudent(ctx, data, 'form Waitlist');
    return { ok: true, id: row.id, updated };
  });
});

route('POST', '/api/sme-requests', null, ctx => {
  const d = validateSmeRequest(ctx.body);
  return ctx.store.tx(() => {
    let company = ctx.store.find('companies', c => c.contact_email === d.contact_email)[0];
    if (!company) company = ctx.store.insert('companies', { name: d.company_name, contact_name: d.contact_name, contact_email: d.contact_email, contact_phone: d.contact_phone });
    const flags = [];
    if (d.duration === 'gt4w') flags.push('Trên 4 tuần — tư vấn hoặc chia chặng');
    if (d.duration === 'unsure') flags.push('Chưa rõ thời lượng');
    if (d.onsite_required) flags.push('Cần làm tại chỗ');
    if (d.hard_deadline) flags.push('Có hạn chót cứng');
    const { company_name, contact_name, contact_email, contact_phone, ...rest } = d;
    const req = ctx.store.insert('requests', { ...rest, company_id: company.id, status: 'moi', flags, source: 'web' });
    log(ctx, 'requests', req.id, 'tao', `${company.name} gửi nhu cầu`);
    return { ok: true, id: req.id };
  });
});

route('POST', '/api/applications', null, ctx => {
  const d = validateApplication(ctx.body);
  const { store } = ctx;
  return store.tx(() => {
    const task = store.get('tasks', d.task_id);
    if (!task || task.status !== 'dang-mo') throw new HttpError(404, 'Task không còn nhận đơn');
    const role = store.get('roles', d.role_id);
    if (!role || role.task_id !== task.id || !role.is_open) throw new ValidationError({ role_id: 'Vai trò này không còn mở' });
    if (task.apply_deadline && today(store) > task.apply_deadline) throw new HttpError(409, 'Đã quá hạn ứng tuyển');
    const { row: student } = upsertStudent(ctx, {
      full_name: d.full_name, email: d.email, zalo: d.zalo, school: d.school, major: d.major, year: d.year,
      evidence_url: d.evidence_url,
    }, `đơn ứng tuyển ${task.id}`);
    const prev = store.find('applications', a => a.student_id === student.id && a.role_id === role.id && !['rut', 'trung'].includes(a.status))[0];
    const app = store.insert('applications', {
      task_id: task.id, role_id: role.id, student_id: student.id, origin: 'ung-tuyen',
      motivation: d.motivation, evidence_url: d.evidence_url, mini_task_answer: d.mini_task_answer,
      confirm_schedule: true, confirm_hours: true, confirm_checkin: true, confirm_compensation: true,
      status: 'da-nhan', duplicate_of: prev ? prev.id : '',
    });
    for (const inv of store.find('invitations', { role_id: role.id, student_id: student.id, status: 'da-moi' }))
      store.update('invitations', inv.id, { status: 'da-ung-tuyen' });
    log(ctx, 'applications', app.id, 'tao', prev ? `Nộp lại vai ${role.name} (trùng ${prev.id})` : `Ứng tuyển vai ${role.name}`);
    return { ok: true, id: app.id, duplicate: !!prev, missing: missingProfileFields(student) };
  });
});

// auth -------------------------------------------------------------------------------
const publicUser = u => u && ({ id: u.id, email: u.email, role: u.role, name: u.name, student_id: u.student_id || '', company_id: u.company_id || '', is_demo: !!u.is_demo });

route('POST', '/api/auth/login', null, ctx => {
  const b = requireBody(ctx);
  const email = normEmail(b.email), password = typeof b.password === 'string' ? b.password : '';
  const u = ctx.store.find('users', { email })[0];
  if (!u || !password || !ctx.auth.verify(password, u.password_hash)) throw new HttpError(401, 'Email hoặc mật khẩu chưa đúng');
  ctx.auth.startSession(u);
  return { user: publicUser(u) };
});
route('POST', '/api/auth/logout', null, ctx => { ctx.auth.endSession(); return { ok: true }; });
route('GET', '/api/me', null, ctx => ({ user: publicUser(ctx.user) || null }));
route('POST', '/api/auth/signup', null, ctx => {
  const b = requireBody(ctx);
  const email = normEmail(b.email), password = typeof b.password === 'string' ? b.password : '';
  const role = b.role === 'sme' ? 'sme' : 'student';
  const name = clean.str(b.name, 120);
  const e = {};
  if (!isEmail(email)) e.email = 'Email chưa đúng định dạng';
  if (password.length < 8) e.password = 'Mật khẩu ít nhất 8 ký tự';
  if (!name) e.name = 'Nhập tên';
  if (Object.keys(e).length) throw new ValidationError(e);
  if (ctx.store.find('users', { email }).length) throw new ValidationError({ email: 'Email này đã có tài khoản' });
  return ctx.store.tx(() => {
    const link = {};
    if (role === 'student') {
      const s = ctx.store.find('students', x => x.email === email && !x.merged_into)[0]
        || ctx.store.insert('students', { full_name: name, email, areas: [], skills: [], checkin_slots: [], source: 'tài khoản' });
      link.student_id = s.id;
    } else {
      const c = ctx.store.find('companies', { contact_email: email })[0]
        || ctx.store.insert('companies', { name, contact_name: name, contact_email: email });
      link.company_id = c.id;
    }
    const u = ctx.store.insert('users', { email, password_hash: ctx.auth.hash(password), role, name, ...link, is_demo: false });
    log(ctx, 'users', u.id, 'tao', `Tạo tài khoản ${role}`);
    ctx.auth.startSession(u);
    return { user: publicUser(u) };
  });
});

// student portal ---------------------------------------------------------------------
function myStudent(ctx) {
  const s = ctx.user.student_id && ctx.store.get('students', ctx.user.student_id);
  if (!s) throw notFound();
  return s;
}
route('GET', '/api/me/student', 'student', ctx => {
  const { store } = ctx;
  const s = myStudent(ctx);
  const withTask = x => ({ ...x, task: (t => t && { id: t.id, title: t.title, status: t.status })(store.get('tasks', x.task_id)), role: store.get('roles', x.role_id) });
  const invitations = store.find('invitations', { student_id: s.id }).map(withTask);
  const applications = store.find('applications', { student_id: s.id }).map(a => ({ ...withTask(a), review: (r => r && { result: r.result })(latestReview(store, a.id)) }));
  const memberships = store.find('team_members', { student_id: s.id }).map(m => {
    const team = store.get('teams', m.team_id); const task = team && store.get('tasks', team.task_id);
    return { ...m, team, role: store.get('roles', m.role_id), task: task && publicTask(store, task) };
  });
  return { student: s, missing: missingProfileFields(s), invitations, applications, memberships };
});
route('PUT', '/api/me/student', 'student', ctx => {
  const s = myStudent(ctx); const b = requireBody(ctx);
  const patch = {
    available_from: clean.date(b.available_from), hours_per_week: clean.int(b.hours_per_week),
    checkin_slots: clean.arr(b.checkin_slots).filter(x => SLOT_IDS.includes(x)),
    mode: MODES.some(m => m.id === b.mode) ? b.mode : '',
    skills: clean.arr(b.skills).filter(x => AREA_IDS.includes(x)),
    areas: clean.arr(b.areas).filter(x => AREA_IDS.includes(x)).slice(0, 2),
    evidence_url: clean.str(b.evidence_url, 500),
  };
  if (patch.hours_per_week !== null && (patch.hours_per_week < 1 || patch.hours_per_week > 40)) throw new ValidationError({ hours_per_week: 'Số giờ/tuần từ 1 đến 40' });
  patch.hours_confirmed = patch.hours_per_week !== null;
  patch.schedule_updated_at = ctx.store.now();
  const row = ctx.store.update('students', s.id, patch);
  log(ctx, 'students', s.id, 'cap-nhat', 'Sinh viên tự cập nhật lịch');
  return { student: row, missing: missingProfileFields(row) };
});
route('POST', '/api/me/invitations/:id/decline', 'student', ctx => {
  const s = myStudent(ctx); const inv = ctx.store.get('invitations', ctx.params.id);
  if (!inv || inv.student_id !== s.id) throw notFound();
  ctx.store.update('invitations', inv.id, { status: 'tu-choi' });
  log(ctx, 'invitations', inv.id, 'tu-choi', '');
  return { ok: true };
});
route('POST', '/api/me/team-members/:id/confirm', 'student', ctx => {
  const s = myStudent(ctx); const { store } = ctx;
  const m = store.get('team_members', ctx.params.id);
  if (!m || m.student_id !== s.id) throw notFound();
  const team = store.get('teams', m.team_id);
  if (team.status !== 'cho-xac-nhan') throw new HttpError(409, 'Đội không ở bước chờ xác nhận');
  const answer = requireBody(ctx).answer === 'tu-choi' ? 'tu-choi' : 'dong-y';
  return store.tx(() => {
    store.update('team_members', m.id, { confirm: answer, confirmed_at: store.now() });
    log(ctx, 'teams', team.id, answer === 'dong-y' ? 'sv-dong-y' : 'sv-tu-choi', s.full_name);
    if (answer === 'tu-choi') { store.update('teams', team.id, { status: 'de-xuat', sme_confirm: 'chua' }); return { ok: true, team: 'de-xuat' }; }
    const locked = maybeLockTeam(ctx, store.get('teams', team.id));
    return { ok: true, team: locked ? 'da-chot' : 'cho-xac-nhan' };
  });
});

// SME portal -------------------------------------------------------------------------
function myCompany(ctx) {
  const c = ctx.user.company_id && ctx.store.get('companies', ctx.user.company_id);
  if (!c) throw notFound();
  return c;
}
route('GET', '/api/me/sme', 'sme', ctx => {
  const { store } = ctx; const c = myCompany(ctx);
  const requests = store.find('requests', { company_id: c.id }).map(r => {
    const tasks = store.find('tasks', { request_id: r.id }).filter(t => t.status !== 'nhap').map(t => {
      const st = taskState(store, t);
      return {
        ...t, roles: st.roles, phase: st.phase, missing: briefMissing(t, st.roles),
        team: st.team && { ...st.team, members: st.members.filter(m => m.kind === 'chinh').map(m => ({ id: m.id, role_id: m.role_id, confirm: m.confirm, name: m.student && m.student.full_name, school: m.student && m.student.school })) },
      };
    });
    return { ...r, tasks };
  });
  return { company: c, requests };
});
function smeTask(ctx, id) {
  const c = myCompany(ctx); const t = ctx.store.get('tasks', id);
  const req = t && ctx.store.get('requests', t.request_id);
  if (!t || !req || req.company_id !== c.id) throw notFound();
  return { task: t, request: req };
}
route('POST', '/api/me/tasks/:id/confirm-brief', 'sme', ctx => {
  const { task, request } = smeTask(ctx, ctx.params.id);
  if (task.status !== 'cho-sme') throw new HttpError(409, 'Brief không ở bước chờ xác nhận');
  const b = requireBody(ctx);
  return ctx.store.tx(() => {
    if (b.answer === 'sua') {
      const note = clean.str(b.note, 1000);
      ctx.store.update('tasks', task.id, { status: 'nhap' });
      ctx.store.update('requests', request.id, { status: 'can-lam-ro', clarify_note: note });
      log(ctx, 'tasks', task.id, 'sme-yeu-cau-sua', note);
      return { ok: true, status: 'nhap' };
    }
    ctx.store.update('tasks', task.id, { sme_confirmed_at: ctx.store.now(), status: 'cho-sme' });
    ctx.store.update('requests', request.id, { status: 'brief-xac-nhan' });
    log(ctx, 'tasks', task.id, 'sme-xac-nhan-brief', '');
    return { ok: true, status: 'brief-xac-nhan' };
  });
});
route('POST', '/api/me/teams/:id/confirm', 'sme', ctx => {
  const team = ctx.store.get('teams', ctx.params.id);
  if (!team) throw notFound();
  smeTask(ctx, team.task_id);
  if (team.status !== 'cho-xac-nhan') throw new HttpError(409, 'Đội không ở bước chờ xác nhận');
  const answer = requireBody(ctx).answer === 'tu-choi' ? 'tu-choi' : 'dong-y';
  return ctx.store.tx(() => {
    ctx.store.update('teams', team.id, { sme_confirm: answer, sme_confirmed_at: ctx.store.now(), ...(answer === 'tu-choi' ? { status: 'de-xuat', note: clean.str(requireBody(ctx).note, 1000) } : {}) });
    log(ctx, 'teams', team.id, answer === 'dong-y' ? 'sme-dong-y' : 'sme-tu-choi', clean.str(requireBody(ctx).note, 300));
    const locked = answer === 'dong-y' && maybeLockTeam(ctx, ctx.store.get('teams', team.id));
    return { ok: true, team: locked ? 'da-chot' : ctx.store.get('teams', team.id).status };
  });
});

// PL / admin -------------------------------------------------------------------------
route('GET', '/api/admin/dashboard', 'pl', ctx => {
  const { store } = ctx;
  const company = id => (store.get('companies', id) || {}).name;
  const requests = store.find('requests', r => r.status !== 'brief-xac-nhan').map(r => ({ ...r, company: company(r.company_id), has_task: store.find('tasks', { request_id: r.id }).length > 0 }));
  const tasks = store.find('tasks', t => t.status !== 'dong').map(t => {
    const st = taskState(store, t);
    return { id: t.id, title: t.title, status: t.status, phase: st.phase, sme_confirmed_at: t.sme_confirmed_at, missing: briefMissing(t, st.roles), issues: st.check ? st.check.issues : [], team: st.team, roles: st.roles.length,
      pending: st.team && st.team.status === 'cho-xac-nhan' ? [...st.members.filter(m => m.kind === 'chinh' && m.confirm !== 'dong-y').map(m => m.student.full_name), ...(st.team.sme_confirm !== 'dong-y' ? ['Phía SME'] : [])] : [] };
  });
  const toReview = store.find('applications', a => ['da-nhan', 'dang-review'].includes(a.status)).map(a => ({ ...a, student: (store.get('students', a.student_id) || {}).full_name, role: (store.get('roles', a.role_id) || {}).name }));
  const incomplete = store.find('students', s => !s.merged_into).map(s => ({ id: s.id, full_name: s.full_name, missing: missingProfileFields(s) })).filter(s => s.missing.length);
  const invites = store.find('invitations', { status: 'da-moi' }).map(i => ({ ...i, student: (store.get('students', i.student_id) || {}).full_name, role: (store.get('roles', i.role_id) || {}).name }));
  const counts = { students: store.find('students', s => !s.merged_into).length, requests: store.find('requests').length, tasks: store.find('tasks').length, applications: store.find('applications').length };
  return { requests, tasks, toReview, incomplete, invites, counts };
});

route('GET', '/api/admin/students', 'pl', ctx => {
  const q = clean.str(ctx.query.q, 100).toLowerCase();
  const area = clean.str(ctx.query.area, 40);
  return ctx.store.find('students', s => !s.merged_into
    && (!q || [s.full_name, s.email, s.school, s.major].some(v => (v || '').toLowerCase().includes(q)))
    && (!area || (s.areas || []).includes(area) || (s.skills || []).includes(area)))
    .map(s => ({ ...s, missing: missingProfileFields(s) }));
});
route('GET', '/api/admin/students/:id', 'pl', ctx => {
  const { store } = ctx; const s = store.get('students', ctx.params.id);
  if (!s) throw notFound();
  const dupes = store.find('students', x => x.id !== s.id && !x.merged_into && (
    (x.full_name || '').toLowerCase() === (s.full_name || '').toLowerCase() || (s.zalo && x.zalo === s.zalo)));
  return {
    student: s, missing: missingProfileFields(s), possibleDuplicates: dupes,
    applications: store.find('applications', { student_id: s.id }).map(a => ({ ...a, role: store.get('roles', a.role_id), review: latestReview(store, a.id) })),
    invitations: store.find('invitations', { student_id: s.id }),
    events: store.find('events', { entity: 'students', entity_id: s.id }),
  };
});
route('PUT', '/api/admin/students/:id', 'pl', ctx => {
  const s = ctx.store.get('students', ctx.params.id); if (!s) throw notFound();
  const b = requireBody(ctx); const patch = {};
  for (const k of ['full_name', 'zalo', 'school', 'major', 'year', 'experience', 'evidence_url']) if (typeof b[k] === 'string') patch[k] = clean.str(b[k], 3000);
  if (b.email !== undefined) { if (!isEmail(b.email)) throw new ValidationError({ email: 'Email chưa đúng' }); patch.email = normEmail(b.email); }
  if (b.areas !== undefined) patch.areas = clean.arr(b.areas).filter(x => AREA_IDS.includes(x)).slice(0, 2);
  if (b.skills !== undefined) patch.skills = clean.arr(b.skills).filter(x => AREA_IDS.includes(x));
  if (b.checkin_slots !== undefined) patch.checkin_slots = clean.arr(b.checkin_slots).filter(x => SLOT_IDS.includes(x));
  if (b.available_from !== undefined) patch.available_from = clean.date(b.available_from);
  if (b.hours_per_week !== undefined) patch.hours_per_week = clean.int(b.hours_per_week);
  if (b.hours_confirmed !== undefined) patch.hours_confirmed = clean.bool(b.hours_confirmed);
  if (b.mode !== undefined) patch.mode = MODES.some(m => m.id === b.mode) ? b.mode : '';
  if (['available_from', 'hours_per_week', 'checkin_slots'].some(k => k in patch)) patch.schedule_updated_at = ctx.store.now();
  const row = ctx.store.update('students', s.id, patch);
  log(ctx, 'students', s.id, 'cap-nhat', `PL bổ sung: ${Object.keys(patch).join(', ')}`);
  return { student: row, missing: missingProfileFields(row) };
});
route('POST', '/api/admin/students/:id/merge', 'pl', ctx => {
  const { store } = ctx; const s = store.get('students', ctx.params.id);
  const into = store.get('students', clean.str(requireBody(ctx).into, 30));
  if (!s || !into || s.id === into.id || into.merged_into) throw notFound();
  return store.tx(() => {
    for (const a of store.find('applications', { student_id: s.id })) store.update('applications', a.id, { student_id: into.id });
    for (const i of store.find('invitations', { student_id: s.id })) store.update('invitations', i.id, { student_id: into.id });
    for (const m of store.find('team_members', { student_id: s.id })) store.update('team_members', m.id, { student_id: into.id });
    for (const u of store.find('users', { student_id: s.id })) store.update('users', u.id, { student_id: into.id });
    store.update('students', s.id, { merged_into: into.id });
    log(ctx, 'students', s.id, 'gop', `Gộp vào ${into.id}`);
    log(ctx, 'students', into.id, 'gop', `Nhận hồ sơ trùng ${s.id}`);
    return { ok: true, into: into.id };
  });
});

route('GET', '/api/admin/requests', 'pl', ctx => ctx.store.find('requests').map(r => ({
  ...r, company: ctx.store.get('companies', r.company_id), tasks: ctx.store.find('tasks', { request_id: r.id }).map(t => ({ id: t.id, title: t.title, status: t.status })),
})).reverse());
route('GET', '/api/admin/requests/:id', 'pl', ctx => {
  const r = ctx.store.get('requests', ctx.params.id); if (!r) throw notFound();
  return { request: r, company: ctx.store.get('companies', r.company_id), tasks: ctx.store.find('tasks', { request_id: r.id }), events: ctx.store.find('events', { entity: 'requests', entity_id: r.id }) };
});
route('POST', '/api/admin/requests/:id/status', 'pl', ctx => {
  const r = ctx.store.get('requests', ctx.params.id); if (!r) throw notFound();
  const b = requireBody(ctx);
  if (!['moi', 'can-lam-ro'].includes(b.status)) throw new ValidationError({ status: '"Brief đã xác nhận" chỉ được đặt khi SME xác nhận brief' });
  const row = ctx.store.update('requests', r.id, { status: b.status, clarify_note: clean.str(b.note, 1000) });
  log(ctx, 'requests', r.id, 'trang-thai', `${REQUEST_STATUS[b.status]}${b.note ? ': ' + clean.str(b.note, 200) : ''}`);
  return row;
});
route('POST', '/api/admin/requests/:id/task', 'pl', ctx => {
  const r = ctx.store.get('requests', ctx.params.id); if (!r) throw notFound();
  const company = ctx.store.get('companies', r.company_id);
  const dur = DURATIONS.find(d => d.id === r.duration);
  return ctx.store.tx(() => {
    const t = ctx.store.insert('tasks', {
      request_id: r.id, title: `${company ? company.name + ' — ' : ''}${(r.desired_output || r.description || '').slice(0, 60)}`,
      area: r.area, objective: '', deliverables: r.desired_output || '', inputs: r.available_inputs || '',
      acceptance: '', review_milestones: '', approver: company ? company.contact_name : '',
      start_date: r.start_date || '', duration_weeks: dur && dur.weeks ? dur.weeks : null,
      mode: r.onsite_required ? 'offline' : '', location: '', checkin_slot: '', apply_deadline: '',
      sme_budget: r.budget_range || '', compensation: '', compensation_confirmed: false, dates_confirmed: false,
      status: 'nhap', sme_confirmed_at: '', is_sample: !!r.is_sample,
    });
    log(ctx, 'tasks', t.id, 'tao', `Tạo brief nháp từ ${r.id}`);
    return t;
  });
});

route('GET', '/api/admin/tasks', 'pl', ctx => ctx.store.find('tasks').map(t => {
  const st = taskState(ctx.store, t);
  return { ...t, phase: st.phase, roles: st.roles, team: st.team, issues: st.check ? st.check.issues : [], missing: briefMissing(t, st.roles) };
}).reverse());

route('GET', '/api/admin/tasks/:id', 'pl', ctx => {
  const { store } = ctx; const t = ensureTask(store, ctx.params.id);
  const st = taskState(store, t);
  const applications = store.find('applications', { task_id: t.id }).map(a => ({
    ...a, student: store.get('students', a.student_id), review: latestReview(store, a.id),
    reviews: store.find('reviews', { application_id: a.id }),
  }));
  return {
    task: t, request: store.get('requests', t.request_id), company: (r => r && store.get('companies', r.company_id))(store.get('requests', t.request_id)),
    roles: st.roles, team: st.team, members: st.members, check: st.check, phase: st.phase,
    missing: briefMissing(t, st.roles), applications,
    invitations: store.find('invitations', { task_id: t.id }).map(i => ({ ...i, student: store.get('students', i.student_id) })),
    events: store.find('events', e => (e.entity === 'tasks' && e.entity_id === t.id) || (e.entity === 'teams' && st.team && e.entity_id === st.team.id)),
  };
});
const TASK_FIELDS = ['title', 'objective', 'deliverables', 'inputs', 'acceptance', 'review_milestones', 'approver', 'location', 'sme_budget', 'compensation'];
route('PUT', '/api/admin/tasks/:id', 'pl', ctx => {
  const t = ensureTask(ctx.store, ctx.params.id); const b = requireBody(ctx); const patch = {};
  for (const k of TASK_FIELDS) if (typeof b[k] === 'string') patch[k] = clean.str(b[k], 4000);
  for (const k of ['start_date', 'apply_deadline']) if (b[k] !== undefined) patch[k] = clean.date(b[k]);
  if (b.duration_weeks !== undefined) patch.duration_weeks = clean.int(b.duration_weeks);
  if (b.area !== undefined && AREA_IDS.includes(b.area)) patch.area = b.area;
  if (b.mode !== undefined) patch.mode = MODES.some(m => m.id === b.mode) ? b.mode : '';
  if (b.checkin_slot !== undefined) patch.checkin_slot = SLOT_IDS.includes(b.checkin_slot) ? b.checkin_slot : '';
  for (const k of ['compensation_confirmed', 'dates_confirmed']) if (b[k] !== undefined) patch[k] = clean.bool(b[k]);
  // Editing a brief the SME already confirmed sends it back for confirmation.
  const briefKeys = Object.keys(patch).filter(k => !['compensation', 'compensation_confirmed', 'dates_confirmed', 'sme_budget', 'apply_deadline'].includes(k));
  if (t.status === 'cho-sme' && t.sme_confirmed_at && briefKeys.length) patch.sme_confirmed_at = '';
  const row = ctx.store.update('tasks', t.id, patch);
  log(ctx, 'tasks', t.id, 'sua-brief', Object.keys(patch).join(', '));
  return row;
});
function rolePatch(b, partial) {
  const p = {};
  if (!partial || b.name !== undefined) p.name = clean.str(b.name, 120);
  if (!partial || b.area !== undefined) p.area = AREA_IDS.includes(b.area) ? b.area : '';
  if (!partial || b.deliverable !== undefined) p.deliverable = clean.str(b.deliverable, 2000);
  if (!partial || b.min_skills !== undefined) p.min_skills = clean.arr(b.min_skills).filter(x => AREA_IDS.includes(x));
  if (!partial || b.hours_per_week !== undefined) p.hours_per_week = clean.int(b.hours_per_week);
  if (!partial || b.slots !== undefined) p.slots = Math.max(1, clean.int(b.slots) || 1);
  if (!partial || b.mini_task !== undefined) p.mini_task = clean.str(b.mini_task, 3000);
  if (b.is_open !== undefined) p.is_open = clean.bool(b.is_open);
  if (p.name === '' ) throw new ValidationError({ name: 'Đặt tên vai trò' });
  if (p.area === '') throw new ValidationError({ area: 'Chọn mảng của vai trò' });
  return p;
}
route('POST', '/api/admin/tasks/:id/roles', 'pl', ctx => {
  const t = ensureTask(ctx.store, ctx.params.id);
  if (!['nhap', 'cho-sme'].includes(t.status)) throw new HttpError(409, 'Chỉ thêm vai khi brief còn nháp — hoặc dùng "Mở lại vai" ở bước ghép đội');
  const p = rolePatch(requireBody(ctx), false);
  const row = ctx.store.insert('roles', { ...p, task_id: t.id, is_open: true, sort: rolesOf(ctx.store, t.id).length + 1 });
  if (t.sme_confirmed_at) ctx.store.update('tasks', t.id, { sme_confirmed_at: '' });
  log(ctx, 'tasks', t.id, 'them-vai', p.name);
  return row;
});
route('PUT', '/api/admin/roles/:id', 'pl', ctx => {
  const r = ctx.store.get('roles', ctx.params.id); if (!r) throw notFound();
  const p = rolePatch(requireBody(ctx), true);
  const row = ctx.store.update('roles', r.id, p);
  log(ctx, 'tasks', r.task_id, 'sua-vai', `${row.name}: ${Object.keys(p).join(', ')}`);
  return row;
});
route('DELETE', '/api/admin/roles/:id', 'pl', ctx => {
  const r = ctx.store.get('roles', ctx.params.id); if (!r) throw notFound();
  if (ctx.store.find('applications', { role_id: r.id }).length) throw new HttpError(409, 'Vai này đã có đơn — đóng vai thay vì xóa');
  ctx.store.remove('roles', r.id);
  log(ctx, 'tasks', r.task_id, 'xoa-vai', r.name);
  return { ok: true };
});
route('POST', '/api/admin/tasks/:id/send-to-sme', 'pl', ctx => {
  const t = ensureTask(ctx.store, ctx.params.id);
  if (t.status !== 'nhap') throw new HttpError(409, 'Brief không ở trạng thái nháp');
  const miss = briefMissing(t, rolesOf(ctx.store, t.id));
  if (miss.length) throw new HttpError(409, 'Brief còn thiếu: ' + miss.join('; '), { missing: miss });
  ctx.store.update('tasks', t.id, { status: 'cho-sme', sme_confirmed_at: '' });
  log(ctx, 'tasks', t.id, 'gui-sme', 'Gửi brief cho SME xác nhận');
  return { ok: true };
});
route('POST', '/api/admin/tasks/:id/open', 'pl', ctx => {
  const t = ensureTask(ctx.store, ctx.params.id);
  if (t.status !== 'cho-sme' || !t.sme_confirmed_at) throw new HttpError(409, 'SME cần xác nhận brief trước khi mở task');
  ctx.store.update('tasks', t.id, { status: 'dang-mo' });
  log(ctx, 'tasks', t.id, 'mo-task', 'Mở tuyển');
  return { ok: true };
});
route('POST', '/api/admin/tasks/:id/close', 'pl', ctx => {
  const t = ensureTask(ctx.store, ctx.params.id);
  ctx.store.update('tasks', t.id, { status: 'dong' });
  log(ctx, 'tasks', t.id, 'dong-task', clean.str(requireBody(ctx).note, 300));
  return { ok: true };
});

route('GET', '/api/admin/roles/:id/candidates', 'pl', ctx => {
  const { store } = ctx; const role = store.get('roles', ctx.params.id); if (!role) throw notFound();
  const task = store.get('tasks', role.task_id);
  const all = ctx.query.all === '1';
  const ranked = rankCandidates(store.find('students'), role, task, busySlotsByStudent(store, task), { onlyFit: !all });
  return {
    role, task: { id: task.id, title: task.title, start_date: task.start_date, checkin_slot: task.checkin_slot, mode: task.mode },
    candidates: ranked.map(c => ({
      ...c,
      applied: store.find('applications', a => a.student_id === c.student.id && a.role_id === role.id && !['rut', 'trung'].includes(a.status)).map(a => a.status)[0] || null,
      invited: (store.find('invitations', { student_id: c.student.id, role_id: role.id })[0] || {}).status || null,
      missing: missingProfileFields(c.student),
    })),
  };
});
route('POST', '/api/admin/roles/:id/invite', 'pl', ctx => {
  const { store } = ctx; const role = store.get('roles', ctx.params.id); if (!role) throw notFound();
  const task = store.get('tasks', role.task_id);
  if (task.status !== 'dang-mo') throw new HttpError(409, 'Task chưa mở tuyển');
  const s = store.get('students', clean.str(requireBody(ctx).student_id, 30)); if (!s) throw notFound();
  if (store.find('invitations', { student_id: s.id, role_id: role.id, status: 'da-moi' }).length) throw new HttpError(409, 'Đã mời bạn này cho vai này');
  const inv = store.insert('invitations', { role_id: role.id, task_id: task.id, student_id: s.id, invited_by: ctx.user.email, status: 'da-moi', note: clean.str(requireBody(ctx).note, 500) });
  log(ctx, 'tasks', task.id, 'moi', `Mời ${s.full_name} vào vai ${role.name}`);
  return inv;
});

route('POST', '/api/admin/applications/:id/status', 'pl', ctx => {
  const a = ctx.store.get('applications', ctx.params.id); if (!a) throw notFound();
  const st = requireBody(ctx).status;
  if (!['dang-review', 'trung', 'rut', 'da-nhan'].includes(st)) throw new ValidationError({ status: 'Trạng thái không hợp lệ ở đây — dùng form review' });
  const row = ctx.store.update('applications', a.id, { status: st });
  log(ctx, 'applications', a.id, 'trang-thai', APP_STATUS[st]);
  return row;
});
route('POST', '/api/admin/applications/:id/review', 'pl', ctx => {
  const a = ctx.store.get('applications', ctx.params.id); if (!a) throw notFound();
  const b = requireBody(ctx);
  if (!REVIEW_RESULT[b.result]) throw new ValidationError({ result: 'Chọn kết quả' });
  const reason = clean.str(b.reason, 2000);
  if (reason.length < 10) throw new ValidationError({ reason: 'Ghi lý do (ít nhất 10 ký tự) — PL cần giải thích được vì sao ghép' });
  return ctx.store.tx(() => {
    const rv = ctx.store.insert('reviews', {
      application_id: a.id, reviewer: ctx.user.email, c_output: clean.bool(b.c_output), c_start: clean.bool(b.c_start), c_quality: clean.bool(b.c_quality), result: b.result, reason,
    });
    ctx.store.update('applications', a.id, { status: REVIEW_TO_APP[b.result] });
    log(ctx, 'applications', a.id, 'review', `${REVIEW_RESULT[b.result]}: ${reason.slice(0, 120)}`);
    return rv;
  });
});

route('POST', '/api/admin/tasks/:id/team/members', 'pl', ctx => {
  const { store } = ctx; const t = ensureTask(store, ctx.params.id);
  if (t.status !== 'dang-mo') throw new HttpError(409, 'Task chưa mở tuyển');
  const b = requireBody(ctx);
  const a = store.get('applications', clean.str(b.application_id, 30));
  if (!a || a.task_id !== t.id) throw notFound();
  if (a.status !== 'de-xuat') throw new HttpError(409, 'Chỉ thêm vào đội đơn đã review "Phù hợp"');
  return store.tx(() => {
    let team = teamOf(store, t.id);
    if (!team) { team = store.insert('teams', { task_id: t.id, status: 'de-xuat', sme_confirm: 'chua', note: '' }); log(ctx, 'teams', team.id, 'tao', `Đề xuất đội cho ${t.id}`); }
    requireDraftTeam(team);
    if (store.find('team_members', { team_id: team.id, student_id: a.student_id }).length) throw new HttpError(409, 'Bạn này đã ở trong đội');
    const kind = b.kind === 'du-phong' ? 'du-phong' : 'chinh';
    const m = store.insert('team_members', { team_id: team.id, role_id: a.role_id, application_id: a.id, student_id: a.student_id, kind, confirm: 'chua', confirmed_at: '' });
    const s = store.get('students', a.student_id);
    log(ctx, 'teams', team.id, 'them-thanh-vien', `${s.full_name} — ${kind === 'chinh' ? 'chính' : 'dự phòng'}`);
    return m;
  });
});
route('PUT', '/api/admin/team-members/:id', 'pl', ctx => {
  const { store } = ctx; const m = store.get('team_members', ctx.params.id); if (!m) throw notFound();
  const team = store.get('teams', m.team_id); requireDraftTeam(team);
  const kind = requireBody(ctx).kind === 'du-phong' ? 'du-phong' : 'chinh';
  const row = store.update('team_members', m.id, { kind, confirm: m.confirm === 'dong-y' ? 'dong-y' : 'chua' });
  log(ctx, 'teams', team.id, 'doi-vai-tro', `${(store.get('students', m.student_id) || {}).full_name} → ${kind}`);
  return row;
});
route('DELETE', '/api/admin/team-members/:id', 'pl', ctx => {
  const { store } = ctx; const m = store.get('team_members', ctx.params.id); if (!m) throw notFound();
  const team = store.get('teams', m.team_id); requireDraftTeam(team);
  store.remove('team_members', m.id);
  log(ctx, 'teams', team.id, 'bo-thanh-vien', (store.get('students', m.student_id) || {}).full_name);
  return { ok: true };
});
route('POST', '/api/admin/teams/:id/request-confirmation', 'pl', ctx => {
  const { store } = ctx; const team = store.get('teams', ctx.params.id); requireDraftTeam(team);
  const task = store.get('tasks', team.task_id);
  const check = checkTeam(task, rolesOf(store, task.id), membersOf(store, team));
  if (!check.complete) throw new HttpError(409, check.issues.join(' · '), { issues: check.issues });
  return store.tx(() => {
    for (const m of store.find('team_members', { team_id: team.id })) if (m.confirm !== 'dong-y') store.update('team_members', m.id, { confirm: 'chua' });
    store.update('teams', team.id, { status: 'cho-xac-nhan', sme_confirm: 'chua' });
    log(ctx, 'teams', team.id, 'gui-xac-nhan', 'Gửi lời mời xác nhận cho thành viên và SME');
    const locked = maybeLockTeam(ctx, store.get('teams', team.id));
    return { ok: true, status: locked ? 'da-chot' : 'cho-xac-nhan' };
  });
});
route('POST', '/api/admin/teams/:id/reopen', 'pl', ctx => {
  const team = ctx.store.get('teams', ctx.params.id); if (!team) throw notFound();
  if (team.status === 'de-xuat') return { ok: true };
  ctx.store.update('teams', team.id, { status: 'de-xuat', sme_confirm: 'chua' });
  log(ctx, 'teams', team.id, 'mo-lai', clean.str(requireBody(ctx).note, 300) || 'PL mở lại đội để điều chỉnh');
  return { ok: true };
});
route('POST', '/api/admin/roles/:id/reopen', 'pl', ctx => {
  const r = ctx.store.get('roles', ctx.params.id); if (!r) throw notFound();
  ctx.store.update('roles', r.id, { is_open: true });
  log(ctx, 'tasks', r.task_id, 'mo-lai-vai', r.name);
  return { ok: true };
});

// Backup: every table as JSON, without password hashes (sessions are never exported).
route('GET', '/api/admin/export', 'pl', ctx => {
  const tables = {};
  for (const t of ['students', 'companies', 'requests', 'tasks', 'roles', 'applications', 'reviews', 'invitations', 'teams', 'team_members', 'events'])
    tables[t] = ctx.store.find(t);
  tables.users = ctx.store.find('users').map(({ password_hash, ...u }) => u);
  return { exported_at: ctx.store.now(), build: ctx.build || null, tables };
});

route('GET', '/api/admin/events', 'pl', ctx => ctx.store.find('events').slice(-300).reverse());

// import -----------------------------------------------------------------------------
route('POST', '/api/admin/import', 'pl', ctx => {
  const b = requireBody(ctx);
  const kind = b.kind === 'sme' ? 'sme' : 'waitlist';
  const rows = parseCsv(typeof b.csv === 'string' ? b.csv.slice(0, 2_000_000) : '');
  if (rows.length < 2) throw new ValidationError({ csv: 'CSV cần dòng tiêu đề và ít nhất một dòng dữ liệu' });
  const headers = rows[0];
  const fields = mapHeaders(headers, kind === 'sme' ? SME_HEADERS : WAITLIST_HEADERS);
  const report = { kind, mapping: headers.map((h, i) => ({ header: h, field: fields[i] })), created: 0, updated: 0, errors: [], preview: [] };
  const commit = clean.bool(b.commit);
  const work = () => {
    rows.slice(1).forEach((r, idx) => {
      const raw = {}; fields.forEach((f, i) => { if (f) raw[f] = (r[i] || '').trim(); });
      const line = idx + 2;
      try {
        if (kind === 'waitlist') {
          const h = parseHours(raw.hours_text);
          const data = {
            full_name: raw.full_name || '', email: normEmail(raw.email), zalo: raw.zalo || '', school: raw.school || '', major: raw.major || '',
            year: parseYear(raw.year), areas: parseAreas(raw.areas).slice(0, 2), skills: parseAreas(raw.skills),
            hours_per_week: h.hours, hours_confirmed: h.confirmed, available_from: parseDate(raw.available_from),
            mode: parseMode(raw.mode_text), experience: raw.experience || '', challenges: raw.challenges || '',
            needs_advice: /chua ro|tu van/i.test((raw.areas || '').normalize('NFD').replace(/[̀-ͯ]/g, '')),
          };
          if (!data.full_name || !isEmail(data.email)) throw new Error('thiếu họ tên hoặc email hợp lệ');
          const exists = ctx.store.find('students', s => s.email === data.email && !s.merged_into).length > 0;
          report.preview.push({ line, name: data.full_name, email: data.email, action: exists ? 'cập nhật' : 'tạo mới', areas: data.areas, hours: data.hours_per_week, hours_confirmed: data.hours_confirmed });
          if (commit) upsertStudent(ctx, data, 'import CSV');
          exists ? report.updated++ : report.created++;
        } else {
          const d = validateSmeRequest({
            company_name: raw.company_name, contact_name: raw.contact_name || raw.company_name, contact_email: raw.contact_email,
            contact_phone: raw.contact_phone, area: parseAreas(raw.area)[0] || '', description: raw.description,
            desired_output: raw.description ? '(cần làm rõ với SME)' : '', start_date: parseDate(raw.start_date),
            duration: parseDuration(raw.duration_text), budget_range: raw.budget_range, hiring_after: /co|yes/i.test(raw.hiring_text || '') ? 'co' : 'chua-ro',
          });
          report.preview.push({ line, name: d.company_name, email: d.contact_email, action: 'tạo yêu cầu', area: d.area, duration: d.duration });
          if (commit) {
            let c = ctx.store.find('companies', { contact_email: d.contact_email })[0];
            if (!c) c = ctx.store.insert('companies', { name: d.company_name, contact_name: d.contact_name, contact_email: d.contact_email, contact_phone: d.contact_phone });
            const flags = ['Import — hỏi lại sản phẩm mong muốn, dữ liệu có sẵn, hạn chót cứng'];
            if (d.duration === 'gt4w') flags.push('Trên 4 tuần — tư vấn hoặc chia chặng');
            const { company_name, contact_name, contact_email, contact_phone, ...rest } = d;
            const req = ctx.store.insert('requests', { ...rest, company_id: c.id, status: 'can-lam-ro', flags, source: 'import CSV' });
            log(ctx, 'requests', req.id, 'tao', 'Import CSV');
          }
          report.created++;
        }
      } catch (e) {
        report.errors.push({ line, message: e instanceof ValidationError ? Object.values(e.errors).join('; ') : e.message });
      }
    });
  };
  if (commit) ctx.store.tx(work); else work();
  report.committed = commit;
  if (commit) log(ctx, 'import', kind, 'import', `${report.created} mới, ${report.updated} cập nhật, ${report.errors.length} lỗi`);
  return report;
});

route('POST', '/api/admin/demo/reset', 'pl', ctx => {
  if (!ctx.demoEnabled) throw notFound();
  const scenario = ['start', 'matching', 'locked'].includes(requireBody(ctx).scenario) ? requireBody(ctx).scenario : 'start';
  const counts = ctx.seed(scenario);
  return { ok: true, scenario, counts, relogin: true };
});

export const ROUTES = R;

/** Dispatch: shared by server and browser adapters. Returns {status, body}. */
export function dispatch(method, pathname, ctx) {
  for (const r of R) {
    if (r.method !== method) continue;
    const m = pathname.match(r.re);
    if (!m) continue;
    ctx.params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    if (r.auth) {
      if (!ctx.user) return { status: 401, body: { error: 'Cần đăng nhập' } };
      if (r.auth !== 'any' && ctx.user.role !== r.auth) return { status: 404, body: { error: 'Không tìm thấy' } };
    }
    try {
      return { status: 200, body: r.handler(ctx) };
    } catch (e) {
      if (e instanceof ValidationError) return { status: 400, body: { error: e.message, errors: e.errors } };
      if (e instanceof HttpError) return { status: e.status, body: { error: e.message, ...(e.missing ? { missing: e.missing } : {}), ...(e.issues ? { issues: e.issues } : {}) } };
      throw e;
    }
  }
  return { status: 404, body: { error: 'Không có API này' } };
}
