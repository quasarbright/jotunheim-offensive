// How the laser giant looks: the old one on top of the town's wall, whose third eye burns whatever he looks at. His rules are in ../starer.js.
// He's kin of Hymir, the giant in Hymiskviða whose stare bursts a pillar. He's built on the giants' bones, so his neck, hands and legs are where the others' are.
import { THREE, V, clamp01 } from '../math.js';
import { GiantArt, buildNorse, inHead } from './giant.js';
import { bareEyes } from './norse.js';
import { spotColor } from './look.js';
import { TRIAL } from './finish.js';
import { Skin } from './body.js';
import { ThirdEye, THIRD, whiskers, tail } from './elder.js';

const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
let made = null;
// The lids of his own two eyes, shut: a fold of ice with a dark line under it.
function shutLids([fw, fd]) { const s = new Skin(['a']), w = { a: 1 }, at = (k, x, y, z) => V(k * x * fw, y, z * fd), line = new THREE.Color(0x14284a), lid = new THREE.Color(0x4a7196); for (const k of [-1, 1]) { s.patch([at(k, 0.2, 0.86, -1.04), at(k, 0.42, 0.79, -1.06), at(k, 0.72, 0.89, -0.88), at(k, 0.7, 1.02, -0.88), at(k, 0.4, 1.04, -1.05), at(k, 0.2, 0.98, -1.04)], w, lid, V(k * 0.4, 0.93, 0.4)); s.patch([at(k, 0.19, 0.87, -1.055), at(k, 0.42, 0.8, -1.075), at(k, 0.74, 0.9, -0.885), at(k, 0.72, 0.86, -0.88), at(k, 0.42, 0.75, -1.06), at(k, 0.2, 0.83, -1.05)], w, line, V(k * 0.4, 0.93, 0.4)); } return s.geometry(); }

export class StarerArt extends GiantArt {
  constructor(scene, id = 0) {
    if (!made) { const m = buildNorse(3), look = m.look; made = { ...m, plain: !TRIAL, eyes: bareEyes(look, spotColor), lids: shutLids(look.head) }; }
    super(scene, id, true, made); const head = made.look.head, on = (g, to) => { const m = new THREE.Mesh(g, this.material); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
    this.third = new ThirdEye(head, this.material); this.skull.add(this.third.group); on(whiskers(head), this.low);
    this.tails = [-1, 1].map((k) => { const t = tail(k), top = new THREE.Group(), low = new THREE.Group(); on(t.up, top); on(t.low, low); low.position.copy(t.knee); top.add(low); this.group.add(top); return { k, top, low }; });
  }
  // Mike: "his head doesn't even rotate at all". On a wall he turns further than the numbers in his pose say, so his trunk and head are laid along his joints themselves: up along the bone, and square to his hips, his shoulders or his face.
  get exact() { return true; }
  exactly(j) {
    const across = (q, a, b) => q[b].clone().sub(q[a]), face = (q) => { const up = across(q, 'neck', 'headTop'); return across(q, 'neck', 'eyes').cross(up); };
    const lay = (up, side) => { const y = up.clone().normalize(), x = side.clone().addScaledVector(y, -side.dot(y)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))); };
    const sides = (q) => ({ pelvis: across(q, 'hipL', 'hipR'), chest: across(q, 'shoulderL', 'shoulderR'), head: face(q) }), now = sides(j), was = sides(this.bind); for (const q of [now, was]) q.neck = q.chest.clone().normalize().add(q.head.clone().normalize());
    for (const [n, a, b] of [['pelvis', 'pelvis', 'waist'], ['chest', 'waist', 'chest'], ['neck', 'chest', 'neck'], ['head', 'neck', 'headTop']]) this.body.bones[n].matrix.compose(j[a], lay(across(j, a, b), now[n]).multiply(lay(across(this.bind, a, b), was[n]).invert()), new THREE.Vector3(1, 1, 1));
  }
  update(t, alpha, dt) {
    super.update(t, alpha, dt); if (this.halves) return; const now = t.time; this.third.open(t.eye.open, t.eye.power); this.lids.geometry.boundingBox || this.lids.geometry.computeBoundingBox(); const top = this.lids.geometry.boundingBox.max.y, down = t.shut || 0; this.eyes.visible = down < 0.99; this.lids.visible = down > 0.01; this.lids.scale.y = Math.max(0.01, down); this.lids.position.y = top * (1 - down); // his own lids come down slowly over the light
    // The beard hangs straight down from the chin whichever way the head tips, and swings a little late.
    const chin = this.on('head', this.bind.neck.clone().add(inHead(V(0, -0.28, -0.93)))); this.group.worldToLocal(chin); for (const { k, top, low } of this.tails) { top.position.copy(chin).add(V(k * 0.5, -0.25, 0)); const s = Math.sin(now * 0.8 + k * 0.5); top.rotation.set(0.04 + 0.02 * s, 0, k * 0.05 + 0.015 * Math.sin(now * 0.6)); low.rotation.set(0.03 * Math.sin(now * 0.8 + k * 0.5 - 0.9), 0, -k * 0.03 + 0.02 * Math.sin(now * 0.6 - 0.8)); }
  }
  // The middle of the third eye, out in the world.
  get pupil() { const [fw, fd] = this.model.look.head; return this.on('head', this.bind.neck.clone().add(inHead(V(0, THIRD.y, (THIRD.z - THIRD.deep) * fd)))); }
}

// His light: a thin line that follows her and grows, then the beam. Round and bright in the middle, blue at the edge.
export class Stare {
  constructor(scene) {
    const tube = (color, opacity, n = 10) => { const g = new THREE.CylinderGeometry(1, 1, 1, n, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.FrontSide, fog: false })); m.material.userData.shine = true; m.frustumCulled = false; m.visible = false; scene.add(m); return m; };
    this.scene = scene; this.halo = tube(0x0a84ff, 0.16); this.mid = tube(0x0a7dff, 0.8); this.core = tube(0xc8f0ff, 1); this.all = [this.halo, this.mid, this.core];
    const ball = (r, color, opacity) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false })); m.material.userData.shine = true; m.visible = false; scene.add(m); return m; };
    this.burst = [ball(1, 0x0a7dff, 0.55), ball(0.62, 0xc8f0ff, 0.95)]; this.time = 0;
    this.draw = new Drawn(scene);
  }
  // aim: 0 to 1, how far the thin light has grown. fire: 0 to 1, how much of the beam there is. `ball`: how big the light is where it lands. `wide`: how thick the beam is.
  // `brew`: 0 to 1 over the last moment before he fires, when the thin light shrinks to a hair and everything runs back into his eye. `near`: how far the eye is from the camera.
  update(dt, from, to, aim, fire, ball = 1, wide = 1, brew = 0, near = 60) {
    this.draw.update(dt, from, to, fire > 0 ? 0 : brew, near);
    this.time += dt; const far = from.distanceTo(to), beat = 1 + 0.07 * Math.sin(this.time * 53) + 0.05 * Math.sin(this.time * 91), thin = aim > 0 && fire <= 0, w = fire > 0 ? 0.95 * wide * smooth(fire) * beat : (0.035 + 0.13 * aim * aim) * (1 - 0.8 * smooth(brew * 1.3));
    this.all.forEach((m, i) => { m.visible = thin ? i > 0 : fire > 0; m.position.copy(from); m.lookAt(to); const r = w * [1.75, 1, 0.36][i]; m.scale.set(r, r, far); }); this.mid.material.opacity = thin ? 0.25 + 0.6 * aim : 0.62; this.core.material.opacity = thin ? 0.12 + 0.8 * aim * aim : 1;
    this.burst.forEach((m, i) => { m.visible = fire > 0; m.position.copy(to); m.rotation.set(this.time * 9, this.time * 7 + i, 0); m.scale.setScalar(Math.max(0.01, 3.1 * ball * smooth(fire) * beat)); });
  }
  dispose() { this.draw.dispose(); for (const m of [...this.all, ...this.burst]) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } }
}

// The moment before he fires: splinters of light fly in to his eye from all round, faster and faster, a ring closes on it, and the light in it swells. The opposite of `Flare`, so you read it as him drawing breath.
class Drawn {
  constructor(scene) { this.scene = scene; this.t = 0; }
  make() {
    drawnShapes ||= { ray: new THREE.ConeGeometry(0.5, 1, 4).translate(0, 0.5, 0), ring: new THREE.RingGeometry(0.9, 1, 40), ball: new THREE.IcosahedronGeometry(1, 1) }; this.group = new THREE.Group();
    const on = (g, color, opacity) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); m.material.userData.shine = true; m.frustumCulled = false; this.group.add(m); return m; };
    this.rays = Array.from({ length: 18 }, (_, i) => { const a = i * 2.4, lean = 0.9 + 0.65 * ((i * 5) % 7) / 6, m = on(drawnShapes.ray, i % 2 ? 0xd6f4ff : 0x0a7dff, 0.9); m.userData.way = V(Math.cos(a) * Math.sin(lean), Math.sin(a) * Math.sin(lean), Math.cos(lean)); m.quaternion.setFromUnitVectors(V(0, 1, 0), m.userData.way); m.userData.late = (i * 0.618) % 1; return m; });
    this.ring = on(drawnShapes.ring, 0xd6f4ff, 0.9); this.balls = [on(drawnShapes.ball, 0x0a7dff, 0.55), on(drawnShapes.ball, 0xd6f4ff, 0.95)]; this.scene.add(this.group);
  }
  update(dt, at, to, u, near) {
    if (!u) { if (this.group) this.group.visible = false; this.t = 0; return; } if (!this.group) this.make(); this.t += dt; const k = Math.max(1.5, Math.min(4.5, near / 22)), g = this.group; g.visible = true; g.position.copy(at); g.lookAt(to);
    this.rays.forEach((m, i) => { const s = ((1 + u) ** 2 * 1.3 + m.userData.late) % 1, far = (1 - s) ** 1.5; /* 0 as it starts, 1 as it gets to the eye */ m.position.copy(m.userData.way).multiplyScalar(k * (0.5 + 4.2 * far)); m.scale.set(0.24 * k * s, k * (0.5 + 1.6 * far), 0.24 * k * s); m.material.opacity = 0.95 * Math.min(1, s * 3) * Math.min(1, u * 5); });
    this.ring.scale.setScalar(k * (0.6 + 4 * (1 - u) ** 1.6)); this.ring.material.opacity = Math.min(0.9, u * 2); const beat = 1 + 0.14 * u * Math.sin(this.t * 80); this.balls.forEach((m, i) => m.scale.setScalar(k * [0.95, 0.55][i] * (0.15 + 0.85 * u * u) * beat));
  }
  dispose() { if (!this.group) return; this.scene.remove(this.group); this.group.traverse((m) => m.material && m.material.dispose()); }
}
let drawnShapes = null;

// His light all let out at once, when he or she goes to pieces: a white heart and a blue shell that swell and are gone. `k` is how big.
export class Blast {
  constructor(scene, at, k) { this.scene = scene; this.k = k; this.t = 0; this.balls = [[0x0a7dff, 0.5], [0xd6f4ff, 0.95]].map(([color, opacity]) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false })); m.material.userData.shine = true; m.position.copy(at); m.scale.setScalar(0.01); scene.add(m); return m; }); this.full = [0.5, 0.95]; }
  update(dt) { this.t += dt; const u = this.t / 0.42; this.balls.forEach((m, i) => { m.scale.setScalar(this.k * [3.4, 2][i] * (1 - (1 - clamp01(u * [1, 1.5][i])) ** 3) + 0.01); m.material.opacity = this.full[i] * (1 - clamp01(u * [1, 1.5][i])) ** 1.4; }); return u < 1; }
  dispose() { for (const m of this.balls) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } }
}

// Where a beam starts, or a spell is sent on: the light breaks out in a star of long splinters along its way, a ring opens round it, and a hot spot stays for as long as `hold` seconds. His third eye and her axes get the very same one, so it's clear whose light it is.
// Mike: "when the laser comes out of his head, there should be like some kind of effect from the source, and then you should have the same effect from you."
export const FLARE = { rays: 14, time: 0.34, blue: 0x0a7dff, white: 0xd6f4ff };
let flareShapes = null;
export class Flare {
  // `at`: where, asked again every frame. `way`: which way the light goes. `k`: how big.
  constructor(scene, at, way, k = 1, hold = 0) {
    this.scene = scene; this.at = at; this.k = k; this.hold = hold; this.t = 0; this.group = new THREE.Group(); this.group.quaternion.setFromUnitVectors(V(0, 0, 1), way); flareShapes ||= { ray: new THREE.ConeGeometry(0.5, 1, 4).translate(0, 0.5, 0), ring: new THREE.RingGeometry(0.86, 1, 40), ball: new THREE.IcosahedronGeometry(1, 1) };
    const on = (g, color, opacity) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); m.material.userData.shine = true; m.frustumCulled = false; m.userData.full = opacity; this.group.add(m); return m; };
    this.rays = Array.from({ length: FLARE.rays }, (_, i) => { const m = on(flareShapes.ray, i % 2 ? FLARE.white : FLARE.blue, i % 2 ? 0.95 : 0.75), a = i * 2.4, lean = 0.75 + 0.8 * ((i * 5) % 7) / 6; m.quaternion.setFromUnitVectors(V(0, 1, 0), V(Math.cos(a) * Math.sin(lean), Math.sin(a) * Math.sin(lean), Math.cos(lean))); m.userData.long = 2.2 + 2.4 * ((i * 3) % 5) / 4; return m; });
    this.rings = [on(flareShapes.ring, FLARE.white, 0.9), on(flareShapes.ring, FLARE.blue, 0.8)]; this.balls = [on(flareShapes.ball, FLARE.blue, 0.55), on(flareShapes.ball, FLARE.white, 0.95)]; scene.add(this.group); this.update(0);
  }
  update(dt) {
    this.t += dt; const u = clamp01(this.t / FLARE.time), out = 1 - (1 - u) ** 3, left = this.hold ? clamp01((this.hold - this.t) / 0.15) : 0, k = this.k, beat = 1 + 0.1 * Math.sin(this.t * 71); this.group.position.copy(this.at());
    this.rays.forEach((m, i) => { const l = m.userData.long * k * (0.25 + 0.75 * out), w = 0.34 * k * (1 - u) ** 1.3 + 0.001; m.scale.set(w, l, w); m.visible = u < 1; }); this.rings.forEach((m, i) => { m.scale.setScalar(k * (0.5 + [3.6, 2.3][i] * out)); m.position.z = k * [0.3, 1.1][i] * out; m.material.opacity = m.userData.full * (1 - u) ** 1.2; m.visible = u < 1; });
    this.balls.forEach((m, i) => { const flash = [1.05, 0.6][i] * (1 - u) ** 1.5, stay = [0.62, 0.38][i] * left * beat; m.scale.setScalar(Math.max(0.001, k * Math.max(flash, stay))); }); return u < 1 || this.t < this.hold;
  }
  dispose() { this.scene.remove(this.group); this.group.traverse((m) => m.material && m.material.dispose()); }
}
