// Beli as the game has him: the rules' joints (beli.js, at half size) on his model (ymir.js here), with whatever has been cut off him gone until it grows back, and the air he breathes in and the ice he blows.
import { THREE, V, UP, clamp01, dir, lerp } from '../math.js';
import { BELI, GIANT } from '../config.js';
import { YmirArt } from './ymir.js';
import { GiantArt, pieceOf, stump, bud } from './giant.js';
import { KEYS, limbs } from './limb.js';
import { cutIce } from './look.js';

const SIDES = [['L', -1], ['R', 1]], smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
const BODY = ['pelvis', 'chest', ...SIDES.flatMap(([s]) => [`upperArm${s}`, `foreArm${s}`, `(hand${s}|digit${s}\\d[ab])`, `thigh${s}`, `shin${s}`, `foot${s}`])];
// The rules' joints in meters, with the two spots his cracks run from.
export function meters(l) {
  const j = {}; for (const n in l) j[n] = /^(hinge|palm)/.test(n) ? l[n].clone() : l[n].clone().multiplyScalar(BELI.size);
  for (const [s, k] of SIDES) { j['crackArm' + s] = j['elbow' + s].clone().lerp(j['wrist' + s], 0.5).addScaledVector(j['hinge' + s], 1.9 * k); j['crackLeg' + s] = j['knee' + s].clone().lerp(j['ankle' + s], 0.34).add(V(k * 1.9, 0, -0.3)); }
  return j;
}
// See-through things thin out close to the camera, so the breath never lies over the whole picture when it gets her.
const near = (m) => { m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAway;').replace('#include <project_vertex>', '#include <project_vertex>\nvAway = length(mvPosition.xyz);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAway;').replace('#include <opaque_fragment>', 'diffuseColor.a *= 0.12 + 0.88 * smoothstep(5.0, 24.0, vAway);\n#include <opaque_fragment>'); }; };
// The wind into his mouth: thin white streaks from all over that bend in and go faster the nearer they are. [how many, how far out they start (share of his reach), how wide (m)]
const WIND = { n: 90, far: 0.62, wide: 0.075, every: 0.75 };
const needle = () => new THREE.CylinderGeometry(0.15, 1, 1, 4, 1).rotateX(Math.PI / 2);
export class BeliArt {
  constructor(scene, t) {
    this.scene = scene; this.of = t; this.art = new YmirArt(scene); this.group = this.art.group; this.halos = this.art.halos; this.material = this.art.skin; this.y = { pose: {} }; this.on = { handL: 1, handR: 1, footL: 1, footR: 1 }; this.curl = { L: 0.3, R: 0.3 }; this.roared = 9; this.stubs = {}; this.cracked = {}; this.rank = null; this.broken = false; this.melt = 0; this.headless = false;
    const B = this.art.body, m = this.art.model.bind;
    for (const [s] of SIDES) for (const [n, bone, to, from, r] of [['hand' + s, 'foreArm' + s, 'wrist' + s, 'elbow' + s, 0.95], ['foot' + s, 'shin' + s, 'ankle' + s, 'knee' + s, 1.05]]) { const q = B.attach(bone, new THREE.Mesh(stump(r), this.art.skin), m[to]); q.quaternion.setFromUnitVectors(UP, dir(m[to].clone().sub(m[from]))); q.visible = false; this.stubs[n] = q; }
    limbs(B.mesh.geometry, B.parts.map((q) => q[0])); const none = () => ({ L: {}, R: {} }); this.cut = Object.assign(Object.create(GiantArt.prototype), { bind: m, body: B, group: this.group, norse: true, material: this.art.skin, clean: cutIce(this.art.skin), ends: {}, feet: { L: 1, R: 1 }, fingers: none(), stubs: none(), soles: none() }); // his cuts are made the way every giant's are
    const plates = this.art.plates; for (const n in plates) if (n !== 'chest') { const left = n === 'helm' || n === 'neck' ? t.helmet : /^helm/.test(n) ? !t.off[n] : t.armor[n]; if (!left) plates[n].on = false; else if (t.worn[n === 'neck' ? 'helmF' : n]) this.art.weaken(n); } // joined halfway, in a replay
  }
  roar() { this.roared = 0; }
  get roaring() { return this.of.air ? 0 : this.roared < 1.3 ? 1 : 0; }
  update(t, alpha, dt) {
    const y = this.y, p = t.pose; this.roared += dt; if (this.seen !== t.local) { y.local = meters(t.local); this.seen = t.local; } if (this.was !== t.prevLocal) { y.prevLocal = meters(t.prevLocal); this.was = t.prevLocal; }
    const wide = smooth(this.roared / 0.25) * smooth((1.7 - this.roared) / 0.5); Object.assign(y, { pos: t.pos, prevPos: t.prevPos, yaw: t.yaw, prevYaw: t.prevYaw, blind: 0, dead: t.dead, t: t.dead ? t.deadFor : t.t }); Object.assign(y.pose, p, { jaw: Math.max(p.jaw || 0, 0.75 * wide * (t.dead ? 0 : 1)) });
    for (const [s] of SIDES) { const hurt = t.injured[s] > 0 || t.dead, to = hurt ? 0.95 : t.reaching === s ? -0.1 : p['flat' + s] ? 0.05 : t.air ? 0.8 : 0.35; this.curl[s] += (to - this.curl[s]) * (1 - Math.exp(-7 * dt)); y.pose['curl' + s] = this.curl[s]; y.pose['cover' + s] = 0; }
    this.art.update(y, alpha, dt); for (const n in this.art.plates) { const q = this.art.plates[n]; if (q.helm) { if (q.helm.whole && !q.many && !q.breaking && q.ice.geometry !== q.helm.whole) q.ice.geometry = q.helm.whole; } else if (!q.many && !q.breaking) q.light.visible = false; } /* whole till it's hit, like a warrior's: cracks say that one more slash breaks it */ const bones = this.art.body.bones, shrink = (names, at, k) => { const M = new THREE.Matrix4().makeTranslation(at).multiply(new THREE.Matrix4().makeScale(k, k, k)).multiply(new THREE.Matrix4().makeTranslation(at.clone().negate())); for (const n of names) bones[n].matrix.premultiply(M); };
    for (const [s] of SIDES) for (const n of ['hand' + s, 'foot' + s]) {
      const hand = n[0] === 'h', gone = hand ? t.severed[s] : t.footless[s], k = this.on[n] = gone ? (t.dead ? this.on[n] : bud(hand ? t.injured[s] : t.injured.knee - GIANT.footGrows, t.time || t.t)) : Math.min(1, this.on[n] + dt / 0.5); const C = this.cut, part = n.slice(0, 4); if (gone && !C.ends[n] && (this.was1 ||= {})[n] !== t.cuts[n] && t.cuts[n]) this.cutOff(part, s, t.cuts[n], false); C.end(part, s, k, gone && !t.dead ? (hand ? t.injured[s] : t.injured.knee - GIANT.footGrows) : null); this.stubs[n].visible = k <= 0 && !C.ends[n]; /* gone once the new one shows, or it's a blue ring round the wrist */ if (k >= 1 || C.ends[n]) continue;
      shrink([n, ...(hand ? [0, 1, 2, 3, 4].flatMap((i) => [`digit${s}${i}a`, `digit${s}${i}b`]) : [])], V().setFromMatrixPosition(bones[n].matrix), Math.max(1e-4, smooth(k)));
    }
    if (this.headless) { const n = t.cuts?.neck; if (n) { const h = Math.max(0.05, Math.hypot(n.x, n.z)), k = Math.min(0.75, h / Math.max(0.05, n.y)) / 0.55 / h, c = V().setFromMatrixPosition(bones.neck.matrix); bones.neck.matrix.premultiply(new THREE.Matrix4().set(1, 0, 0, 0, -n.x * k, 1, -n.z * k, n.x * k * c.x + n.z * k * c.z, 0, 0, 1, 0, 0, 0, 0, 1)); } /* his neck ends the way the slash went (the top of it is only 0.55 on this bone) */
      shrink(['head', 'jaw', 'beardA', 'beardB'], V().setFromMatrixPosition(bones.head.matrix), 1e-4); this.art.horns.visible = this.art.eyes.visible = this.art.lids.visible = false; }
    if (t.dead) { this.air = this.gone(this.air); this.wind = this.gone(this.wind); } else { this.breath(t, dt); this.draw(t); }
  }
  // The ice he blows: two long cones of cold light, one inside the other, out as far as it has got.
  breath(t, dt) {
    const a = t.air, B = BELI.breath; if (!a || a.stage !== 'out') { this.air = this.gone(this.air); return; }
    if (!this.air) { const g = new THREE.Group(); for (const [k, o, c] of [[1, 0.16, 0xbfeaff], [0.5, 0.34, 0xf4fcff]]) { const cone = new THREE.CylinderGeometry(1, 1, 1, 14, 6, true).translate(0, 0.5, 0), m = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: c, vertexColors: true, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false })); near(m.material); const P = cone.attributes.position, soft = new Float32Array(P.count * 4).fill(1); for (let i = 0; i < P.count; i++) soft[i * 4 + 3] = Math.min(1, Math.floor(i / 15) / 2.2); cone.setAttribute('color', new THREE.BufferAttribute(soft, 4)); /* it thins out toward the front */ m.userData = { k, o }; m.frustumCulled = false; g.add(m); } this.scene.add(g); this.air = g; }
    const m = t.joints.mouth, front = Math.max(2, a.front), fade = smooth((B.out - a.t) / 0.35) * smooth(a.t / 0.1), g = this.air; g.position.copy(m); g.quaternion.setFromUnitVectors(UP, a.way);
    for (const c of g.children) { const P = c.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const row = Math.floor(i / 15), u = 1 - row / 6, q = (i % 15) / 14 * 6.2832, far = u * front, k = c.userData.k, r = k * (B.wide[0] + B.wide[1] * far) * (k < 1 ? 0.86 + 0.14 * Math.sin(q * 3 + u * 9 - a.t * 46) : 1); /* the outer one is exactly where it freezes her */ P.setXYZ(i, Math.cos(q) * r, far, Math.sin(q) * r); } P.needsUpdate = true; c.material.opacity = c.userData.o * fade; }
  }
  // The breath in, for as long as it lasts. Where each streak is follows from the time alone.
  draw(t) {
    const a = t.air, B = BELI.breath; if (!a || a.stage !== 'in') { this.wind = this.gone(this.wind); return; }
    if (!this.wind) { const g = this.wind = new THREE.Group(), m = new THREE.InstancedMesh(needle(), new THREE.MeshBasicMaterial({ color: 0xe8f7ff, transparent: true, opacity: 0.75, depthWrite: false }), WIND.n); near(m.material); m.frustumCulled = false; g.add(m); this.scene.add(g); }
    const m = this.wind.children[0], at = t.joints.mouth, M = new THREE.Matrix4(), q = new THREE.Quaternion(), Z = V(0, 0, 1), side = dir(V(a.way.z, 0, -a.way.x)), up = side.clone().cross(a.way), strong = smooth(a.t / 0.4) * smooth((B.in - a.t) / 0.15);
    for (let i = 0; i < WIND.n; i++) {
      const k = (n) => { const x = Math.sin(i * 12.9898 + n * 78.233 + Math.floor(a.t / WIND.every + i / WIND.n) * 3.7) * 43758.5; return x - Math.floor(x); }, u = (a.t / WIND.every + i / WIND.n) % 1, far = B.range * WIND.far * (0.45 + 0.55 * k(1)) * (1 - u) ** 1.6, angle = k(2) * 6.2832 + 0.9 * (1 - u), wide = Math.sqrt(k(3)) * 1.15 /* how far off the way he faces it comes from (rad) */, way = a.way.clone().multiplyScalar(Math.cos(wide)).addScaledVector(side, Math.sin(wide) * Math.cos(angle)).addScaledVector(up, Math.sin(wide) * Math.sin(angle));
      const long = (1.2 + 5.5 * u) * strong, thin = WIND.wide * (0.6 + 0.8 * k(4)) * strong * smooth(u / 0.15); m.setMatrixAt(i, M.compose(at.clone().addScaledVector(way, far + 1), q.setFromUnitVectors(Z, way), V(Math.max(1e-4, thin), Math.max(1e-4, thin), Math.max(1e-4, long))));
    } m.instanceMatrix.needsUpdate = true; m.material.opacity = 0.75 * strong;
  }
  gone(g) { if (g) { this.scene.remove(g); for (const c of g.children) { c.geometry.dispose(); c.material.dispose(); } } return null; }
  twinkle(...a) { GiantArt.prototype.twinkle.apply(this, a); } // the star on the hand that's coming for her, like any warrior's
  whole(part, s) { return this.on[part + s] > 0.5; }
  // Right where it was slashed (`cut`, ../cuts.js). `piece` false: only the stump, for a replay that starts later.
  cutOff(part, s, cut = null, piece = true) { this.on[part + s] = 0; (this.was1 ||= {})[part + s] = cut; return this.cut.cutOff(part, s, cut, piece); }
  stubAt(part, s) { if (this.cut.ends[part + s]) return this.cut.stubAt(part, s); const [a, b] = part === 'foot' ? ['ankle', 'knee'] : ['wrist', 'elbow'], t = this.of, at = t.point(a + s); return { at, way: dir(at.clone().sub(t.point(b + s))) }; }
  // His head with everything on it, as it is right now, and then his neck ends there.
  behead() {
    const mine = /^(head|jaw|beard[AB])$/, parts = [pieceOf(this.art.body, this.group, mine, this.art.skin, 'head'), pieceOf({ mesh: this.art.horns, parts: this.art.body.parts }, this.group, mine, this.art.skin, 'head')], out = { position: [], color: [] }; for (const q of parts) for (const n in out) out[n].push(...q.geometry.attributes[n].array);
    const geometry = new THREE.BufferGeometry(); for (const n in out) geometry.setAttribute(n, new THREE.Float32BufferAttribute(out[n], 3)); geometry.computeVertexNormals(); geometry.computeBoundingSphere(); this.headless = true; return { bone: 'head', geometry, material: this.art.skin, matrix: new THREE.Matrix4(), center: geometry.boundingSphere.center.clone(), r: geometry.boundingSphere.radius * 0.5 };
  }
  die(rank) { this.rank = rank; this.headless = true; }
  // Everything there's left of him, for when he goes to pieces.
  slabs() { const g = this.art.body.mesh.geometry, L = g.attributes.limb, P = g.attributes.position, v = V(), ends = this.cut.ends, gone = (i) => { const e = L.getX(i) && ends[KEYS[L.getX(i) - 1]]; return !!e && [0, 1, 2].reduce((w, k) => w + v.fromBufferAttribute(P, i + k).sub(e.c).dot(e.n), 0) > 0; }; return [...BODY.map((n) => pieceOf(this.art.body, this.group, new RegExp(`^${n}$`), this.art.skin, n, gone)).filter((q) => q.geometry.attributes.position.count), ...Object.keys(this.art.plates).filter((n) => this.art.plates[n].on).flatMap((n) => this.art.parts(n))]; }
  // His mouth takes her in: nothing of its own to show for it.
  swallow() { this.roared = 9; } get throat() { return this.of.point('mouth'); } get face() { return this.of.forward; }
  letGo() {} crack() {}
  dispose() { this.gone(this.air); this.gone(this.wind); for (const n in this.stubs) this.stubs[n].geometry.dispose(); for (const n in this.cut.ends) this.cut.drop(n); this.art.dispose(); }
}
