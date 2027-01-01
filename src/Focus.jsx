/* Focus mode: one task, one timer, nothing else. The timer survives a reload, pauses when you leave, and saves the time you spent. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import Days from './days.js';
import { useToast } from '@astryxdesign/core/Toast';
import { Cat, Level, Loading } from './parts.jsx';
import Scene from './Scene.jsx';
import { tell } from './Music.jsx';
import { toNext } from './Garden.jsx';
import { PARTS, awake, cap, grow } from './garden.js';
import { Backdrop, BackdropPicker, useBackdrop } from './Backdrop.jsx';
import { eventsOn, saveEvent, tickEvent } from './events.js';
import { CATS, catOf } from './stats.js';
import { failure } from './useGoals.js';
import { dur, nowMin } from './blocks.js';
import { SPRINTS, cycle, elapsed, focused, minutes, nameOn, saveTime, setMode, settle, sprint } from './time.js';

const two = n => String(n).padStart(2, '0'), KEY = 'focus';
const read = () => { try { return settle(JSON.parse(sessionStorage.getItem(KEY)) || {}, Date.now()); } catch { return {}; } };
const shown = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600); return (h ? h + ':' : '') + two(Math.floor(s / 60) % 60) + ':' + two(s % 60); };
const len = n => n < 60 ? `${n}` : n % 60 ? `${Math.floor(n / 60)} h ${n % 60}` : `${n / 60} h`;

const sid = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fresh = (c, task, day) => ({ id: task.id, day, name: task.name, cat: catOf(task), mode: c.mode || 'up', bank: 0, base: 0, run: Date.now(), sid: sid(), start: nowMin(), saved: 0 });
// Carrying on after a real break starts a new entry, so the day's record shows when you actually worked.
const resume = c => { const now = Date.now(); return { ...c, left: false, run: now, ...((!c.sid || now - (c.stop || now) > 6e5) && { sid: sid(), start: nowMin(), off: focused(c, now), saved: 0 }) }; };
const pause = c => { const now = Date.now(); return { ...c, base: elapsed(c, now), run: 0, stop: now }; };

const finishedParts = (a, b) => PARTS.filter(p => a < p.at && b >= p.at).map(p => p.name);

function Length({ mode, onPick }) {
  return <div className="lengths" role="group" aria-label="Timer"><button type="button" className="chip" aria-pressed={!sprint(mode)} onClick={() => onPick('up')}>Count up</button>{SPRINTS.map(([w, b]) => { const k = `${w}/${b}`; return <button key={k} type="button" className="chip" aria-pressed={k === mode || (mode === 'pomo' && k === '25/5')} aria-label={`${dur(w)} of focus, then a ${b}-minute break`} onClick={() => onPick(k)}>{len(w)} + {b}</button>; })}<p className="soft">{sprint(mode) ? 'Focus, then a break. Breaks don’t count as focus time.' : 'Or choose a sprint: minutes of focus + minutes of break.'}</p></div>;
}
// A task just for today. It is kept as a plan without a time, so it never touches the streak.
function NewTask({ data, today, onMade }) {
  const [name, setName] = useState(''), [cat, setCat] = useState('Study'), [note, setNote] = useState(''), [busy, setBusy] = useState(false), lock = useRef(false);
  const add = async e => {
    e.preventDefault(); const n = name.trim(); if (!n) return setNote('Type what you want to focus on.'); if (lock.current) return; lock.current = true; setBusy(true); setNote('');
    const id = 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), [m, x] = saveEvent(null, { name: n, cat, date: today, start: null, end: null, remind: null, repeat: null }, false, id, Date.now());
    try { await data.merge('plan-' + m, x); onMade(id); } catch (err) { setNote(failure(err)); } finally { lock.current = false; setBusy(false); }
  };
  return <form className="new-focus" onSubmit={add} noValidate><h2>Something else</h2><div><input className="input" aria-label="New focus task" placeholder="Revise chapter four" maxLength={60} autoComplete="off" value={name} onChange={e => { setName(e.target.value); setNote(''); }} /><select className="input pick" aria-label="Category" value={cat} onChange={e => setCat(e.target.value)}>{CATS.map(k => <option key={k}>{k}</option>)}</select><Button type="submit" variant="primary" label="Start" isLoading={busy} /></div><p role="alert" className="note">{note}</p><p className="soft">Just for today. It grows your garden but doesn’t affect your streak.</p></form>;
}

export default function Focus({ data, stats, today, arg, setStatus, saving, failed, who = 'here' }) {
  const { plans, logs, ready } = data, list = Days.tasksOn(plans, today), extra = eventsOn(plans, today), open = [...list.filter(t => !Days.rec(logs, today, t.id).done), ...extra.filter(e => !e.doneAt)], task = (arg && [...list, ...extra].find(t => t.id === arg)) || null, id = task?.id;
  const bg = useBackdrop(who), [made, setMade] = useState(''), [ending, setEnding] = useState(false);
  useEffect(() => { if (made && extra.some(e => e.id === made)) { setMade(''); location.hash = '#/focus/' + made; } });
  const [c, setC] = useState(read), [, tick] = useState(0), [won, setWon] = useState(''), title = useRef(null), begun = useRef('');
  const live = useRef(c), toast = useToast(), keep = v => { live.current = v; setC(v); try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage is off */ } };
  const mine = c.id === id && c.day === today ? c : { base: 0 }, ms = elapsed(mine, Date.now()), mode = c.mode || data.settings.focus?.mode || 'up', lap = sprint(mode), p = lap && cycle(ms, lap), rec = !id ? {} : task.event ? { done: task.doneAt, started: 1 } : Days.rec(logs, today, id);
  const pickMode = k => { keep(setMode({ ...live.current, mode }, k, Date.now())); data.merge('settings', { focus: { mode: k } }).catch(() => {}); };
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
    begun.current = id; const v = live.current; if (v.id !== id || v.day !== today) { save.current(v); keep(fresh({ mode }, task, today)); } else if (v.left) keep(resume(v));
    if (!rec.started) setStatus(id, 'on', today, true);
  }, [ready, id, won]);
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 500), esc = e => { if (e.key === 'Escape' && !e.target.closest?.('input,select') && !document.querySelector('dialog[open]')) location.hash = '#/'; }; addEventListener('keydown', esc); return () => { clearInterval(t); removeEventListener('keydown', esc); }; }, []);
  useEffect(() => { title.current?.focus(); setWon(w => w && w !== id ? '' : w); }, [id, ready]);
  const face = p ? shown(Math.ceil(p.left / 1000) * 1000) : shown(ms + (mine.bank || 0)), part = p ? p.part : (ms + (mine.bank || 0)) % 36e5 / 36e5, leg = p && mine.run ? `${mine.sid} ${mode} ${p.round} ${p.rest}` : '', legs = useRef('');
  useEffect(() => { const a = legs.current.split(' ').slice(0, 2).join(' '), b = leg.split(' ').slice(0, 2).join(' '); if (leg && legs.current && a === b && leg !== legs.current) tell('round'); legs.current = leg; }, [leg]);
  const finish = async () => { const at = Date.now(); if (task.event) { if (ending) return; setEnding(true); try { const [k, x] = tickEvent(task, at); await data.merge('plan-' + k, x); } catch (e) { toast({ type: 'error', body: failure(e) }); return; } finally { setEnding(false); } } else if (!await setStatus(id, 'done', today, true)) return;
    { setWon(id); keep({ ...live.current, base: ms, run: 0, stop: at }); save.current(live.current, true); } };
  // The garden grows while you watch: the month so far, plus the minutes of the session that is running.
  const m = today.slice(0, 7), past = grow(logs, m, mine.sid).min, grown = past + (mine.sid ? Math.max(0, focused(mine, Date.now()) - (mine.off || 0)) / 6e4 : 0), whole = past + (mine.sid ? minutes(mine, Date.now()) : 0);
  const before = whole - minutes({ ...mine, off: 0 }, Date.now()), woke = finishedParts(before, whole);
  const up = awake(grown), was = useRef(null);
  useEffect(() => { if (!ready) return; const o = was.current; if (o && o.sid === mine.sid && up > o.up) tell('wake'); was.current = { sid: mine.sid, up }; }, [up, mine.sid, ready]);
  const next = open.find(t => t.id !== id), finished = won === id || (rec.done && !won);
  const scene = { min: grown, month: m, flies: stats.streak, still: data.settings.calm === true }, ring = bg.pick === 'ring', time = !finished && <div className="time"><span role="timer" aria-label={p ? 'Time left' : 'Time spent'}>{face}</span><p>{!mine.run ? 'Paused' : p ? (p.rest ? 'Break' : `Round ${p.round}`) : 'Focused'}</p></div>;
  return (<>
    <Backdrop bg={bg} scene={scene} />
    <main className="focus" data-wall={!ring || undefined} data-rest={p?.rest && !finished ? true : undefined}>
      <div className="focus-top"><a className="chip" href="#/">Leave focus</a>{ready && <BackdropPicker bg={bg} scene={scene} />}</div>
      {!ready ? <Loading rows={2} /> : !task ? <div className="focus-in"><h1 tabIndex={-1} ref={title}>{open.length ? 'What will you focus on?' : list.length ? 'Everything is done today.' : 'What will you focus on?'}</h1>
        {open.length > 0 ? <ul className="choose">{open.map(t => <li key={t.id}><a href={'#/focus/' + t.id}><strong>{nameOn(logs, today, t)}</strong><span className="meta"><Cat task={t} />{t.event ? <span>Just for today</span> : <Level task={t} />}{c.id === t.id && c.day === today && <span className="when">Carry on</span>}</span></a></li>)}</ul> : list.length ? <Button label="Write today’s page" href="#/journal" /> : <Button label="Choose daily tasks" href="#/goals" />}
        <NewTask data={data} today={today} onMade={setMade} /><Length mode={mode} onPick={pickMode} /></div> : <div className="focus-in">
        <div className="clock">{ring ? <Scene {...scene} /> : !finished && time}<svg viewBox="0 0 320 320" aria-hidden="true"><circle cx="160" cy="160" r="150" /><circle className={finished ? 'ink full' : 'ink'} cx="160" cy="160" r="150" pathLength="1" strokeDasharray={`${finished ? 1 : Math.max(.001, part)} 1`} />{finished && <path d="M104 164 144 204 218 122" pathLength="1" />}</svg>
        </div>{ring && time}
        <h1 tabIndex={-1} ref={title}>{nameOn(logs, today, task)}</h1>
        {finished ? <><p role="status">{next ? 'Done. One stroke closer.' : 'Done. That was the last one today.'}{minutes({ ...mine, off: 0 }, Date.now()) > 0 && ` You focused for ${dur(minutes({ ...mine, off: 0 }, Date.now()))}.`}</p>{woke.length > 0 && <p className="woke">{cap(woke.length > 1 ? `${woke.slice(0, -1).join(', ')} and ${woke.at(-1)}` : woke[0])} woke up in your garden.</p>}{next ? <Button variant="primary" size="lg" label={`Next: ${nameOn(logs, today, next)}`} href={'#/focus/' + next.id} /> : <Button variant="primary" size="lg" label="Write today’s page" href="#/journal" />}</> : <>
          <div className="meta"><Cat task={task} />{!task.event && <Level task={task} />}<span>{toNext(grown)}</span></div>
          <div className="row"><Button variant="primary" size="lg" label="Mark as done" isLoading={saving === id || ending} onClick={finish} /><Button size="lg" label={mine.run ? 'Pause' : 'Resume'} onClick={() => { tell('timer', !mine.run); if (!mine.run) return keep(mine.sid ? resume(mine) : fresh({ mode }, task, today)); keep(pause(mine)); save.current(live.current, true); }} /></div>
          <Length mode={mode} onPick={pickMode} />
          <p role="alert" className="note">{failed === id ? 'That didn’t save. Try again.' : ''}</p></>}
      </div>}
    </main></>
  );
}
