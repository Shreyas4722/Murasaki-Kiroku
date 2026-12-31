/* Plans, daily logs, journal pages and settings, from whichever store the build uses. Writes one change at a time. */
import { useCallback, useEffect, useRef, useState } from 'react';

const BLANK = { plans: {}, logs: {}, journal: {}, settings: {} }, KIND = { plan: 'plans', log: 'logs', journal: 'journal' };
export default function useGoals(store) {
  const [s, set] = useState({ ...BLANK, ready: false, problem: '' }), [go, setGo] = useState(0);
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    let dead = false;
    const patch = p => { if (!dead) set(o => ({ ...o, ...p })); };
    const timer = setTimeout(() => patch({ problem: 'Your saved tasks haven’t loaded yet. Check your connection.' }), 10000);
    const off = store.open((rows, ready = true) => {
      const all = { plans: {}, logs: {}, journal: {}, settings: {} };
      for (const { id, data } of rows) { const i = id.indexOf('-'), k = KIND[id.slice(0, i)]; if (k) all[k][id.slice(i + 1)] = data; else if (id === 'settings') all.settings = data; }
      if (ready) clearTimeout(timer);
      patch(ready ? { ...all, ready, problem: '' } : all);
    }, problem => { clearTimeout(timer); patch({ problem }); });
    return () => { dead = true; clearTimeout(timer); off(); };
  }, [store, go]);
  const merge = useCallback((id, data) => { const p = queue.current.then(() => store.merge(id, data)); queue.current = p.catch(() => {}); return p; }, [store]);
  const retry = () => { set(o => ({ ...o, problem: '' })); setGo(n => n + 1); };
  return { ...s, merge, retry };
}
export const failure = e => e?.code === '23514' ? 'This needs the latest database update. The README explains how to run it.' : 'That didn’t save. Check your connection, then try again.';
