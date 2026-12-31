import { Card, Meter, Page } from './parts.jsx';
import { badges, perfectWeeks } from './stats.js';
import { fmt, plural } from './format.js';

// An ink circle that gains a petal ring as the streaks get longer.
export function Crest({ n, on }) {
  const i = [3, 7, 14, 30, 60, 100].indexOf(n), petals = 3 + i;
  return <svg className="crest" viewBox="0 0 120 120" data-on={on || undefined} aria-hidden="true">{Array.from({ length: petals }, (_, k) => <ellipse key={k} cx="60" cy="20" rx={17 - i} ry="17" transform={`rotate(${k * 360 / petals} 60 60)`} />)}<circle cx="60" cy="60" r="36" /><text x="60" y="71" textAnchor="middle">{n}</text></svg>;
}
export default function Achievements({ stats }) {
  const list = badges(stats.days), got = list.filter(b => b.on).length, next = list.find(b => !b.on);
  return (
    <Page title="Achievements" kanji="証" note={`${got} of ${list.length} badges. Longest streak: ${plural(stats.best, 'day')}. Perfect weeks: ${perfectWeeks(stats.days)}.`}>
      <ul className="badges c12">{list.map(b => <li key={b.n} className="card" data-on={!!b.on || undefined}><Crest n={b.n} on={!!b.on} /><h2>{b.name}</h2><p>{b.tier}</p><p className="soft">{b.on ? `Earned ${fmt(b.on, { day: 'numeric', month: 'long', year: 'numeric' })}` : `Reach a ${b.n}-day streak`}</p></li>)}</ul>
      {next && <Card title={`Next: ${next.name}`}><Meter value={Math.min(100, stats.streak / next.n * 100)} label={`${stats.streak} of ${next.n} days`} /><p className="soft">{stats.streak} of {next.n} days. Badges stay yours, even if a streak resets.</p></Card>}
    </Page>
  );
}
