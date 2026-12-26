// The witch in the game: her body (witch.js) following the rules (../witch.js), her spell in the air, and what's left of her when she breaks.
import { THREE, V, clamp, clamp01 } from '../math.js';
import { WitchArt, Spell, WITCH } from './witch.js';
import { HEX } from '../config.js';

const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); }, SPIN = 17, POSE = { drift: ['drift', 'drift'], cross: ['cross', 'cross'], hold: ['over', 'under'], draw: ['aim', 'draw'], throw: ['throw', 'throw'], thrown: ['thrown', 'thrown'], ward: ['ward', 'ward'] };
export class HexArt extends WitchArt {
  constructor(scene) { super(scene); this.spell = new Spell(scene, this.storm); this.flying = false; this.broken = false; this.rank = null; this.melt = 0; this.halos = { points: {}, tall() {} }; this.material.userData.near ||= { value: 0 }; this.eye = V(); this.hurt = 0; }
  update(t, alpha, dt) {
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

// What she turns into when the spell takes her last heart: a rough block of clear ice round her, with a few more grown on it.
export class IceBlock {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); this.group.visible = false; const m = (color, opacity, side) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side });
    const lump = (sx, sy, sz, seed) => { const g = new THREE.IcosahedronGeometry(1, 1).toNonIndexed(), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const v = V().fromBufferAttribute(P, i), k = 1 + 0.16 * Math.sin(v.x * 7 + seed) * Math.cos(v.y * 5 + v.z * 6 + seed); v.x = Math.sign(v.x) * Math.abs(v.x) ** 0.6; v.z = Math.sign(v.z) * Math.abs(v.z) ** 0.6; P.setXYZ(i, v.x * sx * k, v.y * sy * k, v.z * sz * k); } g.computeVertexNormals(); return g; };
    const skin = new THREE.MeshLambertMaterial({ color: 0x9fdcf6, emissive: 0x2f7fb4, transparent: true, opacity: 0.7, flatShading: true, depthWrite: false }); this.geos = [];
    const add = (g, mat, at = V(), turn = 0) => { const q = new THREE.Mesh(g, mat); q.position.copy(at); q.rotation.set(turn, turn * 2, turn); q.renderOrder = 6; this.geos.push(g); this.group.add(q); };
    add(lump(0.66, 1.14, 0.6, 1), skin); add(lump(0.73, 1.22, 0.67, 1), m(0xd9f6ff, 0.3, THREE.BackSide)); add(lump(0.42, 0.5, 0.4, 3), skin, V(0.55, -0.85, 0.2), 0.3); add(lump(0.36, 0.42, 0.36, 5), skin, V(-0.55, -0.95, -0.15), 0.7); add(lump(0.3, 0.44, 0.3, 7), skin, V(-0.35, 0.95, 0.15), 0.4); scene.add(this.group);
  }
  show(on, pos, rot, age) { this.group.visible = on; if (!on) return; this.group.position.copy(pos); this.group.quaternion.copy(rot); this.group.scale.setScalar(0.35 + 0.65 * smooth(age / 0.12)); }
}
