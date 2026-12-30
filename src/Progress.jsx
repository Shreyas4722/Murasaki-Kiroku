import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { VStack } from '@astryxdesign/core/VStack';
import { Card } from '@astryxdesign/core/Card';
import { Text } from '@astryxdesign/core/Text';
import { Collapsible } from '@astryxdesign/core/Collapsible';
import { Table } from '@astryxdesign/core/Table';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import Days from './days.js';
import { Block } from './App.jsx';
import { fmt } from './format.js';

const NOTE = { day: 'Share of tasks done each day, last 30 days.', week: 'Share of tasks done each week, last 12 weeks.', month: 'Share of tasks done each month, last 12 months.' };
const Tip = ({ active, payload }) => active && payload?.[0] ? <Card padding={2} elevation="med"><Text type="supporting">{payload[0].payload.name}: {payload[0].payload.said}</Text></Card> : null;

export default function Progress({ days }) {
  const [range, setRange] = useState('day');
  const name = d => range === 'month' ? fmt(d, { month: 'long', year: 'numeric' }) : (range === 'week' ? 'Week of ' : '') + fmt(d, { day: 'numeric', month: 'short' });
  const data = Days.series(days, range).map(p => ({ id: p.from, pct: p.pct, name: name(p.from), tick: fmt(p.from, range === 'month' ? { month: 'short' } : { day: 'numeric', month: 'short' }), said: p.pct === null ? 'No tasks set' : `${p.pct}%, ${p.done} of ${p.total} tasks done` }));
  const rows = data.filter(p => p.pct !== null).reverse();
  const axis = { fill: 'var(--color-text-secondary)', fontSize: 12 };
  return (
    <Block id="progress" title="Progress" ghost="%" panel="var(--mist)" on="var(--night)" field="var(--blush)" light note={NOTE[range]} action={
      <SegmentedControl label="Show progress by" value={range} onChange={setRange}><SegmentedControlItem value="day" label="Day" /><SegmentedControlItem value="week" label="Week" /><SegmentedControlItem value="month" label="Month" /></SegmentedControl>}>
      <VStack className="chart" height={300} role="img" aria-label={NOTE[range] + ' The table below has every value.'}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--color-border)" />
            <XAxis dataKey="id" tickFormatter={id => data.find(p => p.id === id)?.tick} tick={axis} tickLine={false} axisLine={{ stroke: 'var(--color-border-emphasized)' }} minTickGap={24} />
            <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={v => v + '%'} tick={axis} tickLine={false} axisLine={false} width={44} />
            <Tooltip content={<Tip />} cursor={{ fill: 'var(--color-overlay-hover)' }} />
            <Bar dataKey="pct" fill="var(--color-accent)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </VStack>
      <Collapsible trigger="Show as a table" defaultIsOpen={false}>
        {rows.length ? <Table data={rows} idKey="id" columns={[{ key: 'name', header: { day: 'Day', week: 'Week', month: 'Month' }[range] }, { key: 'said', header: 'Done' }]} /> : <Text color="secondary">Your first day will appear here.</Text>}
      </Collapsible>
    </Block>
  );
}
