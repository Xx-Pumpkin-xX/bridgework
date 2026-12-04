import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, parseHours, parseAreas, parseDate } from '../public/shared/csv.js';
import { world } from './helpers.js';

test('CSV parser handles quotes, commas and newlines in fields', () => {
  const rows = parseCsv('a,b\n"x, y","line1\nline2 ""q"""\n');
  assert.deepEqual(rows, [['a', 'b'], ['x, y', 'line1\nline2 "q"']]);
});
test('old hour bands are taken as the lower bound and flagged unconfirmed', () => {
  assert.deepEqual(parseHours('5-8 giờ'), { hours: 5, confirmed: false });
  assert.deepEqual(parseHours('8-12 giờ'), { hours: 8, confirmed: false });
  assert.deepEqual(parseHours('10'), { hours: 10, confirmed: true });
});
test('free-text areas and dd/mm/yyyy dates map to ids', () => {
  assert.deepEqual(parseAreas('Marketing & Content, Market Research'), ['marketing', 'research']);
  assert.equal(parseDate('01/12/2026 10:02'), '2026-12-01');
});
test('import dry-run writes nothing; commit writes and reports counts', () => {
  const w = world();
  const csv = 'Họ và tên,Email,Trường,Mảng quan tâm,Số giờ rảnh mỗi tuần\nA B,ab@example.com,ĐH X,Data & Business Analysis,5-8 giờ\n,bad,ĐH Y,,\nThu Hà mới,thuha@bridgework.demo,ĐH Z,Marketing,10\n';
  const before = w.store.find('students').length;
  const dry = w.call('POST', '/api/admin/import', { kind: 'waitlist', csv, commit: false }, w.pl).body;
  assert.equal(dry.created, 1); assert.equal(dry.updated, 1); assert.equal(dry.errors.length, 1);
  assert.equal(w.store.find('students').length, before, 'dry run must not write');
  const done = w.call('POST', '/api/admin/import', { kind: 'waitlist', csv, commit: true }, w.pl).body;
  assert.equal(done.committed, true);
  assert.equal(w.store.find('students').length, before + 1);
  const s = w.store.find('students', { email: 'ab@example.com' })[0];
  assert.equal(s.hours_per_week, 5); assert.equal(s.hours_confirmed, false);
});
