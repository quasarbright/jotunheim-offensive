// The Berserk dial: a ring that scoring fills round a snarling bear (a berserker is a "bear shirt"), over a black foot that says what to press once it's full.
// It's at the bottom of the screen, and by thumb it's the button itself. Its looks are `.dial` in style.css.
import { RUSH } from './config.js';

const flip = (d) => d.replace(/([ML])(-?[\d.]+) (-?[\d.]+)/g, (_, c, x, y) => `${c}${-x} ${y}`), shape = (d, c) => `<path class="${c}" d="${d}"/>`, both = (d, c, other = c) => shape(d, c) + shape(flip(d), other);
// Cut like the ice letters: lit from the left, dark on the right.
const BEAR = [
  both('M-47 -22L-46 -40L-34 -48L-20 -42L-18 -26Z', 'mid', 'deep'), both('M-40 -27L-39 -37L-33 -41L-26 -37L-26 -27Z', 'ink'), // ears
  both('M0 -38L-20 -40L-40 -24L-48 2L-54 14L-44 18L-42 30L-32 30L-26 42L0 48Z', 'mid', 'deep'), both('M0 -38L-20 -40L-32 -26L-12 -12L0 -20Z', 'lit', 'mid'), // head and brow
  both('M-40 -18L-8 -4L-12 8L-30 2Z', 'ink'), both('M-31 -9L-13 -1L-16 4L-27 0Z', 'eye'),
  both('M0 -20L-9 -8L-20 14L-24 22L0 22Z', 'hi', 'lit'), shape('M-11 4L11 4L12 9L4 17L-4 17L-12 9Z', 'ink'), // muzzle and nose
  shape('M-24 20L0 17L24 20L20 40L10 46L-10 46L-20 40Z', 'ink'), both('M-20 20L-9 19L-14 35Z', 'tooth'), shape('M-7 19L7 19L4 24L-4 24Z', 'tooth'), both('M-15 42L-6 45L-10 32Z', 'tooth'),
].join('');
const OPEN = 122, R = 63, at = (a, r) => `${(r * Math.sin(a * Math.PI / 180)).toFixed(2)} ${(-r * Math.cos(a * Math.PI / 180)).toFixed(2)}`; // the ring runs this many degrees from the top to each side
const RING = `M${at(-OPEN, R)}A${R} ${R} 0 1 1 ${at(OPEN, R)}`, NOTCHES = Array.from({ length: 9 }, (_, i) => { const a = OPEN * ((i + 1) / 5 - 1); return `M${at(a, R - 8)}L${at(a, R + 8)}`; }).join('');
// `press` is what the foot says once it's full.
export const dial = (press) => `<svg viewBox="-78 -78 156 156"><circle class="disc" r="76"/><path class="foot" d="M${at(-OPEN, 72)}A72 72 0 0 0 ${at(OPEN, 72)}Z"/><path class="way" d="${RING}"/><path class="fill" d="${RING}" pathLength="100"/><path class="notch" d="${NOTCHES}"/><g class="bear" transform="translate(0 -9) scale(.86)">${BEAR}</g></svg><p class="press">${press}</p><b class="secs"></b>`;
// Pressed too soon: it shakes its head.
export function shakeDial(el) { el.classList.remove('soon'); void el.offsetWidth; el.classList.add('soon'); clearTimeout(el.shaking); el.shaking = setTimeout(() => el.classList.remove('soon'), 450); }
// Follows `game.rush`. It touches the page only when something changes.
export function turnDial(el, { left, on }) {
  const is = on ? 'raging' : left >= 1 ? 'full' : '', full = left.toFixed(3), secs = on ? String(Math.ceil(left * RUSH.time)) : '', was = el.shown ||= {};
  if (was.is !== is) { was.is = is; el.classList.toggle('raging', is === 'raging'); el.classList.toggle('full', is === 'full'); el.classList.remove('soon'); }
  if (was.full !== full) { was.full = full; el.style.setProperty('--left', full); } if (was.secs !== secs) { was.secs = secs; el.lastElementChild.textContent = secs; }
}
