import { useEffect, useRef, useState } from 'react';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Grid } from '@astryxdesign/core/Grid';
import { Card } from '@astryxdesign/core/Card';
import { Text } from '@astryxdesign/core/Text';
import { Heading } from '@astryxdesign/core/Heading';
import { Button } from '@astryxdesign/core/Button';
import { Icon } from '@astryxdesign/core/Icon';
import { Token } from '@astryxdesign/core/Token';
import Days from './days.js';
import { Block } from './App.jsx';
import { fmt, plural, TONE } from './format.js';

const LOOK = {
  complete: { background: 'var(--blush)', color: 'var(--night)', fontWeight: 600 },
  skip: { borderStyle: 'dashed', borderColor: 'var(--color-text-secondary)', color: 'var(--color-text-primary)' },
  missed: { background: 'var(--color-background-gray)', color: 'var(--color-text-primary)', textDecoration: 'line-through' },
};
const cell = (state, isToday, isSel) => ({
  aspectRatio: '1', width: '100%', padding: 0, display: 'grid', placeItems: 'center', font: 'inherit', fontVariantNumeric: 'tabular-nums', cursor: 'pointer',
  border: 'var(--border-width) solid transparent', borderRadius: 'var(--radius-element)', background: 'none', color: 'var(--color-text-secondary)', ...LOOK[state],
  ...(isToday && { borderStyle: 'solid', borderWidth: '3px', borderColor: 'var(--color-accent)', fontWeight: 600, color: LOOK[state]?.color || 'var(--color-text-primary)' }),
  ...(isSel && { boxShadow: '0 0 0 2px var(--deep), 0 0 0 4px var(--blush)' }),
});
const Key = ({ state, label, now }) => <HStack gap={2} vAlign="center"><Text type="supporting" as="span"><span aria-hidden="true" style={{ ...cell(state, now), width: 'var(--spacing-6)', cursor: 'default' }}>1</span></Text><Text type="supporting">{label}</Text></HStack>;

export default function Year({ plans, logs, stats, today }) {
  const [year, setYear] = useState(+today.slice(0, 4)), [sel, setSel] = useState(today), box = useRef(null);
  const [small, setSmall] = useState(() => matchMedia('(max-width: 700px)').matches);
  useEffect(() => { const m = matchMedia('(max-width: 700px)'), f = () => setSmall(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  useEffect(() => { const b = box.current?.firstElementChild, m = b?.querySelector(`[data-month="${today.slice(0, 7)}"]`); if (small && m) b.scrollLeft = m.offsetLeft - b.offsetLeft; }, [small, year]);

  const used = Object.entries(stats.skips).filter(([m]) => m.startsWith(year)).reduce((a, [, n]) => a + n, 0);
  const say = d => ({ complete: 'All tasks done', skip: 'Skip used, streak frozen', missed: 'Missed, streak reset', open: 'In progress' }[stats.days[d]?.state] || (d > today && Days.tasksOn(plans, d).length ? 'Planned' : 'No tasks set'));
  const choose = d => { setSel(d); setYear(+d.slice(0, 4)); };
  const onKey = e => {
    const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], d = e.target.dataset.day;
    if (!n || !d) return;
    e.preventDefault(); const t = Days.add(d, n); choose(t);
    requestAnimationFrame(() => box.current.querySelector(`[data-day="${t}"]`)?.focus());
  };
  const tab = sel.startsWith(year) ? sel : year + '-01-01';
  const month = i => {
    const ym = `${year}-${String(i + 1).padStart(2, '0')}`, cells = [];
    for (let d = ym + '-01'; d.startsWith(ym); d = Days.add(d, 1)) cells.push(
      <button key={d} type="button" className="day" data-state={stats.days[d]?.state} data-day={d} tabIndex={d === tab ? 0 : -1} aria-pressed={d === sel} aria-label={`${fmt(d, { day: 'numeric', month: 'long' })}: ${say(d)}`} onClick={() => choose(d)}
        style={{ ...cell(stats.days[d]?.state, d === today, d === sel), ...(d.endsWith('-01') && { gridColumnStart: Days.weekday(d) + 1 }) }}>{+d.slice(8)}</button>);
    return (
      <VStack key={ym} gap={2} className={small ? undefined : 'rise'} data-month={ym} style={small ? { flex: '0 0 88%', scrollSnapAlign: 'start' } : undefined}>
        <HStack hAlign="between" vAlign="center"><Heading level={3}>{fmt(ym + '-01', { month: 'long' })}</Heading><Text type="supporting" color="secondary">{stats.skips[ym] || 0} of 2 skips</Text></HStack>
        <Text type="supporting" as="div"><Grid columns={7} gap={1}>{cells}</Grid></Text>
      </VStack>
    );
  };
  const months = Array.from({ length: 12 }, (_, i) => month(i)), tasks = Days.tasksOn(plans, sel);
  return (
    <Block id="calendar" title="Year" ghost={String(year).slice(2)} panel="var(--wine)" field="var(--deep)" note={`${used} of 24 skips used in ${year}. Longest streak: ${plural(stats.best, 'day')}.`}
      action={<HStack gap={2} vAlign="center"><Button label="Previous year" isIconOnly icon={<Icon icon="chevronLeft" />} onClick={() => setYear(year - 1)} /><Text weight="semibold" hasTabularNumbers>{year}</Text><Button label="Next year" isIconOnly icon={<Icon icon="chevronRight" />} onClick={() => setYear(year + 1)} /></HStack>}>
      <HStack gap={4} wrap="wrap"><Key state="complete" label="All done" /><Key state="skip" label="Skip used" /><Key state="missed" label="Missed" /><Key now label="Today" /></HStack>
      <Card><VStack gap={4}>
        <HStack gap={4} vAlign="center" wrap="wrap"><Heading level={3}>{fmt(sel, { weekday: 'long', day: 'numeric', month: 'long' })}</Heading><Text color="secondary">{say(sel)}</Text></HStack>
        {tasks.length > 0 && <HStack gap={4} wrap="wrap">{tasks.map(t => { const s = sel > today ? 'Planned' : Days.status(Days.rec(logs, sel, t.id), sel); return <HStack key={t.id} gap={2} vAlign="center"><Text wordBreak="break-word">{t.name}</Text><Token size="sm" label={s} color={TONE[s]} /></HStack>; })}</HStack>}
      </VStack></Card>
      <div ref={box} onKeyDown={onKey} role="group" aria-label="Year calendar. Use the arrow keys to move between days.">
        {small ? <HStack gap={6} isScrollable padding={2} style={{ scrollSnapType: 'x mandatory' }}>{months}</HStack> : <Grid columns={{ minWidth: 200, max: 3 }} gap={6}>{months}</Grid>}
      </div>
    </Block>
  );
}
