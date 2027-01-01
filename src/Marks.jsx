/* Monthly challenges (a tab in Goals) and personal milestones (a tab in Achievements). */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { useToast } from '@astryxdesign/core/Toast';
import { Blossom, Card, Empty, Loading, Meter } from './parts.jsx';
import { KINDS, LIMIT, MOST, amount, bigger, called, ceiling, challenges, daysLeft, milestones, pastChallenges, picks, same, title } from './marks.js';
import { CATS } from './stats.js';
import { failure } from './useGoals.js';
import { fmt, plural } from './format.js';

const FULL = { day: 'numeric', month: 'long', year: 'numeric' }, newId = k => k + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const IDEAS = { month: [['tasks', 20, 'Fitness'], ['hours', 10, 'Study'], ['pages', 15], ['days', 20]], all: [['hours', 100, 'Study'], ['tasks', 100], ['pages', 30], ['hours', 50, 'Creative']] };

export function Remove({ name, onRemove }) {
  const [armed, setArmed] = useState(false); useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
  return <button type="button" className="text-link" aria-label={`${armed ? 'Confirm removing' : 'Remove'} ${name}`} onClick={() => armed ? onRemove() : setArmed(true)}>{armed ? 'Confirm' : 'Remove'}</button>;
}

// One sentence to fill in: how many, of what, and from where. check returns a reason it can't be added.
function NewMark({ data, today, ideas, label, check, onAdd }) {
  const [goal, setGoal] = useState(''), [kind, setKind] = useState('tasks'), [from, setFrom] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false), lock = useRef(false), box = useRef(null);
  const tasks = Object.entries(data.plans[today.slice(0, 7)]?.tasks || {}).filter(([, t]) => !t.gone && !t.to).map(([id, t]) => ({ id, name: t.name }));
  const task = tasks.find(t => t.id === from), of = !picks(kind) || !from ? null : CATS.includes(from) ? { cat: from } : task ? { id: task.id, name: task.name } : null;
  const x = { kind, goal: Number(goal), of }, real = Number.isInteger(x.goal) && x.goal > 0 && x.goal <= MOST;
  const put = f => v => { f(v); setNote(''); };
  const add = async e => {
    e.preventDefault(); if (lock.current) return; if (!real) { box.current?.focus(); return setNote(goal.trim() ? `Use a whole number from 1 to ${MOST.toLocaleString('en-GB')}.` : 'Type how many first.'); }
    const no = check(x); if (no) return setNote(no);
    lock.current = true; setBusy(true); setNote('');
    try { await onAdd({ ...x, at: Date.now() }); setGoal(''); } catch (err) { setNote(failure(err)); } finally { lock.current = false; setBusy(false); }
  };
  return <form className="mark-new" onSubmit={add} noValidate>
    <div><label>How many<input ref={box} className="input" inputMode="numeric" autoComplete="off" maxLength={6} placeholder="20" value={goal} onChange={e => put(setGoal)(e.target.value)} /></label>
      <label>Of what<select className="input pick" value={kind} onChange={e => put(setKind)(e.target.value)}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      {picks(kind) && <label>From<select className="input pick" value={of ? from : ''} onChange={e => put(setFrom)(e.target.value)}><option value="">Everything</option><optgroup label="Category">{CATS.map(c => <option key={c}>{c}</option>)}</optgroup>{tasks.length > 0 && <optgroup label="One task">{tasks.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>}</select></label>}
      <Button type="submit" variant="primary" label={label} isLoading={busy} /></div>
    <p role="alert" className="note">{note}</p>
    <p className="soft">{{ tasks: 'Counts daily tasks and scheduled plans you tick off.', hours: 'Counts focus sessions and any time you log yourself.', pages: 'Counts days with something written in your journal.', days: 'Counts days when every daily task was done.' }[kind]}</p>
    {ideas.length > 0 && <div className="row">{ideas.map(([k, n, c]) => { const t = title({ kind: k, goal: n, of: c ? { cat: c } : null }); return <button type="button" key={t} className="chip" onClick={() => { setKind(k); setGoal(String(n)); setFrom(c || ''); setNote(''); }}>{t}</button>; })}</div>}
  </form>;
}
const asMark = ([kind, goal, cat]) => ({ kind, goal, of: cat ? { cat } : null });

const where = (x, today) => { const left = daysLeft(today), more = x.need - x.n; return x.on ? `Reached on ${fmt(x.on, { day: 'numeric', month: 'long' })}.` : `${amount(x, more)} to go, ${left === 1 ? 'and today is the last day' : `${plural(left, 'day')} left`}.`; };
const Bar = ({ x }) => <Meter value={x.pct} label={`${amount(x, x.n)} of ${amount(x, x.need)}`} />;

export function Challenges({ data, stats, today }) {
  const { ready, merge } = data, m = today.slice(0, 7), toast = useToast(), list = challenges(data, stats.days, m), past = pastChallenges(data, stats.days, m);
  const check = x => list.length >= LIMIT ? `Keep it to ${LIMIT} a month. Remove one first.` : list.some(o => same(o, x)) ? 'You already have this challenge.' : ((top, n) => n >= x.goal ? `You’ve already done ${n} this month. Choose a bigger number.` : x.goal > top ? `The most you can still reach this month is ${top}.` : '')(ceiling(data, stats.days, x, today), now(x));
  const now = x => { const p = challenges({ ...data, plans: { ...data.plans, [m]: { ...data.plans[m], dares: { q: { ...x, at: 1 } } } } }, stats.days, m)[0]; return x.kind === 'hours' ? Math.floor(p.n / 60) : p.n; };
  const remove = async id => { try { await merge('plan-' + m, { dares: { [id]: { gone: true } } }); } catch (e) { toast({ type: 'error', body: failure(e) }); } };
  return <>
    <Card title={`Challenges for ${fmt(today, { month: 'long' })}`} side={list.length > 0 && <p className="soft">{list.filter(x => x.on).length} of {list.length} reached</p>}>
      {!ready ? <Loading rows={2} /> : <>
        {list.length ? <ul className="marks">{list.map(x => <li key={x.id} data-on={!!x.on || undefined}><div className="mark-top"><h3>{called(x)}</h3><strong>{amount(x, x.n)}<small> of {amount(x, x.need)}</small></strong></div><Bar x={x} /><div className="mark-foot"><p className="soft">{where(x, today)}</p><Remove name={called(x)} onRemove={() => remove(x.id)} /></div></li>)}</ul>
          : <Empty title="Set yourself one challenge.">Pick something to aim for by the end of the month. It counts by itself as you go.</Empty>}
        <NewMark data={data} today={today} label="Add challenge" check={check} ideas={list.length ? [] : IDEAS.month.filter(i => !check(asMark(i)))} onAdd={x => merge('plan-' + m, { dares: { [newId('d')]: x } })} />
        <p className="soft">Everything from the 1st counts. Challenges never affect your streak.</p></>}
    </Card>
    {past.length > 0 && <Card title="Earlier challenges"><ul className="marks small">{past.map(x => <li key={x.m + x.id} data-on={!!x.on || undefined}><div className="mark-top"><h3>{called(x)}</h3><strong>{x.on ? 'Reached' : <>{amount(x, x.n)}<small> of {amount(x, x.need)}</small></>}</strong></div><p className="soft">{fmt(x.m + '-01', { month: 'long', year: 'numeric' })}</p></li>)}</ul></Card>}
  </>;
}
// A short version for Home, shown only when there is a challenge to show.
export function ChallengeCard({ data, stats, today }) {
  const list = challenges(data, stats.days, today.slice(0, 7)); if (!list.length) return null;
  return <Card title="This month’s challenges" side={<a className="text-link" href="#/goals/challenges">All challenges</a>}><ul className="marks small">{list.map(x => <li key={x.id} data-on={!!x.on || undefined}><div className="mark-top"><h3>{called(x)}</h3><strong>{x.on ? 'Reached' : <>{amount(x, x.n)}<small> of {amount(x, x.need)}</small></>}</strong></div><Bar x={x} /></li>)}</ul></Card>;
}

function Note({ x, onSave }) {
  const [v, setV] = useState(x.note || ''), [say, setSay] = useState(''), id = 'note-' + x.id; useEffect(() => setV(x.note || ''), [x.note]);
  const save = async () => { const n = v.trim(); if (n === (x.note || '')) return; setSay('Saving…'); try { await onSave(n || null); setSay('Saved'); } catch (e) { setSay(failure(e)); } };
  return <div className="mark-note"><label htmlFor={id}>What do you want to remember about it?</label><textarea id={id} className="input" rows={2} maxLength={240} placeholder="The evenings were the hardest part" value={v} onChange={e => { setV(e.target.value); setSay(''); }} onBlur={save} /><p className="soft" role="status">{say}</p></div>;
}
export function Milestones({ data, stats, today }) {
  const { ready, merge } = data, toast = useToast(), all = milestones(data, stats.days), going = all.filter(x => !x.on).sort((a, b) => b.pct - a.pct), got = all.filter(x => x.on).sort((a, b) => a.on < b.on ? 1 : -1);
  const save = x => merge('settings', { marks: x }), guard = async f => { try { await f(); } catch (e) { toast({ type: 'error', body: failure(e) }); } }, busy = useRef(false);
  const more = async x => { if (busy.current) return; busy.current = true; await guard(() => save({ [newId('k')]: { ...x, at: Date.now() } })); busy.current = false; };
  const check = x => all.some(o => same(o, x)) ? 'You already have this milestone.' : '';
  return <>
    <Card title="On the way" side={going.length > 0 && <p className="soft">{plural(going.length, 'milestone')}</p>}>
      {!ready ? <Loading rows={2} /> : <>
        {going.length ? <ul className="marks">{going.map(x => <li key={x.id}><div className="mark-top"><h3>{called(x)}</h3><strong>{amount(x, x.n)}<small> of {amount(x, x.need)}</small></strong></div><Bar x={x} /><div className="mark-foot"><p className="soft">{amount(x, x.need - x.n)} to go.</p><Remove name={called(x)} onRemove={() => guard(() => save({ [x.id]: { gone: true } }))} /></div></li>)}</ul>
          : <Empty title={got.length ? 'What comes next?' : 'Choose something big to grow towards.'}>A milestone has no deadline. It counts everything you have ever recorded here.</Empty>}
        <NewMark data={data} today={today} label="Add milestone" check={check} ideas={all.length ? [] : IDEAS.all} onAdd={x => save({ [newId('k')]: x })} /></>}
    </Card>
    {got.length > 0 && <Card title="Reached"><ol className="path">{got.map(x => { const next = bigger(x, all); return <li key={x.id}><Blossom /><div><p className="soft">{fmt(x.on, FULL)}</p><h3>{called(x)}</h3><Note x={x} onSave={note => save({ [x.id]: { note } })} /><div className="mark-foot">{next ? <button type="button" className="chip" onClick={() => more(next)}>Next: {title(next)}</button> : <span />}<Remove name={called(x)} onRemove={() => guard(() => save({ [x.id]: { gone: true } }))} /></div></div></li>; })}</ol></Card>}
  </>;
}

// Says so, once, when a challenge or milestone is reached while the site is open.
export function useReached(data, stats, today) {
  const toast = useToast(), seen = useRef(null), { plans, logs, journal, settings, ready } = data, state = Object.values(stats.days).filter(d => d.state === 'complete').length;
  const list = useMemo(() => ready ? [...challenges(data, stats.days, today.slice(0, 7)).map(x => ['Challenge reached', x]), ...milestones(data, stats.days).map(x => ['Milestone reached', x])] : null, [plans, logs, journal, settings, ready, today, state]);
  useEffect(() => {
    if (!list) return; const old = seen.current, next = new Map(old || []);
    for (const [what, x] of list) { const was = next.get(x.id); if (x.on && was === 'going') toast({ body: `${what}: ${called(x)}.` }); next.set(x.id, x.on || was === 'told' ? 'told' : 'going'); }
    seen.current = next;
  }, [list]);
}
