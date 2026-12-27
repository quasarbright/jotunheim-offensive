// What Ymir looks like: the first ice giant, pale and gaunt, under slabs of ice so old it has gone black.
// His armor comes off a plate at a time, and each plate has a white crack or two, like all armor that can be broken. One charged cut turns them into a whole web, and the next one breaks it.
import { THREE, V, clamp01, lerp, rng, dir } from '../math.js';
import { Skin, Body } from './body.js';
import { ice, poly, white, FLASH, beatNow, BEAT, spotColor, Halos } from './look.js';
import { walk } from './cracks.js';
import { kingHelm } from './ymirhelm.js';
import { TRIAL } from './finish.js';
import { SIDES, PLATES, YMIR } from './ymirpose.js';

// Everything about the glowing cracks, in one place, because they aren't settled. width: half the main crack, in
// meters. fine: how wide the hairlines are beside it. dim: how bright a crack is while something covers it.
export const CRACKS = { on: true, color: 0xf2f8ff, width: 0.36, fine: 0.72, hairlines: true, bright: 1.25, dim: 0.34, chest: 0.5, pulse: 0.16 };

const WEBS = {
  armR: { few: [[0.34, [0.5, 0.42], [0.55, 0.28], [0.47, 0.14], [0.52, 0]], [0.3, [0.5, 0.42], [0.44, 0.58], [0.53, 0.74], [0.47, 1]], [0.16, [0.44, 0.58], [0.35, 0.64], [0.33, 0.78]]],
    more: [[0.2, [0.5, 0.42], [0.6, 0.48], [0.66, 0.4], [0.76, 0.46]], [0.19, [0.5, 0.42], [0.4, 0.36], [0.34, 0.44], [0.24, 0.38]], [0.16, [0.55, 0.28], [0.65, 0.22], [0.68, 0.08]], [0.16, [0.47, 0.14], [0.38, 0.18], [0.33, 0.06]], [0.16, [0.53, 0.74], [0.62, 0.7], [0.66, 0.84], [0.73, 0.86]], [0.13, [0.6, 0.48], [0.61, 0.6], [0.69, 0.64]], [0.12, [0.4, 0.36], [0.39, 0.24]], [0.12, [0.35, 0.64], [0.26, 0.58]], [0.12, [0.5, 0.87], [0.41, 0.9], [0.38, 1]], [0.1, [0.66, 0.4], [0.68, 0.3]], [0.1, [0.34, 0.44], [0.3, 0.54]]] },
  armL: { few: [[0.34, [0.52, 0.56], [0.45, 0.4], [0.53, 0.24], [0.46, 0]], [0.3, [0.52, 0.56], [0.57, 0.72], [0.49, 0.86], [0.54, 1]], [0.16, [0.45, 0.4], [0.35, 0.34], [0.31, 0.2]]],
    more: [[0.2, [0.52, 0.56], [0.42, 0.62], [0.35, 0.54], [0.25, 0.6]], [0.19, [0.52, 0.56], [0.62, 0.5], [0.7, 0.57], [0.78, 0.5]], [0.16, [0.53, 0.24], [0.63, 0.28], [0.7, 0.18]], [0.16, [0.57, 0.72], [0.67, 0.76], [0.68, 0.92]], [0.15, [0.49, 0.86], [0.39, 0.82], [0.34, 0.92]], [0.13, [0.42, 0.62], [0.41, 0.74]], [0.12, [0.62, 0.5], [0.61, 0.38], [0.68, 0.32]], [0.12, [0.49, 0.1], [0.58, 0.08]], [0.12, [0.35, 0.34], [0.27, 0.4]], [0.1, [0.67, 0.76], [0.74, 0.7]]] },
  legR: { few: [[0.36, [0.48, 0.38], [0.56, 0.24], [0.49, 0.12], [0.54, 0]], [0.32, [0.48, 0.38], [0.53, 0.54], [0.44, 0.7], [0.5, 1]], [0.17, [0.56, 0.24], [0.66, 0.2], [0.7, 0.08]]],
    more: [[0.21, [0.48, 0.38], [0.38, 0.32], [0.31, 0.4], [0.22, 0.34]], [0.2, [0.53, 0.54], [0.63, 0.5], [0.69, 0.6], [0.78, 0.56]], [0.17, [0.44, 0.7], [0.35, 0.66], [0.31, 0.8], [0.23, 0.8]], [0.16, [0.48, 0.38], [0.58, 0.38], [0.66, 0.32]], [0.15, [0.38, 0.32], [0.39, 0.18], [0.33, 0.08]], [0.14, [0.46, 0.8], [0.56, 0.78], [0.6, 0.92]], [0.13, [0.63, 0.5], [0.65, 0.68]], [0.11, [0.31, 0.4], [0.33, 0.54]], [0.1, [0.35, 0.66], [0.38, 0.56]]] },
  legL: { few: [[0.36, [0.53, 0.46], [0.46, 0.3], [0.52, 0.16], [0.45, 0]], [0.32, [0.53, 0.46], [0.47, 0.6], [0.55, 0.78], [0.5, 1]], [0.17, [0.47, 0.6], [0.37, 0.64], [0.34, 0.76]]],
    more: [[0.21, [0.53, 0.46], [0.63, 0.42], [0.7, 0.5], [0.79, 0.44]], [0.2, [0.53, 0.46], [0.42, 0.46], [0.35, 0.38], [0.25, 0.42]], [0.17, [0.52, 0.16], [0.62, 0.2], [0.67, 0.08]], [0.16, [0.55, 0.78], [0.65, 0.74], [0.7, 0.88]], [0.15, [0.46, 0.3], [0.37, 0.24], [0.35, 0.1]], [0.14, [0.63, 0.42], [0.62, 0.3], [0.69, 0.26]], [0.13, [0.53, 0.88], [0.43, 0.9], [0.4, 1]], [0.11, [0.65, 0.74], [0.64, 0.62]], [0.1, [0.42, 0.46], [0.4, 0.55]]] },
};
const col = (h) => new THREE.Color(h), PALE = [0x9fc3d6, 0xbdd8e4, 0xd9e9ef].map(col), OLD = [0x0b0e18, 0x141a2a, 0x202a40, 0x2f3c58].map(col), SNOW = col(0xf1f6fb), HOLE = col(0x0a1220), LIGHT = col(0x7ff3ff);
const K = 1.097; // the sculpture's own units, in meters
const FINGERS = SIDES.flatMap(([s]) => [0, 1, 2, 3, 4].flatMap((i) => [`digit${s}${i}a`, `digit${s}${i}b`])), HUNG = ['jaw', 'beardA', 'beardB'];
const BONES = [
  ['pelvis', 'pelvis', 'waist'], ['chest', 'waist', 'chest'], ['neck', 'chest', 'neck'], ['head', 'neck', 'headTop'],
  ...['L', 'R'].flatMap((s) => [['upperArm' + s, 'shoulder' + s, 'elbow' + s], ['foreArm' + s, 'elbow' + s, 'wrist' + s], ['hand' + s, 'wrist' + s, 'fingers' + s], ['thigh' + s, 'hip' + s, 'knee' + s], ['shin' + s, 'knee' + s, 'ankle' + s], ['foot' + s, 'heel' + s, 'toe' + s]]),
  ...[...FINGERS, ...HUNG].map((n) => [n, n, n + 'End']), // posed here, not by the rules
];
const at = (a, b, t) => a.clone().addScaledVector(b.clone().sub(a), t);

let model = null;
function build() {
  const rand = rng(9), names = BONES.map((b) => b[0]), pale = new Skin(names), pick = (L) => L[Math.floor(rand() * L.length)];
  const plates = Object.fromEntries([...PLATES, 'chest'].map((n) => [n, { ice: new Skin(names), light: new Skin(names), faint: new Skin(names), chunks: [] }]));
  let plate = null; // the plate being built
  const chunk = (bone, make) => { const from = plate.ice.pos.length / 3; make(); plate.chunks.push({ bone, from, to: plate.ice.pos.length / 3 }); };

  // cuts: [point, side, depth, weights?]. Returns the rings, so cracks can follow the surface.
  const slab = (sk, cuts, w, { n = 7, rough = 0.16, turn = rand(), pal, face = V(0, 0, -1), color } = {}) => {
    const along = dir(cuts[cuts.length - 1][0].clone().sub(cuts[0][0])), f = dir(face.clone().addScaledVector(along, -face.dot(along) + 1e-4)), s = along.clone().cross(f), reach = Array.from({ length: n }, () => 1 - rough * rand());
    const rings = cuts.map(([p, a, b, cw], i) => ({ w: cw || w, pts: reach.map((r, k) => { const q = (k + turn) / n * 6.283; return p.clone().addScaledVector(s, Math.cos(q) * a * r).addScaledVector(f, Math.sin(q) * b * r).addScaledVector(along, i === 0 || i === cuts.length - 1 ? (rand() - 0.5) * rough * a * 1.4 : 0); }) }));
    sk.loft(rings, () => color || pick(pal || (sk === pale ? PALE : OLD))); rings.axis = cuts.map((c) => c[0]); rings.w = w; return rings;
  };
  const surf = (R, k, v) => { const n = R[0].pts.length, i = Math.min(R.length - 2, Math.floor(v * (R.length - 1))), t = v * (R.length - 1) - i, k0 = ((Math.floor(k) % n) + n) % n, u = k - Math.floor(k), P = (r) => at(R[r].pts[k0], R[r].pts[(k0 + 1) % n], u), p = P(i).lerp(P(i + 1), t), c = at(R.axis[i], R.axis[i + 1], t); return { p, o: dir(p.clone().sub(c)) }; };
  // Which way round a slab faces `aim`, as a place along its rim.
  const toward = (R, aim) => { let best = 0, most = -9; for (let k = 0; k < R[0].pts.length; k += 0.1) { const d = surf(R, k, 0.5).o.dot(aim); if (d > most) { most = d; best = k; } } return best; };
  // A jagged line over a slab. path: [round, along] pairs. It narrows to nothing at both ends.
  const line = (R, path, wide, tint) => {
    let last = null; const n = 5;
    for (let i = 1; i < path.length; i++) for (let q = i === 1 ? 0 : 1; q <= n; q++) {
      const t = q / n, { p, o } = surf(R, lerp(path[i - 1][0], path[i][0], t), clamp01(lerp(path[i - 1][1], path[i][1], t))), end = i === path.length - 1 ? 1 - 0.85 * t : i === 1 ? 0.3 + 0.7 * t : 1; p.addScaledVector(o, 0.13);
      if (last) { const s = dir(p.clone().sub(last.p).cross(o)), a = s.clone().multiplyScalar(wide * last.end), b = s.clone().multiplyScalar(wide * end); (tint === DIM || tint === FAINT ? plate.faint : plate.light).patch([last.p.clone().add(a), last.p.clone().sub(a), p.clone().sub(b), p.clone().add(b)], R.w, tint, last.p.clone().addScaledVector(o, -3)); }
      last = { p, end };
    }
  };
  const FAINT = col(0xffffff).multiplyScalar(0.9), FULL = col(0xffffff), DIM = col(0xffffff).multiplyScalar(0.92);
  // The armor's cracks, drawn by hand like the warriors' (cracks.js): `few` is there from the start, `more` spreads out of it after a charged cut. Across is round the limb, 0.5 facing out, and down is along it.
  const crack = (R, k, { few, more }) => { const n = R[0].pts.length; for (const [list, skin] of [[few, plate.light], [more, plate.faint]]) for (const c of list) walk(c, rand, (a, b, w0, w1) => {
    const P = (t) => surf(R, k + (lerp(a[0], b[0], t) - 0.5) * n, clamp01(lerp(a[1], b[1], t))); for (let i = 0; i < 4; i++) { const [t, q] = [i / 4, (i + 1) / 4], A = P(t), B = P(q); A.p.addScaledVector(A.o, 0.12); B.p.addScaledVector(B.o, 0.12); const side = dir(B.p.clone().sub(A.p).cross(A.o)), w = (x) => lerp(w0, w1, x) / 2 / K; skin.patch([A.p.clone().addScaledVector(side, w(t)), B.p.clone().addScaledVector(side, w(q)), B.p.clone().addScaledVector(side, -w(q)), A.p.clone().addScaledVector(side, -w(t))], R.w, FULL, A.p.clone().sub(A.o)); }
  }); };
  const hair = (R, k, v0, v1) => { if (!CRACKS.hairlines) return; const n = 3, path = [[k, v0]]; for (let i = 1; i <= n; i++) path.push([k += (rand() - 0.5) * 1.3, lerp(v0, v1, i / n)]); line(R, path, CRACKS.width / K * CRACKS.fine, FAINT); };
  // Thin dim lightning down the front of a limb, with a fork or two. The one to cut is always the bright one beside it.
  const bolt = (R, v0, v1) => { const k = toward(R, V(0, 0, -1)), w = CRACKS.width / K * 0.5, side = rand() < 0.5 ? 1 : -1, path = [0, 0.4, -0.25, 0.3, -0.1].map((b, i) => [k + b * side, lerp(v0, v1, i / 4)]); line(R, path, w, DIM); for (const [i, d] of [[1, 1], [2, -1]]) line(R, [path[i], [path[i][0] + d * side * 0.5, path[i][1] + 0.08], [path[i][0] + d * side * 0.8, path[i][1] + 0.22]], w * 0.7, DIM); };
  // Broken slabs of old ice that overlap a plate like scales and stick out past its edge.
  const scales = (R, v, n, len, wide, { up = 1, out = 0.45, clear = null, bone = null } = {}) => {
    const sk = plate.ice, m = R[0].pts.length, ax = dir(R.axis[R.axis.length - 1].clone().sub(R.axis[0])).multiplyScalar(up);
    for (let i = 0; i < n; i++) {
      const { p, o } = surf(R, (i + rand() * 0.6) / n * m, clamp01(v + (rand() - 0.5) * 0.16)), l = len * (0.55 + rand() * 0.8), d = dir(ax.clone().addScaledVector(o, out * (0.5 + rand()))), t = dir(d.clone().cross(o)), wd = wide * (0.7 + rand() * 0.6), th = wide * 0.42, base = p.clone().addScaledVector(o, -th * 0.5).addScaledVector(d, -l * 0.45), c = pick(OLD), lean = (rand() - 0.5) * wd, tip = (rand() - 0.5) * wd;
      if (clear && clear.some((a) => o.dot(a) > 0.55)) continue; // nothing over the crack
      const four = (q, a, b) => [q.clone().addScaledVector(t, -a), q.clone().addScaledVector(o, b), q.clone().addScaledVector(t, a), q.clone().addScaledVector(o, -b)], mid = base.clone().addScaledVector(d, l * 0.55);
      chunk(bone || R.bone, () => { sk.loft([{ w: R.w, pts: four(base, wd * 0.8, th) }, { w: R.w, pts: four(mid.clone().addScaledVector(t, lean * 0.5), wd, th) }], () => pick([c, pick(OLD)]), { capEnd: false }); sk.spike(four(mid, wd, th), base.clone().addScaledVector(d, l * 1.25).addScaledVector(t, tip), R.w, c); });
    }
  };
  const shard = (sk, w, o, aim, len, wd, color) => { const d = dir(aim), s = dir(d.clone().cross(V(0.31, 0.17, 0.93))), u = s.clone().cross(d), base = Array.from({ length: 5 }, (_, i) => { const q = i / 5 * 6.283, r = wd * (0.8 + rand() * 0.4); return o.clone().addScaledVector(s, Math.cos(q) * r).addScaledVector(u, Math.sin(q) * r).addScaledVector(d, -wd * 0.5); }), mid = base.map((p) => p.clone().addScaledVector(d, len * 0.55).lerp(o.clone().addScaledVector(d, len * 0.5), 0.35)), pal = sk === pale ? PALE : OLD, c = color || pick(pal); sk.loft([{ w, pts: base }, { w, pts: mid }], () => (color ? c : pick([c, pick(pal)])), { capEnd: false }); sk.spike(mid, o.clone().addScaledVector(d, len), w, c); };
  // A black slab round a limb, that later breaks into three.
  const wrap = (bone, w, cuts, o) => { let R; chunk(bone, () => { R = slab(plate.ice, cuts, w, o); }); plate.chunks[plate.chunks.length - 1].split = { a: cuts[0][0].clone(), b: cuts[cuts.length - 1][0].clone() }; R.bone = bone; return R; };

  const j = {}, hips = { pelvis: 1 }, chest = { chest: 1 }, neckW = { chest: 0.45, neck: 0.55 }, W = { head: 1 };
  Object.assign(j, { pelvis: V(0, YMIR.pelvis, 0), waist: V(0, YMIR.pelvis + YMIR.waist, 0), chest: V(0, 23.5, -0.2), neck: V(0, 25, -0.7), headTop: V(0, 29.4, -1.6), neckSpot: V(0, 24.9, 1.6) });
  for (const n in j) j[n].divideScalar(K);

  // The trunk: a starved waist under great ribs, and the breastplate he never loses.
  const trunk = slab(pale, [[V(0, 11.3, 0), 2.3, 1.8, hips], [V(0, 14.4, -0.1), 1.75, 1.5, { pelvis: 0.5, chest: 0.5 }], [V(0, 18.2, -0.1), 4.1, 2.7, chest], [V(0, 21.2, 0), 5.0, 2.6, chest], [V(0, 22.6, 0.1), 1.9, 1.6, chest]], chest, { n: 9, rough: 0.1 });
  for (let i = 0; i < 4; i++) for (const k of [-1, 1]) slab(pale, [[V(k * 0.35, 15.0 + i * 0.72, -1.55 - i * 0.24), 0.16, 0.16], [V(k * (1.35 + i * 0.3), 15.5 + i * 0.74, -1.32 - i * 0.25), 0.2, 0.2], [V(k * (2.0 + i * 0.42), 16.1 + i * 0.74, -0.3), 0.13, 0.13]], { pelvis: 0.25, chest: 0.75 }, { n: 5, pal: [PALE[2], SNOW] }); // ribs
  for (let i = 0; i < 6; i++) shard(pale, i < 2 ? { pelvis: 0.5, chest: 0.5 } : chest, V(0, 13.4 + i * 0.86, 1.5 + Math.max(0, i - 1) * 0.24), V(0, -0.25, 1), 0.85, 0.36, PALE[2]); // the knobs of his spine
  plate = plates.chest;
  const breast = wrap('chest', chest, [[V(0, 16.4, -0.2), 2.6, 2.3], [V(0, 18.8, -0.35), 4.7, 3.1], [V(0, 20.8, -0.3), 5.3, 3.0], [V(0, 22.1, -0.2), 3.7, 2.2]], { n: 9, rough: 0.12, turn: 0.4 }), front = toward(breast, V(0, 0, -1));
  scales(breast, 0.12, 11, 2.2, 1.05, { up: -1, out: 0.3 }); scales(breast, 0.62, 9, 1.87, 1.0, { out: 0.7, clear: [V(0, 0, -1), V(0, 0, 1)] });
  for (const k of [-1, 1]) { const R = wrap('pelvis', hips, [[V(k * 1.25, 10.7, -0.1), 1.05, 2.0], [V(k * 1.2, 13.2, -0.1), 1.15, 1.85]], { n: 6, rough: 0.12 }); scales(R, 0.25, 6, 2.0, 0.85, { up: -1, out: 0.22 }); }
  for (const [x, y, z, a, l, r] of [[4.0, 21.5, 0.5, [0.55, 1, 0.4], 2.6, 0.9], [3.4, 21.8, 1, [0.3, 1, 0.8], 2.6, 0.8]]) for (const k of [-1, 1]) chunk('chest', () => shard(plate.ice, chest, V(k * x, y, z), V(k * a[0], a[1], a[2]), l * (k < 0 ? 0.85 : 1.1), r)); // peaks behind the shoulders, clear of the neck

  for (const [s, k] of SIDES) {
    const X = (x, y, z) => V(k * x, y, z), sh = X(5.9, 21.3, 0), el = X(8.0, 15.4, 1.2), wr = X(7.4, 9.2, -1.6), kn = X(7.2, 7.2, -2.2), hip = X(1.8, 12.4, 0), knee = X(2.3, 6.8, -0.9), an = X(2.5, 1.1, 0.4);
    const U = { ['upperArm' + s]: 1 }, F = { ['foreArm' + s]: 1 }, H = { ['hand' + s]: 1 }, T = { ['thigh' + s]: 1 }, S = { ['shin' + s]: 1 }, X1 = { ['foot' + s]: 1 };
    Object.assign(j, { ['shoulder' + s]: sh, ['elbow' + s]: el, ['wrist' + s]: wr, ['fingers' + s]: kn, ['hip' + s]: hip, ['knee' + s]: knee, ['ankle' + s]: an, ['calf' + s]: at(knee, an, 0.72).add(V(0, 0, 0.9)), ['heel' + s]: an.clone().add(V(0, -0.5, 1.4).divideScalar(K)), ['toe' + s]: an.clone().add(V(0, -0.5, -2.8).divideScalar(K)) });
    j['hinge' + s] = dir(el.clone().sub(sh).cross(wr.clone().sub(el)));

    // The body under the ice: long bones with knots at the joints.
    const limb = (a, b, r0, r1, w, wa, wb, bulge = 1.12) => slab(pale, [[at(a, b, -0.05), r0 * 0.92, r0 * 0.92, wa], [at(a, b, 0.06), r0, r0], [at(a, b, 0.42), lerp(r0, r1, 0.45) * bulge, lerp(r0, r1, 0.45) * bulge], [at(a, b, 0.95), r1, r1], [at(a, b, 1.04), r1 * 0.94, r1 * 0.94, wb]], w, { n: 7 });
    slab(pale, [[at(sh, el, -0.3).add(V(-k * 1.4, -0.9, 0)), 1.1, 1.3, chest], [at(sh, el, -0.12), 1.4, 1.45], [at(sh, el, 0.08), 1.72, 1.72], [at(sh, el, 0.32), 1.35, 1.35, U]], { chest: 0.4, ['upperArm' + s]: 0.6 }, { n: 8, rough: 0.08 }); { const E = { ['upperArm' + s]: 0.5, ['foreArm' + s]: 0.5 }; slab(pale, [[at(sh, el, 0.88), 1.0, 1.0, U], [el.clone(), 1.5, 1.45], [at(el, wr, 0.1), 1.1, 1.1, F]], E, { n: 6, rough: 0.14 }); shard(pale, E, el.clone().add(V(k * 0.4, 0, 0.7)), V(k * 0.3, 0.1, 1), 1.3, 0.6, PALE[2]); } // the round of the shoulder and a bony elbow
    limb(sh, el, 1.3, 1.04, U, { chest: 0.5, ['upperArm' + s]: 0.5 }, { ['upperArm' + s]: 0.5, ['foreArm' + s]: 0.5 }); limb(el, wr, 1.2, 0.86, F, { ['upperArm' + s]: 0.5, ['foreArm' + s]: 0.5 }, { ['foreArm' + s]: 0.6, ['hand' + s]: 0.4 }, 1.42); limb(hip, knee, 1.7, 1.22, T, { pelvis: 0.5, ['thigh' + s]: 0.5 }, { ['thigh' + s]: 0.5, ['shin' + s]: 0.5 }); limb(knee, an, 1.26, 0.95, S, { ['thigh' + s]: 0.5, ['shin' + s]: 0.5 }, { ['shin' + s]: 0.6, ['foot' + s]: 0.4 });
    slab(pale, [[knee.clone().add(V(0, 0.9, -0.9)), 0.7, 0.4], [knee.clone().add(V(0, 0, -1.25)), 0.85, 0.45], [knee.clone().add(V(0, -0.9, -0.95)), 0.6, 0.35]], { ['thigh' + s]: 0.5, ['shin' + s]: 0.5 }, { n: 6 });

    const shell = (bone, w, a, b, t0, t1, r0, r1, aim) => { const R = wrap(bone, w, [[at(a, b, t0), r0 * 0.88, r0 * 0.92], [at(a, b, lerp(t0, t1, 0.3)), r0 * 1.06, r0 * 1.08], [at(a, b, lerp(t0, t1, 0.75)), r1 * 1.04, r1 * 1.06], [at(a, b, t1), r1 * 0.86, r1 * 0.9]], { n: 6, rough: 0.24 }), clear = [aim, V(0, 0, -1)].filter(Boolean); scales(R, 0.14, 8, r0, r0 * 0.55, { up: -1, out: 0.55, clear }); scales(R, 0.55, 5, r0 * 0.95, r0 * 0.5, { up: -1, out: 0.5, clear }); scales(R, 0.95, 5, r0 * 0.8, r0 * 0.42, { out: 0.25, clear }); return R; };
    // Arm: shoulder, upper arm, forearm and the back of the hand. The crack runs along the outside of the forearm.
    plate = plates['arm' + s]; const outside = dir(V(k, 0, -0.42)), pad = { chest: 0.35, ['upperArm' + s]: 0.65 };
    const P = wrap('upperArm' + s, pad, [[at(sh, el, -0.26), 1.61, 1.72], [at(sh, el, 0), 2.48, 2.48], [at(sh, el, 0.27), 2.07, 2.07]], { n: 7, rough: 0.24 }); scales(P, 0.2, 7, 2.2, 1.15, { up: -1, out: 0.8 }); scales(P, 0.8, 7, 1.84, 0.97, { out: 0.35 });
    const A = shell('upperArm' + s, U, sh, el, 0.36, 0.86, 1.69, 1.48, null);
    const B = shell('foreArm' + s, F, el, wr, 0.12, 0.92, 1.8, 1.7, outside); crack(B, toward(B, outside), WEBS[k > 0 ? 'armR' : 'armL']);
    chunk('foreArm' + s, () => shard(plate.ice, F, el.clone(), at(sh, el, 1).sub(wr).setY(1.2).add(V(k * 1.2, 0, 2)), 2.4, 0.7));

    // Hand: a long palm, four fingers and a thumb in two joints each, all bony.
    const g = 2, d = dir(kn.clone().sub(wr)), out = dir(V(k, 0, 0).addScaledVector(d, -d.x * k)), row = dir(V(0, 0, -1).addScaledVector(d, d.z)), q = (a, b, c) => wr.clone().addScaledVector(d, a * g).addScaledVector(out, b * g).addScaledVector(row, c * g);
    j['palm' + s] = { d, out, row };
    slab(pale, [[q(-0.12, 0, 0), 0.4 * g, 0.46 * g], [q(0.5, 0.05, 0), 0.36 * g, 0.7 * g], [q(1.05, 0, 0), 0.3 * g, 0.7 * g]], H, { n: 7, rough: 0.08, face: row });
    for (let i = 0; i < 5; i++) {
      const thumb = i === 4, c = 0.54 - i * 0.36, L = [0.62, 0.72, 0.66, 0.52, 0.55][i], a0 = thumb ? q(0.28, -0.05, 0.52) : q(0.98, 0, c), a1 = thumb ? q(0.72, -0.12, 0.98) : q(0.98 + L, 0.02, c * 1.08), a2 = thumb ? q(1.28, -0.2, 1.12) : q(0.98 + L * 1.95, -0.06, c * 1.1), r = (thumb ? 0.2 : 0.175) * g, na = `digit${s}${i}a`, nb = `digit${s}${i}b`;
      Object.assign(j, { [na]: a0, [na + 'End']: a1, [nb]: a1, [nb + 'End']: a2 });
      slab(pale, [[at(a0, a1, -0.2), r, r], [at(a0, a1, 0.5), r * 0.92, r * 0.92], [at(a0, a1, 1.05), r * 1.04, r * 1.04]], { [na]: 1 }, { n: 5, rough: 0.08 }); slab(pale, [[at(a1, a2, -0.05), r * 0.95, r * 0.95], [at(a1, a2, 0.5), r * 0.78, r * 0.78], [at(a1, a2, 1.05), r * 0.22, r * 0.22]], { [nb]: 1 }, { n: 5, rough: 0.08, pal: [PALE[1], PALE[2]] });
    }
    const back = wrap('hand' + s, H, [[q(-0.1, 0.2, 0), 0.34 * g, 0.62 * g], [q(0.5, 0.26, 0), 0.4 * g, 0.86 * g], [q(1.02, 0.2, 0), 0.26 * g, 0.82 * g]], { n: 7, rough: 0.12, face: row });
    for (let i = 0; i < 4; i++) { const n = `digit${s}${i}a`, c = 0.54 - i * 0.36; chunk(n, () => shard(plate.ice, { [n]: 1 }, q(0.98, 0.2, c), d.clone().addScaledVector(out, 0.12), 1.7, 0.36)); }

    // Leg: thigh and shin. The crack is on the outside of the calf.
    plate = plates['leg' + s]; const calf = dir(V(k, 0, -0.35)), G = shell('thigh' + s, T, hip, knee, 0.16, 0.8, 2.14, 1.78, V(0, 0, -1));
    const N = shell('shin' + s, S, knee, an, 0.12, 0.9, 1.8, 1.46, calf); crack(N, toward(N, calf), WEBS[k > 0 ? 'legR' : 'legL']);
    // Foot: broad and bare, with four toes.
    const l = 1.7, fw = { ['foot' + s]: 1 }, f = (z, wd, t, low, dip) => ({ w: fw, pts: [[-wd, low], [-wd * 0.8, t], [wd * 0.8, t], [wd, low], [wd * 0.35, dip], [-wd * 0.3, dip * 0.6]].map(([x, y]) => V(an.x + x + k * 0.1, y, an.z + z)) }); // the sole is hollowed under the arch, which shows when he lies on his back
    pale.loft([f(l * 0.9, l * 0.42, 0.7, 0.16, 0.1), f(l * 0.55, l * 0.62, 0.95, 0.02, -0.02), f(0, l * 0.7, 1.16, 0.12, 0.42), f(-l * 0.55, l * 0.82, 0.9, 0.1, 0.3), f(-l * 1.0, l * 0.95, 0.66, 0.03, -0.02), f(-l * 1.35, l * 0.9, 0.55, 0.18, 0.2)], () => pick(PALE));
    for (let i = 0; i < 4; i++) { const x = an.x + k * 0.1 + (i - 1.5) * l * 0.47, z = an.z - l * 1.2, L = l * [0.85, 0.95, 0.95, 0.85][i], t = (dz, wd, h) => ({ w: fw, pts: [[-wd, 0], [-wd * 0.8, h], [wd * 0.8, h], [wd, 0]].map(([a, y]) => V(x + a, y, z + dz)) }); pale.loft([t(0.2, l * 0.19, 0.5), t(-L * 0.6, l * 0.21, 0.5), t(-L * 1.05, l * 0.12, 0.2)], () => pick(PALE)); }
  }

  // Head: bald, old and hollow, with deep eyes. The lower jaw and the beard move by themselves.
  const HD = V(0, 24, -1.4), [fw, fd, fh] = [2.05, 1.95, 4.1], nod = -0.12, h = (x, y, z) => HD.clone().add(V(x * fw, y * fh, z * fd).applyAxisAngle(V(1, 0, 0), nod));
  { // the neck under his collar glows by itself, like every giant's
    const ring = (y, z, r, w) => ({ w, pts: Array.from({ length: 7 }, (_, i) => { const q = (i + 0.5) / 7 * 6.283; return V(Math.cos(q) * 1.95 * r, y, z + Math.sin(q) * 1.95 * r); }) });
    pale.loft([ring(21.5, -0.4, 0.95, chest), ring(22.2, -0.45, 0.82, neckW), ring(22.9, -0.5, 0.76, neckW), ring(23.7, -0.56, 0.74, neckW), ring(24.94, -0.58, 0.76, W)], (i, k) => spotColor('neckSpot', [0.45, 0.9, 1, 0.75][i] - 0.07 * ((k + i) % 2)));
  }
  slab(pale, [[h(0, -0.17, 0.16), fw * 0.72, fd * 0.62], [h(0, -0.08, 0.02), fw * 0.86, fd * 0.84], [h(0, 0.24, 0), fw * 0.98, fd * 0.96], [h(0, 0.55, 0.06), fw * 0.9, fd * 0.88], [h(0, 0.78, 0.14), fw * 0.46, fd * 0.5]], W, { n: 10, turn: 0.5, rough: 0.05 });
  const eyes = new Skin(names), lids = new Skin(names);
  for (const k of [-1, 1]) {
    pale.patch([h(k * 0.1, 0.09, -1.0), h(k * 0.1, 0.25, -1.0), h(k * 0.5, 0.33, -0.91), h(k * 0.86, 0.38, -0.72), h(k * 0.8, 0.24, -0.76), h(k * 0.5, 0.13, -0.9)], W, col(0x14253a), h(0, 0.2, 0));
    eyes.patch([h(k * 0.2, 0.125, -1.03), h(k * 0.19, 0.185, -1.03), h(k * 0.52, 0.275, -0.94), h(k * 0.77, 0.325, -0.82), h(k * 0.7, 0.26, -0.86), h(k * 0.5, 0.175, -0.945)], W, LIGHT, h(0, 0.2, 0)); lids.patch([h(k * 0.16, 0.1, -1.04), h(k * 0.16, 0.23, -1.04), h(k * 0.52, 0.3, -0.95), h(k * 0.8, 0.34, -0.82), h(k * 0.74, 0.24, -0.86), h(k * 0.5, 0.15, -0.955)], W, SNOW, h(0, 0.2, 0));
    slab(pale, [[h(k * 0.02, 0.27, -1.14), fd * 0.18, fd * 0.2], [h(k * 0.52, 0.375, -1.1), fd * 0.22, fd * 0.24], [h(k * 1.06, 0.45, -0.62), fd * 0.13, fd * 0.14]], W, { n: 5, face: V(0, 1, 0), color: PALE[2] }); // brow
    slab(pale, [[h(k * 0.62, 0.04, -0.74), fw * 0.2, fd * 0.16], [h(k * 0.6, -0.12, -0.72), fw * 0.14, fd * 0.12]], W, { n: 5 }); // cheekbone
    slab(pale, [[h(k * 0.98, 0.26, 0.08), 0.16, 0.34], [h(k * 1.12, 0.1, 0.12), 0.14, 0.3], [h(k * 0.98, -0.02, 0.02), 0.08, 0.16]], W, { n: 5 }); // ear
    slab(pale, [[h(k * 0.06, -0.03, -1.04), 0.3, 0.24], [h(k * 0.4, -0.08, -0.98), 0.3, 0.24], [h(k * 0.72, -0.24, -0.8), 0.06, 0.06]], W, { n: 5, face: V(0, 1, 0), pal: [SNOW, PALE[2]] }); // mustache
  }
  pale.spike([h(-0.12, 0.3, -1.0), h(0.12, 0.3, -1.0), h(0.2, 0.0, -0.95), h(-0.2, 0.0, -0.95)], h(0, 0.0, -1.32), W, PALE[1]);
  slab(pale, [[h(0, -0.05, -0.22), fw * 0.62, fd * 0.62], [h(0, -0.28, -0.16), fw * 0.5, fd * 0.5]], W, { n: 8, color: HOLE }); // the throat
  Object.assign(j, { jaw: h(0, -0.02, 0.1), jawEnd: h(0, -0.3, -0.9), beardA: h(0, -0.3, -0.92), beardAEnd: h(0, -1.2, -1.1), beardB: h(0, -1.25, -1.1), beardBEnd: h(0, -2.2, -1.3) });
  const J = { jaw: 1 }, BA = { jaw: 0.4, beardA: 0.6 }, B1 = { beardA: 1 }, B2 = { beardA: 0.4, beardB: 0.6 }, B3 = { beardB: 1 };
  slab(pale, [[h(0, -0.16, -0.12), fw * 0.84, fd * 0.8], [h(0, -0.28, -0.16), fw * 0.74, fd * 0.72], [h(0, -0.42, -0.24), fw * 0.46, fd * 0.44]], J, { n: 10, turn: 0.5, rough: 0.05 });
  for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 1.7; shard(pale, J, h(Math.sin(a) * 0.72, -0.17, -0.12 - Math.cos(a) * 0.68), V(0, 1, 0), 0.42, 0.12, SNOW); }
  // The beard: one heavy fall of ice down to his belt, icicles in front of it.
  for (const [x, z, l, r] of [[0, -0.92, 1, 0.66], [-0.46, -0.76, 0.76, 0.52], [0.46, -0.76, 0.8, 0.52], [-0.8, -0.44, 0.44, 0.34], [0.8, -0.44, 0.42, 0.34]]) { const a = h(x * 0.8, -0.18, z), L = 8.4 * l, d = dir(V(x * 0.06, -1, -0.12)), p = (t) => a.clone().addScaledVector(d, L * t); slab(pale, [[p(0), fw * r * 0.62, fd * 0.26, J], [p(0.2), fw * r * 0.76, fd * 0.33, BA], [p(0.42), fw * r * 0.8, fd * 0.34, B1], [p(0.7), fw * r * 0.52, fd * 0.24, l > 0.7 ? B2 : B1], [p(1), fw * 0.05, fd * 0.05, l > 0.7 ? B3 : B1]], J, { n: 6, rough: 0.2, pal: [PALE[1], PALE[2], SNOW] }); }
  for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.24; shard(pale, B1, h(x, -0.55, -1.02 + Math.abs(x) * 0.35), V(x * 0.06, -1, -0.12), 8.4 * (0.4 + rand() * 0.22), fw * 0.14, SNOW); }
  // Horns: two great curved ones. The strip of his helmet runs between them (ymirhelm.js).
  const horns = new Skin(names);
  for (const k of [-1, 1]) { let p = h(k * 0.72, 0.62, 0.1), a = dir(V(k, 0.75, 0.1)), R = 1.25; const l = 8, bend = V(-k * 0.16, 0.42, -0.06); for (let i = 0; i < 4; i++) { const q = p.clone().addScaledVector(a, l / 4); slab(horns, [[p.clone().addScaledVector(a, -0.12), R, R], [q, R * 0.76, R * 0.76]], W, { n: 6, rough: 0.08 }); p = q; a = dir(a.add(bend)); R *= 0.76; } shard(horns, W, p, a, l * 0.3, R * 0.95); }

  // Into meters. Snow lies on whatever pale ice faces up.
  for (const n in j) { if (/^palm/.test(n) || /^hinge/.test(n)) continue; j[n].multiplyScalar(K); }
  const done = (sk, snowy) => { for (let i = 0; i < sk.pos.length; i++) sk.pos[i] *= K; const G = sk.geometry(); if (snowy) { const c = G.attributes.color, N = G.attributes.normal, y = G.attributes.position; for (let i = 0; i < c.count; i++) if (N.getY(i) > 0.62 && c.getX(i) > 0.1 && c.getX(i) < 1.3 && !(y.getY(i) > 23 && y.getY(i) < 25.6 && y.getZ(i) > 0)) c.setXYZ(i, SNOW.r, SNOW.g, SNOW.b); } return G; };
  const out = { bind: j, body: done(pale, true), horns: done(horns), eyes: done(eyes), lids: done(lids), plates: {} };
  for (const n in plates) { const p = plates[n]; out.plates[n] = { ice: done(p.ice), light: done(p.light), faint: done(p.faint), chunks: p.chunks.map((c) => ({ ...c, split: c.split && { a: c.split.a.multiplyScalar(K), b: c.split.b.multiplyScalar(K) } })) }; }
  return out;
}

// How far forward the breastplate and its scales reach at a spot on his front, in the space of his upper body.
const BREAST = [[10, 1.5, 1.4], [16.4, 2.6, 2.5], [18.8, 4.7, 3.45], [20.8, 5.3, 3.3], [22.1, 3.7, 2.4], [23.4, 2.0, 2.2]].map(([y, a, b]) => [y * K - YMIR.pelvis, a * K, b * K]);
export function breastAt(x, y) { let i = 1; while (i < BREAST.length - 1 && BREAST[i][0] < y) i++; const [p, q] = [BREAST[i - 1], BREAST[i]], t = clamp01((y - p[0]) / (q[0] - p[0])), a = lerp(p[1], q[1], t), b = lerp(p[2], q[2], t); return -0.35 - b * Math.sqrt(Math.max(0, 1 - (x / a) ** 2)); }

// The pieces a plate breaks into: every slab by itself, and a slab that went right round a limb in three.
function pieces(p) {
  if (p.pieces) return p.pieces;
  const P = p.ice.attributes.position, C = p.ice.attributes.color, out = [];
  for (const c of p.chunks) {
    const parts = [[], [], []];
    for (let i = c.from; i < c.to; i += 3) { let n = 0; if (c.split) { const m = V().fromBufferAttribute(P, i).add(V().fromBufferAttribute(P, i + 1)).add(V().fromBufferAttribute(P, i + 2)).divideScalar(3), d = dir(c.split.b.clone().sub(c.split.a)), v = m.sub(c.split.a); v.addScaledVector(d, -v.dot(d)); n = Math.min(2, Math.floor((Math.atan2(v.z, v.x) + Math.PI) / 6.2832 * 3)); } parts[n].push(i, i + 1, i + 2); }
    for (const l of parts) { if (!l.length) continue; const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', P], ['color', C]]) g.setAttribute(n, new THREE.Float32BufferAttribute(l.flatMap((i) => [a.getX(i), a.getY(i), a.getZ(i)]), 3)); g.computeVertexNormals(); g.computeBoundingSphere(); const s = g.boundingSphere; out.push({ bone: c.bone, geometry: g, center: s.center.clone(), r: s.radius * 0.7 }); }
  }
  return (p.pieces = out);
}

export class YmirArt {
  constructor(scene) {
    const m = this.model = model || (model = build()); this.scene = scene; this.skin = ice(TRIAL); this.armor = poly({ rim: 0.9, near: true, side: THREE.DoubleSide });
    this.body = new Body(m.body, this.skin, BONES, m.bind); this.group = this.body.group; scene.add(this.group);
    const wear = (g, mat) => { const q = new THREE.SkinnedMesh(g, mat); q.bind(this.body.mesh.skeleton, new THREE.Matrix4()); q.frustumCulled = false; q.castShadow = q.receiveShadow = mat === this.armor; this.group.add(q); return q; };
    this.horns = wear(m.horns, this.armor); this.eyes = wear(m.eyes, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); this.lids = wear(m.lids, this.skin); this.plates = {};
    for (const n in m.plates) this.plates[n] = { ice: wear(m.plates[n].ice, this.armor), light: wear(m.plates[n].light, new THREE.MeshBasicMaterial({ vertexColors: true, color: CRACKS.color, side: THREE.DoubleSide })), faint: wear(m.plates[n].faint, new THREE.MeshBasicMaterial({ vertexColors: true, color: CRACKS.color, side: THREE.DoubleSide })), lit: 1, on: true, breaking: 0, many: false };
    for (const n in this.plates) { this.plates[n].white = wear(m.plates[n].ice, white()); this.plates[n].white.visible = false; }
    this.helm = kingHelm(); for (const n in this.helm) { const h = this.helm[n], q = new THREE.Mesh(h.sparse, this.skin); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; this.body.attach('head', q, V()); const w = new THREE.Mesh(h.dense, white()); w.frustumCulled = w.visible = false; q.add(w); this.plates[n] = { ice: q, helm: h, white: w, lit: 1, on: true, breaking: 0, many: false }; }
    this.halos = new Halos(); scene.add(this.halos.points); this.bare = 0; this.time = 0; this.shut = 0; this.lag = [0, 0]; this.pivot = new THREE.Vector3();
  }
  // Starts a plate breaking. Its crack floods with light first, then `burst` is called with the pieces.
  crackOpen(name, burst) { const p = this.plates[name]; if (!p || !p.on || p.breaking) return false; p.breaking = 1e-4; p.burst = burst; return true; }
  restore() { for (const n in this.plates) Object.assign(this.plates[n], { on: true, breaking: 0, lit: 1, many: false, flash: 0, hit: 9 }); }
  // One charged cut: its few cracks turn into a whole web, with a flash along them. Gives back where that is.
  weaken(name) { const p = this.plates[name]; if (!p || !p.on || p.many) return null; p.many = true; p.flash = 1; p.hit = 0; return this.spotOf(name); }
  spotOf(name) { const p = this.plates[name]; this.group.updateMatrixWorld(true); return p.helm ? p.ice.localToWorld(p.helm.at.clone()) : this.group.localToWorld(this.joints[{ arm: 'crackArm', leg: 'crackLeg' }[name.slice(0, 3)] + name.slice(-1)].clone()); }
  // Where each piece of a plate is right now, to be thrown.
  parts(name) {
    this.group.updateMatrixWorld(true); const sk = this.body.mesh.skeleton, helm = this.plates[name].helm; if (helm) { const m = this.plates[name].ice.matrixWorld; return helm.pieces.map((c) => ({ geometry: c.geometry, material: this.skin, matrix: m.clone(), center: c.center.clone().applyMatrix4(m), r: c.r * 0.7 })); }
    return pieces(this.model.plates[name]).map((c) => { const i = BONES.findIndex(([n]) => n === c.bone), matrix = this.group.matrixWorld.clone().multiply(this.body.bones[c.bone].matrix).multiply(sk.boneInverses[i]); return { geometry: c.geometry, material: this.armor, matrix, center: c.center.clone().applyMatrix4(matrix), r: c.r }; });
  }
  // The hands: along the forearm when free, palm to the neck when it guards.
  hand(s, k, y, j) {
    const m = this.model.bind['palm' + s], H = this.body.bones['hand' + s].matrix, wrist = j['wrist' + s], q = new THREE.Quaternion().setFromRotationMatrix(this.body.bones['foreArm' + s].matrix), c = clamp01((y.pose['cover' + s] - 0.35) / 0.5), one = V(1, 1, 1), flex = new THREE.Quaternion();
    const d = dir(j['fingers' + s].clone().sub(wrist));
    if (c > 0) { const back = dir(V(0, 0.25, 1).applyAxisAngle(V(0, 1, 0), y.pose.twist)), o = dir(back.addScaledVector(d, -back.dot(d))), basis = (a, b) => new THREE.Matrix4().makeBasis(a, b, a.clone().cross(b)); q.slerp(new THREE.Quaternion().setFromRotationMatrix(basis(d, o).multiply(basis(m.d, m.out).transpose())), c); }
    H.compose(wrist, q, one); const B = this.model.bind, axis = m.d.clone().cross(m.out), curl = y.pose['curl' + s], step = new THREE.Matrix4();
    for (let i = 0; i < 5; i++) { const a = `digit${s}${i}a`, b = `digit${s}${i}b`, thumb = i === 4, u = -curl * (thumb ? 0.55 : 0.95 + 0.06 * i); flex.setFromAxisAngle(axis, u); const M = this.body.bones[a].matrix.copy(H).multiply(step.compose(B[a].clone().sub(B['wrist' + s]), flex, one)); flex.setFromAxisAngle(axis, u * (thumb ? 0.8 : 1.15)); this.body.bones[b].matrix.copy(M).multiply(step.compose(B[b].clone().sub(B[a]), flex, one)); }
  }
  // Lifts both halves of the beard just far enough that they lie on the breastplate instead of in it.
  offChest(p, j, head) {
    const B = this.model.bind, turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(-p.pitch, p.twist, p.roll, 'YZX')), drop = p.fall * 1.52, back = (v) => v.sub(j.pelvis).applyAxisAngle(V(1, 0, 0), drop).applyQuaternion(turn.clone().invert());
    const face = p.twist + p.headYaw, way = (a) => V(0, -Math.cos(a), -Math.sin(a)).applyAxisAngle(V(0, 1, 0), face), from = B.beardA.clone().sub(B.neck).applyMatrix4(head), long = [B.beardA.distanceTo(B.beardB), B.beardB.distanceTo(B.beardBEnd)];
    const side = V(1, 0, 0).applyAxisAngle(V(0, 1, 0), face); this.pressed = [0, 0]; const hang = this.hang = [0, 0];
    for (const i of [0, 1]) {
      const deep = (a) => { let most = -9; for (const t of i ? [0.3, 0.6, 1] : [0.25, 0.45, 0.7, 1]) for (const x of [-0.3, 0, 0.3]) { const v = back(from.clone().addScaledVector(way(a), long[i] * t).add(side.clone().multiplyScalar(x))); most = Math.max(most, v.z + (i ? 0.35 : 0.62) - breastAt(v.x, v.y)); } return most; };
      let a = this.lag[i], n = 0; for (; n < 26 && deep(a) > 0; n++) a += 0.04; if (n) { let lo = a - 0.04, hi = a; for (let m = 0; m < 5; m++) { const c = (lo + hi) / 2; if (deep(c) > 0) lo = c; else hi = c; } a = hi; }
      hang[i] = a; this.pressed[i] = deep(a); from.addScaledVector(way(a), long[i]);
    }
    return hang;
  }
  // `y`: { pos, prevPos, yaw, prevYaw, local, prevLocal, pose, blind }
  update(y, alpha, dt = 1 / 60) {
    this.time += dt; const j = {}, B = this.model.bind, p = y.pose, one = V(1, 1, 1), step = new THREE.Matrix4(), turn = new THREE.Quaternion(); for (const n in y.local) j[n] = y.prevLocal[n].clone().lerp(y.local[n], alpha);
    this.group.position.lerpVectors(y.prevPos, y.pos, alpha); let dy = y.yaw - y.prevYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.group.rotation.y = y.prevYaw + dy * alpha;
    const face = p.twist + p.headYaw; this.body.pose(j, { pelvis: p.twist * 0.4, chest: p.twist, neck: p.twist + p.headYaw * 0.4, head: face });
    for (const [s, k] of SIDES) this.hand(s, k, y, j);
    // The beard hangs down whatever the head does, and swings a little late.
    const head = this.body.bones.head.matrix, jaw = p.jaw * 0.5, lean = -p.pitch - 1.52 * p.fall, to = Math.max(lean + 0.1 + 0.22 * p.jaw, 0.02) * (1 - p.fall) + lean * p.fall; this.lag[0] += (to - this.lag[0]) * (1 - Math.exp(-dt * 7)); this.lag[0] = Math.max(this.lag[0], to); this.lag[1] += (this.lag[0] - this.lag[1]) * (1 - Math.exp(-dt * 4)); const hang = this.offChest(p, j, head); // angles from straight down; always in front of the chest, however far he leans back
    const X = V(1, 0, 0), hung = (n, from, parent, a) => this.body.bones[n].matrix.copy(parent).multiply(step.compose(B[n].clone().sub(B[from]), turn.setFromAxisAngle(X, a), one));
    hung('jaw', 'neck', head, -jaw); const nod = Math.asin(Math.max(-1, Math.min(1, V(0, 0, -1).transformDirection(this.body.bones.jaw.matrix).y))); hung('beardA', 'jaw', this.body.bones.jaw.matrix, hang[0] - nod + Math.sin(this.time * 0.9) * 0.015); hung('beardB', 'beardA', this.body.bones.beardA.matrix, hang[1] - hang[0] + Math.sin(this.time * 0.9 - 0.8) * 0.03);
    this.shut += ((y.blind > 0 ? 1 : 0) - this.shut) * (1 - Math.exp(-dt * 12)); this.lids.visible = this.shut > 0.4; this.eyes.visible = !this.lids.visible;
    this.skin.userData.glow.value = y.dead ? Math.max(0, 1 - (y.t || 0) / 1.5) : 1; this.eyes.material.color.setScalar(y.cold ? 0.05 : 0.12 + 0.88 * this.skin.userData.glow.value);
    this.joints = j; for (const n in this.plates) {
      const q = this.plates[n]; q.flash = Math.max(0, (q.flash || 0) - dt / 0.5); q.white.visible = q.on && (q.hit ?? 9) < FLASH.full + FLASH.fade; q.white.material.opacity = 1 - clamp01((q.hit - FLASH.full) / FLASH.fade); q.hit = (q.hit ?? 9) + dt; /* white all over when it's hit */ if (q.breaking) { q.breaking += dt; const u = clamp01(q.breaking / 0.1); if (u >= 1 && q.on) { q.on = false; q.breaking = 0; if (q.burst) q.burst(this.parts(n), this.spotOf(n)); } }
      q.ice.visible = q.on; if (q.helm) { q.ice.geometry = q.many || q.breaking ? q.helm.dense : q.helm.sparse; continue; }
      const lit = Math.max(0.35, this.skin.userData.glow.value) * (0.86 + 0.5 * q.flash); q.light.visible = q.on && CRACKS.on; q.faint.visible = q.light.visible && (q.many || q.breaking > 0); for (const m of [q.light, q.faint]) m.material.color.set(CRACKS.color).multiplyScalar(lit);
    }
    this.bare += ((this.plates.helm.on || y.dead ? 0 : 1) - this.bare) * (1 - Math.exp(-dt * 5)); this.halos.set('neckSpot', this.group.localToWorld(j.neck.clone().lerp(j.chest, 0.5)), null, 9, 0.85 * this.bare); // the soft light round it, once nothing covers it
  }
  set near(v) { this.skin.userData.near.value = v; this.armor.userData.near.value = v; }
  // His head by itself, cut off and standing where `place` puts it (from where it is on his shoulders). Returns the matrix for anything else that goes with it.
  loose(place) {
    const B = this.model.bind, own = { head: 'neck', jaw: 'jaw', beardA: 'beardA', beardB: 'beardB' }, stump = B.neck.clone().applyMatrix4(place);
    for (const [n] of BONES) { const M = this.body.bones[n].matrix; if (own[n]) M.copy(place).multiply(new THREE.Matrix4().makeTranslation(B[own[n]])); else M.makeScale(0, 0, 0).setPosition(stump); }
    for (const n in this.plates) for (const k of ['ice', 'light', 'faint']) if (this.plates[n][k]) this.plates[n][k].visible = false; // the helmet is gone, so there's room to stand
  }
  // And the rest of him, without it.
  beheaded() { const at = this.body.bones.neck.matrix.elements, spot = V(at[12], at[13], at[14]); for (const n of ['head', ...HUNG]) this.body.bones[n].matrix.makeScale(0, 0, 0).setPosition(spot); this.eyes.visible = this.lids.visible = false; for (const n in this.plates) { const q = this.plates[n]; if (q.helm) q.ice.visible = false; else q.light.visible = q.faint.visible = false; } } // no light left in his cracks
  set near(v) { this.skin.userData.near.value = v; this.armor.userData.near.value = v; }
  dispose() { this.scene.remove(this.group, this.halos.points); this.halos.dispose(); this.skin.dispose(); this.eyes.material.dispose(); this.armor.dispose(); for (const n in this.plates) this.plates[n].white.material.dispose(); for (const n in this.plates) if (this.plates[n].light) { this.plates[n].light.material.dispose(); this.plates[n].faint.material.dispose(); } this.body.mesh.skeleton.dispose(); }
}
