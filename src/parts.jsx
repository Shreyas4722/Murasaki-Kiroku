/* Pieces shared by the pages. */
import { useEffect, useRef, useState } from 'react';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { Button } from '@astryxdesign/core/Button';
import { useToast } from '@astryxdesign/core/Toast';
import ActButton from './ActButton.jsx';
import Days from './days.js';
import { catOf, heat, levelOf, monday, span } from './stats.js';
import { failure } from './useGoals.js';
import { nameOn } from './time.js';
import { clock, fmt } from './format.js';

export const Blossom = p => <svg viewBox="0 0 40 40" aria-hidden="true" {...p}>{[0, 72, 144, 216, 288].map(a => <path key={a} transform={`rotate(${a} 20 20)`} d="M20 19C14.5 14 14 7 17.6 3.2L20 6l2.4-2.8C26 7 25.5 14 20 19Z" fill="currentColor" />)}<circle cx="20" cy="20" r="2.2" fill="var(--bg)" /></svg>;
export function Page({ title, kanji, note, action, children }) {
  return <div className="page"><header className="top"><div><h1 tabIndex={-1}>{title}</h1>{note && <p>{note}</p>}</div><span className="kanji" lang="ja" aria-hidden="true">{kanji}</span>{action && <div className="act">{action}</div>}</header>{children}</div>;
}
export const Tabs = ({ base, label, items, at }) => <nav className="tabs" aria-label={label}>{items.map(([k, l]) => <a key={k} href={base + (k && '/' + k)} aria-current={at === k ? 'page' : undefined}>{l}</a>)}</nav>;
export const Card = ({ title, side, w = 12, className = '', children, ...rest }) => <section className={`card c${w} ${className}`} {...rest}>{title && <div className="card-top"><h2>{title}</h2>{side}</div>}{children}</section>;
export const Loading = ({ rows = 4 }) => <div className="loading" role="status" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <Skeleton key={i} height={72} index={i} />)}</div>;
export const Empty = ({ title, children, action }) => <div className="empty"><Blossom /><h3>{title}</h3><p>{children}</p>{action}</div>;
export const Cat = ({ task }) => <span className="cat" data-cat={catOf(task)}>{catOf(task)}</span>;
export const Level = ({ task }) => <span className="level" data-level={levelOf(task)}><i /><i /><i />{{ easy: 'Easy', medium: 'Medium', hard: 'Hard' }[levelOf(task)]}</span>;
export const Meter = ({ value, label }) => <div className="meter" role="img" aria-label={label}><i style={{ width: value + '%' }} /></div>;
export const Pct = ({ v }) => v === null ? '–' : <>{v}<small>%</small></>;

// One small step backwards or forwards through days, weeks or months.
export const Steps = ({ what, label, onStep, stop }) => <div className="steps"><Button isIconOnly variant="ghost" label={`Previous ${what}`} icon={<span aria-hidden="true">←</span>} onClick={() => onStep(-1)} /><strong aria-live="polite">{label}</strong><Button isIconOnly variant="ghost" label={`Next ${what}`} isDisabled={stop} icon={<span aria-hidden="true">→</span>} onClick={() => onStep(1)} /></div>;

export function TaskCard({ task, rec, time, today, busy, failed, onSet, logs = {}, bonus, note: from, more, hold }) {
  const name = nameOn(logs, today, task);
  const st = Days.status(rec, today), done = !!rec.done, on = !done && !!rec.started;
  const note = busy ? 'Saving…' : failed ? 'Didn’t save. Try again.' : done ? `Done at ${clock(rec.done)}` : on ? `Started at ${clock(rec.started)}` : '';
  return (
    <li className="task" data-done={done || undefined} data-on={on || undefined} {...hold}>
      <button type="button" className="check" role="checkbox" aria-checked={done} aria-label={`${name}, done`} onClick={() => onSet(task.id, done ? 'undo' : 'done', today)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7" /></svg></button>
      <div className="task-text"><strong>{name}</strong><div className="meta"><span className="status" data-st={st}>{st}</span>{time && <span className="when">{time}</span>}{from && <span>{from}</span>}<Cat task={task} />{bonus ? <span className="bonus">Bonus plan</span> : name !== task.name ? <span>Usually {task.name}</span> : <Level task={task} />}<span role="status">{note}</span></div></div>
      {(!done || more) && <div className="task-act">{!done && <><button type="button" className="chip" aria-pressed={on} onClick={() => onSet(task.id, on ? 'pending' : 'on', today)}>On it</button><a className="chip" href={'#/focus/' + task.id}>Focus</a></>}{more}</div>}
    </li>
  );
}

const STATE = { complete: 'day complete', skip: 'skip used', rest: 'rest day', missed: 'missed, streak reset', open: 'in progress' };
const away = kind => Days.isExam(kind) ? 'exam day' : 'rest day';
export const say = (days, d, rest) => fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }) + ': ' + (days[d] ? `${days[d].done} of ${days[d].total} done, ${days[d].covered ? `${days[d].covered} covered by plans, ` : ''}${days[d].repaired ? 'missed, streak repaired' : days[d].state === 'rest' ? away(days[d].rest) : STATE[days[d].state]}` : rest?.[d] ? `${away(rest[d])} planned` : 'no tasks set');
// Arrow keys move between days in any grid of days.
export const dayKeys = (e, moves, pick, box) => {
  const n = moves[e.key], d = e.target.dataset?.day; if (!n || !d) return;
  e.preventDefault(); const t = Days.add(d, n); if (pick(t) === false) return;
  requestAnimationFrame(() => box.current?.querySelector(`[data-day="${t}"]`)?.focus());
};
export function Heat({ days, from, to, today, sel, onPick, label, rest }) {
  const box = useRef(null), first = monday(from), weeks = Math.ceil((Date.parse(to) - Date.parse(first) + 864e5) / 6048e5), cells = [], names = [];
  const tab = sel >= from && sel <= to ? sel : today >= from && today <= to ? today : from;
  for (let w = 0; w < weeks; w++) {
    const mon = Days.add(first, w * 7), start = span(mon, 7).find(d => d.endsWith('-01') && d >= from && d <= to);
    if (start) names.push(<span key={start} style={{ gridColumn: w + 1 }}>{fmt(start, { month: 'short' })}</span>);
    for (const d of span(mon, 7)) cells.push(d < from || d > to ? <i key={d} /> : <button key={d} type="button" className="heat" data-day={d} data-h={heat(days[d]) ?? undefined} data-s={days[d]?.state || (rest?.[d] && 'rest')} data-now={d === today || undefined} data-later={d > today || undefined} aria-pressed={d === sel} tabIndex={d === tab ? 0 : -1} title={say(days, d, rest)} aria-label={say(days, d, rest)} onClick={() => onPick(d)} />);
  }
  useEffect(() => { const b = box.current, t = b?.querySelector('[data-now]'); if (t) b.scrollLeft = t.offsetLeft - b.clientWidth * .7; }, [from]);
  return <div className="heat-box" ref={box} role="group" aria-label={label + '. Use the arrow keys to move between days.'} onKeyDown={e => dayKeys(e, { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }, t => t < from || t > to ? false : onPick(t), box)}><div className="heat-names" style={{ '--w': weeks }} aria-hidden="true">{names}</div><div className="heat-grid" style={{ '--w': weeks }}>{cells}</div></div>;
}
export const HeatKey = () => <div className="heat-key"><span>Less done</span>{[0, 1, 2, 3, 4].map(h => <i key={h} className="heat" data-h={h} />)}<span>All done</span><b><i className="heat" data-h="1" data-s="skip" />Skip used</b><b><i className="heat" data-s="rest" />Rest or exam day</b></div>;

// The seven days of one week as bars.
export function WeekBars({ days, mon, today }) {
  const list = span(mon, 7), best = d => days[d] ? Math.round(days[d].done / days[d].total * 100) : 0;
  return <ul className="week-bars" aria-label="Tasks done each day this week">{list.map(d => <li key={d} title={say(days, d)} data-now={d === today || undefined} data-s={days[d]?.state}><div><i style={{ height: best(d) + '%' }} /></div><span aria-hidden="true">{fmt(d, { weekday: 'short' })}</span><span className="sr">{say(days, d)}</span></li>)}</ul>;
}

// Goals for one week, kept with the journal of the month its Monday falls in.
export function WeekGoals({ journal, merge, mon, ready }) {
  const [draft, setDraft] = useState(''), toast = useToast(), lock = useRef(false);
  const goals = Object.entries(journal[mon.slice(0, 7)]?.weeks?.[mon]?.goals || {}).filter(([, g]) => !g.gone).sort((a, b) => a[1].at - b[1].at);
  const save = async goals => { try { await merge('journal-' + mon.slice(0, 7), { weeks: { [mon]: { goals } } }); return true; } catch (e) { toast({ type: 'error', body: failure(e) }); return false; } };
  const add = async () => {
    const text = draft.trim(); if (!text || lock.current || !ready) return;
    lock.current = true; const ok = await save({ ['g' + Date.now().toString(36)]: { text, done: false, at: Date.now() } }); lock.current = false;
    if (ok) setDraft(''); return ok;
  };
  return (
    <div className="goals">
      {goals.length ? <ul>{goals.map(([id, g]) => <li key={id} data-done={g.done || undefined}><button type="button" className="check small" role="checkbox" aria-checked={!!g.done} aria-label={g.text} onClick={() => save({ [id]: { done: !g.done } })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7" /></svg></button><span>{g.text}</span><button type="button" className="text-link" aria-label={`Remove ${g.text}`} onClick={() => save({ [id]: { gone: true } })}>Remove</button></li>)}</ul> : <p className="soft">No goals for this week yet.</p>}
      <form onSubmit={e => { e.preventDefault(); add(); }}><input className="input" aria-label="New weekly goal" placeholder="Finish chapter three" maxLength={80} value={draft} onChange={e => setDraft(e.target.value)} /><ActButton label="Add goal" ok="Added" isDisabled={!ready} action={add} /></form>
    </div>
  );
}
