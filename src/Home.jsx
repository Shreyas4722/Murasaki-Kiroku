/* The dashboard: today's date and progress, today's tasks, then how consistent you have been. */
import { useState } from 'react';
import { FireIcon, ShieldCheckIcon } from '@heroicons/react/24/solid';
import { Button } from '@astryxdesign/core/Button';
import Days from './days.js';
import Dial from './Dial.jsx';
import useParallax from './useParallax.js';
import { useLook } from './looks.js';
import { Card, Empty, Heat, HeatKey, Loading, Meter, Pct, TaskCard, WeekBars, WeekGoals } from './parts.jsx';
import { badges, monday, monthDays, perfectWeeks, rate } from './stats.js';
import { coming, eventsOn } from './events.js';
import { PlanDialog, PlanList } from './Planner.jsx';
import { QuickAdd } from './Someday.jsx';
import { ChallengeCard } from './Marks.jsx';
import { MemoryCards } from './Memories.jsx';
import { GardenCard } from './Garden.jsx';
import { backlog } from './someday.js';
import { isSmall, smallDays } from './time.js';
import { failure } from './useGoals.js';
import { useToast } from '@astryxdesign/core/Toast';
import { blockOf } from './blocks.js';
import { span } from './Schedule.jsx';
import { fmt, plural } from './format.js';
import { quoteFor, streakLine } from './words.js';

const N = '〇一二三四五六七八九'; const kan = n => (n >= 20 ? N[Math.floor(n / 10)] : '') + (n >= 10 ? '十' : '') + (n % 10 ? N[n % 10] : '');
const hello = () => { const h = +new Date().toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }) % 24; return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
function DateTitle({ today, name }) {
  let i = 0; const lines = [fmt(today, { weekday: 'long' }), fmt(today, { day: 'numeric', month: 'long' })], hi = hello() + (name ? ', ' + name : '') + '.';
  return <h1 tabIndex={-1} style={{ '--n': Math.max(...lines.map((l, k) => l.length * (k ? 1 : .5))) }} aria-label={`${hi} ${lines.join(' ')}`}><span aria-hidden="true"><span className="hello">{hi}</span>{lines.map((l, k) => <span className={k ? 'line big' : 'line'} key={l}>{[...l].map(c => <i key={i} style={{ '--i': i++ }}>{c === ' ' ? '\u00a0' : c}</i>)}</span>)}</span></h1>;
}

export default function Home({ data, stats, today, saving, failed, setStatus, photoStore }) {
  const { plans, logs, journal, settings, ready, merge } = data, look = useLook(); useParallax();
  const list = Days.tasksOn(plans, today), rec = t => Days.rec(logs, today, t.id), done = list.filter(t => rec(t).done).length, all = list.length > 0 && done === list.length;
  const left = stats.repair ? Math.max(0, stats.repair.need - stats.repair.focus) : 0;
  const m = today.slice(0, 7), used = stats.skips[m] || 0, month = rate(stats.days, monthDays(m)), next = badges(stats.days).find(b => !b.on && b.n > stats.streak);
  const ms = Days.untilReset(), hrs = Math.floor(ms / 36e5), mins = Math.floor(ms % 36e5 / 6e4), waiting = backlog(settings, plans, today).filter(x => !x.done).length, first = list.find(t => rec(t).started && !rec(t).done) || list.find(t => !rec(t).done);
  const main = !ready ? null : !list.length ? ['Create your first goal', '#/goals'] : all ? ['Write today’s page', '#/journal'] : ['Start focus', '#/focus/' + first.id];
  const also = eventsOn(plans, today), soon = coming(plans, Days.add(today, 1), 60, 4), [ask, setAsk] = useState(null);
  const from = Days.add(monday(today), -25 * 7), small = isSmall(logs, today), toast = useToast(), [turning, setTurning] = useState(false);
  const setSmall = async () => { if (turning) return; setTurning(true); try { await merge('log-' + m, { small: { [today]: small ? null : Date.now() } }); } catch (e) { toast({ type: 'error', body: failure(e) }); } finally { setTurning(false); } };
  return (
    <>
      <section className="hero">
        {settings.calm !== true && <div className="ambient" aria-hidden="true"><i /><i /></div>}
        <div className="room" aria-hidden="true"><i /></div>
        <DateTitle today={today} name={settings.name} />
        <Dial key={look} marks={list.length ? list.map(t => rec(t).done ? 'done' : rec(t).started ? 'on' : 'off') : ['none', 'none', 'none', 'none']} />
        <span className="kanji-date" lang="ja" aria-hidden="true">{kan(+today.slice(5, 7))}月{kan(+today.slice(8))}日</span>
        <div className="lead"><p>{quoteFor(today)}</p>{main && <Button variant="primary" size="lg" label={main[0]} href={main[1]} />}</div>
      </section>
      <div className="page home">
        <div className="c7 stack">
        <Card title="Today" side={ready && list.length > 0 && <p className="soft">{done} of {list.length} done. {hrs} h {mins} min left.</p>}>
          {!ready ? <Loading /> : list.length ? <ul className="tasks">{list.map(t => <TaskCard key={t.id} task={t} rec={rec(t)} time={blockOf(plans, today, t.id) && span(blockOf(plans, today, t.id))} today={today} busy={saving === t.id} failed={failed === t.id} onSet={setStatus} logs={logs} />)}</ul>
            : <Empty title="Your month starts here." action={<Button label="Choose tasks" href="#/goals" />}>Create your first goal to begin building your streak.</Empty>}
          {ready && stats.resting && <div className="hard-day" data-on><p><strong>{Days.isExam(stats.rest[today]) ? 'Exam day. Good luck!' : stats.rest[today] === 'rest' ? 'Today is a rest day.' : 'You’re on holiday.'}</strong> Nothing is due, and your streak waits. Finish everything anyway and today still counts.</p><a className="text-link" href="#/calendar">Change it</a></div>}
          {ready && stats.repair && !stats.resting && <div className="hard-day" data-on><p><strong>Repair your {stats.repair.streak}-day streak.</strong> {all ? 'Your tasks are done. ' : 'Finish every task today'}{left ? all ? `Focus for ${left} more minute${left === 1 ? '' : 's'} by midnight to bring it back.` : ` and focus for ${left} ${stats.repair.focus ? 'more ' : ''}minute${left === 1 ? '' : 's'} to bring it back.` : ' to bring it back. Your focus time is done.'} You can do this once a month.</p>{left > 0 && <a className="text-link" href="#/focus">Start focusing</a>}</div>}
          {ready && !stats.resting && list.length > 0 && (small || !all) && <div className="hard-day" data-on={small || undefined}>{small ? <><p><strong>Minimum Day is on.</strong> The smaller versions are enough today, and your streak still counts. {smallDays(logs, m) > 1 && `You’ve used ${smallDays(logs, m)} this month.`}</p><button type="button" className="text-link" disabled={turning} onClick={setSmall}>Back to full tasks</button></>
            : list.some(t => t.min) ? <><p>Hard day? Do the smaller versions instead.</p><button type="button" className="text-link" disabled={turning} onClick={setSmall}>Make it a Minimum Day</button></> : <><p>Hard days happen. Give your tasks smaller versions for them.</p><a className="text-link" href="#/goals">Set them up</a></>}</div>}
          {also.length > 0 && <div className="group"><h3 className="small-h">Also today</h3><PlanList items={also} data={data} today={today} onAsk={setAsk} /></div>}
          {list.length > 0 && <a className="text-link" href={`#/calendar/${today}/day`}>{list.some(t => blockOf(plans, today, t.id)) ? 'Open today’s schedule' : 'Plan times for today'}</a>}
        </Card>
        <Card title="Something for later?" side={<a className="text-link" href="#/goals/week">{waiting ? `Backlog (${waiting})` : 'Backlog'}</a>}><QuickAdd merge={merge} ready={ready} /></Card>
        </div>
        <div className="c5 stack">
          <Card title="This week" side={<a className="text-link" href="#/journal/week">Weekly review</a>}><WeekBars days={stats.days} mon={monday(today)} today={today} /></Card>
          <Card title="This week’s goals"><WeekGoals journal={journal} merge={merge} mon={monday(today)} ready={ready} /></Card>
          {ready && <ChallengeCard data={data} stats={stats} today={today} />}
          <Card title="Coming up" side={<a className="text-link" href={`#/calendar/${today}/month`}>Month schedule</a>}>{soon.length ? <PlanList items={soon} data={data} today={today} showDate /> : <p className="soft">Nothing scheduled yet.</p>}<div><Button label="Schedule something" isDisabled={!ready} onClick={() => setAsk({ date: Days.add(today, 1) })} /></div></Card>
        </div>
        {ready && <MemoryCards data={data} stats={stats} today={today} store={photoStore} />}
        {ready && <GardenCard logs={logs} today={today} calm={settings.calm === true} streak={stats.streak} />}
        <PlanDialog ask={ask} data={data} today={today} onClose={() => setAsk(null)} />
        <section className="streak c12" aria-label="Streak">
          <div className="streak-main"><h2><FireIcon aria-hidden="true" data-on={(stats.streak > 0 && !stats.frozen) || undefined} />Current streak</h2><span className="num" key={stats.streak}>{stats.streak}</span><p>{stats.streak === 1 ? 'day' : 'days'} in a row{stats.resting ? Days.isExam(stats.rest[today]) ? ', paused for exams' : ', resting today' : stats.frozen ? ', frozen by a skip' : ''}</p><p className="streak-line">{streakLine(stats.streak, stats.frozen && !stats.resting, today)}</p>
            {next && <div className="next"><Meter value={stats.streak / next.n * 100} label={`${stats.streak} of ${next.n} days`} /><p>{plural(next.n - stats.streak, 'day')} to the {next.name} badge</p></div>}</div>
          <dl>
            <div><dt>Longest streak</dt><dd>{stats.best}</dd><p>{stats.best === 1 ? 'day' : 'days'}</p></div>
            <div><dt>This month</dt><dd><Pct v={month.pct} /></dd><p>{month.total ? `${month.done} of ${month.total} tasks` : 'Counts from your first full day'}</p></div>
            <div><dt>Skips left</dt><dd className="shields"><span className="sr">{Days.SKIPS - used} of 2</span>{[0, 1].map(i => <ShieldCheckIcon key={i} aria-hidden="true" data-on={i < Days.SKIPS - used || undefined} />)}</dd><p>{Days.SKIPS - used} of 2, used automatically</p></div>
            <div><dt>Perfect weeks</dt><dd>{perfectWeeks(stats.days)}</dd><p>Monday to Sunday, all done</p></div>
          </dl>
        </section>
        <Card title="Last 26 weeks" side={<a className="text-link" href="#/calendar">Open calendar</a>}><Heat days={stats.days} from={from} to={today} today={today} onPick={d => { location.hash = '#/calendar/' + d; }} label="Activity in the last 26 weeks" /><HeatKey /></Card>
        <p className="foot c12">Each day resets at 12 am IST. You get 2 skips a month, 24 a year. A skip freezes your streak; without one, a missed day resets it. Rest days, holidays and exam days you plan ahead don’t use a skip. Once a month, you can repair a lost streak the next day.</p>
      </div>
    </>
  );
}
