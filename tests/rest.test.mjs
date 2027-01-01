import test from 'node:test';
import assert from 'node:assert/strict';
import Days from '../src/days.js';
import { cancel, examsLeft, planExams, planTrip, planned, restsLeft, takeRest, tripsLeft, whyNot } from '../src/rest.js';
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

test('an exam week freezes the streak and uses nothing else', () => on('2027-01-10', () => {
  const p = fresh(), x = planExams(p, '2027-01-11', '2027-01-17', '2027-01-10', 'x1', at('2027-01-10')); assert.equal(x.days.length, 7); put(p, x.changes);
  assert.equal(restsLeft(p, '2027-01'), 2); assert.equal(tripsLeft(p, '2027'), 2); assert.equal(examsLeft(p, '2027'), 23);
  on('2027-01-18', () => { const l = logs(Array.from({ length: 10 }, (_, i) => Days.add('2027-01-01', i))), r = Days.evaluate(p, l); assert.equal(r.streak, 10); assert.deepEqual(r.skips, {}); assert.equal(Days.status({}, '2027-01-12', r.rest['2027-01-12']), 'Exam'); assert.equal(rate(r.days, ['2027-01-12']).total, 0); assert.match(daysTable({ plans: p, logs: l }, '2027-01-18'), /2027-01-12,Piano,Exam/); });
}));
test('exam days: one day, ahead only, 30 a year, never over a holiday', () => on('2027-01-10', () => {
  const p = fresh(), go = (a, b, id) => planExams(p, a, b, '2027-01-10', id, at('2027-01-10'));
  assert.match(go('2027-01-10', '2027-01-10', 'a').error, /a day ahead/); assert.match(go('2027-01-12', '2027-01-11', 'a').error, /before the first/); assert.match(go('2027-01-12', '2027-02-11', 'a').error, /31 days in 2027, and you have 30 left/);
  put(p, go('2027-01-12', '2027-01-12', 'a').changes); assert.match(go('2027-01-12', '2027-01-13', 'b').error, /12 January is already an exam day/); put(p, planTrip(p, '2027-02-01', '2027-02-04', '2027-01-10', 't', at('2027-01-10')).changes); assert.match(go('2027-02-04', '2027-02-05', 'b').error, /4 February is already in a holiday/); assert.match(planTrip(p, '2027-01-11', '2027-01-14', '2027-01-10', 'u', 1).error, /already an exam day/);
  put(p, go('2027-03-01', '2027-03-29', 'c').changes); assert.match(go('2027-05-01', '2027-05-01', 'd').error, /All 30/); assert.equal(go('2028-01-02', '2028-01-04', 'd').days.length, 3);
  // Too late, or beyond the limit, counts for nothing even if it was saved.
  p['2027-01'].rest['2027-01-20'] = { at: at('2027-01-20'), exam: 'z' }; p['2027-04'] = { rest: { '2027-04-02': { at: 1, exam: 'z' } } }; assert.equal(Days.rests(p)['2027-01-20'], undefined); assert.equal(Days.rests(p)['2027-04-02'], undefined);
}));
test('exams give back a rest day they cover, and one day can be taken out', () => on('2027-01-10', () => {
  const p = put(fresh(), takeRest('2027-01-12', at('2027-01-10'))); put(p, planExams(p, '2027-01-11', '2027-01-15', '2027-01-10', 'x', at('2027-01-10')).changes); assert.equal(restsLeft(p, '2027-01'), 2);
  put(p, cancel({ days: ['2027-01-13'] })); const [x] = planned(p, '2027-01-10'); assert.deepEqual([x.exam, x.from, x.to, x.days.length], [true, '2027-01-11', '2027-01-15', 4]); assert.equal(examsLeft(p, '2027'), 26);
  on('2027-01-12', () => { put(p, cancel(planned(p, '2027-01-12')[0])); assert.deepEqual(Object.keys(Days.rests(p)), ['2027-01-11']); });
  put(p, takeRest('2027-01-20', at('2027-01-10'))); assert.equal(Days.rests(p)['2027-01-20'], 'rest');
}));
test('no daily-task reminders on an exam day, but the exam itself still reminds', () => {
  const p = put(fresh(), planExams(fresh(), '2027-01-03', '2027-01-03', '2027-01-02', 'x', at('2027-01-02')).changes); p['2027-01'].blocks = { '2027-01-03': { a: { start: 1200, end: 1260, remind: 0 } } }; p['2027-01'].events = { e: { name: 'Maths exam', from: '2027-01-03', start: 1200, end: 1230, remind: 0, at: 1 } };
  Date.now = () => Date.parse('2027-01-03T20:00:00+05:30'); try { assert.deepEqual(messages({ plans: p, logs: {}, settings: {} }).map(m => m.title), ['Maths exam']); } finally { Date.now = real; }
});
