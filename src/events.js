/* Plans beside the daily tasks: one-off, weekly or monthly, on any date. Finished ones can help the streak (see score in days.js); missed ones never hurt it.
   Each is saved once, under events in the plan of the month it was made for, and read from there for every later date. */
import Days from './days.js';

const month = d => d.slice(0, 7), day = d => +d.slice(8);
const lastDay = m => day(Days.add(Days.nextMonth(m) + '-01', -1));
const inMonth = (m, n) => `${m}-${String(Math.min(n, lastDay(m))).padStart(2, '0')}`;
export const monthLater = d => inMonth(Days.nextMonth(month(d)), day(d));

// A monthly plan for the 31st falls on the last day of shorter months.
export function occurs(e, d) {
  if (e.gone || d < e.from || (e.to && d >= e.to) || e.only?.[d]?.off) return false;
  if (e.repeat === 'week') return (e.days || []).includes(Days.weekday(d));
  return e.repeat === 'month' ? d === inMonth(month(d), day(e.from)) : d === e.from;
}
const view = (e, id, m, d) => ({ ...e, ...(e.only?.[d] || {}), id, m, date: d, event: true, doneAt: e.done?.[d] || null, startedAt: e.began?.[d] || null, as: e.as?.[d] });
const all = plans => Object.entries(plans).flatMap(([m, p]) => Object.entries(p?.events || {}).map(([id, e]) => [m, id, e]));
const timed = e => typeof e.start === 'number';
const everyOn = (plans, d) => all(plans).filter(([, , e]) => occurs(e, d)).map(([m, id, e]) => view(e, id, m, d))
  .sort((a, b) => timed(b) - timed(a) || a.start - b.start || a.at - b.at);
// The time a daily task was given itself, if any.
export function ownTime(plans, d, id) {
  const p = plans[month(d)], one = p?.blocks?.[d]?.[id];
  if (one) return one.off ? null : { ...one, repeat: null };
  const from = Object.keys(p?.slots?.[id] || {}).filter(k => k <= d && p.slots[id][k]).sort().at(-1), s = from && p.slots[id][from];
  return !s || s.off || (s.days === 'week' && Days.weekday(d) > 4) ? null : { ...s, repeat: s.days };
}
/* A timed plan can join a daily task, so the two are one thing to do: the task is ticked and the plan gives it its time.
   as[date] holds the task it was put on, or false to keep it apart. Without a choice, a plan with the task's name joins it. */
const plain = s => s.trim().toLowerCase();
export function joined(plans, d, list = everyOn(plans, d)) {
  const out = new Map(), open = list.filter(e => timed(e) && !e.doneAt); if (!open.length) return out;
  const tasks = Days.tasksOn(plans, d);
  for (const e of open) if (e.as && !out.has(e.as) && tasks.some(t => t.id === e.as)) out.set(e.as, e);
  for (const e of open) { if (e.as !== undefined && e.as !== null || e.src) continue; const t = tasks.find(x => plain(x.name) === plain(e.name) && !out.has(x.id) && !ownTime(plans, d, x.id)); if (t) out.set(t.id, e); }
  return out;
}
export const joinEvent = (e, task) => [e.m, { events: { [e.id]: { as: { [e.date]: task } } } }];
// Plans that stand on their own that day.
export function eventsOn(plans, d) { const list = everyOn(plans, d), gone = new Set([...joined(plans, d, list).values()].map(e => e.id)); return gone.size ? list.filter(e => !gone.has(e.id)) : list; }
export const eventOn = (plans, d, id) => everyOn(plans, d).find(e => e.id === id);
export const isTimed = timed;
// Plans made from a backlog item or a goal's step, by that item's id. The newest wins.
export function linked(plans) {
  const out = new Map();
  for (const [m, id, e] of all(plans)) if (e.src && !e.gone && !(out.get(e.src)?.at > e.at)) out.set(e.src, view(e, id, m, e.from));
  return out;
}
// What is planned next. A repeating plan is listed once, on its next date.
export function coming(plans, from, days, most) {
  const out = []; for (let i = 0; i < days && out.length < most; i++) out.push(...eventsOn(plans, Days.add(from, i)).filter(e => !e.doneAt && !out.some(x => x.id === e.id)));
  return out.slice(0, most);
}
// The first date a new plan will really fall on: a weekly one may start on a later weekday.
export const firstDate = f => { for (let i = 0; i < 7; i++) { const d = Days.add(f.date, i); if (f.repeat !== 'week' || f.days.includes(Days.weekday(d))) return d; } return null; };

/* What to save, as [month, change]. f: { name, cat, date, start, end, remind, repeat, days }.
   old is one date of an existing plan. For a repeating plan, onwards changes that date and everything after it. */
const fields = f => ({ name: f.name, cat: f.cat, start: f.start, end: f.end, remind: f.remind });
const whole = f => ({ ...fields(f), from: f.date, repeat: f.repeat || null, days: f.repeat === 'week' ? f.days : null, ...(f.src && { src: f.src }) });
export function saveEvent(old, f, onwards, id, at) {
  if (!old) return [month(f.date), { events: { [id]: { ...whole(f), at } } }];
  if (!old.repeat) return [old.m, { events: { [old.id]: whole(f) } }];
  if (!onwards) return [old.m, { events: f.date === old.date
    ? { [old.id]: { only: { [old.date]: { ...fields(f), off: false } } } }
    : { [old.id]: { only: { [old.date]: { off: true } } }, [id]: { ...whole({ ...f, repeat: null }), at } } }];
  // Earlier dates keep what they had: the old plan ends here and a new one carries on.
  return [old.m, { events: { [old.id]: endAt(old), [id]: { ...whole({ ...f, src: old.src }), to: old.to || null, at, ...(old.doneAt && { done: { [f.date]: old.doneAt } }) } } }];
}
const endAt = old => old.date <= old.from ? { gone: true } : { to: old.date };
export const dropEvent = (old, onwards) => [old.m, { events: { [old.id]: !old.repeat ? { gone: true } : onwards ? endAt(old) : { only: { [old.date]: { off: true } } } } }];
// started and done are times, or null to clear them.
export const markEvent = (e, { started, done }) => [e.m, { events: { [e.id]: { ...(started !== undefined && { began: { [e.date]: started } }), ...(done !== undefined && { done: { [e.date]: done } }) } } }];
export const tickEvent = (e, now) => [e.m, { events: { [e.id]: { done: { [e.date]: e.doneAt ? null : now } } } }];
