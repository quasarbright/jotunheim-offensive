// What drives her bursts: a belt of three carved runes, one for each burst she has left. The one she spends flares, and hangs in the
// air where she was before it breaks up into frost. The belt is drawn in her own space: hips near 0, front is -Z.
import { runeLook } from '../runes.js';
import { THREE, V, clamp, clamp01, dir, lerp, rng } from '../math.js';
import { BURST } from '../config.js';
import { Skin } from './body.js';
import { poly } from './look.js';

const SHINE = { shine: true }; // these glow in the new look (storybook.js)
const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); }, color = (h) => new THREE.Color(h);
const solid = (draw) => { const s = new Skin(['a']); draw(s, { a: 1 }); const m = new THREE.Mesh(s.geometry(), poly()); m.castShadow = m.receiveShadow = true; return m; };
const ngon = (n, a, b = a, turn = 0.5) => Array.from({ length: n }, (_, i) => { const t = (i + turn) / n * Math.PI * 2; return [Math.cos(t) * a, Math.sin(t) * b]; });

// A rune as flat bars in the XY plane, `w` wide and `deep` thick, 2 tall.
function rune(strokes, w, deep) {
  const s = new Skin(['a']), W = { a: 1 }, white = color(0xffffff);
  for (const line of strokes) for (let i = 1; i < line.length; i++) {
    const a = V(...line[i - 1], 0), b = V(...line[i], 0), d = dir(b.clone().sub(a)), n = V(-d.y, d.x, 0).multiplyScalar(w / 2), end = (p, k) => { const c = p.clone().addScaledVector(d, k * w * 0.3); return { w: W, pts: [c.clone().add(n), c.clone().sub(n), c.clone().sub(n).add(V(0, 0, deep)), c.clone().add(n).add(V(0, 0, deep))] }; };
    s.loft([end(a, -1), end(b, 1)], () => white);
  }
  return s.geometry();
}

// --- the rune belt ------------------------------------------------------------------------------
// The three runes on the belt, as strokes between points, in a box 2 tall: Ansuz (breath), Raidho (the ride) and Ehwaz (the horse).
// None of the ones the far right has taken up: no Othala, Sowilo, Algiz, Tiwaz, Hagalaz or Eihwaz.
export const RUNES = [
  [[[-0.32, -1], [-0.32, 1], [0.38, 0.56]], [[-0.32, 0.42], [0.38, -0.02]]],
  [[[-0.38, -1], [-0.38, 1], [0.38, 0.52], [-0.38, 0.06], [0.44, -1]]],
  [[[-0.5, -1], [-0.5, 1], [0, 0.36], [0.5, 1], [0.5, -1]]],
];
const STONE = 0x4d5a70, BRONZE = 0xd99a45, LEATHER = 0x5d3c28, DARK = color(0x25324a), LIT = color(0x5fe6ff), HOT = color(0xffffff);
const AROUND = [-0.98, 0, 0.98]; // where the stones sit, turned about the hips from the middle of the back
export class RuneBelt {
  constructor(art, at) {
    const belt = solid((s, w) => {
      const ring = (y, k) => ({ w, pts: ngon(12, 0.13 * k, 0.112 * k).map(([x, z]) => V(x, y, z)) });
      s.loft([ring(-0.004, 1.36), ring(0.1, 1.24)], () => color(LEATHER)); s.loft([ring(-0.012, 1.4), ring(0.008, 1.39)], () => color(BRONZE)); s.loft([ring(0.092, 1.29), ring(0.11, 1.26)], () => color(BRONZE));
      s.loft([-0.176, -0.156].map((z) => ({ w, pts: ngon(8, 0.046, 0.054).map(([x, y]) => V(x, y + 0.05, z)) })), () => color(BRONZE)); // the buckle
    });
    art.body.attach('pelvis', belt, at);
    this.stones = AROUND.map((turn, i) => {
      const g = new THREE.Group(), disc = solid((s, w) => { const ring = (z, r) => ({ w, pts: ngon(8, r).map(([x, y]) => V(x, y, z)) }); s.loft([ring(-0.012, 0.082), ring(0.018, 0.084), ring(0.026, 0.074)], () => color(BRONZE)); s.loft([ring(0.02, 0.07), ring(0.04, 0.064)], () => color(STONE)); });
      const mark = new THREE.Mesh(rune(RUNES[i], 0.3, 0.2), new THREE.MeshBasicMaterial({ userData: SHINE, color: DARK })); mark.scale.set(0.043, 0.043, 0.03); mark.position.z = 0.038;
      const halo = new THREE.Mesh(glow(), new THREE.MeshBasicMaterial({ color: 0x35cfff, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); halo.position.z = 0.05;
      const pop = new THREE.Mesh(sparks(), new THREE.MeshBasicMaterial({ userData: SHINE, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })); pop.visible = false;
      g.add(disc, mark, halo, pop); g.position.set(Math.sin(turn) * 0.176, 0.048, Math.cos(turn) * 0.148); g.rotation.set(-0.1, turn, 0, 'YXZ'); belt.add(g); return { mark, halo, pop, on: 1, flash: 0 };
    });
  }
  update({ p, dt }) {
const left = (p.tank ?? BURST.tank) / BURST.cost; this.t = (this.t || 0) + dt; this.warm = lerp(this.warm || 0, p.lifting ? 1 : 0, 1 - Math.exp(-(p.lifting ? 18 : 8) * dt)); // `lifting` is 1 or -1 while she holds up or down in the air: every stone glows a little
    this.stones.forEach((s, i) => {
      // Spent, it goes off as a tiny blast, right there on her belt. Coming back is the same blast run backward, and it lights as the last of it lands.
      const look = p.tank === undefined ? { lit: true, fresh: 0, out: null, back: null } : runeLook(p, i), u = look.out !== null ? look.out : look.back !== null ? 1 - look.back : 1, full = clamp01(left - i + 0.01), to = look.lit ? 1 : 0.42 * full; s.flash = Math.max(u < 1 ? (1 - u) ** (look.out !== null ? 4 : 1.6) : 0, look.fresh ** 1.5); /* spent, the stone itself is dark at once and only the bits fly on */ s.on = look.lit && s.back ? 1 : lerp(s.on, to, 1 - Math.exp(-(to > s.on ? 14 : 30) * dt)); s.back = look.back !== null;
      const k = Math.max(s.on, s.flash ** 0.5), c = s.mark.material.color.copy(DARK).lerp(LIT, k); if (s.flash) c.lerp(HOT, s.flash);
      s.halo.material.opacity = 0.3 * s.on * (0.9 + 0.1 * Math.sin(this.t * 2.6 + i)) + 0.95 * s.flash + this.warm * (0.5 + 0.08 * Math.sin(this.t * 23 + i * 2)); s.halo.scale.setScalar(0.13 + 0.2 * Math.sqrt(s.flash) + 0.05 * this.warm); s.halo.visible = s.halo.material.opacity > 0.01;
      const far = 1 - (1 - u) ** (look.out !== null ? 2.5 : 1.7), big = look.out !== null ? 0.34 : 0.28; s.pop.visible = u < 1; s.pop.scale.setScalar(0.05 + big * far); s.pop.position.z = 0.05 + 0.12 * far; s.pop.rotation.z = i + 0.25 * u; s.pop.material.opacity = Math.min(1, 2.2 * (1 - u));
    });
  }
}
let bits = null; // a tiny blast seen from the front: a burst of light, solid at its rim and gone in the middle, with uneven slivers flying off it
function sparks() {
  if (bits) return bits; const at = [], c = [], put = (r, a, v, hot = 0) => { at.push(Math.cos(a) * r, Math.sin(a) * r, 0); c.push(lerp(0.12, 0.9, hot), lerp(0.72, 1, hot), 1, v); }, N = 11, long = [1, 0.72, 0.9, 0.66, 0.96, 0.78, 0.7, 0.94, 0.64, 0.86, 0.74];
  for (let i = 0; i < N; i++) { const a = (i + 0.3 * Math.sin(i * 5)) / N * Math.PI * 2, r = long[i], w = 0.11 + 0.05 * (i % 3); put(r, a, 1); put(r - 0.26, a + w, 1, 0.7); put(0.3, a, 0, 1); put(r, a, 1); put(0.3, a, 0, 1); put(r - 0.26, a - w, 1, 0.7); }
  for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, b = (i + 1) / 22 * Math.PI * 2, R = (k) => 0.5 + 0.05 * ((k % 22) % 2); put(R(i), a, 0.85); put(0.2, a, 0, 1); put(R(i + 1), b, 0.85); put(R(i + 1), b, 0.85); put(0.2, a, 0, 1); put(0.2, b, 0, 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); return bits = g;
}
let disc = null; // a soft round light: bright in the middle, nothing at the rim
function glow() { if (disc) return disc; const g = new THREE.RingGeometry(0, 1, 20, 8), at = g.attributes.position, c = new Float32Array(at.count * 3); for (let i = 0; i < at.count; i++) c.fill((1 - Math.min(1, Math.hypot(at.getX(i), at.getY(i)))) ** 2.4, i * 3, i * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return disc = g; }

let band = null; // a ring of light, brightest in the middle of its rim
function hoop() { if (band) return band; const g = new THREE.RingGeometry(0.74, 1, 28, 4), at = g.attributes.position, c = new Float32Array(at.count * 3); for (let i = 0; i < at.count; i++) c.fill(1 - Math.abs(Math.hypot(at.getX(i), at.getY(i)) - 0.89) / 0.15, i * 3, i * 3 + 3); for (let i = 0; i < c.length; i++) c[i] = Math.max(0, c[i]); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return band = g; }
export const BLAST = { time: 0.24, size: 0.55 };

// --- what a burst leaves in the air --------------------------------------------------------------
const FROST = [0x8fd0ea, 0xdff2fb, 0x5cc8ee], across = (d) => { const x = dir(Math.abs(d.y) > 0.9 ? V(1, 0, 0) : d.clone().cross(V(0, 1, 0))); return [x, x.clone().cross(d)]; };
export class Kicks {
  constructor(scene, puffs, wounds) {
    this.puffs = puffs; this.wounds = wounds; this.left = 0; this.marks = [];
    this.marks = RUNES.map((r) => { const g = new THREE.Group(), m = (w, deep, c) => new THREE.Mesh(rune(r, w, deep), new THREE.MeshBasicMaterial({ userData: SHINE, color: c, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })), edge = m(0.34, 0.02, 0x149fd6), core = m(0.17, 0.05, 0xf0fdff); core.renderOrder = 1; g.add(edge, core); g.visible = false; scene.add(g); return { g, parts: [edge, core], t: 9, r }; });
    // The blast: a flash and a ring of the runes' blue at her belt, on the side she's kicked away from.
    const light = (g) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ userData: SHINE, color: 0x35cfff, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })); m.visible = false; scene.add(m); return m; }; this.blast = { flash: light(glow()), ring: light(hoop()), t: 9, k: 1 };
    this.push = { flash: light(glow()), ring: light(hoop()), t: 9, k: 1 }; for (const m of [this.push.flash, this.push.ring]) m.material.color.set(0xe6f1fb);
    this.spark = { flash: light(glow()), ring: light(hoop()), t: 9 }; this.spark.flash.material.color.set(0xfff0b8); this.spark.ring.material.color.set(0xffd977); // the hook back on her arm: a small gold flash at that hand
  }
  // The hook slamming home onto her arm. `size` is 0 to 1.
  caught(calm, size = 1) { this.spark.t = 0; this.spark.k = (calm ? 0.5 : 1) * (0.45 + 0.55 * size); this.spark.r = 0.5 + 0.5 * size; }
  // Off a wall: a white blast where her boots were, flat on the wall. It stays behind while she shoots away.
  shove(at, n, k, calm) { Object.assign(this.push, { t: 0, k: k * (calm ? 0.5 : 1) }); this.push.flash.position.copy(at); this.push.ring.position.copy(at); for (const m of [this.push.flash, this.push.ring]) m.quaternion.setFromUnitVectors(V(0, 0, 1), n); }
  burst(p, d, calm, spent = true) {
    { const b = this.blast; b.t = 0; b.k = calm ? 0.5 : 1; b.d = d.clone(); b.ring.quaternion.setFromUnitVectors(V(0, 0, 1), d); }
    const [x, y] = across(d), few = calm ? 0.5 : 1, ring = (n, each) => { for (let i = 0; i < n * few; i++) { const a = (i + Math.random() * 0.8) / (n * few) * Math.PI * 2, out = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)); each(out, i); } };
    const left = Math.min(2, Math.round(p.tank / BURST.cost)), m = this.marks[left]; if (m && spent) { m.t = 0; m.d = d.clone(); m.g.position.copy(p.pos).addScaledVector(d, -0.9); const top = Math.abs(d.y) > 0.9 ? V(0, 0, -1).applyQuaternion(p.rot).setY(0).normalize() : V(0, 1, 0); m.g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(top.clone().cross(d.clone().negate()).normalize(), top, d.clone().negate())); }
    ring(20, (out, i) => this.wounds.chip(p.pos.clone().addScaledVector(d, -0.7).addScaledVector(out, 0.9), out.clone().multiplyScalar(9 + Math.random() * 7).addScaledVector(d, -4 - Math.random() * 6), 0.07 + Math.random() * 0.12, { color: FROST[i % 3], life: 0.5 + Math.random() * 0.4 })); // splinters of frost, thrown wide
    ring(26, (out) => this.puffs.add(p.pos.clone().addScaledVector(d, -0.8).addScaledVector(out, 0.8), out.multiplyScalar(8 + Math.random() * 6).addScaledVector(d, -3 - Math.random() * 5), { size: 0.06, grow: 0.14 + Math.random() * 0.22, life: 0.25 + Math.random() * 0.25, color: Math.random() < 0.5 ? 0xffffff : 0xbfeaff, alpha: 0.85, puff: true, drag: 6 }));
  }
  update(p, dead, dt, eye, hand) {
    { const s = this.push; s.t += dt; const u = s.t / 0.26, on = u < 1; s.flash.visible = s.ring.visible = on; if (on) { const out = 1 - (1 - u) ** 3; s.flash.scale.setScalar(lerp(0.5, 1, out) * s.k); s.flash.material.opacity = 0.8 * (1 - u) ** 1.5; s.ring.scale.setScalar(lerp(0.3, 1.5, out) * s.k); s.ring.material.opacity = 1 - u; } }
    { const s = this.spark; s.t += dt; const u = s.t / 0.32, on = u < 1 && !!hand && !dead; s.flash.visible = s.ring.visible = on; if (on) { const out = 1 - (1 - u) ** 3; for (const m of [s.flash, s.ring]) { m.position.copy(hand).addScaledVector(eye.clone().sub(hand).normalize(), 0.12); m.lookAt(eye); } s.flash.scale.setScalar(lerp(0.75, 0.35, out) * s.r); s.flash.material.opacity = s.k * (1 - u); s.ring.scale.setScalar(lerp(0.12, 0.62, out) * s.r); s.ring.material.opacity = 0.9 * s.k * (1 - u) ** 1.4; } }
    { const b = this.blast; b.t += dt; const u = b.t / BLAST.time, on = u < 1; b.flash.visible = b.ring.visible = on; if (on) { // it goes along with her, just behind, or the camera would fly through it
      const out = 1 - (1 - u) ** 3; b.at = p.pos.clone().addScaledVector(b.d, -0.4 - 0.35 * out); const near = clamp01((b.at.distanceTo(eye) - 1) / 1.5) * b.k; b.flash.position.copy(b.at); b.flash.lookAt(eye); b.flash.scale.setScalar(lerp(0.5, 1, out) * BLAST.size); b.flash.material.opacity = 0.9 * near * (1 - u) ** 1.5;
      b.ring.position.copy(b.at).addScaledVector(V(0, 0, 1).applyQuaternion(b.ring.quaternion), -0.3 * out); b.ring.scale.setScalar(lerp(0.3, 1.25, out) * BLAST.size); b.ring.material.opacity = near * (1 - u);
    } }
    for (const m of this.marks) { // the rune hangs where she was, then breaks up into frost
      m.t += dt; const u = m.t / 0.5; m.g.visible = u < 1; if (u >= 1) continue; const at = m.g.position, to = p.pos.clone().sub(eye), along = clamp01(at.clone().sub(eye).dot(to) / to.lengthSq()), off = eye.clone().addScaledVector(to, along).distanceTo(at), hides = along < 0.98 ? 1 - clamp01((off - 0.3) / 0.7) : 0, near = clamp01((at.distanceTo(eye) - 2) / 1.2) * (1 - 0.8 * hides * smooth((m.t - 0.06) / 0.08)), front = V(0, 0, 1).applyQuaternion(m.g.quaternion).dot(eye.clone().sub(at)) < 0 ? -1 : 1; /* faint where it would hide her, and never mirrored */ m.g.scale.setScalar(0.45 * (0.55 + 0.45 * (1 - (1 - clamp01(m.t / 0.08)) ** 3)) * (1 + 0.25 * u)); m.g.scale.x *= front; m.parts.forEach((q, i) => { q.material.opacity = near * (i ? 1 - smooth((u - 0.25) / 0.4) : 1 - smooth((u - 0.45) / 0.55)); });
      if (u > 0.3 && Math.random() < dt * 90) { const line = m.r[Math.floor(Math.random() * m.r.length)], i = 1 + Math.floor(Math.random() * (line.length - 1)), f = Math.random(); this.wounds.chip(m.g.localToWorld(V(lerp(line[i - 1][0], line[i][0], f), lerp(line[i - 1][1], line[i][1], f), 0)), V(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).multiplyScalar(4), 0.05 + Math.random() * 0.07, { color: 0x8fe6ff, life: 0.5 }); }
    }
    if (p.lifting && !dead && !p.burst) for (this.drip = (this.drip || 0) + dt * 26; this.drip > 1; this.drip--) { // holding up or down: thin blue wisps off the belt, the other way. Far less than a burst
      const a = Math.random() * 6.28, up = p.lifting; this.puffs.add(p.pos.clone().add(V(Math.cos(a) * 0.17, 0.02 - 0.12 * up, Math.sin(a) * 0.17)), p.vel.clone().multiplyScalar(0.75).add(V(Math.cos(a) * 0.5, -3.2 * up, Math.sin(a) * 0.5)), { size: 0.05, grow: 0.07, life: 0.28 + Math.random() * 0.16, color: Math.random() < 0.6 ? 0x4fcfff : 0xd8f6ff, alpha: 0.8, puff: true, drag: 1 });
    }
    if (p.burst && !dead) for (this.left += dt * 70; this.left > 1; this.left--) { // a short trail while the shove lasts, already behind her
      const d = p.burst.d, [x, y] = across(d), a = Math.random() * 6.28, out = x.multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)), at = p.pos.clone().addScaledVector(p.vel, -dt * Math.random()).addScaledVector(d, -1.1).addScaledVector(out, 0.35); if (Math.random() < 0.5) this.wounds.chip(at, d.clone().multiplyScalar(-5).addScaledVector(out, 3), 0.04 + Math.random() * 0.05, { color: FROST[Math.floor(Math.random() * 3)], life: 0.4 }); else this.puffs.add(at, d.clone().multiplyScalar(-6).addScaledVector(out, 2), { size: 0.04, grow: 0.1 + Math.random() * 0.12, life: 0.2, color: 0xcdf1ff, alpha: 0.8, puff: true, drag: 4 });
    }
  }
  clear() { this.blast.t = this.spark.t = this.push.t = 9; this.push.flash.visible = this.push.ring.visible = false; this.spark.flash.visible = this.spark.ring.visible = false; this.blast.flash.visible = this.blast.ring.visible = false; for (const m of this.marks) { m.t = 9; m.g.visible = false; } }
}
