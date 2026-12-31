// Loose pieces: chips and blocks of ice that tumble and settle, and bright meltwater that sprays and splats.
import { THREE, V, clamp01, lerp, dir, rng } from '../math.js';
import { Skin } from './body.js';
import { poly } from './look.js';
import { GLASS } from './finish.js';
import { smoke, halo, flicker } from './pulverized.js';
import { RANK } from '../config.js';
import { Bump } from './bump.js';
import { LIMB } from './limb.js';

// A chunk of broken ice: an uneven crystal, never a neat cube.
function chunk() {
  const s = new Skin(['a']), w = { a: 1 }, r = rng(5), at = (n, y, q, t) => Array.from({ length: n }, (_, i) => { const a = (i + t) / n * 6.2832, k = q * (0.7 + r() * 0.5); return V(Math.cos(a) * k, y + (r() - 0.5) * 0.28, Math.sin(a) * k); });
  s.loft([at(5, -0.42, 0.34, 0), at(5, 0.02, 0.6, 0.25), at(5, 0.46, 0.22, 0.6)].map((pts) => ({ pts, w })), (i, k) => new THREE.Color().setScalar(0.86 + ((i * 2 + k) % 3) * 0.11)); return s.geometry();
}
// A long splinter: a crooked triangle in the middle, a point at each end.
function splinter() {
  const s = new Skin(['a']), w = { a: 1 }, mid = [V(-0.5, 0.05, -0.2), V(0.45, -0.1, -0.3), V(0.1, 0.1, 0.5)]; s.spike(mid, V(0.12, 0.62, 0), w, new THREE.Color(1.08, 1.08, 1.08)); s.spike(mid, V(-0.1, -0.5, 0.05), w, new THREE.Color(0.84, 0.88, 0.92)); return s.geometry();
}
// A drop: a little round gem, light on top.
function drop() { const g = new THREE.IcosahedronGeometry(0.5, 1), p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i += 3) { const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3; c.fill(0.9 + 0.35 * y - 0.25 * x, i * 3, i * 3 + 9); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
const BREAKS = 6; // a chunk that comes down faster than this breaks on the ground too. Slower ones settle in the snow
// What a kill throws about must not hide the next giant. Mike: "sometimes it's hard to see enemies through the kill effects", "the explosions end up cluttering the screen sometimes".
// A `lane` runs from the camera to a giant that's still alive: once the burst has had its moment, small bits in one shrink and big pieces melt away. All in real seconds, or slow motion would keep them there.
export const LANES = { most: 5, far: 90, moment: 0.22, melt: 0.28, big: 0.3, under: 0.65 }; // big: a piece this wide for how far it is fills too much of the view wherever it is, after `under` seconds
export const EFFECT = 0.5; // drawn after the town and before the red shapes, so those show through it (seen.js)
// How far `p` is from the line from `eye` to `to`, or Infinity if it's behind either end.
const off = (p, eye, to) => { const x = to.x - eye.x, y = to.y - eye.y, z = to.z - eye.z, a = p.x - eye.x, b = p.y - eye.y, c = p.z - eye.z, k = (a * x + b * y + c * z) / Math.max(x * x + y * y + z * z, 1e-6); return k <= 0 || k > 0.97 ? Infinity : Math.hypot(a - x * k, b - y * k, c - z * k); };
export const covers = (p, r, eye, to) => off(p, eye, to) < r;
// 1 clear of every lane, down to `least` in the middle of one.
export const aside = (p, eye, lanes, r, least = 0.12) => { let k = 1; for (const l of lanes) for (const to of l) k = Math.min(k, least + (1 - least) * clamp01((off(p, eye, to) - r) / 1.6)); return k; };
const SNOWTOP = 0.44; // small things come to rest on top of the snow
const DROP = drop(), BLOCK = chunk(), SPLINTER = splinter(), UP = V(0, 1, 0);

export class Pieces {
  // wet: drops that stretch as they fly and flatten where they land. Otherwise solid blocks.
  constructor(scene, n, wet, shape = BLOCK) {
    this.n = n; this.i = 0; this.wet = wet; this.list = Array.from({ length: n }, () => ({ life: 0 })); this.mesh = new THREE.InstancedMesh(shape, wet ? new THREE.MeshBasicMaterial({ vertexColors: true }) : poly({ rim: 0.5, near: true }), n); if (!wet) this.mesh.material.userData.near.value = 2.4; /* a chip right at the lens would cover her */;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.mesh.frustumCulled = false; this.mesh.castShadow = !wet; this.mesh.receiveShadow = !wet; this.mesh.count = 0; this.mesh.renderOrder = EFFECT; scene.add(this.mesh); this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.c = new THREE.Color(); this.from = V(); this.bump = null;
  }
  // Solid ice breaks on whatever it hits: `broke(point, normal, v, size)`.
  breaks(bump, broke) { this.bump = bump; this.broke = broke; return this; }
  add(p, v, { size = V(0.3, 0.3, 0.3), life = 2, color = 0xffffff, drop = 22, spin = 8, bounce = 0.32, carry = null, grow = 0, aim = null, bit = false }) { const r = () => Math.random() - 0.5; Object.assign(this.list[this.i = (this.i + 1) % this.n], { p: p.clone(), v: v.clone(), size: size.clone(), life, max: life, color, drop, bounce, carry: carry && carry.clone(), axis: V(r(), r(), r() + 0.01).normalize(), angle: Math.random() * 6, spin: (0.4 + Math.random()) * spin, down: false, bit, grow, age: 0, seen: 0, aim: aim && aim.clone(), root: p.clone() }); }
  // `carry` is speed kept from you, so those pieces stay around you. `grow` pieces first shoot out along `aim` like crystals.
  update(dt, eye, lanes = [], real = dt) {
    let live = 0;
    for (const o of this.list) {
      if (o.life <= 0) continue; o.life -= dt; o.age += dt; o.seen += real; if (o.life <= 0) continue;
      const clear = lanes.length && o.seen > LANES.moment ? 1 + (aside(o.p, eye, lanes, 0.5) - 1) * clamp01((o.seen - LANES.moment) / LANES.melt) : 1;
      if (o.age < o.grow) { const g = 1 - (1 - clamp01(o.age / 0.09)) ** 3; this.q.setFromUnitVectors(UP, o.aim); const far = clear * clamp01((o.root.distanceTo(eye) - 3) / 9), l = o.size.y * far * g; this.m.compose(o.p.copy(o.root).addScaledVector(o.aim, l * 0.45), this.q, V(o.size.x * far, Math.max(0.01, l), o.size.z * far)); /* small near the lens, so the star never hides what is ahead */ this.mesh.setMatrixAt(live, this.m); this.mesh.setColorAt(live, this.c.set(o.color)); live++; continue; }
      const rest = SNOWTOP + (this.wet ? 0.03 : Math.min(o.size.x, o.size.y, o.size.z) * 0.42);
      const from = this.bump && !o.down && !o.bit ? this.from.copy(o.p) : null;
      if (!o.down) { o.v.y -= o.drop * dt; o.p.addScaledVector(o.v, dt); if (o.carry) o.p.addScaledVector(o.carry.multiplyScalar(Math.exp(-0.9 * dt)), dt); o.angle += o.spin * dt; if (from) { const met = o.p.y < rest && o.v.y < -BREAKS ? { point: o.p.clone().setY(rest), normal: UP } : this.bump.hit(from, o.p); if (met) { o.life = 0; this.broke(met.point, met.normal, o.v, Math.cbrt(o.size.x * o.size.y * o.size.z)); continue; } } if (o.p.y < rest) { o.p.y = rest; if (this.wet || Math.abs(o.v.y) < 2.2) { o.down = true; if (this.wet) o.life = Math.min(o.life, 1.1); } else { o.v.y *= -o.bounce; o.v.x *= 0.6; o.v.z *= 0.6; o.spin *= 0.5; } } }
      const end = clamp01(o.life / (this.wet ? 0.7 : 1)), s = o.size.clone().multiplyScalar(clear * (o.down ? 1 : 0.02 + 0.98 * clamp01((o.p.distanceTo(eye) - 1.5) / 4.5))); // never a block in your face
      if (this.wet && o.down) { this.q.setFromAxisAngle(UP, o.angle); this.m.compose(o.p, this.q, V(s.x * 2.6 * end, 0.04, s.x * 2.2 * end)); }
      else if (this.wet) { const l = o.v.length(); this.q.setFromUnitVectors(UP, o.v.clone().divideScalar(l || 1)); this.m.compose(o.p, this.q, V(s.x * end, s.y * (1 + l * 0.05), s.x * end)); }
      else { this.q.setFromAxisAngle(o.axis, o.angle); this.m.compose(o.p.clone().add(V(0, -(1 - end) * s.y * 0.9, 0)), this.q, s); } // sinks into the snow
      this.mesh.setMatrixAt(live, this.m); this.mesh.setColorAt(live, this.c.set(o.color)); live++;
    }
    this.mesh.count = live; this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { for (const o of this.list) o.life = 0; }
}


// The body's own slabs, once it has come apart: rigid pieces that fly, land and sink into the snow.
const between = (p, a, b) => { const d = b.clone().sub(a), k = clamp01(p.clone().sub(a).dot(d) / Math.max(d.lengthSq(), 1e-6)); return p.distanceTo(a.clone().addScaledVector(d, k)); }; // how far a point is from the line a to b
const FLASH = { full: 0.1, fade: 0.25 }; // seconds a piece of armor stays white after the hit that broke it, and takes to go black again
// Plain white over a piece of armor, whatever the light. Up close it's only a pale sheen, so a hit from right beside it doesn't fill the screen, and like the piece itself it melts away right at the lens.
const white = () => {
  const m = poly({ near: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), build = m.onBeforeCompile;
  m.onBeforeCompile = (s) => { build(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = vec3(1.0); diffuseColor.a *= mix(0.15, 1.0, smoothstep(2.5, 9.0, length(vViewPosition)));\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'white'; return m;
};
export class Slabs {
  constructor(scene, landed) { this.scene = scene; this.landed = landed; this.list = []; this.to = V(); this.first = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([V(), V(), V()]), white()); this.first.frustumCulled = false; scene.add(this.first); this.age = 0; } // the white is drawn once at the start, unseen, so the first armor to break doesn't make the game wait for it
  add({ geometry, material, matrix, center, r, cap }, v, spin, life = 4.6, more = {}) {
    const g = new THREE.Group(), m = new THREE.Mesh(geometry, material); g.position.copy(center); m.matrixAutoUpdate = false; m.matrix.makeTranslation(-center.x, -center.y, -center.z).multiply(matrix); m.castShadow = m.receiveShadow = true; m.renderOrder = EFFECT; g.add(m); if (cap) { const q = new THREE.Mesh(cap.geometry, cap.material); q.matrixAutoUpdate = false; q.matrix.copy(m.matrix); q.renderOrder = EFFECT; g.add(q); } this.scene.add(g);
    if (more.flash) { more.lit = new THREE.Mesh(geometry, white()); more.lit.matrixAutoUpdate = false; more.lit.matrix.copy(m.matrix); g.add(more.lit); } // armor just hit: white, then black again as it flies
    this.list.push({ g, v, r, life, axis: jit().normalize(), spin, down: false, age: 0, seen: 0, gone: 0, ...more }); if (this.list.length > 60) this.scene.remove(this.list.shift().g);
  }
  // Whether a piece hides `to` from `eye`.
  hides(eye, to) { return this.list.some((o) => o.gone < 0.6 && covers(o.g.position, o.r * 0.8 * (1 - o.gone), eye, to)); }
  update(dt, eye, lanes = [], real = dt) {
    flicker(dt, eye); if (this.first.parent && (this.age += dt) > 0.5) this.scene.remove(this.first); for (const o of this.list) {
      o.life -= dt; o.age += dt; o.seen += real; const p = o.g.position;
      if (o.gone || (o.seen > LANES.moment && lanes.some((l) => l.some((to) => covers(p, o.r * 0.8 + 0.6, eye, to)))) || (o.seen > LANES.under && !o.down && o.r / Math.max(p.distanceTo(eye), 0.1) > LANES.big)) { o.gone += real / LANES.melt; if (o.gone >= 1) { o.life = 0; this.scene.remove(o.g); continue; } }
      if (o.lit) { o.lit.material.opacity = 1 - clamp01((o.age - FLASH.full) / FLASH.fade); if (o.lit.material.opacity <= 0) { o.g.remove(o.lit); o.lit.material.dispose(); o.lit = null; } } if (o.pop && o.age > o.pop) { o.life = 0; this.scene.remove(o.g); o.then(o.g.position.clone(), o.v); continue; } if (o.melt) { const k = clamp01(1 - (o.age - 0.5) / o.melt); o.g.scale.setScalar((0.25 + 0.75 * k) * (1 - o.gone * o.gone)); } if (o.gone && !o.melt) o.g.scale.setScalar(1 - o.gone * o.gone); const rest = o.melt ? o.r * (1.1 * o.g.scale.x - 0.62) : o.r * 0.5; if (o.melt && o.down) p.y = Math.min(p.y, rest); // a melting piece gets smaller and goes down into its own puddle
      if (o.slides && o.slides.left > 0) { o.slides.left -= dt; p.addScaledVector(o.slides.v, dt); o.g.visible = p.distanceTo(eye) > o.r + 0.7; continue; }
      if (o.jolt) { const k = Math.min(o.jolt.left, dt); o.jolt.left -= k; p.addScaledVector(o.jolt.v, k); if (o.jolt.left <= 0) o.jolt = null; } if (!o.down) { o.v.y -= (o.drop || 22) * dt; p.addScaledVector(o.v, dt); o.g.rotateOnWorldAxis(o.axis, o.spin * dt); if (p.y < rest) { p.y = rest; if (o.pool) { o.pool(p); o.pool = null; } if (o.breaks) { o.life = 0; this.scene.remove(o.g); o.then(p.clone(), o.v); continue; } if (o.v.y < -6) this.landed(p, o.r); if (Math.abs(o.v.y) < 5) o.down = true; o.v.set(o.v.x * 0.4, -o.v.y * 0.16, o.v.z * 0.4); o.spin *= 0.35; } }
      if (o.life < 1.3) p.y -= o.r * 1.5 * dt; if (o.hot) halo(o, eye); o.g.visible = p.distanceTo(eye) > o.r + 0.7; if (o.life <= 0) this.scene.remove(o.g);
    }
    this.list = this.list.filter((o) => o.life > 0);
  }
  // The big pieces against walls and roofs, before they move: each one breaks up there (`broke`), a head bounces off, and one that was going to go off does it now.
  wall(bump, dt, broke) {
    for (const o of this.list) {
      if (o.down || o.life <= 0) continue; const p = o.g.position, v = o.jolt ? o.jolt.v : o.v, met = bump.hit(p, this.to.copy(p).addScaledVector(v, dt).addScaledVector(v, o.r * 0.6 / Math.max(v.length(), 1))); if (!met) continue;
      if (o.pop) { o.pop = Math.min(o.pop, 1e-3); continue; } if (o.whole) { if (met.normal && v.dot(met.normal) < 0) { o.jolt = null; o.v.addScaledVector(met.normal, -1.3 * o.v.dot(met.normal)).multiplyScalar(0.6); } continue; }
      o.life = 0; this.scene.remove(o.g); broke(met.point, met.normal, o.v, o.r);
    }
    this.list = this.list.filter((o) => o.life > 0);
  }
  clear() { for (const o of this.list) this.scene.remove(o.g); this.list = []; }
}

const ICE = GLASS ? [0x5aa6cf, 0x7cc0de, 0xa6dcee, 0xdff2fb, 0x4288b8] : [0x2f74b0, 0x4c9bcd, 0x8fd0ea, 0xdff2fb, 0x24609c], MELT = [0x86dcf6, 0x5cc8ee, 0xc9f3ff, 0xeefcff], any = (a) => a[Math.floor(Math.random() * a.length)], jit = () => V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
// A lopsided blot, flat on the ground.
function blot(seed) { const g = new THREE.CircleGeometry(1, 17).rotateX(-Math.PI / 2), a = g.attributes.position; for (let i = 1; i < a.count - 1; i++) { const t = i / 16 * 6.2832, k = 0.84 + 0.13 * Math.sin(t * 2 + seed) + 0.1 * Math.sin(t * 3 + seed * 2); a.setX(i, a.getX(i) * k); a.setZ(i, a.getZ(i) * k); } a.setX(a.count - 1, a.getX(1)); a.setZ(a.count - 1, a.getZ(1)); return g; }
const BLOT = blot(1);

const PALE = [new THREE.Color(1.35, 1.7, 1.8), new THREE.Color(1.15, 1.6, 1.8)]; // brighter than white, so they shine against shaded snow
export class Wounds {
  constructor(scene, puffs, wisps) {
    this.scene = scene; this.puffs = puffs; this.wisps = wisps; this.few = 1; this.jets = []; this.flats = [];
    this.ice = new Pieces(scene, 140, false); this.shards = new Pieces(scene, 300, false, SPLINTER); this.water = new Pieces(scene, 900, true, DROP); this.streams = new Map(); this.slabs = new Slabs(scene, (p, r) => { this.snow(V(p.x, 0.3, p.z), 3, r + 0.4); for (let i = 0; i < 3 * this.few; i++) this.chip(V(p.x, 0.4, p.z), jit().multiplyScalar(9).add(V(0, 5, 0)), 0.2 + Math.random() * 0.35); });
    this.bump = new Bump(); for (const l of [this.ice, this.shards]) l.breaks(this.bump, (...hit) => this.broke(...hit));
    this.pool = new THREE.MeshLambertMaterial({ color: 0x2d83ad, emissive: 0x06304a }); this.rim = new THREE.MeshLambertMaterial({ color: 0xd6eef6 }); this.flash = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xf4feff })); this.flash.visible = false; this.flash2 = this.flash.clone(); scene.add(this.flash, this.flash2);
  }
  // A flying chunk hits a wall, a roof or the ground: a few tiny bits hop off it and a small puff of ice mist hangs there, and all of it is gone in a third of a second.
  // Mike: "They should just like turn into smoke or something", "or some kind of shattering thing that makes them disappear."
  broke(at, n, v, s) {
    if (this.dust-- <= 0) return; const off = n || UP, back = v.clone(); if (n) back.addScaledVector(n, -1.25 * v.dot(n)); else back.multiplyScalar(-0.2); back.multiplyScalar(0.3); const p = at.clone().addScaledVector(off, 0.12 + s * 0.2), big = Math.min(1.6, 0.35 + s);
    for (let i = 0; i < 5 * this.few; i++) { const z = Math.max(0.07, s * (0.2 + Math.random() * 0.2)); this.shards.add(p, back.clone().addScaledVector(off, 2 + Math.random() * 3).addScaledVector(jit(), 7), { size: V(z * 0.7, z * 1.5, z * 0.6), life: 0.28 + Math.random() * 0.2, color: any(ICE), spin: 16, bit: true }); }
    for (let i = 0; i < 2 * this.few; i++) this.puffs.add(p.clone().addScaledVector(jit(), big * 0.5), back.clone().multiplyScalar(0.4).addScaledVector(off, 1 + Math.random()).addScaledVector(jit(), 2), { size: 0.1 * big, grow: 0.55 * big, life: 0.2 + Math.random() * 0.14, color: i % 2 ? 0xe4f1f8 : 0xbfdcec, alpha: 0.34, puff: true, drag: 5 });
  }
  chip(p, v, s, more = {}) { const thin = Math.random() < 0.72; (thin ? this.shards : this.ice).add(p, v, { size: thin ? V(s * 0.6, s * (1.6 + Math.random() * 1.6), s * 0.5) : V(s, s * (0.6 + Math.random() * 0.7), s * (0.5 + Math.random() * 0.8)), life: 1.6 + Math.random() * 1.6, color: any(ICE), spin: 14, ...more }); }
  // A cut: chips and water thrown the way the blade went. `k` is how big a deal it is.
  cut(at, way, { k = 1, chips = 14, drops = 34, up = 5, speed = 13, chunks = 0, with: push = null } = {}) {
    const carry = () => push && push.clone().multiplyScalar(0.55 + Math.random() * 0.75);
    for (let i = 0; i < chips * this.few; i++) this.chip(at.clone().addScaledVector(jit(), 0.9 * k), way.clone().multiplyScalar(speed * Math.random() ** 1.4).addScaledVector(jit(), 13 * k).add(V(0, up * Math.random() * 1.3, 0)), (0.12 + Math.random() ** 2 * 0.5) * k, { carry: carry() });
    for (let i = 0; i < chunks; i++) { const s = 0.6 + Math.random() * 0.2; this.ice.add(at.clone().addScaledVector(jit(), 0.4), way.clone().multiplyScalar(speed * (0.55 + Math.random() * 0.45)).addScaledVector(jit(), 5).add(V(0, 3 + Math.random() * 3, 0)), { size: V(s * 1.2, s, s * 0.9), life: 1.8 + Math.random() * 0.6, color: any(PALE), spin: 9 }); } // pale lumps that read from down the street
    for (let i = 0; i < drops * this.few; i++) { const s = (0.07 + Math.random() * 0.17) * k; this.water.add(at.clone().addScaledVector(jit(), 0.5 * k), way.clone().multiplyScalar(speed * 1.5 * Math.random() ** 1.3).addScaledVector(jit(), 9 * k).add(V(0, up * Math.random() * 1.5, 0)), { size: V(s, s, s), life: 2.2, color: any(MELT), drop: 20, carry: carry() }); }
  }
  // What you fly through after a kill: pieces thrown ahead of you, that you then overtake on every side.
  rush(at, vel, n, { size = 0.5, spread = 7, wet = false, steam = 0 } = {}) {
    const f = dir(vel), v = vel.length(), out = () => { const o = jit(); o.addScaledVector(f, -o.dot(f)); return dir(o); };
    for (let i = 0; i < n * this.few; i++) { const o = out(), p = at.clone().addScaledVector(o, 0.5 + Math.random()), w = f.clone().multiplyScalar(v * (0.35 + Math.random() * 1.1)).addScaledVector(o, spread * (0.5 + Math.random() * 0.8)).add(V(0, 4 + Math.random() * 5, 0)), s = size * (0.5 + Math.random()); if (wet) this.water.add(p, w, { size: V(s, s, s), life: 1.6, color: any(MELT), drop: 16 }); else this.chip(p, w, s, { life: 1.5 + Math.random() }); }
    for (let i = 0; i < steam * this.few; i++) { const o = out(); this.puffs.add(at.clone().addScaledVector(o, 0.8 + Math.random()), f.clone().multiplyScalar(v * (0.3 + Math.random() * 0.75)).addScaledVector(o, spread * 0.8).add(V(0, 2, 0)), { size: 0.2, grow: 0.5 + Math.random() * 0.8, life: 0.7 + Math.random() * 0.5, color: i % 2 ? 0xffffff : 0xd3e8f4, alpha: 0.7, puff: true, drag: 1.2 }); }
  }
  // Crystals that shoot out of the wound in a star, hold for a moment, then break off.
  bloom(at, n, len) { for (let i = 0; i < n * this.few; i++) { const a = V(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize(), l = len * (0.5 + Math.random() * 0.7); this.shards.add(at, a.clone().multiplyScalar(9 + Math.random() * 8), { size: V(l * 0.17, l, l * 0.15), life: 2 + Math.random(), color: any([0x8fd0ea, 0xdff2fb, 0xf4faff, 0x4c9bcd]), spin: 6, grow: 0.3 + Math.random() * 0.12, aim: a }); } }
  // A quick bright sliver along the line of the cut.
  // A streak of light along the cut. An X cut has two: `cross` is the other way.
  // `cross` is a second one the other way through the same spot, `pair` a second one beside it: half that far to each side.
  slice(at, along, len, cross = null, pair = null) { if (this.few < 1) return; this.crossed = !!(cross || pair); if (this.crossed) { this.flash2.position.copy(at); if (!cross) this.flash2.position.addScaledVector(pair, -0.5); this.flash2.quaternion.setFromUnitVectors(V(1, 0, 0), cross || along); } this.flash.position.copy(at); if (pair && !cross) this.flash.position.addScaledVector(pair, 0.5); this.flash.quaternion.setFromUnitVectors(V(1, 0, 0), along); this.flashLen = len; this.flashT = 0.13; }
  // A steady stream of meltwater, for as long as you keep calling it: one rope of water near the wound that breaks into drops.
  // key names it, k (0 to 1) is how hard it runs. Gives back where it lands, or null.
  gush(key, at, way, speed, k, dt, wide = 1) {
    let s = this.streams.get(key); if (!s) this.streams.set(key, s = new Stream(this.scene)); const last = s.shape(at, way, speed, k, dt, wide, this.eye);
    for (let n = 75 * k * this.few * dt + Math.random(); n > 1; n--) { const [p, v] = s.on(last * (0.62 + Math.random() * 0.38)), z = (0.1 + Math.random() * 0.14 * (0.4 + k)) * (0.4 + 0.6 * wide); this.water.add(p.addScaledVector(jit(), 0.14), v.addScaledVector(jit(), 1.3), { size: V(z, z, z), life: 1.5, color: any(MELT), drop: 20 }); }
    return s.land();
  }
  // One of the body's big pieces breaks up on a wall: chunks of it fall off, and break in turn where they land.
  burstOn(at, n, v, r) {
    const off = n || UP, back = v.clone(); if (n) back.addScaledVector(n, -1.3 * v.dot(n)); back.multiplyScalar(0.35); const p = at.clone().addScaledVector(off, 0.3 + r * 0.3);
    for (let i = 0; i < (4 + 5 * r) * this.few; i++) { const s = r * (0.14 + Math.random() * 0.22); this.ice.add(p.clone().addScaledVector(jit(), r), back.clone().addScaledVector(off, 2 + Math.random() * 5).addScaledVector(jit(), 11), { size: V(s * 1.2, s, s * 0.9), life: 1.6, color: any(ICE), spin: 11 }); }
  }
  jet(where, time) { this.jets.push({ where, time, left: time, due: 0 }); }
  // The body comes apart where it is. `parts` are its slabs, thrown away from `center`.
  shatter(parts, center, { out = 3, lift = 3, push = null, spin = 1.6, fuse = 0 } = {}) { // `fuse`: each piece goes off by itself, about that long after
    const go = push && dir(push), fast = push ? push.length() : 0;
    for (const p of parts) {
      const o = p.center.clone().sub(center); let v;
      if (push) { // flung ahead of you and out to both sides, so the middle of your view stays clear
        const side = o.addScaledVector(go, -o.dot(go)); if (side.length() < 0.5) side.add(V(go.z, 0.2, -go.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1)); side.y *= 0.4; side.normalize();
        v = side.multiplyScalar(out * (0.75 + Math.random() * 0.6)).addScaledVector(go, fast * (0.95 + Math.random() * 0.65) + (fuse ? 14 + 16 * Math.random() : 0)).add(V(0, lift * (0.5 + Math.random() * 0.8) - push.y * 0.6, 0));
      } else { if (out < 6) o.y = 0; v = o.normalize().multiplyScalar(out * (0.5 + Math.random() * 0.8)).add(V(0, lift * (0.4 + Math.random()), 0)); }
      this.slabs.add(p, v, (0.5 + Math.random()) * spin, 4.6, fuse ? { hot: true, pop: fuse * (0.8 + 0.9 * Math.random()), then: (at, v) => smoke(this, at, v, p.r) } : {}); for (let i = 0; i < 4 * this.few; i++) this.chip(p.center.clone().addScaledVector(jit(), p.r * 1.5), jit().multiplyScalar(out * 2.6).add(V(0, lift, 0)), 0.3 + Math.random() * 0.5);
    }
  }
  // One of those pieces, or a part of the body, that she goes through: it bursts into small bits that fly on ahead and out to all sides, so she's never lost among them, and a little ice dust.
  crush(p, vel) {
    const v = vel.length(), f = v > 1 ? dir(vel) : V(0, 0, -1), r = Math.min(2.2, p.r), out = () => { const o = jit(); o.addScaledVector(f, -o.dot(f)); return dir(o); };
    const go = (o, k) => f.clone().multiplyScalar(v * (0.7 + Math.random() * 0.75)).addScaledVector(o, (9 + Math.random() * 9) * k).add(V(0, 2 + Math.random() * 3, 0));
    for (let i = 0; i < (7 + 6 * r) * this.few; i++) { const o = out(); this.chip(p.center.clone().addScaledVector(f, (Math.random() - 0.5) * r * 1.6).addScaledVector(o, 1.3 + Math.random() * r * 0.6), go(o, 1), r * (0.12 + Math.random() * 0.2), { life: 1.1 + Math.random() }); }
    for (let i = 0; i < 2 + r; i++) { const o = out(), s = r * (0.3 + Math.random() * 0.2); this.ice.add(p.center.clone().addScaledVector(o, 1.5 + r * 0.4), go(o, 1.2), { size: V(s * 1.2, s, s * 0.9), life: 1.5 + Math.random() * 0.6, color: any(ICE), spin: 11 }); }
    for (let i = 0; i < 2 * this.few; i++) { const o = out(); this.puffs.add(p.center.clone().addScaledVector(o, 1.6), go(o, 1.3).multiplyScalar(0.5), { size: 0.2, grow: 0.7, life: 0.35, color: i % 2 ? 0xffffff : 0xd3e8f4, alpha: 0.35, puff: true, drag: 2 }); }
  }
  // Everything lying or flying about that she touches on the way from `a` to `b` breaks, and the big pieces near her path are blown along it. Gives back what broke.
  plow(a, b, vel, reach, near = 7) {
    const hit = this.slabs.list.filter((o) => o.life > 0 && !o.melt && between(o.g.position, a, b) < o.r * 0.8 + reach); for (const o of hit) { o.life = 0; this.scene.remove(o.g); this.crush({ center: o.g.position, r: o.r }, vel); }
    this.slabs.list = this.slabs.list.filter((o) => o.life > 0); if (vel.length() > 1) { const f = dir(vel); for (const o of this.slabs.list) { if (o.melt || o.blown || between(o.g.position, a, b) > near + o.r) continue; o.blown = true; const side = o.g.position.clone().sub(a); side.addScaledVector(f, -side.dot(f)); if (side.length() < 0.3) side.copy(jit()); side.setY(Math.abs(side.y)).normalize(); o.down = false; o.jolt = null; o.life = Math.max(o.life, 2.4); o.spin = 5 + Math.random() * 6; o.v.copy(f).multiplyScalar(vel.length() * (0.6 + Math.random() * 0.6)).addScaledVector(side, 8 + Math.random() * 8); o.v.y = Math.max(o.v.y, 5 + Math.random() * 7); } }
    return hit.map((o) => ({ at: o.g.position.clone(), r: o.r }));
  }
  // The head comes off whole and turns over in the air. It goes most of the way with you, like the shards, so you see it's off and cut clean. Melted: it slides off and melts where it lands. Iced: it flies and
  // lies there frozen. Shattered: it flies out ahead of the shards and bursts.
  behead(head, rank, way, vel) {
    const go = V(way.x, 0, way.z); if (go.length() > 0.01) go.normalize(); const on = V(vel.x, 0, vel.z).multiplyScalar(0.22), along = V(vel.x, 0, vel.z).multiplyScalar(0.72), turn = { axis: dir(V(go.z, 0.25, -go.x)), drop: 17 }, jolt = { v: go.clone().multiplyScalar(18).add(V(0, 30, 0)), left: 0.04 }; // a jolt clear of the neck the instant it's cut, so the gap shows even while time is slow
    if (rank === 'melted') this.slabs.add(head, go.multiplyScalar(7).addScaledVector(along, 0.8).add(V(0, 7, 0)), 1.8, 3.4, { ...turn, whole: true, jolt, melt: 2.6, pool: (at) => this.puddle(at.clone().setY(0), 2.3) });
    else if (rank === 'killed') this.slabs.add(head, go.multiplyScalar(1.7).add(V(0, 0.6, 0)), 0.9, 3.6, { ...turn, whole: true, drop: 17 }); // it just cracks off and drops
    else if (rank === 'iced') this.slabs.add(head, go.multiplyScalar(11).add(along).add(V(0, 9, 0)), 4, 6.5, { ...turn, whole: true, jolt });
    else this.slabs.add(head, go.multiplyScalar(11).add(on).add(V(0, 9, 0)), 7, 4, { ...turn, pop: rank === 'pulverized' ? 0.22 + RANK.fuse * 1.1 : 0.8, then: (at, v) => { if (rank === 'pulverized') return smoke(this, at, v, 2.4); this.cut(at, UP, { k: 1.7, chips: 46, chunks: 6, drops: 70, up: 7, speed: 9 }); this.bloom(at, 18, 3); for (let i = 0; i < 16 * this.few; i++) this.puffs.add(at, jit().multiplyScalar(22), { size: 0.3, grow: 1.1, life: 0.7, color: i % 2 ? 0xffffff : 0xd3e8f4, alpha: 0.8, puff: true, drag: 3 }); } });
  }
  // A warrior's helmet breaks: its black pieces fly out from his neck the way the axes went, and up a little, with white ice dust along the cracks.
  helmet(pieces, middle, way, eye, k = 1) { // k: arm and leg armor, smaller and slower
    const back = dir(eye.clone().sub(middle).setY(0)), side = V(back.z, 0, -back.x);
    for (const p of pieces) {
      const out = dir(p.center.clone().sub(middle).setY(0)), near = Math.max(0, out.dot(back)); out.addScaledVector(back, -1.15 * near).addScaledVector(side, (out.dot(side) < 0 ? -1 : 1) * near * 1.1); // round you, never over your view
      this.slabs.add(p, out.multiplyScalar((10 + Math.random() * 7) * k).addScaledVector(way, 6 * k).add(V(0, 3 + Math.random() * 5, 0)), 3 + Math.random() * 3, 5, { flash: true });
      for (let i = 0; i < 5 * this.few; i++) this.chip(p.center.clone().addScaledVector(jit(), p.r), jit().multiplyScalar(14).add(V(0, 3, 0)), 0.14 + Math.random() * 0.2, { color: 0xf2f9ff });
    }
  }
  // Arm or leg armor bursts straight off the limb, every piece away from its middle, so it's gone at once and you see what was under it.
  burst(pieces, middle, way) {
    for (const p of pieces) {
      this.slabs.add(p, dir(p.center.clone().sub(middle).add(V(0, 0.2, 0))).multiplyScalar(15 + Math.random() * 7).addScaledVector(way, 5).add(V(0, 4, 0)), 2.5 + Math.random() * 3, 9, { flash: true });
      for (let i = 0; i < 5 * this.few; i++) this.chip(p.center.clone().addScaledVector(jit(), p.r), jit().multiplyScalar(14).add(V(0, 3, 0)), 0.12 + Math.random() * 0.18, { color: 0xf2f9ff });
    }
  }
  // A hand or foot cut off: it tumbles away and lies in the snow a while.
  // First it slides off along the cut, flat and slow enough to see. Then it turns over in the air and bursts.
  cutOff(piece, way, up, sweep) {
    if (!piece) return; const o = piece.out, along = sweep.clone().addScaledVector(o, -sweep.dot(o)); if (along.lengthSq() < 0.01) along.copy(way); along.normalize(); const go = dir(V(way.x, 0, way.z));
    this.slabs.add(piece, go.clone().multiplyScalar(5).addScaledVector(along, 5).addScaledVector(o, 2.5).add(V(0, up, 0)), 5.5, 4.5, { slides: { v: along.multiplyScalar(11).addScaledVector(o, 2.2), left: LIMB.slide }, axis: dir(V(go.z, 0.15, -go.x)), drop: 20, pop: LIMB.burst, then: (at, v) => this.onLimb && this.onLimb(at, v, piece.r) });
  }
  flat(geometry, material, at, y, life, size) { const m = new THREE.Mesh(geometry, material); m.receiveShadow = true; m.position.set(at.x, at.y + y, at.z); m.rotation.y = Math.random() * 6; this.scene.add(m); this.flats.push({ m, life, size, age: 0 }); }
  puddle(at, r) { const s = (k) => (a) => { const g = r * k * (1 - (1 - clamp01(a / 2.2)) ** 2) * clamp01((7 - a) / 1.5); return [g, 1, g * 0.8]; }; const turn = this.flats.length; this.flat(BLOT, this.rim, at, 0.05, 7, s(1.13)); this.flat(BLOT, this.pool, at, 0.08, 7, s(1)); this.flats[turn + 1].m.rotation.y = this.flats[turn].m.rotation.y; }
  // A ring of snow knocked outward along the ground: a low, soft wave that thins as it spreads.
  ring(at, r, time = 0.55) { if (this.few < 1) return; const n = Math.round(14 + r * 1.6); for (let i = 0; i < n; i++) { const a = (i + Math.random() * 0.7) / n * 6.28, c = Math.cos(a), s = Math.sin(a), v = r / time * (0.85 + Math.random() * 0.3); this.puffs.add(V(at.x + c * r * 0.12, 0.25, at.z + s * r * 0.12), V(c * v, 0.7 + Math.random() * 1.2, s * v), { size: 0.25, grow: 0.3 + r * 0.045, life: time * (1.1 + Math.random() * 0.4), color: i % 3 ? 0xffffff : 0xd3e2f4, alpha: 0.6, puff: true, drag: 1.6 }); } }
  spray(at, k) { const n = Math.round(16 * k * this.few); for (let i = 0; i < n; i++) { const a = i / n * 6.28 + Math.random() * 0.3, v = (1.6 + Math.random() * 1.8) * k; this.puffs.add(V(at.x + Math.cos(a) * 0.5, at.y + 0.1, at.z + Math.sin(a) * 0.5), V(Math.cos(a) * v, (2.4 + Math.random() * 2.6) * k, Math.sin(a) * v), { size: 0.12, grow: 0.25, life: 0.45 + Math.random() * 0.35, color: i % 3 ? 0xffffff : 0xd3e2f4, alpha: 0.75, puff: true, drag: 2.2 }); } }
  snow(at, n, r) { this.wisps?.round(V(at.x, Math.min(at.y, 0.6), at.z), Math.round(n * 0.4 * this.few), r * 1.2, 0.2); }
  breath(at, way) { this.puffs.add(at.clone().addScaledVector(jit(), 0.7), way.clone().multiplyScalar(7 + Math.random() * 5).addScaledVector(jit(), 2.5), { size: 0.18, grow: 0.95, life: 0.9, color: 0xf4faff, alpha: 0.6, puff: true, drag: 1.6 }); }
  update(dt, eye, world = null, lanes = [], real = dt) {
    this.eye = eye.clone(); this.dust = 14; if (world) { this.bump.use(world); this.slabs.wall(this.bump, dt, (at, n, v, r) => { this.dust = Math.max(this.dust, 1); this.broke(at, n, v, r * 1.6); this.burstOn(at, n, v, r); }); }
    for (const j of this.jets) { j.left -= dt; j.due += dt * 90 * this.few * (0.35 + 0.65 * Math.abs(Math.sin(j.left * 11))) * clamp01(j.left / j.time + 0.15); const w = j.where(); while (w && j.due > 1) { j.due--; const s = 0.09 + Math.random() * 0.16; this.water.add(w.at.clone().addScaledVector(jit(), 0.35), w.way.clone().multiplyScalar(5 + Math.random() * 6).addScaledVector(jit(), 3.5), { size: V(s, s, s), life: 2, color: any(MELT), drop: 18 }); } }
    for (const [key, s] of this.streams) if (!s.fed) { s.dispose(); this.streams.delete(key); } else s.fed = false;
    this.jets = this.jets.filter((j) => j.left > 0); for (const l of [this.ice, this.shards, this.water, this.slabs]) l.update(dt, eye, lanes, real);
    for (const p of this.flats) { p.age += dt; p.m.scale.set(...p.size(p.age).map((n) => Math.max(n, 1e-3))); if (p.age >= p.life) this.scene.remove(p.m); } this.flats = this.flats.filter((p) => p.age < p.life);
    this.flashT = Math.max(0, (this.flashT || 0) - dt); const f = this.flashT / 0.13; this.flash.visible = f > 0; if (f > 0) { const l = Math.min(this.flashLen, this.flash.position.distanceTo(eye) * 0.45); this.flash.scale.set(l * (1.25 - f * 0.5), l * 0.03 * f + 0.02, l * 0.03 * f + 0.02); this.flash2.scale.copy(this.flash.scale); } this.flash2.visible = this.flash.visible && !!this.crossed;
  }
  clear() { this.jets.length = 0; for (const s of this.streams.values()) s.dispose(); this.streams.clear(); for (const p of this.flats) this.scene.remove(p.m); this.flats = []; for (const l of [this.ice, this.shards, this.water, this.slabs]) l.clear(); this.flashT = 0; }
}

// A rope of water: a five-sided tube along the arc that water takes, thick at the wound, with bulges that run down it.
const ALONG = 13, ROUND = 5, FALL = 20, WATER = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
class Stream {
  constructor(scene) {
    this.scene = scene; this.time = Math.random() * 9; const g = this.geometry = new THREE.BufferGeometry(), idx = [], col = [], tone = [[0.78, 0.96, 1], [0.32, 0.74, 0.95], [0.12, 0.5, 0.84], [0.18, 0.6, 0.9], [0.42, 0.82, 0.98]];
    for (let i = 0; i < ALONG; i++) for (let k = 0; k < ROUND; k++) { col.push(...tone[k], ...tone[k]); if (i < ALONG - 1) { const q = (r, c, e) => (r * ROUND + c % ROUND) * 2 + e, a = q(i, k, 0), b = q(i, k + 1, 1), c = q(i + 1, k + 1, 1), d = q(i + 1, k, 0); idx.push(a, b, c, a, c, d); } }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ALONG * ROUND * 6), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); this.mesh = new THREE.Mesh(g, WATER); this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  on(t) { return [this.at.clone().addScaledVector(this.v, t).add(V(0, -FALL / 2 * t * t, 0)), this.v.clone().add(V(0, -FALL * t, 0))]; }
  // How long until it reaches the snow.
  get down() { const h = this.at.y - SNOWTOP, v = this.v.y; return (v + Math.sqrt(Math.max(0, v * v + 2 * FALL * h))) / FALL; }
  shape(at, way, speed, k, dt, wide = 1, eye = null) {
    this.fed = true; this.time += dt; this.age = (this.age || 0) + dt; const grown = clamp01(this.age / 0.22), thin = wide * (0.35 + 0.65 * grown) * (eye ? lerp(0.45, 1, clamp01((eye.distanceTo(at) - 2) / 9)) : 1); this.at = at; this.v = way.clone().multiplyScalar(speed); const last = Math.min(0.62 * (0.45 + 0.55 * k) * (0.6 + 0.4 * thin) * (0.1 + 0.9 * grown), this.down), P = this.geometry.attributes.position, up = V(0, 1, 0);
    for (let i = 0; i < ALONG; i++) { const u = i / (ALONG - 1), t = u * last, [p, v] = this.on(t), d = dir(v), s = dir(d.clone().cross(up).add(V(1e-4, 0, 0))), n = s.clone().cross(d), r = (0.06 + 0.15 * k) * thin * (1 - 0.45 * u) * (1 + (0.12 + 0.6 * u) * Math.sin(t * 34 - this.time * 26)) * (u === 1 ? 0.05 : 1);
      for (let c = 0; c < ROUND; c++) { const a = c / ROUND * 6.2832, x = p.clone().addScaledVector(n, Math.cos(a) * r).addScaledVector(s, Math.sin(a) * r), q = (i * ROUND + c) * 2; P.setXYZ(q, x.x, x.y, x.z); P.setXYZ(q + 1, x.x, x.y, x.z); } }
    P.needsUpdate = true; return last;
  }
  land() { return this.on(this.down)[0]; }
  dispose() { this.scene.remove(this.mesh); this.geometry.dispose(); }
}

const STILL = V();
// Light snow in the air: a box of flakes that goes wherever the camera does, each one wrapping round its edges.
export class Snowfall {
  constructor(scene, n = 700, box = 56) {
    const g = new THREE.BufferGeometry(), a = Array.from({ length: n * 3 }, () => Math.random() * box); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); this.uniforms = { uEye: { value: V() }, uTime: { value: 0 }, uBlown: { value: V() } };
    const m = new THREE.ShaderMaterial({ uniforms: this.uniforms, transparent: true, depthWrite: false, vertexShader: `uniform vec3 uEye, uBlown; uniform float uTime; varying float vFade; void main() { float k = fract(position.x * 7.31); vec3 p = position + uBlown * (0.7 + 0.6 * k) + vec3(uTime * 1.1 + sin(uTime * 0.8 + k * 6.0) * 0.6, -uTime * (1.3 + k), cos(uTime * 0.6 + k * 9.0) * 0.6);
      p = mod(p - uEye, ${box.toFixed(1)}) - ${(box / 2).toFixed(1)}; float d = length(p); vFade = smoothstep(${(box / 2).toFixed(1)}, ${(box / 3).toFixed(1)}, d) * smoothstep(1.0, 4.0, d); gl_Position = projectionMatrix * viewMatrix * vec4(p + uEye, 1.0); gl_PointSize = min(9.0, (1.0 + k) * 46.0 / max(gl_Position.w, 0.1)); }`, fragmentShader: 'varying float vFade; void main() { vec2 q = abs(gl_PointCoord - 0.5); if (q.x + q.y > 0.5) discard; gl_FragColor = vec4(1.0, 1.0, 1.0, 0.8 * vFade); }' });
    this.points = new THREE.Points(g, m); this.points.name = 'snowfall'; this.points.frustumCulled = false; scene.add(this.points);
  }
  // `wind`: which way it blows and how hard (m/s), out past the big wall. It picks up and dies down over about a third of a second.
  update(eye, dt, wind = null) {
    this.wind ||= V(); this.wind.lerp(wind || STILL, 1 - Math.exp(-dt * 7)); this.uniforms.uBlown.value.addScaledVector(this.wind, dt); this.uniforms.uEye.value.copy(eye); this.uniforms.uTime.value += dt;
  }
}
