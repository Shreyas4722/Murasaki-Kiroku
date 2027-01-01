/* Monthly challenges and personal milestones. Both only count what is already recorded, so there is nothing extra to tick,
   and neither ever touches the streak. No page code here.
   A challenge is saved under dares in its month's plan, a milestone under marks in the settings:
   { kind, goal, of: null | { cat } | { id, name }, at, gone, note }. */
import Days from './days.js';
import { catOf, written } from './stats.js';
import { occurs } from './events.js';
import { spent } from './time.js';
import { dur } from './blocks.js';

export const KINDS = [['tasks', 'Tasks done'], ['hours', 'Hours spent'], ['pages', 'Journal pages'], ['days', 'Full days']];
export const picks = kind => kind === 'tasks' || kind === 'hours'; // these two can be narrowed to a category or one task
export const LIMIT = 5, MOST = 10000;
const STEPS = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000];
const month = d => d.slice(0, 7), low = s => (s || '').trim().toLowerCase();

// A task gets a new id each month, so it is matched by its id or by its name.
const fits = (of, t, id) => !of || (of.cat ? catOf(t) === of.cat : id === of.id || low(t.name) === low(of.name));
// Every time something counted, as [date, amount], oldest first. Hours are kept as minutes.
export function counted({ plans, logs, journal }, days, x, m) {
  const out = [], want = d => !m || month(d) === m;
  if (x.kind === 'days') for (const d in days) { if (want(d) && days[d].state === 'complete') out.push([d, 1]); }
  else if (x.kind === 'pages') { for (const k in journal) if (!m || k === m) for (const d in journal[k]?.days || {}) if (written(journal[k].days[d])) out.push([d, 1]); }
  else if (x.kind === 'hours') { for (const k in logs) if (!m || k === m) for (const d in logs[k]?.time || {}) for (const e of spent(logs, d)) if (fits(x.of, e, e.task)) out.push([d, e.min]); }
  else {
    for (const k in logs) if (!m || k === m) for (const d in logs[k]?.days || {}) for (const id in logs[k].days[d] || {}) { const t = plans[k]?.tasks?.[id]; if (t && !t.gone && logs[k].days[d][id]?.done && fits(x.of, t, id)) out.push([d, 1]); }
    for (const k in plans) for (const [id, e] of Object.entries(plans[k]?.events || {})) for (const d in e.done || {}) if (e.done[d] && want(d) && occurs(e, d) && fits(x.of, { ...e, ...e.only?.[d] }, id)) out.push([d, 1]);
  }
  return out.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
}
export function progress(data, days, x, m) {
  const need = x.kind === 'hours' ? x.goal * 60 : x.goal, list = counted(data, days, x, m); let n = 0, on = null;
  for (const [d, k] of list) { n += k; if (!on && n >= need) on = d; }
  return { n, need, on, pct: Math.min(100, n / need * 100), last: list.at(-1)?.[0] || null };
}
// The most a challenge could still reach by the end of the month. Some things can only happen once a day.
export function ceiling(data, days, x, today) {
  const p = progress(data, days, x, month(today)), left = daysLeft(today);
  return x.kind === 'hours' ? Math.floor(p.n / 60 + left * 24) : !picks(x.kind) || x.of?.id ? p.n + left - (p.last === today ? 1 : 0) : MOST;
}
export const daysLeft = today => +Days.add(Days.nextMonth(month(today)) + '-01', -1).slice(8) - +today.slice(8) + 1;

const s = (n, one, many = one + 's') => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
export const title = ({ kind, goal, of }) => kind === 'pages' ? s(goal, 'journal page') : kind === 'days' ? s(goal, 'full day')
  : kind === 'hours' ? (of?.cat ? `${s(goal, 'hour')} of ${of.cat}` : of ? `${of.name} for ${s(goal, 'hour')}` : `${s(goal, 'hour')} in total`)
  : of?.cat ? `${goal.toLocaleString('en-GB')} ${of.cat} ${goal === 1 ? 'task' : 'tasks'}` : of ? `${of.name}, ${s(goal, 'time')}` : s(goal, 'task');
export const amount = (x, n) => x.kind === 'hours' ? dur(n) : n.toLocaleString('en-GB');
const source = x => x.kind + '|' + (x.of?.cat || low(x.of?.name));
export const same = (a, b) => source(a) === source(b) && a.goal === b.goal;

// Shows a renamed task under its newest name.
const named = (plans, x) => { if (!x.of?.id) return x; const k = Object.keys(plans).sort().reverse().find(k => plans[k]?.tasks?.[x.of.id]); return k ? { ...x, of: { ...x.of, now: plans[k].tasks[x.of.id].name } } : x; };
const live = (plans, o) => Object.entries(o || {}).filter(([, x]) => x && !x.gone && x.goal > 0).map(([id, x]) => named(plans, { ...x, id })).sort((a, b) => a.at - b.at);
export const called = x => title(x.of?.now ? { ...x, of: { ...x.of, name: x.of.now } } : x);
export const challenges = (data, days, m) => live(data.plans, data.plans[m]?.dares).map(x => ({ ...x, m, ...progress(data, days, x, m) }));
export const pastChallenges = (data, days, now) => Object.keys(data.plans).filter(m => m < now).sort().reverse().flatMap(m => challenges(data, days, m));
export const milestones = (data, days) => live(data.plans, data.settings.marks).map(x => ({ ...x, ...progress(data, days, x) }));
// The next size up, once a milestone is reached and nothing bigger of the same sort is waiting.
export function bigger(x, all) {
  const goal = STEPS.find(n => n > x.goal && n * (x.need / x.goal) > x.n); return x.on && goal && !all.some(o => source(o) === source(x) && o.goal > x.goal) ? { kind: x.kind, of: x.of ? (x.of.cat ? { cat: x.of.cat } : { id: x.of.id, name: x.of.now || x.of.name }) : null, goal } : null;
}
