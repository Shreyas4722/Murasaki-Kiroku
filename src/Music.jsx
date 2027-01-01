/* Background music: the garden's own sounds, and your YouTube links in YouTube's own player. Nothing plays, and YouTube is not contacted, until you press play. */
import { useEffect, useRef, useState } from 'react';
import { MusicalNoteIcon } from '@heroicons/react/24/solid';
import { Button } from '@astryxdesign/core/Button';
import { Dialog } from '@astryxdesign/core/Dialog';
import { useToast } from '@astryxdesign/core/Toast';
import { SOUNDS, engine } from './sound.js';
import { PLAYER, kindOf, linksOf, pageOf, parseLink, playerUrl, same, trouble } from './music.js';
import { failure } from './useGoals.js';

// Focus tells the music when its timer pauses, and when a part of the garden wakes.
export const tell = (what, on) => dispatchEvent(new CustomEvent('music', { detail: { what, on } }));

export default function Music({ data, page }) {
  const { settings, merge, ready } = data, m = settings.music || {}, links = linksOf(settings), picks = Object.keys(SOUNDS).filter(k => m.sounds?.[k]), follow = m.follow !== false, chime = m.chime === true;
  const [open, setOpen] = useState(false), [on, setOn] = useState(false), [vid, setVid] = useState(null), [vidOn, setVidOn] = useState(false), [vol, setVol] = useState(null), [text, setText] = useState(''), [note, setNote] = useState(''), [bad, setBad] = useState('');
  const eng = useRef(null), frame = useRef(null), held = useRef({}), heard = useRef(false), lock = useRef(false), toast = useToast(), level = vol ?? m.vol ?? 60;
  const e = () => eng.current ||= engine(), save = async x => { try { await merge('settings', { music: x }); return true; } catch (err) { toast({ type: 'error', body: failure(err) }); return false; } };
  const ask = (func, ...args) => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), PLAYER);
  const sounds = kinds => { if (kinds.length) { e().volume(level); e().play(kinds); setOn(true); } else { eng.current?.pause(); setOn(false); } held.current.snd = false; };
  const toggle = async k => { const next = picks.includes(k) ? picks.filter(x => x !== k) : [...picks, k]; if (on || !picks.includes(k)) sounds(next); await save({ sounds: { [k]: next.includes(k) } }); };
  const start = l => { heard.current = false; held.current.vid = false; setBad(''); setVid({ ...l, key: Date.now() }); setVidOn(true); }, stop = () => { setVid(null); setVidOn(false); setBad(''); };
  const add = async ev => {
    ev.preventDefault(); if (lock.current) return; const x = parseLink(text); if (!x) return setNote('Paste a link to a YouTube video or playlist.');
    const had = links.find(l => same(l, x)); setNote(''); if (had) { setText(''); return start(had); } if (links.length >= 50) return setNote('You have 50 links. Remove one first.');
    lock.current = true; const id = 'y' + Date.now().toString(36), l = { ...x, title: '', at: Date.now() }; start({ ...l, id }); if (await save({ links: { [id]: l } })) setText(''); lock.current = false;
  };
  const live = useRef(null); live.current = { on, vid, vidOn, follow, chime, picks, level, links, save, ask, sounds };
  useEffect(() => () => eng.current?.close(), []);
  useEffect(() => { // from Focus
    const h = ({ detail: { what, on: run } }) => { const v = live.current, k = held.current;
      if (what === 'wake' || what === 'round') { if (v.chime) { e().volume(v.level); e().chime(); } return; }
      if (!v.follow) return;
      if (!run) { if (v.on) { eng.current.pause(); setOn(false); k.snd = true; } if (v.vid && v.vidOn) { v.ask('pauseVideo'); k.vid = true; } }
      else { if (k.snd) v.sounds(v.picks); if (k.vid) { v.ask('playVideo'); k.vid = false; } } };
    addEventListener('music', h); return () => removeEventListener('music', h);
  }, []);
  useEffect(() => { // the player reports its title, its state and any trouble
    if (!vid) return;
    const hear = ev => {
      if (ev.origin !== PLAYER || ev.source !== frame.current?.contentWindow) return; let d; try { d = JSON.parse(ev.data); } catch { return; }
      if (!heard.current) { heard.current = true; live.current.ask('setVolume', live.current.level); }
      if (d.event === 'onError') { setBad(trouble(d.info)); setVidOn(false); }
      const i = d.event === 'onStateChange' ? { playerState: d.info } : d.info; if (!i || typeof i !== 'object') return;
      if ([1, 3].includes(i.playerState)) { setVidOn(true); setBad(''); } else if ([0, 2].includes(i.playerState)) setVidOn(false);
      const t = !vid.list && typeof i.videoData?.title === 'string' && i.videoData.title.slice(0, 120); if (t && live.current.links.find(l => l.id === vid.id)?.title === '' && !vid.named) { vid.named = true; live.current.save({ links: { [vid.id]: { title: t } } }); }
    };
    addEventListener('message', hear); let n = 0;
    const call = setInterval(() => { if (heard.current || ++n > 40) return clearInterval(call); frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), PLAYER); }, 300);
    const late = setTimeout(() => { if (!heard.current) { setBad('YouTube hasn’t answered. Check your connection, or a blocker in your browser.'); setVidOn(false); } }, 12000);
    return () => { removeEventListener('message', hear); clearInterval(call); clearTimeout(late); };
  }, [vid?.key]);
  const louder = v => { setVol(v); eng.current?.volume(v); ask('setVolume', v); }, keep = () => { if (vol !== null && vol !== m.vol) save({ vol }); };
  useEffect(() => { if (vol === null || vol === m.vol) return; const t = setTimeout(keep, 700); return () => clearTimeout(t); }, [vol]);
  const name = l => l.title || (l.list ? 'YouTube playlist' : 'YouTube video'), playing = on || (vid && vidOn), src = vid && playerUrl(vid, location.origin);
  useEffect(() => { document.body.toggleAttribute('data-player', !!vid); return () => document.body.removeAttribute('data-player'); }, [!!vid]);
  if (!ready) return null;
  const opener = <button type="button" className="chip sound-open" data-on={playing || undefined} aria-haspopup="dialog" onClick={() => setOpen(true)}><MusicalNoteIcon aria-hidden="true" />{playing ? 'Playing' : 'Music'}</button>;
  return <>
    {(vid || on || page === 'garden' || page === 'focus') && <section className="sound" aria-label="Background music">
      {vid && <div className="player">{src && <iframe key={vid.key} ref={frame} src={src} title={'YouTube player: ' + name(links.find(l => l.id === vid.id) || vid)} allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation" />}{bad && <p role="alert">{bad}</p>}<div className="row">{opener}<button type="button" className="text-link" onClick={stop}>Close player</button></div></div>}
      {!vid && opener}
    </section>}
    <Dialog isOpen={open} onOpenChange={setOpen} width={560} padding={0} aria-labelledby="music-title"><div className="music">
      <div className="card-top"><h2 id="music-title">Music and sounds</h2><Button label="Close" onClick={() => setOpen(false)} /></div>
      <section><h3>Garden sounds</h3><div className="row" role="group" aria-label="Garden sounds">{Object.entries(SOUNDS).map(([k, l]) => <button key={k} type="button" className="chip" aria-pressed={picks.includes(k)} onClick={() => toggle(k)}>{l}</button>)}</div>
        {picks.length ? <div><Button label={on ? 'Pause sounds' : 'Play sounds'} onClick={() => sounds(on ? [] : picks)} /></div> : <p className="soft">Choose one or more. They mix together.</p>}</section>
      <label className="volume">Volume<input type="range" min="0" max="100" step="5" value={level} aria-valuetext={level + '%'} onChange={ev => louder(+ev.target.value)} onBlur={keep} /><span>{level}%</span></label>
      <section><h3>Your YouTube links</h3>
        <form className="link-add" onSubmit={add} noValidate><input className="input" type="url" inputMode="url" aria-label="YouTube link" placeholder="https://youtu.be/..." autoComplete="off" maxLength={300} value={text} onChange={ev => { setText(ev.target.value); setNote(''); }} /><Button type="submit" variant="primary" label="Add and play" /></form>
        <p role="alert" className="note">{note || bad}</p>
        {links.length > 0 && <ul className="lines">{links.map(l => { const now = vid?.id === l.id; return <li key={l.id}><span><strong>{name(l)}</strong><span className="meta"><span>{now ? (vidOn ? 'Playing' : 'Paused') : kindOf(l)}</span><a href={pageOf(l)} target="_blank" rel="noreferrer">Open on YouTube</a></span></span><span className="row"><button type="button" className="chip" aria-label={`${now ? 'Stop' : 'Play'} ${name(l)}`} onClick={() => now ? stop() : start(l)}>{now ? 'Stop' : 'Play'}</button><button type="button" className="text-link" aria-label={`Remove ${name(l)}`} onClick={async () => { if (await save({ links: { [l.id]: { gone: true } } }) && now) stop(); }}>Remove</button></span></li>; })}</ul>}
        <p className="soft">Playing a link connects to YouTube, which may show ads. The player stays visible while it plays.</p></section>
      <section><button type="button" className="switch" role="switch" aria-checked={follow} onClick={() => save({ follow: !follow })}><i />Pause with the focus timer</button><button type="button" className="switch" role="switch" aria-checked={chime} onClick={() => { if (!chime) { e().volume(level); e().chime(); } save({ chime: !chime }); }}><i />Chime for breaks and when the garden wakes</button></section>
    </div></Dialog>
  </>;
}
