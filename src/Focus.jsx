/* Focus mode: one task, one timer, nothing else. The timer survives a reload, pauses when you leave, and saves the time you spent. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import Days from './days.js';
import { useToast } from '@astryxdesign/core/Toast';
import { Cat, Level, Loading } from './parts.jsx';
import Scene from './Scene.jsx';
import { tell } from './Music.jsx';
import { toNext } from './Garden.jsx';
import { PARTS, awake, cap, grow } from './garden.js';
import { catOf } from './stats.js';
import { failure } from './useGoals.js';
import { dur, nowMin } from './blocks.js';
import { REST, WORK, elapsed, focused, minutes, nameOn, saveTime, settle } from './time.js';

const two = n => String(n).padStart(2, '0'), KEY = 'focus';
const read = () => { try { return settle(JSON.parse(sessionStorage.getItem(KEY)) || {}, Date.now()); } catch { return {}; } };
const shown = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600); return (h ? h + ':' : '') + two(Math.floor(s / 60) % 60) + ':' + two(s % 60); };
export const cycle = ms => { const at = ms % (WORK + REST), rest = at >= WORK; return { rest, left: rest ? WORK + REST - at : WORK - at, part: rest ? (at - WORK) / REST : at / WORK, round: Math.floor(ms / (WORK + REST)) + 1 }; };

const sid = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fresh = (c, task, day) => ({ id: task.id, day, name: task.name, cat: catOf(task), mode: c.mode || 'up', base: 0, run: Date.now(), sid: sid(), start: nowMin(), saved: 0 });
// Carrying on after a real break starts a new entry, so the day's record shows when you actually worked.
const resume = c => { const now = Date.now(); return { ...c, left: false, run: now, ...((!c.sid || now - (c.stop || now) > 6e5) && { sid: sid(), start: nowMin(), off: focused(c, now), saved: 0 }) }; };
const pause = c => { const now = Date.now(); return { ...c, base: elapsed(c, now), run: 0, stop: now }; };

const finishedParts = (a, b) => PARTS.filter(p => a < p.at && b >= p.at).map(p => p.name);

export default function Focus({ data, stats, today, arg, setStatus, saving, failed }) {
  const { plans, logs, ready } = data, list = Days.tasksOn(plans, today), open = list.filter(t => !Days.rec(logs, today, t.id).done), task = arg ? list.find(t => t.id === arg) || open[0] : null, id = task?.id;
  const [c, setC] = useState(read), [, tick] = useState(0), [won, setWon] = useState(''), title = useRef(null), begun = useRef('');
  const live = useRef(c), toast = useToast(), keep = v => { live.current = v; setC(v); try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage is off */ } };
  const mine = c.id === id && c.day === today ? c : { base: 0 }, ms = elapsed(mine, Date.now()), mode = c.mode || 'up', p = cycle(ms), rec = id ? Days.rec(logs, today, id) : {};
  // Saves the minutes so far. The same entry is written again as it grows, so saving twice is harmless.
  const store = async (v, loud) => {
    const min = minutes(v, Date.now()); if (!v.sid || !v.name || min < 1 || min === v.saved) return;
    try { await data.merge(...saveTime(v.day, v.sid, { task: v.id, name: v.name, cat: v.cat, start: v.start, min, focus: true, at: v.at || Date.now() })); if (live.current.sid === v.sid) keep({ ...live.current, saved: min }); }
    catch (e) { if (loud) toast({ type: 'error', body: `Your focus time wasn’t saved. ${failure(e)}` }); }
  };
  const save = useRef(store); save.current = store;
  useEffect(() => {
    if (!ready) return; save.current(live.current); // anything a reload or a lost connection left behind
    const beat = setInterval(() => { const v = live.current; if (!v.run) return; const s = settle(v, Date.now()); keep({ ...s, seen: Date.now() }); if (minutes(s, Date.now()) - (s.saved || 0) >= 5) save.current(live.current); }, 15000);
    const hide = () => { if (document.hidden) save.current(live.current); }; document.addEventListener('visibilitychange', hide);
    return () => { clearInterval(beat); document.removeEventListener('visibilitychange', hide); if (live.current.run) keep({ ...pause(live.current), left: true }); save.current(live.current, true); };
  }, [ready]);
  useEffect(() => { // opening a task starts its timer and marks it as On it
    if (!ready || !id || won || rec.done || begun.current === id) return;
    begun.current = id; const v = live.current; if (v.id !== id || v.day !== today) { save.current(v); keep(fresh(v, task, today)); } else if (v.left) keep(resume(v));
    if (!rec.started) setStatus(id, 'on', today, true);
  }, [ready, id, won]);
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 500), esc = e => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) location.hash = '#/'; }; addEventListener('keydown', esc); return () => { clearInterval(t); removeEventListener('keydown', esc); }; }, []);
  useEffect(() => { title.current?.focus(); setWon(w => w && w !== id ? '' : w); }, [id, ready]);
  const face = mode === 'pomo' ? shown(Math.ceil(p.left / 1000) * 1000) : shown(ms), part = mode === 'pomo' ? p.part : ms % 36e5 / 36e5;
  const finish = async () => { const at = Date.now(); if (await setStatus(id, 'done', today, true)) { setWon(id); keep({ ...live.current, base: ms, run: 0, stop: at }); save.current(live.current, true); } };
  // The garden grows while you watch: the month so far, plus the minutes of the session that is running.
  const m = today.slice(0, 7), past = grow(logs, m, mine.sid).min, grown = past + (mine.sid ? Math.max(0, focused(mine, Date.now()) - (mine.off || 0)) / 6e4 : 0), whole = past + (mine.sid ? minutes(mine, Date.now()) : 0);
  const before = whole - minutes({ ...mine, off: 0 }, Date.now()), woke = finishedParts(before, whole);
  const up = awake(grown), was = useRef(null);
  useEffect(() => { if (!ready) return; const o = was.current; if (o && o.sid === mine.sid && up > o.up) tell('wake'); was.current = { sid: mine.sid, up }; }, [up, mine.sid, ready]);
  const next = open.find(t => t.id !== id), finished = won === id || (rec.done && !won);
  return (
    <main className="focus" data-rest={mode === 'pomo' && p.rest && !finished ? true : undefined}>
      <a className="text-link" href="#/">Leave focus</a>
      {!ready ? <Loading rows={2} /> : !arg && open.length ? <div className="focus-in"><h1 tabIndex={-1} ref={title}>What will you focus on?</h1><ul className="choose">{open.map(t => <li key={t.id}><a href={'#/focus/' + t.id}><strong>{nameOn(logs, today, t)}</strong><span className="meta"><Cat task={t} /><Level task={t} />{c.id === t.id && c.day === today && <span className="when">Carry on</span>}</span></a></li>)}</ul></div>
        : !task && list.length ? <div className="focus-in"><h1 tabIndex={-1} ref={title}>Everything is done today.</h1><Button variant="primary" label="Write today’s page" href="#/journal" /></div>
        : !task ? <div className="focus-in"><h1 tabIndex={-1} ref={title}>Nothing to focus on yet.</h1><Button variant="primary" label="Choose tasks" href="#/goals" /></div> : <div className="focus-in">
        <div className="clock"><Scene min={grown} month={m} flies={stats.streak} still={data.settings.calm === true} /><svg viewBox="0 0 320 320" aria-hidden="true"><circle cx="160" cy="160" r="150" /><circle className={finished ? 'ink full' : 'ink'} cx="160" cy="160" r="150" pathLength="1" strokeDasharray={`${finished ? 1 : Math.max(.001, part)} 1`} />{finished && <path d="M104 164 144 204 218 122" pathLength="1" />}</svg>
        </div>{!finished && <div className="time"><span role="timer" aria-label={mode === 'pomo' ? 'Time left' : 'Time spent'}>{face}</span><p>{mode === 'pomo' ? (p.rest ? 'Rest' : `Round ${p.round}`) : mine.run ? 'Focused' : 'Paused'}</p></div>}
        <h1 tabIndex={-1} ref={title}>{nameOn(logs, today, task)}</h1>
        {finished ? <><p role="status">{next ? 'Done. One stroke closer.' : 'Done. That was the last one today.'}{minutes({ ...mine, off: 0 }, Date.now()) > 0 && ` You focused for ${dur(minutes({ ...mine, off: 0 }, Date.now()))}.`}</p>{woke.length > 0 && <p className="woke">{cap(woke.join(woke.length > 2 ? ', ' : ' and '))} woke up in your garden.</p>}{next ? <Button variant="primary" size="lg" label={`Next: ${nameOn(logs, today, next)}`} href={'#/focus/' + next.id} /> : <Button variant="primary" size="lg" label="Write today’s page" href="#/journal" />}</> : <>
          <div className="meta"><Cat task={task} /><Level task={task} /><span>{toNext(grown)}</span></div>
          <div className="row"><Button variant="primary" size="lg" label="Mark as done" isLoading={saving === id} onClick={finish} /><Button size="lg" label={mine.run ? 'Pause' : 'Resume'} onClick={() => { tell('timer', !mine.run); if (!mine.run) return keep(mine.sid ? resume(mine) : fresh(c, task, today)); keep(pause(mine)); save.current(live.current, true); }} /></div>
          <SegmentedControl label="Timer" value={mode} onChange={m => keep({ ...c, mode: m })}><SegmentedControlItem value="up" label="Count up" /><SegmentedControlItem value="pomo" label="Pomodoro 25/5" /></SegmentedControl>
          <p role="alert" className="note">{failed === id ? 'That didn’t save. Try again.' : ''}</p></>}
      </div>}
    </main>
  );
}
