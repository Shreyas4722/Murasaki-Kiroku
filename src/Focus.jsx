/* Focus mode: one task, one timer, nothing else. The timer survives a reload. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import Days from './days.js';
import { Cat, Level, Loading } from './parts.jsx';

const WORK = 25 * 6e4, REST = 5 * 6e4, two = n => String(n).padStart(2, '0'), KEY = 'focus';
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } };
const shown = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600); return (h ? h + ':' : '') + two(Math.floor(s / 60) % 60) + ':' + two(s % 60); };
export const cycle = ms => { const at = ms % (WORK + REST), rest = at >= WORK; return { rest, left: rest ? WORK + REST - at : WORK - at, part: rest ? (at - WORK) / REST : at / WORK, round: Math.floor(ms / (WORK + REST)) + 1 }; };

export default function Focus({ data, today, arg, setStatus, saving, failed }) {
  const { plans, logs, ready } = data, list = Days.tasksOn(plans, today), open = list.filter(t => !Days.rec(logs, today, t.id).done), task = arg ? list.find(t => t.id === arg) || open[0] : null, id = task?.id;
  const [c, setC] = useState(read), [, tick] = useState(0), [won, setWon] = useState(''), title = useRef(null), begun = useRef('');
  const keep = v => { setC(v); try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage is off */ } };
  const mine = c.id === id && c.day === today ? c : { base: 0 }, ms = (mine.base || 0) + (mine.run ? Date.now() - mine.run : 0), mode = c.mode || 'up', p = cycle(ms), rec = id ? Days.rec(logs, today, id) : {};
  useEffect(() => { // opening a task starts its timer and marks it as On it
    if (!ready || !id || won || rec.done || begun.current === id) return;
    begun.current = id; if (c.id !== id || c.day !== today) keep({ id, day: today, base: 0, run: Date.now(), mode });
    if (!rec.started) setStatus(id, 'on', today, true);
  }, [ready, id, won]);
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 500), esc = e => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) location.hash = '#/'; }; addEventListener('keydown', esc); return () => { clearInterval(t); removeEventListener('keydown', esc); }; }, []);
  useEffect(() => { title.current?.focus(); setWon(w => w && w !== id ? '' : w); }, [id, ready]);
  const face = mode === 'pomo' ? shown(Math.ceil(p.left / 1000) * 1000) : shown(ms), part = mode === 'pomo' ? p.part : ms % 36e5 / 36e5;
  const finish = async () => { const at = Date.now(); if (await setStatus(id, 'done', today, true)) { setWon(id); keep({ mode, id, day: today, base: ms + Date.now() - at }); } };
  const next = open.find(t => t.id !== id), finished = won === id || (rec.done && !won);
  return (
    <main className="focus" data-rest={mode === 'pomo' && p.rest && !finished ? true : undefined}>
      <a className="text-link" href="#/">Leave focus</a>
      {!ready ? <Loading rows={2} /> : !arg && open.length ? <div className="focus-in"><h1 tabIndex={-1} ref={title}>What will you focus on?</h1><ul className="choose">{open.map(t => <li key={t.id}><a href={'#/focus/' + t.id}><strong>{t.name}</strong><span className="meta"><Cat task={t} /><Level task={t} />{c.id === t.id && c.day === today && <span className="when">Carry on</span>}</span></a></li>)}</ul></div>
        : !task && list.length ? <div className="focus-in"><h1 tabIndex={-1} ref={title}>Everything is done today.</h1><Button variant="primary" label="Write today’s page" href="#/journal" /></div>
        : !task ? <div className="focus-in"><h1 tabIndex={-1} ref={title}>Nothing to focus on yet.</h1><Button variant="primary" label="Choose tasks" href="#/goals" /></div> : <div className="focus-in">
        <div className="clock"><svg viewBox="0 0 320 320" aria-hidden="true"><circle cx="160" cy="160" r="150" /><circle className={finished ? 'ink full' : 'ink'} cx="160" cy="160" r="150" pathLength="1" strokeDasharray={`${finished ? 1 : Math.max(.001, part)} 1`} />{finished && <path d="M104 164 144 204 218 122" pathLength="1" />}</svg>
          {!finished && <div><span role="timer" aria-label={mode === 'pomo' ? 'Time left' : 'Time spent'}>{face}</span><p>{mode === 'pomo' ? (p.rest ? 'Rest' : `Round ${p.round}`) : mine.run ? 'Focused' : 'Paused'}</p></div>}</div>
        <h1 tabIndex={-1} ref={title}>{task.name}</h1>
        {finished ? <><p role="status">{next ? 'Done. One stroke closer.' : 'Done. That was the last one today.'}</p>{next ? <Button variant="primary" size="lg" label={`Next: ${next.name}`} href={'#/focus/' + next.id} /> : <Button variant="primary" size="lg" label="Write today’s page" href="#/journal" />}</> : <>
          <div className="meta"><Cat task={task} /><Level task={task} /></div>
          <div className="row"><Button variant="primary" size="lg" label="Mark as done" isLoading={saving === id} onClick={finish} /><Button size="lg" label={mine.run ? 'Pause' : 'Resume'} onClick={() => keep(mine.run ? { ...mine, id, day: today, mode, base: ms, run: 0 } : { ...mine, id, day: today, mode, base: ms, run: Date.now() })} /></div>
          <SegmentedControl label="Timer" value={mode} onChange={m => keep({ ...c, mode: m })}><SegmentedControlItem value="up" label="Count up" /><SegmentedControlItem value="pomo" label="Pomodoro 25/5" /></SegmentedControl>
          <p role="alert" className="note">{failed === id ? 'That didn’t save. Try again.' : ''}</p></>}
      </div>}
    </main>
  );
}
