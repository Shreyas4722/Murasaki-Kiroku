/* The living picture. It starts dark, and each part takes on its colours as the month's focus time grows. */
import { useEffect, useRef, useState } from 'react';
import art from './art/garden.webp';
import { FULL, PARTS, light, seasonOf } from './garden.js';

const W = 960, G = 240; // the picture, and the 4 px grid its pixel art sits on
const soft = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const canvas = () => Object.assign(document.createElement('canvas'), { width: W, height: W });
const LAMPS = [[203, 775, 0, 60], [40, 655, 2, 95], [85, 470, 3, 80], [176, 490, 3, 32], [218, 478, 3, 24], [608, 496, 6, 40], [654, 498, 6, 40], [641, 630, 6, 45], [888, 525, 8, 60], [866, 797, 8, 60]];
const FALL = { winter: ['#ffffff', '#dfe6ff', '#ffc7cf'], spring: ['#f0467d', '#ff9bb5', '#ffc7cf'], summer: ['#ffc7cf', '#bfe3a8', '#8fcf9a'], autumn: ['#ff8a45', '#e0525a', '#ffc06b'] };

let masks, loading; const inks = {};
function makeMasks() {
  return PARTS.map(p => { const m = new Float32Array(G * G); for (const [cx, cy, rx, ry] of p.area) for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const v = 1 - soft((Math.hypot((x * 4 - cx) / rx, (y * 4 - cy) / ry) - .45) / .88); if (v > m[y * G + x]) m[y * G + x] = v; } return m; });
}
const picture = () => loading ||= new Promise((yes, no) => { const im = new Image(); im.onload = () => yes(im); im.onerror = () => { loading = null; no(new Error('picture')); }; im.src = art; });
// The full colours for a season, and the same picture asleep. In summer and autumn the blossom turns to leaves.
async function ink(season) {
  if (inks[season]) return inks[season];
  const x = canvas().getContext('2d', { willReadFrequently: true }); x.drawImage(await picture(), 0, 0, W, W); masks ||= makeMasks();
  const full = x.getImageData(0, 0, W, W).data, dim = new Uint8ClampedArray(full.length), lily = masks[1], young = masks[7], elder = masks[9], lamp = masks[3], leaf = { summer: [.42, .78, .5], autumn: [1, .56, .26] }[season];
  for (let i = 0, n = 0; i < full.length; i += 4, n++) {
    const r = full[i], g = full[i + 1], b = full[i + 2], l = r * .3 + g * .55 + b * .15, v = Math.min(1, l / 215); dim[i] = 20 + v * 70; dim[i + 1] = 22 + v * 76; dim[i + 2] = 46 + v * 108; dim[i + 3] = 255;
    if (leaf) { const k = ((n / W | 0) >> 2) * G + (n % W >> 2), tree = Math.max(elder[k], young[k]) * (1 - lamp[k]) * (1 - lily[k]), top = Math.max(r, b), pink = soft(((top - g) / (top || 1) - .33) / .13) * soft((r - g - 12) / 22) * soft((b - g) / 18) * soft((top - 60) / 40) * tree; if (pink) { const t = Math.min(255, top * 1.05); full[i] += (t * leaf[0] - r) * pink; full[i + 1] += (t * leaf[1] - g) * pink; full[i + 2] += (t * leaf[2] - b) * pink; } }
  }
  return inks[season] = { full, dim };
}
function blend(ctx, { full, dim }, min) {
  const lit = light(min), w = new Float32Array(G * G), all = soft((min - 1020) / (FULL - 1020)), out = ctx.createImageData(W, W), d = out.data;
  lit.forEach((a, k) => { const m = masks[k]; if (a) for (let i = 0; i < w.length; i++) if (m[i]) w[i] = 1 - (1 - w[i]) * (1 - m[i] * a); });
  for (let y = 0, j = 0; y < W; y++) for (let x = 0, r = (y >> 2) * G; x < W; x++, j += 4) { const a = Math.max(w[r + (x >> 2)], all); d[j] = dim[j] + (full[j] - dim[j]) * a; d[j + 1] = dim[j + 1] + (full[j + 1] - dim[j + 1]) * a; d[j + 2] = dim[j + 2] + (full[j + 2] - dim[j + 2]) * a; d[j + 3] = 255; }
  ctx.putImageData(out, 0, 0);
}
const bits = Array.from({ length: 46 }, () => ({ x: Math.random() * W, y: Math.random() * W, v: 14 + Math.random() * 26, k: Math.random() * 7, big: Math.random() > .6 }));
function paint(c, base, { min, flies, season }, t, still) {
  const lit = light(min); c.drawImage(base, 0, 0);
  if (!still) for (let y = 700; y < W; y += 4) { const dx = Math.round(Math.sin(y * .13 + t * 1.5) * Math.sin(y * .031 - t * .6) * (y - 690) / 270 * 2) * 4; if (dx) c.drawImage(base, 340, y, 430, 4, 340 + dx, y, 430, 4); }
  c.globalCompositeOperation = 'lighter';
  for (const [x, y, k, r] of LAMPS) { if (!lit[k]) continue; const a = lit[k] * (still ? 1 : .86 + .14 * Math.sin(t * 2.3 + x)), R = r * 2.3, g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, `rgba(255,120,60,${.34 * a})`); g.addColorStop(.4, `rgba(240,70,90,${.13 * a})`); g.addColorStop(1, 'rgba(240,70,125,0)'); c.fillStyle = g; c.fillRect(x - R, y - R, 2 * R, 2 * R); }
  c.globalCompositeOperation = 'source-over';
  const n = Math.round(6 + Math.min(1, min / 720) * 40), tint = FALL[season], px = v => (v >> 2) << 2;
  for (let i = 0; i < n; i++) { const p = bits[i]; c.fillStyle = tint[i % 3]; c.fillRect(px((p.x + t * p.v * .45 + Math.sin(t + p.k) * 18 + W) % W), px((p.y + t * p.v) % W), p.big ? 8 : 4, 4); }
  for (let i = 0; i < Math.min(30, flies || 0); i++) { // one firefly for each day of the streak
    const x = px(90 + (i * 263) % 790 + Math.sin(t * .35 + i * 1.7) * 46), y = px(560 + (i * 149) % 330 + Math.sin(t * .5 + i * 2.3) * 34), a = still ? .9 : .55 + .45 * Math.sin(t * 1.6 + i * 1.3);
    c.fillStyle = `rgba(190,255,130,${.16 * a})`; c.fillRect(x - 8, y - 4, 20, 12); c.fillRect(x - 4, y - 8, 12, 20); c.fillStyle = `rgba(240,255,170,${.35 + .65 * a})`; c.fillRect(x, y, 4, 4);
  }
}

export default function Scene({ min, month, flies = 0, still = false, label, onState }) {
  const ref = useRef(null), now = useRef(null), [state, setState] = useState('loading'), step = Math.min(FULL, Math.round(min * 4) / 4), season = seasonOf(month);
  now.current = { min: step, flies, season };
  const run = useRef(null);
  useEffect(() => {
    const el = ref.current, c = el.getContext('2d'), quiet = matchMedia('(prefers-reduced-motion: reduce)'), base = canvas(), bx = base.getContext('2d'); let dead = false, raf = 0, last = 0, seen = false, drawn = '', io;
    const stop = () => still || quiet.matches;
    ink(season).then(k => {
      if (dead) return; setState('ready'); onState?.('ready');
      const draw = n => { const o = now.current; if (drawn !== o.min) { blend(bx, k, o.min); drawn = o.min; } paint(c, base, o, stop() ? 3 : n / 1000, stop()); };
      const loop = n => { raf = 0; if (dead || !seen || stop()) return; if (n - last > 32) { last = n; draw(n); } raf = requestAnimationFrame(loop); };
      run.current = () => { if (dead) return; if (stop()) draw(0); else if (seen && !raf) raf = requestAnimationFrame(loop); };
      draw(0); io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run.current(); }); io.observe(el); quiet.addEventListener('change', run.current);
    }).catch(() => { if (!dead) { setState('failed'); onState?.('failed'); } });
    return () => { dead = true; cancelAnimationFrame(raf); io?.disconnect(); if (run.current) quiet.removeEventListener('change', run.current); run.current = null; };
  }, [season, still]);
  useEffect(() => { run.current?.(); }, [step, flies]);
  return <canvas ref={ref} width={W} height={W} className="scene" data-state={state} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />;
}
