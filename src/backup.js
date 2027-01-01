/* The backup: one zip with your records, a journal you can read anywhere, a table of every day, and your pictures. No page code here. */
import Days from './days.js';
import { FIELDS, MOODS, written } from './stats.js';
import { board, letters, photos } from './keep.js';
import { nameOn, spent } from './time.js';
import { fmt } from './format.js';

const long = d => fmt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
// Deleted things are only marked as gone in the saved record. They don't belong in a backup.
export const live = x => Array.isArray(x) ? x.map(live) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null && !(typeof v === 'object' && v.gone)).map(([k, v]) => [k, live(v)])) : x;

export function journalText({ journal }, today) {
  const out = ['MURASAKI KIROKU', `Journal, saved on ${long(today)}`, ''], pages = Object.values(journal).flatMap(m => Object.entries(m.days || {})).filter(([, p]) => written(p)).sort(([a], [b]) => a < b ? -1 : 1);
  for (const [d, p] of pages) { out.push(long(d), '-'.repeat(long(d).length)); if (MOODS[p.mood - 1]) out.push(`Mood: ${MOODS[p.mood - 1]}`); for (const [f, l] of FIELDS) if (p[f]?.trim()) out.push(`${l}:`, p[f].trim()); out.push(''); }
  if (!pages.length) out.push('No pages yet.', '');
  const all = letters(journal, today); if (all.length) out.push('LETTERS TO YOURSELF', '');
  for (const l of all) out.push(`Written ${long(l.date)}, to open ${long(l.open)}`, ...(l.state === 'sealed' ? ['Still sealed.'] : [l.text]), '');
  return out.join('\r\n');
}
// A spreadsheet would run a cell that starts with one of these as a formula.
const cell = v => { const s = String(v ?? ''), t = /^[=+\-@\t\r]/.test(s) ? "'" + s : s; return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
export function daysTable({ plans, logs }, today) {
  const rows = [['Date', 'Task', 'Status', 'Minutes recorded']], { first } = Days.evaluate(plans, logs); let start = first; const rest = Days.rests(plans);
  for (const m in logs) for (const d in logs[m].time || {}) if (spent(logs, d).length && (!start || d < start)) start = d;
  for (let d = start; d && d <= today; d = Days.add(d, 1)) {
    const time = spent(logs, d), tasks = Days.tasksOn(plans, d), sum = f => time.filter(f).reduce((a, e) => a + e.min, 0);
    for (const t of tasks) rows.push([d, nameOn(logs, d, t), Days.status(Days.rec(logs, d, t.id), d, rest[d]), sum(e => e.task === t.id) || '']);
    for (const e of time) if (!tasks.some(t => t.id === e.task)) rows.push([d, e.name, 'Extra', e.min]);
  }
  return '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');
}
const safe = s => (s || '').normalize('NFC').replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50).replace(/[. ]+$/, '');
// Every picture to fetch, with the name it gets in the backup.
export function pictures({ journal, settings }) {
  const used = new Set(), name = (dir, base) => { let n = `${dir}/${base}`; for (let i = 2; used.has(n.toLowerCase()); i++) n = `${dir}/${base} (${i})`; used.add(n.toLowerCase()); return n; };
  return [...photos(journal).map(p => ({ id: p.id, name: name('photos', [p.date, safe(p.caption)].filter(Boolean).join(' ')) })),
    ...board(settings).filter(t => t.pic).map((t, i) => ({ id: t.pic === true ? t.id : t.pic, name: name('vision board', [String(i + 1).padStart(2, '0'), safe(t.text)].filter(Boolean).join(' ')) }))];
}
const README = (today, n, missing) => [`Murasaki Kiroku backup, saved on ${long(today)}`, '', 'journal.txt     Your journal pages, and the letters you can already open.', 'days.csv        Every task on every day. Opens in Excel, Numbers or Google Sheets.', 'record.json     Everything the site has saved, for restoring or moving it. It includes sealed letters, so don’t peek.', `photos          ${n} ${n === 1 ? 'picture' : 'pictures'}, with the vision board’s in their own folder.`, '', 'Nothing here is locked or encrypted. Keep it somewhere private.', ...(missing.length ? ['', 'These pictures couldn’t be fetched. Make another backup later to include them:', ...missing] : [])].join('\r\n');

// get(id) fetches one picture; onStep(done, all) reports progress. A picture that fails is listed, never skipped in silence.
export async function makeBackup(data, { today, get, onStep = () => {}, at = new Date() }) {
  const list = pictures(data), got = new Array(list.length), missing = []; let next = 0, n = 0; onStep(0, list.length);
  const worker = async () => { while (next < list.length) { const i = next++; for (let go = 0; go < 2 && !got[i]; go++) try { got[i] = await get(list[i].id); } catch { /* tried twice, then listed */ } if (!got[i]) missing.push(list[i].name); onStep(++n, list.length); } };
  await Promise.all([worker(), worker(), worker(), worker()]);
  const found = list.map((p, i) => got[i] && { name: `${p.name}.${got[i].type === 'image/jpeg' ? 'jpg' : 'webp'}`, body: got[i] }).filter(Boolean);
  const { plans, logs, journal, settings } = data, record = JSON.stringify({ app: 'Murasaki Kiroku', version: 1, saved: at.toISOString(), ...live({ plans, logs, journal, settings }) }, null, 1);
  const blob = await zip([{ name: 'README.txt', body: README(today, found.length, missing.sort()) }, { name: 'journal.txt', body: '\ufeff' + journalText(data, today) }, { name: 'days.csv', body: daysTable(data, today) }, { name: 'record.json', body: record }, ...found], at);
  return { blob, name: `murasaki-kiroku-${today}.zip`, pictures: found.length, missing: missing.length };
}

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
// A plain zip without compression: the pictures are already compressed.
export async function zip(files, at = new Date()) {
  const parts = [], index = []; let pos = 0;
  const time = at.getHours() << 11 | at.getMinutes() << 5 | at.getSeconds() >> 1, date = at.getFullYear() - 1980 << 9 | at.getMonth() + 1 << 5 | at.getDate();
  const head = (size, set) => { const b = new DataView(new ArrayBuffer(size)); set((o, v) => b.setUint16(o, v, true), (o, v) => b.setUint32(o, v, true)); return b.buffer; };
  for (const f of files) {
    const name = new TextEncoder().encode(f.name), body = f.body instanceof Blob ? f.body : new Blob([f.body]), sum = crc(new Uint8Array(await body.arrayBuffer())), here = pos;
    const common = (o, w, l) => { w(o, 20); w(o + 2, 0x800); w(o + 4, 0); w(o + 6, time); w(o + 8, date); l(o + 10, sum); l(o + 14, body.size); l(o + 18, body.size); w(o + 22, name.length); };
    parts.push(head(30, (w, l) => { l(0, 0x04034b50); common(4, w, l); }), name, body); pos += 30 + name.length + body.size;
    index.push(head(46, (w, l) => { l(0, 0x02014b50); w(4, 20); common(6, w, l); l(42, here); }), name);
  }
  const size = index.reduce((a, b) => a + b.byteLength, 0);
  return new Blob([...parts, ...index, head(22, (w, l) => { l(0, 0x06054b50); w(8, files.length); w(10, files.length); l(12, size); l(16, pos); })], { type: 'application/zip' });
}
