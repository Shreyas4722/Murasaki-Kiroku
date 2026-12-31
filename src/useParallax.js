/* Scroll parallax. data-depth: above 0 lags behind the page (far away), below 0 runs ahead (close). One loop, transforms only. */
import { useEffect } from 'react';
export default function useParallax() {
  useEffect(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)'); let raf = 0;
    const draw = () => {
      raf = 0; const moves = []; // measure everything first, then move, so layout runs once
      for (const el of document.querySelectorAll('[data-depth]')) {
        if (calm.matches) { moves.push([el, '']); continue; }
        const travel = Math.min(innerHeight, scrollY); if (travel >= innerHeight) continue;
        const v = Math.round(travel * el.dataset.depth * 10) / 10, side = el.dataset.axis === 'x';
        moves.push([el, `translate3d(${side ? v : 0}px,${side ? 0 : v}px,0)`]);
      }
      for (const [el, t] of moves) if (el.style.transform !== t) el.style.transform = t;
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(draw); };
    addEventListener('scroll', wake, { passive: true }); addEventListener('resize', wake); calm.addEventListener('change', wake); wake();
    return () => { cancelAnimationFrame(raf); removeEventListener('scroll', wake); removeEventListener('resize', wake); calm.removeEventListener('change', wake); };
  }, []);
}
