/* Everything worked out from plans and logs: rates, weeks, badges and summaries. No page code here. */
import Days from './days.js';

export const CATS = ['Study', 'Fitness', 'Personal', 'Creative', 'Work', 'Health'];
export const LEVELS = { easy: 1, medium: 2, hard: 3 }; // effort each task is worth
export const catOf = t => CATS.includes(t.cat) ? t.cat : 'Personal';
export const levelOf = t => LEVELS[t.hard] ? t.hard : 'medium';
export const BADGES = [
  [3, 'First strokes', 'Small achievement'], [7, 'Full week', 'Weekly badge'], [14, 'Fortnight', 'Special badge'],
  [30, 'Full moon', 'Monthly achievement'], [60, 'Deep dye', 'Rare achievement'], [100, 'Hundred pages', 'Legendary achievement'],
];

const pct = (done, total) => total ? Math.round(done / total * 100) : null;
export const span = (from, n) => Array.from({ length: n }, (_, i) => Days.add(from, i));
export const monthDays = m => { const out = []; for (let d = m + '-01'; d.startsWith(m); d = Days.add(d, 1)) out.push(d); return out; };
export const monday = d => Days.add(d, -Days.weekday(d));

// Today only counts once it is complete, so a fresh morning never lowers a percentage. Rest days never count.
export const settled = (days, list) => list.filter(d => days[d] && days[d].state !== 'open' && days[d].state !== 'rest');
export function rate(days, list) {
  let done = 0, total = 0;
  for (const d of settled(days, list)) { done += days[d].done; total += days[d].total; }
  return { done, total, pct: pct(done, total) };
}

// 0 nothing done, 4 everything done; null when no tasks were set.
export const heat = day => !day ? null : day.done === day.total || day.state === 'complete' ? 4 : !day.done ? 0 : day.done / day.total >= .7 ? 3 : day.done / day.total >= .4 ? 2 : 1;

export const perfectWeeks = days => Object.keys(days).filter(d => Days.weekday(d) === 0 && span(d, 7).every(x => days[x]?.state === 'complete')).length;
export const badges = days => BADGES.map(([n, name, tier]) => ({ n, name, tier, on: Object.keys(days).find(d => days[d].streak >= n) || null }));

// Tasks done and planned, grouped by category, difficulty or weekday.
export function groups(plans, logs, days, list, by) {
  const out = {};
  for (const d of settled(days, list)) for (const t of Days.tasksOn(plans, d)) {
    const k = by(t, d), g = out[k] ||= { key: k, done: 0, total: 0 };
    g.total++; if (Days.rec(logs, d, t.id).done) g.done++;
  }
  return Object.values(out).map(g => ({ ...g, pct: pct(g.done, g.total) }));
}
export function effort(plans, logs, list) {
  let done = 0, total = 0;
  for (const d of list) for (const t of Days.tasksOn(plans, d)) { const w = LEVELS[levelOf(t)]; total += w; if (Days.rec(logs, d, t.id).done) done += w; }
  return { done, total };
}
const top = list => list.length ? list.reduce((a, b) => b.pct > a.pct || (b.pct === a.pct && b.total > a.total) ? b : a) : null;

export function week(plans, logs, stats, mon) {
  const list = span(mon, 7), had = settled(stats.days, list), r = rate(stats.days, list), score = d => stats.days[d].done / stats.days[d].total;
  const best = had.length ? had.reduce((a, b) => score(b) > score(a) ? b : a) : null, worst = had.length ? had.reduce((a, b) => score(b) < score(a) ? b : a) : null;
  const before = Object.keys(stats.days).filter(d => d < mon).at(-1);
  return { ...r, best, worst: best && score(worst) < score(best) ? worst : null, even: had.length > 1 && score(worst) === score(best),
    cat: top(groups(plans, logs, stats.days, list, catOf)), from: before ? stats.days[before].streak : 0, to: had.length ? stats.days[had.at(-1)].streak : null,
    skips: had.filter(d => stats.days[d].state === 'skip').length };
}

const points = n => `${n} ${n === 1 ? 'point' : 'points'}`;
const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
const MOODS = ['Rough', 'Low', 'Steady', 'Good', 'Bright'];
export { MOODS };
export function month(plans, logs, stats, journal, m) {
  const list = monthDays(m), r = rate(stats.days, list), last = rate(stats.days, monthDays(Days.prevMonth(m))), weeks = [];
  for (const d of list) { const w = monday(d); (weeks.at(-1)?.w === w ? weeks.at(-1) : (weeks.push({ w, days: [] }), weeks.at(-1))).days.push(d); }
  const rated = weeks.map((w, i) => ({ i, ...rate(stats.days, w.days) })).filter(w => w.pct !== null), best = top(rated);
  const pages = Object.entries(journal[m]?.days || {}).filter(([, p]) => written(p)).sort(([a], [b]) => a < b ? 1 : -1);
  const moods = {}; for (const [, p] of pages) if (MOODS[p.mood - 1]) moods[p.mood] = (moods[p.mood] || 0) + 1;
  const mood = Object.entries(moods).sort((a, b) => b[1] - a[1])[0], cat = top(groups(plans, logs, stats.days, list, catOf)), lines = [];
  if (r.pct !== null) {
    lines.push(`You completed ${r.pct}% of your goals ${m === Days.today().slice(0, 7) ? 'so far this month' : 'this month'}.`);
    if (rated.length > 1) lines.push(rated.every(w => w.pct === best.pct) ? 'Every week was equally consistent.' : `Your most consistent week was the ${NTH[best.i]} week, at ${best.pct}%.`);
    if (last.pct !== null) lines.push(r.pct > last.pct ? `You were ${points(r.pct - last.pct)} more consistent than last month.` : r.pct < last.pct ? `You were ${points(last.pct - r.pct)} less consistent than last month.` : 'You matched last month’s consistency.');
    if (cat && new Set(list.flatMap(d => Days.tasksOn(plans, d).map(catOf))).size > 1) lines.push(`${cat.key} was your strongest category, at ${cat.pct}%.`);
  }
  if (pages.length) lines.push(`You wrote ${pages.length} journal ${pages.length === 1 ? 'page' : 'pages'}${mood ? `, and most often felt ${MOODS[mood[0] - 1].toLowerCase()}` : ''}.`);
  return { ...r, lines, pages };
}
export const FIELDS = [['well', 'What went well'], ['hard', 'What was hard'], ['learned', 'What you learned'], ['note', 'Reflection']];
export const written = p => !!p && (!!p.mood || FIELDS.some(([f]) => p[f]?.trim()));
