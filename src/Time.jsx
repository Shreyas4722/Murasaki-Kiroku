/* Planned beside actual: the comparison table, and the day's record of time spent. */
import { useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { useToast } from '@astryxdesign/core/Toast';
import Days from './days.js';
import { Card } from './parts.jsx';
import { CATS, catOf } from './stats.js';
import { failure } from './useGoals.js';
import { END, dayBlocks, dur, hm, isDone, mins, nowMin } from './blocks.js';
import { eventsOn } from './events.js';
import { compare, saveTime, spent } from './time.js';

export function TimeTable({ rows, what = 'Activity' }) {
  const most = Math.max(1, ...rows.flatMap(r => [r.planned, r.actual]));
  return <table className="times"><thead><tr><th scope="col">{what}</th><th className="bar" aria-hidden="true" /><th scope="col"><i className="key" />Planned</th><th scope="col"><i className="key on" />Actual</th></tr></thead>
    <tbody>{rows.map(r => <tr key={r.key} data-cat={r.cat}><th scope="row">{r.name}</th><td className="bar" aria-hidden="true"><i style={{ width: r.planned / most * 100 + '%' }} /><i className="on" style={{ width: r.actual / most * 100 + '%' }} /></td><td>{r.planned ? dur(r.planned) : '–'}</td><td><strong>{r.actual ? dur(r.actual) : '–'}</strong></td></tr>)}</tbody></table>;
}

export function DayTime({ data, date, today }) {
  const { plans, logs, merge } = data, rows = compare(plans, logs, [date], 'item'), list = spent(logs, date), toast = useToast(), lock = useRef(false), [open, setOpen] = useState(false), [note, setNote] = useState('');
  const things = [...Days.tasksOn(plans, date), ...eventsOn(plans, date)], blocks = dayBlocks(plans, date), now = date === today ? nowMin() : END;
  const begin = id => { const b = blocks.find(x => x.id === id && x.end <= now), s = b ? b.start : Math.max(0, Math.min(now, 1080) - 60); return { id, start: hm(s), end: hm(b ? b.end : Math.min(now, s + 60)) }; };
  const [f, setF] = useState(null), put = x => { setNote(''); setF(o => ({ ...o, ...x })); }, at = f && things.find(t => t.id === f.id);
  const save = async (id, e) => { if (lock.current) return; lock.current = true; const [k, x] = saveTime(date, id, e); try { await merge(k, x); return true; } catch (err) { toast({ type: 'error', body: failure(err) }); } finally { lock.current = false; } };
  const entry = (t, start, min) => save('h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), { task: t.id || null, name: t.name, cat: catOf(t), start, min, focus: false, at: Date.now() });
  const submit = async e => {
    e.preventDefault(); const t = at || { name: (f.name || '').trim(), cat: f.cat }, s = f.start ? mins(f.start) : NaN, end = f.end ? mins(f.end) || END : NaN;
    if (!t.name) return setNote('Type what you did.'); if (!(end > s)) return setNote('Choose an end time that is after the start time.'); if (end > (date === today ? nowMin() : END)) return setNote('That time hasn’t happened yet.');
    if (await entry(t, s, end - s)) setOpen(false);
  };
  const missing = blocks.filter(b => isDone(logs, date, b) && b.end <= now && !list.some(e => e.task === b.id));
  return (
    <Card title="Planned and actual" className="day-time" side={!open && <button type="button" className="text-link" onClick={() => { setF(begin(things[0]?.id || '')); setNote(''); setOpen(true); }}>Add time spent</button>}>
      {rows.length ? <TimeTable rows={rows} /> : <p className="soft">Nothing recorded yet. The focus timer saves your time here by itself.</p>}
      {missing.length > 0 && <div className="row"><p className="soft">Done as planned?</p>{missing.map(b => <button key={b.id} type="button" className="chip" aria-label={`${b.task.name} took ${dur(b.end - b.start)}, as planned`} onClick={() => entry({ ...b.task, id: b.id }, b.start, b.end - b.start)}>{b.task.name}, {dur(b.end - b.start)}</button>)}</div>}
      {open && <form className="time-add" onSubmit={submit} noValidate>
        <label>What<select className="input pick" value={f.id} onChange={e => put(begin(e.target.value))}>{things.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}<option value="">Something else</option></select></label>
        {!at && <><label>Name<input className="input" maxLength={60} autoComplete="off" placeholder="Helped with dinner" value={f.name || ''} onChange={e => put({ name: e.target.value })} /></label><label>Category<select className="input pick" value={f.cat || 'Personal'} onChange={e => put({ cat: e.target.value })}>{CATS.map(c => <option key={c}>{c}</option>)}</select></label></>}
        <label>Start<input className="input" type="time" value={f.start} onChange={e => put({ start: e.target.value })} /></label><label>End<input className="input" type="time" value={f.end === '24:00' ? '00:00' : f.end} onChange={e => put({ end: e.target.value })} /></label>
        <div className="row"><Button type="submit" variant="primary" label="Save time" /><Button type="button" label="Cancel" onClick={() => setOpen(false)} /></div><p role="alert" className="note">{note}</p></form>}
      {list.length > 0 && <ul className="lines">{list.map(e => <li key={e.id}><span><strong>{e.name}</strong><span className="meta"><span className="when">From {hm(e.start)}, {dur(e.min)}</span><span>{e.focus ? 'Focus timer' : 'Added by you'}</span></span></span><button type="button" className="text-link" aria-label={`Remove ${dur(e.min)} of ${e.name}`} onClick={() => save(e.id, { gone: true })}>Remove</button></li>)}</ul>}
    </Card>
  );
}
