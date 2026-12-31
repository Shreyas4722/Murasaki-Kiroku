/* The backlog, and big goals broken into milestones and steps. Both are kept with the settings, because they outlive any month.
   Scheduling one makes an ordinary plan that remembers where it came from (src), so there is a single place that says
   whether it is done, and deleting the plan puts the item back. */
import Days from './days.js';
import { isTimed, linked, saveEvent } from './events.js';

const live = o => Object.entries(o || {}).filter(([, x]) => !x.gone).map(([id, x]) => ({ ...x, id })).sort((a, b) => a.at - b.at);
export const dayOf = ms => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

// Where an item stands. A one-off plan that was missed frees its item to be planned again.
function stand(x, plan, today) {
  const once = plan && !plan.repeat, done = (once ? plan.doneAt : x.done) || null, missed = once && !done && plan.date < today;
  return { ...x, plan, done, missed, placed: !!plan && !missed };
}
// Waiting in the backlog. Something ticked off today stays in view until midnight, so a slip can be undone.
export function backlog(settings, plans, today) {
  const by = linked(plans);
  return live(settings.later).map(x => stand(x, by.get(x.id), today)).filter(x => x.done ? !x.plan && dayOf(x.done) === today : !x.placed);
}
export function goals(settings, plans, today) {
  const by = linked(plans);
  return live(settings.aims).map(g => {
    const all = live(g.steps).map(s => stand(s, by.get(s.id), today));
    const tree = all.filter(s => !s.up).map(s => { const kids = all.filter(k => k.up === s.id); return kids.length ? { ...s, kids, plan: undefined, placed: false, missed: false, done: kids.every(k => k.done) } : { ...s, kids }; });
    const ends = tree.flatMap(s => s.kids.length ? s.kids : [s]), done = ends.filter(s => s.done).length;
    return { ...g, tree, ends, done, total: ends.length, pct: ends.length ? Math.round(done / ends.length * 100) : null };
  });
}
// The next few steps of each goal that still need a day.
export const nextSteps = (list, most = 2) => list.flatMap(g => g.ends.filter(s => !s.done && !s.placed).slice(0, most).map(s => ({ ...s, cat: g.cat, goal: g.name })));

// Puts an item on a day, as [month, change]. A missed plan moves; anything else becomes a new plan without a time.
export function place(item, date, id, at) {
  const old = item.missed ? item.plan : null, keep = old && isTimed(old);
  return saveEvent(old, { name: item.name, cat: item.cat, date, start: keep ? old.start : null, end: keep ? old.end : null, remind: keep ? old.remind ?? null : null, repeat: null, days: null, src: item.id }, true, id, at);
}
export const daysLeft = (by, today) => Math.round((Date.parse(by) - Date.parse(today)) / 864e5);
