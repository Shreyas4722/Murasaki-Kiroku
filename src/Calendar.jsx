import { useEffect, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { useToast } from '@astryxdesign/core/Toast';
import Days from './days.js';
import { Card, Cat, Empty, Heat, HeatKey, Loading, Page, Pct, Steps, dayKeys, say } from './parts.jsx';
import { heat, monthDays, rate } from './stats.js';
import { DAWN, END, blockOf, dayBlocks, dur, fill, gaps, nowMin, startFor } from './blocks.js';
import { ScheduleDialog, Timeline, span } from './Schedule.jsx';
import { failure } from './useGoals.js';
import { fmt, plural } from './format.js';

export default function Calendar({ data, stats, today, arg, sub }) {
  const { plans, logs, journal } = data, ok = /^20\d\d-\d\d-\d\d$/.test(arg || '');
  const [sel, setSel] = useState(ok ? arg : today), box = useRef(null);
  const [view, setView] = useState(sub === 'day' ? 'day' : 'month'), [ask, setAsk] = useState(null), [draft, setDraft] = useState(null), [busy, setBusy] = useState(false), toast = useToast();
  useEffect(() => { if (ok) setSel(arg); if (sub === 'day') setView('day'); }, [arg, sub]);
  useEffect(() => setDraft(null), [sel, view, plans]);
  const m = sel.slice(0, 7), y = m.slice(0, 4), days = monthDays(m), r = rate(stats.days, days), tasks = Days.tasksOn(plans, sel);
  const step = n => { const t = n < 0 ? Days.prevMonth(m) : Days.nextMonth(m); setSel(t === today.slice(0, 7) ? today : t + '-01'); };
  const status = t => sel > today ? 'Planned' : Days.status(Days.rec(logs, sel, t.id), sel), page = journal[m]?.days?.[sel];
  const day = view === 'day', past = sel < today, blocks = dayBlocks(plans, sel), done = t => !!Days.rec(logs, sel, t.id).done, total = l => l.reduce((n, b) => n + b.end - b.start, 0);
  const from = sel === today ? Math.max(DAWN, nowMin()) : DAWN, loose = past ? [] : tasks.filter(t => !blockOf(plans, sel, t.id) && !done(t));
  // An unfinished task whose time has gone can move to later today or tomorrow, if it is planned there.
  const again = t => { const b = blockOf(plans, sel, t.id); return b && !done(t) && (past ? sel >= Days.add(today, -7) : sel === today && nowMin() >= b.end) && [today, Days.add(today, 1)].some(d => Days.tasksOn(plans, d).some(x => (x.id === t.id || x.name === t.name) && !(d === today && Days.rec(logs, d, x.id).done))); };
  const suggest = () => { const l = fill(loose, blocks, startFor(sel, today)); if (l.length) setDraft(l); if (l.length < loose.length) toast({ body: l.length ? 'Not everything fits in the time left.' : 'There is no free time left that is long enough.' }); };
  const keep = async () => {
    setBusy(true); const one = {}; for (const b of draft) one[b.id] = { start: b.start, end: b.end, remind: null, off: false };
    try { await data.merge('plan-' + m, { blocks: { [sel]: one } }); setDraft(null); } catch (e) { toast({ type: 'error', body: failure(e) }); } finally { setBusy(false); }
  };
  const yearSkips = Object.entries(stats.skips).filter(([k]) => k.startsWith(y)).reduce((a, [, n]) => a + n, 0);
  return (
    <Page title="Calendar" kanji="暦" note="Brighter days are fuller days. Choose one to see what you did." action={<>
      <SegmentedControl label="View" value={view} onChange={setView}><SegmentedControlItem value="month" label="Month" /><SegmentedControlItem value="day" label="Day schedule" /></SegmentedControl>
      {day ? <Steps what="day" label={sel === today ? 'Today' : fmt(sel, { weekday: 'short', day: 'numeric', month: 'short' })} onStep={n => setSel(Days.add(sel, n))} /> : <Steps what="month" label={fmt(m + '-01', { month: 'long', year: 'numeric' })} onStep={step} />}</>}>
      {day && <Card w={7} title="Day schedule" side={<p className="soft">All times are IST</p>}>{!data.ready ? <Loading /> : tasks.length ? <Timeline key={sel} data={data} date={sel} today={today} draft={draft || []} onAsk={setAsk} /> : <Empty title="No tasks on this day." action={!past && <Button label="Choose tasks" href="#/goals" />}>Your tasks appear here once you’ve set them for the month.</Empty>}</Card>}
      {!day && <Card w={7} title={fmt(m + '-01', { month: 'long' })} side={<p className="soft"><Pct v={r.pct} /> done, {stats.skips[m] || 0} of 2 skips used</p>}>
        <div className="month" ref={box} role="group" aria-label="Month. Use the arrow keys to move between days." onKeyDown={e => dayKeys(e, { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }, setSel, box)}>
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <span key={d} aria-hidden="true">{d}</span>)}
          {days.map(d => <button key={d} type="button" className="heat" data-day={d} data-h={heat(stats.days[d]) ?? undefined} data-s={stats.days[d]?.state} data-now={d === today || undefined} aria-pressed={d === sel} aria-label={say(stats.days, d)} tabIndex={d === sel ? 0 : -1} onClick={() => setSel(d)} style={d.endsWith('-01') ? { gridColumnStart: Days.weekday(d) + 1 } : undefined}>{+d.slice(8)}</button>)}
        </div><HeatKey />
      </Card>}
      <Card w={5} title={fmt(sel, { weekday: 'long', day: 'numeric', month: 'long' })} className={day ? 'detail by-day' : 'detail'} aria-live="polite">
        {tasks.length ? <ul className="lines">{tasks.map(t => <li key={t.id}><span><strong>{t.name}</strong><span className="meta"><Cat task={t} />{blockOf(plans, sel, t.id) && <span className="when">{span(blockOf(plans, sel, t.id))}</span>}</span>{(!past || again(t)) && <span className="line-act">{!past && !(done(t) && !blockOf(plans, sel, t.id)) && <button type="button" className="text-link" aria-label={`${blockOf(plans, sel, t.id) ? 'Change time' : 'Schedule time'} for ${t.name}`} onClick={() => setAsk({ date: sel, id: t.id })}>{blockOf(plans, sel, t.id) ? 'Change time' : 'Schedule time'}</button>}{again(t) && <button type="button" className="text-link" aria-label={`Reschedule ${t.name}`} onClick={() => setAsk({ date: sel, id: t.id, move: true })}>Reschedule</button>}{day && sel === today && !done(t) && <a className="text-link" href={'#/focus/' + t.id}>Focus</a>}</span>}</span><span className="status" data-st={status(t)}>{status(t)}</span></li>)}</ul> : <p className="soft">No tasks set for this day.</p>}
        {day && draft ? <div className="suggest"><p>These suggested times aren’t saved yet.</p><div className="row"><Button variant="primary" label="Keep these times" isLoading={busy} onClick={keep} /><Button label="Cancel" onClick={() => setDraft(null)} /></div></div>
          : day && loose.length > 0 && <div className="suggest"><Button label={blocks.length ? 'Suggest times for the rest' : 'Suggest times'} onClick={suggest} /></div>}
        {day && tasks.length > 0 && <dl className="facts"><div><dt>Planned</dt><dd>{dur(total(blocks))}</dd></div><div><dt>Planned and done</dt><dd>{dur(total(blocks.filter(b => done(b.task))))}</dd></div>{!past && <div><dt>{sel === today ? 'Free until midnight' : 'Free, 06:00 to midnight'}</dt><dd>{dur(total(gaps(blocks, from, END)))}</dd></div>}</dl>}
        {!day && tasks.length > 0 && <button type="button" className="text-link" onClick={() => setView('day')}>Open day schedule</button>}
        {stats.days[sel]?.state === 'skip' && <p>A skip was used, so your streak stayed frozen.</p>}
        {stats.days[sel]?.state === 'missed' && <p>No skips were left, so your streak started again.</p>}
        {sel <= today && <a className="text-link" href={'#/journal/' + sel}>{page ? 'Read this day’s page' : 'Write about this day'}</a>}
      </Card>
      {!day && <Card title={y} side={<div className="card-side"><p className="soft">{yearSkips} of 24 skips used. Longest streak: {plural(stats.best, 'day')}.</p><Steps what="year" label={y} onStep={n => setSel(+y + n === +today.slice(0, 4) ? today : `${+y + n}-01-01`)} /></div>}>
        <Heat days={stats.days} from={y + '-01-01'} to={y + '-12-31'} today={today} sel={sel} onPick={setSel} label={`Activity in ${y}`} />
        <ul className="skips" aria-label="Skips used each month">{Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`).map(k => <li key={k}>{fmt(k + '-01', { month: 'short' })} <strong>{stats.skips[k] || 0}/2</strong></li>)}</ul>
      </Card>}
      <ScheduleDialog ask={ask} data={data} today={today} onClose={d => { setAsk(null); if (d) setSel(d); }} />
    </Page>
  );
}
