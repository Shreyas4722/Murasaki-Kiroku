/* The garden's own sounds, made in the browser, so there is nothing to download or license.
   Each sound is a function (ctx, out) that returns next(until): it books its notes up to that moment. */
export const SOUNDS = { water: 'Stream', rain: 'Rain', wind: 'Wind', crickets: 'Crickets', koto: 'Koto notes' };
const rand = (a, b) => a + Math.random() * (b - a);

// Noise that loops without a click: its end is blended into its beginning.
function noise(ctx, brown, sec = 6) {
  const n = sec * ctx.sampleRate | 0, x = ctx.sampleRate / 2 | 0, raw = new Float32Array(n + x), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0); let v = 0;
  for (let i = 0; i < raw.length; i++) { const w = Math.random() * 2 - 1; v = brown ? (v + .02 * w) / 1.02 : w; raw[i] = brown ? v * 3.5 : v * .5; }
  for (let i = 0; i < n; i++) { const k = i / x; d[i] = i < x ? raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k) : raw[i]; }
  const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, rand(0, sec)); return s;
}
const gain = (ctx, v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
const filter = (ctx, type, f, q = .7) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
const sway = (ctx, param, hz, depth) => { const o = ctx.createOscillator(), g = gain(ctx, depth); o.frequency.value = hz; o.connect(g).connect(param); o.start(); };
function blip(ctx, out, t, f0, f1, len, v) {
  const o = ctx.createOscillator(), g = gain(ctx, 0), p = ctx.createStereoPanner(); p.pan.value = rand(-.7, .7);
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(.012, len / 3)); g.gain.exponentialRampToValueAtTime(.0001, t + len); g.gain.linearRampToValueAtTime(0, t + len + .01);
  o.connect(g).connect(p).connect(out); o.start(t); o.stop(t + len + .02);
}
const every = (ctx, gap, play) => { let t = ctx.currentTime + .15; return until => { t = Math.max(t, ctx.currentTime + .02); while (t < until) { play(t); t += gap(); } }; };

// One plucked string (Karplus-Strong), drawn once per pitch.
const strings = new WeakMap();
function pluck(ctx, f) {
  const all = strings.get(ctx) || strings.set(ctx, new Map()).get(ctx); if (all.has(f)) return all.get(f);
  const sr = ctx.sampleRate, n = sr * 3.6 | 0, buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0), p = sr / f - .5, N = Math.floor(p), fr = p - N, line = new Float32Array(N + 1); let last = 0, peak = 0;
  for (let i = 0; i <= N; i++) { last += .55 * ((Math.random() * 2 - 1) - last); line[i] = last; }
  const mean = line.reduce((a, b) => a + b, 0) / line.length; for (let i = 0; i <= N; i++) line[i] -= mean;
  const keep = Math.pow(.001, 1 / (f * 3.2));
  for (let i = 0, j = 0; i < n; i++) { const a = line[j], b = line[(j + 1) % (N + 1)], y = a * (1 - fr) + b * fr; d[i] = a; line[j] = (y * .5 + b * .5) * keep; j = (j + 1) % (N + 1); peak = Math.max(peak, Math.abs(a)); }
  for (let i = 0; i < n; i++) d[i] *= Math.min(1, i / (sr * .002)) * Math.min(1, (n - i) / (sr * .4)) / peak;
  all.set(f, buf); return buf;
}
const string = (ctx, out, t, f, v, pan = 0) => { const s = ctx.createBufferSource(), g = gain(ctx, v), p = ctx.createStereoPanner(); s.buffer = pluck(ctx, f); p.pan.value = pan; s.connect(g).connect(p).connect(out); s.start(t); };
function room(ctx, out, wet) { // a soft echo, as if across the pond
  const n = ctx.sampleRate * 2.6 | 0, buf = ctx.createBuffer(2, n, ctx.sampleRate), c = ctx.createConvolver(), into = gain(ctx, 1);
  for (let k = 0; k < 2; k++) { const d = buf.getChannelData(k); let v = 0; for (let i = 0; i < n; i++) { v += .35 * ((Math.random() * 2 - 1) - v); d[i] = v * Math.pow(1 - i / n, 3); } }
  c.buffer = buf; into.connect(out); into.connect(c).connect(gain(ctx, wet)).connect(out); return into;
}
// The miyako-bushi scale of old koto music, over two and a half octaves from D.
const SCALE = [0, 1, 5, 7, 8], NOTES = [0, 1, 2].flatMap(o => SCALE.map(s => 146.83 * 2 ** (o + s / 12))).slice(0, 13);

const VOICES = {
  water(ctx, out) {
    const a = noise(ctx, true), low = filter(ctx, 'bandpass', 420, .5), g = gain(ctx, .5), b = noise(ctx, false), hi = filter(ctx, 'bandpass', 1500, .8), h = gain(ctx, .05);
    a.connect(low).connect(g).connect(out); b.connect(hi).connect(h).connect(out); sway(ctx, g.gain, .13, .12); sway(ctx, hi.frequency, .21, 420); sway(ctx, h.gain, .37, .018);
    return every(ctx, () => rand(.05, .34), t => { const f = rand(420, 1150); blip(ctx, out, t, f, f * rand(1.25, 1.9), rand(.04, .11), rand(.01, .045)); });
  },
  rain(ctx, out) {
    const a = noise(ctx, false), hp = filter(ctx, 'highpass', 900), lp = filter(ctx, 'lowpass', 6500), g = gain(ctx, .11); a.connect(hp).connect(lp).connect(g).connect(out); sway(ctx, g.gain, .07, .025);
    return every(ctx, () => rand(.03, .2), t => { const f = rand(1400, 3600); blip(ctx, out, t, f, f * .7, rand(.012, .035), rand(.006, .028)); });
  },
  wind(ctx, out) {
    const a = noise(ctx, true), f = filter(ctx, 'lowpass', 380, 1.1), g = gain(ctx, .42); a.connect(f).connect(g).connect(out); sway(ctx, f.frequency, .05, 170); sway(ctx, f.frequency, .13, 60); sway(ctx, g.gain, .08, .2); return () => {};
  },
  crickets(ctx, out) {
    const soft = filter(ctx, 'lowpass', 5200); soft.connect(out); const all = [[4180, -.6, .02], [4460, .5, .014], [3890, .1, .009]].map(([f, pan, v]) => every(ctx, () => rand(.75, 2.6), t => {
      const o = ctx.createOscillator(), g = gain(ctx, 0), p = ctx.createStereoPanner(), n = 3 + Math.random() * 4 | 0; o.frequency.value = f; p.pan.value = pan;
      for (let i = 0; i < n; i++) { const s = t + i * .062; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(v, s + .014); g.gain.linearRampToValueAtTime(0, s + .044); } o.connect(g).connect(p).connect(soft); o.start(t); o.stop(t + n * .062 + .05); }));
    return until => all.forEach(n => n(until));
  },
  koto(ctx, out) {
    const into = room(ctx, out, .5); let at = 7, left = 5;
    return every(ctx, () => --left > 0 ? [.55, .55, 1.1, 1.65][Math.random() * 4 | 0] : (left = 4 + Math.random() * 5 | 0, rand(3.4, 6.5)), t => { // a short phrase, then silence
      at += [-2, -1, -1, 1, 1, 2, 3, -3][Math.random() * 8 | 0]; if (at < 1 || at > 11) at = 5 + Math.random() * 3 | 0;
      const v = rand(.2, .34); string(ctx, into, t, NOTES[at], v, rand(-.25, .25)); if (left === 1) string(ctx, into, t + .03, NOTES[at > 7 ? 5 : 0], v * .7, -.2); else if (Math.random() < .14) string(ctx, into, t + .13, NOTES[at + 1], v * .5, .2);
    });
  },
};
const EVEN = { water: 1.15, rain: 2.1, wind: .8, crickets: 3, koto: 2.1 }; // so no sound drowns the others
export const voice = (ctx, out, kind) => { const g = gain(ctx, EVEN[kind]); g.connect(out); return VOICES[kind](ctx, g); };
export function ring(ctx, out, t) { [[8, 0], [10, .16], [12, .34]].forEach(([i, d]) => { const f = NOTES[i] * 2; blip(ctx, out, t + d, f, f * 1.0005, 1.9, .15); blip(ctx, out, t + d, f * 2.76, f * 2.76, .7, .034); }); }

// Plays the chosen sounds. The browser only allows this after a press, so play() is always called from one.
export function engine() {
  let ctx, master, timer, on = false, sleep; const live = new Map();
  const start = () => { if (ctx) return; const C = window.AudioContext || window.webkitAudioContext; ctx = new C(); const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 6; master = gain(ctx, 0); master.connect(lim).connect(ctx.destination); };
  const book = () => live.forEach(v => v.next(ctx.currentTime + 3)), glide = (p, v, s) => { const t = ctx.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + s); };
  let vol = .6; const loud = () => vol * vol * 1.4;
  return {
    play(kinds) {
      start(); clearTimeout(sleep); ctx.resume();
      for (const [k, v] of live) if (!kinds.includes(k)) { live.delete(k); glide(v.g.gain, 0, .6); setTimeout(() => v.g.disconnect(), 800); }
      for (const k of kinds) if (!live.has(k)) { const g = gain(ctx, 0); g.connect(master); live.set(k, { g, next: voice(ctx, g, k) }); glide(g.gain, 1, 1.4); }
      if (!on) { on = true; glide(master.gain, loud(), 1); timer = setInterval(book, 500); } book();
    },
    pause() { if (!on) return; on = false; clearInterval(timer); glide(master.gain, 0, .5); sleep = setTimeout(() => ctx?.suspend(), 700); },
    volume(v) { vol = v / 100; if (on) glide(master.gain, loud(), .1); },
    chime() { try { start(); ctx.resume(); const g = gain(ctx, Math.max(.15, vol)); g.connect(ctx.destination); ring(ctx, g, ctx.currentTime + .05); setTimeout(() => { g.disconnect(); if (!on) ctx?.suspend(); }, 3500); } catch { /* no sound on this device */ } },
    close() { clearInterval(timer); clearTimeout(sleep); live.clear(); if (ctx && ctx.state !== 'closed') ctx.close(); ctx = null; on = false; },
  };
}
