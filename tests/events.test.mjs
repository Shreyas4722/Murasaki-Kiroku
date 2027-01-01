import test from 'node:test';
import assert from 'node:assert/strict';
import Days from '../src/days.js';
import * as E from '../src/events.js';
import { dayBlocks } from '../src/blocks.js';
import { soon } from '../src/nudge.js';

const real = Date.now; test.after(() => { Date.now = real; });
const deep = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && o[k] && typeof o[k] === 'object' ? deep(o[k], b[k]) : b[k]; return o; };
const put = (p, [m, x]) => ({ ...p, [m]: deep(p[m] || {}, x) });
const f = x => ({ name: 'Dentist', cat: 'Health', date: '2027-01-04', start: 600, end: 660, remind: null, repeat: null, days: [0], ...x });
const on = (p, d) => E.eventsOn(p, d).map(e => e.name + (typeof e.start === 'number' ? '@' + e.start : ''));
const dates = (p, from, n) => Array.from({ length: n }, (_, i) => Days.add(from, i)).filter(d => E.eventsOn(p, d).length);

test('a one-off plan can be days or months ahead, and can move across months', () => {
  let p = put({}, E.saveEvent(null, f({ date: '2027-02-01' }), false, 'e1', 1)); assert.deepEqual(dates(p, '2027-01-01', 90), ['2027-02-01']);
  p = put(p, E.saveEvent(E.eventOn(p, '2027-02-01', 'e1'), f({ date: '2028-02-29' }))); assert.deepEqual([on(p, '2027-02-01'), on(p, '2028-02-29')], [[], ['Dentist@600']]);
  p = put(p, E.dropEvent(E.eventOn(p, '2028-02-29', 'e1'))); assert.deepEqual(on(p, '2028-02-29'), []);
});
test('weekly plans fall on the chosen days and cross months and years', () => {
  const p = put({}, E.saveEvent(null, f({ date: '2026-12-29', repeat: 'week', days: [0, 3] }), false, 'e1', 1));
  assert.deepEqual(dates(p, '2026-12-20', 24), ['2026-12-31', '2027-01-04', '2027-01-07', '2027-01-11']); assert.equal(E.firstDate(f({ date: '2026-12-29', repeat: 'week', days: [0, 3] })), '2026-12-31');
});
test('monthly plans on the 31st use the last day of shorter months', () => {
  const p = put({}, E.saveEvent(null, f({ date: '2027-01-31', repeat: 'month' }), false, 'e1', 1));
  assert.deepEqual(dates(p, '2027-01-01', 125), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  assert.deepEqual([E.monthLater('2027-01-31'), E.monthLater('2027-12-05')], ['2027-02-28', '2028-01-05']);
});
test('one date of a repeat can change, move or go without touching the rest', () => {
  let p = put({}, E.saveEvent(null, f({ repeat: 'week' }), false, 'e1', 1)); const at = d => E.eventOn(p, d, 'e1');
  p = put(p, E.saveEvent(at('2027-01-11'), f({ date: '2027-01-11', name: 'Late', start: 900, end: 960 }), false, 'x', 2));
  p = put(p, E.saveEvent(at('2027-01-18'), f({ date: '2027-01-20' }), false, 'e2', 3)); p = put(p, E.dropEvent(at('2027-01-25')));
  assert.deepEqual(['04', '11', '18', '20', '25'].map(d => on(p, '2027-01-' + d)), [['Dentist@600'], ['Late@900'], [], ['Dentist@600'], []]); assert.deepEqual(on(p, '2027-02-01'), ['Dentist@600']);
});
test('changing or ending a repeat from a date keeps the past, including what was done', () => {
  let p = put({}, E.saveEvent(null, f({ repeat: 'week' }), false, 'e1', 1));
  p = put(p, E.tickEvent(E.eventOn(p, '2027-01-04', 'e1'), 99)); p = put(p, E.saveEvent(E.eventOn(p, '2027-01-18', 'e1'), f({ date: '2027-01-19', repeat: 'week', days: [1], start: 420, end: 480 }), true, 'e2', 2));
  assert.deepEqual(dates(p, '2027-01-01', 32), ['2027-01-04', '2027-01-11', '2027-01-19', '2027-01-26']); assert.equal(E.eventOn(p, '2027-01-04', 'e1').doneAt, 99);
  p = put(p, E.dropEvent(E.eventOn(p, '2027-01-26', 'e2'), true)); assert.deepEqual(dates(p, '2027-01-19', 30), ['2027-01-19']);
  p = put(p, E.tickEvent(E.eventOn(p, '2027-01-04', 'e1'), 99)); assert.equal(E.eventOn(p, '2027-01-04', 'e1').doneAt, null);
});
test('coming up skips finished plans and stays in order', () => {
  let p = put({}, E.saveEvent(null, f({ repeat: 'week' }), false, 'e1', 1)); p = put(p, E.saveEvent(null, f({ name: 'Trip', date: '2027-01-05', start: null, end: null }), false, 'e2', 2)); p = put(p, E.tickEvent(E.eventOn(p, '2027-01-04', 'e1'), 9));
  assert.deepEqual(E.coming(p, '2027-01-04', 30, 3).map(e => e.date), ['2027-01-05', '2027-01-11']);
});
test('timed plans count for overlaps and reminders, and never for the streak', () => {
  const T = { '2027-01': { tasks: { t: { name: 'A', from: '2027-01-01', at: 0 } } } }; Date.now = () => Date.parse('2027-01-06T06:00:00Z');
  let p = put(T, E.saveEvent(null, f({ remind: 10 }), false, 'e1', 1)); p = put(p, E.saveEvent(null, f({ start: null, end: null }), false, 'e2', 1));
  assert.deepEqual(dayBlocks(p, '2027-01-04').map(b => b.id), ['e1']); assert.equal(soon({ plans: p, logs: {} }, '2027-01-04', 592).length, 1);
  p = put(p, E.tickEvent(E.eventOn(p, '2027-01-04', 'e1'), 5)); assert.equal(soon({ plans: p, logs: {} }, '2027-01-04', 592).length, 0);
  assert.deepEqual(Days.evaluate(p, {}), Days.evaluate(T, {}));
});
