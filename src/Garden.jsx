/* The garden: this month's picture, what woke each part, and the gardens of earlier months. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import Days from './days.js';
import Scene from './Scene.jsx';
import { Card, Loading, Meter, Page, Steps } from './parts.jsx';
import { FULL, PARTS, album, awake, cap, grow, nextPart, seasonOf } from './garden.js';
import { dur } from './blocks.js';
import { fmt, plural } from './format.js';

const named = m => fmt(m + '-01', { month: 'long', year: 'numeric' });
const left = min => { const n = nextPart(min), m = n && Math.ceil(n.at - min); return n ? { n, m, was: PARTS[PARTS.indexOf(n) - 1]?.at || 0 } : null; };
export const toNext = min => { const l = left(min); return l ? `${dur(l.m)} until ${l.n.name} ${l.n.id === 'lamps' || l.n.id === 'hanging' || l.n.id === 'steps' ? 'wake' : 'wakes'}` : 'The whole garden is awake'; };

// A small view for Home.
export function GardenCard({ logs, today, calm, streak }) {
  const m = today.slice(0, 7), { min } = grow(logs, m);
  return <Card title="Your garden" side={<a className="text-link" href="#/garden">Open garden</a>}><a className="garden-strip" href="#/garden" aria-label={`Your garden: ${awake(min)} of ${PARTS.length} parts awake`}><Scene min={min} month={m} flies={streak} still={calm} /></a><p className="soft">{min ? toNext(min) + '.' : 'Focus for one minute to light the first lantern.'}</p></Card>;
}

export default function Garden({ data, stats, today, arg }) {
  const { logs, settings, ready } = data, here = today.slice(0, 7), first = [here, ...Object.keys(logs)].sort()[0], m = /^\d{4}-(0[1-9]|1[0-2])$/.test(arg) && arg <= here && arg >= first ? arg : here;
  const { min, by } = grow(logs, m), old = album(logs, today), l = left(min), [sel, setSel] = useState(''), [state, setState] = useState(''), card = useRef(null), part = PARTS.find(p => p.id === sel && min >= p.at), last = PARTS.filter(p => min >= p.at).at(-1), show = part || last, from = show && by[show.id];
  useEffect(() => setSel(''), [m]);
  const go = n => { const t = n < 0 ? Days.prevMonth(m) : Days.nextMonth(m); if (t >= first && t <= here) location.hash = '#/garden' + (t === here ? '' : '/' + t); };
  const season = seasonOf(m), woken = awake(min);
  if (!ready) return <Page title="Garden" kanji="庭"><Card><Loading rows={3} /></Card></Page>;
  return (
    <Page title="Garden" kanji="庭" note="It grows with your focus time. Each month begins a new one." action={<Steps what="month" label={named(m)} onStep={go} stop={m === here} />}>
      <section className="card c8 plot" aria-label={`${named(m)} garden`}>
        <Scene key={m} min={min} month={m} flies={m === here ? stats.streak : 0} still={settings.calm === true} onState={setState} label={`A pixel art garden at dusk in ${season}. ${woken} of ${PARTS.length} parts are awake.`} />
        {state === 'failed' && <p className="note" role="alert">The picture didn’t load. Check your connection, then reload the page.</p>}
        {PARTS.filter(p => min >= p.at).map(p => <button key={p.id} type="button" className="pin" style={{ left: p.pin[0] / 9.6 + '%', top: p.pin[1] / 9.6 + '%' }} aria-pressed={show?.id === p.id} aria-label={cap(p.name)} title={cap(p.name)} onClick={() => setSel(p.id)} />)}
      </section>
      <div className="c4 stack">
        <Card title={m === here ? 'Growing' : 'How it grew'}>
          <p className="num">{woken}<small> of {PARTS.length} awake</small></p>
          <Meter value={l ? (min - l.was) / (l.n.at - l.was) * 100 : 100} label={l ? toNext(min) : 'The whole garden is awake'} />
          <p>{m === here ? (min ? toNext(min) + '.' : 'Focus for one minute to light the first lantern.') : l ? `It got as far as ${last ? last.name : 'the first light'}.` : 'You woke the whole garden.'}</p>
          <p className="soft">{dur(min)} of focus{m === here ? ` so far. The whole garden takes ${dur(FULL)}.` : '.'}{m === here && stats.streak > 0 && ` ${plural(Math.min(30, stats.streak), 'firefly').replace('fireflys', 'fireflies')} for your ${stats.streak}-day streak.`}</p>
          {m === here && <div><Button variant="primary" label="Start focus" href="#/focus" /></div>}
        </Card>
        {show && <section className="card memory" ref={card} aria-live="polite"><div className="card-top"><h2>{cap(show.name)}</h2></div>{from && <><p>Woken by <strong>{from.name}</strong> on {fmt(from.d, { weekday: 'long', day: 'numeric', month: 'long' })}.</p><p className="soft">That session was {dur(from.min)}.</p><a className="text-link" href={`#/journal/${from.d}`}>Read that day’s page</a></>}{woken > 1 && <p className="soft">Tap anything that is awake to see what woke it.</p>}</section>}
      </div>
      <Card title="Album" side={old.length > 0 && <p className="soft">{plural(old.length, 'month')}</p>}>
        {old.length ? <ul className="album">{old.map(x => <li key={x.m}><a href={'#/garden/' + x.m} aria-current={x.m === m ? 'true' : undefined}><Scene min={x.min} month={x.m} still /><strong>{named(x.m)}</strong><span className="soft">{awake(x.min)} of {PARTS.length} awake, {dur(x.min)}</span></a></li>)}</ul>
          : <p className="soft">When {fmt(here + '-01', { month: 'long' })} ends, its garden is kept here and a new one begins. The blossom and what falls from the sky change with the seasons.</p>}
      </Card>
    </Page>
  );
}
