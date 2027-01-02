/* Plans on any date: the window that adds them, their lines in lists, and the week and month schedules. */
import { useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Dialog } from '@astryxdesign/core/Dialog';
import { useToast } from '@astryxdesign/core/Toast';
import Days from './days.js';
import { Cat, dayKeys } from './parts.jsx';
import { CATS, catOf, monthDays, span as run } from './stats.js';
import { failure } from './useGoals.js';
import { DAWN, END, LENGTHS, clashes, dayBlocks, dur, findSlot, hm, lanes, mins, nowMin, startFor } from './blocks.js';
import { dropEvent, eventOn, eventsOn, firstDate, isTimed, monthLater, saveEvent, tickEvent } from './events.js';
import { askToNotify, blockState, span } from './Schedule.jsx';
import { fmt } from './format.js';
import { device } from './nudge.js';
import { LeadSelect, asLead, toLead } from './Reminders.jsx';

const DAY = { weekday: 'long', day: 'numeric', month: 'long' }, WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const year = (d, today) => ({ ...DAY, ...(d.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) });

/* ask: { date, event?, start? }, or { date, name, cat, src } for a backlog item or a goal's step */
export function PlanDialog({ ask, onClose, ...rest }) {
  return <Dialog isOpen={!!ask} onOpenChange={o => !o && onClose()} width={560} padding={0} aria-labelledby="plan-title">{ask && <Form key={JSON.stringify(ask)} ask={ask} onClose={onClose} {...rest} />}</Dialog>;
}
function Form({ ask, data, today, onClose }) {
  const { plans, merge } = data, old = ask.event ? eventOn(plans, ask.date, ask.event) : null, gone = ask.date < today;
  const [f, setF] = useState(() => {
    const date = gone ? today : ask.date;
    if (old) { const s = isTimed(old) ? old.start : 540; return { name: old.name, cat: catOf(old), date, timed: isTimed(old), start: hm(s), end: hm(isTimed(old) ? old.end : s + 60), remind: asLead(old.remind), repeat: old.repeat || '', days: old.days || null }; }
    const s = ask.start ?? findSlot(dayBlocks(plans, date), 60, startFor(date, today)) ?? 1380;
    return { name: ask.name || '', cat: ask.cat || 'Personal', date, timed: true, start: hm(s), end: hm(Math.min(END, s + 60)), remind: '', repeat: '', days: null };
  });
  // A missed date of a repeat can only move by itself; the rest of the repeat has already carried on.
  const series = !!old?.repeat, [scope, setScope] = useState('one'), wide = !series || (scope === 'on' && !gone);
  const [busy, setBusy] = useState(false), [note, setNote] = useState(''), lock = useRef(false);
  const put = x => { setNote(''); setF(o => ({ ...o, ...x })); }, real = /^20\d\d-\d\d-\d\d$/.test(f.date);
  const days = f.days || (real ? [Days.weekday(f.date)] : []), repeat = wide ? f.repeat || null : null;
  const start = f.start ? mins(f.start) : NaN, end = f.end ? mins(f.end) || END : NaN, long = end - start, ok = !f.timed || long > 0;
  const v = { name: f.name.trim(), cat: f.cat, date: f.date, start: f.timed ? start : null, end: f.timed ? end : null, remind: f.timed ? toLead(f.remind) : null, repeat, days, src: old ? undefined : ask.src };
  const first = real ? firstDate(v) : null, list = first ? dayBlocks(plans, first) : [], hit = first && f.timed && ok ? clashes(list, start, end, old?.id) : [];
  const slot = hit.length ? findSlot(list.filter(b => b.id !== old?.id), long, startFor(first, today)) : null;
  const length = n => { if (!f.start) return; const s = Math.min(start, END - n); put({ start: hm(s), end: hm(s + n) }); };
  const change = async ([m, x], d) => {
    if (lock.current) return; lock.current = true; setBusy(true); setNote('');
    try { await merge('plan-' + m, x); onClose(d); } catch (e) { setNote(failure(e)); setBusy(false); } finally { lock.current = false; }
  };
  const submit = e => {
    e.preventDefault();
    if (!v.name) return setNote('Type what you want to schedule.');
    if (!real || f.date < Days.today()) return setNote('Choose today or a later date.');
    if (!first) return setNote('Choose at least one day of the week.');
    if (!ok) return setNote('Choose an end time that is after the start time.');
    if (typeof v.remind === 'number') askToNotify();
    change(saveEvent(old, v, wide, 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), Date.now()), first);
  };
  const quick = [['Today', today], ['Tomorrow', Days.add(today, 1)], ['In 3 days', Days.add(today, 3)], ['In a week', Days.add(today, 7)], ['In a month', monthLater(today)]];
  return (
    <form className="schedule" onSubmit={submit} noValidate>
      <h2 id="plan-title">{old ? gone ? 'Find another day' : 'Change plan' : 'Schedule something'}</h2>
      <label>What<input className="input" value={f.name} maxLength={100} autoComplete="off" autoFocus={!old && !ask.name} placeholder="Dentist appointment" onChange={e => put({ name: e.target.value })} /></label>
      {series && !gone && <label>Change<select className="input pick" value={scope} onChange={e => setScope(e.target.value)}><option value="one">Only {fmt(ask.date, DAY)}</option><option value="on">This day and every one after it</option></select></label>}
      <div className="pair"><label>Date<input className="input" type="date" min={today} max={`${+today.slice(0, 4) + 5}-12-31`} value={f.date} onChange={e => put({ date: e.target.value })} /></label>
        <label>Category<select className="input pick" value={f.cat} onChange={e => put({ cat: e.target.value })}>{CATS.map(c => <option key={c}>{c}</option>)}</select></label></div>
      <div className="row" role="group" aria-label="Quick dates">{quick.map(([l, d]) => <button key={l} type="button" className="chip" aria-pressed={f.date === d} onClick={() => put({ date: d })}>{l}</button>)}</div>
      <button type="button" className="switch" role="switch" aria-checked={f.timed} onClick={() => put({ timed: !f.timed })}><i aria-hidden="true" />Set a time</button>
      {f.timed && <><div className="pair"><label>Start<input className="input" type="time" value={f.start} onChange={e => put(e.target.value && long > 0 ? { start: e.target.value, end: hm(Math.min(END, mins(e.target.value) + long)) } : { start: e.target.value })} /></label><label>End<input className="input" type="time" value={f.end === '24:00' ? '00:00' : f.end} onChange={e => put({ end: e.target.value })} /></label></div>
        <div className="row" role="group" aria-label="Duration">{LENGTHS.map(n => <button key={n} type="button" className="chip" aria-pressed={long === n} onClick={() => length(n)}>{dur(n)}</button>)}<span className="soft total" role="status">{ok ? `${dur(long)} in total` : 'The end must be after the start.'}</span></div></>}
      <div className="pair">
        {wide && <label>Repeat<select className="input pick" value={f.repeat} onChange={e => put({ repeat: e.target.value })}><option value="">Just once</option><option value="week">Every week</option><option value="month">Every month</option></select></label>}
        {f.timed && <LeadSelect event value={f.remind} settings={data.settings} onPick={v => put({ remind: v })} />}
      </div>
      {repeat === 'week' && <div className="row weekdays" role="group" aria-label="Repeat on">{WEEK.map((d, i) => <button key={d} type="button" className="chip" aria-label={LONG[i]} aria-pressed={days.includes(i)} onClick={() => put({ days: days.includes(i) ? days.filter(x => x !== i) : [...days, i].sort() })}>{d}</button>)}</div>}
      {repeat && first && <p className="soft">First on {fmt(first, year(first, today))}, then {repeat === 'week' ? 'every week' : `every month${+f.date.slice(8) > 28 ? ', or on the last day of shorter months' : ''}`}.</p>}
      {f.timed && f.remind !== 'off' && !device.on && <p className="soft">To get this when the site is closed, turn on reminders in Settings.</p>}
      <div className="clash" role="alert">{hit.length > 0 && <><p>This overlaps with {hit.map(b => `${b.task.name} (${span(b)})`).join(' and ')}.</p>{slot !== null && <button type="button" className="chip" onClick={() => put({ start: hm(slot), end: hm(slot + long) })}>Use {hm(slot)}–{hm(slot + long)} instead</button>}</>}{note && <p>{note}</p>}</div>
      <div className="row end">
        {old && <div className="undo"><button type="button" className="text-link" disabled={busy} onClick={() => change(dropEvent(old, wide), ask.date)}>{!series ? 'Delete' : wide ? 'Delete from here on' : 'Delete this day'}</button></div>}
        <Button type="button" label="Cancel" onClick={() => onClose()} /><Button type="submit" variant="primary" isLoading={busy} label={hit.length ? 'Schedule anyway' : old ? 'Save' : 'Schedule'} />
      </div>
    </form>
  );
}

const often = e => e.repeat === 'week' ? 'Weekly' : e.repeat === 'month' ? 'Monthly' : '';
// Plans as a list with tick boxes. With showDate, each line says which day it is on.
export function PlanList({ items, data, today, onAsk, showDate, onToday, held }) {
  const toast = useToast(), busy = useRef(false);
  const tick = async e => { if (e.date === Days.today() && data.setStatus) return data.setStatus(e.id, e.doneAt ? 'undo' : 'done', e.date); if (busy.current) return; busy.current = true; const [m, x] = tickEvent(e, Date.now()); try { await data.merge('plan-' + m, x); } catch (err) { toast({ type: 'error', body: failure(err) }); } finally { busy.current = false; } };
  return <ul className="plans">{items.map(e => <li key={e.id + e.date} data-done={!!e.doneAt || undefined} {...(onToday && { draggable: true, onDragStart: x => { held.id = null; held.plan = e; x.dataTransfer.setData('text/plain', e.name); x.dataTransfer.effectAllowed = 'move'; }, onDragEnd: () => { held.plan = null; } })}>
    <button type="button" className="check small" role="checkbox" aria-checked={!!e.doneAt} aria-label={`${e.name}, done`} onClick={() => tick(e)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7" /></svg></button>
    <span><strong>{e.name}</strong><span className="meta">{showDate && <a className="when" href={`#/calendar/${e.date}/day`}>{e.date === Days.add(today, 1) ? 'Tomorrow' : fmt(e.date, { weekday: 'short', day: 'numeric', month: 'short' })}</a>}<span className="when">{isTimed(e) ? span(e) : 'Any time'}</span><Cat task={e} />{often(e) && <span>{often(e)}</span>}</span></span>
    {onToday && <button type="button" className="text-link" aria-label={`Do ${e.name} today`} onClick={() => onToday(e)}>Do today</button>}
    {onAsk && !(e.doneAt && e.date < today) && <button type="button" className="text-link" aria-label={`${e.date < today ? 'Reschedule' : 'Change'} ${e.name}`} onClick={() => onAsk({ date: e.date, event: e.id })}>{e.date < today ? 'Reschedule' : 'Change'}</button>}
  </li>)}</ul>;
}

const open = b => b.event ? { event: b.id } : b.plan ? { event: b.plan.id } : { id: b.id };
const all = (plans, d) => [...dayBlocks(plans, d), ...eventsOn(plans, d).filter(e => !isTimed(e)).map(e => ({ ...e, task: e }))];
const ended = (logs, d, today, b) => ['Completed', 'Finished'].includes(blockState(logs, d, today, b));

const HOUR = 48, y = m => m * HOUR / 60;
export function Week({ data, mon, today, onAsk, onDay }) {
  const { plans, logs } = data, list = run(mon, 7), now = nowMin(), timed = list.map(d => lanes(dayBlocks(plans, d))), loose = list.map(d => eventsOn(plans, d).filter(e => !isTimed(e)));
  const first = Math.floor(Math.min(DAWN, ...timed.flat().map(b => b.start), ...(list.includes(today) ? [now] : [])) / 60) * 60;
  const add = (e, d) => { const at = e.detail ? first + (e.clientY - e.currentTarget.getBoundingClientRect().top) / HOUR * 60 : 540; onAsk({ date: d, start: Math.max(d === today ? Math.ceil(now / 5) * 5 : 0, Math.min(END - 60, Math.floor(at / 30) * 30)) }); };
  const Head = ({ d }) => <button type="button" className="week-day" data-now={d === today || undefined} aria-label={`Open ${fmt(d, DAY)}`} onClick={() => onDay(d)}><span>{fmt(d, { weekday: 'short' })}</span><strong>{+d.slice(8)}</strong></button>;
  return <>
    <div className="week">
      <div className="week-row"><span />{list.map(d => <Head key={d} d={d} />)}</div>
      {loose.some(l => l.length) && <div className="week-row loose"><span className="soft">Any time</span>{list.map((d, i) => <div key={d}>{loose[i].map(e => <button key={e.id} type="button" className="mini" data-cat={catOf(e)} data-over={!!e.doneAt || undefined} disabled={d < today} onClick={() => onAsk({ date: d, event: e.id })}>{e.name}</button>)}</div>)}</div>}
      <div className="hours" style={{ height: y(END - first) }}>
        {Array.from({ length: (END - first) / 60 + 1 }, (_, i) => first + i * 60).map(m => <span key={m} className="hour" style={{ top: y(m - first) }} aria-hidden="true">{hm(m)}</span>)}
        <div className="cols">{list.map((d, i) => <div key={d} data-now={d === today || undefined}>
          {d < today ? <i className="gone" style={{ height: '100%' }} /> : <button type="button" className="gap" style={{ top: 0, height: '100%' }} aria-label={`Schedule something on ${fmt(d, DAY)}`} onClick={e => add(e, d)} />}
          {timed[i].map(b => { const st = blockState(logs, d, today, b), Tag = d < today ? 'div' : 'button'; return <Tag key={b.id} type={Tag === 'button' ? 'button' : undefined} className="block" data-cat={catOf(b.task)} data-st={st} data-short={b.end - b.start < 45 || undefined} title={`${b.task.name}, ${span(b)}, ${st}`} aria-label={Tag === 'button' ? `${b.task.name}, ${fmt(d, DAY)}, ${hm(b.start)} to ${hm(b.end)}, ${st}. Change.` : undefined}
            style={{ top: y(b.start - first), height: y(b.end - b.start), left: `${b.lane / b.of * 100}%`, width: `${100 / b.of}%` }} onClick={Tag === 'button' ? () => onAsk({ date: d, ...open(b) }) : undefined}><strong>{b.task.name}</strong><span>{span(b)}</span></Tag>; })}
          {d === today && <div className="now" style={{ top: y(now - first) }} aria-hidden="true" />}</div>)}</div>
      </div>
    </div>
    <ul className="agenda">{list.map(d => { const items = all(plans, d); return <li key={d} data-now={d === today || undefined}><Head d={d} /><div>{items.length ? items.map(b => <button key={b.id} type="button" className="mini" data-cat={catOf(b.task)} data-over={ended(logs, d, today, b) || undefined} disabled={d < today} onClick={() => onAsk({ date: d, ...open(b) })}><strong>{b.task.name}</strong><span>{isTimed(b) ? span(b) : 'Any time'}</span></button>) : <p className="soft">Nothing scheduled.</p>}{d >= today && <button type="button" className="text-link" aria-label={`Add to ${fmt(d, DAY)}`} onClick={() => onAsk({ date: d })}>Add</button>}</div></li>; })}</ul>
  </>;
}

// Other plans come first in each cell, because daily tasks look the same every day.
export function MonthPlan({ data, m, sel, today, onPick }) {
  const box = useRef(null), { plans, logs } = data;
  return <div className="month-plan" ref={box} role="group" aria-label="Month schedule. Use the arrow keys to move between days." onKeyDown={e => dayKeys(e, { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }, onPick, box)}>
    {WEEK.map(d => <span key={d} className="soft" aria-hidden="true">{d}</span>)}
    {monthDays(m).map(d => { const items = all(plans, d).sort((a, b) => !!b.event - !!a.event || (a.start ?? 0) - (b.start ?? 0)), n = items.length; return <button key={d} type="button" className="cell" data-day={d} data-now={d === today || undefined} data-gone={d < today || undefined} aria-pressed={d === sel} tabIndex={d === sel ? 0 : -1} onClick={() => onPick(d)} style={d.endsWith('-01') ? { gridColumnStart: Days.weekday(d) + 1 } : undefined}
      aria-label={`${fmt(d, DAY)}: ${n ? items.map(b => b.task.name + (isTimed(b) ? ' at ' + hm(b.start) : '')).join(', ') : 'nothing scheduled'}`}>
      <b>{+d.slice(8)}</b>{items.slice(0, n > 3 ? 2 : 3).map(b => <span key={b.id} className="mini" data-cat={catOf(b.task)} data-over={ended(logs, d, today, b) || undefined}>{isTimed(b) && <i>{hm(b.start)}</i>}{b.task.name}</span>)}{n > 3 && <span className="more-n">+{n - 2} more</span>}</button>; })}
  </div>;
}
export const weekName = mon => { const e = Days.add(mon, 6), s = { day: 'numeric', month: 'short' }; return `${fmt(mon, mon.slice(0, 7) === e.slice(0, 7) ? { day: 'numeric' } : s)} – ${fmt(e, s)}`; };
