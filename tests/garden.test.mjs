import test from 'node:test';
import assert from 'node:assert/strict';
import { FULL, PARTS, album, awake, grow, light, nextPart, seasonOf } from '../src/garden.js';

const e = (min, x = {}) => ({ task: 'a', name: 'Piano', cat: 'Creative', start: 600, min, focus: true, at: 1, ...x });
const logs = { '2027-01': { time: { '2027-01-09': { c: e(50) }, '2027-01-02': { a: e(20), b: e(15, { start: 700 }), h: e(300, { focus: false }), g: e(300, { gone: true }) } } }, '2027-02': { time: { '2027-02-01': { z: e(5) } } }, '2027-03': { days: {} } };

test('only the focus timer grows the garden, and each part remembers the session that woke it', () => {
  const g = grow(logs, '2027-01'); assert.equal(g.min, 85);
  assert.deepEqual(Object.entries(g.by).map(([k, v]) => [k, v.id, v.d]), [['stone', 'a', '2027-01-02'], ['lily', 'b', '2027-01-02'], ['great', 'c', '2027-01-09']]);
  assert.equal(grow(logs, '2027-01', 'c').min, 35); // the running session is counted live instead
  assert.deepEqual(grow({}, '2027-01'), { min: 0, by: {} });
});
test('every month starts a new garden and earlier ones are kept', () => {
  assert.deepEqual(album(logs, '2027-03-04'), [{ m: '2027-02', min: 5 }, { m: '2027-01', min: 85 }]); assert.deepEqual(album(logs, '2027-01-31'), []);
});
test('light only ever grows, one part at a time', () => {
  let was = light(0); assert.ok(was.every(v => v === 0));
  for (let m = 1; m <= FULL; m++) { const now = light(m); now.forEach((v, i) => assert.ok(v >= was[i] && v <= 1)); assert.ok(now.filter(v => v > 0 && v < 1).length <= 1); assert.ok(now.some((v, i) => v > was[i])); was = now; }
  assert.ok(was.every(v => v === 1)); assert.equal(awake(FULL), PARTS.length); assert.equal(nextPart(FULL), undefined); assert.equal(nextPart(1).id, 'lily');
});
test('parts are in order, and pins stay on the picture and apart', () => {
  PARTS.forEach((p, i) => { assert.ok(!i || p.at > PARTS[i - 1].at); assert.ok(p.pin.every(v => v >= 45 && v <= 915), p.id); for (const q of PARTS.slice(i + 1)) assert.ok(Math.hypot(p.pin[0] - q.pin[0], p.pin[1] - q.pin[1]) >= 105, p.id + ' ' + q.id); });
});
test('seasons', () => assert.deepEqual(['2027-01', '2027-02', '2027-03', '2027-06', '2027-09', '2027-11', '2027-12'].map(seasonOf), ['winter', 'winter', 'spring', 'summer', 'autumn', 'autumn', 'winter']));
