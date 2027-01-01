// The ice valkyrie, on her flying ice horse and on foot: her look and her bones. No rules, no moves.
// The horse stands one unit tall at the withers and faces -z; she's to its scale, and on foot she stands on y = 0.
// Mike, 12-31: "Dark winged horse looks good". "The horse doesn't need weak spots. The horse is just like a one-hit kill thing, like the small witch." "When she doesn't have her horse, she can just try to charge at you on the ground running."
// And of her: "don't give her any weak spots. Make her a one-shot slice in half kind of character." So nothing on either of them glows but their eyes.
import { THREE, V, clamp01, dir, lerp, rng } from '../math.js';
import { Skin } from './body.js';
import { poly, ice } from './look.js';
import { GUARD } from './helmet.js';
import { Rig } from './rig.js';
import { pipe, table, curve, strand, shard } from './wolf.js';

const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k), mix = (a, b, t) => a.clone().lerp(b, clamp01(t)), TAU = Math.PI * 2, W = { a: 1 }, X = V(1, 0, 0), UP = V(0, 1, 0), SIDES = [-1, 1];
const SKIN = C(0xd3e8f4), SHADE = C(0xa9c8de), EYE = new THREE.Color(1.7, 2.8, 2.9), DARK = C(0x0d1730), ICE = [C(0x5fb0d8), C(0x8fd2ec), C(0xc4eefb), C(0xeefcff)];
const SPINE = [[0.99, 0.5], [0.98, 0.36], [0.95, 0.12], [0.94, -0.1], [0.96, -0.32], [0.95, -0.46]].map((q) => V(0, ...q)), NECK = [[0.98, -0.4], [1.13, -0.58], [1.25, -0.75]].map((q) => V(0, ...q)), POLL = V(0, 1.29, -0.79);
const FORE = [[[0.08, 0.88, -0.34], [0.1, 0.7, -0.42], [0.1, 0.62, -0.7], [0.1, 0.44, -0.88], [0.1, 0.38, -0.95]], [[0.08, 0.88, -0.34], [0.1, 0.68, -0.32], [0.1, 0.52, -0.55], [0.1, 0.33, -0.4], [0.1, 0.27, -0.32]]];
const HIND = [[[0.08, 0.92, 0.36], [0.115, 0.68, 0.4], [0.1, 0.56, 0.71], [0.1, 0.36, 0.92], [0.1, 0.3, 1.01]], [[0.08, 0.92, 0.36], [0.115, 0.66, 0.24], [0.1, 0.44, 0.44], [0.1, 0.24, 0.3], [0.1, 0.17, 0.24]]];

const HER = [C(0x9fd0e6), C(0x4590bb), C(0x24507f), C(0x142c58)], HORSE = [C(0x8fcbe2), C(0x4590bb), C(0x24608f), C(0x163f78)]; // from pale to deep

const LEG = ['upper', 'lower', 'shank', 'hoof'], wingAt = (k) => { const R = V(k * 0.15, 0.98, -0.36), on = (x, y, z) => V(k * x, y, z).add(R); return [R, on(0.36, 0.1, 0), on(0.84, 0.46, -0.08), on(1.2, 0.66, 0.1)]; };
// Where they bend. Left is -x. Every bone starts unturned. Her bones start with `her`, and hang on `her_hips` alone, which has no parent, so she can leave the saddle.
export function horseBones() {
  const B = { hips: [null, SPINE[1], SPINE[0]], belly: ['hips', SPINE[2], SPINE[1]], chest: ['belly', SPINE[3], SPINE[5]], neck1: ['chest', NECK[0], NECK[1]], neck2: ['neck1', NECK[1], POLL], head: ['neck2', POLL, POLL.clone().add(V(0, -0.2, -0.34))], tail1: ['hips', V(0, 1, 0.5), V(0, 1.03, 0.72)], tail2: ['tail1', V(0, 1.03, 0.72), V(0, 1.06, 1)] };
  for (const [set, name, up] of [[FORE, 'fore', 'chest'], [HIND, 'hind', 'hips']]) SIDES.forEach((k, side) => { const J = set[side].map(([x, y, z]) => V(x * k, y, z)), n = name + (k < 0 ? 'L' : 'R'); LEG.forEach((q, i) => (B[`${n}_${q}`] = [i ? `${n}_${LEG[i - 1]}` : up, J[i], J[i + 1]])); });
  for (const k of SIDES) { const n = 'wing' + (k < 0 ? 'L' : 'R'), [R, E, H, T] = wingAt(k); B[n + '1'] = ['chest', R, E]; B[n + '2'] = [n + '1', E, H]; B[n + '3'] = [n + '2', H, T]; }
  return B;
}

// `flap` turns the wings about their roots, in radians: up is positive (in the game, turn wingL1 and wingR1 about z instead). `only` draws just the wings or everything else, for checking that they never touch.
// She comes with `bones`, `parts` and `cut(part)`: 'horse' (all of it, wings too), 'herHead' and 'herSpear' (her spear arm from the elbow, with the spear) come off, and 'her' is the rest of her.
export function valkyrie({ flap = 0, only = '', foot = false } = {}) {
  const fur = new Skin(['a']), hard = new Skin(['a']), her = body(foot), rig = new Rig([fur, hard], { ...(foot ? {} : horseBones()), ...her.bones }), s = { fur, hard, rand: rng(11), flap, foot, her, part: (...a) => rig.part(...a) };
  if (!foot && only !== 'wings') horse(HORSE, s); if (only !== 'wings') rider(HER, s); if (!foot && only !== 'rest') for (const k of SIDES) wing(k, HORSE, s);
  const coat = poly({ side: THREE.DoubleSide, rim: 0.5, near: true }), glows = ice(), was = coat.onBeforeCompile, key = coat.customProgramCacheKey(); coat.onBeforeCompile = (s, r) => { was.call(coat, s, r); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += 0.22 * vColor.rgb;'); }; coat.customProgramCacheKey = () => key + 'valkyrie';
  coat.userData.near.value = glows.userData.near.value = 3.4; return rig.build([coat, glows]); // half of her flying at the camera melts away before it fills the picture
}

function horse([, LIGHT, MID, DEEP], { fur, hard, rand, part }) {
  part('horse', 'hips', 'belly', 'chest');
  const N = 18, size = table([[0.06, 0.06, 0.08], [0.18, 0.14, 0.23], [0.165, 0.12, 0.225], [0.182, 0.135, 0.27], [0.17, 0.15, 0.29], [0.1, 0.1, 0.16]]), STEPS = 16;
  const tone = (k, t, n = N) => { const a = k / n * TAU, up = Math.cos(a); return mix(DEEP, t > 0.35 && t < 0.8 && Math.round(t * STEPS) % 2 && Math.abs(up) < 0.65 ? LIGHT : MID, 0.3 + 0.35 * Math.abs(Math.sin(a))); };
  pipe(hard, SPINE, size, N, STEPS, (i, k) => tone(k, i / STEPS), { out: (k) => (k % 3 ? 0.985 : 1.025) });
  const n = NECK, way = dir(n[2].clone().sub(n[0]));
  const nk = curve([n[0].clone().addScaledVector(way, -0.14), n[0], n[1], n[2], n[2].clone().addScaledVector(way, 0.07)]), nr = table([[0.15, 0.16, 0.26], [0.122, 0.165, 0.23], [0.098, 0.135, 0.165], [0.08, 0.102, 0.115], [0.065, 0.075, 0.08]]);
  part('horse', 'chest', 'neck1', 'neck2');
  pipe(hard, [0, 0.33, 0.66, 1].map((t) => nk.getPoint(t)), nr, 14, 9, (i, k) => tone(k, 0.95, 14));
  // Head: long and straight, carried forward.
  const f = dir(V(0, -0.52, -0.86)), u = dir(V(0, 0.86, -0.52)), at = (x, y, z) => POLL.clone().add(V(x, 0, 0)).addScaledVector(u, y).addScaledVector(f, z), ring = (z, w0, t0, b0, w = w0 * 1.32, t = t0 * 1.15, b = b0 * 1.25) => ({ w: W, pts: [[0, t], [w * 0.7, t * 0.9], [w, lerp(b, t, 0.55)], [w * 0.8, lerp(b, t, 0.15)], [0, b], [-w * 0.8, lerp(b, t, 0.15)], [-w, lerp(b, t, 0.55)], [-w * 0.7, t * 0.9]].map(([x, y]) => at(x, y, z)) });
  part('horse', 'head');
  hard.loft([ring(-0.05, 0.045, 0.045, -0.07), ring(0.03, 0.064, 0.058, -0.105), ring(0.1, 0.066, 0.056, -0.105), ring(0.19, 0.048, 0.042, -0.07), ring(0.29, 0.038, 0.03, -0.045), ring(0.36, 0.044, 0.03, -0.05), ring(0.4, 0.03, 0.012, -0.036)], (i, k) => (k === 0 || k === 7 ? LIGHT : MID));
  for (const k of SIDES) { hard.spike([at(k * 0.014, 0.05, -0.02), at(k * 0.066, 0.045, -0.0), at(k * 0.06, 0.03, -0.06)], at(k * 0.055, 0.155, -0.03), W, LIGHT); const e = (pts, c, x, s) => s.patch(pts.map(([y, z]) => at(k * x * 1.32, y * 1.15, z)), W, c, at(0, 0, 0.1)); e([[0.012, 0.045], [0.046, 0.06], [0.036, 0.115], [0.0, 0.15], [-0.008, 0.11]], DARK, 0.077, fur); e([[0.022, 0.062], [0.033, 0.075], [0.022, 0.115], [0.005, 0.135], [0.006, 0.105]], EYE, 0.081, hard); e([[-0.022, 0.36], [-0.004, 0.365], [-0.012, 0.385]], DARK, 0.045, fur); }
  // A plate of ice down its face, with a horn-like crest: Norse horse masks had them.
  hard.loft([[-0.02, 0.03, 0.062], [0.05, 0.038, 0.072], [0.16, 0.026, 0.056], [0.27, 0.008, 0.04]].map(([z, w, y]) => ({ w: W, pts: [at(-w * 1.2, y - 0.006, z), at(0, y + 0.02, z), at(w * 1.2, y - 0.006, z), at(0, y - 0.02, z)] })), (i, k) => (k % 2 ? ICE[1] : ICE[2]));
  // Legs, at full gallop on nothing.
  for (const [set, front] of [[FORE, true], [HIND, false]]) SIDES.forEach((k, side) => {
    const J = set[side].map(([x, y, z]) => V(x * k, y, z)), low = J[2].clone().lerp(J[3], 0.16), id = (front ? 'fore' : 'hind') + (k < 0 ? 'L' : 'R'), rows = front ? [[0.03, 0.05, 0.05], [0.055, 0.1, 0.08], [0.05, 0.062, 0.055], [0.036, 0.04, 0.04], [0.027, 0.03, 0.03]] : [[0.04, 0.07, 0.07], [0.075, 0.15, 0.13], [0.066, 0.095, 0.09], [0.034, 0.045, 0.045], [0.027, 0.03, 0.03]];
    part('horse', `${id}_upper`, `${id}_lower`, `${id}_shank`);
    pipe(hard, [J[0].clone().add(V(-k * 0.05, 0.07, 0.02)), J[0], J[1], J[2], low], table(rows.map((q) => q.map((v) => v * 1.32))), 9, 11, (i, q) => mix(tone(q * 2, 0.1), i > 7 ? DEEP : MID, i * 0.06), { leg: true, out: (q) => (q % 2 ? 0.95 : 1.04) });
    pipe(hard, [low.clone().lerp(J[2], 0.4), low, J[3]], () => [0.042, 0.047, 0.047], 8, 5, (i, q) => (q % 2 ? MID : LIGHT), { leg: true });
    const d = dir(J[4].clone().sub(J[3])), hoof = (t, r) => { const c = J[3].clone().addScaledVector(d, t), x = X, y = dir(d.clone().cross(x)); return { w: W, pts: Array.from({ length: 8 }, (_, q) => c.clone().addScaledVector(x, Math.sin(q / 8 * TAU) * r).addScaledVector(y, Math.cos(q / 8 * TAU) * r)) }; };
    part('horse', `${id}_hoof`);
    hard.loft([hoof(-0.03, 0.042), hoof(0.012, 0.052), hoof(0.045, 0.044)], () => LIGHT); hard.loft([hoof(0.035, 0.046), hoof(0.085, 0.066), hoof(0.115, 0.07)], (i, q) => (q % 2 ? ICE[1] : ICE[2]));
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, o = dir(X.clone().multiplyScalar(Math.sin(a)).addScaledVector(dir(d.clone().cross(X)), Math.cos(a))); shard(hard, J[3].clone().addScaledVector(d, -0.02).addScaledVector(o, 0.044), d.clone().addScaledVector(o, 0.35), 0.085 + (i % 2) * 0.02, 0.022, 0.01, MID, LIGHT, o.clone().cross(d)); } // short fur over the hoof
  });
  // Mane and tail stream straight back in the wind.
  part('horse', 'neck1', 'neck2'); const crest = curve([...NECK, POLL.clone().addScaledVector(u, 0.05)]); for (let i = 0; i < 17; i++) { const t = 0.12 + 0.72 * i / 16, p = crest.getPoint(t), d = crest.getTangent(t), o = dir(X.clone().cross(d).multiplyScalar(-1)); if (o.y < 0) o.negate(); const root = p.addScaledVector(o, lerp(0.11, 0.05, t)); shard(hard, root, o.clone().add(V((i % 3 - 1) * 0.2, 0, 0.75)), 0.15 + 0.08 * Math.sin(t * 3), 0.02, 0.013, ICE[0], ICE[3]); }
  part('horse', 'tail1', 'tail2');
  for (let i = 0; i < 11; i++) { const a = i * 2.4, o = V(Math.sin(a), Math.cos(a), 0); shard(hard, V(0, 1.0, 0.5).addScaledVector(o, 0.02), V(o.x * 0.35, o.y * 0.3 + 0.12, 1), 0.42 + rand() * 0.2, 0.024, 0.014, ICE[0], ICE[3]); }
}

// One broad feather.
const plume = (skin, flat, tip) => (o, d, len, wide, col) => { const first = skin.pos.length / 3, a = dir(d), x = dir(a.clone().cross(flat)), y = dir(x.clone().cross(a)), row = (t, r, lift) => ({ w: W, pts: [o.clone().addScaledVector(a, len * t).addScaledVector(x, -wide * r).addScaledVector(y, lift), o.clone().addScaledVector(a, len * t).addScaledVector(y, lift + 0.012 * r), o.clone().addScaledVector(a, len * t).addScaledVector(x, wide * r).addScaledVector(y, lift), o.clone().addScaledVector(a, len * t).addScaledVector(y, lift - 0.006 * r)] }); skin.loft([row(0, 0.6, 0), row(0.35, 1, 0.012), row(0.75, 0.95, 0.006), row(0.92, 0.6, -0.008), row(1, 0.05, -0.016)], (i, q) => mix(col, tip, i * 0.14 + (q % 2) * 0.1)); skin.roots?.push([first, skin.pos.length / 3, o.clone()]); };

// One wing.
function wing(k, [, LIGHT, MID, DEEP], { hard, flap, part }) {
  const n = 'wing' + (k < 0 ? 'L' : 'R'); part('horse', n + '1', n + '2', n + '3');
  // It grows from the front shoulder (Mike, 12-31: "The wing should be like at the front shoulders") and goes out before it goes up, so it passes under her spear and outside her knee.
  const turn = (v) => v.applyAxisAngle(V(0, 0, 1), k * flap), R = V(k * 0.15, 0.98, -0.36), on = (x, y, z) => turn(V(k * x, y, z)).add(R), E = on(0.36, 0.1, 0.0), H = on(0.84, 0.46, -0.08), T = on(1.2, 0.66, 0.1), c = curve([R, E, H, T]), root = c.getPoint(0.24), arm = [0.2, 0.4, 0.62, 0.85, 1].map((t) => c.getPoint(t));
  pipe(hard, [R.clone().add(V(-k * 0.06, -0.03, 0.02)), R, c.getPoint(0.12), root], table([[0.05, 0.1, 0.1], [0.05, 0.1, 0.1], [0.05, 0.08, 0.08], [0.05, 0.06, 0.06]]), 8, 6, (i, q) => (q % 2 ? MID : LIGHT), { leg: true });
  pipe(hard, arm, table([[0.062, 0.06, 0.06], [0.055, 0.055, 0.055], [0.044, 0.044, 0.044], [0.03, 0.03, 0.03], [0.008, 0.008, 0.008]]), 8, 9, (i, q) => (q % 2 ? MID : LIGHT), { leg: true });
  const flat = turn(dir(V(k * -0.35, 1, 0.1)));
  for (let j = 0; j < 2; j++) for (let i = 0; i < 13; i++) { const t = 0.2 + 0.68 * (i + j * 0.5) / 12, d = V(k * lerp(0.25, 0.9, t), 0, 1).applyAxisAngle(V(0, 0, 1), k * flap); plume(hard, flat, LIGHT)(c.getPoint(Math.min(0.95, t)).addScaledVector(flat, lerp(0.058, 0.03, t)).add(V(0, 0, j * 0.035 - 0.045)), d, lerp(0.15, 0.2, t), 0.046, (i + j) % 2 ? MID : DEEP); } // small blades over the arm, so it isn't a bare pipe
  const M = 12, blade = plume(hard, flat, ICE[3]); for (let i = 0; i < M; i++) { const t = 0.29 + 0.71 * i / (M - 1), o = c.getPoint(t), fan = clamp01((t - 0.5) / 0.5), d = V(k * lerp(0.12, 1.0, fan ** 1.4), lerp(-0.12, 0.42, fan), lerp(1, 0.18, fan ** 1.6)).applyAxisAngle(V(0, 0, 1), k * flap), len = lerp(0.42, 0.78, Math.sin(clamp01(fan * 1.05) * Math.PI * 0.62)); blade(o, d, len * (i % 2 ? 1.06 : 0.92), 0.066, i % 2 ? MID : mix(MID, LIGHT, 0.35)); blade(o.clone().addScaledVector(flat, 0.025), d, len * 0.5, 0.062, mix(DEEP, MID, 0.4 + (i % 2) * 0.4)); blade(o.clone().addScaledVector(flat, 0.045), d, len * 0.24, 0.056, DEEP); }
}

// Her frame, and her joints in it: in the saddle, or running with the left foot landing and the right one pushing off.
const H = 0.84, S = (v) => v * H;
export function body(afoot) {
  const seat = afoot ? V(0, 0.645, 0) : V(0, 1.12, 0.14), q = new THREE.Quaternion().setFromAxisAngle(X, afoot ? -0.5 : -0.78), P = (x, y, z) => V(x, y, z).multiplyScalar(H).applyQuaternion(q).add(seat), R = (x, y, z) => V(x, y, z).multiplyScalar(H).add(seat), grip = R(0.33, 0.16, -0.42);
  const legs = SIDES.map((k) => (!afoot ? [[0.1, 0, -0.02], [0.3, -0.16, -0.32], [0.3, -0.48, 0.1], [0.32, -0.55, -0.07]] : k < 0 ? [[0.1, 0, -0.02], [0.12, -0.24, -0.33], [0.12, -0.68, -0.3], [0.13, -0.74, -0.5]] : [[0.1, 0, 0], [0.12, -0.38, 0.14], [0.12, -0.52, 0.55], [0.12, -0.7, 0.56]]).map(([x, y, z]) => R(k * x, y, z)));
  const arms = [[P(-0.19, 0.43, 0), ...(afoot ? [R(-0.4, 0.16, 0.06), R(-0.42, -0.02, -0.18)] : [R(-0.31, 0.14, -0.4), R(-0.1, 0.17, -0.68)])], [P(0.19, 0.43, 0), R(0.37, 0.2, -0.04), grip.clone().add(V(0, 0, S(0.08)))]];
  const B = { her_hips: [null, P(0, 0, 0), P(0, 0.12, 0)], her_chest: ['her_hips', P(0, 0.17, 0), P(0, 0.46, 0)], her_neck: ['her_chest', P(0, 0.48, 0), P(0, 0.55, 0)], her_head: ['her_neck', P(0, 0.55, -0.01), P(0, 0.75, -0.02)], her_cape1: ['her_chest', P(0, 0.35, 0.11), P(0, 0.35, 0.11).add(V(0, 0, S(0.5)))], her_cape2: ['her_cape1', P(0, 0.35, 0.11).add(V(0, 0, S(0.5))), P(0, 0.35, 0.11).add(V(0, 0, S(1.2)))] };
  SIDES.forEach((k, i) => { const n = k < 0 ? 'L' : 'R', [hip, knee, foot, toe] = legs[i], [sh, el, wr] = arms[i]; B[`her_thigh${n}`] = ['her_hips', hip, knee]; B[`her_shin${n}`] = [`her_thigh${n}`, knee, foot]; B[`her_foot${n}`] = [`her_shin${n}`, foot, toe]; B[`her_arm${n}`] = ['her_chest', sh, el]; B[`her_forearm${n}`] = [`her_arm${n}`, el, wr]; B[`her_hand${n}`] = [`her_forearm${n}`, wr, wr.clone().add(V(0, 0, -0.1))]; });
  return { P, R, grip, legs, arms, bones: B };
}
function rider([PALE, LIGHT, MID, DEEP], { fur, hard, rand, foot: afoot, her: { P, R, grip, legs, arms }, part }) {
  part('her', 'her_hips', 'her_chest');
  const ring = (y, w, f, b, n = 14) => ({ w: W, pts: Array.from({ length: n }, (_, i) => { const a = i / n * TAU, c = Math.cos(a); return P(Math.sin(a) * w, y, -c * (c > 0 ? f : b)); }) });
  // Mail to the hips, cut like scales, with a belt.
  hard.loft([ring(-0.05, 0.19, 0.15, 0.16), ring(0.06, 0.165, 0.125, 0.13), ring(0.17, 0.13, 0.1, 0.1), ring(0.3, 0.155, 0.135, 0.11), ring(0.4, 0.17, 0.12, 0.115), ring(0.47, 0.15, 0.085, 0.095), ring(0.51, 0.075, 0.06, 0.065)], (i, k) => mix((i + k) % 2 ? MID : DEEP, LIGHT, i > 2 && k % 7 < 2 ? 0.35 : 0.08));
  hard.loft([ring(0.12, 0.158, 0.124, 0.125), ring(0.13, 0.166, 0.132, 0.132), ring(0.185, 0.152, 0.12, 0.12), ring(0.195, 0.14, 0.108, 0.108)], (i, k) => (k % 2 ? ICE[0] : ICE[2]), { capStart: false, capEnd: false });
  part('her', 'her_chest', 'her_neck');
  pipe(hard, [P(0, 0.46, 0), P(0, 0.52, 0), P(0, 0.59, -0.01)], () => [S(0.074), S(0.074), S(0.068)], 9, 4, (i, k) => (k % 2 ? SKIN : SHADE));
  part('her', 'her_chest'); for (let i = 0; i < 11; i++) { const a = i / 11 * TAU, o = V(Math.sin(a), 0, -Math.cos(a)); shard(hard, P(o.x * 0.075, 0.475, o.z * 0.065), P(o.x * 0.35, 1, o.z * 0.3).sub(P(0, 0, 0)), S(0.075 + (i % 2) * 0.025), S(0.03), S(0.012), MID, LIGHT, o.clone().cross(UP)); } // broken ice at her collar
  // Her skirt lies over the horse's back in long folds, blown back.
  part('her', 'her_hips'); for (const k of SIDES) for (let i = 0; i < 9; i++) { const a = 0.35 + i * 0.29, o = V(k * Math.sin(a), 0, -Math.cos(a)); strand(fur, R(o.x * 0.15, 0.02, o.z * 0.14), afoot ? V(k * 0.32 * Math.sin(a), -1, 0.25 - Math.cos(a) * 0.25) : V(k * (0.75 + 0.25 * Math.sin(a)), -0.35, 0.5 - Math.cos(a) * 0.5), afoot ? V(k * 0.1, -0.6, 0.8) : V(k * 0.12, -0.75, 0.75), S((afoot ? 0.46 : 0.62) + 0.1 * (i % 2)), S(0.075), S(0.028), afoot ? o : V(k, 0.7, 0), () => mix(MID, i % 2 ? LIGHT : DEEP, 0.35 + rand() * 0.2)); }
  for (const k of SIDES) { // legs down the horse's sides, or at a run: the left one lands, the right one pushes off
    const side = k < 0 ? 'L' : 'R', [hip, knee, foot, toe] = legs[k < 0 ? 0 : 1]; part('her', `her_thigh${side}`, `her_shin${side}`);
    pipe(hard, [hip, knee, foot], table([[S(0.08), S(0.09), S(0.09)], [S(0.062), S(0.066), S(0.066)], [S(0.04), S(0.044), S(0.044)]]), 8, 8, (i, c) => (i > 3 ? (c % 2 ? DEEP : MID) : c % 2 ? MID : LIGHT), { leg: true }); part('her', `her_foot${side}`); pipe(hard, [foot, foot.clone().lerp(toe, 0.4), toe], table([[S(0.045), S(0.05), S(0.05)], [S(0.045), S(0.04), S(0.04)], [S(0.02), S(0.018), S(0.018)]]), 7, 4, () => DEEP); part('her', `her_shin${side}`); shard(hard, knee.clone().add(V(0, 0.01, -0.02)), V(k * 0.1, 0.4, -1), S(0.17), S(0.04), S(0.025), ICE[1], ICE[3]);
  }
  // The spear: twice as long as she is tall, with the two short wings under the blade that Viking spears had.
  part('herSpear', 'her_handR'); const aim = dir(V(0.035, -0.035, -1)), on = (t) => grip.clone().addScaledVector(aim, S(t)), side = dir(aim.clone().cross(UP)), over = dir(side.clone().cross(aim));
  pipe(hard, [on(-1.35), on(0), on(1.75)], () => [S(0.021), S(0.021), S(0.021)], 6, 10, (i, k) => (k % 2 ? ICE[0] : ICE[1])); shard(hard, on(-1.3), aim.clone().negate(), S(0.2), S(0.03), S(0.03), ICE[1], ICE[3]);
  const blade = (t, w, h) => ({ w: W, pts: [on(t).addScaledVector(over, S(w)), on(t).addScaledVector(side, S(h)), on(t).addScaledVector(over, -S(w)), on(t).addScaledVector(side, -S(h))] }); hard.loft([blade(1.7, 0.026, 0.026), blade(1.84, 0.058, 0.026), blade(2.1, 0.046, 0.022), blade(2.62, 0.002, 0.002)], (i, k) => (k % 2 ? ICE[3] : ICE[2])); for (const k of SIDES) shard(hard, on(1.66), over.clone().multiplyScalar(k).addScaledVector(aim, 0.3), S(0.17), S(0.028), S(0.016), ICE[1], ICE[3], side);
  for (let i = 0; i < 6; i++) strand(fur, on(1.58), V(Math.sin(i) * 0.3, Math.cos(i) * 0.3, 1), V(0, 0.05 * (i % 3) - 0.08, 1), S(0.42), S(0.026), S(0.006), V(0, 1, 0.1), () => mix(PALE, LIGHT, rand())); // streamers tied under it
  // Arms: the right one couches the spear and its forearm is bare. The left holds the mane.
  const arm = (k, sh, el, wr, bare) => { const n = k < 0 ? 'L' : 'R', off = bare ? 'herSpear' : 'her'; part('her', `her_arm${n}`, `her_forearm${n}`); pipe(hard, [sh.clone().add(V(-k * S(0.05), 0, 0)), sh, el], table([[S(0.06), S(0.065), S(0.065)], [S(0.066), S(0.07), S(0.07)], [S(0.046), S(0.048), S(0.048)]]), 8, 6, (i, c) => (c % 2 ? MID : DEEP), { leg: true }); part(off, `her_forearm${n}`); pipe(hard, [el, el.clone().lerp(wr, 0.5), wr], table([[S(0.045), S(0.047), S(0.047)], [S(0.044), S(0.045), S(0.045)], [S(0.032), S(0.034), S(0.034)]]), 8, 5, bare ? (i, c) => (c % 2 ? SKIN : SHADE) : (i, c) => (c % 2 ? LIGHT : MID), { leg: true }); part(off, `her_hand${n}`); const h = dir(wr.clone().sub(el)); fur.loft([[-0.01, 0.034], [0.04, 0.045], [0.09, 0.04], [0.12, 0.02]].map(([t, r]) => ({ w: W, pts: Array.from({ length: 6 }, (_, i) => { const x = dir(h.clone().cross(UP)), y = dir(x.clone().cross(h)); return wr.clone().addScaledVector(h, S(t)).addScaledVector(x, Math.sin(i / 6 * TAU) * S(r)).addScaledVector(y, Math.cos(i / 6 * TAU) * S(r)); }) })), () => SKIN);
    part('her', `her_arm${n}`); fur.loft([0.13, 0.115, -0.02].map((r, i) => ({ w: W, pts: Array.from({ length: 6 }, (_, c) => { const a = c / 6 * TAU; return sh.clone().add(V(Math.sin(a) * S(Math.max(0.01, r * 0.8)), S([0.0, 0.05, 0.085][i]), Math.cos(a) * S(Math.max(0.01, r * 0.8)))); }) })), (i, c) => (c % 2 ? LIGHT : MID)); for (let i = 0; i < 3; i++) shard(hard, sh.clone().add(V(k * S(0.03), S(0.05), (i - 1) * S(0.05))), V(k * 0.8, 0.8, 0.5 + i * 0.2), S(0.2 - i * 0.03), S(0.03), S(0.018), ICE[1], ICE[3]); };
  arm(1, ...arms[1], true); arm(-1, ...arms[0], false);
  // Head: a spectacle helmet, like the ones in the old graves: with a crest over the top.
  part('herHead', 'her_head'); const crown = P(0, 0.565, -0.02), tilt = new THREE.Quaternion().setFromAxisAngle(X, -0.2), h = (x, y, z) => V(x, y + 0.075, z - 0.03).multiplyScalar(H).applyQuaternion(tilt).add(crown), hr = (y, w, f, b, z = 0) => ({ w: W, pts: Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU, c = Math.cos(a); return h(Math.sin(a) * w, y, z - c * (c > 0 ? f : b)); }) });
  fur.loft([hr(-0.1, 0.03, 0.05, 0.02, -0.03), hr(-0.07, 0.055, 0.09, 0.05), hr(-0.01, 0.075, 0.105, 0.08), hr(0.05, 0.08, 0.1, 0.09)], (i, k) => (k < 3 || k > 9 ? SKIN : C(0xa3c3dd)));
  hard.loft([hr(0.015, 0.093, 0.108, 0.108), hr(0.03, 0.1, 0.116, 0.114), hr(0.08, 0.1, 0.114, 0.115), hr(0.12, 0.08, 0.09, 0.094), hr(0.145, 0.035, 0.045, 0.045)], (i, k) => (i === 0 ? ICE[2] : mix(DEEP, MID, k % 2 ? 0.55 : 0.15)));
  hard.loft([[-0.125, 0.045], [-0.09, 0.1], [0, 0.148], [0.09, 0.112], [0.13, 0.03]].map(([z, y]) => ({ w: W, pts: [h(-0.012, y - 0.01, z), h(0, y + 0.034, z), h(0.012, y - 0.01, z), h(0, y - 0.03, z)] })), (i, k) => (k % 2 ? ICE[2] : ICE[3]));
  fur.patch([h(-0.026, -0.064, -0.1), h(0, -0.06, -0.106), h(0.026, -0.064, -0.1), h(0, -0.068, -0.104)], W, C(0x35598c), h(0, -0.06, 0)); // a small, set mouth
  // The mask is the warrior giants' own (Mike, 12-31: "more like the warrior helmet eyes"), in her size and in dark ice: round holes full of light, a point over the nose, and a heavy brow. No black and no cracks, because hers doesn't break.
  { const g = (x, y, z) => h(x * 0.096, (y - 0.93) * 0.094 + 0.012, z * 0.104), { hole, edge, z } = GUARD, n = hole.length, mid = ([x, y], [u, v], t) => [lerp(x, u, t), lerp(y, v, t)], RIM = mix(MID, LIGHT, 0.55);
    for (const k of SIDES) { const at = ([x, y], out = 0) => g(k * x, y, z(x) - out), inside = g(k * 0.45, 0.95, 0), away = g(k * 0.48, 0.93, -2.6);
      hard.patch(hole.map(([x, y]) => at([0.48 + (x - 0.48) * 1.1, 0.93 + (y - 0.93) * 1.1], -0.085)), W, EYE, inside);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, H0 = hole[i], H1 = hole[j], B0 = mid(H0, edge[i], 0.18), B1 = mid(H1, edge[j], 0.18); hard.patch([at(H0, -0.1), at(H1, -0.1), at(B1, 0.03), at(B0, 0.03)], W, RIM, away.clone().multiplyScalar(-1).add(inside.clone().multiplyScalar(2))); hard.patch([at(B0, 0.03), at(B1, 0.03), at(edge[j], 0.0), at(edge[i], 0.0)], W, i % 2 ? DEEP : mix(DEEP, MID, 0.35), inside); if (i < n - 1) hard.patch([at(edge[i], 0), at(edge[j], 0), at(edge[j], -0.24), at(edge[i], -0.24)], W, RIM, inside); }
      const under = [[0, 0.86], [0.2, 1.1], [0.5, 1.2], [0.82, 1.2], [1.0, 1.1]], over = [[0, 1.42], [0.2, 1.4], [0.5, 1.42], [0.85, 1.43], [1.04, 1.4]]; for (let i = 0; i < 4; i++) { const [u, v, o, t] = [under[i], under[i + 1], over[i], over[i + 1]]; hard.patch([at(u, 0.1), at(v, 0.1), at(t, 0.05), at(o, 0.05)], W, mix(MID, DEEP, i % 2 ? 0.3 : 0.55), inside); hard.patch([at(u, 0.1), at(v, 0.1), at(v, -0.06), at(u, -0.06)], W, RIM, g(k * 0.5, 1.6, -0.9)); hard.patch([at(o, 0.05), at(t, 0.05), at(t, -0.14), at(o, -0.14)], W, RIM, g(k * 0.5, 1.0, -0.9)); } } }
  // Hair: two long braids and loose white strands, straight back.
  for (const k of SIDES) for (let i = 0; i < 5; i++) strand(fur, h(k * (0.05 + 0.012 * i), -0.0 - 0.012 * i, 0.07), V(k * 0.7, 0.25, 1), V(k * (0.25 + 0.05 * i), 0.05 + 0.05 * (i % 3), 1), S(0.42 + 0.08 * (i % 3)), S(0.038), S(0.018), V(k, 0.5, 0), () => mix(C(0xf2f7ff, 1.08), C(0xd3deee), rand()), 0.02, 6);
  for (const k of SIDES) for (let i = 0; i < 4; i++) strand(fur, h(k * 0.082, 0.015 - i * 0.015, -0.02 + i * 0.025), V(k * 0.5, -0.7, 0.35), V(k * 0.35, 0.05, 1), S(0.26 + i * 0.05), S(0.028), S(0.014), V(k, 0, 0), () => mix(C(0xf2f7ff, 1.05), C(0xc3d3e8), rand()));
  // What she wears on her back.
  part('her', 'her_cape1', 'her_cape2'); const back = (x, y) => P(x, y, 0.11);
  { const wide = 0.24, long = afoot ? 1.05 : 1.5, rows = 9, n = 17, rings = Array.from({ length: rows }, (_, r) => { const t = r / (rows - 1), pts = []; for (const under of [0, 1]) for (let i = 0; i < n; i++) { const m = under ? n - 1 - i : i, s = (m / (n - 1) - 0.5) * 2, fold = (m % 2 ? 1 : -1) * 0.03 * (0.4 + t), tear = r === rows - 1 ? (m % 3) * 0.16 : 0; pts.push(back(s * wide * (1 + t * 0.9), 0.35 - 0.02 * s * s).add(V(0, S(0.05 + 0.13 * Math.sin(t * 5.5) * t - 0.12 * t + fold - under * 0.015), S(t * long + tear)))); } return { w: W, pts }; }); fur.loft(rings, (r, k) => mix(k % 2 ? DEEP : MID, r > 5 ? LIGHT : MID, 0.2 + r * 0.05)); }
  part('herHead', 'her_head'); fur.loft([hr(-0.025, 0.118, 0.03, 0.132, 0.025), hr(0.02, 0.13, 0.05, 0.14, 0.02), hr(0.09, 0.122, 0.07, 0.14, 0.015), hr(0.155, 0.085, 0.05, 0.12, 0.02), hr(0.185, 0.02, 0.015, 0.06, 0.05)], (i, k) => (k % 2 ? DEEP : MID), { capStart: false }); // her hood
}
