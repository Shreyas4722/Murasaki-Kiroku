/* Planning rest days and holidays. The rules for what counts are in days.js. No page code here. */
import Days from './days.js';
import { fmt } from './format.js';

export const SHORTEST = 3, AHEAD = 365;
const month = d => d.slice(0, 7), day = d => fmt(d, { day: 'numeric', month: 'long' });
const group = (days, value) => { const out = {}; for (const d of days) (out[month(d)] ||= { rest: {} }).rest[d] = value; return Object.entries(out).map(([m, x]) => ['plan-' + m, x]); };
const singles = (plans, m) => Object.entries(Days.rests(plans)).filter(([d, k]) => k === 'rest' && month(d) === m).length;
export const restsLeft = (plans, m) => Days.RESTS - singles(plans, m);
function trips(plans) { const out = {}; for (const [d, k] of Object.entries(Days.rests(plans))) if (k !== 'rest') (out[k] ||= []).push(d); return Object.entries(out).map(([id, l]) => ({ id, days: l.sort() })); }
export const tripsLeft = (plans, y) => Days.TRIPS - trips(plans).filter(t => t.days[0].startsWith(y)).length;

// Why a day can't be a rest day, or '' when it can.
export function whyNot(plans, d, today) {
  if (d <= today) return 'Rest days are chosen at least a day ahead.';
  if (d > Days.add(today, AHEAD)) return 'Choose a day within the next year.';
  return restsLeft(plans, month(d)) > 0 ? '' : `Both rest days in ${fmt(d, { month: 'long' })} are taken.`;
}
export const takeRest = (d, at) => group([d], { at });
export function planTrip(plans, from, to, today, id, at) {
  if (!from || !to) return { error: 'Choose the first and last day.' };
  if (from <= today) return { error: 'A holiday starts tomorrow at the earliest.' };
  if (to < from) return { error: 'The last day comes before the first.' };
  const n = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
  if (n < SHORTEST || n > Days.TRIP_DAYS) return { error: `A holiday is ${SHORTEST} to ${Days.TRIP_DAYS} days. This is ${n}.` };
  if (to > Days.add(today, AHEAD)) return { error: 'Choose days within the next year.' };
  const days = Array.from({ length: n }, (_, i) => Days.add(from, i)), rest = Days.rests(plans), clash = days.find(d => rest[d] && rest[d] !== 'rest');
  if (clash) return { error: `${day(clash)} is already in a holiday.` };
  if (tripsLeft(plans, from.slice(0, 4)) < 1) return { error: `Both holidays in ${from.slice(0, 4)} are planned.` };
  return { days, changes: group(days, { at, trip: id }) };
}
// What is still to come, a holiday as one item. Cancelling gives back today and later, never a day that has passed.
export function planned(plans, today) {
  const rest = Days.rests(plans), ones = Object.keys(rest).filter(d => rest[d] === 'rest' && d >= today).map(d => ({ id: d, from: d, to: d, days: [d] }));
  return [...ones, ...trips(plans).filter(t => t.days.at(-1) >= today).map(t => ({ id: t.id, trip: true, from: t.days[0], to: t.days.at(-1), days: t.days.filter(d => d >= today) }))].sort((a, b) => a.from < b.from ? -1 : 1);
}
export const cancel = item => group(item.days, null);
