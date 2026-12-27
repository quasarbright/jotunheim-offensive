// The Berserk dial: a ring of red glass that scoring fills round a snarling bear (a berserker is a "bear shirt"), over a black foot that says what to press once it's full. He's a real model, drawn once (src/art/display.js), and her runes light him.
// It's at the bottom of the screen, and by thumb it's the button itself. Its looks are `.dial` in style.css.
import { RUSH } from './config.js';

import { pictures, OPEN } from './art/display.js';
import { clamp01 } from './math.js';

let kept = null, waiting = []; // the pictures of everything (src/art/display.js), taken once
export const whenDrawn = (f) => { if (kept) f(kept); else waiting.push(f); };
export function drawDisplay() { if (kept) return; kept = pictures(Math.min(3, Math.max(1.5, (globalThis.devicePixelRatio || 1) * (innerWidth >= 1800 ? 1.5 : 1)))); waiting.forEach((f) => f(kept)); waiting = []; }
// `press` is what the foot says once it's full.
export const dial = (press) => `<canvas></canvas><p class="press">${press}</p><b class="secs"></b>`;
// Puts the dial together out of its pictures: him, cold or hot, the ring as far as it's filled, and the light of every rune that's lit. `runes` is how bright each one is, 0 and up.
export function drawDial(el, { left, hot, runes }) {
  const c = el.firstElementChild; if (!kept || !c?.getContext) return; const px = kept.cold.width, q = c.getContext('2d'), k = px / (kept.half * 2), turn = (a) => (a - 90) * Math.PI / 180; if (c.width !== px) c.width = c.height = px;
  q.globalCompositeOperation = 'copy'; q.drawImage(hot ? kept.hot : kept.cold, 0, 0); q.globalCompositeOperation = 'source-over';
  if (left > 0.002) { q.save(); q.beginPath(); q.moveTo(px / 2, px / 2); q.arc(px / 2, px / 2, 90 * k, turn(-OPEN), turn(OPEN * (2 * clamp01(left) - 1))); q.clip(); q.drawImage(kept.fill, 0, 0); q.restore(); }
  q.globalCompositeOperation = 'lighter'; runes.forEach((on, i) => { for (let a = on * (hot ? 0.28 : 1); a > 0.02; a -= 1) { q.globalAlpha = Math.min(1, a); q.drawImage(kept.light[i], 0, 0); } }); q.globalAlpha = 1; q.globalCompositeOperation = 'source-over';
}
// Pressed too soon: it shakes its head.
export function shakeDial(el) { el.classList.remove('soon'); void el.offsetWidth; el.classList.add('soon'); clearTimeout(el.shaking); el.shaking = setTimeout(() => el.classList.remove('soon'), 450); }
// Follows `game.rush`. It touches the page only when something changes.
export function turnDial(el, { left, on }, runes = []) {
  const is = on ? 'raging' : left >= 1 ? 'full' : '', full = left.toFixed(3), secs = on ? String(Math.ceil(left * RUSH.time)) : '', was = el.shown ||= {};
  if (was.is !== is) { was.is = is; el.classList.toggle('raging', is === 'raging'); el.classList.toggle('full', is === 'full'); el.classList.remove('soon'); }
  if (was.full !== full) { was.full = full; el.style.setProperty('--left', full); } if (was.secs !== secs) { was.secs = secs; el.lastElementChild.textContent = secs; }
  const hot = is !== '', shown = Math.round(left * 250) / 250, look = `${kept ? 1 : 0} ${hot} ${shown} ${runes.map((r) => Math.round(r * 12))}`; if (was.look !== look) { was.look = look; drawDial(el, { left: shown, hot, runes }); }
}
