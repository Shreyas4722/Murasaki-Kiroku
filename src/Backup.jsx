/* The backup card in Settings. Making the file can take a while, and phones only save from a fresh tap, so there the second tap saves it. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import Days from './days.js';
import { makeBackup } from './backup.js';
import { fmt, plural } from './format.js';

const size = n => n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(1)} MB`;
const phone = () => matchMedia('(pointer: coarse)').matches;
export default function Backup({ data, photos, ready, save }) {
  const [step, setStep] = useState(null), [made, setMade] = useState(null), [note, setNote] = useState(''), alive = useRef(true), url = useRef('');
  useEffect(() => { alive.current = true; return () => { alive.current = false; if (url.current) setTimeout(u => URL.revokeObjectURL(u), 60000, url.current); }; }, []);
  const last = data.settings.backup;
  const kept = b => { setNote('Saved. Keep the file somewhere other than this device too.'); if (!b.missing) save({ backup: Days.today() }); };
  const download = b => { if (url.current) URL.revokeObjectURL(url.current); url.current = URL.createObjectURL(b.blob); const a = document.createElement('a'); a.href = url.current; a.download = b.name; document.body.append(a); a.click(); a.remove(); kept(b); };
  const make = async () => {
    if (step) return; setMade(null); setNote(''); setStep([0, 0]);
    try {
      const b = await makeBackup(data, { today: Days.today(), get: id => photos.get(id), onStep: (a, n) => alive.current && setStep([a, n]) }); if (!alive.current) return;
      setMade(b); if (!phone()) download(b);
    } catch { if (alive.current) setNote('The backup couldn’t be made. Close other tabs, then try again.'); }
    if (alive.current) setStep(null);
  };
  const keep = async () => {
    const file = new File([made.blob], made.name, { type: 'application/zip' });
    if (phone() && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return kept(made); } catch (e) { if (e.name === 'AbortError') return; } }
    download(made);
  };
  return (
    <div className="nudge">
      <p>Download your tasks, history, journal, letters and photos as one file. You can read it without this site.</p>
      <div className="row">{made && !step ? <Button variant="primary" label={phone() ? `Save the file (${size(made.blob.size)})` : 'Download again'} onClick={keep} /> : <Button variant="primary" label={step ? 'Making your backup' : 'Make a backup'} isLoading={!!step} isDisabled={!ready} onClick={make} />}{made && !step && <button type="button" className="text-link" onClick={make}>Make a new one</button>}</div>
      <p role="status" className="soft">{step ? step[1] ? `Fetching pictures: ${step[0]} of ${step[1]}` : 'Gathering your records…' : made ? `${size(made.blob.size)}, with ${plural(made.pictures, 'picture')}.` : last ? `Last backup: ${fmt(last, { day: 'numeric', month: 'long', year: 'numeric' })}.` : 'You haven’t made a backup yet.'}</p>
      {made?.missing > 0 && !step && <p role="alert"><strong>{plural(made.missing, 'picture')} couldn’t be fetched.</strong> The file lists which. Check your connection, then make a new one.</p>}
      <p className="note" role="status">{note}</p>
      <p className="soft">The file isn’t locked, and it includes letters that are still sealed. Pictures you added as Focus backgrounds aren’t in it.</p>
    </div>
  );
}
