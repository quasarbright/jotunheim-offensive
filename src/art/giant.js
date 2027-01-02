// What a giant looks like: a giant of glacier ice. Heavy cut slabs with cold light in the gaps between
// them, snow lying on whatever faces up, and icicles off whatever hangs.
// The rules only know the joints, so this file can change freely.
import { THREE, V, UP, clamp01, lerp, rng, dir } from '../math.js';
import { GIANT, TICK, RANK } from '../config.js';
import { PARTS, EAT, BUILDS, buildOf, gapes, restPose, solvePose } from '../giant.js';
import { norseLook, bodyReady, norseGiant, norseJaw, norseEyes, bareEyes, norseHair } from './norse.js';
import { helmet } from './helmet.js';
import { Ready } from './twinkle.js';
import { whole } from './cracks.js';
import { Skin, Body } from './body.js';
import { armor } from './armor.js';
import { GLASS } from './finish.js';
import { cubeBody, cubeEyes, cubeJaw } from './cubes.js';
import { KEYS, limbs, plane, sever, regrown, upright, past } from './limb.js';
import { CHAIN, CHOP } from '../cuts.js';
import { BITE, ice, cutIce, shadeOf, loose, spotColor, Halos, SPOTS } from './look.js';
import { whiten } from './pulverized.js';

export const bindPose = (build) => ({ ...restPose(build), pitch: 0, handL: V(-4.9, 8.3, 0), handR: V(4.9, 8.3, 0), footL: V(-1.3, 0, 0), footR: V(1.3, 0, 0), curl: 0 });
const C = Object.fromEntries(Object.entries({ deep: 0x24609c, mid: 0x4c9bcd, pale: 0xa6dbec, snow: 0xf1f6fb, glow: 0x7ff3ff, dark: 0x0d2140 }).map(([k, v]) => [k, new THREE.Color(v)]));
const GLOW = C.glow.clone().multiplyScalar(4); // anything this bright shines by itself (see look.js)
const DARK = C.dark;

const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
// A soft round light, brightest in the middle.
// Fingers are only for looking at, so their bones live here: three fingers and a thumb, two joints each.
const DIGITS = ['L', 'R'].flatMap((s) => [0, 1, 2, 3].flatMap((i) => [`digit${s}${i}a`, `digit${s}${i}b`]));
export const BONES = [...PARTS, ...DIGITS.map((n) => [n, n, n + 'End'])];

// chest: how wide and deep the big slab is. arm, leg: thickness. fist: the forearm's lower end.
export const LOOKS = [
  { name: 'Spire', seed: 11, chest: [1.5, 1.05], belly: [0.72, 0.6], hips: [0.95, 0.75], arm: 0.46, fist: 0.62, leg: 0.6, head: [0.72, 0.76, 1.95], neck: 0.74, shade: 0.55 }, // tall and narrow, crystals off the shoulders
  { name: 'Berg', seed: 23, chest: [1.95, 1.5], belly: [1.7, 1.45], hips: [1.45, 1.1], arm: 0.62, fist: 0.74, leg: 0.84, head: [0.98, 0.9, 1.5], neck: 0.98, shade: 0.25 }, // a boulder with a drift of snow on it
  { name: 'Tusk', seed: 37, chest: [2.15, 1.25], belly: [1.05, 0.8], hips: [1.1, 0.85], arm: 0.6, fist: 1.02, leg: 0.72, head: [0.88, 0.86, 1.6], neck: 0.96, shade: 0.8 }, // all shoulders and fists, with two great tusks
];

// How the head is built: `big` scales it up from the neck, `up` and `out` move it, `jaw` is how heavy the jaw is and `jut` how far it sticks out, `slit` how tall the eyes are.
const FACE = { big: 1.42, tall: 1.25, up: -0.08, out: 0.2, jaw: 1.12, jut: 0.17, slit: 0.62 };
export const inHead = (v) => V(v.x * FACE.big, v.y * FACE.big * FACE.tall + FACE.up, v.z * FACE.big - FACE.out);

// Splits points into a ring of flat sides around a line. Each corner keeps its own reach along the whole
// slab, so the sides come out long and straight, like split ice.
function maker(skin, rand) {
  const slab = (cuts, { n = 6, rough = 0.2, turn = rand(), color = null, face = V(0, 0, -1) } = {}) => { // cuts: [point, side, depth, weights]
    const along = dir(cuts[cuts.length - 1][0].clone().sub(cuts[0][0])), f = dir(face.clone().addScaledVector(along, -face.dot(along) + 1e-4)), s = along.clone().cross(f);
    const reach = Array.from({ length: n }, () => 1 - rough * rand());
    skin.loft(cuts.map(([p, a, b, w], i) => ({ w, pts: reach.map((r, k) => { const q = (k + turn) / n * 6.283; return p.clone().addScaledVector(s, Math.cos(q) * a * r).addScaledVector(f, Math.sin(q) * b * r).addScaledVector(along, i === 0 || i === cuts.length - 1 ? (rand() - 0.5) * rough * a : 0); }) })), () => color || C.mid);
  };
  const shard = (o, aim, len, wd, w, color = null) => { const d = dir(aim), s = dir(d.clone().cross(V(0.31, 0.17, 0.93))), u = s.clone().cross(d), n = 5, base = Array.from({ length: n }, (_, i) => { const q = i / n * 6.283; return o.clone().addScaledVector(s, Math.cos(q) * wd * (0.8 + rand() * 0.4)).addScaledVector(u, Math.sin(q) * wd * (0.8 + rand() * 0.4)).addScaledVector(d, -wd * 0.5); }); const mid = base.map((p) => p.clone().addScaledVector(d, len * 0.62).lerp(o.clone().addScaledVector(d, len * 0.6), 0.22)); skin.loft([{ w, pts: base }, { w, pts: mid }], () => color || C.mid, { capEnd: false }); skin.spike(mid, o.clone().addScaledVector(d, len), w, color || C.mid); };
  const icicles = (a, b, n, len, w) => { for (let i = 0; i < n; i++) { const p = a.clone().lerp(b, (i + 0.5) / n); shard(p, V((rand() - 0.5) * 0.1, -1, (rand() - 0.5) * 0.1), len * (0.5 + rand() * 0.7), 0.09 + len * 0.05, w, C.pale); } };
  // A weak spot: a window of clear ice with the light close behind it, and nothing dark round it: black is only for what can be broken. w and h are half its size.
  const spot = (name, at, out, up, w, h, W, socket = false) => {
    const f = dir(out), u = dir(up.clone().addScaledVector(f, -up.dot(f))), s = u.clone().cross(f), n = 6, ring = (k, d) => ({ w: W, pts: Array.from({ length: n }, (_, i) => { const q = (i + 0.5) / n * 6.283; return at.clone().addScaledVector(s, Math.cos(q) * w * k).addScaledVector(u, Math.sin(q) * h * k).addScaledVector(f, d); }) });
    if (socket) skin.loft([ring(1.3, -0.4), ring(1.24, 0.03)], () => C.dark); skin.loft([ring(1.02, -0.1), ring(0.98, 0.07), ring(0.5, 0.17)], (i, k) => spotColor(name, i ? 1 : 0.55 + 0.4 * ((k * 5) % 6) / 5));
  };
  return { slab, shard, icicles, spot };
}

// Colors every face by the way it points: snow on top, pale where it is thin, deep blue underneath.
function frost(skin, look, rand, bare) {
  const P = skin.pos, K = skin.col, a = V(), b = V(), c = V(), n = V(), k = new THREE.Color();
  for (let i = 0; i < P.length; i += 9) {
    if (K[i + 2] > 6) continue; // weak spots color themselves
    if (K[i + 2] > 1.5) { const q = 0.35 + rand() * 0.65; for (let m = 0; m < 9; m += 3) { K[i + m] *= q * q; K[i + m + 1] *= q; } continue; } // the light inside is never even
    if ( K[i] + K[i + 1] + K[i + 2] < C.dark.r + C.dark.g + C.dark.b + 0.01) continue;
    a.fromArray(P, i); b.fromArray(P, i + 3); c.fromArray(P, i + 6); n.copy(b).sub(a).cross(c.clone().sub(a)).normalize(); const y = (a.y + b.y + c.y) / 3, thin = K[i] > 0.2;
    const t = clamp01(0.42 + n.y * 0.34 + (rand() - 0.5) * 0.5 + (y - 8) * 0.014 - look.shade * 0.22); k.copy(C.deep).lerp(C.mid, clamp01(t * 2)).lerp(C.pale, clamp01(t * 1.7 - 0.9) + (thin ? 0.5 : 0));
    if (n.y > 0.5 && !bare(a, b, c)) k.copy(C.snow);
    for (let q = 0; q < 9; q += 3) { K[i + q] = k.r; K[i + q + 1] = k.g; K[i + q + 2] = k.b; }
  }
}

const NONE = V(1e-4, 1e-4, 1e-4);
const cache = []; // the three giants and the three warriors, built once
// The new look's giants (norse.js) on the same bones.
export function buildNorse(i, more = null) { // more(skin, j, look): whatever else he wears that bends with him
  const look = norseLook(i), j = solvePose(bindPose(BUILDS.kinds[i])), skin = new Skin(BONES.map((q) => q[0])), at = (v) => j.pelvis.clone().add(v); norseGiant({ skin, j, look, spotColor, SPIN: inHead }); more?.(skin, j, look);
  return { look, geometry: skin.geometry(), bind: j, at: { neckSpot: at(V(0, 4.62, 0.11)), ...Object.fromEntries(['L', 'R'].map((s) => ['calf' + s, j['knee' + s].clone().lerp(j['ankle' + s], 0.6).add(V(0, 0, look.leg + 0.15))])) }, ...(i < LOOKS.length && { guard: helmet(look, look.seed, look.top), armor: armor(look.whole ? { ...look, arm: 0.56, fist: 0.53, leg: 0.64 } : look, j, look.seed), open: { hair: norseHair(look), eyes: bareEyes(look, spotColor) } }), jaw: norseJaw(look), eyes: norseEyes(look, spotColor) };
}
// The warriors take a while to carve, so it's done a few milliseconds a frame from the moment the page opens. One that's needed sooner is finished on the spot.
let early = null;
// Then come the pieces each kind of giant breaks into, or the first one to die would hold up the picture.
export function ahead() { const i = [0, 1, 2].find((k) => !cache[k + LOOKS.length]); if (i === undefined) { const m = cache.find((q) => q && !q.slabs); if (m) m.slabs = slabs(m); return; } if (early?.i !== i) early = { i, j: solvePose(bindPose(BUILDS.kinds[i])) }; if (bodyReady(i, early.j, 3)) cache[i + LOOKS.length] = buildNorse(i); }
function build(look) {
  const j = solvePose(bindPose()), skin = new Skin(BONES.map((q) => q[0])), rand = rng(look.seed), { slab, shard, icicles, spot } = maker(skin, rand);
  if (GLASS) { cubeBody({ skin, j, look, rand, spot, spotColor, inHead }); return { cubes: true, look, geometry: skin.geometry(), bind: j, at: { neckSpot: j.pelvis.clone().add(V(0, 4.62, 0.11)), ...Object.fromEntries(['L', 'R'].map((s) => ['calf' + s, j['knee' + s].clone().lerp(j['ankle' + s], 0.5).add(V(0, 0, look.leg + 0.15))])) }, jaw: cubeJaw(look, rand), eyes: cubeEyes(look, spotColor('eyes')) }; }
  const P = (x, y, z) => j.pelvis.clone().add(V(x, y, z)), hips = { pelvis: 1 }, chest = { chest: 1 }, mid = { pelvis: 0.5, chest: 0.5 }, [cw, cd] = look.chest, [bw, bd] = look.belly, [hw, hd] = look.hips;
  // The light inside, seen wherever two slabs don't quite meet.
  const core = (cuts) => slab(cuts, { rough: 0.05, color: GLOW });

  slab([[P(0, -0.95, 0), hw * 0.55, hd * 0.6, hips], [P(0, -0.3, 0), hw, hd, hips], [P(0, 0.72, 0), hw * 0.9, hd * 0.92, hips]], { turn: 0.5 });
  core([[P(0, 0.3, 0), bw * 0.72, bd * 0.7, hips], [P(0, 1.95, 0), bw * 0.72, bd * 0.7, chest]]);
  slab([[P(0, 0.35, 0), bw * 0.74, bd * 0.76, hips], [P(0, 0.85, -0.1), bw * 0.96, bd, mid], [P(0, 1.45, -0.12), bw * 0.98, bd, mid], [P(0, 2.05, -0.02), bw * 0.86, bd * 0.84, chest]], { turn: 0.15 });
  slab([[P(0, 1.72, 0), cw * 0.6, cd * 0.66, chest], [P(0, 2.9, 0), cw * 0.98, cd, chest], [P(0, 3.55, 0.05), cw, cd * 0.95, chest], [P(0, 4.12, 0.12), cw * 0.6, cd * 0.62, chest]], { n: 8, turn: 0.5, rough: 0.14 });
  for (const k of [-1, 1]) slab([[P(k * cw * 0.42, 2.25, -cd * 0.66), cw * 0.3, cd * 0.24, chest], [P(k * cw * 0.46, 3.0, -cd * 0.84), cw * 0.42, cd * 0.3, chest], [P(k * cw * 0.42, 3.72, -cd * 0.56), cw * 0.32, cd * 0.24, chest]], { n: 5 }); // two plates over the chest
  const zig = (pts, w, wd = 0.07) => { for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], s = dir(b.clone().sub(a).cross(V(0, 0, 1))).multiplyScalar(wd * (i === pts.length - 1 ? 0.4 : 1)); skin.patch([a.clone().add(s), a.clone().sub(s), b.clone().sub(s), b.clone().add(s)], w, GLOW, P(0, 2.6, 0)); } };
  zig([P(0.05, 3.9, -cd * 1.02), P(-0.12, 3.4, -cd * 1.2), P(0.14, 3.0, -cd * 1.22), P(-0.04, 2.5, -cd * 1.08), P(0.1, 2.0, -cd * 0.86)], chest, 0.09); // the crack down the middle

  // The back is broken ice up to the shoulder blades, then a smooth neck. A cut anywhere round it takes the head off.
  for (let i = 0; i < 3; i++) for (const k of [-1, 1]) shard(P(k * (0.35 + rand() * 0.5) * cw * 0.6, 1.2 + i * 0.75, cd * 0.62), V(k * 0.45, 0.75, 1), 0.7 + rand() * 0.5, 0.3, i < 1 ? mid : chest);
  const neckW = { chest: 0.4, neck: 0.6 }; core([[P(0, 4.0, 0.12), look.neck * 0.8, look.neck * 0.8, chest], [P(0, 5.3, 0.02), look.neck * 0.8, look.neck * 0.8, { neck: 0.6, head: 0.4 }]]);
  // A plain neck, and the ice of it is what glows: brightest round the middle, fading into the chest and the jaw.
  const round = (y, r, w) => ({ w, pts: Array.from({ length: 6 }, (_, i) => { const q = (i + 0.5) / 6 * 6.283; return P(Math.cos(q) * look.neck * r, y, 0.1 + Math.sin(q) * look.neck * r); }) });
  skin.loft([round(3.95, 1.34, chest), round(4.22, 1.2, neckW), round(4.5, 1.13, neckW), round(4.82, 1.1, neckW), round(5.08, 1.14, { neck: 1 })], (i, k) => spotColor('neckSpot', ([0.45, 0.9, 1, 0.75][i] - 0.07 * ((k + i) % 2)) * (k > 2 ? 0.55 : 1)));

  // Head: a block with a heavy brow over two deep-set eyes and a jaw that drops (the jaw and eyes hang separately). Built small round the neck joint, then scaled up.
  const N = j.neck, [fw, fd, fh] = look.head, h = (x, y, z) => N.clone().add(V(x, y, z)), W = { head: 1 }, from = skin.pos.length;
  slab([[h(0, 0.3, 0.12), fw * 0.92, fd * 0.86, W], [h(0, 0.92, 0.04), fw * 1.0, fd * 0.92, W], [h(0, fh * 0.84, 0.08), fw * 0.92, fd * 0.9, W], [h(0, fh, 0.14), fw * 0.52, fd * 0.5, W]], { n: 8, turn: 0.5, rough: 0.06 });
  slab([[h(0, -0.1, 0.12), fw * 0.66, fd * 0.6, W], [h(0, 0.6, 0.1), fw * 0.86, fd * 0.72, W]], { n: 6, turn: 0.5, rough: 0.05, color: DARK }); // the throat behind the jaw
  for (const k of [-1, 1]) {
    slab([[h(k * 0.03, 0.98, -fd * 1.12), 0.2, 0.17, W], [h(k * fw * 0.55, 1.18, -fd * 1.1), 0.24, 0.19, W], [h(k * fw * 1.12, 1.38, -fd * 0.62), 0.17, 0.13, W]], { n: 5, rough: 0.1, face: V(0, 1, 0) }); // brow, low in the middle: it scowls
    slab([[h(k * fw * 0.2, 0.52, -fd * 1.0), 0.14, 0.1, W], [h(k * fw * 0.72, 0.56, -fd * 0.96), 0.17, 0.14, W], [h(k * fw * 1.06, 0.72, -fd * 0.5), 0.13, 0.14, W]], { n: 5, rough: 0.1, face: V(0, 1, 0) }); // cheekbone
  }
  skin.spike([h(-0.15, 1.06, -fd * 1.0), h(0.15, 1.06, -fd * 1.0), h(0.2, 0.5, -fd * 0.96), h(-0.2, 0.5, -fd * 0.96)], h(0, 0.56, -fd * 1.36), W, C.mid); // nose
  icicles(h(-fw * 1.02, 1.24, -fd * 0.72), h(-fw * 0.8, 1.16, -fd * 0.94), 2, 0.28, W); icicles(h(fw * 0.8, 1.16, -fd * 0.94), h(fw * 1.02, 1.24, -fd * 0.72), 2, 0.28, W);
  if (look.name === 'Spire') for (const [x, z, l, a] of [[0, -0.15, 1.5, 0], [-0.36, 0.0, 1.05, -0.35], [0.38, 0.02, 1.2, 0.32], [-0.2, 0.36, 0.9, -0.2], [0.24, 0.34, 0.8, 0.25]]) shard(h(x, fh * 0.86, z), V(a, 1, z * 0.5), l, 0.27, W);
  if (look.name === 'Berg') slab([[h(0, fh * 0.8, 0.05), fw * 1.12, fd * 1.08, W], [h(0, fh * 1.0, 0.08), fw * 1.06, fd * 1.02, W], [h(0.05, fh * 1.26, 0.12), fw * 0.5, fd * 0.55, W]], { n: 9, rough: 0.12, color: C.snow });
  if (look.name === 'Tusk') for (const k of [-1, 1]) { slab([[h(k * fw * 0.86, 0.75, -fd * 0.2), 0.3, 0.3, W], [h(k * fw * 1.45, 0.6, -fd * 0.75), 0.25, 0.25, W], [h(k * fw * 1.6, 1.0, -fd * 1.5), 0.16, 0.16, W], [h(k * fw * 1.35, 1.65, -fd * 1.75), 0.03, 0.03, W]], { n: 5, rough: 0.05, color: C.pale }); shard(h(k * 0.3, fh * 0.9, 0.2), V(k * 0.4, 0.8, 0.9), 0.8, 0.26, W); }
  for (let i = from; i < skin.pos.length; i += 3) inHead(V().fromArray(skin.pos, i).sub(N)).add(N).toArray(skin.pos, i);

  for (const s of ['L', 'R']) {
    const k = s === 'L' ? -1 : 1, U = 'upperArm' + s, F = 'foreArm' + s, H = 'hand' + s, T = 'thigh' + s, S = 'shin' + s, X = 'foot' + s, J = (n) => j[n + s], sh = J('shoulder'), el = J('elbow'), wr = J('wrist'), at = (a, b, t) => a.clone().lerp(b, t), o = look.arm;
    core([[at(sh, el, -0.1), o * 0.6, o * 0.6, { chest: 0.6, [U]: 0.4 }], [at(sh, el, 0.3), o * 0.55, o * 0.55, { [U]: 1 }]]);
    core([[at(sh, el, 0.8), o * 0.55, o * 0.55, { [U]: 1 }], [at(el, wr, 0.2), o * 0.55, o * 0.55, { [F]: 1 }]]);
    slab([[at(sh, el, -0.16), o * 1.2, o * 1.3, { chest: 0.85, [U]: 0.15 }], [at(sh, el, 0.1), o * 1.75, o * 1.75, { chest: 0.6, [U]: 0.4 }], [at(sh, el, 0.34), o * 1.2, o * 1.25, { [U]: 1 }]], { n: 6 }); // shoulder boulder
    slab([[at(sh, el, 0.4), o * 0.98, o, { [U]: 1 }], [at(sh, el, 0.66), o * 1.08, o * 1.1, { [U]: 1 }], [at(sh, el, 0.98), o * 0.8, o * 0.85, { [U]: 1 }]]);
    slab([[at(el, wr, 0.02), o * 0.86, o * 0.9, { [F]: 1 }], [at(el, wr, 0.6), look.fist * 1.02, look.fist * 1.02, { [F]: 1 }], [at(el, wr, 0.95), look.fist * 0.72, look.fist * 0.74, { [F]: 0.8, [H]: 0.2 }]]);
    const top = at(sh, el, 0).add(V(0, 0.4, 0)), n = look.name === 'Spire' ? 4 : 2; for (let i = 0; i < n; i++) shard(top.clone().add(V(k * (i * 0.32 - 0.25), 0, (i % 2 - 0.5) * 0.7)), V(k * (0.35 + i * 0.22), 1, (i % 2 - 0.4) * 0.7), (look.name === 'Spire' ? 1.7 : 0.9) - i * 0.18 + rand() * 0.3, 0.3, { chest: 0.85, [U]: 0.15 });
    icicles(at(el, wr, 0.15).add(V(0, -o * 0.6, 0)), at(el, wr, 0.8).add(V(0, -look.fist * 0.7, 0)), 4, 0.75, { [F]: 1 });

    // Hand: a chipped palm, three blunt fingers and a thumb.
    const d = dir(j['fingers' + s].clone().sub(wr)), out = dir(d.clone().cross(V(0, 0, -1))); if (out.x * k < 0) out.negate();
    const g = Math.max(1, look.fist * 1.25), q = (a, b, c) => wr.clone().addScaledVector(d, a).addScaledVector(out, b).add(V(0, 0, -c)), wh = { [H]: 1 };
    slab([[q(-0.05, 0, 0), 0.24 * g, 0.36 * g, wh], [q(0.5 * g, 0, 0), 0.27 * g, 0.54 * g, wh], [q(0.88 * g, 0, 0), 0.22 * g, 0.5 * g, wh]], { n: 6, rough: 0.1, color: spotColor('hand' + s, 0.8) });
    const digit = (i, a, b, c, r) => { const A = `digit${s}${i}a`, B = `digit${s}${i}b`, l = (x, y, t) => x.clone().lerp(y, t); Object.assign(j, { [A]: a, [A + 'End']: b, [B]: b, [B + 'End']: c });
      slab([[l(a, b, -0.2), r, r, { [A]: 1 }], [l(a, b, 0.5), r * 1.12, r * 1.08, { [A]: 1 }], [l(a, b, 1), r * 0.95, r * 0.95, { [A]: 1 }]], { n: 5, rough: 0.08, color: spotColor('hand' + s, 0.9) }); slab([[l(b, c, -0.12), r * 0.98, r * 0.98, { [B]: 1 }], [l(b, c, 0.4), r, r, { [B]: 1 }], [l(b, c, 1), r * 0.42, r * 0.42, { [B]: 1 }]], { n: 5, rough: 0.08, color: spotColor('hand' + s, 1) }); };
    for (let i = 0; i < 3; i++) { const c = (0.35 - i * 0.35) * g, len = (i === 1 ? 0.56 : 0.5) * g; digit(i, q(0.8 * g, 0, c), q(0.8 * g + len, 0, c * 1.1), q(0.8 * g + len * 1.95, 0, c * 1.12), 0.165 * g); }
    digit(3, q(0.2 * g, -0.03, 0.34 * g), q(0.52 * g, -0.1, 0.72 * g), q(0.95 * g, -0.12, 0.92 * g), 0.175 * g);
    j['palm' + s] = { d, out, g };
    for (const e of [1, -1]) spot('hand' + s, at(el, wr, 0.84).addScaledVector(out, e * look.fist * 0.86), out.clone().multiplyScalar(e), d.clone().negate(), look.fist * 0.42, 0.52, { [F]: 1 }); // on both sides of the wrist, so a reaching hand shows one too

    const hip = J('hip'), kn = J('knee'), an = J('ankle'), l = look.leg;
    core([[at(hip, kn, 0.8), l * 0.5, l * 0.5, { [T]: 1 }], [at(kn, an, 0.2), l * 0.5, l * 0.5, { [S]: 1 }]]); core([[at(hip, kn, -0.05), l * 0.6, l * 0.6, { pelvis: 0.7, [T]: 0.3 }], [at(hip, kn, 0.2), l * 0.6, l * 0.6, { [T]: 1 }]]);
    slab([[at(hip, kn, 0.04), l * 0.95, l, { pelvis: 0.35, [T]: 0.65 }], [at(hip, kn, 0.36), l * 1.18, l * 1.22, { [T]: 1 }], [at(hip, kn, 0.95), l * 0.82, l * 0.86, { [T]: 1 }]], { n: 6 });
    slab([[at(kn, an, -0.09).add(V(0, 0, -l * 0.5)), l * 0.5, l * 0.42, { [T]: 0.4, [S]: 0.6 }], [at(kn, an, 0.12).add(V(0, 0, -l * 0.55)), l * 0.42, l * 0.4, { [S]: 1 }]], { n: 5 }); // knee cap
    slab([[at(kn, an, 0.03), l * 0.84, l * 0.9, { [S]: 1 }], [at(kn, an, 0.4), l * 1.0, l * 1.04, { [S]: 1 }], [at(kn, an, 0.94), l * 0.72, l * 0.78, { [S]: 0.7, [X]: 0.3 }]], { n: 6 });
    spot('calf' + s, at(kn, an, 0.6).add(V(0, 0, l * 0.93)), V(0, 0, 1), UP, l * 0.42, 0.78, { [S]: 1 });
    const f = (x, y, z) => an.clone().add(V(x * k, y, z)), wf = { [X]: 1 }, foot = (z, w, t) => ({ w: wf, pts: [[-w, -0.53], [-w * 0.85, t - 0.53], [w * 0.75, t - 0.53], [w, -0.53]].map(([x, y]) => f(x + 0.05, y, z)) });
    skin.loft([foot(0.72, l * 0.62, 0.5), foot(0, l * 0.8, 0.95), foot(-0.9, l * 0.95, 0.62)], () => C.mid);
    for (let i = 0; i < 3; i++) { const x = (i - 1) * l * 0.6, c = (z, w, t) => ({ w: wf, pts: [[-w, -0.53], [-w, t - 0.53], [w, t - 0.53], [w, -0.53]].map(([a, y]) => f(a + x + 0.05, y, z)) }); skin.loft([c(-0.8, l * 0.29, 0.5), c(-1.65 + Math.abs(i - 1) * 0.15, l * 0.2, 0.26)], () => C.mid); }
  }
  const neckSpot = P(0, 4.62, 0.11), clear = look.neck + 0.45; frost(skin, look, rng(look.seed + 1), (a, b, c) => [a, b, c].some((v) => v.distanceTo(neckSpot) < clear)); // no snow over the neck
  return { look, geometry: skin.geometry(), bind: j, at: { neckSpot: P(0, 4.62, 0.11), ...Object.fromEntries(['L', 'R'].map((s) => ['calf' + s, j['knee' + s].clone().lerp(j['ankle' + s], 0.6).add(V(0, 0, look.leg + 0.15))])) }, jaw: jaw(look), eyes: eyes(look) };
}

// The lower jaw, its mouth of light and both rows of icicle teeth, each built round the neck joint.
function jaw(look) {
  const [fw, fd] = look.head, rand = rng(look.seed + 5), low = new Skin(['a']), up = new Skin(['a']), w = { a: 1 }, L = maker(low, rand), U = maker(up, rand);
  L.slab([[V(0, -0.24, -fd * (0.08 + FACE.jut)), fw * 0.86 * FACE.jaw, fd * 0.9 * FACE.jaw, w], [V(0, 0.0, -fd * (0.04 + FACE.jut)), fw * FACE.jaw, fd * 0.96 * FACE.jaw, w], [V(0, 0.2, -fd * FACE.jut * 0.8), fw * 0.98 * FACE.jaw, fd * 0.94 * FACE.jaw, w]], { n: 8, turn: 0.5, rough: 0.06 }); // broad and square, and it sticks out past the face
  if (look.name === 'Berg') for (const k of [-1, 1]) L.shard(V(k * fw * 0.95, 0.1, -fd * (0.6 + FACE.jut)), V(k * 0.35, 1, -0.2), 0.52, 0.16, w, C.pale); // two stubby fangs up over the lip
  frost(low, look, rng(3), () => true); frost(up, look, rng(4), () => true);
  const teeth = (k, y, dy, n) => { for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n - 0.5) * 2.1; k.shard(V(Math.sin(a) * fw * 0.9, y, -Math.cos(a) * fd * (k === L ? 0.86 * FACE.jaw + FACE.jut * 0.8 : 1.1)), V(0, dy, 0), (k === L ? 0.26 : 0.36) + (Math.abs(i - (n - 1) / 2) === 2 ? 0.3 : (i % 2) * 0.1), 0.1, w, C.snow.clone().multiplyScalar(1.05)); } };
  teeth(L, 0.16, 1, 6); teeth(U, 0.56, -1, 9);
  U.slab([[V(0, 0.14, -fd * 0.24), fw * 0.92, fd * 0.8, w], [V(0, 0.54, -fd * 0.22), fw * 0.92, fd * 0.8, w]], { n: 8, turn: 0.5, rough: 0, color: DARK }); // the dark of the mouth behind the teeth
  const hole = new Skin(['a']); maker(hole, rand).slab([[V(0, 0, -fd * 0.2), fw * 0.84, fd * 0.64, w], [V(0, 1, -fd * 0.2), fw * 0.84, fd * 0.64, w]], { n: 8, turn: 0.5, rough: 0, color: C.dark.clone().multiplyScalar(0.7) });
  return { low: low.geometry(), up: up.geometry(), hole: hole.geometry() };
}
// Two big slots of light under the brow.
function eyes(look) {
  const [fw, fd] = look.head, s = new Skin(['a']), w = { a: 1 }, z = -fd * 1.0, back = (k) => V(k * 0.4, 0.8, 0.4);
  for (const k of [-1, 1]) { const p = (x, y, dz = 0) => V(k * x * fw, y, z + dz + x * 0.16), e = (x, y) => p(x, y - (y - 0.6 - x * 0.42) * (1 - FACE.slit), 0);
    s.patch([p(0.1, 0.72, 0.012), p(0.1, 1.02, 0.012), p(0.6, 1.2, 0.012), p(1.06, 1.34, 0.025), p(0.9, 1.0, 0.02), p(0.6, 0.86, 0.012)], w, C.deep.clone().multiplyScalar(0.42), back(k)); // the shadow under the brow, only above the eye, so nothing frames it
    s.patch([e(0.2, 0.62), e(0.19, 0.8), e(0.6, 1.0), e(0.93, 1.14), e(0.86, 0.94), e(0.6, 0.7)], w, spotColor('eyes'), back(k)); // two wedges, low at the nose and coming to a point at the temple, sunk under the brow
  }
  return s.geometry();
}

// The body cut up into the pieces it breaks into, each with the bone it hangs on: head, neck, arms and legs in halves, and the trunk in five.
const LUMP = (n) => (/^(head|neck)$/.test(n) ? n : /^(hand|digit|foreArm|fingers)/.test(n) ? 'foreArm' + n.match(/[LR]/)[0] : /^(shin|foot|calf)/.test(n) ? 'shin' + n.slice(-1) : n);
// The head comes without its face, which `headNow` adds the way it looks right then.
function slabs(m) {
  const out = new Map(), put = (key, bone, g, i) => { const o = out.get(key) || out.set(key, { bone, position: [], color: [], round: [] }).get(key); for (let k = i; k < i + 3; k++) for (const n of ['position', 'color', 'round']) { const a = g.attributes[n]; if (!a) continue; const v = [a.getX(k), a.getY(k), a.getZ(k)]; o[n].push(...v); } };
  const g = m.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, p = g.attributes.position;
  for (let i = 0; i < p.count; i += 3) { const sum = {}; for (let k = i; k < i + 3; k++) for (const [a, b] of [[si.getX(k), sw.getX(k)], [si.getY(k), sw.getY(k)]]) { const n = LUMP(BONES[a][0]); sum[n] = (sum[n] || 0) + b; } let bone = Object.entries(sum).sort((a, b) => b[1] - a[1])[0][0]; const x = p.getX(i) + p.getX(i + 1) + p.getX(i + 2); put(/^(chest|pelvis)$/.test(bone) ? bone + (x < 0) + (bone === 'chest' && p.getY(i) > m.bind.chest.y - 0.6) : bone, bone, g, i); }
  return [...out.values()].map((o) => { const geometry = new THREE.BufferGeometry(); for (const n of ['position', 'color']) geometry.setAttribute(n, new THREE.Float32BufferAttribute(o[n], 3)); geometry.computeVertexNormals(); geometry.computeBoundingSphere(); const s = geometry.boundingSphere; return { bone: o.bone, geometry, center: s.center.clone(), r: s.radius * 0.72 }; });
}

// The face of the cut: rings of clear ice, brighter toward the middle.
export function stump(r) {
  const s = new Skin(['a']), w = { a: 1 }, n = 6, ring = (k, y) => Array.from({ length: n }, (_, i) => { const q = (i + 0.5) / n * 6.283; return V(Math.cos(q) * r * k, y + Math.cos(q) * r * 0.3 * k, Math.sin(q) * r * k); }); const R = [ring(1.12, -0.35), ring(1.12, 0), ring(0.8, 0.03), ring(0.5, 0.05)], C4 = [C.mid, C.snow, C.pale];
  s.loft(R.map((pts) => ({ w, pts })), (i) => C4[i], { capStart: false, capEnd: false }); for (let k = 0; k < n; k++) s.patch([R[3][k], R[3][(k + 1) % n], V(0, 0.08, 0)], w, GLOW, V(0, -2, 0)); return s.geometry();
}

// A neck cut clean through: one flat, tilted face of pale ice with a crisp white edge, on what's left of the neck and the same again under the head.
const CUT = { lean: 0.45, flat: 0.15, steep: 0.75, up: -0.3, under: -1.05, sides: 16 }; // how steep when no blade did it, the least and the most when one did, and where the middle of each face is, from the neck joint
function cutFace(r, from, at, wide, lean = CUT.lean) { // from: where its sides start, at: the height of the middle of the face
  const pos = [], col = [], n = CUT.sides, p = (i, k, y) => { const q = i / n * Math.PI * 2; return V(Math.cos(q) * r * k, y ?? at + Math.cos(q) * r * k * lean, Math.sin(q) * r * k); }, tri = (c, ...v) => v.forEach((q, i) => { const k = c[i] || c; pos.push(q.x, q.y, q.z); col.push(k.r, k.g, k.b); });
  // Solid ice all the way through: sides in broken facets like the rest of the body, a thin bright edge, then a flat face that gets paler toward the middle.
  const mix = (a, b, k) => a.clone().lerp(b, k), side = GLASS ? [0.6, 0.6, 0.6, 0.6, 0.6] : [0.15, 0.6, 0.3, 0.85, 0], edge = 0.95, rim = mix(C.mid, C.pale, 0.55), heart = mix(C.pale, C.snow, 0.55);
  for (let i = 0; i < n; i++) { const quad = (c, a, b, d, e) => { tri(c, a, b, d); tri(c, a, d, e); }; tri(mix(C.deep, C.mid, side[i % 5]), p(i, wide, from), p(i + 1, wide, from), p(i + 1, 1)); tri(mix(C.deep, C.mid, side[(i * 2 + 1) % 5]), p(i, wide, from), p(i + 1, 1), p(i, 1)); quad(C.snow, p(i, 1), p(i + 1, 1), p(i + 1, edge), p(i, edge)); tri([rim, rim, heart], p(i, edge), p(i + 1, edge), V(0, at, 0)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}

// What you see inside the notch in a chipped neck: two faces of ice that meet deep in, lit red from there, with a broken pale edge.
const BITTEN = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
function notch(r) {
  const pos = [], col = [], n = 7, back = -0.12 * r, shades = [0xf08a80, 0x9c5570, 0xf6ecf2].map((c) => new THREE.Color(c)), wide = (d) => Math.sqrt(Math.max(0, r * r - d * d)), jag = (i) => 0.05 * ((i * 7) % 3 - 1);
  for (const up of [1, -1]) for (let i = 0; i < n; i++) {
    const side = (k) => -1 + 2 * k / n, row = [0, 0.8, 0.99, 1.13].map((u) => [i, i + 1].map((k) => { const s = side(k) * r * 0.97, out = Math.max(back, wide(s)), d = back + (out - back) * u; return V(s, up * (d - back) * BITE * 0.98 + (u ? jag(k) : 0), d); }));
    for (let k = 0; k < 3; k++) { const [a, b] = row[k], [c, d] = row[k + 1]; for (const v of [a, b, c, b, d, c]) { pos.push(v.x, v.y, v.z); const h = shades[k === 0 && (v === c || v === d) ? 1 : k]; col.push(h.r, h.g, h.b); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}

// Melting, the body goes soft: the back folds forward and to one side, and the arms hang straight down from it. Every part keeps its length.
const ARMS = ['elbow', 'wrist', 'fingers'], TOP = ['chest', 'neck', 'headTop', 'mouth', 'face', 'eyes', 'neckSpot'];
function slump(j, k) {
  const fold = (v, at, a) => v.sub(at).applyAxisAngle(V(-1, 0, 0), a).applyAxisAngle(V(0, 0, 1), a * 0.35).add(at), low = j.pelvis.clone();
  for (const n of ['waist', ...TOP, ...['L', 'R'].flatMap((s) => ['shoulder' + s, ...ARMS.map((a) => a + s)])]) if (j[n]) fold(j[n], low, 0.32 * k);
  const waist = j.waist.clone(); for (const n of [...TOP, ...['L', 'R'].flatMap((s) => ['shoulder' + s, ...ARMS.map((a) => a + s)])]) if (j[n]) fold(j[n], waist, 0.62 * k);
  for (const s of ['L', 'R']) { const was = ['shoulder', ...ARMS].map((n) => j[n + s].clone()); ARMS.forEach((n, i) => { const v = was[i + 1].clone().sub(was[i]), l = v.length(); j[n + s].copy(j[(i ? ARMS[i - 1] : 'shoulder') + s]).addScaledVector(v.divideScalar(l).lerp(V(0, -1, 0), 0.85 * k).normalize(), l); }); }
}

// Everything skinned to the bones that match `mine`, just as it stands, as a loose piece to throw.
export function pieceOf(body, group, mine, material, bone, gone = null) { // gone(i): whether that triangle is off already
  group.updateMatrixWorld(true); const mesh = body.mesh, g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, out = { position: [], color: [] }, v = V(); mesh.skeleton.update();
  for (let i = 0; i < si.count; i += 3) { let k = 0; for (let n = i; n < i + 3; n++) if (mine.test(body.parts[sw.getX(n) >= sw.getY(n) ? si.getX(n) : si.getY(n)][0])) k++; if (k < 3 || gone && gone(i)) continue; for (let n = i; n < i + 3; n++) { mesh.applyBoneTransform(n, v.fromBufferAttribute(g.attributes.position, n)); v.applyMatrix4(mesh.matrixWorld); out.position.push(v.x, v.y, v.z); out.color.push(g.attributes.color.getX(n), g.attributes.color.getY(n), g.attributes.color.getZ(n)); } }
  const geometry = new THREE.BufferGeometry(); for (const n in out) geometry.setAttribute(n, new THREE.Float32BufferAttribute(out[n], 3)); geometry.computeVertexNormals(); geometry.computeBoundingSphere(); const { center, radius } = geometry.boundingSphere;
  return { bone, geometry, material, matrix: new THREE.Matrix4(), center: center.clone(), r: radius * 0.6 };
}

// How far the new giants' jaw swings, drops and slides out when it's wide open, and how far the head goes back to show it.
const JAW = { turn: 0.68, drop: 0.44, out: 0.34, tip: 0.34 };
// A cut-off hand or foot, this long before it's back: a small one swells out of the stump, trembling, so you can see which limb is next.
export const bud = (left, now) => { const u = clamp01(1 - left / GIANT.buds); return u <= 0 ? 0 : (0.2 + 0.52 * u) * (1 + 0.1 * Math.sin(now * 34) * u); };
export class GiantArt {
  constructor(scene, id = 0, warrior = false, made = null) { // made: a model of its own, for the ones that aren't one of the six
    const i = id % LOOKS.length, n = i + (warrior ? LOOKS.length : 0), m = made || cache[n] || (cache[n] = warrior ? buildNorse(i) : build(LOOKS[i])); this.scene = scene; this.model = m; this.norse = warrior; // the warriors wear a helmet, the others are bare
    this.material = m.material ? m.material() : ice(GLASS && !m.plain); limbs(m.geometry, BONES.map(([n]) => n)); this.body = new Body(m.geometry, this.material, BONES, m.bind); this.group = this.body.group; scene.add(this.group);
    const on = (g) => { const q = new THREE.Mesh(g, this.material); q.castShadow = q.receiveShadow = true; this.skull.add(q); return q; }; this.skull = this.body.attach('head', new THREE.Group(), m.bind.neck.clone().add(inHead(V()))); this.skull.scale.set(FACE.big, FACE.big * FACE.tall, FACE.big); // the jaw and eyes are built small, like the head
    this.low = on(m.jaw.low); this.up = on(m.jaw.up); this.hole = on(m.jaw.hole); if (m.jaw.line) { this.line = on(m.jaw.line); this.fangs = on(m.jaw.fangs); this.low.add(this.fangs); this.low.frustumCulled = this.hole.frustumCulled = false; } if (m.guard) { this.guard = on(whole(m.guard)); this.hair = on(m.open.hair); this.hair.visible = false; } this.armor = {}; for (const n in m.armor || {}) this.armor[n] = m.armor[n].map((p) => { const q = this.body.attach(p.bone, new THREE.Mesh(whole(p), this.material), p.at); q.castShadow = q.receiveShadow = true; return q; }); this.eyes = on(m.eyes); if (m.lids) this.lids = on(m.lids); this.clean = cutIce(this.material); this.stump = this.body.attach('neck', new THREE.Mesh(cutFace(m.look.neck * 1.12, -1.5, CUT.up, 1.12), this.clean), m.bind.neck); this.stump.visible = false; this.stubs = Object.fromEntries(['L', 'R'].map((s) => { const q = this.body.attach('foreArm' + s, new THREE.Mesh(stump(m.look.fist * 0.68), this.material), m.bind['elbow' + s].clone().lerp(m.bind['wrist' + s], 0.97)); q.quaternion.setFromUnitVectors(UP, dir(m.bind['wrist' + s].clone().sub(m.bind['elbow' + s]))); q.visible = false; return [s, q]; })); this.soles = Object.fromEntries(['L', 'R'].map((s) => { const kn = m.bind['knee' + s], an = m.bind['ankle' + s], q = this.body.attach('shin' + s, new THREE.Mesh(stump(m.look.leg * 0.7), this.material), kn.clone().lerp(an, 0.93)); q.quaternion.setFromUnitVectors(UP, dir(an.clone().sub(kn))); q.visible = false; return [s, q]; })); this.feet = { L: 1, R: 1 }; this.ends = {}; this.roared = 9; this.lift = 0; this.cracks = []; this.lit = 1; this.shut = 0; this.bind = m.bind; this.halos = new Halos(); this.spots = SPOTS.map((n) => (this.guard && n === 'neckSpot' ? 0 : 1)); this.bared = 9; scene.add(this.halos.points); this.fingers = { L: { grip: 0, open: 0, curl: 0.4 }, R: { grip: 0, open: 0, curl: 0.4 } };
  }

  // A single cut takes a bite out of the neck where it landed, and it stays. `a` is which side, round the neck from its right.
  chip(a) {
    const u = this.material.userData, r = this.model.look.neck * 1.12, at = V(0, 4.56, 0.1).add(this.model.bind.pelvis); u.bite.value.set(at.x, at.y, at.z, r); u.biteWay.value.set(Math.cos(a), Math.sin(a));
    this.bitten = this.body.attach('neck', new THREE.Mesh(notch(r * 0.94), BITTEN), at); this.bitten.rotation.y = Math.PI / 2 - a; this.crack(0, 'neckSpot', 2.9, 0.12);
  }
  // Turns a hand and folds its fingers: open and spread as it reaches, shut round you when it has you.
  hand(t, s, j, dt, now) { // now: the giant's own clock, between steps
    const m = this.bind['palm' + s], f = this.fingers[s], has = t.holding && t.holding.side === s, dropped = has && t.state === 'eat' && t.eatAt - t.t < EAT.drop, held = has && !dropped, out = held && !!t.holding.player.grabbed?.chop, reach = !held && t.reaching === s && !t.stone, fist = t.stone && t.attack?.strike && t.attack.side === s, hurt = t.injured[s] > 0 || t.dead, near = (n, to, k) => { f[n] += (to - f[n]) * (1 - (1 - k) ** (dt * 60)); }, let_ = this.sprung && this.sprung.s === s && this.sprung.left > 0, free = let_ || dropped || out; if (let_) { this.sprung.left -= dt; if (!out) f.grip = 0; } f.loose = out ? Math.min(t.holding.player.grabbed.chop.cut ? 1 : 0.42, (f.loose || 0) + dt / 0.14) : 0; // forced half open, the fingers stay round her legs until she takes the hand off
    near('grip', held ? 1 : 0, held ? 0.22 : 0.15); f.shut = held ? now : dropped ? 9 : 0; near('open', free ? 1.5 : reach ? 1 : 0, free ? 0.6 : 0.2); near('curl', fist ? 1.25 : hurt ? 0.95 : t.loose ? 0.68 : 0.45, 0.12);
    const H = this.body.bones['hand' + s].matrix, wrist = j['wrist' + s], q = new THREE.Quaternion().setFromRotationMatrix(H), one = V(1, 1, 1), size = V(1, 1, 1).multiplyScalar(1 - 0.16 * f.grip - 0.08 * Math.sin(Math.PI * clamp01((f.shut - 0.28) / 0.2))), row0 = dir(V(0, 0, -1).addScaledVector(m.d, m.d.z)), palm0 = m.out.clone().negate(), at = wrist.clone();
    if (f.grip > 0.01) { // the knuckles stand up in line with your body, so the fingers go round you
      const d = dir(j['fingers' + s].clone().sub(wrist).multiply(V(1, 0.25, 1))), row = dir(V(0, 1, 0).addScaledVector(d, -d.y)), side = row.clone().cross(d), palm = side.dot(palm0.clone().applyQuaternion(q)) < 0 && Math.abs(d.x) > 0.7 ? side : side, basis = (a, b, c) => new THREE.Matrix4().makeBasis(a, b, c);
      const flip = row0.clone().cross(m.d).dot(palm0) < 0 ? -1 : 1, to = new THREE.Quaternion().setFromRotationMatrix(basis(d, row, palm).multiply(basis(m.d, row0, palm0.clone().multiplyScalar(flip)).transpose())), p = palm0.clone().applyQuaternion(to);
      q.slerp(to, f.grip); const you = wrist.clone().lerp(j['fingers' + s], 0.6); at.lerp(you.addScaledVector(d, -0.5 * m.g).addScaledVector(p, -0.2 * m.g - 0.24), f.grip);
    }
    const lies = !held && j['palm' + s]; f.lies = (f.lies || 0) + ((lies ? 1 : 0) - (f.lies || 0)) * (1 - Math.exp(-dt * 9)); if (lies) f.on = f.on && f.lies > 0.05 ? dir(f.on.lerp(lies, 1 - Math.exp(-dt * 12))) : lies.clone(); const flat = Math.max(!lies && !held && t.pose['flat' + s] || 0, f.on ? f.lies : 0); f.guard = (f.guard || 0) + ((!held && t.cover && t.cover.front && t.cover.side === s ? 1 : 0) - (f.guard || 0)) * (1 - Math.exp(-dt * 8)); const over = Math.max(flat, f.guard); if (over > 0.01) { // the hand turned so its palm lies on something: the ground, or his own throat
      const guard = f.guard > flat, across = dir(j.shoulderL.clone().sub(j.shoulderR)).multiplyScalar(s === 'L' ? -1 : 1), d = guard ? dir(across.clone().add(V(0, 0.3, 0))) : dir(j['fingers' + s].clone().sub(wrist)), to = guard ? V(0, 1, 0).cross(across).multiplyScalar(s === 'L' ? -1 : 1) : lies || f.lies > 0.01 && f.on ? f.on.clone() : V(0, -1, 0), palm = dir(to.addScaledVector(d, -to.dot(d))), row = palm.clone().cross(d);
      const basis = (a, b, c) => new THREE.Matrix4().makeBasis(a, b, c), way = row0.clone().cross(m.d).dot(palm0) < 0 ? 1 : -1;
      q.slerp(new THREE.Quaternion().setFromRotationMatrix(basis(d, row, d.clone().cross(row)).multiply(basis(m.d, row0.clone().multiplyScalar(way), m.d.clone().cross(row0.clone().multiplyScalar(way))).transpose())), over); near('curl', guard ? 0.12 : 0.08, 0.3 * over); near('open', guard ? 0 : 0.8, 0.2 * over);
    }
    const tied = lies ? 0 : !held && t.pose['flat' + s] || 0; if (tied < 0.99) { // the palm turns with the forearm, and no further round than a forearm goes
      const fore = dir(wrist.clone().sub(j['elbow' + s])), upper = dir(j['elbow' + s].clone().sub(j['shoulder' + s])), flatOn = (v) => v.addScaledVector(fore, -v.dot(fore)), mid = upper.clone().cross(fore).multiplyScalar(s === 'L' ? 1 : -1), palm = flatOn(palm0.clone().applyQuaternion(q));
      if (mid.length() > 0.25 && palm.length() > 0.35) { const a = Math.atan2(mid.clone().cross(palm).dot(fore), mid.dot(palm)), much = Math.max(0, Math.abs(a) - 1.75) * clamp01((mid.length() - 0.25) / 0.15) * (1 - tied); if (much > 0) q.premultiply(new THREE.Quaternion().setFromAxisAngle(fore, -Math.sign(a) * much)); }
    }
    if (held) { this.heave = Math.max(0, (this.heave || 0) - 4.2 * dt); this.lift += (this.heave - this.lift) * (1 - Math.exp(-18 * dt)); at.y += 0.13 * this.lift; at.x += 0.05 * this.lift * Math.sin(now * 13); } // each tug swells and dies down, however fast they come
    const gone = t.severed && t.severed[s]; if (gone && (f.whole ?? 1) > 0.5 && !this.ends['hand' + s]) this.cutOff('hand', s, t.cuts[`hand${s}`], false); f.whole = gone ? t.dead ? f.whole ?? 0 : bud(t.injured[s], now) : Math.min(1, (f.whole ?? 1) + dt / 0.5); this.stubs[s].visible = f.whole < 1; this.end('hand', s, f.whole, gone && !t.dead ? t.injured[s] : null); if (!this.ends['hand' + s]) size.multiplyScalar(Math.max(1e-4, smooth(f.whole))); // cut off, then grown back out of the stump
    H.compose(at, q, size); // a little tighter as it squeezes, so your head and your boots both stick out
    const w0 = this.bind['wrist' + s], step = new THREE.Matrix4(), turn = new THREE.Quaternion(), aim = (a, spread) => m.d.clone().multiplyScalar(Math.cos(a)).addScaledVector(palm0, Math.sin(a)).addScaledVector(row0, spread).normalize();
    for (let i = 0; i < 4; i++) {
      const A = `digit${s}${i}a`, B = `digit${s}${i}b`, thumb = i === 3, shut = held ? (1 - f.loose) * (1 - 0.32 * (this.force || 0) * (0.7 + 0.3 * Math.sin(now * 31 + i))) * smooth((f.shut - 0.03 - (thumb ? 3 : i) * 0.055) / 0.11) : Math.max(clamp01(f.grip * 1.75 - (thumb ? 0.75 : i * 0.25)), t.fists?.[s] || 0), a0 = dir(this.bind[B].clone().sub(this.bind[A])), b0 = dir(this.bind[B + 'End'].clone().sub(this.bind[B])), sp = (1 - i) * (0.06 + 0.3 * f.open);
      const c = lerp(lerp(f.curl, -0.22, f.open), 1.25, shut), e = lerp(lerp(f.curl * 1.9, 0.25, f.open), 2.75, shut);
      const a1 = thumb ? dir(aim(lerp(0.5, 1.45, shut), lerp(lerp(0.9, 1.7, f.open), 0.12, shut))) : aim(c, sp), b1 = thumb ? dir(aim(lerp(0.6, 0.55, shut), lerp(lerp(0.5, 1.3, f.open), 0.05, shut))) : aim(e, sp * 0.7);
      const M = this.body.bones[A].matrix.copy(H).multiply(step.compose(this.bind[A].clone().sub(w0), turn.setFromUnitVectors(a0, a1), one)), mid = this.bind[A].clone().sub(w0).add(this.bind[B].clone().sub(this.bind[A]).applyQuaternion(turn));
      this.body.bones[B].matrix.copy(H).multiply(step.compose(mid, turn.setFromUnitVectors(b0, b1), one));
    }
  }
  // Jaw wide, chest up, head back. Never when it is dying: that is silent.
  roar(quiet = false) { this.roared = 0; this.hush = quiet; } // quiet: hardly any breath, so you can see its face
  // You heaved at its fingers.
  tug() { this.heave = 1; }
  // A crack that runs out from a joint. Slots: 0 the neck, 1 the third eye or the neck as he bursts, 2 the leg, 3 and 4 the hands.
  crack(slot, joint, reach, time) { const end = /^(ankle|wrist)([LR])$/.exec(joint), e = end && this.ends[(end[1] === 'ankle' ? 'foot' : 'hand') + end[2]]; /* out from a cut */ this.cracks[slot] = { at: e ? e.c : this.bind[joint], reach, time, age: 0 }; }
  // Every limb gone and then the neck: nothing comes off. Cracks run out of his neck and all the way down him, the light in him climbs, and then he bursts (render.js).
  torture(t) { this.rank = 'tortured'; this.spots[SPOTS.indexOf('neckSpot')] = 0; this.crack(1, 'neckSpot', 34, RANK.torture * 0.92); this.still = {}; for (const k in t.local) this.still[k] = t.local[k].clone(); }
  // How it goes: 'melted', 'iced' or 'shattered', from the plainest cut to the best one.
  // `from` is where you're seen from: the cut slopes that way on both halves, so you see both faces.
  // The way a slash went through his neck (`cuts.neck`, ../cuts.js) as the neck is modeled: which way it slants, and how much.
  slashed(n) { const b = this.body, i = BONES.findIndex(([k]) => k === 'neck'), q = n.clone().transformDirection(b.bones.neck.matrix.clone().multiply(b.mesh.skeleton.boneInverses[i]).invert()); return { turn: Math.atan2(q.z, -q.x), lean: q.y > 0.05 ? Math.hypot(q.x, q.z) / q.y : 9 }; }
  die(rank, t, from = this.group.position) {
    this.off = this.slabs().find((s) => s.bone === 'head'); this.headless = this.stump.visible = true; // `off` is the head, for whoever throws it
    const at = this.bind.neck, r = this.model.look.neck, way = from.clone().sub(this.group.position).setY(0).applyAxisAngle(UP, -this.group.rotation.y), to = t.cuts?.neck ? this.slashed(t.cuts.neck) : null, clear = to && to.lean >= CUT.flat, turn = clear ? to.turn : way.length() > 0.1 ? Math.atan2(way.z, -way.x) : 0, lean = to ? Math.min(CUT.steep, Math.max(CUT.flat, to.lean)) : CUT.lean; this.stump.rotation.y = turn; if (to) { this.stump.geometry.dispose(); this.stump.geometry = cutFace(r * 1.12, -1.5, CUT.up, 1.12, lean); }
    this.off.cap = { geometry: cutFace(r * 1.1, 0.4, CUT.under, 1, lean).rotateY(to ? turn : turn + Math.PI).translate(at.x, at.y, at.z), material: cutIce(this.off.material = loose(this.material, 2.2)) }; const cut = this.material.userData, up = V(-lean, 1, 0).applyAxisAngle(UP, turn).normalize(); cut.cut.value.set(up.x, up.y, up.z, r * 1.7); cut.cutAt.value.copy(at).add(V(0, CUT.up - 0.12, 0)); SPOTS.forEach((n, i) => { if (n === 'neckSpot') this.spots[i] = 0; }); // the eyes go out with the rest of its light
    this.rank = rank; if (this.bitten) { this.bitten.visible = false; this.material.userData.bite.value.w = 0; } if (rank === 'killed') this.cracks[0] = null; else if (rank === 'shattered' || rank === 'pulverized') this.crack(0, 'neckSpot', 30, 0.2);
    if (rank !== 'shattered' && rank !== 'pulverized') { this.still = {}; for (const k in t.local) this.still[k] = t.local[k].clone(); }
  }
  // The head with everything on it exactly as it was last drawn: jaw, teeth, eyes, lids, hair, beard. Mike: "it should be frozen in the state that it was in right before they got you. Like, if his mouth is open".
  // `turn` is where the head is. `face`: the parts that aren't ice, like the ball of a third eye.
  headNow(head, turn) {
    const back = turn.clone().invert(), all = { position: [], color: [] }, face = [], seen = (o) => { for (; o !== this.skull; o = o.parent) if (!o.visible) return false; return true; };
    const add = (g, to) => { const n = g.index ? g.toNonIndexed() : g, at = n.attributes.position, v = V(); for (let i = 0; i < at.count; i++) { v.fromBufferAttribute(at, i); if (to) v.applyMatrix4(to); all.position.push(v.x, v.y, v.z); } all.color = all.color.concat(Array.from(n.attributes.color.array)); };
    add(head); this.skull.traverse((o) => { if (!o.isMesh || !seen(o)) return; const to = back.clone().multiply(o.matrixWorld); if (o.material === this.material) add(o.geometry, to); else face.push({ geometry: o.geometry.clone().applyMatrix4(to), material: o.material.clone() }); });
    const geometry = new THREE.BufferGeometry(); for (const n in all) geometry.setAttribute(n, new THREE.Float32BufferAttribute(all[n], 3)); geometry.computeVertexNormals(); geometry.computeBoundingSphere(); const { center, radius } = geometry.boundingSphere; return { geometry, face, center, r: radius * 0.72 };
  }
  // Where each piece of the body is right now.
  slabs() {
    this.group.updateMatrixWorld(true); const M = this.model, list = (M.slabs || (M.slabs = slabs(M))).filter((s) => !(this.headless && s.bone === 'head') && !this.past(s.bone)), bones = this.body.mesh.skeleton;
    return list.map((s) => { const i = BONES.findIndex(([n]) => n === s.bone), matrix = this.group.matrixWorld.clone().multiply(this.body.bones[s.bone].matrix).multiply(bones.boneInverses[i]); const o = s.bone === 'head' ? this.headNow(s.geometry, matrix) : s; return { bone: s.bone, geometry: o.geometry, face: o.face, material: this.material, matrix, center: o.center.clone().applyMatrix4(matrix), r: o.r }; }).concat(Object.keys(this.armor).filter((n) => this.wears(n)).flatMap((n) => this.armor[n].map((m) => { const b = m.geometry.boundingSphere || (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere), matrix = m.matrixWorld.clone(); return { bone: 'armor', geometry: m.geometry, material: this.material, matrix, center: b.center.clone().applyMatrix4(matrix), r: b.radius * 0.7 }; })));
  }
  // Whether a bone is past where its limb was cut.
  past(bone) { for (const key in this.ends) { const e = this.ends[key], all = (key[0] === 'f' ? ['thigh', 'shin', 'foot'] : ['upperArm', 'foreArm', 'hand']).map((n) => n + key.slice(-1)), i = all.indexOf(bone); if (i > all.indexOf(e.bone)) return true; } return false; }
  // A foot that's been cut off isn't drawn until it grows back out of the stump.
  foot(t, s, dt) {
    if (t.footless && t.footless[s] && this.feet[s] > 0.5 && !this.ends['foot' + s]) this.cutOff('foot', s, t.cuts['foot' + s], false);
    const k = this.feet[s] = t.footless && t.footless[s] ? t.dead ? this.feet[s] : bud(t.injured.knee - GIANT.footGrows, t.time || 0) : Math.min(1, this.feet[s] + dt / 0.5); this.soles[s].visible = k < 1; this.end('foot', s, k, t.footless && t.footless[s] && !t.dead ? t.injured.knee - GIANT.footGrows : null);
    if (k < 1 && !this.ends['foot' + s]) this.body.bones['foot' + s].matrix.scale(V(1, 1, 1).multiplyScalar(Math.max(1e-4, smooth(k))));
  }
  // Whether this one was still on when it got cut.
  whole(part, s) { return part === 'foot' ? this.feet[s] > 0.5 : (this.fingers[s].whole ?? 1) > 0.5; }
  // The hand or foot as it is right now, as a piece of its own to throw. The rules take it off, and then it isn't drawn here until it grows back.
  // Where it's cut is on him (`cuts`, ../cuts.js). `cut`: that, or null for one that only happened. `piece` false: it came off where nobody was looking, as when a replay starts later, so only the stump is made.
  cutOff(part, s, cut = null, piece = true) {
    const key = part + s, i = KEYS.indexOf(key), u = cut ? cut.u : CHOP.plain[part], up = u <= 1, [j0, j1, j2] = CHAIN[part].map((n) => this.bind[n + s]), [A, B] = up ? [j0, j1] : [j1, j2], bone = (part === 'foot' ? (up ? 'thigh' : 'shin') : up ? 'upperArm' : 'foreArm') + s, axis = dir(B.clone().sub(A));
    this.group.updateMatrixWorld(true); const b = this.body.parts.findIndex(([n]) => n === bone), turn = new THREE.Matrix4().multiplyMatrices(this.group.matrixWorld, this.body.bones[bone].matrix).multiply(this.body.mesh.skeleton.boneInverses[b]), yaw = this.group.rotation.y;
    const n = !cut ? null : piece ? cut.n.clone().applyAxisAngle(UP, yaw).transformDirection(turn.clone().invert()) : cut.n.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(cut.axis, axis)), p = n ? { c: A.clone().lerp(B, up ? u : u - 1), axis, n: upright(n, axis) } : plane(A, B, up ? u : u - 1), root = j0.clone().sub(p.c); if (!up) this.clear(p, root); past(this.body.mesh.geometry, i + 1, p, axis); const off = sever(this.body.mesh, i + 1, p, piece);
    if (part === 'foot') this.feet[s] = 0; else this.fingers[s].whole = 0; if (!off) return null;
    this.drop(key); const q = new THREE.SkinnedMesh(off.stub, this.clean); q.frustumCulled = false; q.receiveShadow = true; q.bind(this.body.mesh.skeleton, new THREE.Matrix4()); this.group.add(q); this.ends[key] = { q, bone, ...p, knee: up ? B.distanceTo(p.c) : 0, past: 0, long: B.distanceTo(p.c) + (up ? j1.distanceTo(j2) : 0) }; this.body.mesh.customDepthMaterial = this.shade ||= shadeOf(this.material); this.end(part, s, 0, 9); if (!piece) return null;
    const { center, radius } = off.geometry.boundingSphere, out = p.n.clone().transformDirection(turn); return { bone: key, geometry: off.geometry, material: this.material, matrix: new THREE.Matrix4(), center: center.clone(), r: Math.min(2.6, radius * 0.6), cap: { geometry: off.face, material: this.clean }, out, at: off.at };
  }
  // An elbow is bent at rest too: a steep cut below it mustn't come out through the upper arm. `root`: from the cut to the shoulder.
  clear(p, root) { const clear = this.norse ? 1.7 : 0.9, away = dir(root.clone().negate()); for (let k = 0; k < 12 && root.dot(p.n) > -clear; k++) p.n.lerp(away, 0.15).normalize(); }
  // The cut end of an arm or leg. It stays flat until just before the new hand or foot, then the arm grows out to where that buds. `left`: seconds until it's all back, or null when nothing's growing.
  end(part, s, k, left) {
    const e = this.ends[part + s]; if (!e) return; const i = KEYS.indexOf(part + s), { limb, limbAt } = this.material.userData; if (left !== null) e.out = regrown(left - GIANT.buds); if (left === null && k > 0) e.out = 1;
    if (e.knee && e.out < 1 && e.out * (e.long + 0.1) > e.knee) { this.bend(part, s); return this.end(part, s, k, left); }
    const far = e.out * (e.long + 0.1) - e.past, on = e.out < 1; if (far > 0 && on) { const off = sever(this.body.mesh, i + 1, { c: e.c.clone().addScaledVector(e.axis, far), n: e.n }, false); if (off) { e.q.geometry.dispose(); e.q.geometry = off.stub; } } /* an arm gets thinner on the way down, so the end is made anew for the moment it grows */ limb.value[i].set(e.n.x, e.n.y, e.n.z, far * e.n.dot(e.axis)); limbAt.value[i].set(e.c.x, e.c.y, e.c.z, on ? 1 : 0);
    if (on) (part === 'foot' ? this.soles : this.stubs)[s].visible = false; else { this.drop(part + s); if (!Object.keys(this.ends).length) delete this.body.mesh.customDepthMaterial; }
  }
  // Grown out as far as the elbow or the knee, which is bent, the end goes on along the part below: a new end for it, straight across.
  bend(part, s) {
    const e = this.ends[part + s], [j0, j1, j2] = CHAIN[part].map((n) => this.bind[n + s]), axis = dir(j2.clone().sub(j1)), c = j1.clone().addScaledVector(axis, 0.12), p = { c, n: axis.clone() }; this.clear(p, j0.clone().sub(c)); const off = sever(this.body.mesh, KEYS.indexOf(part + s) + 1, p, false); e.past = e.knee + 0.12; e.knee = 0; if (!off) return;
    e.q.geometry.dispose(); e.q.geometry = off.stub; Object.assign(e, { bone: (part === 'foot' ? 'shin' : 'foreArm') + s, ...p, axis });
  }
  drop(key) { const e = this.ends[key]; if (!e) return; e.q.removeFromParent(); e.q.geometry.dispose(); delete this.ends[key]; }
  // Where a hand or foot was, and which way is out of the stump.
  stubAt(part, s) { const e = this.ends[part + s]; if (e) { const at = this.on(e.bone, e.c); return { at, way: dir(this.on(e.bone, e.c.clone().add(e.n)).sub(at)) }; } const [bone, from, to] = part === 'foot' ? ['shin', 'knee', 'ankle'] : ['foreArm', 'elbow', 'wrist'], at = this.on(bone + s, this.bind[to + s]); return { at, way: dir(at.clone().sub(this.on(bone + s, this.bind[from + s]))) }; }
  // It has swallowed you: the mouth shuts, a lump goes down the throat, and its head comes back down.
  swallow() { this.gulp = 0; }
  // Where you go in.
  get throat() { return this.on('head', this.bind.neck.clone().add(inHead(V(0, 0.5, -this.model.look.head[1] * 0.3)))); }
  // Where the head was, and which way is up out of the neck.
  get cut() { return { at: this.on('neck', this.bind.neck), way: dir(this.on('neck', this.bind.neck.clone().add(V(0, 1, 0))).sub(this.on('neck', this.bind.neck))) }; }
  // The helmet, as loose pieces to throw. After this the neck is bare and glows.
  bareHead() { this.guard.visible = false; this.hair.visible = true; this.eyes.geometry = this.model.open.eyes; }
  breakHelmet() {
    if (!this.guard || !this.guard.visible) return []; this.group.updateMatrixWorld(true); this.bareHead(); this.bared = 0; const matrix = this.guard.matrixWorld.clone(), size = matrix.getMaxScaleOnAxis();
    return this.model.guard.pieces.map((p) => ({ geometry: p.geometry, material: this.material, matrix, center: p.center.clone().applyMatrix4(matrix), r: p.r * size * 0.6 }));
  }
  // Armor that's been hit, and holds, shows its cracks from then on.
  crackArmor(worn) { if (worn.helmet) this.guard.geometry = this.model.guard.geometry; for (const n in this.armor) if (worn[n]) this.armor[n].forEach((m, k) => { m.geometry = this.model.armor[n][k].geometry; }); }
  // The armor of one arm or leg, as loose pieces. The limb under it glows from then on.
  wears(part) { return !!this.armor[part] && this.armor[part][0].visible; }
  breakArmor(part) {
    if (!this.wears(part)) return []; this.group.updateMatrixWorld(true); const s = part.slice(-1), i = SPOTS.indexOf((part.startsWith('arm') ? 'hand' : 'calf') + s); this.spots[i] = 0;
    return this.armor[part].flatMap((m, k) => { m.visible = false; const matrix = m.matrixWorld.clone(), size = matrix.getMaxScaleOnAxis(); return this.model.armor[part][k].pieces.map((p) => ({ geometry: p.geometry, material: this.material, matrix, center: p.center.clone().applyMatrix4(matrix), r: p.r * size * 0.6 })); });
  }
  // You broke free: the fingers fly open.
  letGo(s) { this.sprung = { s, left: 0.5 }; }
  // The warning before a bite: the whole jaw swings down from below the ears, and slides down and forward so it clears the neck. The inside stretches between the lips.
  gapeWide(g) {
    const H = this.model.look.head[1], turn = JAW.turn * g, c = Math.cos(turn), s = -Math.sin(turn), hy = 0.45, hz = -0.05 * H, move = (y, z) => [hy + (y - hy) * c - (z - hz) * s - JAW.drop * g, hz + (y - hy) * s + (z - hz) * c - JAW.out * H * g];
    this.low.rotation.x = -turn; [this.low.position.y, this.low.position.z] = move(0, 0); this.hole.visible = g > 0.02; this.line.visible = g < 0.03;
    const was = this.inside || (this.inside = (this.hole.geometry = this.hole.geometry.clone()).attributes.position.array.slice()); if (g === this.wide) return; this.wide = g; const p = this.hole.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = was[i * 3], h = was[i * 3 + 1], z = was[i * 3 + 2], [y, q] = move(0.3, z), wide = 1 + 0.08 * g; // rows: the jaw's, the middle, which hollows inward, and the head's
      if (h > 0.9) p.setXYZ(i, x, 0.42, z); else if (h < 0.1) p.setXYZ(i, x * wide * 0.96, y, q); else p.setXYZ(i, x * lerp(1, 0.95, g), (0.42 + y) / 2, lerp(z, (z + q) / 2 + 0.2 * H * (z < -0.5 * H ? 1 : 0), g)); }
    const long = clamp01((g - 0.12) * 1.6); for (const [n, at] of [[this.up, 0.42], [this.fangs, 0.32]]) { n.visible = long > 0; n.scale.y = Math.max(0.01, long); n.position.y = at * (1 - n.scale.y); } this.low.scale.x = 1 + 0.08 * g; // the teeth draw back before the lips meet
    p.needsUpdate = true; this.hole.geometry.computeVertexNormals();
  }
  update(t, alpha, dt = 1 / 60) {
    this.bared += dt; if (this.guard) { if (this.guard.visible && !t.helmet) this.bareHead(); if (t.worn) this.crackArmor(t.worn); } for (const n in this.armor) if (this.wears(n) && !t.armor[n]) this.armor[n].forEach((m) => { m.visible = false; }); if (t.chipped && !this.bitten) this.chip(t.chipped.a); this.hurt = Math.min(1, (this.hurt || 0) + (t.chipped ? dt / 0.35 : 0)); this.material.userData.hurt.value = this.hurt;
    const j = {}, melt = this.rank === 'melted' ? clamp01((t.deadFor - 0.2) / 2.5) : 0, sag = melt * melt * (3 - 2 * melt); this.melt = sag; this.sunk = 14.5 * melt ** 1.7; // how far it has gone down into its own puddle, feet first, keeping its size
    for (const k in t.local) { j[k] = this.still ? this.still[k].clone() : (t.prevLocal[k] || t.local[k]).clone().lerp(t.local[k], alpha); const stiff = this.rank === 'iced' || this.rank === 'killed'; if (stiff && (t.downAs === 'snow' || t.downAs === 'back')) continue; /* it stays stuck in its hole, or lies as it lay */ if (stiff && t.downAs) { const v = j[k], a = t.pose.fall * 1.1 * (t.pose.pelvisX < 0 ? 1 : -1), { x, y } = v; v.x = x * Math.cos(a) - y * Math.sin(a); v.y = Math.max(0.3, y * Math.cos(a) + x * Math.sin(a)); } else if (stiff) { const v = j[k], a = t.pose.fall * Math.PI / 2 * 0.97, y = v.y, z = v.z; v.y = Math.max(0.3, y * Math.cos(a) - z * -Math.sin(a) + t.pose.fall * 0.9); v.z = z * Math.cos(a) - y * Math.sin(a); } } if (melt) slump(j, smooth((t.deadFor - 0.1) / 1.5));
    this.group.position.lerpVectors(t.prevPos, t.pos, alpha);
    let dy = t.yaw - t.prevYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.group.rotation.y = t.prevYaw + dy * alpha;
    { const at = this.group.position; this.material.userData.melt.value.set(at.x, at.y, at.z, clamp01(melt * 2.2)); at.y -= this.sunk; } this.roared += dt; this.hushed = lerp(this.hushed ?? 1, t.cover && t.cover.front ? 0.15 : 1, 1 - Math.exp(-dt * 9)); const p = t.pose, roar = t.dead ? 0 : this.hushed * clamp01((this.roared - 0.05) / 0.15) * clamp01((1.5 - this.roared) / 0.4), shake = roar * Math.sin(this.roared * 46) * 0.05; let yaw = 0, nod = roar * 0.42 + shake; if (this.line && !t.dead) nod += JAW.tip * Math.min(1, p.jaw); // head back to show its open mouth
   
    if (this.gulp >= 0) { this.gulp += dt; if (this.gulp > 2) this.gulp = -1; } const g = this.gulp >= 0 ? this.gulp : 9; nod += 0.45 * clamp01((0.75 - g) / 0.3) - 0.16 * clamp01((1.3 - g) / 0.3) * clamp01((g - 0.7) / 0.2);
    if (t.holding && t.state === 'eat') nod += 0.32 * clamp01((EAT.raise - (t.eatAt - t.t)) / 0.4); // head back, mouth up
    if (t.holding && t.eatAt - t.t > EAT.raise) { const s = t.holding.side, to = j['hand' + s] || j['fingers' + s], d = to.clone().sub(j.neck), near = clamp01((d.length() - 1.6) / 1.4); yaw = Math.max(-0.7, Math.min(0.7, Math.atan2(-d.x, -d.z) - p.twist - p.headYaw)) * near * 0.8; nod -= near * 0.22; } // looks at what it caught
    if (t.chipped) { yaw = 0; nod = Math.max(nod, 0) * 0.25; } if (t.dead) { yaw = this.gaze || 0; nod = this.nod || 0; } this.gaze = (this.gaze || 0) + (yaw - (this.gaze || 0)) * (1 - 0.85 ** (dt * 60)); this.nod = (this.nod || 0) + (nod - (this.nod || 0)) * (1 - (t.holding ? 0.88 : 0.6) ** (dt * 60));
    const face = p.twist + p.headYaw + this.gaze, tip = (n) => { if (j[n]) j[n].sub(j.neck).applyAxisAngle(V(Math.cos(face), 0, -Math.sin(face)), this.nod).add(j.neck); }; tip('headTop'); const flat = p.headTurn || 0, lies = t.downAs === 'back'; this.face = lies ? V(-Math.sin(flat), Math.cos(flat), -0.1).applyAxisAngle(UP, p.twist) : V(-Math.sin(face), 0.1 + this.nod * 0.6, -Math.cos(face)); // on its back its face is up
    if (roar) for (const n of ['chest', 'shoulderL', 'shoulderR']) j[n].y += 0.16 * roar;
    if (this.line && !t.dead) { const b = 0.1 * Math.sin(t.sway * 0.9); for (const n of ['chest', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR']) j[n].y += b; } // breathing
    this.body.pose(j, { pelvis: p.twist * 0.4 + (p.turn || 0) * 0.6, ...(p.turn ? Object.fromEntries(['thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'].map((n) => [n, p.turn])) : {}), chest: p.twist, neck: p.twist + p.headYaw * 0.4 + this.gaze * 0.5, head: face }, flat ? { head: flat, neck: flat * 0.4 } : {}); if (this.exact) this.exactly(j); if (this.headless) this.body.bones.head.matrix.scale(NONE); const gape = this.gape = t.dead && this.gape !== undefined ? this.gape : g < 2 ? Math.max(0, 1 - g / 0.13) * 1.5 : Math.max((this.line ? p.jaw : gapes(p.jaw)), t.state === 'eat' ? p.jaw * (1 + 0.5 * clamp01((EAT.raise - (t.eatAt - t.t)) / 0.4)) : 0, roar); this.lumpAt(g); this.roaring = roar;
    for (const s of ['L', 'R']) { this.hand(t, s, j, dt, t.t - (1 - alpha) * TICK); this.foot(t, s, dt); }
    if (this.line) this.gapeWide(Math.min(1, gape)); else { this.low.rotation.x = -0.42 * gape; this.low.position.y = -0.4 * this.model.look.head[1] * gape; // hinged at the back
    this.hole.position.y = 0.3 - 0.5 * gape; this.hole.scale.y = 0.26 + 0.5 * gape; }
    this.shut += ((t.lidded ? 1 : 0) - this.shut) * (1 - 0.7 ** (dt * 60)); // the laser giant shuts his own two eyes to fire
    if (this.lids) { this.lids.visible = this.shut > 0.5; this.eyes.visible = !this.lids.visible; }
    if (t.dead) { // the light fades out as the crack runs through it, with no flicker
      const k = clamp01((t.deadFor - 0.5) / 0.6); this.lit = 1 - k * k * (3 - 2 * k); this.material.userData.frost.value = clamp01((t.deadFor - 0.8) / 2) * 0.12;
    } else { this.lit = 1 - 0.35 * this.shut; this.material.userData.frost.value = t.downAs === 'snow' ? 0.6 * (1 - smooth((t.t - 1.6) / 2)) : 0; } // caked in snow as it climbs out
    if (t.dead && this.rank === 'pulverized' && this.broken) { const w = whiten(this.apart = (this.apart || 0) + dt); this.lit = w.lit; this.material.userData.frost.value = w.frost; } else if (t.dead && this.rank === 'tortured') { const u = clamp01(t.deadFor / RANK.torture); this.lit = 1 + 2.4 * u ** 2.5; } else if (t.dead && (this.rank === 'shattered' || this.rank === 'pulverized')) this.lit = 1 + 2.2 * clamp01(t.deadFor / 0.2); else if (this.rank === 'melted') this.lit = 1 - 0.6 * sag;
    if (t.dead && this.rank === 'iced') this.material.userData.rime.value.set(this.bind.neckSpot.x, this.bind.neckSpot.y, this.bind.neckSpot.z, 24 * clamp01(t.deadFor / 0.7));
    this.material.userData.glow.value = this.lit; const back = V(Math.sin(this.group.rotation.y + p.twist), 0, Math.cos(this.group.rotation.y + p.twist)), look = this.face.clone().setY(0).applyAxisAngle(UP, this.group.rotation.y);
    this.group.updateWorldMatrix(false, false);
    SPOTS.forEach((name, i) => { // a wounded spot goes dark until it heals
      if (name === 'eyes' && this.headless) { this.halos.set(name, this.now.eyes, look, 0, 0); return; } // they're on the loose head, as bright as they were
      const s = name.slice(-1), shell = name === 'neckSpot' ? !!this.guard && this.guard.visible : name !== 'eyes' && this.wears((name[0] === 'h' ? 'arm' : 'leg') + s), hid = shell, dim = name === 'eyes' && this.guard && this.guard.visible ? 0.12 : 1, hurt = t.dead || hid || (name === 'eyes' ? t.lidded : /^calf/.test(name) ? t.injured.knee > 0 && t.cutLegs[s] : /^hand/.test(name) && t.injured[s] > 0), on = this.spots[i] += ((hurt ? 0 : 1) - this.spots[i]) * Math.min(1, dt * (hurt || this.bared < 0.6 ? 14 : 2.5)); this.material.userData.weak.value[i] = this.headless && name === 'neckSpot' ? -1 : shell && name[0] === 'h' ? 2 : on * dim; // 2: black fingers, under armor
      const wrist = /^hand/.test(name), at = name === 'eyes' ? this.on('head', this.bind.neck.clone().add(inHead(V(0, 0.85, -this.model.look.head[1] * 1.15)))) : wrist ? this.on('foreArm' + s, this.bind['elbow' + s].clone().lerp(this.bind['wrist' + s], 0.84)) : this.on(name === 'neckSpot' ? 'neck' : 'shin' + s, this.model.at[name]), out = name === 'eyes' ? look : wrist || name === 'neckSpot' ? null : back;
      (this.now || (this.now = {}))[name] = at; this.halos.set(name, at, out, { neckSpot: 5.2, eyes: 1.9, calf: 3, hand: 2.4 }[name.replace(/[LR]$/, '')], { neckSpot: 0.85 * (1 - (this.wide || 0)) * (1 + 1.6 * Math.max(0, 1 - this.bared / 0.7)), eyes: 0.4, calf: 0.6, hand: 0.55 }[name.replace(/[LR]$/, '')] * on * dim * this.lit, name === 'neckSpot' ? this.hurt : 0); });
    const live = [t.dead || !!t.chipped, false, t.injured.knee > 0, t.injured.L > 0, t.injured.R > 0]; // cracks heal with the wound
    for (let i = 0; i < 5; i++) { const c = this.cracks[i], u = this.material.userData.cracks.value[i]; if (!c) continue; c.age += dt; const r = live[i] || t.dead ? c.reach * clamp01(c.age / c.time) ** 0.7 : u.w - dt * 2.5; u.set(c.at.x, c.at.y, c.at.z, Math.max(0, r)); if (r <= 0 && !live[i] && !t.dead) this.cracks[i] = null; /* a hit can hold time still on its first frame */ }
  }
  // A direction in the giant's own space, out in the world.
  world(v) { return v.clone().applyAxisAngle(UP, this.group.rotation.y); }
  // Where a point of the body, as it stands at rest, is now.
  on(bone, rest) { return rest.clone().sub(this.bind[BONES.find(([n]) => n === bone)[1]]).applyMatrix4(this.body.bones[bone].matrix).applyMatrix4(this.group.matrixWorld); }
  spotNow(name) { return this.now[name].clone(); }
  // The lump going down: a ring of ice that swells past the neck.
  lumpAt(g) {
    const u = clamp01((g - 0.2) / 0.75); if (!this.lump) { if (u <= 0 || u >= 1) return; const n = this.model.look.neck, k = new THREE.Color(C.mid), s = new Skin(['a']); maker(s, rng(3)).slab([[V(0, -0.42, 0), n * 0.9, n * 0.9, { a: 1 }], [V(0, 0, 0), n * 1.5, n * 1.5, { a: 1 }], [V(0, 0.42, 0), n * 0.9, n * 0.9, { a: 1 }]], { n: 7, rough: 0.08, color: k });
      this.lump = new THREE.Mesh(s.geometry(), this.material); this.scene.add(this.lump); }
    this.lump.visible = u > 0 && u < 1; if (!this.lump.visible) return; this.group.updateWorldMatrix(false, false);
    const top = this.on('neck', this.bind.neck.clone().add(V(0, 0.1, 0.05))), low = this.on('chest', this.bind.neck.clone().add(V(0, -1.5, 0))), size = Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 0.5 || 0; this.lump.position.lerpVectors(top, low, u * u * (3 - 2 * u)); this.lump.scale.setScalar(Math.max(0.01, size)); this.lump.rotation.y = this.group.rotation.y;
  }
  // The star on a hand that's coming for her: a slash now meets it (`struck1` in game.js), bare or armored.
  twinkle(t, alpha, dt, eye) {
    const a = t.attack, on = t.chops && !t.dead; if (!on && !this.ready) return;
    const at = on ? t.out(t.prevLocal['wrist' + a.side].clone().lerp(t.prevLocal['fingers' + a.side], 0.6).lerp(t.local['wrist' + a.side].clone().lerp(t.local['fingers' + a.side], 0.6), alpha)) : this.group.position; (this.ready ||= new Ready(this.scene, 1.5)).update(dt, on, at, eye);
  }
  dispose() { if (this.ready) this.ready.dispose(); if (this.lump) { this.scene.remove(this.lump); this.lump.geometry.dispose(); } this.scene.remove(this.group, this.halos.points); this.halos.dispose(); this.material.dispose(); this.body.mesh.skeleton.dispose(); }
}
