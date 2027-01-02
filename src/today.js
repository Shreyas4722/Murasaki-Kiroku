/* Today's list: daily tasks and plans together. No page code here. */
import Days from './days.js';
import { blockOf } from './blocks.js';
import { eventsOn, isTimed, saveEvent } from './events.js';

const month = d => d.slice(0, 7);
// In time order, then whatever has no time. An order you dragged wins for that day; new things slip in beside their neighbours.
export function items(plans, d) {
  const list = [...Days.tasksOn(plans, d).map(task => ({ id: task.id, task, b: blockOf(plans, d, task.id) })), ...eventsOn(plans, d).map(e => ({ id: e.id, task: e, event: true, b: isTimed(e) ? e : null }))]
    .sort((a, b) => !!b.b - !!a.b || (a.b && a.b.start - b.b.start) || 0);
  const saved = plans[month(d)]?.order?.[d]; if (!saved?.length) return list;
  const out = saved.map(id => list.find(x => x.id === id)).filter(Boolean);
  list.forEach((x, i) => { if (!out.includes(x)) out.splice(i ? out.indexOf(list[i - 1]) + 1 : 0, 0, x); });
  return out;
}
// The order after putting one thing just before another, or last when there is no other.
export function place(list, id, before) { const ids = list.map(x => x.id).filter(x => x !== id), i = before ? ids.indexOf(before) : -1; ids.splice(i < 0 ? ids.length : i, 0, id); return ids; }
export const saveOrder = (d, ids) => [month(d), { order: { [d]: ids } }];
// Brings a later plan to today. A time that has already passed is dropped.
export const bring = (e, today, now, id, at) => saveEvent(e, { ...e, date: today, ...(isTimed(e) && e.start <= now && { start: null, end: null, remind: null }), ...(!e.repeat && { days: null }) }, false, id, at);

/* How often a goal repeats, for the Goals page: 'all', 'week', 'end', 'some' or 'once'. */
export const WEEK = [0, 1, 2, 3, 4], END = [5, 6];
export const oftenOf = (t, d) => { if (t.once) return 'once'; const v = Days.repeats(t, d); return !v || v.length === 7 ? 'all' : String(v) === String(WEEK) ? 'week' : String(v) === String(END) ? 'end' : 'some'; };
// What to save so that it changes from this date on and earlier days keep what they had.
export const repeatFrom = (d, days) => ({ once: null, to: null, on: { [d]: days && days.length < 7 ? [...days].sort() : 'all' } });
export const onlyOn = d => ({ once: true, to: Days.add(d, 1) });
