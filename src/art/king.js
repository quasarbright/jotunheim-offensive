// Ymir as the fight has him: the rules' joints (ymir.js, at half size) on his model (ymir.js here), with whatever has been cut off him gone until it grows back, and the ring of snow his stomp sends out.
import { THREE, V, UP, clamp01, dir, lerp } from '../math.js';
import { GIANT, KING } from '../config.js';
import { YmirArt } from './ymir.js';
import { pieceOf, stump, bud } from './giant.js';
import { DEEP } from './snow.js';

const SIDES = [['L', -1], ['R', 1]], smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
// The rules' joints in meters, with the two spots his cracks run from.
export function meters(l) {
  const j = {}; for (const n in l) j[n] = /^(hinge|palm)/.test(n) ? l[n].clone() : l[n].clone().multiplyScalar(KING.size);
  for (const [s, k] of SIDES) { j['crackArm' + s] = j['elbow' + s].clone().lerp(j['wrist' + s], 0.5).addScaledVector(j['hinge' + s], 1.9 * k); j['crackLeg' + s] = j['knee' + s].clone().lerp(j['ankle' + s], 0.34).add(V(k * 1.9, 0, -0.3)); }
  return j;
}
export class King {
  constructor(scene, t) {
    this.of = t; this.art = new YmirArt(scene); this.down = {}; this.y = { pose: {} }; this.on = { handL: 1, handR: 1, footL: 1, footR: 1 }; this.curl = { L: 0.3, R: 0.3 }; this.roared = 9; this.prints = {}; const B = this.art.body, m = this.art.model.bind; this.stubs = {};
    for (const [s] of SIDES) for (const [n, bone, to, from, r] of [['hand' + s, 'foreArm' + s, 'wrist' + s, 'elbow' + s, 0.95], ['foot' + s, 'shin' + s, 'ankle' + s, 'knee' + s, 1.05]]) { const q = B.attach(bone, new THREE.Mesh(stump(r), this.art.skin), m[to]); q.quaternion.setFromUnitVectors(UP, dir(m[to].clone().sub(m[from]))); q.visible = false; this.stubs[n] = q; }
    for (const n in this.art.plates) if (n !== 'chest') { const left = n === 'helm' ? t.helmet : t.left[n] > 0; if (!left) this.art.plates[n].on = false; else if (n !== 'helm' && t.left[n] <= 1) this.art.weaken(n); } // joined halfway, in a replay
  }
  roar() { this.roared = 0; }
  update(alpha, dt) {
    const t = this.of, y = this.y, p = t.pose; this.roared += dt; if (this.seen !== t.local) { y.local = meters(t.local); this.seen = t.local; } if (this.was !== t.prevLocal) { y.prevLocal = meters(t.prevLocal); this.was = t.prevLocal; }
    const wide = smooth(this.roared / 0.25) * smooth((1.7 - this.roared) / 0.5); Object.assign(y, { pos: t.pos, prevPos: t.prevPos, yaw: t.yaw, prevYaw: t.prevYaw, blind: t.blind, dead: t.dead, t: t.dead ? t.deadFor : t.t }); Object.assign(y.pose, p, { jaw: Math.max(p.jaw || 0, 0.75 * wide * (t.dead ? 0 : 1)) });
    const nape = y.local.neckSpot; for (const [s] of SIDES) { const hurt = t.injured[s] > 0 || t.dead, to = hurt ? 0.95 : t.reaching === s ? -0.1 : t.cover?.side === s ? 0.45 : p['flat' + s] ? 0.05 : 0.35; this.curl[s] += (to - this.curl[s]) * (1 - Math.exp(-7 * dt)); y.pose['curl' + s] = this.curl[s]; y.pose['cover' + s] = t.coverSide === s ? clamp01((9 - y.local['wrist' + s].distanceTo(nape)) / 5) : 0; }
    this.art.update(y, alpha, dt); const bones = this.art.body.bones;
    for (const [s] of SIDES) for (const n of ['hand' + s, 'foot' + s]) {
      const hand = n[0] === 'h', gone = hand ? t.severed[s] : t.footless[s], k = this.on[n] = gone ? (t.dead ? this.on[n] : bud(hand ? t.injured[s] : t.injured.knee - GIANT.footGrows, t.time || t.t)) : Math.min(1, this.on[n] + dt / 0.5), size = Math.max(1e-4, smooth(k)); this.stubs[n].visible = k < 1; if (k >= 1) continue;
      const M = bones[n].matrix, at = V().setFromMatrixPosition(M), shrink = new THREE.Matrix4().makeTranslation(at).multiply(new THREE.Matrix4().makeScale(size, size, size)).multiply(new THREE.Matrix4().makeTranslation(at.clone().negate())); M.premultiply(shrink); if (hand) for (let i = 0; i < 5; i++) for (const c of 'ab') bones[`digit${s}${i}${c}`].matrix.premultiply(shrink);
    }
  }
  whole(part, s) { return this.on[part + s] > 0.5; }
  cutOff(part, s) { const piece = pieceOf(this.art.body, this.art.group, new RegExp(part === 'foot' ? `^foot${s}` : `^(hand${s}|digit${s})`), this.art.skin, part + s); this.on[part + s] = 0; return piece; }
  stubAt(part, s) { const [a, b] = part === 'foot' ? ['ankle', 'knee'] : ['wrist', 'elbow'], t = this.of, at = t.point(a + s); return { at, way: dir(at.clone().sub(t.point(b + s))) }; }
  // His mouth takes her in: nothing of its own to show for it.
  swallow() { this.roared = 9; } get throat() { return this.of.point('mouth'); } get face() { return this.of.forward; }
  dispose() { for (const n in this.stubs) this.stubs[n].geometry.dispose(); this.art.dispose(); }
}

// The shock of a stomp: a low wave of snow running out along the ground, exactly as far out as the rules have it.
const N = 72, EDGE = [[-3.4, 0.02], [-1.5, 0.75], [-0.35, 1.5], [0.15, 1.05], [0.5, 0.02]];
export class Shocks {
  constructor(scene) { this.scene = scene; this.list = []; this.material = new THREE.MeshLambertMaterial({ color: 0xf3f8ff, emissive: 0x9fd4f2, emissiveIntensity: 0.25, transparent: true, flatShading: true, side: THREE.DoubleSide, depthWrite: false }); }
  make() {
    const g = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array(N * EDGE.length * 3), 3), index = []; g.setAttribute('position', at); for (let i = 0; i < N; i++) for (let k = 0; k + 1 < EDGE.length; k++) { const a = i * EDGE.length + k, b = (i + 1) % N * EDGE.length + k; index.push(a, b, a + 1, b, b + 1, a + 1); } g.setIndex(index);
    const m = new THREE.Mesh(g, this.material.clone()); m.frustumCulled = false; m.jag = Array.from({ length: N }, () => 0.65 + Math.random() * 0.7); this.scene.add(m); return m;
  }
  // `puff(at, way)` throws a bit of loose snow off the front of it.
  update(shocks, dt, puff) {
    shocks.forEach((w, i) => {
      const m = this.list[i] ||= this.make(), P = m.geometry.attributes.position, far = clamp01(w.r / KING.shock.far), high = lerp(1.25, 0.55, far); m.visible = true; m.position.set(w.at.x, DEEP, w.at.z); m.material.opacity = 0.95 * smooth((1 - far) / 0.3);
      for (let a = 0; a < N; a++) { const q = a / N * 6.2832, c = Math.cos(q), s = Math.sin(q); EDGE.forEach(([out, y], k) => { const r = Math.max(0.2, w.r + out + (m.jag[a] - 1) * 0.9); P.setXYZ(a * EDGE.length + k, c * r, y * high * (k && k < 4 ? m.jag[a] : 1), s * r); }); } P.needsUpdate = true;
      for (let n = 0; n < dt * 420; n++) { const q = Math.random() * 6.2832, way = V(Math.cos(q), 0, Math.sin(q)); puff(V(w.at.x, DEEP + 0.5 + Math.random(), w.at.z).addScaledVector(way, w.r), way); }
    });
    for (let i = shocks.length; i < this.list.length; i++) this.list[i].visible = false;
  }
}
