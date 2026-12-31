/* How the garden grows. No page code here.
   Each month has its own garden, worked out from the focus timer's entries in that month's log, so nothing extra is saved. */
import { spent } from './time.js';

export const FULL = 1200; // 20 hours wakes the whole picture
// at: minutes of focus that wake the part. pin: where to tap. area: soft shapes [x, y, rx, ry] on the 960 px picture.
export const PARTS = [
  { id: 'stone', name: 'the first stone lantern', at: 1, pin: [203, 775], area: [[203, 775, 95, 110]] },
  { id: 'lily', name: 'the lily pad and its flowers', at: 30, pin: [105, 890], area: [[120, 850, 170, 120], [320, 880, 110, 50]] },
  { id: 'great', name: 'the great lantern', at: 75, pin: [50, 655], area: [[40, 655, 120, 120]] },
  { id: 'hanging', name: 'the hanging lanterns', at: 120, pin: [85, 470], area: [[85, 470, 95, 95], [172, 490, 26, 36], [216, 480, 20, 28]] },
  { id: 'koi', name: 'the koi', at: 180, pin: [515, 890], area: [[515, 900, 150, 80]] },
  { id: 'bridge', name: 'the bridge', at: 240, pin: [450, 590], area: [[450, 620, 190, 95]] },
  { id: 'lamps', name: 'the lamps by the water', at: 330, pin: [640, 660], area: [[630, 500, 95, 85], [640, 630, 85, 130], [635, 840, 70, 70]] },
  { id: 'tree', name: 'the young tree', at: 420, pin: [600, 440], area: [[600, 440, 200, 110], [590, 540, 90, 90]] },
  { id: 'far', name: 'the far lantern', at: 510, pin: [888, 525], area: [[888, 525, 95, 95], [865, 790, 100, 110]] },
  { id: 'elder', name: 'the old tree', at: 600, pin: [230, 130], area: [[230, 120, 330, 210], [110, 300, 150, 190], [500, 220, 130, 120]] },
  { id: 'steps', name: 'the stone steps', at: 720, pin: [780, 650], area: [[790, 620, 220, 140], [840, 880, 170, 110]] },
  { id: 'pagoda', name: 'the pagoda', at: 840, pin: [850, 300], area: [[850, 300, 190, 320]] },
  { id: 'visitor', name: 'the visitor', at: 1020, pin: [302, 650], area: [[302, 650, 85, 170]] },
  { id: 'sky', name: 'the evening sky', at: FULL, pin: [650, 170], area: [] }, // the rest of the picture
];
export const cap = s => s[0].toUpperCase() + s.slice(1);

// The focus sessions of a month, oldest first. Time added by hand is part of your record, but only the timer grows the garden.
export const sessions = (logs, m) => Object.keys(logs[m]?.time || {}).sort().flatMap(d => spent(logs, d).filter(e => e.focus).map(e => ({ ...e, d })));
export function grow(logs, m, skip) {
  let min = 0; const by = {};
  for (const e of sessions(logs, m)) { if (e.id === skip) continue; const was = min; min += e.min; for (const p of PARTS) if (was < p.at && min >= p.at) by[p.id] = e; }
  return { min, by };
}
// How far each part has come, 0 to 1. The next part brightens minute by minute, then wakes fully.
export const light = min => PARTS.map((p, i) => { if (min >= p.at) return 1; const from = i ? PARTS[i - 1].at : 0; return min <= from ? 0 : (min - from) / (p.at - from) * .7; });
export const awake = min => PARTS.filter(p => min >= p.at).length;
export const nextPart = min => PARTS.find(p => min < p.at);
export const seasonOf = m => ['winter', 'spring', 'summer', 'autumn'][Math.floor(+m.slice(5, 7) % 12 / 3)];
// Earlier months in which something grew, newest first.
export const album = (logs, today) => Object.keys(logs).filter(m => m < today.slice(0, 7)).sort().reverse().map(m => ({ m, min: grow(logs, m).min })).filter(x => x.min > 0);
