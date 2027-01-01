// The witches' legs: two of them, bare, hanging under the skirt with the toes down. Mike, 2027-01-01: "the big witch's legs are just like a stump ... one big stump at the center of the dress".
// Each hangs as a chain of its own, like the skirt (witch.js moves them): thigh, shin and foot. They trail a little as she flies and never swing as far as the skirt does, so they stay inside it.
import { THREE, V, dir } from '../math.js';

const TAU = Math.PI * 2, HANG = { hip: 0.84, apart: 0.088, link: 0.46 };
// One knee is a bit more bent than the other. Forward is -z.
const WAYS = { L: [V(-0.05, -1, -0.1), V(0.03, -1, 0.14), V(0.03, -1, -0.5)], R: [V(0.07, -1, -0.27), V(-0.04, -1, 0.3), V(0.01, -1, -0.28)] };
// `long`: the big ones are longer in the leg, like their skirts.
export const legs = (long = 1) => ['L', 'R'].map((s, i) => { const way = WAYS[s].map(dir); return { name: 'leg' + s, on: 'pelvis', top: V((i ? 1 : -1) * HANG.apart, HANG.hip, 0), n: 3, link: HANG.link * long, inside: true, way: (k) => way[k].clone(), air: 0.16, sway: long > 1 ? 0.035 : 0.02, ease: 5, fling: 0.04, phase: i * 2.1, out: V(i ? 1 : -1, 0, 0) }; });

// [which bone, how far down it, half as wide, half as deep, how far back of the bone]
const SHAPE = [[0, 0.0, 0.07, 0.078, 0], [0, 0.35, 0.066, 0.073, 0], [0, 0.82, 0.045, 0.049, 0], [1, 0.0, 0.045, 0.051, -0.006], [1, 0.1, 0.038, 0.042, 0], [1, 0.32, 0.045, 0.052, 0.015], [1, 0.74, 0.024, 0.027, 0.005], [1, 0.95, 0.018, 0.021, 0], [2, 0.02, 0.022, 0.036, 0.014], [2, 0.1, 0.021, 0.03, 0.008], [2, 0.24, 0.026, 0.022, -0.002], [2, 0.38, 0.037, 0.015, -0.002], [2, 0.47, 0.029, 0.01, 0.002], [2, 0.54, 0.008, 0.005, 0.005]], DEEP = 0x0b1a36;
// `skin`: from dark to light. `hips`: how wide the dark round the top of her legs is, which closes the skirt in there. Her thighs are in its shade.
export function carveLegs(s, chains, skin, hips = 0.13) {
  const deep = new THREE.Color(DEEP), shade = (c, k) => c.clone().lerp(deep, k), ring = (y, r) => ({ w: { pelvis: 1 }, pts: Array.from({ length: 12 }, (_, i) => V(Math.sin(i / 12 * TAU) * r, y, -Math.cos(i / 12 * TAU) * r * 0.86)) }); s.loft([ring(0.9, 0.1), ring(0.79, hips), ring(0.72, hips * 0.8)], () => deep, { capStart: false });
  for (const c of chains) { const at = [c.top.clone()]; for (let i = 0; i < c.n; i++) at.push(at[i].clone().addScaledVector(c.way(i), c.link));
    const bone = (k) => `${c.name}_${k}`, rings = SHAPE.map(([k, t, w, d, back]) => { const u = c.way(k), y = V(1, 0, 0).cross(u).normalize().negate(), x = y.clone().cross(u), p = at[k].clone().addScaledVector(u, t * c.link).addScaledVector(y, back); if (y.z < 0) y.negate();
      return { w: t === 0 && k ? { [bone(k - 1)]: 0.5, [bone(k)]: 0.5 } : { [bone(k)]: 1 }, pts: Array.from({ length: 8 }, (_, i) => p.clone().addScaledVector(x, Math.cos((i + 0.5) / 8 * TAU) * w).addScaledVector(y, Math.sin((i + 0.5) / 8 * TAU) * d)) }; });
    s.loft(rings, (r, i) => (r === 3 ? skin[2] : shade(skin[r > 7 ? 2 : i % 4 === 1 || i % 4 === 2 ? 2 : i % 2], r === 0 ? 0.65 : r === 1 ? 0.3 : r === 7 ? 0.22 : 0))); }
}

const THICK = [0.06, 0.045, 0.035], ENDS = [1, 1, 0.55], ring = [];
// Keeps the end of bone `i` of a leg inside the skirt, however that swings, and gives back which way the bone goes then. `j`: where every joint is, the skirt's already moved. `gap(x, z, y)`: how far inside the skirt's chains the cloth is, on the side facing that way.
export function inside(j, skirts, gap, from, way, link, i) {
  const p = from.clone().addScaledVector(way, link * ENDS[i]);
  // the skirt at that height, as a ring round her
  for (let c = 0; c < skirts.length; c++) { const { name, n } = skirts[c]; let k = 0; while (k < n - 1 && j[`${name}_${k + 1}`].y > p.y) k++; const a = j[`${name}_${k}`], b = j[`${name}_${k + 1}`], t = Math.min(2, Math.max(0, (a.y - p.y) / Math.max(0.05, a.y - b.y))), q = ring[c] ||= { x: 0, z: 0 }; q.x = a.x + (b.x - a.x) * t; q.z = a.z + (b.z - a.z) * t; }
  const n = skirts.length; for (let round = 0; round < 3; round++) for (let c = 0; c < n; c++) { const a = ring[c], b = ring[(c + 1) % n], l = Math.hypot(b.x - a.x, b.z - a.z); if (l < 1e-4) continue; const x = -(b.z - a.z) / l, z = (b.x - a.x) / l /* inward: the ring goes round by her right */, off = THICK[i] + gap(-x, -z, p.y) - (p.x - a.x) * x - (p.z - a.z) * z; if (off > 0) { p.x += x * off; p.z += z * off; } }
  return p.sub(from).normalize();
}
