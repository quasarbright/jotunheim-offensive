// The frost wolf: his look and his bones. No rules, no moves.
// He stands one unit tall at the shoulder and faces -z. The joints in PROWL and HUNT are poses to sculpt him in; in the game he's sculpted in REST and his bones move him.
// Mike, 12-31, about the first two: "close, let's go for something more like this", with a picture of a hunched wolf: a huge spiky mane, his head carried low in front of it, a back that slopes down behind, thick forelegs and big paws.
// Mike, 12-31: "The wolf also shouldn't have any visible weak spots, obviously, since it's now a one-hit kill." So there's fur all over him, and nothing on him glows but his eyes.
import { THREE, V, clamp01, dir, lerp, rng } from '../math.js';
import { Skin } from './body.js';
import { poly, ice } from './look.js';
import { Rig } from './rig.js';

const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k), mix = (a, b, t) => a.clone().lerp(b, clamp01(t)), TAU = Math.PI * 2, W = { a: 1 }, X = V(1, 0, 0), UP = V(0, 1, 0);
const SIDES = [-1, 1], INLAY = [C(0xd8f3ff), C(0xa5dcf2)], EYE = new THREE.Color(1.7, 2.8, 2.9), DARK = C(0x0d1730);

// `spine`: middle of the body from the root of the tail to the front of the chest. Legs: joints from the top to the toes, as [x, y, z].
export const HUNT = { spine: [[0.82, 0.62], [0.8, 0.42], [0.78, 0.16], [0.82, -0.1], [0.86, -0.34], [0.8, -0.56]], neck: [[0.82, -0.46], [0.84, -0.6], [0.85, -0.76]], head: [0.85, -0.8], aim: -0.3, jaw: 0.2,
  fore: [[[0.14, 0.76, -0.42], [0.18, 0.5, -0.5], [0.17, 0.37, -0.8], [0.17, 0.27, -1.02], [0.17, 0.2, -1.1], -0.25], [[0.14, 0.76, -0.34], [0.2, 0.5, -0.22], [0.19, 0.3, -0.34], [0.19, 0.1, -0.41], [0.19, 0, -0.5], 0]],
  hind: [[[0.1, 0.74, 0.42], [0.16, 0.47, 0.16], [0.14, 0.29, 0.4], [0.14, 0.09, 0.27], [0.14, 0, 0.18], 0], [[0.1, 0.74, 0.44], [0.17, 0.46, 0.36], [0.15, 0.33, 0.74], [0.15, 0.1, 0.72], [0.15, 0, 0.63], 0]], tail: [[0.84, 0.62], [0.79, 0.82], [0.76, 1.04], [0.86, 1.3], [1.02, 1.5]] };
export const PROWL = { spine: [[0.8, 0.6], [0.8, 0.42], [0.79, 0.16], [0.83, -0.1], [0.88, -0.32], [0.84, -0.52]], neck: [[0.86, -0.42], [0.9, -0.56], [0.93, -0.71]], head: [0.93, -0.75], aim: -0.3, jaw: 0.04,
  fore: [[[0.14, 0.76, -0.36], [0.19, 0.5, -0.36], [0.18, 0.3, -0.5], [0.18, 0.1, -0.56], [0.18, 0, -0.65], 0], [[0.14, 0.76, -0.36], [0.19, 0.5, -0.2], [0.18, 0.3, -0.25], [0.18, 0.1, -0.23], [0.18, 0, -0.32], 0]],
  hind: [[[0.1, 0.74, 0.42], [0.16, 0.47, 0.28], [0.14, 0.31, 0.56], [0.14, 0.1, 0.49], [0.14, 0, 0.4], 0], [[0.1, 0.74, 0.42], [0.17, 0.47, 0.4], [0.15, 0.33, 0.74], [0.15, 0.1, 0.71], [0.15, 0, 0.62], 0]], tail: [[0.82, 0.6], [0.76, 0.8], [0.66, 0.98], [0.6, 1.18], [0.68, 1.4]] };

// One long skin along a line of points: [point, half width, up, down]. More points come from a smooth curve through them.
export const curve = (pts) => new THREE.CatmullRomCurve3(pts, false, 'centripetal');
export function pipe(s, pts, size, n, steps, color, { out = () => 1, caps, leg = false } = {}) {
  const c = curve(pts), rings = []; let sign = 1;
  for (let i = 0; i <= steps; i++) { const t = i / steps, p = c.getPoint(t), d = c.getTangent(t), x = dir(X.clone().addScaledVector(d, -d.x)), y = dir(d.clone().cross(x)); if (!i) sign = (leg ? -y.z : y.y) < 0 ? -1 : 1; y.multiplyScalar(sign); // down a leg, `up` is its front
    const [w, u, b] = size(t); rings.push({ w: W, pts: Array.from({ length: n }, (_, k) => { const a = k / n * TAU, q = out(k, t); return p.clone().addScaledVector(x, Math.sin(a) * w * q).addScaledVector(y, Math.cos(a) * (Math.cos(a) > 0 ? u : b) * q); }) }); }
  s.loft(rings, color, caps); return rings;
}
export const table = (rows) => (t) => { const x = t * (rows.length - 1), i = Math.min(rows.length - 2, Math.floor(x)), f = x - i, e = f * f * (3 - 2 * f); return rows[i].map((v, k) => lerp(v, rows[i + 1][k], e)); };
// A tapering strand: leaves `o` along `d` and is pulled toward `to`.
export function strand(s, o, d, to, len, wide, thick, face, color, tip = 0.02, n = 4) {
  const first = s.pos.length / 3; let p = o.clone(), a = dir(d); const rings = [], prof = [0.75, 1, 0.85, 0.5, tip];
  for (let i = 0; i <= n; i++) { const r = prof[Math.round(i / n * 4)], x = dir(a.clone().cross(face)), y = dir(x.clone().cross(a)); rings.push({ w: W, pts: Array.from({ length: 5 }, (_, q) => p.clone().addScaledVector(x, Math.cos(q / 5 * TAU) * wide * r).addScaledVector(y, Math.sin(q / 5 * TAU) * thick * r)) }); a = dir(a.lerp(to, 0.3)); p = p.clone().addScaledVector(a, len / n); }
  s.loft(rings, color); s.roots?.push([first, s.pos.length / 3, o.clone()]);
}
export const shard = (s, o, aim, len, wide, thick, low, high, flat = X) => { const first = s.pos.length / 3, d = dir(aim), x = dir(d.clone().cross(flat)), y = x.clone().cross(d), ring = (t, r) => ({ w: W, pts: Array.from({ length: 6 }, (_, i) => o.clone().addScaledVector(d, len * t).addScaledVector(x, Math.cos(i / 6 * TAU) * wide * r).addScaledVector(y, Math.sin(i / 6 * TAU) * thick * r)) }); s.loft([ring(-0.1, 0.6), ring(0.25, 1), ring(1, 0.02)], (i, q) => (i ? mix(high, low, (q % 3) * 0.3) : mix(low, high, (q % 2) * 0.4))); s.roots?.push([first, s.pos.length / 3, o.clone()]); };

export const KINDS = { frost: { fur: [C(0xc3dbe8), C(0x7fb0cf), C(0x3a76b4), C(0x173a86)], leg: 1.12, neck: 0.16, snout: 0.7 } };

// The pose he's sculpted in when he's going to move: standing, with his mouth open. Turning the jaw bone by about -0.32 on x closes it.
export const REST = { ...PROWL, jaw: 0.2 };
const LEG = ['upper', 'lower', 'shank', 'paw'];
// Where he bends. Left is -x. Every bone starts unturned, so a rotation is how far it has moved from REST.
export function joints(P) {
  const at = (q) => V(0, q[0], q[1]), S = P.spine.map(at), N = P.neck.map(at), T = P.tail.map(at), tilt = new THREE.Quaternion().setFromAxisAngle(X, P.aim), h = at(P.head), on = (y, z) => V(0, y, z).applyQuaternion(tilt).add(h);
  const B = { hips: [null, S[1], S[0]], belly: ['hips', S[2], S[1]], chest: ['belly', S[3], S[5]], neck: ['chest', N[0], N[2]], head: ['neck', N[2], on(0, -0.3)], jaw: ['head', on(-0.066, -0.02), on(-0.066, -0.3)] };
  for (let i = 0; i < 4; i++) B['tail' + (i + 1)] = [i ? 'tail' + i : 'hips', T[i], T[i + 1]];
  for (const [set, name, up] of [[P.fore, 'fore', 'chest'], [P.hind, 'hind', 'hips']]) SIDES.forEach((k, side) => { const J = set[side].slice(0, 5).map(([x, y, z]) => V(x * k, y, z)), n = name + (k < 0 ? 'L' : 'R'); LEG.forEach((q, i) => (B[`${n}_${q}`] = [i ? `${n}_${LEG[i - 1]}` : up, J[i], J[i + 1]])); });
  return B;
}

// He comes with `bones` to turn, `parts`, and `cut(part)`: 'head', 'tail', 'foreL', 'foreR', 'hindL' and 'hindR' come off, and the stump stays on 'body'.
export function wolf(kind = 'frost', P = REST) {
  const K = KINDS[kind], fur = new Skin(['a']), hard = new Skin(['a']), rand = rng(5), rig = new Rig([fur, hard], joints(P)), part = (...a) => rig.part(...a), [PALE, LIGHT, MID, DEEP] = K.fur, at = (q) => V(0, q[0], q[1]);
  // One lock of fur: a wide, flat spike, darker at the root. `ink` is how much of the dark blue is in it.
  const lock = (ink, pale = 0.5) => { const root = mix(MID, DEEP, ink * 1.1), tip = mix(mix(LIGHT, PALE, pale), DEEP, ink * 0.92), j = (rand() - 0.5) * 0.14; return (i, q) => mix(mix(root, tip, 0.35 + i * 0.3 + j), PALE, (q % 2) * 0.07 * (1 - ink)); };
  const spike = (o, d, to, len, wide, face, c) => strand(fur, o, d, to, len, wide, wide * 0.34, face, c, 0.02);
  part('body', 'hips', 'belly', 'chest');
  // Body: small behind, and rising into a hump over his shoulders.
  const N = 16, back = curve(P.spine.map(at)), size = table([[0.06, 0.06, 0.08], [0.125, 0.11, 0.15], [0.12, 0.12, 0.13], [0.17, 0.2, 0.25], [0.2, 0.27, 0.31], [0.13, 0.17, 0.2]]);
  const skinAt = (t, a) => { const p = back.getPoint(t), d = back.getTangent(t), y = dir(X.clone().cross(d)); if (y.y < 0) y.negate(); const [w, u, b] = size(t), o = X.clone().multiplyScalar(Math.sin(a) * w).addScaledVector(y, Math.cos(a) * (Math.cos(a) > 0 ? u : b)); return { p: p.add(o), out: dir(o), along: d }; };
  // Dark streaks through the pale fur: they run back and down from the hump, and break up toward the tail.
  const streak = (t, a) => { const b = Math.abs(a > Math.PI ? a - TAU : a), w = Math.sin(t * 15 + b * 3.1 + Math.sin(b * 4 + t * 6) * 0.9); return clamp01((w - 0.02) * 2.2) * clamp01((b - 0.3) * 3) * clamp01((2.6 - b) * 2) * clamp01((0.93 - t) * 9); };
  pipe(fur, P.spine.map(at), size, N, 12, (i, k) => mix(MID, k > 5 && k < 11 ? LIGHT : DEEP, 0.4));

  // Neck: short fur lying back over it, between the mane and his skull.
  const nk = P.neck.map(at), way = dir(nk[2].clone().sub(nk[0])), up = dir(way.clone().cross(X)).multiplyScalar(-1); if (up.y < 0) up.negate();
  part('body', 'chest', 'neck');
  pipe(fur, [nk[0], nk[1], nk[2], nk[2].clone().addScaledVector(way, 0.05)], table([[K.neck * 0.95, K.neck, K.neck * 1.1], [K.neck, K.neck, K.neck * 1.15], [K.neck, K.neck * 0.82, K.neck * 1.05], [K.neck * 0.8, K.neck * 0.6, K.neck * 0.8]]), 12, 8, (i, k) => mix(MID, LIGHT, k % 2 ? 0.45 : 0.25));
  for (let j = 0; j < 4; j++) for (let i = 0; i < 13; i++) { const a = (i + (j % 2) * 0.5) / 13 * TAU, c = Math.cos(a), o = dir(X.clone().multiplyScalar(Math.sin(a)).addScaledVector(up, c)); spike(nk[0].clone().lerp(nk[2], 0.4 + j * 0.19).addScaledVector(o, K.neck * (c > 0 ? 0.86 : 1) * (1 - j * 0.04)), way.clone().negate().addScaledVector(o, 0.42), V(0, c < 0 ? -0.4 : 0.1, 1), 0.2 * (0.8 + rand() * 0.4), 0.05, o, lock((i * 3 + j) % 7 === 0 ? 0.6 : 0.12, 0.4 + rand() * 0.4)); }

  part('body', 'hips', 'belly', 'chest');
  // Coat: short and flat behind, longer over the ribs.
  for (const [t, n, len, lift] of [[0.03, 11, 0.22, 0.42], [0.12, 13, 0.25, 0.42], [0.21, 14, 0.27, 0.4], [0.3, 15, 0.28, 0.4], [0.39, 15, 0.3, 0.4], [0.48, 16, 0.32, 0.42], [0.57, 17, 0.35, 0.45]]) for (let i = 0; i < n; i++) { const a = (i + (Math.round(t * 9) % 2) * 0.5) / n * TAU, c = Math.cos(a), q = skinAt(t + (rand() - 0.5) * 0.05, a), low = Math.max(0, -c); spike(q.p.addScaledVector(q.out, -0.012), q.along.clone().negate().addScaledVector(q.out, lift + rand() * 0.15), V(0, 0.1 * c - low * 0.6, 1), len * (0.8 + rand() * 0.4) * (1 - low * 0.2), 0.05, q.out, lock(streak(t, a), 0.35 + rand() * 0.4)); }
  // Mane: long spikes that stand up off the hump, most on top and least under his chest.
  for (const [t, n, len, lift] of [[0.65, 18, 0.36, 0.5], [0.72, 19, 0.4, 0.58], [0.79, 20, 0.43, 0.68], [0.86, 21, 0.44, 0.82], [0.93, 21, 0.42, 1.0], [0.99, 18, 0.36, 1.25]]) for (let i = 0; i < n; i++) { const a = (i + (Math.round(t * 11) % 2) * 0.5) / n * TAU, c = Math.cos(a), q = skinAt(Math.min(0.995, t + (rand() - 0.5) * 0.04), a), top = clamp01(c * 0.7 + 0.45), low = Math.max(0, -c); spike(q.p.addScaledVector(q.out, -0.014), q.along.clone().negate().addScaledVector(q.out, lift * lerp(0.6, 1.1, top)), V(0, lerp(-0.7, 0.35, top), lerp(0.55, 1, top)), len * (0.75 + rand() * 0.5) * (1 - low * 0.2), 0.054, q.out, lock(streak(t, a), 0.35 + rand() * 0.6)); }
  // The front edge of the mane stands round the neck like a collar.
  for (let j = 0; j < 3; j++) for (let i = 0; i < 18; i++) { const a = (i + j * 0.5) / 18 * TAU, c = Math.cos(a), o = dir(X.clone().multiplyScalar(Math.sin(a)).addScaledVector(up, c)), rr = K.neck * (c < 0 ? 1.45 : 1.25); spike(nk[0].clone().lerp(nk[1], 0.1 + j * 0.31).addScaledVector(o, rr * (1 - j * 0.04)), o.clone().multiplyScalar(1.15).addScaledVector(way, -0.5 + j * 0.12), V(0, c < 0 ? -0.7 : 0.25, 0.8), (0.32 - j * 0.05) * (0.75 + rand() * 0.5), 0.05, o, lock((i * 5 + j * 3) % 9 < 2 && c < 0.8 ? 0.85 : 0.05, 0.5 + rand() * 0.4)); }

  for (const [set, front] of [[P.fore, true], [P.hind, false]]) SIDES.forEach((k, side) => {
    const J = set[side].slice(0, 5).map(([x, y, z]) => V(x * k, y, z)), pitch = set[side][5], L = K.leg, z = (q) => q.map((v) => v * L), on = (t) => J[2].clone().lerp(J[3], t), shin = dir(J[3].clone().sub(J[2]));
    const id = (front ? 'fore' : 'hind') + (k < 0 ? 'L' : 'R'), whole = () => part('body', `${id}_upper`, `${id}_lower`, `${id}_shank`), end = () => part(id, `${id}_shank`); whole();
    const coat = (i, q) => mix(DEEP, MID, (q % 2 ? 0.42 : 0.12) + (i > 8 ? 0.1 : 0));
    pipe(fur, [J[0].clone().add(V(-k * 0.08, 0.1, 0)), J[0], J[1], J[2], on(0.3)], table(front ? [z([0.05, 0.08, 0.07]), z([0.1, 0.15, 0.14]), z([0.102, 0.128, 0.125]), z([0.082, 0.088, 0.092]), z([0.07, 0.075, 0.077])] : [z([0.05, 0.08, 0.08]), z([0.09, 0.17, 0.15]), z([0.088, 0.125, 0.125]), z([0.056, 0.06, 0.07]), z([0.053, 0.056, 0.06])]), 10, 13, coat, { leg: true, out: (q) => (q % 2 ? 0.95 : 1.05) });
    const w = front ? 0.066 : 0.054; pipe(fur, [on(0.2), on(0.42), on(0.72), on(0.9)], () => z([w, w * 1.05, w * 1.08]), 9, 6, (i, q) => mix(DEEP, MID, q % 2 ? 0.5 : 0.2), { leg: true });
    end(); pipe(fur, [on(0.7), on(0.9), J[3].clone().lerp(J[4], 0.35)], table([z([w * 1.1, w * 1.15, w * 1.2]), z([w * 1.3, w * 1.4, w * 1.4]), z([w * 1.45, w * 1.35, w * 1.4])]), 9, 4, (i, q) => mix(DEEP, MID, q % 2 ? 0.5 : 0.2), { leg: true });
    for (const low of [true, false]) { if (!low) whole(); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, o = dir(X.clone().multiplyScalar(Math.sin(a)).addScaledVector(dir(shin.clone().cross(X)), Math.cos(a))); if (low) shard(fur, on(0.78).addScaledVector(o, w * 1.05 * L), shin.clone().negate().addScaledVector(o, 0.1), 0.02 + (i * 3 % 4) * 0.012, 0.018, 0.008, DEEP, MID, o.clone().cross(shin)); else shard(fur, on(0.26).addScaledVector(o, w * 1.05 * L), shin.clone().addScaledVector(o, 0.1), 0.045 + (i * 7 % 4) * 0.015, 0.02, 0.009, DEEP, MID, o.clone().cross(shin)); } } // ragged edges
    // Shaggy down to the elbow or the knee, and a fringe behind the forearm.
    for (let j = 0; j < 4; j++) for (let i = 0; i < 11; i++) { const t = -0.12 + j * 0.27 + (i % 2) * 0.09, a = i / 11 * TAU, o = V(Math.sin(a), 0, Math.cos(a)); if (Math.sin(a) * k < -0.75) continue; const d = dir(J[1].clone().sub(J[0])), m = lerp(1, 0.8, clamp01(t)); spike(J[0].clone().lerp(J[1], t).add(V(o.x * 0.085 * L * m, 0, o.z * (front ? 0.14 : 0.165) * L * m)), d.clone().addScaledVector(o, 0.35).add(V(0, 0, o.z < -0.2 ? 0.02 : 0.3)), V(0, -0.9, o.z < -0.2 ? 0.25 : 0.55), lerp(0.27, 0.2, t), 0.047, o, lock(clamp01(j * 0.2 - 0.05 + ((i * 3 + j) % 5 === 0 ? 0.5 : 0)), 0.4 + rand() * 0.4)); }
    for (let i = 0; i < 9; i++) { const t = i / 9; spike(J[1].clone().lerp(J[2], 0.05 + t * 0.85).addScaledVector(shin, 0).add(V((i % 2 - 0.5) * 0.05, 0, (front ? 0.085 : 0.075) * L * (1 - t * 0.3))), V(0, -0.55, 1), V(0, -1, 0.35), 0.23 - t * 0.09, 0.042, V(0, 0.4, 1), lock(0.35 + (i % 2) * 0.35, 0.3)); }
    part(id, `${id}_paw`);
    // Paw: broad, four toes, a bright claw on each.
    const G = L * (front ? 1.28 : 1.12), turn = new THREE.Quaternion().setFromAxisAngle(X, pitch), spot = (x, y, zz) => V(x, y, zz).multiplyScalar(G).applyQuaternion(turn).add(J[4]), ball = (x, z0, wide, h, len, col) => fur.loft([[0.5, 0.45, 0.55], [0.25, 0.9, 0.95], [-0.15, 1, 1], [-0.42, 0.75, 0.66], [-0.5, 0.35, 0.3]].map(([t, q, u]) => ({ w: W, pts: Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU, c = Math.cos(a); return spot(x + Math.sin(a) * wide * q, h * u * (0.5 + 0.5 * c), z0 + t * len); }) })), col), pad = (i, q) => mix(DEEP, MID, q % 2 ? 0.75 : 0.35);
    ball(0, 0.05, 0.088, 0.115, 0.2, pad); for (const c of [-1.5, -0.5, 0.5, 1.5]) { const f = Math.abs(c) > 1 ? 0.03 : 0; ball(c * 0.047, -0.05 + f, 0.03, 0.082, 0.14, pad); const o = spot(c * 0.05, 0.036, -0.1 + f), d = V(c * 0.09, -0.3, -1).applyQuaternion(turn); shard(hard, o, d, 0.125, 0.022, 0.026, C(0x2fb3d0), C(0x8fe6f5)); }
  });

  // Tail: a thin root, then a brush as thick as his haunches, swept up at the end.
  { const c = curve(P.tail.map(at)), T0 = at(P.tail[0]); part('body', 'hips', 'tail1'); pipe(fur, [T0.clone().add(V(0, 0, -0.1)), T0, c.getPoint(0.12), c.getPoint(0.24)], () => [0.056, 0.056, 0.056], 9, 6, (i, q) => mix(MID, DEEP, q % 2 ? 0.3 : 0.7));
    part('tail', 'tail1', 'tail2', 'tail3', 'tail4'); pipe(fur, [0.18, 0.36, 0.55, 0.78, 0.95].map((t) => c.getPoint(t)), table([[0.05, 0.05, 0.05], [0.09, 0.09, 0.1], [0.11, 0.11, 0.12], [0.08, 0.08, 0.09], [0.01, 0.01, 0.01]]), 10, 8, (i, k) => mix(MID, DEEP, k % 2 ? 0.3 : 0.7));
    for (let j = 0; j < 8; j++) for (let i = 0; i < 11; i++) { const t = 0.24 + j * 0.092, a = (i + (j % 2) * 0.5) / 11 * TAU, d = c.getTangent(t), y = dir(d.clone().cross(X)), o = dir(X.clone().multiplyScalar(Math.sin(a)).addScaledVector(y, Math.cos(a))), fat = 0.09 * Math.sin(clamp01(0.25 + j / 7) * 2.6); spike(c.getPoint(t).addScaledVector(o, fat * 0.8), d.clone().addScaledVector(o, 0.85), d.clone().add(V(0, 0.4, 0)).addScaledVector(o, 0.25), (0.26 + 0.03 * j) * (0.75 + rand() * 0.5), 0.044, o, lock(j > 1 && j < 6 && (i + j) % 4 === 0 ? 0.85 : 0.08, 0.35 + j * 0.08)); } }

  head(K, P, { fur, hard, rand, lock, spike, part });
  const coat = poly({ side: THREE.DoubleSide, rim: 0.5 }), was = coat.onBeforeCompile, key = coat.customProgramCacheKey(); coat.onBeforeCompile = (s, r) => { was.call(coat, s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += 0.22 * vColor.rgb;\n if (fract(52.98 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) > smoothstep(1.2, 3.4, length(vViewPosition))) discard; // see-through right up against the camera'); }; coat.customProgramCacheKey = () => key + 'wolf';
  const glows = ice(); glows.userData.near.value = 2.8; return rig.build([coat, glows]);
}

function head(K, P, { fur, hard, rand, lock, spike, part }) {
  const body = fur, upper = () => part('head', 'head'), lower = () => part('head', 'jaw'); upper();
  const [PALE, LIGHT, MID, DEEP] = K.fur, S = K.snout, o = V(0, P.head[0], P.head[1]), q = new THREE.Quaternion().setFromAxisAngle(X, P.aim * -1), at = (x, y, z) => V(x, y, z).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(X, P.aim)).add(o); void q; // z here is forward
  const n = 1, ring = (z, w, top, bot, flat = 0.6) => ({ w: W, pts: [[0, top], [w * flat, top * 0.93 + bot * 0.07], [w, lerp(bot, top, 0.52)], [w * 0.86, lerp(bot, top, 0.18)], [w * 0.45, bot], [0, bot]].flatMap(([x, y], i, all) => [[x, y]]).concat([[-w * 0.45, bot], [-w * 0.86, lerp(bot, top, 0.18)], [-w, lerp(bot, top, 0.52)], [-w * flat, top * 0.93 + bot * 0.07]]).map(([x, y]) => at(x * n, y, -z)) });
  const skull = (i, k) => (k > 2 && k < 7 ? mix(LIGHT, PALE, 0.6) : k === 0 || k === 9 ? mix(DEEP, MID, i > 3 ? 0.5 : 0.25) : i > 2 && i < 5 ? mix(DEEP, MID, 0.45) : mix(MID, LIGHT, 0.65)); // dark over the brow and round the eyes, pale below
  body.loft([ring(-0.14, 0.11, 0.075, -0.1), ring(-0.06, 0.16, 0.12, -0.135), ring(0.03, 0.172, 0.128, -0.13), ring(0.1, 0.148, 0.108, -0.1), ring(0.155, 0.105, 0.066, -0.075, 0.6), ring(0.17 + 0.09 * S, 0.09, 0.048, -0.066, 0.65), ring(0.17 + 0.19 * S, 0.078, 0.036, -0.06, 0.72), ring(0.17 + 0.235 * S, 0.056, 0.016, -0.045, 0.72)], skull);
  const tipZ = 0.17 + 0.235 * S, open = P.jaw; // nose, jaw and teeth
  body.loft([[tipZ - 0.04, 0.045, 0.044, 0.0], [tipZ + 0.01, 0.042, 0.04, -0.006], [tipZ + 0.022, 0.026, 0.026, 0.004]].map(([z, w, t, b]) => ({ w: W, pts: [at(-w, t, -z), at(w, t, -z), at(w * 0.7, b, -z), at(-w * 0.7, b, -z)] })), () => DARK);
  const J = (x, y, f) => { const a = open * 1.6, z = f - 0.02; return at(x * n, -0.066 + y * 1 - Math.sin(a) * z, -(0.02 + Math.cos(a) * z)); }; lower(); body.loft([[0.03, 0.135, 0.03, -0.095], [0.13, 0.1, 0.012, -0.068], [0.14 + 0.13 * S, 0.072, 0.012, -0.05], [0.14 + 0.225 * S, 0.05, 0.01, -0.034]].map(([z, w, t, b]) => ({ w: W, pts: [J(-w, t, z), J(w, t, z), J(w * 0.75, b, z), J(-w * 0.75, b, z)] })), (i, k) => (k === 0 ? DARK : PALE));
  for (const k of SIDES) { upper(); const icy = [C(0x9fdcf2), C(0xf4fdff)], z = 0.17 + 0.19 * S; shard(hard, at(k * 0.058 * n, -0.045, -z), V(k * 0.05, -1, 0.1), 0.082, 0.013, 0.012, ...icy); if (open > 0.1) for (let i = 0; i < 4; i++) shard(hard, at(k * (0.072 + i * 0.006) * n, -0.052, -(z - 0.035 - i * 0.03)), V(0, -1, 0), open > 0.1 ? 0.034 : 0.022, 0.011, 0.009, ...icy); if (open > 0.1) { lower(); shard(hard, J(k * 0.044, 0.005, 0.13 + 0.21 * S), UP, 0.058, 0.011, 0.01, ...icy); for (let i = 0; i < 4; i++) shard(hard, J(k * 0.06, 0.004, 0.13 + 0.16 * S - i * 0.028), UP, 0.026, 0.01, 0.008, ...icy); } }
  upper(); for (const k of SIDES) { // eyes: an almond of light in a dark socket, turned to the front, under a heavy brow
    const inside = at(0, 0, -0.05), e = (pts, c, lift, s) => s.patch(pts.map(([x, y, z]) => at(k * (x * 1.02 + lift), y + 0.008 + lift * 0.4, -(z - 0.012 + lift * 1.2))), W, c, inside); e([[0.034, 0.036, 0.176], [0.07, 0.022, 0.162], [0.108, 0.026, 0.128], [0.136, 0.054, 0.085], [0.11, 0.08, 0.1], [0.06, 0.07, 0.155]], DARK, 0.007, fur); e([[0.053, 0.037, 0.169], [0.078, 0.033, 0.157], [0.102, 0.039, 0.133], [0.118, 0.053, 0.108], [0.097, 0.057, 0.131], [0.072, 0.05, 0.157]], EYE, 0.013, hard);
    body.loft([[0.026, 0.06, 0.182], [0.076, 0.074, 0.156], [0.128, 0.084, 0.088], [0.126, 0.08, 0.03]].map(([x, y, z]) => ({ w: W, pts: [at(k * x * 1.06, y - 0.008, -z), at(k * (x * 1.06 + 0.018), y + 0.008, -z - 0.008), at(k * (x * 1.06 - 0.006), y + 0.032, -z + 0.016), at(k * (x * 1.06 - 0.04), y + 0.012, -z + 0.035)] })), () => DEEP);
    const tall = 0.115, E = (x, y, z) => at(k * x * n, y, -z), sweep = P.jaw > 0.1 ? 0.12 : 0.02; body.spike([E(0.045, 0.105, 0.02), E(0.105, 0.1, 0.045), E(0.17, 0.05, -0.01), E(0.1, 0.09, -0.075)], E(0.145, 0.1 + tall, -0.04 - sweep), W, mix(MID, DEEP, 0.4)); fur.patch([E(0.07, 0.115, 0.042), E(0.14, 0.085, 0.026), E(0.142, 0.075 + tall, -0.03 - sweep)], W, DARK, E(0.1, 0.1, -0.1));
    for (let i = 0; i < 8; i++) { const a = i / 7; spike(at(k * (0.155 - a * 0.075), 0.055 - a * 0.19, 0.0), dir(V(k * (0.75 - a * 0.45), 0.2 - a * 0.75, 0.7)), V(k * 0.1, -0.35, 0.8), 0.17 + (i % 2) * 0.05, 0.045, V(k, 0, -0.3), lock(i === 2 ? 0.7 : 0.05, 0.5 + a * 0.4)); } } // cheek fur
}