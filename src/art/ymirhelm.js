// Ymir's helmet: the warriors' one, in his size and whole, with a thick strip along the top of his head from front to back, between the horns. The strip is in two pieces with a gap between them,
// and those are what you break: only they have cracks. How many says what it takes. A few long ones: two charged cuts. A whole web of them: one more. When the second piece breaks, the rest comes off.
import { THREE, V, lerp, rng } from '../math.js';
import { Skin } from './body.js';
import { helmet } from './helmet.js';
import { EDGE, RIM, UNDER, smith } from './cracks.js';

const K = 1.097, SIZE = 2.24, HEAD = [2.12 / SIZE, 2.1 / SIZE], UP = 24.9 - 0.93 * SIZE, BACK = -1.35;
// Where each piece starts and ends, as an angle over the top of his head from the front (0) to the back (180), how far it stands up at its two ends, and its cracks, drawn by hand (cracks.js):
// how wide it starts, then its corners, across the strip and along it. `few` is there from the start, and `more` runs out of it when he's hit.
export const STRIP = { half: 0.36, tall: 0.44 };
const PARTS = {
  helmF: { from: 24, to: 77, few: [[0.13, [0.5, 0.52], [0.42, 0.36], [0.55, 0.2], [0.48, 0]], [0.12, [0.5, 0.52], [0.58, 0.68], [0.45, 0.84], [0.52, 1]]],
    more: [[0.09, [0.5, 0.52], [0.3, 0.6], [0.16, 0.5], [0, 0.58]], [0.09, [0.5, 0.52], [0.7, 0.44], [0.82, 0.54], [1, 0.46]], [0.07, [0.42, 0.36], [0.26, 0.3], [0.12, 0.18]], [0.07, [0.55, 0.2], [0.72, 0.16], [0.9, 0.24]], [0.07, [0.58, 0.68], [0.74, 0.76], [0.94, 0.72]], [0.07, [0.45, 0.84], [0.28, 0.8], [0.08, 0.9]], [0.06, [0.7, 0.44], [0.66, 0.3]], [0.06, [0.3, 0.6], [0.34, 0.74]]] },
  helmB: { from: 103, to: 156, few: [[0.13, [0.48, 0.45], [0.6, 0.3], [0.47, 0.16], [0.54, 0]], [0.12, [0.48, 0.45], [0.4, 0.62], [0.56, 0.8], [0.46, 1]]],
    more: [[0.09, [0.48, 0.45], [0.68, 0.54], [0.84, 0.46], [1, 0.56]], [0.09, [0.48, 0.45], [0.28, 0.38], [0.14, 0.48], [0, 0.4]], [0.07, [0.4, 0.62], [0.24, 0.7], [0.06, 0.64]], [0.07, [0.56, 0.8], [0.74, 0.76], [0.92, 0.86]], [0.07, [0.6, 0.3], [0.76, 0.26], [0.9, 0.14]], [0.07, [0.47, 0.16], [0.3, 0.2], [0.1, 0.1]], [0.06, [0.68, 0.54], [0.72, 0.68]], [0.06, [0.24, 0.7], [0.3, 0.88]]] },
};
const TOP = [[0, 1.38, 1.24], [25, 1.62, 1.12], [45, 1.84, 0.88], [65, 2.02, 0.5], [90, 2.1, 0], [115, 2.02, -0.5], [135, 1.84, -0.86], [155, 1.62, -1.1], [180, 1.38, -1.2]]; // the line over the helmet: angle, height and how far forward
const SHAPE = [[-1, -0.35], [-0.92, 0.6], [-0.55, 1], [0.55, 1], [0.92, 0.6], [1, -0.35]]; // across the strip: thick, with its two long edges cut off
const over = (a) => { let i = 1; while (i < TOP.length - 1 && TOP[i][0] < a) i++; const [A, B] = [TOP[i - 1], TOP[i]], t = (a - A[0]) / (B[0] - A[0]); return V(0, lerp(A[1], B[1], t), -lerp(A[2], B[2], t) * HEAD[1]); };
const ROWS = 4, COLS = SHAPE.length - 1;
const STEEL = new THREE.Color(0x5e6a74);
// What's left where a piece was: pale, rough broken ice, a little lower than the plate was wide. It doesn't glow, so nobody takes it for a weak spot.
const scar = ({ from, to }, seed) => { const out = strip({ from: from + 3, to: to - 3 }, [], seed, 0.8, 0.07), rand = rng(seed); for (const { geometry: { attributes: { color: c } } } of out) for (let i = 0; i < c.count; i += 3) { const k = 0.5 + 0.35 * rand(); for (let n = 0; n < 3; n++) c.setXYZ(i + n, EDGE.r * k, EDGE.g * k, EDGE.b * k); } return out; };
// The loose pieces: the light goes out of their cracks, so nothing that's already broken looks like it still has to be hit.
const out = (pieces) => pieces.map((p) => { const geometry = p.geometry.clone(), c = geometry.attributes.color; for (let i = 0; i < c.count; i++) if (c.getY(i) < 0) c.setXYZ(i, STEEL.r, STEEL.g, STEEL.b); return { ...p, geometry }; });
// One piece of the strip, as { pieces }. Its ends slope down to the helmet.
function strip({ from, to }, cracks, seed, half = 1, tall = STRIP.tall) {
  const pieces = [], all = new Skin(['a']);
  smith(rng(seed), pieces, all).plate((u, r, up) => {
    const v = r / ROWS, a = lerp(from, to, v), c = over(a), n = over(a + 4).sub(over(a - 4)).normalize(), out = V(0, n.z, -n.y), i = Math.max(0, Math.min(COLS - 1, Math.floor(u))), [x, y] = [0, 1].map((k) => lerp(SHAPE[i][k], SHAPE[i + 1][k], u - i));
    if (out.y < 0) out.negate(); const end = Math.min(1, Math.min(v, 1 - v) * 4 + 0.45), side = Math.abs(x) > 0.93 ? 0.8 : Math.abs(x) > 0.56 ? 0.5 : 0; // at the sides the cracks lie on the side
    return c.addScaledVector(out, tall * y * end + up * (1 - side)).add(V((STRIP.half * half * x * (0.86 + 0.14 * end)) + Math.sign(x) * up * side, 0, 0));
  }, COLS, ROWS, cracks, { bits: 6, deep: 0.12 });
  // A pale frame along its cut-off edges and round its ends, so you see two plates and the gap between them, not only cracks on a dome.
  const ends = [from, to].map((a) => over(a)); for (const { geometry: { attributes: { position: P, color: c } } } of pieces) for (let i = 0; i < P.count; i += 3) { if (!(c.getX(i) < 0)) continue; /* only the black: a crack is green below 0 */ const m = V(); for (let k = 0; k < 3; k++) m.add(V().fromBufferAttribute(P, i + k)); m.divideScalar(3);
    const x = Math.abs(m.x) / STRIP.half, end = Math.min(...ends.map((e) => Math.hypot(m.y - e.y, m.z - e.z))) < STRIP.tall * 0.75, tone = x > 0.86 ? RIM : x > 0.56 || end ? STEEL : null; if (tone) for (let k = 0; k < 3; k++) c.setXYZ(i + k, tone.r, tone.g, tone.b); }
  return pieces;
}
const place = (v) => v.multiplyScalar(SIZE).add(V(0, UP, BACK)).multiplyScalar(K);

let made = null;
// { helmF, helmB, helm }, each { at, sparse, dense, pieces }: the geometry with few and with many cracks, and the loose pieces it breaks into.
export function kingHelm() {
  if (made) return made; made = {};
  const moved = (pieces) => { for (const p of pieces) { const at = p.geometry.attributes.position; for (let i = 0; i < at.count; i++) { const v = place(V().fromBufferAttribute(at, i)); at.setXYZ(i, v.x, v.y, v.z); } p.geometry.computeBoundingSphere(); p.center = p.geometry.boundingSphere.center.clone(); p.r = p.geometry.boundingSphere.radius; } return pieces; };
  const shut = (c) => { for (let i = 0; i < c.length; i += 3) if (Math.abs(c[i] - EDGE.r) < 1e-4) UNDER.toArray(c, i); return c; }; // a broken edge is only pale once the piece is loose
  const join = (list) => { const g = new THREE.BufferGeometry(); for (const n of ['position', 'color', 'normal', 'round']) g.setAttribute(n, new THREE.Float32BufferAttribute((n === 'color' ? shut : (c) => c)(list.flatMap((p) => [...p.geometry.attributes[n].array])), 3)); return g; };
  Object.entries(PARTS).forEach(([n, p], i) => { const few = moved(strip(p, p.few, 7 + i)), many = moved(strip(p, [...p.few, ...p.more], 7 + i)); made[n] = { at: place(over((p.from + p.to) / 2).add(V(0, STRIP.tall, 0))), whole: join(moved(strip(p, [], 7 + i))), sparse: join(few), dense: join(many), pieces: out(many) }; });
  const rest = moved([...helmet({ head: HEAD }, 4, 'bare', true).pieces, ...Object.values(PARTS).flatMap((p, i) => scar(p, 21 + i))]), web = join(moved([...helmet({ head: HEAD }, 4, 'bare').pieces, ...Object.values(PARTS).flatMap((p, i) => scar(p, 21 + i))])); made.helm = { at: place(V(0, 1.2, 0)), sparse: join(rest), dense: web, pieces: rest }; // once it's hit, cracks run all over it, down over his neck too
  return made;
}
