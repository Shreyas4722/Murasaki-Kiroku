/* The six looks. One place for every colour; the page, the controls and the 3D ring all read from here. */
import { useSyncExternalStore } from 'react';
export const LOOKS = {
  murasaki: { name: 'Murasaki', kanji: '紫', note: 'Plum and raspberry', bg: '#1c1117', bg2: '#24151d', card: '#2d1a26', muted: '#3d2734', fg: '#faf5f7', soft: '#c9b5be', edge: '#8a7480', accent: '#d42a5f', glow: '#f0487d', onglow: '#1c1117', on3: '#faf5f7', panel: '#472538', dial: [0x5a1c39, 0xff2460, 0xff1d5e, 0xe9b4c6] },
  sakura: { name: 'Sakura', kanji: '桜', note: 'Soft pink', light: true, bg: '#fdf3f5', bg2: '#f9e6eb', card: '#ffffff', muted: '#f5dbe3', fg: '#33141f', soft: '#7a5060', edge: '#a07585', accent: '#b52d60', glow: '#b52d60', onglow: '#ffffff', panel: '#f5c9d6', dial: [0xb8557a, 0xff5a8f, 0xff5a90, 0xf6d3de] },
  yoru: { name: 'Yoru', kanji: '夜', note: 'Dark midnight', bg: '#0a0e1a', bg2: '#0f1524', card: '#151d30', muted: '#212c46', fg: '#eef2fb', soft: '#a3afc6', edge: '#6f7d9b', accent: '#3f66d6', glow: '#8fb0ff', onglow: '#0a0e1a', panel: '#1b2d61', dial: [0x14265c, 0x2f62ff, 0x5c8aff, 0xb9c8ec] },
  shiro: { name: 'Shiro', kanji: '白', note: 'Clean white', light: true, bg: '#fafaf8', bg2: '#f0f0ec', card: '#ffffff', muted: '#e6e5e0', fg: '#1c1b20', soft: '#5f5d66', edge: '#86848d', accent: '#5b3fa8', glow: '#5b3fa8', onglow: '#ffffff', panel: '#e2dcf1', dial: [0x8d86a3, 0xa58cff, 0x8160e0, 0xf2f0f7] },
  matcha: { name: 'Matcha', kanji: '抹茶', note: 'Green', bg: '#111a13', bg2: '#17231a', card: '#1d2c20', muted: '#2a3f2e', fg: '#f1f7ee', soft: '#afc2ae', edge: '#76907a', accent: '#3f7d3a', glow: '#a4d389', onglow: '#111a13', panel: '#27502c', dial: [0x24502a, 0x6cc552, 0x86d868, 0xd3e6c4] },
  fuji: { name: 'Fuji', kanji: '藤', note: 'Wisteria purple', bg: '#141022', bg2: '#1b1530', card: '#221a3b', muted: '#30264f', fg: '#f6f2ff', soft: '#b9afd2', edge: '#8478a6', accent: '#7a4bd8', glow: '#b592ff', onglow: '#140f22', panel: '#3a2470', dial: [0x3d2178, 0x7a3cff, 0x8f5bff, 0xcdbcf5] },
};
export const DEFAULT = 'murasaki';
const subs = new Set(); let now = DEFAULT;
try { const s = localStorage.getItem('look'); if (LOOKS[s]) now = s; } catch { /* storage is off */ }
const paint = () => { const l = LOOKS[now], r = document.documentElement; for (const k in l) if (typeof l[k] === 'string' && l[k][0] === '#') r.style.setProperty('--' + k, l[k]); r.style.setProperty('--on3', l.on3 || l.onglow); r.dataset.shade = l.light ? 'light' : 'dark'; r.style.colorScheme = r.dataset.shade; document.querySelector('meta[name=theme-color]')?.setAttribute('content', l.bg); };
export function setLook(name) { if (!LOOKS[name] || name === now) return; now = name; try { localStorage.setItem('look', name); } catch { /* storage is off */ } paint(); subs.forEach(f => f()); }
export const useLook = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => now);
paint();
