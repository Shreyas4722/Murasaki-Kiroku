import test from 'node:test';
import assert from 'node:assert/strict';
import Days from '../src/days.js';
import * as S from '../src/stats.js';

const real = Date.now, on = iso => { Date.now = () => Date.parse(iso); };
test.after(() => { Date.now = real; });
const T = (from, x = {}) => ({ name: 'x', from, at: 1, ...x });
const plan = (m, tasks) => ({ [m]: { tasks } });
const log = (...days) => { const o = {}; for (const [d, ...ids] of days) (o[d.slice(0, 7)] ||= { days: {} }).days[d] = Object.fromEntries(ids.map(i => [i, { started: 1, done: 2 }])); return o; };
const run = (m, n) => S.span(m + '-01', n).map(d => [d, 'a']);

test('days follow Asia/Kolkata for any moment, including where other countries change their clocks', () => {
  for (let t = Date.UTC(2026, 11, 30); t < Date.UTC(2028, 0, 3); t += 37 * 6e4) { on(new Date(t).toISOString()); assert.equal(Days.today(), new Date(t + 198e5).toISOString().slice(0, 10)); }
});
test('the device timezone does not change the day', async () => {
  const { execFileSync } = await import('node:child_process');
  const code = `Date.now=()=>Date.parse('2027-03-14T18:31:00Z');import(${JSON.stringify(new URL('../src/days.js', import.meta.url).href)}).then(m=>console.log(m.default.today()))`;
  for (const TZ of ['America/New_York', 'Pacific/Auckland', 'UTC']) assert.equal(execFileSync(process.execPath, ['-e', code], { env: { ...process.env, TZ } }).toString().trim(), '2027-03-15');
});
test('streak: complete, one skip, two skips, a third miss, then a new month', () => {
  const p = { ...plan('2027-01', { a: T('2027-01-25') }), ...plan('2027-02', { a: T('2027-02-01') }) };
  const l = log(['2027-01-25', 'a'], ['2027-01-26', 'a'], ['2027-01-28', 'a'], ['2027-01-30', 'a'], ['2027-02-02', 'a']);
  const at = d => { on(d + 'T06:00:00Z'); const s = Days.evaluate(p, l); return [s.streak, s.skips[d.slice(0, 7)] || 0, s.frozen]; };
  assert.deepEqual(at('2027-01-27'), [2, 0, false]); assert.deepEqual(at('2027-01-28'), [3, 1, false]);
  assert.deepEqual(at('2027-01-30'), [4, 2, false]); assert.deepEqual(at('2027-01-31'), [4, 2, false]);
  assert.deepEqual(at('2027-02-01'), [0, 0, false]); // the 31st was a third miss
  assert.deepEqual(at('2027-02-02'), [1, 1, false]); // a new month brings two new skips; finishing the 2nd unfreezes the streak
});
test('an unfinished today never lowers the rate', () => {
  const p = plan('2027-01', { a: T('2027-01-01'), b: T('2027-01-01') });
  on('2027-01-02T06:00:00Z'); const l = log(['2027-01-01', 'a', 'b']), s = Days.evaluate(p, l);
  assert.equal(S.rate(s.days, S.monthDays('2027-01')).pct, 100);
  assert.equal(S.rate({}, S.monthDays('2027-01')).pct, null);
});
test('heat levels', () => {
  assert.deepEqual([undefined, [0, 4], [1, 4], [2, 4], [3, 4], [4, 4]].map(x => S.heat(x && { done: x[0], total: x[1] })), [null, 0, 1, 2, 3, 4]);
});
test('badges unlock on the day the streak is reached and stay unlocked', () => {
  const p = plan('2027-01', { a: T('2027-01-01') }); on('2027-01-20T06:00:00Z');
  const s = Days.evaluate(p, log(...run('2027-01', 7))), b = S.badges(s.days);
  assert.equal(s.streak, 0); assert.deepEqual(b.map(x => x.on), ['2027-01-03', '2027-01-07', null, null, null, null]);
});
test('a perfect week is Monday to Sunday with every day complete', () => {
  const p = plan('2027-01', { a: T('2027-01-01') }); on('2027-01-20T06:00:00Z');
  assert.equal(S.perfectWeeks(Days.evaluate(p, log(...run('2027-01', 9))).days), 0);
  assert.equal(S.perfectWeeks(Days.evaluate(p, log(...run('2027-01', 17))).days), 2);
});
test('weekly review', () => {
  const p = plan('2027-01', { a: T('2027-01-01', { cat: 'Study' }), b: T('2027-01-01', { cat: 'Fitness' }) }); on('2027-01-12T06:00:00Z');
  const l = log(...S.span('2027-01-01', 11).map(d => d === '2027-01-06' ? [d, 'a'] : [d, 'a', 'b'])), s = Days.evaluate(p, l), w = S.week(p, l, s, '2027-01-04');
  assert.deepEqual([w.done, w.total, w.pct, w.worst, w.cat.key, w.from, w.to, w.skips], [13, 14, 93, '2027-01-06', 'Study', 3, 9, 1]);
});
test('monthly summary names the best week and compares months', () => {
  const p = { ...plan('2027-01', { a: T('2027-01-01') }), ...plan('2027-02', { a: T('2027-02-01') }) }; on('2027-03-02T06:00:00Z');
  const l = log(...run('2027-01', 10), ...S.span('2027-02-05', 24).map(d => [d, 'a'])), s = Days.evaluate(p, l);
  const m = S.month(p, l, s, { '2027-02': { days: { '2027-02-03': { mood: 4, note: 'ok' }, '2027-02-04': { note: '  ' } } } }, '2027-02');
  assert.match(m.lines[0], /86% of your goals this month/); assert.match(m.lines[1], /second week, at 100%/); assert.match(m.lines[2], /54 points more/); assert.match(m.lines.at(-1), /1 journal page, and most often felt good/);
  assert.deepEqual(S.month({}, {}, { days: {} }, {}, '2027-02').lines, []);
});
