import { useEffect, useRef, useState } from 'react';
import Days from './days.js';
import { Card, Cat, Heat, HeatKey, Page, Pct, Steps, dayKeys, say } from './parts.jsx';
import { heat, monthDays, rate } from './stats.js';
import { fmt, plural } from './format.js';

export default function Calendar({ data, stats, today, arg }) {
  const { plans, logs, journal } = data, ok = /^20\d\d-\d\d-\d\d$/.test(arg || '');
  const [sel, setSel] = useState(ok ? arg : today), box = useRef(null);
  useEffect(() => { if (ok) setSel(arg); }, [arg]);
  const m = sel.slice(0, 7), y = m.slice(0, 4), days = monthDays(m), r = rate(stats.days, days), tasks = Days.tasksOn(plans, sel);
  const step = n => { const t = n < 0 ? Days.prevMonth(m) : Days.nextMonth(m); setSel(t === today.slice(0, 7) ? today : t + '-01'); };
  const status = t => sel > today ? 'Planned' : Days.status(Days.rec(logs, sel, t.id), sel), page = journal[m]?.days?.[sel];
  const yearSkips = Object.entries(stats.skips).filter(([k]) => k.startsWith(y)).reduce((a, [, n]) => a + n, 0);
  return (
    <Page title="Calendar" kanji="暦" note="Brighter days are fuller days. Choose one to see what you did." action={<Steps what="month" label={fmt(m + '-01', { month: 'long', year: 'numeric' })} onStep={step} />}>
      <Card w={7} title={fmt(m + '-01', { month: 'long' })} side={<p className="soft"><Pct v={r.pct} /> done, {stats.skips[m] || 0} of 2 skips used</p>}>
        <div className="month" ref={box} role="group" aria-label="Month. Use the arrow keys to move between days." onKeyDown={e => dayKeys(e, { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }, setSel, box)}>
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <span key={d} aria-hidden="true">{d}</span>)}
          {days.map(d => <button key={d} type="button" className="heat" data-day={d} data-h={heat(stats.days[d]) ?? undefined} data-s={stats.days[d]?.state} data-now={d === today || undefined} aria-pressed={d === sel} aria-label={say(stats.days, d)} tabIndex={d === sel ? 0 : -1} onClick={() => setSel(d)} style={d.endsWith('-01') ? { gridColumnStart: Days.weekday(d) + 1 } : undefined}>{+d.slice(8)}</button>)}
        </div><HeatKey />
      </Card>
      <Card w={5} title={fmt(sel, { weekday: 'long', day: 'numeric', month: 'long' })} className="detail" aria-live="polite">
        {tasks.length ? <ul className="lines">{tasks.map(t => <li key={t.id}><span><strong>{t.name}</strong><Cat task={t} /></span><span className="status" data-st={status(t)}>{status(t)}</span></li>)}</ul> : <p className="soft">No tasks set for this day.</p>}
        {stats.days[sel]?.state === 'skip' && <p>A skip was used, so your streak stayed frozen.</p>}
        {stats.days[sel]?.state === 'missed' && <p>No skips were left, so your streak started again.</p>}
        {sel <= today && <a className="text-link" href={'#/journal/' + sel}>{page ? 'Read this day’s page' : 'Write about this day'}</a>}
      </Card>
      <Card title={y} side={<div className="card-side"><p className="soft">{yearSkips} of 24 skips used. Longest streak: {plural(stats.best, 'day')}.</p><Steps what="year" label={y} onStep={n => setSel(+y + n === +today.slice(0, 4) ? today : `${+y + n}-01-01`)} /></div>}>
        <Heat days={stats.days} from={y + '-01-01'} to={y + '-12-31'} today={today} sel={sel} onPick={setSel} label={`Activity in ${y}`} />
        <ul className="skips" aria-label="Skips used each month">{Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`).map(k => <li key={k}>{fmt(k + '-01', { month: 'short' })} <strong>{stats.skips[k] || 0}/2</strong></li>)}</ul>
      </Card>
    </Page>
  );
}
