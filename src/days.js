/* The rules: IST days, task statuses, skips and streaks. No page code here. */
const Days = (() => {
  const IST = 5.5 * 3600e3, DAY = 864e5, LATE = 2 * 3600e3, SKIPS = 2;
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

  // Tasks that apply on a date. A task holds {name, from, to, at}; "to" is the first day it no longer applies.
  const tasksOn = (plans, d) => Object.entries(plans[d.slice(0, 7)]?.tasks || {})
    .filter(([, t]) => !t.gone && t.from <= d && (!t.to || d < t.to))
    .map(([id, t]) => ({ id, ...t })).sort((a, b) => a.at - b.at);
  const rec = (logs, d, id) => logs[d.slice(0, 7)]?.days?.[d]?.[id] || {};

  function status(r, d) {
    if (r.done) return r.started && r.done - r.started > LATE ? 'Finished' : 'Completed';
    if (d < today()) return 'Missed';
    if (r.started) return Date.now() - r.started > LATE ? 'Delayed' : 'On it';
    return 'Pending';
  }

  function evaluate(plans, logs) {
    const now = today(), days = {}, skips = {};
    let streak = 0, best = 0, frozen = false, first = null;
    for (const p of Object.values(plans)) for (const t of Object.values(p.tasks || {}))
      if (!t.gone && (!first || t.from < first)) first = t.from;
    for (let d = first; d && d <= now; d = add(d, 1)) {
      const list = tasksOn(plans, d), total = list.length;
      if (!total) continue; // no tasks set: the day neither adds to nor breaks the streak
      const done = list.filter(t => rec(logs, d, t.id).done).length, m = d.slice(0, 7);
      let state;
      if (done === total) { state = 'complete'; streak++; frozen = false; }
      else if (d === now) state = 'open';
      else if ((skips[m] || 0) < SKIPS) { state = 'skip'; skips[m] = (skips[m] || 0) + 1; frozen = true; }
      else { state = 'missed'; streak = 0; frozen = false; }
      best = Math.max(best, streak);
      days[d] = { state, done, total, streak };
    }
    return { days, skips, streak, best, frozen, first };
  }

  // Share of tasks done, grouped for the graph. pct is null where nothing was planned.
  function series(days, range) {
    const now = today(), out = [];
    const sum = list => { let done = 0, total = 0; for (const d of list) if (days[d]) { done += days[d].done; total += days[d].total; } return { done, total, pct: total ? Math.round(done / total * 100) : null }; };
    const span = (a, n) => Array.from({ length: n }, (_, i) => add(a, i));
    if (range === 'day') for (let i = 29; i >= 0; i--) { const d = add(now, -i); out.push({ from: d, ...sum([d]) }); }
    if (range === 'week') { const mon = add(now, -weekday(now)); for (let i = 11; i >= 0; i--) { const d = add(mon, -7 * i); out.push({ from: d, ...sum(span(d, 7)) }); } }
    if (range === 'month') { let m = now.slice(0, 7); for (let i = 0; i < 12; i++) { out.unshift({ from: m + '-01', ...sum(Object.keys(days).filter(d => d.startsWith(m))) }); m = prevMonth(m); } }
    return out;
  }
  return { today, add, weekday, nextMonth, prevMonth, untilReset, tasksOn, rec, status, evaluate, series, SKIPS };
})();
export default Days;
