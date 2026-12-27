// The Starer's old head: bald, a high forehead with a third eye in it, white brows, and a beard in two tied tails. Built small round the neck joint, like the other heads (norse.js).
import { THREE, V, clamp01, dir, lerp } from '../math.js';
import { Skin } from './body.js';

const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k), GRIT = [C(0x748ca3), C(0x8aa1b5)]; // his hair, the gray of old ice
// The eye in the forehead: its middle, half its width and half its height, in the head's own measure.
export const THIRD = { y: 1.6, w: 0.5, h: 0.235, z: -0.93, deep: 0.13 };
const almond = (x) => Math.max(0, 1 - Math.abs(x) ** 2.2) ** 0.75; // its outline, from the corner to the middle
const bulge = (x, y) => THIRD.z + Math.max(0, Math.abs(x) * THIRD.w - 0.3) * 0.62 - THIRD.deep * Math.max(0, 1 - x * x * 0.9 - y * y * 0.75); // how far out the ball stands. x and y from -1 to 1

export function elderHead(skin, h, W, F, { ICE, PALE, SNOW, DARK, SHADE }) {
  // A tall bald crown, a little hollow at the temples.
  F([[1.42, [[0, -0.9], [0.36, -0.9], [0.8, -0.62], [0.95, 0], [0.86, 0.66], [0.42, 0.96], [0, 0.98]]], [1.62, [[0, -0.92], [0.37, -0.9], [0.72, -0.6], [0.9, 0.03], [0.82, 0.66], [0.4, 0.95], [0, 0.97]]], [1.8, [[0, -0.85], [0.33, -0.81], [0.63, -0.52], [0.78, 0.05], [0.7, 0.58], [0.35, 0.82], [0, 0.84]]], [1.96, [[0, -0.64], [0.24, -0.6], [0.45, -0.36], [0.55, 0.07], [0.49, 0.43], [0.25, 0.6], [0, 0.62]]], [2.06, [[0, -0.28], [0.1, -0.26], [0.19, -0.13], [0.23, 0.08], [0.2, 0.24], [0.1, 0.32], [0, 0.33]]]], () => ICE);
  const inside = h(0, 1, 0), put = (pts, col) => { for (const k of [-1, 1]) skin.patch(pts.map(([x, y, z]) => h(k * x, y, z)), W, col, inside); };
  skin.loft([[1.08, 0.1, -1.04, -0.9], [0.92, 0.13, -1.24, -0.9], [0.72, 0.17, -1.31, -0.92], [0.56, 0.22, -1.36, -0.92], [0.49, 0.16, -1.15, -0.9]].map(([y, w, f, b]) => ({ w: W, pts: [h(-w, y, b), h(-w * 0.5, y, f), h(w * 0.5, y, f), h(w, y, b)] })), (i) => (i === 3 ? SHADE : ICE)); // a long old nose
  put([[0.17, 0.8, -0.995], [0.42, 0.74, -0.99], [0.74, 0.84, -0.83], [0.76, 1.05, -0.83], [0.4, 1.08, -0.985], [0.17, 1.0, -1.0]], DARK); // deep sockets
  put([[0.2, 0.76, -1.03], [0.45, 0.68, -1.03], [0.74, 0.8, -0.87], [0.7, 0.72, -0.85], [0.44, 0.6, -1.0], [0.22, 0.7, -1.01]], SHADE); // bags under them
  // Brows: short and heavy, gray as old ice, close along the bone.
  for (const k of [-1, 1]) for (const [x, y, z, len, w, a] of [[0.12, 1.1, -1.0, 0.34, 0.13, [1, 0.22, -0.34]], [0.34, 1.16, -0.99, 0.36, 0.14, [1, 0.08, -0.12]], [0.56, 1.17, -0.88, 0.36, 0.13, [1, -0.22, 0.2]]]) skin.lock(h(k * x, y, z), len, w, 0.11, V(k * a[0], a[1], a[2]), W, () => GRIT[x === 0.34 ? 1 : 0]);
  for (const k of [-1, 1]) skin.loft([[0.56, 0.05], [0.72, 0.14], [1.04, 0.19], [1.2, 0.08]].map(([y, r]) => ({ w: W, pts: [h(k * 0.86, y, 0.05 - r), h(k * (0.98 + r), y, 0.12 - r * 0.6), h(k * (0.98 + r), y, 0.12 + r), h(k * 0.86, y, 0.05 + r)] })), () => ICE); // big ears
  // The rim the third eye sits in: a ridge of ice all the way round, thick on top.
  const n = 14, ring = (s, out) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, x = Math.cos(a), y = Math.sign(Math.sin(a)) * almond(x), t = 1 + (s - 1) * (y > 0 ? 1.25 : 1); return h(x * THIRD.w * (1 + (s - 1) * 0.7), THIRD.y + y * THIRD.h * t, bulge(x * 0.98, 1) - out); }), rings = [ring(1.62, -0.06), ring(1.3, 0.035), ring(1.04, 0.02)];
  for (let r = 1; r < 3; r++) for (let i = 0; i < n; i++) { const m = (i + 1) % n; skin.patch([rings[r - 1][i], rings[r - 1][m], rings[r][m], rings[r][i]], W, ICE, h(0, THIRD.y, 0)); }
}

// The eye that kills: the ball with its light, and two heavy lids that part over it.
export class ThirdEye {
  constructor([fw, fd], ice) {
    this.group = new THREE.Group(); const p = (x, y, out = 0) => V(x * THIRD.w * fw, THIRD.y + y * THIRD.h, (bulge(x, y) - out) * fd); this.at = p; const N = 12, s = new Skin(['a']), w = { a: 1 }, back = V(0, THIRD.y, 0);
    // The ball: dark at the rim and brighter toward the middle, and a slit of a pupil.
    const oval = (k, tall = 1) => Array.from({ length: N }, (_, i) => { const a = (i + 0.5) / N * Math.PI * 2; return p(Math.cos(a) * k * 0.42, Math.sin(a) * k * tall); });
    const whole = Array.from({ length: N }, (_, i) => { const a = (i + 0.5) / N * Math.PI * 2, x = Math.cos(a); return p(x, Math.sign(Math.sin(a)) * almond(x)); }), rows = [whole, oval(0.95), oval(0.78), oval(0.45)], ink = [C(0x0d1c3c), C(0x1b4c9c), C(0x59c2ff, 1.25), C(0xc4ecff, 1.5)];
    rows.forEach((r, i) => { for (let k = 0; k < N; k++) { const m = (k + 1) % N; if (rows[i + 1]) s.patch([r[k], r[m], rows[i + 1][m], rows[i + 1][k]], w, ink[i], back); else s.patch([r[k], r[m], p(0, 0)], w, ink[i], back); } });
    this.ball = new THREE.Mesh(s.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffffff })); this.ball.material.userData.shine = true; const q = new Skin(['a']); q.patch([p(0, -0.74, 0.014), p(0.1, 0, 0.014), p(0, 0.74, 0.014), p(-0.1, 0, 0.014)], w, C(0x050a1e), back); this.pupil = new THREE.Mesh(q.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    this.cols = 10; this.rows = 4; const tris = this.cols * this.rows * 2 * 2, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tris * 9), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(tris * 9).fill(0).map((_, i) => (i % 3 === 2 ? -1 : 0)), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(tris * 9), 3));
    this.lids = new THREE.Mesh(g, ice); this.lids.castShadow = this.lids.receiveShadow = true; this.lids.frustumCulled = false; this.group.add(this.ball, this.pupil, this.lids); this.open(0, 0);
  }
  // o: 0 shut, 1 wide. power: how hard it shines, 0 to 1 and past it as it fires. The pupil thins to nothing as it charges.
  open(o, power) {
    const P = this.lids.geometry.attributes.position, K = this.lids.geometry.attributes.color, F = this.lids.geometry.attributes.normal, tone = [C(0x567fa3), C(0x4a7196), C(0x6f97b6), C(0x223c5c)]; let n = 0; const tri = (a, b, c, col) => { const f = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); for (const v of [a, b, c]) { F.setXYZ(n, f.x, f.y, f.z); P.setXYZ(n, v.x, v.y, v.z); K.setXYZ(n++, col.r, col.g, col.b); } };
    for (const up of [1, -1]) { const edge = (x) => { const a = almond(x), shut = -0.3 * a, wide = up > 0 ? (0.6 - 0.12 * Math.abs(x)) * a : -0.86 * a; return lerp(shut, wide, o); }, spot = (i, r) => { const x = (i / this.cols * 2 - 1) * 1.02, u = r / (this.rows - 1), a = almond(x / 1.02) * 1.06 * up, y = r === this.rows ? edge(x) : a + (edge(x) - a) * Math.min(1, u), fold = r === this.rows ? -0.09 : 0.035 + (up > 0 ? 0.03 : 0.02) * Math.sin(Math.min(1, u) * Math.PI) + 0.03 * (r === 1 ? 1 : 0) * o; return this.at(x, y, fold); };
      for (let i = 0; i < this.cols; i++) for (let r = 0; r < this.rows; r++) { const a = spot(i, r), b = spot(i + 1, r), c = spot(i + 1, r + 1), d = spot(i, r + 1), col = tone[r].clone().multiplyScalar(0.93 + 0.12 * ((i * 7 + r * 3) % 3) / 2); if (up > 0) { tri(a, c, b, col); tri(a, d, c, col); } else { tri(a, b, c, col); tri(a, c, d, col); } } }
    P.needsUpdate = K.needsUpdate = F.needsUpdate = true; this.ball.visible = this.pupil.visible = o > 0.02; const k = 0.75 + 0.55 * clamp01(power), hot = clamp01(power - 1); this.ball.material.color.setRGB(k + hot * 1.2, k + hot * 1.2, Math.max(0.45, k) + hot * 1.2); this.pupil.scale.x = Math.max(0.02, 1 - 0.75 * clamp01(power)); this.pupil.visible &&= power < 1;
  }
}

// The beard and mustache that go with the jaw, in the head's own measure.
export function whiskers([fw, fd]) {
  const s = new Skin(['a']), w = { a: 1 }, h = (x, y, z) => V(x * fw, y, z * fd), W = C(0xb4c5d3), S = C(0x8ba1b6), lock = (x, y, z, len, wd, a, c) => s.lock(h(x, y, z), len, wd, wd * 0.6, V(...a), w, () => c);
  for (const k of [-1, 1]) {
    lock(k * 0.05, 0.47, -1.08, 0.75, 0.13, [k * 0.7, -0.6, -0.12], W); lock(k * 0.2, 0.46, -1.04, 0.85, 0.12, [k * 0.8, -0.95, -0.02], S); // mustache, long enough to hang past the chin
    for (const [x, y, z, len, c] of [[0.88, 0.72, -0.12, 0.7, S], [0.86, 0.46, -0.3, 0.75, W], [0.78, 0.24, -0.52, 0.8, S], [0.62, 0.12, -0.76, 0.85, W], [0.36, 0.06, -0.94, 0.9, S]]) lock(k * x, y, z, len, 0.19, [k * 0.08, -1, -0.32], c); // all along the jaw
  }
  lock(0, 0.12, -1.0, 0.95, 0.22, [0, -1, -0.25], W); return s.geometry();
}
// One of the two tails the beard is tied into, in meters, hanging from its top: the upper part and the lower one, which swing a little apart.
export function tail(k) {
  const W = C(0xb4c5d3), S = C(0x879db3), R = C(0x3b3550), w = { a: 1 }, part = (rows, skip) => { const s = new Skin(['a']); const n = 7, ring = ([y, a, b, x = 0]) => ({ w, pts: Array.from({ length: n }, (_, i) => { const q = (i + (k > 0 ? 0.2 : 0.7)) / n * 6.283, r = i % 2 ? 1 : 0.8; return V(x * k + Math.cos(q) * a * r, y, Math.sin(q) * b * r); }) }); s.loft(rows.map(ring), (i, m) => (rows[i][4] ? R : m % 2 ? S : W)); return s; };
  // Wide at the top, where the two are still one beard, then narrowing to the knot.
  const up = part([[0.6, 0.85, 0.5, -0.05], [-0.1, 1.05, 0.62, 0], [-0.9, 0.86, 0.55, 0.06], [-1.7, 0.4, 0.34, 0.12, 1], [-1.75, 0.42, 0.36, 0.12, 1], [-1.98, 0.42, 0.36, 0.12, 1], [-2.02, 0.32, 0.27, 0.12], [-2.2, 0.34, 0.28, 0.12]]);
  for (const [x, y, z, l, a, c] of [[0.75, 0.2, -0.1, 1.7, 0.1, S], [0.45, 0.1, -0.5, 1.6, -0.05, W], [0.0, 0.2, -0.58, 1.8, 0.02, S], [-0.35, 0.0, -0.45, 1.5, 0.12, W], [0.85, -0.3, 0.1, 1.3, 0.02, W]]) up.lock(V(x * k, y, z), l, 0.26, 0.16, V(a * k, -1, 0.1), w, () => c); // loose locks over it, so it's hair and not a plank
  const low = part([[0.1, 0.3, 0.25, 0], [-0.55, 0.56, 0.42, 0], [-1.15, 0.42, 0.28, 0.02], [-1.5, 0.22, 0.19, 0.03]]); for (const [x, z, l] of [[-0.12, 0.05, 0.9], [0.1, -0.08, 1.15], [0.02, 0.1, 0.7]]) low.lock(V(x, -1.3, z), l, 0.15, 0.1, V(x * 0.6, -1, z), w, () => (l > 1 ? W : S)); return { up: up.geometry(), low: low.geometry(), knee: V(0.12 * k, -2.05, 0) };
}
