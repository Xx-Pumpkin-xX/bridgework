import { test } from 'node:test';
import assert from 'node:assert/strict';
import { world } from './helpers.js';

test('scenario "matching" reports the Research gap; "locked" ends Đã chốt', () => {
  const m = world('matching');
  const t = m.call('GET', '/api/admin/tasks/BW-T001', {}, m.pl).body;
  assert.equal(t.phase, 'thieu-vai'); assert.ok(t.check.issues.includes('Thiếu vai Market Researcher'));
  assert.equal(t.members.filter(x => x.kind === 'du-phong').length, 1, 'second Content person is backup');
  const l = world('locked');
  const tl = l.call('GET', '/api/admin/tasks/BW-T001', {}, l.pl).body;
  assert.equal(tl.team.status, 'da-chot'); assert.equal(tl.phase, 'du-nguoi');
});

test('full demo walk from "matching" through the API locks the team only after both sides confirm', () => {
  const w = world('matching');
  const role = w.store.find('roles', { task_id: 'BW-T001', name: 'Market Researcher' })[0];
  const sid = w.research.student_id;
  assert.equal(w.call('POST', `/api/admin/roles/${role.id}/invite`, { student_id: sid }, w.pl).status, 200);
  const inv = w.call('GET', '/api/me/student', {}, w.research).body.invitations;
  assert.equal(inv[0].status, 'da-moi');
  const app = w.call('POST', '/api/applications', { task_id: 'BW-T001', role_id: role.id, full_name: 'Trần Minh Anh', email: 'minhanh@bridgework.demo', mini_task_answer: 'x'.repeat(40), confirm_schedule: true, confirm_hours: true, confirm_checkin: true, confirm_compensation: true });
  assert.equal(app.status, 200, JSON.stringify(app.body));
  // cannot add before review (negative), can after (positive)
  assert.equal(w.call('POST', '/api/admin/tasks/BW-T001/team/members', { application_id: app.body.id }, w.pl).status, 409);
  assert.equal(w.call('POST', `/api/admin/applications/${app.body.id}/review`, { result: 'phu-hop', reason: 'Bám đúng đầu ra persona.' }, w.pl).status, 200);
  assert.equal(w.call('POST', '/api/admin/tasks/BW-T001/team/members', { application_id: app.body.id, kind: 'chinh' }, w.pl).status, 200);
  const team = w.store.find('teams', { task_id: 'BW-T001' })[0];
  assert.equal(w.call('POST', `/api/admin/teams/${team.id}/request-confirmation`, {}, w.pl).body.status, 'cho-xac-nhan');
  for (const u of [w.research, w.content]) {
    const m = w.store.find('team_members', { team_id: team.id, student_id: u.student_id })[0];
    w.call('POST', `/api/me/team-members/${m.id}/confirm`, { answer: 'dong-y' }, u);
  }
  assert.equal(w.store.get('teams', team.id).status, 'cho-xac-nhan', 'students alone must not lock');
  assert.equal(w.call('POST', `/api/me/teams/${team.id}/confirm`, { answer: 'dong-y' }, w.sme).body.team, 'da-chot');
  assert.ok(w.store.find('events', { entity: 'teams', entity_id: team.id, action: 'da-chot' }).length === 1);
});

test('a declining member sends the team back to Đề xuất', () => {
  const w = world('matching');
  const role = w.store.find('roles', { task_id: 'BW-T001', name: 'Market Researcher' })[0];
  const app = w.call('POST', '/api/applications', { task_id: 'BW-T001', role_id: role.id, full_name: 'Trần Minh Anh', email: 'minhanh@bridgework.demo', mini_task_answer: 'x'.repeat(40), confirm_schedule: true, confirm_hours: true, confirm_checkin: true, confirm_compensation: true }).body;
  w.call('POST', `/api/admin/applications/${app.id}/review`, { result: 'phu-hop', reason: 'ok ok ok ok ok' }, w.pl);
  w.call('POST', '/api/admin/tasks/BW-T001/team/members', { application_id: app.id }, w.pl);
  const team = w.store.find('teams', { task_id: 'BW-T001' })[0];
  w.call('POST', `/api/admin/teams/${team.id}/request-confirmation`, {}, w.pl);
  const m = w.store.find('team_members', { team_id: team.id, student_id: w.content.student_id })[0];
  assert.equal(w.call('POST', `/api/me/team-members/${m.id}/confirm`, { answer: 'tu-choi' }, w.content).body.team, 'de-xuat');
  const t = w.call('GET', '/api/admin/tasks/BW-T001', {}, w.pl).body;
  assert.ok(t.check.issues.some(i => i.includes('từ chối')));
});

test('task cannot open before SME confirms the brief (with positive control)', () => {
  const w = world('start');
  const t = w.call('POST', '/api/admin/requests/REQ-001/task', {}, w.pl).body;
  assert.equal(w.call('POST', `/api/admin/tasks/${t.id}/send-to-sme`, {}, w.pl).status, 409, 'incomplete brief is refused');
  w.call('PUT', `/api/admin/tasks/${t.id}`, { objective: 'o', deliverables: 'd', inputs: 'i', acceptance: 'a', review_milestones: 'm', approver: 'p', start_date: '2027-01-10', duration_weeks: 3, mode: 'online', checkin_slot: 'T4-toi', apply_deadline: '2027-01-05' }, w.pl);
  w.call('POST', `/api/admin/tasks/${t.id}/roles`, { name: 'R', area: 'research', deliverable: 'x', min_skills: ['research'], hours_per_week: 8, slots: 1, mini_task: 'm' }, w.pl);
  assert.equal(w.call('POST', `/api/admin/tasks/${t.id}/send-to-sme`, {}, w.pl).status, 200);
  assert.equal(w.call('POST', `/api/admin/tasks/${t.id}/open`, {}, w.pl).status, 409);
  assert.equal(w.call('POST', `/api/me/tasks/${t.id}/confirm-brief`, { answer: 'dong-y' }, w.sme).status, 200);
  assert.equal(w.store.get('requests', 'REQ-001').status, 'brief-xac-nhan');
  assert.equal(w.call('POST', `/api/admin/tasks/${t.id}/open`, {}, w.pl).status, 200);
});

test('roles: student/SME get 404 on PL routes, guests 401, PL 200 (control)', () => {
  const w = world();
  assert.equal(w.call('GET', '/api/admin/dashboard', {}, w.research).status, 404);
  assert.equal(w.call('GET', '/api/admin/dashboard', {}, w.sme).status, 404);
  assert.equal(w.call('GET', '/api/admin/dashboard').status, 401);
  assert.equal(w.call('GET', '/api/admin/dashboard', {}, w.pl).status, 200);
  // an SME cannot confirm another company's brief
  const other = w.store.find('tasks', { id: 'BW-T102' })[0];
  assert.equal(w.call('POST', `/api/me/tasks/${other.id}/confirm-brief`, { answer: 'dong-y' }, w.sme).status, 404);
});

test('public task API never exposes the SME budget or an unconfirmed compensation', () => {
  const w = world();
  const t = w.call('GET', '/api/tasks/BW-T001').body;
  assert.equal('sme_budget' in t, false);
  assert.equal(t.compensation, null);
  w.call('PUT', '/api/admin/tasks/BW-T001', { compensation: '1.500.000đ', compensation_confirmed: true }, w.pl);
  assert.equal(w.call('GET', '/api/tasks/BW-T001').body.compensation, '1.500.000đ');
});

test('re-applying to the same role is accepted and flagged as duplicate', () => {
  const w = world();
  const role = w.store.find('roles', { task_id: 'BW-T001', name: 'Content Strategist' })[0];
  const r = w.call('POST', '/api/applications', { task_id: 'BW-T001', role_id: role.id, full_name: 'Nguyễn Thu Hà', email: 'thuha@bridgework.demo', mini_task_answer: 'y'.repeat(40), confirm_schedule: true, confirm_hours: true, confirm_checkin: true, confirm_compensation: true });
  assert.equal(r.status, 200); assert.equal(r.body.duplicate, true);
});

test('application must confirm schedule/hours/check-in/compensation', () => {
  const w = world();
  const role = w.store.find('roles', { task_id: 'BW-T001' })[0];
  const r = w.call('POST', '/api/applications', { task_id: 'BW-T001', role_id: role.id, full_name: 'X', email: 'x@example.com', mini_task_answer: 'z'.repeat(40) });
  assert.equal(r.status, 400); assert.ok(r.body.errors.confirm_checkin);
});

test('reviews and events are append-only', () => {
  const w = world();
  const rv = w.store.find('reviews')[0];
  assert.throws(() => w.store.update('reviews', rv.id, { result: 'chua-phu-hop' }), /append-only/);
  assert.throws(() => w.store.remove('events', w.store.find('events')[0].id), /append-only/);
});

test('wrong types on public routes are rejected, not thrown', () => {
  const w = world();
  for (const body of [{ email: true, password: false }, { email: ['a'], password: { x: 1 } }, null]) {
    const r = w.call('POST', '/api/auth/login', body);
    assert.equal(r.status, 401);
  }
  assert.equal(w.call('POST', '/api/waitlist', { full_name: 123, email: {}, areas: 'not-an-area' }).status, 400);
});

test('export is PL-only and never contains password hashes', () => {
  const w = world();
  assert.equal(w.call('GET', '/api/admin/export', {}, w.research).status, 404);
  const r = w.call('GET', '/api/admin/export', {}, w.pl);
  assert.equal(r.status, 200);
  assert.ok(r.body.tables.users.length >= 4);
  assert.equal(JSON.stringify(r.body).includes('password_hash'), false);
  assert.ok(r.body.tables.applications.length > 0);
});
