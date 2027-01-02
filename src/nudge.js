/* Which phone reminders are due. Used by the website and by the sender in supabase/functions/remind. No page code here. */
import Days from './days.js';
import { END, blockOf, dayBlocks, dur, hm, isDone, mins, nowMin } from './blocks.js';
import { eventsOn, isTimed } from './events.js';
import { fmt } from './format.js';

// ahead and early are minutes before the start, or '' for off. week is a weekday (Monday is 0) and a time.
export const NUDGE = { morning: '', evening: '20:00', week: '6 18:00', blocks: true, ahead: 15, early: '' };
export const LEADS = [0, 5, 10, 15, 30, 60, 120, 1440, 2880];
export const leadName = n => !n ? 'At the start' : n < 60 ? `${n} minutes before` : n < 1440 ? `${n / 60} ${n === 60 ? 'hour' : 'hours'} before` : `${n / 1440} ${n === 1440 ? 'day' : 'days'} before`;
export const wants = settings => { const w = { ...NUDGE, ...settings?.nudge }; return { ...w, early: w.early !== '' && (w.ahead === '' || w.early > w.ahead) ? w.early : '' }; };
/* When one thing reminds. Its own choice wins: a number of minutes, or false for none. Otherwise it follows Settings.
   Daily tasks skip the earlier reminder, or there would be one every day. */
export const leadsOf = (b, w) => !w.blocks || b.remind === false ? [] : typeof b.remind === 'number' ? [b.remind] : [w.ahead, b.event ? w.early : ''].filter(n => n !== '');
// Turned on by the page when this device gets phone reminders, so nothing is announced twice.
export const device = { on: false };
const LATE = 15; // the sender runs every 5 minutes; one missed run is caught up
const open = (plans, logs, d) => Days.tasksOn(plans, d).filter(t => !Days.rec(logs, d, t.id).done);
const at = (time, now) => /^\d\d:\d\d$/.test(time || '') && now >= mins(time) && now < Math.min(END, mins(time) + LATE);

// Reminders for timed things, up to two days ahead. Each stays due for 10 minutes. Daily tasks stay quiet on a rest day.
export function soon({ plans, logs, settings }, d = Days.today(), now = nowMin()) {
  const w = wants(settings), out = [];
  for (let k = 0; k <= 2; k++) { const day = Days.add(d, k);
    for (const b of dayBlocks(plans, day)) if (!b.rest && !isDone(logs, day, b)) for (const lead of leadsOf(b, w)) {
      const left = k * END + b.start - now; if (left > lead || left <= lead - 10) continue;
      const time = `${hm(b.start)}–${hm(b.end)}`, when = left <= 180 ? left > 0 ? `${time}, in ${dur(left)}` : time : k ? `${k === 1 ? 'Tomorrow' : fmt(day, { weekday: 'long' })}, ${time}` : time;
      out.push({ key: `${day} ${b.id} ${b.start} ${lead}`, title: b.task.name.slice(0, 80), body: when, to: `#/calendar/${day}/day` });
    } }
  return out;
}
const withTime = (x, b) => ({ name: x.name.length > 40 ? x.name.slice(0, 39) + '…' : x.name, time: b ? ' ' + hm(b.start) : '' });
const listed = (list, most = 3) => { const n = list.map(x => `${x.day || ''}${x.name}${x.time || ''}`); return n.length > most ? `${n.slice(0, most - 1).join(', ')} and ${n.length - most + 1} more` : n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : n[0]; };
const planned = (plans, d) => eventsOn(plans, d).filter(e => !e.doneAt).sort((a, b) => isTimed(b) - isTimed(a) || a.start - b.start);
const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// logs need only hold this month; plans need the months whose repeating plans still run. Each message has a key, so it is sent once.
export function messages({ plans, logs, settings }, d = Days.today(), now = nowMin()) {
  const w = wants(settings), out = [], all = Days.tasksOn(plans, d), { covered, complete } = Days.score(plans, logs, d), left = complete ? [] : open(plans, logs, d);
  const fresh = d.endsWith('-01') && !all.length;
  const off = Days.rests(plans)[d], ev = planned(plans, d);
  if (!off && at(w.morning, now)) {
    if (fresh) out.push({ key: `${d} morning`, title: 'A new month', body: 'Set your tasks to start recording.', to: '#/goals' });
    else if (left.length) out.push({ key: `${d} morning`, title: `${[count(left.length, 'task'), ev.length && count(ev.length, 'plan')].filter(Boolean).join(' and ')} today`, body: `${listed(left.map(t => withTime(t, blockOf(plans, d, t.id))))}.${ev.length ? ` Planned: ${listed(ev.map(e => withTime(e, isTimed(e) && e)))}.` : ''}`, to: '#/' });
  }
  if ((off || !left.length) && !fresh && ev.length && at(w.morning, now)) out.push({ key: `${d} morning`, title: `${count(ev.length, 'plan')} today`, body: `${listed(ev.map(e => withTime(e, isTimed(e) && e)))}.`, to: `#/calendar/${d}/day` });
  if (!off && at(w.evening, now)) {
    if (fresh) out.push({ key: `${d} evening`, title: 'No tasks set this month', body: 'Set them tonight to start recording.', to: '#/goals' });
    else if (left.length) out.push({ key: `${d} evening`, title: `${count(left.length - covered, 'task')} left today`, body: `${covered ? 'Still open: ' : ''}${listed(left.map(t => withTime(t)))}.${covered ? ` Plans cover ${covered} of them.` : ''}`, to: '#/', streak: true });
  }
  const [wd, wt] = w.week.split(' ');
  if (w.week && +wd === Days.weekday(d) && at(wt, now)) { // on a Sunday it covers the week that starts tomorrow
    const from = +wd === 6 ? Days.add(d, 1) : d, list = [];
    for (let x = from; list.length < 99 && x < Days.add(from, 7 - Days.weekday(from)); x = Days.add(x, 1)) for (const e of planned(plans, x)) list.push({ ...withTime(e, isTimed(e) && e), day: fmt(x, { weekday: 'short' }) + ' ' });
    if (list.length) out.push({ key: `${d} week`, title: `${count(list.length, 'plan')} ${from === d ? 'this' : 'next'} week`, body: `${listed(list, 5)}.`, to: `#/calendar/${from}/week` });
  }
  return out.concat(soon({ plans, logs, settings }, d, now));
}
// Adds what tonight means for the streak. This one needs every month.
export function withStreak(message, { plans, logs }) {
  const { streak, skips, repair } = Days.evaluate(plans, logs);
  if (repair) { const more = Math.max(0, repair.need - repair.focus); return { ...message, body: `${message.body} Finish by midnight${more ? `, with ${more} more minutes of focus,` : ''} to repair your ${repair.streak}-day streak.` }; }
  if (!streak) return message;
  const spare = Days.SKIPS - (skips[Days.today().slice(0, 7)] || 0), days = `${streak}-day streak`;
  return { ...message, body: `${message.body} ${spare > 0 ? `Finish by midnight to grow your ${days}.` : `No skips left, so your ${days} ends at midnight.`}` };
}
