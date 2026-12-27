// The witch in the game: her body (witch.js) following the rules (../witch.js), her spell in the air, and what's left of her when she breaks.
import { THREE, V, clamp, clamp01, rng } from '../math.js';
import { WitchArt, Spell, WITCH } from './witch.js';
import { HEX } from '../config.js';

const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); }, SPIN = 17, POSE = { drift: ['drift', 'drift'], cross: ['cross', 'cross'], hold: ['over', 'under'], draw: ['aim', 'draw'], throw: ['throw', 'throw'], thrown: ['thrown', 'thrown'], ward: ['ward', 'ward'] };
// After one light cut she's a cut away from shattering, and it shows till the end: the collar is gone from one shoulder, and a red crack runs from there over her chest and down the sleeve.
// Drawn by where a spot is on her as she was modeled (x to her right, y up, before she moves), so it stays put on her whatever she does.
const CRACK = [[0.24, 1.42, 0.14, 1.365], [0.14, 1.365, 0.115, 1.28], [0.115, 1.28, 0.03, 1.235], [0.03, 1.235, 0.055, 1.15], [0.055, 1.15, -0.02, 1.07], [-0.02, 1.07, 0.005, 1.0], [0.115, 1.28, 0.15, 1.2], [0.03, 1.235, -0.075, 1.265], [-0.075, 1.265, -0.11, 1.22], [0.055, 1.15, 0.105, 1.1], [0.2, 1.4, 0.27, 1.33], [0.27, 1.33, 0.34, 1.365], [0.34, 1.365, 0.43, 1.28], [0.27, 1.33, 0.28, 1.26]];
const crackable = (m, cut, lines) => {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + 'crack' + lines; m.onBeforeCompile = (s, r) => {
    was.call(m, s, r); s.uniforms.uCut = cut; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBorn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBorn = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vBorn; uniform float uCut;
      float gap(vec2 p, vec4 l) { vec2 d = l.zw - l.xy; float k = clamp(dot(p - l.xy, d) / dot(d, d), 0.0, 1.0); return distance(p, l.xy + d * k) / mix(1.0, 0.75, k); }`)
      .replace('void main() {', 'void main() { if (uCut > 0.5) { vec3 q = vBorn - vec3(0.17, 1.375, 0.0), a = normalize(vec3(1.0, -0.25, 0.0)); float t = dot(q, a); if (vBorn.y > 1.3 && (vBorn.x > 0.18 && t < 0.3 && length(q - a * t) > 0.07 && abs(vBorn.z) < 0.2 || vBorn.x > 0.09 && vBorn.y > 1.42 && vBorn.y < 1.7 && length(vBorn.xz) > 0.135)) discard; }');
    if (lines) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uCut > 0.5 && vBorn.z < 0.075 && vColor.r < 0.9) { float g = 1.0; ${CRACK.map((l) => `g = min(g, gap(vBorn.xy, vec4(${l.map((n) => n.toFixed(3)).join()})));`).join(' ')} float in1 = 1.0 - smoothstep(0.009, 0.013, g), out1 = 1.0 - smoothstep(0.013, 0.045, g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.45, 0.02, 0.08), 0.85 * out1); totalEmissiveRadiance = mix(totalEmissiveRadiance * (1.0 - 0.7 * out1), vec3(1.25, 0.06, 0.06), in1); }`);
  };
};
export class HexArt extends WitchArt {
  constructor(scene) { super(scene); this.spell = new Spell(scene, this.storm); this.flying = false; this.broken = false; this.rank = null; this.melt = 0; this.halos = { points: {}, tall() {} }; this.material.userData.near ||= { value: 0 }; this.eye = V(); this.hurt = 0; this.cut = { value: 0 }; crackable(this.material, this.cut, true); crackable(this.first.material, this.cut, false); }
  update(t, alpha, dt) {
    this.cut.value = t.chipped ? 1 : 0;
    const h = smooth(t.here), gone = 1 - h, [L, R] = POSE[t.act] || POSE.drift, pos = t.prevPos.clone().lerp(t.pos, alpha), s = t.spell, look = s ? Math.atan2(s.pos.y - pos.y - 1.6 * WITCH.size, Math.hypot(s.pos.x - pos.x, s.pos.z - pos.z)) : -0.35; this.hurt = Math.max(0, this.hurt - dt * 2.5);
    super.update(dt, { pos: pos.add(V(0, 0.25 * this.hurt * Math.sin(this.hurt * 20), 0)), yaw: t.yaw, vel: t.vel, pose: { L, R }, charge: smooth(t.gather), look: Math.max(-0.5, Math.min(0.4, look)), spin: SPIN * gone ** 1.2, turn: -SPIN * HEX.fade * gone ** 2.2 / 2.2, here: this.broken ? 0 : h }, this.eye);
    if (this.broken) this.flakes.visible = false; const on = !!s && !t.dead; if (on && !this.flying) this.spell.path = []; this.flying = on; this.spell.update(dt, on ? s.was.clone().lerp(s.pos, alpha) : pos, on ? (s.back ? 1.5 : 1.25) : 0, on ? clamp(s.pos.distanceTo(this.eye) / 14, 1, 5) : 1);
  }
  // Pieces of ice in the colors of her gown, from all over her.
  shards(n) { return Array.from({ length: n }, (_, i) => { const y = Math.random(), a = Math.random() * 6.283, r = (0.12 + 0.5 * (1 - y) ** 1.6) * WITCH.size; return { at: this.out(V(Math.sin(a) * r / WITCH.size, 0.15 + y * 1.65, Math.cos(a) * r / WITCH.size)), color: [0xc0ebfb, 0x69b8e4, 0xeefcff, 0x4a93cc, 0xf2f7ff][i % 5], size: 0.1 + 0.26 * Math.random() ** 2 }; }); }
  roar() { this.hurt = 1; }
  zap() {} die(rank) { this.rank = rank; }
  slabs() { return []; }
  dispose() { this.spell.dispose(); super.dispose(); }
}

// What her spell turns her into: a rough block of clear ice round her, with a few more grown on it. White cracks run through it as she fights her way out.
const CRACKS = { lines: 24, steps: 7 };
// Thin white cracks over the block, each running off its own way and getting thinner. Each is drawn whole, so they come one at a time.
function crazing() {
  const r = rng(11), P = [], on = (a, y) => { const w = Math.sqrt(Math.max(0, 1 - y * y)), sq = (v) => Math.sign(v) * Math.abs(v) ** 0.6; return V(sq(Math.cos(a) * w) * 0.72, y * 1.2, sq(Math.sin(a) * w) * 0.66); };
  for (let i = 0; i < CRACKS.lines; i++) { let a = i * 2.4 + r() * 0.5, y = -0.75 + 1.5 * ((i * 0.618) % 1), way = r() * 6.283; for (let j = 0; j < CRACKS.steps; j++) {
    const from = on(a, y), step = 0.1 + r() * 0.12; way += (r() - 0.5) * 1.9; a += Math.cos(way) * step; y = Math.max(-0.92, Math.min(0.92, y + Math.sin(way) * step)); const to = on(a, y), side = to.clone().sub(from).cross(from).normalize(), w = 0.024 * (1 - j / CRACKS.steps), n = 0.024 * (1 - (j + 1) / CRACKS.steps);
    const A = from.clone().addScaledVector(side, w), B = from.clone().addScaledVector(side, -w), C = to.clone().addScaledVector(side, n), D = to.clone().addScaledVector(side, -n); for (const v of [A, B, C, B, D, C]) P.push(v.x, v.y, v.z); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.userData = { lines: CRACKS.lines, each: CRACKS.steps * 6 }; return g;
}
export class IceBlock {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); this.group.visible = false; const m = (color, opacity, side) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side });
    const lump = (sx, sy, sz, seed) => { const g = new THREE.IcosahedronGeometry(1, 1).toNonIndexed(), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const v = V().fromBufferAttribute(P, i), k = 1 + 0.16 * Math.sin(v.x * 7 + seed) * Math.cos(v.y * 5 + v.z * 6 + seed); v.x = Math.sign(v.x) * Math.abs(v.x) ** 0.6; v.z = Math.sign(v.z) * Math.abs(v.z) ** 0.6; P.setXYZ(i, v.x * sx * k, v.y * sy * k, v.z * sz * k); } g.computeVertexNormals(); return g; };
    const skin = new THREE.MeshLambertMaterial({ color: 0x9fdcf6, emissive: 0x2f7fb4, transparent: true, opacity: 0.7, flatShading: true, depthWrite: false }); this.geos = [];
    const add = (g, mat, at = V(), turn = 0) => { const q = new THREE.Mesh(g, mat); q.position.copy(at); q.rotation.set(turn, turn * 2, turn); q.renderOrder = 6; this.geos.push(g); this.group.add(q); };
    const low = V(0, -0.07, 0); add(lump(0.66, 1.22, 0.6, 1), skin, low); add(lump(0.73, 1.3, 0.67, 1), m(0xd9f6ff, 0.3, THREE.BackSide), low); add(lump(0.42, 0.5, 0.4, 3), skin, V(0.55, -0.85, 0.2), 0.3); add(lump(0.36, 0.42, 0.36, 5), skin, V(-0.55, -0.95, -0.15), 0.7); add(lump(0.3, 0.44, 0.3, 7), skin, V(-0.35, 0.95, 0.15), 0.4); scene.add(this.group);
    this.cracks = new THREE.Mesh(crazing(), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false })); this.cracks.renderOrder = 8; this.group.add(this.cracks);
  }
  // `k`: how far out of it she is, 0 to 1. `tap`: seconds since she last fought it.
  show(on, pos, rot, age, k = 0, tap = 9) { this.group.visible = on; if (!on) return; this.group.position.copy(pos); this.group.quaternion.copy(rot); this.group.scale.setScalar(0.35 + 0.65 * smooth(age / 0.12));
    const g = this.cracks.geometry; g.setDrawRange(0, Math.ceil(g.userData.lines * Math.min(1, k)) * g.userData.each); const jerk = Math.max(0, 1 - tap / 0.14); if (jerk) this.group.rotateZ(Math.sin(tap * 95) * 0.09 * jerk).rotateX(Math.cos(tap * 80) * 0.06 * jerk); }
}
