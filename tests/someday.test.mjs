import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/events.js';
import * as S from '../src/someday.js';

const deep = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && o[k] && typeof o[k] === 'object' ? deep(o[k], b[k]) : b[k]; return o; };
const put = (p, [m, x]) => ({ ...p, [m]: deep(p[m] || {}, x) });
const T = '2027-01-06', noon = d => Date.parse(d + 'T06:30:00Z');
const set = { later: { b1: { name: 'Fix the bike', cat: 'Personal', at: 1 }, b2: { name: 'Gone', at: 2, gone: true }, b3: { name: 'Read', at: 3, done: noon(T) }, b4: { name: 'Old', at: 4, done: noon('2027-01-05') } },
  aims: { g: { name: 'Learn JavaScript', cat: 'Study', at: 1, steps: { a: { name: 'Fundamentals', at: 1 }, a1: { name: 'Variables', up: 'a', at: 2, done: 5 }, a2: { name: 'Functions', up: 'a', at: 3 }, b: { name: 'Build a project', at: 4 } } } } };
const names = l => l.map(x => x.name), one = p => S.backlog(set, p, T).find(x => x.id === 'b1');

test('the backlog hides removed items, and ticked ones after midnight', () => assert.deepEqual(names(S.backlog(set, {}, T)), ['Fix the bike', 'Read']));
test('a planned item leaves the backlog, and comes back if its plan is deleted', () => {
  let p = put({}, S.place(one({}), '2027-02-03', 'e1', 1));
  assert.equal(one(p), undefined); assert.equal(E.eventOn(p, '2027-02-03', 'e1').start, null);
  p = put(p, E.dropEvent(E.eventOn(p, '2027-02-03', 'e1'))); assert.equal(one(p).name, 'Fix the bike');
});
test('a missed item can be planned again without a second copy, and keeps its time', () => {
  let p = put({}, E.saveEvent(null, { name: 'Fix the bike', cat: 'Personal', date: '2027-01-04', start: 600, end: 660, remind: 10, repeat: null, days: null, src: 'b1' }, true, 'e1', 1));
  assert.equal(one(p).missed, true);
  p = put(p, S.place(one(p), '2027-01-08', 'e2', 2));
  assert.deepEqual([E.eventsOn(p, '2027-01-04').length, E.eventsOn(p, '2027-01-08').map(e => [e.id, e.start])], [0, [['e1', 600]]]); assert.equal(one(p), undefined);
});
test('finishing the plan finishes the item', () => {
  let p = put({}, S.place(one({}), T, 'e1', 1)); p = put(p, E.tickEvent(E.eventOn(p, T, 'e1'), 9)); assert.equal(one(p), undefined);
});
test('a goal counts its smallest steps, and a milestone is done when its steps are', () => {
  const [g] = S.goals(set, {}, T); assert.deepEqual([g.done, g.total, g.pct, g.tree[0].done], [1, 3, 33, false]);
  assert.deepEqual(names(S.nextSteps([g])), ['Functions', 'Build a project']);
  const p = put(put({}, S.place({ ...g.ends[1], cat: 'Study' }, T, 'e1', 1)), ['2027-01', { events: { e1: { done: { [T]: 9 } } } }]), [h] = S.goals(set, p, T);
  assert.deepEqual([h.done, h.tree[0].done, names(S.nextSteps([h]))], [2, true, ['Build a project']]);
});
test('repeating practice never finishes a step, even after the repeat is changed', () => {
  const f = { name: 'Build a project', cat: 'Study', date: T, start: 600, end: 660, remind: null, repeat: 'week', days: [2], src: 'b' };
  let p = put({}, E.saveEvent(null, f, true, 'e1', 1)); p = put(p, E.tickEvent(E.eventOn(p, T, 'e1'), 9));
  const step = () => S.goals(set, p, T)[0].tree[1]; assert.deepEqual([step().done, step().placed], [null, true]);
  p = put(p, E.saveEvent(E.eventOn(p, '2027-01-13', 'e1'), { ...f, date: '2027-01-13', start: 700, end: 760, src: undefined }, true, 'e2', 2)); assert.equal(step().placed, true);
  p = put(p, E.saveEvent(E.eventOn(p, '2027-01-20', 'e2'), { ...f, date: '2027-01-21', src: undefined }, false, 'e3', 3)); p = put(p, E.tickEvent(E.eventOn(p, '2027-01-21', 'e3'), 9)); assert.equal(step().done, null);
});
