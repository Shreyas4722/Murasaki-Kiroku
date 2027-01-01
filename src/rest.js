/* Planning rest days, holidays and exams. The rules for what counts are in days.js. No page code here. */
import Days from './days.js';
import { fmt } from './format.js';

export const SHORTEST = 3, AHEAD = 365;
const month = d => d.slice(0, 7), day = d => fmt(d, { day: 'numeric', month: 'long' });
const group = (days, value) => { const out = {}; for (const d of days) (out[month(d)] ||= { rest: {} }).rest[d] = value; return Object.entries(out).map(([m, x]) => ['plan-' + m, x]); };
const singles = (plans, m) => Object.entries(Days.rests(plans)).filter(([d, k]) => k === 'rest' && month(d) === m).length;
export const restsLeft = (plans, m) => Days.RESTS - singles(plans, m);
function trips(plans) { const out = {}; for (const [d, k] of Object.entries(Days.rests(plans))) if (k !== 'rest' && !Days.isExam(k)) (out[k] ||= []).push(d); return Object.entries(out).map(([id, l]) => ({ id, days: l.sort() })); }
export const tripsLeft = (plans, y) => Days.TRIPS - trips(plans).filter(t => t.days[0].startsWith(y)).length;

// Why a day can't be a rest day, or '' when it can.
export function whyNot(plans, d, today) {
  if (d <= today) return 'Rest days are chosen at least a day ahead.';
  if (d > Days.add(today, AHEAD)) return 'Choose a day within the next year.';
  return restsLeft(plans, month(d)) > 0 ? '' : `Both rest days in ${fmt(d, { month: 'long' })} are taken.`;
}
export const takeRest = (d, at) => group([d], { at, trip: null, exam: null });
const stretch = (from, to) => Array.from({ length: Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1 }, (_, i) => Days.add(from, i));
export function planTrip(plans, from, to, today, id, at) {
  if (!from || !to) return { error: 'Choose the first and last day.' };
  if (from <= today) return { error: 'A holiday starts tomorrow at the earliest.' };
  if (to < from) return { error: 'The last day comes before the first.' };
  const n = stretch(from, to).length;
  if (n < SHORTEST || n > Days.TRIP_DAYS) return { error: `A holiday is ${SHORTEST} to ${Days.TRIP_DAYS} days. This is ${n}.` };
  if (to > Days.add(today, AHEAD)) return { error: 'Choose days within the next year.' };
  const days = stretch(from, to), rest = Days.rests(plans), clash = days.find(d => rest[d] && rest[d] !== 'rest');
  if (clash) return { error: `${day(clash)} is already ${Days.isExam(rest[clash]) ? 'an exam day' : 'in a holiday'}.` };
  if (tripsLeft(plans, from.slice(0, 4)) < 1) return { error: `Both holidays in ${from.slice(0, 4)} are planned.` };
  return { days, changes: group(days, { at, trip: id, exam: null }) };
}
export const examsLeft = (plans, y) => Days.EXAMS - Object.entries(Days.rests(plans)).filter(([d, k]) => Days.isExam(k) && d.startsWith(y)).length;
// One exam day, or every day from the first exam to the last. A rest day inside is given back.
export function planExams(plans, from, to, today, id, at) {
  if (!from || !to) return { error: 'Choose the first and last day.' };
  if (from <= today) return { error: 'Exam days are chosen at least a day ahead.' };
  if (to < from) return { error: 'The last day comes before the first.' };
  if (to > Days.add(today, AHEAD)) return { error: 'Choose days within the next year.' };
  const days = stretch(from, to), rest = Days.rests(plans), clash = days.find(d => rest[d] && rest[d] !== 'rest');
  if (clash) return { error: `${day(clash)} is already ${Days.isExam(rest[clash]) ? 'an exam day' : 'in a holiday'}.` };
  for (const y of new Set(days.map(d => d.slice(0, 4)))) { const n = days.filter(d => d.startsWith(y)).length, left = examsLeft(plans, y); if (n > left) return { error: left ? `That is ${n} days in ${y}, and you have ${left} left.` : `All ${Days.EXAMS} exam days in ${y} are planned.` }; }
  return { days, changes: group(days, { at, exam: id, trip: null }) };
}
// What is still to come, with a holiday or a run of exams as one item. Cancelling gives back today and later, never a day that has passed.
export function planned(plans, today) {
  const rest = Days.rests(plans), ones = Object.keys(rest).filter(d => rest[d] === 'rest' && d >= today).map(d => ({ id: d, from: d, to: d, days: [d] }));
  const exams = {}; for (const d of Object.keys(rest).sort()) if (Days.isExam(rest[d])) (exams[rest[d]] ||= []).push(d);
  const tests = Object.entries(exams).filter(([, l]) => l.at(-1) >= today).map(([id, l]) => ({ id, exam: true, from: l[0], to: l.at(-1), days: l.filter(d => d >= today) }));
  return [...ones, ...tests, ...trips(plans).filter(t => t.days.at(-1) >= today).map(t => ({ id: t.id, trip: true, from: t.days[0], to: t.days.at(-1), days: t.days.filter(d => d >= today) }))].sort((a, b) => a.from < b.from ? -1 : 1);
}
export const cancel = item => group(item.days, null);
