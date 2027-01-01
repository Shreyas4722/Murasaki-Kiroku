/* Rest days and holidays: one tap on a day in the calendar, and the card that lists what is planned. */
import { useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { useToast } from '@astryxdesign/core/Toast';
import Days from './days.js';
import { Card } from './parts.jsx';
import { AHEAD, SHORTEST, cancel, planTrip, planned, restsLeft, takeRest, tripsLeft, whyNot } from './rest.js';
import { failure } from './useGoals.js';
import { fmt, plural } from './format.js';

// Saves one change per month. If a later month fails, the earlier ones are put back.
function useRest({ plans, merge }) {
  const [busy, setBusy] = useState(''), lock = useRef(false), toast = useToast();
  const run = async (name, changes, said) => {
    if (lock.current) return false; lock.current = true; setBusy(name); const did = [], was = plans;
    try { for (const [id, x] of changes) { await merge(id, x); did.push([id, x]); } if (said) toast({ body: said }); return true; }
    catch (e) { for (const [id, x] of did) await merge(id, { rest: Object.fromEntries(Object.entries(x.rest).map(([d]) => [d, was[id.slice(5)]?.rest?.[d] ?? null])) }).catch(() => {}); toast({ type: 'error', body: failure(e) }); return false; }
    finally { lock.current = false; setBusy(''); }
  };
  return [busy, run];
}
const short = d => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' });
const both = x => x.from === x.to ? short(x.from) : `${short(x.from)} to ${short(x.to)}`;

export function RestDay({ data, date, today, full }) {
  const { plans, ready } = data, [busy, run] = useRest(data), kind = Days.rests(plans)[date], m = date.slice(0, 7);
  if (!ready) return null;
  if (kind) {
    const item = planned(plans, today).find(x => x.days.includes(date));
    return <div className="rest-day" data-on><p><strong>{kind === 'rest' ? 'Rest day.' : 'Holiday.'}</strong> {full ? 'You finished everything anyway, so it counts as a full day.' : date < today ? 'Your streak waited, and no skip was used.' : 'Your streak waits, and no skip is used. Anything you finish is a bonus.'}</p>{item && !item.trip && <button type="button" className="text-link" disabled={!!busy} onClick={() => run('x', cancel(item))}>Cancel rest day</button>}</div>;
  }
  if (date <= today || date > Days.add(today, AHEAD)) return null;
  const why = whyNot(plans, date, today), left = restsLeft(plans, m);
  return <div className="rest-day">{why ? <p className="soft">{why}</p> : <><p>Need a break? {plural(left, 'rest day')} left in {fmt(date, { month: 'long' })}.</p><button type="button" className="text-link" disabled={!!busy} onClick={() => run('x', takeRest(date, Date.now()))}>Make this a rest day</button></>}</div>;
}

export function RestCard({ data, today }) {
  const { plans, ready } = data, [busy, run] = useRest(data), [open, setOpen] = useState(false), [from, setFrom] = useState(''), [to, setTo] = useState(''), [note, setNote] = useState('');
  const list = planned(plans, today), y = (from || today).slice(0, 4), m = today.slice(0, 7), first = Days.add(today, 1);
  const plan = async e => {
    e.preventDefault(); const t = planTrip(plans, from, to, today, 'h' + Date.now().toString(36), Date.now()); if (t.error) return setNote(t.error); setNote('');
    if (await run('plan', t.changes, `Holiday planned: ${plural(t.days.length, 'day')}.`)) { setOpen(false); setFrom(''); setTo(''); }
  };
  return (
    <Card title="Rest and holidays" side={<p className="soft">{restsLeft(plans, m)} of {Days.RESTS} rest days left this month, {tripsLeft(plans, y)} of {Days.TRIPS} holidays left in {y}</p>}>
      <p>Planned days off freeze your streak without using a skip. To take a single rest day, choose a day above.</p>
      {list.length > 0 && <ul className="lines">{list.map(x => <li key={x.id}><span><strong>{both(x)}</strong><span className="soft">{x.trip ? `Holiday, ${plural(x.days.length, 'day')}${x.from < today ? ' left' : ''}` : 'Rest day'}</span></span><button type="button" className="text-link" disabled={!!busy} aria-label={`${x.trip && x.from < today ? 'End' : 'Cancel'} ${x.trip ? 'holiday' : 'rest day'}, ${both(x)}`} onClick={() => run(x.id, cancel(x), x.trip && x.from < today ? 'Holiday ended. Welcome back.' : 'Cancelled.')}>{x.trip && x.from < today ? 'End now' : 'Cancel'}</button></li>)}</ul>}
      {open ? <form className="trip" noValidate onSubmit={plan}><label className="stacked">First day<input className="input" type="date" min={first} max={Days.add(today, AHEAD)} value={from} onChange={e => { setFrom(e.target.value); setNote(''); }} /></label><label className="stacked">Last day<input className="input" type="date" min={from || first} max={from ? Days.add(from, Days.TRIP_DAYS - 1) : Days.add(today, AHEAD)} value={to} onChange={e => { setTo(e.target.value); setNote(''); }} /></label>
        <div className="row"><Button type="submit" variant="primary" label="Plan holiday" isLoading={busy === 'plan'} /><Button label="Close" onClick={() => { setOpen(false); setNote(''); }} /></div><p className="soft">{SHORTEST} to {Days.TRIP_DAYS} days, starting tomorrow at the earliest.</p><p className="note" role="alert">{note}</p></form>
        : <div><Button label="Plan a holiday" isDisabled={!ready} onClick={() => setOpen(true)} /></div>}
    </Card>
  );
}
