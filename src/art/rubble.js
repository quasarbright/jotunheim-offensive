// What's left of her when the ice she's in breaks: heavy lumps that keep her speed, land, hop, roll and scatter over the snow, then stay where they stop.
// Mike: "not explode, but like shatter and fall and scatter a little bit ... like you dropped a bag of marbles on the floor ... but not that crazy. More friction than that."
import { THREE, V, clamp01, rng } from '../math.js';
import { poly } from './look.js';
import { SOLID } from '../world.js';

export const RUBBLE = { sizes: [[8, 0.29, 0.41], [18, 0.17, 0.28], [14, 0.09, 0.15]], fall: 22, hop: 0.34, grip: 9, drag: 1, side: 0.9, stop: 0.35, floor: 0.4, turn: 15 };
export const HER = [0x9d5cae, 0x74428a, 0x566386, 0xffb48a, 0xe0b65f, 0xf3eee4, 0x7a4e38]; // her jacket, pants, skin, hair, fur and boots


// A lump with flat faces, about 1 from the middle to a corner.
function lump(seed) {
  const r = rng(seed), g = new THREE.IcosahedronGeometry(1, 0), P = g.attributes.position, far = new Map(), c = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const v = V().fromBufferAttribute(P, i), key = v.toArray().map((x) => x.toFixed(2)).join(), k = far.get(key) ?? 0.72 + 0.42 * r(); far.set(key, k); P.setXYZ(i, v.x * k, v.y * k * 0.86, v.z * k); }
  for (let i = 0; i < P.count; i += 3) c.fill(0.86 + 0.24 * r(), i * 3, i * 3 + 9); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}

export class Rubble {
  // `on.tap(at, hard, r)`: a piece knocks on something. `on.roll(from, to, r)`: a big one plows the snow.
  // `most`: how many pieces can lie about at once.
  constructor(scene, on = {}, most = 0) {
    this.on = on; this.list = []; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.c = new THREE.Color();
    const n = this.most = most || RUBBLE.sizes.reduce((a, [k]) => a + k, 0), skin = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x2f7fb4, emissiveIntensity: 0.55, vertexColors: true, flatShading: true, transparent: true, opacity: 0.86 }), solid = poly({ rim: 0.4 });
    this.kinds = [3, 8, 14].map((seed) => { const g = lump(seed); return [skin, solid].map((mat) => { const q = new THREE.InstancedMesh(g, mat, n); q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); q.frustumCulled = false; q.castShadow = true; q.receiveShadow = mat === solid; q.count = 0; scene.add(q); return q; }); });
  }
  // `at` her middle, `vel` how fast she was going when she broke, `rot` how she stood.
  shatter(world, at, vel, rot, random = Math.random) {
    this.clear(); this.world = world; const hit = Math.min(1, Math.max(Math.abs(vel.y) / 26, Math.hypot(vel.x, vel.z) / 34)), few = (a, b) => a + (b - a) * random();
    for (const [i, [n, lo, hi]] of RUBBLE.sizes.entries()) for (let j = 0; j < n; j++) {
      const r = few(lo, hi), a = random() * 6.283, w = Math.sqrt(random()), off = V(Math.cos(a) * w * 0.55, few(-0.8, 1.05), Math.sin(a) * w * 0.5).applyQuaternion(rot), p = at.clone().add(off), way = off.clone().setY(0); if (way.lengthSq() < 0.01) way.set(Math.cos(a), 0, Math.sin(a)); way.normalize();
      const wall = world.raycast(at, off.clone().normalize(), off.length() + r, SOLID); if (wall) p.copy(at).addScaledVector(off.normalize(), Math.max(0, wall.dist - r));
      const v = vel.clone().multiplyScalar(few(0.72, 1.06)); v.y = Math.min(v.y, 0) * 0.5; v.addScaledVector(way, few(0.6, 1.7) * (1 + 1.7 * hit)); v.y += few(0, 1.4); // the fall itself throws them apart, nothing blows up
      this.list.push({ p, v, r, i, kind: Math.floor(random() * 3), size: V(few(0.8, 1.1), few(0.75, 1), few(0.85, 1.2)).multiplyScalar(r * 1.12), q: new THREE.Quaternion().setFromAxisAngle(V(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), random() * 6), axis: V(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), spin: few(2, 7), rolls: false, still: false, taps: 0, wait: 0, grip: few(0.75, 1.35) * (i === 2 ? 1.5 : 1), color: [0xa9e2f8, 0x8fd0ee, 0xc9effc, 0x7cc3e6][Math.floor(random() * 4)], core: i < 2 && random() < 0.6 ? HER[Math.floor(random() * 7)] : i === 2 && random() < 0.3 ? HER[Math.floor(random() * 7)] : null });
    }
  }
  // Any other lumps, each with where it is, how fast it goes, its size and colors. The oldest make room. `last`: how long one lies there once it's still.
  add(world, lumps, random = Math.random) {
    const few = (a, b) => a + (b - a) * random(), any = () => V(random() - 0.5, random() - 0.5, random() - 0.5).normalize(); this.world = world;
    for (const { p, v, r, i, color, core = null, fall, spin = few(2, 8), last = few(5, 8) } of lumps) this.list.push({ p, v, r, i, kind: Math.floor(random() * 3), size: V(few(0.8, 1.1), few(0.8, 1.15), few(0.85, 1.2)).multiplyScalar(r * 1.12), q: new THREE.Quaternion().setFromAxisAngle(any(), random() * 6), axis: any(), spin, rolls: false, still: false, taps: 0, wait: 0, grip: few(0.75, 1.35) * (i === 2 ? 1.5 : 1), color, core, fall, last });
    if (this.list.length > this.most) this.list.splice(0, this.list.length - this.most);
  }
  step(dt, random = Math.random) {
    for (const o of this.list) {
      if (o.still) { if (o.last !== undefined) o.last -= dt; continue; } const { p, v } = o, from = p.clone(); o.wait -= dt; v.y -= (o.fall || RUBBLE.fall) * dt;
      const go = v.clone().multiplyScalar(dt), far = go.length(), wall = far > 1e-6 && Math.hypot(v.x, v.z) > 1 ? this.world.raycast(p, V(v.x, 0, v.z).normalize(), Math.hypot(go.x, go.z) + o.r, SOLID) : null;
      if (wall && v.dot(wall.normal) < 0) { const hard = -v.dot(wall.normal); v.addScaledVector(wall.normal, 1.32 * hard); this.tap(o, hard); go.copy(v).multiplyScalar(dt); }
      p.add(go); const down = v.y <= 0 ? this.world.raycast(p.clone().setY(p.y - go.y + 0.05), V(0, -1, 0), o.r + 0.05 - go.y + RUBBLE.floor, SOLID) : null, floor = down ? down.point.y + (down.normal.y > 0.95 && down.point.y < 0.2 ? RUBBLE.floor : 0.12) + o.r * 0.62 : -1; o.rolls = false;
      if (down && p.y <= floor) {
        p.y = floor; const n = down.normal, into = -v.dot(n); v.addScaledVector(n, into);
        if (into > 1.6) { const fast = Math.hypot(v.x, v.z), a = random() * 6.283; v.addScaledVector(n, into * RUBBLE.hop * (0.6 + 0.8 * random())); const k = Math.min(2.4, into * 0.16 + fast * 0.08) * RUBBLE.side; v.x = v.x * 0.88 + Math.cos(a) * k; v.z = v.z * 0.88 + Math.sin(a) * k; this.tap(o, into); } // it has corners, so each hop goes a little to one side
        else { const s = v.length(), left = Math.max(0, s - (RUBBLE.grip * o.grip + RUBBLE.drag * s) * dt); o.rolls = true; if (left < RUBBLE.stop && n.y > 0.8) { o.still = true; v.set(0, 0, 0); } else v.multiplyScalar(left / Math.max(s, 1e-6)); }
        const s = Math.hypot(v.x, v.z); if (s > 0.1) { o.axis.set(v.z / s, 0, -v.x / s); o.spin = Math.min(RUBBLE.turn, s / o.r * 0.8); } if (o.i === 0 && this.on.roll && down.point.y < 0.2) this.on.roll(from, p, o.r);
      }
      if (p.y < -5) o.still = true; if (!o.still) o.q.premultiply(this.q.setFromAxisAngle(o.axis, o.spin * dt)).normalize();
    }
  }
  tap(o, hard) { if (hard < 1.6 || o.wait > 0 || o.taps > 4) return; o.taps++; o.wait = 0.07; if (this.on.tap) this.on.tap(o.p, hard, o.r); }
  update(dt, eye) {
    if (!this.list.length) return; this.list = this.list.filter((o) => !(o.last <= 0)); for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 60) this.step(Math.min(left, 1 / 60)); const n = this.kinds.map(() => [0, 0]);
    for (const o of this.list) { const near = clamp01((o.p.distanceTo(eye) - 1) / 1.5) * (o.last < 0.6 ? clamp01(o.last / 0.6) : 1), draw = (at, size, color) => { const q = this.kinds[o.kind][at], i = n[o.kind][at]++; q.setMatrixAt(i, this.m.compose(o.p, o.q, size)); q.setColorAt(i, this.c.set(color)); }; const s = o.size.clone().multiplyScalar(near); if (o.i === 2 && o.core) draw(1, s, o.core); else { draw(0, s, o.color); if (o.core) draw(1, s.clone().multiplyScalar(0.62), o.core); } }
    this.kinds.forEach((k, a) => k.forEach((q, b) => { q.count = n[a][b]; q.instanceMatrix.needsUpdate = q.instanceColor.needsUpdate = true; }));
  }
  // Where the big ones are, for the camera.
  middle() { const big = this.list.filter((o) => o.i === 0); return big.length ? big.reduce((a, o) => a.add(o.p), V()).divideScalar(big.length) : null; }
  clear() { this.list = []; for (const k of this.kinds) for (const q of k) q.count = 0; }
}
