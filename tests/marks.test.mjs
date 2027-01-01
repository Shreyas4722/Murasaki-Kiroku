import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/marks.js';

const t = (name, cat, x = {}) => ({ name, cat, from: '2027-01-01', at: 1, ...x }), done = { started: null, done: 5 };
const plans = {
  '2027-01': { tasks: { a: t('Push-ups', 'Fitness'), b: t('Piano', 'Creative'), g: t('Push-ups', 'Fitness', { gone: true }) }, events: {
    gym: { name: 'Gym', cat: 'Fitness', from: '2027-01-04', repeat: 'week', days: [0], to: '2027-02-02', at: 1, only: { '2027-01-11': { off: true } }, done: { '2027-01-04': 1, '2027-01-11': 1, '2027-01-18': null, '2027-02-01': 1 } } } },
  '2027-02': { tasks: { z: t('push-ups ', 'Fitness', { from: '2027-02-01' }) } },
};
const e = (min, x = {}) => ({ task: 'b', name: 'Piano', cat: 'Creative', start: 600, min, at: 1, ...x });
const logs = {
  '2027-01': { days: { '2027-01-02': { a: done, b: done, g: done }, '2027-01-03': { a: done, b: { started: 4, done: null } }, '2027-01-05': { ghost: done } }, time: { '2027-01-02': { x: e(50), y: e(999, { gone: true }) }, '2027-01-03': { w: e(30, { task: null, name: 'Essay', cat: 'Study' }) } } },
  '2027-02': { days: { '2027-02-01': { z: done } }, time: { '2027-02-01': { q: e(10, { task: 'new', name: 'PIANO' }) } } },
};
const journal = { '2027-01': { days: { '2027-01-02': { mood: 3 }, '2027-01-03': { note: '  ' }, '2027-01-04': { well: 'Calm' } } } };
const data = { plans, logs, journal, settings: {} }, days = { '2027-01-02': { state: 'complete' }, '2027-01-03': { state: 'skip' }, '2027-01-04': { state: 'complete' }, '2027-02-01': { state: 'complete' } };
const n = (x, m) => M.progress(data, days, { goal: 2, ...x }, m).n;

test('tasks are counted by category, by task and in total, with ticked plans', () => {
  assert.equal(n({ kind: 'tasks', of: { cat: 'Fitness' } }, '2027-01'), 3); // two push-ups and one gym visit; a removed task and a cancelled date don't count
  assert.equal(n({ kind: 'tasks', of: { cat: 'Fitness' } }), 5); assert.equal(n({ kind: 'tasks', of: null }, '2027-01'), 4);
  assert.equal(n({ kind: 'tasks', of: { id: 'a', name: 'Push-ups' } }), 3); // the same task has a new id in February
  assert.equal(n({ kind: 'tasks', of: { id: 'a', name: 'Old name' } }), 2); // and still counts after being renamed
});
test('hours, pages and full days are counted from what is already recorded', () => {
  assert.equal(n({ kind: 'hours', of: null }, '2027-01'), 80); assert.equal(n({ kind: 'hours', of: { cat: 'Study' } }), 30); assert.equal(n({ kind: 'hours', of: { id: 'b', name: 'Piano' } }), 60);
  assert.equal(n({ kind: 'pages' }), 2); assert.equal(n({ kind: 'days' }, '2027-01'), 2); assert.equal(n({ kind: 'days' }), 3);
});
test('the day a goal was reached is the day it was crossed', () => {
  const p = g => M.progress(data, days, { kind: 'tasks', of: { cat: 'Fitness' }, goal: g }); assert.equal(p(2).on, '2027-01-03'); assert.equal(p(5).on, '2027-02-01'); assert.equal(p(6).on, null); assert.equal(p(10).pct, 50); assert.equal(p(1).pct, 100);
  const h = M.progress(data, days, { kind: 'hours', of: { id: 'b', name: 'Piano' }, goal: 1 }); assert.deepEqual([h.need, h.on], [60, '2027-02-01']);
});
test('a challenge can only ask for what the month still allows', () => {
  assert.equal(M.daysLeft('2027-02-28'), 1); assert.equal(M.daysLeft('2027-01-01'), 31); assert.equal(M.daysLeft('2028-02-28'), 2);
  const c = (x, d) => M.ceiling(data, days, { goal: 1, ...x }, d); assert.equal(c({ kind: 'pages' }, '2027-01-04'), 2 + 27); assert.equal(c({ kind: 'pages' }, '2027-01-05'), 2 + 27);
  assert.equal(c({ kind: 'tasks', of: { id: 'a', name: 'Push-ups' } }, '2027-01-31'), 3); assert.equal(c({ kind: 'tasks', of: { cat: 'Fitness' } }, '2027-01-31'), M.MOST); assert.equal(c({ kind: 'hours', of: null }, '2027-01-31'), 25);
});
test('challenges stay in their month, milestones cover everything', () => {
  const x = { ...data, plans: { ...plans, '2027-01': { ...plans['2027-01'], dares: { q: { kind: 'tasks', goal: 2, of: { id: 'a', name: 'Old name' }, at: 2 }, r: { kind: 'pages', goal: 3, of: null, at: 1 }, s: { kind: 'pages', goal: 1, of: null, at: 3, gone: true } } } }, settings: { marks: { k: { kind: 'tasks', goal: 10, of: null, at: 1 } } } };
  assert.deepEqual(M.challenges(x, days, '2027-01').map(c => [M.called(c), c.n, c.on]), [['3 journal pages', 2, null], ['Push-ups, 2 times', 2, '2027-01-03']]);
  assert.equal(M.pastChallenges(x, days, '2027-02').length, 2); assert.equal(M.pastChallenges(x, days, '2027-01').length, 0); assert.deepEqual(M.milestones(x, days).map(c => [c.n, c.on]), [[6, null]]);
});
test('a reached milestone offers the next size up once', () => {
  const x = { kind: 'hours', of: { cat: 'Study' }, goal: 10, need: 600, n: 1600, on: '2027-01-02' }; assert.deepEqual(M.bigger(x, [x]), { kind: 'hours', of: { cat: 'Study' }, goal: 50 });
  assert.equal(M.bigger(x, [x, { ...x, goal: 50 }]), null); assert.equal(M.bigger({ ...x, on: null }, [x]), null); assert.equal(M.bigger({ ...x, goal: 10000, need: 600000 }, [x]), null);
});
test('names read naturally', () => {
  const T = (kind, goal, of = null) => M.title({ kind, goal, of });
  assert.deepEqual([T('tasks', 20, { cat: 'Fitness' }), T('tasks', 1), T('hours', 100, { cat: 'Study' }), T('hours', 1, { name: 'Piano' }), T('pages', 1), T('days', 20), T('hours', 1000)], ['20 Fitness tasks', '1 task', '100 hours of Study', 'Piano for 1 hour', '1 journal page', '20 full days', '1,000 hours in total']);
  assert.ok(M.same({ kind: 'tasks', goal: 2, of: { id: 'a', name: 'Piano' } }, { kind: 'tasks', goal: 2, of: { id: 'z', name: 'piano' } })); assert.ok(!M.same({ kind: 'tasks', goal: 2, of: null }, { kind: 'tasks', goal: 3, of: null }));
});
