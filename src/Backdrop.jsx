/* What sits behind the focus timer: the garden in its ring, the whole garden, or a picture of your own. */
import { useEffect, useRef, useState } from 'react';
import { PhotoIcon } from '@heroicons/react/24/outline';
import { Button } from '@astryxdesign/core/Button';
import { Dialog } from '@astryxdesign/core/Dialog';
import Scene from './Scene.jsx';
import { MOST, addWall, choose, chosen, dropWall, walls } from './walls.js';

const WHY = { size: 'is too big. Use one under 40 MB', kind: 'isn’t a picture this browser can open. Try a JPG, PNG or WebP' };
export function useBackdrop(who) {
  const [list, setList] = useState([]), [pick, setPick] = useState(() => chosen(who)), urls = useRef(new Map());
  const show = w => { if (!urls.current.has(w.id)) urls.current.set(w.id, URL.createObjectURL(w.blob)); return { id: w.id, name: w.name, url: urls.current.get(w.id) }; };
  useEffect(() => { let dead = false; const m = urls.current; walls(who).then(l => { if (!dead) setList(l.map(show)); }).catch(() => {}); return () => { dead = true; m.forEach(u => URL.revokeObjectURL(u)); m.clear(); }; }, [who]);
  const set = id => { choose(who, id); setPick(id); };
  const add = async files => {
    let note = '', last; for (const f of files) { if (list.length + (last?.n || 0) >= MOST) { note = `You can keep ${MOST} pictures. Remove one first.`; break; } try { const w = show(await addWall(who, f)); last = { id: w.id, n: (last?.n || 0) + 1 }; setList(l => [...l, w]); } catch (e) { note = WHY[e.message] ? `“${f.name}” ${WHY[e.message]}.` : 'That picture couldn’t be kept. This browser may be out of space or in private mode.'; } }
    if (last) set(last.id); return note;
  };
  const drop = async id => { try { await dropWall(id); } catch { return 'That picture couldn’t be removed. Try again.'; } setList(l => l.filter(w => w.id !== id)); if (pick === id) set('ring'); URL.revokeObjectURL(urls.current.get(id)); urls.current.delete(id); return ''; };
  const wall = list.find(w => w.id === pick); return { list, pick: pick === 'garden' ? 'garden' : wall ? pick : 'ring', wall, set, add, drop };
}

export const Backdrop = ({ bg, scene }) => bg.pick !== 'ring' && <div className="wall" aria-hidden="true">{bg.wall ? <img key={bg.pick} src={bg.wall.url} alt="" /> : <Scene {...scene} />}</div>;

export function BackdropPicker({ bg, scene }) {
  const [open, setOpen] = useState(false), [note, setNote] = useState(''), [busy, setBusy] = useState(false), file = useRef(null);
  const take = async e => { const files = [...e.target.files]; e.target.value = ''; if (!files.length) return; setBusy(true); setNote(''); setNote(await bg.add(files)); setBusy(false); };
  const Tile = ({ id, name, children }) => <button type="button" className="tile" aria-pressed={bg.pick === id} aria-label={name} onClick={() => bg.set(id)}>{children}<span>{name}</span></button>;
  return <>
    <button type="button" className="chip bg-open" aria-haspopup="dialog" onClick={() => { setNote(''); setOpen(true); }}><PhotoIcon aria-hidden="true" />Background</button>
    <Dialog isOpen={open} onOpenChange={setOpen} width={640} padding={0} aria-labelledby="bg-title"><div className="music">
      <div className="card-top"><h2 id="bg-title">Focus background</h2><Button label="Close" onClick={() => setOpen(false)} /></div>
      <ul className="tiles-bg">
        <li>{Tile({ id: 'ring', name: 'Garden in the ring', children: <div className="ring-tile"><Scene {...scene} still /></div> })}</li><li>{Tile({ id: 'garden', name: 'Whole garden', children: <Scene {...scene} still /> })}</li>
        {bg.list.map(w => <li key={w.id}>{Tile({ id: w.id, name: w.name, children: <img src={w.url} alt="" /> })}<button type="button" className="text-link" aria-label={`Remove ${w.name}`} onClick={async () => setNote(await bg.drop(w.id))}>Remove</button></li>)}
      </ul>
      <div><input ref={file} type="file" accept="image/*" multiple hidden onChange={take} /><Button variant="primary" label="Add your pictures" isLoading={busy} onClick={() => file.current.click()} /></div>
      <p role="alert" className="note">{note}</p>
      <p className="soft">Use any picture you like, such as your favourite anime. Pictures stay in this browser and are never uploaded, so add them again on your other devices.</p>
    </div></Dialog></>;
}
