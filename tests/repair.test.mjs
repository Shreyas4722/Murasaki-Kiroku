import test from 'node:test';
import assert from 'node:assert/strict';
import Days from '../src/days.js';
import { withStreak } from '../src/nudge.js';
import { rate } from '../src/stats.js';
const real = Date.now, add = Days.add, on = (d, f) => { Date.now = () => Date.parse(d + 'T12:00:00+05:30'); try { return f(); } finally { Date.now = real; } };
const plans = { '2027-01': { tasks: { a: { name: 'Piano', from: '2027-01-01', at: 1 }, b: { name: 'Study', from: '2027-01-01', at: 2 } } }, '2027-02': { tasks: { a: { name: 'Piano', from: '2027-02-01', at: 1 } } } };
// Every day from the 1st is done except those listed. focus: { date: minutes }.
function logs(until, missed, focus = {}, extra = {}) { const o = {}; const m = d => o[d.slice(0, 7)] ||= { days: {}, time: {} }; for (let d = '2027-01-01'; d <= until; d = add(d, 1)) if (!missed.includes(+d.slice(8) + (d > '2027-01-31' ? 31 : 0))) m(d).days[d] = { a: { done: 1 }, b: { done: 1 } }; for (const d in focus) m(d).time[d] = { x: { min: focus[d], focus: true }, ...extra }; return o; }
const J = n => `2027-01-${String(n).padStart(2, '0')}`, at = (d, l, p = plans) => on(d, () => Days.evaluate(p, l));
// The 2nd and 3rd use the skips, so the 10th is really missed, after a streak of 7 (the 1st, and the 4th to the 9th).

test('all tasks and 25 minutes of focus the next day bring the streak back', () => {
  const r = at(J(11), logs(J(11), [2, 3, 10], { [J(11)]: 25 })); assert.equal(r.days[J(10)].state, 'missed'); assert.equal(r.days[J(10)].repaired, J(11)); assert.equal(r.streak, 8); assert.deepEqual(r.mended, { d: J(10), streak: 7 }); assert.equal(r.repair, null); assert.equal(r.best, 8);
  assert.equal(at(J(13), logs(J(13), [2, 3, 10], { [J(11)]: 25 })).streak, 10);
});
test('one without the other is not enough, and Home can say what is left', () => {
  const few = at(J(11), logs(J(11), [2, 3, 10], { [J(11)]: 24 })); assert.equal(few.streak, 1); assert.deepEqual(few.repair, { d: J(10), streak: 7, focus: 24, need: 25 });
  const none = at(J(11), logs(J(10), [2, 3, 10], { [J(11)]: 60 })); assert.equal(none.streak, 0); assert.equal(none.repair.focus, 60); assert.equal(none.mended, null);
});
test('only the focus timer counts: not time added by hand, not deleted time', () => {
  const r = at(J(11), logs(J(11), [2, 3, 10], { [J(11)]: 20 }, { y: { min: 60, focus: false }, z: { min: 60, focus: true, gone: true }, n: null })); assert.equal(r.repair.focus, 20); assert.equal(r.streak, 1);
  const two = at(J(11), logs(J(11), [2, 3, 10], { [J(11)]: 15 }, { y: { min: 10, focus: true } })); assert.equal(two.streak, 8);
});
test('the chance lasts one day', () => {
  const late = at(J(12), logs(J(12), [2, 3, 10], { [J(12)]: 90 })); assert.equal(late.streak, 2); assert.equal(late.repair, null);
  const twice = at(J(12), logs(J(12), [2, 3, 10, 11], { [J(12)]: 90 })); assert.equal(twice.streak, 1); assert.equal(twice.repair, null);
});
test('a rest day in between doesn’t use up the chance', () => {
  const p = structuredClone(plans); p['2027-01'].rest = { [J(11)]: { at: Date.parse(J(9)) } };
  assert.ok(at(J(11), logs(J(10), [2, 3, 10]), p).repair); assert.equal(at(J(12), logs(J(12), [2, 3, 10, 11], { [J(12)]: 30 }), p).streak, 8);
});
test('once a month, and a new month has a new one', () => {
  const l = logs(J(16), [2, 3, 10, 15], { [J(11)]: 25, [J(16)]: 25 }), r = at(J(16), l); assert.equal(r.days[J(10)].repaired, J(11)); assert.equal(r.days[J(15)].repaired, undefined); assert.equal(r.streak, 1); assert.equal(r.repair, null);
  const f = at('2027-02-06', logs('2027-02-06', [2, 3, 10, 32, 33, 36], { [J(11)]: 25, '2027-02-06': 25 })); assert.equal(f.days['2027-02-05'].repaired, '2027-02-06'); assert.equal(f.streak, f.mended.streak + 1);
});
test('short streaks and skipped days have nothing to repair', () => {
  assert.equal(at(J(6), logs(J(5), [2, 3, 5])).repair, null); assert.equal(at(J(4), logs(J(3), [3])).repair, null);
});
test('the missed day stays in the percentages, so they stay honest', () => { const r = at(J(11), logs(J(11), [2, 3, 10], { [J(11)]: 25 })); assert.deepEqual(rate(r.days, [J(10), J(11)]), { done: 2, total: 4, pct: 50 }); });
test('the evening reminder explains the repair', () => {
  on(J(11), () => { assert.equal(withStreak({ body: 'Piano.' }, { plans, logs: logs(J(10), [2, 3, 10], { [J(11)]: 10 }) }).body, 'Piano. Finish by midnight, with 15 more minutes of focus, to repair your 7-day streak.'); assert.equal(withStreak({ body: 'Piano.' }, { plans, logs: logs(J(10), [2, 3, 10], { [J(11)]: 30 }) }).body, 'Piano. Finish by midnight to repair your 7-day streak.'); });
});
