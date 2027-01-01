/* Time blocks: when each daily task happens. Times are minutes after midnight IST. No page code here.
   Saved in the month's plan: blocks[date][task] is one day, slots[task][from] repeats from that date on. */
import Days from './days.js';
import { eventsOn, isTimed } from './events.js';
import { levelOf } from './stats.js';

export const DAWN = 360, MORNING = 420, LATE = 1380, END = 1440, STEP = 15;
const two = n => String(n).padStart(2, '0');
export const hm = m => `${two(Math.floor(m / 60))}:${two(m % 60)}`;
export const mins = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
export const LENGTHS = [15, 20, 30, 45, 60, 120];
export const dur = m => [Math.floor(m / 60) && `${Math.floor(m / 60)} h`, m % 60 && `${m % 60} min`].filter(Boolean).join(' ') || '0 min';
export const nowMin = () => Math.min(END - 1, Math.floor(END - Days.untilReset() / 6e4));
const up = m => Math.ceil(m / STEP) * STEP;
const month = d => d.slice(0, 7);

export function blockOf(plans, d, id) {
  const p = plans[month(d)], one = p?.blocks?.[d]?.[id];
  if (one) return one.off ? null : { ...one, repeat: null };
  const from = Object.keys(p?.slots?.[id] || {}).filter(k => k <= d && p.slots[id][k]).sort().at(-1), s = from && p.slots[id][from];
  return !s || s.off || (s.days === 'week' && Days.weekday(d) > 4) ? null : { ...s, repeat: s.days };
}
// Every timed thing on a date: daily tasks that have a time, and other plans.
export const dayBlocks = (plans, d, off = Days.rests(plans)[d]) => Days.tasksOn(plans, d).map(task => ({ id: task.id, task, b: blockOf(plans, d, task.id) }))
  .filter(x => x.b).map(({ id, task, b }) => ({ ...b, id, task, ...(off && { rest: true }) }))
  .concat(eventsOn(plans, d).filter(isTimed).map(e => ({ ...e, task: e }))).sort((a, b) => a.start - b.start || a.end - b.end);

// Blocks that only touch, such as 09:00-10:00 and 10:00-11:00, do not clash.
export const clashes = (list, start, end, id) => list.filter(b => b.id !== id && b.start < end && start < b.end);
export function gaps(list, from, to = END) {
  const out = []; let at = from;
  for (const b of [...list].sort((a, b) => a.start - b.start)) { if (b.start > at) out.push({ start: at, end: Math.min(b.start, to) }); at = Math.max(at, b.end); if (at >= to) break; }
  if (at < to) out.push({ start: at, end: to });
  return out.filter(g => g.end > g.start);
}
// The first free time long enough, before 11 pm if possible. Null when the day is full.
export function findSlot(list, length, from) {
  for (const to of [LATE, END]) for (const g of gaps(list, up(from), to)) { const s = up(g.start); if (s + length <= g.end) return s; }
  return null;
}
export const startFor = (d, today) => d === today ? Math.max(MORNING, nowMin()) : MORNING;
export const usual = task => ({ easy: 30, medium: 60, hard: 90 })[levelOf(task)];
// Suggests a time for each task, one after another. Tasks that don't fit are left out.
export function fill(tasks, list, from) {
  const all = [...list], out = [];
  for (const task of tasks) { const n = usual(task), s = findSlot(all, n, from); if (s === null) continue; const b = { id: task.id, task, start: s, end: s + n }; all.push(b); out.push(b); }
  return out;
}
// Side-by-side columns for blocks that overlap.
export function lanes(list) {
  const out = []; let group = [], ends = [], until = -1;
  const close = () => { group.forEach(b => { b.of = ends.length; }); group = []; ends = []; };
  for (const b of list) {
    if (b.start >= until) close();
    let i = ends.findIndex(e => e <= b.start); if (i < 0) i = ends.length;
    ends[i] = b.end; until = Math.max(until, b.end); const x = { ...b, lane: i }; group.push(x); out.push(x);
  }
  close(); return out;
}

// What to save. A repeat starts on its own day, so earlier days keep the times they had.
const clearLater = (plan, d, id) => {
  const blocks = {}; for (const [k, v] of Object.entries(plan?.blocks || {})) if (k >= d && v?.[id]) blocks[k] = { [id]: null };
  const slots = {}; for (const k of Object.keys(plan?.slots?.[id] || {})) if (k > d) slots[k] = null;
  return { blocks, slots };
};
export function setBlock(plans, d, id, { start, end, remind = null }, repeat) {
  const one = { start, end, remind, off: false };
  if (!repeat) return { blocks: { [d]: { [id]: one } } };
  const { blocks, slots } = clearLater(plans[month(d)], d, id);
  if (repeat === 'week' && Days.weekday(d) > 4) blocks[d] = { [id]: one };
  return { blocks, slots: { [id]: { ...slots, [d]: { ...one, days: repeat } } } };
}
export function clearBlock(plans, d, id, onwards) {
  if (!onwards) return { blocks: { [d]: { [id]: { off: true } } } };
  const { blocks, slots } = clearLater(plans[month(d)], d, id);
  return { blocks, slots: { [id]: { ...slots, [d]: { off: true } } } };
}
// The repeating time a task ended the month with, for copying into the next one.
export const lastRepeat = (plan, id) => { const s = plan?.slots?.[id], k = Object.keys(s || {}).filter(x => s[x]).sort().at(-1); return k && !s[k].off ? s[k] : null; };
export const isDone = (logs, d, b) => !!(b.event ? b.doneAt : Days.rec(logs, d, b.id).done);
// Reminders that are due now. Daily tasks stay quiet on a rest day. Each stays due for 10 minutes, but never past the start by more than that.
export const due = (plans, logs, d, now) => dayBlocks(plans, d).filter(b => !b.rest && typeof b.remind === 'number' && !isDone(logs, d, b) && now >= b.start - b.remind && now < b.start - b.remind + 10);
