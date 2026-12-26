// The witch: a sorceress in a long black robe who flies over the town, with lightning in her hands. A look only: nothing in the game puts her there yet.
// Mike's picture: long black robe, long dark hair with silver beads, arms raised, light crackling from her hands.
// Her robe, sleeves and hair hang in chains of short links. Each link leans with the wind of her own flight and follows late, so the cloth trails and settles.
import { THREE, V, clamp01, dir, lerp, rng } from '../math.js';
import { reach } from '../giant.js';
import { Skin, Body, mirror } from './body.js';
import { poly } from './look.js';
import { Storm } from './storm.js';

export const WITCH = { size: 1.55 }; // how much bigger than a person, so she reads from across the town. The robe below her feet comes on top
const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k), mix = (a, b, t) => a.clone().lerp(b, clamp01(t)), TAU = Math.PI * 2;
const SKIN = C(0xc9d3e2), SHADOW = C(0x8f9bb8), BLACK = C(0x15141f), FOLD = C(0x25243a), ASH = C(0xc6cde2), HAIR = C(0x14121a), SHEEN = C(0x2b2838), SILVER = C(0xdfe7f5), DULL = C(0x8d99b0), FACE = C(0x68718f), CHEEK = C(0x4c5474), LIP = C(0x4a4c68), KOHL = C(0x0f0e18), NAIL = C(0x1a1826);
const LIGHT = { SEA: C(0x8a7cff), PALE: C(0xcfd4ff), WHITE: C(0xffffff), CORE: new THREE.Color(0xf4f1ff), HALO: new THREE.Color(0x7f6bff), pool: 0x9a8cff };
const SIDES = [['L', -1], ['R', 1]];

// --- what hangs ---------------------------------------------------------------------------------
const SKIRT = 10, LINKS = 3, STRANDS = 15, CURLS = 4;
// Angle 0 is straight ahead, and it goes round by her right.
const hip = (a, y = 0.94) => V(Math.sin(a) * 0.168, y, -Math.cos(a) * 0.128);
const fall = (a) => { const back = (1 - Math.cos(a)) / 2; return { long: 0.43 + 0.12 * back, out: 0.2 + 0.24 * back }; }; // longer behind her, like a train
const CHAINS = [];
for (let i = 0; i < SKIRT; i++) { const a = i / SKIRT * TAU, { long, out } = fall(a), o = V(Math.sin(a), 0, -Math.cos(a)); CHAINS.push({ name: 'skirt' + i, on: 'pelvis', top: hip(a), n: LINKS, link: long, way: (k) => dir(V(0, -1, 0).addScaledVector(o, out * [0.5, 0.75, 1.9][k])), air: 0.55, sway: 0.035, ease: 7, phase: a }); }
for (let i = 0; i < STRANDS; i++) { const a = Math.PI + (i / (STRANDS - 1) - 0.5) * 3.7, o = V(Math.sin(a), 0, -Math.cos(a)), across = V(Math.cos(a), 0, Math.sin(a)), side = Math.abs(i / (STRANDS - 1) - 0.5) * 2; CHAINS.push({ name: 'hair' + i, on: 'head', top: V(0, 1.685 - 0.03 * side, 0.012).addScaledVector(o, 0.088), n: CURLS, link: 0.185 - 0.03 * side, way: (k) => dir(V(0, -1, 0).addScaledVector(o, [0.34, 0.1, 0.2, 0.42][k]).addScaledVector(across, (k % 2 ? 1 : -1) * (i % 2 ? 0.2 : 0.13)).add(V(o.x * 0.12, 0, 0))), air: 1.1, sway: 0.09, ease: 6, phase: i * 1.7 }); }
const ARM = { upper: 0.27, fore: 0.26, hand: 0.1 }, bindArm = (k) => { const sh = V(k * 0.165, 1.375, 0), el = sh.clone().addScaledVector(dir(V(k, 0.02, -0.12)), ARM.upper), wr = el.clone().addScaledVector(dir(V(k * 0.32, 1, -0.12)), ARM.fore); return { sh, el, wr, end: wr.clone().addScaledVector(dir(wr.clone().sub(el)), ARM.hand) }; };
for (const [s, k] of SIDES) { const { el, wr } = bindArm(k); CHAINS.push({ name: 'sleeve' + s, on: 'foreArm' + s, from: 'elbow' + s, top: el.clone().lerp(wr, 0.22), n: 3, link: 0.23, way: () => V(k * 0.04, -1, 0.05).normalize(), air: 0.7, sway: 0.06, ease: 7, phase: k }); }

const CORE = [['pelvis', 'pelvis', 'waist'], ['chest', 'waist', 'chest'], ['neck', 'chest', 'neck'], ['head', 'neck', 'headTop'], ...SIDES.flatMap(([s]) => [['upperArm' + s, 'shoulder' + s, 'elbow' + s], ['foreArm' + s, 'elbow' + s, 'wrist' + s], ['hand' + s, 'wrist' + s, 'fingers' + s]])];
const BONES = [...CORE, ...CHAINS.flatMap((c) => Array.from({ length: c.n }, (_, i) => [c.name + '_' + i, c.name + '_' + i, c.name + '_' + (i + 1)]))];
function bind() {
  const j = { pelvis: V(0, 0.94, 0), waist: V(0, 1.08, 0), chest: V(0, 1.38, 0.005), neck: V(0, 1.47, 0.005), headTop: V(0, 1.77, 0) };
  for (const [s, k] of SIDES) { const a = bindArm(k); j['shoulder' + s] = a.sh; j['elbow' + s] = a.el; j['wrist' + s] = a.wr; j['fingers' + s] = a.end; }
  for (const c of CHAINS) { let p = c.top.clone(); j[c.name + '_0'] = p; for (let i = 0; i < c.n; i++) j[c.name + '_' + (i + 1)] = p = p.clone().addScaledVector(c.way(i), c.link); } return j;
}
// Which links carry a point `t` links down a chain. A little of the next one near a joint, so cloth bends round.
const along = (name, n, t, k = 1) => { const i = Math.max(0, Math.min(n - 1, Math.floor(t))), f = t - i, o = {}; if (f < 0.35 && i > 0) { o[`${name}_${i - 1}`] = k * (0.5 - f / 0.7); o[`${name}_${i}`] = k * (0.5 + f / 0.7); } else if (f > 0.65 && i < n - 1) { o[`${name}_${i}`] = k * (1.5 - (f - 0.65) / 0.7 - 0.5); o[`${name}_${i + 1}`] = k * ((f - 0.65) / 0.7); } else o[`${name}_${i}`] = k; return o; };

function sculpt(j) {
  const s = new Skin(BONES.map((b) => b[0])), rand = rng(8), W = (n) => ({ [n]: 1 }), tube = (rows, col, n = 7, more) => s.loft(rows.map(([p, d, a, b, w]) => { const u = dir(d), x = dir(Math.abs(u.y) > 0.9 ? V(1, 0, 0).addScaledVector(u, -u.x) : V(0, 1, 0).cross(u)), y = u.clone().cross(x); return { w, pts: Array.from({ length: n }, (_, i) => p.clone().addScaledVector(x, Math.cos(i / n * TAU) * a).addScaledVector(y, Math.sin(i / n * TAU) * b)) }; }), typeof col === 'function' ? col : () => col, more);
  // The bodice: close-fitting, from the hips to a high collar.
  const waist = { pelvis: 0.5, chest: 0.5 }, half = (w, f, b) => [[0, -f], [w * 0.45, -f * 0.97], [w * 0.85, -f * 0.6], [w, 0], [w * 0.8, b * 0.65], [w * 0.4, b * 0.98], [0, b]];
  s.loft([mirror(half(0.165, 0.128, 0.13), 0.93, W('pelvis')), mirror(half(0.142, 0.108, 0.108), 1.02, W('pelvis')), mirror(half(0.116, 0.09, 0.085), 1.1, waist), mirror(half(0.128, 0.104, 0.09), 1.19, W('chest')), mirror(half(0.146, 0.132, 0.1), 1.27, W('chest')), mirror(half(0.158, 0.112, 0.105), 1.345, W('chest')), mirror(half(0.15, 0.082, 0.09), 1.4, W('chest')), mirror(half(0.07, 0.056, 0.062), 1.435, W('chest')), mirror(half(0.05, 0.05, 0.05), 1.475, W('neck'))], (i, k) => (i === 7 ? BLACK : k % 6 === 0 || k % 6 === 3 ? FOLD : BLACK), { capEnd: false, capStart: false });
  tube([[V(0, 1.45, 0.004), V(0, 1, 0), 0.043, 0.043, W('neck')], [V(0, 1.52, 0), V(0, 1, 0), 0.04, 0.042, { neck: 0.4, head: 0.6 }]], SKIN, 8);
  // A girdle of silver low on her hips, with a long end down the front.
  s.loft([0.985, 0.99, 1.015, 1.02].map((y, i) => mirror(half(0.158 + (i % 3 ? 0.012 : 0), 0.122 + (i % 3 ? 0.012 : 0), 0.12 + (i % 3 ? 0.012 : 0)), y, W('pelvis'))), (i, k) => (k % 2 ? SILVER : DULL), { capStart: false, capEnd: false });
  const gem = (p, r, w, col = SILVER) => { const t = [V(r, 0, 0), V(0, 0, r), V(-r, 0, 0), V(0, 0, -r)]; for (let i = 0; i < 4; i++) for (const y of [1.35, -1.35]) s.tri(p.clone().add(t[i]), p.clone().add(t[(i + 1) % 4]), p.clone().add(V(0, y * r, 0)), w, w, w, i % 2 ? col : mix(col, DULL, 0.6), p); };
  gem(V(0, 1.0, -0.142), 0.026, W('pelvis')); gem(V(0, 1.405, -0.088), 0.02, W('chest'));

  // The skirt: folds that deepen on the way down, black at her hips and ash at the ragged hem.
  const N = 30, at = (a, t) => { const q = ((a / TAU) % 1 + 1) % 1 * SKIRT, i = Math.floor(q) % SKIRT, m = (i + 1) % SKIRT, f = q - Math.floor(q), on = (k) => { const c = CHAINS[k], u = Math.min(t, LINKS), n = Math.min(LINKS - 1, Math.floor(u)); return j[`${c.name}_${n}`].clone().lerp(j[`${c.name}_${n + 1}`], t - n); }; const p = on(i).lerp(on(m), f), out = V(Math.sin(a), 0, -Math.cos(a)); p.addScaledVector(out, 0.012 * f * (1 - f) * 4 * (1 + t)); const w = {}; for (const [k, share] of [[i, 1 - f], [m, f]]) for (const [n, v] of Object.entries(along(CHAINS[k].name, LINKS, t, share))) w[n] = (w[n] || 0) + v; return { p, out, w }; };
  const rows = [0, 0.35, 0.8, 1.3, 1.8, 2.3, 2.75, 3.15], tear = Array.from({ length: N }, (_, k) => (k % 2 ? 0.28 : 0) + rand() * 0.22), rings = rows.map((t, r) => { const pts = [], w = []; for (let k = 0; k < N; k++) { const a = k / N * TAU, q = at(a, t + (r === rows.length - 1 ? tear[k] : 0)); pts.push(q.p.addScaledVector(q.out, (k % 3 === 0 ? 1 : k % 3 === 1 ? -0.2 : -0.75) * 0.034 * t ** 1.05)); w.push(q.w); } return { pts, w: t < 0.2 ? { pelvis: 1 } : w }; });
  const first = s.pos.length / 3; s.loft(rings, (r, k) => (k % 3 === 0 ? FOLD : k % 3 === 1 ? BLACK : C(0x0f0e17)), { capStart: false, capEnd: false });
  for (let i = first; i < s.pos.length / 3; i++) { const y = s.pos[i * 3 + 1], c = mix(new THREE.Color().fromArray(s.col, i * 3), ASH, clamp01((0.42 - y) / 1.05) ** 1.5); c.toArray(s.col, i * 3); } // it fades corner by corner, so there are no bands

  // Head: a long pale face, high cheekbones, heavy-lidded eyes in dark paint. Calm.
  const H = W('head'), face = [[1.468, [[0, -0.09], [0.018, -0.088], [0.03, -0.066], [0.036, -0.02], [0.03, 0.02], [0.015, 0.03], [0, 0.03]]], [1.496, [[0, -0.103], [0.024, -0.099], [0.047, -0.07], [0.062, -0.012], [0.056, 0.04], [0.03, 0.06], [0, 0.062]]], [1.528, [[0, -0.107], [0.027, -0.102], [0.057, -0.073], [0.072, -0.004], [0.066, 0.06], [0.036, 0.082], [0, 0.086]]], [1.565, [[0, -0.104], [0.03, -0.1], [0.069, -0.074], [0.08, 0], [0.074, 0.066], [0.04, 0.094], [0, 0.098]]], [1.592, [[0, -0.099], [0.03, -0.095], [0.074, -0.07], [0.084, 0], [0.078, 0.07], [0.042, 0.1], [0, 0.104]]], [1.628, [[0, -0.099], [0.032, -0.091], [0.07, -0.066], [0.084, 0], [0.079, 0.07], [0.042, 0.1], [0, 0.105]]], [1.65, [[0, -0.109], [0.036, -0.105], [0.073, -0.07], [0.084, 0], [0.078, 0.07], [0.042, 0.1], [0, 0.104]]], [1.7, [[0, -0.106], [0.036, -0.1], [0.069, -0.062], [0.08, 0.004], [0.072, 0.066], [0.038, 0.092], [0, 0.095]]], [1.745, [[0, -0.075], [0.028, -0.07], [0.052, -0.04], [0.06, 0.01], [0.054, 0.052], [0.028, 0.07], [0, 0.072]]], [1.768, [[0, -0.02], [0.01, -0.018], [0.018, -0.006], [0.02, 0.01], [0.018, 0.024], [0.01, 0.03], [0, 0.03]]]];
  s.loft(face.map(([y, h]) => mirror(h, y, H)), (i, k) => (i === 0 ? CHEEK : k > 1 && k < 10 ? CHEEK : FACE)); // her hair keeps her face in shadow: what shows is her eyes
  s.loft([[1.64, 0.007, -0.112, -0.095], [1.6, 0.009, -0.12, -0.095], [1.568, 0.0135, -0.129, -0.095], [1.558, 0.011, -0.112, -0.095]].map(([y, w, f, b]) => ({ w: H, pts: [V(-w, y, b), V(-w * 0.45, y, f), V(w * 0.45, y, f), V(w, y, b)] })), (i) => (i === 2 ? CHEEK : FACE));
  const mid = V(0, 1.6, 0), put = (pts, col) => { for (const k of [-1, 1]) s.patch(pts.map(([x, y, z]) => V(k * x, y, z)), H, col, mid); };
  put([[0.013, 1.61, -0.103], [0.034, 1.584, -0.1], [0.066, 1.594, -0.083], [0.08, 1.632, -0.05], [0.058, 1.64, -0.086], [0.03, 1.636, -0.099], [0.013, 1.626, -0.104]], KOHL); // dark paint round the eyes, drawn out to the temples
  put([[0.019, 1.614, -0.1065], [0.036, 1.6045, -0.104], [0.056, 1.614, -0.0925], [0.036, 1.6215, -0.103]], new THREE.Color(0.95, 1.05, 1.62)); // her eyes shine by themselves
  put([[0, 1.529, -0.1125], [0.014, 1.532, -0.1085], [0.026, 1.526, -0.1035], [0.013, 1.516, -0.108], [0, 1.514, -0.112]], LIP);
  put([[0.012, 1.646, -0.1125], [0.036, 1.656, -0.109], [0.066, 1.655, -0.083], [0.036, 1.65, -0.11]], KOHL); // brows, nearly level

  // Hair: a dark cap parted in the middle, then long strands.
  s.loft([[1.56, 0.094, 0.09, -0.02], [1.63, 0.1, 0.1, -0.034], [1.69, 0.1, 0.1, -0.066], [1.745, 0.083, 0.082, -0.084], [1.785, 0.045, 0.045, -0.052], [1.795, 0.015, 0.018, -0.018]].map(([y, w, b, f]) => mirror([[0, f + (y > 1.68 ? -0.022 : 0.05)], [w * 0.5, f - (y > 1.68 ? 0.006 : -0.03)], [w * 0.92, f * 0.7], [w, 0.012], [w * 0.8, b * 0.72], [w * 0.42, b * 1.02], [0, b * 1.08]], y, H)), (i, k) => (k % 2 ? HAIR : SHEEN));
  for (let i = 0; i < STRANDS; i++) { const c = CHAINS[SKIRT + i], a = c.phase, wide = i % 2 ? 0.05 : 0.06, P = Array.from({ length: CURLS + 1 }, (_, k) => j[`${c.name}_${k}`]);
    const ring = (t, r, off = V()) => { const n = Math.min(CURLS - 1, Math.floor(t)), p = P[n].clone().lerp(P[n + 1], t - n).add(off), d = dir(P[n + 1].clone().sub(P[n])), o = dir(p.clone().sub(V(0, p.y, 0)).setY(0)), x = dir(d.clone().cross(o)), y = x.clone().cross(d); return { w: t < 0.05 ? H : along(c.name, CURLS, t), pts: Array.from({ length: 5 }, (_, q) => p.clone().addScaledVector(x, Math.cos(q / 5 * TAU) * r).addScaledVector(y, Math.sin(q / 5 * TAU) * r * 0.55)) }; };
    s.loft([ring(0, wide * 0.9), ring(0.6, wide * 1.15), ring(1.4, wide), ring(2.3, wide * 0.82), ring(3.2, wide * 0.5), ring(4 + rand() * 0.6, 0.003)], (r, q) => ((q + r + i) % 3 ? HAIR : SHEEN));
    { const o = V(Math.sin(a), 0, -Math.cos(a)), arc = [[0.012, 1.8, 0.018], [0.05, 1.79, 0.034], [0.086, 1.75, 0.05], [0.106, 1.7, wide * 0.95], [0.108, 1.62, wide]]; s.loft(arc.map(([r, y, half], q) => { const p = V(0, y, 0.006).addScaledVector(o, r), x = V(Math.cos(a), 0, Math.sin(a)), n = q < 2 ? V(0, 1, 0) : o; return { w: H, pts: [p.clone().addScaledVector(x, -half), p.clone().addScaledVector(n, 0.016), p.clone().addScaledVector(x, half), p.clone().addScaledVector(n, -0.012)] }; }), (r, q) => ((q + i) % 3 ? HAIR : SHEEN)); } // over the crown from the parting, so each strand starts at the top of her head
    for (const e of [0, 1]) { const x = V((rand() - 0.5) * 0.09, 0, (rand() - 0.5) * 0.05); s.loft([ring(0.8 + e, 0.009, x), ring(2 + e * 0.6, 0.009, x.clone().multiplyScalar(2)), ring(3.4 + e * 0.8, 0.002, x.clone().multiplyScalar(3.4))], () => HAIR); } // loose wisps
    if (i % 2 === 0) for (const t of [1.0, 1.65, 2.3, 2.95].slice(i % 4 ? 1 : 0)) { const n = Math.floor(t), p = P[n].clone().lerp(P[n + 1], t - n), o = dir(p.clone().setY(0)); gem(p.addScaledVector(o, wide * 0.62), 0.0125, along(c.name, CURLS, t)); } }
  // Silver in her hair: a thin circlet with a drop on her brow, a round knotwork clasp behind, and two curls standing up from it.
  s.loft([1.699, 1.7, 1.708, 1.709].map((y, i) => mirror([[0, -0.112], [0.045, -0.107], [0.088, -0.066], [0.105, 0.01], [0.088, 0.078], [0.046, 0.107], [0, 0.114]].map(([x, z]) => [x * (i % 3 ? 1.05 : 0.98), z * (i % 3 ? 1.05 : 0.98)]), y, H)), (i, k) => (k % 2 ? SILVER : DULL), { capStart: false, capEnd: false }); gem(V(0, 1.685, -0.12), 0.011, H);
  const knot = V(0, 1.69, 0.122); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b = a + TAU / 16, c = a - TAU / 16, p = (q, r, z) => knot.clone().add(V(Math.cos(q) * r, Math.sin(q) * r, z)); s.patch([p(c, 0.026, 0.004), p(a, 0.05, 0), p(b, 0.026, 0.004), p(a, 0.016, 0.014)], H, i % 2 ? SILVER : DULL, V(0, 1.69, 0)); } gem(knot.clone().add(V(0, 0, 0.012)), 0.013, H);
  for (const [k, big, low] of [[-1, 1, 0], [1, 1, 0], [-1, 0.62, 1], [1, 0.62, 1]]) { const pts = Array.from({ length: 12 }, (_, i) => { const u = i / 11, a = u * 4.6, r = 0.042 * big * (1 - u * 0.72); return V(k * (0.03 + 0.042 * low + 0.05 * Math.min(1, u * 2.4) * big + Math.sin(a) * r), 1.775 - 0.035 * low + 0.055 * Math.min(1, u * 2.2) * big - Math.cos(a) * r, 0.06 - u * 0.01); }); s.loft(pts.map((p, i) => { const d = dir(pts[Math.min(11, i + 1)].clone().sub(pts[Math.max(0, i - 1)])), x = V(0, 0, 1), y = d.clone().cross(x), r = 0.0085 * (0.6 + 0.4 * big) * (1 - i / 16); return { w: H, pts: [0, 1, 2, 3].map((q) => p.clone().addScaledVector(x, Math.cos(q * 1.571) * r).addScaledVector(y, Math.sin(q * 1.571) * r)) }; }), (i, q) => (q % 2 ? SILVER : DULL)); }

  for (const [sd, k] of SIDES) {
    const U = 'upperArm' + sd, F = 'foreArm' + sd, D = 'hand' + sd, sh = j['shoulder' + sd], el = j['elbow' + sd], wr = j['wrist' + sd], up = el.clone().sub(sh), fo = wr.clone().sub(el), P = (t) => sh.clone().addScaledVector(up, t), Q = (t) => el.clone().addScaledVector(fo, t);
    tube([[P(-0.22), up, 0.04, 0.048, W('chest')], [P(0.02), up, 0.066, 0.07, { chest: 0.55, [U]: 0.45 }], [P(0.4), up, 0.056, 0.06, W(U)], [P(0.92), up, 0.054, 0.058, { [U]: 0.7, [F]: 0.3 }]], (i, q) => (q % 2 ? BLACK : FOLD));
    tube([[Q(0.05), fo, 0.03, 0.03, W(F)], [Q(0.45), fo, 0.031, 0.031, W(F)], [Q(0.97), fo, 0.019, 0.022, { [F]: 0.7, [D]: 0.3 }]], SKIN, 6); // a bare forearm out of a wide sleeve
    // The sleeve opens wide past the elbow, and its lower edge hangs far down.
    const drape = CHAINS.find((c) => c.name === 'sleeve' + sd), M = 10, cuff = (p, d, r, deep, w0) => { const u = dir(d), y = dir(V(0, 1, 0).addScaledVector(u, -u.y)), low = Math.abs(u.y) > 0.75 ? V(k * 0.9, 0, 0.15).normalize() : y.clone().negate(), x = u.clone().cross(low).normalize(), pts = [], w = []; for (let i = 0; i < M; i++) { const a = i / M * TAU, c = Math.cos(a), below = Math.max(0, c), q = p.clone().addScaledVector(low, c * r).addScaledVector(x, Math.sin(a) * r * (1 - 0.45 * below)), e = deep * below ** 3; q.y -= e; pts.push(q); const t = Math.min(2.95, e / drape.link); w.push(e > 0.03 ? along(drape.name, 3, t, 1) : w0); } return { pts, w }; };
    s.loft([cuff(P(0.45), up, 0.058, 0.02, W(U)), cuff(P(0.75), up, 0.066, 0.06, W(U)), cuff(P(0.98), up.clone().add(fo), 0.078, 0.14, { [U]: 0.5, [F]: 0.5 }), cuff(Q(0.16), fo, 0.074, 0.26, W(F)), cuff(Q(0.36), fo, 0.076, 0.46, W(F)), cuff(Q(0.52), fo, 0.084, 0.62, W(F)), cuff(Q(0.56), fo, 0.086, 0.65, W(F))], (i, q) => (i === 5 ? DULL : (q + i) % 2 ? BLACK : FOLD), { capStart: false, capEnd: false });
    // Hand: long thin fingers, spread and a little curled, with dark nails. The palm faces ahead.
    const u = dir(fo), palm = dir(V(0, 0, -1).addScaledVector(u, u.z)), side = u.clone().cross(palm).normalize(); if (side.x * k > 0) side.negate(); const h = (a, b, c) => wr.clone().addScaledVector(u, a).addScaledVector(side, b).addScaledVector(palm, c), HW = W(D), slab = (rows, col) => s.loft(rows.map(([a, w, t]) => ({ w: HW, pts: [h(a, -w, -t), h(a, w, -t), h(a, w, t), h(a, -w, t)] })), () => col); // side: toward the thumb
    slab([[-0.012, 0.019, 0.014], [0.03, 0.03, 0.013], [0.082, 0.034, 0.01]], SKIN);
    const digit = (a, b, turn, len, curl) => { let p = h(a, b, 0), d = u.clone().multiplyScalar(Math.cos(turn)).addScaledVector(side, Math.sin(turn)); const r = [0.0088, 0.0078, 0.0062, 0.002], L = [0.42, 0.33, 0.25], rows = [[p, d, r[0]]]; for (let i = 0; i < 3; i++) { d = dir(d.clone().addScaledVector(palm, curl * (i + 0.6))); p = p.clone().addScaledVector(d, len * L[i]); rows.push([p, d, r[i + 1]]); } tube(rows.map(([q, e, z]) => [q, e, z, z, HW]), (i) => (i === 2 ? NAIL : SKIN), 5); };
    digit(0.078, 0.026, 0.2, 0.098, 0.2); digit(0.082, 0.009, 0.05, 0.108, 0.15); digit(0.08, -0.009, -0.12, 0.1, 0.2); digit(0.074, -0.026, -0.32, 0.08, 0.28); digit(0.012, 0.022, 0.55, 0.085, 0.25);
  }
  return s.geometry();
}

let made = null;
const POSES = { // where each hand is, for her right side, from the middle of her shoulders; `lean`: the body forward, `look`: the head down
  drift: { hand: V(0.42, -0.3, -0.16), pole: V(0.6, -0.5, 0.6), up: 0.25 }, call: { hand: V(0.53, 0.35, -0.06), pole: V(0.8, -1, 0.1), up: 0 }, draw: { hand: V(0.42, 0.24, 0.3), pole: V(1, -0.5, 0.5), up: 0.5 }, throw: { hand: V(0.3, 0.0, -0.5), pole: V(0.6, -1, 0.1), up: 0 },
};
export class WitchArt {
  constructor(scene) {
    const j = bind(); made ||= sculpt(j); this.scene = scene; this.material = poly({ side: THREE.DoubleSide, rim: 0.5 }); this.body = new Body(made, this.material, BONES, j); this.bind = j; this.group = this.body.group; this.group.scale.setScalar(WITCH.size); this.group.rotation.order = 'YXZ'; scene.add(this.group);
    this.vel = V(); this.time = 0; this.dirs = new Map(CHAINS.map((c) => [c, Array.from({ length: c.n }, (_, i) => c.way(i))])); this.at = { L: POSES.drift.hand.clone().setX(-0.42), R: POSES.drift.hand.clone() }; this.lean = 0; this.charge = 0; this.wait = 0;
    this.storm = new Storm(scene); this.storm.ink = LIGHT; const ball = (color, opacity) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false })); m.material.userData.shine = true; scene.add(m); return m; };
    this.balls = SIDES.map(([s]) => ({ s, core: ball(0xf6f4ff, 0.95), halo: ball(0x8d7bff, 0.35) }));
  }
  // pose: { L, R } names from POSES. charge: 0 to 1, how much light is in each hand: { L, R }. vel: how she moves, in meters a second.
  update(dt, { pos, yaw, vel, pose, charge, look = 0.05 }, eye) {
    this.time += dt; const T = this.time, G = this.group, ease = (r) => 1 - Math.exp(-r * dt); this.vel.lerp(vel, ease(3)); const local = this.vel.clone().applyAxisAngle(V(0, 1, 0), -yaw).divideScalar(WITCH.size), ahead = clamp01(-local.z / 14);
    this.lean += (0.75 * ahead - this.lean) * ease(3); G.position.copy(pos).add(V(0, 0.12 * Math.sin(T * 1.6), 0)); G.rotation.set(-this.lean, yaw, -clamp01(Math.abs(local.x) / 12) * Math.sign(local.x) * 0.3);
    const j = {}, B = this.bind; for (const n of ['pelvis', 'waist', 'chest', 'neck', 'headTop']) j[n] = B[n].clone(); const breath = 0.006 * Math.sin(T * 1.9); j.chest.y += breath; j.waist.z -= 0.012; j.chest.z += 0.004; j.neck.copy(j.chest).add(V(0, 0.09, 0)); const nod = look - this.lean * 0.8; j.headTop.copy(j.neck).add(V(0, 0.3, 0).applyAxisAngle(V(1, 0, 0), -nod));
    for (const [s, k] of SIDES) { const p = POSES[pose[s]], want = p.hand.clone().setX(k * p.hand.x).add(V(0.012 * Math.sin(T * 1.3 + k), 0.014 * Math.sin(T * 1.7 + k), 0.01 * Math.sin(T * 1.1))); this.at[s].lerp(want, ease(pose[s] === 'throw' ? 16 : 5)); const sh = j['shoulder' + s] = B['shoulder' + s].clone().add(V(0, breath + 0.02 * clamp01(this.at[s].y * 3), 0)), arm = reach(sh, j.chest.clone().add(this.at[s]), ARM.upper, ARM.fore, V(k * p.pole.x, p.pole.y, p.pole.z)); j['elbow' + s] = arm.mid; j['wrist' + s] = arm.end; j['fingers' + s] = arm.end.clone().addScaledVector(dir(dir(arm.end.clone().sub(arm.mid)).lerp(V(k * 0.25, 1, -0.3).normalize(), pose[s] === 'throw' ? 0.35 : p.up)), ARM.hand); }
    // Cloth and hair: each link wants its own way down, bent by the air she flies through, and gets there late.
    const place = (bone, from, p) => { const a = B[from], b = BONES.find((q) => q[0] === bone), was = dir(B[b[2]].clone().sub(B[b[1]])), is = dir(j[b[2]].clone().sub(j[b[1]])); return p.clone().sub(a).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(was, is)).add(j[from]); }, wind = local.clone().multiplyScalar(-0.1).applyAxisAngle(V(1, 0, 0), this.lean), down = V(0, -1, 0).applyAxisAngle(V(1, 0, 0), this.lean); wind.clampLength(0, 1.5);
    for (const c of CHAINS) { const D = this.dirs.get(c); let p = c.on === 'pelvis' ? c.top.clone() : c.on === 'head' ? place('head', 'neck', c.top) : place(c.on, c.from, c.top); j[c.name + '_0'] = p; for (let i = 0; i < c.n; i++) { const rest = c.way(i).add(down).add(V(0, 1, 0)), w = T * (1.7 + 0.5 * wind.length()) - i * 0.9 + c.phase, much = c.sway * (1 + i * 0.6) * (1 + wind.length()); rest.addScaledVector(wind, c.air * (0.7 + 0.4 * i)).add(V(Math.sin(w) * much, 0, Math.cos(w * 0.83 + 1) * much)); D[i].lerp(dir(rest), ease(c.ease / (1 + i * 0.45))).normalize(); j[`${c.name}_${i + 1}`] = p = p.clone().addScaledVector(D[i], c.link); } }
    this.body.pose(j); G.updateMatrixWorld(true); this.j = j;
    // The light in her hands, and what jumps off it: up into the air, and to the other hand when both are full.
    const palm = (s) => this.palm(s); this.wait -= dt; const both = Math.min(charge.L, charge.R); for (const b of this.balls) { const c = charge[b.s], at = palm(b.s), beat = 1 + 0.15 * Math.sin(T * 37 + (b.s === 'L' ? 1 : 0)); for (const [m, r] of [[b.core, 0.05], [b.halo, 0.11]]) { m.visible = c > 0.02; m.position.copy(at); m.scale.setScalar(Math.max(1e-3, r * WITCH.size * (0.35 + 0.65 * c) * beat)); m.rotation.set(T * 7, T * 5, 0); } }
    if (this.wait <= 0 && dt > 0) { this.wait = 0.05; for (const [s, k] of SIDES) { const c = charge[s]; if (c < 0.05) continue; for (let i = 0; i < 3; i++) { const out = V(k * (Math.random() * 0.5 - 0.1), 0.35 + Math.random() * 0.75, (Math.random() - 0.5) * 0.5).multiplyScalar(c * WITCH.size * 0.75).applyAxisAngle(V(0, 1, 0), yaw); this.storm.bolt(() => this.tip(s), () => this.tip(s).add(out), { life: 0.09, w: 0.0062, bow: 0.13, hot: 1.1, piece: 0.11 }); } if (Math.random() < 0.5) { const f = Math.random(); this.storm.bolt(() => palm(s), () => this.out(j['wrist' + s].clone().lerp(j['elbow' + s], 0.3 + 0.5 * f)), { life: 0.08, w: 0.004, bow: 0.06, piece: 0.06 }); } } if (both > 0.6 && Math.random() < 0.4) this.storm.bolt(() => palm('L'), () => palm('R'), { life: 0.1, w: 0.0062, bow: 0.22, hot: 1.2, piece: 0.1 }); }
    this.storm.update(dt, eye, pos);
  }
  out(v) { return v.clone().applyMatrix4(this.group.matrixWorld); }
  tip(s) { return this.out(this.j['fingers' + s]); }
  palm(s) { const j = this.j, d = dir(j['fingers' + s].clone().sub(j['wrist' + s])); return this.out(j['wrist' + s].clone().addScaledVector(d, 0.17).add(V(0, 0, -0.035))); }
  dispose() { this.scene.remove(this.group, this.storm.halo, this.storm.core, this.storm.pool); for (const b of this.balls) this.scene.remove(b.core, b.halo); }
}

// A spell on its way: a knot of light that turns after you, with a crackling tail.
export class Spell {
  constructor(scene, storm) { this.scene = scene; this.storm = storm; const ball = (r, color, opacity) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false })); m.material.userData.shine = true; m.visible = false; scene.add(m); return m; }; this.core = ball(0.36, 0xffffff, 1); this.halo = ball(0.62, 0x5a35ff, 0.62); this.tail = Array.from({ length: 16 }, (_, i) => ball(0.44 * (1 - i / 17), 0x6a48ff, 0.6 * (1 - i / 16))); this.path = []; this.t = 0; this.wait = 0; }
  update(dt, pos, on = 1) {
    this.t += dt; const show = on > 0.01; if (show) this.path.unshift(pos.clone()); this.path.length = Math.min(this.path.length, 60); for (const m of [this.core, this.halo]) { m.visible = show; m.position.copy(pos); m.rotation.set(this.t * 9, this.t * 7, 0); m.scale.setScalar(Math.max(1e-3, on * (1 + 0.12 * Math.sin(this.t * 41)))); }
    this.tail.forEach((m, i) => { const p = this.path[(i + 1) * 3]; m.visible = show && !!p; if (p) { m.position.copy(p); m.rotation.set(i, this.t * 5 + i, 0); m.scale.setScalar(Math.max(1e-3, on)); } });
    this.wait -= dt; if (show && this.wait <= 0 && dt > 0) { this.wait = 0.045; const r = () => (Math.random() - 0.5) * 2.4; for (let i = 0; i < 2; i++) { const off = V(r(), r(), r()); this.storm.bolt(() => this.core.position.clone(), () => this.core.position.clone().add(off), { life: 0.08, w: 0.012, bow: 0.25, hot: 1.1, piece: 0.2 }); } const p = this.path[Math.min(this.path.length - 1, 20 + Math.floor(Math.random() * 20))]; if (p) this.storm.bolt(() => this.core.position.clone(), () => p, { life: 0.09, w: 0.014, bow: 0.4, piece: 0.3 }); }
  }
  dispose() { this.scene.remove(this.core, this.halo, ...this.tail); }
}
