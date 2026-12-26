// The Starer: the old giant on top of the town's wall, whose third eye burns whatever he looks at. A look only: nothing in the game puts him there yet.
// He's kin of Hymir, the giant in Hymiskviða whose stare bursts a pillar. He's built on the giants' bones, so his neck, hands and legs are where the others' are.
import { THREE, V, UP, clamp, clamp01, dir, lerp } from '../math.js';
import { Giant, BUILDS, restPose, solvePose, reach } from '../giant.js';
import { WALL_HEIGHT, WALL_THICK } from '../layout.js';
import { GiantArt, buildNorse, inHead } from './giant.js';
import { bareEyes } from './norse.js';
import { spotColor } from './look.js';
import { Skin } from './body.js';
import { ThirdEye, THIRD, whiskers, tail } from './elder.js';

const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
export const STARE = { wake: 1.4, aim: 2.6, hold: 0.45, fire: 1.3, rest: 1.6 }; // seconds: his own eyes shut and then the third one's lids part, the thin light follows her and grows, it stops dead, the beam, and the eye shuts again. First guesses, only for the look
let made = null;
// The lids of his own two eyes, shut: a fold of ice with a dark line under it.
function shutLids([fw, fd]) { const s = new Skin(['a']), w = { a: 1 }, at = (k, x, y, z) => V(k * x * fw, y, z * fd), line = new THREE.Color(0x14284a), lid = new THREE.Color(0x4a7196); for (const k of [-1, 1]) { s.patch([at(k, 0.2, 0.86, -1.04), at(k, 0.42, 0.79, -1.06), at(k, 0.72, 0.89, -0.88), at(k, 0.7, 1.02, -0.88), at(k, 0.4, 1.04, -1.05), at(k, 0.2, 0.98, -1.04)], w, lid, V(k * 0.4, 0.93, 0.4)); s.patch([at(k, 0.19, 0.87, -1.055), at(k, 0.42, 0.8, -1.075), at(k, 0.74, 0.9, -0.885), at(k, 0.72, 0.86, -0.88), at(k, 0.42, 0.75, -1.06), at(k, 0.2, 0.83, -1.05)], w, line, V(k * 0.4, 0.93, 0.4)); } return s.geometry(); }

export class StarerArt extends GiantArt {
  constructor(scene) {
    if (!made) { const m = buildNorse(3), look = m.look; made = { ...m, eyes: bareEyes(look, spotColor), lids: shutLids(look.head) }; }
    super(scene, 0, true, made); const head = made.look.head, on = (g, to) => { const m = new THREE.Mesh(g, this.material); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
    this.third = new ThirdEye(head, this.material); this.skull.add(this.third.group); on(whiskers(head), this.low);
    this.tails = [-1, 1].map((k) => { const t = tail(k), top = new THREE.Group(), low = new THREE.Group(); on(t.up, top); on(t.low, low); low.position.copy(t.knee); top.add(low); this.group.add(top); return { k, top, low }; });
  }
  update(t, alpha, dt) {
    super.update(t, alpha, dt); const now = t.time; this.third.open(t.eye.open, t.eye.power); this.lids.geometry.boundingBox || this.lids.geometry.computeBoundingBox(); const top = this.lids.geometry.boundingBox.max.y, down = t.shut || 0; this.eyes.visible = down < 0.99; this.lids.visible = down > 0.01; this.lids.scale.y = Math.max(0.01, down); this.lids.position.y = top * (1 - down); // his own lids come down slowly over the light
    // The beard hangs straight down from the chin whichever way the head tips, and swings a little late.
    const chin = this.on('head', this.bind.neck.clone().add(inHead(V(0, -0.28, -0.93)))); this.group.worldToLocal(chin); for (const { k, top, low } of this.tails) { top.position.copy(chin).add(V(k * 0.5, -0.25, 0)); const s = Math.sin(now * 0.8 + k * 0.5); top.rotation.set(0.04 + 0.02 * s, 0, k * 0.05 + 0.015 * Math.sin(now * 0.6)); low.rotation.set(0.03 * Math.sin(now * 0.8 + k * 0.5 - 0.9), 0, -k * 0.03 + 0.02 * Math.sin(now * 0.6 - 0.8)); }
  }
  // The middle of the third eye, out in the world.
  get pupil() { const [fw, fd] = this.model.look.head; return this.on('head', this.bind.neck.clone().add(inHead(V(0, THIRD.y, (THIRD.z - THIRD.deep) * fd)))); }
}

// Sits him on the wall: `at` is a spot on its middle line, `yaw` the way he faces, into the town. `target` is what he stares at, or null.
export class Starer extends Giant {
  constructor(city, at, yaw) {
    super(city, at, yaw, () => 0.4, false); this.build = BUILDS.kinds[3]; this.pose = restPose(this.build); this.eye = { open: 0, power: 0 }; this.time = 0; this.head = [0, 0]; this.speed = [0, 0]; this.lean = 0; this.stage = 'rest';
    this.pos.copy(at).addScaledVector(V(-Math.sin(yaw), 0, -Math.cos(yaw)), WALL_THICK / 2 - 2.1); this.pos.y = WALL_HEIGHT + 1.35 - this.pose.pelvisY; this.prevPos.copy(this.pos); this.sit(1);
  }
  // `u` is where he is in a stare, from 0 to 1, for each of its parts: { wake, aim, fire }.
  step(dt, target, { wake = 0, aim = 0, fire = 0 } = {}) {
    // His own eyes shut first, then a beat, and then the third one opens.
    this.time += dt; this.sway += dt; const w = smooth((wake - 0.38) / 0.62), a = clamp01(aim); this.eye.open = w * (0.82 + 0.06 * Math.sin(this.time * 1.3)) + 0.16 * smooth(a * 1.4 - 0.4) * w + 0.06 * fire; this.eye.power = w * (0.3 + 0.6 * a) + 1.1 * fire; this.shut = smooth(wake / 0.34); this.blind = this.shut > 0.9 ? 1 : 0;
    this.lean += ((0.5 * w + 0.5 * fire) - this.lean) * (1 - Math.exp(-dt * 3)); const to = target && target.clone().sub(this.out(this.local.eyes)), yaw = to ? clamp(Math.atan2(-to.x, -to.z) - this.yaw, -9, 9) : 0, turn = Math.atan2(Math.sin(yaw), Math.cos(yaw)), down = to ? Math.atan2(-to.y, Math.hypot(to.x, to.z)) : 0.1;
    const want = [clamp(turn, -0.95, 0.95), clamp(down, -0.3, 0.75)]; for (let i = 0; i < 2; i++) { this.speed[i] += ((want[i] - this.head[i]) * 7 - this.speed[i] * 5) * dt; this.head[i] += this.speed[i] * dt; } this.sit(dt, fire); // slow to start and slow to stop: he's old
  }
  sit(dt, fire = 0) {
    const p = this.pose, breath = Math.sin(this.time * 0.8), [yaw, down] = this.head, l = this.lean, shake = fire * 0.012 * Math.sin(this.time * 71);
    p.pelvisY = 8.62; p.pelvisZ = 0.1; p.pelvisX = 0; p.pitch = 0.42 + 0.02 * breath + 0.1 * l; p.roll = 0.04; p.twist = yaw * 0.35; p.headYaw = yaw * 0.65; p.headPitch = down - p.pitch * 0.55 - 0.02 - 0.06 * fire + shake; p.headRoll = -0.05 * (1 - l);
    // Legs over the edge, one hanging a little lower. Both hands on the wall's edge, one further forward, and his weight on them.
    p.footL.set(-1.7, 3.95, -4.35); p.footR.set(1.55, 3.6, -3.7 + 0.08 * Math.sin(this.time * 0.7)); p.toesL = p.toesR = 0; p.curl = 0.1;
    p.handL.set(-3.35, 7.95, -0.9); p.handR.set(3.15, 7.95, -1.75); p.gripL = p.gripR = p.flatL = p.flatR = 1; p.press = true;
    this.prevLocal = this.local; this.local = solvePose(p); this.prevLocal = this.local; this.refresh();
  }
}

// His light: a thin line that follows her and grows, then the beam. Round and bright in the middle, blue at the edge.
export class Stare {
  constructor(scene) {
    const tube = (color, opacity, n = 10) => { const g = new THREE.CylinderGeometry(1, 1, 1, n, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.FrontSide, fog: false })); m.material.userData.shine = true; m.frustumCulled = false; m.visible = false; scene.add(m); return m; };
    this.scene = scene; this.halo = tube(0x0a84ff, 0.16); this.mid = tube(0x0a7dff, 0.8); this.core = tube(0xc8f0ff, 1); this.all = [this.halo, this.mid, this.core];
    const ball = (r, color, opacity) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false })); m.material.userData.shine = true; m.visible = false; scene.add(m); return m; };
    this.burst = [ball(1, 0x0a7dff, 0.55), ball(0.62, 0xc8f0ff, 0.95)]; this.time = 0;
  }
  // aim: 0 to 1, how far the thin light has grown. fire: 0 to 1, how much of the beam there is.
  update(dt, from, to, aim, fire) {
    this.time += dt; const far = from.distanceTo(to), beat = 1 + 0.07 * Math.sin(this.time * 53) + 0.05 * Math.sin(this.time * 91), thin = aim > 0 && fire <= 0, w = fire > 0 ? 0.95 * smooth(fire) * beat : 0.035 + 0.13 * aim * aim;
    this.all.forEach((m, i) => { m.visible = thin ? i > 0 : fire > 0; m.position.copy(from); m.lookAt(to); const r = w * [1.75, 1, 0.36][i]; m.scale.set(r, r, far); }); this.mid.material.opacity = thin ? 0.25 + 0.6 * aim : 0.62; this.core.material.opacity = thin ? 0.12 + 0.8 * aim * aim : 1;
    this.burst.forEach((m, i) => { m.visible = fire > 0; m.position.copy(to); m.rotation.set(this.time * 9, this.time * 7 + i, 0); m.scale.setScalar(Math.max(0.01, 3.1 * smooth(fire) * beat)); });
  }
}
