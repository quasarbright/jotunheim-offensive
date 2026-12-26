// Giants: a 15 meter body posed from joints, and the brain that walks it around and reaches for you.
// The joints are the truth for hooks, collisions and cuts. The mesh is drawn from the same joints.
// Local space: forward is -Z, right is +X, feet on y = 0.
import { V, UP, clamp, clamp01, lerp, ratio, dir, flat, angle, THREE } from './math.js';
import { TICK, GIANT, SLASH, WATCH } from './config.js';
import { closestOnSegment } from './world.js';
import { clear } from './city.js';
import { injuryPose, eased } from './art/poses.js';
import { DOWN, RISE, TURNS, between, caught, needs, plan } from './art/falls.js';
import { rig, arm, place, move, eager, fling } from './arms.js';

export const BODY = {
  hip: 0.95, thigh: 3.95, shin: 3.95, ankle: 0.55, spine: 3.9, shoulder: 1.6, shoulderDrop: 0.1,
  neck: 1.25, head: 1.6, upperArm: 2.9, foreArm: 2.7, hand: 1.25, pelvis: 8.62,
};
// Its arms, and what they can't go through: chest and belly here, the head, legs and other arm wherever they are.
export const ARM = rig({ shoulder: V(BODY.shoulder, BODY.spine - BODY.shoulderDrop, 0), upper: BODY.upperArm, fore: BODY.foreArm, hand: BODY.hand, fat: 0.42, solid: [[V(0, 2.75, 0), V(1.55, 1.7, 1.15)], [V(0, 0.7, 0), V(1.2, 1.7, 1)]] });
// How far the jaw is drawn for `pose.jaw`: all the way open is really wide, a little open is only a little.
export const gapes = (jaw) => jaw * (1 + 0.42 * jaw * jaw);
export const EAT = { close: 0.38, raise: 1.25, drop: 0.42 }; // the hand shuts round you before it lifts; then, in seconds before it swallows you, goes up over its mouth and lets go
export const PARTS = [ // [name, from joint, to joint, radius]
  ['pelvis', 'pelvis', 'waist', 1.0], ['chest', 'waist', 'chest', 1.2], ['neck', 'chest', 'neck', 0.55], ['head', 'neck', 'headTop', 0.72],
  ...['L', 'R'].flatMap((s) => [
    ['upperArm' + s, 'shoulder' + s, 'elbow' + s, 0.5], ['foreArm' + s, 'elbow' + s, 'wrist' + s, 0.42], ['hand' + s, 'wrist' + s, 'fingers' + s, 0.5],
    ['thigh' + s, 'hip' + s, 'knee' + s, 0.72], ['shin' + s, 'knee' + s, 'ankle' + s, 0.5], ['foot' + s, 'heel' + s, 'toe' + s, 0.32],
  ]),
];

const rotX = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return V(v.x, v.y * c - v.z * s, v.y * s + v.z * c); };
const rotY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return V(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); };
const rotZ = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return V(v.x * c - v.y * s, v.x * s + v.y * c, v.z); };

// Two-bone reach from a to target: returns the middle joint and where the end really gets to.
export function reach(a, target, l1, l2, pole, slack = 0.02) {
  const to = target.clone().sub(a), d = clamp(to.length(), Math.abs(l1 - l2) + 0.2, l1 + l2 - slack), u = dir(to);
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const p = dir(pole.clone().addScaledVector(u, -pole.dot(u)));
  return { mid: a.clone().addScaledVector(u, x).addScaledVector(p, h), end: a.clone().addScaledVector(u, d) };
}

export const restPose = () => ({
  pelvisY: BODY.pelvis, pelvisX: 0, pelvisZ: 0, pitch: 0.06, roll: 0, twist: 0, headPitch: 0, headYaw: 0, headRoll: 0, fall: 0, jaw: 0,
  handL: V(-2.5, 7.2, -0.8), handR: V(2.5, 7.2, -0.8), footL: V(-1.15, 0, 0), footR: V(1.15, 0, 0), curl: 0.2,
});

// From the space of the upper body, where arms live, to the giant's own, and back.
export const trunk = (p) => {
  const pelvis = V(p.pelvisX, p.pelvisY, p.pelvisZ);
  return { turn: (v) => rotY(rotZ(rotX(v, -p.pitch), p.roll), p.twist), out(v) { return this.turn(v).add(pelvis); }, in: (v) => rotX(rotZ(rotY(v.clone().sub(pelvis), -p.twist), -p.roll), p.pitch) };
};
const smooth = (u) => { const t = clamp01(u); return t * t * (3 - 2 * t); };
// Turns a few pose numbers into every joint position, in local space.
export function solvePose(p) {
  const j = {}, B = BODY, turn = p.turn || 0; // turn: the hips and legs, round from the way it stands
  j.pelvis = V(p.pelvisX, p.pelvisY, p.pelvisZ);
  const torso = (v) => rotY(rotZ(rotX(v, -p.pitch), p.roll), p.twist).add(j.pelvis);
  j.waist = rotY(rotX(V(0, 1.4, 0), -p.pitch * 0.5), p.twist * 0.4 + turn * 0.6).add(j.pelvis);
  j.chest = torso(V(0, B.spine, 0));
  const head = (v) => rotY(rotZ(rotX(v, -p.pitch * 0.55 - p.headPitch), p.roll * 0.5 + p.headRoll), p.twist + p.headYaw).add(j.chest);
  j.neck = head(V(0, B.neck, -0.15)); j.headTop = head(V(0, B.neck + B.head, -0.45));
  j.mouth = head(V(0, B.neck + 0.42 - 0.48 * gapes(p.jaw), -1.45)); /* the middle of the gap: it goes down with the jaw */ j.face = head(V(0, B.neck + 1.45, -1.75));
  j.eyes = head(V(0, B.neck + 1.47, -1.4));
  j.neckSpot = torso(V(0, B.spine + 0.85, 0.75));
  for (const [s, k] of [['L', -1], ['R', 1]]) {
    const sh = j['shoulder' + s] = torso(V(k * B.shoulder, B.spine - B.shoulderDrop, 0));
    const hand = p['hand' + s], own = p.arms && p.arms[s];
    if (own) {
      const a = place(ARM, own.c, p.curl * (p.grip === s ? 1 : 0.7)), side = (v) => V(v.x * k, v.y, v.z); for (const n of ['shoulder', 'elbow', 'wrist', 'fingers']) j[n + s] = torso(side(a[n]));
      j['hinge' + s] = trunk(p).turn(side(a.upper).cross(side(a.bend)));
    }
    if (!own) {
      const up = clamp01((hand.y - sh.y + 1) / 3), arm = reach(sh, hand, B.upperArm, B.foreArm, rotY(V(k * lerp(0.7, 1, up), -0.5, lerp(0.9, -0.15, up)), p.twist)); // elbows point back, then out to the side as the hand goes up
      j['elbow' + s] = arm.mid; j['wrist' + s] = arm.end;
      const along = dir(arm.end.clone().sub(arm.mid)).addScaledVector(V(-k * 0.6, 0, -0.5), p.curl);
      j['fingers' + s] = arm.end.clone().addScaledVector(dir(along), B.hand); j['hinge' + s] = dir(arm.mid.clone().sub(sh).cross(arm.end.clone().sub(arm.mid)));
    }
    const grip = p['grip' + s] || 0;
    if (grip > 0) { // a hand that has to be exactly there: on the ground, holding it up
      const sh = j['shoulder' + s], at = j['wrist' + s].clone().lerp(hand, grip), line = dir(at.clone().sub(sh)), off = (v) => dir(v.addScaledVector(line, -v.dot(line))), bent = off(j['elbow' + s].clone().sub(sh)), want = off(rotY(V(k * 0.75, 0.1, 0.65), p.twist)), pole = bent.clone().applyAxisAngle(line, Math.atan2(bent.clone().cross(want).dot(line), bent.dot(want)) * clamp01(grip / 0.7)), arm = reach(sh, at, B.upperArm, B.foreArm, pole);
      j['elbow' + s] = arm.mid; j['wrist' + s] = arm.end; const flat = p['flat' + s] || 0, along = dir(arm.end.clone().sub(arm.mid)).lerp(rotY(V(k * 0.3, 0, -1), p.twist), flat);
      j['fingers' + s] = arm.end.clone().addScaledVector(dir(along), B.hand); j['hinge' + s] = dir(arm.mid.clone().sub(sh).cross(arm.end.clone().sub(arm.mid)));
    }
    const hip = j['hip' + s] = rotY(V(k * B.hip, -0.3, 0), p.twist * 0.3 + turn * 0.7).add(j.pelvis), toes = p['toes' + s] || 0, round = (v) => rotY(v, turn);
    const foot = p['foot' + s], leg = reach(hip, V(foot.x, foot.y + B.ankle, foot.z), B.thigh, B.shin, round(V(k * 0.12, toes, toes - 1)));
    j['knee' + s] = leg.mid; j['ankle' + s] = leg.end;
    j['calf' + s] = leg.mid.clone().lerp(leg.end, 0.7).add(round(V(0, -0.4 * toes, 0.45 * (1 - toes))));
    const drop = foot.y > 0.1 ? -0.25 : -0.22;
    j['heel' + s] = leg.end.clone().add(round(V(0, lerp(drop, -0.3, toes), lerp(0.55, -0.22, toes)))); j['toe' + s] = leg.end.clone().add(round(V(k * 0.15, lerp(foot.y > 0.6 ? -0.6 : drop, 1.6, toes), lerp(-1.6, -0.22, toes))));
  }
  if (p.fall && !p.flat) for (const k in j) { // tipping over around the ankles
    const v = rotX(j[k], -p.fall * Math.PI / 2 * 0.97); if (/^hinge/.test(k)) { j[k].copy(v); continue; } j[k].set(v.x, Math.max(v.y + p.fall * 0.9, 0.4), v.z);
  }
  return j;
}

const near = (a, b, t) => a.lerp(b, t);
let nextId = 1;

export class Giant {
  constructor(city, pos, yaw = 0, rand = Math.random) {
    this.id = nextId++; this.city = city; this.world = city.world; this.rand = rand;
    this.pos = pos.clone(); this.yaw = yaw; this.prevPos = pos.clone(); this.prevYaw = yaw;
    this.pose = { ...restPose(), arms: { L: arm(), R: arm() } }; this.local = solvePose(this.pose); this.prevLocal = this.local;
    this.state = 'idle'; this.t = 0; this.speed = 0; this.phase = 0; this.walkRatio = 0.7 + 0.3 * rand();
    this.clock = { attack: 0, bite: 0, turn: 0, walk: 0.5 }; this.alert = 0; this.hiddenFor = 0; this.blockedFor = 0;
    this.injured = { L: 0, R: 0, knee: 0 }; this.severed = { L: false, R: false }; this.footless = { L: false, R: false }; this.blind = 0; this.down = false; this.chipped = null; this.downAs = null; this.cutLegs = { L: false, R: false }; this.swipe = null; this.felt = 0; this.only = null; this.eatAt = GIANT.eatTime; this.dead = false; this.gone = false; this.deadFor = 0;
    this.attack = null; this.path = null; this.holding = null; this.bump = 0; this.contact = 0;
    this.events = []; this.sway = rand() * 9; this.pitch = 0.88 + 0.22 * (this.sway * 7.31 % 1); this.voiceIn = GIANT.groan[1] * (0.2 + 0.8 * (this.sway * 3.77 % 1)); this.roarIn = 0; this.angry = false; this.refresh(); // each has a voice of its own
  }

  // --- shape --------------------------------------------------------------------------------
  refresh() {
    this.cos = Math.cos(this.yaw); this.sin = Math.sin(this.yaw);
    this.joints = {};
    for (const k in this.local) if (!/^hinge/.test(k)) this.joints[k] = this.out(this.local[k]);
    this.shape = PARTS.map(([bone, a, b, r]) => ({ bone, a: this.joints[a], b: this.joints[b], r }));
  }
  out(v) { return V(v.x * this.cos + v.z * this.sin + this.pos.x, v.y + this.pos.y, -v.x * this.sin + v.z * this.cos + this.pos.z); }
  in(p) { const x = p.x - this.pos.x, z = p.z - this.pos.z; return V(x * this.cos - z * this.sin, p.y - this.pos.y, x * this.sin + z * this.cos); }
  capsules() { return this.shape; }
  // A copy, so nobody can move the giant's own joint. The neck can be cut all the way round, so with `from` you get the spot on it that faces there.
  point(part, from) {
    if (part !== 'neckSpot' || !from) return this.joints[part] && this.joints[part].clone();
    const { neckSpot, neck } = this.joints, mid = neckSpot.clone().lerp(neck, 0.6).setY(neckSpot.y), out = V(from.x - mid.x, 0, from.z - mid.z), r = Math.max(0.5, Math.hypot(neckSpot.x - mid.x, neckSpot.z - mid.z)); return mid.addScaledVector(dir(out), r);
  }
  get forward() { return V(-this.sin, 0, -this.cos); }
  hand(s) { return this.joints['wrist' + s].clone().lerp(this.joints['fingers' + s], 0.6); }
  // Which way the palm of a gripping hand faces.
  palm(s) { const w = this.joints['wrist' + s], d = this.joints['fingers' + s].clone().sub(w); d.y *= 0.25; d.normalize(); const up = dir(V(0, 1, 0).addScaledVector(d, -d.y)); return up.cross(d).multiplyScalar(s === 'L' ? -1 : 1); }
  // A hook remembers where along a bone it bit, so it rides the bone as it moves.
  boneFrame(bone) {
    const s = this.shape.find((c) => c.bone === bone), y = dir(s.b.clone().sub(s.a));
    let x = this.forward.cross(y); if (x.lengthSq() < 1e-3) x = V(this.cos, 0, -this.sin); x.normalize();
    return new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)).setPosition(s.a);
  }
  toLocal(bone, p) { return p.clone().applyMatrix4(this.boneFrame(bone).invert()); }
  turnOf(bone) { return new THREE.Quaternion().setFromRotationMatrix(this.boneFrame(bone)); }
  toWorld(bone, p) { return p.clone().applyMatrix4(this.boneFrame(bone)); }

  // What it goes back to when it's done with something: hurt parts come first.
  settle() {
    this.attack = null; this.swipe = null;
    if (this.downAs && this.down) { if (this.injured.knee > 0) this.go('kneel'); else { this.down = false; this.cutLegs = { L: false, R: false }; this.goneDown.from = caught(this.pose); this.go('rise'); } return; } // it needs its hands to hold itself up, blind or not
    if (this.state === 'rise') this.downAs = null; if (this.injured.knee <= 0) this.cutLegs = { L: false, R: false };
    if (this.blind > GIANT.flail) this.go('clutch'); else if (this.blind > 0) { this.swipeIn = 0.2 + this.rand() * 0.6; this.lurch = 0; this.go('flail'); }
    else if (this.down && this.injured.knee > 0) this.go('kneel'); else if (this.down) { this.down = false; this.go('rise'); } else this.go('idle');
  }
  emit(type, data = {}) { this.events.push({ type, giant: this, ...data }); }
  go(state) { this.state = state; this.t = 0; }

  // --- brain --------------------------------------------------------------------------------
  tick(player, others, dt = TICK) {
    this.prevPos.copy(this.pos); this.prevYaw = this.yaw; this.prevLocal = this.local;
    this.t += dt; this.sway += dt; this.contact = Math.max(0, this.contact - dt); this.bump = Math.max(0, this.bump - dt);
    for (const k in this.clock) this.clock[k] = Math.max(0, this.clock[k] - dt);
    for (const k of ['L', 'R']) { this.injured[k] = Math.max(0, this.injured[k] - dt); if (!this.injured[k]) this.severed[k] = false; if (this.injured.knee <= GIANT.footGrows) this.footless[k] = false; } // hands grow back as they heal, feet in time to stand on
    if (this.dead) this.tickDead(dt);
    else {
      this.speakUp(dt);
      const alive = player && !player.dead;
      if (this.state !== 'fall') this.injured.knee = Math.max(0, this.injured.knee - dt);
      this.blind = Math.max(0, this.blind - dt);
      this.feel(alive ? player : null, dt);
      switch (this.state) {
        case 'fall': this.speed = 0; if (this.t > (this.downAs ? DOWN.fall[this.downAs] : 1)) this.settle(); break;
        case 'kneel':
          if (this.injured.knee <= 0) this.settle(); else if (alive) { if (!this.tryBite(player) && !this.downAs) this.tryAttack(player); }
          break;
        case 'clutch': this.speed = lerp(this.speed, 0, 0.1); if (this.blind <= GIANT.flail) { this.swipeIn = 0.2 + this.rand() * 0.5; this.lurch = 0; this.go('flail'); } break;
        case 'flail': this.tickFlail(others, dt); break;
        case 'rise': this.speed = 0; if (this.t > (this.downAs ? DOWN.rise[this.downAs] : 1.9)) this.settle(); break;
        case 'attack': this.speed = lerp(this.speed, 0, 0.1); this.tickAttack(player, dt); break;
        case 'eat': this.speed = 0; if (this.t > this.eatAt + (this.holding ? 0.8 : 2)) { // stands there while you go down
          this.holding = null; this.clock.attack = GIANT.attackCooldown * 1.5; this.settle(); } break;
        case 'turn': this.yaw += this.turnBy * dt / GIANT.turnTime * (Math.PI / 2) * Math.sin(Math.PI * clamp01(this.t / GIANT.turnTime)); this.speed = 0; if (this.t >= GIANT.turnTime) { if (this.aggro) this.clock.turn = GIANT.turnCooldown; this.go('idle'); } break;
        default: this.roam(alive ? player : null, others, dt);
      }
    }
    this.animate(player, dt);
    this.refresh();
  }

  facing(p) { const v = this.in(p); return Math.atan2(-v.x, -v.z); } // signed, + is to its left

  // Its voice, on its own clock, so nothing it does ever depends on it. It roars the moment it notices you, and groans now and then the rest of the time.
  speakUp(dt) {
    this.roarIn = Math.max(0, this.roarIn - dt); this.voiceIn -= dt; if (this.aggro !== this.angry) { this.angry = this.aggro; if (this.angry && !this.holding) this.roar(); }
    if (this.voiceIn <= 0) { if (['idle', 'turn'].includes(this.state)) this.emit('roar', { mood: 'idle' }); this.rest(); }
  }
  rest() { const [a, b] = GIANT.groan; this.voiceIn = a + (b - a) * (Math.abs(this.sway * 5.13 + this.yaw) % 1); }
  roar() { if (this.roarIn > 0 || this.dead) return; this.roarIn = GIANT.roarGap; this.rest(); this.emit('roar', { mood: 'angry' }); }
  get aggro() { return this.alert >= GIANT.alertLimit; }
  // It takes a giant a few seconds to notice you: sooner when you are close, in front of it or hooked
  // to it, and hardly ever from behind. Losing sight of you for a while makes it forget.
  notice(player, dt) {
    const d = Math.hypot(player.pos.x - this.joints.headTop.x, player.pos.z - this.joints.headTop.z), front = Math.cos(this.facing(player.pos));
    const near = d < 6 ? 5 : d < 12 ? 3 - d / 12 : d < 54 ? 1 - (d - 12) / 42 : -ratio(d, 54, 60);
    const side = front < -0.5 ? -(1 - ratio(front, -1, -0.5)) : ratio(front, -0.5, 0.5);
    const hooked = player.hooks.some((h) => h.state === 'attached' && h.giant === this);
    this.hiddenFor = this.world.blocked(this.joints.headTop, player.pos) ? this.hiddenFor + dt : 0;
    if (this.hiddenFor > GIANT.forgetHidden || (this.aggro && this.blockedFor > GIANT.forgetBlocked)) { this.alert = 0; this.hiddenFor = 0; this.blockedFor = 0; this.clock.walk = 1; }
    else if (!this.hiddenFor || this.aggro) this.alert = clamp(this.alert + 1.2 * (20 * near + 10 * side + 15 * hooked) * dt, 0, 100);
  }

  // Blind: goes wild near where it was cut, whirling, lurching and swinging one arm after the other. It never aims.
  tickFlail(others, dt) {
    const r = this.rand;
    if (this.blind <= 0) { this.alert = 0; this.settle(); return; }
    if (this.down) this.speed = 0;
    else {
      if ((this.lurch -= dt) <= 0) {
        this.lurch = 0.4 + r() * 0.8; const away = this.hurtAt ? Math.hypot(this.hurtAt.x - this.pos.x, this.hurtAt.z - this.pos.z) : 9, back = this.hurtAt && away > 7 ? this.facing(this.hurtAt) : 0;
        this.whirl = back ? clamp(back, -1, 1) * 2 : (this.whirl > 0 ? -1 : 1) * (0.9 + 1.9 * r()) * (r() < 0.25 ? -1 : 1); this.lurchSpeed = r() < 0.35 ? 0 : GIANT.chaseSpeed * (0.4 + 0.6 * r());
      }
      this.spin = (this.spin || 0) + clamp((this.whirl || 0) - (this.spin || 0), -9 * dt, 9 * dt); this.yaw += this.spin * dt; this.speed += clamp(this.lurchSpeed - this.speed, -9 * dt, 9 * dt); this.move(others, dt, true);
    }
    const s = this.swipe;
    if (s) { s.t += dt; if (s.t >= GIANT.swipeEnd + 0.06) { this.lastSwipe = s.side; this.swipe = null; this.swipeIn = r() * GIANT.swipeGap; } return; }
    if ((this.swipeIn -= dt) > 0) return;
    const free = ['L', 'R'].filter((k) => this.injured[k] <= 0); if (!free.length) { this.swipeIn = 0.5; return; }
    const side = free.length > 1 && this.lastSwipe && r() < 0.8 ? (this.lastSwipe === 'L' ? 'R' : 'L') : free[Math.floor(r() * free.length)], k = side === 'L' ? -1 : 1, top = this.down ? 9.5 : 14.5;
    this.swipe = { side, both: free.length > 1 && r() < GIANT.bothArms, t: 0, back: r() < 0.5, aim: V(k * (r() * 1.6 - 0.8), r() < 0.25 ? 1 + r() * 2 : 3 + r() * (top - 3), -1.8 - r() * 3.6) }; this.emit('attack', { kind: 'swipe' });
  }

  // Which way its face points, out in the world.
  get faceWay() { const a = this.yaw + this.pose.twist + this.pose.headYaw; return V(-Math.sin(a), 0, -Math.cos(a)); }
  // Its mouth: where it is, which way it faces, and how far open it's drawn, 0 to 1. Everything that opens or shuts a jaw goes through `pose.jaw`, whatever the head looks like.
  get maw() { return { at: this.joints.mouth, way: this.faceWay, open: this.pose.jaw }; }
  // It sees you flying at its head: in front of its face, in the open, and on a path that goes by close to it. Once its mouth is open it takes a wider miss to shut it.
  sees(player) {
    if (!player || player.dead || player.grabbed || player.grounded || this.dead || this.blind > 0 || this.holding || !this.aggro || this.hiddenFor > 0) return false;
    const at = this.joints.mouth, to = at.clone().sub(player.pos), d = to.length(), v = player.vel, s = v.length(); if (s < WATCH.speed || d > WATCH.sees || d < 0.1) return false;
    if (dir(flat(to).negate()).dot(this.faceWay) < Math.cos(WATCH.view)) return false;
    const when = to.dot(v) / (s * s); if (when < 0 || when > WATCH.ahead) return false; return to.addScaledVector(v, -when).length() < (this.gaping ? WATCH.keep : WATCH.path);
  }
  // How soon your path passes the mouth, if it goes close enough to bite. Only from the front, in the air.
  mouthPass(player) {
    const m = this.local.mouth; if (player.grounded || player.speed < 6 || this.in(player.pos).z > m.z) return null;
    const to = this.out(m).sub(player.pos), when = clamp(to.dot(player.vel) / player.vel.lengthSq(), 0, 1.6);
    return to.addScaledVector(player.vel, -when).length() < GIANT.bitePath ? when : null;
  }
  // How soon your path brings you close enough to cut the front of its neck. It only counts from in front, and when you come from further out than it can judge, it starts late.
  throatPass(player) {
    const v = player.vel, s2 = v.lengthSq(), spot = this.point('neckSpot', player.pos), to = spot.clone().sub(player.pos); if (player.grounded || s2 < 36 || this.in(player.pos).z > this.local.mouth.z || to.length() > GIANT.biteSees) return null;
    const when = to.dot(v) / s2, off = (p) => { const d = p.clone().sub(player.pos); return d.addScaledVector(v, -clamp(d.dot(v) / s2, 0, 1.6)).length(); }, gap = off(spot); if (when < 0 || gap > GIANT.throat || gap > off(this.point('eyes'))) return null;
    return Math.max(0, when - GIANT.biteLunge / Math.sqrt(s2));
  }
  // Whether its head can turn to you. With a chipped neck only what's straight ahead of its body is.
  canFace(p) { return !this.chipped || Math.abs(this.facing(p)) < GIANT.stiff; }
  // Too close to the mouth, whether it had noticed you or not. Only from the front.
  tryBite(player) {
    this.saving = false; if (this.clock.bite > 0 || player.grabbed || player.evade || player.stun || !this.canFace(player.pos)) return false;
    const low = this.aggro || this.point('neckSpot', player.pos).distanceTo(player.pos) < GIANT.biteFeels ? this.throatPass(player) : null; // one that hasn't noticed you still feels you right in front of its throat
    if (low !== null) { // going for the front of its neck: it snaps down at you just before you get there
      if (low > GIANT.biteWindup) { this.saving = true; return false; }
      this.attack = { kind: 'bite', low: true, side: 'L', aim: this.in(player.pos), hit: false }; this.go('attack'); this.emit('attack', { kind: 'bite', low: true }); return true;
    }
    const when = this.aggro ? this.mouthPass(player) : null;
    if (when !== null) { // coming right at its mouth: it keeps its hands down and times the bite
      if (when > GIANT.biteWindup + 0.14) { this.saving = true; return false; }
      this.attack = { kind: 'bite', side: 'L', aim: this.in(player.pos), hit: false }; this.go('attack'); this.emit('attack', { kind: 'bite' }); return true;
    }
    const m = this.local.mouth, now = this.in(player.pos), p = this.in(player.pos.clone().addScaledVector(player.vel, player.grounded ? 0 : GIANT.biteWindup + 0.1));
    if (now.z > m.z || p.z > m.z || (now.distanceTo(m) > 3.4 && (!this.aggro || p.distanceTo(m) > GIANT.reach * 0.55 || now.distanceTo(m) > 9))) return false;
    this.attack = { kind: 'bite', side: now.x < 0 ? 'L' : 'R', aim: p, hit: false }; this.alert = Math.max(this.alert, GIANT.alertLimit);
    this.go('attack'); this.emit('attack', { kind: 'bite' }); return true;
  }

  roam(player, others, dt) {
    let goal = null, chase = false;
    if (player) {
      if (this.tryBite(player)) return;
      this.notice(player, dt);
      if (this.aggro) {
        chase = true; if (this.tryAttack(player)) return;
        goal = flat(player.pos).setY(0);
        // Someone up on a roof is watched from the street below them.
        // Its arms are long, so it only needs room to within a few steps of you, not right up to the wall you're standing by.
        if (!walksTo(this.world, this.pos, goal)) goal = this.follow(goal);
        else this.path = null;
      }
    }
    if (!goal) goal = this.wander();
    const to = goal.clone().sub(this.pos).setY(0), dist = to.length();
    let a = this.facing(goal);
    const near = chase && dist < 4.5;
    if (Math.abs(a) > THREE.MathUtils.degToRad(this.speed > 1 ? 100 : 75) && this.clock.turn <= 0 && dist > 1.5) {
      this.turnBy = clamp(a, -Math.PI, Math.PI); this.clock.turn = chase ? GIANT.turnCooldown : 0.6; this.go('turn'); return;
    }
    if (near) a = this.facing(player.pos);
    const deg = Math.abs(THREE.MathUtils.radToDeg(a)), rate = (deg > 90 ? deg - 90 : deg) / 90 * 0.92 + 0.262; // past a right angle it has to stop and turn round
    this.yaw += clamp(a, -rate * dt, rate * dt);
    const want = near ? 0 : (chase ? GIANT.chaseSpeed : GIANT.wanderSpeed * this.walkRatio) * clamp01(1.25 - Math.abs(a) / 1.6);
    this.speed += clamp(want - this.speed, -4 * dt, 2.4 * dt);
    if (this.clock.walk > 0 && !chase) this.speed = lerp(this.speed, 0, 0.08);
    this.move(others, dt, chase);
  }
  move(others, dt, chase) {
    const step = this.forward.multiplyScalar(this.speed * dt), before = this.pos.clone();
    this.pos.add(step);
    for (const o of others) if (o !== this && !o.dead) { // giants keep out of each other's way
      const d = Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z);
      if (d < 7.2 && d > 0.01) { const k = Math.min(0.1, (7.2 - d) / 2) / d; this.pos.x += (this.pos.x - o.pos.x) * k; this.pos.z += (this.pos.z - o.pos.z) * k; }
    }
    const body = V(this.pos.x, 6, this.pos.z);
    this.world.collideSphere(body, 1.9, (n, depth) => { if (Math.abs(n.y) < 0.9) { this.pos.addScaledVector(flat(n), depth); body.addScaledVector(flat(n), depth); } });
    const moved = Math.hypot(this.pos.x - before.x, this.pos.z - before.z);
    if (this.speed > 1.5 && moved < this.speed * dt * 0.35) this.blockedFor += dt; else this.blockedFor = Math.max(0, this.blockedFor - dt * 2);
    if (this.blockedFor > 1 && !chase) { this.path = null; this.target = null; this.blockedFor = 0; }
    const was = this.phase; this.phase = (this.phase + moved / 8.6) % 1;
    for (const at of [0.25, 0.75]) if (was < at && this.phase >= at || (was > this.phase && at < 0.5 && was < 1 && this.phase >= at)) this.emit('step');
  }
  nearestNode(p) { let best = null, bd = 1e9; for (const n of this.city.nodes) { const d = (n.x - p.x) ** 2 + (n.z - p.z) ** 2; if (d < bd) { bd = d; best = n; } } return best; }
  wander() {
    if (!this.target || Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z) < 3) {
      const from = this.target || this.nearestNode(this.pos);
      if (!this.target) this.target = from;
      else {
        const f = this.forward, options = from.links.filter((n) => n !== this.lastNode);
        const score = (n) => dir(flat(n.pos.clone().sub(from.pos))).dot(f) + this.rand() * 1.1 + (this.lure ? dir(flat(n.pos.clone().sub(from.pos))).dot(dir(flat(this.lure.clone().sub(from.pos)))) * 1.1 : 0);
        this.lastNode = from; this.target = (options.length ? options : from.links).reduce((a, n) => (score(n) > score(a) ? n : a));
      }
    }
    return this.target.pos;
  }
  // Shortest way through the streets toward somewhere it can't walk straight to.
  follow(goal) {
    const end = this.nearestNode(goal);
    if (!this.path || this.path.end !== end || !this.path.list.length) {
      const start = this.nearestNode(this.pos), cost = new Map([[start, 0]]), from = new Map(), open = [start];
      while (open.length) {
        open.sort((a, b) => cost.get(b) + b.pos.distanceTo(end.pos) - cost.get(a) - a.pos.distanceTo(end.pos));
        const n = open.pop(); if (n === end) break;
        for (const m of n.links) { const c = cost.get(n) + n.pos.distanceTo(m.pos); if (!cost.has(m) || c < cost.get(m)) { cost.set(m, c); from.set(m, n); if (!open.includes(m)) open.push(m); } }
      }
      const list = [end]; while (from.has(list[0])) list.unshift(from.get(list[0]));
      this.path = { end, list };
    }
    const l = this.path.list;
    while (l.length > 1 && (Math.hypot(l[0].x - this.pos.x, l[0].z - this.pos.z) < 4 || clear(this.world, this.pos, l[1].pos, 2))) l.shift();
    return l[0].pos;
  }

  // --- reaching for you --------------------------------------------------------------------------
  // Where you'll be when the hand gets there.
  predict(player) {
    if (player.grounded) return player.pos.clone();
    return player.pos.clone().addScaledVector(player.vel, GIANT.lead);
  }
  tryAttack(player) {
    if (this.clock.attack > 0 || this.saving || player.grabbed || player.evade) return false;
    const R = GIANT.reach, kneeling = this.state === 'kneel';
    const world = this.predict(player), p = this.in(world), now = this.in(player.pos);
    const hips = V(0, this.local.pelvis.y, 0), chest = V(0, this.local.shoulderL.y / 2 + this.local.shoulderR.y / 2, 0), neckSpot = this.local.neckSpot;
    const front = p.z < 0, both = this.injured.L > 0 && this.injured.R > 0;
    let kind = null;
    if (p.distanceTo(chest) <= R) {
      if (front) { if (!both && now.z < 0) kind = 'grab'; } else if (!both && !kneeling) {
        if (p.distanceTo(chest) > R * 0.8 && Math.abs(p.x) > R * 0.4) kind = 'grab';
        else if (player.speed > 15 && p.distanceTo(neckSpot) <= R * 0.4 && p.y - neckSpot.y <= 2 && p.y - neckSpot.y >= -1) kind = 'neckSpot';
      }
    } else if (p.distanceTo(hips) <= R && p.y <= hips.y - R * 0.2 && p.y >= hips.y - R * 0.5) {
      if (front ? now.z < 0 : Math.abs(p.x) >= R * 0.35 && Math.abs(p.x) <= R * 0.8) kind = both ? null : 'low';
    } else if (p.length() <= R * 1.05 && p.y <= 2 && front) kind = both ? null : 'low';
    // Down by its feet it kicks when you're a bit in front, stomps when you're beside or behind a leg or right under it, and now and then reaches down for you instead. Knocked down, you can only be picked up.
    const near = Math.hypot(now.x, now.z);
    if (!kneeling && now.y <= 2.6 && near < 6.2 && player.canStun !== false && !player.stun) {
      const foot = now.z < -2.4 && Math.abs(now.x) < 2.6 && player.canStun ? 'kick' : near < 3.6 && player.canStun ? 'stomp' : null, can = kind === 'low' || kind === 'grab';
      if (foot && !(can && this.rand() < GIANT.grabInstead)) kind = foot;
    }
    if (this.only && kind && !(player.stun)) { if (!['kick', 'stomp'].includes(kind)) return false; kind = this.only; } // the gym shows one at a time
    if (!kind) return false;
    let side = p.x < 0 ? 'L' : 'R';
    if (kind === 'stomp' || kind === 'kick') p.copy(now); else if (this.injured[side] > 0) { if (Math.abs(p.x) > 2) return false; side = side === 'L' ? 'R' : 'L'; }
    this.attack = { kind, side, aim: p, hit: false, kneeling };
    this.go('attack'); this.emit('attack', { kind });
    return true;
  }
  // Hanging around right against its body: after a good while it feels you there, turns its head and reaches back for you.
  feel(player, dt) {
    if (!player || player.grabbed || this.blind > 0 || !['idle', 'turn', 'kneel'].includes(this.state)) return;
    const wide = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z) > 9, gap = wide ? 9 : Math.min(...this.shape.map((c) => closestOnSegment(player.pos, c.a, c.b).distanceTo(player.pos) - c.r));
    this.felt = gap < GIANT.close ? this.felt + dt : Math.max(0, this.felt - dt); if (this.felt < GIANT.closeFor || player.stun) return;
    const p = this.in(player.pos), near = p.x < 0 ? 'L' : 'R', side = this.injured[near] > 0 ? (near === 'L' ? 'R' : 'L') : near, low = p.y < 3 && this.state !== 'kneel'; if (this.injured[side] > 0 && !low) return;
    this.felt = 0; this.alert = Math.max(this.alert, GIANT.alertLimit); this.attack = { kind: low ? 'stomp' : 'back', side: low ? near : side, aim: p, hit: false, kneeling: this.state === 'kneel' }; this.go('attack'); this.emit('attack', { kind: this.attack.kind });
  }
  // Attacks play a windup, then the reference's motion at a giant's pace.
  get swingTime() { return Math.max(0, this.t - GIANT.windup) * GIANT.pace; }
  get backAt() { return this.t / GIANT.back; } // 0 to 1 over a reach behind it
  get handOut() { const a = this.attack; return this.state === 'attack' && !['bite', 'stomp', 'kick'].includes(a.kind) && this.injured[a.side] <= 0; }
  get activeHand() {
    const a = this.attack, w = this.swipe; if (w) return this.state === 'flail' && w.t > GIANT.swipeBack && w.t <= GIANT.swipeEnd && this.injured[w.side] <= 0 ? w.side : null; if (!this.handOut) return null;
    if (a.kind === 'back') return this.backAt >= GIANT.backGrab[0] && this.backAt <= GIANT.backGrab[1] ? a.side : null;
    return this.swingTime > 0.3 && this.swingTime <= 0.67 ? a.side : null;
  }
  // Every hand that would hit you now: one, or both when it swings both arms at once.
  get liveHands() { const h = this.activeHand; return !h ? [] : this.swipe && this.swipe.both ? ['L', 'R'].filter((s) => this.injured[s] <= 0) : [h]; }
  // The hand coming for you, from the moment it starts forward.
  get reaching() { const a = this.attack; return this.activeHand || (this.handOut && (a.kind === 'back' ? this.backAt > 0.48 && this.backAt <= GIANT.backGrab[1] : this.t > GIANT.windup && this.swingTime <= 0.67) ? a.side : null); }
  get kicking() { return this.state === 'attack' && this.attack.kind === 'kick' && this.t >= GIANT.kickWindup && this.t <= GIANT.kickEnd ? this.attack.side : null; }
  get biting() { return this.state === 'attack' && this.attack.kind === 'bite' && this.t > GIANT.biteWindup + (this.attack.low ? 0 : 0.04) && this.t <= GIANT.biteWindup + 0.3; }
  // Snapping down at someone in front, its chin covers the front of its neck.
  covers(pos) { const a = this.attack; return this.state === 'attack' && !!a.low && this.t > GIANT.biteWindup - 0.1 && this.t <= GIANT.biteWindup + 0.3 && this.in(pos).z < this.local.neckSpot.z; }
  get stomping() { return this.state === 'attack' && this.attack.kind === 'stomp' && this.swingTime >= 0.45 && this.swingTime < 0.75 ? this.attack.side : null; }
  tickAttack(player, dt) {
    const a = this.attack, end = a.kind === 'stomp' ? 1.5 : 1.208;
    if (a.kind === 'back' || a.kind === 'kick') {
      const gone = !player || player.dead || player.grabbed, late = a.kind === 'back' ? this.backAt > 0.52 : this.t > GIANT.kickWindup - 0.12;
      if (!gone && !late) { a.aim.lerp(this.in(player.pos), 0.35); a.spot = this.out(a.aim); } else if (a.spot) a.aim.copy(this.in(a.spot));
      if (a.kind === 'back') { // up by the neck or lower down: if you drop from one to the other it has to bring its arm round and start again
        const line = this.local['shoulder' + a.side].y - 0.9, over = a.over === undefined ? a.aim.y > line : a.aim.y > line + (a.over ? -0.5 : 0.5); if (a.over !== undefined && over !== a.over && !late) this.t = Math.min(this.t, GIANT.back * 0.12); if (a.over === undefined || !late) a.over = over;
      }
      if (a.kind === 'back' && !gone && !late && this.joints.chest.distanceTo(player.pos) > 11) { this.clock.attack = 0.5; this.settle(); return; } // you got away in time
      if (a.kind === 'back' ? this.backAt >= 1 : this.t > GIANT.kickEnd + 0.55) { this.clock.attack = GIANT.attackCooldown; this.settle(); } return;
    }
    if (player && !player.dead && !player.grabbed && this.t < GIANT.commit) { // follows you until it commits
      const want = this.in(player.pos.clone().addScaledVector(player.vel, player.grounded ? 0.1 : Math.max(0.08, GIANT.lead - this.t)));
      if (a.kind === 'bite') { want.copy(this.in(player.pos.clone().addScaledVector(player.vel, player.grounded ? 0 : Math.max(0, GIANT.biteWindup + 0.08 - this.t)))); want.z = Math.min(want.z, this.local.mouth.z - 0.4); } // never a spot behind its face
      a.aim.lerp(want, 1 - Math.pow(0.9, dt * 60)); a.spot = this.out(a.aim);
    } else if (a.spot) a.aim.copy(this.in(a.spot)); // then goes for that place, even while the body still slides
    if (a.kind === 'bite') { if (this.t > 1.4) { this.clock.bite = GIANT.biteCooldown; this.clock.attack = Math.max(this.clock.attack, 0.5); this.settle(); } return; }
    if (a.kind === 'stomp' && this.swingTime >= 0.6 && !a.hit) { a.hit = true; this.emit('step', { heavy: true }); }
    if (this.swingTime >= end) { if (a.kind === 'grab' && !a.hit) this.roar(); this.clock.attack = GIANT.attackCooldown; this.settle(); }
  }
  hold(player, side) { this.eatAt = GIANT.eatTime; this.holding = { player, side }; this.ate = side; this.attack = null; this.swipe = null; this.go('eat'); }
  letGo() { this.holding = null; }
  hurtHand(side) { this.injured[side] = GIANT.handHeals; this.severed[side] ||= true; this.clock.attack = GIANT.attackCooldown; if (this.state === 'attack' || this.state === 'eat' || this.state === 'flail') { this.holding = null; this.settle(); } }
  sever(side) { this.hurtHand(side); this.severed[side] = 'held'; } // every cut takes the hand off until it heals. This one was holding you
  // One light cut to the neck, from wherever `from` is: it takes a piece out that never grows back, and the neck locks. A second one kills it, and that's for the rules.
  chip(from) {
    if (this.chipped) return false; const at = trunk(this.pose).in(this.in(from)); this.chipped = { a: Math.hypot(at.x, at.z - 0.1) < 0.2 ? Math.PI / 2 : Math.atan2(at.z - 0.1, at.x) }; this.jolted = 0.5; this.contact = GIANT.chipGap; this.alert = 100; return true;
  }
  // The head can't move on its own any more: whatever it would have done, the whole upper body does instead, in one stiff piece.
  lockNeck(q, dt) {
    const far = Math.abs(q.headYaw); this.jolted = Math.max(0, this.jolted - dt); const hurt = this.jolted / 0.5;
    q.twist = clamp(q.twist + q.headYaw * 0.75, -0.85, 0.85); q.pitch += clamp(q.headPitch, -0.6, 0.6) * 0.45; const side = -Math.cos(this.chipped.a), ahead = Math.sin(this.chipped.a), strain = Math.sin(this.sway * 31) * 0.012 * clamp01(far / 0.5);
    q.headYaw = strain; q.headRoll = side * 0.13 + 0.35 * hurt * side; q.headPitch = -ahead * 0.1 - 0.3 * hurt * ahead; // propped a little toward the side that's gone
  }
  // A new one climbs up out of the snow where it stands. Until its hands are through there's nothing of it to hit, and it does nothing else till it's on its feet.
  climbOut() {
    this.downAs = 'snow'; this.at = 0; this.goneDown = { ...plan('snow'), landed: 0 }; this.goneDown.from = caught({ ...this.goneDown.rise[0] }); this.go('rise');
    for (const n of Object.keys(this.goneDown.from)) if (n !== 't') { const v = this.goneDown.from[n]; if (v.isVector3) this.pose[n].copy(v); else this.pose[n] = v; } this.pose.flat = true; this.local = this.prevLocal = solvePose(this.pose); this.refresh(); this.emit('burrow', { point: this.pos.clone(), dig: 0 });
  }
  get buried() { return this.downAs === 'snow' && this.t < RISE.out; }
  // `side` is L, R, or both at once. One leg puts it on a knee, both put it on all fours, and the other leg while it's on a knee tips it over that way.
  hurtKnee(side) {
    const second = this.down && this.injured.knee > 0 && !this.downAs && !this.dead, other = this.cutLegs.L ? 'R' : 'L';
    if (second ? side !== 'both' && this.cutLegs[side] : this.injured.knee > 0 || this.downAs) return false;
    if (second) side = other; const as = second ? 'sit' : side === 'both' ? 'fours' : null;
    if (side === 'both') this.cutLegs = { L: true, R: true }; else { this.cutLegs[side] = true; this.kneeSide = side; }
    if (side === 'both') this.kneeSide = 'L'; for (const s of side === 'both' ? ['L', 'R'] : [side]) this.footless[s] = true; // off at the ankle
    this.injured.knee = GIANT.kneeHeals; this.down = true; this.attack = null; this.swipe = null; this.holding = null; this.downAs = as;
    if (as) { const k = side === 'L' ? -1 : 1, a = this.roomFor(as, k); this.goneDown = { from: caught(this.pose), ...plan(as, a.k, a.turn), landed: 0 }; }
    this.go('fall'); return true;
  }
  // The first way down with no house in it, or the one with the most room.
  roomFor(as, k) {
    let best = null; for (const way of as === 'sit' ? [k, -k] : [k]) for (const a of TURNS[as]) {
      const turn = a * way, short = needs(as, way, turn).reduce((sum, [from, to]) => { const o = this.out(from.clone().setY(1.4)), v = this.out(to.clone().setY(1.4)).sub(o), l = v.length(), hit = l > 0.1 && this.world.raycast(o, v.divideScalar(l), l + 1); return sum + (hit ? l + 1 - hit.dist : 0); }, 0);
      if (!best || short < best.short - 0.01) best = { k: way, turn, short }; if (!short) return best;
    }
    return best;
  }
  hurtEyes() {
    if (this.blind > 0) return false;
    this.blind = GIANT.clutch + GIANT.flail; this.attack = null; this.swipe = null; this.holding = null; this.path = null; this.hurtAt = this.out(V(0, 0, -5)); if (this.state !== 'fall' && !this.downAs) this.go('clutch'); else if (this.state === 'attack' || this.state === 'eat') this.settle(); return true; // cut in the middle of a bite from the ground, the bite is over
  }
  kill() { this.dead = true; this.holding = null; this.attack = null; this.swipe = null; this.wasKneeling = this.down; this.go('dead'); this.emit('death'); }
  tickDead(dt) { this.speed = 0; this.deadFor += dt; if (this.deadFor > 9) this.gone = true; if (!this.thud && this.pose.fall > 0.84) { this.thud = true; this.emit('step', { heavy: true }); } }

  // Coming at its face, you see the mouth come open well before you're there: that's your warning.
  watch(player, p, q) {
    const open = this.state !== 'eat' && this.state !== 'fall' && this.state !== 'clutch' && this.state !== 'flail' && this.sees(player); if (open && !this.gaping) this.emit('gape'); this.gaping = open; if (!open || this.state === 'attack') return;
    q.jaw = WATCH.wide + 0.05 * Math.sin(this.sway * 7); q.headPitch -= 0.2; q.pitch += 0.1; q.pelvisZ -= 0.25; // chin up, leaning at you
  }
  // --- body ---------------------------------------------------------------------------------------
  animate(player, dt) {
    const p = this.pose, q = restPose(), k = (r) => 1 - Math.pow(1 - r, dt * 60 * GIANT.pace);
    const go = clamp01(this.speed / 5.2), ph = this.phase * 2 * Math.PI;
    let rate = 0.12, handRate = { L: 0.12, R: 0.12 }, footRate = 0.35;
    const stride = 2.15 * go, foot = (off) => {
      const u = (this.phase + off) % 1;
      return u < 0.5 ? { z: lerp(-stride, stride, u * 2), y: 0 } : { z: lerp(stride, -stride, (u - 0.5) * 2), y: Math.sin((u - 0.5) * 2 * Math.PI) * 1.3 * go };
    };
    const L = foot(0.75), R = foot(0.25);
    q.footL.z = L.z; q.footL.y = L.y; q.footR.z = R.z; q.footR.y = R.y;
    q.pelvisY -= 0.35 * go - 0.18 * go * Math.cos(ph * 2); q.pitch = 0.05 + 0.14 * go; q.twist = 0.16 * go * Math.sin(ph); q.pelvisX = Math.sin(ph) * -0.18 * go;
    q.roll = Math.sin(this.sway * 0.8) * 0.025; q.handL.z += Math.sin(ph) * 1.5 * go; q.handR.z -= Math.sin(ph) * 1.5 * go;
    q.headRoll = Math.sin(this.sway * 0.37) * 0.09;
    if (this.state === 'turn') { const s = Math.sin(this.t / GIANT.turnTime * Math.PI); q.footL.y = Math.max(0, Math.sin(this.t / GIANT.turnTime * 2 * Math.PI)) * 0.8; q.footR.y = Math.max(0, -Math.sin(this.t / GIANT.turnTime * 2 * Math.PI)) * 0.8; q.pelvisY -= 0.2 * s; }
    if (this.aggro && player && !this.dead && this.blind <= 0) { // looks at you
      const v = this.in(player.pos).sub(this.local.chest);
      q.headYaw = clamp(Math.atan2(-v.x, -v.z) - p.twist, -WATCH.far, WATCH.far); if (v.z > 0) q.headYaw = clamp(-v.x * 0.5, -1, 1) * WATCH.far;
      q.headPitch = clamp(Math.atan2(-(v.y - 1.5), Math.hypot(v.x, v.z)), -0.6, 0.7);
      if (this.in(player.pos).length() < 22) { q.handL.add(V(0.2, 1.1, -1.4)); q.handR.add(V(-0.2, 1.1, -1.4)); }
    }
    if (this.downAs) { this.lieDown(p, q, player, k, dt); return; }
    p.flat = false; for (const n of ['turn', 'toesL', 'toesR', 'gripL', 'gripR', 'flatL', 'flatR']) p[n] = 0;
    const down = this.dead ? this.wasKneeling : this.down;
    if (down) { q.pelvisY = 4.7; q.footL.set(-1.35, 0, 3.1); q.footR.set(1.35, 0, 3.1); q.pitch = 0.2; q.handL.y -= 3.2; q.handR.y -= 3.2; rate = 0.1; }
    if (this.state === 'attack') this.animateAttack(q, handRate, (r) => { rate = r; });
    if (this.state === 'eat' && this.holding) {
      const s = this.holding.side, m = clamp01((EAT.raise - (this.eatAt - this.t)) / 0.4); // m: lifts you over its face, head back and mouth wide, to drop you in
      const mouth = this.local.mouth, x = s === 'L' ? -1 : 1;
      q['hand' + s] = V(x * lerp(0.9, 1.25, m), lerp(12.6, 15, m), lerp(-3.4, -3.3, m)); q.headPitch = lerp(0.15, -1, m); q.headYaw = 0; q.jaw = Math.max(0.25, m); handRate[s] = m ? 0.12 : this.t < EAT.close ? 0.004 : lerp(0.02, 0.06, clamp01((this.t - EAT.close) / 0.5)); q.curl = 1.1;
      const chop = this.holding.player.grabbed && this.holding.player.grabbed.chop; if (chop) { q['hand' + s].copy(this.pose['hand' + s]); handRate[s] = 0.002; q.curl = 0; q.headPitch = 0.1; q.jaw = 0.3; } // she's out and standing on its palm
    }
    if (this.state === 'eat' && !this.holding && this.ate && this.t >= this.eatAt) { // you're in: it stays like that while the mouth shuts, then lowers its arm and head slowly
      const s = this.ate, e = this.t - this.eatAt, x = s === 'L' ? -1 : 1, m = 1 - clamp01((e - 0.2) / 0.8); if (e < 0.2) q['hand' + s] = V(x * 1.25, 15, -3.3); handRate[s] = e < 0.2 ? 0.14 : 0.05; q.headPitch = -m; q.headYaw = 0; q.jaw = 0; q.curl = 0.5; q.pitch *= 1 - m;
    }
    if (!this.dead) { const r = { body: rate, foot: footRate, hand: handRate }; injuryPose(this, q, r); rate = r.body; footRate = r.foot; }
    if (this.swipe && this.state === 'flail') { this.sweepHand(q, this.swipe.side); if (this.swipe.both) this.sweepHand(q, this.swipe.side === 'L' ? 'R' : 'L'); }
    else if (this.state === 'flail') for (const n of ['twist', 'pitch', 'roll', 'pelvisY', 'pelvisZ']) q[n] = lerp(q[n], this.pose[n], 0.68); // between swings its weight comes back slowly, and the arms with it
    if (this.dead) {
      q.fall = clamp01((this.t - 0.25) / 1.6) ** 2; q.handL.set(-2.6, 7.5, 0.6); q.handR.set(2.6, 7.5, 0.6); q.headPitch = 0.4; q.jaw = 0.5; q.headYaw = 0;
      if (this.wasKneeling) { q.pelvisY = lerp(4.7, 7, q.fall); for (const n of ['footL', 'footR']) { q[n].z = lerp(3.1, 0.3, q.fall); } } // the folded legs straighten out as it goes over
      p.fall = q.fall; footRate = 0.05;
    } else p.fall = 0;
    if (player && player.stun && player.stun.down && !this.dead && !(this.state === 'attack' && this.attack.kind === 'stomp' && this.t < 0.9)) { // with you flat on the ground it keeps its feet off you, and steps round
      const at = this.in(player.pos); if (Math.hypot(at.x, at.z) < 6) for (const [n, x] of [['footL', -1], ['footR', 1]]) { const f = q[n], out = V(f.x - at.x, 0, f.z - 0.5 - at.z), l = out.length(); if (l >= 2.7) continue; if (l > 0.3) out.divideScalar(l); else out.set(x, 0, 0); f.x = at.x + out.x * 2.7; f.z = at.z + 0.5 + out.z * 2.7; f.y = Math.max(f.y, Math.min(1.4, Math.hypot(f.x - p[n].x, f.z - p[n].z) * 0.7)); footRate = 0.2; } }
    this.watch(player, p, q); const eyesOn = this.aggro && player && !this.dead && this.blind <= 0 && !this.holding && this.state !== 'eat', was = p.headYaw, jaw = p.jaw;
    if (this.chipped && !this.dead) this.lockNeck(q, dt);
    for (const n of ['pelvisY', 'pelvisX', 'pelvisZ', 'pitch', 'roll', 'twist', 'headPitch', 'headYaw', 'headRoll', 'jaw', 'curl']) { p[n] = lerp(p[n], q[n], k(rate)); }
    if (eyesOn && !this.chipped) { const want = clamp((q.headYaw - was) * 9, -WATCH.turn, WATCH.turn); this.headTurn = (this.headTurn || 0) + clamp(want - (this.headTurn || 0), -WATCH.start * dt, WATCH.start * dt); p.headYaw = was + this.headTurn * dt; } else this.headTurn = 0; // a heavy head: it gets going, keeps up if you're slow enough, and swings past a little when you stop
    if (this.gaping && this.state !== 'attack') p.jaw = lerp(jaw, q.jaw, k(0.24)); else if (this.state !== 'attack' && jaw > q.jaw) p.jaw = lerp(jaw, q.jaw, k(0.13));
    near(p.footL, q.footL, k(footRate)); near(p.footR, q.footR, k(footRate));
    this.moveArms(p, q, handRate, dt); this.local = solvePose(p);
  }
  // Both heels cut (art/falls.js): the whole body follows a set way down, holds there on its hands, and follows one back up.
  lieDown(p, q, player, k, dt) {
    const d = this.goneDown, up = this.state === 'rise', frames = up ? d.rise : d.fall, was = this.at || 0, t = this.at = this.dead ? was : up || this.state === 'fall' ? this.t : 99, f = between(frames, d.from, t), biting = this.state === 'attack', ache = this.dead ? 0 : clamp01((t - 1.2) / 0.5) * (up ? 0 : 1);
    if ((!up || this.downAs === 'snow') && !this.dead) for (; d.landed < frames.length && frames[d.landed].t <= t; d.landed++) { const { hit, dig } = frames[d.landed]; if (dig) this.emit('burrow', { point: this.out(this.local[['', 'wristR', 'wristL', 'headTop'][dig]]).setY(this.pos.y), dig }); if (hit) d.thud = { hit, k: frames[d.landed].k }; }
    const handRate = { L: 0.3, R: 0.3 }, breath = Math.sin(this.sway * 2.1) * ache, shiver = (Math.sin(this.sway * 17) + Math.sin(this.sway * 23.7)) * 0.006 * ache; // it breathes hard, and its arms shake
    f.pitch += breath * 0.035 + shiver; f.pelvisY += this.downAs === 'fours' ? breath * 0.06 : 0; f.headPitch += breath * 0.05; f.jaw = Math.max(f.jaw, 0.12 * ache * (1 + breath));
    let yaw = 0; if (this.aggro && player && !this.dead && this.blind <= 0) { const v = this.in(player.pos).sub(this.local.chest); yaw = clamp(Math.atan2(Math.sin(Math.atan2(-v.x, -v.z) - f.twist), Math.cos(Math.atan2(-v.x, -v.z) - f.twist)), -0.9, 0.9) * (0.3 + 0.7 * ache); }
    if (this.blind > 0 && !this.dead) { yaw = 0.7 * Math.sin(this.sway * 3.3) * ache; f.headPitch += 0.25 * Math.sin(this.sway * 4.7) * ache; f.jaw = Math.max(f.jaw, 0.5 * ache); }
    let quick = 1; if (biting) { const h = { L: 0, R: 0 }; this.animateAttack(q, h, () => {}); f.jaw = q.jaw; f.headPitch += clamp(q.headPitch, -0.5, 0.45) + (this.t < GIANT.biteWindup ? -0.25 : 0.2); f.pitch += clamp(q.pitch - 0.1, -0.2, 0.16); yaw = clamp(q.headYaw - f.twist, -0.9, 0.9); quick = 0.4; }
    if (this.chipped) { yaw = 0; f.headRoll = -Math.cos(this.chipped.a) * 0.13; }
    this.easy = this.easy === undefined || t < 0.05 && !biting ? { pitch: 0, headPitch: 0, jaw: 0 } : this.easy;
    const base = between(frames, d.from, t); for (const n of ['pitch', 'headPitch', 'jaw']) { this.easy[n] = lerp(this.easy[n], f[n] - base[n], k(quick < 1 ? 0.4 : 0.15)); f[n] = base[n] + this.easy[n]; }
    for (const n in f) if (f[n].isVector3) p[n].copy(f[n]); else p[n] = f[n];
    p.headYaw = lerp(p.headYaw, yaw, k(0.12)); p.flat = true; p.fall = this.dead ? clamp01((this.t - 0.25) / 1.6) ** 2 : 0;
    q.handL.copy(f.handL); q.handR.copy(f.handR); q.curl = p.curl; const L = p.handL.clone(), R = p.handR.clone(); this.moveArms(p, q, handRate, dt); if (p.gripL) p.handL.copy(L); if (p.gripR) p.handR.copy(R); this.local = solvePose(p);
    if (d.thud) { const { hit, k: hard } = d.thud; d.thud = null; this.emit('drop', { points: hit.map((n) => this.out(this.local[n]).setY(this.pos.y)), k: hard }); }
  }
  // Both arms move toward where the hands are wanted, round whatever is in the way.
  moveArms(p, q, handRate, dt) {
    const bare = solvePose({ ...p, fall: 0, arms: null }), body = trunk(p), round = (a, b, r, hand) => (k) => [flip(body.in(bare[a]), k), flip(body.in(bare[b]), k), r, hand], flip = (v, k) => V(v.x * k, v.y, v.z);
    const fixed = [round('chest', 'neck', 0.5), round('neck', 'headTop', 1.12), ...(this.dead ? [] : ['L', 'R'].flatMap((s) => [round('hip' + s, 'knee' + s, 0.62, true), round('knee' + s, 'ankle' + s, 0.45, true)]))], arms = p.arms;
    for (const [s, k] of [['L', -1], ['R', 1]]) {
      const o = s === 'L' ? 'R' : 'L', a = place(ARM, arms[o].c, p.curl), far = (n) => V(-a[n].x, a[n].y, a[n].z), rods = fixed.map((f) => f(k)); rods.push([far('elbow'), far('wrist'), 0.36], [far('wrist'), far('fingers'), 0.36, true]);
      const swing = this.state === 'flail' && this.swipe && this.injured[s] <= 0 && this.swipe.arms && this.swipe.arms[s];
      if (swing) { fling(ARM, arms[s], swing, dt, rods, p.curl, this.swipe.t < GIANT.swipeBack ? 7 : 16); arms[s].ease = 7; } else move(ARM, arms[s], flip(body.in(q['hand' + s]), k), eager(handRate[s], GIANT.pace), dt, rods, p.curl, this.state === 'flail' ? (arms[s].ease = Math.max(1.4, (arms[s].ease || 1.4) - 40 * dt)) : lerp(2.2, 9, clamp01((handRate[s] - 0.06) / 0.3)), this.zone && this.zone.side === s ? this.zone.up : 0);
      p['hand' + s].copy(body.out(flip(place(ARM, arms[s].c, p.curl).wrist, k)));
    }
    this.zone = null;
  }
  // A blind swing: it coils with the elbow bent and the hand up by its head, then the body turns, the upper arm goes, and the forearm whips out after it.
  // Inward across the front, or back out the other way. Each arm's angles are set here (see arms.js), so the hand never goes behind its back.
  sweepHand(q, s) {
    if (this.injured[s] > 0) return; const w = this.swipe, { t, aim, back, side } = w, k = s === 'L' ? -1 : 1, W = GIANT.swipeBack, D = Math.PI / 180, arm = this.pose.arms[s], from = (w.from = w.from || {})[s] || (w.from[s] = [...arm.c]);
    const body = trunk(this.pose), sh = body.out(V(k * BODY.shoulder, BODY.spine - BODY.shoulderDrop, 0)), at = body.in(V(aim.x, s === side ? aim.y : Math.min(14, aim.y + 1.5), aim.z)).sub(body.in(sh)), up = clamp(Math.asin(clamp(at.y / Math.max(at.length(), 1), -1, 1)), -80 * D, 50 * D), slant = aim.x * k * 0.35, low = clamp01((9.5 - aim.y) / 8.5); // slant: down across, or up across
    const pose = (u) => { // u: 0 coiled, 1 followed through
      const go = smooth(u / 0.8), whip = smooth((u - 0.12) / 0.45), end = smooth((u - 0.72) / 0.28), a = up + slant * (1 - 2 * go);
      return back ? [a, lerp(-98, lerp(-12, -45, low), go) * D, lerp(8, 25, go) * D, lerp(lerp(112, 14, whip), 38, end) * D] : [a, lerp(lerp(24, -25, low), s === side ? -100 : -72, go) * D, lerp(lerp(62, 5, low), 4, whip) * D, lerp(lerp(108, 14, whip), 58, end) * D];
    };
    const u = clamp01((t - W) / (GIANT.swipeEnd - W)), c = pose(u); if (t < W) { const m = smooth(t / (W * 0.85)); c.forEach((v, i) => { c[i] = lerp(from[i], v, m); }); } w.arms = { ...w.arms, [s]: c };
    if (s === side) { const turn = t < W ? -smooth(t / W) : lerp(-1, 1, smooth(u / 0.7)); q.twist = (back ? -1 : 1) * k * 0.62 * turn; q.roll += (back ? 0.2 : -0.2) * k * Math.sin(u * Math.PI); q.curl = t < W ? 0.35 : 0.5; }
    q.pitch = Math.max(q.pitch, 0.1 + low); q.pelvisY -= low * (this.down ? 0.8 : 3); q.pelvisZ = low * -0.4;
  }
  animateAttack(q, handRate, setRate) {
    const a = this.attack, t = this.swingTime, s = a.side, x = s === 'L' ? -1 : 1, aim = a.aim;
    q.headYaw = clamp(Math.atan2(-aim.x, -aim.z), -1, 1);
    if (a.kind === 'bite') {
      const w = this.t, back = w < GIANT.biteWindup, snap = !back && w < GIANT.biteWindup + 0.3, high = 13.6 - (this.down ? 3.9 : 0); q.jaw = w < GIANT.biteWindup + 0.1 ? 1 : 0;
      setRate(back ? 0.2 : snap ? 0.42 : 0.12);
      q.pitch = back ? -0.2 : snap ? clamp(0.3 + (high - aim.y) * 0.17, 0, 0.95) : 0.1; q.pelvisZ = back ? 0.5 : snap ? clamp(aim.z + 1.9 + (high - aim.y) * 0.3, -1.9, 0.2) : 0; q.twist = back ? 0 : clamp(-aim.x * 0.22, -0.55, 0.55);
      if (a.low) { // for you at the front of its neck: chin up and jaw wide first, arms drawn back, then chin to chest with its whole back behind it, and a shake of the head
        const out = clamp01((w - GIANT.biteWindup - 0.3) / 0.45), e = 1 - out * out * (3 - 2 * out), tilt = clamp(-aim.x * 0.12, -0.35, 0.35), after = w - GIANT.biteWindup - 0.14; setRate(back ? 0.24 : snap ? 0.5 : 0.14);
        q.pitch = back ? -0.26 : lerp(0.08, clamp(0.34 + (high - aim.y) * 0.05, 0.3, 0.55), e); q.headPitch = back ? -0.62 : 0.72 * e; q.pelvisZ = back ? 0.8 : -0.7 * e; q.pelvisY += back ? 0.25 : -0.7 * e; q.twist = back ? 0 : tilt * e; q.headYaw = after > 0 && !back ? Math.sin(after * 24) * 0.16 * Math.exp(-after * 5) : 0;
        for (const [n, x] of [['L', -1], ['R', 1]]) if (this.injured[n] <= 0) { q['hand' + n] = back ? V(x * 4.4, 7.6, 2.4) : V(x * lerp(2.7, 2.9, e), lerp(7.3, 7.9, e), lerp(-0.7, -2.6, e)); handRate[n] = back ? 0.16 : 0.24; }
        return;
      }
      if (snap) q.pelvisY += clamp(aim.y - high, 0, 0.5);
      q.headPitch = back ? -0.3 : snap ? clamp((high - aim.y) * 0.1, -0.5, 0.4) : 0; return;
    }
    if (a.kind === 'stomp') {
      const f = 'foot' + s, r = clamp(Math.hypot(aim.x, aim.z), 0.8, GIANT.reach * 0.715), d = dir(flat(aim));
      const tx = d.x * r, tz = clamp(d.z * r + 0.55, -4.5, 3); setRate(0.2); // the middle of the foot comes down on you, in front, beside or behind
      if (t < 0.9) { q[f].set(clamp(tx, x < 0 ? -4 : -0.6, x < 0 ? 0.6 : 4), t < 0.45 ? 3.4 : 0, tz); q.pelvisZ = -0.7; q.pelvisY -= 0.5; q.roll = x * 0.12; }
      else { const away = V(1.1 * x - aim.x, 0, -aim.z), l = away.length(); q[f].addScaledVector(l > 0.1 ? away.divideScalar(l) : V(-x, 0, 0), Math.max(0, 2.6 - l)); q[f].y = t < 1.1 ? 1.3 : 0; } // then steps off you
      q.pitch = 0.3; q.headPitch = 0.4; return;
    }
    if (a.kind === 'kick') { // the leg swings back where you can see it, then through you
      const f = 'foot' + s, w = this.t, tx = clamp(aim.x, x < 0 ? -2.6 : -0.6, x < 0 ? 0.6 : 2.6); setRate(0.2);
      const o = s === 'L' ? 'R' : 'L', away = V(-x * 4.4, 8.6, -1.6), back = V(-x * 3.4, 7.4, 2.2); // the other arm swings against the leg, to keep its balance
      if (w < GIANT.kickWindup) { const u = clamp01(w / (GIANT.kickWindup * 0.8)), e = u * u * (3 - 2 * u); q[f].set(x * 1.4, lerp(0.6, 4.6, e), lerp(1, 5.6, e)); q.pitch = 0.1 + 0.42 * e; q.headPitch = -0.1; q.pelvisY -= 0.9 * e; q.pelvisZ = 0.3 * e; q.pelvisX = -x * 0.6 * e; q.twist = -x * 0.5 * e; q.roll = -x * 0.08 * e; q['hand' + o].set(-x * 3.6, lerp(7.3, 9.4, e), lerp(-0.7, -3.6, e)); q['hand' + s] = V(x * 4, lerp(7.3, 9, e), lerp(-0.7, 2.6, e)); setRate(0.13); return; } // the whole body coils: leg far behind, chest over the knee, arms wide
      if (w > GIANT.kickEnd + 0.06 && w < GIANT.kickEnd + 0.26) { q[f].set(tx * 0.9, 5, -7.3); q.pitch = -0.24; q.pelvisZ = -0.5; q.pelvisX = -x * 0.4; q.twist = x * 0.42; q['hand' + o].copy(away); q['hand' + s] = V(x * 3.8, 7.6, 2.4); setRate(0.16); }
      else if (w >= GIANT.kickEnd + 0.26 && w < GIANT.kickEnd + 0.62) { const u = clamp01((w - GIANT.kickEnd - 0.26) / 0.34), e = u * u * (3 - 2 * u), home = q[f].clone(); q[f].set(lerp(tx, home.x, e), lerp(5, 0, e), lerp(-7.3, home.z, e)); q.pitch = lerp(-0.24, 0.08, e); q.twist = x * 0.42 * (1 - e); setRate(0.14); } // and comes down again
      else if (w < GIANT.kickEnd + 0.12) { const u = clamp01((w - GIANT.kickWindup) / (GIANT.kickEnd - GIANT.kickWindup)); q[f].set(tx, lerp(0.5, 2.6, u * u), lerp(1, clamp(aim.z - 1.4, -5.8, -3), u)); q.pitch = -0.12; q.pelvisZ = -0.4; q.pelvisX = -x * 0.4; q.twist = x * 0.3; q['hand' + o].copy(away); }
      q.headPitch = 0.35; return;
    }
    if (a.kind === 'back') { // head round to look, then one long reach: back over the shoulder when you're up by its neck, or down and round behind it when you're lower
      const u = this.backAt, soft = (v) => { const c = clamp01(v); return c * c * (3 - 2 * c); }, on = soft((u - 0.04) / 0.5) * (1 - soft((u - GIANT.backGrab[1] - 0.02) / 0.23)), behind = aim.z > -0.4, low = clamp01((8.5 - aim.y) / 5), o = s === 'L' ? 'R' : 'L'; setRate(0.16);
      q.headYaw = behind ? -x * lerp(0.5, a.over ? 0.8 : 1.15, soft(u / 0.2)) : clamp(Math.atan2(-aim.x, -aim.z), -1.1, 1.1); q.headRoll = behind ? x * (a.over ? -0.2 : 0.16) * on : 0; q.headPitch = clamp((aim.y - 13) * -0.06, -0.2, 0.4);
      q.pelvisY -= (low * 3 + 0.35) * on; q.pelvisX = x * 0.3 * on; q.pitch = lerp(q.pitch, a.over ? 0.16 : low * 0.25 - 0.04, on); q.twist = lerp(q.twist, behind ? -x * (a.over ? 0.35 : 0.8) : clamp(-Math.atan2(aim.x, Math.abs(aim.z) + 1) * 0.3, -0.5, 0.5), on); q.roll += x * (a.over ? -0.05 : 0.1) * on;
      if (behind && !a.over) { q['hand' + o].lerp(V(-x * 2.8, 9, -2.6), on); q['foot' + s].z += 0.9 * on; } // the other arm comes forward as it twists
      if (u < GIANT.backGrab[1] + 0.02) { const spot = aim.clone(), back = this.local.neckSpot; if (behind) { spot.z = a.over ? clamp(spot.z, back.z + 0.4, back.z + 1.7) : Math.max(spot.z, 1.5); if (a.over) spot.x = clamp(spot.x * x, -0.7, 1.6) * x; spot.y = a.over ? Math.max(spot.y + 0.2, back.y - 1.2) : Math.min(spot.y, back.y - 3); } q['hand' + s] = spot; handRate[s] = lerp(0.045, 0.3, soft((u - 0.02) / 0.6)); this.zone = { side: s, up: behind ? (a.over ? 1 : -1) : 0 }; q.curl = lerp(-0.2, 0.9, soft((u - 0.58) / 0.14)); } else handRate[s] = 0.06;
      return;
    }
    // Hands: draw back where you can see it, sweep through where you'll be, then return.
    const shoulder = this.local['shoulder' + s], low = clamp01((9.5 - aim.y) / 8), far = clamp01((Math.hypot(aim.x, aim.z) - 3.5) / 3);
    setRate(0.17);
    if (t < 0.8) { q.pitch = 0.1 + low * (1 + 0.22 * far); q.pelvisY -= a.kneeling ? 0.8 : low * (2.6 + 0.9 * far); q.pelvisZ = low * (0.9 - 1.7 * far); q.twist = clamp(-aim.x * 0.09 * (aim.z < 0 ? 1 : 2.4), -0.8, 0.8); if (low > 0.4) q['foot' + s].z += 1.4;
      const o = s === 'L' ? 'R' : 'L'; if (this.injured[o] <= 0) { q['hand' + o] = V(-x * 2.7, lerp(7.3, 3.6, low), -0.7 - 1.6 * low); handRate[o] = 0.2; } } // the other arm hangs down as it bends
    q.curl = t < 0.5 ? -0.25 : 1.0;
    if (a.kind === 'neckSpot') { // slaps at the back of its own neck
      this.zone = { side: s, up: 1 }; q['hand' + s] = t < 0.7 ? this.local.neckSpot.clone().add(V(-x * 0.5, 0.2, 0.7)) : q['hand' + s]; handRate[s] = 0.32; return;
    }
    const to = aim.clone().sub(shoulder), back = V(x * 2.4, 1.6, 1.6).add(shoulder);
    const through = aim.clone().add(dir(V(-x * 0.8, 0, -0.5)).multiplyScalar(t > 0.5 ? 1.2 : -0.2));
    if (t < 0.23) { q['hand' + s] = back; handRate[s] = 0.2; } else if (t < 0.7) { q['hand' + s] = through.addScaledVector(dir(to), -0.7); handRate[s] = 0.3; } else handRate[s] = 0.1;
  }
}

// Whether a giant could walk straight from a to within reach of b.
export function walksTo(world, a, b) { const by = b.clone().sub(a).setY(0), far = by.length(); return clear(world, a, a.clone().addScaledVector(by, Math.max(0, far - GIANT.nearEnough) / (far || 1)), 2); }
// How far a moving point's path passes from a body point.
export const sweepDistance = (from, to, point) => closestOnSegment(point, from, to).distanceTo(point);
export { SLASH, UP, angle };
