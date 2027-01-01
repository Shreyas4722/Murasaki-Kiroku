/* Your own pictures behind the focus timer. They are kept in this browser only: never uploaded, and never part of the public site. */
const DB = 'focus-pictures', BIG = 1920; export const MOST = 24;
const done = r => new Promise((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
const open = () => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('walls', { keyPath: 'id' }).createIndex('who', 'who'); return done(r); };
const use = async (mode, f) => { const db = await open(); try { return await done(f(db.transaction('walls', mode).objectStore('walls'))); } finally { db.close(); } };

export const walls = async who => (await use('readonly', s => s.index('who').getAll(who))).sort((a, b) => a.at - b.at);
export const dropWall = id => use('readwrite', s => s.delete(id));
// Shrinks a picture to screen size before keeping it, which also leaves out its hidden details, such as where a photo was taken.
export async function addWall(who, file) {
  if (file.size > 40e6) throw Error('size'); let im; try { im = await createImageBitmap(file); } catch { throw Error('kind'); }
  const k = Math.min(1, BIG / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
  const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); im.close();
  const blob = await new Promise(r => c.toBlob(r, 'image/webp', .84)), w = { id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), who, name: file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Picture', at: Date.now(), blob };
  await use('readwrite', s => s.put(w)); return w;
}
const KEY = who => 'focus-bg:' + who;
export const chosen = who => { try { return localStorage.getItem(KEY(who)) || 'ring'; } catch { return 'ring'; } };
export const choose = (who, id) => { try { localStorage.setItem(KEY(who), id); } catch { /* storage is off */ } };
