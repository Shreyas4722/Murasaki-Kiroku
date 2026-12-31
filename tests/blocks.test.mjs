import test from 'node:test';
import assert from 'node:assert/strict';
import Days from '../src/days.js';
import * as B from '../src/blocks.js';

const real = Date.now, on = iso => { Date.now = () => Date.parse(iso); };
test.after(() => { Date.now = real; });
const T = (name, x) => ({ name, from: '2027-01-01', at: 0, ...x });
const base = () => ({ '2027-01': { tasks: { a: T('A'), b: T('B', { at: 1, hard: 'hard' }), c: T('C', { at: 2, hard: 'easy' }) } } });
const deep = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && o[k] && typeof o[k] === 'object' ? deep(o[k], b[k]) : b[k]; return o; };
const save = (p, x) => ({ ...p, '2027-01': deep(p['2027-01'], x) });
const at = (p, d, id = 'a') => { const b = B.blockOf(p, d, id); return b && `${B.hm(b.start)}-${B.hm(b.end)}`; };
const slot = (s, e, remind) => ({ start: B.mins(s), end: B.mins(e), remind });

test('times read correctly and use IST', () => {
  assert.deepEqual([B.hm(0), B.hm(545), B.hm(1440), B.dur(90), B.dur(60), B.dur(15)], ['00:00', '09:05', '24:00', '1 h 30 min', '1 h', '15 min']);
  on('2027-01-01T03:40:00Z'); assert.equal(B.hm(B.nowMin()), '09:10');
  on('2027-01-01T18:29:59Z'); assert.equal(B.hm(B.nowMin()), '23:59');
  on('2027-01-01T18:30:00Z'); assert.equal(B.hm(B.nowMin()), '00:00');
});
test('one-day blocks, removal and setting again', () => {
  let p = save(base(), B.setBlock(base(), '2027-01-05', 'a', slot('09:00', '10:00')));
  assert.deepEqual([at(p, '2027-01-04'), at(p, '2027-01-05'), at(p, '2027-01-06')], [null, '09:00-10:00', null]);
  p = save(p, B.clearBlock(p, '2027-01-05', 'a')); assert.equal(at(p, '2027-01-05'), null);
  p = save(p, B.setBlock(p, '2027-01-05', 'a', slot('11:00', '12:00'))); assert.equal(at(p, '2027-01-05'), '11:00-12:00');
});
test('changing a repeat leaves earlier days alone', () => {
  let p = base(); p = save(p, B.setBlock(p, '2027-01-04', 'a', slot('07:00', '08:00'), 'all'));
  p = save(p, B.setBlock(p, '2027-01-12', 'a', slot('20:00', '21:00')));
  assert.deepEqual([at(p, '2027-01-03'), at(p, '2027-01-04'), at(p, '2027-01-12'), at(p, '2027-01-31')], [null, '07:00-08:00', '20:00-21:00', '07:00-08:00']);
  p = save(p, B.setBlock(p, '2027-01-10', 'a', slot('18:00', '19:00'), 'all'));
  assert.deepEqual([at(p, '2027-01-09'), at(p, '2027-01-10'), at(p, '2027-01-12')], ['07:00-08:00', '18:00-19:00', '18:00-19:00']);
  p = save(p, B.clearBlock(p, '2027-01-15', 'a')); assert.deepEqual([at(p, '2027-01-15'), at(p, '2027-01-16')], [null, '18:00-19:00']);
  p = save(p, B.clearBlock(p, '2027-01-20', 'a', true)); assert.deepEqual([at(p, '2027-01-19'), at(p, '2027-01-20'), at(p, '2027-01-31')], ['18:00-19:00', null, null]);
  assert.equal(B.lastRepeat(p['2027-01'], 'a'), null);
});
test('an earlier repeat replaces a later one', () => {
  let p = base(); p = save(p, B.setBlock(p, '2027-01-20', 'a', slot('07:00', '08:00'), 'all')); p = save(p, B.setBlock(p, '2027-01-10', 'a', slot('09:00', '10:00'), 'all'));
  assert.equal(at(p, '2027-01-25'), '09:00-10:00'); assert.equal(B.lastRepeat(p['2027-01'], 'a').start, 540);
});
test('weekday repeats skip weekends, but keep the day they were set on', () => {
  let p = base(); p = save(p, B.setBlock(p, '2027-01-02', 'a', slot('07:00', '08:00'), 'week')); // a Saturday
  assert.deepEqual(['2027-01-02', '2027-01-03', '2027-01-04', '2027-01-08', '2027-01-09'].map(d => at(p, d)), ['07:00-08:00', null, '07:00-08:00', '07:00-08:00', null]);
});
test('overlaps, free time and lanes', () => {
  const list = [{ id: 'a', start: 540, end: 600 }, { id: 'b', start: 570, end: 660 }, { id: 'c', start: 660, end: 720 }];
  assert.deepEqual(B.clashes(list, 600, 660, 'x').map(b => b.id), ['b']); assert.deepEqual(B.clashes(list, 540, 570, 'a'), []); assert.deepEqual(B.clashes(list, 720, 780), []);
  assert.deepEqual(B.gaps(list, 360), [{ start: 360, end: 540 }, { start: 720, end: 1440 }]);
  assert.deepEqual(B.gaps(list, 700, 710), []);
  assert.deepEqual(B.lanes(list).map(b => [b.lane, b.of]), [[0, 2], [1, 2], [0, 1]]);
});
test('finding a slot', () => {
  const list = [{ start: 360, end: 420 }, { start: 450, end: 600 }];
  assert.deepEqual([B.findSlot(list, 30, 360), B.findSlot(list, 60, 360), B.findSlot(list, 60, 607), B.findSlot([], 90, 1330), B.findSlot([], 120, 1330)], [420, 600, 615, 1335, null]);
  const f = B.fill(Days.tasksOn(base(), '2027-01-05'), list, 360);
  assert.deepEqual(f.map(b => [b.id, b.start, b.end]), [['a', 600, 660], ['b', 660, 750], ['c', 420, 450]]);
});
test('reminders come once due, and not for finished tasks', () => {
  let p = base(); p = save(p, B.setBlock(p, '2027-01-05', 'a', slot('09:00', '10:00', 10))); p = save(p, B.setBlock(p, '2027-01-05', 'b', slot('09:00', '10:00')));
  const ids = (n, l = {}) => B.due(p, l, '2027-01-05', B.mins(n)).map(b => b.id);
  assert.deepEqual([ids('08:49'), ids('08:50'), ids('08:59'), ids('09:00')], [[], ['a'], ['a'], []]);
  assert.deepEqual(ids('08:50', { '2027-01': { days: { '2027-01-05': { a: { done: 1 } } } } }), []);
});
test('blocks never change statuses or the streak', () => {
  on('2027-01-10T06:00:00Z'); const p = base(), q = save(p, B.setBlock(p, '2027-01-01', 'a', slot('09:00', '10:00'), 'all'));
  assert.deepEqual(Days.evaluate(q, {}), Days.evaluate(p, {}));
});
