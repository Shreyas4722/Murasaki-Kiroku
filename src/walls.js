/* Your own pictures behind the focus timer. They are kept in this browser only: never uploaded, and never part of the public site. */
import { openPicture, shrink } from './pictures.js';
const DB = 'focus-pictures', BIG = 1920; export const MOST = 24;
const done = r => new Promise((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
const open = () => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('walls', { keyPath: 'id' }).createIndex('who', 'who'); return done(r); };
const use = async (mode, f) => { const db = await open(); try { return await done(f(db.transaction('walls', mode).objectStore('walls'))); } finally { db.close(); } };

export const walls = async who => (await use('readonly', s => s.index('who').getAll(who))).sort((a, b) => a.at - b.at);
export const dropWall = id => use('readwrite', s => s.delete(id));
export async function addWall(who, file) {
  const im = await openPicture(file), { blob } = await shrink(im, BIG); im.close();
  const w = { id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), who, name: file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Picture', at: Date.now(), blob };
  await use('readwrite', s => s.put(w)); return w;
}
const KEY = who => 'focus-bg:' + who;
export const chosen = who => { try { return localStorage.getItem(KEY(who)) || 'ring'; } catch { return 'ring'; } };
export const choose = (who, id) => { try { localStorage.setItem(KEY(who), id); } catch { /* storage is off */ } };
