/* Time blocking: the Schedule time window, the day's timeline, and reminders. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Dialog } from '@astryxdesign/core/Dialog';
import { useToast } from '@astryxdesign/core/Toast';
import Days from './days.js';
import { Cat } from './parts.jsx';
import { dropEvent, saveEvent } from './events.js';
import { catOf } from './stats.js';
import { failure } from './useGoals.js';
import { DAWN, END, LENGTHS, STEP, blockOf, clashes, clearBlock, dayBlocks, dur, findSlot, gaps, hm, lanes, mins, isDone, nowMin, setBlock, startFor, usual } from './blocks.js';
import { spent } from './time.js';
import { fmt } from './format.js';
import { device, soon } from './nudge.js';
import { LeadSelect, asLead, toLead } from './Reminders.jsx';

export const span = b => `${hm(b.start)}–${hm(b.end)}`;
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const DAY = { weekday: 'long', day: 'numeric', month: 'long' };
const canNotify = () => typeof Notification !== 'undefined';
export const askToNotify = () => { if (canNotify() && Notification.permission === 'default') try { Notification.requestPermission()?.catch?.(() => {}); } catch { /* in-page reminders still work */ } };

/* ask: { date, id?, start?, move? }. With "move", the task is unfinished and gets a new time today or tomorrow. */
export function ScheduleDialog({ ask, onClose, ...rest }) {
  return <Dialog isOpen={!!ask} onOpenChange={o => !o && onClose()} width={520} padding={0} aria-labelledby="schedule-title">{ask && <Form key={JSON.stringify(ask)} ask={ask} onClose={onClose} {...rest} />}</Dialog>;
}
function Form({ ask, data, today, onClose, onNew }) {
  const { plans, logs, merge } = data, undone = (d, t) => d !== today || !Days.rec(logs, d, t.id).done;
  const name = ask.id && Days.tasksOn(plans, ask.date).find(t => t.id === ask.id)?.name;
  // A new month has its own copy of each task, so follow the name across.
  const twin = d => Days.tasksOn(plans, d).find(t => (t.id === ask.id || same(t.name, name || '')) && undone(d, t));
  const choices = ask.move ? [today, Days.add(today, 1)].filter(twin) : [ask.date];
  const free = (d, t, n) => findSlot(dayBlocks(plans, d).filter(b => b.id !== t?.id), n, startFor(d, today));
  const begin = d => {
    const list = Days.tasksOn(plans, d), t = ask.move ? twin(d) : ask.id ? list.find(x => x.id === ask.id) : list.find(x => !blockOf(plans, d, x.id) && undone(d, x)) || list[0], b = t && blockOf(plans, d, t.id);
    if (b && !ask.move && ask.start === undefined) return { d, id: t.id, start: hm(b.start), end: hm(b.end), remind: asLead(b.remind) };
    const n = b ? b.end - b.start : t ? usual(t) : 60, s = ask.start ?? free(d, t, n) ?? Math.min(startFor(d, today), END - n);
    return { d, id: t?.id, start: hm(s), end: hm(Math.min(END, s + n)), remind: asLead(b?.remind) };
  };
  const [f, setF] = useState(() => begin(choices.find(d => !ask.move || free(d, twin(d), usual(twin(d))) !== null) || choices[0] || ask.date));
  const [repeat, setRepeat] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState(''), lock = useRef(false);
  const tasks = Days.tasksOn(plans, f.d), task = tasks.find(t => t.id === f.id), old = task && blockOf(plans, f.d, f.id);
  const start = f.start ? mins(f.start) : NaN, end = f.end ? mins(f.end) || END : NaN, long = end - start, ok = long > 0; // an end of 00:00 means midnight
  const hit = ok ? clashes(dayBlocks(plans, f.d), start, end, f.id) : [], slot = hit.length ? free(f.d, task, long) : null;
  const put = x => { setNote(''); setF(o => ({ ...o, ...x })); };
  const moveStart = v => put(v && ok ? { start: v, end: hm(Math.min(END, mins(v) + long)) } : { start: v });
  const length = n => { if (!f.start) return; const s = Math.min(start, END - n); put({ start: hm(s), end: hm(s + n) }); };
  const change = async (x, m = f.d.slice(0, 7)) => {
    if (lock.current) return; lock.current = true; setBusy(true); setNote('');
    try { await merge('plan-' + m, x); onClose(f.d); } catch (e) { setNote(failure(e)); setBusy(false); } finally { lock.current = false; }
  };
  const submit = e => {
    e.preventDefault(); if (!ok || !task) return setNote('Choose an end time that is after the start time.');
    if (toLead(f.remind) > 0 || f.remind === '0') askToNotify();
    if (old?.plan && !repeat) { const [m, x] = saveEvent(old.plan, { ...old.plan, start, end, remind: toLead(f.remind) }, false); return change(x, m); } // the time comes from a plan
    change(setBlock(plans, f.d, f.id, { start, end, remind: toLead(f.remind) }, repeat));
  };
  return (
    <form className="schedule" onSubmit={submit}>
      <h2 id="schedule-title">{ask.move ? 'Find another time' : old ? 'Change time' : 'Schedule time'}</h2>
      {ask.id ? <p className="sched-task"><strong>{task?.name || name}</strong>{task && <Cat task={task} />}</p>
        : <label>Task<select className="input pick" value={f.id} onChange={e => { if (e.target.value === 'new') return onNew({ date: f.d, start: ok ? start : ask.start, fresh: true }); const t = tasks.find(x => x.id === e.target.value); put({ id: t.id, end: hm(Math.min(END, (start || 0) + usual(t))) }); }}>{tasks.map(t => <option key={t.id} value={t.id}>{t.name}{blockOf(plans, f.d, t.id) ? ` (now ${span(blockOf(plans, f.d, t.id))})` : ''}</option>)}<option value="new">Something else…</option></select></label>}
      {ask.move && choices.length > 1 ? <label>Day<select className="input pick" value={f.d} onChange={e => { setNote(''); setF(begin(e.target.value)); }}>{choices.map(d => <option key={d} value={d}>{d === today ? 'Today' : 'Tomorrow'}, {fmt(d, DAY)}</option>)}</select></label> : <p className="soft">{fmt(f.d, DAY)}</p>}
      <div className="pair"><label>Start<input className="input" type="time" required value={f.start} onChange={e => moveStart(e.target.value)} /></label><label>End<input className="input" type="time" required value={f.end === '24:00' ? '00:00' : f.end} onChange={e => put({ end: e.target.value })} /></label></div>
      <div className="row" role="group" aria-label="Duration">{LENGTHS.map(n => <button key={n} type="button" className="chip" aria-pressed={long === n} onClick={() => length(n)}>{dur(n)}</button>)}<span className="soft total" role="status">{ok ? `${dur(long)} in total` : 'The end must be after the start.'}</span></div>
      <div className="pair">
        <label>Repeat<select className="input pick" value={repeat} onChange={e => setRepeat(e.target.value)}><option value="">Just this day</option><option value="all">Every day this month</option><option value="week">Weekdays this month</option></select></label>
        <LeadSelect value={f.remind} settings={data.settings} onPick={v => put({ remind: v })} />
      </div>
      {repeat && <p className="soft">From this day to the end of {fmt(f.d, { month: 'long' })}. Earlier days stay the same.</p>}
      {f.remind !== 'off' && !device.on && <p className="soft">To get this when the site is closed, turn on reminders in Settings.</p>}
      <div className="clash" role="alert">{hit.length > 0 && <><p>This overlaps with {hit.map(b => `${b.task.name} (${span(b)})`).join(' and ')}.</p>{slot !== null ? <button type="button" className="chip" onClick={() => put({ start: hm(slot), end: hm(slot + long) })}>Use {hm(slot)}–{hm(slot + long)} instead</button> : <p>There is no other gap that long left on this day.</p>}</>}{note && <p>{note}</p>}</div>
      <div className="row end">
        {old && !ask.move && <div className="undo"><button type="button" className="text-link" disabled={busy} onClick={() => { if (!old.plan) return change(clearBlock(plans, f.d, f.id)); const [m, x] = dropEvent(old.plan); change(x, m); }}>{old.repeat ? 'Clear this day' : 'Clear time'}</button>{old.repeat && <button type="button" className="text-link" disabled={busy} onClick={() => change(clearBlock(plans, f.d, f.id, true))}>Clear from here on</button>}</div>}
        <Button type="button" label="Cancel" onClick={() => onClose()} /><Button type="submit" variant="primary" isLoading={busy} label={hit.length ? 'Schedule anyway' : old ? 'Save time' : 'Schedule task'} />
      </div>
    </form>
  );
}

const HOUR = 80, y = m => m * HOUR / 60;
export const blockState = (logs, d, today, b) => {
  const now = nowMin(), st = b.event ? isDone(logs, d, b) ? 'Completed' : d < today ? 'Not done' : d > today ? 'Planned' : 'Pending' : d > today ? b.rest ? Days.off(b.rest) : 'Planned' : Days.status(Days.rec(logs, d, b.id), d, b.rest);
  return d === today && st === 'Pending' ? now >= b.end ? 'Time passed' : now >= b.start ? 'Now' : 'Planned' : st;
};
export function Timeline({ data, date, today, draft = [], onAsk }) {
  const { plans, logs, merge } = data, toast = useToast(), [early, setEarly] = useState(false), [drag, setDrag] = useState(null), grab = useRef(null), dragged = useRef(false);
  const real = spent(logs, date), wide = real.length ? 78 : 100, saved = dayBlocks(plans, date), now = date === today ? nowMin() : null, past = date < today;
  const list = lanes([...saved.map(b => drag?.id === b.id ? { ...b, start: drag.start, end: drag.start + b.end - b.start } : b), ...draft.map(b => ({ ...b, draft: true }))].sort((a, b) => a.start - b.start || a.end - b.end));
  const first = early ? 0 : Math.floor(Math.min(DAWN, now ?? DAWN, ...list.map(b => b.start), ...real.map(e => e.start)) / 60) * 60, top = m => y(m - first);
  const open = past ? [] : gaps(list, now === null ? first : Math.max(first, now)).filter(g => g.end - g.start >= STEP);
  const pickGap = (e, g) => { let s = g.start; if (e.detail) { const at = g.start + (e.clientY - e.currentTarget.getBoundingClientRect().top) / HOUR * 60; s = Math.max(g.start, Math.floor(at / 30) * 30); } onAsk({ date, start: Math.min(END - STEP, Math.ceil(s / 5) * 5) }); };
  // Dragging is for a mouse or pen. On a touch screen a drag scrolls the page, and a tap opens the window.
  const down = (e, b) => { dragged.current = false; if (e.pointerType === 'touch' || e.button || drag) return; grab.current = { b, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); };
  const place = e => { const { b, y: from } = grab.current, d = Math.round((e.clientY - from) / HOUR * 60 / STEP) * STEP; return Math.max(0, Math.min(END - (b.end - b.start), b.start + d)); };
  const move = e => { if (!grab.current || (!dragged.current && Math.abs(e.clientY - grab.current.y) < 6)) return; dragged.current = true; setDrag({ id: grab.current.b.id, start: place(e) }); };
  const drop = async e => {
    const g = grab.current; if (!g) return; const start = place(e); grab.current = null; if (!dragged.current) return;
    if (start === g.b.start) return setDrag(null);
    const end = start + g.b.end - g.b.start, hit = clashes(saved, start, end, g.b.id);
    try { const [m, x] = g.b.event || g.b.plan ? saveEvent(g.b.plan || g.b, { ...(g.b.plan || g.b), start, end }, false) : [date.slice(0, 7), setBlock(plans, date, g.b.id, { start, end, remind: g.b.remind })]; await merge('plan-' + m, x); toast({ body: `${g.b.task.name} moved to ${hm(start)}–${hm(end)}${hit.length ? `. It overlaps with ${hit[0].task.name}` : ''}.` }); }
    catch (x) { toast({ type: 'error', body: failure(x) }); } finally { setDrag(null); }
  };
  return (
    <div className="timeline">
      {first > 0 && <button type="button" className="text-link" onClick={() => setEarly(true)}>Show earlier hours</button>}
      <div className="hours" style={{ height: y(END - first) }}>
        {Array.from({ length: (END - first) / 60 + 1 }, (_, i) => first + i * 60).map(m => <span key={m} className="hour" style={{ top: top(m) }} aria-hidden="true">{hm(m)}</span>)}
        <div className="track">
          {now !== null && <div className="gone" style={{ height: top(now) }} aria-hidden="true" />}
          {open.map(g => <button key={g.start} type="button" className="gap" style={{ top: top(g.start), height: y(g.end - g.start) }} aria-label={`Free ${hm(g.start)} to ${hm(g.end)}, ${dur(g.end - g.start)}. Schedule a task here.`} onClick={e => pickGap(e, g)}>{g.end - g.start >= 30 && <span>Free, {dur(g.end - g.start)}</span>}</button>)}
          {list.map(b => {
            const st = b.draft ? 'Suggested' : blockState(logs, date, today, b), Tag = past || b.draft ? 'div' : 'button';
            return <Tag key={b.id + (b.draft ? '-s' : '')} type={Tag === 'button' ? 'button' : undefined} className="block" data-cat={catOf(b.task)} data-st={st} data-short={b.end - b.start < 45 || undefined} data-drag={drag?.id === b.id || undefined}
              style={{ top: top(b.start), height: y(b.end - b.start), left: `${b.lane / b.of * wide}%`, width: `${wide / b.of}%` }}
              {...(Tag === 'button' && { onPointerDown: e => down(e, b), onPointerMove: move, onPointerUp: drop, onPointerCancel: () => { grab.current = null; setDrag(null); }, onClick: () => { if (!dragged.current) onAsk({ date, ...(b.event ? { event: b.id } : b.plan ? { event: b.plan.id } : { id: b.id }) }); dragged.current = false; }, 'aria-label': `${b.task.name}, ${hm(b.start)} to ${hm(b.end)}, ${st}. Change time.` })}>
              <strong>{b.task.name}</strong><span>{span(b)}</span><span className="block-st">{st}</span></Tag>;
          })}
          {real.map(e => <div key={e.id} className="real" data-cat={catOf(e)} style={{ top: top(e.start), height: Math.max(20, y(e.end - e.start)) }} title={`${e.name}: ${dur(e.min)} from ${hm(e.start)}`}><span className="sr">Actual: </span>{e.name}<span className="sr">, {dur(e.min)} from {hm(e.start)}</span></div>)}
          {now !== null && <div className="now" style={{ top: top(now) }} aria-hidden="true"><span>{hm(now)}</span></div>}
        </div>
      </div>
    </div>
  );
}

/* Checks for due reminders every 15 seconds, even in a background tab. */
export function useReminders(latest) {
  const toast = useToast(), said = useRef(new Set());
  useEffect(() => {
    const look = () => {
      const { plans, logs, settings, ready } = latest.current, d = Days.today(); if (!ready) return;
      for (const m of soon({ plans, logs, settings }, d)) {
        const k = m.key; if (said.current.has(k)) continue; said.current.add(k);
        const body = `${m.title}. ${m.body}.`; toast({ body: `Coming up: ${body}` });
        if (!device.on && canNotify() && Notification.permission === 'granted') try { new Notification('Murasaki Kiroku', { body, tag: k }); } catch { /* some phones only allow the message on the page */ }
      }
    };
    const i = setInterval(look, 15000), t = setTimeout(look, 1500); return () => { clearInterval(i); clearTimeout(t); };
  }, []);
}
