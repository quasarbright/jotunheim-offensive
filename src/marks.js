// The marks for aiming: three prongs where the hook will catch, and a small drawing on everything a slash would cut, which makes way for a circle once she charges.
// Every part means one thing. The drawing: what gets cut (a skull is the neck). The circle: the charge, filling up. Red: letting go now cuts it. The prongs: the hook reaches, green on a wall and gold on a giant.
// Nothing sits on the spot you aim at: the circle is a thin open ring, and the drawing steps down out of the way of the dot.
const NAVY = 'class="under"', twice = (d, more = '') => `<path ${NAVY} d="${d}"/><path d="${d}"${more}/>`; // a dark line under each light one, so it reads on snow
// Sizes in pixels, before the bigger step for a big screen. `ring`: the smallest and biggest circle; between them it shrinks with distance, `wide` meters across half of it. `prong`: how far the prongs reach from their middle, and `round` when a drawing is in it. `apart`: the least between two marks. `dot`: how far off the middle prongs have to be to leave the dot, and to stay away from it (the first).
export const MARK = { ring: [11, 24], wide: 0.55, prong: [7, 12], round: [15.5, 20.5], near: 24, keep: 30, apart: 58, dot: [18, 23] };
const turned = (d) => [0, 120, 240].map((a) => `<g transform="rotate(${a})">${twice(d)}</g>`).join(''), line = ([a, b]) => `M0 ${-a}V${-b}`;
export const PRONGS = `<g class="close">${turned(line(MARK.prong))}</g><g class="round">${turned(line(MARK.round))}</g>`;
export const DRAWINGS = {
  skull: 'M-8-17H8L16-9V1L11 7V16H-11V7L-16 1V-9ZM-12-6L-3.5-3.2V3.4L-10 4L-12.2 0ZM12-6L3.5-3.2V3.4L10 4L12.2 0ZM0 4L2.8 8.8H-2.8ZM-4 16V11.8M4 16V11.8',
  eye: 'M-19 0L-8.5-9.5H8.5L19 0L8.5 9.5H-8.5ZM0-7L7 0L0 7L-7 0Z',
  helm: 'M-19-14L-12-3H12L19-14L16 3L12 17H4V7L0 4L-4 7V17H-12L-16 3ZM-3-17H3V-7H-3Z',
  leg: 'M-9-17H5L4 4.5L16 10.5V17H-10.5L-8 4Z',
  spell: 'M0-18L4-7L15.6-9L8 0L15.6 9L4 7L0 18L-4 7L-15.6 9L-8 0L-15.6-9L-4-7Z',
  hand: 'M-11.7-9.8L-7.5-11L-6.5-2H-5.7V-16.3H-1.3V-2H-.3V-17H4.2V-2H5.2V-13.7H9.6V1.3L13-4.5L17.3-2.3L10.4 11.7L5.2 17H-5.9L-9.8 11Z',
};
export const TARGET = `<g class="ring" transform="rotate(-90)">${['under', 'line', 'under fill', 'fill'].map((c) => `<circle class="${c}" pathLength="1"/>`).join('')}</g><g class="what"></g>`;
// How big a circle is on something this far off, `f` being the pixels a meter fills at one meter.
export const ringAt = (far, f, k = 1) => Math.min(MARK.ring[1], Math.max(MARK.ring[0], MARK.wide * f / Math.max(far, 0.1) / k));
export const drawingOf = (part) => (part === 'neckSpot' ? 'skull' : part === 'eyes' ? 'eye' : /^helm/.test(part) ? 'helm' : part === 'spell' ? 'spell' : /^calf/.test(part) ? 'leg' : 'hand');
export const drawn = (name) => twice(DRAWINGS[name]);
// Two circles never lie over each other: a later one moves off along the line between them.
export function spread(spots, k = 1) {
  const out = []; for (const [x0, y0] of spots) { let x = x0, y = y0; for (const [a, b] of out) { const d = Math.hypot(x - a, y - b), least = MARK.apart * k; if (d < least) { x = a + (d > 1 ? (x - a) / d : 1) * least; y = b + (d > 1 ? (y - b) / d : 0) * least; } } out.push([x, y]); } return out;
}
// The circle the prongs would touch, if any. They go around it instead, which says the hook goes for the same thing. `held`: the one they're around already, which keeps them a little longer.
export function circleBy(x, y, circles, held = null, k = 1) { let best = null, least = Infinity; for (const c of circles) { const d = Math.hypot(c.x - x, c.y - y); if (d < (c.key === held ? MARK.keep : MARK.near) * k && d < least) { best = c; least = d; } } return best; }
// Prongs a few pixels off the middle would lie half under the dot, so they stay right around it until there's room beside it. `was`: whether they're off on their own already.
export function clearOfDot(x, y, was = false, k = 1) { return Math.hypot(x, y) / k > MARK.dot[was ? 0 : 1]; }
// How high a circle has to sit to be clear of the on-screen buttons under it, with room for the drawing below.
export function above(x, y, rects, k = 1) { const r = (MARK.ring[1] + 6) * k, foot = r + 18 * k, over = rects.filter((b) => x + r > b.left && x - r < b.right); return over.some((b) => y + foot > b.top && y - r < b.bottom) ? Math.min(...over.map((b) => b.top)) - foot : y; }
