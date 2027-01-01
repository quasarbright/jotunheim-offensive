// What the town looks like: a Viking town of longhouses, longships and watch fires under deep snow, inside a
// ring of tree trunks. It is built from the same shapes the rules use, so nothing you can see is missing from the world.
import { LAKE } from './finish.js';
import { lake } from './lake.js';
import { THREE, V, rng, dir } from '../math.js';
import { WALL_HEIGHT, WALL_THICK, POST, RELIEF, INWARD, RING, SHORE, RINGSTONES, CRAGS, SEAGATE, offIce, joint, bends, face, crags } from '../layout.js';
import { poly, NEW } from './look.js';
import { SIMPLE, simpleHouse, simpleBeast, simplePillar, simpleTower, THINGS } from './simple.js';
import { pineTrees } from './pine.js';
import { RoofSnow, ROOF_DEEP, DEEP } from './snow.js';

const C = (h) => new THREE.Color(h), hex = (...c) => c.map(C);
const [FROST, DEEPICE, RIME, TURF] = [0x9cc9e4, 0x7fb4d8, 0xdcecf8, 0x7d8a5e].map((h) => new THREE.Color(h)), IRON = new THREE.Color(0x3b4152), ROPE2 = new THREE.Color(0xc9b48a), STAKE = hex(0x8a5f45, 0x76503f, 0x9a6d4c, 0x694638, 0x835742, 0x5f4a44);
const LOG = hex(0x8a5a40, 0x7a4c39, 0x9a6a48, 0x6e4638, 0xa37350, 0x84503c), ROOF = hex(0x6f7d4c, 0x7b5a40, 0x4f4650, 0xb5924e, 0x5d6f4a, 0x8a4a38), PAINT = hex(0xb93a2c, 0x2d5f7c, 0xd99a34, 0xe8dcc2, 0x3f6b52);
const [SNOW, BANK, TRIM, STONE, LIT, DARK, ROCK, ICE, GLOW, ROPE, OCHRE, TAR, GOLD] = hex(0xf6f9fe, 0xe9eff9, 0xd9a86c, 0x7d8496, 0xff9c42, 0x40302e, 0x7384a3, 0x9fd3ea, 0x58d4f7, 0x3a2f2c, 0xc2472f, 0x54414a, 0xe0a63a);

// Collects flat faces into one mesh. Faces low down are a little darker and bluer.
class Pile {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.idx = []; }
  face(pts, n, c, k = 1, raw = false) { const b = this.pos.length / 3; for (const p of pts) { this.pos.push(p.x, p.y, p.z); this.nrm.push(n.x, n.y, n.z); const t = raw || NEW !== null ? 1 : Math.min(1, Math.max(0, p.y / 16)) ** 0.8; this.col.push(c.r * k * (0.68 + 0.36 * t), c.g * k * (0.68 + 0.34 * t), c.b * k * (0.82 + 0.18 * t)); } for (let i = 2; i < pts.length; i++) this.idx.push(b, b + i - 1, b + i); }
  auto(pts, c, k = 1, raw = false) { this.face(pts, dir(pts[1].clone().sub(pts[0]).cross(pts[2].clone().sub(pts[0]))), c, k, raw); }
  // The same, turned so the side you see is the one away from `core` (or toward it, with sign -1).
  off(pts, core, c, k = 1, raw = false, sign = 1) { const n = pts[1].clone().sub(pts[0]).cross(pts[2].clone().sub(pts[0])), m = pts.reduce((a, q) => a.add(q), V()).divideScalar(pts.length).sub(core); this.auto(n.dot(m) * sign < 0 ? pts.slice().reverse() : pts, c, k, raw); }
  mesh(shadow = true) { const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', this.pos], ['normal', this.nrm], ['color', this.col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); g.setIndex(this.idx); const m = new THREE.Mesh(g, poly({ flat: false, rim: 0.12 })); m.castShadow = shadow; m.receiveShadow = true; return m; }
}

const RUNE = NEW === null ? null : C(0x58d4f7).setRGB(0.2, 1, 3); // in the new look the cuts in the standing stones shine cold blue: storybook.js knows them by this color
LIT.multiplyScalar(3); // brighter than white, so it shines by itself (see look.js)

export const fire = { at: null }; // a time to hold every flame at, or null to let them burn
// Every flame in town, licking up out of its basket. spots: { x, y, z, s }
function flames(spots) {
  const g = new THREE.BufferGeometry(), pos = [], col = [], hot = C(0xfff0a8), mid = C(0xffae34), tip = C(0xf2541f), r = rng(3);
  for (const [w, h, x, z, a, b] of [[0.5, 1.7, 0, 0, mid, tip], [0.36, 1.1, 0.24, 0.12, mid, tip], [0.36, 1, -0.22, -0.14, mid, tip], [0.32, 1.15, 0.05, 0.3, hot, mid], [0.32, 1.1, -0.02, -0.3, hot, mid]]) { const P = Array.from({ length: 5 }, (_, i) => { const t = i / 5 * 6.283; return V(x + Math.cos(t) * w, 0.32 + r() * 0.15, z - Math.sin(t) * w); }), top = V(x * 1.5 + r() * 0.2 - 0.1, h, z * 1.4), low = V(x * 0.6, 0, z * 0.6); for (let i = 0; i < 5; i++) { const A = P[i], B = P[(i + 1) % 5]; for (const [p, c] of [[A, a], [B, a], [top, b], [B, a], [A, a], [low, hot]]) { pos.push(p.x, p.y, p.z); col.push(c.r, c.g, c.b); } } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }), spots.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), up = V(), s = V(); m.frustumCulled = false;
  const pose = (t) => { spots.forEach((o, i) => { const f = t * 7 + i * 2.4, w = o.s * (1 + 0.07 * Math.sin(f * 1.7)); q.setFromEuler(e.set(0.09 * Math.sin(f * 0.8), i + 0.25 * Math.sin(f * 0.5), 0.09 * Math.sin(f * 1.1))); m.setMatrixAt(i, M.compose(up.set(o.x, o.y, o.z), q, s.set(w, o.s * (1 + 0.16 * Math.sin(f) + 0.09 * Math.sin(f * 2.3)), w))); }); m.instanceMatrix.needsUpdate = true; };
  pose(0); m.onBeforeRender = () => pose(fire.at ?? performance.now() / 1000); return m;
}

// Runes, each a list of strokes in a box from -1 to 1 across and 0 to 1 up.
const RUNES = [
  [[-0.4, 0, -0.4, 1], [-0.4, 1, 0.6, 0.72], [-0.4, 0.66, 0.6, 0.38]], [[-0.5, 0, -0.5, 1], [-0.5, 1, 0.5, 0.62], [0.5, 0.62, 0.5, 0]], [[-0.3, 0, -0.3, 1], [-0.3, 0.78, 0.5, 0.5], [0.5, 0.5, -0.3, 0.22]],
  [[-0.4, 0, -0.4, 1], [-0.4, 1, 0.5, 0.75], [0.5, 0.75, -0.4, 0.5], [-0.4, 0.5, 0.6, 0]], [[-0.7, 0, 0.7, 1], [-0.7, 1, 0.7, 0]], [[-0.6, 0, -0.6, 1], [0.6, 0, 0.6, 1], [-0.6, 0.68, 0.6, 0.36]], [[0, 0, 0, 1], [-0.6, 0.34, 0.6, 0.68]],
  [[0, 0, 0, 1], [0, 1, -0.7, 0.66], [0, 1, 0.7, 0.66]], [[0, 0, 0, 1], [0, 0.52, -0.7, 1], [0, 0.52, 0.7, 1]], [[0.4, 1, -0.4, 0.68], [-0.4, 0.68, 0.4, 0.36], [0.4, 0.36, -0.4, 0]], [[-0.6, 0, -0.6, 1], [0.6, 0, 0.6, 1], [-0.6, 1, 0.6, 0.56], [0.6, 1, -0.6, 0.56]],
  [[0, 0.2, 0.6, 0.6], [0.6, 0.6, 0, 1], [0, 1, -0.6, 0.6], [-0.6, 0.6, 0, 0.2], [0, 0.2, 0.6, 0], [0, 0.2, -0.6, 0]], [[-0.7, 0, -0.7, 1], [0.7, 0, 0.7, 1], [-0.7, 1, 0.7, 0], [0.7, 1, -0.7, 0]], [[-0.4, 0, -0.4, 1], [-0.4, 1, 0.4, 0.75], [0.4, 0.75, -0.4, 0.5], [-0.4, 0.5, 0.4, 0.25], [0.4, 0.25, -0.4, 0]],
];

export function buildTown(city) {
  const rand = rng(11), pick = (a, b) => a + (b - a) * rand(), any = (l) => l[Math.floor(rand() * l.length)], UP = V(0, 1, 0), group = new THREE.Group(), p = new Pile(), fine = new Pile(), fires = [], deep = new RoofSnow(), loose = [];
  // Snow that falls when you touch it: what `draw` adds to the pile, lying along a to b, r thick.
  // Piled snow gets marks like the ground, so snow.js draws it, from `piles`. The plain faces here only hold its place in the light picture, and `stand` hides them.
  const piles = [], stand = [], under = (pile, draw) => { const from = pile.pos.length / 3; draw(); stand.push({ pile, from, to: pile.pos.length / 3 }); };
  const clump = (pile, a, b, r, draw) => { const from = pile.idx.length; draw(); loose.push({ pile, from, to: pile.idx.length, a, b, r }); };
  // The edge of a deep sheet, in short lengths that give way one by one.
  const edge = (a, b, r) => { const n = Math.max(1, Math.round(a.distanceTo(b) / 1.6)); for (let i = 0; i < n; i++) loose.push({ press: true, a: a.clone().lerp(b, i / n), b: a.clone().lerp(b, (i + 1) / n), r }); };
  let cut = 0; const mix = rng(5), rune = () => RUNES[cut = (cut + 1 + Math.floor(mix() * (RUNES.length - 1))) % RUNES.length]; // never the same twice in a row
  const frame = (c) => (u, y, v) => V(c.x + c.ax.x * u + c.az.x * v, y, c.z + c.ax.z * u + c.az.z * v);
  const sides = (c, grow = 0) => { const f = frame(c), w = c.w / 2 + grow, d = c.d / 2 + grow, q = [f(-w, 0, d), f(w, 0, d), f(w, 0, -d), f(-w, 0, -d)], n = [c.az, c.ax, c.az.clone().negate(), c.ax.clone().negate()]; return q.map((a, i) => ({ a, b: q[(i + 1) % 4], n: n[i], w: (i % 2 ? c.d : c.w) + grow * 2 })); };
  const at = (s, t, y, out = 0) => s.a.clone().lerp(s.b, t).addScaledVector(s.n, out).setY(y);
  const rect = (s, u0, u1, y0, y1, out, c, k = 1, pile = p) => pile.face([at(s, u0 / s.w, y0, out), at(s, u1 / s.w, y0, out), at(s, u1 / s.w, y1, out), at(s, u0 / s.w, y1, out)], s.n, c, k);
  const block = (c, grow, y0, y1, col, k = 1, under = false, top = col, pile = p) => { const s = sides(c, grow); s.forEach((q, i) => rect(q, 0, q.w, y0, y1, 0, col, k * (i % 2 ? 0.96 : 1), pile)); pile.face(s.map((q) => q.a.clone().setY(y1)), UP, top, k); if (under) pile.face(s.map((q) => q.a.clone().setY(y0)).reverse(), V(0, -1, 0), col, k * 0.8); };
  const bit = (c, o, w, d, y0, y1, col, k = 1, under = true, top = col, pile = p) => block({ ...c, x: o.x, z: o.z, w, d }, 0, y0, y1, col, k, under, top, pile);
  // A squared timber from a to b, r thick (r2 at the far end), closed at both ends.
  const beam = (a, b, r, col, pile = p, r2 = r, k = 1) => {
    const long = a.distanceTo(b); if (col === SNOW && Math.abs(b.y - a.y) < long * 0.5) { const n = Math.max(1, Math.round(long / 1.7)); for (let i = 0; i < n; i++) { const A = a.clone().lerp(b, i / n), B = a.clone().lerp(b, (i + 1) / n); clump(pile, A, B, r, () => timber(A, B, r, col, pile, r, k)); } } else timber(a, b, r, col, pile, r2, k); // snow lying along a beam comes off in lumps
  };
  const timber = (a, b, r, col, pile, r2, k) => {
    const d = dir(b.clone().sub(a)), u = dir(d.clone().cross(Math.abs(d.y) > 0.9 ? V(1, 0, 0) : UP)), v = dir(d.clone().cross(u)), q = [u.clone().add(v), u.clone().sub(v), u.clone().add(v).negate(), v.clone().sub(u)], A = q.map((o) => a.clone().addScaledVector(o, r)), B = q.map((o) => b.clone().addScaledVector(o, r2)), raw = col === SNOW;
    q.forEach((o, i) => { const j = (i + 1) % 4; pile.auto([A[j], A[i], B[i], B[j]], col, k * (i % 2 ? 0.94 : 1.03), raw); });
    if (r > 0.09) { pile.face([...A], d.clone().negate(), col, k * 1.1, raw); pile.face([...B].reverse(), d, col, k * 1.1, raw); }
  };
  const icicles = (a, b, n, long = 1) => { for (let i = 0; i < n; i++) { const o = a.clone().lerp(b, (i + rand() * 0.8) / n), h = pick(0.4, 1.5) * long, r = 0.09 + h * 0.06, q = [0, 2.1, 4.2].map((t) => V(o.x + Math.cos(t) * r, o.y, o.z + Math.sin(t) * r)), tip = o.clone().setY(o.y - h); for (let k = 0; k < 3; k++) fine.auto([q[k], q[(k + 1) % 3], tip], ICE, 1.1); } };

  // A carved beast's head on a curved neck, rising from `o` and looking along `f`.
  const beast = (o, f, s, col = TRIM, pile = p) => {
    if (SIMPLE) return simpleBeast(pile, o, f, s);
    const P = (a, y, side = 0) => o.clone().addScaledVector(f, a * s).add(V(-f.z * side * s, y * s, f.x * side * s)), a = P(0.42, 0.85), b = P(0.36, 1.75);
    beam(P(0, -0.2), a, 0.3 * s, col, pile, 0.25 * s); beam(P(0.42, 0.75), b, 0.25 * s, col, pile, 0.23 * s, 1.05); beam(P(0.1, 1.72), P(1.5, 1.66), 0.27 * s, col, pile, 0.15 * s, 1.1); beam(P(1.4, 1.62), P(1.62, 1.86), 0.15 * s, col, pile, 0.07 * s); // neck, skull, curled nose
    beam(P(0.35, 1.4), P(1.3, 1.16), 0.15 * s, col, pile, 0.07 * s, 0.9); for (const k of [-1, 1]) { beam(P(0.2, 1.95, k * 0.16), P(-0.5, 2.4, k * 0.22), 0.1 * s, OCHRE, pile, 0.02 * s); beam(P(0.62, 1.83, k * 0.24), P(0.84, 1.8, k * 0.22), 0.07 * s, GOLD, pile); } // jaw, ears, eyes
    for (let i = 0; i < 3; i++) beam(P(0.08 - i * 0.02, 1.5 - i * 0.48), P(-0.3, 1.72 - i * 0.48), 0.11 * s, OCHRE, pile, 0.02 * s); // mane
  };
  // A round painted shield hung with its face along n.
  const shield = (o, n, r, c1 = any(PAINT), c2 = PAINT[3], pile = fine) => { const ax = V(n.z, 0, -n.x), q = (i, k, d) => { const t = i / 12 * 6.283; return o.clone().addScaledVector(ax, Math.cos(t) * r * k).addScaledVector(n, d).add(V(0, Math.sin(t) * r * k, 0)); }, m = c1 === c2 ? PAINT[0] : c1, hub = o.clone().addScaledVector(n, -1); for (let i = 0; i < 12; i++) { pile.off([q(i, 1, 0.08), q(i + 1, 1, 0.08), o.clone().addScaledVector(n, 0.13)], hub, Math.floor(i / 3) % 2 ? m : c2, 1); pile.off([q(i, 1, 0.08), q(i + 1, 1, 0.08), q(i + 1, 1, 0), q(i, 1, 0)], o, IRON, 1.1); } beam(o.clone().addScaledVector(n, 0.08), o.clone().addScaledVector(n, 0.24), r * 0.2, IRON, pile, r * 0.12, 1.5); };
  // An iron lantern hanging from `o`, and a fire basket standing at `o`.
  const lantern = (o, s = 1, pile = fine) => { const P = (y) => o.clone().setY(o.y - y * s); beam(P(0), P(0.5), 0.05 * s, IRON, pile); beam(P(0.45), P(0.62), 0.34 * s, IRON, pile, 0.38 * s); beam(P(0.62), P(1.3), 0.2 * s, LIT, pile, 0.25 * s, 1.1); for (const [x, z] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) beam(P(0.6).add(V(x * 0.29 * s, 0, z * 0.29 * s)), P(1.32).add(V(x * 0.29 * s, 0, z * 0.29 * s)), 0.05 * s, IRON, pile); beam(P(1.3), P(1.42), 0.38 * s, IRON, pile); };
  const basket = (o, s = 1, pile = fine) => { for (let i = 0; i < 6; i++) { const t = i / 6 * 6.283, a = V(Math.cos(t), 0, Math.sin(t)); beam(o.clone().addScaledVector(a, 0.35 * s), o.clone().addScaledVector(a, 0.78 * s).setY(o.y + 1.1 * s), 0.07 * s, IRON, pile); } beam(o.clone().setY(o.y - 0.08 * s), o.clone().setY(o.y + 0.12 * s), 0.42 * s, IRON, pile); for (let i = 0; i < 3; i++) { const t = i * 2.1 + 0.4; beam(o.clone().add(V(Math.cos(t) * 0.6 * s, 0.35 * s, Math.sin(t) * 0.6 * s)), o.clone().add(V(-Math.cos(t) * 0.6 * s, 0.62 * s, -Math.sin(t) * 0.6 * s)), 0.13 * s, DARK, pile); } fires.push({ x: o.x, y: o.y + 0.45 * s, z: o.z, s: s * 1.15 }); };
  const brazier = (o, s = 1) => { for (let i = 0; i < 3; i++) { const t = i * 2.094 + 0.5, a = V(Math.cos(t), 0, Math.sin(t)); beam(o.clone().addScaledVector(a, 0.75 * s), o.clone().addScaledVector(a, -0.2 * s).setY(o.y + 1.7 * s), 0.07 * s, IRON, fine); } basket(o.clone().setY(o.y + 1.3 * s), s); };
  // A small opening with wooden shutters: open with firelight behind it, or closed for the cold.
  const hatch = (s, u, y, w = 0.8, h = 0.95) => {
    const on = rand() < 0.6; rect(s, u - w / 2 - 0.16, u + w / 2 + 0.16, y - 0.16, y + h + 0.16, 0.08, TRIM, 0.8, fine);
    if (on) { rect(s, u - w / 2, u + w / 2, y, y + h, 0.12, LIT, 1.4, fine); for (const k of [-1, 1]) { const o = u + k * (w * 0.75 + 0.2); rect(s, o - w / 4, o + w / 4, y - 0.05, y + h + 0.05, 0.13, TAR, 1.35, fine); rect(s, o - w / 4, o + w / 4, y + h * 0.42, y + h * 0.56, 0.16, IRON, 1.2, fine); } }
    else { rect(s, u - w / 2, u - 0.04, y, y + h, 0.13, TAR, 1.35, fine); rect(s, u + 0.04, u + w / 2, y, y + h, 0.13, TAR, 1.25, fine); rect(s, u - 0.04, u + 0.04, y, y + h, 0.11, DARK, 0.7, fine); for (const t of [0.12, 0.76]) for (const k of [-1, 1]) rect(s, u + (k < 0 ? -w / 2 : w * 0.14), u + (k < 0 ? -w * 0.14 : w / 2), y + h * t, y + h * (t + 0.12), 0.16, IRON, 1.2, fine); }
    { const A = at(s, (u - w / 2 - 0.24) / s.w, y - 0.24, 0.12), B = at(s, (u + w / 2 + 0.24) / s.w, y - 0.24, 0.12); clump(fine, A, B, 0.12, () => timber(A, B, 0.1, SNOW, fine, 0.1, 1.05)); }
  };

  // A gable roof: turf, thatch or shingles at the eaves, then a thick bank of snow with a ragged lower edge.
  const gable = (c, tile, over = 0.9, heads = 0) => {
    const f = frame(c), hw = c.w / 2 + 0.75, hd = c.d / 2, y = c.y1, top = y + c.roof, drop = c.roof / hd * over;
    for (const s of [1, -1]) {
      const a = f(-s * hw, y - drop, s * (hd + over)), b = f(s * hw, y - drop, s * (hd + over)), d = f(s * hw, top, 0), g = f(-s * hw, top, 0), n = dir(b.clone().sub(a).cross(g.clone().sub(a)));
      for (let i = 0; i < 5; i++) p.face([a.clone().lerp(g, i / 9), b.clone().lerp(d, i / 9), b.clone().lerp(d, (i + 1) / 9), a.clone().lerp(g, (i + 1) / 9)], n, tile, i % 2 ? 0.86 : 1.08);
      p.face([a, g, d, b], n.clone().negate(), DARK, 1.2);
      const m = Math.max(3, Math.round(c.w / 3.4)), cut = Array.from({ length: m + 1 }, (_, i) => pick(0.1, i % 2 ? 0.26 : 0.5));
      for (let i = 0; i < m; i++) { const lo = (j) => a.clone().lerp(b, j / m).lerp(g.clone().lerp(d, j / m), cut[j]), hi = (j) => g.clone().lerp(d, j / m), L = lo(i), R = lo(i + 1); deep.sheet(L, R, hi(i + 1), hi(i), n, SNOW, i % 2 ? 1 : 1.04, { rows: Math.ceil(a.distanceTo(g) / 0.36), side: BANK, fast: true, ends: ['low', ...(i ? [] : ['left']), ...(i < m - 1 ? [] : ['right'])] }); const up = n.clone().multiplyScalar(ROOF_DEEP / 2); edge(L.clone().add(up), R.clone().add(up), 0.3); }
      for (const e of [-1, 1]) { // the boards along the gable's edge, and the snow over them
        const E = e * s > 0, up = n.clone().multiplyScalar(ROOF_DEEP / 2); edge((E ? b.clone().lerp(d, cut[m]) : a.clone().lerp(g, cut[0])).add(up), (E ? d : g).clone().add(up), 0.3);
        const x = heads ? 0 : 1.5; beam(f(e * (hw + 0.06), y - drop - 0.05, s * (hd + over)), f(e * (hw + 0.06), top + x, -s * x * hd / c.roof), 0.2, TRIM);
      }
      icicles(f(-hw, y - drop, s * (hd + over)), f(hw, y - drop, s * (hd + over)), Math.round(c.w * 0.45));
    }
    beam(f(-hw, top + 0.1, 0), f(hw, top + 0.1, 0), 0.46, SNOW); beam(f(-hw, top - 0.05, 0), f(hw, top - 0.05, 0), 0.2, TRIM);
    if (heads) for (const e of [-1, 1]) beast(f(e * (hw - 0.3), top - 0.1, 0), c.ax.clone().multiplyScalar(e), heads);
  };
  // A four-sided roof, its lower part bare shingles. The snow's four faces share their corners and their peak (`over`: out from the corner, `EDGE`: how far up each corner it starts), or a slit shows all the way up a steep one.
  const cap = (c, y, h, over, tile) => { const EDGE = [0.22, 0.3, 0.2, 0.28], s = sides(c, over), tip = V(c.x, y + h, c.z); s.forEach((q, i) => { const a = q.a.clone().setY(y), b = q.b.clone().setY(y), n = dir(b.clone().sub(a).cross(tip.clone().sub(a))), o = n.clone().multiplyScalar(0.22), L = (t) => [a.clone().lerp(tip, t), b.clone().lerp(tip, t)]; for (let k = 0; k < 3; k++) { const [A, B] = L(k * 0.11), [D, E] = L((k + 1) * 0.11 + 0.02); p.face([A, B, E, D], n, tile, (k % 2 ? 0.88 : 1.08) + 0.04 * (i % 2)); } const [k0, k1] = [EDGE[i], EDGE[(i + 1) % 4]], [A] = L(k0), [, B] = L(k1), M = q.a.clone().lerp(q.b, 0.5).setY(y).lerp(tip, (k0 + k1) / 2 - 0.1), lift = 0.22 / n.y, peak = tip.clone().setY(tip.y + lift), over = (P) => { const d = dir(tip.clone().sub(P)); return P.clone().add(V(0, lift, 0)).addScaledVector(d, -lift * d.y); }, A1 = over(A), B1 = over(B), M1 = M.clone().add(o); for (const [P, Q, P1, Q1] of [[A, M, A1, M1], [M, B, M1, B1]]) { p.face([P1, Q1, peak], n, SNOW, 1 + 0.03 * (i % 2), true); p.auto([P, Q, Q1, P1], BANK, 0.86, true); } }); p.face(s.map((q) => q.a.clone().setY(y)).reverse(), V(0, -1, 0), DARK); };
  const logs = (c, y0, y1, col, h = 0.95) => { const n = Math.max(1, Math.round((y1 - y0) / h)); for (const q of sides(c)) for (let i = 0; i < n; i++) rect(q, 0, q.w, y0 + (y1 - y0) * i / n, y0 + (y1 - y0) * (i + 1) / n, 0, col, i % 2 ? 0.88 : 1.06); };
  const staves = (c, y0, y1, col, w = 1.1) => { for (const q of sides(c)) { const n = Math.max(3, Math.round(q.w / w)); for (let i = 0; i < n; i++) rect(q, q.w * i / n, q.w * (i + 1) / n, y0, y1, 0, col, i % 2 ? 0.87 : 1.06); } }; // upright planks

  const hall = (c) => { // a longhouse of logs, or of upright planks over a low side roof when it is a tall one
    if (SIMPLE) return simpleHouse(c, { p, fine, frame, sides, at, beam, beast, icicles, edge, deep, LIT, bank: (tris) => under(p, () => { for (const t of tris) { piles.push(Object.assign(t, { from: p.pos.length / 3 })); p.off(t, V(c.x, -30, c.z), BANK, 1, true); } }) });
    const col = LOG[Math.floor(c.tint * LOG.length)], tile = ROOF[Math.floor(c.tint * 97 % ROOF.length)], f = frame(c), s = sides(c), store = c.kind === 'store', tall = c.y1 > 12.5, brow = tall ? Math.min(8.6, c.y1 * 0.5) : 0;
    block(c, 0.18, 0, 1.3, STONE, 0.95, false, SNOW); logs(c, 1.3, tall ? brow : c.y1, col); if (tall) staves(c, brow, c.y1, col);
    for (const u of [-1, 1]) for (const v of [-1, 1]) bit(c, f(u * (c.w / 2 - 0.1), 0, v * (c.d / 2 - 0.1)), 0.85, 0.85, 0, c.y1 - 0.1, TRIM, 0.82);
    block(c, 0.22, c.y1 - 0.55, c.y1 - 0.05, TRIM, 0.85, true);
    s.forEach((q, i) => {
      const end = i % 2 === 1, along = q.b.clone().sub(q.a).normalize();
      if (!end) {
        if (tall) { /* shallow, so you can run up past it */ const a = at(q, 0, brow + 1.1), b = at(q, 1, brow + 1.1), A = at(q, 0, brow, 0.36), B = at(q, 1, brow, 0.36), core = at(q, 0.5, brow, -3), up = V(0, 0.32, 0); p.off([A, B, b, a], core, tile, 1); p.auto([A, a, b, B], DARK, 1.2); const N = Math.round(q.w / 1.8); for (let j = 0; j < N; j++) { const [a1, b1, A1, B1] = [[a, b, j], [a, b, j + 1], [A, B, j], [A, B, j + 1]].map(([s, t, i]) => s.clone().lerp(t, i / N)), L = a1.clone().lerp(A1, 0.72), R = b1.clone().lerp(B1, 0.72); clump(p, a1.clone().lerp(L, 0.6).add(up), b1.clone().lerp(R, 0.6).add(up), 0.3, () => { p.off([L.clone().add(up), R.clone().add(up), b1.clone().add(up), a1.clone().add(up)], core, SNOW, 1, true); p.off([L, R, R.clone().add(up), L.clone().add(up)], core, BANK, 0.86, true); for (const [m, l, o] of [[L, a1, b1], [R, b1, a1]]) p.off([m, m.clone().add(up), l.clone().add(up), l], o, BANK, 0.9, true); }); } icicles(A, B, Math.round(q.w * 0.4), 0.7); for (let k = 0; k <= 4; k++) beam(at(q, 0.02 + k * 0.24, brow - 1.1, 0.08), at(q, 0.02 + k * 0.24, brow - 0.05, 0.26), 0.12, TRIM); }
        const n = Math.max(2, Math.round(q.w / (store ? 7 : 6))), arms = rand() < 0.4; for (let j = 0; j < n; j++) if (rand() < 0.75) hatch(q, q.w * (j + 0.5) / n, 2.9); // one row of openings, low down
        if (arms || store) for (let j = 1; j < n; j++) shield(at(q, j / n, tall ? brow - 3 : 4.6), q.n, 0.85); if (store) for (let j = 1; j < 4; j++) shield(at(q, j / 4, c.y1 - 3.4), q.n, 1.7);
        return;
      }
      // The gable end: upright boards, a loft hatch, and a carved door frame with a lantern by it.
      const e = i === 1 ? 1 : -1, hd = c.d / 2, top = c.y1 + c.roof - 0.05, m = 7; for (let k = 0; k < m; k++) { const v0 = -1 + 2 * k / m, v1 = -1 + 2 * (k + 1) / m, h = (v) => c.y1 + (1 - Math.abs(v)) * (top - c.y1), pts = [f(e * c.w / 2, c.y1, -e * v0 * hd), f(e * c.w / 2, c.y1, -e * v1 * hd), f(e * c.w / 2, h(v1), -e * v1 * hd)]; if (v0 < 0 && v1 > 0) pts.push(f(e * c.w / 2, top, 0)); pts.push(f(e * c.w / 2, h(v0), -e * v0 * hd)); p.face(pts, q.n, col, k % 2 ? 1.12 : 1.24); }
      const loft = c.y1 + c.roof * 0.2; if (rand() < 0.5) hatch(q, q.w / 2, loft, 1.3, 1.5); else shield(at(q, 0.5, loft + 0.9), q.n, 1.25);
      const mid = q.w / 2, door = any([TAR, PAINT[0], PAINT[1], LOG[3]]); rect(q, mid - 1.3, mid + 1.3, 0, 3.5, 0.2, TRIM, 0.9, fine); rect(q, mid - 0.95, mid + 0.95, 0.1, 3.2, 0.26, door, 1.1, fine); for (const y of [0.8, 2.3]) rect(q, mid - 0.95, mid + 0.6, y, y + 0.16, 0.3, IRON, 1.2, fine);
      for (const k of [-1, 1]) for (let y = 0.3; y < 3.2; y += 0.75) { const u = mid + k * 1.13; fine.face([at(q, (u - 0.13) / q.w, y + 0.3, 0.24), at(q, u / q.w, y, 0.24), at(q, (u + 0.13) / q.w, y + 0.3, 0.24), at(q, u / q.w, y + 0.6, 0.24)], q.n, OCHRE, 1); } // carving up the frame
      // a hood over the door, shallow so you can run along past it
      const A = at(q, 0.5, 5.2, 0.1); for (const k of [-1, 1]) { const lo = at(q, 0.5, 3.9, 0.1).addScaledVector(along, k * 2), o = q.n.clone().multiplyScalar(0.32), pts = [lo, lo.clone().add(o), A.clone().add(o), A.clone()]; p.auto(k > 0 ? pts.slice().reverse() : pts, tile, 1); p.auto(k > 0 ? pts : pts.slice().reverse(), DARK, 1); const up = V(0, 0.22, 0), top = pts.map((v) => v.clone().add(up)), low = pts.map((v) => v.clone().add(V(0, 0.01, 0))); clump(p, low[0].clone().lerp(low[1], 0.5).add(up), low[3].clone().lerp(low[2], 0.5).add(up), 0.5, () => { p.auto(k > 0 ? top.slice().reverse() : top, SNOW, 1, true); const mid = low[0].clone().lerp(low[2], 0.5); for (const [i, j] of [[0, 1], [1, 2]]) p.off([low[i], low[j], top[j], top[i]], mid, BANK, 0.9, true); }); beam(at(q, 0.5, 0, 0.22).addScaledVector(along, k * 1.75), at(q, 0.5, 4.1, 0.22).addScaledVector(along, k * 1.75), 0.14, TRIM); }
      lantern(at(q, 0.5, 4, 0.3).addScaledVector(along, (rand() < 0.5 ? 1 : -1) * 1.25), 0.85); if (c.d > 12) for (const k of [-1, 1]) shield(at(q, 0.5, 2.6).addScaledVector(along, k * 3.4), q.n, 0.95);
    });
    gable(c, tile, 0.9, store ? 2.2 : c.tint < 0.55 ? 1.35 : 0);
  };

  // The new look puts a few things people use against the foot of the towers, pillars and ships, where nobody runs.
  const stuff = rng(41), leave = (c, kinds) => { const S = sides(c), k = Math.floor(stuff() * 4); for (const [i, kind] of kinds.entries()) { const q = S[(k + i) % 4], o = at(q, 0.5, 0, kind === 'casks' ? 0.85 : 1.05), ax = dir(q.b.clone().sub(q.a)); THINGS[kind]({ p: fine, beam: (a, b, r, col, pile, r2, m) => beam(a, b, r, col, fine, r2, m) }, o, ax, q.n, stuff); } };
  const beacon = (c) => { // a log watchtower with a fire burning on top
    if (SIMPLE) leave(c, stuff() < 0.5 ? ['wood', 'casks'] : ['sledge', 'wood']);
    if (SIMPLE) return simpleTower(c, { p, fine, frame, sides, at, beam, block, brazier, icicles, LIT });
    const col = LOG[Math.floor(c.tint * 6)], f = frame(c), y = c.y1, w = c.w / 2, near = Math.hypot(c.x, c.z) < 90, rail = c.big ? -0.3 : 0.75; // a big one has nothing that stands out from its walls, so a run up them never catches
    block(c, 0.3, 0, 2.2, STONE, 1, false, SNOW); logs(c, 2.2, y - 1.4, col, 1.2); for (const h of [11, 20]) block(c, 0.15, h, h + 0.5, TRIM, 0.85, true, SNOW);
    for (const q of sides(c)) { for (const h of c.big ? [9, 19, 29, 39, 49] : [6.5, 15, 24]) hatch(q, q.w / 2, h, 0.8, 1.5); if (near) shield(at(q, 0.5, 19.3), q.n, 1.2); }
    for (const u of [-1, 1]) for (const v of [-1, 1]) { bit(c, f(u * (w - 0.3), 0, v * (w - 0.3)), 0.9, 0.9, 0, y - 1, TRIM, 0.85); if (!c.big) beam(f(u * w, y - 4.6, v * w), f(u * (w + 1), y - 1.4, v * (w + 1)), 0.2, TRIM); const o = f(u * (w + rail), 0, v * (w + rail)); beam(o.clone().setY(y - 0.4), o.clone().setY(y + 2.1), 0.24, LOG[2], p, 0.16); }
    block(c, c.big ? 0.3 : 1.1, y - 1.4, y - 0.7, TRIM, 0.85, true); block(c, c.big ? 0.2 : 1, y - 0.7, y, LOG[4], 0.95, false, SNOW);
    for (const q of sides(c, rail)) { beam(at(q, 0, y + 1.5), at(q, 1, y + 1.5), 0.13, TRIM); icicles(at(q, 0, y - 1.4, 0.3), at(q, 1, y - 1.4, 0.3), 6); }
    brazier(V(c.x, y, c.z), c.big ? 3 : 1.9);
  };
  const spire = (c) => { // the tall plank tower: a broad shaft with a snowy ledge on top, and a narrow one under a spire
    const f = frame(c), w = c.w / 2, low = !c.tier, from = c.y0 || 1.8, q0 = sides(c), col = LOG[3]; if (low) block(c, 0.28, 0, 1.8, STONE, 1, false, SNOW);
    q0.forEach((q, k) => { rect(q, 0, q.w, from, c.y1, -0.03, col, 0.7); /* behind the boards, or the sky shows between them */ const n = Math.round(q.w / 1.5); for (let i = 0; i < n; i++) rect(q, q.w * i / n, q.w * (i + 1) / n, from, c.y1, i % 2 ? 0.05 : 0, col, i % 2 ? 0.88 : 1.08); for (const u of low ? [0.27, 0.73] : [0.5]) for (let y = from + (low ? 8 + 3 * (k % 2) : 5); y < c.y1 - 4; y += 9) hatch(q, q.w * u, y, 0.9, 1.7); });
    for (const y of low ? [12, 24, c.y1 - 1.3] : [c.y1 - 1.3]) { block(c, 0.25, y, y + 0.9, OCHRE, 0.95, true, TRIM); }
    for (const u of [-1, 1]) for (const v of [-1, 1]) bit(c, f(u * (w - 0.3), 0, v * (w - 0.3)), 1, 1, from, c.y1, TRIM, 0.92);
    if (low) { block(c, 0.1, c.y1 - 0.4, c.y1, TRIM, 1, false, SNOW); for (const u of [-1, 1]) for (const v of [-1, 1]) beast(f(u * (w - 0.7), c.y1 - 0.1, v * (w - 0.7)), dir(f(u, 0, v).sub(V(c.x, 0, c.z)).setY(0)), 1.7, GOLD); return; }
    cap(c, c.y1, c.roof, 0.3, TAR); const y = c.y1 + c.roof; beam(V(c.x, y - 0.9, c.z), V(c.x, y + 1, c.z), 0.32, GOLD, p, 0.16); beast(V(c.x, y + 0.5, c.z), c.az, 1.5, GOLD);
  };
  const stave = (c) => { // one storey of the great hall: planks, a carved band, and a roof with a beast at each corner
    const q0 = sides(c), low = c.tier === 0, from = low ? 1.6 : c.y0 - 1.5; if (low) block(c, 0.1, 0, 1.6, STONE, 1, false, SNOW); staves(c, from, c.y1, LOG[3], 1); block(c, 0.18, c.y1 - 1.1, c.y1 - 0.4, OCHRE, 0.9, true, TRIM);
    const f = frame(c), w = c.w / 2; for (const u of [-1, 1]) for (const v of [-1, 1]) bit(c, f(u * (w - 0.2), 0, v * (c.d / 2 - 0.2)), 0.9, 0.9, low ? 0 : c.y0 - 1.5, c.y1, TRIM, 0.95);
    q0.forEach((q, i) => { const n = low ? (i % 2 ? 0 : 6) : [0, 3, 2, 1][c.tier]; for (let k = 0; k < n; k++) if (!low || i || k < 2 || k > 3) hatch(q, q.w * (k + 0.5) / n, c.y1 - (low ? 5.4 : 4.1), 0.7, 1.3); if (low) for (const k of [1 / 6, 5 / 6]) shield(at(q, k, 5.5), q.n, 1.25, PAINT[0]); });
    if (low) { gable(c, TAR, 1.2, 3); for (const e of [-1, 1]) for (let k = 0; k < 8; k++) { const v0 = -1 + k / 4, v1 = v0 + 0.25, h = (v) => c.y1 + (1 - Math.abs(v)) * c.roof, X = e * w; p.off([f(X, c.y1, v0 * c.d / 2), f(X, c.y1, v1 * c.d / 2), f(X, h(v1), v1 * c.d / 2), f(X, h(v0), v0 * c.d / 2)], V(c.x, c.y1, c.z), LOG[3], k % 2 ? 1.05 : 1.2); } for (const e of [0, 2]) shield(at(q0[e + 1], 0.5, c.y1 + 3), q0[e + 1].n, 2, PAINT[1]); }
    else cap(c, c.y1, c.roof, 1.3, TAR); const s = sides(c, 1.3); if (!low && c.tier < 3) for (const q of s) beast(q.a.clone().setY(c.y1 + 0.2), dir(q.a.clone().sub(V(c.x, 0, c.z)).setY(0)), [0, 1.5, 1.15][c.tier], GOLD); if (!low) for (const q of s) icicles(at(q, 0, c.y1), at(q, 1, c.y1), Math.round(q.w * 0.6));
    if (c.tier === 3) { const y = c.y1 + c.roof; beam(V(c.x, y - 0.9, c.z), V(c.x, y + 0.6, c.z), 0.3, GOLD, p, 0.2); beast(V(c.x, y + 0.3, c.z), c.az, 1.3, GOLD); }
    if (!low) return;
    const q = q0[0], m = q.w / 2; // the great doors, facing down the main street, nearly flat so she isn't inside them when she's up against the wall
    rect(q, m - 2.9, m + 2.9, 0, 7.4, 0.12, TRIM, 1); rect(q, m - 2.1, m + 2.1, 0.2, 6.7, 0.15, PAINT[0], 0.85); rect(q, m - 0.06, m + 0.06, 0.2, 6.7, 0.18, DARK, 1); for (const y of [1.4, 3.4, 5.4]) rect(q, m - 2.1, m + 2.1, y, y + 0.3, 0.2, IRON, 1.2); for (const k of [-1, 1]) { for (let y = 0.5; y < 6.8; y += 1.1) { const u = m + k * 2.5; p.face([at(q, (u - 0.26) / q.w, y + 0.45, 0.15), at(q, u / q.w, y, 0.15), at(q, (u + 0.26) / q.w, y + 0.45, 0.15), at(q, u / q.w, y + 0.9, 0.15)], q.n, OCHRE, 1.1); } brazier(at(q, 0.5 + k * 0.13, 0, 2.6), 1.4); beam(at(q, 0.5 + k * 0.1, 6.4, 0.5), at(q, 0.5 - k * 0.025, 9.4, 1.4), 0.3, TRIM); }
  };
  // A broken lump of ice or drifted snow, standing on `o`.
  const shard = (o, r, h, col = ICE, m = 5) => { const turn = rand() * 6, tip = V(o.x + pick(-0.4, 0.4) * r, h, o.z + pick(-0.4, 0.4) * r), P = (j) => V(o.x + Math.cos(turn - j / m * 6.283) * r, 0, o.z + Math.sin(turn - j / m * 6.283) * r); for (let k = 0; k < m; k++) p.auto([P(k), P(k + 1), tip], col, 0.94 + 0.1 * (k % 2), true); };
  const jetty = (c) => { // planks on posts frozen into the ice, with a lantern at the far end
    const f = frame(c), n = Math.round(c.w / 1.3), W = c.w / 2, D = c.d / 2; for (let i = 0; i < n; i++) { const u = -W + (i + 0.5) * c.w / n; bit(c, f(u, 0, 0), c.w / n - 0.1, c.d + pick(-0.3, 0.3), c.y0 + 0.35, c.y1, LOG[i % 3 ? 4 : 2], 1.1, true, i % 5 === 2 ? TRIM : BANK); } for (const s of [-1, 1]) { beam(f(-W, c.y0 + 0.2, s * (D - 0.5)), f(W, c.y0 + 0.2, s * (D - 0.5)), 0.22, LOG[3]); for (let u = -W + 1; u <= W; u += 5) { beam(f(u, -0.2, s * (D + 0.1)), f(u, c.y1 + 1.3, s * (D + 0.1)), 0.3, LOG[3]); beam(f(u, c.y1 + 1.3, s * (D + 0.1)), f(u, c.y1 + 1.5, s * (D + 0.1)), 0.36, SNOW); shard(f(u, 0, s * (D + 0.1)), 0.9, 0.5, SNOW); } }
    beam(f(W - 0.6, c.y1, D), f(W - 0.6, c.y1 + 4.6, D), 0.2, LOG[3]); lantern(f(W - 0.6, c.y1 + 4.4, D - 0.6), 1.5, p); beam(f(W - 0.6, c.y1 + 4.4, D + 0.2), f(W - 0.6, c.y1 + 4.4, D - 0.9), 0.14, IRON);
  };
  // A cut-corner pyramid that keeps to the solid's own four slopes, split into facets. top: what lies on them.
  const heap = (c, y, col, top, rough) => { const s = sides(c), tip = V(c.x, y + c.roof, c.z); s.forEach((q, i) => { const R = 5, N = 4, at2 = (u, v) => q.a.clone().lerp(q.b, u).setY(y).lerp(tip, v), g = Array.from({ length: R + 1 }, (_, r) => Array.from({ length: N + 1 }, (_, k) => at2(k && k < N && r && r < R ? (k + pick(-0.25, 0.25)) / N : k / N, r / R).addScaledVector(q.n, r && r < R && k && k < N ? pick(-rough, 0.12) : 0))); rect(q, 0, q.w, 0, y, 0, col, 0.95); for (let r = 0; r < R; r++) for (let k = 0; k < N; k++) { const A = g[r][k], B = g[r][k + 1], D = g[r + 1][k + 1], E = g[r + 1][k]; for (const t of r === R - 1 ? [[A, B, D]] : (r + k) % 2 ? [[A, B, D], [A, D, E]] : [[A, B, E], [B, D, E]]) p.off(t, V(c.x, 0, c.z), top(r, i, k), pick(0.95, 1.05), true); } }); };
  const berg = (c) => { heap(c, c.y1, ICE, (r, i) => (r > 3 || i === 2 && r > 1 ? SNOW : r % 2 ? ICE : FROST), 0.9); for (let i = 0; i < 14; i++) { const t = i / 14 * 6.283; shard(frame(c)(Math.cos(t) * c.w * 0.62, 0, Math.sin(t) * c.d * 0.62), pick(0.7, 1.3), pick(0.4, 1.1), i % 2 ? ICE : SNOW); } };
  const mound = (c) => { // a burial mound: deep snow, a door of great stones on one side, and a carved post on the top
    heap(c, c.y1, BANK, (r, i, k) => (r === 0 && (k + i) % 4 === 3 ? BANK : SNOW), 0.1); const f = frame(c), v = c.d / 2, block3 = (u, w, y0, y1, z) => bit(c, f(u, 0, z), w, 1.5, y0, y1, STONE, 1.05, true, SNOW); for (const e of [-1, 1]) block3(e * 1.9, 1.1, 0, 3, v - 0.7); block3(0, 5.6, 3, 4, v - 0.7); p.face([f(-1.4, 0, v + 0.02), f(1.4, 0, v + 0.02), f(1.4, 3, v + 0.02), f(-1.4, 3, v + 0.02)], c.az, DARK, 0.7);
    for (let i = 0; i < 11; i++) { const t = i / 11 * 6.283; shard(f(Math.cos(t) * (c.w / 2 + 1.2), 0, Math.sin(t) * (c.d / 2 + 1.2)), pick(0.5, 0.9), pick(0.9, 1.7), STONE, 4); }
  };
  const menhir = (c) => { // a tall standing stone, rough, leaning in at the top, with snow on its head
    const f = frame(c), w = c.w / 2, d = c.d / 2, H = c.y1, ring = (y, k, l = 0) => [[-1, -0.6], [-0.5, -1], [0.6, -1], [1, -0.4], [1, 0.6], [0.4, 1], [-0.6, 1], [-1, 0.5]].map(([u, v]) => f(u * w * k + l, y, v * d * k)), R = [ring(0, 1.06), ring(H * 0.35, 1), ring(H * 0.75, 0.9, 0.1), ring(H - 0.7, 0.66, 0.25)], tip = f(0.5, H, 0); for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) p.off([R[r][i], R[r][(i + 1) % 8], R[r + 1][(i + 1) % 8], R[r + 1][i]], f(0, H / 2, 0), ROCK, 0.86 + 0.16 * ((i * 3 + r) % 4) / 3); for (let i = 0; i < 8; i++) p.off([R[3][i], R[3][(i + 1) % 8], tip], f(0, H / 2, 0), SNOW, 1, true);
    for (const s of [-1, 1]) for (let k = 0, n = H > 12 ? 4 : 3; k < n; k++) { // big runes cut down each face
      const y = H * 0.76 - k * 2.2, wide = 0.12; for (const [u0, v0, u1, v1] of rune()) { const o = (u, v, a, b) => f(u * 0.8 + a, y - 0.8 + v * 1.6 + b, s * (d + 0.05)), steep = Math.abs(u1 - u0) * 0.8 < Math.abs(v1 - v0) * 1.6, a = steep ? wide : 0, b = steep ? 0 : wide; p.off([o(u0, v0, -a, -b), o(u0, v0, a, b), o(u1, v1, a, b), o(u1, v1, -a, -b)], f(0, y, 0), RUNE || GLOW, RUNE ? 1 : 0.95, !!RUNE); }
    }
  };
  const ship = (c) => { // a longship on rollers, shields along her sides, a beast's head fore and aft
    if (SIMPLE && !(c.x > 100 && c.z > -100)) leave(c, ['fish', 'casks']);
    const f = frame(c), col = LOG[Math.floor(c.tint * 5)], N = 12, L = c.w / 2 + 1.2, rib = (i) => { const t = i / N * 2 - 1, a = Math.abs(t), half = 3.1 * (1 - a ** 2.6) + 0.12, keel = (c.iced ? -0.2 : 1) + (c.iced ? 3.8 : 2.6) * a ** 5, rail = 3.9 + 3.2 * a ** 3.2; return [[0, keel], [0.55, keel + (rail - keel) * 0.16], [0.84, keel + (rail - keel) * 0.42], [0.97, keel + (rail - keel) * 0.7], [1, rail]].map(([k, y]) => [t * L, y, half * k]); };
    for (let i = 0; i < N; i++) { const A = rib(i), B = rib(i + 1); for (const s of [-1, 1]) { const q = (r) => f(r[0], r[1], r[2] * s); for (let k = 0; k < 4; k++) { p.off([q(A[k]), q(B[k]), q(B[k + 1]), q(A[k + 1])], f(A[4][0] * 0.96, 4.4, 0), k === 3 ? OCHRE : col, k % 2 ? 0.92 : 1.1); if (k > 0) p.off([q(A[k]), q(B[k]), q(B[k + 1]), q(A[k + 1])].map((v) => v.clone().lerp(V(c.x, v.y, c.z), 0.03)), f(A[4][0] * 0.96, 4.4, 0), DARK, 1.5, false, -1); } beam(q(A[4]), q(B[4]), 0.13, TRIM); if (i > 2 && i < N - 3 || i === 2 || i === N - 3) shield(q(A[4]).lerp(q(B[4]), 0.5).setY(A[4][1] - 0.5), c.az.clone().multiplyScalar(s), 0.95, PAINT[i % 3]); } if (Math.max(A[1][1], B[1][1]) < 2.4) p.off([f(A[2][0], 3, A[2][2]), f(B[2][0], 3, B[2][2]), f(B[2][0], 3, -B[2][2]), f(A[2][0], 3, -A[2][2])], V(c.x, 0, c.z), SNOW, i % 2 ? 0.97 : 1, true); }
    for (const e of [-1, 1]) { beam(f(e * (L - 0.5), 3.2, 0), f(e * (L + 0.5), 6.8, 0), 0.55, TRIM, p, 0.32); beast(f(e * (L + 0.3), 6.6, 0), c.ax.clone().multiplyScalar(e), 1.9); }
    if (c.iced) { for (let i = 0; i < 26; i++) { const t = i / 26 * 6.283, o = f(Math.cos(t) * (L + 0.2), 0, Math.sin(t) * 3.1), r = pick(0.7, 1.7); shard(o, r, pick(0.4, 1), i % 3 ? ICE : SNOW); } for (let k = 0; k < 9; k++) icicles(f(-L + 3 + k * 2.4, 3.7, 3.25), f(-L + 4.4 + k * 2.4, 3.7, 3.25), 3); }
    else for (const u of [-7, -2.4, 2.4, 7]) { beam(f(u, 0.45, -3.6), f(u, 0.45, 3.6), 0.45, LOG[3]); for (const s of [-1, 1]) beam(f(u, 0.4, s * 3.4), f(u, 2.6, s * 2.4), 0.16, TRIM); } // rollers and props
    for (const s of [-1, 1]) { for (const u of [-L + 1, L - 1]) beam(f(0, 34.4, 0), f(u, 6.4, 0), 0.06, ROPE); for (const u of [-3, 3]) beam(f(0, 34, 0), f(u, 4, s * 2.9), 0.06, ROPE); }
  };
  const lintel = (c) => { // the beam of a gateway, with beasts at both ends, shields, and lanterns on chains
    const f = frame(c); beam(f(-c.w / 2, c.y0 + 1, 0), f(c.w / 2, c.y0 + 1, 0), 0.95, LOG[5]); beam(f(-c.w / 2 + 0.6, c.y1 + 0.12, 0), f(c.w / 2 - 0.6, c.y1 + 0.12, 0), 0.62, SNOW, p, 0.62); for (const e of [-1, 1]) { beast(f(e * (c.w / 2 - 0.3), c.y1 - 0.6, 0), c.ax.clone().multiplyScalar(e), 2.1); beam(f(e * 13.4, c.y0 - 5, 0), f(e * 8.6, c.y0 + 0.4, 0), 0.4, TRIM); for (const u of [5.5]) { beam(f(e * u, c.y0 + 0.2, 0), f(e * u, c.y0 - 1.6, 0), 0.06, IRON); { const o = f(e * u, c.y0 - 3.6, 0); basket(o, 1.3, p); for (const k of [-1, 1]) beam(o.clone().addScaledVector(c.ax, k * 0.95).setY(o.y + 1.4), f(e * u, c.y0 - 0.4, 0), 0.05, IRON); } } }
    for (const s of [-1, 1]) { const n = c.az.clone().multiplyScalar(s); for (let i = -5; i <= 5; i++) { const u = i * 2.35, o = f(u, c.y0 + 1, s * 0.98); p.off([o.clone().addScaledVector(c.ax, -0.9), o.clone().setY(o.y - 0.62), o.clone().addScaledVector(c.ax, 0.9), o.clone().setY(o.y + 0.62)], f(u, c.y0 + 1, 0), i % 2 ? OCHRE : GOLD, 1); } shield(f(0, c.y0 + 1, s * 1), n, 1.9, PAINT[1], PAINT[3], p); for (let i = 0; i < 12; i++) { const at = (k) => f(Math.cos(k / 12 * 6.283) * 1.9, c.y0 + 1 + Math.sin(k / 12 * 6.283) * 1.9, s); p.off([at(i), at(i + 1), f(0, c.y0 + 1, s)], f(0, c.y0 + 1, s * 2), LOG[2], 0.8); } } // the shields hang below the beam, so their wooden backs show
  };
  const pillar = (c) => { // one great carved trunk with painted bands and a beast on top
    if (SIMPLE && c.y1 > 14) leave(c, [['casks'], ['wood'], ['sledge'], ['fish']][Math.floor(stuff() * 4)]);
    if (SIMPLE) return simplePillar(c, { p, frame, sides, at, beam, block, beast, lantern, brazier });
    const f = frame(c), w = c.w / 2, n = Math.round(c.y1 / 4.4), h = (c.y1 - 1) / n; bit(c, V(c.x, 0, c.z), c.w + 0.9, c.w + 0.9, 0, 1, STONE, 1, false, SNOW);
    for (let i = 0; i < n; i++) { const y = 1 + i * h; block(c, i % 2 ? -0.1 : 0, y, y + h, LOG[i % 2 ? 1 : 5], 1); block(c, 0.16, y + h - 0.6, y + h, i % 2 ? TRIM : IRON, 1, true, SNOW); for (const s of sides(c, 0)) { const m = s.w / 2, q = (u, v, out = 0.03) => at(s, (m + u * w * 0.62) / s.w, y + 0.5 + v * (h - 1.6), out), strip = (a, b, k) => { const d = V(0, 0.34, 0); p.face([a, b, b.clone().add(d), a.clone().add(d)], s.n, k, 1.05); }; for (let j = 0; j < 3; j++) { strip(q(-1, j / 3), q(1, (j + 1) / 3), OCHRE); strip(q(-1, (j + 1) / 3, 0.08), q(1, j / 3, 0.08), GOLD); } } } // crossing bands, like braided snakes, one lying over the other so they don't flicker where they cross
    if (c.y1 < 30) { beast(f(0, c.y1 - 0.4, 0), c.az, 2); for (const k of [-1, 1]) { beam(f(k * w, 9, 0), f(k * (w + 1.3), 9.5, 0), 0.12, IRON); lantern(f(k * (w + 1.2), 9.5, 0), 1.7, p); } } else for (const s of sides(c)) if (Math.abs(s.n.x) < 0.5) brazier(at(s, 0.5, 0, 1.9), 1.35);
  };
  const stone = (c) => { // a runestone: an upright slab with a snake and runes cut into it and rubbed with red
    const f = frame(c), O = [[-1.5, 0], [1.6, 0], [1.7, 4.4], [1.1, 6.9], [-0.3, 7.6], [-1.4, 5.9], [-1.7, 3]], hub = f(0, 3.8, 0), d = c.d / 2; for (const s of [-1, 1]) { p.off(O.map(([x, y]) => f(x, y, s * d * (1 - y * 0.03))), hub, STONE, 1.05); const S = O.map(([x, y]) => [x * 0.74, 3.7 + (y - 3.7) * 0.76]), q = (x, y) => f(x, y, s * (d * (1 - y * 0.03) + 0.03)); for (let i = 1; i < S.length; i++) { const [a, b] = [S[i], S[(i + 1) % S.length]], k = (v) => [v[0] * 0.84, 3.7 + (v[1] - 3.7) * 0.88]; if (i < S.length) p.off([q(...a), q(...b), q(...k(b)), q(...k(a))], hub, OCHRE, 1); } const bar = (x0, y0, x1, y1) => p.off([q(x0 - 0.07, y0), q(x0 + 0.07, y0), q(x1 + 0.07, y1), q(x1 - 0.07, y1)], hub, RUNE || OCHRE, RUNE ? 1 : 1.05, !!RUNE); for (let r = 0; r < 3; r++) for (let u = 0; u < 3; u++) { const x = -0.6 + u * 0.55, y = 1.9 + r * 1.25; for (const [u0, v0, u1, v1] of rune()) bar(x + 0.05 + u0 * 0.21, y + v0 * 0.95, x + 0.05 + u1 * 0.21, y + v1 * 0.95); } }
    O.forEach((a, i) => { const b = O[(i + 1) % O.length]; if (!i) return; const K = (v, s) => f(v[0], v[1], s * d * (1 - v[1] * 0.03)); p.off([K(a, -1), K(b, -1), K(b, 1), K(a, 1)], hub, i > 1 && i < 5 ? SNOW : STONE, 0.95, i > 1 && i < 5); });
  };

  const draw = { hall, store: hall, beacon, spire, stave, ship, lintel, pillar, stone, jetty, berg, mound, menhir,
    vent: (c) => { bit(c, V(c.x, 0, c.z), c.w - 0.5, c.d - 0.6, c.y0, c.y1, DARK, 1.1); for (const u of [-1, 0, 1]) for (const v of [-1, 1]) beam(frame(c)(u * (c.w / 2 - 0.2), c.y0, v * (c.d / 2 - 0.2)), frame(c)(u * (c.w / 2 - 0.2), c.y1, v * (c.d / 2 - 0.2)), 0.12, TRIM); const f = frame(c); for (const s of [-1, 1]) { const q = [f(-c.w / 2 - 0.2, c.y1 - 0.1, s * (c.d / 2 + 0.3)), f(c.w / 2 + 0.2, c.y1 - 0.1, s * (c.d / 2 + 0.3)), f(c.w / 2 + 0.2, c.y1 + c.roof, 0), f(-c.w / 2 - 0.2, c.y1 + c.roof, 0)]; p.off(q, V(c.x, c.y0, c.z), SNOW, 1, true); p.off(q, V(c.x, c.y0, c.z), DARK, 1.2, false, -1); } },
    mast: (c) => { beam(V(c.x, 2.6, c.z), V(c.x, c.y1, c.z), 0.62, TRIM, p, 0.36); for (const y of [9, 18, 27, 34]) beam(V(c.x, y, c.z), V(c.x, y + 0.5, c.z), 0.66 - y * 0.006, IRON); beam(V(c.x, c.y1, c.z), V(c.x, c.y1 + 0.5, c.z), 0.5, GOLD, p, 0.2); const f = frame(c); for (const k of [0, 1]) p.auto((k ? (q) => q.reverse() : (q) => q)([f(0.2, c.y1 + 0.4, 0), f(3.4, c.y1 + 0.7, 0), f(2.6, c.y1 + 1.7, 0), f(0.2, c.y1 + 2.4, 0)]), GOLD, 1); beam(V(c.x, c.y1, c.z), V(c.x, c.y1 + 2.6, c.z), 0.1, IRON); }, // a gilded weather vane at the top
    yard: (c) => { const f = frame(c), n = 8, W = c.w - 1; beam(f(-c.w / 2, c.y1 - 0.45, 0), f(0, c.y1 - 0.4, 0), 0.2, TRIM, p, 0.34); beam(f(0, c.y1 - 0.4, 0), f(c.w / 2, c.y1 - 0.45, 0), 0.34, TRIM, p, 0.2); for (let i = 0; i < n; i++) { const a = -W / 2 + W * i / n, b = a + W / n, y = (u) => c.y1 - 1.25 - 0.28 * (1 - (u / W * 2) ** 2); beam(f(a, y(a), 0), f((a + b) / 2, y(a) - 0.12, 0), 0.5, i % 2 ? PAINT[3] : PAINT[0], p, 0.68); beam(f((a + b) / 2, y(a) - 0.12, 0), f(b, y(b), 0), 0.68, i % 2 ? PAINT[3] : PAINT[0], p, 0.5); beam(f(b, y(b) - 0.6, 0), f(b, c.y1 - 0.05, 0), 0.1, ROPE2); } beam(f(-c.w / 2 + 1, c.y1 - 0.08, 0), f(c.w / 2 - 1, c.y1 - 0.08, 0), 0.22, SNOW); for (const e of [-1, 1]) beam(f(e * (c.w / 2 - 0.6), c.y1 - 0.3, 0), V(c.x, 35, c.z), 0.06, ROPE); } }; // the sail, furled and tied
  for (const c of [...city.houses, ...city.extras]) draw[c.kind](c);
  brazier(V(RINGSTONES.x, 0, RINGSTONES.z), 2.4); // the fire in the ring of stones
  group.add(pineTrees(city.pines.map((c) => ({ x: c.x, z: c.z, h: c.h, turn: c.tint * 6 }))));

  // The wall: a ring of whole tree trunks, banded with iron and lashed with rope, uneven along the top. The gate
  // and the trunks beside it go in a pile of their own, piece by piece, so that stretch can burst apart one day.
  const H = WALL_HEIGHT, T = WALL_THICK / 2, N = RING.length, inward = INWARD;
  const breach = new Pile(), pieces = [], before = p.pos.length, thin = fine.pos.length; let pile = p;
  const piece = (near, draw) => { if (!near) { pile = p; return draw(); } pile = breach; const from = breach.idx.length; draw(); pieces.push([from, breach.idx.length]); pile = p; };
  // A trunk seen from the way n points: five flat sides, thinner at the top, with an axed and snowy end. It's never deeper than STAKES in layout.js.
  const trunk = (foot, n, ax, r, y0, y1, col, point = 0) => {
    const thick = Math.min(r, 2.3), R = (k, y, shrink = 1) => { const a = (k / 5 - 0.5) * Math.PI, q = r * shrink * (1.04 - 0.1 * y / H); return foot.clone().addScaledVector(ax, Math.sin(a) * q).addScaledVector(n, (Math.cos(a) - 1) * thick * 0.8).setY(y); };
    const knot = pick(8, 40), slant = pick(-0.5, 0.5), frosty = rand() < 0.14, end = (k) => y1 + (k / 5 - 0.5) * slant * 2;
    for (let k = 0; k < 5; k++) { const c = frosty ? ICE : col, tone = 0.86 + (k % 2) * 0.12 + (knot % 1) * 0.08; let y = y0; for (const t of [y0 + (y1 - y0) * 0.34, y0 + (y1 - y0) * 0.68, null]) { const a = t === null ? end(k) : t, b = t === null ? end(k + 1) : t; pile.face([R(k, y), R(k + 1, y), R(k + 1, b), R(k, a)], dir(R(k, y).add(R(k + 1, y)).multiplyScalar(0.5).sub(foot.clone().addScaledVector(n, -r).setY(y))), c, tone * (t === null ? 1.06 : 1)); y = t; } }
    if (point) { // axed to a point, with snow caught on one side
      const top = foot.clone().addScaledVector(n, -thick * 0.8).addScaledVector(ax, pick(-0.3, 0.3)).setY(y1 + point), low = foot.clone().addScaledVector(n, -thick * 1.12).setY(y1 - 1); for (let k = 0; k < 5; k++) { const A = R(k, end(k)), B = R(k + 1, end(k + 1)), g = top.y - H > 1.4 ? 0.62 : 0.45, A1 = A.clone().lerp(top, g), B1 = B.clone().lerp(top, g + 0.1); pile.auto([A, B, B1, A1], TRIM, k % 2 ? 0.86 : 0.98); pile.auto([A1, B1, top], SNOW, k % 2 ? 0.97 : 1, true); } for (const [a, b] of [[R(5, end(5)), low], [low, R(0, end(0))]]) { pile.auto([a, b, top], TRIM, 0.84); pile.auto([a.clone().setY(H - 2), b.clone().setY(H - 2), b, a], col, 0.8); } return;
    }
    const tip = foot.clone().addScaledVector(n, -r).setY(y1 + r * 0.24); for (let k = 0; k < 5; k++) pile.auto([R(k, end(k), 1.05), R(k + 1, end(k + 1), 1.05), tip], SNOW, k % 2 ? 1 : 0.96, true); const low = tip.clone().setY(H - 2.5); for (const [k] of [[0], [5]]) { const a = R(k, end(k), 1.05), b = R(k, H - 2.5, 1.05); pile.off([b, a, tip, low], tip.clone().addScaledVector(n, 3), SNOW, 0.95, true); } // closed behind, where it meets the walk
  };
  const mid0 = (a, b) => a[0].clone().add(a[1]).add(b[0]).add(b[1]).multiplyScalar(0.25);
  RING.forEach((_, i) => { // one thick post at every corner, so the two sides meet without a gap
    { const [o, r] = POST, c = joint(i, o), P = (k, y, q) => V(c.x + Math.cos(k / 9 * 6.283) * r * q, y, c.z - Math.sin(k / 9 * 6.283) * r * q); for (let k = 0; k < 9; k++) { p.auto([P(k, 0, 1.05), P(k + 1, 0, 1.05), P(k + 1, H - 0.5, 0.96), P(k, H - 0.5, 0.96)], STAKE[i % 5], k % 2 ? 0.88 : 1.02); p.auto([P(k, H - 0.5, 1.02), P(k + 1, H - 0.5, 1.02), V(c.x, H + (o < 0 ? 6 : 0.45), c.z)], o < 0 ? TRIM : SNOW, k % 2 ? 0.9 : 1, o > 0); for (const y of [13, 45.4]) p.auto([P(k, y - 0.6, 1.08), P(k + 1, y - 0.6, 1.08), P(k + 1, y + 0.6, 1.08), P(k, y + 0.6, 1.08)], IRON, 1.1); } }
  });
  for (let i = 0; i < N; i++) {
    const n = inward[i], out = n.clone().negate(), a = joint(i, T), b = joint(i + 1, T), l = a.distanceTo(b), ax = dir(b.clone().sub(a)), south = Math.abs(n.z + 1) < 0.01; let u = 0;
    const crag = CRAGS.find((c) => c[0] === i), within = (x, pad) => crag && Math.abs(x - crag[1]) < crag[2] * 0.36 - pad;
    while (u < l - 0.1) {
      const w = l - u < 7 ? l - u : pick(3.4, 5.4), mid = a.clone().addScaledVector(ax, u + w / 2), near = south && Math.abs(mid.x) < 34, over = south && Math.abs(mid.x) < 11.5; u += w;
      if (within(u - w / 2, 1)) continue;
      piece(near, () => { for (const [d, k] of [[-2.2, 1], [-T * 2 + 2.2, -1]]) { const from = over ? 33 : 0, o = mid.clone().addScaledVector(n, d), e = ax.clone().multiplyScalar(w / 2 + 0.3), q = (s, y) => o.clone().addScaledVector(e, s).setY(y); pile.off([q(-1, from), q(1, from), q(1, H - 0.05), q(-1, H - 0.05)], o.clone().addScaledVector(n, -k), DARK, 0.7); } }); // packed earth behind the trunks, so no light shows between them
      piece(near, () => trunk(mid.clone().addScaledVector(n, -T * 2), out, ax.clone().negate(), w / 2 * 1.06, over ? 33 : 0, near ? H - pick(0.2, 0.7) : H + pick(-0.6, 1.4), any(STAKE), near ? 0 : pick(3, 5.6)));
      piece(near, () => { const c = [[-w / 2, -0.4], [w / 2, -0.4], [w / 2, -T * 2 + 0.4], [-w / 2, -T * 2 + 0.4]].map(([x, z]) => mid.clone().addScaledVector(ax, x).addScaledVector(n, z).setY(H)); const top = c[0].clone().sub(c[1]).cross(c[2].clone().sub(c[1])).y < 0 ? c : c.reverse(); pile.face(top, V(0, 1, 0), SNOW, pick(0.95, 1), true); pile.face([...top].reverse(), V(0, -1, 0), DARK, 0.7); }); // the walk along the top
    }
    for (let q = bends[i].long, end = l - bends[(i + 1) % N].long; q < end - 0.1;) { // the trunks you run along
      const w = end - q < 7 ? (end - q > 5.4 ? (end - q) / 2 : end - q) : pick(3.4, 5.4), mid = a.clone().addScaledVector(ax, q + w / 2), near = south && Math.abs(mid.x) < 34, over = south && Math.abs(mid.x) < 11.5; q += w; if (within(q - w / 2, 1)) continue;
      piece(near, () => trunk(mid, n, ax, w / 2 * 1.06, over ? 33 : 0, H - pick(0.7, 1.6), any(STAKE)));
    }
    { const { points } = bends[i], back = joint(i, 0).setY(H + 0.42), up = (v, d, y) => { const f = face(v.x, v.z); return v.clone().addScaledVector(f.n, d).setY(y); }; // and round the corner
      for (let k = 1; k < points.length; k++) { const A = points[k - 1], B = points[k], m = A.clone().add(B).multiplyScalar(0.5), t = dir(B.clone().sub(A)), nn = face(m.x, m.z).n; trunk(m, nn, t, A.distanceTo(B) / 2 * 1.08, 0, H - pick(0.7, 1.3), any(STAKE));
        for (const [y, wide, c] of [[13, 0.75, IRON], [29, 0.5, TRIM], [45.4, 0.75, IRON]]) { beam(up(A, 0.25, y), up(B, 0.25, y), wide / 2, c); beam(up(A, 0.25, y + wide * 0.62), up(B, 0.25, y + wide * 0.62), wide * 0.3, SNOW); }
        timber(up(A, -0.15, H - 0.45), up(B, -0.15, H - 0.45), 0.44, STAKE[(i + 1) % 5], p, 0.44, 1.1); p.auto([up(A, 0.3, H + 0.42), up(B, 0.3, H + 0.42), back], SNOW, 1, true); p.off([up(A, 0.3, H + 0.42), up(B, 0.3, H + 0.42), up(B, 0, H - 0.5), up(A, 0, H - 0.5)], back, BANK, 0.95, true); } }
    // Thick snow all along the top: banked up against the stakes outside, and hanging over the edge toward the town in a ragged lip.
    { const A = joint(i, -T), B = joint(i + 1, -T), n1 = Math.round(l / 3.4), hang = (j) => (j && j < n1 ? 0.35 + 0.28 * Math.sin(j * 2.4 + i) : 0.3), deepIn = (j) => (j && j < n1 ? 0.5 + 0.07 * Math.sin(j * 1.7 + i) : 0.5), deepOut = (j) => (j && j < n1 ? 1.1 + 0.25 * Math.sin(j * 2.9 + i * 2) : 1.1);
      for (let j = 0; j < n1; j++) { const mid = (j + 0.5) / n1 * l; if (within(mid, 2.5)) continue; const inn = (q) => a.clone().lerp(b, q / n1).addScaledVector(n, hang(q)).setY(H), far = (q) => A.clone().lerp(B, q / n1).setY(H), [P, Q] = [j, j + 1], ends = ['low', 'top']; if (mid > 4 && within(mid - l / n1, 2.5)) ends.push('left'); if (within(mid + l / n1, 2.5)) ends.push('right');
        const back = i === SEAGATE && crag && Math.abs(mid - crag[1]) < 21; if (back) continue; // the water gate has its own
        const [e, f] = n.clone().cross(ax).y > 0 ? [P, Q] : [Q, P]; const m1 = inn(e).lerp(far(e), 0.62), m2 = inn(f).lerp(far(f), 0.62), side = ends.map((q) => (e === P ? q : q === 'left' ? 'right' : q === 'right' ? 'left' : q)); deep.sheet(inn(e), inn(f), m2, m1, UP, SNOW, 1, { rows: 18, deep: [deepIn(e), deepIn(f), deepIn(f), deepIn(e)], ends: side.filter((q) => q !== 'top'), side: BANK }); deep.sheet(m1, m2, far(f), far(e), UP, SNOW, 1, { rows: 11, deep: [deepIn(e), deepIn(f), deepOut(f), deepOut(e)], ends: side.filter((q) => q !== 'low'), side: BANK });
        { const L = a.clone().lerp(b, P / n1), R = a.clone().lerp(b, Q / n1), at2 = (v, d, y) => v.clone().addScaledVector(n, d).setY(y); timber(at2(L, -0.15, H - 0.45), at2(R, -0.15, H - 0.45), 0.44, STAKE[(i + 1) % 5], p, 0.44, 1.1); } // a squared log lies along the top of the trunks, so nothing's open once the lip has fallen
        const lip = [inn(P), inn(Q)], foot = lip.map((v, q) => v.clone().addScaledVector(n, -hang(q ? Q : P) - 0.9).setY(H - 0.9)); clump(p, lip[0].clone().setY(H), lip[1].clone().setY(H), 0.35, () => p.off([lip[0], lip[1], foot[1], foot[0]], mid0(lip, foot).addScaledVector(n, -1).setY(H + 1), BANK, 0.86, true)); edge(lip[0].clone().setY(H + 0.4), lip[1].clone().setY(H + 0.4), 0.4);
      } }
    for (const [y, wide, c] of [[13, 0.75, IRON], [29, 0.5, TRIM], [45.4, 0.75, IRON]]) for (let q = bends[i].long, stop = l - bends[(i + 1) % N].long; q < stop; q += 8) { const e = Math.min(stop, q + 8), A = a.clone().addScaledVector(ax, q).addScaledVector(n, 0.25).setY(y), B = a.clone().addScaledVector(ax, e).addScaledVector(n, 0.25).setY(y), x = (A.x + B.x) / 2, near = south && Math.abs(x) < 34; if ((south && Math.abs(x) < 15 && y < 33) || within((q + e) / 2, -4)) continue; piece(near, () => { beam(A, B, wide / 2, c, pile); beam(A.clone().setY(y + wide * 0.62), B.clone().setY(y + wide * 0.62), wide * 0.3, SNOW, pile); if (c === IRON) for (let k = 1; k < 4; k++) { const o = A.clone().lerp(B, k / 4).addScaledVector(n, 0.42); beam(o.clone().setY(y - 0.16), o.clone().setY(y + 0.16), 0.17, ROCK, pile); } else { const o = A.clone().lerp(B, 0.5).addScaledVector(n, 0.05); for (const d of [-0.5, 0, 0.5]) beam(o.clone().addScaledVector(ax, d).setY(y - 1), o.clone().addScaledVector(ax, d).setY(y + 1), 0.34, ROPE2, pile); } }); }
    if (!within(l / 2, -9)) { // a watch platform hung on the inside, just under the top, with its own lantern
      const m = a.clone().lerp(b, south ? 0.16 : 0.5), P = (x, y, z) => m.clone().addScaledVector(ax, x).addScaledVector(n, z).setY(y); beam(P(-5, H - 6, 0.6), P(5, H - 6, 0.6), 0.45, TRIM); for (const x of [-4, 0, 4]) { beam(P(x, H - 6.2, 0), P(x, H - 6.2, 2.6), 0.28, TRIM); beam(P(x, H - 9.4, 0), P(x, H - 6.3, 2.4), 0.24, LOG[2]); beam(P(x, H - 6, 2.4), P(x, H - 2.4, 2.4), 0.2, TRIM); } for (let k = 0; k < 4; k++) beam(P(-5, H - 5.8, 0.4 + k * 0.62), P(5, H - 5.8, 0.4 + k * 0.62), 0.3, LOG[k % 3]); beam(P(-4.8, H - 4, 2.4), P(4.8, H - 4, 2.4), 0.16, TRIM); beam(P(-5.4, H - 2.2, 2.6), P(5.4, H - 2.2, 2.6), 0.35, SNOW); beam(P(0, H - 3.4, 2.75), P(0, H - 2.7, 2.75), 0.34, LIT);
    }
  }
  // The harbor's water gate: two log towers with fires on top, and between them a great grating, frozen solid, with the sea's ice heaped against it.
  let rubble; const torches = [], seaGate = (side, u) => {
    const n = inward[side], a = joint(side, 0), ax = dir(joint(side + 1, 0).sub(a)), o = a.clone().addScaledVector(ax, u), P = (x, y, d) => o.clone().addScaledVector(ax, x).addScaledVector(n, d).setY(y), c = { ax, az: n }, box = (x, w, d, deep, y0, y1, col, k = 1, top = col, under = true) => bit(c, P(x, 0, d), w, deep, y0, y1, col, k, under, top), F = T;
    const cover = (x0, x1, d0, d1, y) => { const q = [P(x0, y, d1), P(x1, y, d1), P(x1, y, d0), P(x0, y, d0)], turn = q[1].clone().sub(q[0]).cross(q[3].clone().sub(q[0])).y > 0 ? q : [q[1], q[0], q[3], q[2]]; deep.sheet(...turn, UP, SNOW, 1, { deep: 0.7, side: BANK, ends: ['low', 'right', 'top', 'left'] }); edge(q[0].clone().setY(y + 0.35), q[1].clone().setY(y + 0.35), 0.35); };
    for (const e of [-1, 1]) {
      const X = e * 15.6; box(X, 8.6, 0.5, T * 2 + 0.4, 0, H + 7, DARK, 0.8);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) beam(P(X - 3.7 + i * 1.85, 0, s * T + 0.5 - s * 0.5), P(X - 3.7 + i * 1.85, H + 7.2 + (i % 2) * 0.2, s * T + 0.5 - s * 0.5), 0.94, STAKE[(i + side + e) % 5]);
      for (const y of [8, 24, 41, H + 4]) { box(X, 9.5, 0.5, T * 2 + 1.5, y, y + 1.2, IRON, 1.1); box(X, 9.6, 0.5, T * 2 + 1.6, y + 1.2, y + 1.45, SNOW, 1, SNOW, false); }
      box(X, 9.6, 0.5, T * 2 + 1.4, H + 7, H + 9, TRIM, 1); cover(X - 4.8, X + 4.8, -T - 0.2, T + 1.2, H + 9); basket(P(X, H + 9.4, 1), 2.4, p); for (const x of [-3, 0, 3]) icicles(P(X + x - 1.4, H + 7, F + 1.7), P(X + x + 1.4, H + 7, F + 1.7), 3, 1.8);
      shield(P(X, 33, F + 1.6), n, 2.7, PAINT[e > 0 ? 0 : 1], PAINT[3]); beast(P(e * 10.2, 41.6, F + 0.8), n, 2.6);
    }
    box(0, 23, 0, T * 2 + 0.6, 40, 42.6, LOG[1]); box(0, 23, 0, T * 2 + 0.8, 42.6, 43.1, SNOW, 1, SNOW, false); for (let i = 0; i < 12; i++) for (const s of [-1, 1]) beam(P(-10.2 + i * 1.86, 43, s * (T - 0.9)), P(-10.2 + i * 1.86, H + (s > 0 ? 1.2 : i % 2 ? 2.6 : 3.2), s * (T - 0.9)), 0.94, STAKE[(i * 3 + 1) % 5]); box(0, 22.5, 0, T * 2 - 2, 43, H + 1.6, DARK, 0.8, SNOW, false); cover(-11, 11, -T - 0.3, T, H + 1.6); // the walk over the gate
    // The grating: panes of ice, darker low down, with the timbers standing out of them.
    const nx = 8, ny = 10, K = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => P(-11 + i * 22 / nx + (i % nx ? pick(-0.7, 0.7) : 0), j * 4 + (j % ny ? pick(-1, 1) : 0), F - 1.5 + pick(0, 0.9) + 1.6 * Math.max(0, 1 - j / 3)))), core = P(0, 20, -20), back = P(0, 20, 20);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = [K[j][i], K[j][i + 1], K[j + 1][i + 1], K[j + 1][i]], tone = j < 2 ? FROST : (i * 3 + j * 5) % 7 < 2 ? RIME : (i + j * 2) % 5 < 2 ? DEEPICE : ICE; for (const t of (i + j) % 2 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]]) p.off(t.map((k) => q[k]), core, tone, pick(0.92, 1.08), true); }
    p.off([P(-11, 0, -T + 1), P(11, 0, -T + 1), P(11, 40, -T + 1), P(-11, 40, -T + 1)], back, ICE, 1, true);
    for (const x of [-7.4, -3.7, 0, 3.7, 7.4]) { beam(P(x, 1.5, F - 0.4), P(x, 40, F - 0.4), 0.52, LOG[Math.abs(Math.round(x)) % 2 ? 3 : 1]); beam(P(x, 1, -T + 0.8), P(x, 40, -T + 0.8), 0.5, LOG[3]); } for (const y of [7, 15, 23, 31]) { beam(P(-11, y, F), P(11, y, F), 0.5, TRIM); beam(P(-11, y + 0.56, F), P(11, y + 0.56, F), 0.2, SNOW); beam(P(-11, y, -T + 0.4), P(11, y, -T + 0.4), 0.45, TRIM); for (const x of [-7.4, -3.7, 0, 3.7, 7.4]) beam(P(x, y, F + 0.45), P(x, y, F + 0.75), 0.3, IRON); for (let i = 0; i < 5; i++) if (rand() < 0.7) icicles(P(-9 + i * 4, y - 0.5, F + 0.1), P(-6.5 + i * 4, y - 0.5, F + 0.1), 3, 2.2); }
    for (const x of [-9.2, 9.2]) for (let y = 40; y > 9; y -= 1.7) beam(P(x, y, F + 0.5), P(x + (Math.round(y) % 2 ? 0.25 : -0.25), y - 1.3, F + 0.5), 0.2, IRON); // the chains it was raised with
    rubble = () => { for (let i = 0; i < 26; i++) { const x = pick(-13, 13), k = 1 - Math.abs(x) / 16; shard(P(x, 0, F + pick(0.2, 1.2)), pick(0.5, 1.2), pick(0.4, 0.7) * k + 0.4, i % 3 ? ICE : SNOW); } };
    { const q = [P(-15, 0.05, -T), P(15, 0.05, -T), P(60, 0.05, -90), P(120, 0.05, -330), P(-120, 0.05, -330), P(-60, 0.05, -90)]; p.off(q, P(0, -99, -60), FROST, 1, true); for (let i = 0; i < 40; i++) { const d = pick(12, 200), x = pick(-0.55, 0.55) * d; shard(P(x, 0, -T - d), pick(1.5, 6), pick(1, 7), i % 2 ? ICE : SNOW); } } // the frozen sea outside
  };
  // Rock and ice that the wall was built up against: steep toward the town, sloping away outside.
  seaGate(...CRAGS.find(([side]) => side === SEAGATE));
  for (const { u, n, ax, a, rows } of crags()) {
    const M = rows.length - 1, hub = a.clone().addScaledVector(ax, u).addScaledVector(n, -T).setY(8);
    for (let i = 0; i < M; i++) { const frozen = i % 4 === 2; for (let j = 0; j < 6; j++) { const A = rows[i][j], B = rows[i + 1][j], D = rows[i + 1][j + 1], E = rows[i][j + 1]; for (const q of (i + j) % 2 ? [[A, B, D], [A, D, E]] : [[A, B, E], [B, D, E]]) { const m = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize(), snowy = Math.abs(m.y) > (j > 3 ? 0.4 : 0.5); p.off(q, hub.clone().setY(q[0].y * 0.7), snowy ? SNOW : frozen && j < 4 ? ICE : j % 2 ? ROCK : STONE, snowy ? 1 : pick(0.86, 1.08), snowy); } } icicles(rows[i][2], rows[i + 1][2], 2, 2.4); }
  }
  { // The gate: two leaves of squared logs on a huge frame, crossed with braces and iron, under a snowy hood.
    const z = 210 - T, G = (x, y, d) => V(x, y, z - d), log = (a, b, r, c) => piece(true, () => beam(a, b, r, c, pile)), leaf = (x) => 29.5 + 2.5 * (1 - Math.abs(x) / 10);
    for (let k = 0; k < 14; k++) { const x = -9.4 + k * 1.446, y = leaf(x) - (k % 2) * 0.5; log(G(x, 0, 0.7), G(x, y, 0.7), 0.71, k % 3 === 1 ? LOG[4] : LOG[k % 2]); }
    for (const e of [-1, 1]) {
      for (const y of [3.4, 14.6, 25.6]) { log(G(e * 0.35, y, 1.75), G(e * 10, y, 1.75), 0.55, TRIM); log(G(e * 0.5, y + 0.62, 1.75), G(e * 9.9, y + 0.62, 1.75), 0.2, SNOW); for (const x of [2, 5, 8]) log(G(e * x, y - 0.22, 2.35), G(e * x, y + 0.22, 2.35), 0.24, IRON); }
      log(G(e * 0.8, 4.2, 1.6), G(e * 9.4, 13.8, 1.6), 0.42, LOG[2]); log(G(e * 9.4, 15.6, 1.6), G(e * 0.8, 24.8, 1.6), 0.42, LOG[2]);
      log(G(e * 11.9, 0, 1.8), G(e * 11.9, 39, 1.8), 1.7, LOG[3]); log(G(e * 11.9, 39, 1.8), G(e * 11.9, 39.8, 1.8), 1.95, SNOW); for (const y of [6, 18, 30]) log(G(e * 11.9, y - 0.5, 1.8), G(e * 11.9, y + 0.5, 1.8), 1.86, IRON);
      piece(true, () => basket(V(e * 12, H + 1.6, z + 1.2), 1.7, pile)); torches.push(V(e * 13.4, 0, z - 8));
      log(G(e * 14.6, 33.6, 3.4), G(-e * 2.4, 47.5, 3.4), 0.75, TRIM); // gable boards that cross at the top
      piece(true, () => { const q = [G(e * 15, 33.9, 1), G(e * 15, 33.9, 5), G(0, 45.8, 5), G(0, 45.8, 1)]; pile.auto(e > 0 ? q : q.reverse(), SNOW, 1, true); const o = q.map((v) => v.clone().add(V(0, -0.9, 0))).reverse(); pile.auto(o, DARK, 1); pile.auto([q[1], q[2], o[1], o[2]].map((v, k, l) => l[[0, 1, 2, 3][k]]), BANK, 0.95, true); });
    }
    log(G(-13.6, 34.2, 2), G(13.6, 34.2, 2), 1.25, LOG[1]); log(G(-6, 38.4, 2), G(6, 38.4, 2), 0.7, TRIM); log(G(0, 34, 2), G(0, 45, 2), 0.7, TRIM); log(G(-8.2, 9.2, 2.7), G(8.2, 9.2, 2.7), 0.75, LOG[0]); for (const x of [-6, 6]) { log(G(x, 8.1, 2.3), G(x, 10.3, 2.3), 0.5, IRON); }
    piece(true, () => shield(G(0, 38.6, 2.9), V(0, 0, -1), 3, PAINT[0], PAINT[3], pile));
    for (let k = 0; k < 13; k++) { const x = -12 + k * 2, len = pick(1, 3.4); piece(true, () => { for (let m = 0; m < 3; m++) { const A = m * 2.094, B = A + 2.094; pile.auto([G(x + Math.cos(A) * 0.3, 33, 3.1 + Math.sin(A) * 0.3), G(x + Math.cos(B) * 0.3, 33, 3.1 + Math.sin(B) * 0.3), G(x, 33 - len, 3.1)].reverse(), ICE, 1.1, true); } }); }
    for (let k = 0; k < 10; k++) log(V(-10.4 + k * 2.31, 0, 213.4), V(-10.4 + k * 2.31, 33.4, 213.4), 1.16, LOG[k % 3 ? 1 : 3]); // its outer face
    piece(true, () => pile.face([G(-10.4, 0, -0.1), G(10.4, 0, -0.1), G(10.4, 34, -0.1), G(-10.4, 34, -0.1)].reverse(), V(0, 0, -1), DARK, 0.5));
  }
  // Everything drawn on the wall's face is pressed flat against it like a carving, so you can run over it.
  for (const [o, from] of [[p.pos, before], [fine.pos, thin], [breach.pos, 0]]) for (let i = from; i < o.length; i += 3) { if (o[i + 1] > H + 0.3) continue; const { d, n } = face(o[i], o[i + 2]); if (d <= 0) continue; const k = d - Math.min(RELIEF, d * RELIEF / 5); o[i] -= n.x * k; o[i + 2] -= n.z * k; }
  rubble(); for (const at of torches) brazier(at, 2.4);
  // Snow on the ground, the same everywhere, streets too.
  const field = new THREE.Shape(RING.flatMap((q, i) => (i === 9 ? [q, ...SHORE] : [q])).map(([x, z]) => new THREE.Vector2(x, -z))); // the snow stops at the shore
  for (const c of [...city.houses, ...city.pines, ...city.extras.filter((c) => (c.kind === 'pillar' || c.kind === 'stone' || c.kind === 'menhir') && offIce(c.x, c.z) > 1)]) for (const q of c.kind === 'pine' ? [null] : sides(c, 0.1)) { // drifts against every wall and trunk
    const n = q ? Math.round(q.w / 5) : 1; for (let i = 0; i < n; i++) { if (q && rand() < 0.35) continue; const o = q ? at(q, (i + rand()) / n, 0, 0.2) : V(c.x, 0, c.z), r = q ? pick(1.2, 2.6) : pick(1.6, 2.6), h = pick(0.4, 1.1), m = 6, turn = rand() * 6, tip = o.clone().setY(h), P = (j) => V(o.x + Math.cos(turn - j / m * 6.283) * r, 0, o.z + Math.sin(turn - j / m * 6.283) * r); if (h > DEEP + 0.05) under(p, () => { for (let k = 0; k < m; k++) { piles.push(Object.assign([P(k), P(k + 1), tip], { from: p.pos.length / 3 })); p.auto([P(k), P(k + 1), tip], BANK, 1, true); } }); } // what's lower than the snow all round never shows
  }
  const made = new Map([[p, p.mesh()], [fine, fine.mesh(false)], [breach, breach.mesh()]]), front = made.get(breach); group.add(made.get(p), made.get(fine), flames(fires)); group.userData.loose = loose.map(({ pile, ...o }) => ({ ...o, mesh: made.get(pile) })); // see LooseSnow
  front.userData.pieces = pieces; front.name = 'gate'; group.add(front); // pieces: where each beam's triangles start and end

  // The bay: big plates of clear dark ice with pale cracks between them, snow blown across, and a bank all along the shore.
  const bay = [...SHORE, RING[10], RING[9]], ice = new Pile(), inBay = (x, z) => offIce(x, z) < 0 || (x > 145 && z > 72 && z < 162), sheet = new THREE.ShapeGeometry(new THREE.Shape(bay.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).toNonIndexed().attributes.position;
  for (let i = 0; i < sheet.count; i += 3) ice.face([0, 1, 2].map((k) => V(sheet.getX(i + k), 0.012, sheet.getZ(i + k))), UP, RIME, 1, true);
  const kinds = [], mark = (kind) => { const from = kinds.length / 2; while (kinds.length < ice.pos.length / 3 * 2) { const i = kinds.length / 2, y = ice.pos[i * 3 + 1]; kinds.push(kind, kind === 2 ? [1, 1, -1, -1][(i - from) % 4] : kind ? 0 : y < 0.045 && y > 0.035 ? 0 : 1); } }; mark(1); // what each corner belongs to, for lake.js
  const G = 13, node = new Map(), knot = (i, j) => { const k = i + ',' + j; if (!node.has(k)) node.set(k, [50 + (i + (j % 2) * 0.5 + pick(-0.3, 0.3)) * G, 40 + (j + pick(-0.3, 0.3)) * G]); return node.get(k); };
  for (let i = 0; i < 11; i++) for (let j = 0; j < 11; j++) for (const t of j % 2 ? [[[i, j], [i + 1, j + 1], [i, j + 1]], [[i, j], [i + 1, j], [i + 1, j + 1]]] : [[[i, j], [i + 1, j], [i, j + 1]], [[i + 1, j], [i + 1, j + 1], [i, j + 1]]]) {
    const q = t.map((k) => knot(...k)); if (!q.every(([a, b]) => inBay(a, b))) continue; const [x, z] = q[0], deepness = 0.5 + 0.5 * Math.sin(x * 0.045 + 1) * Math.cos(z * 0.06); // big soft patches of darker and paler ice
    ice.auto(q.map(([a, b]) => V(a, 0.02, b)).reverse(), FROST.clone().lerp(DEEPICE, deepness), pick(0.975, 1.02), true);
  }
  mark(1);
  const crack = (x, z, turn, long, wide, depth = 0) => { // a jagged line, thinner toward its end, throwing off smaller ones
    let left = null; for (let gone = 0; gone < long;) {
      const w = wide * (1 - gone / long) ** 0.7, side = V(-Math.sin(turn), 0, Math.cos(turn)), step = pick(2.5, 7), a = left || [V(x, 0.03, z).addScaledVector(side, w), V(x, 0.03, z).addScaledVector(side, -w)]; turn += pick(-0.75, 0.75); x += Math.cos(turn) * step; z += Math.sin(turn) * step; gone += step; if (!inBay(x, z)) return;
      const w2 = wide * Math.max(0, 1 - gone / long) ** 0.7 * pick(0.6, 1.3), s2 = V(-Math.sin(turn), 0, Math.cos(turn)), b = [V(x, 0.03, z).addScaledVector(s2, w2), V(x, 0.03, z).addScaledVector(s2, -w2)]; ice.off([a[0], b[0], b[1], a[1]], V(x, -9, z), RIME, 1, true); left = b; if (depth < 2 && rand() < 0.3) crack(x, z, turn + (rand() < 0.5 ? 1 : -1) * pick(0.6, 1.2), long * pick(0.25, 0.5), w * 0.6, depth + 1);
    }
  };
  for (const [x, z, a, l, w] of [[163, 118, 3.0, 110, 0.8], [96, 56, 1.2, 80, 0.45], [70, 128, -0.3, 60, 0.35], [128, 160, -1.9, 55, 0.5], [112, 104, 0.4, 40, 0.3]]) crack(x, z, a, l, w);
  mark(2);
  for (const [x, z, r, long] of [[92, 66, 6, 2], [120, 84, 8.5, 1.7], [75, 94, 4, 1.5], [104, 122, 6, 2.4], [128, 112, 3.6, 1.6], [92, 134, 5, 1.8], [118, 142, 4.5, 2.2], [140, 78, 4, 1.4], [150, 128, 5.5, 1.6], [114, 66, 2.6, 2], [86, 114, 2.4, 1.8]]) { // snow blown across it, all one way
    const n = 13, ring = Array.from({ length: n }, (_, i) => { const t = -i / n * 6.283, k = r * pick(0.62, 1.12), u = Math.cos(t) * k * long, v = Math.sin(t) * k * 0.62; return V(x + u * 0.86 - v * 0.5, 0.04, z + u * 0.5 + v * 0.86); }), hub = V(x, 0.05, z); for (let i = 0; i < n; i++) if (inBay(ring[i].x, ring[i].z) && inBay(ring[(i + 1) % n].x, ring[(i + 1) % n].z)) ice.off([ring[i], ring[(i + 1) % n], hub], V(x, -9, z), BANK, i % 3 ? 1 : 0.98, true);
  }
  for (let i = 1; i < SHORE.length; i++) { const [a, b] = [SHORE[i - 1], SHORE[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 2.2), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l; for (let k = 0; k < n; k++) { const e = (j, o, y) => V(a[0] + dx * l * j / n - dz * o * -1, y, a[1] + dz * l * j / n + dx * o * -1), w = (j) => 1.2 + 0.7 * Math.sin((i * 7 + j) * 1.7); under(ice, () => ice.off([e(k, -0.5, 0.47), e(k + 1, -0.5, 0.47), e(k + 1, w(k + 1), 0.015), e(k, w(k), 0.015)], V(a[0], -9, a[1]), BANK, 1 - 0.04 * (k % 2), true)); if (rand() < 0.3) shard(e(k + 0.5, 0.6, 0), pick(0.5, 1.3), pick(0.4, 1.2), rand() < 0.5 ? ROCK : ICE, 5); } }
  { // the bank itself: flat where it lies over the snow's edge, then down to the ice, in one piece round every corner
    const way = SHORE.slice(1).map(([x, z], i) => { const a = SHORE[i], l = Math.hypot(x - a[0], z - a[1]); return { a, l, dx: (x - a[0]) / l, dz: (z - a[1]) / l }; }), line = way.flatMap((s, i) => { const n = Math.round(s.l / 2.2), was = i ? way[i - 1] : s; return Array.from({ length: n }, (_, k) => (k ? { ...s, k: k / n } : { ...s, k: 0, dx: s.dx + was.dx, dz: s.dz + was.dz })); }), end = way.at(-1); line.push({ ...end, k: 1 });
    const rows = line.map(({ a, l, dx, dz, k }, i) => { const s = way.find((w) => w.a === a), d = Math.hypot(dx, dz), wave = Math.sin(i * 1.7), out = [[-0.7, DEEP + 0.004], [0.4 + 0.15 * wave, DEEP + 0.01], [1.5 + 0.6 * Math.sin(i * 2.3 + 1), 0.015]]; return out.map(([o, y]) => V(a[0] + s.dx * l * k + dz / d * o, y, a[1] + s.dz * l * k - dx / d * o)); });
    for (let i = 1; i < rows.length; i++) for (let j = 0; j < 2; j++) { const [p0, p1, q0, q1] = [rows[i - 1][j], rows[i][j], rows[i - 1][j + 1], rows[i][j + 1]]; piles.push([p0, q0, q1], [p0, q1, p1]); }
  }
  mark(0); const harbor = ice.mesh(false); made.set(ice, harbor); if (LAKE && NEW !== null) { harbor.geometry.setAttribute('lake', new THREE.Float32BufferAttribute(kinds, 2)); harbor.material = lake(); } group.add(harbor);

  // Past the wall: a snowfield, pine woods and peaks.
  const land = new THREE.Shape(Array.from({ length: 40 }, (_, i) => new THREE.Vector2(Math.cos(i / 40 * 6.283) * 1000, Math.sin(i / 40 * 6.283) * 1000))); land.holes.push(new THREE.Path(RING.map((_, i) => { const v = joint(i, -T); return new THREE.Vector2(v.x, -v.z); })));
  const far = new THREE.Mesh(new THREE.ShapeGeometry(land).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xe9eff9 })); far.position.y = -0.05; group.add(far);
  const woods = []; for (let i = 0; i < 420; i++) { const a = rand() * 6.283, d = 235 + rand() ** 1.6 * 260; if (Math.abs(Math.atan2(Math.sin(a - 0.6), Math.cos(a - 0.6))) < 0.42) continue; woods.push({ x: Math.cos(a) * d, y: -0.4, z: Math.sin(a) * d, h: pick(24, 46), turn: rand() * 6 }); } const wild = pineTrees(woods, false); wild.name = 'woods'; group.add(wild);
  const peaks = new Pile(); for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283 + rand() * 0.1, d = pick(520, 760), x = Math.cos(a) * d, z = Math.sin(a) * d, r = pick(80, 150), h = pick(70, 190) + H * 0.6, m = 7, turn = rand() * 6, tip = V(x + pick(-15, 15), h + 20, z + pick(-15, 15)), P = Array.from({ length: m }, (_, k) => V(x + Math.cos(turn - k / m * 6.283) * r * pick(0.8, 1.1), -4, z + Math.sin(turn - k / m * 6.283) * r * pick(0.8, 1.1))); for (let k = 0; k < m; k++) { const A = P[k], B = P[(k + 1) % m], s = pick(0.35, 0.6), t = pick(0.35, 0.6), A1 = A.clone().lerp(tip, s), B1 = B.clone().lerp(tip, t); peaks.auto([A, B, B1, A1], C(0x8fa3c8), k % 2 ? 1 : 1.08, true); peaks.auto([A1, B1, tip], SNOW, k % 2 ? 0.96 : 1.02, true); } }
  const ridge = peaks.mesh(false); ridge.receiveShadow = false; ridge.frustumCulled = false; group.add(ridge);
  group.userData.snow = { field: new THREE.ShapeGeometry(field).rotateX(-Math.PI / 2), bare: new THREE.ShapeGeometry(new THREE.Shape(SHORE.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2), roofs: deep.geometry(), piles }; group.userData.held = made.get(p); group.userData.stand = stand.map(({ pile, from, to }) => ({ mesh: made.get(pile), from, to })); // drawn by snow.js
  return group;
}
