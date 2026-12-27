// Berserk's meter is a snarling bear (a berserker is a "bear shirt"). Scoring turns him from gray to red, and once he's full his eyes glow and it says what to press. While Berserk runs, the red drains out again.
// He's a real model, drawn once (src/art/display.js), and her runes light him. He's at the bottom of the screen, and by thumb he's the button itself. His looks are `.dial` in style.css.
import { RUSH } from './config.js';
import { pictures } from './art/display.js';
import { clamp01 } from './math.js';

let kept = null, waiting = []; // the pictures of everything (src/art/display.js), taken once
export const whenDrawn = (f) => { if (kept) f(kept); else waiting.push(f); };
export function drawDisplay() { if (kept) return; try { kept = pictures(Math.min(3, Math.max(1.5, (globalThis.devicePixelRatio || 1) * (innerWidth >= 1800 ? 1.5 : 1)))); } catch (e) { return console.error(e); } waiting.forEach((f) => f(kept)); waiting = []; }
// `press` is what it says under him once he's full.
export const dial = (press) => `<canvas class="aura"></canvas><canvas class="head"></canvas><canvas class="eyes"></canvas><p class="press">${press}</p><b class="secs"></b>`;
// How red he is, 0 to 1. The last step is held back, so nearly full never looks like full. In Berserk he starts as red as he gets, and it drains.
export const redness = (left, on = false) => on || left >= 1 ? clamp01(left) : 0.85 * clamp01(left) ** 0.6;
// Puts him together out of his pictures: gray, as much red as he has, and the light of every rune that's lit. `runes` is how bright each one is, 0 and up.
export function drawDial(el, { red, runes }) {
  if (!kept) return; const [aura, c, eyes] = el.querySelectorAll('canvas'), px = kept.cold.width, q = c.getContext('2d'); if (c.width !== px) { c.width = c.height = px; for (const [e, p] of [[aura, kept.aura], [eyes, kept.eyes]]) { e.width = e.height = px; e.getContext('2d').drawImage(p, 0, 0); } }
  const put = (how, p, a = 1) => { q.globalCompositeOperation = how; q.globalAlpha = a; q.drawImage(p, 0, 0); };
  put('copy', kept.cold); if (red > 0.002) { put('source-over', kept.hot, red); put('lighter', kept.hot, 0.3 * red); } // and brighter as he gets redder
  runes.forEach((on, i) => { for (let a = on * (1 - 0.5 * red); a > 0.02; a -= 1) put('lighter', kept.light[i], Math.min(1, a)); }); put('destination-in', kept.cold); put('destination-over', kept.shade);
}
// Pressed too soon: it shakes its head.
export function shakeDial(el) { el.classList.remove('soon'); void el.offsetWidth; el.classList.add('soon'); clearTimeout(el.shaking); el.shaking = setTimeout(() => el.classList.remove('soon'), 450); }
// Follows `game.rush`. It touches the page only when something changes.
export function turnDial(el, { left, on }, runes = []) {
  const is = on ? 'raging' : left >= 1 ? 'full' : '', full = left.toFixed(3), secs = on ? String(Math.ceil(left * RUSH.time)) : '', was = el.shown ||= {};
  if (was.is !== is) { was.is = is; el.classList.toggle('raging', is === 'raging'); el.classList.toggle('full', is === 'full'); el.classList.remove('soon'); }
  if (was.full !== full) { was.full = full; el.style.setProperty('--left', full); } if (was.secs !== secs) { was.secs = secs; el.lastElementChild.textContent = secs; }
  // The red blends in over a moment, starting at once. Full comes at once, with its own pop.
  const goal = redness(left, on), now = performance.now(), dt = Math.min(0.1, (now - (was.at ?? now)) / 1000); was.at = now; was.red = left >= 1 || was.red === undefined || Math.abs(goal - was.red) < 0.004 ? goal : was.red + (goal - was.red) * (1 - Math.exp(-14 * dt));
  const red = Math.round(was.red * 200) / 200, look = `${kept ? 1 : 0} ${red} ${runes.map((r) => Math.round(r * 12))}`; if (was.look !== look) { was.look = look; drawDial(el, { red, runes }); }
}
