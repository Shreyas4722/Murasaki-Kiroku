/* Time really spent, beside the time that was planned. No page code here.
   Kept in the month's log: time[date][entry] = { task, name, cat, start, min, focus }. The focus timer writes entries, and so can you. */
import Days from './days.js';
import { catOf } from './stats.js';
import { END, dayBlocks } from './blocks.js';

const month = d => d.slice(0, 7);
export const spent = (logs, d) => Object.entries(logs[month(d)]?.time?.[d] || {}).filter(([, e]) => !e.gone && e.min > 0)
  .map(([id, e]) => ({ ...e, id, end: Math.min(END, e.start + e.min) })).sort((a, b) => a.start - b.start || a.at - b.at);
export const saveTime = (d, id, e) => ['log-' + month(d), { time: { [d]: { [id]: e } } }];

// Rows of planned and actual minutes, by activity or by category.
export function compare(plans, logs, list, by = 'cat') {
  const out = new Map(), row = (key, name, cat) => out.get(key) || out.set(key, { key, name, cat, planned: 0, actual: 0 }).get(key);
  for (const d of list) {
    for (const b of dayBlocks(plans, d)) if (!b.rest) row(by === 'cat' ? catOf(b.task) : b.id, by === 'cat' ? catOf(b.task) : b.task.name, catOf(b.task)).planned += b.end - b.start;
    for (const e of spent(logs, d)) row(by === 'cat' ? catOf(e) : e.task || 'n:' + e.name.toLowerCase(), by === 'cat' ? catOf(e) : e.name, catOf(e)).actual += e.min;
  }
  return [...out.values()].sort((a, b) => Math.max(b.planned, b.actual) - Math.max(a.planned, a.actual));
}

/* The focus timer: { base, run, mode, bank, ... }. In a sprint, the breaks are not focus.
   bank holds the focus earned before the timer's length was last changed, so changing it never adds or loses minutes. */
export const AWAY = 3 * 36e5, SPRINTS = [[15, 5], [25, 5], [45, 5], [60, 10], [90, 15]];
export const sprint = mode => { const [w, r] = (mode === 'pomo' ? '25/5' : String(mode)).split('/').map(Number); return SPRINTS.some(s => s[0] === w && s[1] === r) ? { work: w * 6e4, rest: r * 6e4 } : null; };
export function cycle(ms, { work, rest }) { const at = ms % (work + rest), off = at >= work; return { rest: off, left: off ? work + rest - at : work - at, part: off ? (at - work) / rest : at / work, round: Math.floor(ms / (work + rest)) + 1 }; }
export const elapsed = (c, now) => (c.base || 0) + (c.run ? now - c.run : 0);
export const focused = (c, now) => { const ms = elapsed(c, now), s = sprint(c.mode); return (c.bank || 0) + (s ? Math.floor(ms / (s.work + s.rest)) * s.work + Math.min(s.work, ms % (s.work + s.rest)) : ms); };
export const setMode = (c, mode, now) => c.mode === mode ? c : { ...c, mode, bank: focused(c, now), base: 0, run: c.run ? now : 0 };
export const minutes = (c, now) => Math.floor(Math.max(0, focused(c, now) - (c.off || 0)) / 6e4);
// A timer nobody has looked at for hours stops where it was last seen, so a forgotten tab isn't counted as work.
export const settle = (c, now) => c.run && c.seen && now - c.seen > AWAY ? { ...c, base: elapsed(c, c.seen), run: 0, stop: c.seen } : c;

/* Minimum Day: a hard day on which each task shrinks to the smaller version you chose. */
export const isSmall = (logs, d) => !!logs[month(d)]?.small?.[d];
export const nameOn = (logs, d, t) => isSmall(logs, d) && t.min ? t.min : t.name;
export const smallDays = (logs, m) => Object.values(logs[m]?.small || {}).filter(Boolean).length;
