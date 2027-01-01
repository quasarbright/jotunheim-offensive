// The witch in the game: her body (witch.js) following the rules (../witch.js), her spell in the air, and what's left of her when she breaks.
import { THREE, V, clamp, clamp01, rng } from '../math.js';
import { Ready } from './twinkle.js';
import { WitchArt, Spell, WITCH } from './witch.js';
import { HEX } from '../config.js';
import { through, across, CLEAN } from './limb.js';

const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); }, SPIN = 17, POSE = { drift: ['drift', 'drift'], cross: ['cross', 'cross'], hold: ['over', 'under'], draw: ['aim', 'draw'], throw: ['throw', 'throw'], thrown: ['thrown', 'thrown'], ward: ['ward', 'ward'], spread: ['spread', 'spread'], call: ['call', 'call'] };
// After one light cut she's a cut away from shattering, and it shows till the end: the collar is gone from one shoulder, and a red crack runs from there over her chest and down the sleeve.
// Drawn by where a spot is on her as she was modeled (x to her right, y up, before she moves), so it stays put on her whatever she does.
const CRACK = [[0.24, 1.42, 0.14, 1.365], [0.14, 1.365, 0.115, 1.28], [0.115, 1.28, 0.03, 1.235], [0.03, 1.235, 0.055, 1.15], [0.055, 1.15, -0.02, 1.07], [-0.02, 1.07, 0.005, 1.0], [0.115, 1.28, 0.15, 1.2], [0.03, 1.235, -0.075, 1.265], [-0.075, 1.265, -0.11, 1.22], [0.055, 1.15, 0.105, 1.1], [0.2, 1.4, 0.27, 1.33], [0.27, 1.33, 0.34, 1.365], [0.34, 1.365, 0.43, 1.28], [0.27, 1.33, 0.28, 1.26]];
// How she dies. `cut`: in two along your slash, and the halves slide apart before they burst. `bolt`: lit up by the lightning, then all of her at once. `crumble`: after two light cuts she sags and falls to bits, straight down.
// `sent`: her own spell turns her to ice, spikes shoot out of it, and it bursts away from you. The lightning pins her where she is until she goes. `waist`: how low and how high on her a cut can go, as she was modeled. `weight`: how hard her pieces fall. Times are in game seconds, which run slow after a kill.
export const DEATH = { cut: 0.4, bolt: 0.36, waist: [0.62, 1.3], crumble: 0.1, sent: 0.2, weight: 36, sizes: [[11, 0.46, 0.72], [22, 0.26, 0.42], [28, 0.12, 0.22]] };
const crackable = (m, cut, lines, dying) => {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + 'crack' + lines; m.onBeforeCompile = (s, r) => {
    was.call(m, s, r); s.uniforms.uCut = cut; Object.assign(s.uniforms, dying); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBorn; varying vec3 vNow;').replace('#include <project_vertex>', 'vNow = transformed;\n#include <project_vertex>').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBorn = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vBorn; varying vec3 vNow; uniform float uCut, uHalf, uIce, uLit; uniform vec4 uSlash;
      float gap(vec2 p, vec4 l) { vec2 d = l.zw - l.xy; float k = clamp(dot(p - l.xy, d) / dot(d, d), 0.0, 1.0); return distance(p, l.xy + d * k) / mix(1.0, 0.75, k); }`)
      .replace('void main() {', 'void main() { float side = uHalf * (dot(vNow, uSlash.xyz) - uSlash.w); if (side < 0.0) discard; if (uCut > 0.5) { vec3 q = vBorn - vec3(0.17, 1.375, 0.0), a = normalize(vec3(1.0, -0.25, 0.0)); float t = dot(q, a); if (vBorn.y > 1.3 && (vBorn.x > 0.18 && t < 0.3 && length(q - a * t) > 0.07 && abs(vBorn.z) < 0.2 || vBorn.x > 0.09 && vBorn.y > 1.42 && vBorn.y < 1.7 && length(vBorn.xz) > 0.135)) discard; }');
    if (lines) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uCut > 0.5 && vBorn.z < 0.075 && vColor.r < 0.9) { float g = 1.0; ${CRACK.map((l) => `g = min(g, gap(vBorn.xy, vec4(${l.map((n) => n.toFixed(3)).join()})));`).join(' ')} float in1 = 1.0 - smoothstep(0.009, 0.013, g), out1 = 1.0 - smoothstep(0.013, 0.045, g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.45, 0.02, 0.08), 0.85 * out1); totalEmissiveRadiance = mix(totalEmissiveRadiance * (1.0 - 0.7 * out1), vec3(1.25, 0.06, 0.06), in1); }
      if (uIce > 0.0) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.8, 1.0) * (0.75 + 0.5 * dot(diffuseColor.rgb, vec3(0.33))), uIce); totalEmissiveRadiance += uIce * vec3(0.05, 0.2, 0.3); }
      if (uHalf != 0.0) { if (!gl_FrontFacing && side < 0.9) totalEmissiveRadiance = vec3(0.5, 0.95, 1.2); /* you see into the cut, and it's lit ice in there */ totalEmissiveRadiance += vec3(0.7, 1.1, 1.25) * (1.0 - smoothstep(0.03, 0.12, side)); }
      totalEmissiveRadiance += uLit * vec3(0.75, 1.0, 1.2);`);
  };
};
const AREAS = [];
// Her own spell going off in her: long spikes of ice, out of the middle of her every way.
class Thorns {
  constructor(scene) {
    this.group = new THREE.Group(); const g = new THREE.OctahedronGeometry(1, 0); this.geos = [g]; const m = new THREE.MeshLambertMaterial({ color: 0xa9e2f8, emissive: 0x2f7fb4, flatShading: true });
    for (let i = 0; i < 16; i++) { const y = 1 - 2 * (i + 0.5) / 16, a = i * 2.4, r = Math.sqrt(1 - y * y), way = V(Math.cos(a) * r, y, Math.sin(a) * r), l = 1.7 + 1.5 * ((i * 7) % 5) / 5, q = new THREE.Mesh(g, m); q.scale.set(0.24, l, 0.24); q.position.copy(way).multiplyScalar(l * 0.62); q.quaternion.setFromUnitVectors(V(0, 1, 0), way); q.castShadow = true; this.group.add(q); } scene.add(this.group);
  }
  grow(pos, rot, age) { this.group.position.copy(pos); this.group.quaternion.copy(rot); this.group.scale.setScalar(0.25 + 1.05 * smooth(age / 0.035) + 0.15 * age / DEATH.sent); }
}
export class HexArt extends WitchArt {
  constructor(scene, size, plan) { super(scene, size, plan); this.spell = new Spell(scene, this.storm); this.ready = new Ready(scene); this.broken = false; this.rank = null; this.melt = 0; this.halos = { points: {}, tall() {} }; this.material.userData.near ||= { value: 0 }; this.eye = V(); this.slim = 0.62; this.behind = true; /* the bolt comes down behind her, so what you see is her in two halves in front of it */ this.hurt = 0; this.cut = { value: 0 }; this.dying = { uHalf: { value: 0 }, uIce: { value: 0 }, uLit: { value: 0 }, uSlash: { value: new THREE.Vector4() } }; this.death = null; crackable(this.material, this.cut, true, this.dying); crackable(this.first.material, this.cut, false, this.dying); }
  update(t, alpha, dt) {
    if (this.death || this.broken) { this.storm.update(dt, this.eye); this.spell.update(dt, this.group.position, 0, 1); this.ready.update(dt, false, this.eye, this.eye); this.fall(dt); return; }
    this.cut.value = t.chipped ? 1 : 0;
    const h = smooth(t.here), gone = 1 - h, [L, R] = POSE[t.act] || POSE.drift, pos = t.prevPos.clone().lerp(t.pos, alpha), s = t.spell, look = s ? Math.atan2(s.pos.y - pos.y - 1.6 * WITCH.size, Math.hypot(s.pos.x - pos.x, s.pos.z - pos.z)) : -0.35; this.hurt = Math.max(0, this.hurt - dt * 2.5);
    super.update(dt, { pos: pos.add(V(0, 0.25 * this.hurt * Math.sin(this.hurt * 20), 0)), yaw: t.yaw, vel: t.vel, pose: { L, R }, charge: smooth(t.gather), look: Math.max(-0.5, Math.min(0.4, look)), spin: SPIN * gone ** 1.2, turn: -SPIN * HEX.fade * gone ** 2.2 / 2.2, here: this.broken ? 0 : h }, this.eye);
    if (this.broken) this.flakes.visible = false; this.flying1(t, alpha, dt, pos);
  }
  // Her star in the air. The big glacier has one of these for each of hers (bighex.js).
  flying1(t, alpha, dt, pos) { this.star2(this, t.dead ? null : t.spell, alpha, dt, pos); }
  // `slot`: what one star is drawn with, { spell, ready }.
  star2(slot, s, alpha, dt, pos) { const on = !!s, at = on ? s.was.clone().lerp(s.pos, alpha) : pos; if (on && slot.star3 !== s) slot.spell.path = []; slot.star3 = s; slot.spell.update(dt, at, on ? (s.back ? 1.5 : 1.25) : 0, on ? clamp(s.pos.distanceTo(this.eye) / 14, 1, 5) : 1, on && !!s.ready && !s.back); slot.ready.update(dt, on && !!s.ready && !s.back, at, this.eye); }
  // She's dead, in the pose she had. `normal`: which way the cut faces. `along`: how fast what's left of her goes on.
  // `eye`: where the axe came from. It goes through her just there, level with it, and each half gets a flat face of ice.
  end(how, sweep, eye, along) {
    const D = this.dying, mid = this.out(V(0, 0.95, 0)); this.group.updateMatrixWorld(true); this.star.update(0, mid, 0); this.flakes.visible = false; this.storm.clear(); this.material.blendAlpha = 1; this.material.depthWrite = true; this.body.mesh.visible = this.first.visible = false;
    const [a, b] = DEATH.waist.map((h) => this.out(V(0, h, 0))), line = b.clone().sub(a), at = a.clone().addScaledVector(line, clamp01(eye.clone().sub(a).dot(line) / line.lengthSq())), n = across(at, sweep, eye, along); D.uSlash.value.set(n.x, n.y, n.z, n.dot(at));
    const part = (side) => { const q = new THREE.SkinnedMesh(this.body.mesh.geometry, this.material); q.bindMode = 'detached'; q.bind(this.body.mesh.skeleton, new THREE.Matrix4()); q.frustumCulled = false; q.castShadow = true; q.matrixAutoUpdate = false; q.onBeforeRender = () => { D.uHalf.value = side; this.material.uniformsNeedUpdate = true; }; this.scene.add(q); return { q, side, vel: along.clone().multiplyScalar(how === 'bolt' ? 0.75 : 1).addScaledVector(n, side * (how === 'bolt' ? 6.5 : 3.5)), off: V(), turn: new THREE.Quaternion(), axis: V(-n.z, 0.25, n.x).multiplyScalar(side).normalize(), rate: 2.6, caps: [] }; };
    this.death = { how, mid, along, age: 0, left: DEATH[how], n, block: null, parts: how === 'cut' || how === 'bolt' ? [part(1), part(-1)] : [part(0)] }; if (this.death.parts.length < 2) for (const o of this.death.parts) { o.rate = how === 'crumble' ? 1.3 : how === 'sent' ? 0.5 : 0; o.axis = V(1, 0, 0.35).applyAxisAngle(V(0, 1, 0), this.group.rotation.y).normalize(); }
    if (this.death.parts.length > 1) for (const c of through(this.body.mesh, n, n.dot(at))) for (const o of this.death.parts) { const q = new THREE.Mesh(c.face, CLEAN); q.matrixAutoUpdate = false; q.frustumCulled = false; this.scene.add(q); o.caps.push(q); }
    if (how === 'sent') this.death.block = new Thorns(this.scene); this.place(0);
  }
  place(dt) { const d = this.death; for (const o of d.parts) { o.off.addScaledVector(o.vel, dt); o.turn.premultiply(new THREE.Quaternion().setFromAxisAngle(o.axis, o.rate * dt)); o.q.matrix.makeTranslation(-d.mid.x, -d.mid.y, -d.mid.z).premultiply(new THREE.Matrix4().compose(d.mid.clone().add(o.off), o.turn, V(1, 1, 1))); o.q.matrixWorldNeedsUpdate = true; for (const q of o.caps) { q.matrix.copy(o.q.matrix); q.matrixWorldNeedsUpdate = true; } } }
  // One frame of dying. `onBreak(pieces, at, how)` is called once, when she comes apart.
  fall(dt) {
    const d = this.death, D = this.dying; if (!d || dt <= 0) return; d.age += dt; const o = d.parts[0];
    if (d.parts.length > 1) for (const q of d.parts) q.vel.y -= 9 * dt; if (d.how === 'cut') ; else if (d.how === 'crumble') o.vel.y -= 20 * dt; else if (d.how === 'bolt') D.uLit.value = 0.32 * (1 - 0.6 * clamp01(d.age / 0.12)) * (0.8 + 0.2 * Math.sin(d.age * 190)); // lit by the bolt, but dark enough that the cut through her is what you see
    else D.uIce.value = smooth(d.age / 0.06);
    this.place(dt); if (d.block) { d.block.grow(d.mid.clone().add(o.off), o.turn, d.age); } if (d.age < d.left) return;
    const pieces = this.pieces(d), at = d.mid.clone(); if (d.parts.length < 2) at.add(o.off); else at.addScaledVector(d.parts[0].off, 0.5).addScaledVector(d.parts[1].off, 0.5); this.clearDeath(); this.broken = true; if (this.onBreak) this.onBreak(pieces, at, d.how);
  }
  clearDeath() { const d = this.death; if (!d) return; for (const o of d.parts) { this.scene.remove(o.q); for (const q of o.caps) { this.scene.remove(q); q.geometry.dispose(); } } if (d.block) { this.scene.remove(d.block.group); d.block.geos.forEach((g) => g.dispose()); } this.death = null; }
  // Heavy lumps of ice, each with the color she had there inside it. They go on the way the part of her they broke from was going.
  pieces(d) {
    const g = this.body.mesh.geometry, P = g.attributes.position, C = g.attributes.color, n = P.count / 3, a = V(), b = V(), c = V(), out = [], few = (x, y) => x + (y - x) * Math.random(); if (!AREAS.length) { let sum = 0; for (let i = 0; i < n; i++) { a.fromBufferAttribute(P, i * 3); b.fromBufferAttribute(P, i * 3 + 1).sub(a); c.fromBufferAttribute(P, i * 3 + 2).sub(a); AREAS.push(sum += b.cross(c).length()); } }
    for (const [i, [many, lo, hi]] of DEATH.sizes.entries()) for (let k = 0; k < many; k++) {
      const pick = (k + Math.random()) / many * AREAS[n - 1]; let l = 0, h = n - 1; while (l < h) { const m = (l + h) >> 1; if (AREAS[m] < pick) l = m + 1; else h = m; }
      const at = this.body.mesh.getVertexPosition(l * 3, V()).applyMatrix4(this.body.mesh.matrixWorld); at.lerp(V(d.mid.x, at.y, d.mid.z), i === 2 ? 0.05 : 0.22); const o = d.parts.length < 2 ? d.parts[0] : d.parts[at.dot(d.n) > this.dying.uSlash.value.w ? 0 : 1], p = at.clone().applyMatrix4(o.q.matrix); if (d.how === 'sent' && k % 2) p.addScaledVector(V(few(-1, 1), few(-1, 1), few(-1, 1)).normalize(), few(1.5, 3.6)); /* where the spikes were */ const way = p.clone().sub(d.mid).sub(o.off), far = way.length(); way.normalize();
      const v = (d.how === 'bolt' ? d.along : o.vel).clone().multiplyScalar(few(0.75, 1.08)).addScaledVector(way, { cut: few(3, 9), bolt: few(5, 15), crumble: few(1, 3.5), sent: few(5, 16) }[d.how] * (0.6 + 0.3 * far)).add(V(few(-1, 1), few(-0.8, 0.7), few(-1, 1)).multiplyScalar({ cut: 7, bolt: 9, crumble: 3.2, sent: 7 }[d.how])); // the small ones are thrown about as much as the big ones, so they never fly in a clump
      const col = [C.getX(l * 3), C.getY(l * 3), C.getZ(l * 3)].map((x) => clamp01(x)), tone = new THREE.Color(...col); out.push({ p, v, r: few(lo, hi) * (this.size / WITCH.size) ** 0.4 * (d.how === 'sent' ? 1.3 : 1), i, fall: DEATH.weight, color: new THREE.Color([0xa9e2f8, 0x8fd0ee, 0xc9effc, 0x7cc3e6][k % 4]).lerp(tone, 0.45), core: i === 2 && k % 2 ? null : tone, spin: few(3, 10) });
    }
    return out;
  }
  roar() { this.hurt = 1; }
  die(rank) { this.rank = rank; }
  on(bone, at) { return at ? this.out(at) : null; } // where the lightning runs over her
  slabs() { return []; }
  dispose() { this.clearDeath(); this.spell.dispose(); this.ready.dispose(); super.dispose(); }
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
