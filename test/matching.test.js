import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCandidate, checkTeam, teamReadyToLock, missingProfileFields } from '../public/shared/matching.js';

const task = { id: 'T', start_date: '2026-12-14', checkin_slot: 'T4-toi', mode: 'online' };
const role = { id: 'R1', name: 'Market Researcher', area: 'research', min_skills: ['research'], hours_per_week: 8, slots: 1 };
const base = { id: 'S', full_name: 'A', areas: ['research'], skills: ['research'], available_from: '2026-12-01', hours_per_week: 10, hours_confirmed: true, checkin_slots: ['T4-toi'], mode: 'online' };
const texts = r => r.reasons.map(x => x.text).join(' | ');

test('fully matching profile is "khop" with reason Khớp lịch', () => {
  const r = evaluateCandidate(base, role, task);
  assert.equal(r.level, 'khop'); assert.match(texts(r), /Khớp lịch/);
});
test('missing hours → can-xac-nhan with "Cần xác nhận giờ"', () => {
  const r = evaluateCandidate({ ...base, hours_per_week: null }, role, task);
  assert.equal(r.level, 'can-xac-nhan'); assert.match(texts(r), /Cần xác nhận giờ/); assert.doesNotMatch(texts(r), /Khớp lịch/);
});
test('unconfirmed hours from an old band → can-xac-nhan', () => {
  assert.equal(evaluateCandidate({ ...base, hours_confirmed: false }, role, task).level, 'can-xac-nhan');
});
test('too few hours, wrong check-in, late start, clash are each "vuong" with their own reason', () => {
  assert.match(texts(evaluateCandidate({ ...base, hours_per_week: 5 }, role, task)), /Thiếu giờ \(5\/8/);
  assert.match(texts(evaluateCandidate({ ...base, checkin_slots: ['T2-toi'] }, role, task)), /Vướng buổi check-in/);
  assert.match(texts(evaluateCandidate({ ...base, available_from: '2026-12-20' }, role, task)), /Bắt đầu muộn/);
  const clash = evaluateCandidate(base, role, task, { 'T4-toi': 'BW-T101' });
  assert.equal(clash.level, 'vuong'); assert.match(texts(clash), /Trùng buổi check-in với BW-T101/);
});
test('offline task rejects online-only student', () => {
  assert.equal(evaluateCandidate(base, role, { ...task, mode: 'offline' }).level, 'vuong');
});

const roles = [role, { id: 'R2', name: 'Content Strategist', area: 'marketing', hours_per_week: 8, slots: 1 }];
const st = (n, extra = {}) => ({ ...base, full_name: n, ...extra });
test('two Content people and no Research → "Thiếu vai Market Researcher"', () => {
  const c = checkTeam(task, roles, [
    { role_id: 'R2', kind: 'chinh', confirm: 'chua', student: st('Hà') },
    { role_id: 'R2', kind: 'du-phong', confirm: 'chua', student: st('Bảo') },
  ]);
  assert.equal(c.complete, false);
  assert.deepEqual(c.missingRoles.map(r => r.id), ['R1']);
  assert.ok(c.issues.includes('Thiếu vai Market Researcher'));
});
test('complete team passes; positive control for the check above', () => {
  const c = checkTeam(task, roles, [
    { role_id: 'R1', kind: 'chinh', student: st('Anh') }, { role_id: 'R2', kind: 'chinh', student: st('Hà') },
  ]);
  assert.equal(c.complete, true, c.issues.join());
});
test('no common check-in slot is reported', () => {
  const c = checkTeam(task, roles, [
    { role_id: 'R1', kind: 'chinh', student: st('Anh') }, { role_id: 'R2', kind: 'chinh', student: st('Hà', { checkin_slots: ['T2-sang'] }) },
  ]);
  assert.equal(c.commonSlot, false); assert.equal(c.complete, false);
});
test('lock needs every primary member AND the SME', () => {
  const ms = [{ kind: 'chinh', confirm: 'dong-y' }, { kind: 'chinh', confirm: 'dong-y' }, { kind: 'du-phong', confirm: 'chua' }];
  assert.equal(teamReadyToLock({ sme_confirm: 'dong-y' }, ms), true);
  assert.equal(teamReadyToLock({ sme_confirm: 'chua' }, ms), false);
  assert.equal(teamReadyToLock({ sme_confirm: 'dong-y' }, [{ kind: 'chinh', confirm: 'chua' }]), false);
  assert.equal(teamReadyToLock({ sme_confirm: 'dong-y' }, []), false);
});
test('missingProfileFields names each gap', () => {
  assert.deepEqual(missingProfileFields(base), []);
  assert.ok(missingProfileFields({ ...base, checkin_slots: [] }).includes('khung giờ check-in'));
});
