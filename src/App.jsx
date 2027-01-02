/* The frame around every page: navigation, saving, celebrations and the clock. */
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { BookOpenIcon, CalendarDaysIcon, ChartBarIcon, ClockIcon, Cog6ToothIcon, EllipsisHorizontalIcon, EnvelopeOpenIcon, FlagIcon, HomeIcon, SparklesIcon, TrophyIcon } from '@heroicons/react/24/outline';
import { FireIcon } from '@heroicons/react/24/solid';
import { Button } from '@astryxdesign/core/Button';
import { Dialog } from '@astryxdesign/core/Dialog';
import { useToast } from '@astryxdesign/core/Toast';
import Days from './days.js';
import { eventsOn, markEvent } from './events.js';
import useGoals, { failure } from './useGoals.js';
import { DEFAULT, setLook } from './looks.js';
import { Blossom, Loading, Page } from './parts.jsx';
import Home from './Home.jsx';
import Calendar from './Calendar.jsx';
import Goals from './Goals.jsx';
import Journal from './Journal.jsx';
import Achievements, { Crest } from './Achievements.jsx';
import Garden from './Garden.jsx';
import { useReached } from './Marks.jsx';
import Memories from './Memories.jsx';
import Music from './Music.jsx';
import Focus from './Focus.jsx';
import Settings from './Settings.jsx';
import { useReminders } from './Schedule.jsx';
import { BADGES } from './stats.js';
import { plural } from './format.js';
import { PRAISE, PUSH, pick } from './words.js';
const Statistics = lazy(() => import('./Statistics.jsx'));

const NAV = [['', 'Home', HomeIcon], ['calendar', 'Calendar', CalendarDaysIcon], ['goals', 'Goals', FlagIcon], ['journal', 'Journal', BookOpenIcon], ['focus', 'Focus', ClockIcon], ['garden', 'Garden', SparklesIcon], ['memories', 'Memories', EnvelopeOpenIcon], ['statistics', 'Statistics', ChartBarIcon], ['achievements', 'Achievements', TrophyIcon], ['settings', 'Settings', Cog6ToothIcon]];
const PAGES = { '': Home, calendar: Calendar, goals: Goals, journal: Journal, garden: Garden, memories: Memories, statistics: Statistics, achievements: Achievements, settings: Settings, more: More };
const where = () => { const [page = '', arg = '', sub = ''] = location.hash.replace(/^#\/?/, '').split('/'); return { page: page === 'focus' || PAGES[page] ? page : '', arg, sub }; };
const Item = ({ to, label, Icon, on }) => <a href={'#/' + to} aria-current={on ? 'page' : undefined}><Icon aria-hidden="true" /><span>{label}</span></a>;
function More() { return <Page title="More" kanji="他"><nav className="more c12" aria-label="More pages">{NAV.slice(4).map(([to, l, I]) => <Item key={to} to={to} label={l} Icon={I} />)}</nav></Page>; }

function celebrate() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const host = document.createElement('div'); // sits above the dialog
  host.popover = 'manual'; host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;margin:0;padding:0;border:0;background:none;overflow:hidden;pointer-events:none';
  (document.querySelector('dialog[open]')?.parentElement || document.body).append(host); host.showPopover?.(); setTimeout(() => host.remove(), 6000);
  for (let i = 0; i < 48; i++) { // falling petals
    const b = document.createElement('i'), s = 8 + Math.random() * 10, x = Math.random() * 160 - 80;
    b.style.cssText = `position:fixed;top:-2rem;left:${Math.random() * 100}%;width:${s}px;height:${s}px;border-radius:0 100% 0 100%;background:var(${i % 3 ? '--glow' : '--fg'})`; host.append(b);
    b.animate([{ transform: 'none' }, { transform: `translate(${x}px,55vh) rotate(${200 + x}deg)` }, { transform: `translate(${-x}px,112vh) rotate(${500 + x}deg)` }], { duration: 2600 + Math.random() * 2200, delay: Math.random() * 700, fill: 'both', easing: 'ease-in-out' });
  }
}

export default function App({ store, account, who }) {
  const data = useGoals(store), { plans, logs, settings, ready, problem, merge, retry } = data;
  const [at, setAt] = useState(where), [, tick] = useState(0), [saving, setSaving] = useState(''), [failed, setFailed] = useState(''), [party, setParty] = useState(null);
  const toast = useToast(), lock = useRef(false), first = useRef(true), latest = useRef(data); latest.current = data; useReminders(latest);
  // Keeps the clock, the 2-hour limit and the midnight reset current.
  useEffect(() => {
    const t = () => { if (!document.hidden) tick(n => n + 1); }, i = setInterval(t, 15000), h = () => setAt(where());
    document.addEventListener('visibilitychange', t); addEventListener('hashchange', h);
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', t); removeEventListener('hashchange', h); };
  }, []);
  useEffect(() => { if (ready) setLook(settings.look || DEFAULT); }, [ready, settings.look]);
  useEffect(() => { // a new page starts at the top, and screen readers hear its name
    document.title = [NAV.find(n => n[0] === at.page && n[0])?.[1], 'Murasaki Kiroku'].filter(Boolean).join(' | ');
    if (first.current) { first.current = false; return; } scrollTo(0, 0); document.querySelector('main h1')?.focus({ preventScroll: true });
  }, [at.page]);

  const today = Days.today(), stats = Days.evaluate(plans, logs); useReached(data, stats, today);
  // A repair that the focus timer completes gets a short message; one completed by a task is part of the celebration below.
  const mended = ready ? stats.mended?.d || '' : null, was = useRef(null), told = useRef('');
  useEffect(() => {
    if (was.current === '' && mended && told.current !== mended) { told.current = mended; toast({ body: `Streak repaired. You’re back to ${plural(stats.streak, 'day')}.` }); celebrate(); }
    was.current = mended;
  }, [mended]);
  async function setStatus(id, what, day, quiet) {
    if (day !== Days.today()) { tick(n => n + 1); toast({ body: 'A new day has started, so your list has reset.' }); return false; }
    const d = latest.current; if (lock.current || !d.ready) return false;
    const plan = eventsOn(d.plans, day).find(e => e.id === id); if (!plan && !Days.tasksOn(d.plans, day).some(t => t.id === id)) return false;
    const r = plan ? { started: plan.startedAt, done: plan.doneAt } : Days.rec(d.logs, day, id), now = Date.now(), next = { pending: { started: null, done: null }, undo: { done: null }, on: { started: r.started || now, done: null }, done: { started: r.started || null, done: now } }[what];
    const [to, change] = plan ? (([m, x]) => ['plan-' + m, x])(markEvent(plan, next)) : ['log-' + day.slice(0, 7), { days: { [day]: { [id]: next } } }];
    const month = d.logs[day.slice(0, 7)] || {}, whole = plan && d.plans[plan.m], own = whole?.events[id];
    const after = what === 'done' && (plan ? Days.evaluate({ ...d.plans, [plan.m]: { ...whole, events: { ...whole.events, [id]: { ...own, done: { ...own.done, [day]: now } } } } }, d.logs)
      : Days.evaluate(d.plans, { ...d.logs, [day.slice(0, 7)]: { ...month, days: { ...month.days, [day]: { ...month.days?.[day], [id]: next } } } }));
    const told0 = told.current; if (after?.mended) told.current = after.mended.d;
    lock.current = true; setSaving(id); setFailed('');
    try { await merge(to, change); }
    catch (e) { told.current = told0; setFailed(id); toast({ type: 'error', body: failure(e) }); return false; }
    finally { lock.current = false; setSaving(''); }
    if (what !== 'done') return true;
    const full = after.days[day]; // celebrate once, when the day becomes complete
    if (full?.state !== 'complete' || Days.evaluate(d.plans, d.logs).days[day]?.state === 'complete') { if (!quiet) toast({ body: `${pick(PRAISE)} ${pick(PUSH)}` }); return true; }
    const n = after.streak;
    setParty({ title: after.mended ? 'Streak repaired.' : full.covered ? 'Today counts.' : '', text: after.mended ? `Today is complete and your focus time is in, so your ${after.mended.streak} days are back. Your streak is now ${plural(n, 'day')}.` : full.covered ? `Your plans covered ${plural(full.covered, 'missed task')}, so today is complete. Your streak is now ${plural(n, 'day')}. ${pick(PUSH)}` : `Every task for today is complete. Your streak is now ${plural(n, 'day')}. ${pick(PUSH)}`, badge: BADGES.find(b => b[0] === n) }); setTimeout(celebrate, 50);
    return true;
  }

  const props = { data: { ...data, setStatus }, stats, today, arg: at.arg, sub: at.sub, saving, failed, setStatus, account, who, photoStore: store.photos, push: store.push }, View = PAGES[at.page];
  const banner = problem && <div className="banner" role="alert"><p>{problem}</p><Button label="Try again" onClick={retry} /></div>;
  return (
    <>
      {at.page === 'focus' ? <>{banner}<Focus {...props} /></> : <div className="app">
        <a className="skip-link" href="#main" onClick={e => { e.preventDefault(); document.querySelector('main h1')?.focus(); }}>Skip to content</a>
        <aside><a className="brand" href="#/"><Blossom /><span>Murasaki Kiroku</span></a>
          <nav aria-label="Main">{NAV.slice(0, 9).map(([to, l, I]) => <Item key={to} to={to} label={l} Icon={I} on={at.page === to} />)}</nav>
          <div className="side-foot"><p className="flame"><FireIcon aria-hidden="true" data-on={(stats.streak > 0 && !stats.frozen) || undefined} />{plural(stats.streak, 'day')}{stats.frozen ? ', frozen' : ''}</p><Item to="settings" label={settings.name || 'Settings'} Icon={Cog6ToothIcon} on={at.page === 'settings'} /></div></aside>
        <main id="main">{banner}<div className="view" key={at.page}><Suspense fallback={<div className="page"><Loading /></div>}><View {...props} /></Suspense></div></main>
        <nav className="dock" aria-label="Main">{NAV.slice(0, 4).map(([to, l, I]) => <Item key={to} to={to} label={l} Icon={I} on={at.page === to} />)}<Item to="more" label="More" Icon={EllipsisHorizontalIcon} on={['more', 'garden', 'memories', 'statistics', 'achievements', 'settings'].includes(at.page)} /></nav>
      </div>}
      <Music data={data} page={at.page} />
      <Dialog isOpen={!!party} onOpenChange={o => !o && setParty(null)} width={560} padding={0}>
        {party && <div className="party">{party.badge && <Crest n={party.badge[0]} on />}<h2>{party.badge ? `${party.badge[1]} unlocked` : party.title || 'You did it all.'}</h2><p>{party.text}</p><Button label="Keep going" onClick={() => setParty(null)} /></div>}
      </Dialog>
    </>
  );
}
