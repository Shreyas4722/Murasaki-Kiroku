import test from 'node:test';
import assert from 'node:assert/strict';
import Days from '../src/days.js';
import { QUOTES, quoteFor, streakLine } from '../src/words.js';

const real = Date.now, on = iso => { Date.now = () => Date.parse(iso); };
const plan = { '2027-01': { tasks: { a: { name: 'A', from: '2027-01-01', at: 1 } } } };
const did = days => ({ '2027-01': { days: Object.fromEntries(days.map(d => [`2027-01-${String(d).padStart(2, '0')}`, { a: { started: 1, done: 2 } }])) } });
test.after(() => { Date.now = real; });

test('the day changes at midnight in India', () => {
  on('2027-01-01T18:29:00Z'); assert.equal(Days.today(), '2027-01-01');
  on('2027-01-01T18:31:00Z'); assert.equal(Days.today(), '2027-01-02');
});
test('two skips freeze the streak and a third miss resets it', () => {
  on('2027-01-05T06:00:00Z');
  let s = Days.evaluate(plan, did([1, 2])); assert.equal(s.streak, 2); assert.equal(s.skips['2027-01'], 2); assert.equal(s.frozen, true);
  on('2027-01-06T06:00:00Z');
  s = Days.evaluate(plan, did([1, 2])); assert.equal(s.streak, 0); assert.equal(s.best, 2);
});
test('there is a quote for every day and a line for every streak', () => {
  assert.equal(new Set(QUOTES).size, 31);
  for (const n of [0, 1, 2, 6, 7, 30, 100, 365]) assert.ok(streakLine(n, false, '2027-01-01'));
  assert.ok(streakLine(4, true, '2027-01-01')); assert.ok(quoteFor('2027-12-31'));
});
