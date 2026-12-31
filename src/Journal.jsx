/* The journal: a page a day, a review each week, and a summary each month. */
import { useEffect, useRef, useState } from 'react';
import { TextArea } from '@astryxdesign/core/TextArea';
import Days from './days.js';
import { Card, Loading, Meter, Page, Pct, Steps, WeekBars, WeekGoals } from './parts.jsx';
import { FIELDS, MOODS, monday, month, week, written } from './stats.js';
import { TimeTable } from './Time.jsx';
import { compare } from './time.js';
import { failure } from './useGoals.js';
import { fmt, plural } from './format.js';

const HINT = { well: 'The small wins count too.', hard: 'What got in the way?', learned: 'Something to remember.', note: 'One line is enough.' };
const Tabs = ({ at }) => <nav className="tabs" aria-label="Journal">{[['', 'Day'], ['week', 'Week'], ['month', 'Month']].map(([k, l]) => <a key={k} href={'#/journal' + (k && '/' + k)} aria-current={at === k ? 'page' : undefined}>{l}</a>)}</nav>;

// Saves by itself shortly after you stop typing, and when you leave the page.
function DayPage({ day, saved, merge }) {
  const [draft, setDraft] = useState({}), [state, setState] = useState(''), live = useRef(draft), timer = useRef(0); live.current = draft;
  const save = async () => {
    clearTimeout(timer.current); const sent = live.current; if (!Object.keys(sent).length) return;
    setState('Saving…');
    try { await merge('journal-' + day.slice(0, 7), { days: { [day]: sent } }); setDraft(d => Object.fromEntries(Object.entries(d).filter(([k, v]) => v !== sent[k]))); setState('Saved'); }
    catch (e) { setState(failure(e)); }
  };
  const put = (k, v) => { live.current = { ...live.current, [k]: v }; setDraft(live.current); setState(''); clearTimeout(timer.current); timer.current = setTimeout(save, k === 'mood' ? 0 : 1000); };
  useEffect(() => {
    const warn = e => { if (Object.keys(live.current).length) { save(); e.preventDefault(); } };
    addEventListener('beforeunload', warn); return () => { removeEventListener('beforeunload', warn); save(); };
  }, []);
  const v = k => draft[k] ?? saved?.[k], bad = state && !/^Sav/.test(state);
  return (
    <div className="sheet" onBlur={save}>
      <div className="moods" role="radiogroup" aria-label="Mood">{MOODS.map((l, i) => <button type="button" key={l} role="radio" aria-checked={v('mood') === i + 1} onClick={() => put('mood', i + 1)}><i style={{ '--m': (i + 1) * 20 + '%' }} />{l}</button>)}</div>
      {FIELDS.map(([k, l]) => <TextArea key={k} label={l} placeholder={HINT[k]} rows={k === 'note' ? 5 : 3} htmlMaxLength={1000} value={v(k) || ''} onChange={x => put(k, x)} width="100%" />)}
      <p className="soft" role="status">{state || (Object.keys(draft).length ? 'Not saved yet' : 'Saves as you write')} {bad && <button type="button" className="text-link" onClick={save}>Try again</button>}</p>
    </div>
  );
}

function Week({ data, stats, today }) {
  const { plans, logs, journal, merge, ready } = data, here = monday(today), [mon, setMon] = useState(here);
  const w = week(plans, logs, stats, mon), name = d => d ? fmt(d, { weekday: 'long' }) : '–', move = w.to === null ? null : w.to - w.from, spentOn = compare(plans, logs, Array.from({ length: 7 }, (_, i) => Days.add(mon, i)).filter(d => d <= today));
  return (
    <Page title="Weekly review" kanji="週" note={`${fmt(mon, { day: 'numeric', month: 'long' })} to ${fmt(Days.add(mon, 6), { day: 'numeric', month: 'long' })}`} action={<><Tabs at="week" /><Steps what="week" label={mon === here ? 'This week' : fmt(mon, { day: 'numeric', month: 'short' })} stop={mon >= here} onStep={n => setMon(Days.add(mon, 7 * n))} /></>}>
      <Card w={5} title="Completed"><p className="num"><Pct v={w.pct} /></p><p className="soft">{w.total ? `${w.done} of ${w.total} tasks` : 'No finished days yet'}{w.skips ? `, ${plural(w.skips, 'skip')} used` : ''}</p></Card>
      <Card w={7} title="Day by day"><WeekBars days={stats.days} mon={mon} today={today} /></Card>
      <Card w={5} title="How it went"><dl className="facts">
        <div><dt>Best day</dt><dd>{w.even ? 'Every day alike' : name(w.best)}</dd></div><div><dt>Hardest day</dt><dd>{name(w.worst)}</dd></div>
        <div><dt>Most consistent</dt><dd>{w.cat ? `${w.cat.key}, ${w.cat.pct}%` : '–'}</dd></div>
        <div><dt>Streak</dt><dd>{move === null ? '–' : `${w.from} to ${w.to} ${w.to === 1 ? 'day' : 'days'}`}</dd></div></dl></Card>
      <Card w={7} title={mon === here ? 'Goals for next week' : 'Goals for the following week'}><WeekGoals key={mon} journal={journal} merge={merge} mon={Days.add(mon, 7)} ready={ready} /></Card>
      {spentOn.length > 0 && <Card title={mon === here ? 'Your time so far this week' : 'Your time this week'}><TimeTable what="Category" rows={spentOn} /></Card>}
    </Page>
  );
}

function Month({ data, stats, today }) {
  const { plans, logs, journal } = data, here = today.slice(0, 7), [m, setM] = useState(here), s = month(plans, logs, stats, journal, m);
  return (
    <Page title="Monthly summary" kanji="月" note={fmt(m + '-01', { month: 'long', year: 'numeric' })} action={<><Tabs at="month" /><Steps what="month" label={fmt(m + '-01', { month: 'short', year: 'numeric' })} stop={m >= here} onStep={n => setM(n < 0 ? Days.prevMonth(m) : Days.nextMonth(m))} /></>}>
      <Card className="summary">{s.lines.length ? s.lines.map((l, i) => i ? <p key={l}>{l}</p> : <h2 key={l}>{l}</h2>) : <h2>This month is still a blank page.</h2>}{s.pct !== null && <Meter value={s.pct} label={`${s.pct}% complete`} />}</Card>
      <Card title="Pages">{s.pages.length ? <ul className="pages">{s.pages.map(([d, p]) => <li key={d}><a href={'#/journal/' + d}><strong>{fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })}</strong><span className="soft">{MOODS[p.mood - 1]}</span><span className="cut">{FIELDS.map(([f]) => p[f]).find(x => x?.trim())}</span></a></li>)}</ul> : <p className="soft">Pages you write will be listed here.</p>}</Card>
    </Page>
  );
}

export default function Journal({ data, stats, today, arg }) {
  if (arg === 'week') return <Week {...{ data, stats, today }} />;
  if (arg === 'month') return <Month {...{ data, stats, today }} />;
  const day = /^20\d\d-\d\d-\d\d$/.test(arg || '') && arg <= today ? arg : today, saved = data.journal[day.slice(0, 7)]?.days?.[day], recent = Object.entries(data.journal).flatMap(([, m]) => Object.entries(m.days || {})).filter(([d, p]) => written(p) && d !== day).sort((a, b) => a[0] < b[0] ? 1 : -1).slice(0, 5);
  const list = Days.tasksOn(data.plans, day), done = list.filter(t => Days.rec(data.logs, day, t.id).done);
  return (
    <Page title="Journal" kanji="日記" note={fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })} action={<><Tabs at="" /><Steps what="day" label={day === today ? 'Today' : fmt(day, { day: 'numeric', month: 'short' })} stop={day >= today} onStep={n => { location.hash = '#/journal/' + Days.add(day, n); }} /></>}>
      <Card w={8}>{data.ready ? <DayPage key={day} day={day} saved={saved} merge={data.merge} /> : <Loading />}</Card>
      <div className="c4 stack">
        <Card title="Done this day">{done.length ? <ul className="lines">{done.map(t => <li key={t.id}>{t.name}</li>)}</ul> : <p className="soft">{list.length ? 'Nothing finished yet.' : 'No tasks set.'}</p>}</Card>
        <Card title="Earlier pages">{recent.length ? <ul className="lines">{recent.map(([d, p]) => <li key={d}><a href={'#/journal/' + d}>{fmt(d, { day: 'numeric', month: 'long' })}</a><span className="soft">{MOODS[p.mood - 1]}</span></li>)}</ul> : <p className="soft">Your earlier pages will appear here.</p>}</Card>
      </div>
    </Page>
  );
}
