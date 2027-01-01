import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';
import { daysTable, journalText, live, makeBackup, pictures, zip } from '../src/backup.js';

const real = Date.now; test.before(() => { Date.now = () => Date.parse('2027-01-03T12:00:00+05:30'); }); test.after(() => { Date.now = real; });
const today = '2027-01-03';
const data = () => ({
  plans: { '2027-01': { tasks: { a: { name: '=HYPERLINK("x")', from: '2027-01-01', at: 1 }, b: { name: 'Piano, scales', from: '2027-01-01', at: 2 }, z: { name: 'Deleted', from: '2027-01-01', at: 3, gone: true } } } },
  logs: { '2027-01': { days: { '2027-01-01': { a: { done: 5 }, b: { done: 6 } } }, time: { '2027-01-01': { e1: { task: 'b', name: 'Piano, scales', start: 600, min: 30, at: 1 }, e2: { name: 'Sketching', start: 700, min: 20, at: 2 } } } } },
  journal: { '2027-01': { days: { '2027-01-02': { mood: 4, well: 'Learned 紫', note: ' ' }, '2027-01-01': { note: 'First' } },
    letters: { s: { text: 'SEALED WORDS', date: '2027-01-01', open: '2028-01-01', at: 1 }, r: { text: 'Open me', date: '2026-12-01', open: '2027-01-02', at: 2 }, g: { text: 'REMOVED WORDS', date: '2027-01-01', open: '2027-01-02', at: 3, gone: true } },
    photos: { p1: { date: '2027-01-02', caption: 'a/b: "c"?', at: 1 }, p2: { date: '2027-01-02', caption: 'A b c', at: 2 }, p3: { date: '2027-01-01', caption: '', at: 3 }, p4: { date: '2027-01-01', at: 4, gone: true } } } },
  settings: { name: 'X', board: { t1: { pic: 'pb1', text: 'Kyoto', pos: 1 }, t2: { text: 'words only', pos: 2 } } },
});
// Reads a zip the long way round, from its index, and checks every sum.
async function unzip(blob) {
  const b = Buffer.from(await blob.arrayBuffer()), end = b.length - 22, out = {}; assert.equal(b.readUInt32LE(end), 0x06054b50);
  let at = b.readUInt32LE(end + 16); assert.equal(at + b.readUInt32LE(end + 12), end);
  for (let i = 0; i < b.readUInt16LE(end + 10); i++) {
    assert.equal(b.readUInt32LE(at), 0x02014b50); const sum = b.readUInt32LE(at + 16), size = b.readUInt32LE(at + 24), n = b.readUInt16LE(at + 28), from = b.readUInt32LE(at + 42), name = b.toString('utf8', at + 46, at + 46 + n);
    assert.equal(b.readUInt32LE(from), 0x04034b50); assert.equal(b.toString('utf8', from + 30, from + 30 + n), name); const body = b.subarray(from + 30 + n, from + 30 + n + size); assert.equal(crc32(body), sum); out[name] = body; at += 46 + n;
  }
  return out;
}
test('the journal is in order, and sealed or deleted letters stay out of it', () => {
  const t = journalText(data(), today); assert.ok(t.indexOf('First') < t.indexOf('Learned 紫')); assert.match(t, /Mood: Good/); assert.match(t, /Open me/); assert.match(t, /Still sealed/); assert.doesNotMatch(t, /SEALED WORDS|REMOVED WORDS|Reflection:\r\n\r\n/);
});
test('the table has every day, with extras, and no cell can run as a formula', () => {
  const rows = daysTable(data(), today).replace('\ufeff', '').split('\r\n');
  assert.equal(rows.length, 1 + 3 * 2 + 1); assert.equal(rows[1], `2027-01-01,"'=HYPERLINK(""x"")",Completed,`); assert.equal(rows[2], '2027-01-01,"Piano, scales",Completed,30'); assert.equal(rows[3], '2027-01-01,Sketching,Extra,20'); assert.match(rows[5], /Missed/); assert.match(rows[7], /Pending/);
});
test('picture names are safe on Windows, Mac and phones, and never clash', () => assert.deepEqual(pictures(data()), [
  { id: 'p2', name: 'photos/2027-01-02 A b c' }, { id: 'p1', name: 'photos/2027-01-02 a b c (2)' }, { id: 'p3', name: 'photos/2027-01-01' }, { id: 'pb1', name: 'vision board/01 Kyoto' }]));
test('deleted things are left out, and everything else is kept', () => {
  assert.deepEqual(live({ a: { gone: true, x: 1 }, b: { gone: false, y: [1, { z: null }] }, c: 0, d: '' }), { b: { gone: false, y: [1, {}] }, c: 0, d: '' });
});
test('the whole backup opens, holds everything, and says what is missing', async () => {
  const asked = [], steps = [], get = async id => { asked.push(id); if (id === 'p3') throw Error('offline'); return new Blob([Buffer.from([1, 2, 3, id.length])], { type: id === 'p1' ? 'image/jpeg' : 'image/webp' }); };
  const r = await makeBackup(data(), { today, get, onStep: (a, b) => steps.push([a, b]), at: new Date(2027, 0, 3, 12) }), z = await unzip(r.blob);
  assert.deepEqual(Object.keys(z), ['README.txt', 'journal.txt', 'days.csv', 'record.json', 'photos/2027-01-02 A b c.webp', 'photos/2027-01-02 a b c (2).jpg', 'vision board/01 Kyoto.webp']);
  assert.equal(r.name, 'murasaki-kiroku-2027-01-03.zip'); assert.equal(r.pictures, 3); assert.equal(r.missing, 1); assert.match(z['README.txt'].toString(), /couldn’t be fetched[^]*2027-01-01/);
  assert.equal(asked.filter(x => x === 'p3').length, 2); assert.deepEqual(steps.at(-1), [4, 4]);
  const j = JSON.parse(z['record.json']); assert.equal(j.journal['2027-01'].letters.s.text, 'SEALED WORDS'); assert.equal(j.journal['2027-01'].letters.g, undefined); assert.equal(j.plans['2027-01'].tasks.z, undefined); assert.equal(j.logs['2027-01'].days['2027-01-01'].a.done, 5);
});
test('a brand new record still makes a valid backup', async () => {
  const r = await makeBackup({ plans: {}, logs: {}, journal: {}, settings: {} }, { today, get: async () => { throw Error(); } }); assert.equal(Object.keys(await unzip(r.blob)).length, 4); assert.equal(r.missing, 0); await unzip(await zip([]));
});
