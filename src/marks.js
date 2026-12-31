// The mark for aiming the hook: three prongs where it will catch, green on a wall and gold on a giant. Nothing sits on the spot you aim at.
const twice = (d) => `<path class="under" d="${d}"/><path d="${d}"/>`; // a dark line under each light one, so it reads on snow
// Sizes in pixels, before the bigger step for a big screen. `prong`: how far the prongs reach from their middle. `dot`: how far off the middle they have to be to leave the dot, and to stay away from it (the first).
export const MARK = { prong: [7, 12], dot: [18, 23] };
export const PRONGS = [0, 120, 240].map((a) => `<g transform="rotate(${a})">${twice(`M0 ${-MARK.prong[0]}V${-MARK.prong[1]}`)}</g>`).join('');
// Prongs a few pixels off the middle would lie half under the dot, so they stay right around it until there's room beside it. `was`: whether they're off on their own already.
export function clearOfDot(x, y, was = false, k = 1) { return Math.hypot(x, y) / k > MARK.dot[was ? 0 : 1]; }
