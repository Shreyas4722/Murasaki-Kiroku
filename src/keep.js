/* Letters to yourself, photos, the vision board and On this day. No page code here.
   Letters and photo details live in the journal's month; the board is in the settings. The picture files are kept apart, in the photo store. */
import Days from './days.js';
import { FIELDS, MOODS, written } from './stats.js';
import { spent } from './time.js';

const month = d => d.slice(0, 7), real = d => { const m = month(d); return Days.add(Days.nextMonth(m) + '-01', -1) >= d; };
export const MOST_PHOTOS = 300, MOST_TILES = 40;
export const isDate = d => /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d || '') && real(d);
export const yearsOn = (d, n) => { const x = `${+d.slice(0, 4) + n}${d.slice(4)}`; return real(x) ? x : Days.add(x.slice(0, 8) + '28', 0); };
export function monthsOn(d, n) { let m = month(d); for (let i = 0; i < n; i++) m = Days.nextMonth(m); const x = m + d.slice(7); return real(x) ? x : Days.add(Days.nextMonth(m) + '-01', -1); }

const flat = (journal, k) => Object.entries(journal).flatMap(([m, p]) => Object.entries(p?.[k] || {}).filter(([, x]) => x && !x.gone).map(([id, x]) => ({ ...x, id, m })));
// A letter stays sealed until its day. ready: it can be opened now, and hasn't been.
export const letters = (journal, today) => flat(journal, 'letters').map(l => ({ ...l, state: l.opened ? 'opened' : l.open <= today ? 'ready' : 'sealed' })).sort((a, b) => a.open < b.open ? -1 : a.open > b.open ? 1 : a.at - b.at);

// Moving a photo to another month writes the new place first, so for a moment it can be in both. The latest wins.
export function photos(journal) {
  const by = new Map(); for (const p of flat(journal, 'photos')) if (!(by.get(p.id)?.at > p.at)) by.set(p.id, p);
  return [...by.values()].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.at - a.at);
}
export function changePhoto(p, x, at) {
  const n = { date: p.date, caption: p.caption || '', w: p.w, h: p.h, ...x }, m = month(n.date), put = ['journal-' + m, { photos: { [p.id]: { ...n, at, gone: false } } }];
  return m === p.m ? [put] : [put, ['journal-' + p.m, { photos: { [p.id]: { gone: true } } }]];
}
export const board = settings => Object.entries(settings.board || {}).filter(([, x]) => x && !x.gone).map(([id, x]) => ({ ...x, id })).sort((a, b) => a.pos - b.pos);
// Swaps a tile with the one before or after it.
export function shift(list, id, by) { const i = list.findIndex(x => x.id === id), a = list[i], b = list[i + by]; return a && b ? { [a.id]: { pos: b.pos }, [b.id]: { pos: a.pos } } : null; }

// The same date a month, three months, six months and every year ago, where something was recorded.
export function lookBack({ logs, journal }, days, today) {
  const at = []; let m = month(today);
  for (let i = 1; i <= 6; i++) { m = Days.prevMonth(m); if ([1, 3, 6].includes(i)) at.push([i === 1 ? 'A month ago' : `${i === 3 ? 'Three' : 'Six'} months ago`, m + today.slice(7)]); }
  for (let y = 1; y <= 30; y++) at.push([y === 1 ? 'A year ago' : `${y} years ago`, `${+today.slice(0, 4) - y}${today.slice(4)}`]);
  const all = photos(journal);
  return at.filter(([, d]) => real(d)).map(([label, d]) => {
    const p = journal[month(d)]?.days?.[d], page = written(p) ? p : null, day = days[d];
    return { label, d, mood: page ? MOODS[page.mood - 1] || null : null, lines: page ? FIELDS.filter(([f]) => page[f]?.trim()).map(([f, l]) => [l, page[f].trim()]) : [], photos: all.filter(x => x.date === d), done: day?.done || 0, total: day?.total || 0, min: spent(logs, d).reduce((a, e) => a + e.min, 0) };
  }).filter(x => x.lines.length || x.mood || x.photos.length || x.done || x.min);
}
// What is worth showing on Home: something you wrote or photographed, not only numbers.
export const worth = list => list.find(x => x.photos.length || x.lines.length) || null;
