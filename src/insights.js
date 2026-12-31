/* The consistency score, and patterns found in your own records. No page code here.
   A pattern is only reported when there are enough days behind it and the difference is larger than ordinary ups and downs. */
import Days from './days.js';
import { catOf, monday, rate, span } from './stats.js';
import { dayBlocks, dur, isDone } from './blocks.js';
import { spent } from './time.js';
import { fmt } from './format.js';

export const WINDOW = 30, NEED = 7, ENOUGH = 21;
const settled = (days, list) => list.filter(d => days[d] && days[d].state !== 'open');
const pct = x => Math.round(x * 100), mean = l => l.reduce((a, b) => a + b, 0) / l.length;

/* Four parts of the last 30 days. A part with too little behind it is left out and the others share its weight. */
export function score({ plans, logs, journal }, stats, end) {
  const list = span(Days.add(end, 1 - WINDOW), WINDOW), had = settled(stats.days, list), parts = [], today = Days.today();
  if (had.length < NEED) return { score: null, need: NEED - had.length, parts };
  const add = (name, done, total, weight, least, unit) => total >= least && parts.push({ name, done, total, weight, unit, pct: pct(done / total) });
  const r = rate(stats.days, list); add('Tasks done', r.done, r.total, 50, 1, 'tasks');
  add('Days you showed up', had.filter(d => stats.days[d].done / stats.days[d].total >= .5).length, had.length, 25, 1, 'days');
  const blocks = list.filter(d => d < today).flatMap(d => dayBlocks(plans, d).map(b => isDone(logs, d, b))); add('Scheduled things done', blocks.filter(Boolean).length, blocks.length, 15, 5, 'times');
  const goals = list.filter(d => Days.weekday(d) === 0 && Days.add(d, 6) < today).flatMap(d => Object.values(journal[d.slice(0, 7)]?.weeks?.[d]?.goals || {}).filter(g => !g.gone)); add('Weekly goals reached', goals.filter(g => g.done).length, goals.length, 10, 3, 'goals');
  const all = parts.reduce((n, p) => n + p.weight, 0);
  return { score: Math.round(parts.reduce((n, p) => n + p.done / p.total * 100 * p.weight, 0) / all), need: 0, parts };
}
export const trend = (data, stats, today, weeks = 12) => Array.from({ length: weeks }, (_, i) => { const d = i === weeks - 1 ? today : Days.add(monday(today), -7 * (weeks - 1 - i) + 6); return { d, score: score(data, stats, d).score }; });

// Two groups of results between 0 and 1. Strong when the gap is well beyond the usual spread.
function versus(a, b, least, gap = .1, t = 2.5) {
  if (a.length < least || b.length < least) return null;
  const x = mean(a), y = mean(b), v = (l, m) => l.reduce((s, n) => s + (n - m) ** 2, 0) / (l.length - 1) / l.length, se = Math.sqrt(v(a, x) + v(b, y) + 1e-4), d = x - y;
  return Math.abs(d) >= gap && Math.abs(d) / se >= t ? { a: pct(x), b: pct(y), d, t: Math.abs(d) / se } : null;
}
// The one group that stands out most from all the others.
function odd(groups, least, gap) {
  const keys = Object.keys(groups); let best = null;
  for (const k of keys) { const r = versus(groups[k], keys.filter(x => x !== k).flatMap(x => groups[x]), least, gap); if (r && (!best || r.t > best.t)) best = { ...r, k, n: groups[k].length }; }
  return best;
}
const push = (o, k, v) => (o[k] ||= []).push(v);
const PART = m => m < 720 ? 'in the morning' : m < 1020 ? 'in the afternoon' : m < 1200 ? 'in the early evening' : 'after 20:00';

export function patterns({ plans, logs, journal }, stats, today) {
  const had = settled(stats.days, span(Days.add(today, -89), 90)), out = [], share = d => stats.days[d].done / stats.days[d].total;
  if (had.length < ENOUGH) return { list: out, days: had.length };
  const say = (text, proof, d) => out.push({ text, proof, d: Math.abs(d) }), against = (r, other) => `${r.a}% against ${r.b}% ${other}`;

  const end = {}, week = {}; for (const d of had) { push(end, Days.weekday(d) > 4 ? 'off' : 'on', share(d)); push(week, fmt(d, { weekday: 'long' }), share(d)); }
  const w = versus(end.off || [], end.on || [], 6), day = odd(week, 4, .12);
  if (w && !(day && day.t > w.t)) say(`You get ${w.d > 0 ? 'more' : 'less'} done at weekends.`, against(w, 'on weekdays'), w.d);
  else if (day) say(`${day.k}s are ${day.d > 0 ? 'your strongest' : 'your hardest'} day.`, against(day, 'on other days') + `, over ${day.n} ${day.k}s`, day.d);

  const cats = {}, times = {}, hours = [], pace = {};
  for (const d of had) {
    const by = {}; for (const t of Days.tasksOn(plans, d)) { const r = Days.rec(logs, d, t.id); push(by, catOf(t), r.done ? 1 : 0); if (r.done) hours.push(Math.floor((r.done + 198e5) % 864e5 / 36e5)); }
    for (const c in by) push(cats, c, mean(by[c]));
    const took = {}; for (const e of spent(logs, d)) if (e.task) took[e.task] = (took[e.task] || 0) + e.min;
    for (const b of d < today ? dayBlocks(plans, d) : []) { push(times, PART(b.start), isDone(logs, d, b) ? 1 : 0); if (took[b.id] && isDone(logs, d, b)) push(pace, catOf(b.task), [b.end - b.start, took[b.id]]); }
  }
  const c = odd(cats, 10, .12), h = odd(times, 8, .12);
  if (c) say(`You are ${c.d > 0 ? 'most' : 'least'} consistent with ${c.k.toLowerCase()}.`, against(c, 'for everything else'), c.d);
  if (h) say(`What you schedule ${h.k} gets done ${h.d > 0 ? 'more' : 'less'} often.`, against(h, 'at other times'), h.d);

  const mood = { up: [], down: [] }; for (const d of had) { const m = journal[d.slice(0, 7)]?.days?.[d]?.mood; if (m >= 4) mood.up.push(share(d)); else if (m && m <= 2) mood.down.push(share(d)); }
  const m = versus(mood.up, mood.down, 5); if (m) say(`You get ${m.d > 0 ? 'more' : 'less'} done on days you feel good or bright.`, against(m, 'on low or rough days'), m.d);

  const late = had.filter(d => d > Days.add(today, -28)), before = had.filter(d => d <= Days.add(today, -28) && d > Days.add(today, -56));
  const n = versus(late.map(share), before.map(share), 14, .08, 2); if (n) say(`You are ${n.d > 0 ? 'more' : 'less'} consistent than a month ago.`, `${n.a}% in the last four weeks, ${n.b}% in the four before`, n.d);

  if (hours.length >= 30) { const near = Array.from({ length: 22 }, (_, i) => hours.filter(x => x >= i && x < i + 3).length), top = Math.max(...near), i = Math.round((near.indexOf(top) + near.lastIndexOf(top)) / 2), part = near[i] / hours.length; if (part >= .4) say(`You tick off most of your tasks between ${i}:00 and ${i + 3}:00.`.replace(/\b(\d):00/g, '0$1:00'), `${pct(part)}% of ${hours.length} finished tasks`, .1); }
  for (const [k, l] of Object.entries(pace)) if (l.length >= 5) { const p = mean(l.map(x => x[0])), a = mean(l.map(x => x[1])), over = l.filter(x => x[1] > x[0]).length / l.length; if ((a >= p * 1.2 && over >= .7) || (a <= p * .8 && over <= .3)) say(`${k} usually takes ${a > p ? 'longer' : 'less time'} than you plan.`, `About ${dur(Math.round(a))} against ${dur(Math.round(p))} planned, over ${l.length} sessions`, .11); }
  return { list: out.sort((a, b) => b.d - a.d).slice(0, 6), days: had.length };
}
