/* Memories: On this day, letters to yourself, photos and the vision board. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Dialog } from '@astryxdesign/core/Dialog';
import { useToast } from '@astryxdesign/core/Toast';
import Days from './days.js';
import { Card, Empty, Loading, Page, Tabs } from './parts.jsx';
import { Remove } from './Marks.jsx';
import { MOST_PHOTOS, MOST_TILES, board, changePhoto, isDate, letters, lookBack, monthsOn, photos, shift, worth, yearsOn } from './keep.js';
import { WHY, openPicture, shrink } from './pictures.js';
import { dur } from './blocks.js';
import { failure } from './useGoals.js';
import { fmt, plural } from './format.js';

const LONG = { day: 'numeric', month: 'long', year: 'numeric' }, newId = k => k + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const TABS = [['', 'On this day'], ['letters', 'Letters'], ['photos', 'Photos'], ['board', 'Vision board']];
const NOTE = { '': 'Where you were on this date before.', letters: 'Write to the person you are becoming.', photos: 'Moments worth keeping.', board: 'What you are working towards, where you can see it.' };
const why = e => /bucket not found/i.test(e?.message || '') ? 'Photos need one database update first. The README explains how to run it.' : /row-level security/i.test(e?.message || '') ? 'That photo couldn’t be added. You may have reached the limit.' : failure(e);

/* ---- pictures ---- */
// Each picture is fetched once, when it is about to be seen.
const kept = new WeakMap();
function fetchPicture(store, id, small) {
  let m = kept.get(store); if (!m) kept.set(store, m = new Map()); const k = id + (small ? '-s' : '');
  if (!m.has(k)) { const p = store.get(id, small).then(b => URL.createObjectURL(b)); p.catch(() => m.delete(k)); m.set(k, p); } return m.get(k);
}
function Picture({ store, id, small, alt, w, h }) {
  const [url, setUrl] = useState(''), [bad, setBad] = useState(false), [go, setGo] = useState(0), box = useRef(null);
  useEffect(() => {
    let dead = false; setUrl(''); setBad(false); const load = () => fetchPicture(store, id, small).then(u => !dead && setUrl(u), () => !dead && setBad(true));
    const see = new IntersectionObserver(([e]) => { if (e.isIntersecting) { see.disconnect(); load(); } }, { rootMargin: '400px' }); see.observe(box.current); return () => { dead = true; see.disconnect(); };
  }, [store, id, small, go]);
  useEffect(() => { if (!bad) return; const again = () => setGo(n => n + 1); addEventListener('online', again); return () => removeEventListener('online', again); }, [bad]);
  return <span className="pic" ref={box} style={w && h ? { aspectRatio: `${w}/${h}` } : undefined}>{url ? <img src={url} alt={alt} /> : bad ? <span className="soft">This picture didn’t load</span> : null}</span>;
}
const day = ms => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
// Shrinks, uploads and records each picture in turn. record(id, size, file) saves the details; if that fails the files are removed again.
function useUpload(store, room, record) {
  const [step, setStep] = useState(''), [note, setNote] = useState(''), lock = useRef(false);
  const add = async list => {
    const files = [...list]; if (!files.length || lock.current) return; lock.current = true; setNote(''); const problems = []; let n = 0;
    for (const f of files) {
      if (n >= room) { problems.push(room ? `Only ${plural(n, 'picture')} fitted. Remove some to add more.` : 'There is no room for more. Remove some first.'); break; }
      setStep(files.length > 1 ? `Adding ${files.indexOf(f) + 1} of ${files.length}` : 'Adding');
      try {
        const im = await openPicture(f), big = await shrink(im, 1600), small = await shrink(im, 560, .78), id = newId('p'); im.close();
        await store.add(id, big.blob, small.blob); try { await record(id, big, f, n); } catch (e) { store.remove(id).catch(() => {}); throw e; } n++;
      } catch (e) { if (WHY[e.message]) problems.push(`“${f.name}” ${WHY[e.message]}.`); else { problems.push(why(e)); break; } }
    }
    setStep(''); setNote(problems.join(' ')); lock.current = false;
  };
  return { step, note, add };
}
function AddPictures({ up, label, primary }) {
  const file = useRef(null);
  return <><input ref={file} type="file" accept="image/*" multiple hidden onChange={e => { const l = [...e.target.files]; e.target.value = ''; up.add(l); }} /><Button variant={primary ? 'primary' : undefined} label={up.step || label} isLoading={!!up.step} onClick={() => file.current.click()} /></>;
}

function Photos({ data, today, store }) {
  const { journal, settings, merge, ready } = data, all = photos(journal), [open, setOpen] = useState(''), at = all.findIndex(p => p.id === open), p = all[at];
  const used = all.length + board(settings).filter(t => t.pic).length;
  const up = useUpload(store, MOST_PHOTOS - used, (id, { w, h }, f) => { const d = f.lastModified ? day(f.lastModified) : today, date = isDate(d) && d <= today ? d : today; return merge('journal-' + date.slice(0, 7), { photos: { [id]: { date, caption: '', w, h, at: Date.now() } } }); });
  const groups = []; for (const x of all) { const m = x.date.slice(0, 7); if (groups.at(-1)?.m !== m) groups.push({ m, list: [] }); groups.at(-1).list.push(x); }
  return <Card title="Photos" side={all.length > 0 && <p className="soft">{plural(all.length, 'photo')}</p>}>
    {!ready ? <Loading rows={2} /> : <>
      {!all.length && <Empty title="Your first photo goes here.">A finished page, a clean desk, a view from a run. Anything you want to look back on.</Empty>}
      <div><AddPictures up={up} label="Add photos" primary /></div><p role="alert" className="note">{up.note}</p>
      {groups.map(g => <section key={g.m} className="photo-month"><h3>{fmt(g.m + '-01', { month: 'long', year: 'numeric' })}</h3><ul className="shots">{g.list.map(x => <li key={x.id}><button type="button" aria-label={`Open ${x.caption || 'photo'}, ${fmt(x.date, LONG)}`} onClick={() => setOpen(x.id)}><Picture store={store} id={x.id} small alt="" />{x.caption && <span className="cap">{x.caption}</span>}</button></li>)}</ul></section>)}
      <p className="soft">{store.local ? 'Photos stay in this browser and aren’t uploaded.' : 'Only you can see your photos. They are made smaller and their location details are removed before they are saved.'}</p></>}
    <Dialog isOpen={!!p} onOpenChange={o => !o && setOpen('')} width={920} padding={0} aria-label="Photo">{p && <Viewer key={p.id} p={p} store={store} merge={merge} today={today} onClose={() => setOpen('')} prev={all[at - 1]} next={all[at + 1]} onGo={setOpen} />}</Dialog>
  </Card>;
}
function Viewer({ p, store, merge, today, onClose, prev, next, onGo }) {
  const [cap, setCap] = useState(p.caption || ''), [say, setSay] = useState(''), toast = useToast(), lock = useRef(false);
  const save = async x => { if (lock.current) return; lock.current = true; setSay('Saving…'); try { for (const c of changePhoto(p, x, Date.now())) await merge(...c); setSay('Saved'); } catch (e) { setSay(failure(e)); } lock.current = false; };
  const keep = () => { if (cap.trim() !== (p.caption || '')) save({ caption: cap.trim() }); };
  const remove = async () => { if (lock.current) return; lock.current = true; setSay('Deleting…'); try { await store.remove(p.id); await merge('journal-' + p.m, { photos: { [p.id]: { gone: true } } }); onClose(); toast({ body: 'Photo deleted.' }); } catch (e) { setSay(why(e)); } lock.current = false; };
  return <div className="viewer">
    <Picture store={store} id={p.id} alt={p.caption || `Photo from ${fmt(p.date, LONG)}`} w={p.w} h={p.h} />
    <div className="viewer-foot"><label>Caption<input className="input" maxLength={120} autoComplete="off" placeholder="What was happening?" value={cap} onChange={e => { setCap(e.target.value); setSay(''); }} onBlur={keep} onKeyDown={e => e.key === 'Enter' && e.target.blur()} /></label>
      <label>Date<input className="input" type="date" max={today} min="2000-01-01" defaultValue={p.date} onBlur={e => { const d = e.target.value; if (d === p.date) return; if (isDate(d) && d <= today) save({ date: d, caption: cap.trim() }); else { e.target.value = p.date; setSay('Choose a date from 2000 up to today.'); } }} /></label></div>
    <p className="soft" role="status">{say}</p>
    <div className="row end"><div className="undo"><Remove name="this photo" onRemove={remove} /></div><Button label="Newer" isDisabled={!prev} onClick={() => onGo(prev.id)} /><Button label="Older" isDisabled={!next} onClick={() => onGo(next.id)} /><Button variant="primary" label="Close" onClick={onClose} /></div>
  </div>;
}

/* ---- the vision board ---- */
function Board({ data, store }) {
  const { settings, journal, merge, ready } = data, list = board(settings), [words, setWords] = useState(''), [note, setNote] = useState(''), [open, setOpen] = useState(''), busy = useRef(false), t = list.find(x => x.id === open);
  const save = x => merge('settings', { board: x }), room = Math.max(0, Math.min(MOST_TILES - list.length, MOST_PHOTOS - photos(journal).length - list.filter(x => x.pic).length));
  const up = useUpload(store, room, (id, { w, h }, f, n) => save({ [id]: { pic: true, text: '', w, h, pos: Date.now() + n } }));
  const add = async e => { e.preventDefault(); const text = words.trim(); if (!text) return setNote('Type a few words first.'); if (list.length >= MOST_TILES) return setNote(`A board holds ${MOST_TILES} things. Remove one first.`); if (busy.current) return; busy.current = true; setNote(''); try { await save({ [newId('w')]: { text, pos: Date.now() } }); setWords(''); } catch (err) { setNote(failure(err)); } busy.current = false; };
  return <Card title="Vision board">
    {!ready ? <Loading rows={2} /> : <>
      {list.length ? <ul className="board">{list.map((x, i) => <li key={x.id} data-big={x.big || undefined} data-words={x.pic ? undefined : i % 3} style={{ '--r': x.pic ? Math.min(2.2, Math.max(.6, x.w / x.h)) : 1.35 }}><button type="button" aria-label={`Change ${x.text || 'picture'}`} onClick={() => setOpen(x.id)}>{x.pic ? <><Picture store={store} id={x.id} small={!x.big} alt="" />{x.text && <span className="cap">{x.text}</span>}</> : <strong>{x.text}</strong>}</button></li>)}</ul>
        : <Empty title="What does it look like when you get there?">Add pictures and a few words. Places, skills, people, a room of your own.</Empty>}
      <form className="board-add" onSubmit={add} noValidate><input className="input" aria-label="Words for the board" maxLength={90} autoComplete="off" placeholder="Play one piece by heart" value={words} onChange={e => { setWords(e.target.value); setNote(''); }} /><Button type="submit" label="Add words" /><AddPictures up={up} label="Add pictures" primary /></form>
      <p role="alert" className="note">{note || up.note}</p></>}
    <Dialog isOpen={!!t} onOpenChange={o => !o && setOpen('')} width={520} padding={0} aria-labelledby="tile-title">{t && <Tile key={t.id} t={t} list={list} save={save} store={store} onClose={() => setOpen('')} />}</Dialog>
  </Card>;
}
function Tile({ t, list, save, store, onClose }) {
  const [text, setText] = useState(t.text || ''), [say, setSay] = useState(''), lock = useRef(false), i = list.findIndex(x => x.id === t.id);
  const run = async (f, done) => { if (lock.current) return; lock.current = true; setSay(''); try { await f(); done?.(); } catch (e) { setSay(why(e)); } lock.current = false; };
  const finish = () => { const v = text.trim(); if (!v && !t.pic) return setSay('Type a few words, or remove this.'); if (v === (t.text || '')) return onClose(); run(() => save({ [t.id]: { text: v } }), onClose); };
  return <form className="music" onSubmit={e => { e.preventDefault(); finish(); }} noValidate><h2 id="tile-title">{t.pic ? 'Picture' : 'Words'}</h2>
    {t.pic && <Picture store={store} id={t.id} small alt="" w={t.w} h={t.h} />}
    <label className="stacked">{t.pic ? 'Caption' : 'Words'}<input className="input" maxLength={90} autoComplete="off" value={text} onChange={e => { setText(e.target.value); setSay(''); }} /></label>
    <div className="row"><button type="button" className="chip" aria-pressed={!!t.big} onClick={() => run(() => save({ [t.id]: { big: !t.big } }))}>Large</button><button type="button" className="chip" disabled={i < 1} onClick={() => run(() => save(shift(list, t.id, -1)))}>Move earlier</button><button type="button" className="chip" disabled={i === list.length - 1} onClick={() => run(() => save(shift(list, t.id, 1)))}>Move later</button><span className="soft">{i + 1} of {list.length}</span></div>
    <p role="alert" className="note">{say}</p>
    <div className="row end"><div className="undo"><Remove name="this from the board" onRemove={() => run(async () => { if (t.pic) await store.remove(t.id); await save({ [t.id]: { gone: true } }); }, onClose)} /></div><Button type="submit" variant="primary" label="Done" /></div>
  </form>;
}

/* ---- letters ---- */
const DRAFT = 'letter-draft', drafted = who => { try { return sessionStorage.getItem(DRAFT + who) || ''; } catch { return ''; } }, draft = (who, v) => { try { v ? sessionStorage.setItem(DRAFT + who, v) : sessionStorage.removeItem(DRAFT + who); } catch { /* storage is off */ } };
function Letters({ data, today, who }) {
  const { journal, merge, ready } = data, all = letters(journal, today), of = s => all.filter(l => l.state === s), toast = useToast();
  const [text, setText] = useState(() => drafted(who)), [when, setWhen] = useState(yearsOn(today, 1)), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [open, setOpen] = useState(''), lock = useRef(false), l = all.find(x => x.id === open && x.state !== 'sealed');
  const quick = [['In a month', monthsOn(today, 1)], ['In six months', monthsOn(today, 6)], ['In a year', yearsOn(today, 1)]], first = Days.add(today, 1), last = yearsOn(today, 10);
  const seal = async e => {
    e.preventDefault(); if (lock.current) return; if (!text.trim()) return setNote('Write something first.'); if (!isDate(when) || when < first || when > last) return setNote('Choose a date from tomorrow to ten years from now.');
    lock.current = true; setBusy(true); setNote('');
    try { await merge('journal-' + today.slice(0, 7), { letters: { [newId('l')]: { text: text.trim(), date: today, open: when, at: Date.now() } } }); setText(''); draft(who, ''); toast({ body: `Sealed until ${fmt(when, LONG)}.` }); } catch (err) { setNote(failure(err)); } finally { lock.current = false; setBusy(false); }
  };
  const read = async x => { setOpen(x.id); if (!x.opened) try { await merge('journal-' + x.m, { letters: { [x.id]: { opened: Date.now() } } }); } catch { /* it simply stays marked as new */ } };
  const remove = async x => { try { await merge('journal-' + x.m, { letters: { [x.id]: { gone: true, text: null } } }); } catch (e) { toast({ type: 'error', body: failure(e) }); } };
  const Row = x => <li key={x.id}><Envelope open={x.state === 'opened'} /><span><strong>{x.state === 'sealed' ? `Opens ${fmt(x.open, LONG)}` : x.state === 'ready' ? 'Ready to open' : `For ${fmt(x.open, LONG)}`}</strong><span className="soft">Written {fmt(x.date, LONG)}</span></span><span className="row">{x.state !== 'sealed' && <Button variant={x.state === 'ready' ? 'primary' : undefined} label={x.state === 'ready' ? 'Open letter' : 'Read again'} onClick={() => read(x)} />}<Remove name={`the letter from ${fmt(x.date, LONG)}`} onRemove={() => remove(x)} /></span></li>;
  if (!ready) return <Card title="Letters"><Loading rows={2} /></Card>;
  return <>
    {of('ready').length > 0 && <Card title="A letter has arrived"><ul className="post">{of('ready').map(Row)}</ul></Card>}
    <Card title="Write to your future self"><form className="letter-new" onSubmit={seal} noValidate>
      <label className="stacked">Your letter<textarea className="input" rows={9} maxLength={5000} placeholder="Dear me," value={text} onChange={e => { setText(e.target.value); draft(who, e.target.value); setNote(''); }} /></label>
      <div className="letter-when"><label className="stacked">Open it on<input className="input" type="date" min={first} max={last} value={when} onChange={e => { setWhen(e.target.value); setNote(''); }} /></label><div className="row" role="group" aria-label="Quick dates">{quick.map(([q, d]) => <button key={q} type="button" className="chip" aria-pressed={when === d} onClick={() => { setWhen(d); setNote(''); }}>{q}</button>)}</div></div>
      <p role="alert" className="note">{note}</p><div className="row"><Button type="submit" variant="primary" label="Seal letter" isLoading={busy} /><p className="soft">You won’t be able to read or change it until that day.</p></div></form></Card>
    {of('sealed').length > 0 && <Card title="Sealed"><ul className="post">{of('sealed').map(Row)}</ul></Card>}
    {of('opened').length > 0 && <Card title="Opened"><ul className="post">{of('opened').reverse().map(Row)}</ul></Card>}
    <Dialog isOpen={!!l} onOpenChange={o => !o && setOpen('')} width={640} padding={0} aria-labelledby="letter-title">{l && <article className="letter"><p className="soft">{fmt(l.date, LONG)}</p><h2 id="letter-title">A letter from you</h2><p className="body">{l.text}</p><div><Button variant="primary" label="Close" onClick={() => setOpen('')} /></div></article>}</Dialog>
  </>;
}
const Envelope = ({ open }) => <svg className="envelope" viewBox="0 0 48 36" aria-hidden="true"><rect x="1.5" y="1.5" width="45" height="33" rx="4" /><path d={open ? 'M2 33 24 17 46 33' : 'M2 4 24 21 46 4'} />{!open && <circle cx="24" cy="20" r="6" />}</svg>;

/* ---- on this day ---- */
function Memory({ x, store }) {
  const facts = [x.mood && `You felt ${x.mood.toLowerCase()}`, x.total > 0 && `${x.done} of ${x.total} tasks done`, x.min > 0 && `${dur(x.min)} recorded`].filter(Boolean);
  return <article className="memory">{x.photos.length > 0 && <div className="memory-pics">{x.photos.slice(0, 3).map(p => <Picture key={p.id} store={store} id={p.id} small alt={p.caption || 'Photo from this day'} />)}</div>}<div><h3>{x.label}</h3><p className="soft">{fmt(x.d, { weekday: 'long', ...LONG })}</p>{x.lines.map(([l, t]) => <p key={l} className="body"><span className="soft">{l}</span>{t}</p>)}{facts.length > 0 && <p className="soft">{facts.join('. ')}.</p>}<a className="text-link" href={'#/journal/' + x.d}>Open that page</a></div></article>;
}
function OnThisDay({ data, stats, today, store }) {
  const list = lookBack(data, stats.days, today);
  return <Card title={fmt(today, { day: 'numeric', month: 'long' })}>{!data.ready ? <Loading rows={2} /> : list.length ? <div className="memory-list">{list.map(x => <Memory key={x.d} x={x} store={store} />)}</div>
    : <Empty title="Nothing to look back on yet." action={<Button variant="primary" label="Write today’s page" href="#/journal" />}>What you record today will come back here in a month, three months, six months and every year.</Empty>}</Card>;
}

/* For Home: only when there is a letter to open or something worth remembering. */
export function MemoryCards({ data, stats, today, store }) {
  const l = letters(data.journal, today).filter(x => x.state === 'ready'), x = worth(lookBack(data, stats.days, today));
  return <>{l.length > 0 && <Card title="A letter has arrived"><div className="arrived"><Envelope /><p>You wrote it to yourself on {fmt(l[0].date, LONG)}.{l.length > 1 && ` ${plural(l.length - 1, 'more letter')} ${l.length > 2 ? 'are' : 'is'} waiting too.`}</p><Button variant="primary" label="Open your letters" href="#/memories/letters" /></div></Card>}
    {x && <Card title="On this day" side={<a className="text-link" href="#/memories">All memories</a>}><Memory x={x} store={store} /></Card>}</>;
}

export default function Memories({ data, stats, today, arg, photoStore: store, who = '' }) {
  const at = TABS.some(([k]) => k === arg) ? arg : '', View = { '': OnThisDay, letters: Letters, photos: Photos, board: Board }[at];
  return <Page title="Memories" kanji="思い出" note={NOTE[at]} action={<Tabs base="#/memories" label="Memories" items={TABS} at={at} />}><View key={at} {...{ data, stats, today, store, who }} /></Page>;
}
