// Black armor, split by glowing white cracks on a piece that's been hit and holds (Beli's, not the warriors'). Every pattern here is drawn by hand: it starts where something hit, one or two thick cracks run out from there and branch
// into thin ones, and big parts of the black stay calm. No two pieces of one warrior wear the same one.
import { THREE, V, dir, lerp } from '../math.js';
import { Skin } from './body.js';

// A red below zero tells the ice (look.js) to draw it black, however much light falls on it: how far below is how light the black is. A green below zero is a crack, which shines white by itself: how far below is how bright.
const C = (h) => new THREE.Color(h), black = (k) => new THREE.Color(-k, 0, 0); export const LIT = (k = 1) => new THREE.Color(0, -k, 0);
export const BLACK = [1, 1.3, 1.6].map(black), RIM = black(3.4), UNDER = BLACK[0], EDGE = C(0x9fc4dd), THICK = 0.075;
const W = { a: 1 };

// Each crack: how wide it starts (in meters on the small models, it ends in a point), then its corners: across the piece and down it, 0 to 1.
export const CRACKS = {
  // Helmets: across is round the head, starting at his right ear; 0.75 is the middle of his brow, 0.25 the back. Down is from the crown to the brow band.
  dome: [
    [[0.085, [0.66, 0.62], [0.63, 0.44], [0.7, 0.3], [0.6, 0.12], [0.4, 0.1]], [0.07, [0.66, 0.62], [0.72, 0.78], [0.7, 1]], [0.05, [0.66, 0.62], [0.56, 0.7], [0.5, 0.62], [0.42, 0.72]], [0.032, [0.63, 0.44], [0.55, 0.4], [0.52, 0.3]], [0.03, [0.7, 0.3], [0.78, 0.34], [0.82, 0.28]], [0.03, [0.56, 0.7], [0.55, 0.86]], [0.045, [0.18, 1], [0.21, 0.76], [0.15, 0.6], [0.18, 0.42]], [0.026, [0.21, 0.76], [0.28, 0.68]]],
    [[0.09, [0.84, 0.46], [0.9, 0.62], [0.86, 0.8], [0.91, 1]], [0.075, [0.84, 0.46], [0.74, 0.36], [0.72, 0.2], [0.5, 0.1]], [0.05, [0.84, 0.46], [0.98, 0.38], [1.05, 0.48], [1.15, 0.42]], [0.034, [0.84, 0.46], [0.76, 0.56], [0.72, 0.72]], [0.028, [0.86, 0.8], [0.79, 0.88]], [0.028, [0.74, 0.36], [0.66, 0.42]], [0.05, [0.34, 1], [0.32, 0.8], [0.38, 0.62], [0.33, 0.5], [0.36, 0.34]], [0.03, [0.38, 0.62], [0.45, 0.56], [0.46, 0.44]]],
    [[0.0806, [0.7, 0.52], [0.73, 0.444], [0.715, 0.35], [0.737, 0.214]], [0.052700000000000004, [0.7, 0.52], [0.767, 0.503], [0.827, 0.461]], [0.0682, [0.7, 0.52], [0.756, 0.622], [0.745, 0.741], [0.767, 0.928]], [0.031, [0.7, 0.52], [0.685, 0.647], [0.707, 0.75]], [0.0465, [0.7, 0.52], [0.632, 0.588], [0.565, 0.545]], [0.0372, [0.7, 0.52], [0.655, 0.435], [0.617, 0.325]], [0.03, [0.72, 0.415], [0.754, 0.486], [0.746, 0.595], [0.693, 0.614]], [0.03, [0.693, 0.614], [0.653, 0.566], [0.668, 0.455], [0.72, 0.415]], [0.07, [0.36, 1], [0.33, 0.82], [0.4, 0.68], [0.34, 0.5], [0.38, 0.32]], [0.045, [0.78, 1], [0.79, 0.86], [0.74, 0.76], [0.7, 0.52]], [0.03, [0.33, 0.82], [0.24, 0.74]]],
  ],
  // The part over his neck: across from one ear round the back to the other, down from the brow band to the hem.
  bell: [
    [[0.0806, [0.55, 0.46], [0.618, 0.37], [0.584, 0.26], [0.635, 0.1]], [0.052700000000000004, [0.55, 0.46], [0.703, 0.44], [0.839, 0.39]], [0.0682, [0.55, 0.46], [0.677, 0.58], [0.652, 0.72], [0.703, 0.94]], [0.031, [0.55, 0.46], [0.516, 0.61], [0.567, 0.73]], [0.0465, [0.55, 0.46], [0.397, 0.54], [0.244, 0.49]], [0.0372, [0.55, 0.46], [0.448, 0.36], [0.363, 0.23]], [0.034, [0.596, 0.336], [0.672, 0.42], [0.655, 0.548], [0.533, 0.57]], [0.034, [0.533, 0.57], [0.445, 0.514], [0.479, 0.384], [0.596, 0.336]], [0.05, [0.38, 0], [0.42, 0.14], [0.5, 0.24], [0.55, 0.46]], [0.04, [0.14, 1], [0.18, 0.8], [0.12, 0.62]]],
    [[0.09, [0.64, 0], [0.68, 0.18], [0.6, 0.36], [0.65, 0.56], [0.56, 0.74], [0.6, 1]], [0.055, [0.65, 0.56], [0.79, 0.62], [0.83, 0.78]], [0.034, [0.56, 0.74], [0.43, 0.7], [0.38, 0.54], [0.3, 0.5]], [0.045, [0.16, 1], [0.2, 0.82], [0.14, 0.64], [0.18, 0.5]]],
    [[0.09, [0.24, 0.6], [0.34, 0.5], [0.33, 0.3], [0.42, 0.16], [0.4, 0]], [0.075, [0.24, 0.6], [0.28, 0.8], [0.23, 1]], [0.05, [0.24, 0.6], [0.12, 0.54], [0.08, 0.4]], [0.03, [0.34, 0.5], [0.46, 0.54], [0.5, 0.68]], [0.055, [0.72, 0], [0.7, 0.24], [0.77, 0.4], [0.73, 0.62]], [0.03, [0.77, 0.4], [0.87, 0.44]]],
  ],
  // The sleeve: across is round the forearm from the front, down from the elbow to the wrist.
  sleeve: [
    [[0.13, [0.14, 0.3], [0.2, 0.48], [0.13, 0.64], [0.18, 0.82], [0.14, 1]], [0.1, [0.14, 0.3], [0.05, 0.16], [0.08, 0]], [0.065, [0.14, 0.3], [0.27, 0.24], [0.33, 0.36], [0.44, 0.32]], [0.045, [0.2, 0.48], [0.3, 0.56], [0.31, 0.7]], [0.04, [0.13, 0.64], [0.04, 0.7]], [0.08, [0.68, 1], [0.7, 0.8], [0.63, 0.62], [0.67, 0.44]], [0.04, [0.7, 0.8], [0.79, 0.74]]],
    [[0.117, [0.7, 0.5], [0.648, 0.401], [0.674, 0.28], [0.635, 0.104]], [0.07650000000000001, [0.7, 0.5], [0.583, 0.478], [0.479, 0.423]], [0.099, [0.7, 0.5], [0.602, 0.632], [0.622, 0.786], [0.583, 1.028]], [0.045000000000000005, [0.7, 0.5], [0.726, 0.665], [0.687, 0.797]], [0.0675, [0.7, 0.5], [0.817, 0.588], [0.934, 0.533]], [0.054, [0.7, 0.5], [0.778, 0.39], [0.843, 0.247]], [0.05, [0.665, 0.364], [0.606, 0.456], [0.619, 0.597], [0.713, 0.621]], [0.05, [0.713, 0.621], [0.781, 0.559], [0.755, 0.416], [0.665, 0.364]], [0.075, [0.22, 0], [0.26, 0.2], [0.2, 0.36], [0.25, 0.56]]],
    [[0.13, [0.02, 0.46], [0.14, 0.56], [0.27, 0.42], [0.4, 0.55], [0.52, 0.45], [0.66, 0.6], [0.8, 0.5], [0.92, 0.57], [1.03, 0.47]], [0.07, [0.27, 0.42], [0.31, 0.24], [0.26, 0]], [0.06, [0.66, 0.6], [0.62, 0.78], [0.67, 1]], [0.04, [0.14, 0.56], [0.11, 0.7]], [0.04, [0.8, 0.5], [0.84, 0.36]]],
    [[0.13, [0.92, 0.7], [0.85, 0.52], [0.91, 0.34], [0.84, 0.16], [0.88, 0]], [0.09, [0.92, 0.7], [0.99, 0.84], [0.95, 1]], [0.06, [0.92, 0.7], [1.04, 0.62], [1.1, 0.7], [1.2, 0.66]], [0.045, [0.85, 0.52], [0.74, 0.56], [0.69, 0.48]], [0.08, [0.46, 1], [0.5, 0.78], [0.44, 0.6], [0.52, 0.44], [0.48, 0.3]], [0.04, [0.44, 0.6], [0.35, 0.56]]],
  ],
  // The cuff over the hand, down from the wrist to the knuckles.
  hand: [
    [[0.09, [0.2, 0], [0.26, 0.3], [0.18, 0.56], [0.24, 1]], [0.05, [0.26, 0.3], [0.38, 0.4], [0.42, 0.66]], [0.055, [0.72, 1], [0.68, 0.64], [0.76, 0.36]]],
    [[0.09, [0.62, 1], [0.56, 0.66], [0.64, 0.4], [0.58, 0]], [0.05, [0.56, 0.66], [0.44, 0.6], [0.4, 0.36]], [0.05, [0.06, 0], [0.12, 0.34], [0.05, 0.62]]],
    [[0.095, [0.88, 0.46], [0.94, 0.72], [0.89, 1]], [0.06, [0.88, 0.46], [0.8, 0.22], [0.85, 0]], [0.045, [0.88, 0.46], [0.74, 0.54], [0.7, 0.74]], [0.055, [0.36, 0], [0.3, 0.36], [0.38, 0.7]]],
  ],
  // The shin guard: across is round the leg from the front, down from the knee to the ankle. 0.5 is the back of the leg.
  shin: [
    [[0.15, [0.08, 0.42], [0.02, 0.58], [0.09, 0.74], [0.03, 1]], [0.11, [0.08, 0.42], [0.17, 0.3], [0.15, 0.14], [0.2, 0]], [0.075, [0.08, 0.42], [0.2, 0.5], [0.23, 0.64], [0.33, 0.66]], [0.05, [0.08, 0.42], [-0.02, 0.32], [-0.08, 0.38]], [0.045, [0.09, 0.74], [0.17, 0.82]], [0.12, [0.52, 0], [0.48, 0.18], [0.55, 0.36], [0.5, 0.54], [0.56, 0.7]], [0.055, [0.55, 0.36], [0.65, 0.42], [0.68, 0.56]], [0.04, [0.5, 0.54], [0.43, 0.6]]],
    [[0.13, [0.94, 0.4], [0.992, 0.301], [0.966, 0.18], [1.005, 0.004]], [0.085, [0.94, 0.4], [1.057, 0.378], [1.161, 0.323]], [0.11, [0.94, 0.4], [1.037, 0.532], [1.018, 0.686], [1.057, 0.928]], [0.05, [0.94, 0.4], [0.914, 0.565], [0.953, 0.697]], [0.075, [0.94, 0.4], [0.823, 0.488], [0.706, 0.433]], [0.06, [0.94, 0.4], [0.862, 0.29], [0.797, 0.147]], [0.06, [0.975, 0.264], [1.034, 0.356], [1.021, 0.497], [0.927, 0.521]], [0.06, [0.927, 0.521], [0.859, 0.459], [0.885, 0.316], [0.975, 0.264]], [0.1, [0.42, 1], [0.47, 0.82], [0.4, 0.66], [0.46, 0.5]], [0.05, [0.52, 0], [0.55, 0.16], [0.49, 0.28]]],
    [[0.155, [0.48, 0.5], [0.56, 0.64], [0.5, 0.8], [0.57, 1]], [0.12, [0.48, 0.5], [0.42, 0.34], [0.49, 0.18], [0.44, 0]], [0.08, [0.48, 0.5], [0.35, 0.54], [0.3, 0.68], [0.2, 0.7]], [0.05, [0.48, 0.5], [0.6, 0.42], [0.63, 0.3]], [0.045, [0.42, 0.34], [0.34, 0.28]], [0.11, [0.98, 1], [0.93, 0.84], [1, 0.68], [0.94, 0.5], [1.0, 0.36]], [0.05, [0.94, 0.5], [0.85, 0.46]]],
    [[0.15, [0.1, 1], [0.17, 0.84], [0.28, 0.74], [0.33, 0.56], [0.46, 0.47], [0.52, 0.28], [0.64, 0.2], [0.7, 0]], [0.05, [0.2, 0.62], [0.27, 0.5], [0.36, 0.42]], [0.045, [0.42, 0.66], [0.51, 0.56], [0.55, 0.45]], [0.1, [0.9, 0], [0.95, 0.2], [0.88, 0.36], [0.93, 0.6]], [0.045, [0.88, 0.36], [0.8, 0.44]]],
  ],
  // The cap over the knee, across it and down it.
  knee: [
    [[0.11, [0.42, 0], [0.5, 0.34], [0.4, 0.62], [0.47, 1]], [0.06, [0.5, 0.34], [0.68, 0.44], [0.74, 0.72]], [0.04, [0.4, 0.62], [0.24, 0.56]]],
    [[0.12, [0.66, 0.4], [0.56, 0.7], [0.62, 1]], [0.08, [0.66, 0.4], [0.72, 0.18], [0.67, 0]], [0.06, [0.66, 0.4], [0.46, 0.36], [0.34, 0.5], [0.16, 0.42]]],
    [[0.11, [0.24, 1], [0.32, 0.66], [0.24, 0.4], [0.34, 0]], [0.055, [0.32, 0.66], [0.5, 0.6], [0.56, 0.36]], [0.045, [0.82, 0], [0.76, 0.34], [0.84, 0.58]]],
  ],
  // The brow band, one crack where the dome's meets the neck guard's and one over the brow: across is round the head like the dome, down it.
  band: [
    [[0.045, [0.18, 0], [0.191, 0.5], [0.187, 1]], [0.05, [0.7, 0], [0.69, 0.45], [0.697, 1]]],
    [[0.05, [0.34, 0], [0.33, 0.55], [0.325, 1]], [0.055, [0.91, 0], [0.9, 0.5], [0.912, 1]]],
    [[0.055, [0.36, 0], [0.372, 0.5], [0.37, 1]], [0.045, [0.78, 0], [0.772, 0.55], [0.782, 1]]],
  ],
  // The horns: across is round the horn, down is out from the crack at its root (2) to the tip (4). 0.75 faces forward.
  horn: [
    [[0.05, [0.7, 2], [0.8, 2.4], [0.68, 2.75], [0.76, 3.2], [0.7, 3.5]], [0.028, [0.8, 2.4], [0.95, 2.6], [1.02, 2.9]]],
    [[0.05, [0.84, 2], [0.72, 2.3], [0.8, 2.7], [0.7, 2.95]], [0.028, [0.72, 2.3], [0.56, 2.55], [0.5, 3]], [0.034, [0.25, 2], [0.33, 2.5], [0.24, 2.9]]],
  ],
  // The mask, in its own flat picture: x out from the nose, y up. Left and right are different.
  mask: [
    [[[0.05, [0.66, 0.98], [0.76, 0.94], [0.8, 1.04], [0.95, 1.05]], [0.026, [0.76, 0.94], [0.8, 0.85], [0.88, 0.84]]], [[0.052, [0.22, 0.78], [0.14, 0.72], [0.19, 0.64], [0.1, 0.53]], [0.026, [0.14, 0.72], [0.04, 0.7]]]],
    [[[0.052, [0.56, 0.82], [0.63, 0.77], [0.7, 0.82], [0.78, 0.76]]], [[0.055, [0.66, 0.92], [0.75, 0.87], [0.82, 0.95], [0.95, 0.96]], [0.028, [0.75, 0.87], [0.78, 0.78]], [0.03, [0.16, 0.88], [0.09, 0.8], [0.12, 0.68], [0.04, 0.56]]]],
    [[[0.056, [0.36, 0.78], [0.3, 0.71], [0.4, 0.67], [0.38, 0.62]], [0.026, [0.3, 0.71], [0.18, 0.69]]], [[0.052, [0.67, 0.98], [0.78, 1.04], [0.83, 0.95], [0.96, 1.0]]]],
  ],
  // The brow over it, the same way.
  brow: [
    [[[0.055, [0.36, 1.42], [0.3, 1.33], [0.39, 1.26], [0.32, 1.16]], [0.03, [0.39, 1.26], [0.5, 1.28]]], [[0.045, [0.74, 1.2], [0.7, 1.28], [0.78, 1.34], [0.74, 1.43]]]],
    [[[0.05, [0.08, 0.98], [0.16, 1.1], [0.1, 1.22], [0.18, 1.32]], [0.028, [0.16, 1.1], [0.25, 1.14]]], [[0.055, [0.5, 1.42], [0.56, 1.33], [0.47, 1.27], [0.52, 1.2]], [0.03, [0.56, 1.33], [0.68, 1.31], [0.74, 1.24]]]],
    [[[0.045, [0.62, 1.2], [0.68, 1.29], [0.6, 1.35], [0.64, 1.42]]], [[0.055, [0.22, 1.41], [0.28, 1.31], [0.2, 1.23], [0.26, 1.14]], [0.03, [0.28, 1.31], [0.4, 1.33], [0.44, 1.26]]]],
  ],
};

// The first crack of a pattern is the thick one; the rest are clearly thinner.
const weighed = (list) => list.map(([w, ...p], i) => [w * (i ? 0.72 : 1.15), ...p]); for (const k of ['dome', 'bell', 'sleeve', 'hand', 'shin', 'knee']) CRACKS[k] = CRACKS[k].map(weighed);

// Walks a crack corner by corner with a small kink in the middle of every stretch, and calls `put` with each bit of it: where it starts and ends, and how wide it is there.
export function walk([wide, ...pts], rand, put, fine = 1) {
  const line = [pts[0]]; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], k = (rand() - 0.5) * 0.22 * fine, m = 0.35 + rand() * 0.3; line.push([lerp(a[0], b[0], m) + (b[1] - a[1]) * k * 0.5, lerp(a[1], b[1], m) - (b[0] - a[0]) * k], b); }
  const n = line.length - 1; for (let i = 0; i < n; i++) { const w = (k) => wide * (1 - k / n) ** 0.75 * (0.85 + 0.3 * ((k * 7) % 3) / 2); put(line[i], line[i + 1], w(i), i + 1 === n ? 0 : w(i + 1)); }
}

// A piece before anything has hit it: the same shape without its cracks. Mike: "armor not chipped at all initially. And then it's chipped if you hit it once".
export function whole(part) {
  if (part.whole) return part.whole; const g = part.whole = new THREE.BufferGeometry(), { position, color } = part.geometry.attributes, keep = []; for (const k in part.geometry.attributes) g.setAttribute(k, part.geometry.attributes[k]);
  for (let i = 0; i < position.count; i += 3) if (color.getY(i) >= 0) keep.push(i, i + 1, i + 2); g.setIndex(keep); return g;
}

// What all of it is built with. `piece` keeps one loose piece and adds it to the whole. `plate` is a sheet of black ice: at(u, r, up) is the place `u` columns across, `r` rows down and `up` off its surface.
// It comes apart into `bits` pieces of its own shape, and the cracks on each go with it.
export function smith(rand, pieces, all) {
  const piece = (make) => { const s = new Skin(['a']); make(s); for (const k of ['pos', 'si', 'sw']) all[k].push(...s[k]); for (let i = 0; i < s.col.length; i += 3) all.col.push(...(Math.abs(s.col[i] - EDGE.r) < 1e-4 ? UNDER.toArray() : s.col.slice(i, i + 3))); // a broken edge is only pale once the piece is loose, or it sparkles through the joints
     const geometry = s.geometry(); geometry.computeBoundingSphere(); const { center, radius } = geometry.boundingSphere; pieces.push({ geometry, center: center.clone(), r: radius }); };
  const plate = (at, cols, rows, cracks, { closed = false, bits = 6, deep = THICK } = {}) => {
    const N = cols * 2, on = (c) => (closed ? (c + N) % N : c), off = Array.from({ length: (N + 1) * (rows + 1) }, () => [(rand() - 0.5) * 0.34, (rand() - 0.5) * 0.5]);
    const spot = (c, r) => { const [x, y] = off[on(c) * (rows + 1) + r], side = !closed && (c === 0 || c === N); return [(c + (side || r === 0 || r === rows ? 0 : x)) / 2, r + (r === 0 || r === rows ? 0 : y)]; }; // uneven corners, so its faces are too
    const seeds = Array.from({ length: bits }, (_, i) => [((i + 0.2 + rand() * 0.6) / bits) * cols, ((i * 0.618 + 0.15 + rand() * 0.2) % 1) * rows]), size = at(0, 0, 0).distanceTo(at(0, rows, 0)) / rows, across = Math.max(0.05, at(0, rows / 2, 0).distanceTo(at(1, rows / 2, 0)));
    const whose = (u, r) => { let best = 0, near = Infinity; seeds.forEach(([x, y], i) => { let d = Math.abs(u - x); if (closed) d = Math.min(d % cols, cols - d % cols); const q = (d * across) ** 2 + ((r - y) * size) ** 2; if (q < near) { near = q; best = i; } }); return best; };
    const cell = (c, r) => (r < 0 || r >= rows || (!closed && (c < 0 || c >= N)) ? -1 : whose((on(c) + 0.5) / 2, r + 0.5)), strips = seeds.map(() => []);
    for (const k of cracks) walk(k, rand, (a, b, w0, w1) => { // laid on the surface in short bits, so it follows the bend
      const n = Math.max(1, Math.ceil(Math.hypot((b[0] - a[0]) * cols * 2.4, (b[1] - a[1]) * rows * 1.6))), P = (t, up) => at(lerp(a[0], b[0], t) * cols, lerp(a[1], b[1], t) * rows, up);
      for (let i = 0; i < n; i++) { const [t, q] = [i / n, (i + 1) / n], p = P(t, 0.022), o = P(q, 0.022), up = P((t + q) / 2, 1).sub(P((t + q) / 2, 0)), side = dir(o.clone().sub(p).cross(up)), wide = (k) => lerp(w0, w1, k) / 2; strips[whose((((lerp(a[0], b[0], t) * cols) % cols) + cols) % cols, lerp(a[1], b[1], t) * rows)].push([[p.clone().addScaledVector(side, wide(t)), o.clone().addScaledVector(side, wide(q)), o.clone().addScaledVector(side, -wide(q)), p.clone().addScaledVector(side, -wide(t))], p.clone().sub(up)]); }
    });
    seeds.forEach((_, me) => { const mine = []; for (let c = 0; c < N; c++) for (let r = 0; r < rows; r++) if (cell(c, r) === me) mine.push([c, r]); if (!mine.length) { if (strips[me].length) seeds[me].left = strips[me]; return; }
      piece((s) => { const tone = BLACK[Math.floor(rand() * 3)], p = ([u, r], up = 0) => at(u, r, up);
        for (const [c, r] of mine) { const q = [spot(c, r), spot(c + 1, r), spot(c + 1, r + 1), spot(c, r + 1)], mid = at((c + 0.5) / 2, r + 0.5, -1), out = at((c + 0.5) / 2, r + 0.5, 1); s.patch(q.map((x) => p(x)), W, tone, mid); s.patch(q.map((x) => p(x, -deep)), W, UNDER, out);
          const heart = at((c + 0.5) / 2, r + 0.5, -deep / 2); for (const [x, y, a, b] of [[c, r - 1, 0, 1], [c + 1, r, 1, 2], [c, r + 1, 2, 3], [c - 1, r, 3, 0]]) { const other = cell(x, y); if (other !== me) s.patch([p(q[a]), p(q[b]), p(q[b], -deep), p(q[a], -deep)], W, other < 0 ? RIM : EDGE, heart); } }
        for (const [pts, inside] of strips[me]) s.patch(pts, W, LIT(), inside); }); });
  };
  return { piece, plate };
}
