/* The rules: IST days, task statuses, skips and streaks. No page code here. */
import { eventsOn } from './events.js';

const Days = (() => {
  const IST = 5.5 * 3600e3, DAY = 864e5, LATE = 2 * 3600e3, SKIPS = 2, RESTS = 2, TRIPS = 2, TRIP_DAYS = 14, EXAMS = 30, MEND_MIN = 25, MEND_FROM = 3, COVER_FROM = '2027-01-02'; // plans help the streak from this date on, so earlier days stay as they were
  // The date in India at a moment, whatever timezone the device is in.
  const india = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
  const key = ms => { const p = Object.fromEntries(india.formatToParts(ms).map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}`; };
  const today = () => key(Date.now());
  const utc = d => Date.parse(d + 'T00:00:00Z');
  const add = (d, n) => new Date(utc(d) + n * DAY).toISOString().slice(0, 10);
  const weekday = d => (new Date(utc(d)).getUTCDay() + 6) % 7; // Monday is 0
  const nextMonth = m => add(m + '-28', 5).slice(0, 7);
  const prevMonth = m => add(m + '-01', -1).slice(0, 7);
  const untilReset = () => utc(add(today(), 1)) - IST - Date.now();

  /* Tasks that apply on a date. A task holds {name, from, to, at}; "to" is the first day it no longer applies.
     on[date] holds the weekdays it repeats on from that date, or 'all', so changing it leaves earlier days alone. */
  const repeats = (t, d) => { const k = Object.keys(t.on || {}).filter(x => x <= d && t.on[x]).sort().at(-1), v = k && t.on[k]; return Array.isArray(v) ? v : null; };
  const tasksOn = (plans, d) => Object.entries(plans[d.slice(0, 7)]?.tasks || {})
    .filter(([, t]) => !t.gone && t.from <= d && (!t.to || d < t.to) && (repeats(t, d)?.includes(weekday(d)) ?? true))
    .map(([id, t]) => ({ id, ...t })).sort((a, b) => a.at - b.at);
  const rec = (logs, d, id) => logs[d.slice(0, 7)]?.days?.[d]?.[id] || {};

  /* Planned days off, saved in the month's plan as rest[date] = { at, trip, exam }. Each must be chosen before its day begins.
     Two single days a month, two holidays a year and 30 exam days a year count; anything beyond that is ignored.
     Gives each date its kind: 'rest', a holiday's id, or 'exam' and its id. */
  function rests(plans) {
    const out = {}, trips = {}, ones = {}, years = {}, exams = {};
    for (const m in plans) for (const [d, r] of Object.entries(plans[m]?.rest || {})) if (r && d.startsWith(m) && key(r.at) < d) r.exam ? (exams[d.slice(0, 4)] ||= []).push([d, r.exam]) : r.trip ? (trips[r.trip] ||= []).push(d) : (ones[m] ||= []).push(d);
    for (const m in ones) for (const d of ones[m].sort().slice(0, RESTS)) out[d] = 'rest';
    for (const [id, l] of Object.entries(trips).map(([id, l]) => [id, l.sort()]).sort((a, b) => a[1][0] < b[1][0] ? -1 : 1)) { const y = l[0].slice(0, 4); years[y] = (years[y] || 0) + 1; if (years[y] <= TRIPS) for (const d of l.slice(0, TRIP_DAYS)) out[d] = id; }
    for (const y in exams) for (const [d, id] of exams[y].sort().slice(0, EXAMS)) out[d] = 'exam ' + id;
    return out;
  }
  const isExam = kind => !!kind && kind.startsWith('exam '), off = kind => isExam(kind) ? 'Exam' : 'Rest';

  const focusOn = (logs, d) => Object.values(logs[d.slice(0, 7)]?.time?.[d] || {}).reduce((n, e) => n + (e && !e.gone && e.focus ? e.min || 0 : 0), 0);

  function status(r, d, rest) {
    if (r.done) return r.started && r.done - r.started > LATE ? 'Finished' : 'Completed';
    if (rest && !r.started) return off(rest);
    if (d < today()) return rest ? off(rest) : 'Missed';
    if (r.started) return Date.now() - r.started > LATE ? 'Delayed' : 'On it';
    return 'Pending';
  }

  /* One day's tasks. Each plan finished on its own day covers one daily task that wasn't done, for up to half of them.
     done stays the number really done; a plan that is missed changes nothing. */
  const most = total => Math.floor(total / 2);
  function score(plans, logs, d) {
    const list = tasksOn(plans, d), total = list.length, done = list.filter(t => rec(logs, d, t.id).done).length, need = total - done;
    const extra = need && d >= COVER_FROM ? eventsOn(plans, d).filter(e => e.doneAt && key(e.doneAt) === d).length : 0, covered = Math.min(need, extra, most(total));
    return { total, done, covered, complete: total > 0 && done + covered === total };
  }

  /* Streak repair. When a missed day ends a streak of 3 or more, the next day with tasks can bring it back:
     all of that day's tasks, and 25 minutes on the focus timer. Once a month, counted by the day of the repair.
     Nothing extra is saved; it is worked out from the record every time. */
  function evaluate(plans, logs) {
    const now = today(), days = {}, skips = {}, rest = rests(plans);
    const mends = {}; let streak = 0, best = 0, frozen = false, first = null, lost = null, repair = null;
    for (const p of Object.values(plans)) for (const t of Object.values(p.tasks || {}))
      if (!t.gone && (!first || t.from < first)) first = t.from;
    for (let d = first; d && d <= now; d = add(d, 1)) {
      const { total, done, covered, complete } = score(plans, logs, d);
      if (!total) continue; // no tasks set: the day neither adds to nor breaks the streak
      const m = d.slice(0, 7);
      let state, mended; const can = lost && !mends[m] ? lost : null;
      if (complete) {
        state = 'complete'; streak++; frozen = false;
        if (can && focusOn(logs, d) >= MEND_MIN) { streak += can.streak; mended = can; mends[m] = d; days[can.d].repaired = d; }
      }
      else if (rest[d]) state = 'rest'; // the streak waits, and no skip is used
      else if (d === now) state = 'open';
      else if ((skips[m] || 0) < SKIPS) { state = 'skip'; skips[m] = (skips[m] || 0) + 1; frozen = true; }
      else { state = 'missed'; lost = streak >= MEND_FROM ? { d, streak } : null; streak = 0; frozen = false; }
      if (d === now && can && !mended) repair = { ...can, focus: focusOn(logs, d), need: MEND_MIN };
      if (state === 'complete' || state === 'skip') lost = null; // the chance is that one day
      best = Math.max(best, streak);
      days[d] = { state, done, total, streak, ...(covered && { covered }), ...(mended && { mended }), ...(state === 'rest' && { rest: rest[d] }) };
    }
    return { days, skips, streak, best, frozen, first, rest, resting: days[now]?.state === 'rest', repair, mended: days[now]?.mended || null };
  }

  // Share of tasks done, grouped for the graph. pct is null where nothing was planned.
  function series(days, range) {
    const now = today(), out = [];
    const sum = list => { let done = 0, total = 0; for (const d of list) if (days[d] && days[d].state !== 'rest') { done += days[d].done; total += days[d].total; } return { done, total, pct: total ? Math.round(done / total * 100) : null }; };
    const span = (a, n) => Array.from({ length: n }, (_, i) => add(a, i));
    if (range === 'day') for (let i = 29; i >= 0; i--) { const d = add(now, -i); out.push({ from: d, ...sum([d]) }); }
    if (range === 'week') { const mon = add(now, -weekday(now)); for (let i = 11; i >= 0; i--) { const d = add(mon, -7 * i); out.push({ from: d, ...sum(span(d, 7)) }); } }
    if (range === 'month') { let m = now.slice(0, 7); for (let i = 0; i < 12; i++) { out.unshift({ from: m + '-01', ...sum(Object.keys(days).filter(d => d.startsWith(m))) }); m = prevMonth(m); } }
    return out;
  }
  return { today, add, weekday, nextMonth, prevMonth, untilReset, tasksOn, repeats, score, most, rec, status, rests, evaluate, series, SKIPS, RESTS, TRIPS, TRIP_DAYS, EXAMS, isExam, off, MEND_MIN };
})();
export default Days;
