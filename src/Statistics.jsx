import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Collapsible } from '@astryxdesign/core/Collapsible';
import { Table } from '@astryxdesign/core/Table';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import Days from './days.js';
import { Button } from '@astryxdesign/core/Button';
import { Card, Empty, Loading, Page, Pct } from './parts.jsx';
import { CATS, catOf, effort, groups, levelOf, rate } from './stats.js';
import { TimeTable } from './Time.jsx';
import { compare } from './time.js';
import { ENOUGH, NEED, WINDOW, patterns, score, trend } from './insights.js';
import { fmt, plural } from './format.js';

const NOTE = { day: 'Last 30 days', week: 'Last 12 weeks', month: 'Last 12 months' };
const Tip = ({ active, payload }) => active && payload?.[0] ? <div className="tip"><strong>{payload[0].payload.name}</strong><span>{payload[0].payload.said}</span></div> : null;
const Bars = ({ rows, empty }) => rows.length ? <ul className="bars">{rows.map(r => <li key={r.key} data-cat={CATS.includes(r.key) ? r.key : undefined} title={`${r.key}: ${r.done} of ${r.total} done`}><span>{r.label || r.key}</span><div><i style={{ width: r.pct + '%' }} /></div><strong>{r.pct}%</strong><span className="soft">{r.done} of {r.total}</span></li>)}</ul> : <p className="soft">{empty}</p>;

function Consistency({ data, stats, today }) {
  const s = score(data, stats, today), past = trend(data, stats, today), known = past.filter(p => p.score !== null), was = known.at(-5), move = known.length > 4 ? s.score - was.score : null;
  return <Card w={5} title="Consistency score" side={<p className="soft">Last {WINDOW} days</p>}>
    {s.score === null ? <p className="soft">Your score appears after {NEED} full days. {plural(s.need, 'day')} to go.</p> : <>
      <p className="num">{s.score}<small> of 100</small></p>{move !== null && <p>{move > 0 ? `Up ${move} from four weeks ago.` : move < 0 ? `Down ${-move} from four weeks ago.` : 'The same as four weeks ago.'}</p>}
      {known.length > 1 && <ol className="spark" aria-label="Score at the end of each week">{past.map(p => <li key={p.d} title={p.score === null ? undefined : `${fmt(p.d, { day: 'numeric', month: 'short' })}: ${p.score}`} data-now={p.d === today || undefined}><i style={{ height: (p.score ?? 0) + '%' }} /><span className="sr">{p.score === null ? 'No score yet' : `${fmt(p.d, { day: 'numeric', month: 'long' })}: ${p.score}`}</span></li>)}</ol>}
      <dl className="facts">{s.parts.map(p => <div key={p.name}><dt>{p.name}</dt><dd>{p.pct}%</dd></div>)}</dl>
      <p className="soft">One missed day only moves it a little. Days you showed up are days with at least half your tasks done.</p></>}</Card>;
}
function Patterns({ data, stats, today }) {
  const { list, days } = patterns(data, stats, today);
  return <Card w={7} title="Patterns" side={<p className="soft">Last 90 days</p>}>
    {days < ENOUGH ? <p className="soft">Patterns need about three weeks of days to be worth trusting. You have {days} of {ENOUGH}.</p>
      : list.length ? <><ul className="patterns">{list.map(p => <li key={p.text}><strong>{p.text}</strong><p className="soft">{p.proof}</p></li>)}</ul><p className="soft">These are things that happen together in your records, not proof that one causes the other.</p></>
      : <p className="soft">No clear patterns yet. Your days are too alike, or too mixed, to say anything honestly.</p>}</Card>;
}

export default function Statistics({ data, stats, today }) {
  const { plans, logs } = data, [range, setRange] = useState('day'), none = 'Finish your first full day to see this.';
  const name = d => range === 'month' ? fmt(d, { month: 'long', year: 'numeric' }) : (range === 'week' ? 'Week of ' : '') + fmt(d, { day: 'numeric', month: 'short' });
  const series = Days.series(stats.days, range), start = series[0].from, list = Object.keys(stats.days).filter(d => d >= start && d <= today && stats.days[d].state !== 'rest');
  const points = series.map(p => ({ id: p.from, pct: p.pct, name: name(p.from), tick: fmt(p.from, range === 'month' ? { month: 'short' } : { day: 'numeric', month: 'short' }), said: p.pct === null ? range === 'day' && stats.days[p.from]?.state === 'rest' ? 'Rest day' : 'No tasks set' : `${p.pct}%, ${p.done} of ${p.total} tasks done` }));
  const r = rate(stats.days, list), e = effort(plans, logs, list), times = compare(plans, logs, list), full = list.filter(d => stats.days[d].state === 'complete').length;
  const by = (f, order) => groups(plans, logs, stats.days, list, f).sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  const cats = by(catOf, CATS), levels = by(levelOf, ['easy', 'medium', 'hard']).map(x => ({ ...x, label: x.key[0].toUpperCase() + x.key.slice(1) }));
  const days = by((t, d) => fmt(d, { weekday: 'long' }), ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']), axis = { fill: 'var(--soft)', fontSize: 12 };
  if (!Object.keys(stats.days).length) return <Page title="Statistics" kanji="統計"><Card>{data.ready ? <Empty title="Nothing to count yet." action={<Button label="Choose tasks" href="#/goals" />}>Your charts begin with your first day of tasks.</Empty> : <Loading />}</Card></Page>;
  return (
    <Page title="Statistics" kanji="統計" note={NOTE[range]} action={<SegmentedControl label="Show progress by" value={range} onChange={setRange}><SegmentedControlItem value="day" label="Day" /><SegmentedControlItem value="week" label="Week" /><SegmentedControlItem value="month" label="Month" /></SegmentedControl>}>
      <Consistency {...{ data, stats, today }} /><Patterns {...{ data, stats, today }} />
      <dl className="tiles c12"><div><dt>Completion</dt><dd><Pct v={r.pct} /></dd><p>{r.done} of {r.total} tasks</p></div><div><dt>Full days</dt><dd>{full}</dd><p>of {list.length} planned</p></div><div><dt>Effort points</dt><dd>{e.done}</dd><p>Easy 1, medium 2, hard 3</p></div></dl>
      <Card title="Share of tasks done">
        <div className="chart" role="img" aria-label={`Share of tasks done, ${NOTE[range].toLowerCase()}. The table below has every value.`}>
          <ResponsiveContainer width="100%" height="100%"><BarChart data={points} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey="id" tickFormatter={id => points.find(p => p.id === id)?.tick} tick={axis} tickLine={false} axisLine={{ stroke: 'var(--edge)' }} minTickGap={24} />
            <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={v => v + '%'} tick={axis} tickLine={false} axisLine={false} width={44} /><Tooltip content={<Tip />} cursor={{ fill: 'var(--line)' }} />
            <Bar dataKey="pct" fill="var(--glow)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} /></BarChart></ResponsiveContainer>
        </div>
        <Collapsible trigger="Show as a table" defaultIsOpen={false}>{points.some(p => p.pct !== null) ? <Table data={points.filter(p => p.pct !== null).reverse()} idKey="id" columns={[{ key: 'name', header: { day: 'Day', week: 'Week', month: 'Month' }[range] }, { key: 'said', header: 'Done' }]} /> : <p className="soft">Your first day will appear here.</p>}</Collapsible>
      </Card>
      <Card w={6} title="By category"><Bars rows={cats} empty={none} /></Card><Card w={6} title="By difficulty"><Bars rows={levels} empty={none} /></Card>
      {times.length > 0 && <Card title="Planned and actual time"><TimeTable what="Category" rows={times} /></Card>}
      <Card title="By weekday"><Bars rows={days} empty={none} /></Card>
    </Page>
  );
}
