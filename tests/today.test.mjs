import test from 'node:test';
import assert from 'node:assert/strict';
import Days from '../src/days.js';
import { blockOf, dayBlocks } from '../src/blocks.js';
import { coming, eventOn, eventsOn, joinEvent, markEvent } from '../src/events.js';
import { bring, items, oftenOf, onlyOn, place, repeatFrom, saveOrder } from '../src/today.js';
import { heat } from '../src/stats.js';
import { messages } from '../src/nudge.js';

const real = Date.now, on = (d, f, t = '12:00:00') => { Date.now = () => Date.parse(`${d}T${t}+05:30`); try { return f(); } finally { Date.now = real; } }, at = d => Date.parse(d + 'T12:00:00+05:30');
const merge = (a, b) => { for (const k in b) a[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? merge(a[k], b[k]) : b[k]; return a; };
const put = (p, [m, x]) => { merge(p[m] ||= {}, structuredClone(x)); return p; };
const D = '2027-01-05', names = ['Push-ups', 'Piano', 'Studying', 'Coding', 'Reading'];
const plans = (n, events = {}) => ({ '2027-01': { tasks: Object.fromEntries(names.slice(0, n).map((name, i) => ['t' + i, { name, from: D, at: i }])), events } });
const ev = (name, x) => ({ name, from: D, start: null, end: null, at: 1, ...x }), did = (n, d = D) => Object.fromEntries(Array.from({ length: n }, (_, i) => ['e' + i, ev('Plan ' + i, { done: { [D]: at(d) } })]));
const logs = n => ({ '2027-01': { days: { [D]: Object.fromEntries(Array.from({ length: n }, (_, i) => ['t' + i, { done: 1 }])) } } });
const day = (p, l, d = '2027-01-06') => on(d, () => Days.evaluate(p, l)).days[D];

test('finished plans cover missed tasks, one each and up to half', () => {
  for (const [total, done, extra, covered, state] of [[5, 5, 0, undefined, 'complete'], [5, 4, 1, 1, 'complete'], [5, 3, 2, 2, 'complete'], [5, 3, 1, 1, 'skip'], [5, 2, 5, 2, 'skip'], [5, 0, 5, 2, 'skip'], [2, 1, 3, 1, 'complete'], [1, 0, 3, undefined, 'skip']]) {
    const r = day(plans(total, did(extra)), logs(done)); assert.deepEqual([r.done, r.total, r.covered, r.state], [done, total, covered, state]);
  }
  assert.equal(heat(day(plans(5, did(2)), logs(3))), 4);
});
test('missed plans never hurt, and a plan only counts on its own day', () => {
  assert.equal(day(plans(5, { a: ev('A'), b: ev('B') }), logs(5)).state, 'complete');
  assert.equal(day(plans(5, did(2, '2027-01-06')), logs(3)).state, 'skip'); assert.equal(day(plans(5, did(2, '2027-01-04')), logs(3)).state, 'skip');
  assert.deepEqual([day(plans(5, did(2)), logs(3), D).state, on(D, () => Days.evaluate(plans(5, did(2)), logs(3))).streak], ['complete', 1]);
});
test('days before the rule started are not changed', () => {
  const d = '2027-01-01', p = { '2027-01': { tasks: { a: { name: 'A', from: d, to: '2027-01-02', at: 1 }, b: { name: 'B', from: d, to: '2027-01-02', at: 2 } }, events: { e: { name: 'E', from: d, at: 1, done: { [d]: at(d) } } } } };
  assert.equal(on(D, () => Days.evaluate(p, { '2027-01': { days: { [d]: { a: { done: 1 } } } } })).days[d].state, 'skip');
});
test('a timed plan with a task’s name joins it, once', () => {
  const p = plans(3, { a: ev('piano ', { start: 465, end: 510 }), b: ev('Piano', { start: 1050, end: 1095 }), c: ev('Studying') });
  assert.deepEqual(eventsOn(p, D).map(e => e.id), ['b', 'c']); assert.equal(blockOf(p, D, 't1').start, 465); assert.equal(blockOf(p, D, 't1').plan.id, 'a'); assert.equal(eventOn(p, D, 'a').id, 'a');
  assert.deepEqual(dayBlocks(p, D).map(b => [b.id, b.start]), [['t1', 465], ['b', 1050]]); assert.deepEqual(coming(p, D, 1, 9).map(e => e.id), ['b', 'c']);
  put(p, joinEvent(eventOn(p, D, 'a'), false)); assert.equal(blockOf(p, D, 't1').plan.id, 'b');
  const own = plans(3, { a: ev('Piano', { start: 465, end: 510 }) }); own['2027-01'].blocks = { [D]: { t1: { start: 600, end: 660, off: false } } }; assert.equal(blockOf(own, D, 't1').start, 600); assert.equal(eventsOn(own, D).length, 1);
  const ticked = plans(3, { a: ev('Piano', { start: 465, end: 510, done: { [D]: at(D) } }) }); assert.equal(eventsOn(ticked, D).length, 1);
});
test('a plan put on a task gives it its time for that day only', () => {
  const p = plans(3, { a: ev('Sigma web development', { start: 570, end: 615, repeat: 'week', days: [1] }) }); put(p, joinEvent(eventOn(p, D, 'a'), 't2'));
  assert.equal(blockOf(p, D, 't2').start, 570); assert.equal(eventsOn(p, D).length, 0); assert.equal(eventsOn(p, '2027-01-12').length, 1); assert.equal(blockOf(p, '2027-01-12', 't2'), null);
  put(p, joinEvent(eventOn(p, D, 'a'), false)); assert.equal(eventsOn(p, D).length, 1);
});
test('the list is in time order, and a dragged order lasts that day', () => {
  const p = plans(3, { a: ev('Bath', { start: 750, end: 810 }), b: ev('Call the bank'), c: ev('Piano', { start: 465, end: 510 }) }), ids = () => items(p, D).map(x => x.id);
  assert.deepEqual(ids(), ['t1', 'a', 't0', 't2', 'b']);
  put(p, saveOrder(D, place(items(p, D), 'b', 't1'))); assert.deepEqual(ids(), ['b', 't1', 'a', 't0', 't2']);
  put(p, ['2027-01', { events: { n: ev('Walk', { start: 900, end: 930 }) } }]); assert.deepEqual(ids(), ['b', 't1', 'a', 'n', 't0', 't2']);
  assert.deepEqual(items(p, '2027-01-06').map(x => x.id), ['t0', 't1', 't2']); assert.equal(place(items(p, D), 'b').at(-1), 'b');
});
test('goals repeat on chosen days, and a change leaves earlier days alone', () => {
  const p = plans(1), t = p['2027-01'].tasks.t0, has = d => Days.tasksOn(p, d).length; assert.equal(oftenOf(t, D), 'all');
  Object.assign(t, merge(t, repeatFrom('2027-01-08', [0, 1, 2, 3, 4]))); assert.equal(oftenOf(t, '2027-01-08'), 'week'); assert.deepEqual(['2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10', '2027-01-11'].map(has), [1, 1, 0, 0, 1]);
  merge(t, repeatFrom('2027-01-12', [5, 6])); assert.equal(oftenOf(t, '2027-01-12'), 'end'); assert.deepEqual(['2027-01-11', '2027-01-12', '2027-01-16'].map(has), [1, 0, 1]);
  merge(t, repeatFrom('2027-01-12', null)); assert.equal(has('2027-01-13'), 1); merge(t, onlyOn('2027-01-14')); assert.equal(oftenOf(t, '2027-01-14'), 'once'); assert.deepEqual(['2027-01-13', '2027-01-14', '2027-01-15'].map(has), [1, 1, 0]);
  merge(t, repeatFrom('2027-01-14', [3])); assert.equal(oftenOf(t, '2027-01-14'), 'some'); assert.equal(has('2027-01-21'), 1);
});
test('a later plan can come to today, without a time that has passed', () => {
  const p = plans(1, { a: ev('Dentist', { from: '2027-01-08', start: 600, end: 660 }), w: ev('Guitar', { from: '2027-01-07', start: 1080, end: 1140, repeat: 'week', days: [3] }) });
  put(p, bring(eventOn(p, '2027-01-08', 'a'), D, 720, 'x', 9)); assert.deepEqual([eventOn(p, D, 'a').start, eventsOn(p, '2027-01-08').length], [null, 0]);
  put(p, bring(eventOn(p, '2027-01-07', 'w'), D, 720, 'x', 9)); assert.equal(eventOn(p, D, 'x').start, 1080); assert.equal(eventsOn(p, '2027-01-07').length, 0); assert.equal(eventsOn(p, '2027-01-14').length, 1);
});
test('starting a plan is kept for its date, and reminders know what plans cover', () => {
  const p = plans(3, { a: ev('Bath') }); put(p, markEvent(eventOn(p, D, 'a'), { started: 5 })); assert.equal(eventOn(p, D, 'a').startedAt, 5); assert.equal(eventOn(p, D, 'a').doneAt, null);
  const say = (q, l) => on(D, () => messages({ plans: q, logs: l, settings: {} }), '20:01:00').map(m => [m.title, m.body]);
  assert.deepEqual(say(plans(3, did(1)), logs(1)), [['1 task left today', 'Still open: Piano and Studying. Plans cover 1 of them.']]); assert.deepEqual(say(plans(3, did(1)), logs(2)), []);
});
test('a joined plan still reminds on a rest day', () => {
  const p = plans(2, { a: ev('Piano', { start: 800, end: 830 }) }); p['2027-01'].rest = { [D]: { at: at('2027-01-01') } }; assert.equal(dayBlocks(p, D)[0].rest, undefined);
});
