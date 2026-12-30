/* Plans and daily logs, from whichever store the build uses. Writes one change at a time. */
import { useEffect, useRef, useState } from 'react';

export default function useGoals(store) {
  const [s, set] = useState({ plans: {}, logs: {}, ready: false, problem: '' });
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    let dead = false;
    const patch = p => { if (!dead) set(o => ({ ...o, ...p })); };
    const timer = setTimeout(() => patch({ problem: 'Your saved tasks haven’t loaded yet. Check your connection; this page keeps trying.' }), 10000);
    const off = store.open((rows, ready = true) => {
      const plans = {}, logs = {};
      for (const { id, data } of rows) {
        if (id.startsWith('plan-')) plans[id.slice(5)] = data;
        if (id.startsWith('log-')) logs[id.slice(4)] = data;
      }
      if (ready) clearTimeout(timer);
      patch(ready ? { plans, logs, ready, problem: '' } : { plans, logs });
    }, problem => { clearTimeout(timer); patch({ problem }); });
    return () => { dead = true; clearTimeout(timer); off(); };
  }, [store]);
  const merge = (id, data) => {
    const p = queue.current.then(() => store.merge(id, data));
    queue.current = p.catch(() => {});
    return p;
  };
  return { ...s, merge };
}
