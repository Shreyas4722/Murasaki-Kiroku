import { useEffect, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { useToast } from '@astryxdesign/core/Toast';
import ActButton from './ActButton.jsx';
import Days from './days.js';
import { Card, Empty, Loading, Page, Tabs as Links } from './parts.jsx';
import { BigGoals, PlanWeek } from './Someday.jsx';
import { Challenges } from './Marks.jsx';
import { CATS, catOf, levelOf } from './stats.js';
import { failure } from './useGoals.js';
import { lastRepeat } from './blocks.js';
import { END, WEEK, oftenOf, onlyOn, repeatFrom } from './today.js';
import { fmt, plural } from './format.js';
import { IDEAS } from './words.js';

const planned = (plans, m) => Object.entries(plans[m]?.tasks || {}).filter(([, t]) => !t.gone && (!t.to || (t.once && t.to > Days.today()))).map(([id, t]) => ({ id, ...t })).sort((a, b) => a.at - b.at);
const newId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const Pick = ({ label, value, onChange, options }) => <select className="input pick" aria-label={label} value={value} onChange={e => onChange(e.target.value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
const LEVEL = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], CAT = CATS.map(c => [c, c]);

const OFTEN = [['all', 'Every day'], ['week', 'Weekdays'], ['end', 'Weekends'], ['some', 'Chosen days'], ['once', 'Just today']], SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const daysFor = { all: null, week: WEEK, end: END };
const WeekDays = ({ days, onPick }) => <div className="row weekdays" role="group" aria-label="Repeat on">{SHORT.map((d, i) => <button key={d} type="button" className="chip" aria-label={LONG[i]} aria-pressed={days.includes(i)} onClick={() => onPick(days.includes(i) ? days.filter(x => x !== i) : [...days, i].sort())}>{d}</button>)}</div>;

function Row({ task, taken, from, later, onChange, onRemove }) {
  const often = oftenOf(task, from), [some, setSome] = useState(false), days = Days.repeats(task, from) || [0, 1, 2, 3, 4, 5, 6];
  const repeat = v => { setSome(v === 'some'); if (v !== 'some') onChange(v === 'once' ? onlyOn(from) : repeatFrom(from, daysFor[v])); };
  const [name, setName] = useState(task.name), [armed, setArmed] = useState(false);
  useEffect(() => setName(task.name), [task.name]);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
  const save = () => { const n = name.trim(); if (!n || taken(n)) return setName(task.name); if (n !== task.name) onChange({ name: n }); };
  return (
    <li className="goal" data-cat={catOf(task)}>
      <input className="input" aria-label={`Name of ${task.name}`} maxLength={60} value={name} onChange={e => setName(e.target.value)} onBlur={save} onKeyDown={e => e.key === 'Enter' && e.target.blur()} />
      <Pick label={`Category of ${task.name}`} value={catOf(task)} options={CAT} onChange={cat => onChange({ cat })} /><Pick label={`Difficulty of ${task.name}`} value={levelOf(task)} options={LEVEL} onChange={hard => onChange({ hard })} /><Pick label={`How often for ${task.name}`} value={some ? 'some' : often} options={later ? OFTEN.slice(0, 4) : OFTEN} onChange={repeat} />
      <Button label={armed ? `Confirm removing ${task.name}` : `Remove ${task.name}`} variant={armed ? 'destructive' : 'ghost'} clickAction={() => armed ? onRemove() : setArmed(true)}>{armed ? 'Confirm' : 'Remove'}</Button>
      {(some || often === 'some') && <WeekDays days={days} onPick={d => d.length && onChange(repeatFrom(from, d))} />}
    </li>
  );
}

const TABS = [['', 'Daily tasks'], ['big', 'Big goals'], ['week', 'Plan the week'], ['challenges', 'Challenges']];
const Tabs = ({ at }) => <Links base="#/goals" label="Goals" items={TABS} at={at} />;
// The smallest version that still counts, used on a Minimum Day.
function Smaller({ task, onSave }) {
  const [v, setV] = useState(task.min || ''); useEffect(() => setV(task.min || ''), [task.min]);
  const save = () => { const n = v.trim(); if (n !== (task.min || '')) onSave(n || null); };
  return <li data-cat={catOf(task)}><label htmlFor={'min-' + task.id}>{task.name}</label><input id={'min-' + task.id} className="input" maxLength={60} autoComplete="off" placeholder="Just 5 minutes" value={v} onChange={e => setV(e.target.value)} onBlur={save} onKeyDown={e => e.key === 'Enter' && e.target.blur()} /></li>;
}

export default function Goals({ data, stats, today, arg }) {
  if (arg === 'challenges') return <Page title="Goals" kanji="目標" note="Something extra to aim for by the end of the month." action={<Tabs at="challenges" />}><Challenges data={data} stats={stats} today={today} /></Page>;
  if (arg === 'big') return <Page title="Goals" kanji="目標" note="Where you are heading, broken into steps you can do." action={<Tabs at="big" />}><BigGoals data={data} today={today} /></Page>;
  if (arg === 'week') return <Page title="Goals" kanji="目標" note="Give the things that are waiting a day. Finishing them can help your streak, and missing them never hurts it." action={<Tabs at="week" />}><PlanWeek data={data} today={today} /></Page>;
  return <Daily data={data} today={today} />;
}

function Daily({ data, today }) {
  const { plans, ready, merge } = data, now = today.slice(0, 7), next = Days.nextMonth(now);
  const [which, setWhich] = useState('now'), [draft, setDraft] = useState(''), [cat, setCat] = useState('Personal'), [hard, setHard] = useState('medium'), [often, setOften] = useState('all'), [days, setDays] = useState(WEEK), [note, setNote] = useState(''), toast = useToast(), lock = useRef(false);
  const m = which === 'next' ? next : now, list = planned(plans, m), prev = Days.prevMonth(m), old = planned(plans, prev).filter(t => !t.once), from = which === 'now' ? today : m + '-01';
  // Keeps a half-typed task when the Claude page updates itself.
  const live = useRef({}); live.current = { draft, which };
  useEffect(() => { window.claude?.hot?.snapshot?.(() => live.current); window.claude?.hot?.ready?.(d => { if (d?.draft) setDraft(d.draft); if (d?.which) setWhich(d.which); }); }, []);

  const guard = async work => { try { await work(); return true; } catch (e) { toast({ type: 'error', body: failure(e) }); return false; } };
  const add = async items => {
    if (!ready || lock.current) return; lock.current = true; // one save at a time, so a double click can't add a task twice
    const from = which === 'now' ? Days.today() : m + '-01', tasks = {}, slots = {};
    items.filter(x => !list.some(t => same(t.name, x.name))).forEach((x, i) => { const id = newId(), s = x.id && lastRepeat(plans[prev], x.id); if (s) slots[id] = { [from]: s }; tasks[id] = { name: x.name, cat: catOf(x), hard: levelOf(x), ...(x.min && { min: x.min }), ...(x.once ? onlyOn(from) : x.days && repeatFrom(from, x.days)), from, at: Date.now() + i }; });
    const ok = await guard(() => merge('plan-' + m, { tasks, ...(Object.keys(slots).length && { slots }) })); lock.current = false; return ok;
  };
  const submit = async () => {
    const name = draft.trim(); if (!name) return setNote('Type a task first.');
    if (list.some(t => same(t.name, name))) return setNote(`“${name}” is already on this list.`);
    if (often === 'some' && !days.length) return setNote('Choose at least one day of the week.');
    setNote(''); const ok = await add([{ name, cat, hard, once: often === 'once' && which === 'now', days: often === 'some' ? days : daysFor[often] }]); if (ok) setDraft(''); return ok;
  };
  const ideas = IDEAS.filter(x => !list.some(t => same(t.name, x.name)));
  return (
    <Page title="Goals" kanji="目標" note="Choose what repeats and how often. A change counts from today, so earlier days stay as they were." action={<><Tabs at="" />
      <SegmentedControl label="Month to plan" value={which} onChange={v => { setWhich(v); setNote(''); setOften(o => o === 'once' ? 'all' : o); }}><SegmentedControlItem value="now" label={fmt(now + '-01', { month: 'long' })} /><SegmentedControlItem value="next" label={fmt(next + '-01', { month: 'long' })} /></SegmentedControl></>}>
      <Card title={`Daily tasks for ${fmt(m + '-01', { month: 'long' })}`} side={list.length > 0 && <p className="soft">{plural(list.length, 'task')}</p>}>
        {!ready ? <Loading /> : <>
          {list.length ? <ul className="goal-list">{list.map(t => <Row key={t.id} task={t} from={t.from > from ? t.from : from} later={which === 'next'} taken={n => list.some(x => x.id !== t.id && same(x.name, n))}
            onChange={x => guard(() => merge('plan-' + m, { tasks: { [t.id]: x } }))}
            onRemove={() => guard(() => merge('plan-' + m, { tasks: { [t.id]: t.from >= Days.today() ? { gone: true } : { to: Days.today() } } }))} />)}</ul>
            : <Empty title={which === 'now' ? 'Your month starts here.' : 'Nothing planned yet.'} action={old.length > 0 && <ActButton ok="Copied" label={`Copy ${plural(old.length, 'task')} from ${fmt(prev + '-01', { month: 'long' })}`} action={() => add(old.map(t => ({ ...t, days: Days.repeats(t, prev + '-31') })))} />}>Create your first goal to begin building your streak.</Empty>}
          <form className="goal add" onSubmit={e => e.preventDefault()}>
            <input className="input" aria-label="New task" placeholder="25 push-ups" autoComplete="off" maxLength={60} value={draft} onChange={e => { setDraft(e.target.value); setNote(''); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }} />
            <Pick label="Category" value={cat} options={CAT} onChange={setCat} /><Pick label="Difficulty" value={hard} options={LEVEL} onChange={setHard} /><Pick label="How often" value={often} options={which === 'next' ? OFTEN.slice(0, 4) : OFTEN} onChange={setOften} />
            <ActButton variant="primary" label="Add task" ok="Added" action={submit} />
            {often === 'some' && <WeekDays days={days} onPick={setDays} />}
          </form>
          <p role="alert" className="note">{note}</p>
          {ideas.length > 0 && <div className="ideas"><p className="soft">Or pick from these:</p><div className="row">{ideas.map(x => <button type="button" className="chip" key={x.name} onClick={() => add([x])}>{x.name}</button>)}</div></div>}
        </>}
      </Card>
      {ready && list.length > 0 && <Card title="For hard days"><p className="soft">Write the smallest version of each task that still counts. On a bad day, turn on Minimum Day from Home. Leave one empty and it stays the same size.</p>
        <ul className="smaller">{list.map(t => <Smaller key={t.id} task={t} onSave={min => guard(() => merge('plan-' + m, { tasks: { [t.id]: { min } } }))} />)}</ul></Card>}
    </Page>
  );
}
