// The frost wolf: three looks to pick from, only a look so far. No rules, no moves.
// He stands one unit tall at the shoulder and faces -z. The joints in STAND and STALK pose him, and the skin is stretched over them.
// Mike, 12-27: his head, his legs and his tail are what you cut. So the neck, the lower legs and the root of the tail are bare ice that glows like a giant's neck, and nothing else on him does.
import { THREE, V, clamp01, dir, lerp, rng } from '../math.js';
import { Skin } from './body.js';
import { poly, ice, spotColor } from './look.js';

const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k), mix = (a, b, t) => a.clone().lerp(b, clamp01(t)), TAU = Math.PI * 2, W = { a: 1 }, X = V(1, 0, 0), UP = V(0, 1, 0);
const SIDES = [-1, 1], GLOW = spotColor('neckSpot', 1), LIT = spotColor('neckSpot', 0.75), EYE = new THREE.Color(1.7, 2.8, 2.9), DARK = C(0x0d1730);

// `spine`: middle of the body from the root of the tail to the front of the chest. Legs: joints from the top to the toes, as [x, y, z].
export const STAND = { spine: [[0.9, 0.62], [0.9, 0.42], [0.87, 0.14], [0.85, -0.14], [0.86, -0.36], [0.92, -0.54]], neck: [[0.96, -0.52], [1.07, -0.66], [1.15, -0.78]], head: [1.18, -0.82], aim: -0.12, jaw: 0.03,
  fore: [[[0.13, 0.8, -0.4], [0.165, 0.57, -0.3], [0.16, 0.3, -0.37], [0.16, 0.09, -0.36], [0.16, 0.035, -0.45]], [[0.13, 0.8, -0.4], [0.165, 0.57, -0.28], [0.16, 0.3, -0.31], [0.16, 0.09, -0.29], [0.16, 0.035, -0.38]]],
  hind: [[[0.11, 0.85, 0.44], [0.17, 0.55, 0.34], [0.15, 0.31, 0.62], [0.15, 0.08, 0.55], [0.15, 0.035, 0.45]], [[0.11, 0.85, 0.44], [0.17, 0.55, 0.42], [0.15, 0.33, 0.74], [0.15, 0.08, 0.7], [0.15, 0.035, 0.6]]], tail: [[0.93, 0.66], [0.82, 0.86], [0.62, 0.98], [0.42, 1.06], [0.28, 1.2]] };
export const STALK = { spine: [[0.84, 0.62], [0.86, 0.42], [0.82, 0.14], [0.78, -0.14], [0.79, -0.36], [0.8, -0.54]], neck: [[0.82, -0.52], [0.84, -0.68], [0.85, -0.82]], head: [0.86, -0.86], aim: -0.1, jaw: 0.2,
  fore: [[[0.13, 0.78, -0.4], [0.18, 0.5, -0.36], [0.17, 0.27, -0.58], [0.165, 0.085, -0.64], [0.165, 0.035, -0.73]], [[0.13, 0.78, -0.4], [0.18, 0.55, -0.22], [0.16, 0.29, -0.2], [0.16, 0.09, -0.1], [0.16, 0.035, -0.19]]],
  hind: [[[0.11, 0.8, 0.44], [0.18, 0.5, 0.26], [0.15, 0.27, 0.5], [0.15, 0.08, 0.38], [0.15, 0.035, 0.28]], [[0.11, 0.8, 0.44], [0.18, 0.52, 0.5], [0.15, 0.33, 0.82], [0.15, 0.09, 0.85], [0.15, 0.035, 0.76]]], tail: [[0.87, 0.66], [0.84, 0.88], [0.78, 1.08], [0.76, 1.28], [0.82, 1.46]] };

// One long skin along a line of points: [point, half width, up, down]. More points come from a smooth curve through them.
const curve = (pts) => new THREE.CatmullRomCurve3(pts, false, 'centripetal');
function pipe(s, pts, size, n, steps, color, { out = () => 1, caps, leg = false } = {}) {
  const c = curve(pts), rings = []; let sign = 1;
  for (let i = 0; i <= steps; i++) { const t = i / steps, p = c.getPoint(t), d = c.getTangent(t), x = dir(X.clone().addScaledVector(d, -d.x)), y = dir(d.clone().cross(x)); if (!i) sign = (leg ? -y.z : y.y) < 0 ? -1 : 1; y.multiplyScalar(sign); // down a leg, `up` is its front
    const [w, u, b] = size(t); rings.push({ w: W, pts: Array.from({ length: n }, (_, k) => { const a = k / n * TAU, q = out(k, t); return p.clone().addScaledVector(x, Math.sin(a) * w * q).addScaledVector(y, Math.cos(a) * (Math.cos(a) > 0 ? u : b) * q); }) }); }
  s.loft(rings, color, caps); return rings;
}
const table = (rows) => (t) => { const x = t * (rows.length - 1), i = Math.min(rows.length - 2, Math.floor(x)), f = x - i, e = f * f * (3 - 2 * f); return rows[i].map((v, k) => lerp(v, rows[i + 1][k], e)); };
// A tapering strand: leaves `o` along `d` and is pulled toward `to`.
function strand(s, o, d, to, len, wide, thick, face, color, tip = 0.02, n = 4) {
  let p = o.clone(), a = dir(d); const rings = [], prof = [0.75, 1, 0.85, 0.5, tip];
  for (let i = 0; i <= n; i++) { const r = prof[Math.round(i / n * 4)], x = dir(a.clone().cross(face)), y = dir(x.clone().cross(a)); rings.push({ w: W, pts: Array.from({ length: 5 }, (_, q) => p.clone().addScaledVector(x, Math.cos(q / 5 * TAU) * wide * r).addScaledVector(y, Math.sin(q / 5 * TAU) * thick * r)) }); a = dir(a.lerp(to, 0.3)); p = p.clone().addScaledVector(a, len / n); }
  s.loft(rings, color);
}
const shard = (s, o, aim, len, wide, thick, low, high, flat = X) => { const d = dir(aim), x = dir(d.clone().cross(flat)), y = x.clone().cross(d), ring = (t, r) => ({ w: W, pts: Array.from({ length: 6 }, (_, i) => o.clone().addScaledVector(d, len * t).addScaledVector(x, Math.cos(i / 6 * TAU) * wide * r).addScaledVector(y, Math.sin(i / 6 * TAU) * thick * r)) }); s.loft([ring(-0.1, 0.6), ring(0.25, 1), ring(1, 0.02)], (i, q) => (i ? mix(high, low, (q % 3) * 0.3) : mix(low, high, (q % 2) * 0.4))); };

export const KINDS = {
  winter: { fur: [C(0xdcecfb), C(0x9cc3e8), C(0x4f86c2), C(0x28558f)], leg: 1, chest: [0.2, 0.17, 0.33], waist: [0.15, 0.13, 0.17], neck: 0.105, snout: 1 },
  lean: { fur: [C(0x8fcbe2), C(0x4590bb), C(0x24608f), C(0x163f78)], leg: 0.86, chest: [0.165, 0.15, 0.32], waist: [0.095, 0.1, 0.1], neck: 0.082, snout: 1.02 },
  carved: { fur: [C(0xbfe0f2), C(0x6fa9d6), C(0x3a6fae), C(0x24487f)], leg: 0.9, chest: [0.17, 0.16, 0.3], waist: [0.1, 0.1, 0.1], neck: 0.09, snout: 1.1 },
};

export function wolf(kind = 'winter', pose = STAND) {
  const K = KINDS[kind], P = pose, fur = new Skin(['a']), hard = new Skin(['a']), rand = rng(5), [PALE, LIGHT, MID, DEEP] = K.fur, at = (q) => V(0, q[0], q[1]), body = kind === 'lean' ? hard : fur;
  const winter = kind === 'winter', lean = kind === 'lean', carved = kind === 'carved';
  // Body: one skin from the rump to the chest, folds running all the way along.
  const N = 20, spine = P.spine.map(at), size = table([[0.05, 0.05, 0.06], [K.waist[0] * 1.15, 0.13, 0.17], K.waist, [K.chest[0] * 0.95, K.chest[1] * 0.9, K.chest[2] * 0.95], K.chest, [K.chest[0] * 0.62, K.chest[1] * 0.62, K.chest[2] * 0.55]]);
  const tone = (k, t) => { const a = k / N * TAU, up = Math.cos(a); return winter ? mix(mix(PALE, LIGHT, clamp01(up + 1)), DEEP, clamp01(up * 0.9)) : lean ? mix(DEEP, t > 0.42 && t < 0.86 && Math.round(t * 22) % 2 && Math.abs(Math.sin(a)) > 0.55 && Math.cos(a) < 0.62 ? LIGHT : MID, 0.25 + 0.4 * Math.abs(Math.sin(a)) + (k % 2 ? 0.1 : 0)) : mix(DEEP, MID, 0.35 + up * 0.5 + (k % 2 ? 0.12 : 0)); };
  const STEPS = lean ? 22 : 12, rib = (k, t) => { const a = k / N * TAU, side = Math.abs(Math.sin(a)); return lean ? 1 + 0.06 * side * (t > 0.45 && t < 0.88 ? Math.cos((t - 0.45) * 7 * TAU * 1.05) : 0) : 1 + (k % 3 === 0 ? 0.05 : -0.03) * (winter ? 0.3 : 0.5); };
  pipe(body, spine, size, N, STEPS, (i, k) => tone(k, i / STEPS), { out: rib });
  const back = curve(spine), skinAt = (t, a) => { const p = back.getPoint(t), d = back.getTangent(t), x = X, y = dir(x.clone().cross(d)); if (y.y < 0) y.negate(); const [w, u, b] = size(t), o = x.clone().multiplyScalar(Math.sin(a) * w).addScaledVector(y, Math.cos(a) * (Math.cos(a) > 0 ? u : b)); return { p: p.add(o), out: dir(o), along: d }; };

  // Neck: bare ice with the light in it, from the chest to the skull. The same on all three.
  const nk = P.neck.map(at), way = dir(nk[2].clone().sub(nk[0])); pipe(hard, [nk[0].clone().addScaledVector(way, -0.08), nk[0], nk[1], nk[2], nk[2].clone().addScaledVector(way, 0.05)], table([[K.neck * 1.25, K.neck * 1.3, K.neck * 1.3], [K.neck * 1.1, K.neck * 1.2, K.neck * 1.2], [K.neck, K.neck * 1.1, K.neck * 1.1], [K.neck * 0.95, K.neck, K.neck]]), 10, 8, (i, k) => (k % 2 ? GLOW : LIT));

  pipe(body, [nk[0].clone().addScaledVector(way, -0.16), nk[0].clone().addScaledVector(way, -0.04), nk[0].clone().addScaledVector(way, 0.05)], table([[K.chest[0] * 0.8, K.chest[1] * 0.9, K.chest[2] * 0.8], [K.neck * 1.5, K.neck * 1.55, K.neck * 1.8], [K.neck * 1.16, K.neck * 1.25, K.neck * 1.3]]), 14, 5, (i, k) => tone(k * 20 / 14, 0.9)); // his coat reaches a little way up it

  // Legs: thigh and shoulder in his coat, then the lower leg bare and glowing, then a paw.
  for (const [set, front] of [[P.fore, true], [P.hind, false]]) SIDES.forEach((k, side) => {
    const J = set[side].map(([x, y, z]) => V(x * k * (lean ? 0.9 : 1), y, z)), L = K.leg, thigh = front ? [[0.085, 0.13, 0.11], [0.075, 0.1, 0.085], [0.05, 0.055, 0.06]] : [[0.09, 0.17, 0.15], [0.085, 0.12, 0.12], [0.05, 0.05, 0.06]];
    const knee = J[2], low = J[2].clone().lerp(J[3], 0.14), coat = (i, q) => mix(tone(q * 2, 0.5), winter ? LIGHT : MID, 0.2 + i * 0.05);
    pipe(body, [J[0].clone().add(V(-k * 0.03, 0.05, 0)), J[1], knee, low], table([thigh[0], thigh[1], thigh[2].map((v) => v * 1.05), thigh[2].map((v) => v * 0.8)].map((r) => r.map((v) => v * L))), 10, 9, coat, { leg: true, out: (q) => (q % 2 ? 0.95 : 1.04) });
    pipe(hard, [knee, low, J[3], J[3].clone().add(V(0, -0.03, -0.01))], () => [0.036 * L, 0.04 * L, 0.042 * L], 8, 6, (i, q) => (q % 2 ? GLOW : LIT), { leg: true }); // where he's cut
    const paw = J[4], w = 0.076 * L; body.loft([[0.075, 0.62, 0.05], [0.035, 0.9, 0.085], [-0.035, 1.1, 0.078], [-0.09, 1.0, 0.055], [-0.125, 0.7, 0.03]].map(([z, r, h]) => ({ w: W, pts: Array.from({ length: 8 }, (_, q) => { const a = q / 8 * TAU; return V(paw.x + Math.sin(a) * w * r, Math.max(0.002, 0.03 + Math.cos(a) * h), paw.z + 0.05 + z); }) })), (i, q) => (winter ? mix(LIGHT, PALE, q % 2) : mix(DEEP, MID, q % 2 ? 0.8 : 0.4)));
    body.loft([[-0.02, 0.9], [0.022, 1.12], [0.05, 0.9]].map(([y, r]) => ({ w: W, pts: Array.from({ length: 8 }, (_, q) => { const a = q / 8 * TAU; return J[3].clone().add(V(Math.sin(a) * 0.05 * L * r, y - 0.015, Math.cos(a) * 0.055 * L * r)); }) })), () => (winter ? PALE : MID));
    for (const c of [-1, 0, 1]) shard(hard, V(paw.x + c * 0.045 * L, 0.03, paw.z - 0.06 + Math.abs(c) * 0.015), V(c * 0.15, -0.25, -1), lean ? 0.13 : 0.085, 0.017, 0.016, C(0x8fd2ec), C(0xeefcff));
    if (winter) for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, o = V(Math.sin(a), 0, Math.cos(a)), d = dir(low.clone().sub(J[1])); strand(fur, knee.clone().addScaledVector(d, -0.07).addScaledVector(o, 0.036), d.clone().addScaledVector(o, 0.4), d, 0.15 + rand() * 0.03, 0.026, 0.012, o, () => mix(PALE, LIGHT, rand())); } // cuffs of fur, so the bare leg shows
    if (winter && !front) for (let i = 0; i < 8; i++) strand(fur, J[0].clone().lerp(J[1], 0.2 + i * 0.11).add(V(k * (0.0 + (i % 3) * 0.03), 0, 0.1 - i * 0.004)), V(k * 0.1, -0.9, 0.35), V(0, -1, 0.2), 0.22, 0.04, 0.03, V(0, 0, 1), () => mix(PALE, LIGHT, rand()));
    if (lean) shard(hard, front ? J[1].clone().add(V(0, 0, 0.03)) : J[2].clone().add(V(0, 0, 0.02)), V(k * 0.1, 0.35, 1), 0.17, 0.024, 0.018, C(0x5fb0d8), C(0xeefcff));
    if (carved) { // the spiral the old carvers put on every joint, and a ribbon down the leg from it
      const o = J[0].clone().lerp(J[1], front ? 0.18 : 0.3), R = front ? 0.13 : 0.14, x = k * (front ? 0.205 : 0.19), pts = Array.from({ length: 34 }, (_, i) => { const t = i / 33, a = -t * TAU * 1.9 * 1 + (front ? 2.6 : 0.4), r = R * (1 - t * 0.82); return V(x - k * r * r * 2.6, o.y + Math.cos(a) * r, o.z + Math.sin(a) * r); });
      ribbon(hard, pts, 0.026, V(k, 0, 0), [C(0xbfe6f7), C(0x7fc0e4)]); }
  });

  // Tail: a bare glowing root, then a brush.
  { const T = P.tail.map(at), c = curve(T), root = c.getPoint(0.3); pipe(hard, [T[0].clone().add(V(0, -0.01, -0.1)), T[0], c.getPoint(0.17), root], () => [0.042 * K.leg, 0.042 * K.leg, 0.042 * K.leg], 8, 6, (i, q) => (q % 2 ? GLOW : LIT));
    const rest = [0.24, 0.42, 0.6, 0.8, 1].map((t) => c.getPoint(t));
    if (winter) { pipe(fur, rest, table([[0.045, 0.045, 0.045], [0.095, 0.09, 0.1], [0.1, 0.1, 0.11], [0.07, 0.07, 0.075], [0.008, 0.008, 0.008]]), 12, 8, (i, k) => mix(k % 3 ? LIGHT : PALE, PALE, i / 8), { out: (k) => (k % 3 ? 0.93 : 1.1) }); for (let i = 0; i < 22; i++) { const t = 0.26 + 0.55 * (i / 22), a = i * 2.4, p = c.getPoint(t), d = c.getTangent(t), o = dir(V(Math.sin(a), Math.cos(a), 0).addScaledVector(d, -d.y * Math.cos(a))); strand(fur, p.addScaledVector(o, 0.045), d.clone().addScaledVector(o, 0.55), d, 0.22, 0.036, 0.016, o, () => mix(PALE, LIGHT, rand() * 0.9)); } }
    if (lean) { pipe(hard, rest, table([[0.04, 0.04, 0.04], [0.045, 0.045, 0.045], [0.035, 0.035, 0.035], [0.02, 0.02, 0.02], [0.004, 0.004, 0.004]]), 7, 10, (i, k) => (k % 2 ? MID : DEEP)); for (let i = 0; i < 9; i++) { const t = 0.3 + i * 0.075, p = c.getPoint(t), d = c.getTangent(t); shard(hard, p, d.clone().addScaledVector(UP, 0.55), 0.17 - i * 0.01, 0.022, 0.014, C(0x5fb0d8), C(0xeefcff)); } }
    if (carved) { pipe(fur, rest, table([[0.045, 0.045, 0.045], [0.075, 0.075, 0.075], [0.07, 0.07, 0.07], [0.045, 0.045, 0.045], [0.02, 0.02, 0.02]]), 10, 9, (i, k) => mix(DEEP, MID, k % 2 ? 0.7 : 0.3)); const e = rest[4], d = c.getTangent(1), y = dir(X.clone().cross(d)); if (y.y < 0) y.negate(); for (const [turn, R] of [[1, 0.16], [-1, 0.1]]) ribbon(hard, Array.from({ length: 24 }, (_, i) => { const t = i / 23, a = t * TAU * 1.15, r = R * (1 - t * 0.75), mid = e.clone().addScaledVector(y, turn * R); return mid.addScaledVector(d, Math.sin(a) * r).addScaledVector(y, -turn * Math.cos(a) * r).add(V(turn * 0.02 + t * 0.03 * turn, 0, 0)); }), 0.028 - (turn < 0 ? 0.007 : 0), X, [C(0xbfe6f7), C(0x7fc0e4)]); } }

  // What he wears on his back.
  if (winter) { // a deep coat: a ruff round the shoulders that stops short of the neck, and long locks down his sides
    for (const [t, n, len, lift] of [[0.12, 13, 0.22, 0.06], [0.3, 15, 0.3, 0.06], [0.48, 16, 0.34, 0.08], [0.64, 18, 0.38, 0.1], [0.78, 20, 0.4, 0.15], [0.89, 21, 0.36, 0.25], [0.97, 19, 0.28, 0.42]]) for (let i = 0; i < n; i++) { const a = (i + (n % 4) * 0.25) / n * TAU, q = skinAt(Math.min(0.99, t + (i % 2 ? 0.05 : -0.03) + (rand() - 0.5) * 0.04), a), low = Math.cos(a) < 0 ? -Math.cos(a) : 0, blue = clamp01(Math.cos(a) * 0.8 + 0.3); strand(fur, q.p.addScaledVector(q.out, -0.012), q.along.clone().negate().addScaledVector(q.out, lift), V(0, -0.35 - low * 0.6, 0.75), len * (0.85 + rand() * 0.35 + low * 0.25), 0.052, 0.016, q.out, ((c) => (r, m) => mix(c, PALE, r * 0.06 + (m % 2) * 0.08))(mix(mix(PALE, LIGHT, clamp01(blue * 2.4)), mix(MID, DEEP, 0.55), clamp01(blue * 1.7 - 0.55) + (rand() - 0.5) * 0.12))); }
    for (let i = 0; i < 9; i++) shard(hard, skinAt(0.42 + i * 0.045, Math.PI + (i % 2 ? 0.3 : -0.3)).p.add(V(0, -0.03, 0)), V((i % 2 ? 0.1 : -0.1), -1, 0.15), 0.12 + (i % 3) * 0.035, 0.018, 0.013, C(0x8fd2ec), C(0xeefcff)); } // icicles frozen into his belly
  if (lean) for (let i = 0; i < 17; i++) { const t = 0.06 + i * 0.055, q = skinAt(t, 0), h = 0.1 + 0.2 * Math.exp(-(((t - 0.82) / 0.17) ** 2)); for (const k of h > 0.2 ? [-1, 0, 1] : [0]) shard(hard, q.p.clone().add(V(k * 0.055, -0.01 - Math.abs(k) * 0.02, 0)), V(k * 0.35, 1, 0.75), h * (k ? 0.75 : 1), 0.028, 0.018, C(0x5fb0d8), C(0xeefcff)); } // icicles down the spine, tallest over the shoulders
  if (carved) for (const k of [-1, 1]) for (const [a0, a1, t1, R, wide] of [[0.12, 0.62, 0.2, 0.085, 0.024], [0.42, 1.15, 0.42, 0.1, 0.026], [0.75, 1.75, 0.6, 0.075, 0.022]]) { // ribbons for a mane: they sweep back from his collar, and each ends in a curl on his side
    const pts = [], lay = (t, a) => { const q = skinAt(clamp01(t), k * a); return q.p.addScaledVector(q.out, 0.012); }, mid = skinAt(t1, k * a1), side = dir(mid.along.clone().cross(mid.out)); if (side.y < 0) side.negate(); const back_ = mid.along.clone().negate();
    for (let m = 0; m < 14; m++) { const u = m / 14; pts.push(lay(lerp(0.99, t1, u), lerp(a0, a1, u * u * (3 - 2 * u)) - 0.22 * Math.sin(u * Math.PI)).lerp(mid.p.clone().addScaledVector(side, R).addScaledVector(mid.out, 0.014), u ** 6)); }
    for (let m = 0; m <= 20; m++) { const u = m / 20, a = u * TAU * 1.35, r = R * (1 - 0.8 * u); pts.push(mid.p.clone().addScaledVector(mid.out, 0.014 + 0.012 * u).addScaledVector(side, Math.cos(a) * r).addScaledVector(back_, Math.sin(a) * r)); }
    ribbon(hard, pts, wide, mid.out, [C(0xbfe6f7), C(0x7fc0e4)], (p) => { const o = p.clone().sub(back.getPoint(clamp01((0.62 - p.z) / 1.16))); return dir(o.setZ(0)); }); }

  head(K, P, { fur, hard, body, rand, winter, lean, carved });
  const g = new THREE.Group(), coat = poly({ side: THREE.DoubleSide, rim: 0.5 }), was = coat.onBeforeCompile, key = coat.customProgramCacheKey(); coat.onBeforeCompile = (s, r) => { was.call(coat, s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += 0.22 * vColor.rgb;'); }; coat.customProgramCacheKey = () => key + 'wolf';
  for (const [s, m] of [[fur, coat], [hard, ice()]]) if (s.pos.length) { const q = s.geometry(); q.deleteAttribute('skinIndex'); q.deleteAttribute('skinWeight'); const mesh = new THREE.Mesh(q, m); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; g.add(mesh); } return g;
}

// A raised band laid along a line, like the ribbons on a rune stone: high in the middle, thinner at the ends.
function ribbon(s, pts, wide, face, [a, b], faceAt) {
  const n = pts.length; s.loft(pts.map((p, i) => { const d = dir(pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)])), f = faceAt ? faceAt(p) : face, x = dir(d.clone().cross(f)), y = dir(x.clone().cross(d)), r = wide * (0.45 + 0.55 * Math.min(1, i / 4, (n - 1 - i) / 3 + 0.25)); return { w: W, pts: [p.clone().addScaledVector(x, -r).addScaledVector(y, -0.01), p.clone().addScaledVector(y, r * 0.75), p.clone().addScaledVector(x, r).addScaledVector(y, -0.01), p.clone().addScaledVector(y, -0.016)] }; }), (i, k) => (k % 2 ? a : b));
}

function head(K, P, { fur, hard, body, rand, winter, lean, carved }) {
  const [PALE, LIGHT, MID, DEEP] = K.fur, S = K.snout, o = V(0, P.head[0], P.head[1]), q = new THREE.Quaternion().setFromAxisAngle(X, P.aim * -1), at = (x, y, z) => V(x, y, z).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(X, P.aim)).add(o); void q; // z here is forward
  const n = lean ? 0.88 : 1, ring = (z, w, top, bot, flat = 0.6) => ({ w: W, pts: [[0, top], [w * flat, top * 0.93 + bot * 0.07], [w, lerp(bot, top, 0.52)], [w * 0.86, lerp(bot, top, 0.18)], [w * 0.45, bot], [0, bot]].flatMap(([x, y], i, all) => [[x, y]]).concat([[-w * 0.45, bot], [-w * 0.86, lerp(bot, top, 0.18)], [-w, lerp(bot, top, 0.52)], [-w * flat, top * 0.93 + bot * 0.07]]).map(([x, y]) => at(x * n, y, -z)) });
  const skull = (i, k) => { const up = k === 0 || k === 9, low = k > 2 && k < 7; return winter ? (low ? mix(LIGHT, PALE, 0.7) : up ? mix(DEEP, MID, 0.5) : mix(MID, LIGHT, 0.6)) : low ? mix(DEEP, MID, 0.4) : up ? mix(MID, PALE, 0.25) : MID; };
  body.loft([ring(-0.12, 0.09, 0.07, -0.09), ring(-0.05, 0.128, 0.115, -0.11), ring(0.04, 0.138, 0.125, -0.1), ring(0.12, 0.12, 0.1, -0.07), ring(0.17, 0.082, 0.055, -0.055, 0.55), ring(0.17 + 0.09 * S, 0.066, 0.036, -0.045, 0.6), ring(0.17 + 0.19 * S, 0.056, 0.026, -0.04, 0.7), ring(0.17 + 0.235 * S, 0.042, 0.012, -0.03, 0.7)], skull);
  const tipZ = 0.17 + 0.235 * S, open = P.jaw; // nose, jaw and teeth
  body.loft([[tipZ - 0.045, 0.034, 0.034, -0.002], [tipZ + 0.008, 0.032, 0.03, -0.004], [tipZ + 0.018, 0.02, 0.02, 0.002]].map(([z, w, t, b]) => ({ w: W, pts: [at(-w, t, -z), at(w, t, -z), at(w * 0.7, b, -z), at(-w * 0.7, b, -z)] })), () => DARK);
  const J = (x, y, f) => { const a = open * 1.6, z = f - 0.02; return at(x * n, -0.046 + y * 1 - Math.sin(a) * z, -(0.02 + Math.cos(a) * z)); }; body.loft([[0.03, 0.095, 0.03, -0.075], [0.14, 0.072, 0.012, -0.05], [0.14 + 0.13 * S, 0.05, 0.012, -0.034], [0.14 + 0.225 * S, 0.034, 0.01, -0.022]].map(([z, w, t, b]) => ({ w: W, pts: [J(-w, t, z), J(w, t, z), J(w * 0.75, b, z), J(-w * 0.75, b, z)] })), (i, k) => (k === 0 ? DARK : winter ? PALE : mix(DEEP, MID, 0.5)));
  for (const k of SIDES) { const icy = [C(0x9fdcf2), C(0xf4fdff)], z = 0.17 + 0.19 * S; shard(hard, at(k * 0.04 * n, -0.03, -z), V(k * 0.05, -1, 0.1), 0.075, 0.013, 0.012, ...icy); if (open > 0.1) for (let i = 0; i < 4; i++) shard(hard, at(k * (0.05 + i * 0.006) * n, -0.035, -(z - 0.045 - i * 0.04)), V(0, -1, 0), open > 0.1 ? 0.034 : 0.022, 0.011, 0.009, ...icy); if (open > 0.1) { shard(hard, J(k * 0.03, 0.005, 0.13 + 0.215 * S), UP, 0.058, 0.011, 0.01, ...icy); for (let i = 0; i < 4; i++) shard(hard, J(k * 0.042, 0.004, 0.13 + 0.17 * S - i * 0.036), UP, 0.026, 0.01, 0.008, ...icy); } }
  for (const k of SIDES) { // eyes: a slit of light in a dark socket, under a heavy brow
    const inside = at(0, 0, -0.05), e = (pts, c, lift, s) => s.patch(pts.map(([x, y, z]) => at(k * (x * n + lift), y + lift * 0.3, -(z + lift))), W, c, inside); e([[0.05, 0.03, 0.165], [0.088, 0.018, 0.14], [0.128, 0.052, 0.085], [0.112, 0.078, 0.1], [0.07, 0.066, 0.155]], DARK, 0.007, fur); e(carved ? [[0.055, 0.035, 0.164], [0.09, 0.026, 0.137], [0.124, 0.054, 0.088], [0.092, 0.06, 0.128]] : [[0.066, 0.036, 0.158], [0.094, 0.034, 0.132], [0.118, 0.06, 0.095], [0.092, 0.05, 0.132]], EYE, 0.013, hard);
    body.loft([[0.03, 0.062, 0.175], [0.08, 0.082, 0.15], [0.135, 0.105, 0.075], [0.135, 0.11, 0.03]].map(([x, y, z]) => ({ w: W, pts: [at(k * x * n, y - 0.016, -z - 0.006), at(k * (x * n + 0.016), y, -z - 0.012), at(k * x * n, y + 0.028, -z + 0.012), at(k * (x * n - 0.03), y + 0.01, -z + 0.03)] })), () => DEEP);
    const tall = winter ? 0.17 : lean ? 0.2 : 0.21, E = (x, y, z) => at(k * x * n, y, -z), sweep = P.jaw > 0.1 ? 0.12 : 0.02; body.spike([E(0.03, 0.105, 0.03), E(0.085, 0.1, 0.055), E(0.13, 0.07, 0.0), E(0.075, 0.095, -0.045)], E(0.11, 0.1 + tall, -0.03 - sweep), W, MID); fur.patch([E(0.055, 0.115, 0.056), E(0.112, 0.092, 0.036), E(0.108, 0.07 + tall, -0.016 - sweep)], W, DARK, E(0.08, 0.1, -0.1));
    if (winter) for (let i = 0; i < 8; i++) { const a = i / 7; strand(fur, at(k * (0.12 - a * 0.05), 0.06 - a * 0.16, 0.03 + a * 0.0), dir(V(k * (0.75 - a * 0.4), 0.15 - a * 0.7, 0.6)), V(k * 0.1, -0.6, 0.6), 0.16 + (i % 2) * 0.035, 0.036, 0.015, V(k, 0, -0.3), () => mix(PALE, LIGHT, rand())); }
    if (lean) for (let i = 0; i < 4; i++) shard(hard, at(k * 0.115 * n, 0.03 - i * 0.045, 0.02), V(k * 0.55, 0.2 - i * 0.25, 1), 0.2 - i * 0.025, 0.02, 0.014, C(0x5fb0d8), C(0xeefcff));
    if (carved) { ribbon(hard, Array.from({ length: 26 }, (_, i) => { const t = i / 25; if (t < 0.55) { const u = t / 0.55; return at(k * (0.05 + 0.085 * u + 0.012) * n, -0.03 + 0.02 * Math.sin(u * 3), -(0.17 + 0.2 * S) + u * (0.2 * S + 0.13)); } const u = (t - 0.55) / 0.45, a = u * TAU * 1.05, r = 0.055 * (1 - 0.65 * u); return at(k * (0.147 + 0.02 * u) * n, -0.03 + 0.055 - Math.cos(a) * r, -0.04 + Math.sin(a) * r); }), 0.016, V(k, 0, 0), [C(0xbfe6f7), C(0x7fc0e4)]); } } // his lip runs back into a curl
  if (carved) { const c = Array.from({ length: 30 }, (_, i) => { const t = i / 29; if (t < 0.6) { const u = t / 0.6; return at(0, 0.05 + 0.085 * Math.sin(u * 1.9) + 0.1 * u * u, -0.15 + u * 0.33); } const u = (t - 0.6) / 0.4, a = u * TAU, r = 0.075 * (1 - 0.65 * u); return at(0.02 * u, 0.23 - 0.0 + Math.cos(a) * r - 0.02, 0.18 + Math.sin(a) * r); }); ribbon(hard, c, 0.024, UP, [C(0xbfe6f7), C(0x7fc0e4)], () => X.clone().multiplyScalar(0.001).add(UP)); } // a forelock that ends in a curl
}
