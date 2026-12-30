import { useEffect, useState } from 'react';
import { AppShell } from '@astryxdesign/core/AppShell';
import { TopNav, TopNavHeading, TopNavItem } from '@astryxdesign/core/TopNav';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Icon } from '@astryxdesign/core/Icon';
import { Token } from '@astryxdesign/core/Token';
import { Banner } from '@astryxdesign/core/Banner';
import { Dialog } from '@astryxdesign/core/Dialog';
import { Divider } from '@astryxdesign/core/Divider';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { useToast } from '@astryxdesign/core/Toast';
import { FireIcon } from '@heroicons/react/24/solid';
import { Theme } from '@astryxdesign/core/theme';
import { themes, defaultThemeSlug } from './astryx-themes';
import Days from './days.js';
import Dial from './Dial.jsx';
import useParallax from './useParallax.js';
import useGoals from './useGoals.js';
import Year from './Year.jsx';
import Progress from './Progress.jsx';
import Plan from './Plan.jsx';
import { fmt, clock, plural, TONE } from './format.js';
import { quoteFor, streakLine, PRAISE, PUSH, pick } from './words.js';

// The headline as separate letters. Screen readers get the plain sentence from aria-label.
const LINES = [['Make', -.065], ['today', -.012], ['count.', -.03]]; // second value lines the first letter up with the margin
function Headline() {
  let i = 0;
  return <h1 data-depth=".08" aria-label="Welcome. Make today count."><span aria-hidden="true"><span className="hello">Welcome.</span><span className="big">{LINES.map(([w, x]) => <span className="line" key={w} style={{ marginLeft: x + 'em' }}>{[...w].map(c => <i key={i} style={{ '--i': i++ }}>{c}</i>)}</span>)}</span></span></h1>;
}

export function Block({ id, title, note, ghost, action, panel, on, field, light, children }) {
  const body = <VStack gap={6}>{action && <HStack hAlign="start">{action}</HStack>}{children}</VStack>;
  return (
    <section className="block" id={id} style={{ '--f': field }} aria-labelledby={id + '-t'}>
      <div className="panel" style={{ '--p': panel, '--on': on }}>
        <span className="ghost" aria-hidden="true" data-depth="-.14">{ghost}</span>
        <div><h2 className="big" id={id + "-t"}>{title}</h2>{note && <p>{note}</p>}</div>
      </div>
      {light ? <Theme theme={themes[defaultThemeSlug]} mode="light" className="themed"><div className="field">{body}</div></Theme> : <div className="field">{body}</div>}
    </section>
  );
}

function TaskRow({ task, rec, today, saving, failed, onSet }) {
  const st = Days.status(rec, today), done = !!rec.done, on = !done && !!rec.started;
  const note = saving ? 'Saving…' : failed ? 'Didn’t save. Try again.' : done ? `Done at ${clock(rec.done)}` : on ? `Started at ${clock(rec.started)}` : 'Not started';
  return (
    <HStack hAlign="between" vAlign="center" gap={4} wrap="wrap" paddingBlock={4}>
      <VStack gap={1}>
        <HStack gap={2} vAlign="center" wrap="wrap"><Text weight="semibold" wordBreak="break-word">{task.name}</Text><Token size="sm" label={st} color={TONE[st]} /></HStack>
        <Text type="supporting" color={failed ? 'primary' : 'secondary'}><span role="status">{note}</span></Text>
      </VStack>
      <SegmentedControl label={`Status of ${task.name}`} value={done ? 'done' : on ? 'on' : 'pending'} onChange={v => onSet(task.id, v)}>
        <SegmentedControlItem value="pending" label="Pending" />
        <SegmentedControlItem value="on" label="On it" />
        <SegmentedControlItem value="done" label="Done" />
      </SegmentedControl>
    </HStack>
  );
}

function celebrate() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const host = document.createElement('div'); // sits above the dialog
  host.popover = 'manual'; host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;margin:0;padding:0;border:0;background:none;overflow:hidden;pointer-events:none';
  document.querySelector('dialog[open]')?.parentElement.append(host); host.showPopover?.(); setTimeout(() => host.remove(), 4500);
  const colors = ['#d42a5f', '#faf5f7', '#472538', '#eadde3'];
  for (let i = 0; i < 60; i++) {
    const b = document.createElement('i');
    b.style.cssText = `position:fixed;top:-1rem;left:${Math.random() * 100}%;width:.5rem;height:1rem;border-radius:var(--radius-inner,2px);pointer-events:none;background:${colors[i % 4]}`;
    host.append(b);
    b.animate([{ transform: 'none' }, { transform: `translate(${Math.random() * 160 - 80}px,110vh) rotate(${Math.random() * 900}deg)` }],
      { duration: 1800 + Math.random() * 1600, delay: Math.random() * 500, fill: 'both' });
  }
}

export default function App({ store, account }) {
  const { plans, logs, ready, problem, merge } = useGoals(store);
  const [, tick] = useState(0), [saving, setSaving] = useState(''), [failed, setFailed] = useState(''), [party, setParty] = useState('');
  const toast = useToast();
  useParallax();
  // Keeps the clock, the 2-hour limit and the midnight reset current.
  useEffect(() => {
    const t = () => { if (!document.hidden) tick(n => n + 1); }, i = setInterval(t, 15000);
    document.addEventListener('visibilitychange', t);
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', t); };
  }, []);

  const today = Days.today(), stats = Days.evaluate(plans, logs), list = Days.tasksOn(plans, today);
  const done = list.filter(t => Days.rec(logs, today, t.id).done).length;
  const left = Days.SKIPS - (stats.skips[today.slice(0, 7)] || 0);
  const ms = Days.untilReset(), hrs = Math.floor(ms / 36e5), mins = Math.floor(ms % 36e5 / 6e4);

  async function setStatus(id, what) {
    const d = Days.today(), r = Days.rec(logs, d, id), now = Date.now();
    if (saving || !ready || !Days.tasksOn(plans, d).some(t => t.id === id)) return tick(n => n + 1);
    const next = what === 'pending' ? { started: null, done: null } : what === 'on' ? { started: r.started || now, done: null } : { started: r.started || null, done: now };
    setSaving(id); setFailed('');
    try { await merge('log-' + d.slice(0, 7), { days: { [d]: { [id]: next } } }); }
    catch { setFailed(id); toast({ type: 'error', body: 'That didn’t save. Check your connection, then try again.' }); return; }
    finally { setSaving(''); }
    if (what !== 'done') return;
    const all = Days.tasksOn(plans, d).every(t => t.id === id || Days.rec(logs, d, t.id).done);
    if (!all) return toast({ body: `${pick(PRAISE)} ${pick(PUSH)}` });
    setParty(`Every task for today is complete. Your streak is now ${plural(stats.streak + 1, 'day')}. ${pick(PUSH)}`);
    setTimeout(() => celebrate(), 50);
  }

  const nav = [['Today', '#today'], ['Calendar', '#calendar'], ['Progress', '#progress'], ['Plan', '#plan']];
  return (
    <AppShell height="auto" topNav={
      <TopNav heading={<TopNavHeading heading="Murasaki Kiroku" headingHref="#top" />}
        startContent={nav.map(([label, href]) => <TopNavItem key={href} label={label} href={href} />)}
        endContent={<HStack gap={4} vAlign="center"><HStack gap={1} vAlign="center"><Icon icon={FireIcon} size="sm" color="secondary" style={stats.streak && !stats.frozen ? { color: 'var(--rasp)' } : undefined} /><Text weight="semibold" hasTabularNumbers>{plural(stats.streak, 'day')}{stats.frozen ? ', frozen' : ''}</Text></HStack>{account}</HStack>} />
    }>
      <section className="hero" id="top">
        <div className="sky" data-depth=".45" aria-hidden="true"><div className="beam" /></div>
        <Headline />
        <Dial date={today} marks={list.length ? list.map(t => { const r = Days.rec(logs, today, t.id); return r.done ? 'done' : r.started ? 'on' : 'off'; }) : ['off', 'off', 'off', 'off']} />
        <div className="vignette" />
        <div className="lead"><p>{quoteFor(today)}</p><Button variant="primary" size="lg" label="Open today’s tasks" href="#today" endContent={<span className="arrow" aria-hidden="true">↓</span>} /></div>
      </section>
      {problem && <Banner container="section" status="warning" title={problem} />}

      <Block id="today" title="Today" ghost={list.length ? `${done}/${list.length}` : +today.slice(8)} panel="var(--rasp)" field="var(--night)" note={ready ? `${fmt(today, { weekday: 'long', day: 'numeric', month: 'long' })}. ${hrs} h ${mins} min left before the day resets.` : problem ? '' : 'Loading your tasks…'}>
        {list.length ? <VStack as="ul" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {list.map((t, i) => <VStack as="li" key={t.id} className="rise">{i > 0 && <Divider />}<TaskRow task={t} rec={Days.rec(logs, today, t.id)} today={today} saving={saving === t.id} failed={failed === t.id} onSet={setStatus} /></VStack>)}
        </VStack> : ready && <EmptyState title="No tasks for today" description="Choose the ones you want to do every day this month." actions={<Button variant="primary" label="Choose tasks" href="#plan" />} />}
      </Block>

      <section className="stats" aria-label="At a glance">
        <div className="stat" style={{ '--p': 'var(--blush)', '--on': 'var(--night)' }}><p>Streak</p><span className="big" data-depth=".06">{stats.streak}</span><p>{stats.streak === 1 ? 'day' : 'days'} in a row{stats.frozen ? ', frozen by a skip' : ''}</p><p className="streak-line">{streakLine(stats.streak, stats.frozen, today)}</p></div>
        <div className="stat" style={{ '--p': 'var(--plum)' }}><p>Longest</p><span className="big" data-depth=".06">{stats.best}</span><p>{stats.best === 1 ? 'day' : 'days'}, your best streak</p></div>
        <div className="stat" style={{ '--p': 'var(--wine)' }}><p>Skips left</p><span className="big" data-depth=".06">{left}</span><p>of 2 this month, used automatically</p></div>
      </section>

      <Year plans={plans} logs={logs} stats={stats} today={today} />
      <Progress days={stats.days} />
      <Plan plans={plans} ready={ready} merge={merge} today={today} />
      <footer className="foot"><p className="big" aria-hidden="true">Same time tomorrow.</p><p>Each day resets at 12 am IST. You get 2 skips a month, 24 a year. A skip freezes your streak; without one, a missed day resets it.</p></footer>
      <Dialog isOpen={!!party} onOpenChange={o => !o && setParty('')} width={620} padding={0}>
        <div className="party"><h2 className="big">You did it all.</h2><p>{party}</p><Button label="Keep going" onClick={() => setParty('')} /></div>
      </Dialog>
    </AppShell>
  );
}
