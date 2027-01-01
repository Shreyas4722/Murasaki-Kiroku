import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../src/keep.js';

test('a letter stays sealed until its day', () => {
  const j = { '2027-01': { letters: { b: { text: 'x', open: '2027-07-01', at: 2 }, a: { text: 'y', open: '2027-02-01', at: 1 }, c: { text: 'z', open: '2027-01-20', at: 3, opened: 9 }, d: { open: '2027-01-02', at: 4, gone: true } } } }, s = d => K.letters(j, d).map(l => [l.id, l.state]);
  assert.deepEqual(s('2027-01-31'), [['c', 'opened'], ['a', 'sealed'], ['b', 'sealed']]); assert.deepEqual(s('2027-02-01')[1], ['a', 'ready']); assert.deepEqual(K.letters({}, '2027-01-01'), []);
});
test('dates ahead land on real days', () => {
  assert.equal(K.monthsOn('2027-01-31', 1), '2027-02-28'); assert.equal(K.monthsOn('2027-10-15', 6), '2028-04-15'); assert.equal(K.yearsOn('2028-02-29', 1), '2029-02-28'); assert.equal(K.yearsOn('2027-01-01', 1), '2028-01-01');
  assert.deepEqual(['2027-02-29', '2028-02-29', '2027-04-31', '', '2027-1-1'].map(K.isDate), [false, true, false, false, false]);
});
test('photos are listed newest first and can move between months', () => {
  const j = { '2027-01': { photos: { p1: { date: '2027-01-03', w: 4, h: 3, at: 1, caption: 'Sea' }, p2: { date: '2027-01-09', at: 2 }, p3: { date: '2027-01-09', at: 3, gone: true } } } }, p = K.photos(j).at(-1); assert.deepEqual(K.photos(j).map(x => x.id), ['p2', 'p1']);
  const ch = K.changePhoto(p, { date: '2026-12-31' }, 50); assert.deepEqual(ch.map(c => c[0]), ['journal-2026-12', 'journal-2027-01']); assert.deepEqual(ch[0][1].photos.p1, { date: '2026-12-31', caption: 'Sea', w: 4, h: 3, at: 50, gone: false }); assert.equal(K.changePhoto(p, { caption: 'Sky' }, 50).length, 1);
  j['2026-12'] = ch[0][1]; assert.equal(K.photos(j).filter(x => x.id === 'p1').length, 1); assert.equal(K.photos(j).find(x => x.id === 'p1').date, '2026-12-31');
});
test('board tiles keep their order when moved', () => {
  const s = { board: { a: { pos: 1 }, b: { pos: 2 }, c: { pos: 3, gone: true }, d: { pos: 4 } } }, l = K.board(s); assert.deepEqual(l.map(x => x.id), ['a', 'b', 'd']); assert.deepEqual(K.shift(l, 'd', -1), { d: { pos: 2 }, b: { pos: 4 } }); assert.equal(K.shift(l, 'a', -1), null); assert.equal(K.shift(l, 'd', 1), null);
});
test('on this day finds the same date and skips days that never existed', () => {
  const journal = { '2027-02': { days: { '2027-02-28': { mood: 4 } } }, '2026-03': { days: { '2026-03-31': { well: ' Won ' } }, photos: { p: { date: '2026-03-31', at: 1 } } }, '2026-09': { days: { '2026-09-30': { note: 'no' } } } }, logs = { '2026-12': { time: { '2026-12-31': { a: { min: 30, start: 60, at: 1 } } } } }, days = { '2026-12-31': { done: 2, total: 3 } };
  const l = K.lookBack({ logs, journal }, days, '2027-03-31'); assert.deepEqual(l.map(x => [x.label, x.d]), [['Three months ago', '2026-12-31'], ['A year ago', '2026-03-31']]);
  assert.deepEqual([l[0].min, l[0].done, l[1].lines, l[1].photos.length], [30, 2, [['What went well', 'Won']], 1]); assert.equal(K.worth(l).label, 'A year ago'); assert.equal(K.worth([l[0]]), null); assert.deepEqual(K.lookBack({ logs: {}, journal: {} }, {}, '2027-03-31'), []);
});
