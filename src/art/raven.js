// The raven on her left shoulder. Black, with black eyes, and the left one turns red with giants about. Mike: "It would be a real raven."
import { THREE, V, clamp, clamp01, dir, lerp, rng } from '../math.js';
import { Skin } from './body.js';
import { poly } from './look.js';
import { glow } from './runes.js';

export const RAVEN = { on: false, size: 0.5, near: 55, far: 65, perch: 0.066 }; // `near`: how close a giant is before the eye turns red, `far` before it's black again. `perch`: how far over her left shoulder's joint he stands. `on`: whether he's there at all, with his pad and his sounds. Mike, 12-31: "Let's just take the raven off the shoulder for now", "don't delete the asset"
const CLEAR = 0.27; // from the middle of her head to the middle of him
const SIDES = ['L', 'R'], N = 9, INNER = 4, TAIL = 5; // nine feathers in a wing, the first four behind the forearm
const BONES = ['feet', 'body', 'head', 'jaw', ...Array.from({ length: TAIL }, (_, i) => 'tail' + i), ...SIDES.flatMap((s) => ['up' + s, 'fore' + s, 'hand' + s, ...Array.from({ length: N }, (_, i) => s + i)])];
const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); }, C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k), mix = (a, b, t) => a.clone().lerp(b, t);
const INK = 0x20263a, SHEEN = 0x35406a, DARK = 0x141826, BEAK = 0x2a2c36, HORNY = 0x3a3b45;
const BODY_AT = V(0, 0.29, 0), NECK = V(0, 0.155, -0.155), SHOULDER = V(0.115, 0.075, -0.085); // the neck and the shoulders are measured from the middle of the body

function sculpt() {
  const s = new Skin(BONES);
  const oval = (c, along, w, h, n = 8) => { const d = dir(along), x = V(1, 0, 0), u = x.clone().cross(d).normalize(); return Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * Math.PI * 2; return c.clone().addScaledVector(x, Math.cos(a) * w).addScaledVector(u, Math.sin(a) * h); }); };
  const rand = rng(5), shade = (c, by = 0.12) => C(c, 1 - by + rand() * by * 2), W = { body: 1 }, H = { head: 1 };
  // The body, from the rump up to the neck: deep in the chest, lean behind.
  const line = [[V(0, -0.115, 0.215), 0.04, 0.035], [V(0, -0.075, 0.13), 0.092, 0.075], [V(0, -0.02, 0.02), 0.128, 0.118], [V(0, 0.045, -0.075), 0.122, 0.122], [V(0, 0.115, -0.13), 0.088, 0.09], [V(0, 0.175, -0.155), 0.07, 0.074]];
  s.loft(line.map(([c, w, h], i) => ({ w: W, pts: oval(c, (line[i + 1] || line[i])[0].clone().sub((line[i + 1] ? line[i] : line[i - 1])[0]), w, h) })), (i, k) => shade(k > 1 && k < 6 ? INK : DARK));
  // Shaggy feathers down his throat and chest, and a mantle over his back.
  const hang = (at, len, w, aim, c, on = W) => s.lock(at, len, w, 0.022, aim, on, () => shade(c));
  for (const [x, y, z, len] of [[-0.055, 0.1, -0.215, 0.13], [0.055, 0.1, -0.215, 0.13], [0, 0.125, -0.235, 0.15], [-0.03, 0.05, -0.2, 0.13], [0.035, 0.045, -0.2, 0.12]]) hang(V(x, y, z), len, 0.032, V(x * 1.5, -1, 0.18), SHEEN);
  for (const [x, z, len] of [[-0.06, -0.02, 0.16], [0.06, -0.02, 0.16], [0, 0.0, 0.2], [-0.045, 0.08, 0.15], [0.045, 0.08, 0.15]]) hang(V(x, 0.118 - (z + 0.02) * 0.75, z), len, 0.045, V(x * 0.7, -0.52, 1), INK);
  for (const k of [-1, 1]) hang(V(k * 0.05, -0.1, 0.0), 0.15, 0.046, V(k * 0.12, -1, 0.05), DARK); // the feathered tops of his legs
  // The head: a flat crown, a full nape, and that heavy beak.
  s.loft([[0.075, 0.0, 0.045, 0.05], [0.055, 0.035, 0.07, 0.072], [0.0, 0.05, 0.079, 0.079], [-0.06, 0.05, 0.066, 0.063], [-0.108, 0.042, 0.04, 0.04]].map(([z, y, w, h]) => ({ w: H, pts: oval(V(0, y, z), V(0, 0, -1), w, h) })), (i, k) => shade(k > 1 && k < 6 ? INK : DARK, 0.06));
  s.loft([{ w: H, pts: oval(V(0, -0.055, 0.01), V(0, 1, 0), 0.074, 0.078) }, { w: H, pts: oval(V(0, 0.035, 0.012), V(0, 1, 0), 0.07, 0.074) }], () => shade(DARK)); // the neck, inside the ruff
  const bill = (z, y, w, up, down, b) => ({ w: { [b]: 1 }, pts: [V(0, y + up, z), V(w, y + up * 0.35, z), V(w * 0.92, y - down, z), V(-w * 0.92, y - down, z), V(-w, y + up * 0.35, z)] });
  s.loft([bill(-0.098, 0.05, 0.031, 0.034, 0.012, 'head'), bill(-0.16, 0.051, 0.026, 0.031, 0.013, 'head'), bill(-0.215, 0.042, 0.017, 0.024, 0.014, 'head'), bill(-0.25, 0.02, 0.006, 0.014, 0.012, 'head')], (i, k) => C(k === 0 || k === 4 ? HORNY : BEAK));
  s.loft([bill(0, -0.004, 0.026, 0.012, 0.016, 'jaw'), bill(-0.07, -0.002, 0.02, 0.01, 0.013, 'jaw'), bill(-0.125, 0, 0.006, 0.006, 0.006, 'jaw')], () => C(BEAK, 0.75));
  for (const k of [-1, 1]) s.spike([V(k * 0.042, 0.1, -0.082), V(k * 0.074, 0.093, -0.02), V(k * 0.078, 0.079, -0.024), V(k * 0.05, 0.084, -0.088)], V(k * 0.067, 0.1, -0.05), H, C(INK, 1.2)); // the brow over each eye
  // One feather, from its root at 0 to its tip at 1 up Y, flat side to Z.
  const feather = (bone, w, c, thick = 0.014) => {
    const ring = (y, k, t) => ({ w: { [bone]: 1 }, pts: [V(-w * k, y, 0), V(0, y, thick * t), V(w * k, y, 0), V(0, y, -thick * t * 0.4)] }), base = [ring(0, 0.35, 1), ring(0.22, 0.95, 1), ring(0.78, 1, 0.8), ring(0.93, 0.66, 0.6)];
    s.loft(base, (i, k) => mix(shade(c, 0.06), C(SHEEN), k === 0 ? 0.35 : 0), { capEnd: false }); s.spike(base[3].pts, V(0, 1, 0), { [bone]: 1 }, C(c));
  };
  for (let i = 0; i < TAIL; i++) feather('tail' + i, 0.036, i % 2 ? INK : DARK);
  for (const q of SIDES) {
    for (let i = 0; i < N; i++) feather(q + i, i < INNER ? 0.046 : 0.036, i % 2 ? INK : mix(C(INK), C(SHEEN), 0.4).getHex());
    // The arm under them, thick at the shoulder.
    const limb = (bone, r) => s.loft(r.map(([y, w, t]) => ({ w: { [bone]: 1 }, pts: Array.from({ length: 6 }, (_, i) => { const a = i / 6 * Math.PI * 2; return V(Math.cos(a) * w, y, Math.sin(a) * t); }) })), (i, k) => shade(k < 3 ? SHEEN : INK, 0.08));
    limb('up' + q, [[-0.15, 0.03, 0.02], [0.2, 0.062, 0.034], [1.05, 0.05, 0.03]]); limb('fore' + q, [[-0.06, 0.045, 0.028], [0.4, 0.062, 0.032], [1.06, 0.046, 0.026]]); limb('hand' + q, [[-0.08, 0.044, 0.026], [0.5, 0.04, 0.022], [1.1, 0.014, 0.01]]);
  }
  // His feet hold on to her: three toes over the front, one behind.
  const F = { feet: 1 };
  for (const k of [-1, 1]) { const x = k * 0.05; s.loft([{ w: F, pts: oval(V(x, 0.015, 0), V(0, 1, 0), 0.014, 0.014, 5) }, { w: F, pts: oval(V(x, 0.17, 0.02), V(0, 1, 0), 0.013, 0.013, 5) }], () => C(BEAK)); for (const [a, l] of [[-0.45, 0.085], [0, 0.1], [0.45, 0.085], [Math.PI, 0.07]]) { const d = V(Math.sin(a), 0, -Math.cos(a)), o = V(x, 0.018, 0), r = V(-d.z, 0, d.x); s.spike([o.clone().addScaledVector(r, 0.014), o.clone().add(V(0, 0.018, 0)), o.clone().addScaledVector(r, -0.014), o.clone().add(V(0, -0.012, 0))], o.clone().addScaledVector(d, l).add(V(0, -0.035, 0)), F, C(HORNY)); } }
  return s.geometry();
}

// An eye is a black bead that can light up, in any color.
const bead = () => new THREE.ShaderMaterial({ transparent: true, blending: THREE.NoBlending, uniforms: { color: { value: new THREE.Color() }, on: { value: 0 } }, vertexShader: 'varying vec3 vN, vP; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vP = p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: 'uniform vec3 color; uniform float on; varying vec3 vN, vP; void main() { vec3 n = normalize(vN); float f = clamp(dot(n, normalize(-vP)), 0.0, 1.0), spark = smoothstep(0.93, 0.97, dot(n, normalize(vec3(0.35, 0.75, 0.55)))); gl_FragColor = vec4(mix(vec3(0.008, 0.009, 0.013), mix(color, vec3(1.0), 0.16 * f * f), on) + spark * 0.6 * (1.0 - on), 1.0 - 0.6 * on);\n#include <colorspace_fragment>\n}' });
// The leather shoulder pad he stands on, with its top at 0. It turns with her chest, and so do his feet, so they never leave it. Mike: "The raven is floating. Maybe make her shoulders broader or something".
function pad() {
  const s = new Skin(['a']), W = { a: 1 }, ring = (y, rx, rz, x = 0, out = 0) => ({ w: W, pts: Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2, c = Math.cos(a); return V(x + c * rx, y - out * Math.max(0, -c), Math.sin(a) * rz); }) }), HIDE = 0x6b4327, EDGE = 0xb98a3c;
  s.loft([ring(-0.112, 0.086, 0.098, -0.006, 0.035), ring(-0.1, 0.092, 0.104, -0.006, 0.035)], () => C(EDGE)); s.loft([ring(-0.1, 0.088, 0.1, -0.006, 0.035), ring(-0.055, 0.083, 0.096, -0.002, 0.012), ring(-0.018, 0.066, 0.08), ring(0, 0.046, 0.058)], (i, k) => C(HIDE, k % 2 ? 1 : 0.86)); s.loft([ring(-0.062, 0.088, 0.101, -0.003, 0.014), ring(-0.05, 0.086, 0.099, -0.002, 0.011)], () => C(HIDE, 0.62));
  const m = new THREE.Mesh(s.geometry(), poly()); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
}
const RED = new THREE.Color(1, 0.05, 0.02), up = V(0, 1, 0);
let shared = null;

export class Raven {
  constructor(art) {
    this.art = art; this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; art.group.add(this.root); this.pad = pad(); art.group.add(this.pad); shared = shared || { bird: sculpt(), eye: new THREE.IcosahedronGeometry(1, 2) };
    this.bones = {}; const bones = BONES.map((n) => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; this.root.add(b); this.bones[n] = b; return b; }); this.skin = poly({ rim: 0.8 });
    this.mesh = new THREE.SkinnedMesh(shared.bird, this.skin); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; /* drawn after her */ this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4()); this.root.add(this.mesh);
    this.eyes = [-1, 1].map((k) => { const m = new THREE.Mesh(shared.eye, bead()); m.position.set(k * 0.066, 0.07, -0.052); m.scale.set(0.012, 0.019, 0.019); const halo = new THREE.Mesh(glow(), new THREE.MeshBasicMaterial({ userData: { shine: true }, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); halo.position.set(k * 0.088, 0.07, -0.056); m.renderOrder = 4; halo.renderOrder = 5; const socket = new THREE.Mesh(shared.eye, new THREE.MeshBasicMaterial({ color: 0x050508 })); socket.position.set(k * 0.063, 0.07, -0.052); socket.scale.set(0.01, 0.03, 0.03); socket.renderOrder = 3; /* black round the eye, so it stands out */ this.bones.head.add(m, halo, socket); return { m, halo, on: 0 }; });
    this.t = 0; this.red = false; this.lean = V(); this.sway = V(); this.spread = 0; this.duck = 0; this.look = { yaw: 0, tilt: 0, nod: 0, to: [0, 0, 0], wait: 1 }; this.rand = rng(11); this.fresh = true; this.mood = { near: Infinity, way: null }; this.onSound = null; this.calm = 20;
  }
  reset() { this.fresh = true; this.red = false; this.calm = 20; this.startle = this.duck = 0; this.lean.set(0, 0, 0); this.sway.set(0, 0, 0); }
  // `mood`: how far the nearest giant is and which way.
  update(p, rot, dt, eye) {
    this.root.visible = this.pad.visible = RAVEN.on; if (!RAVEN.on) return;
    const { bones: hers, bind } = this.art.body, m = this.mood, step = Math.min(dt, 0.1), rand = this.rand; this.t += dt; const toward = (k) => 1 - Math.exp(-k * step);
    // Where he stands: on top of her left shoulder, turned with her chest but holding himself level, as birds do.
    const chest = hers.chest.matrix, arm = this.art.joints, lift = arm ? smooth((arm.elbowL.y - arm.shoulderL.y) / 0.16) : 0, at = V(-0.17, bind.chest.y - bind.waist.y + 0.03, 0).applyMatrix4(chest);
    const q = new THREE.Quaternion(), hold = new THREE.Vector3(); chest.decompose(new THREE.Vector3(), q, hold); const planted = q.clone(); // the pad goes some of the way with her upper arm, so it sits over the top of it
    if (arm) { const down = V(0, -1, 0).applyQuaternion(q), way = arm.elbowL.clone().sub(arm.shoulderL).normalize(), a = down.angleTo(way); if (a > 1e-3) planted.premultiply(new THREE.Quaternion().setFromAxisAngle(down.clone().cross(way).normalize(), Math.min(0.28 * a, 0.24) * (1 - lift))); at.copy(arm.shoulderL).addScaledVector(V(0, 1, 0).applyQuaternion(planted), RAVEN.perch + 0.025 * lift); }
    if (arm && arm.skullAt) { const d = at.clone().add(V(0, 0.12, 0)).sub(arm.skullAt), l = d.length(); if (l < CLEAR) at.addScaledVector(d, Math.min(0.05, CLEAR - l) / l); } // her helmet pushes him out
    this.pad.matrix.compose(at, planted, V(0.92, 0.8, 0.9)); const world = rot.clone().multiply(q), tip = up.clone().applyQuaternion(world), off = tip.angleTo(up), fix = Math.min(off, 0.5) * (1 - smooth((off - 1.2) / 0.9)); // past that he goes over with her
    const level = off > 1e-3 ? new THREE.Quaternion().setFromAxisAngle(tip.clone().cross(up).normalize(), fix) : new THREE.Quaternion(); q.copy(rot.clone().invert().multiply(level).multiply(world));
    // What throws him about: how her speed changes, and how fast she turns over.
    if (this.fresh || dt > 0.12 || !this.was) { this.was = p.vel.clone(); this.wasTip = tip.clone(); this.fresh = false; }
    const push = step > 0 ? p.vel.clone().sub(this.was).divideScalar(step) : V(), turning = step > 0 ? tip.angleTo(this.wasTip) / step : 0; this.was.copy(p.vel); this.wasTip.copy(tip); const back = q.clone().premultiply(rot).invert(), shove = push.clone().applyQuaternion(back).clampLength(0, 160);
    this.sway.addScaledVector(shove, -0.0065 * Math.min(1, step * 60)); this.sway.addScaledVector(this.lean, -170 * step).multiplyScalar(Math.exp(-13 * step)); this.lean.addScaledVector(this.sway, step * 8).clampLength(0, 0.6); // a stiff spring
    const speed = p.vel.length(), wind = smooth((speed - 7) / 16), still = 1 - smooth(speed / 3), over = smooth((turning - 3.5) / 4), falling = p.grounded ? 0 : smooth((-p.vel.y - 9) / 14) * 0.25, jolt = smooth((shove.length() - 45) / 90);
    this.startle = Math.max((this.startle || 0) - step * 2.6, jolt, over);
    this.duck = lerp(this.duck, wind * (1 - 0.8 * this.startle), toward(9)); // his wings stay folded, always. Mike: "I think we shouldn't have the bird flap his wings ever."
    this.root.matrix.compose(at, q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.3 * (1 - wind) + 0.12, 0))), V(1, 1, 1).multiplyScalar(RAVEN.size));
    const root = q; // `multiply` above left his own way round in it
    // His body over his feet: upright at rest, flat and low in the wind.
    const breath = Math.sin(this.t * 2.4) * 0.006 * still, B = this.bones, pitch = lerp(0.36, -0.12, this.duck) + 0.2 * this.startle + clamp(this.lean.z, -0.4, 0.4), roll = clamp(-this.lean.x, -0.5, 0.5), low = 0.075 * this.duck + clamp(-this.lean.y * 0.12, -0.03, 0.07) - 0.02 * this.startle;
    const body = new THREE.Matrix4().compose(BODY_AT.clone().add(V(-roll * 0.12, breath - low, 0.02 * this.duck)), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, 0, roll, 'YXZ')), V(1, 1 + breath, 1)); B.body.matrix.copy(body); B.feet.matrix.makeRotationFromQuaternion(root.clone().invert().multiply(planted.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.3 * (1 - wind) + 0.12, 0)))));
    this.art.strands.keep = { at: BODY_AT.clone().add(V(0, 0.06, -0.02)).applyMatrix4(this.root.matrix), r: 0.115 }; // her braid and scarf go round him
    this.gaze(step, wind, m, still); const L = this.look, neck = NECK.clone().add(V(0, -0.035 * this.duck, -0.03 * this.duck)).applyMatrix4(body);
    B.head.matrix.compose(neck, new THREE.Quaternion().setFromEuler(new THREE.Euler(L.nod - 0.1 * this.duck + 0.25 * pitch * this.duck, L.yaw, L.tilt + roll * 0.2, 'YXZ')), V(1, 1, 1));
    this.gape = lerp(this.gape || 0, this.croak > 0.1 ? 0.55 : this.startle > 0.6 ? 0.4 : 0, toward(18)); B.jaw.matrix.compose(V(0, 0.03, -0.098), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.04 - this.gape, 0, 0)), V(1, 1, 1)).premultiply(B.head.matrix);
    // The tail closes to a wedge, and fans out to steer when he's thrown about.
    this.spread = lerp(this.spread, this.startle, toward(10)); const pose = (bone, root, way, out, long) => { const y = way.clone().normalize(), z = out.clone().addScaledVector(y, -out.dot(y)).normalize(), x = y.clone().cross(z); B[bone].matrix.makeBasis(x, y.multiplyScalar(long), z).setPosition(root).premultiply(body); };
    for (let i = 0; i < TAIL; i++) { const a = (i - 2) * lerp(0.07, 0.3, this.spread), s = Math.abs(i - 2); pose('tail' + i, V((i - 2) * 0.014, -0.1 + s * -0.004, 0.17), V(Math.sin(a), -0.5 - 0.12 * this.duck + 0.3 * this.startle + 0.03 * Math.sin(this.t * 21) * this.duck, Math.cos(a)), up, 0.36 - s * 0.022); }
    this.wings(pose);
    this.light(dt, eye, m);
  }
  // A bird's head doesn't drift. It snaps to a new place and stays there.
  gaze(dt, wind, m, still) {
    const L = this.look, r = this.rand; L.wait -= dt;
    if (this.startle > 0.4 || wind > 0.7) { L.to = [0.0, 0, 0]; L.wait = Math.min(L.wait, 0.4); }
    else if (L.wait <= 0) { L.wait = lerp(0.5, 0.35, wind) + r() * (this.red ? 0.9 : 1.7); L.on = false; const pick = L.pick = r(), far = 1 - 0.6 * wind; L.to = pick < 0.42 ? [far * (0.7 + 0.7 * r()), 0.1 * (r() - 0.5), 0.12 * (r() - 0.4)] : pick < 0.68 ? [-far * (0.35 + 0.35 * r()), 0, 0.1 * (r() - 0.5)] : pick < 0.86 ? [0.35 * (r() - 0.5), 0.38 * (r() > 0.5 ? 1 : -1) * still, 0] : [0.3 * r(), 0, -0.35 * still]; }
    if (this.red && m.way && this.startle < 0.4 && (L.fresh || L.wait > 0 && !L.on && L.pick < 0.55)) { L.on = true; L.fresh = false; L.to = [clamp(m.way, -0.5, 1.25), 0.06, 0]; } // most looks are at the giant
    const k = 1 - Math.exp(-26 * dt); L.yaw = lerp(L.yaw, L.to[0], k); L.tilt = lerp(L.tilt, L.to[1], k); L.nod = lerp(L.nod, L.to[2], k);
  }
  // The wings lie along his back with their tips crossed over the tail, and the ends of the long feathers tremble in the wind.
  wings(pose) {
    for (const [n, q] of SIDES.entries()) {
      const k = n ? 1 : -1, P = (x, y, z) => V(x * k, y, z), S = P(SHOULDER.x, SHOULDER.y, SHOULDER.z), elbow = P(0.135, -0.03, 0.045), wrist = P(0.13, 0.03, -0.095), hand = P(0.128, -0.045, 0.045), out = P(1, 0.35, 0).normalize();
      for (const [b, a, c] of [['up', S, elbow], ['fore', elbow, wrist], ['hand', wrist, hand]]) pose(b + q, a, c.clone().sub(a), out, c.distanceTo(a));
      for (let i = 0; i < N; i++) {
        const inner = i < INNER, u = inner ? (i + 0.4) / INNER : (i - INNER + 0.5) / (N - INNER), root = (inner ? elbow.clone().lerp(wrist, u) : wrist.clone().lerp(hand, u)).addScaledVector(out, 0.006 * (N - i));
        pose(q + i, root, P(-0.13 - 0.02 * i, -0.52 - (inner ? 0.05 * (INNER - i) : 0) + (inner ? 0 : 0.03 * this.duck * Math.sin(this.t * 19 + i * 1.3 + n)), 1), out, inner ? 0.27 : 0.3 + 0.022 * (i - INNER));
      }
    }
  }
  // The light in his left eye.
  light(dt, eye, m) {
    const saw = this.red; this.red = m.near < (this.red ? RAVEN.far : RAVEN.near); if (this.red && !saw) { this.look.fresh = true; if (this.calm >= 12 && this.onSound) { this.onSound({ type: 'croak' }); this.croak = 0.4; } } this.calm = this.red ? 0 : this.calm + dt; this.croak = Math.max(0, (this.croak || 0) - dt);
    const e = this.eyes[0], back = this.art.group.quaternion.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(this.root.matrix.clone().multiply(this.bones.head.matrix)))).invert();
    e.on = lerp(e.on, this.red ? 0.85 : 0, 1 - Math.exp(-12 * dt)); e.m.material.uniforms.on.value = e.on; e.m.material.uniforms.color.value.copy(RED); for (const k of this.eyes) k.halo.visible = k.on > 0.02; e.halo.scale.setScalar(0.03 + 0.0527 * e.on); e.halo.material.color.copy(RED).multiplyScalar(0.9 * e.on); e.halo.quaternion.copy(back).multiply(eye || new THREE.Quaternion());
  }
}
