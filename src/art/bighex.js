// The big witch: one of her three looks (queens.js), moved like the small witch, with her hands where the rules (../bigwitch.js) have them.
import { THREE, V, clamp01, dir } from '../math.js';
import { HexArt } from './hex.js';
import { WitchArt, Spell } from './witch.js';
import { Ready, Twinkles } from './twinkle.js';
import { Threads } from './threads.js';
import { Auras, bond, lying, pulls } from './aura.js';
import { through, CLEAN } from './limb.js';
import { Halos, BEAT, beatNow, poly } from './look.js';
import { GIANT, GRAND } from '../config.js';
import { closestOnSegment } from '../world.js';
import { queen } from './queens.js';
import { MANY, burstOf, glints, starred, waveOf } from '../icicles.js';

const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); }, SPIN = 9, SIDES = ['L', 'R'], NONE = new THREE.Matrix4().makeScale(1e-4, 1e-4, 1e-4);

// Her neck and hands glow like a giant's weak spots, on the same beat. "the big witch should have visible weak spots on the neck and heads" (Mike, who most likely meant hands).
const GLOW = `mix(vec3(${BEAT.low.join()}), vec3(${BEAT.high.join()}), uBeat)`, FALL = { time: 1.5, drop: 20, lean: 0.5, low: 1.45 }; // how her body goes down once her head is off
const plainIce = poly({ side: THREE.DoubleSide, rim: 0.5, near: true }); plainIce.userData.near.value = 7; /* what's between you and the camera melts away, or her body fills the picture as you take her head */ { const was = plainIce.onBeforeCompile; plainIce.onBeforeCompile = (s) => { was(s); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += 0.16 * vColor.rgb;'); }; plainIce.customProgramCacheKey = () => 'grandbits'; }
// `weak` on her body says which weak spot each corner belongs to (queens.js).
export const glows = (m, lit) => { const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + 'grand'; m.onBeforeCompile = (s, r) => { was.call(m, s, r); Object.assign(s.uniforms, lit);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float weak; varying float vWeak;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWeak = weak;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWeak; uniform vec3 uSpots; uniform float uBeat, uFan, uFlash;').replace('#include <opaque_fragment>', `{ if (vWeak > 9.5) { float lit = clamp(uFan - vWeak + 10.0, 0.0, 1.0); outgoingLight = mix(outgoingLight * mix(vec3(1.0), vec3(0.16, 0.3, 0.55), smoothstep(0.0, 1.0, uFan)), vec3(0.12, 1.25, 3.4) * (0.75 + 0.35 * abs(normal.y)) * (1.0 + 1.3 * uFlash), lit); } /* the icicles in her fan go dark, then light up from one side to the other, and all of it flares just before they fly. Blue, because near white is for what you can cut */ if (vWeak > 3.5 && vWeak < 4.5) outgoingLight = mix(outgoingLight, vec3(${BEAT.low.join()}) * (0.7 + 0.25 * abs(normal.y)), 0.7); /* the big queen's ribs: the same cyan as the small one's, but steady, lower and with no light round them, because cutting her there does nothing */ float on = vWeak < 0.5 || vWeak > 3.5 ? 0.0 : vWeak < 1.5 ? uSpots.x : vWeak < 2.5 ? uSpots.y : uSpots.z; outgoingLight = mix(outgoingLight, ${GLOW} * (0.82 + 0.3 * abs(normal.y)), max(0.0, on) * min(1.0, vWeak)); if (on < 0.0) outgoingLight = mix(outgoingLight, vec3(0.02, 0.13, 0.5) * (0.6 + 0.6 * abs(normal.y)), -on); /* dark behind the star that says now, or white on white is no signal at all */ }\n#include <opaque_fragment>`); }; };

// The icicles in the air: as big as the ones in her fan, each with a streak of blue behind it so you see where it's going.
export class Icicles {
  constructor(scene, G = MANY) {
    const most = waveOf(G) * G.bursts, pick = new THREE.CylinderGeometry(0, 0.124 * G.long, G.long * 0.72, 6).translate(0, -G.long * 0.36, 0), butt = new THREE.CylinderGeometry(0.124 * G.long, 0.024 * G.long, G.long * 0.28, 6).translate(0, -G.long * 0.86, 0), all = new THREE.BufferGeometry(), P = [pick, butt].map((g) => g.toNonIndexed()), at = P.flatMap((g) => [...g.attributes.position.array]); all.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); all.computeVertexNormals();
    const tail = new THREE.ConeGeometry(0.2 * G.long, 9, 6, 1, true).rotateX(Math.PI).translate(0, -G.long * 0.6 - 4.5, 0), glow = new THREE.MeshBasicMaterial({ color: 0x3fb4ff, transparent: true, opacity: 0.42, depthWrite: false, fog: false, side: THREE.DoubleSide }); glow.userData.shine = true;
    const tip = new THREE.CylinderGeometry(0, 0.05 * G.long, G.long * 0.29, 6).translate(0, -G.long * 0.13, 0), lit = new THREE.MeshBasicMaterial({ color: 0xe6fbff, fog: false }); lit.userData.shine = true; // a bright point, so the one that's coming straight at you, seen end on, is the easiest to see and not the hardest
    [pick, butt, ...P].forEach((g) => g.dispose());
    this.ready = new Twinkles(scene, waveOf(G)); this.G = G; this.scene = scene; this.parts = [new THREE.InstancedMesh(all, new THREE.MeshLambertMaterial({ color: 0x8fd0f4, emissive: 0x1f86f0, flatShading: true }), most), new THREE.InstancedMesh(tail, glow, most), new THREE.InstancedMesh(tip, lit, most)]; for (const m of this.parts) { m.frustumCulled = false; m.count = 1; m.setMatrixAt(0, NONE); scene.add(m); } this.parts[0].castShadow = true;
  }
  // `eye`: one that's right at the camera isn't drawn, or all you'd see is its side.
  update(t, alpha, dt, eye) {
    // The same star as on everything else you can send back, on every icicle of the wave that's coming: on the ones in her fan while it isn't out, and then on them as they fly.
    const next = t.dead ? null : starred(t, t.prey); this.ready.update(dt, next ? t.shards.filter((s) => s.n === next.n && !s.back).map((s) => s.was.clone().lerp(s.pos, alpha)) : !t.dead && glints(t, t.prey) ? this.G.fan.filter((_, i) => burstOf(i, this.G) === t.shot).map((f) => t.out(f.at.clone().addScaledVector(f.way, f.long * 0.9).multiplyScalar(this.G.size))) : [], eye || t.pos);
    const q = new THREE.Quaternion(), up = V(0, 1, 0), one = V(1, 1, 1), m = new THREE.Matrix4(); t.shards.forEach((s, i) => { q.setFromUnitVectors(up, s.way); const at = s.was.clone().lerp(s.pos, alpha), f = this.G.fan[s.i], k = s.back || !s.from ? 1 : smooth(s.age / 0.25), size = one.clone(); /* it leaves as the one in her fan, and turns and grows on its way */ if (s.unseen || s.back && s.age < 0.03 /* not while the picture stops for the parry, or they'd hang over it */ || eye && closestOnSegment(eye, at, at.clone().addScaledVector(s.way, -(s.back ? 6 : 2.2 * this.G.long))).distanceTo(eye) < 3.2) { for (const p of this.parts) p.setMatrixAt(i, NONE); return; } if (k < 1) { const long = f.long * this.G.size; at.addScaledVector(s.from, 0.4 * long * (1 - k)); q.slerpQuaternions(new THREE.Quaternion().setFromUnitVectors(up, s.from), q.clone(), k); size.set(0.55 + 0.45 * k, long / this.G.long + (1 - long / this.G.long) * k, 0.55 + 0.45 * k); } if (s.back) size.set(0.5, 0.42, 0.5); this.parts[0].setMatrixAt(i, m.compose(at, q, size)); const near = eye ? clamp01((eye.distanceTo(at) - 4) / 14) : 1; /* its streak gets thin close by, so you still see her and the town */ this.parts[1].setMatrixAt(i, m.compose(at, q, V(near, clamp01(s.age / 0.4), near))); this.parts[2].setMatrixAt(i, m.compose(at, q, size.clone().multiplyScalar(smooth(s.age / 0.25)))); });
    for (const p of this.parts) { p.count = Math.max(1, t.shards.length); if (!t.shards.length) p.setMatrixAt(0, NONE); p.instanceMatrix.needsUpdate = true; }
  }
  dispose() { this.ready.dispose(); for (const p of this.parts) { this.scene.remove(p); p.geometry.dispose(); p.material.dispose(); p.dispose(); } }
}

// Her fan lights up from one side to the other, and the icicles that have gone grow back.
export function fanned(art, t) { const { fan } = t.blast, on = t.shining, back = t.grown, { lit } = art; lit.uFan.value = on * fan.length * 1.12; lit.uFlash.value = smooth((on - (art.flares ? 0.8 : 0.9)) / (art.flares ? 0.12 : 0.07)); fan.forEach((_, i) => { const now = clamp01(on * fan.length * 1.12 - i), q = burstOf(i, t.blast) < t.shot ? smooth(back * 1.6 - 0.6 * (i * 7 % fan.length) / fan.length) : 1, k = q * (1 + 0.2 * now + (art.flares ?? 0.14) * lit.uFlash.value), m = art.body.bones[`fan${i}_0`].matrix; m.multiply(k < 0.01 ? NONE : new THREE.Matrix4().makeScale(k, k, k)); }); }
export const unlit = () => ({ uSpots: { value: V(1, 1, 1) }, uBeat: { value: 0.5 }, uFan: { value: 0 }, uFlash: { value: 0 } });

export class BigHexArt extends HexArt {
  constructor(scene, guise = 'glacier') { super(scene, GRAND.size, queen(guise)); this.names = this.body.parts.map((p) => p[0]); this.lit = unlit(); glows(this.material, this.lit); this.dark = [0, 0]; this.halos = new Halos(); this.halos.points.renderOrder = 3; /* after her, or she'd be drawn over them */ scene.add(this.halos.points); if (guise === 'sun') this.sharp = new Icicles(scene); if (guise === 'dead') { this.threads = new Threads(scene, GRAND.most); this.auras = new Auras(scene, GRAND.most); } this.slots = [this, ...Array.from({ length: guise === 'glacier' ? GRAND.ice.out : 0 }, () => ({ spell: new Spell(scene, this.storm), ready: new Ready(scene) }))]; /* one for every star she can have out, and one more for one on its way back */ }
  // All her stars in the air. Each keeps what it's drawn with till it's gone.
  flying1(t, alpha, dt, pos) { const all = t.dead ? [] : t.stars, free = this.slots.filter((o) => !all.includes(o.star3)), now = new Map(this.slots.filter((o) => !free.includes(o)).map((o) => [o, o.star3])); for (const s of all) if (!this.slots.some((o) => o.star3 === s) && free.length) now.set(free.shift(), s); for (const o of this.slots) this.star2(o, now.get(o) || null, alpha, dt, pos); }
  update(t, alpha, dt) {
    if (this.death || this.broken) { this.now?.update(dt, false, this.eye, this.eye); this.threads?.update(dt, null, this.eye); this.auras?.update(dt, [], []); for (const o of this.slots) if (o !== this) this.star2(o, null, alpha, dt, this.group.position); if (this.sharp) this.sharp.update(t, alpha, dt, this.eye); for (const n of ['neckSpot', 'handL', 'handR', 'fan']) this.halos.set(n, this.group.position, null, 0, 0); return super.update(t, alpha, dt); }
    this.star1 = t.held; this.from1 = t.hand1; const h = smooth(t.here), gone = 1 - h, k = t.raising, lit = Math.max(k, t.gather), pos = t.prevPos.clone().lerp(t.pos, alpha); this.hurt = Math.max(0, this.hurt - dt * 2.5); this.off = SIDES.map((s) => t.injured[s] > 0);
    WitchArt.prototype.update.call(this, dt, { pos: pos.add(V(0, 0.5 * this.hurt * Math.sin(this.hurt * 20), 0)), yaw: t.yaw, vel: t.vel, pose: t.hands, charge: smooth(t.gather), look: -0.3, watch: t.dazed > 0 ? null : t.prey?.pos, spin: SPIN * gone ** 1.2, turn: -SPIN * GRAND.fade * gone ** 2.2 / 2.2, here: h }, this.eye);
    { const all = h > 0.999; this.first.visible = !all; this.material.depthWrite = all; } // once she's all there she's drawn as a solid thing, in one go
    { const c = t.claw, up = c ? smooth(c.t / 0.25) * (1 - smooth((c.t - GRAND.claw.wind - GRAND.claw.sweep) / GRAND.claw.done)) : 0; if (up > 0) this.body.bones['hand' + c.side].matrix.multiply(new THREE.Matrix4().makeScale(1 + 0.35 * up, 1 + 0.35 * up, 1 + 0.35 * up)); } // her fingers grow into claws
    if (this.sharp) { fanned(this, t); this.sharp.update(t, alpha, dt, this.eye); this.halos.set('fan', this.out(V(0, 1.75, 0.3)), null, 26, 0.75 * h * (t.stage === 'bare' ? 0 : this.lit.uFlash.value)); /* the flare behind her head that says now */ }
    SIDES.forEach((s, i) => { if (this.off[i]) this.body.bones['hand' + s].matrix.multiply(NONE); }); this.group.updateMatrixWorld(true);
    this.lit.uBeat.value = beatNow(); const now = t.chops ? t.claw.side : null; SIDES.forEach((s, i) => { const on = t.claw?.side === s && (t.claw.told || t.clawDue < GIANT.strike.meets.soonest) ? 1 : 0; this.dark[i] += (on - this.dark[i]) * (1 - Math.exp(-(on ? 40 : 9) * dt)); }); /* her hand goes dark with the star, and only glows again once it's been, or it would look its most cuttable just when it's too late */ this.lit.uSpots.value.set(1, ...SIDES.map((s, i) => (this.off[i] ? 0 : 1 - 2 * this.dark[i]))); const near = (at) => at.addScaledVector(dir(this.eye.clone().sub(at)), Math.min(3.4, 0.3 * this.eye.distanceTo(at))); /* in front of her hair and the ice behind her head, so you find her neck from any side */ this.halos.set('neckSpot', near(this.out(this.j.neck)), null, 4.2, 0.6 * h); SIDES.forEach((s, i) => this.halos.set('hand' + s, this.tip(s).lerp(this.out(this.j['wrist' + s]), 0.5), null, 4.4 + (s === t.busyHand ? 3 * smooth(lit * 3) : 0), this.off[i] ? 0 : (1 - this.dark[i]) * (0.55 + (s === t.busyHand ? 0.35 * smooth(lit * 3) : 0)) * h));
    // Strands wave from her raised hand down to the ones she's raising, and to all of hers for as long as she lives. There's a dark aura round those.
    if (this.threads) { const on = bond(this, t, dt); this.threads.update(dt, h > 0.9 ? pulls(t, [this.tip(t.caster || 'L')], on) : [], this.eye); this.auras.update(dt, t.own || [], lying(t), on); }
    if (now || this.now) (this.now ||= new Ready(this.scene, 1.7)).update(dt, !!now, now ? this.out(this.j['wrist' + now]).lerp(this.tip(now), 1.1) : this.group.position, this.eye); // the star on the hand that's coming for you: slash now and it comes off
    this.flying1(t, alpha, dt, pos);
  }
  // The star she gathers hangs over her palm, and not between her hands like the small witch's.
  sparks() { return [this.from1]; }
  held() { return this.star1 ? this.star1.clone() : super.held(); }
  // Where her arm ends once the hand is off, for the water out of it.
  stubAt(_, s) { const at = this.out(this.j['wrist' + s]); return { at, way: dir(at.clone().sub(this.out(this.j['elbow' + s]))) }; }
  // Her as she stands now, in two solid pieces: the head with all her hair, and the rest. `sweep`: the way the blades went, which tips the cut a little.
  halved(sweep) {
    this.group.updateMatrixWorld(true); const mesh = this.body.mesh, g = mesh.geometry, I = g.attributes.skinIndex, W = g.attributes.skinWeight, C = g.attributes.color, up = V(0, 1, 0).applyQuaternion(this.group.quaternion), at = this.j ? this.out(this.j.neck) : V(), n = up.clone().addScaledVector(sweep, -0.35 * sweep.dot(up)).normalize(), of = [[[], []], [[], []]], v = V(); mesh.skeleton.update();
    const bone = (i) => { let best = 0, k = 0; for (let q = 0; q < 4; q++) if (W.getComponent(i, q) > best) { best = W.getComponent(i, q); k = I.getComponent(i, q); } return this.names[k]; };
    for (let i = 0; i < I.count; i += 3) { const b = bone(i), side = /^(head|hair)/.test(b) ? 0 : b === 'neck' ? null : 1, tri = [0, 1, 2].map((k) => mesh.getVertexPosition(i + k, V()).applyMatrix4(mesh.matrixWorld)), s = side ?? (v.copy(tri[0]).add(tri[1]).add(tri[2]).divideScalar(3).sub(at).dot(n) > 0 ? 0 : 1); if (tri[0].distanceToSquared(tri[1]) < 1e-9) continue; tri.forEach((q, k) => { of[s][0].push(q.x, q.y, q.z); of[s][1].push(C.getX(i + k), C.getY(i + k), C.getZ(i + k)); }); }
    const [head, body] = of.map(([pos, col]) => { const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); o.computeVertexNormals(); o.computeBoundingSphere(); return { geometry: o, material: plainIce, matrix: new THREE.Matrix4() }; }); return { head, body, n, at };
  }
  // However she dies, this is how she comes apart, never like the small witch.
  end(how, sweep, eye, along) { return this.behead(sweep, along); }
  // Her head, handed back to be thrown. Her body hangs there a moment, then goes down.
  behead(sweep, along) {
    const { head, body, n, at } = this.halved(sweep), face = through(this.body.mesh, n, n.dot(at)).filter((c) => c.at.distanceTo(at) < 0.12 * this.size).slice(0, 1).map((c) => ({ geometry: c.face, material: CLEAN }));
    const top = this.out(V(0, 1.67, 0)); this.star.update(0, at, 0); this.flakes.visible = this.body.mesh.visible = this.first.visible = false; this.storm.clear();
    const m = new THREE.Group(), mid = this.out(V(0, 0.95, 0)); for (const o of [body, ...face]) { const q = new THREE.Mesh(o.geometry, o.material); q.position.copy(mid).negate(); q.castShadow = q.receiveShadow = true; m.add(q); } m.position.copy(mid); this.scene.add(m);
    this.death = { age: 0, body: m, geometry: body.geometry, v: along.clone(), axis: V(along.z, 0, -along.x).lengthSq() > 0.01 ? V(along.z, 0, -along.x).normalize() : V(1, 0, 0).applyQuaternion(this.group.quaternion), low: FALL.low * this.size, faces: face.map((f) => f.geometry) }; return { ...head, center: top, r: 0.13 * this.size, face };
  }
  fall(dt) {
    const d = this.death; if (!d || dt <= 0) return; d.age += dt; const m = d.body, k = clamp01((d.age - 0.25) / FALL.time); if (d.age > 0.25) d.v.y -= FALL.drop * dt; m.position.addScaledVector(d.v, dt); m.quaternion.setFromAxisAngle(d.axis, FALL.lean * smooth(k)); if (m.position.y > d.low && d.age < FALL.time + 0.25) return;
    const at = m.position.clone(), pieces = this.lumps(d); this.clearDeath(); this.broken = true; if (this.onBreak) this.onBreak(pieces, at, 'cut');
  }
  lumps(d) {
    d.body.updateMatrixWorld(true); const P = d.geometry.attributes.position, C = d.geometry.attributes.color, M = d.body.children[0].matrixWorld, out = [], few = (a, b) => a + (b - a) * Math.random(), mid = d.body.position;
    for (const [i, [many, lo, hi]] of [[20, 0.9, 1.5], [30, 0.5, 0.85], [32, 0.2, 0.4]].entries()) for (let k = 0; k < many; k++) { const q = Math.floor((k + Math.random()) / many * P.count), p = V().fromBufferAttribute(P, q).applyMatrix4(M), tone = new THREE.Color(clamp01(C.getX(q)), clamp01(C.getY(q)), clamp01(C.getZ(q))); if (i < 2) p.lerp(V(mid.x, p.y, mid.z), 0.2); const way = p.clone().sub(mid).normalize(); out.push({ p, v: V(d.v.x, d.v.y * 0.2, d.v.z).addScaledVector(way, few(2, 8)).add(V(few(-4, 4), few(0, 5), few(-4, 4))), r: few(lo, hi), i, fall: 36, color: new THREE.Color([0xa9e2f8, 0x8fd0ee, 0xc9effc, 0x7cc3e6][k % 4]).lerp(tone, 0.45), core: i === 2 ? null : tone, spin: few(2, 8) }); }
    return out;
  }
  clearDeath() { const d = this.death; if (!d) return; this.scene.remove(d.body); d.geometry.dispose(); d.faces.forEach((g) => g.dispose()); this.death = null; }
  dispose() { super.dispose(); this.now?.dispose(); for (const o of this.slots) if (o !== this) { o.spell.dispose(); o.ready.dispose(); } this.sharp?.dispose(); this.threads?.dispose(); this.auras?.dispose(); this.scene.remove(this.halos.points); this.halos.dispose(); }
}
