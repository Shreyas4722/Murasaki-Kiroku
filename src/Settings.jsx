import { useEffect, useState } from 'react';
import { useToast } from '@astryxdesign/core/Toast';
import ActButton from './ActButton.jsx';
import { Card, Page } from './parts.jsx';
import { DEFAULT, LOOKS, setLook, useLook } from './looks.js';
import { badges, perfectWeeks, written } from './stats.js';
import { failure } from './useGoals.js';
import { fmt } from './format.js';
import Reminders from './Reminders.jsx';
import Backup from './Backup.jsx';

export default function Settings({ data, stats, account, push, photoStore }) {
  const { settings, merge, ready, journal } = data, look = useLook(), toast = useToast(), [name, setName] = useState(settings.name || '');
  useEffect(() => setName(settings.name || ''), [settings.name]);
  const save = async x => { try { await merge('settings', x); return true; } catch (e) { toast({ type: 'error', body: failure(e) }); return false; } };
  const choose = async k => { setLook(k); if (!await save({ look: k })) setLook(settings.look || DEFAULT); };
  const pages = Object.values(journal).flatMap(m => Object.values(m.days || {})).filter(written).length, done = Object.values(stats.days).reduce((a, d) => a + d.done, 0);
  return (
    <Page title="Settings" kanji="設定" note="Your profile, your look and your account.">
      <Card title="Profile" w={7}>
        <form className="inline" onSubmit={e => e.preventDefault()}><label htmlFor="name">Name in the greeting</label><input id="name" className="input" maxLength={30} autoComplete="given-name" value={name} onChange={e => setName(e.target.value)} /><ActButton label="Save name" ok="Saved" isDisabled={!ready} action={() => save({ name: name.trim() })} /></form>
      </Card>
      <Card title="Overview" w={5}><dl className="facts"><div><dt>Recording since</dt><dd>{stats.first && stats.first <= Object.keys(stats.days).at(-1) ? fmt(stats.first, { day: 'numeric', month: 'long', year: 'numeric' }) : '–'}</dd></div><div><dt>Tasks done</dt><dd>{done}</dd></div><div><dt>Journal pages</dt><dd>{pages}</dd></div><div><dt>Perfect weeks</dt><dd>{perfectWeeks(stats.days)}</dd></div><div><dt>Badges</dt><dd>{badges(stats.days).filter(b => b.on).length} of 6</dd></div></dl></Card>
      <Card title="Theme"><div className="looks" role="radiogroup" aria-label="Theme">{Object.entries(LOOKS).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={look === k} disabled={!ready} onClick={() => choose(k)} style={{ background: l.bg, color: l.fg }}><span className="swatch"><i style={{ background: l.panel }} /><i style={{ background: l.accent }} /><i style={{ background: l.glow }} /></span><strong>{l.name} <span lang="ja" aria-hidden="true">{l.kanji}</span></strong><span style={{ color: l.soft }}>{l.note}</span></button>)}</div>
        <button type="button" className="switch" role="switch" aria-checked={settings.calm !== true} disabled={!ready} onClick={() => save({ calm: settings.calm !== true })}><i />Moving background on the home page</button></Card>
      {push && <Card title="Reminders"><Reminders push={push} settings={settings} ready={ready} save={save} /></Card>}
      {account && photoStore && <Card title="Backup"><Backup data={data} photos={photoStore} ready={ready} save={save} /></Card>}
      {account && <Card title="Account">{account}</Card>}
    </Page>
  );
}
