/* Photo files for the private Claude page, which has no file storage: kept in this browser only. */
const wait = r => new Promise((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
const use = async (mode, f) => { const r = indexedDB.open('photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); const db = await wait(r); try { return await wait(f(db.transaction('files', mode).objectStore('files'))); } finally { db.close(); } };
export default {
  local: true,
  async add(id, big, small) { await use('readwrite', s => s.put(big, id)); await use('readwrite', s => s.put(small, id + '-s')); },
  async get(id, small) { const b = await use('readonly', s => s.get(small ? id + '-s' : id)); if (!b) throw Error('missing'); return b; },
  async remove(id) { await use('readwrite', s => s.delete(id)); await use('readwrite', s => s.delete(id + '-s')); },
};
