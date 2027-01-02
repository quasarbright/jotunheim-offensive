// The big witch's three looks, on one set of bones: a glacier, a winter sun and a queen of the dead. The rules are in ../bigwitch.js, and bighex.js moves her.
// Mike, 2026-12-31: "the big witch needs a more unique, grand look than the regular witch, not just the regular witch scaled up". Then, of the three: "I actually kind of like all of these". Of the glacier: "make it so it looks more like a skirt and less like a cone". Of the sun: "her wrist spikes should point away from her... like a bracelet with spikes on it".
// In her own measure: she's 1.8 tall to the top of her head and looks along -z.
import { legs, carveLegs } from './legs.js';
import { THREE, V, clamp01, dir, rng } from '../math.js';
import { Skin, mirror } from './body.js';
import { CORE, along } from './witch.js';
import { HOLD, SHOULDER as SH } from '../bigwitch.js';
import { FAN } from '../icicles.js';

const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k), mix = (a, b, t) => a.clone().lerp(b, clamp01(t)), TAU = Math.PI * 2, W = null, around = (a) => V(Math.sin(a), 0, -Math.cos(a)), SIDES = [['L', -1], ['R', 1]];
const EYES = new THREE.Color(1.9, 2.9, 3.6), GLOW = C(0x9af4ff);

// --- her bones ----------------------------------------------------------------------------------
// Her skirt hangs in ten chains round her, and hair or a veil in chains of its own. They're ice, so they barely sway.
const SKIRT = 10, LINKS = 3, HIP = 0.75, LINK = 0.5, LEGS = { glacier: legs(1.32), sun: legs(1.22), dead: legs(1.22) };
const turned = (c, rows) => { const d = rows.slice(1).map((p, i) => dir(p.clone().sub(rows[i]))); return Object.assign(c, { top: rows[0], n: d.length, link: rows[0].distanceTo(rows[1]), way: (i) => d[i].clone() }); };
const skirt = (bell) => Array.from({ length: SKIRT }, (_, i) => { const a = i / SKIRT * TAU, o = around(a), at = (k) => { const y = HIP - LINK * k, R = bell(y); return V(o.x * R, y, o.z * R); }; return turned({ name: 'skirt' + i, on: 'pelvis', air: 0.15, sway: 0.012, ease: 5, fling: 0.35, phase: a, out: o }, [0, 1, 2, 3].map(at)); });
// Which links carry a spot of the skirt: the two chains it hangs between, as far down as it is.
const inSkirt = (p) => { if (p.y > HIP) return { pelvis: 1 }; const q = ((Math.atan2(p.x, -p.z) / TAU) % 1 + 1) % 1 * SKIRT, i = Math.floor(q) % SKIRT, f = q - Math.floor(q), t = Math.min(LINKS, (HIP - p.y) / LINK), w = {}; for (const [k, s] of [[i, 1 - f], [(i + 1) % SKIRT, f]]) for (const [n, v] of Object.entries(along('skirt' + k, LINKS, t, s))) w[n] = (w[n] || 0) + v; return w; };
function frame(hold, sh, el, chains, legs) {
  chains = [...chains, ...legs]; const bind = { pelvis: V(0, 0.94, 0), waist: V(0, 1.08, 0), chest: V(0, 1.38, 0.005), neck: V(0, 1.5, 0.005), headTop: V(0, 1.8, 0.005) }, rest = hold.rest, f = (v, k) => v.clone().setX(v.x * k), arm = { upper: sh.distanceTo(el), fore: el.distanceTo(rest.hand), hand: 0.2 };
  for (const [s, k] of SIDES) { bind['shoulder' + s] = f(sh, k); bind['elbow' + s] = f(el, k); bind['wrist' + s] = f(rest.hand, k); bind['fingers' + s] = f(rest.hand.clone().addScaledVector(dir(dir(rest.hand.clone().sub(el)).multiplyScalar(0.6).add(rest.way)), arm.hand), k); }
  for (const c of chains) { let p = bind[c.name + '_0'] = c.top.clone(); for (let i = 0; i < c.n; i++) bind[`${c.name}_${i + 1}`] = p = p.clone().addScaledVector(c.way(i), c.link); }
  return { chains, arm, bind: () => bind, bones: [...CORE, ...chains.flatMap((c) => Array.from({ length: c.n }, (_, i) => [`${c.name}_${i}`, `${c.name}_${i}`, `${c.name}_${i + 1}`]))], light: 0.16 };
}

// --- what she's carved with ---------------------------------------------------------------------
class Kit {
  constructor(bones) { this.s = new Skin(bones.map((b) => b[0])); this.w = { chest: 1 }; this.weak = []; this.stems = []; }
  // What everything after this hangs on: a set of weights, or a way to tell from where a spot is.
  on(w) { this.w = w; return this; }
  // Everything `f` makes is weak spot n, and glows: 1 her neck, 2 and 3 her hands. 4 is no weak spot: ribs that glow low and steady (bighex.js).
  glow(n, f) { this.fill(); f(); this.fill(n); }
  fill(n = 0) { while (this.weak.length < this.s.pos.length / 3) this.weak.push(n); }
  loft(rings, col, caps) { const w = this.w; this.s.loft(rings.map((r) => ({ pts: r.pts, w: typeof w === 'function' ? r.pts.map(w) : w })), typeof col === 'function' ? col : () => col, caps); }
  patch(pts, _, col, inside) { const w = typeof this.w === 'function' ? this.w : () => this.w; for (let i = 2; i < pts.length; i++) this.s.tri(pts[0], pts[i - 1], pts[i], w(pts[0]), w(pts[i - 1]), w(pts[i]), col, inside); }
  // rows: [point, half width, half depth]. The way is worked out from the points.
  tube(rows, col, { n = 8, flat = V(0, 0, 1), caps = {} } = {}) { const P = rows.map((r) => r[0]); this.loft(rows.map(([p, a, b = a], i) => { const u = dir(P[Math.min(i + 1, P.length - 1)].clone().sub(P[Math.max(i - 1, 0)])), c = u.clone().cross(flat), x = dir(c.lengthSq() > 1e-3 ? c : u.clone().cross(V(1, 0, 0))), y = x.clone().cross(u); return { pts: Array.from({ length: n }, (_, k) => p.clone().addScaledVector(x, Math.cos(k / n * TAU) * a).addScaledVector(y, Math.sin(k / n * TAU) * b)) }; }), col, caps); }
  shard(o, aim, len, wide, thick, [low, high], flat = V(0, 1, 0), { bend = 0, wideAt = 0.34, n = 6 } = {}) { const d = dir(aim), c = d.clone().cross(flat), x = dir(c.lengthSq() > 1e-4 ? c : d.clone().cross(V(1, 0, 0))), y = x.clone().cross(d), ring = (t, r) => ({ pts: Array.from({ length: n }, (_, i) => o.clone().addScaledVector(d, len * t).addScaledVector(y, bend * len * t * t).addScaledVector(x, Math.cos(i / n * TAU) * wide * r).addScaledVector(y, Math.sin(i / n * TAU) * thick * r)) }); this.loft([ring(0, 0.6), ring(wideAt, 1), ...(bend ? [ring(0.68, 0.55)] : []), ring(1, 0.015)], (i, q) => mix(low, high, clamp01((i ? 0.55 : 0.1) + (q % 3) * 0.22 + (bend && i > 1 ? 0.2 : 0)))); }
  // Spikes on a sleeve. Each goes or stays whole when her arm is cut, by where it grows from (`stem`).
  spikes(f) { const shard = this.shard; this.shard = (o, ...a) => { const from = this.s.pos.length / 3; shard.call(this, o, ...a); this.stems.push([from, this.s.pos.length / 3, o]); }; f(); delete this.shard; }
  // A sheet through rows of points, seen from both sides.
  sheet(rows, col, away) { for (let i = 1; i < rows.length; i++) for (let k = 1; k < rows[0].length; k++) this.patch([rows[i - 1][k - 1], rows[i - 1][k], rows[i][k], rows[i][k - 1]], W, col(i - 1, k - 1), away); }
  neck(from, to, r) { this.on({ neck: 1 }).glow(1, () => this.tube([[from, r * 1.08], [from.clone().lerp(to, 0.5), r], [to, r * 1.02]], GLOW, { n: 9 })); }
  // A big thin hand: palm, four fingers and a thumb. `way`: the fingers go. `palm`: it faces. `claw`: how curled.
  hand(k, wr, way, palm, big = 1, claw = 0.2) {
    const u = dir(way), f = dir(palm.clone().addScaledVector(u, -palm.dot(u))), side = u.clone().cross(f).normalize().multiplyScalar(k), h = (a, b, c = 0) => wr.clone().addScaledVector(u, a * big).addScaledVector(side, b * big).addScaledVector(f, c * big);
    this.on({ ['hand' + (k < 0 ? 'L' : 'R')]: 1 }).glow(k < 0 ? 2 : 3, () => {
      this.loft([[-0.02, 0.021, 0.018], [0.035, 0.034, 0.017], [0.09, 0.041, 0.013]].map(([a, w, t]) => ({ pts: [h(a, -w, -t), h(a, w, -t), h(a, w * 1.1, 0), h(a, w, t), h(a, -w, t), h(a, -w * 1.1, 0)] })), GLOW);
      const digit = (a, b, turn, len, curl, r = 0.0115) => { let p = h(a, b), d = u.clone().multiplyScalar(Math.cos(turn)).addScaledVector(side, Math.sin(turn)); const rows = [[p.clone().addScaledVector(d, -0.01 * big), r * big]], L = [0.36, 0.3, 0.42]; for (let i = 0; i < 3; i++) { d = dir(d.clone().addScaledVector(f, curl * (i + 0.5))); p = p.clone().addScaledVector(d, len * big * L[i]); rows.push([p, [r * 1.02, r * 0.86, 0.0008][i] * big]); } this.tube(rows, GLOW, { n: 6 }); };
      digit(0.088, 0.032, 0.24, 0.155, claw); digit(0.094, 0.011, 0.08, 0.175, claw); digit(0.092, -0.011, -0.08, 0.165, claw); digit(0.084, -0.032, -0.26, 0.135, claw * 1.2); digit(0.018, 0.03, 0.75, 0.12, claw * 0.9, 0.0125);
    });
  }
  done() { this.fill(); const g = this.s.geometry(); g.setAttribute('weak', new THREE.Float32BufferAttribute(this.weak, 1)); const stem = g.attributes.position.clone(); for (const [a, b, o] of this.stems) for (let i = a; i < b; i++) stem.setXYZ(i, o.x, o.y, o.z); g.setAttribute('stem', stem); return g; }
}
const inTorso = (p) => (p.y < 1.05 ? { pelvis: 1 } : p.y < 1.15 ? { pelvis: 0.5, chest: 0.5 } : { chest: 1 });
const ICE = [C(0x4b9cc8), C(0x74bfe0), C(0xa4dcf0), C(0xd3f1fb)], NIGHT = [C(0x15365f), C(0x1f4d82), C(0x2f6fae), C(0x4b98d0)], HAIR = C(0xdfeaf8), SHEEN = C(0xb3c8e4), SKIN = [C(0x6f9cc4), C(0x8fb8d8), C(0xadcfe6)], DARK = C(0x0d1730);
// How wide her skirt is, by height.
const between = (T) => (y) => { let i = 0; while (i < T.length - 2 && y < T[i + 1][0]) i++; const [a, b] = [T[i], T[i + 1]]; return b[1] + (a[1] - b[1]) * (y - b[0]) / (a[0] - b[0]); };
const bell = between([[0.92, 0.12], [0.82, 0.27], [0.7, 0.37], [0.45, 0.45], [0.1, 0.53], [-0.3, 0.62], [-0.7, 0.74], [-1.1, 0.86]]), petals = between([[1, 0.12], [0.6, 0.24], [0.2, 0.36], [-0.2, 0.5], [-0.65, 0.7]]), gown = between([[0.98, 0.155], [0.7, 0.2], [0.2, 0.3], [-0.3, 0.4], [-0.8, 0.5]]);
const r9 = rng(4), FALLS = Array.from({ length: 13 }, (_, i) => { const u = i / 12 * 2 - 1, a = Math.PI + u * 1.5; return { u, a, o: around(a), low: (Math.abs(u) > 0.45 ? 1.1 : 0.72) + r9() * 0.1 }; }); // the glacier's hair: how low each sheet of it comes
const drape = between([[1.66, 1.75], [1.45, 1.45], [1.2, 1.3], [0.95, 1.3], [0.6, 1.65], [0.2, 2.1], [-0.55, 2.55]]), VEIL = 9, VEILS = [[1.45, 0.25, 0.2, 0.08], [0.8, 0.46, 0.38, 0.17], [0.15, 0.6, 0.53, 0.2], [-0.5, 0.76, 0.74, 0.26]].map((v) => [...v, drape(v[0])]); // how high, how wide, how deep, how far back and how far round her the veil is
const inVeil = (p) => { if (p.y > 1.6) return { head: 1 }; if (p.y > 1.4) return { head: 0.4, chest: 0.6 }; const t = Math.min(3, (1.45 - p.y) / 0.65), z = 0.08 + 0.06 * t, span = drape(p.y), a = Math.atan2(p.x, -(p.z - z)), u = ((a < 0 ? a + TAU : a) - Math.PI) / span, q = clamp01(u / 2 + 0.5) * (VEIL - 1), i = Math.min(VEIL - 2, Math.floor(q)), w = {}; for (const [k, s] of [[i, 1 - q + i], [i + 1, q - i]]) for (const [n, v] of Object.entries(along('veil' + k, 3, t, s))) w[n] = (w[n] || 0) + v; return w; };
const half = (w, f, b) => [[0, -f], [w * 0.45, -f * 0.97], [w * 0.85, -f * 0.6], [w, 0], [w * 0.8, b * 0.65], [w * 0.4, b * 0.98], [0, b]];
const FACE = [[1.468, [[0, -0.09], [0.018, -0.088], [0.03, -0.066], [0.036, -0.02], [0.03, 0.02], [0.015, 0.03], [0, 0.03]]], [1.496, [[0, -0.103], [0.022, -0.099], [0.043, -0.07], [0.058, -0.012], [0.056, 0.04], [0.03, 0.06], [0, 0.062]]], [1.528, [[0, -0.107], [0.026, -0.102], [0.05, -0.073], [0.068, -0.004], [0.066, 0.06], [0.036, 0.082], [0, 0.086]]], [1.565, [[0, -0.104], [0.03, -0.1], [0.066, -0.074], [0.078, 0], [0.074, 0.066], [0.04, 0.094], [0, 0.098]]], [1.592, [[0, -0.099], [0.03, -0.095], [0.077, -0.072], [0.085, 0], [0.078, 0.07], [0.042, 0.1], [0, 0.104]]], [1.628, [[0, -0.099], [0.032, -0.091], [0.07, -0.066], [0.084, 0], [0.079, 0.07], [0.042, 0.1], [0, 0.105]]], [1.65, [[0, -0.109], [0.036, -0.105], [0.073, -0.07], [0.084, 0], [0.078, 0.07], [0.042, 0.1], [0, 0.104]]], [1.7, [[0, -0.106], [0.036, -0.1], [0.069, -0.062], [0.08, 0.004], [0.072, 0.066], [0.038, 0.092], [0, 0.095]]], [1.745, [[0, -0.075], [0.028, -0.07], [0.052, -0.04], [0.06, 0.01], [0.054, 0.052], [0.028, 0.07], [0, 0.072]]], [1.768, [[0, -0.02], [0.01, -0.018], [0.018, -0.006], [0.02, 0.01], [0.018, 0.024], [0.01, 0.03], [0, 0.03]]]];
// `big`: how big her head is. `skin`: from dark to light. `paint`: round the eyes. `hollow`: gaunt, like a skull.
function head(K, { big = 1, skin = SKIN, hollow = false } = {}) {
  const s = K.on({ head: 1 }), o = V(0, 1.47, 0), q = (x, y, z) => V(x, y, z).sub(o).multiplyScalar(big).add(o).add(V(0, 0.045, 0));
  s.loft(FACE.map(([y, h], r) => { const m = mirror(h.map(([x, z], i) => [x * (hollow && r > 0 && r < 4 && i > 1 && i < 4 ? 0.82 : 1), z * (hollow && r === 5 && i === 1 ? 0.8 : 1)]), y, W); m.pts = m.pts.map((p) => q(p.x, p.y, p.z)); return m; }), (i, k) => (i < 2 ? skin[0] : i > 5 ? skin[1] : k > 1 && k < 10 ? skin[i === 3 ? 1 : 0] : skin[2]));
  s.loft([[1.645, 0.007, -0.113, -0.095], [1.6, 0.009, -0.123, -0.095], [1.566, 0.0125, -0.131, -0.095], [1.557, 0.01, -0.112, -0.095]].map(([y, w, f, b]) => ({ w: W, pts: [q(-w, y, b), q(-w * 0.45, y, f), q(w * 0.45, y, f), q(w, y, b)] })), (i) => skin[i === 2 ? 0 : 2]);
  const mid = q(0, 1.6, 0), put = (pts, col, to = s) => { for (const k of [-1, 1]) to.patch(pts.map(([x, y, z]) => q(k * x, y, z)), W, col, mid); };
  if (hollow) { put([[0.01, 1.63, -0.1095], [0.012, 1.585, -0.1075], [0.036, 1.568, -0.1055], [0.066, 1.584, -0.0905], [0.074, 1.622, -0.0815], [0.045, 1.64, -0.1045]], DARK); put([[0.024, 1.601, -0.1125], [0.04, 1.598, -0.1115], [0.056, 1.611, -0.1045], [0.04, 1.606, -0.1115]], EYES); put([[0.03, 1.548, -0.1035], [0.062, 1.56, -0.083], [0.052, 1.52, -0.0815], [0.034, 1.51, -0.0985]], mix(skin[0], DARK, 0.45)); }
  else { put([[0.008, 1.612, -0.1085], [0.03, 1.583, -0.1065], [0.064, 1.592, -0.0955], [0.083, 1.643, -0.076], [0.04, 1.632, -0.1065]], mix(DARK, NIGHT[0], 0.4)); put([[0.014, 1.602, -0.1135], [0.038, 1.596, -0.1115], [0.066, 1.619, -0.0965], [0.038, 1.611, -0.1115]], EYES); }
  put([[0, 1.529, -0.1125], [0.014, 1.532, -0.1085], [0.026, 1.526, -0.1035], [0.013, 1.516, -0.108], [0, 1.514, -0.112]], hollow ? mix(skin[0], DARK, 0.55) : C(0x5f86b4));
  return q;
}
const PALM = { glacier: V(-0.2, 0.7, -0.7), sun: V(-0.35, 0.6, -0.6), dead: V(-0.3, 0.35, -0.85) };
// One arm with its hand, as her bones have it at rest. `cuff` draws what's on it.
function arm(K, k, bind, look, { thick = 1, col, cuff, big = 1.25, claw = 0.3 } = {}) {
  const s = k < 0 ? 'L' : 'R', a = bind['shoulder' + s], e = bind['elbow' + s], w = bind['wrist' + s], L = (p, q, t) => p.clone().lerp(q, t), U = 'upperArm' + s, F = 'foreArm' + s, palm = PALM[look].clone().setX(PALM[look].x * k), up = e.clone().sub(a), fo = w.clone().sub(e);
  K.on((p) => { const t = p.clone().sub(a).dot(up) / up.lengthSq(), q = p.clone().sub(e).dot(fo) / fo.lengthSq(); return t < -0.05 ? { chest: 1 } : t < 0.2 ? { chest: 0.45, [U]: 0.55 } : q < -0.12 ? { [U]: 1 } : q < 0.15 ? { [U]: 0.5, [F]: 0.5 } : { [F]: 1 }; });
  K.tube([[L(a, e, -0.18), 0.05 * thick], [L(a, e, 0.05), 0.07 * thick], [L(a, e, 0.5), 0.056 * thick], [L(a, e, 0.95), 0.047 * thick], [L(e, w, 0.3), 0.048 * thick], [L(e, w, 0.75), 0.035 * thick], [w, 0.026 * thick]], (i, q) => (i > 4 ? col[1] : mix(col[0], col[1], (q % 3) * 0.4)), { n: 8 });
  if (cuff) K.spikes(() => cuff(a, e, w, L, K.on({ [F]: 1 }))); K.hand(k, w, HOLD[look].rest.way.clone().setX(HOLD[look].rest.way.x * k), palm, big, claw);
}
const torso = (K, col, trim) => K.on(inTorso).loft([mirror(half(0.15, 0.115, 0.115), 0.9, W), mirror(half(0.128, 0.098, 0.1), 1.02, W), mirror(half(0.108, 0.085, 0.082), 1.1, W), mirror(half(0.128, 0.104, 0.09), 1.2, W), mirror(half(0.152, 0.13, 0.102), 1.28, W), mirror(half(0.17, 0.108, 0.106), 1.35, W), mirror(half(0.158, 0.08, 0.09), 1.4, W), mirror(half(0.08, 0.06, 0.064), 1.43, W), mirror(half(0.052, 0.052, 0.052), 1.45, W)], (i, k) => (i > 6 ? trim : k === 0 || k === 11 ? col[0] : mix(col[0], col[1], [0, 1, 0.35, 0.8, 0.15, 0.6][(k > 5 ? 11 - k : k) % 6] + 0.06 * i)), { capEnd: false });

// 2. The glacier: from the waist down she's a glacier, in long broken folds of ice that hang in the air. Her hair is a frozen waterfall.
function glacier(P) {
  const K = new Kit(P.bones), r = rng(9), SEA = [C(0x1f5a8e), C(0x347fb4), C(0x5aa4cf), C(0x8fc6e2)], FROST = C(0xa6d3e8), LOCK = [C(0xa9c0dc), C(0x86a4c8)]; torso(K, [NIGHT[1], NIGHT[2]], NIGHT[0]); K.neck(V(0, 1.435, 0.004), V(0, 1.58, -0.004), 0.05); const q = head(K, { big: 1.08, skin: [C(0x3c76a6), C(0x5f9cc8), C(0x8abfe0)] });
  // hair: flat sheets of ice, straight down her back into the mountain
  K.loft([[1.55, 0.1, 0.1, 0.02], [1.63, 0.106, 0.11, -0.02], [1.7, 0.106, 0.108, -0.072], [1.76, 0.08, 0.085, -0.084], [1.8, 0.03, 0.03, -0.03]].map(([y, w, b, f]) => { const m = mirror([[0, f - 0.008], [w * 0.5, f], [w * 0.9, f * 0.6], [w, 0.02], [w * 0.8, b * 0.75], [w * 0.42, b], [0, b * 1.05]], y, W); m.pts = m.pts.map((p) => q(p.x, p.y, p.z)); return m; }), (i, k) => (k % 2 ? LOCK[0] : LOCK[1]));
  for (let i = 0; i < 13; i++) { const { u, o, low } = FALLS[i], top = q(o.x * 0.1, 1.7 - 0.02 * Math.abs(u), o.z * 0.1); K.on((p) => (p.y > 1.42 ? { head: 1 } : along('hair' + i, 2, (1.42 - p.y) / (1.42 - low) * 2))).tube([[top, 0.05, 0.03], [V(o.x * 0.17, 1.42, o.z * 0.15 + 0.05), 0.058, 0.026], [V(o.x * 0.25, 1.1, o.z * 0.2 + 0.06), 0.052, 0.024], [V(o.x * 0.32, low, o.z * 0.27 + 0.06), 0.004]], (n, k) => ((k + i) % 2 ? LOCK[0] : LOCK[1]), { n: 5, flat: o }); }
  K.on((p) => (p.y > 1.55 ? { head: 1 } : p.y > 1.45 ? { head: 0.5, chest: 0.5 } : { chest: 1 })).loft([[1.66, 0.1, 0.075], [1.5, 0.125, 0.085], [1.38, 0.15, 0.1]].map(([y, w, z]) => ({ w: W, pts: [V(-w, y, z - 0.07), V(0, y, z), V(w, y, z - 0.07), V(0, y, z + 0.02)] })), () => NIGHT[0]);
  K.on({ head: 1 }); // crown: a ridge of peaks, tallest in the middle, growing out of her hair
  for (let i = -5; i <= 5; i++) { const o = around(i * 0.3), n = Math.abs(i); K.shard(q(o.x * 0.098, 1.7 - n * 0.006, o.z * 0.1), V(o.x * 0.5, 1, o.z * 0.12 + 0.12), [0.42, 0.24, 0.32, 0.18, 0.24, 0.13][n], 0.034 - n * 0.002, 0.02, [SEA[1], ICE[3]], o, { n: 5 }); }
  K.on({ chest: 1 }); // shoulders: two ranges of peaks, rising away from her
  for (const k of [-1, 1]) for (const [x, y, z, a, b, l, w] of [[0.14, 1.4, 0.04, 0.5, 1, 0.34, 0.06], [0.19, 1.4, 0.0, 0.9, 0.95, 0.46, 0.07], [0.23, 1.37, 0.03, 1.2, 0.6, 0.38, 0.065], [0.2, 1.38, 0.09, 0.8, 0.7, 0.36, 0.06], [0.24, 1.34, -0.03, 1.2, 0.2, 0.24, 0.05]]) K.shard(V(k * x, y, z), V(k * a, b, 0.15), l, w, w * 0.8, [SEA[0], ICE[3]], V(0, 0, 1), { n: 5 });
  K.on({ pelvis: 1 }); // round her hips: peaks standing up out of a shelf of snow
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, o = around(a), front = Math.max(0, Math.cos(a)); K.shard(V(o.x * 0.19, 0.76, o.z * 0.17), V(o.x * 0.75, 1, o.z * 0.75), (0.34 + 0.16 * (i % 2) + r() * 0.08) * (1 - 0.35 * front), 0.075, 0.05, [SEA[0], FROST], o, { n: 5 }); }
  // the skirt: heavy panes of glacier ice, three layers, each one sliding out from under the one above, down to a ragged edge of icicles
  K.on(inSkirt); // `slant`: which way its broken end leans. Icicles hang from that edge.
  const pane = (a, half, y0, y1, out, cols, slant) => { const rows = 5, back = (1 - Math.cos(a)) / 2, at = (u, t, d) => { const q = around(a + u * half * [0.9, 1, 1.02, 1, 0.96, 0.84][Math.round(t * rows)]), y = y0 + (y1 - y0) * t - (t > 0.99 ? slant * u * 0.13 + 0.05 * (1 - Math.abs(u)) : 0), R = bell(y) + out * (0.4 + 0.6 * t) + d; return V(q.x * R, y, q.z * R * 0.94 + 0.16 * back * t * t); };
    K.loft(Array.from({ length: rows + 1 }, (_, i) => { const t = i / rows, th = 0.03 + 0.03 * t; return { w: W, pts: [at(-1, t, -0.03), at(-0.62, t, th), at(-0.05, t, th * 1.9), at(0.5, t, th * 0.5), at(1, t, -0.03), at(0, t, -0.05)] }; }), (i, k) => mix(cols[0], cols[1], [0.15, 0.62, 1, 0.38, 0, 0][k] - 0.05 * i));
    for (const u of [-0.72, -0.25, 0.22, 0.7]) { const o = around(a + u * half), big = u * slant > 0 ? 1.35 : 0.8; K.shard(at(u * 0.92, 1, 0.01).add(V(0, 0.05, 0)), V(o.x * 0.1, -1, o.z * 0.1), (0.2 + r() * 0.14) * big, 0.05 * half / 0.3, 0.035, [mix(cols[0], cols[1], 0.5), ICE[3]], o, { n: 5, wideAt: 0.16 }); } };
  K.loft([0.9, 0.78, 0.5, 0.1, -0.3, -0.62].map((y, i) => ({ w: W, pts: Array.from({ length: 18 }, (_, k) => { const o = around(k / 18 * TAU), R = bell(y) * (k % 2 ? 0.95 : 0.84); return V(o.x * R, y, o.z * R * 0.92 + (i > 2 ? 0.02 * i : 0)); }) })), (i, k) => (i < 1 ? SEA[3] : NIGHT[k % 2]), { capEnd: false }); carveLegs(K.s, LEGS.glacier, [C(0x3c76a6), C(0x5f9cc8), C(0x8abfe0)], 0.29); // dark inside and open below, so the gaps between panes read and so do her legs
  const turns = (n, f) => { for (let i = 0; i < n; i++) f(i, i / n * TAU); };
  turns(12, (i, a) => pane(a + 0.13, 0.25, 0.7, [-0.72, -0.84, -0.62][i % 3] - r() * 0.05, 0.0, [SEA[0], SEA[2]], i % 2 ? 1 : -1)); // long folds, from her hips to the hem
  turns(8, (i, a) => pane(a + 0.5, 0.25, 0.78, [-0.28, -0.5, -0.06, -0.38][(i * 3) % 4] - r() * 0.05, 0.075, [SEA[1], SEA[3]], i % 2 ? -1 : 1));
  turns(6, (i, a) => pane(a + 0.12 * (i % 2), 0.3, 0.84, [0.28, 0.02, 0.4][(i * 2) % 3] - r() * 0.05, 0.13, [SEA[2], FROST], i % 2 ? 1 : -1)); // broken slabs, pale with snow
  for (const k of [-1, 1]) arm(K, k, P.bind(), 'glacier', { col: [NIGHT[2], SEA[1]], thick: 1.08, big: 1.3, cuff: (a, e, w, L) => { for (let i = 0; i < 5; i++) K.shard(L(e, w, 0.05 + i * 0.13).add(V(0, 0, 0.01)), V(k * -0.2, 1, 0.5).add(dir(w.clone().sub(e)).multiplyScalar(-0.7)), 0.2 - i * 0.02, 0.03, 0.02, [SEA[1], ICE[3]], V(0, 0, 1), { n: 5 }); } });
  return K.done();
}
// 1. The winter sun: a tall narrow queen in night-blue ice, with a great fan of icicles standing up behind her head, and a skirt of long petals.
function sun(P) {
  const K = new Kit(P.bones); torso(K, [NIGHT[0], NIGHT[1]], NIGHT[0]); K.neck(V(0, 1.435, 0.004), V(0, 1.58, -0.004), 0.05); const q = head(K, { big: 1.06 });
  // hair, drawn back smooth, then one long fall behind her
  K.loft([[1.53, 0.09, 0.105, 0.03], [1.62, 0.1, 0.115, -0.015], [1.7, 0.1, 0.112, -0.07], [1.75, 0.08, 0.09, -0.088], [1.79, 0.046, 0.05, -0.055], [1.8, 0.012, 0.015, -0.015]].map(([y, w, b, f]) => { const m = mirror([[0, f - 0.008], [w * 0.5, f], [w * 0.9, f * 0.6 + 0.004], [w, 0.02], [w * 0.8, b * 0.75], [w * 0.42, b], [0, b * 1.05]], y, W); m.pts = m.pts.map((p) => q(p.x, p.y, p.z)); return m; }), (i, k) => (k % 2 ? HAIR : SHEEN));
  K.on((p) => (p.y > 1.55 ? { head: 1 } : along('hair0', 4, (1.5 - p.y) / 0.34 > 0 ? (1.5 - p.y) / 0.34 : 0))); K.tube([[V(0, 1.68, 0.11), 0.075, 0.05], [V(0, 1.5, 0.2), 0.1, 0.05], [V(0, 1.2, 0.27), 0.12, 0.05], [V(0, 0.8, 0.36), 0.1, 0.045], [V(0, 0.4, 0.5), 0.06, 0.03], [V(0, 0.15, 0.6), 0.004]], (i, k) => (k % 2 ? HAIR : SHEEN), { n: 8 });
  K.on({ head: 1 }); // little tiara
  for (let i = -3; i <= 3; i++) { const o = around(i * 0.27), n = Math.abs(i); K.shard(q(o.x * 0.112, 1.692, o.z * 0.112), V(o.x * 0.3, 1, o.z * 0.15), [0.15, 0.08, 0.1, 0.055][n], 0.013, 0.009, [NIGHT[3], ICE[3]], o); }
  // the fan behind her. It stands on her shoulders, so it stays when her head goes
  K.on({ chest: 1 });
  const c = V(0, 1.5, 0.13); FAN.forEach(({ way, at, big, long }, i) => K.on({ [`fan${i}_0`]: 1 }).glow(10 + i, () => K.shard(at, way, long, big ? 0.048 : 0.034, 0.018, big ? [NIGHT[2], ICE[3]] : [NIGHT[1], ICE[1]], V(0, 0, 1), { wideAt: big ? 0.45 : 0.4 }))); K.on({ chest: 1 }); /* each on a bone of its own, because they fly off and grow back. 10 and up: how far along the fan, for the light */
  for (const k of [-1, 1]) for (let i = 0; i < 9; i++) { const at = (t) => { const a = k * t / 9 * 2.1, d = V(Math.sin(a), Math.cos(a), 0.12); return c.clone().addScaledVector(d, 0.3).add(V(0, 0, 0.02)); }; K.patch([c.clone().add(V(0, 0, 0.02)), at(i), at(i + 1)], W, NIGHT[(i % 2)], V(0, 1.5, 9)); } // dark behind her head, so her face stands out
  for (const [R, w, col] of [[0.3, 0.017, ICE[2]], [0.47, 0.012, ICE[1]]]) for (let i = 0; i < 22; i++) { const at = (t) => { const a = (t / 22 - 0.5) * 3.9, d = V(Math.sin(a), Math.cos(a), 0.12); return c.clone().addScaledVector(d, R).add(V(0, 0, -0.045)); }; K.tube([[at(i - 0.08), w, w], [at(i + 1.08), w, w]], col, { n: 4 }); }
  // shoulders: long smooth plates, swept down and out
  for (const k of [-1, 1]) for (let i = 0; i < 4; i++) K.shard(V(k * (0.1 + i * 0.022), 1.425 - i * 0.022, 0.02), V(k, -0.12 - i * 0.28, 0.1 + 0.12 * i), 0.36 - i * 0.03, 0.062, 0.02, [NIGHT[1 + (i % 2)], ICE[1 + (i % 2)]], V(0, 1, 0), { bend: 0.0 });
  K.on(inTorso); for (const k of [-1, 1]) K.tube([[V(k * 0.15, 1.415, -0.05), 0.02, 0.01], [V(k * 0.115, 1.34, -0.122), 0.024, 0.012], [V(k * 0.07, 1.24, -0.128), 0.02, 0.011], [V(k * 0.012, 1.08, -0.1), 0.012, 0.01]], (i, q) => (q % 2 ? NIGHT[3] : ICE[1]), { n: 5 }); // two lines of ice from her shoulders to her belt
  K.on({ pelvis: 1 }); // belt
  for (let i = 0; i < 14; i++) { const o = around(i / 14 * TAU); K.shard(V(o.x * 0.128, 1.045, o.z * 0.102), V(o.x * 0.25, -1, o.z * 0.25), 0.12 + (i === 0 ? 0.2 : 0.03 * (i % 2)), 0.022, 0.012, [ICE[1], ICE[3]], o); }
  // skirt: three tiers of long petals, each opening wider, over a dark core
  K.on(inSkirt);
  K.tube(LINING.sun.map(([y, w, d, z]) => [V(0, y, z), w, d]), (i, k) => NIGHT[(k + i) % 2], { n: 12, caps: { capEnd: false } }); carveLegs(K.s, LEGS.sun, SKIN, 0.155);
  for (const [y, n, len, rad, open, wide, a0, cols] of [[0.98, 9, 0.8, 0.12, 0.2, 0.09, 0, [NIGHT[1], NIGHT[3]]], [0.72, 11, 0.95, 0.17, 0.29, 0.1, 0.5, [NIGHT[2], ICE[1]]], [0.36, 15, 1.02, 0.25, 0.36, 0.12, 0, [NIGHT[3], ICE[3]]]]) for (let i = 0; i < n; i++) { const a = (i + a0) / n * TAU, o = around(a), back = (1 - Math.cos(a)) / 2; K.shard(V(o.x * rad, y, o.z * rad * 0.9), V(o.x * open, -1, o.z * open + 0.1 * back), len * (1 + 0.18 * back), wide, 0.022, cols, o, { bend: 0.16, wideAt: 0.5 }); }
  for (const k of [-1, 1]) arm(K, k, P.bind(), 'sun', { col: [NIGHT[1], NIGHT[2]], cuff: (a, e, w, L) => { // a bracelet of ice with spikes standing straight out all round it
    const u = dir(w.clone().sub(e)), x = dir(u.clone().cross(V(0, 0, 1))), y = x.clone().cross(u), c = L(e, w, 0.84); K.tube([[c.clone().addScaledVector(u, -0.035), 0.036], [c.clone().addScaledVector(u, -0.028), 0.05], [c.clone().addScaledVector(u, 0.028), 0.05], [c.clone().addScaledVector(u, 0.035), 0.036]], (i, q) => (q % 2 ? NIGHT[3] : ICE[1]), { n: 8 });
    for (let i = 0; i < 8; i++) { const t = (i + 0.5) / 8 * TAU, o = x.clone().multiplyScalar(Math.cos(t)).addScaledVector(y, Math.sin(t)); K.shard(c.clone().addScaledVector(o, 0.036), o.clone().addScaledVector(u, 0.12), i % 2 ? 0.15 : 0.21, 0.026, 0.02, [NIGHT[3], ICE[3]], u, { n: 5, wideAt: 0.25 }); } } });
  return K.done();
}
// 3. The queen of the dead: great antlers of ice, a long veil of frost hanging from them, a gaunt face with holes for eyes, and arms too long for her.
function dead(P) {
  const K = new Kit(P.bones), r = rng(3), V1 = [C(0x4d80b0), C(0x6b9fc8), C(0x8fbddb), C(0xb0d3e8)]; torso(K, [DARK, NIGHT[0]], DARK); K.neck(V(0, 1.435, 0.0), V(0, 1.58, -0.008), 0.047); const q = head(K, { big: 1.1, hollow: true, skin: [C(0x7a9abb), C(0xa3bfd6), C(0xc4d9e8)] });
  K.on({ chest: 1 }); // ribs of ice over the dark bodice
  K.glow(4, () => { for (const k of [-1, 1]) for (let i = 0; i < 6; i++) { const y = 1.345 - i * 0.052, w = [0.166, 0.156, 0.146, 0.135, 0.124, 0.115][i], f = [0.118, 0.138, 0.132, 0.118, 0.105, 0.096][i], at = (t) => V(k * w * Math.sin(t), y - 0.045 * Math.sin(t) ** 2 + 0.02, -f * Math.cos(t)); K.tube([[at(0.12), 0.011], [at(0.5), 0.013], [at(0.9), 0.012], [at(1.3), 0.009], [at(1.7), 0.004]], (n, q) => V1[1 + (q % 2)], { n: 5 }); }
    K.shard(V(0, 1.385, -0.108), V(0, -1, -0.06), 0.3, 0.02, 0.014, [V1[1], V1[2]], V(0, 0, 1)); }); // and her breastbone. "you could do it on the big one too" (Mike)
  K.on({ head: 1 }); // antlers
  const stem = (rows, k) => K.tube(rows.map(([x, y, z, t]) => [q(k * x, y, z), t]), (i, n) => mix(V1[0], V1[3], i * 0.22 + (n % 2) * 0.25), { n: 6 }), tine = (x, y, z, a, b, c, l, k, w = 0.026) => K.shard(q(k * x, y, z), V(k * a, b, c), l, w, w * 0.8, [V1[1], V1[3]], V(0, 0, 1));
  for (const k of [-1, 1]) { stem([[0.06, 1.7, 0, 0.032], [0.16, 1.82, 0.03, 0.036], [0.34, 1.9, 0.06, 0.034], [0.52, 2.02, 0.05, 0.029], [0.62, 2.22, 0.02, 0.022], [0.62, 2.46, -0.02, 0.003]], k); tine(0.13, 1.79, 0.02, 0.05, 1, -0.5, 0.26, k); tine(0.26, 1.87, 0.045, 0.12, 1, -0.15, 0.42, k, 0.03); tine(0.42, 1.95, 0.055, 0.0, 1, 0.1, 0.46, k, 0.03); tine(0.54, 2.05, 0.045, 0.9, 0.6, 0, 0.34, k); tine(0.6, 2.2, 0.02, 0.9, 1, 0, 0.26, k, 0.022); }
  for (let i = -3; i <= 3; i++) { const o = around(i * 0.25), n = Math.abs(i); K.shard(q(o.x * 0.105, 1.688, o.z * 0.108), V(o.x * 0.25, 1, o.z * 0.2), [0.13, 0.06, 0.085, 0.05][n], 0.012, 0.009, [NIGHT[3], ICE[3]], o); }
  // the veil: a hood behind her head, open in front, falling to a wide torn hem
  const n = 22, rows = [[1.845, 0.05, 0.06, 0.04, 1.2], [1.79, 0.125, 0.12, 0.02, 1.45], [1.66, 0.17, 0.165, 0.03, 1.75], [1.45, 0.25, 0.2, 0.08], [1.2, 0.36, 0.28, 0.13], [0.95, 0.42, 0.34, 0.16], [0.6, 0.49, 0.43, 0.18], [0.2, 0.58, 0.52, 0.2], [-0.2, 0.68, 0.64, 0.22], [-0.55, 0.78, 0.76, 0.27]].map((v) => [...v, v[4] ?? drape(v[0])]), deep = Array.from({ length: n + 1 }, (_, k) => 0.05 + 0.08 * r() * (k % 3 ? 1 : 1.6));
  const R = rows.map(([y, w, b, z, span], i) => Array.from({ length: n + 1 }, (_, k) => { const u = k / n * 2 - 1, a = Math.PI + u * span, o = around(a), fold = 1 + (i > 2 ? deep[k] * (k % 2 ? 1 : -1) * Math.min(1, (i - 2) / 3) : 0); return V(o.x * w * fold, y + (i === rows.length - 1 ? (k % 2 ? -0.5 : 0.16) + (r() - 0.6) * 0.34 : 0), o.z * b * fold + z); }));
  K.on(inVeil).sheet(R, (i, k) => mix(V1[(k % 2) + (i > 4 ? 0 : 1)], V1[3], 0.15 + 0.07 * i), V(0, 0.9, 0));
  K.on((p) => (p.y > HIP + 0.1 ? inTorso(p) : inSkirt(p))); // the dark gown inside it
  K.tube([[V(0, 1.06, 0), 0.13, 0.112], ...LINING.dead.map(([y, w, d, z]) => [V(0, y, z), w, d])], (i, k) => NIGHT[(k % 2) + (i > 1 ? 1 : 0)], { n: 16, caps: { capEnd: false } }); carveLegs(K.s, LEGS.dead, [C(0x7a9abb), C(0xa3bfd6), C(0xc4d9e8)]);
  for (let i = 0; i < 16; i++) { const o = around(i / 16 * TAU); K.shard(V(o.x * 0.38, -0.24, o.z * 0.34 + 0.15), V(o.x * 0.2, -1, o.z * 0.2), 0.3 + 0.2 * (i % 2), 0.08, 0.02, [NIGHT[2], V1[1]], o); }
  for (const k of [-1, 1]) arm(K, k, P.bind(), 'dead', { col: [NIGHT[1], V1[0]], thick: 0.82, big: 1.45, claw: 0.42 });
  return K.done();
}

// The dark inside of each skirt: how high, half as wide, half as deep and how far back. Her legs stay in that (legs.js).
const LINING = { sun: [[1.0, 0.125, 0.105, 0], [0.6, 0.17, 0.15, 0.02], [0.2, 0.24, 0.22, 0.05], [-0.15, 0.33, 0.31, 0.09]], dead: [[0.98, 0.155, 0.13, 0], [0.7, 0.2, 0.17, 0.03], [0.2, 0.3, 0.27, 0.09], [-0.3, 0.4, 0.36, 0.16]], glacier: [[0.9, 0.84 * 0.15, 0.77 * 0.15, 0], [-0.62, 0.84 * 0.72, 0.77 * 0.72, 0.1]] };
const gapIn = (rows, R) => { const at = [1, 2, 3].map((k) => between(rows.map((r) => [r[0], r[k]]))); return (x, z, y) => { const h = Math.max(-0.5, y), [w, d, back] = at.map((f) => f(h)); return Math.max(0.01, R(h) - back * z - Math.hypot(w * x, d * z)); }; };
const still = { ease: 4, fling: 0.3 };
const PLANS = {
  glacier: () => frame(HOLD.glacier, SH, HOLD.glacier.elbow, [...skirt(bell), ...FALLS.map(({ o, a, low }, i) => turned({ name: 'hair' + i, on: 'head', air: 0.2, sway: 0.02, phase: i * 1.7, out: o, ...still }, [1.42, (1.42 + low) / 2, low].map((y, k) => V(o.x * (0.17 + 0.075 * k), y, o.z * (0.15 + 0.06 * k) + 0.055))))], LEGS.glacier),
  sun: () => frame(HOLD.sun, SH, HOLD.sun.elbow, [...FAN.map(({ at, way, long }, i) => turned({ name: 'fan' + i, on: 'chest', from: 'waist', air: 0, sway: 0, phase: 0, fling: 0, ease: 20, out: V() }, [at, at.clone().addScaledVector(way, long)])), ...skirt(petals), turned({ name: 'hair0', on: 'head', air: 0.25, sway: 0.03, phase: 0, out: V(0, 0, 1), ...still }, [[1.5, 0.2], [1.16, 0.28], [0.82, 0.355], [0.49, 0.46], [0.18, 0.59]].map(([y, z]) => V(0, y, z)))], LEGS.sun),
  dead: () => frame(HOLD.dead, SH, HOLD.dead.elbow, [...skirt(gown), ...Array.from({ length: VEIL }, (_, i) => { const u = i / (VEIL - 1) * 2 - 1; return turned({ name: 'veil' + i, on: 'chest', from: 'waist', air: 0.25, sway: 0.03, phase: i * 0.9, out: around(Math.PI + u * 2.4), ...still }, VEILS.map(([y, w, b, z, span]) => { const o = around(Math.PI + u * span); return V(o.x * w, y, o.z * b + z); })); })], LEGS.dead),
}, CARVE = { glacier, sun, dead }, made = {};
// A look's bones and its carved body.
export const queen = (look) => made[look] ||= (() => { const P = PLANS[look](); return Object.assign(P, { gap: gapIn(LINING[look], { glacier: bell, sun: petals, dead: gown }[look]), body: CARVE[look](P) }); })();
