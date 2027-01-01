import test from 'node:test';
import assert from 'node:assert/strict';
import Days from '../src/days.js';
import * as I from '../src/insights.js';
import * as M from '../src/time.js';
import { span } from '../src/stats.js';

const real = Date.now; Date.now = () => Date.parse('2027-05-31T06:30:00Z'); test.after(() => { Date.now = real; });
const TODAY = '2027-05-31', ms = (d, h) => Date.parse(`${d}T00:00:00Z`) - 198e5 + h * 36e5;
// Two tasks a day from the start date; did(date, task) says whether each was done.
function life(from, did, hour = 10, extra = {}) {
  const plans = {}, logs = {};
  for (const m of new Set(span(from, 200).filter(d => d <= TODAY).map(d => d.slice(0, 7)))) plans[m] = { tasks: { a: { name: 'Run', cat: 'Fitness', from: m + '-01' > from ? m + '-01' : from, at: 1 }, b: { name: 'Read', cat: 'Study', from: m + '-01' > from ? m + '-01' : from, at: 2 } }, ...extra };
  for (const d of span(from, 200).filter(d => d < TODAY)) for (const t of ['a', 'b']) if (did(d, t)) ((logs[d.slice(0, 7)] ||= { days: {} }).days[d] ||= {})[t] = { done: ms(d, hour) };
  return { plans, logs, journal: {} };
}
const run = x => [x, Days.evaluate(x.plans, x.logs)], found = x => I.patterns(...run(x), TODAY).list.map(p => p.text), noise = d => (Date.parse(d) / 864e5 * 7919 + 13) % 11;

test('the score waits for a week of days', () => { const s = I.score(...run(life('2027-05-27', () => true)), TODAY); assert.deepEqual([s.score, s.need], [null, 3]); });
test('the score is 100 when everything is done, and one bad day costs little', () => {
  assert.equal(I.score(...run(life('2027-04-01', () => true)), TODAY).score, 100);
  const s = I.score(...run(life('2027-04-01', d => d !== '2027-05-20')), TODAY); assert.ok(s.score >= 95 && s.score < 100); assert.deepEqual(s.parts.map(p => p.name), ['Tasks done', 'Days you showed up']);
  assert.equal(I.score(...run(life('2027-04-01', () => false)), TODAY).score, 0);
});
test('scheduled things and weekly goals join the score once there are enough of them', () => {
  const x = life('2027-04-01', () => true, 10, { slots: { a: { '2027-05-01': { start: 420, end: 450, days: 'all' } } } }); x.journal = { '2027-05': { weeks: { '2027-05-10': { goals: { a: { done: true }, b: { done: false }, c: { done: false }, d: { gone: true } } } } } };
  const s = I.score(...run(x), TODAY); assert.deepEqual(s.parts.map(p => [p.name, p.done, p.total]).slice(2), [['Scheduled things done', 29, 29], ['Weekly goals reached', 1, 3]]); assert.equal(s.score, 93);
});
test('no patterns from too few days, or from ordinary ups and downs', () => {
  assert.deepEqual(I.patterns(...run(life('2027-05-20', d => Days.weekday(d) < 5)), TODAY), { list: [], days: 11 });
  assert.deepEqual(found(life('2027-03-01', (d, t) => noise(d) > (t === 'a' ? 3 : 4), 10)).filter(t => !/tick off/.test(t)), []);
});
test('it finds weekends, categories, moods and change over time', () => {
  assert.ok(found(life('2027-03-01', (d, t) => Days.weekday(d) < 5 || (t === 'a' && noise(d) > 7))).includes('You get less done at weekends.'));
  assert.ok(found(life('2027-03-01', (d, t) => t === 'a' || noise(d) > 6)).some(t => /consistent with (fitness|study)/.test(t)));
  assert.ok(found(life('2027-03-01', d => Days.weekday(d) !== 2 || noise(d) > 8)).includes('Wednesdays are your hardest day.'));
  assert.ok(found(life('2027-03-01', d => d > '2027-05-03' ? noise(d) > 0 : noise(d) > 5)).includes('You are more consistent than a month ago.'));
  const x = life('2027-03-01', d => noise(d) > 4); for (const d of span('2027-05-01', 30)) (x.journal['2027-05'] ||= { days: {} }).days[d] = { mood: noise(d) > 4 ? 5 : 1 }; assert.ok(found(x).includes('You get more done on days you feel good or bright.'));
  assert.ok(found(life('2027-03-01', () => true, 9.5)).some(t => /^You tick off most of your tasks between 08:00 and 11:00/.test(t)));
});
test('planned and actual time line up by activity and by category', () => {
  const x = life('2027-05-01', () => true, 10, { slots: { b: { '2027-05-01': { start: 540, end: 600, days: 'all' } } } }), at = '2027-05-10';
  x.logs['2027-05'].time = { [at]: { e1: { task: 'b', name: 'Read', cat: 'Study', start: 545, min: 40, at: 1 }, e2: { task: null, name: 'Nap', cat: 'Health', start: 800, min: 20, at: 2 }, e3: { task: 'b', name: 'Read', cat: 'Study', start: 5, min: 9, gone: true } } };
  assert.deepEqual(M.compare(x.plans, x.logs, [at], 'item').map(r => [r.name, r.planned, r.actual]), [['Read', 60, 40], ['Nap', 0, 20]]);
  assert.deepEqual(M.compare(x.plans, x.logs, [at, '2027-05-11']).map(r => [r.name, r.planned, r.actual]), [['Study', 120, 40], ['Health', 0, 20]]);
  for (const d of span('2027-05-01', 25)) (x.logs['2027-05'].time[d] ||= {}).z = { task: 'b', name: 'Read', cat: 'Study', start: 540, min: 90, at: 1 }; assert.ok(found(x).includes('Study usually takes longer than you plan.'));
});
test('every sprint length counts its work and not its breaks', () => {
  const m = 6e4, at = (mode, n) => M.minutes({ base: n * m, run: 0, mode }, 0);
  for (const [w, r] of M.SPRINTS) { const k = `${w}/${r}`; assert.equal(at(k, w), w); assert.equal(at(k, w + r), w); assert.equal(at(k, w + r + 7), w + 7); assert.equal(at(k, 2 * (w + r)), 2 * w); const s = M.sprint(k); assert.deepEqual([M.cycle(0, s).rest, M.cycle(w * m, s).rest, M.cycle((w + r) * m, s).round], [false, true, 2]); }
  assert.deepEqual(M.SPRINTS.map(s => s.join('/')), ['15/5', '25/5', '45/5', '60/10', '90/15']); assert.equal(M.sprint('up'), null); assert.equal(M.sprint('7/3'), null); assert.equal(M.sprint(undefined), null);
});
test('changing the timer length never adds or loses minutes', () => {
  const m = 6e4; let c = { base: 0, run: 1, mode: 'up' }, now = 1 + 40 * m; c = M.setMode(c, '25/5', now); assert.equal(M.minutes(c, now), 40); now += 28 * m; assert.equal(M.minutes(c, now), 65);
  c = M.setMode(c, '90/15', now); assert.equal(M.minutes(c, now), 65); now += 10 * m; assert.equal(M.minutes(c, now), 75); assert.equal(M.setMode(c, '90/15', now), c); assert.equal(M.setMode({ base: 5 * m, run: 0, mode: 'up' }, 'pomo', now).run, 0);
});
test('the timer leaves out rests, pauses and forgotten tabs', () => {
  const m = 6e4; assert.equal(M.minutes({ base: 0, run: 1, mode: 'pomo' }, 1 + 28 * m), 25); assert.equal(M.minutes({ base: 0, run: 1, mode: 'pomo' }, 1 + 40 * m), 35);
  assert.equal(M.minutes({ base: 50 * m, run: 0, off: 30 * m }, 9e9), 20);
  assert.equal(M.minutes(M.settle({ base: 0, run: 1, seen: 1 + 12 * m }, 1 + 600 * m), 1 + 600 * m), 12); assert.equal(M.settle({ base: 0, run: 1, seen: 1 }, 1 + 90 * m).run, 1);
});
test('a Minimum Day shrinks only the tasks that have a smaller version', () => {
  const logs = { '2027-05': { small: { '2027-05-02': 5, '2027-05-03': null } } }, t = { name: 'Run', min: 'Walk round the block' };
  assert.deepEqual([M.nameOn(logs, '2027-05-02', t), M.nameOn(logs, '2027-05-03', t), M.nameOn(logs, '2027-05-02', { name: 'Read' }), M.smallDays(logs, '2027-05')], ['Walk round the block', 'Run', 'Read', 1]);
});
