/* The parts of Goals that look past today: big goals as trees of steps, and the backlog beside a week to plan it into. */
import { useEffect, useRef, useState } from 'react';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Button } from '@astryxdesign/core/Button';
import { useToast } from '@astryxdesign/core/Toast';
import ActButton from './ActButton.jsx';
import Days from './days.js';
import { Card, Cat, Empty, Loading, Meter, WeekGoals } from './parts.jsx';
import { CATS, catOf, monday, span as run } from './stats.js';
import { failure } from './useGoals.js';
import { dayBlocks, dur, hm } from './blocks.js';
import { eventsOn, isTimed, tickEvent } from './events.js';
import { backlog, daysLeft, goals, nextSteps, place } from './someday.js';
import { PlanDialog } from './Planner.jsx';
import { fmt, plural } from './format.js';
import { PRAISE, PUSH, pick } from './words.js';

const newId = k => k + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const short = d => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' });
const CatPick = ({ label, value, onChange }) => <select className="input pick" aria-label={label} value={value} onChange={e => onChange(e.target.value)}>{CATS.map(c => <option key={c}>{c}</option>)}</select>;
const Tick = ({ on, label, ...rest }) => <button type="button" className="check small" role="checkbox" aria-checked={!!on} aria-label={label} {...rest}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7" /></svg></button>;

// One save at a time, with a message if it fails.
function useSave(merge) {
  const toast = useToast(), lock = useRef(false);
  return async (id, x) => { if (lock.current) return; lock.current = true; try { await merge(id, x); return true; } catch (e) { toast({ type: 'error', body: failure(e) }); return false; } finally { lock.current = false; } };
}
function Remove({ name, action }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
  return <button type="button" className="text-link" aria-label={armed ? `Confirm removing ${name}` : `Remove ${name}`} onClick={() => armed ? action() : setArmed(true)}>{armed ? 'Confirm' : 'Remove'}</button>;
}
// Text you can edit where it stands. Enter or leaving the box saves it.
function Name({ value, label, onSave, max = 100 }) {
  const [v, setV] = useState(value); useEffect(() => setV(value), [value]);
  const save = () => { const n = v.replace(/\s+/g, ' ').trim(); if (!n) return setV(value); if (n !== value) onSave(n); };
  return <span className="name" data-v={v + ' '}><textarea rows={1} maxLength={max} aria-label={label} value={v} onChange={e => setV(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }} /></span>;
}
function AddLine({ label, placeholder, button, onAdd, autoFocus, max = 100 }) {
  const [v, setV] = useState(''), box = useRef(null);
  const go = async () => { const n = v.trim(); if (!n) { box.current?.focus(); return; } const ok = await onAdd(n); if (ok) { setV(''); box.current?.focus(); } return ok; };
  return <form className="inline" onSubmit={e => e.preventDefault()}><input ref={box} className="input" aria-label={label} placeholder={placeholder} autoComplete="off" autoFocus={autoFocus} maxLength={max} value={v} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); go(); } }} /><ActButton label={button} ok="Added" action={go} /></form>;
}

/* Catches a thought in one line. It waits in the backlog until you give it a day. */
export function QuickAdd({ merge, ready, cat = 'Personal' }) {
  const save = useSave(merge);
  return <AddLine label="Add to backlog" placeholder="Fix the bike" button="Add" onAdd={name => ready ? save('settings', { later: { [newId('b')]: { name, cat, at: Date.now() } } }) : undefined} />;
}

/* Big goals */
function Step({ s, goal, today, save, onPlan, sub }) {
  const [adding, setAdding] = useState(false), kids = s.kids || [];
  const put = (id, x) => save('settings', { aims: { [goal.id]: { steps: { [id]: x } } } });
  const once = s.plan && !s.plan.repeat;
  const tick = () => { if (!once) return put(s.id, { done: s.done ? null : Date.now() }); const [m, x] = tickEvent(s.plan, Date.now()); return save('plan-' + m, x); };
  return (
    <li data-done={!!s.done || undefined}>
      <div className="step">
        {kids.length ? <span className="knot" data-on={s.done || undefined} role="img" aria-label={s.done ? 'Milestone reached' : 'Milestone'} /> : <Tick on={s.done} label={`${s.name}, done`} onClick={tick} />}
        <Name value={s.name} label={`Name of ${s.name}`} onSave={name => put(s.id, { name })} />
        <span className="step-act">
          {kids.length > 0 && <span className="soft">{kids.filter(k => k.done).length} of {kids.length}</span>}
          {!kids.length && !s.done && (s.placed ? <a className="when" href={`#/calendar/${s.plan.date < today ? today : s.plan.date}/day`}>{s.plan.repeat ? 'Repeats' : short(s.plan.date)}</a> : <button type="button" className="text-link" aria-label={`Schedule ${s.name}`} onClick={() => onPlan(s, goal)}>{s.missed ? `Missed ${fmt(s.plan.date, { day: 'numeric', month: 'short' })}. Reschedule` : 'Schedule'}</button>)}
          {!sub && !adding && <button type="button" className="text-link" aria-label={`Add a step to ${s.name}`} onClick={() => setAdding(true)}>Add step</button>}
          <Remove name={s.name} action={() => put(s.id, { gone: true })} />
        </span>
      </div>
      {(kids.length > 0 || adding) && <ul>{kids.map(k => <Step key={k.id} s={k} goal={goal} today={today} save={save} onPlan={onPlan} sub />)}
        {adding && <li className="new"><AddLine autoFocus label={`New step for ${s.name}`} placeholder="Something you could do in one sitting" button="Add" onAdd={name => put(newId('s'), { name, up: s.id, at: Date.now() })} /><button type="button" className="text-link" onClick={() => setAdding(false)}>Close</button></li>}</ul>}
    </li>
  );
}
function Goal({ g, today, save, onPlan }) {
  const put = x => save('settings', { aims: { [g.id]: x } }), left = g.by ? daysLeft(g.by, today) : null, all = g.total > 0 && g.done === g.total;
  return (
    <section className="card c12 aim" data-cat={catOf(g)} aria-label={g.name}>
      <div className="aim-top"><h2><Name value={g.name} label="Goal" onSave={name => put({ name })} /></h2><Remove name={g.name} action={() => put({ gone: true })} /></div>
      <div className="aim-facts"><CatPick label={`Category of ${g.name}`} value={catOf(g)} onChange={cat => put({ cat })} />
        <label className="by">Finish by<input className="input" type="date" defaultValue={g.by || ''} key={g.by || ''} onBlur={e => { const v = e.target.value || null; if (v !== (g.by || null) && (!v || /^20/.test(v))) put({ by: v }); }} /></label>
        {!all && left !== null && <span className="soft">{left > 0 ? `${plural(left, 'day')} left` : left === 0 ? 'Due today' : `${plural(-left, 'day')} past your date`}</span>}</div>
      {g.total > 0 && <div className="aim-bar"><Meter value={g.pct} label={`${g.pct}% complete`} /><p className="soft">{all ? 'Every step is done.' : `${g.done} of ${plural(g.total, 'step')} done`}</p></div>}
      {g.tree.length > 0 && <ul className="tree">{g.tree.map(s => <Step key={s.id} s={s} goal={g} today={today} save={save} onPlan={onPlan} />)}</ul>}
      <AddLine label={`New milestone for ${g.name}`} placeholder={g.total ? 'What comes after that?' : 'What is the first thing to learn or finish?'} button="Add milestone" onAdd={name => put({ steps: { [newId('s')]: { name, at: Date.now() } } })} />
    </section>
  );
}
const askFor = (x, cat, date) => x.missed ? { date: x.plan.date, event: x.plan.id } : { date, name: x.name, cat, src: x.id };

export function BigGoals({ data, today }) {
  const { settings, plans, merge, ready } = data, save = useSave(merge), list = goals(settings, plans, today), [ask, setAsk] = useState(null), [name, setName] = useState(''), [cat, setCat] = useState('Study'), [by, setBy] = useState(''), [note, setNote] = useState('');
  const add = async () => {
    const n = name.trim(); if (!n) return setNote('Type a goal first.'); if (!ready) return;
    setNote(''); const ok = await save('settings', { aims: { [newId('g')]: { name: n, cat, by: by || null, at: Date.now() } } }); if (ok) { setName(''); setBy(''); } return ok;
  };
  return <>
    {!ready ? <Card><Loading /></Card> : list.length ? [...list].sort((a, b) => (a.pct === 100) - (b.pct === 100)).map(g => <Goal key={g.id} g={g} today={today} save={save} onPlan={(s, goal) => setAsk(askFor(s, catOf(goal), today))} />)
      : <Card><Empty title="What do you want to become?">Name something that takes months, then break it into steps small enough to schedule.</Empty></Card>}
    <Card title="New goal"><form className="aim-new" onSubmit={e => e.preventDefault()}>
      <input className="input" aria-label="New goal" placeholder="Become proficient in JavaScript" autoComplete="off" maxLength={100} value={name} onChange={e => { setName(e.target.value); setNote(''); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
      <CatPick label="Category" value={cat} onChange={setCat} /><label className="by">Finish by<input className="input" type="date" min={today} value={by} onChange={e => setBy(e.target.value)} /></label>
      <ActButton variant="primary" label="Add goal" ok="Added" action={add} /></form><p role="alert" className="note">{note}</p></Card>
    <PlanDialog ask={ask} data={data} today={today} onClose={() => setAsk(null)} />
  </>;
}

/* The backlog and the week, side by side */
function Waiting({ x, days, today, busy, onPlace, onAsk, onTick, onRemove }) {
  const [open, setOpen] = useState(false);
  return (
    <li data-done={!!x.done || undefined} draggable={!x.done} onDragStart={e => { e.dataTransfer.setData('text/plain', x.id); e.dataTransfer.effectAllowed = 'move'; }}>
      <Tick on={x.done} label={`${x.name}, done`} onClick={onTick} />
      <span><strong>{x.name}</strong><span className="meta"><Cat task={x} />{x.goal && <span>{x.goal}</span>}{x.missed && <span>Missed {short(x.plan.date)}</span>}</span></span>
      {!x.done && <span className="line-act"><button type="button" className="text-link" aria-expanded={open} aria-label={`Choose a day for ${x.name}`} onClick={() => setOpen(!open)}>Plan</button>{onRemove && <Remove name={x.name} action={onRemove} />}</span>}
      {open && !x.done && <div className="row day-pick">{days.filter(d => d >= today).map(d => <button key={d} type="button" className="chip" disabled={busy} aria-label={`Plan ${x.name} for ${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}`} onClick={() => onPlace(x, d)}>{d === today ? 'Today' : fmt(d, { weekday: 'short' })}</button>)}<button type="button" className="chip" onClick={() => onAsk(x)}>Pick a date and time</button></div>}
    </li>
  );
}
export function PlanWeek({ data, today }) {
  const { settings, plans, journal, merge, ready } = data, here = monday(today), [mon, setMon] = useState(here), [ask, setAsk] = useState(null), [over, setOver] = useState(''), [busy, setBusy] = useState(false), [said, setSaid] = useState('');
  const save = useSave(merge), toast = useToast(), days = run(mon, 7), later = backlog(settings, plans, today), next = nextSteps(goals(settings, plans, today)), pool = [...later, ...next];
  const put = async (x, d) => { setBusy(true); const [m, c] = place(x, d, newId('e'), Date.now()), ok = await save('plan-' + m, c); setBusy(false); if (ok) setSaid(`${x.name} is planned for ${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}.`); };
  const tick = async (x, change) => { const [id, c] = x.missed ? (([m, e]) => ['plan-' + m, e])(tickEvent(x.plan, Date.now())) : change; if (await save(id, c) && !x.done) toast({ body: `${pick(PRAISE)} ${pick(PUSH)}` }); };
  const drop = (e, d) => { e.preventDefault(); setOver(''); const x = pool.find(p => p.id === e.dataTransfer.getData('text/plain')); if (x && !busy) put(x, d); };
  const item = (x, change, remove) => <Waiting key={x.id} x={x} days={days} today={today} busy={busy} onPlace={put} onAsk={() => setAsk(askFor(x, catOf(x), days.includes(today) ? today : mon))} onTick={() => tick(x, change)} onRemove={remove} />;
  return <>
    <div className="c5 stack">
      <Card title="Backlog" side={later.length > 0 && <p className="soft">{plural(later.filter(x => !x.done).length, 'item')} waiting</p>}>
        <QuickAdd merge={merge} ready={ready} />
        {!ready ? <Loading rows={2} /> : later.length ? <ul className="plans pool">{later.map(x => item(x, ['settings', { later: { [x.id]: { done: x.done ? null : Date.now() } } }], () => save('settings', { later: { [x.id]: { gone: true } } })))}</ul> : <p className="soft">Things you want to do, but not today, wait here.</p>}
      </Card>
      {next.length > 0 && <Card title="Next steps" side={<a className="text-link" href="#/goals/big">Big goals</a>}><ul className="plans pool">{next.map(x => { const g = Object.keys(settings.aims).find(k => settings.aims[k].steps?.[x.id]); return item(x, ['settings', { aims: { [g]: { steps: { [x.id]: { done: Date.now() } } } } }]); })}</ul></Card>}
      <Card title={mon === here ? 'Goals for this week' : 'Goals for next week'}><WeekGoals key={mon} journal={journal} merge={merge} mon={mon} ready={ready} /></Card>
    </div>
    <Card w={7} title={`${fmt(mon, { day: 'numeric', month: 'long' })} to ${fmt(days[6], { day: 'numeric', month: 'long' })}`} side={<SegmentedControl label="Week to plan" value={mon} onChange={setMon}><SegmentedControlItem value={here} label="This week" /><SegmentedControlItem value={Days.add(here, 7)} label="Next week" /></SegmentedControl>}>
      <p className="soft drag-hint">Drag something onto a day, or press Plan beside it.</p><p className="sr" role="status">{said}</p>
      <ul className="agenda plan-week">{days.map(d => { const items = eventsOn(plans, d), n = Days.tasksOn(plans, d).length, time = dayBlocks(plans, d).reduce((a, b) => a + b.end - b.start, 0), can = d >= today; return (
        <li key={d} data-now={d === today || undefined} data-gone={!can || undefined} data-over={over === d || undefined} onDragOver={can ? e => { e.preventDefault(); if (over !== d) setOver(d); } : undefined} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(''); }} onDrop={can ? e => drop(e, d) : undefined}>
          <a className="week-day" href={`#/calendar/${d}/day`} data-now={d === today || undefined} aria-label={`Open ${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}`}><span>{fmt(d, { weekday: 'short' })}</span><strong>{+d.slice(8)}</strong></a>
          <div>{items.map(e => <button key={e.id} type="button" className="mini" data-cat={catOf(e)} data-over={!!e.doneAt || undefined} disabled={!can} aria-label={`Change ${e.name}`} onClick={() => setAsk({ date: d, event: e.id })}><strong>{e.name}</strong><span>{isTimed(e) ? `${hm(e.start)}–${hm(e.end)}` : 'Any time'}</span></button>)}
            <p className="soft">{[n && plural(n, 'daily task'), time && `${dur(time)} scheduled`].filter(Boolean).join(', ') || (items.length ? '' : 'Free')}</p></div>
        </li>); })}</ul>
    </Card>
    <PlanDialog ask={ask} data={data} today={today} onClose={() => setAsk(null)} />
  </>;
}
