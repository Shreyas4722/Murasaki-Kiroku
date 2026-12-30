import { useEffect, useRef, useState } from 'react';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Token } from '@astryxdesign/core/Token';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { useToast } from '@astryxdesign/core/Toast';
import ActButton from './ActButton.jsx';
import Days from './days.js';
import { Block } from './App.jsx';
import { fmt, plural } from './format.js';
import { IDEAS } from './words.js';

const planned = (plans, m) => Object.entries(plans[m]?.tasks || {}).filter(([, t]) => !t.gone && !t.to).map(([id, t]) => ({ id, ...t })).sort((a, b) => a.at - b.at);
const newId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function Row({ task, onRename, onRemove }) {
  const [name, setName] = useState(task.name), [armed, setArmed] = useState(false);
  useEffect(() => setName(task.name), [task.name]);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
  const save = () => { const n = name.trim(); if (!n) return setName(task.name); if (n !== task.name) onRename(n); };
  return (
    <HStack as="li" className="rise" gap={2} vAlign="center" onBlur={e => { if (e.target.tagName === 'INPUT') save(); }}>
      <TextInput label={`Name of ${task.name}`} isLabelHidden value={name} onChange={v => setName(v.slice(0, 60))} onEnter={save} containerStyle={{ flex: '1 1 0' }} />
      <Button label={armed ? `Confirm removing ${task.name}` : `Remove ${task.name}`} style={{ flexShrink: 0 }} variant={armed ? 'destructive' : 'ghost'} clickAction={() => armed ? onRemove() : setArmed(true)}>{armed ? 'Confirm' : 'Remove'}</Button>
    </HStack>
  );
}

export default function Plan({ plans, ready, merge, today }) {
  const now = today.slice(0, 7), next = Days.nextMonth(now);
  const [which, setWhich] = useState('now'), [draft, setDraft] = useState(''), toast = useToast();
  const m = which === 'next' ? next : now, list = planned(plans, m), prev = Days.prevMonth(m), old = planned(plans, prev);
  // Keeps a half-typed task when the page updates itself.
  const live = useRef({}); live.current = { draft, which };
  useEffect(() => { window.claude?.hot?.snapshot?.(() => live.current); window.claude?.hot?.ready?.(d => { if (d?.draft) setDraft(d.draft); if (d?.which) setWhich(d.which); }); }, []);

  const guard = async work => { try { await work(); return true; } catch { toast({ type: 'error', body: 'That didn’t save. Check your connection, then try again.' }); return false; } };
  const add = names => {
    if (!ready) return false;
    const from = which === 'now' ? Days.today() : m + '-01', tasks = {};
    names.forEach((name, i) => { tasks[newId()] = { name, from, at: Date.now() + i }; });
    return guard(() => merge('plan-' + m, { tasks }));
  };
  const submit = async () => { const n = draft.trim(); if (!n) return; const ok = await add([n]); if (ok) setDraft(''); return ok; };
  const have = list.map(t => t.name.toLowerCase()), ideas = IDEAS.filter(x => !have.includes(x.toLowerCase()));
  return (
    <Block id="plan" title="Plan" ghost={fmt(m + '-01', { month: 'short' })} panel="var(--plum)" field="var(--night)" note="These tasks repeat every day of the month. A new task counts from the day you add it." action={
      <SegmentedControl label="Month to plan" value={which} onChange={setWhich}><SegmentedControlItem value="now" label={fmt(now + '-01', { month: 'long' })} /><SegmentedControlItem value="next" label={fmt(next + '-01', { month: 'long' })} /></SegmentedControl>}>
      <VStack gap={4}>
        {list.length > 0 && <VStack as="ul" gap={2} style={{ listStyle: 'none', padding: 0, margin: 0 }}>{list.map(t => <Row key={t.id} task={t}
          onRename={name => guard(() => merge('plan-' + m, { tasks: { [t.id]: { name } } }))}
          onRemove={() => guard(() => merge('plan-' + m, { tasks: { [t.id]: t.from >= Days.today() ? { gone: true } : { to: Days.today() } } }))} />)}</VStack>}
        {ready && !list.length && old.length > 0 && <HStack><ActButton ok="Copied" label={`Copy ${plural(old.length, 'task')} from ${fmt(prev + '-01', { month: 'long' })}`} action={() => add(old.map(t => t.name))} /></HStack>}
        <HStack gap={2} vAlign="end"><TextInput label="New task" placeholder="25 push-ups" autoComplete="off" value={draft} onChange={v => setDraft(v.slice(0, 60))} onEnter={submit} containerStyle={{ flex: '1 1 0' }} /><ActButton style={{ flexShrink: 0 }} variant="primary" label="Add task" ok="Added" isDisabled={!ready} action={submit} /></HStack>
        {ready && ideas.length > 0 && <VStack gap={2}><Text color="secondary">Or pick from these:</Text><HStack gap={2} wrap="wrap">{ideas.map(x => <Token key={x} size="lg" label={x} onClick={() => add([x])} />)}</HStack></VStack>}
      </VStack>
    </Block>
  );
}
