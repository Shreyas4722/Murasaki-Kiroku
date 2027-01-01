/* The reminders card in Settings. Times follow the account; each device is turned on by itself. */
import { useEffect, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { hm } from './blocks.js';
import { LEADS, leadName, wants } from './nudge.js';

const TIMES = (from, to) => { const out = []; for (let m = from * 60; m <= to * 60; m += 30) out.push(hm(m)); return out; };
const MORNINGS = TIMES(5, 12), EVENINGS = TIMES(16, 23.5);
const Time = ({ label, value, times, onPick, off }) => <label className="stacked">{label}<select className="input" value={value} disabled={off} onChange={e => onPick(e.target.value)}><option value="">Off</option>{(!value || times.includes(value) ? times : [value, ...times]).map(t => <option key={t}>{t}</option>)}</select></label>;
// A longer list for one thing: follow Settings, no reminder, or its own notice.
export const asLead = v => v === false ? 'off' : v ?? '', toLead = v => v === 'off' ? false : v === '' ? null : +v;
export function LeadSelect({ value, settings, event, onPick }) {
  const w = wants(settings), usual = !w.blocks ? [] : [w.ahead, event ? w.early : ''].filter(n => n !== '').map(leadName);
  return <label>Reminder<select className="input pick" value={value} onChange={e => onPick(e.target.value)}><option value="">As in Settings: {usual.length ? usual.join(', ').replace(/^At/, 'at') : 'none'}</option><option value="off">None</option>{LEADS.map(n => <option key={n} value={n}>{leadName(n)}</option>)}</select></label>;
}
const WEEKS = [['6', 'Sunday', ['10:00', '18:00', '20:00']], ['0', 'Monday', ['07:00', '08:00', '09:00']]];

export default function Reminders({ push, settings, ready, save }) {
  const [state, setState] = useState(''), [busy, setBusy] = useState(''), [note, setNote] = useState(''), w = wants(settings);
  const look = () => push.state().then(setState, () => setState('offline'));
  useEffect(() => { look(); addEventListener('focus', look); return () => removeEventListener('focus', look); }, [push]);
  const run = (name, work) => async () => { if (busy) return; setBusy(name); setNote(''); try { await work(); } catch { setNote('That didn’t work. Check your connection, then try again.'); } setBusy(''); };
  const start = run('on', async () => { const s = await push.on(); setState(s); if (s === 'off') setNote('Reminders need your permission. Press the button again, then choose Allow.'); });
  const stop = run('off', async () => { setState(await push.off()); });
  const test = run('test', async () => setNote(await push.test() ? 'Sent. It should arrive within a minute.' : 'You’ve just sent one. Wait half a minute, then try again.'));
  const pick = x => save({ nudge: x });
  return (
    <div className="nudge">
      {!state && <p className="soft">Checking this device…</p>}
      {state === 'install' && <><p>On iPhone and iPad, reminders work once the site is on your Home Screen.</p><ol><li>In Safari, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.</li><li>Open <strong>Kiroku</strong> from your Home Screen and sign in.</li><li>Come back to <strong>Settings</strong> there and turn reminders on.</li></ol></>}
      {state === 'none' && <p>This browser can’t receive reminders. Try Safari from your iPhone’s Home Screen, or Chrome or Edge on a laptop.</p>}
      {state === 'setup' && <p>Reminders aren’t set up yet. The README explains how. If you’ve just done it, wait five minutes, then reload.</p>}
      {state === 'blocked' && <p>Notifications are blocked for this site. Allow them in your phone’s or browser’s settings, then come back here.</p>}
      {state === 'offline' && <><p>Reminders couldn’t be checked. Check your connection.</p><div className="row"><Button label="Try again" onClick={look} /></div></>}
      {state === 'off' && <><p>Get a message on this device when tasks are left or something is coming up, even when the site is closed.</p><div className="row"><Button variant="primary" label="Turn on for this device" isLoading={busy === 'on'} onClick={start} /></div></>}
      {state === 'on' && <>
        <div className="nudge-times"><Time label="Evening, if tasks are left" value={w.evening} times={EVENINGS} off={!ready} onPick={v => pick({ evening: v })} /><Time label="Morning, with today’s list" value={w.morning} times={MORNINGS} off={!ready} onPick={v => pick({ morning: v })} />
          <label className="stacked">Week ahead, with your plans<select className="input" value={w.week} disabled={!ready} onChange={e => pick({ week: e.target.value })}><option value="">Off</option>{WEEKS.flatMap(([d, n, l]) => l.map(t => <option key={d + t} value={`${d} ${t}`}>{n} {t}</option>))}</select></label></div>
        <button type="button" className="switch" role="switch" aria-checked={w.blocks} disabled={!ready} onClick={() => pick({ blocks: !w.blocks })}><i />Before anything scheduled at a time</button>
        {w.blocks && <><div className="nudge-times"><label className="stacked">Remind me<select className="input" value={w.ahead} disabled={!ready} onChange={e => pick({ ahead: e.target.value === '' ? '' : +e.target.value })}><option value="">Only if I choose it</option>{LEADS.map(n => <option key={n} value={n}>{leadName(n)}</option>)}</select></label>
          <label className="stacked">And earlier, for plans<select className="input" value={w.early} disabled={!ready} onChange={e => pick({ early: e.target.value === '' ? '' : +e.target.value })}><option value="">Off</option>{LEADS.filter(n => w.ahead === '' || n > w.ahead).map(n => <option key={n} value={n}>{leadName(n)}</option>)}</select></label></div>
          <p className="soft">You can choose a different reminder for one thing when you schedule it. Daily tasks only get the first one. Plans without a time are in the morning and weekly messages.</p></>}
        <p className="soft">Times are in IST and can arrive up to 5 minutes late. Task names show on your lock screen.</p>
        <div className="row"><Button label="Send a test" isLoading={busy === 'test'} onClick={test} /><button type="button" className="text-link" disabled={!!busy} onClick={stop}>Turn off for this device</button></div>
      </>}
      <p className="note" role="status">{note}</p>
    </div>
  );
}
