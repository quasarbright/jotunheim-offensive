// An ordinary giant: a heap of big ice cubes stuck together, with the cold light showing in the gaps. Same joints and weak spots as the giants before it.
import { THREE, V, dir, lerp } from '../math.js';
import { Skin } from './body.js';

const C = (h) => new THREE.Color(h), TONES = [0x3f8fc4, 0x4b9dce, 0x3582b8, 0x5aaad6].map(C), SNOW = C(0xeef5fb), DARK = C(0x080808), GAP = C(0x1b4f80), TOOTH = C(0xc3dbe6), RIM = C(0xa9def5); // where the edges are knocked off they catch the light
// A cube with its edges knocked off. size: half its width, height and depth. up: which way its height goes. turn: how far it's turned on that, in degrees.
export function cube(skin, at, [w, h, d], weight, color, { up = V(0, 1, 0), turn = 0, edge = 0.12, rough = 0.2, face = V(0, 0, -1) } = {}) {
  const u = dir(up), f = dir(face.clone().addScaledVector(u, -face.dot(u))).applyAxisAngle(u, turn * Math.PI / 180), s = u.clone().cross(f), e = Math.min(edge, w * 0.45, h * 0.45, d * 0.45);
  // Every corner is a little off, so no two sides are quite square: split ice, not boxes.
  let n = Math.abs(at.x * 7.13 + at.y * 3.71 + at.z * 5.9 + w * 11.7 + 1.3); const off = () => { n = (n * 9.731 + 0.377) % 1; return (n - 0.5) * 2 * rough; }, lean = [0, 1].map(() => [0, 1, 2, 3].map(() => [off() * w, off() * h * 0.6, off() * d])), corner = [3, 2, 2, 1, 1, 0, 0, 3];
  const ring = (y, k) => { const a = w - k, b = d - k; return { w: weight, pts: [[a - e, b], [-a + e, b], [-a, b - e], [-a, -b + e], [-a + e, -b], [a - e, -b], [a, -b + e], [a, b - e]].map(([x, z], i) => { const [p, q, r] = lean[y > 0 ? 1 : 0][corner[i]]; return at.clone().addScaledVector(s, x + p).addScaledVector(f, z + r).addScaledVector(u, y + q); }) }; };
  skin.loft([ring(-h, e * 0.8), ring(-h + e, 0), ring(h - e, 0), ring(h, e * 0.8)], (i, k) => (color === DARK || color.b > 2 || color === SNOW || (i === 1 && k % 2 === 0) ? color : color.clone().lerp(RIM, i === 0 ? 0.08 : i === 1 ? 0.24 : 0.4)));
}

// A splinter of ice, broken off crooked at the end. len: how long, r: how thick at the root.
function shard(skin, at, up, len, r, weight, color, turn = 0) {
  const u = dir(up), s = dir(u.clone().cross(V(0.2, 0.1, 1))), f = s.clone().cross(u), ring = (t, k, off) => ({ w: weight, pts: [0, 1, 2, 3, 4].map((i) => { const a = turn + i * 1.257 + (i % 2) * 0.25; return at.clone().addScaledVector(s, Math.cos(a) * r * k + off * r).addScaledVector(f, Math.sin(a) * r * k * 0.8).addScaledVector(u, t * len + (t > 0.9 ? Math.cos(a * 1.5) * r * 0.45 : 0)); }) });
  skin.loft([ring(-0.15, 0.9, 0), ring(0.35, 1, 0.05), ring(1, 0.28, 0.35)], (i, k) => color.clone().lerp(RIM, k === 1 ? 0.4 : 0));
}
// The three of them, broader than before: a heap of ice weighs something.
const BUILD = { Spire: { chest: [1.95, 1.4], belly: [1.4, 1.15], hips: [1.4, 1.1], arm: 0.66, fist: 0.8, leg: 0.8 }, Berg: { chest: [2.35, 1.75], belly: [1.95, 1.55], hips: [1.65, 1.25], arm: 0.78, fist: 0.96, leg: 0.92 }, Tusk: { chest: [2.6, 1.55], belly: [1.45, 1.15], hips: [1.4, 1.1], arm: 0.74, fist: 1.16, leg: 0.86 } };
export function cubeBody({ skin, j, look: plain, rand, spot, spotColor, inHead }) {
  const look = { ...plain, ...BUILD[plain.name] };
  const P = (x, y, z) => j.pelvis.clone().add(V(x, y, z)), at = (a, b, t) => a.clone().lerp(b, t), hips = { pelvis: 1 }, chest = { chest: 1 }, mid = { pelvis: 0.5, chest: 0.5 }, tone = () => TONES[Math.floor(rand() * 4)], sway = (n) => (rand() - 0.5) * 2 * n;
  const [cw, cd] = look.chest, [bw, bd] = look.belly, [hw, hd] = look.hips, put = (p, size, w, o = {}) => cube(skin, p, size, w, o.color || tone(), o), cap = (p, w, d, wt, turn) => cube(skin, p, [w, 0.11, d], wt, SNOW, { turn, edge: 0.1 }); // snow lying on top
  // The trunk: hips, belly, chest, none of them quite square to the next, with light between.
  put(P(0, 0.42, 0), [hw * 0.7, 0.22, hd * 0.7], hips, { color: GAP }); put(P(0, 1.78, 0), [bw * 0.66, 0.22, bd * 0.66], mid, { color: GAP });
  put(P(0, -0.3, 0), [hw * 1.02, 0.66, hd * 1.02], hips, { turn: 5, edge: 0.13 }); put(P(0.06, 1.1, -0.05), [bw * 0.98, 0.6, bd * 0.98], mid, { turn: -11, up: V(0.06, 1, 0.05), edge: 0.13 }); put(P(0, 2.8, 0.06), [cw * 1.0, 1.08, cd * 1.02], chest, { turn: 4, up: V(-0.05, 1, -0.06), edge: 0.13 });
  put(P(-cw * 0.3, 2.86, -cd * 0.62), [cw * 0.72, 0.78, cd * 0.62], chest, { turn: -13, up: V(0.1, 1, 0.1), edge: 0.13 }); put(P(cw * 0.42, 2.15, -cd * 0.5), [cw * 0.6, 0.66, cd * 0.64], chest, { turn: 16, up: V(-0.12, 1, 0), edge: 0.13 }); put(P(cw * 0.26, 3.35, cd * 0.8), [cw * 0.7, 0.72, cd * 0.55], chest, { turn: 14, up: V(-0.1, 1, 0.12), edge: 0.13 }); put(P(-cw * 0.45, 2.3, cd * 0.55), [cw * 0.55, 0.6, cd * 0.55], chest, { turn: -18, edge: 0.13 }); put(P(bw * 0.4, 0.75, -bd * 0.55), [bw * 0.55, 0.55, bd * 0.55], hips, { turn: 20, up: V(0.1, 1, 0) }); // smaller ones frozen onto it
  const neckW = { chest: 0.4, neck: 0.6 }, n = 8, round = (y, r, w) => ({ w, pts: Array.from({ length: n }, (_, i) => { const q = (i + 0.5) / n * 6.283; return P(Math.cos(q) * look.neck * r, y, 0.1 + Math.sin(q) * look.neck * r); }) });
  skin.loft([round(3.95, 1.16, chest), round(4.3, 1.14, neckW), round(4.7, 1.12, neckW), round(5.08, 1.14, { neck: 1 })], (i, k) => spotColor('neckSpot', [0.8, 1, 0.8][i] * (k % 2 ? 0.94 : 1)));
  // The head: one big cube, a heavy brow, and something on top.
  const N = j.neck, [fw, fd] = look.head, h = (x, y, z) => N.clone().add(V(x, y, z)), W = { head: 1 }, from = skin.pos.length;
  put(h(0, 0.98, 0.05), [fw * 1.04, 0.62, fd * 0.98], W, { edge: 0.14, rough: 0.02 }); put(h(0, 0.3, 0.12), [fw * 0.86, 0.36, fd * 0.8], W, { color: GAP }); put(h(-0.04, 1.27, -fd * 0.78), [fw * 1.06, 0.15, fd * 0.44], W, { turn: 3, up: V(0.04, 1, 0.3), edge: 0.08, rough: 0.05 });
  // Broken ice for a crown, never the same twice: tall splinters, a low jagged ridge, or two snapped horns.
  const top = (x, y, z, ux, uy, uz, len, r, t) => shard(skin, h(x * fw, y, z * fd), V(ux, uy, uz), len, r, W, TONES[t % 4], x * 3 + t);
  const row = (list) => list.forEach(([x, z, len, r], i) => top(x, 1.38 - Math.abs(x) * 0.12, z, x * 0.75, 1, 0.35 + z * 0.3, len, r, i));
  if (look.name === 'Spire') row([[-0.75, 0.2, 0.55, 0.26], [-0.4, 0.0, 0.95, 0.3], [0.02, 0.15, 1.45, 0.36], [0.42, 0.0, 0.8, 0.3], [0.78, 0.25, 0.6, 0.26], [0.1, 0.65, 1.0, 0.36]]);
  if (look.name === 'Berg') row([[-0.85, 0.1, 0.7, 0.36], [-0.42, -0.05, 0.5, 0.36], [0.02, 0.1, 0.8, 0.42], [0.45, 0.0, 0.42, 0.38], [0.85, 0.15, 0.75, 0.34], [0.0, 0.6, 0.6, 0.5]]);
  if (look.name === 'Tusk') { for (const [k, len] of [[-1, 1.55], [1, 0.95]]) top(k * 0.95, 1.25, -0.05, k * 1.1, 1, -0.25, len, 0.38, 1); row([[-0.4, 0.1, 0.45, 0.32], [0.05, 0.1, 0.6, 0.36], [0.48, 0.15, 0.4, 0.32]]); }
  for (let i = from; i < skin.pos.length; i += 3) inHead(V().fromArray(skin.pos, i).sub(N)).add(N).toArray(skin.pos, i);

  for (const s of ['L', 'R']) {
    const k = s === 'L' ? -1 : 1, U = 'upperArm' + s, F = 'foreArm' + s, H = 'hand' + s, T = 'thigh' + s, S = 'shin' + s, X = 'foot' + s, J = (q) => j[q + s], sh = J('shoulder'), el = J('elbow'), wr = J('wrist'), o = look.arm, r = look.fist;
    const bone = (a, b, t0, t1, w, d, wt, opt = {}) => put(at(a, b, (t0 + t1) / 2), [w, a.distanceTo(b) * (t1 - t0) / 2, d], wt, { up: b.clone().sub(a), ...opt });
    put(at(sh, el, 0.04).add(V(0, 0.12, 0)), [o * 1.6, o * (k > 0 ? 1.75 : 1.4), o * 1.6], { chest: 0.6, [U]: 0.4 }, { turn: k * 14 + sway(6), edge: 0.13 }); cap(at(sh, el, 0.04).add(V(0, 0.2 + o * (k > 0 ? 1.75 : 1.4), 0)), o * 1.36, o * 1.36, { chest: 0.6, [U]: 0.4 }, k * 14);
    bone(sh, el, 0.8, 1.0, o * 0.66, o * 0.66, { [U]: 0.6, [F]: 0.4 }, { color: GAP }); bone(sh, el, 0.36, 0.92, o * 1.0, o * 1.02, { [U]: 1 }, { turn: sway(12) }); bone(el, wr, 0.0, 0.74, Math.max(o, r) * 1.16, Math.max(o, r) * 1.16, { [F]: 1 }, { turn: sway(10), edge: 0.13 });
    bone(el, wr, 0.7, 1.0, r * 0.74, r * 0.74, { [F]: 0.8, [H]: 0.2 });
    // The hand: a cube for the palm and two for each finger, all of it glowing.
    const d = dir(j['fingers' + s].clone().sub(wr)), out = dir(d.clone().cross(V(0, 0, -1))); if (out.x * k < 0) out.negate(); const g = Math.max(1, r * 1.25), q = (a, b, c) => wr.clone().addScaledVector(d, a).addScaledVector(out, b).add(V(0, 0, -c));
    cube(skin, q(0.42 * g, 0, 0), [0.29 * g, 0.5 * g, 0.52 * g], { [H]: 1 }, spotColor(H, 0.8), { up: d, face: out.clone().cross(d).cross(d).negate(), edge: 0.1 });
    const digit = (i, a, b, c, w) => { const A = `digit${s}${i}a`, B = `digit${s}${i}b`; Object.assign(j, { [A]: a, [A + 'End']: b, [B]: b, [B + 'End']: c }); for (const [x, y, m, v, z] of [[a, b, A, 0.9, 1], [b, c, B, 1, 0.92]]) cube(skin, at(x, y, 0.45), [w * z, x.distanceTo(y) * 0.52, w * z], { [m]: 1 }, spotColor(H, v), { up: y.clone().sub(x), edge: 0.05 }); };
    for (let i = 0; i < 3; i++) { const c = (0.35 - i * 0.35) * g, l = (i === 1 ? 0.56 : 0.5) * g; digit(i, q(0.8 * g, 0, c), q(0.8 * g + l, 0, c * 1.1), q(0.8 * g + l * 1.95, 0, c * 1.12), 0.165 * g); }
    digit(3, q(0.2 * g, -0.03, 0.34 * g), q(0.52 * g, -0.1, 0.72 * g), q(0.95 * g, -0.12, 0.92 * g), 0.175 * g); j['palm' + s] = { d, out, g };
    const hip = J('hip'), kn = J('knee'), an = J('ankle'), l = look.leg;
    bone(hip, kn, 0.86, 1.0, l * 0.62, l * 0.62, { [T]: 0.5, [S]: 0.5 }, { color: GAP }); bone(hip, kn, 0.05, 0.94, l * (k > 0 ? 0.98 : 1.1), l * 1.1, { pelvis: 0.1, [T]: 0.9 }, { turn: k * 8 + sway(6) }); put(at(hip, kn, k > 0 ? 0.35 : 0.6).add(V(k * l * 0.5, 0, -l * 0.55)), [l * 0.62, l * 0.7, l * 0.6], { [T]: 1 }, { turn: k * 22, up: V(k * 0.12, 1, 0.1) }); if (k > 0) { bone(kn, an, 0.0, 0.62, l * 1.12, l * 1.1, { [S]: 1 }, { turn: 9 }); bone(kn, an, 0.52, 0.94, l * 0.9, l * 0.96, { [S]: 1 }, { turn: -13 }); } else { bone(kn, an, 0.02, 0.36, l * 0.9, l * 0.92, { [S]: 1 }, { turn: -15 }); bone(kn, an, 0.28, 0.93, l * 1.12, l * 1.1, { [S]: 1 }, { turn: 6 }); }
    spot('calf' + s, at(kn, an, 0.5).add(V(0, 0, l * 1.12)), V(0, 0, 1), V(0, 1, 0), l * 0.5, 0.8, { [S]: 1 });
    const f = (x, y, z) => an.clone().add(V(x * k, y, z)), wf = { [X]: 1 }; put(f(0.05, -0.18, -0.1), [l * 0.92, 0.35, l * 1.1], wf, { edge: 0.1 }); for (let i = 0; i < 3; i++) put(f((i - 1) * l * 0.6 + 0.05, -0.3, -0.98 - l * 0.32), [l * 0.26, 0.23, 0.3], wf, { edge: 0.07 });
  }
}
// The lower jaw is a cube too, with square teeth. Built round the neck joint like the others.
export function cubeJaw(look, rand) {
  const [fw, fd] = look.head, low = new Skin(['a']), up = new Skin(['a']), hole = new Skin(['a']), w = { a: 1 };
  cube(low, V(0, 0.1, -fd * 0.22), [fw * 0.96, 0.2, fd * 0.98], w, TONES[1], { edge: 0.1, rough: 0.05 }); for (const k of [-1, 1]) cube(low, V(k * fw * 0.84, 0.42, fd * 0.3), [fw * 0.13, 0.34, fd * 0.42], w, TONES[2], { edge: 0.05, rough: 0.05 }); // it hangs from the head by a block at each side
  const tooth = (s, x, y, len, z, way) => shard(s, V(x * fw, y, -fd * z), V((rand() - 0.5) * 0.2, way, 0), len * 0.78, 0.085, w, TOOTH, x * 5); // long, uneven splinters
  for (const [x, l] of [[-0.8, 0.5], [-0.48, 0.3], [-0.16, 0.36], [0.18, 0.28], [0.5, 0.38], [0.8, 0.46]]) tooth(low, x, 0.24, l, 1.0, 1); for (const [x, l] of [[-0.86, 0.34], [-0.6, 0.5], [-0.3, 0.34], [0.02, 0.42], [0.32, 0.36], [0.62, 0.54], [0.88, 0.34]]) tooth(up, x, 0.52, l, 0.9, -1);
  cube(up, V(0, 0.34, -fd * 0.2), [fw * 0.9, 0.22, fd * 0.66], w, DARK); cube(hole, V(0, 0.5, -fd * 0.2), [fw * 0.84, 0.5, fd * 0.62], w, DARK.clone().multiplyScalar(0.7)); return { low: low.geometry(), up: up.geometry(), hole: hole.geometry() };
}
// Two wide slots, level and square under the brow. Cut, they're dark.
export function cubeEyes(look, color) { const [fw, fd] = look.head, s = new Skin(['a']), w = { a: 1 }; for (const k of [-1, 1]) s.patch([[0.18, 0.72], [0.18, 0.86], [0.8, 0.97], [0.76, 0.76]].map(([x, y]) => V(k * x * fw, y, -fd * 0.98 - 0.03 + 0.05)), w, color, V(k * 0.4, 0.8, 0.4)); return s.geometry(); }
