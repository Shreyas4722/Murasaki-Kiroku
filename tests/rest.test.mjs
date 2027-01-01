import test from 'node:test';
import assert from 'node:assert/strict';
import Days from '../src/days.js';
import { cancel, planTrip, planned, restsLeft, takeRest, tripsLeft, whyNot } from '../src/rest.js';
import { groups, perfectWeeks, rate } from '../src/stats.js';
import { messages } from '../src/nudge.js';
import { daysTable } from '../src/backup.js';

const real = Date.now, on = (d, f) => { Date.now = () => Date.parse(d + 'T12:00:00+05:30'); try { return f(); } finally { Date.now = real; } }, at = d => Date.parse(d + 'T12:00:00+05:30');
const merge = (a, b) => { for (const k in b) a[k] = b[k] && typeof b[k] === 'object' && a[k] && typeof a[k] === 'object' ? merge(a[k], b[k]) : b[k]; return a; };
const put = (plans, changes) => { for (const [id, x] of changes) merge(plans[id.slice(5)] ||= {}, structuredClone(x)); return plans; };
const fresh = () => ({ '2027-01': { tasks: { a: { name: 'Piano', from: '2027-01-01', at: 1 } } }, '2027-02': { tasks: { a: { name: 'Piano', from: '2027-02-01', at: 1 } } } });
const logs = days => { const o = {}; for (const d of days) ((o[d.slice(0, 7)] ||= { days: {} }).days[d] = { a: { done: 1 } }); return o; };

test('a rest day freezes the streak without using a skip', () => on('2027-01-05', () => {
  const p = put(fresh(), takeRest('2027-01-03', at('2027-01-02'))), r = Days.evaluate(p, logs(['2027-01-01', '2027-01-02', '2027-01-04']));
  assert.equal(r.days['2027-01-03'].state, 'rest'); assert.equal(r.streak, 3); assert.deepEqual(r.skips, {}); assert.equal(r.frozen, false);
}));
test('finishing everything on a rest day still grows the streak', () => on('2027-01-04', () => {
  const r = Days.evaluate(put(fresh(), takeRest('2027-01-02', at('2027-01-01'))), logs(['2027-01-01', '2027-01-02', '2027-01-03'])); assert.equal(r.days['2027-01-02'].state, 'complete'); assert.equal(r.streak, 3);
}));
test('a day can’t be excused on the day itself or afterwards', () => on('2027-01-05', () => {
  for (const when of ['2027-01-03', '2027-01-04']) assert.equal(Days.evaluate(put(fresh(), takeRest('2027-01-03', at(when))), {}).days['2027-01-03'].state === 'rest', false);
  assert.match(whyNot(fresh(), '2027-01-05', '2027-01-05'), /ahead/); assert.equal(whyNot(fresh(), '2027-01-06', '2027-01-05'), '');
  // one minute before and after midnight in India
  const edge = t => Days.rests(put(fresh(), takeRest('2027-01-03', Date.parse(t))))['2027-01-03']; assert.equal(edge('2027-01-02T23:59:00+05:30'), 'rest'); assert.equal(edge('2027-01-03T00:00:00+05:30'), undefined);
}));
test('two rest days a month, even if more were saved', () => on('2027-01-10', () => {
  const p = fresh(); for (const d of ['2027-01-12', '2027-01-14', '2027-01-16']) { if (d < '2027-01-16') assert.equal(whyNot(p, d, '2027-01-10'), ''); else assert.match(whyNot(p, d, '2027-01-10'), /Both rest days in January/); put(p, takeRest(d, at('2027-01-10'))); }
  assert.deepEqual(Object.keys(Days.rests(p)), ['2027-01-12', '2027-01-14']); assert.equal(restsLeft(p, '2027-01'), 0); assert.equal(restsLeft(p, '2027-02'), 2); assert.equal(whyNot(p, '2027-02-01', '2027-01-10'), '');
}));
test('a holiday runs across months, and its length and number are limited', () => on('2027-01-10', () => {
  const p = fresh(), go = (a, b, id = 't') => planTrip(p, a, b, '2027-01-10', id, at('2027-01-10'));
  assert.match(go('2027-01-10', '2027-01-14').error, /tomorrow/); assert.match(go('2027-01-12', '2027-01-11').error, /before the first/); assert.match(go('2027-01-12', '2027-01-13').error, /This is 2/); assert.match(go('2027-01-12', '2027-01-26').error, /This is 15/); assert.match(go('', '').error, /Choose/); assert.match(go('2028-01-08', '2028-01-12').error, /next year/);
  const t = go('2027-01-28', '2027-02-10'); assert.equal(t.days.length, 14); assert.deepEqual(t.changes.map(c => c[0]), ['plan-2027-01', 'plan-2027-02']); put(p, t.changes);
  assert.match(go('2027-02-10', '2027-02-14', 'u').error, /10 February is already/); assert.equal(restsLeft(p, '2027-01'), 2);
  put(p, go('2027-03-01', '2027-03-03', 'u').changes); assert.equal(tripsLeft(p, '2027'), 0); assert.match(go('2027-04-01', '2027-04-04', 'v').error, /Both holidays in 2027/);
  on('2027-02-11', () => { const r = Days.evaluate(p, logs(Array.from({ length: 27 }, (_, i) => Days.add('2027-01-01', i)))); assert.equal(r.streak, 27); assert.deepEqual(r.skips, {}); });
}));
test('cancelling gives back what is left, and a finished day stays', () => on('2027-01-15', () => {
  const p = fresh(); put(p, planTrip(p, '2027-01-13', '2027-01-17', '2027-01-10', 't', at('2027-01-10')).changes); put(p, takeRest('2027-01-20', at('2027-01-10')));
  const l = planned(p, '2027-01-15'); assert.deepEqual(l.map(x => [x.from, x.to, x.days.length, !!x.trip]), [['2027-01-13', '2027-01-17', 3, true], ['2027-01-20', '2027-01-20', 1, false]]);
  put(p, cancel(l[0])); assert.deepEqual(Object.keys(Days.rests(p)).sort(), ['2027-01-13', '2027-01-14', '2027-01-20']); assert.equal(tripsLeft(p, '2027'), 1); put(p, cancel(l[1])); assert.equal(restsLeft(p, '2027-01'), 2);
}));
test('a holiday can take over a rest day and give it back', () => on('2027-01-10', () => {
  const p = put(fresh(), takeRest('2027-01-13', at('2027-01-10'))); put(p, planTrip(p, '2027-01-12', '2027-01-14', '2027-01-10', 't', at('2027-01-10')).changes); assert.equal(restsLeft(p, '2027-01'), 2); assert.equal(Object.keys(Days.rests(p)).length, 3);
}));
test('rest days stay out of every percentage, and out of reminders', () => {
  const p = put(fresh(), takeRest('2027-01-03', at('2027-01-02'))), l = logs(['2027-01-01', '2027-01-02']), list = ['2027-01-01', '2027-01-02', '2027-01-03'];
  on('2027-01-04', () => {
    const r = Days.evaluate(p, l); assert.deepEqual(rate(r.days, list), { done: 2, total: 2, pct: 100 }); assert.equal(groups(p, l, r.days, list, () => 'x')[0].total, 2); assert.equal(Days.series(r.days, 'day').find(x => x.from === '2027-01-03').pct, null); assert.equal(perfectWeeks(r.days), 0);
    assert.equal(Days.status({}, '2027-01-03', 'rest'), 'Rest'); assert.equal(Days.status({}, '2027-01-03'), 'Missed'); assert.match(daysTable({ plans: p, logs: l }, '2027-01-04'), /2027-01-03,Piano,Rest/);
  });
  p['2027-01'].blocks = { '2027-01-03': { a: { start: 1200, end: 1260, remind: 0 } } }; p['2027-01'].events = { e: { name: 'Dentist', from: '2027-01-03', start: 1200, end: 1230, remind: 0, at: 1 } };
  const f = { plans: p, logs: {}, settings: {} }; Date.now = () => Date.parse('2027-01-03T20:00:00+05:30'); try { assert.deepEqual(messages(f).map(m => m.title), ['Dentist']); assert.equal(Days.evaluate(p, l).resting, true); } finally { Date.now = real; }
});
