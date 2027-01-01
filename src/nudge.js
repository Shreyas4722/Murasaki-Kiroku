/* Which phone reminders are due. Used by the website and by the sender in supabase/functions/remind. No page code here. */
import Days from './days.js';
import { END, due, hm, isDone, mins, nowMin } from './blocks.js';

export const NUDGE = { morning: '', evening: '20:00', blocks: true };
export const wants = settings => ({ ...NUDGE, ...settings?.nudge });
// Turned on by the page when this device gets phone reminders, so nothing is announced twice.
export const device = { on: false };
const LATE = 15; // the sender runs every 5 minutes; one missed run is caught up
const names = list => { const n = list.map(t => t.name.length > 40 ? t.name.slice(0, 39) + '…' : t.name); return n.length > 3 ? `${n.slice(0, 2).join(', ')} and ${n.length - 2} more` : n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : n[0]; };
const open = (plans, logs, d) => Days.tasksOn(plans, d).filter(t => !Days.rec(logs, d, t.id).done);
const at = (time, now) => /^\d\d:\d\d$/.test(time || '') && now >= mins(time) && now < Math.min(END, mins(time) + LATE);

// plans and logs need only hold this month. Each message has a key, so it is sent once.
export function messages({ plans, logs, settings }, d = Days.today(), now = nowMin()) {
  const w = wants(settings), out = [], all = Days.tasksOn(plans, d), left = open(plans, logs, d);
  const fresh = d.endsWith('-01') && !all.length;
  const off = Days.rests(plans)[d];
  if (!off && at(w.morning, now)) {
    if (fresh) out.push({ key: `${d} morning`, title: 'A new month', body: 'Set your tasks to start recording.', to: '#/goals' });
    else if (left.length) out.push({ key: `${d} morning`, title: `${left.length} ${left.length === 1 ? 'task' : 'tasks'} today`, body: `${names(left)}.`, to: '#/' });
  }
  if (!off && at(w.evening, now)) {
    if (fresh) out.push({ key: `${d} evening`, title: 'No tasks set this month', body: 'Set them tonight to start recording.', to: '#/goals' });
    else if (left.length) out.push({ key: `${d} evening`, title: `${left.length} ${left.length === 1 ? 'task' : 'tasks'} left today`, body: `${names(left)}.`, to: '#/', streak: true });
  }
  if (w.blocks) for (const b of due(plans, logs, d, now)) if (!isDone(logs, d, b)) out.push({ key: `${d} ${b.id} ${b.start}`, title: b.task.name.slice(0, 80), body: `${hm(b.start)}–${hm(b.end)}`, to: `#/calendar/${d}/day` });
  return out;
}
// Adds what tonight means for the streak. This one needs every month.
export function withStreak(message, { plans, logs }) {
  const { streak, skips, repair } = Days.evaluate(plans, logs);
  if (repair) { const more = Math.max(0, repair.need - repair.focus); return { ...message, body: `${message.body} Finish by midnight${more ? `, with ${more} more minutes of focus,` : ''} to repair your ${repair.streak}-day streak.` }; }
  if (!streak) return message;
  const spare = Days.SKIPS - (skips[Days.today().slice(0, 7)] || 0), days = `${streak}-day streak`;
  return { ...message, body: `${message.body} ${spare > 0 ? `Finish by midnight to grow your ${days}.` : `No skips left, so your ${days} ends at midnight.`}` };
}
