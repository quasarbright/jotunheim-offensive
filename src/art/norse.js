// The three frost giants of the new look: big rough Norse men made of ice, each in the old helmet with a guard round the eyes. Same joints, height and
// weak spots as the old giants, so every move and cut works as it is. How wide each one stands is in ../kinds.js.
import { THREE, V, dir, rng } from '../math.js';
import { Skin } from './body.js';
import { WIDE } from '../kinds.js';

const C = (h) => new THREE.Color(h);
const IRON = C(0x6f93b0), RIM = C(0x2b4b70), ICE = C(0x5f97c4), DEEP = C(0x3f75a8), PALE = C(0x86b3d0), BAND = C(0x3a658f), HIDE = C(0x4a4f6e), SNOW = C(0xf4f8fd), DARK = C(0x0d2140), TOOTH = C(0xe4eff5);
// w: half width, f: depth in front, b: depth behind. gut and pecs swell the front.
const KIND = [
  { name: 'Brawler', seed: 5, waist: [2.35, 2.05, 1.5], hip: [2.0, 1.35, 1.3], ribs: [2.5, 1.75, 1.6], chest: [2.85, 1.65, 1.6], arm: 0.98, wrist: 0.74, leg: 1.12, neck: 1.12, head: [0.98, 0.92, 1.5], hide: 2.5, top: 'horns', ice: [0x5f97c4, 0x4377a6, 0x86b3d0], hump: 0.15, rough: 0.08 },
  { name: 'Raider', seed: 9, waist: [1.5, 1.1, 1.1], hip: [1.55, 1.05, 1.05], ribs: [1.9, 1.5, 1.45], chest: [2.55, 1.7, 1.5], arm: 0.95, wrist: 0.72, leg: 1.02, neck: 1.05, head: [0.9, 0.9, 1.5], hide: 2.9, top: 'spike', ice: [0x4c7fa3, 0x355f86, 0x739fbb], hump: 0, rough: 0.04 },
  { name: 'Old Boulder', seed: 14, waist: [2.25, 1.45, 1.7], hip: [1.85, 1.15, 1.3], ribs: [2.75, 1.55, 2.0], chest: [3.35, 1.5, 2.35], arm: 1.2, wrist: 0.95, leg: 1.22, neck: 1.18, head: [1.05, 0.95, 1.45], hide: 0, top: 'bare', ice: [0x86aabd, 0x5f86a3, 0xa9c6d2], hump: 0.9, rough: 0.11 },
];
let NORSE = KIND[0]; // the one being built
export const norseLook = (i) => { const N = NORSE = KIND[i]; [ICE, DEEP, PALE].forEach((c, k) => c.set(N.ice[k])); return { name: N.name, shoulder: WIDE[i].shoulder, neck: N.neck, head: N.head, arm: N.arm * 0.75, fist: N.wrist * 1.15, leg: N.leg * 0.8, seed: N.seed }; };

const ringer = (rand, rough) => { const j = () => 1 + (rand() - 0.5) * 2 * rough; return (half, y, w, o = V(), k = 1) => { const h = half.map(([x, z]) => [x * j() * k, z * j() * k]), pts = [...h, ...h.slice(1, -1).reverse().map(([x, z]) => [-x * j(), z * j()])]; return { w, pts: pts.map(([x, z]) => V(x, y + (rand() - 0.5) * rough * 1.4, z).add(o)) }; }; };
// Half an outline from the middle of the front to the middle of the back. `cut` sinks the middle of the front, for a crease between muscles.
const body = ([w, f, b], cut = 1, side = 0.8) => [[0, -f * cut], [w * 0.42, -f], [w * side, -f * 0.68], [w, -0.05], [w * 0.86, b * 0.68], [w * 0.4, b], [0, b * 0.94]];

export function norseGiant({ skin, j, look, spotColor, SPIN }) {
  const N0 = NORSE, rand = rng(N0.seed), ring = ringer(rand, N0.rough), P = (x, y, z) => j.pelvis.clone().add(V(x, y, z)), hips = { pelvis: 1 }, chest = { chest: 1 }, mix = (a) => ({ pelvis: 1 - a, chest: a }), o = j.pelvis;
  const mean = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  // Trunk: hips, belly, ribs, chest and the slope of the shoulders, one skin. A groove runs down the middle of the chest.
  const T = [[-1.15, mean(N0.hip, [0.5, 0.5, 0.6], 0.55), 1, hips], [-0.3, N0.hip, 1, hips], [0.55, mean(N0.hip, N0.waist, 0.7), 1, mix(0.1)], [1.35, N0.waist, 0.98, mix(0.45)], [2.15, N0.ribs, 0.95, mix(0.85)], [2.55, mean(N0.ribs, N0.chest, 0.5).map((v, i) => (i === 1 ? v * 0.8 : v)), 0.9, chest], [2.95, N0.chest.map((v, i) => (i === 1 ? v * 1.12 : v)), 0.75, chest], [3.55, N0.chest.map((v, i) => (i === 1 ? v * 1.08 : v)), 0.76, chest], [4.0, N0.chest.map((v, i) => v * [0.84, 0.92, 0.88][i]), 0.95, chest], [4.28, [look.neck * 1.4, look.neck * 1.22, look.neck * 1.35 + N0.hump * 0.3], 1, chest]];
  skin.loft(T.map(([y, s, cut, w]) => ring(body(s, cut), y, w, o)), (i) => (i < 2 ? DEEP : ICE));
  // The neck: short, thick, bare all the way round, and the ice of it glows.
  const nw = { chest: 0.4, neck: 0.6 }, round = (y, r, w) => ({ w, pts: Array.from({ length: 8 }, (_, i) => { const q = (i + 0.5) / 8 * 6.283; return P(Math.cos(q) * look.neck * r, y, 0.08 + Math.sin(q) * look.neck * r); }) });
  skin.loft([round(4.12, 1.08, chest), round(4.34, 1.1, nw), round(4.62, 1.07, nw), round(4.92, 1.06, nw), round(5.2, 1.1, { neck: 1 })], (i, k) => spotColor('neckSpot', [0.5, 0.95, 1, 0.75][i] * (k > 3 && k < 7 ? 0.92 : 1)));

  // Head, built small round the neck joint and then scaled up like the live one. A man's face: brow, sockets, cheekbones, a real nose and an upper lip.
  const N = j.neck, [fw, fd] = look.head, W = { head: 1 }, from = skin.pos.length, h = (x, y, z) => N.clone().add(V(x * fw, y, z * fd)), face = ringer(rand, 0), F = (rows, col) => skin.loft(rows.map(([y, half]) => face(half.map(([x, z]) => [x * fw, z * fd]), y, W, N)), col);
  F([[0.39, [[0, -0.6], [0.26, -0.55], [0.5, -0.35], [0.6, 0], [0.6, 0.4], [0.35, 0.6], [0, 0.65]]], [0.37, [...LIP, [0.74, 0.45], [0.35, 0.72], [0, 0.76]]], [0.52, [[0, -1.03], [0.36, -0.98], [0.76, -0.68], [0.87, 0], [0.8, 0.6], [0.4, 0.92], [0, 0.95]]], [0.7, [[0, -1.0], [0.42, -0.96], [0.86, -0.62], [0.94, 0], [0.88, 0.68], [0.42, 1.0], [0, 1.02]]], [0.82, [[0, -0.98], [0.3, -0.86], [0.88, -0.66], [0.98, 0], [0.9, 0.7], [0.42, 1.0], [0, 1.02]]], [1.06, [[0, -1.0], [0.3, -0.88], [0.88, -0.68], [0.98, 0], [0.9, 0.7], [0.42, 1.0], [0, 1.02]]], [1.2, [[0, -1.08], [0.36, -1.1], [0.82, -0.7], [1.0, 0], [0.84, 0.64], [0.42, 1.0], [0, 1.02]]], [1.42, [[0, -0.9], [0.36, -0.9], [0.8, -0.62], [0.92, 0], [0.84, 0.64], [0.4, 0.92], [0, 0.94]]]], (i) => (i === 0 ? DARK : i > 1 ? SHADE : ICE)); // the guard's shadow falls on the cheeks
  eyeHelmet(skin, h, W, N0.top);
  for (let i = from; i < skin.pos.length; i += 3) SPIN(V().fromArray(skin.pos, i).sub(N)).add(N).toArray(skin.pos, i);

  // Limbs: rings of 8 round a line, each a little uneven. rows: [how far along, side, depth, weights].
  const limb = (a, b, rows, col, { n = 8, rough = N0.rough, face = V(0, 0, -1), off = null } = {}) => { const al = dir(b.clone().sub(a)), f = dir(face.clone().addScaledVector(al, -face.dot(al) + 1e-4)), s = al.clone().cross(f); skin.loft(rows.map(([t, x, z, w, df = 0]) => ({ w, pts: Array.from({ length: n }, (_, k) => { const q = (k + 0.5) / n * 6.283, r = 1 + (rand() - 0.5) * 2 * rough; return a.clone().lerp(b, t).addScaledVector(s, Math.cos(q) * x * r).addScaledVector(f, Math.sin(q) * z * r + df); }) })), col); };
  // Where a hand or a leg can be cut the ice has split, and the light inside shows through: a long ragged gap that follows the limb.
  const EDGE = [[0, 0.02], [0.14, 0.5], [0.3, 0.42], [0.46, 1], [0.6, 0.72], [0.78, 0.8], [1, 0]];
  const split = (name, a, b, t0, t1, face, R, wide, w) => { const al = dir(b.clone().sub(a)), f = dir(face.clone().addScaledVector(al, -face.dot(al))), sd = al.clone().cross(f), at = (u, x, up) => { const t = t0 + (t1 - t0) * u, q = x * wide / R(t); return a.clone().lerp(b, t).addScaledVector(f, Math.cos(q) * (R(t) + up)).addScaledVector(sd, Math.sin(q) * (R(t) + up)); }, inside = a.clone().lerp(b, (t0 + t1) / 2).addScaledVector(f, -3);
    for (let i = 0; i < EDGE.length - 1; i++) for (const e of [-1, 1]) { const [u, x] = EDGE[i], [v, y] = EDGE[i + 1], j = e > 0 ? 0 : 0.05, m = [at(u, 0, 0.06), at(v, 0, 0.06), at(Math.min(1, v + j), e * y, 0.04), at(Math.min(1, u + j), e * x, 0.04)]; skin.patch(m, w, spotColor(name, 1), inside); skin.patch([m[3], m[2], at(Math.min(1, v + j), e * (y + 0.24), -0.25), at(Math.min(1, u + j), e * (x + 0.24), -0.25)], w, PALE, inside); } };
  for (const s of ['L', 'R']) {
    const k = s === 'L' ? -1 : 1, U = 'upperArm' + s, A = 'foreArm' + s, H = 'hand' + s, Th = 'thigh' + s, S = 'shin' + s, X = 'foot' + s, J = (n) => j[n + s], sh = J('shoulder'), el = J('elbow'), wr = J('wrist'), a = N0.arm, r = N0.wrist;
    limb(P(k * look.neck * 0.75, 4.12, 0.15), P(k * (look.shoulder + a * 0.5), 3.4, 0.05), [[-0.05, 0.5, 0.85, { chest: 1 }], [0.4, 0.74, 1.08, { chest: 1 }], [0.75, 0.8, 1.05, { chest: 0.8, [U]: 0.2 }], [1, 0.45, 0.7, { chest: 0.6, [U]: 0.4 }]], () => ICE); // the slope from neck to shoulder
    limb(sh, el, [[-0.34, a * 0.4, a * 0.45, { chest: 0.9, [U]: 0.1 }], [-0.1, a * 1.12, a * 1.2, { chest: 0.7, [U]: 0.3 }], [0.16, a * 1.4, a * 1.4, { chest: 0.25, [U]: 0.75 }], [0.42, a * 1.0, a * 1.08, { [U]: 1 }], [0.66, a * 1.0, a * 1.12, { [U]: 1 }], [0.9, a * 0.74, a * 0.82, { [U]: 0.8, [A]: 0.2 }], [1.08, a * 0.66, a * 0.7, { [U]: 0.4, [A]: 0.6 }]], () => ICE);
    limb(el, wr, [[-0.12, a * 0.62, a * 0.66, { [U]: 0.45, [A]: 0.55 }], [0.12, a * 0.88, a * 0.9, { [A]: 1 }], [0.36, a * 1.0, a * 0.98, { [A]: 1 }], [0.6, (a + r) * 0.44, (a + r) * 0.44, { [A]: 1 }], [0.74, r * 0.86, r * 0.86, { [A]: 1 }], [0.88, r * 0.8, r * 0.82, { [A]: 1 }], [1.02, r * 0.76, r * 0.86, { [A]: 0.7, [H]: 0.3 }]], () => ICE); for (const e of [1, -1]) split('hand' + s, el, wr, 0.5, 1.0, V(e * k, 0, 0.35), (t) => (t < 0.62 ? (a + r) * 0.46 : r * 0.86) * 1.06 + 0.03, 0.52, { [A]: 1 });
    // Hand: a broad palm, three thick fingers and a thumb.
    const d = dir(j['fingers' + s].clone().sub(wr)), out = dir(d.clone().cross(V(0, 0, -1))); if (out.x * k < 0) out.negate(); const g = Math.max(1, r * 1.5), q = (x, y, z) => wr.clone().addScaledVector(d, x).addScaledVector(out, y).add(V(0, 0, -z)), wh = { [H]: 1 };
    limb(q(-0.1, 0, 0), q(0.95 * g, 0, 0), [[0, 0.32 * g, 0.46 * g, wh], [0.45, 0.38 * g, 0.6 * g, wh], [0.85, 0.34 * g, 0.62 * g, wh], [1, 0.24 * g, 0.54 * g, wh]], () => ICE, { rough: 0.05 });
    const digit = (i, p0, p1, p2, t) => { const n = `digit${s}${i}`; Object.assign(j, { [n + 'a']: p0, [n + 'aEnd']: p1, [n + 'b']: p1, [n + 'bEnd']: p2 }); limb(p0, p1, [[-0.25, t, t, { [n + 'a']: 1 }], [0.4, t * 0.98, t, { [n + 'a']: 1 }], [1.05, t * 1.02, t * 1.02, { [n + 'a']: 1 }]], () => ICE, { n: 6, rough: 0.04 }); limb(p1, p2, [[-0.12, t * 1.0, t * 1.0, { [n + 'b']: 1 }], [0.6, t * 0.86, t * 0.9, { [n + 'b']: 1 }], [1, t * 0.5, t * 0.55, { [n + 'b']: 1 }]], () => PALE, { n: 6, rough: 0.04 }); };
    for (let i = 0; i < 3; i++) { const c = (0.38 - i * 0.38) * g, len = (i === 1 ? 0.54 : 0.47) * g; digit(i, q(0.86 * g, 0, c), q(0.86 * g + len, 0, c * 1.1), q(0.86 * g + len * 1.9, 0, c * 1.12), 0.2 * g); }
    digit(3, q(0.2 * g, -0.03, 0.36 * g), q(0.52 * g, -0.1, 0.74 * g), q(0.92 * g, -0.12, 0.94 * g), 0.21 * g); j['palm' + s] = { d, out, g };
    // Legs: thick thighs that meet, a knee, a full calf whose back glows, and a broad bare foot.
    const hip = J('hip'), kn = J('knee'), an = J('ankle'), l = N0.leg;
    limb(hip, kn, [[-0.1, l * 0.9, l * 0.95, { pelvis: 0.7, [Th]: 0.3 }], [0.1, l * 1.04, l * 1.1, { pelvis: 0.3, [Th]: 0.7 }], [0.38, l * 1.04, l * 1.12, { [Th]: 1 }], [0.7, l * 0.86, l * 0.92, { [Th]: 1 }], [0.94, l * 0.76, l * 0.82, { [Th]: 0.8, [S]: 0.2 }], [1.05, l * 0.7, l * 0.76, { [Th]: 0.4, [S]: 0.6 }]], () => DEEP);
    limb(kn, an, [[-0.1, l * 0.68, l * 0.8, { [Th]: 0.45, [S]: 0.55 }], [0.06, l * 0.78, l * 0.9, { [Th]: 0.1, [S]: 0.9 }], [0.26, l * 0.82, l * 0.9, { [S]: 1 }, -0.12], [0.44, l * 0.85, l * 0.92, { [S]: 1 }, -0.14], [0.62, l * 0.76, l * 0.82, { [S]: 1 }, -0.08], [0.8, l * 0.64, l * 0.68, { [S]: 1 }], [1.0, l * 0.62, l * 0.7, { [S]: 0.6, [X]: 0.4 }]], (i) => (i === 0 ? ICE : DEEP)); split('calf' + s, kn, an, 0.1, 0.92, V(0, 0, 1), (t) => l * 0.88 + 0.2 - (l * 0.27 + 0.16) * Math.max(0, (t - 0.55) / 0.45), 0.62, { [S]: 1 });
    const wf = { [X]: 1 }, foot = (z, w, t, x0 = 0) => ({ w: wf, pts: [[-w, -0.53], [-w * 0.92, t * 0.55 - 0.53], [-w * 0.45, t - 0.53], [w * 0.4, t - 0.53], [w * 0.92, t * 0.5 - 0.53], [w, -0.53]].map(([x, y]) => an.clone().add(V((x + x0) * k, y, z))) });
    skin.loft([foot(0.95, l * 0.46, 0.55), foot(0.45, l * 0.66, 1.05), foot(-0.3, l * 0.76, 1.15), foot(-1.1, l * 0.92, 0.72, 0.05)], () => ICE);
    for (let i = 0; i < 4; i++) { const x = l * (-0.66 + i * 0.44) + 0.05, big = i === 0 ? 1.25 : 1, c = (z, w, t) => ({ w: wf, pts: [[-w, -0.53], [-w * 0.8, t - 0.53], [w * 0.8, t - 0.53], [w, -0.53]].map(([p, y]) => an.clone().add(V((p + x) * k, y, z))) }); skin.loft([c(-0.95, l * 0.22 * big, 0.62), c(-1.45 + i * 0.06, l * 0.22 * big, 0.55), c(-1.75 + i * 0.1, l * 0.13 * big, 0.26)], () => PALE); }
  }
  if (N0.hide) hide(skin, P, N0, rand);
  finish(skin, look, rng(N0.seed + 1), P(0, 4.62, 0.11), look.neck + 0.5);
}

const OLD = C(0x93b3c6);
// The old Norse helmet with a guard round the eyes, in ice: a round dome tight on the skull, two riveted bands crossing over it, a thin spike, a band at the brow,
// the guard with short lines cut over each eye, and a short curtain of mail that stops above the neck. The guard is the same ice as the dome, and light fills its holes.
const GUARD = { // half of it, going round: [the hole, the outer edge]. The holes are the photo's: round, with a straight side at the nose. The lower edge climbs from a point at the nose up to the ears.
  hole: [[0.17, 0.79], [0.32, 0.775], [0.48, 0.795], [0.6, 0.845], [0.68, 0.925], [0.685, 1.015], [0.54, 1.055], [0.34, 1.025], [0.19, 0.945]],
  edge: [[0, 0.5], [0.3, 0.61], [0.62, 0.7], [0.86, 0.82], [0.98, 1.04], [0.88, 1.27], [0.5, 1.32], [0.2, 1.24], [0, 1.1]],
  z: (x) => -(1.23 - 0.74 * Math.max(0, Math.abs(x) - 0.19) ** 2 + 0.1 * Math.max(0, 1 - Math.abs(x) / 0.13)), // a ridge down the nose
};
// Its face below the guard, half an outline at a few heights: [side, depth]. The jaw's top edge is the same line as the cheeks' lower edge, so a shut mouth leaves no seam.
const LIP = [[0, -1.0], [0.32, -0.96], [0.68, -0.68], [0.8, -0.05]];
function eyeHelmet(skin, h, W, top) {
  const n = 16, SHELL = C(0x6888a4), PLATE = C(0xa2c0d3), BROW = C(0x4f7291), TRIM = C(0x5f8fb6), RIVET = C(0xb4cddb), dome = [[1.2, 1.05], [1.52, 1.03], [1.75, 0.9], [1.93, 0.66], [2.04, 0.35], [2.08, 0.06]];
  const at = (a, y, k) => { const x = Math.cos(a), z = Math.sin(a); return h(x * 1.05 * k, y, (z < 0 ? z * 1.13 : z * 1.08) * k); }, loop = (f) => ({ w: W, pts: Array.from({ length: n }, (_, i) => at((i + 0.5) / n * 6.283, ...f((i + 0.5) / n * 6.283))) });
  skin.loft(dome.map(([y, k]) => loop(() => [y, k])), () => SHELL, { capStart: false });
  const low = (a) => 1.1 - 0.12 * Math.max(0, Math.sin(a)); // the brow band sits a little lower behind
  skin.loft([loop((a) => [low(a), 1.02]), loop((a) => [low(a), 1.09]), loop(() => [1.37, 1.09]), loop(() => [1.39, 1.03])], () => RIM, { capStart: false, capEnd: false });
  const middle = h(0, 1.1, 0), rivet = (p, size = 0.075) => { const out = dir(p.clone().sub(middle)), u = dir(out.clone().cross(V(0.1, 1, 0.05))), v = out.clone().cross(u), r = size * 0.56, ring = (k, up) => ({ w: W, pts: Array.from({ length: 6 }, (_, i) => p.clone().addScaledVector(u, Math.cos(i * 1.047) * r * k).addScaledVector(v, Math.sin(i * 1.047) * r * k).addScaledVector(out, up)) }); skin.loft([ring(1, -0.03), ring(0.85, 0.022), ring(0.35, 0.036)], () => RIVET, { capStart: false }); };
  const arc = [[1.22, 1.09], ...dome.slice(1, 5)], over = (d, side, [y, k], o, up) => { const q = d * k * (side ? 1.05 : d < 0 ? 1.13 : 1.08), m = up * (0.35 + 0.65 * k), t = up * (1.1 - k); return side ? h(q + d * m, y + t, o) : h(o, y + t, q + d * m); };
  for (const side of [false, true]) for (const d of [-1, 1]) { // the two bands, each from the brow band up to the top
    skin.loft([...arc, [2.09, 0]].map((row) => ({ w: W, pts: [[-0.13, -0.02], [-0.1, 0.07], [0.1, 0.07], [0.13, -0.02]].map(([o, up]) => over(d, side, row, o, up)) })), () => RIM);
    for (const i of [0, 2, 3]) rivet(over(d, side, i ? arc[i] : [1.3, 1.09], 0, 0.075));
  }
  for (const a of [0.42, 0.98, 2.16, 2.72, 3.56, 4.25, 5.17, 5.87]) { rivet(at(a, 1.3, 1.095), 0.06); rivet(at(a, 1.46, 1.03), 0.06); }
  const disk = (r, y, m = 8) => ({ w: W, pts: Array.from({ length: m }, (_, i) => h(Math.cos((i + 0.5) / m * 6.283) * r, y, Math.sin((i + 0.5) / m * 6.283) * r)) });
  skin.loft([disk(0.35, 2.05), disk(0.34, 2.12), disk(0.12, 2.14)], () => RIM); if (top === 'spike') skin.loft([disk(0.085, 2.12, 6), disk(0.06, 2.28, 6), disk(0.008, 2.54, 6)], () => PALE); for (const a of [0.785, 2.356, 3.927, 5.498]) rivet(h(Math.cos(a) * 0.24, 2.125, Math.sin(a) * 0.24), 0.07);
  if (top === 'horns') for (const k of [-1, 1]) { const at = [[1.0, 1.5, 0.0, 0.25], [1.46, 1.56, -0.04, 0.22], [1.8, 1.8, -0.1, 0.16], [1.92, 2.14, -0.16, 0.02]], mid = at.map(([x, y, z]) => V(k * x, y, z)); // short, thick horns out of the sides
    skin.loft(at.map(([, , , r], i) => { const al = dir(mid[Math.min(i + 1, 3)].clone().sub(mid[Math.max(0, i - 1)])), f = V(0, 0, 1), s = dir(al.clone().cross(f)); return { w: W, pts: Array.from({ length: 6 }, (_, m) => { const a = m / 6 * 6.283, q = mid[i].clone().addScaledVector(s, Math.cos(a) * r * 0.85).addScaledVector(f, Math.sin(a) * r); return h(q.x, q.y, q.z); }) }; }), (i) => (i === 0 ? RIM : PALE)); }
  // The guard: thick, with sloped edges inside the holes.
  const { hole, edge, z } = GUARD, m = hole.length; for (const k of [-1, 1]) {
    const p = ([x, y], back = 0) => h(k * x, y, z(x) + back), mid = ([x, y], [u, v], t) => [x + (u - x) * t, y + (v - y) * t], inside = h(k * 0.45, 0.95, 0);
    for (let i = 0; i < m; i++) { const j = (i + 1) % m, H = [hole[i], hole[j]], E = [edge[i], edge[j]], B = [mid(H[0], E[0], 0.16), mid(H[1], E[1], 0.16)], R = i < m - 1 ? [mid(H[0], E[0], 0.84), mid(H[1], E[1], 0.84)] : E;
      skin.patch([p(B[0], -0.02), p(B[1], -0.02), p(R[1], -0.02), p(R[0], -0.02)], W, PLATE, inside); if (i < m - 1) skin.patch([p(R[0], -0.02), p(R[1], -0.02), p(E[1], 0.05), p(E[0], 0.05)], W, TRIM, inside); // face, and its sloped outer edge
      const heart = h(k * 0.48, 0.93, z(0.48) - 0.6); skin.patch([p(H[0], 0.1), p(H[1], 0.1), p(B[1], -0.02), p(B[0], -0.02)], W, SHELL, heart.clone().multiplyScalar(2).sub(h(k * 0.48, 0.93, z(0.48) - 1.2))); // slope into the hole
      if (i < m - 1) skin.patch([p(E[0], 0.05), p(E[1], 0.05), p(E[1], 0.24), p(E[0], 0.24)], W, RIM, h(k * 0.45, 0.95, z(0.45) + 0.08)); }
    // The brow piece lies over the top of the guard and sweeps down to a point between the eyes.
    const under = [[0, 0.86], [0.2, 1.1], [0.5, 1.2], [0.82, 1.2], [1.0, 1.1]], over = [[0, 1.42], [0.2, 1.4], [0.5, 1.42], [0.85, 1.43], [1.04, 1.4]], q = ([x, y], out) => h(k * x, y, z(x) * (x > 0.9 ? 0.94 : 1) - out);
    for (let i = 0; i < 4; i++) { const u = [under[i], under[i + 1]], o = [over[i], over[i + 1]], v = u.map((c, n) => mid(c, o[n], 0.16)); skin.patch([q(v[0], 0.08), q(v[1], 0.08), q(o[1], 0.05), q(o[0], 0.05)], W, BROW, inside); skin.patch([q(u[0], 0.05), q(u[1], 0.05), q(v[1], 0.08), q(v[0], 0.08)], W, PLATE, inside);
      skin.patch([q(u[0], 0.05), q(u[1], 0.05), q(u[1], -0.06), q(u[0], -0.06)], W, TRIM, h(k * 0.5, 1.6, z(0.5))); skin.patch([q(o[0], 0.05), q(o[1], 0.05), q(o[1], -0.12), q(o[0], -0.12)], W, TRIM, h(k * 0.5, 1.0, z(0.5))); }
    for (const c of [[0.24, 1.25], [0.55, 1.31], [0.86, 1.31]]) rivet(q(c, 0.07), 0.055);
    rivet(p([0.88, 1.03], -0.03), 0.055);
  }
  // Mail, from behind the guard round the back, ending well above the glowing neck.
  const cols = 17, from = -0.5, step = (Math.PI + 1) / cols; for (let row = 0; row < 4; row++) for (let i = 0; i < cols; i++) { const a = from + (i + (row % 2) * 0.5) * step, y = 1.12 - row * 0.14, k = 1.03 + row * 0.02, q = (u, dy, up = 0) => at(a + u * step, y + dy, k + up); if (row % 2 && i === cols - 1) continue; skin.patch([q(0.02, 0.04), q(0.98, 0.04), q(0.98, -0.12, 0.03), q(0.5, -0.2, 0.045), q(0.02, -0.12, 0.03)], W, (i * 5 + row * 3) % 4 ? OLD : PALE, middle); }
}
// A rough hide round the hips under a plain belt: it hangs from the pelvis and swings with the thighs, and makes the long legs read shorter.
function hide(skin, P, K, rand) {
  const [w, f, b] = K.hip, n = 16, at = (y, k, drop = 0) => ({ y, k, drop }), rows = [at(0.55, 1.1), at(-0.5, 1.2), at(-1.5, 1.34), at(-K.hide, 1.42, 0.55)];
  const ring = ({ y, k, drop }, i) => { const pts = [], ws = []; for (let m = 0; m < n; m++) { const a = m / n * 6.283, x = Math.cos(a), z = Math.sin(a), t = Math.min(0.75, i * 0.25), side = x < 0 ? 'thighL' : 'thighR', hang = t * Math.min(1, Math.abs(x) * 1.6); pts.push(P(x * w * k * (Math.abs(x) > 0.5 ? 1 : 1.05), y - (m % 2 ? drop : 0) - (drop ? rand() * 0.3 : 0), z * (z < 0 ? f : b) * k * 1.06)); ws.push({ pelvis: 1 - hang, [side]: hang }); } return { pts, w: ws }; };
  skin.loft(rows.map(ring), () => HIDE, { capStart: false, capEnd: false });
  const belt = (y, k) => ({ w: { pelvis: 1 }, pts: Array.from({ length: n }, (_, m) => { const a = m / n * 6.283, x = Math.cos(a), z = Math.sin(a); return P(x * w * k * (Math.abs(x) > 0.5 ? 1 : 1.05), y, z * (z < 0 ? f : b) * k * 1.06); }) }); skin.loft([belt(0.16, 1.14), belt(0.2, 1.26), belt(0.66, 1.26), belt(0.72, 1.08)], () => BAND, { capStart: false, capEnd: false });
}

// Faces differ a little like cut ice, the body darkens toward the feet, and snow lies on the shoulders and helmet but never near the neck.
function finish(skin, look, rand, neck, clear) {
  const P = skin.pos, K = skin.col, a = V(), b = V(), c = V(), n = V(); for (let i = 0; i < P.length; i += 9) {
    if (K[i + 2] > 1.5) continue; a.fromArray(P, i); b.fromArray(P, i + 3); c.fromArray(P, i + 6); n.copy(b).sub(a).cross(c.clone().sub(a)).normalize(); const y = (a.y + b.y + c.y) / 3, up = n.y > 0.66 && y > 12.2 && y < 14 && Math.abs(a.x + b.x + c.x) > 4.2 && a.z + b.z + c.z > -2.4 && [a, b, c].every((v) => v.distanceTo(neck) > clear), q = (rand() < 0.14 ? 1.16 : 0.87 + rand() * 0.2) * (0.84 + 0.16 * Math.min(1, y / 12)) * (1 + 0.24 * n.y);
    for (let m = 0; m < 9; m += 3) { if (up) { K[i + m] = SNOW.r; K[i + m + 1] = SNOW.g; K[i + m + 2] = SNOW.b; } else { K[i + m] *= q; K[i + m + 1] *= q; K[i + m + 2] *= q; } }
  }
}

// Jaw and mouth: a square chin with a lower lip, a few blunt teeth, dark behind. Each is built round the neck joint like the live one.
// A man's lower face: a small set mouth close under the guard, a heavy jaw that narrows to a firm chin. It opens to a snarl.
const SHADE = C(0x3d6d9c);
export function norseJaw(look) {
  const [fw, fd] = look.head, w = { a: 1 }, face = ringer(rng(2), 0), low = new Skin(['a']), up = new Skin(['a']), hole = new Skin(['a']), fangs = new Skin(['a']), back = [[0.6, 0.3], [0.3, 0.45], [0, 0.45]];
  const rows = [[-0.09, [[0, -0.86], [0.3, -0.84], [0.48, -0.58], [0.58, 0]]], [-0.02, [[0, -1.03], [0.35, -1.0], [0.58, -0.68], [0.7, 0]]], [0.15, [[0, -0.97], [0.34, -0.93], [0.66, -0.68], [0.78, -0.02]]], [0.28, [[0, -1.01], [0.32, -0.96], [0.68, -0.68], [0.8, -0.04]]], [0.37, LIP]];
  low.loft(rows.map(([y, half]) => face([...half, ...back].map(([x, z]) => [x * fw, z * fd]), y, w)), (i) => (i === 0 ? DEEP : ICE));
  const z = (x) => -(1.0 - Math.min(x, 0.3) * 0.15 - Math.max(0, x - 0.3) * 0.95), line = new Skin(['a']), put = (s, pts, col) => { for (const k of [-1, 1]) s.patch(pts.map(([x, y]) => V(k * x * fw, y, (z(x) - 0.016) * fd)), w, col, V(0, 0.3, 0)); };
  put(line, [[0, 0.345], [0.19, 0.34], [0.31, 0.305], [0.3, 0.288], [0.18, 0.315], [0, 0.32]], DARK); put(low, [[0, 0.2], [0.14, 0.205], [0.1, 0.165], [0, 0.16]], SHADE); // the mouth, its corners set down, and the shadow under the lip
  // A jagged row of ice teeth along each lip, all the way round to the back of the jaw, tucked behind the lip while the mouth is shut.
  const path = [[0, -1.0], [0.32, -0.955], [0.68, -0.675], [0.75, -0.3]], along = (d) => { for (let i = 0; i < 3; i++) { const [a, b] = path[i], [c, e] = path[i + 1], l = Math.hypot(c - a, e - b); if (d <= l || i === 2) return { x: a + (c - a) * d / l, z: b + (e - b) * d / l, tx: (c - a) / l, tz: (e - b) / l }; d -= l; } };
  const teeth = (s, y, n, sign, sizes) => { for (const k of [-1, 1]) for (let i = 0; i < n; i++) { const wide = 1.14 / n, r = wide * 0.52, q = along((i + 0.5) * wide), len = sign * sizes[(i + (k > 0 ? 0 : 3)) % sizes.length], p = (a, deep, up) => V(k * (q.x + q.tx * a - q.tz * -deep * -1) * fw, y + up, (q.z + q.tz * a + q.tx * deep) * fd);
    s.loft([{ w, pts: [p(-r, 0.045, 0), p(r, 0.045, 0), p(r * 0.6, 0.1, 0), p(-r * 0.6, 0.1, 0)] }, { w, pts: [p(-0.008, 0.06, len), p(0.008, 0.06, len), p(0.008, 0.07, len), p(-0.008, 0.07, len)] }], () => TOOTH); } };
  teeth(up, 0.42, 7, -1, [0.21, 0.34, 0.22, 0.28, 0.18, 0.26, 0.2]); teeth(fangs, 0.32, 6, 1, [0.18, 0.15, 0.27, 0.17, 0.22, 0.16]);
  // The inside of the mouth hangs between the two lips: its top edge stays with the head and its lower edge goes with the jaw. Black from ear to ear, with the stretched cheeks behind.
  const half = [[0.3, -0.865], [0.6, -0.625], [0.68, -0.24], [0.75, -0.2], [0.75, 0.05], [0.4, 0.42]], ring = [...half, ...[...half].reverse().map(([x, q]) => [-x, q])];
  hole.loft([0, 0.5, 1].map((y) => ({ w, pts: ring.map(([x, q]) => V(x * fw, y, q * fd)) })), (i, k) => (k < 2 || k > 8 ? new THREE.Color(-0.12, -0.12, -0.12) : SHADE));
  return { low: low.geometry(), up: up.geometry(), hole: hole.geometry(), line: line.geometry(), fangs: fangs.geometry() };
}
// Two eyes of light in the sockets, narrow and level at the bottom, cut off on top by the slope of the brow.
export function norseEyes(look, spotColor, shut = false) {
  const [fw, fd] = look.head, s = new Skin(['a']), w = { a: 1 };
  for (const k of [-1, 1]) s.patch(GUARD.hole.map(([x, y]) => { const X = 0.48 + (x - 0.48) * 1.1; return V(k * X * fw, 0.93 + (y - 0.93) * 1.1, (GUARD.z(X) + 0.085) * fd); }), w, shut ? IRON : spotColor('eyes'), V(k * 0.4, 0.93, 0.4)); return s.geometry();
}
