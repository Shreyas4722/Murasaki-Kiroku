/* Today's list: daily tasks and plans together, in time order. Drag to reorder, drop a plan on a task, or use the menu on each card. */
import { useRef, useState } from 'react';
import { EllipsisHorizontalIcon } from '@heroicons/react/24/outline';
import { Button } from '@astryxdesign/core/Button';
import { Dialog } from '@astryxdesign/core/Dialog';
import { useToast } from '@astryxdesign/core/Toast';
import Days from './days.js';
import { Empty, TaskCard } from './parts.jsx';
import { nowMin } from './blocks.js';
import { joinEvent } from './events.js';
import { span } from './Schedule.jsx';
import { plural } from './format.js';
import { failure } from './useGoals.js';
import { bring, items, place, saveOrder } from './today.js';

const newId = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// What is being dragged. The browser hides it from the page until the drop, so it is kept here too.
export const held = { id: null, plan: null };
export const useBring = data => {
  const toast = useToast(), busy = useRef(false);
  return async e => {
    if (busy.current) return; busy.current = true; const today = Days.today();
    try { const [m, x] = bring(e, today, nowMin(), newId(), Date.now()); await data.merge('plan-' + m, x); toast({ body: `${e.name} is on today’s list.` }); }
    catch (err) { toast({ type: 'error', body: failure(err) }); } finally { busy.current = false; }
  };
};

export default function TodayList({ data, stats, today, saving, failed, setStatus, onAsk }) {
  const { plans, logs, merge } = data, list = items(plans, today), day = stats.days[today], toast = useToast(), take = useBring(data);
  const [over, setOver] = useState(null), [drag, setDrag] = useState(''), [menu, setMenu] = useState(''), busy = useRef(false);
  const rec = x => x.event ? { started: x.task.startedAt, done: x.task.doneAt } : Days.rec(logs, today, x.id), done = x => !!rec(x).done;
  const save = async ([m, x], said) => { if (busy.current) return false; busy.current = true; try { await merge('plan-' + m, x); if (said) toast({ body: said }); return true; } catch (e) { toast({ type: 'error', body: failure(e) }); return false; } finally { busy.current = false; } };
  const fits = (x, t) => x?.event && x.b && !done(x) && !t.event && !t.b?.plan && !done(t); // this plan can give that task its time
  const join = (x, t) => save(joinEvent(x.task, t.id), `${t.task.name} is now at ${span(x.b)}.`);
  const order = (x, before) => save(saveOrder(today, place(list, x.id, before)));
  const move = (i, n) => order(list[i], list[i + (n < 0 ? -1 : 2)]?.id);

  const spot = (e, t) => { const r = e.currentTarget.getBoundingClientRect(), y = (e.clientY - r.top) / r.height, x = list.find(k => k.id === held.id); return fits(x, t) && y > .25 && y < .75 ? 'on' : y < .5 ? 'before' : 'after'; };
  const hover = (e, t) => { if (!held.id || held.id === t.id) return; e.preventDefault(); const at = spot(e, t); if (over?.id !== t.id || over.at !== at) setOver({ id: t.id, at }); };
  const drop = (e, t, i) => {
    if (!held.id || held.id === t.id) return; e.preventDefault(); e.stopPropagation(); const x = list.find(k => k.id === held.id), at = spot(e, t); setOver(null); if (!x) return;
    if (at === 'on') join(x, t); else { const next = at === 'before' ? t.id : list[i + 1]?.id; if (next !== x.id) order(x, next); }
  };
  const end = () => { held.id = null; setDrag(''); setOver(null); };
  const zone = { // plans from Coming up can be dropped anywhere on the list
    onDragOver: e => { if (held.plan) { e.preventDefault(); if (!over?.all) setOver({ all: true }); } },
    onDragLeave: e => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); },
    onDrop: e => { if (!held.plan) return; e.preventDefault(); const p = held.plan; held.plan = null; setOver(null); take(p); },
  };
  const at = list.findIndex(x => x.id === menu), pick = list[at], bonus = list.filter(x => x.event), most = Days.most(day?.total || 0);
  return (
    <div className="today" data-over={over?.all || undefined} {...zone}>
      {!day?.total && <Empty title={bonus.length ? 'No daily tasks today.' : 'Your month starts here.'} action={<Button label="Choose tasks" href="#/goals" />}>{bonus.length ? 'Your plans are below. Add a daily task to build your streak.' : 'Create your first goal to begin building your streak.'}</Empty>}
      {list.length > 0 && <ul className="tasks">{list.map((x, i) => <TaskCard key={x.id} task={x.task} bonus={x.event} rec={rec(x)} time={x.b && span(x.b)} note={x.b?.plan && x.b.plan.name.trim().toLowerCase() !== x.task.name.trim().toLowerCase() ? x.b.plan.name : ''} today={today} busy={saving === x.id} failed={failed === x.id} onSet={setStatus} logs={logs}
        more={<button type="button" className="chip dots" aria-label={`Move or change ${x.task.name}`} aria-haspopup="dialog" onClick={() => setMenu(x.id)}><EllipsisHorizontalIcon aria-hidden="true" /></button>}
        hold={{ draggable: true, 'data-drag': drag === x.id || undefined, 'data-at': over?.id === x.id ? over.at : undefined, onDragStart: e => { held.id = x.id; held.plan = null; e.dataTransfer.setData('text/plain', x.task.name); e.dataTransfer.effectAllowed = 'move'; setDrag(x.id); }, onDragEnd: end, onDragOver: e => hover(e, x), onDrop: e => drop(e, x, i) }} />)}</ul>}
      {bonus.length > 0 && most > 0 && <p className="soft">{day.covered ? day.state === 'complete' ? `Your plans covered ${plural(day.covered, 'missed task')}, so today counts. ` : `${plural(day.covered, 'task')} covered by plans so far. ` : ''}Each plan you finish covers one missed daily task, up to {most} today. Missed plans cost nothing.</p>}
      <Dialog isOpen={!!pick} onOpenChange={o => !o && setMenu('')} width={440} padding={0} aria-labelledby="arrange-title">{pick && <Arrange key={menu} x={pick} at={at} n={list.length} tasks={list.filter(t => fits(pick, t))} onMove={n => move(at, n)} onJoin={async t => { if (await join(pick, t)) setMenu(''); }}
        onApart={async () => { const p = pick.b.plan; if (await save(joinEvent(p, false), `${p.name} is its own plan again.`)) setMenu(''); }}
        onChange={id => { setMenu(''); onAsk({ date: today, event: id }); }} ordered={!!plans[today.slice(0, 7)]?.order?.[today]?.length} onReset={() => save(saveOrder(today, []))} onClose={() => setMenu('')} done={done(pick)} today={today} />}</Dialog>
    </div>
  );
}

// Everything dragging does, for a phone or a keyboard.
function Arrange({ x, at, n, tasks, onMove, onJoin, onApart, onChange, ordered, onReset, onClose, done, today }) {
  const [to, setTo] = useState(''), t = tasks.find(k => k.id === to) || tasks[0], plan = x.event ? x.task : x.b?.plan;
  return (
    <div className="schedule arrange">
      <h2 id="arrange-title">{x.task.name}</h2>
      <p className="soft" role="status">Number {at + 1} of {n} today{x.b ? `, ${span(x.b)}` : ''}</p>
      <div className="row"><Button label="Move up" isDisabled={at === 0} onClick={() => onMove(-1)} /><Button label="Move down" isDisabled={at === n - 1} onClick={() => onMove(1)} />{ordered && <button type="button" className="text-link" onClick={onReset}>Back to time order</button>}</div>
      {x.event && t && <div className="join"><label>Do this plan as a daily task<select className="input pick" value={t.id} onChange={e => setTo(e.target.value)}>{tasks.map(k => <option key={k.id} value={k.id}>{k.task.name}</option>)}</select></label><Button label="Use its time" onClick={() => onJoin(t)} /></div>}
      {!x.event && x.b?.plan && !done && <div className="join"><p>This task takes its time from your plan “{x.b.plan.name}”.</p><Button label="Keep them separate" onClick={onApart} /></div>}
      <div className="row end">{plan ? <Button label="Change plan" onClick={() => onChange(plan.id)} /> : <><a className="text-link" href={`#/calendar/${today}/day`}>Schedule time</a><a className="text-link" href="#/goals">Edit in Goals</a></>}<Button variant="primary" label="Close" onClick={onClose} /></div>
    </div>
  );
}
