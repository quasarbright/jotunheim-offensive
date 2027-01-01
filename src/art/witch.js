// The frost witch: a sorceress in an icy blue gown with long white hair, who hangs in the sky over the town and throws a star of ice that hunts you. Her rules are in ../witch.js.
// She began from a picture Mike found, and Mike asked us to copy less (2026-12-26): "make her blue and change her jewelry and shit, and maybe change her sleeves... We could also give her white hair." So she's blue ice and white hair. Then: "give her a little icicle tiara and lose the red and orange thing... it should just be icy shit. I don't think she should really have color." So nothing on her is warm: a tiara, a belt and a brooch of ice,
// close sleeves with ice growing on them, a collar of ice, and hands that meet round the star. No horns, beads, clasp, wide sleeves, pale fade or raised arms.
// Her gown and hair hang in chains of short links. Each link leans with the wind of her own flight, swings out when she spins, and follows late.
import { legs, carveLegs, inside } from './legs.js';
import { THREE, V, clamp, clamp01, dir, lerp, rng } from '../math.js';
import { reach } from '../giant.js';
import { Skin, Body, mirror } from './body.js';
import { poly } from './look.js';
import { Storm } from './storm.js';
import { HEX } from '../config.js';
import { FEW } from '../icicles.js';

export const WITCH = { size: HEX.size };
const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k), mix = (a, b, t) => a.clone().lerp(b, clamp01(t)), TAU = Math.PI * 2;
const SKIN = C(0xd3e8f4), CHEEK = C(0xa3c3dd), FACE = C(0xc0dbed), LIP = C(0x7f9fc2), BROW = C(0x6484ad), KOHL = C(0x101a36), NAIL = C(0xe6fbff); // skin the color of frost
const DEEP = C(0x2f7fc0), COLD = C(0x4fa6dc); // the darker ice of her jewelry, so it shows against white hair and a pale face
const BODICE = C(0x2a66a8), GOWN = [C(0x69b8e4), C(0xc0ebfb), C(0x4a93cc)], HAIR = C(0xf2f7ff, 1.15), SHEEN = C(0xd3deee, 1.05);
const ICE = [C(0x5fb0d8), C(0x8fd2ec), C(0xc4eefb), C(0xeefcff)];
const LIGHT = { SEA: C(0x6fdcff), PALE: C(0xcdf4ff), WHITE: C(0xffffff), CORE: new THREE.Color(0xf0fdff), HALO: new THREE.Color(0x4fc8ff), pool: 0x8fe6ff };
const SIDES = [['L', -1], ['R', 1]];

// --- what hangs ---------------------------------------------------------------------------------
const SKIRT = 10, LINKS = 3, STRANDS = 15, CURLS = 4;
// Angle 0 is straight ahead, and it goes round by her right.
const around = (a) => V(Math.sin(a), 0, -Math.cos(a)), CHAINS = [];
const hip = (a, y = 0.94) => V(Math.sin(a) * 0.168, y, -Math.cos(a) * 0.128);
const fall = (a) => { const back = (1 - Math.cos(a)) / 2; return { long: 0.43 + 0.12 * back, out: 0.2 + 0.24 * back }; }; // longer behind her, like a train
for (let i = 0; i < SKIRT; i++) { const a = i / SKIRT * TAU, { long, out } = fall(a), o = V(Math.sin(a), 0, -Math.cos(a)); CHAINS.push({ name: 'skirt' + i, on: 'pelvis', top: hip(a), n: LINKS, link: long, way: (k) => dir(V(0, -1, 0).addScaledVector(o, out * [0.5, 0.75, 1.9][k])), air: 0.55, sway: 0.035, ease: 7, phase: a, out: o }); }
for (let i = 0; i < STRANDS; i++) { const a = Math.PI + (i / (STRANDS - 1) - 0.5) * 3.7, o = V(Math.sin(a), 0, -Math.cos(a)), across = V(Math.cos(a), 0, Math.sin(a)), side = Math.abs(i / (STRANDS - 1) - 0.5) * 2; CHAINS.push({ name: 'hair' + i, on: 'head', top: V(0, 1.685 - 0.03 * side, 0.012).addScaledVector(o, 0.088), n: CURLS, link: 0.185 - 0.03 * side, way: (k) => dir(V(0, -1, 0).addScaledVector(o, [0.34, 0.1, 0.2, 0.42][k]).addScaledVector(across, (k % 2 ? 1 : -1) * (i % 2 ? 0.2 : 0.13)).add(V(o.x * 0.12, 0, 0))), air: 1.1, sway: 0.09, ease: 6, phase: i * 1.7, out: o.clone().multiplyScalar(0.8) }); }
const LEGS = legs(); CHAINS.push(...LEGS); // after her hair, which goes by where it is in the list
const ARM = { upper: 0.28, fore: 0.27, hand: 0.1 }, bindArm = (k) => { const sh = V(k * 0.17, 1.375, 0), el = sh.clone().addScaledVector(dir(V(k, -0.25, 0)), ARM.upper), wr = el.clone().addScaledVector(dir(V(k * 0.9, -0.2, -0.3)), ARM.fore); return { sh, el, wr, end: wr.clone().addScaledVector(dir(wr.clone().sub(el)), ARM.hand) }; };

export const CORE = [['pelvis', 'pelvis', 'waist'], ['chest', 'waist', 'chest'], ['neck', 'chest', 'neck'], ['head', 'neck', 'headTop'], ...SIDES.flatMap(([s]) => [['upperArm' + s, 'shoulder' + s, 'elbow' + s], ['foreArm' + s, 'elbow' + s, 'wrist' + s], ['hand' + s, 'wrist' + s, 'fingers' + s]])];
const BONES = [...CORE, ...CHAINS.flatMap((c) => Array.from({ length: c.n }, (_, i) => [c.name + '_' + i, c.name + '_' + i, c.name + '_' + (i + 1)]))];
function bind() {
  const j = { pelvis: V(0, 0.94, 0), waist: V(0, 1.08, 0), chest: V(0, 1.38, 0.005), neck: V(0, 1.47, 0.005), headTop: V(0, 1.77, 0) };
  for (const [s, k] of SIDES) { const a = bindArm(k); j['shoulder' + s] = a.sh; j['elbow' + s] = a.el; j['wrist' + s] = a.wr; j['fingers' + s] = a.end; }
  for (const c of CHAINS) { let p = c.top.clone(); j[c.name + '_0'] = p; for (let i = 0; i < c.n; i++) j[c.name + '_' + (i + 1)] = p = p.clone().addScaledVector(c.way(i), c.link); } return j;
}
// Which links carry a point `t` links down a chain. A little of the next one near a joint, so cloth bends round.
export const along = (name, n, t, k = 1) => { const i = Math.max(0, Math.min(n - 1, Math.floor(t))), f = t - i, o = {}; if (f < 0.35 && i > 0) { o[`${name}_${i - 1}`] = k * (0.5 - f / 0.7); o[`${name}_${i}`] = k * (0.5 + f / 0.7); } else if (f > 0.65 && i < n - 1) { o[`${name}_${i}`] = k * (1.5 - (f - 0.65) / 0.7 - 0.5); o[`${name}_${i + 1}`] = k * ((f - 0.65) / 0.7); } else o[`${name}_${i}`] = k; return o; };

// Her sisters (../coven.js) are carved on her body, in the colors of their big sisters (queens.js), each with one big thing you know her by from far off: a fan of five icicles, or antlers.
const INKS = {
  star: { BODICE, GOWN, HAIR, SHEEN, CHEEK, FACE, BROW, LIP, SKIN },
  sun: { BODICE: C(0x15365f), GOWN: [C(0x3d84c6), C(0x7cc0e8), C(0x2a62a0)], HAIR: C(0xdfeaf8), SHEEN: C(0xb3c8e4), CHEEK: C(0x6f9cc4), FACE: C(0xadcfe6), BROW: C(0x8fb8d8), LIP: C(0x5f86b4), SKIN: C(0xadcfe6) },
  /* her gown is nearly as dark as her threads, or from far off she's lost among the snowy roofs and firs */ dead: { BODICE: C(0x060b1c), GOWN: [C(0x0f2145), C(0x234a80), C(0x091530)], HAIR: C(0xa9d3ee), SHEEN: C(0x86b6da), CHEEK: C(0x9dbcd6), FACE: C(0xdcedf8), BROW: C(0xbcd6e8), LIP: C(0x38485f), SKIN: C(0xb4dcf0) },
};
function sculpt(j, look = 'star', bones = BONES, fan = []) {
  const { BODICE, GOWN, HAIR, SHEEN, CHEEK, FACE, BROW, LIP, SKIN } = INKS[look], plain = look === 'star';
  const s = new Skin(bones.map((b) => b[0])), rand = rng(8), W = (n) => ({ [n]: 1 }), tube = (rows, col, n = 7, more) => s.loft(rows.map(([p, d, a, b, w]) => { const u = dir(d), x = dir(Math.abs(u.y) > 0.9 ? V(1, 0, 0).addScaledVector(u, -u.x) : V(0, 1, 0).cross(u)), y = u.clone().cross(x); return { w, pts: Array.from({ length: n }, (_, i) => p.clone().addScaledVector(x, Math.cos(i / n * TAU) * a).addScaledVector(y, Math.sin(i / n * TAU) * b)) }; }), typeof col === 'function' ? col : () => col, more);
  const shard = (o, aim, len, wide, thick, w, [low, high] = [ICE[1], ICE[3]], flat = V(0, 1, 0)) => { // a long six-sided splinter of ice, widest a third of the way out
    const d = dir(aim), x = dir(d.clone().cross(flat)), y = x.clone().cross(d), ring = (t, r) => ({ w, pts: Array.from({ length: 6 }, (_, i) => o.clone().addScaledVector(d, len * t).addScaledVector(x, Math.cos(i / 6 * TAU) * wide * r).addScaledVector(y, Math.sin(i / 6 * TAU) * thick * r)) });
    s.loft([ring(0, 0.55), ring(0.34, 1), ring(1, 0.02)], (i, q) => (i ? mix(high, low, (q % 3) * 0.28) : mix(low, high, (q % 2) * 0.35))); };
  // The bodice: close-fitting, with a cut crystal at the collar and a belt of ice.
  const waist = { pelvis: 0.5, chest: 0.5 }, half = (w, f, b) => [[0, -f], [w * 0.45, -f * 0.97], [w * 0.85, -f * 0.6], [w, 0], [w * 0.8, b * 0.65], [w * 0.4, b * 0.98], [0, b]];
  s.loft([mirror(half(0.165, 0.128, 0.13), 0.93, W('pelvis')), mirror(half(0.142, 0.108, 0.108), 1.02, W('pelvis')), mirror(half(0.116, 0.09, 0.085), 1.1, waist), mirror(half(0.128, 0.104, 0.09), 1.19, W('chest')), mirror(half(0.146, 0.132, 0.1), 1.27, W('chest')), mirror(half(0.158, 0.112, 0.105), 1.345, W('chest')), mirror(half(0.15, 0.082, 0.09), 1.4, W('chest')), mirror(half(0.07, 0.056, 0.062), 1.435, W('chest')), mirror(half(0.05, 0.05, 0.05), 1.475, W('neck'))], (i, k) => (k % 6 === 0 || k % 6 === 3 ? GOWN[2] : BODICE), { capEnd: false, capStart: false });
  tube([[V(0, 1.45, 0.004), V(0, 1, 0), 0.043, 0.043, W('neck')], [V(0, 1.52, 0), V(0, 1, 0), 0.04, 0.042, { neck: 0.4, head: 0.6 }]], CHEEK, 8);
  s.loft([0.965, 0.97, 1.045, 1.05].map((y, i) => mirror(half(0.162 + (i % 3 ? 0.014 : 0) - (y - 0.965) * 0.25, 0.124 + (i % 3 ? 0.014 : 0) - (y - 0.965) * 0.2, 0.124 + (i % 3 ? 0.014 : 0) - (y - 0.965) * 0.2), y, W('pelvis'))), (i, k) => (k % 2 ? COLD : ICE[1]), { capStart: false, capEnd: false }); // a belt of ice, with icicles hanging from it over the folds
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, o = around(a), front = (1 + Math.cos(a)) / 2; shard(V(o.x * 0.172, 0.985, o.z * 0.136), V(o.x * 0.32, -1, o.z * 0.32), 0.085 + 0.1 * front ** 3 + (i % 2) * 0.02, 0.019, 0.011, W('pelvis'), [ICE[2], ICE[3]], o); }
  { const o = V(0, 1.352, -0.108), ring = (r, z) => ({ w: W('chest'), pts: Array.from({ length: 10 }, (_, i) => o.clone().add(V(Math.cos(i / 10 * TAU) * r * 1.5, Math.sin(i / 10 * TAU) * r * 0.8, z))) }); s.loft([ring(0.036, 0.012), ring(0.033, -0.01), ring(0.02, -0.02), ring(0.008, -0.014)], (i, q) => [DEEP, q % 2 ? DEEP : COLD, q % 2 ? COLD : ICE[1]][Math.min(i, 2)]); }

  // The gown: folds that deepen on the way down.
  const N = 30, at = (a, t) => { const q = ((a / TAU) % 1 + 1) % 1 * SKIRT, i = Math.floor(q) % SKIRT, m = (i + 1) % SKIRT, f = q - Math.floor(q), on = (k) => { const c = CHAINS[k], u = Math.min(t, LINKS), n = Math.min(LINKS - 1, Math.floor(u)); return j[`${c.name}_${n}`].clone().lerp(j[`${c.name}_${n + 1}`], t - n); }; const p = on(i).lerp(on(m), f), out = V(Math.sin(a), 0, -Math.cos(a)); p.addScaledVector(out, 0.012 * f * (1 - f) * 4 * (1 + t)); const w = {}; for (const [k, share] of [[i, 1 - f], [m, f]]) for (const [n, v] of Object.entries(along(CHAINS[k].name, LINKS, t, share))) w[n] = (w[n] || 0) + v; return { p, out, w }; };
  const rows = [0, 0.35, 0.8, 1.3, 1.8, 2.3, 2.75, 3.15], tear = Array.from({ length: N }, (_, k) => (k % 2 ? 0.28 : 0) + rand() * 0.22), rings = rows.map((t, r) => { const pts = [], w = []; for (let k = 0; k < N; k++) { const a = k / N * TAU, q = at(a, t + (r === rows.length - 1 ? tear[k] : 0)); pts.push(q.p.addScaledVector(q.out, (k % 3 === 0 ? 1 : k % 3 === 1 ? -0.2 : -0.75) * 0.034 * t ** 1.05)); w.push(q.w); } return { pts, w: t < 0.2 ? { pelvis: 1 } : w }; });
  s.loft(rings, (r, k) => (r > 5 ? (look === 'dead' ? GOWN[k % 3 === 1 ? 0 : 1] : ICE[k % 3 === 1 ? 0 : 1]) : mix(BODICE, k % 6 === 0 ? GOWN[1] : k % 3 === 0 || k % 3 === 1 ? GOWN[0] : GOWN[2], 0.15 + r * 0.17)), { capStart: false, capEnd: false });
  for (let k = 0; k < N; k += 2) { const a = k / N * TAU, q = at(a, 3.02 + tear[k]), e = at(a, 3.5 + tear[k]); shard(q.p, e.p.clone().sub(q.p), 0.2 + tear[k] * 1.1 + (k % 6 ? 0 : 0.12), 0.034, 0.016, q.w, look === 'dead' ? [GOWN[1], ICE[0]] : [ICE[1], ICE[3]], q.out); } // the hem ends in icicles

  carveLegs(s, LEGS, [CHEEK, mix(CHEEK, FACE, 0.5), FACE]);

  // Head: a long still face the color of frost, dark paint across the eyes.
  const H = W('head'), face = [[1.468, [[0, -0.09], [0.018, -0.088], [0.03, -0.066], [0.036, -0.02], [0.03, 0.02], [0.015, 0.03], [0, 0.03]]], [1.496, [[0, -0.103], [0.024, -0.099], [0.047, -0.07], [0.062, -0.012], [0.056, 0.04], [0.03, 0.06], [0, 0.062]]], [1.528, [[0, -0.107], [0.027, -0.102], [0.057, -0.073], [0.072, -0.004], [0.066, 0.06], [0.036, 0.082], [0, 0.086]]], [1.565, [[0, -0.104], [0.03, -0.1], [0.069, -0.074], [0.08, 0], [0.074, 0.066], [0.04, 0.094], [0, 0.098]]], [1.592, [[0, -0.099], [0.03, -0.095], [0.074, -0.07], [0.084, 0], [0.078, 0.07], [0.042, 0.1], [0, 0.104]]], [1.628, [[0, -0.099], [0.032, -0.091], [0.07, -0.066], [0.084, 0], [0.079, 0.07], [0.042, 0.1], [0, 0.105]]], [1.65, [[0, -0.109], [0.036, -0.105], [0.073, -0.07], [0.084, 0], [0.078, 0.07], [0.042, 0.1], [0, 0.104]]], [1.7, [[0, -0.106], [0.036, -0.1], [0.069, -0.062], [0.08, 0.004], [0.072, 0.066], [0.038, 0.092], [0, 0.095]]], [1.745, [[0, -0.075], [0.028, -0.07], [0.052, -0.04], [0.06, 0.01], [0.054, 0.052], [0.028, 0.07], [0, 0.072]]], [1.768, [[0, -0.02], [0.01, -0.018], [0.018, -0.006], [0.02, 0.01], [0.018, 0.024], [0.01, 0.03], [0, 0.03]]]];
  s.loft(face.map(([y, h]) => mirror(h, y, H)), (i, k) => (i > 5 ? BROW : i < 2 || k > 1 && k < 10 ? CHEEK : FACE)); // darker under the band and the chin
  s.loft([[1.64, 0.007, -0.112, -0.095], [1.6, 0.009, -0.12, -0.095], [1.568, 0.0135, -0.129, -0.095], [1.558, 0.011, -0.112, -0.095]].map(([y, w, f, b]) => ({ w: H, pts: [V(-w, y, b), V(-w * 0.45, y, f), V(w * 0.45, y, f), V(w, y, b)] })), (i) => (i === 2 ? CHEEK : FACE));
  const mid = V(0, 1.6, 0), put = (pts, col) => { for (const k of [-1, 1]) s.patch(pts.map(([x, y, z]) => V(k * x, y, z)), H, col, mid); };
  put([[0.008, 1.612, -0.1065], [0.03, 1.582, -0.1035], [0.062, 1.588, -0.088], [0.0755, 1.62, -0.069], [0.072, 1.655, -0.073], [0.036, 1.638, -0.1055], [0.008, 1.62, -0.1085]], KOHL); // deep dark sockets, up under the band
  put([[0.012, 1.603, -0.1135], [0.036, 1.5975, -0.1115], [0.067, 1.6265, -0.0945], [0.038, 1.6165, -0.1115]], new THREE.Color(0.9, 1.45, 1.9)); // her eyes are solid light, set forward so they show from the street below too
  put([[0, 1.529, -0.1125], [0.014, 1.532, -0.1085], [0.026, 1.526, -0.1035], [0.013, 1.516, -0.108], [0, 1.514, -0.112]], LIP);

  // Hair: long and white, loose, parted in the middle.
  s.loft([[1.56, 0.094, 0.09, -0.02], [1.63, 0.1, 0.1, -0.03], [1.69, 0.102, 0.1, -0.05], [1.745, 0.083, 0.082, -0.084], [1.785, 0.045, 0.045, -0.052], [1.795, 0.015, 0.018, -0.018]].map(([y, w, b, f]) => mirror([[0, f + (y > 1.7 ? -0.022 : 0.05)], [w * 0.5, f - (y > 1.7 ? 0.006 : -0.03)], [w * 0.92, f * 0.7], [w, 0.012], [w * 0.8, b * 0.72], [w * 0.42, b * 1.02], [0, b * 1.08]], y, H)), (i, k) => (k % 2 ? HAIR : SHEEN));
  for (let i = 0; i < STRANDS; i++) { const c = CHAINS[SKIRT + i], a = c.phase, wide = i % 2 ? 0.05 : 0.06, P = Array.from({ length: CURLS + 1 }, (_, k) => j[`${c.name}_${k}`]);
    const ring = (t, r, off = V()) => { const n = Math.min(CURLS - 1, Math.floor(t)), p = P[n].clone().lerp(P[n + 1], t - n).add(off), d = dir(P[n + 1].clone().sub(P[n])), o = dir(p.clone().sub(V(0, p.y, 0)).setY(0)), x = dir(d.clone().cross(o)), y = x.clone().cross(d); return { w: t < 0.05 ? H : along(c.name, CURLS, t), pts: Array.from({ length: 5 }, (_, q) => p.clone().addScaledVector(x, Math.cos(q / 5 * TAU) * r).addScaledVector(y, Math.sin(q / 5 * TAU) * r * 0.55)) }; };
    s.loft([ring(0, wide * 0.9), ring(0.6, wide * 1.15), ring(1.4, wide), ring(2.3, wide * 0.82), ring(3.2, wide * 0.5), ring(4 + rand() * 0.6, 0.003)], (r, q) => ((q + r + i) % 3 ? HAIR : SHEEN));
    { const o = V(Math.sin(a), 0, -Math.cos(a)), arc = [[0.012, 1.8, 0.018], [0.05, 1.79, 0.034], [0.086, 1.75, 0.05], [0.106, 1.7, wide * 0.95], [0.108, 1.62, wide]].slice(0, Math.cos(a) > -0.45 ? 4 : 5); s.loft(arc.map(([r, y, half], q) => { const p = V(0, y, 0.006).addScaledVector(o, r), x = V(Math.cos(a), 0, Math.sin(a)), n = q < 2 ? V(0, 1, 0) : o; return { w: H, pts: [p.clone().addScaledVector(x, -half), p.clone().addScaledVector(n, 0.016), p.clone().addScaledVector(x, half), p.clone().addScaledVector(n, -0.012)] }; }), (r, q) => ((q + i) % 3 ? HAIR : SHEEN)); } // over the crown from the parting, so each strand starts at the top of her head
    for (const e of [0, 1]) { const x = V((rand() - 0.5) * 0.09, 0, (rand() - 0.5) * 0.05); s.loft([ring(0.8 + e, 0.009, x), ring(2 + e * 0.6, 0.009, x.clone().multiplyScalar(2)), ring(3.4 + e * 0.8, 0.002, x.clone().multiplyScalar(3.4))], () => HAIR); } // loose wisps
  }
  if (plain) {
  // A tiara of icicles: a thin band of ice round her brow, and points that rise from it, tallest in the middle.
  s.loft([1.688, 1.689, 1.707, 1.708].map((y, i) => mirror([[0, -0.112], [0.045, -0.107], [0.1, -0.072], [0.125, 0.01], [0.108, 0.086], [0.056, 0.121], [0, 0.128]].map(([x, z]) => [x * (i % 3 ? 1.03 : 0.95), z * (i % 3 ? 1.06 : 0.96)]), y, H)), (i, k) => (k % 2 ? DEEP : COLD), { capStart: false, capEnd: false });
  for (let i = -3; i <= 3; i++) { const a = i * 0.25, o = around(a), n = Math.abs(i), tall = [0.128, 0.06, 0.09, 0.045, 0.055][n]; shard(V(o.x * 0.128, 1.693, o.z * 0.116 + 0.004), V(o.x * 0.34, 1, o.z * 0.2), tall, n % 2 ? 0.0105 : 0.014, 0.009, H, [n % 2 ? COLD : DEEP, ICE[2]], o); }

  // The collar: two rings of ice shards round her shoulders, longest at the sides, open in front for the brooch.
  for (const [n, y, up, long, r, turn] of [[15, 1.395, -0.35, 0.17, 0.14, 0], [13, 1.43, 0.35, 0.16, 0.1, 0.5]]) for (let i = 0; i < n; i++) { const a = (i + turn) / n * TAU, o = around(a), side = Math.abs(Math.sin(a)); if (Math.cos(a) > 0.8) continue; shard(V(o.x * r * 1.2, y, o.z * r * 0.8), V(o.x, up + (rand() - 0.5) * 0.2, o.z), long * (0.62 + 0.75 * side) * (0.8 + rand() * 0.4), 0.034 + rand() * 0.012, 0.016, W('chest'), [ICE[i % 2], ICE[2 + (i + n) % 2]]); }

  }
  const weak = []; // which spot is which icicle of her fan, 10 and up, for the light in it (bighex.js)
  if (look === 'sun') {
    const c = V(0, 1.56, 0.12), at = (a, far, z = 0) => c.clone().add(V(Math.sin(a) * far, Math.cos(a) * far, z)); for (let i = 0; i < 6; i++) s.patch([at(0, 0), at(-1.5 + i * 0.5, 0.24), at(-1 + i * 0.5, 0.24)], W('chest'), i % 2 ? GOWN[2] : BODICE, V(0, 1.5, 9)); // dark behind her head, so her face stands out
    for (let i = -2; i <= 2; i++) { const o = around(i * 0.3); shard(V(o.x * 0.112, 1.72, o.z * 0.1), V(o.x * 0.3, 1, o.z * 0.15), [0.12, 0.06, 0.08][Math.abs(i)], 0.014, 0.009, W('head'), [COLD, ICE[3]], o); }
    for (const k of [-1, 1]) for (let i = 0; i < 2; i++) shard(V(k * 0.11, 1.41 - i * 0.03, 0.02), V(k, -0.1 - i * 0.35, 0.1), 0.3 - i * 0.05, 0.055, 0.02, W('chest'), [GOWN[2], ICE[1 + i]]); // plates on her shoulders
    while (weak.length < s.pos.length / 3) weak.push(0); fan.forEach(({ way, at: o, long }, i) => { shard(o, way, long, 0.062, 0.022, W(`fan${i}_0`), [GOWN[0], ICE[3]], V(0, 0, 1)); while (weak.length < s.pos.length / 3) weak.push(10 + i); });
  }
  if (look === 'dead') {
    const H = W('head'), BONE = [C(0xa4d6f2), C(0xe2f6fd)], stem = (rows, k) => rows.slice(1).forEach(([x, y, z, t], i) => { const [a, b, c, u] = rows[i], d = V(k * (x - a), y - b, z - c); tube([[V(k * a, b, c), d, u, u, H], [V(k * x, y, z), d, t, t, H]], () => BONE[i % 2], 6); });
    for (const k of [-1, 1]) { stem([[0.05, 1.73, 0, 0.026], [0.2, 1.87, 0.04, 0.03], [0.4, 1.98, 0.05, 0.026], [0.52, 2.2, 0.02, 0.018], [0.52, 2.42, -0.02, 0.002]], k); for (const [x, y, a, l] of [[0.19, 1.86, 0.1, 0.34], [0.38, 1.97, 0, 0.36], [0.5, 2.12, 0.9, 0.24]]) shard(V(k * x, y, 0.04), V(k * a, 1, 0), l, 0.026, 0.02, H, BONE, V(0, 0, 1)); } // antlers
    for (const k of [-1, 1]) { s.patch([[0.01, 1.632, -0.1115], [0.012, 1.578, -0.1095], [0.04, 1.556, -0.1075], [0.074, 1.58, -0.092], [0.08, 1.63, -0.079], [0.045, 1.645, -0.109]].map(([x, y, z]) => V(k * x, y, z)), H, KOHL, V(0, 1.6, 0)); s.patch([[0.024, 1.6, -0.1155], [0.042, 1.595, -0.1145], [0.06, 1.611, -0.1065], [0.042, 1.609, -0.1145]].map(([x, y, z]) => V(k * x, y, z)), H, new THREE.Color(0.9, 1.45, 1.9), V(0, 1.6, 0)); } // holes for eyes, like a skull
    while (weak.length < s.pos.length / 3) weak.push(0); for (const k of [-1, 1]) for (let i = 0; i < 4; i++) { const y = 1.34 - i * 0.062, w = 0.155 - i * 0.012, f = [0.128, 0.142, 0.122, 0.104][i], at = (t) => V(k * w * Math.sin(t), y - 0.04 * Math.sin(t) ** 2, -f * Math.cos(t)), T = [0.15, 0.6, 1.1, 1.6]; s.loft(T.map((t, q) => { const p = at(t), h = [0.014, 0.016, 0.014, 0.004][q], o = V(k * Math.sin(t), 0, -Math.cos(t)); return { w: W('chest'), pts: [p.clone().add(V(0, h, 0)), p.clone().addScaledVector(o, 0.014), p.clone().add(V(0, -h, 0)), p.clone().addScaledVector(o, -0.01)] }; }), () => BONE[1]); } while (weak.length < s.pos.length / 3) weak.push(1);
    for (const k of [-1, 1]) { const at = (y, w, f, t) => V(k * w * Math.sin(t), y - 0.04 * Math.sin(t) ** 2, -f * Math.cos(t)), rows = [[1.375, 0.148, 0.116], [1.34, 0.152, 0.125], [1.278, 0.141, 0.138], [1.216, 0.129, 0.118], [1.154, 0.117, 0.1], [1.125, 0.11, 0.095]], T = [0, 0.5, 1, 1.5]; for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) s.patch([at(...rows[r], T[q]), at(...rows[r], T[q + 1]), at(...rows[r + 1], T[q + 1]), at(...rows[r + 1], T[q])], W('chest'), BODICE, V(0, 1.25, 0)); } while (weak.length < s.pos.length / 3) weak.push(2); // the light in her, between the ribs: low up close, but from far off it's one bright place and not eight thin lines (smallhex.js)
    // her ribs over the dark bodice, lit like a weak spot (bighex.js). "just keep her original thing, but make her ribs glow" (Mike)
  }

  for (const [sd, k] of SIDES) {
    const U = 'upperArm' + sd, F = 'foreArm' + sd, D = 'hand' + sd, sh = j['shoulder' + sd], el = j['elbow' + sd], wr = j['wrist' + sd], up = el.clone().sub(sh), fo = wr.clone().sub(el), P = (t) => sh.clone().addScaledVector(up, t), Q = (t) => el.clone().addScaledVector(fo, t);
    tube([[P(-0.22), up, 0.04, 0.048, W('chest')], [P(0.02), up, 0.06, 0.064, { chest: 0.55, [U]: 0.45 }], [P(0.4), up, 0.05, 0.053, W(U)], [P(0.92), up, 0.042, 0.044, { [U]: 0.6, [F]: 0.4 }], [Q(0.3), fo, 0.041, 0.042, W(F)], [Q(0.5), fo, 0.036, 0.037, W(F)]], (i, q) => (q % 2 ? GOWN[0] : GOWN[2])); // close sleeves
    tube([[Q(0.44), fo, 0.039, 0.04, W(F)], [Q(0.5), fo, 0.042, 0.042, W(F)], [Q(0.58), fo, 0.036, 0.036, W(F)]], (i, q) => (q % 2 ? COLD : ICE[2]), 8, { capStart: false, capEnd: false }); tube([[Q(0.55), fo, 0.03, 0.03, W(F)], [Q(0.97), fo, 0.019, 0.022, { [F]: 0.7, [D]: 0.3 }]], SKIN, 6);
    for (let i = 0; i < 4; i++) { const a = (i / 4 - 0.1) * TAU, u = dir(fo), x = dir(V(0, 1, 0).cross(u)), y = u.clone().cross(x), o = x.multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)); shard(Q(0.52).addScaledVector(o, 0.03), u.clone().multiplyScalar(-1).addScaledVector(o, 0.45), 0.17 - (i % 2) * 0.05, 0.022, 0.012, W(F), [ICE[1], ICE[3]], o.clone().cross(u)); } // splinters sweep back from her wrists to the elbow
    // Hand: long thin fingers, spread and a little curled, with nails of ice. The palm faces ahead.
    const u = dir(fo), palm = dir(V(0, 0, -1).addScaledVector(u, u.z)), side = u.clone().cross(palm).normalize(); if (side.x * k > 0) side.negate(); const h = (a, b, c) => wr.clone().addScaledVector(u, a).addScaledVector(side, b).addScaledVector(palm, c), HW = W(D), slab = (rows, col) => s.loft(rows.map(([a, w, t]) => ({ w: HW, pts: [h(a, -w, -t), h(a, w, -t), h(a, w, t), h(a, -w, t)] })), () => col); // side: toward the thumb
    slab([[-0.012, 0.019, 0.014], [0.03, 0.03, 0.013], [0.082, 0.034, 0.01]], SKIN);
    const digit = (a, b, turn, len, curl) => { let p = h(a, b, 0), d = u.clone().multiplyScalar(Math.cos(turn)).addScaledVector(side, Math.sin(turn)); const r = [0.0088, 0.0078, 0.0062, 0.002], L = [0.42, 0.33, 0.25], rows = [[p, d, r[0]]]; for (let i = 0; i < 3; i++) { d = dir(d.clone().addScaledVector(palm, curl * (i + 0.6))); p = p.clone().addScaledVector(d, len * L[i]); rows.push([p, d, r[i + 1]]); } tube(rows.map(([q, e, z]) => [q, e, z, z, HW]), (i) => (i === 2 ? NAIL : SKIN), 5); };
    digit(0.078, 0.026, 0.2, 0.098, 0.2); digit(0.082, 0.009, 0.05, 0.108, 0.15); digit(0.08, -0.009, -0.12, 0.1, 0.2); digit(0.074, -0.026, -0.32, 0.08, 0.28); digit(0.012, 0.022, 0.55, 0.085, 0.25);
  }
  const g = s.geometry(); if (look !== 'star') { while (weak.length < s.pos.length / 3) weak.push(0); g.setAttribute('weak', new THREE.Float32BufferAttribute(weak, 1)); } return g;
}

const SMALL = { chains: CHAINS, bones: BONES, arm: ARM, bind, light: 0.3, get body() { return made ||= sculpt(bind()); } }; let made = null;
// Her sisters' bones and bodies. Each icicle of the fan has a bone of its own, because they fly off and grow back.
const KIN = {}; export const sister = (look) => KIN[look] ||= (() => {
  const fans = look === 'sun' ? FEW.fan.map(({ at, way, long }, i) => ({ name: 'fan' + i, on: 'chest', from: 'waist', top: at, n: 1, link: long, way: () => dir(way), air: 0, sway: 0, fling: 0, ease: 20, phase: 0, out: V() })) : [], chains = [...CHAINS, ...fans], bones = [...BONES, ...fans.map((c) => [c.name + '_0', c.name + '_0', c.name + '_1'])];
  const all = () => { const j = bind(); for (const c of fans) { j[c.name + '_0'] = c.top.clone(); j[c.name + '_1'] = c.top.clone().addScaledVector(c.way(0), c.link); } return j; }; return { chains, bones, arm: ARM, bind: all, light: look === 'sun' ? 0.3 : 0.2, body: sculpt(all(), look, bones, FEW.fan) };
})();
// what the small witch is built on. The big witch's looks (queens.js) have plans of their own
const POSES = { // where each hand is, for her right side, from the middle of her shoulders, and which way the fingers go
  drift: { hand: V(0.4, -0.3, -0.16), pole: V(0.7, -0.5, 0.6), way: V(0.7, -0.5, -0.5) }, cross: { hand: V(-0.1, -0.08, -0.25), pole: V(1, -0.8, 0), way: V(-0.7, 0.7, -0.1) }, over: { hand: V(0.17, -0.09, -0.4), pole: V(1, 0.05, 0.3), way: V(-0.9, 0.05, -0.4) }, under: { hand: V(0.15, -0.4, -0.34), pole: V(1, -0.9, 0.3), way: V(-0.8, 0.1, -0.6) },
  ward: { hand: V(0.12, 0.0, -0.42), pole: V(1, -0.6, 0.2), way: V(-0.2, 1, -0.3) }, draw: { hand: V(0.55, 0.02, 0.14), pole: V(0.6, -0.9, 0.6), way: V(0.9, 0.35, 0.1) }, aim: { hand: V(0.32, -0.2, -0.42), pole: V(0.8, -1, 0.1), way: V(0, 0.1, -1) }, throw: { hand: V(0.24, -0.12, -0.5), pole: V(0.6, -1, 0.1), way: V(-0.3, 0, -1) }, thrown: { hand: V(0.0, -0.34, -0.42), pole: V(0.8, -0.8, 0), way: V(-0.8, -0.3, -0.6) },
  spread: { hand: V(0.5, 0.16, -0.04), pole: V(0.5, -1, 0.4), way: V(0.8, 0.6, -0.2) }, call: { hand: V(0.3, 0.44, -0.16), pole: V(1, -0.2, 0.2), way: V(0.2, 1, -0.2) },
};
const FLAKES = 54, FOLDS = () => 0.03; // how far in her skirt's folds go
// Her head turns to look at you, and her body only comes round after it. Mike: "Witches should turn their head to look at you, especially the big ones". `turn`, `up`, `down`: as far as a neck goes (radians). `quick`: how soon it gets there, for a small one and a big one. `behind`: once you're farther round than this she keeps looking over the shoulder she's looking over, or her head would whip round as you cross behind her.
export const GAZE = { turn: 1.15, up: 0.5, down: 0.75, quick: [10, 7], behind: 2.3, hair: [1, 0.7, 0.45, 0.25], nod: [1, 0.3] };
const UP = V(0, 1, 0), SIDE = V(1, 0, 0);
export class WitchArt {
  constructor(scene, size = WITCH.size, plan = SMALL) {
    this.size = size; this.plan = plan; const j = plan.bind(), made = plan.body; this.scene = scene; this.material = poly({ side: THREE.DoubleSide, rim: 0.5 }); this.body = new Body(made, this.material, plan.bones, j); this.bind = j; this.group = this.body.group; this.group.scale.setScalar(this.size); this.group.rotation.order = 'YXZ'; scene.add(this.group);
    // To fade evenly, her nearest surface is found first, unseen, and only that is drawn over the sky. Otherwise you'd see her insides. The blend is by a constant, because a pixel's own alpha says how much it glows.
    const m = this.material, was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (s, r) => { was.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += ${plan.light} * vColor.rgb;`); }; m.customProgramCacheKey = () => key + 'witch' + plan.light; // she's lit a little from inside, in her own colors, so her hair stays white against the sky with the sun behind her
    Object.assign(m, { transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth, blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor }); this.first = new THREE.SkinnedMesh(made, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, transparent: true /* or it goes before every other witch, whatever its turn */ })); this.first.frustumCulled = false; this.first.bind(this.body.mesh.skeleton, new THREE.Matrix4()); this.first.renderOrder = 1; this.body.mesh.renderOrder = 2; this.group.add(this.first);
    this.vel = V(); this.time = 0; this.dirs = new Map(plan.chains.map((c) => [c, Array.from({ length: c.n }, (_, i) => c.way(i))])); this.at = { L: POSES.drift.hand.clone().setX(-0.4), R: POSES.drift.hand.clone() }; this.way = { L: V(-0.7, -0.5, -0.5), R: V(0.7, -0.5, -0.5) }; this.lean = 0; this.head = { turn: 0, up: 0, v: { turn: 0, up: 0 } }; this.wait = 0;
    this.storm = new Storm(scene); this.storm.ink = LIGHT; this.star = new Star(scene);
    const f = new THREE.MeshBasicMaterial({ color: 0xdff8ff, fog: false }); f.userData.shine = true; this.flakes = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), f, FLAKES); this.flakes.frustumCulled = false; scene.add(this.flakes);
  }
  // pose: { L, R } names from POSES. charge: 0 to 1, how big the star between her hands is. vel: how she moves, in meters a second. spin: how fast she turns like a top, in radians a second, on top of `yaw`. here: 0 to 1, how much of her has faded in.
  // look: how far up she looks when there's nobody to look at. watch: where the one she's looking at is.
  gaze(dt, yaw, look, watch, here) {
    const g = this.head, G = this.group; let turn = 0, up = look + this.lean * 0.8;
    if (watch) { const v = watch.clone().sub(V(0, 1.6 * this.size, 0).add(G.position)).applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(G.rotation.x, yaw, G.rotation.z, 'YXZ')).invert()); turn = Math.atan2(-v.x, -v.z); if (Math.abs(turn) > GAZE.behind && Math.abs(g.turn) > 0.3) turn = Math.abs(turn) * Math.sign(g.turn); turn = clamp(turn, -GAZE.turn, GAZE.turn) * here; turn = lerp(g.turn, turn, clamp01(Math.hypot(v.x, v.z) / (0.6 * this.size))); /* right over her there's no side to turn to, or she'd whip from one to the other */ up = clamp(Math.atan2(v.y, Math.hypot(v.x, v.z)), -GAZE.down, GAZE.up); }
    const w = GAZE.quick[this.size > WITCH.size ? 1 : 0], e = Math.exp(-w * dt); for (const [k, goal] of [['turn', turn], ['up', up]]) { const off = g[k] - goal, s = (g.v[k] + w * off) * dt; g[k] = goal + (off + s) * e; g.v[k] = (g.v[k] - w * s) * e; } // it starts and stops softly
    return g;
  }
  update(dt, { pos, yaw, vel, pose, charge = 0, look = 0.05, watch = null, turn = 0, spin = 0, here = 1 }, eye) {
    this.time += dt; const T = this.time, G = this.group, ease = (r) => 1 - Math.exp(-r * dt); this.vel.lerp(vel, ease(3)); const local = this.vel.clone().applyAxisAngle(V(0, 1, 0), -yaw).divideScalar(this.size), ahead = clamp01(-local.z / 14);
    this.lean += (0.75 * ahead - this.lean) * ease(3); G.position.copy(pos).add(V(0, 0.12 * Math.sin(T * 1.6), 0)); G.rotation.set(-this.lean, yaw + turn, -clamp01(Math.abs(local.x) / 12) * Math.sign(local.x) * 0.3);
    this.faded = !(here > 0.004); G.visible = !this.faded; this.material.blendAlpha = here; this.body.mesh.castShadow = here > 0.5;
    const j = {}, B = this.bind; for (const n of ['pelvis', 'waist', 'chest', 'neck', 'headTop']) j[n] = B[n].clone(); const breath = 0.006 * Math.sin(T * 1.9); j.chest.y += breath; j.waist.z -= 0.012; j.chest.z += 0.004; j.neck.copy(j.chest).add(B.neck).sub(B.chest); const head = this.gaze(dt, yaw, look, watch, here), turns = { neck: head.turn * 0.5, head: head.turn }; j.headTop.copy(j.neck).add(V(0, 0.3, 0).applyAxisAngle(SIDE, head.up).applyAxisAngle(UP, head.turn));
    for (const [s, k] of SIDES) { const own = typeof pose[s] !== 'string' && pose[s], p = own ? { pole: V(1, -0.6, 0.2), hand: own.at.clone().setX(k * own.at.x).sub(B.chest), way: own.way.clone().setX(k * own.way.x) } : POSES[pose[s]], fast = own ? 30 : /^throw/.test(pose[s]) ? 17 : 6, want = p.hand.clone().setX(k * p.hand.x).add(V(0.012 * Math.sin(T * 1.3 + k), 0.014 * Math.sin(T * 1.7 + k), 0.01 * Math.sin(T * 1.1))); this.at[s].lerp(want, ease(fast)); this.way[s].lerp(dir(p.way.clone().setX(k * p.way.x)), ease(fast)); const sh = j['shoulder' + s] = B['shoulder' + s].clone().add(V(0, breath + 0.02 * clamp01(this.at[s].y * 3), 0)), arm = reach(sh, j.chest.clone().add(this.at[s]), this.plan.arm.upper, this.plan.arm.fore, V(k * p.pole.x, p.pole.y, p.pole.z)); j['elbow' + s] = arm.mid; j['wrist' + s] = arm.end; j['fingers' + s] = arm.end.clone().addScaledVector(dir(dir(arm.end.clone().sub(arm.mid)).multiplyScalar(0.6).add(this.way[s])), this.plan.arm.hand); }
    // Cloth and hair: each link wants its own way down, bent by the air she flies through and thrown out by a spin, and gets there late.
    const place = (bone, from, p) => { const a = B[from], b = this.plan.bones.find((q) => q[0] === bone), was = dir(B[b[2]].clone().sub(B[b[1]])), is = dir(j[b[2]].clone().sub(j[b[1]])); const t = turns[bone] || 0; return p.clone().sub(a).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(was, is.applyAxisAngle(UP, -t))).applyAxisAngle(UP, t).add(j[from]); }, wind = local.clone().multiplyScalar(-0.1).applyAxisAngle(V(1, 0, 0), this.lean), down = V(0, -1, 0).applyAxisAngle(V(1, 0, 0), this.lean), fling = Math.min(1.05, Math.abs(spin) / 13); wind.clampLength(0, 1.5);
    for (const c of this.plan.chains) { const D = this.dirs.get(c); let p = c.on === 'pelvis' ? c.top.clone() : c.on === 'head' ? place('head', 'neck', c.top) : place(c.on, c.from, c.top); j[c.name + '_0'] = p; for (let i = 0; i < c.n; i++) { const round = c.on === 'head' ? head.turn * (GAZE.hair[i] ?? 0) : 0, nod = c.on === 'head' && c.n === CURLS ? head.up * (GAZE.nod[i] ?? 0) : 0, rest = c.way(i).applyAxisAngle(SIDE, nod).applyAxisAngle(UP, round).add(down).add(V(0, 1, 0)), w = T * (1.7 + 0.5 * wind.length()) - i * 0.9 + c.phase, much = c.sway * (1 + i * 0.6) * (1 + wind.length()); rest.addScaledVector(wind, c.air * (0.7 + 0.4 * i)).addScaledVector(c.out.clone().applyAxisAngle(UP, round), fling * (c.fling ?? 1)).add(V(Math.sin(w) * much, 0, Math.cos(w * 0.83 + 1) * much)); D[i].lerp(dir(rest), ease(c.ease / (1 + i * 0.45))).normalize(); if (c.inside) D[i].copy(inside(j, this.skirts ||= this.plan.chains.filter((q) => q.name.startsWith('skirt')), this.plan.gap || FOLDS, p, D[i], c.link, i)); if (round) turns[`${c.name}_${i}`] = round; j[`${c.name}_${i + 1}`] = p = p.clone().addScaledVector(D[i], c.link); } }
    this.body.pose(j, turns); G.updateMatrixWorld(true); this.j = j;
    // The star of ice between her hands, and the light that crackles from them into it.
    const mid = this.held(); this.star.update(dt, mid, charge * here * Math.min(3, Math.max(1, mid.distanceTo(eye) / 22))); this.wait -= dt;
    if (this.wait <= 0 && dt > 0 && charge > 0.05) { this.wait = 0.05; for (const s of this.sparks()) for (let i = 0; i < 2; i++) this.storm.bolt(() => this.tip(s), () => this.held().add(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.25)), { life: 0.09, w: 0.0062, bow: 0.12, hot: 1.1, piece: 0.1 }); const out = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.7 * charge); this.storm.bolt(() => this.held(), () => this.held().add(out), { life: 0.08, w: 0.006, bow: 0.14, hot: 1.1, piece: 0.12 }); }
    // Splinters of ice whirl round her while she comes or goes.
    const many = Math.sin(Math.PI * clamp01(here)) ** 0.6, m = new THREE.Matrix4(), q = new THREE.Quaternion(); this.flakes.visible = many > 0.02; if (this.flakes.visible) for (let i = 0; i < FLAKES; i++) { const u = i / FLAKES, a = i * 2.4 + T * (7 + 3 * (i % 3)), y = lerp(-0.7, 2.0, (u * 7.3 + T * 0.35) % 1), r = (0.24 + 0.3 * clamp01((y + 0.7) / 2) + 0.75 * (1 - here) ** 1.5 + 0.12 * (i % 4)) * this.size, z = (0.012 + 0.02 * ((i * 7) % 5) / 5) * this.size * many; q.setFromAxisAngle(V(0.6, 0.8, 0), T * 6 + i); m.compose(V(Math.sin(a) * r, y * this.size, Math.cos(a) * r).add(G.position), q, V(z, z * 2.4, z)); this.flakes.setMatrixAt(i, m); } this.flakes.instanceMatrix.needsUpdate = true;
    this.storm.update(dt, eye, pos);
  }
  out(v) { return v.clone().applyMatrix4(this.group.matrixWorld); }
  tip(s) { return this.out(this.j['fingers' + s]); }
  sparks() { return ['L', 'R']; } // the hands the light crackles from
  held() { return this.tip('L').add(this.tip('R')).multiplyScalar(0.5); }
  dispose() { this.star.dispose(); this.scene.remove(this.group, this.flakes, this.storm.halo, this.storm.core, this.storm.pool); }
}

// A star of ice with a soft light round it. Mike wants the spell blue, because it freezes you. The laser giant's beam is a deep blue line, so hers is pale, sharp and tumbling.
export const star = () => { const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0xe4faff, fog: false }), n = new THREE.MeshBasicMaterial({ color: 0x86dcff, fog: false }); m.userData.shine = n.userData.shine = true; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, long = i % 2 ? 0.62 : 0.95, p = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), i % 2 ? n : m); p.scale.set(0.12, long / 2, 0.09); p.position.set(Math.sin(a) * long * 0.5, Math.cos(a) * long * 0.5, 0); p.rotation.z = -a; g.add(p); } for (const k of [-1, 1]) { const p = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), m); p.scale.set(0.12, 0.12, 0.34); p.position.z = k * 0.28; g.add(p); } return g; };
export class Star {
  constructor(scene) { this.scene = scene; this.t = 0; this.mesh = star(); this.halo = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), new THREE.MeshBasicMaterial({ color: 0x2fb4ff, transparent: true, opacity: 0.4, depthWrite: false, fog: false })); this.halo.material.userData.shine = true; scene.add(this.mesh, this.halo); }
  update(dt, pos, on) { this.t += dt; const t = this.t; this.mesh.visible = this.halo.visible = on > 0.01; this.mesh.position.copy(pos); this.halo.position.copy(pos); this.mesh.rotation.set(t * 3.1, t * 4.3, t * 9); this.mesh.scale.setScalar(Math.max(1e-3, on)); this.halo.scale.setScalar(Math.max(1e-3, on * (1 + 0.1 * Math.sin(t * 41)))); }
  dim(on) { if (on === !!this.dark) return; this.dark = on; for (const m of new Set(this.mesh.children.map((o) => o.material))) { m.userData.pale ??= m.color.getHex(); m.color.setHex(on ? DARK.ice : m.userData.pale); } this.halo.material.color.setHex(on ? DARK.halo : 0x2fb4ff); }
  dispose() { this.scene.remove(this.mesh, this.halo); }
}
const DARK = { ice: 0x0c3aa0, halo: 0x0a2f86 };
// A witch who's fading lays down where she is before she's drawn (`first`). So each is done with before the one in front of her begins, or a faint one would cut a hole in the witch behind her.
export function inTurn(arts, eye) { arts.filter((a) => a.first).map((a) => ({ a, d: a.group.position.distanceTo(eye) })).sort((a, b) => b.d - a.d).forEach(({ a }, i) => { a.first.renderOrder = 1 + 0.02 * i; a.body.mesh.renderOrder = 1.01 + 0.02 * i; }); }
export class Spell {
  constructor(scene, storm) { this.scene = scene; this.storm = storm; const ball = (r, color, opacity) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false })); m.material.userData.shine = true; m.visible = false; scene.add(m); return m; }; const splinter = (...a) => { const m = ball(...a); m.geometry = new THREE.OctahedronGeometry(a[0] * 1.25, 0).scale(0.5, 0.5, 1.7); return m; }; this.star = new Star(scene); this.core = ball(0.2, 0xffffff, 1); this.tail = Array.from({ length: 16 }, (_, i) => splinter(0.36 * (1 - i / 17), i % 2 ? 0x7fdcff : 0xd2f6ff, 0.55 * (1 - i / 16))); this.path = []; this.t = 0; this.wait = 0; }
  // `k`: drawn bigger when it's far off, so a spell coming at 100 m/s never starts as a speck.
  // `ready`: a slash would send it back, and the twinkle on it (twinkle.js) says so. The ice goes dark blue behind that, or a white star on a white star is no signal at all.
  update(dt, pos, on = 1, k = 1, ready = false) {
    this.t += dt; const show = on > 0.01; if (show) this.path.unshift(pos.clone()); this.path.length = Math.min(this.path.length, 60); for (const m of [this.core]) { m.visible = show; m.position.copy(pos); m.rotation.set(this.t * 9, this.t * 7, 0); m.scale.setScalar(Math.max(1e-3, k * Math.min(on, 1.3) * (1 + 0.12 * Math.sin(this.t * 41)))); }
    this.star.dim(ready); this.core.material.color.setHex(ready ? DARK.ice : 0xffffff); this.star.update(dt, pos, on * k);
    this.tail.forEach((m, i) => { const p = this.path[(i + 1) * 3]; m.visible = show && !!p; if (p) { m.position.copy(p); m.lookAt(this.path[(i + 1) * 3 - 2]); m.rotateZ(this.t * 5 + i); m.scale.setScalar(Math.max(1e-3, k * Math.min(on, 1.4))); } });
    this.wait -= dt; if (show && !ready && this.wait <= 0 && dt > 0) { this.wait = 0.045; const r = () => (Math.random() - 0.5) * 2.4; for (let i = 0; i < 2; i++) { const off = V(r(), r(), r()); this.storm.bolt(() => this.core.position.clone(), () => this.core.position.clone().add(off), { life: 0.08, w: 0.012, bow: 0.25, hot: 1.1, piece: 0.2 }); } const p = this.path[Math.min(this.path.length - 1, 20 + Math.floor(Math.random() * 20))]; if (p) this.storm.bolt(() => this.core.position.clone(), () => p, { life: 0.09, w: 0.014, bow: 0.4, piece: 0.3 }); }
  }
  dispose() { this.star.dispose(); this.scene.remove(this.core, ...this.tail); }
}
