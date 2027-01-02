// Giants: a 15 meter body posed from joints, and the brain that walks it around and reaches for you.
// The joints are the truth for hooks, collisions and cuts. The mesh is drawn from the same joints.
// Local space: forward is -Z, right is +X, feet on y = 0.
import { begin as beginThrow, poseThrow, tickThrow } from './throw.js';
import { sound } from './limits.js';
import { V, UP, clamp, clamp01, lerp, ratio, dir, flat, angle, THREE } from './math.js';
import { TICK, GIANT, CROWD, SLASH, TOKENS, WATCH, HEAD, DECKS } from './config.js';
import { obb, closestOnSegment } from './world.js';
import { clear } from './city.js';
import { injuryPose, eased } from './art/poses.js';
import { DOWN, RISE, TURNS, again, between, caught, needs, plan } from './art/falls.js';
import { rig, arm, place, move, eager } from './arms.js';
import { WIDE } from './kinds.js';
import { NEW } from './art/look.js';
import { left } from './cuts.js';

export const BODY = {
  hip: 0.95, thigh: 3.95, shin: 3.95, ankle: 0.55, spine: 3.9, shoulder: 1.6, shoulderDrop: 0.1,
  neck: 1.25, head: 1.6, upperArm: 2.9, foreArm: 2.7, hand: 1.25, pelvis: 8.62,
};
// Its arms, and what they can't go through: chest and belly here, the head, legs and other arm wherever they are.
export const ARM = rig({ shoulder: V(BODY.shoulder, BODY.spine - BODY.shoulderDrop, 0), upper: BODY.upperArm, fore: BODY.foreArm, hand: BODY.hand, fat: 0.42, solid: [[V(0, 2.75, 0), V(1.55, 1.7, 1.15)], [V(0, 0.7, 0), V(1.2, 1.7, 1)]] });
// How far the jaw is drawn for `pose.jaw`: all the way open is really wide, a little open is only a little.
export const gapes = (jaw) => jaw * (1 + 0.42 * jaw * jaw);
// The build of a giant: its bones, and its arms. The new look's three (kinds.js) are wider and stand slouched, and everything that's `out` of `PLAIN` is 0.
const PLAIN = { BODY, ARM, out: 0, up: 0 };
export const BUILDS = { wide: NEW !== null, kinds: WIDE.map((w) => { const body = { ...BODY, shoulder: w.shoulder, shoulderDrop: 0.4, splay: { L: 0.5, R: 0.2 } }; return { BODY: body, ARM: { ...ARM, shoulder: V(w.shoulder, body.spine - 0.4, 0), solid: [[V(0, 2.75, 0), V(w.chest, 1.8, 1.3)], [V(0, 0.7, 0), V(w.belly, 1.8, 1.15)]], flare: w.flare }, out: w.out, up: w.up }; }) };
export const buildOf = (kind, warrior) => (warrior ? BUILDS.kinds[kind % 3] : PLAIN);
export const EAT = { close: 0.38, raise: 1.25, drop: 0.42 }; // the hand shuts round you before it lifts; then, in seconds before it swallows you, goes up over its mouth and lets go
export const PARTS = [ // [name, from joint, to joint, radius]
  ['pelvis', 'pelvis', 'waist', 1.0], ['chest', 'waist', 'chest', 1.2], ['neck', 'chest', 'neck', 0.55], ['head', 'neck', 'headTop', 0.72],
  ...['L', 'R'].flatMap((s) => [
    ['upperArm' + s, 'shoulder' + s, 'elbow' + s, 0.5], ['foreArm' + s, 'elbow' + s, 'wrist' + s, 0.42], ['hand' + s, 'wrist' + s, 'fingers' + s, 0.5],
    ['thigh' + s, 'hip' + s, 'knee' + s, 0.72], ['shin' + s, 'knee' + s, 'ankle' + s, 0.5], ['foot' + s, 'heel' + s, 'toe' + s, 0.32],
  ]),
];

const rotX = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return V(v.x, v.y * c - v.z * s, v.y * s + v.z * c); };
export const rotY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return V(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); };
// How a head turns, nods and tilts to put its face on `v`, seen from the head with the chest straight ahead (-z). Up high to one side it tilts too: with its chin up, the ear going to the shoulder is what brings the face round.
export function toFace(v, down = HEAD.down) {
  const flat = Math.hypot(v.x, v.z), side = v.z > 0 && Math.abs(v.x) < 4 ? Math.atan2(-v.x, 4) * 2 : Math.atan2(-v.x, -v.z), e = Math.atan2(v.y, flat), over = clamp(side / HEAD.far, -1, 1); // right behind it, it doesn't snap from one shoulder to the other
  const roll = over * (HEAD.lean + (HEAD.tilt - HEAD.lean) * clamp01(Math.abs(e) / 0.5)) * (e < 0 ? -1 : 1) * clamp01(Math.abs(e) / 0.12), up = clamp(Math.asin(clamp(Math.sin(e) / Math.cos(roll), -1, 1)), -down, HEAD.up);
  return { yaw: clamp(side - Math.atan2(Math.sin(up) * Math.sin(roll), Math.cos(up)), -HEAD.far, HEAD.far), up, roll };
}
const rotZ = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return V(v.x * c - v.y * s, v.x * s + v.y * c, v.z); };

// Two-bone reach from a to target: returns the middle joint and where the end really gets to.
export function reach(a, target, l1, l2, pole, slack = 0.02) {
  const to = target.clone().sub(a), d = clamp(to.length(), Math.abs(l1 - l2) + 0.2, l1 + l2 - slack), u = dir(to);
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const p = dir(pole.clone().addScaledVector(u, -pole.dot(u)));
  return { mid: a.clone().addScaledVector(u, x).addScaledVector(p, h), end: a.clone().addScaledVector(u, d) };
}

export const restPose = (build = PLAIN) => ({ build,
  pelvisY: BODY.pelvis, pelvisX: 0, pelvisZ: 0, pitch: 0.06, roll: 0, twist: 0, headPitch: 0, headYaw: 0, headRoll: 0, fall: 0, jaw: 0,
  handL: V(-2.5, 7.2, -0.8), handR: V(2.5, 7.2, -0.8), footL: V(-1.15, 0, 0), footR: V(1.15, 0, 0), curl: 0.2,
});

// Where the hips are. Beli's legs are shorter for his size (`low`), so the giants' own poses come down to them.
const hips = (p) => V(p.pelvisX, p.build?.BODY.low ? p.build.BODY.low[0] + p.build.BODY.low[1] * (p.pelvisY - p.build.BODY.low[2]) : p.pelvisY, p.pelvisZ);
// From the space of the upper body, where arms live, to the giant's own, and back.
export const trunk = (p) => {
  const pelvis = hips(p);
  return { turn: (v) => rotY(rotZ(rotX(v, -p.pitch), p.roll), p.twist), out(v) { return this.turn(v).add(pelvis); }, in: (v) => rotX(rotZ(rotY(v.clone().sub(pelvis), -p.twist), -p.roll), p.pitch) };
};
const smooth = (u) => { const t = clamp01(u); return t * t * (3 - 2 * t); };
const HEADS = ['headYaw', 'headPitch', 'headRoll'], RATES = ['turn', 'nod', 'roll'];
// The way the face points in this pose, in the giant's own frame: straight out of it, whatever the neck is doing.
export const headWay = (p) => rotY(rotZ(rotX(p.headTurn ? rotY(V(0, 0, -1), p.headTurn) : V(0, 0, -1), -p.pitch * 0.55 - p.headPitch), p.roll * 0.5 + p.headRoll), p.twist + p.headYaw);
// Turns a few pose numbers into every joint position, in local space.
export function solvePose(p) {
  const j = {}, { BODY: B, ARM: A } = p.build || PLAIN, turn = p.turn || 0; // turn: the hips and legs, round from the way it stands
  j.pelvis = hips(p);
  const torso = (v) => rotY(rotZ(rotX(v, -p.pitch), p.roll), p.twist).add(j.pelvis);
  j.waist = rotY(rotX(V(0, B.waist || 1.4, 0), -p.pitch * 0.5), p.twist * 0.4 + turn * 0.6).add(j.pelvis);
  j.chest = torso(V(0, B.spine, 0));
  const nod = p.brow || p.headTurn ? p.pitch * 0.55 + p.headPitch : Math.max(p.pitch * 0.55 + p.headPitch, p.pitch - 1.3 + 1.1 * Math.min(1, Math.abs(p.headYaw))); // thrown back only as far as a neck goes, and less when it's turned
  const head = (v) => rotY(rotZ(rotX(p.headTurn ? rotY(v, p.headTurn) : v, -nod), p.roll + clamp(p.headRoll - p.roll * 0.5, -0.82, 0.82)), p.twist + p.headYaw).add(j.chest); // no further over to one side than a neck goes
  j.neck = head(V(0, B.neck, -0.15)); j.headTop = head(V(0, B.neck + B.head, -0.45));
  j.mouth = head(V(0, B.neck + 0.42 - 0.48 * gapes(p.jaw), -1.45)); /* the middle of the gap: it goes down with the jaw */ j.face = head(V(0, B.neck + 1.45, -1.75));
  j.eyes = head(V(0, B.neck + (p.brow || 1.47), -1.4)); // `brow`: the laser giant's one that counts is in his forehead
  j.neckSpot = torso(V(0, B.spine + 0.85, 0.75));
  if (B.skull) { const S = B.skull, on = (v) => rotY(rotZ(rotX(p.headTurn ? rotY(v, p.headTurn) : v, -p.pitch * 0.45 - p.headPitch), p.roll * 0.5 + p.headRoll), p.twist + p.headYaw).add(j.neck); j.neck = torso(S.neck); j.neckSpot = torso(S.spot); j.chest = torso(S.chest); for (const n in S.at) j[n] = on(S.at[n]); j.mouth = on(V(0, S.mouth.y - 0.35 * p.jaw, S.mouth.z)); } // Beli's head is his own (beli.js)
  for (const [s, k] of [['L', -1], ['R', 1]]) {
    const sh = j['shoulder' + s] = torso(V(k * B.shoulder, B.spine - B.shoulderDrop, 0));
    const hand = p['hand' + s], own = p.arms && p.arms[s];
    if (own) {
      const a = place(A, own.c, p.curl * (p.grip === s ? 1 : 0.7)), side = (v) => V(v.x * k, v.y, v.z); for (const n of ['shoulder', 'elbow', 'wrist', 'fingers']) j[n + s] = torso(side(a[n]));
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
    const hip = j['hip' + s] = rotY(V(k * B.hip, -(B.hipDrop ?? 0.3), 0), p.twist * 0.3 + turn * 0.7).add(j.pelvis), toes = p['toes' + s] || 0, round = (v) => rotY(v, turn);
    const foot = p['foot' + s], up = clamp01((foot.y + B.ankle - hip.y + 4.5) / 3.5) /* a knee points up once the foot is up in front of him */, leg = reach(hip, V(foot.x, foot.y + B.ankle, foot.z), B.thigh, B.shin, round(V(k * (0.12 + 0.2 * up), toes + 1.3 * up, toes - 1)));
    j['knee' + s] = leg.mid; j['ankle' + s] = leg.end;
    j['calf' + s] = leg.mid.clone().lerp(leg.end, 0.7).add(round(V(0, -0.4 * toes, 0.45 * (1 - toes))));
    const drop = foot.y > 0.1 ? -0.25 : -0.22;
    j['heel' + s] = leg.end.clone().add(round(V(0, lerp(drop, -0.3, toes), lerp(0.55, -0.22, toes)))); j['toe' + s] = leg.end.clone().add(round(V(k * (B.splay ? Math.sin(B.splay[s]) * 1.607 : 0.15), lerp(foot.y > 0.6 ? -0.6 : drop, 1.6, toes), lerp(B.splay ? -Math.cos(B.splay[s]) * 1.607 : -1.6, -0.22, toes))));
  }
  if (p.fall && !p.flat) for (const k in j) { // tipping over around the ankles
    const v = rotX(j[k], -p.fall * Math.PI / 2 * 0.97); if (/^hinge/.test(k)) { j[k].copy(v); continue; } j[k].set(v.x, Math.max(v.y + p.fall * 0.9, 0.4), v.z);
  }
  return j;
}

const near = (a, b, t) => a.lerp(b, t);
let nextId = 1;

export class Giant {
  constructor(city, pos, yaw = 0, rand = Math.random, warrior = false, kind = nextId) {
    this.id = nextId++; this.kind = kind % 3; /* which of the three he is: from the game's own count, so a replayed clip gets the same ones */ this.city = city; this.world = city.world; this.rand = rand;
    this.pos = pos.clone(); this.yaw = yaw; this.prevPos = pos.clone(); this.prevYaw = yaw;
    this.warrior = warrior; this.helmet = false; /* nobody wears one now. Mike, 2027-01-01: "getting rid of helmet entirely". Beli's kind still can */ this.armor = { armL: warrior, armR: warrior, legL: warrior, legR: warrior }; this.ouch = null; this.build = buildOf(kind, warrior); this.pose = { ...restPose(this.build), arms: { L: arm(), R: arm() } }; this.local = solvePose(this.pose); this.prevLocal = this.local;
    this.state = 'idle'; this.t = 0; this.speed = 0; this.phase = 0; this.walkRatio = 0.7 + 0.3 * rand();
    this.clock = { attack: 0, bite: 0, turn: 0, walk: 0.5 }; this.alert = 0; this.hiddenFor = 0; this.blockedFor = 0;
    this.injured = { L: 0, R: 0, knee: 0 }; this.severed = { L: false, R: false }; this.footless = { L: false, R: false }; this.cuts = {}; /* where each limb that's off was cut (cuts.js) */ this.down = false; this.chipped = null; this.downAs = null; this.cutLegs = { L: false, R: false }; this.felt = 0; this.heals = false; this.only = null; this.eatAt = GIANT.eatTime; this.dead = false; this.gone = false; this.deadFor = 0;
    this.attack = null; this.path = null; this.holding = null; this.bump = 0; this.contact = 0;
    this.events = []; this.sway = rand() * 9; this.pitch = 0.88 + 0.22 * (this.sway * 7.31 % 1); this.voiceIn = GIANT.groan[1] * (0.2 + 0.8 * (this.sway * 3.77 % 1)); this.roarIn = 0; this.angry = false; // each has a voice of its own
    if (this.build.out) { const p = this.pose, q = restPose(this.build); q.pitch = 0.05; this.slouch(q, 0, 0); for (const n in q) if (q[n].isVector3) p[n].copy(q[n]); else if (typeof q[n] === 'number') p[n] = q[n]; this.local = this.prevLocal = solvePose(p); } // it's already standing at ease when it turns up
    this.refresh();
  }

  // --- shape --------------------------------------------------------------------------------
  refresh() {
    if (this.sounded !== this.local) sound(this.sounded = this.local);
    this.cos = Math.cos(this.yaw); this.sin = Math.sin(this.yaw);
    this.joints = {};
    for (const k in this.local) if (!/^(hinge|palm)/.test(k)) this.joints[k] = this.out(this.local[k]);
    this.shape = this.pieces.map(([bone, a, b, r]) => ({ bone, a: this.joints[a], b: this.joints[b], r }));
  }
  // How big he is next to an ordinary giant, and half as wide as the room he needs. Everything he does with his body is worked out at an ordinary size, and `out` and `in` go between there and the world. Only Beli is bigger.
  get size() { return 1; }
  get pieces() { return PARTS; }
  get girth() { return 1.9; }
  get strides() { return 1; }
  get jaws() { return GIANT.biteWindup; }
  out(v) { const k = this.size; return V((v.x * this.cos + v.z * this.sin) * k + this.pos.x, v.y * k + this.pos.y, (-v.x * this.sin + v.z * this.cos) * k + this.pos.z); }
  in(p) { const k = this.size, x = (p.x - this.pos.x) / k, z = (p.z - this.pos.z) / k; return V(x * this.cos - z * this.sin, (p.y - this.pos.y) / k, x * this.sin + z * this.cos); }
  capsules() { return this.severed.L || this.severed.R || this.footless.L || this.footless.R ? left(this, this.shape) : this.shape; }
  // What's flat enough on him to stand on, and his head as big as it looks: boxes on his bones. Down on the ground his legs and arms count too. Mike: "the helmet is kind of intangible. ... on any surface of a giant that is like the right level to be a floor, you should be able to stand on it".
  decks() {
    if (this.decked === this.t && this.boxes) return this.boxes; this.decked = this.t; const D = DECKS, out = [], add = (bone, min, max) => out.push(obb(this.boneFrame(bone), min, max, { giant: this, bone }));
    const H = this.perched ? D.stare : D.head; add('head', V(-H.x, H.from, -H.z), V(H.x, this.helmet ? H.helmet[(this.kind || 0) % 3] : H.top, H.z)); for (const k of [-1, 1]) add('chest', V(k > 0 ? D.shoulder.in : -D.shoulder.out, 1, -D.shoulder.z), V(k > 0 ? D.shoulder.out : -D.shoulder.in, D.shoulder.top, D.shoulder.z)); add('chest', V(-D.trunk.x, 0, -D.trunk.z), V(D.trunk.x, D.trunk.top, D.trunk.z));
    if (this.downAs) for (const s of ['L', 'R']) for (const [bone, r] of D.limbs) { const c = this.capsules().find((q) => q.bone === bone + s); if (c.r > 0.1) add(bone + s, V(-r, 0, -r), V(r, c.a.distanceTo(c.b), r)); }
    return (this.boxes = out);
  }
  // A copy, so nobody can move the giant's own joint. The neck can be cut all the way round, so with `from` you get the spot on it that faces there.
  point(part, from) {
    if (part === 'body' && from) { let best = null, least = Infinity; for (const c of this.shape) { const q = closestOnSegment(from, c.a, c.b), d = q.distanceTo(from) - c.r; if (d < least) { least = d; best = q.add(dir(from.clone().sub(q)).multiplyScalar(c.r)); } } return best || this.joints.neckSpot.clone(); } // the nearest of all of him
    if (part !== 'neckSpot' || !from) return this.joints[part] && this.joints[part].clone();
    const { neckSpot, neck } = this.joints, mid = this.throat, out = V(from.x - mid.x, 0, from.z - mid.z), r = Math.max(0.5, Math.hypot(neckSpot.x - mid.x, neckSpot.z - mid.z)); return mid.addScaledVector(dir(out), r);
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

  // How long a cut lasts: for good. Mike: "I actually think limbs maybe shouldn't grow back". Only Beli's kind (`plates`) and the ones made to (`heals`: the tutorial's, some Gallery scenes) get theirs back.
  // `part`: hands or legs, each with its own switch in `GIANT.forGood`.
  lasts(part, time) { return this.heals || this.plates || !GIANT.forGood[part] ? time : Infinity; }
  // Never coming after her again: down on a knee or worse, for good. He still fights where he is, but others come in his place.
  get crippled() { return this.injured.knee === Infinity; }
  // Both hands and both feet gone.
  get limbless() { return !!(this.severed.L && this.severed.R && this.footless.L && this.footless.R); }
  get whole() { return this.injured.knee <= 0 && this.injured.L <= 0 && this.injured.R <= 0; } // both feet and both hands back: only then does it get up again after losing both feet
  // What it goes back to when it's done with something: hurt parts come first.
  settle() {
    this.attack = null;
    if (this.downAs && this.down) { if (!this.whole) this.go('kneel'); else { this.down = false; this.cutLegs = { L: false, R: false }; this.goneDown.from = caught(this.pose); this.goneDown.landed = 0; this.go('rise'); this.emit('getup'); } return; } // it needs its hands to hold itself up
    if (this.state === 'rise') this.downAs = this.goneDown = null; if (this.injured.knee <= 0) this.cutLegs = { L: false, R: false };
    if (this.down && this.injured.knee > 0) this.go('kneel'); else if (this.down) { this.down = false; this.go('rise'); } else this.go('idle');
  }
  emit(type, data = {}) { this.events.push({ type, giant: this, ...data }); }
  go(state) { if (state === 'attack') this.mood = null; this.state = state; this.t = 0; this.kneed = false; }

  // --- brain --------------------------------------------------------------------------------
  tick(player, others, dt = TICK) {
    this.prevPos.copy(this.pos); this.prevYaw = this.yaw; this.prevLocal = this.local;
    this.t += dt; this.sway += dt; this.contact = Math.max(0, this.contact - dt); this.shell = Math.max(0, (this.shell || 0) - dt); this.bump = Math.max(0, this.bump - dt);
    for (const k in this.clock) this.clock[k] = Math.max(0, this.clock[k] - dt * (k === 'attack' && this.swipes ? GIANT.eager : 1));
    if (!this.dead) { const soon = (left, lost, part) => { if (lost && left > GIANT.buds && left - dt <= GIANT.buds) this.emit('regrow', { part, point: this.point(part).clone() }); }; for (const k of ['L', 'R']) { soon(this.injured[k], this.severed[k], 'wrist' + k); soon(this.injured.knee - GIANT.footGrows, this.footless[k], 'heel' + k); } }
    for (const k of ['L', 'R']) { this.injured[k] = Math.max(0, this.injured[k] - dt); if (!this.injured[k]) this.severed[k] = false; if (this.injured.knee <= GIANT.footGrows) this.footless[k] = false; } // hands grow back as they heal, feet in time to stand on
    if (this.dead) this.tickDead(dt);
    else {
      this.speakUp(dt);
      const alive = player && !player.dead;
      if (this.state !== 'fall') this.injured.knee = Math.max(0, this.injured.knee - dt);
      this.feel(alive ? player : null, dt); if (this.warrior) { this.lookAhead(alive ? player : null, dt); this.feelRope(alive ? player : null, dt); this.guardNeck(alive ? player : null, dt); this.callOut(others, dt); }
      switch (this.state) {
        case 'fall': this.speed = 0; if (this.t > (this.downAs ? this.goneDown.time ?? DOWN.fall[this.downAs] : 1)) this.settle(); break;
        case 'kneel':
          if (this.downAs === 'back' && (this.injured.L <= 0 || this.injured.R <= 0)) this.propUp(this.injured.L <= 0 ? 'L' : 'R'); else if (this.downAs ? this.whole : this.injured.knee <= 0) this.settle(); else if (alive) { if (!this.tryBite(player) && !this.downAs) this.tryAttack(player); }
          break;
        case 'rise': this.speed = 0; if (this.t > (this.downAs ? DOWN.rise[this.downAs] : 1.9)) this.settle(); break;
        case 'attack': this.speed = lerp(this.speed, 0, 0.1); this.tickAttack(player, dt); break;
        case 'stunned': this.speed = 0; if (this.t > GIANT.strike.stuns) { this.settle(); if (this.swipes || this.stone) this.again(alive ? player : null); } break;
        case 'eat': this.speed = 0; if (this.t > this.eatAt + (this.holding ? 0.8 : 2)) { // stands there while you go down
          this.holding = null; this.clock.attack = GIANT.attackCooldown * 1.5; this.settle(); } break;
        case 'turn': this.yaw += this.turnBy * dt / this.turnFor * (Math.PI / 2) * Math.sin(Math.PI * clamp01(this.t / this.turnFor)); this.speed = 0; if (this.t >= this.turnFor) { if (this.aggro) this.clock.turn = GIANT.turnCooldown / this.quick; this.go('idle'); } break;
        default: this.roam(alive ? player : null, others, dt);
      }
    }
    // In a big crowd those far off and only walking or standing move their limbs every other step. Posing them is most of the work.
    this.skipped = !this.skipped && others?.length > CROWD.many && player && this.state === 'idle' && this.pos.distanceTo(player.pos) > CROWD.off; if (!this.skipped) this.animate(player, this.owed ? dt * 2 : dt); this.owed = this.skipped;
    this.refresh();
  }

  facing(p) { const v = this.in(p); return Math.atan2(-v.x, -v.z); } // signed, + is to its left

  // Its voice, on its own clock, so nothing it does ever depends on it. It roars the moment it notices you, and groans now and then the rest of the time.
  speakUp(dt) {
    this.roarIn = Math.max(0, this.roarIn - dt); this.voiceIn -= dt; if (this.aggro !== this.angry) { this.angry = this.aggro; if (this.angry) this.emit('alerted'); if (this.angry && !this.holding) { if (this.warrior) this.call(); else this.roar(); } }
    if (this.voiceIn <= 0) { if (['idle', 'turn'].includes(this.state)) this.emit('roar', { mood: 'idle' }); this.rest(); }
  }
  rest() { const [a, b] = GIANT.groan; this.voiceIn = a + (b - a) * (Math.abs(this.sway * 5.13 + this.yaw) % 1); }
  roar() { if (this.roarIn > 0 || this.dead) return; this.roarIn = GIANT.roarGap; this.rest(); this.emit('roar', { mood: 'angry' }); }
  // A warrior sees you: chest out, arms wide, one long roar, and the giants near him come for you too. Nobody else tells anyone.
  call() { if (this.dead || this.calling > 0) return; this.calling = GIANT.call.time; this.called = false; this.roarIn = GIANT.roarGap; this.rest(); this.emit('call'); }
  callOut(others, dt) {
    if (!(this.calling > 0)) return; this.calling -= dt; if (this.called || GIANT.call.time - this.calling < GIANT.call.at) return; this.called = true;
    for (const o of others || []) if (o !== this && !o.dead && !o.aggro && o.pos.distanceTo(this.pos) < GIANT.call.far) { o.alert = 100; o.angry = true; o.emit('alerted', { by: this }); }
  }
  // A rope that's been on him too long: he goes for it.
  feelRope(player, dt) {
    if (!GIANT.rope.on && !this.takesRopes) return; // `takesRopes`: for its scenes in the Gallery
    const h = player && player.hooks && player.hooks[0], on = !!h && h.state === 'attached' && h.giant === this; this.roped = on ? (this.roped || 0) + dt : 0; if (!on || !this.aggro || this.roped < GIANT.rope.after || player.grabbed || !['idle', 'turn', 'kneel'].includes(this.state)) return;
    const at = this.in(this.ropeAt(player, 'L')), near = at.x < 0 ? 'L' : 'R', side = this.freeHand(near); if (!side) return;
    this.attack = { kind: 'rope', side, aim: this.in(this.ropeAt(player, side)), hit: false }; this.go('attack'); this.emit('attack', { kind: 'rope', side });
  }
  // The hand he can use for something: this one, or the other if this one is cut or guarding his neck. Mike: "When a warrior is guarding his neck, he should be able to move his other hand freely to try to grab you or something."
  freeHand(side) { return [side, side === 'L' ? 'R' : 'L'].find((s) => this.injured[s] <= 0 && this.cover?.side !== s) || null; }
  // Where on your rope this hand can best take hold.
  ropeAt(player, side) {
    const from = player.hooks[0].target, d = player.pos.clone().sub(from), l = d.length(), sh = this.joints['shoulder' + side]; d.divideScalar(l || 1); let best = from, least = 1e9; const k = this.cover && this.cover.side !== side ? (side === 'L' ? -1 : 1) : 0; // with his other hand at his neck he takes it on this hand's side, not past that arm
    for (let s = 0.9; s < Math.min(Math.max(1, l - 1.4), 9); s += 0.4) { const p = from.clone().addScaledVector(d, s), q = this.in(p), miss = (k ? Math.max(0, GIANT.cover.away + 0.6 - p.distanceTo(this.throat)) * 4 : 0) + Math.abs(p.distanceTo(sh) - 3.9) + Math.max(0, q.z + 0.6) * 0.5 + (k ? Math.max(0, 0.6 - q.x * k) * 2 : 0); if (miss < least) { least = miss; best = p; } }
    return best.clone();
  }
  // Its hand has your rope, and it's pulling you in.
  get hauling() { return this.state === 'attack' && this.attack.kind === 'rope' && !!this.attack.hit; }
  tickRope(player, dt) {
    const a = this.attack, R = GIANT.rope, h = player && player.hooks[0], gone = !player || player.dead || player.grabbed || h.state !== 'attached' || h.giant !== this;
    if (gone) { if (h) h.caught = null; this.clock.attack = 0.6; this.settle(); return; } // you let go in time
    if (!a.hit) {
      a.aim.lerp(this.in(this.ropeAt(player, a.side)), 0.2); const hand = this.hand(a.side), rope = this.ropeAt(player, a.side), gap = hand.distanceTo(closestOnSegment(hand, h.target, player.pos));
      if (this.t >= R.close && gap < R.grip) { a.hit = true; a.at = this.t; a.from = this.in(hand); h.bone = 'hand' + a.side; h.local = this.toLocal(h.bone, hand); h.localOut = this.toLocal(h.bone, hand.clone().add(dir(player.pos.clone().sub(rope)))); h.short = R.dangle; h.caught = this; if (this.cover) { this.lowering = this.cover.side; this.cover = null; } this.uncovered = Math.max(this.uncovered || 0, R.haul + GIANT.cover.rest); /* hauling you to his mouth he takes the other hand down */ this.emit('ropegrab', { side: a.side, point: hand }); }
      else if (this.t > R.close + R.late) { this.roped = R.after - R.again; this.clock.attack = Math.max(this.clock.attack, 0.3); this.settle(); } return;
    }
    if (this.t - a.at > R.haul + 0.45) { h.caught = null; this.roped = 0; this.roar(); this.clock.attack = GIANT.attackCooldown; this.settle(); }
  }
  // The end of the pull: whoever's still on the rope gets eaten.
  get gulping() { return this.hauling && this.t - this.attack.at > GIANT.rope.haul; }
  // A hand over the bare neck, on and off. A cut that lands on it takes the hand, and the neck is open again.
  guardNeck(player, dt) {
    const C = GIANT.cover, free = (['idle', 'turn', 'kneel'].includes(this.state) || this.state === 'attack' && (['bite', 'stomp', 'kick'].includes(this.attack.kind) || this.attack.side !== this.cover?.side)) && !this.downAs; if (this.helmet || !player) { this.cover = null; return; } if (!free) this.other = 0;
    const c = this.cover; if (c) { c.left -= dt; if (!free || this.injured[c.side] > 0) { this.cover = null; this.uncovered = C.off; } else if (c.left <= 0) { this.lowering = c.side; this.cover = null; this.uncovered = C.rest; } else if ((c.look -= dt) <= 0) { c.look = C.react; this.coverNeck(c.left, player); if (this.cover) this.cover.look = C.react; } if (this.cover && this.aggro && ['idle', 'turn', 'kneel'].includes(this.state)) this.tryAttack(player); /* the free hand comes for her before he thinks of biting */ return; }
    if (this.lowering && !this.covered) this.lowering = null; this.uncovered = Math.max(0, (this.uncovered || 0) - dt); if (!free || this.uncovered > 0 || !this.aggro || this.pos.distanceTo(player.pos) > Math.max(C.near, C.soon * player.vel.length())) return; if (!this.other && !this.guardsNow()) { this.uncovered = C.again; return; } this.coverNeck(this.other || C.on, player); if (this.cover) this.other = 0; /* changing hands is one and the same guard */
  }
  guardsNow() { return this.rand() < (this.often ?? GIANT.cover.often); } // `often` on himself is for scenes and tests
  // `side`: the hand, the one on her side while he has it. `front`: over his throat instead of the back of his neck.
  coverNeck(time, player = null) {
    if (!this.warrior || this.downAs) return; const at = player && this.in(player.pos), was = this.cover?.side, busy = this.state === 'attack' && !['bite', 'stomp', 'kick'].includes(this.attack.kind) ? this.attack.side : null, near = busy ? (busy === 'L' ? 'R' : 'L') : at && at.x > (was === 'R' ? -1.5 : was === 'L' ? 1.5 : 0) ? 'R' : 'L', side = !busy && this.injured[near] > 0 ? (near === 'L' ? 'R' : 'L') : near; if (this.injured[side] > 0) return; // the hand that's up stays till she's clearly on the other side
    if (was && was !== side) { this.lowering = was; this.cover = null; this.other = time; return; } if (!this.away(side === 'L' ? 'R' : 'L')) return; // one hand goes down before the other comes up, and his neck is open in between
    this.cover = { side, front: !!at && at.z < this.local.neck.z - 0.5 * Math.abs(at.x), left: time, look: 0 };
  }
  // Whether this hand is well away from his neck. Mike: "it should be impossible for a warrior to cover with both hands at once."
  away(side) { const n = this.throat; return ['wrist', 'fingers'].every((k) => this.joints[k + side].distanceTo(n) > GIANT.cover.away * this.size); }
  // The side of the hand that's at his neck. A hand on its way back down still counts while it's in front of it.
  get coverSide() { return this.cover?.side || (this.lowering && !(this.injured[this.lowering] > 0) && !this.ouch ? this.lowering : null); }
  get covered() { const s = this.coverSide; if (!s) return false; const h = this.hand(s); return h.distanceTo(this.point('neckSpot', h)) < GIANT.cover.hand * this.size; }
  // Whether that hand is between `from` and his neck: on her side of it, and on the line.
  guards(from) { if (!this.covered) return false; const h = this.hand(this.coverSide), n = this.throat, way = dir(from.clone().sub(n)); return h.clone().sub(n).dot(way) > 0 && closestOnSegment(h, n, n.clone().addScaledVector(way, 5 * this.size)).distanceTo(h) < GIANT.cover.wide * this.size; }
  get throat() { const { neckSpot, neck } = this.joints; return neckSpot.clone().lerp(neck, 0.6).setY(neckSpot.y); } // the middle of his neck
  get aggro() { return this.alert >= GIANT.alertLimit; }
  // It takes a giant a few seconds to notice you: sooner when you are close, in front of it or hooked
  // to it, and hardly ever from behind. Losing sight of you for a while makes it forget.
  notice(player, dt) {
    const d = Math.hypot(player.pos.x - this.joints.headTop.x, player.pos.z - this.joints.headTop.z), front = Math.cos(this.facing(player.pos));
    const wary = this.warrior ? this.wary(player, d, front) : 0;
    const near = d < 6 ? 5 : d < 12 ? 3 - d / 12 : d < 54 ? 1 - (d - 12) / 42 : -ratio(d, 54, 60);
    const side = front < -0.5 ? -(1 - ratio(front, -1, -0.5)) : ratio(front, -0.5, 0.5);
    const hooked = player.hooks.some((h) => h.state === 'attached' && h.giant === this);
    this.hiddenFor = this.world.blocked(this.joints.headTop, player.pos) ? this.hiddenFor + dt : 0;
    if (this.hiddenFor > GIANT.forgetHidden || (this.aggro && this.blockedFor > GIANT.forgetBlocked)) { this.alert = 0; this.hiddenFor = 0; this.blockedFor = 0; this.clock.walk = 1; }
    else if (!this.hiddenFor || this.aggro) this.alert = clamp(this.alert + Math.max(wary, 1.2 * (20 * near + 10 * side + 15 * hooked)) * dt, 0, 100);
  }
  // A warrior is on his guard: whoever comes at him in plain sight he sees at once, farther off the faster she comes, and from behind he hears her, only late. How fast it wakes him. Mike, 2027-01-01: "Warriors are way too slow to notice you".
  wary(player, d, front) {
    const W = GIANT.wary, to = V(this.pos.x - player.pos.x, 0, this.pos.z - player.pos.z), coming = player.vel.dot(dir(to)), [soon, least, most, time] = front > W.wide ? W.sees : W.hears; return d < clamp(coming * soon, least, most) ? GIANT.alertLimit / time : 0;
  }

  // How long a turn on the spot takes him. A warrior who has seen her is quick.
  // Whether he swipes at whoever comes at his head, with a straight arm she can meet with a slash.
  get swipes() { return this.warrior; }
  // How long she can hang about right against him before he reaches round for her.
  get patience() { return GIANT.closeFor; }
  get quick() { return this.warrior && this.aggro ? GIANT.wary.turns : 1; }
  get turnFor() { return GIANT.turnTime / this.quick; }

  // Which way its face points, out in the world.
  // The way its face points in the world, with the body's turn, the neck's turn, nod and tilt, and lying on its back.
  get faceLook() { return rotY(headWay(this.pose), this.yaw); }
  get faceWay() { const a = this.yaw + this.pose.twist + this.pose.headYaw; return V(-Math.sin(a), 0, -Math.cos(a)); }
  // Its mouth: where it is, which way it faces, and how far open it's drawn, 0 to 1. Everything that opens or shuts a jaw goes through `pose.jaw`, whatever the head looks like.
  get maw() { return { at: this.joints.mouth, way: this.faceWay, open: this.pose.jaw }; }
  // It sees you flying at its head: in front of its face, in the open, and on a path that goes by close to it. Once its mouth is open it takes a wider miss to shut it.
  sees(player) {
    if (!player || player.dead || player.grabbed || player.grounded || this.dead || this.holding || !this.aggro || this.hiddenFor > 0) return false;
    const at = this.joints.mouth, to = at.clone().sub(player.pos), d = to.length(), v = player.vel, s = v.length(); if (s < WATCH.speed || d > WATCH.sees || d < 0.1) return false;
    if (dir(flat(to).negate()).dot(this.faceWay) < Math.cos(WATCH.view)) return false;
    const when = to.dot(v) / (s * s); if (when < 0 || when > WATCH.ahead) return false; return to.addScaledVector(v, -when).length() < (this.gaping ? WATCH.keep : WATCH.path);
  }
  // How soon your path passes the mouth, if it goes close enough to bite. Only from the front, in the air.
  mouthPass(player) {
    const m = this.local.mouth; if (player.grounded || player.speed < 6 || this.in(player.pos).z > m.z) return null;
    const to = this.out(m).sub(player.pos), when = clamp(to.dot(player.vel) / player.vel.lengthSq(), 0, 1.6);
    return to.addScaledVector(player.vel, -when).length() < GIANT.bitePath * this.size ? when : null;
  }
  // How soon your path brings you close enough to cut the front of its neck. It only counts from in front, and when you come from further out than it can judge, it starts late.
  throatPass(player) {
    const v = player.vel, s2 = v.lengthSq(), spot = this.point('neckSpot', player.pos), to = spot.clone().sub(player.pos); if (player.grounded || s2 < 36 || this.in(player.pos).z > this.local.mouth.z || to.length() > GIANT.biteSees * (BUILDS.wide ? 1.08 : 1) * this.size) return null;
    const when = to.dot(v) / s2, off = (p) => { const d = p.clone().sub(player.pos); return d.addScaledVector(v, -clamp(d.dot(v) / s2, 0, 1.6)).length(); }, gap = off(spot); if (when < 0 || gap > GIANT.throat * this.size || gap > off(this.point('eyes'))) return null;
    return Math.max(0, when - GIANT.biteLunge / Math.sqrt(s2));
  }
  // Whether its head can turn to you. With a chipped neck only what's straight ahead of its body is.
  canFace(p) { return !this.chipped || Math.abs(this.facing(p)) < GIANT.stiff; }
  // Whether its face is toward you, not only its chest: how far it has turned its head counts. Flat on its back it has a rule of its own. Mike: one ate them with its head facing forward, "it would be better if he was facing me".
  faces(p) { if (this.downAs === 'back') return true; const to = V(p.x - this.joints.headTop.x, 0, p.z - this.joints.headTop.z); return to.length() < GIANT.gaze.near || to.angleTo(this.faceWay) < GIANT.gaze.wide; }
  // Whether it goes for you with a hand this time and keeps its mouth for someone right in front of it: a warrior always, an ordinary giant some of the time (`GIANT.handed`). It makes up its mind again after every attack.
  // Mike, 2027-01-01: "giants should attack with hands more often. most of the time they go for the bite and it's not much of a threat", "moreso warriors".
  get handed() { if (!this.swipes && !this.mayReach) return false; /* no turn for his hands: then it's his mouth */ if (!this.aggro || this.downAs === 'back' || !this.freeHand('L')) return false; this.mood ??= this.rand(); return this.mood < (this.swipes ? GIANT.handed.warrior : GIANT.handed.plain); }
  // Too close to the mouth, whether it had noticed you or not. Only from the front.
  tryBite(player) {
    this.saving = false; if (this.clock.bite > 0 || this.ouch || player.grabbed || player.evade || player.helpless || !this.canFace(player.pos) || !this.faces(player.pos)) return false;
    const handed = this.handed, low = handed ? null : this.aggro || this.point('neckSpot', player.pos).distanceTo(player.pos) < GIANT.biteFeels ? this.throatPass(player) : null; // one that hasn't noticed you still feels you right in front of its throat
    if (low !== null) { // going for the front of its neck: it snaps down at you just before you get there
      if (low > this.jaws) { this.saving = true; return false; }
      this.attack = { kind: 'bite', low: true, side: 'L', aim: this.in(player.pos), hit: false }; this.go('attack'); this.emit('attack', { kind: 'bite', low: true }); return true;
    }
    const when = this.aggro && !handed ? this.mouthPass(player) : null;
    if (when !== null) { // coming right at its mouth: it keeps its hands down and times the bite
      if (when > this.jaws + 0.14) { this.saving = true; return false; }
      this.attack = { kind: 'bite', side: 'L', aim: this.in(player.pos), hit: false }; this.go('attack'); this.emit('attack', { kind: 'bite' }); return true;
    }
    const m = this.local.mouth, now = this.in(player.pos), p = this.in(player.pos.clone().addScaledVector(player.vel, player.grounded ? 0 : this.jaws + 0.1));
    if (this.downAs === 'back') { // flat on its back it only gets you right over its face, and has to be looking at you
      const see = V(-Math.sin(this.pose.headTurn || 0), Math.cos(this.pose.headTurn || 0), 0), to = rotY(now.clone().sub(this.local.neck), -this.pose.twist); if (this.state !== 'kneel' || Math.min(now.distanceTo(m), p.distanceTo(m)) > GIANT.backBite || to.dot(see) < 0.5 * Math.hypot(to.x, to.y)) return false;
      this.attack = { kind: 'bite', side: now.x < m.x ? 'L' : 'R', aim: now, hit: false }; this.alert = Math.max(this.alert, GIANT.alertLimit); this.go('attack'); this.emit('attack', { kind: 'bite' }); return true;
    }
    if (now.z > m.z || p.z > m.z || (now.distanceTo(m) > 3.4 && (!this.aggro || handed || p.distanceTo(m) > GIANT.reach * 0.55 || now.distanceTo(m) > 9))) return false;
    this.attack = { kind: 'bite', side: now.x < 0 ? 'L' : 'R', aim: p, hit: false }; this.alert = Math.max(this.alert, GIANT.alertLimit);
    this.go('attack'); this.emit('attack', { kind: 'bite' }); return true;
  }

  roam(player, others, dt) {
    let goal = null, chase = false, pass = false;
    if (player) {
      if (this.tryBite(player)) return;
      this.notice(player, dt);
      if (this.aggro) {
        chase = true; if (this.tryAttack(player)) return;
        const past = this.pressOn(player); pass = !!past && walksTo(this.world, this.pos, past); goal = pass ? past : flat(player.pos).setY(0);
        // Someone up on a roof is watched from the street below them.
        // Its arms are long, so it only needs room to within a few steps of you, not right up to the wall you're standing by.
        const free = walksTo(this.world, this.pos, goal); if (this.king || !free) goal = this.follow(goal, free);
        else this.path = null;
      }
    }
    if (!goal) goal = this.wander();
    const to = goal.clone().sub(this.pos).setY(0), dist = to.length();
    let a = this.facing(goal);
    const near = chase && !pass && dist < 4.5 * this.size && !(this.king && this.path?.list.length > 1); // a corner on the way is no place for him to stop
    if (chase && this.warrior && !player.grounded && !near && !this.path) a = Math.sign(a) * Math.max(0, Math.abs(a) - GIANT.strike.slack); // his head follows her, and his body stays a little behind, so you can see which side of it you're on
    if (Math.abs(a) > THREE.MathUtils.degToRad(this.speed > 1 ? 100 : 75) && this.clock.turn <= 0 && dist > 1.5) {
      this.turnBy = clamp(a, -Math.PI, Math.PI); this.clock.turn = chase ? GIANT.turnCooldown / this.quick : 0.6; this.go('turn'); return;
    }
    if (near) a = this.facing(player.pos);
    const deg = Math.abs(THREE.MathUtils.radToDeg(a)), rate = (deg > 90 ? deg - 90 : deg) / 90 * 0.92 + 0.262, quick = chase ? this.quick : 1; // past a right angle it has to stop and turn round
    this.yaw += clamp(a, -rate * quick * dt, rate * quick * dt);
    const want = near ? 0 : (chase ? GIANT.chaseSpeed * this.strides : GIANT.wanderSpeed * this.walkRatio * this.strides) * clamp01(1.25 - Math.abs(a) / 1.6);
    this.speed += clamp(want - this.speed, -4 * dt, 2.4 * dt);
    if (this.clock.walk > 0 && !chase) this.speed = lerp(this.speed, 0, 0.08);
    this.move(others, dt, chase);
  }
  move(others, dt, chase) {
    const step = this.forward.multiplyScalar(this.speed * dt), before = this.pos.clone();
    this.pos.add(step);
    for (const o of others) if (o !== this && !o.dead) { // giants keep out of each other's way
      const d = Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z);
      const room = 3.6 * (this.size + o.size); if (d < room && d > 0.01) { if (o.size < this.size) continue; /* the small ones get out of Beli's way */ const k = Math.min(0.1, (room - d) / 2) / d; this.pos.x += (this.pos.x - o.pos.x) * k; this.pos.z += (this.pos.z - o.pos.z) * k; }
    }
    const body = V(this.pos.x, 6, this.pos.z);
    this.world.collideSphere(body, this.girth, (n, depth) => { if (Math.abs(n.y) < 0.9) { this.pos.addScaledVector(flat(n), depth); body.addScaledVector(flat(n), depth); } });
    const moved = Math.hypot(this.pos.x - before.x, this.pos.z - before.z);
    if (this.speed > 1.5 && moved < this.speed * dt * 0.35) this.blockedFor += dt; else this.blockedFor = Math.max(0, this.blockedFor - dt * 2);
    if (this.blockedFor > 1 && !chase) { this.path = null; this.target = null; this.blockedFor = 0; }
    const was = this.phase; this.phase = (this.phase + moved / (8.6 * this.size)) % 1;
    for (const at of [0.25, 0.75]) if (was < at && this.phase >= at || (was > this.phase && at < 0.5 && was < 1 && this.phase >= at)) this.emit('step');
  }
  nearestNode(p) { let best = null, bd = 1e9; for (const n of this.city.nodes) { const d = (n.x - p.x) ** 2 + (n.z - p.z) ** 2; if (d < bd) { bd = d; best = n; } } return best; }
  wander() {
    if (this.by && this.lure) return this.follow(this.lure); // one a queen raised always knows where you are, or he'd lead her and all of hers away from you
    if (!this.target || Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z) < 3) {
      const from = this.target || this.nearestNode(this.pos);
      if (!this.target) this.target = from;
      else {
        const f = this.forward, options = from.links.filter((n) => n !== this.lastNode);
        const score = (n) => dir(flat(n.pos.clone().sub(from.pos))).dot(f) + this.rand() * 1.1 + (this.lure ? dir(flat(n.pos.clone().sub(from.pos))).dot(dir(flat(this.lure.clone().sub(from.pos)))) * (this.beast ? 3.5 : 1.1) : 0);
        this.lastNode = from; this.target = (options.length ? options : from.links).reduce((a, n) => (score(n) > score(a) ? n : a));
      }
    }
    return this.target.pos;
  }
  // Shortest way through the streets toward somewhere it can't walk straight to.
  follow(goal) {
    const end = this.nearestNode(goal);
    if (!this.path || this.path.end !== end || !this.path.list.length) {
      const d = (n) => Math.hypot(n.x - this.pos.x, n.z - this.pos.z), near = [...this.city.nodes].sort((a, b) => d(a) - d(b)).slice(0, 8).filter((n) => clear(this.world, this.pos, n.pos, this.girth + 0.1)), open = near.length ? near : [this.nearestNode(this.pos)], cost = new Map(open.map((n) => [n, d(n)])), from = new Map(); // from any corner he can walk to: the nearest one may belong to another street, and then he'd go all the way round the town
      while (open.length) {
        open.sort((a, b) => cost.get(b) + b.pos.distanceTo(end.pos) - cost.get(a) - a.pos.distanceTo(end.pos));
        const n = open.pop(); if (n === end) break;
        for (const m of n.links) { const c = cost.get(n) + n.pos.distanceTo(m.pos); if (!cost.has(m) || c < cost.get(m)) { cost.set(m, c); from.set(m, n); if (!open.includes(m)) open.push(m); } }
      }
      const list = [end]; while (from.has(list[0])) list.unshift(from.get(list[0]));
      this.path = { end, list };
    }
    const l = this.path.list;
    while (l.length > 1 && (Math.hypot(l[0].x - this.pos.x, l[0].z - this.pos.z) < 4 || clear(this.world, this.pos, l[1].pos, this.girth + 0.1))) l.shift();
    return l[0].pos;
  }

  // --- reaching for you --------------------------------------------------------------------------
  // Where you'll be when the hand gets there.
  predict(player, soon = GIANT.lead, curve = 1) {
    if (player.grounded) return player.pos.clone();
    const at = player.pos.clone().addScaledVector(player.vel, soon); if (this.bend) at.addScaledVector(this.bend, curve * soon * soon / 2); return at;
  }
  // How she's curving, on her rope or falling, so a warrior reaches for where she really goes.
  lookAhead(player, dt) {
    if (!player || !this.aggro) { this.bend = this.wasVel = null; return; } const v = player.vel, was = this.wasVel; this.wasVel = v.clone(); if (!was) return; const now = v.clone().sub(was).divideScalar(dt); if (now.length() > 90) return; (this.bend ||= V()).lerp(now, 0.3);
  }
  // Mike, 2027-01-01: "make their arms more of a threat, especially in the front. That way you can't just go in and chop their head off", "we have to be careful how we do this".
  // Whether she's on her way to where a warrior's hand can meet her, high enough and not behind him. How long till then, from now.
  meets(player) {
    const S = GIANT.strike, chest = this.local.shoulderL.clone().lerp(this.local.shoulderR, 0.5); if (!this.swipes || this.downAs || this.down && this.state !== 'kneel' || player.grounded || this.only && this.only !== 'grab') return null;
const s = this.arrives(player); if (s === null || s > S.time) return null; const at = Math.max(S.least, s), p = this.in(this.predict(player, at, 0.5)); return p.y >= this.strikesOver && p.z < S.side + 6 && this.in(player.pos).z < S.side ? { s: at, p } : null;
  }
  // Only who comes in higher than this. On one knee he swipes just the same, from that much lower, but he can't turn round after her. Mike: "warriors should still do the parryable hand swipe stuff when they're on one knee".
  get strikesOver() { return GIANT.strike.over - (this.down ? GIANT.strike.kneels : 0); }
  // How long till she's as near his chest as his hand can go. Nobody keeps the same curve for a second, so if neither straight on nor curving gets her there but she's on her way to him all the same, he goes by how fast she's closing in.
  arrives(player) {
    const S = GIANT.strike, chest = this.local.shoulderL.clone().lerp(this.local.shoulderR, 0.5), to = this.out(chest).sub(player.pos), d = to.length(), reach = S.reach * this.size; if (d <= reach) return 0;
    for (let s = 0.05; s <= S.time + 1e-6; s += 0.05) for (const curve of [1, 0.5, 0]) if (this.in(this.predict(player, s, curve)).distanceTo(chest) <= S.reach) return s;
    const closing = player.vel.dot(to) / d; return closing > player.speed * S.toward ? (d - reach) / closing : null;
  }
  // He swings the arm on the side of his body she's on right then, and only dead center is either. Mike: "if he's looking at you and you're slightly to the right of where his body is facing, he should use his right arm".
  sideOf(player) { const p = this.in(player.pos); return Math.abs(Math.atan2(p.x, -p.z)) < GIANT.strike.middle ? (this.rand() < 0.5 ? 'L' : 'R') : p.x < 0 ? 'L' : 'R'; }
  strike(player) {
    if (!this.mayReach) return false; const m = this.meets(player); if (!m) return false; const side = this.sideOf(player), hand = this.injured[side] <= 0 ? side : Math.abs(m.p.x) < GIANT.strike.across && this.injured[side === 'L' ? 'R' : 'L'] <= 0 ? (side === 'L' ? 'R' : 'L') : null; if (!hand) return false;
    if (this.cover) { this.lowering = this.cover.side; this.cover = null; } this.uncovered = Math.max(this.uncovered || 0, m.s + GIANT.strike.after);
    this.attack = { kind: 'grab', side: hand, aim: m.p, hit: false, strike: m.s }; this.begins(); this.go('attack'); this.emit('attack', { kind: 'grab', strike: true }); return true;
  }
  // Over the clash and she's still about in front of him: he draws his other arm back at once and waits with it, so she can't hang there and then beat him to it.
  again(player) {
    const S = GIANT.strike; if (!this.mayReach || !player || player.grounded || this.state !== 'idle' && this.state !== 'kneel' || this.downAs || player.grabbed || player.stun) return; const p = this.in(player.pos), o = this.stung === 'L' ? 'R' : 'L', x = o === 'L' ? -1 : 1, side = this.injured[o] <= 0 && p.x * x > -S.across ? o : this.injured[this.stung] <= 0 ? this.stung : null; if (!side || p.z > S.side || p.y < this.strikesOver || Math.hypot(p.x, p.z) > S.near) return;
    this.cover = null; this.uncovered = Math.max(this.uncovered || 0, S.longest + S.after); this.attack = { kind: 'grab', side, aim: p, hit: false, strike: S.longest, waits: true }; this.begins(); this.go('attack'); this.emit('attack', { kind: 'grab', strike: true });
  }
  // Whether a slash right now meets his hand, for the star on it: from the ting till a slash would come too late.
  get chops() { return !!this.attack?.ready && Number.isFinite(this.strikeDue); }
  // How long till his hand gets to her, while it's on its way.
  get strikeDue() { const a = this.attack; return this.state === 'attack' && a.strike && !a.hit && !a.spent && this.injured[a.side] <= 0 ? a.strike - this.t : Infinity; }
  // Whether his hand may go for her now, or too many are at it already (`game.reach`, src/tokens.js). `begins`: he goes, so it's one more.
  get mayReach() { const r = this.turns; return !r || r.free > 0 && r.calm <= 0; }
  begins() { const r = this.turns; if (r) { r.free--; r.calm = TOKENS.hands.gap; } this.past = null; }
  // A hand on its way to her: from the moment it goes back till it can't hit her any more.
  get reachesOut() { const a = this.attack; return this.state === 'attack' && !['bite', 'stomp', 'kick', 'throw'].includes(a.kind) && !a.spent && (a.kind === 'rope' || (a.strike ? this.t <= a.strike + GIANT.strike.live[1] : a.kind === 'back' ? this.backAt <= GIANT.backGrab[1] : this.swingTime <= 0.67)); }
  // No turn for his hands yet: he keeps coming all the same, close past her and round again, so a group never stands there with its arms down. Mike loves the frenzy.
  pressOn(player) {
    const P = TOKENS.hands, her = flat(player.pos).setY(0), from = her.clone().sub(this.pos).setY(0), d = from.length(); if (!this.turns || this.turns.free > 0 || d > P.near) { this.past = null; return null; }
    const s = this.past; if (!s || (s.for -= TICK) <= 0 || her.clone().add(s.off).sub(this.pos).setY(0).length() < 2.5) { const k = s ? -s.k : Math.sin(this.sway * 7) < 0 ? -1 : 1; this.past = { k, for: P.laps, off: rotY(d > 0.5 ? dir(from) : this.forward, k * P.wide).multiplyScalar(P.by) }; }
    return her.add(this.past.off);
  }
  throwBall(player) { return beginThrow(this, player); } // src/throw.js
  tryAttack(player, soon) {
    if (this.clock.attack > 0 || this.ouch || this.saving || player.grabbed || player.evade) return false;
    if (this.swipes && soon === undefined && this.strike(player)) return true;
    const R = GIANT.reach, kneeling = this.state === 'kneel';
    if (this.warrior && soon === undefined) return GIANT.sooner.some((s) => this.tryAttack(player, s));
    const world = this.predict(player, soon), p = this.in(world), now = this.in(player.pos);
    if (this.swipes && !player.grounded && (p.y >= this.strikesOver && p.z < GIANT.strike.side || now.y >= this.strikesOver && now.z < 0) && !this.only) return false; // up there he strikes, or waits till he can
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
    if (!kneeling && now.y <= 2.6 && near < 6.2 && player.canStun !== false && !player.helpless) {
      const foot = now.z < -2.4 && Math.abs(now.x) < 2.6 && player.canStun ? 'kick' : near < 3.6 && player.canStun ? 'stomp' : null, can = kind === 'low' || kind === 'grab';
      if (foot && !(can && this.rand() < GIANT.grabInstead)) kind = foot;
    }
    if (this.only && kind && !player.helpless) { if (!['kick', 'stomp'].includes(kind)) return false; kind = this.only; } // the gym shows one at a time
    if (!kind || !['stomp', 'kick'].includes(kind) && !this.mayReach) return false;
    let side = p.x < 0 ? 'L' : 'R';
    if (kind === 'stomp' || kind === 'kick') p.copy(now); else if (this.freeHand(side) !== side) { if (Math.abs(p.x) > (this.injured[side] > 0 ? 2 : GIANT.cover.across)) return false; side = this.freeHand(side); if (!side) return false; }
    this.attack = { kind, side, aim: p, hit: false, kneeling, soon }; if (!['stomp', 'kick'].includes(kind)) this.begins();
    this.go('attack'); this.emit('attack', { kind });
    return true;
  }
  // Hanging around right against its body: after a good while it feels you there, turns its head and reaches back for you.
  feel(player, dt) {
    if (!player || player.grabbed || !['idle', 'turn', 'kneel'].includes(this.state)) return;
    const wide = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z) > 9 * this.size, gap = wide ? 9 : Math.min(...this.shape.map((c) => closestOnSegment(player.pos, c.a, c.b).distanceTo(player.pos) - c.r));
    this.felt = gap < GIANT.close ? this.felt + dt : Math.max(0, this.felt - dt); if (this.felt < this.patience || player.helpless) return;
    const p = this.in(player.pos), near = p.x < 0 ? 'L' : 'R', side = this.freeHand(near), low = p.y < 3 && this.state !== 'kneel'; if (!side && !low || !low && !this.mayReach) return;
    this.felt = 0; this.alert = Math.max(this.alert, GIANT.alertLimit); this.attack = { kind: low ? 'stomp' : 'back', side: low ? near : side, aim: p, hit: false, kneeling: this.state === 'kneel' }; if (!low) this.begins(); this.go('attack'); this.emit('attack', { kind: this.attack.kind });
  }
  // Attacks play a windup, then the reference's motion at a giant's pace.
  get swingTime() { return Math.max(0, this.t - GIANT.windup) * GIANT.pace; }
  get backAt() { return this.t / GIANT.back; } // 0 to 1 over a reach behind it
  get handOut() { const a = this.attack; return this.state === 'attack' && !['bite', 'stomp', 'kick', 'rope', 'throw'].includes(a.kind) && this.injured[a.side] <= 0; }
  get activeHand() {
    const a = this.attack; if (!this.handOut || a.spent) return null; /* `spent`: it has knocked her away, and doesn't also catch her */
    if (a.kind === 'back') return this.backAt >= GIANT.backGrab[0] && this.backAt <= GIANT.backGrab[1] ? a.side : null;
    if (a.strike) { const [from, to] = GIANT.strike.live; return this.t >= a.strike - from && this.t <= a.strike + to ? a.side : null; }
    return this.swingTime > 0.3 && this.swingTime <= 0.67 ? a.side : null;
  }
  // Every hand that would hit you now: one at most.
  get liveHands() { const h = this.activeHand; return h ? [h] : []; }
  // The hand coming for you, from the moment it starts forward.
  get reaching() { const a = this.attack; if (a && a.kind === 'rope' && this.state === 'attack') return a.side; return this.activeHand || (this.handOut && (a.strike ? this.t > a.strike - GIANT.strike.swing && this.t < a.strike : a.kind === 'back' ? this.backAt > 0.48 && this.backAt <= GIANT.backGrab[1] : this.t > GIANT.windup && this.swingTime <= 0.67) ? a.side : null); }
  get kicking() { return this.state === 'attack' && this.attack.kind === 'kick' && this.t >= GIANT.kickWindup && this.t <= GIANT.kickEnd ? this.attack.side : null; }
  get biting() { return this.state === 'attack' && this.attack.kind === 'bite' && this.t > this.jaws + (this.attack.low ? 0 : 0.04) && this.t <= this.jaws + 0.3; }
  // Snapping down at someone in front, its chin covers the front of its neck.
  covers(pos) { const a = this.attack; return this.state === 'attack' && !!a.low && this.t > this.jaws - 0.1 && this.t <= this.jaws + 0.3 && this.in(pos).z < this.local.neckSpot.z; }
  get stomping() { return this.state === 'attack' && this.attack.kind === 'stomp' && this.swingTime >= 0.45 && this.swingTime < 0.75 ? this.attack.side : null; }
  tickAttack(player, dt) {
    const a = this.attack, end = a.kind === 'stomp' ? 1.5 : 1.208; if (a.kind === 'rope') return this.tickRope(player, dt); if (a.kind === 'throw') return tickThrow(this, player, dt); if (a.strike) return this.tickStrike(player);
    if (a.kind === 'back' || a.kind === 'kick') {
      const gone = !player || player.dead || player.grabbed, late = a.kind === 'back' ? this.backAt > 0.52 : this.t > GIANT.kickWindup - 0.12;
      if (!gone && !late) { a.aim.lerp(this.in(player.pos), 0.35); a.spot = this.out(a.aim); } else if (a.spot) a.aim.copy(this.in(a.spot));
      if (a.kind === 'back') { // up by the neck or lower down: if you drop from one to the other it has to bring its arm round and start again
        const line = this.local['shoulder' + a.side].y - 0.9, over = a.over === undefined ? a.aim.y > line : a.aim.y > line + (a.over ? -0.5 : 0.5); if (a.over !== undefined && over !== a.over && !late) this.t = Math.min(this.t, GIANT.back * 0.12); if (a.over === undefined || !late) a.over = over;
      }
      if (a.kind === 'back' && !gone && !late && this.joints.chest.distanceTo(player.pos) > 11 * this.size) { this.clock.attack = 0.5; this.settle(); return; } // you got away in time
      if (a.kind === 'back' ? this.backAt >= 1 : this.t > GIANT.kickEnd + 0.55) { this.clock.attack = GIANT.attackCooldown; this.settle(); } return;
    }
    if (player && !player.dead && !player.grabbed && this.t < (this.warrior && a.kind !== 'bite' ? GIANT.late : GIANT.commit)) { // follows you until it commits
      const want = this.in(this.predict(player, player.grounded ? 0.1 : Math.max(0.08, (a.soon || GIANT.lead) - this.t)));
      if (a.kind === 'bite') { want.copy(this.in(player.pos.clone().addScaledVector(player.vel, player.grounded ? 0 : Math.max(0, this.jaws + 0.08 - this.t)))); want.z = Math.min(want.z, this.local.mouth.z - 0.4); } // never a spot behind its face
      a.aim.lerp(want, 1 - Math.pow(0.9, dt * 60)); a.spot = this.out(a.aim);
    } else if (a.spot) a.aim.copy(this.in(a.spot)); // then goes for that place, even while the body still slides
    if (a.kind === 'bite') { if (this.t > 1.4) { this.clock.bite = GIANT.biteCooldown; this.clock.attack = Math.max(this.clock.attack, 0.5); this.settle(); } return; }
    if (a.kind === 'stomp' && this.swingTime >= 0.6 && !a.hit) { a.hit = true; this.emit('step', { heavy: true }); }
    if (a.killed) { this.t = Math.min(this.t, 2.6); return; } // it stays standing on you
    if (this.swingTime >= end) { if (a.kind === 'grab' && !a.hit) this.roar(); this.clock.attack = GIANT.attackCooldown; this.settle(); }
  }
  tickStrike(player) {
    if (this.attack.waits && this.attack.strike - this.t > GIANT.strike.swing + 0.1) { // his arm is back, but nobody is coming: no twinkle and no swing at nothing, and after a while he lowers it
      const a = this.attack, S = GIANT.strike, here = player && !player.dead && !player.grabbed, soon = here ? this.arrives(player) : null; if (!here || this.t > S.longest) { this.clock.attack = 0.3; return this.settle(); }
      if (soon === null || soon > S.meets.soonest + 0.06) { a.strike = this.t + S.meets.soonest + 0.11; a.aim.copy(this.in(player.pos)); a.spot = this.out(a.aim); return; } a.waits = false; a.strike = this.t + Math.max(soon, S.hurries);
    }
    const a = this.attack, S = GIANT.strike, soon = a.strike - this.t > S.swing + 0.1 && player && !player.dead ? this.arrives(player) : null; if (soon !== null) a.strike = clamp(this.t + soon, Math.max(S.least, this.t + S.swing + 0.08), S.longest); const left = a.strike - this.t; // he waits for her with his arm back, or goes sooner
    if (player && !player.dead && !player.grabbed && left > S.lock) { const to = this.in(this.predict(player, left, left > 0.35 ? 0.5 : 1)), chest = this.local.shoulderL.clone().lerp(this.local.shoulderR, 0.5), d = to.clone().sub(chest); if (d.length() > S.reach) to.copy(chest).addScaledVector(dir(d), S.reach); a.aim.copy(to); a.spot = this.out(a.aim); } else if (a.spot) a.aim.copy(this.in(a.spot));
    if (!a.swung && left <= S.swing + S.ahead) { a.swung = true; this.emit('swipe', { side: a.side, point: this.hand(a.side) }); }
    if (this.t >= a.strike + S.after) { if (!a.hit) this.roar(); this.clock.attack = S.rest; this.settle(); }
  }
  // His armored arm met her axe: the armor is off, and for a moment he's stunned where he stands.
  clash(side) { this.breakArmor('arm' + side); this.stung = side; this.attack = null; this.clock.attack = 0; this.go('stunned'); }
  // Her axe rang off him while the drum protects him (see `warded` in game.js): he loses nothing, but whatever he was doing is off and he stands there stunned. In his grip, on the ground or getting up, nothing changes.
  clang(from) { if (this.dead || !['idle', 'turn', 'attack', 'stunned'].includes(this.state)) return false; this.stung = from && this.in(from).x < 0 ? 'L' : 'R'; this.attack = null; this.cover = null; this.clock.attack = 0; this.go('stunned'); return true; }
  hold(player, side) { this.eatAt = GIANT.eatTime; this.holding = { player, side }; this.ate = side; this.attack = null; this.go('eat'); }
  letGo() { this.holding = null; }
  hurtHand(side) { this.injured[side] = this.lasts('hands', GIANT.handHeals); this.severed[side] ||= true; this.clock.attack = GIANT.attackCooldown; if (this.state === 'attack' || this.state === 'eat') { this.holding = null; this.settle(); } this.fallBack(); }
  sever(side) { this.hurtHand(side); this.severed[side] = 'held'; } // every cut takes the hand off until it heals. This one was holding you
  // One light cut to the neck, from wherever `from` is: it takes a piece out that never grows back, and the neck locks. A second one kills it, and that's for the rules.
  chip(from) {
    if (this.chipped) return false; const at = trunk(this.pose).in(this.in(from)); this.chipped = { a: Math.hypot(at.x, at.z - 0.1) < 0.2 ? Math.PI / 2 : Math.atan2(at.z - 0.1, at.x) }; this.jolted = 0.5; this.contact = GIANT.chipGap; this.alert = 100; return true;
  }
  // A warrior's helmet covers its neck: the first cut there only breaks the helmet, and the neck underneath is bare from then on.
  // It doesn't stop him: a bite, a kick or a grab goes on. Mike: "when you break armor, it should not stop whatever they're doing".
  breakHelmet() { if (!this.helmet) return false; this.helmet = false; this.shed(); if (!this.holding) { if (this.guardsNow()) this.coverNeck(GIANT.cover.first); else this.uncovered = GIANT.cover.again; } return true; }
  // Armor on one arm or leg breaks and never comes back. He goes on with what that limb was doing. Only a giant with `plates` (Beli's kind) flinches, and that stops him.
  breakArmor(part) {
    if (!this.armor[part]) return false; const s = part.slice(-1), leg = part.startsWith('leg'), held = this.holding?.side === s; this.armor[part] = false; this.shed(); if (!this.plates) return true;
    this.ouch = { part, side: s, leg, t: 0 }; if (this.cover?.side === s) { this.cover = null; this.uncovered = GIANT.cover.off; }
    if (this.state === 'attack' || held) { this.holding = held ? null : this.holding; this.settle(); } this.clock.attack = (leg ? GIANT.ouch.leg : GIANT.ouch.time) + GIANT.ouch.attack; return true;
  }
  // `shell`: how long the cut that broke it still keeps other cuts off, which never keeps his hands off her.
  shed() { this.contact = Math.max(this.contact, GIANT.chipGap); this.shell = 1; this.alert = 100; this.angry = true; this.jolted = 0.5; }
  get canGrab() { return this.contact <= 0 || this.contact <= (this.shell || 0); }
  // The flinch: the arm jerks in against its chest and shakes, or the leg is snatched up and set down again, and the whole body winces after it.
  flinch(q, hand) {
    const o = this.ouch; if (!o) return; o.t += TICK; const u = o.t / (o.leg ? GIANT.ouch.leg : GIANT.ouch.time); if (u >= 1 || this.dead) { this.ouch = null; return; }
    const x = o.side === 'L' ? -1 : 1, up = Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.7, shake = Math.sin(o.t * 48) * (1 - u) * 0.16; q.headYaw = -x * 0.35 * up; q.headPitch = 0.3 * up;
    if (!o.leg) { if (this.injured[o.side] > 0) return; const sh = this.local['shoulder' + o.side]; q['hand' + o.side] = V(x * 1.7 + shake, sh.y - 1.5 + shake, sh.z - 2.1).lerp(q['hand' + o.side], u < 0.55 ? 0 : (u - 0.55) / 0.45); hand[o.side] = GIANT.ouch.arm; q.roll += x * 0.13 * up; q.twist -= x * 0.22 * up; q.curl = 1; return; }
    if (this.down) return; const f = q['foot' + o.side], knee = this.local['knee' + o.side]; f.y += 2.9 * up + shake; f.z -= 1.3 * up; q.roll -= x * 0.1 * up; q.pitch += 0.42 * up; q.pelvisY -= 0.35 * up; q.curl = 0.8 * up;
    for (const [n, k] of [['L', -1], ['R', 1]]) if (this.injured[n] <= 0) { q['hand' + n].lerp(V(knee.x + k * 0.9 + shake, knee.y - 0.5, knee.z - 0.7), Math.min(1, up * 1.2)); hand[n] = GIANT.ouch.arm; } // it hops on the other leg, both hands to its shin
  }
  // The arm is knocked back the way it came, his chest with it, and it hangs there while he sways and tries to shake it off. At the end he finds her again.
  daze(q, r) {
    const s = this.stung, o = s === 'L' ? 'R' : 'L', x = s === 'L' ? -1 : 1, t = this.t, soft = (v) => { const c = clamp01(v); return c * c * (3 - 2 * c); }, blow = 1 - soft((t - 0.2) / 0.35), up = soft((t - GIANT.strike.stuns + 0.3) / 0.3), on = (1 - blow) * (1 - up), sway = Math.sin(t * 5.2), sh = this.local['shoulder' + s], so = this.local['shoulder' + o];
    q.twist = x * (0.6 * blow + 0.16 * on); q.pitch = -0.24 * blow + 0.26 * on; q.roll = x * (0.1 * blow + 0.15 * on * sway); q.pelvisX += 0.45 * on * sway; q.pelvisY -= 0.3 * blow + 0.45 * on; q.pelvisZ += 0.6 * blow + 0.2 * on; if (this.down) q.pelvisY = Math.max(q.pelvisY, 4.5); q.headPitch = -0.35 * blow + 0.45 * on; q.headYaw = x * (0.35 * blow - 0.1 * on); q.headRoll = 0.36 * on * Math.sin(t * 5.2 - 0.7); q.jaw = 0.7 * blow + 0.25 * on; r.body = blow > 0.5 ? 0.2 : 0.13;
    if (!this.down) { const f = q['foot' + s], step = (a) => { const u = clamp01((t - a) / 0.42); return u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0; }; f.z += 1.3 * (1 - up); f.x += x * 0.3 * (1 - up); f.y += 1.1 * step(0) + 0.5 * step(GIANT.strike.stuns - 0.38); q['foot' + o].y += 0.5 * step(0.28); r.foot = 0.1; } // one real step back, then the other foot after it
    q['hand' + s] = V(x * 5, sh.y + 0.2, sh.z - 0.6).lerp(V(x * 3.1, sh.y - 4.6, sh.z - 0.9 + 0.5 * sway), 1 - blow); r.hand[s] = lerp(0.14, 0.4, blow); q.curl = -0.3;
    if (this.injured[o] <= 0) { q['hand' + o] = V(-x * 4.4, so.y - 1.6, so.z - 1.6).lerp(V(-x * 3.3, so.y - 4.2, so.z - 1 - 0.5 * sway), 1 - blow).lerp(V(-x * 4.9, so.y + 0.3, so.z + 0.3), up); r.hand[o] = 0.14; }
  }
  // The head can't move on its own any more: whatever it would have done, the whole upper body does instead, in one stiff piece.
  lockNeck(q, dt) {
    const far = Math.abs(q.headYaw); this.jolted = Math.max(0, this.jolted - dt); const hurt = this.jolted / 0.5;
    q.twist = clamp(q.twist + q.headYaw * 0.75, -0.85, 0.85); q.pitch += clamp(q.headPitch, -0.6, 0.6) * 0.2; const side = -Math.cos(this.chipped.a), ahead = Math.sin(this.chipped.a), strain = Math.sin(this.sway * 31) * 0.012 * clamp01(far / 0.5);
    q.headYaw = strain; q.headRoll = side * 0.13 + 0.35 * hurt * side; q.headPitch = -ahead * 0.1 - 0.3 * hurt * ahead; // propped a little toward the side that's gone
  }
  // A new one climbs up out of the snow where it stands. Until its hands are through there's nothing of it to hit, and it does nothing else till it's on its feet.
  climbOut() {
    this.downAs = 'snow'; this.at = 0; this.goneDown = { ...plan('snow'), landed: 0 }; this.goneDown.from = caught({ ...this.goneDown.rise[0] }); this.go('rise');
    for (const n of Object.keys(this.goneDown.from)) if (n !== 't') { const v = this.goneDown.from[n]; if (v.isVector3) this.pose[n].copy(v); else this.pose[n] = v; } this.pose.flat = true; this.local = this.prevLocal = solvePose(this.pose); this.refresh(); this.emit('burrow', { point: this.pos.clone(), dig: 0 });
  }
  // Still on its way out of the snow it came from.
  get climbing() { return this.downAs === 'snow'; }
  get buried() { return this.downAs === 'snow' && this.t < RISE.out; }
  // `side` is L, R, or both at once. One leg puts it on a knee. Both, or the other leg while it's on that knee, sit it down with its neck open from behind.
  hurtKnee(side) {
    if (this.downAs && this.downAs !== 'snow' && !this.dead) { // sat or lying down, a foot that grew back can come off again. As it gets up, that sits it down again
      const off = (side === 'both' ? ['L', 'R'] : [side]).filter((s) => !this.footless[s]); if (!off.length) return false; for (const s of off) this.cutLegs[s] = this.footless[s] = true; this.injured.knee = this.lasts('legs', GIANT.kneeHeals); const { k, a, both } = this.goneDown.way;
      if (this.state === 'rise') { this.down = true; this.goneDown = { ...this.goneDown, from: caught(this.pose), fall: again(k, a, both), landed: 0, time: undefined }; this.at = 0; this.go('fall'); } return true;
    }
    const second = this.down && this.injured.knee > 0 && !this.downAs && !this.dead, other = this.cutLegs.L ? 'R' : 'L';
    if (second ? side !== 'both' && this.cutLegs[side] : this.injured.knee > 0 || this.downAs) return false;
    if (second) side = other; const as = second || side === 'both' ? 'sit' : null;
    if (side === 'both') this.cutLegs = { L: true, R: true }; else { this.cutLegs[side] = true; this.kneeSide = side; }
    if (side === 'both') this.kneeSide = 'L'; for (const s of side === 'both' ? ['L', 'R'] : [side]) this.footless[s] = true; // off at the ankle
    this.injured.knee = this.lasts('legs', GIANT.kneeHeals); this.down = true; this.attack = null; this.holding = null; this.downAs = as;
    if (as) { const k = side === 'L' ? -1 : 1, both = side === 'both', a = this.roomFor(as, k, both); this.goneDown = { from: caught(this.pose), ...plan(as, a.k, a.turn, both), way: { k: a.k, a: a.turn, both }, landed: 0 }; }
    this.go('fall'); return true;
  }
  // No feet and no hands left: it can't even sit. It goes over onto its back and lies there, looking at you, and can still bite. One hand back and it props itself up again; it only stands with all four.
  fallBack() {
    if (this.dead || this.downAs !== 'sit' || this.state === 'rise' || !(this.injured.L > 0 && this.injured.R > 0)) return false;
    const { k, a, both } = this.goneDown.way, from = caught(this.pose), at = this.out(V(from.pelvisX, 0, from.pelvisZ)).setY(this.pos.y + 1.4), long = 9.5 * this.size, short = (off) => { let n = 0; for (const o of [-0.25, 0, 0.25]) { const hit = this.world.raycast(at, rotY(V(0, 0, 1), this.yaw + a + off + o), long); if (hit) n += long + 0.5 - hit.dist; } return n; };
    let best = null; for (const off of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) { const n = short(off); if (!best || n < best.n - 0.01) best = { off, n }; if (!n) break; }
    this.downAs = 'back'; this.down = true; this.attack = this.holding = null; this.at = 0; const { fall, up } = plan('back', k, a, both, best.off); this.goneDown = { ...this.goneDown, from, fall, up, landed: 0, time: undefined }; this.go('fall'); this.emit('flat'); return true;
  }
  propUp(side) { this.downAs = 'sit'; this.at = 0; this.goneDown = { ...this.goneDown, from: caught(this.pose), fall: this.goneDown.up(side), landed: 0, time: DOWN.up }; this.go('fall'); this.emit('propup', { side }); }
  // The first way down with no house in it, or the one with the most room.
  roomFor(as, k, both) {
    let best = null; for (const way of [k, -k]) for (const a of TURNS[both ? 'both' : as]) {
      const turn = a * way, short = needs(as, way, turn, both).reduce((sum, [from, to]) => { const o = this.out(from.clone().setY(1.4)), v = this.out(to.clone().setY(1.4)).sub(o), l = v.length(), hit = l > 0.1 && this.world.raycast(o, v.divideScalar(l), l + 1); return sum + (hit ? l + 1 - hit.dist : 0); }, 0);
      if (!best || short < best.short - 0.01) best = { k: way, turn, short }; if (!short) return best;
    }
    return best;
  }
  kill() { this.dead = true; this.holding = null; this.attack = null; this.wasKneeling = this.down; this.go('dead'); this.emit('death'); }
  tickDead(dt) { this.speed = 0; this.deadFor += dt; if (this.deadFor > 9) this.gone = true; if (!this.thud && this.pose.fall > 0.84) { this.thud = true; this.emit('step', { heavy: true }); } }

  // Coming at its face, you see the mouth come open well before you're there: that's your warning.
  watch(player, p, q) {
    const open = this.state !== 'eat' && this.state !== 'fall' && this.state !== 'stunned' && this.sees(player); if (open && !this.gaping) this.emit('gape'); this.gaping = open; if (!open || this.state === 'attack') return;
    q.jaw = WATCH.wide + 0.05 * Math.sin(this.sway * 7); q.headPitch -= 0.2; q.pitch += 0.1; q.pelvisZ -= 0.25; // chin up, leaning at you
  }
  // For a kind with something of its own to do with his body.
  stance() {}
  // --- body ---------------------------------------------------------------------------------------
  animate(player, dt) {
    const p = this.pose, q = restPose(this.build), k = (r) => 1 - Math.pow(1 - r, dt * 60 * GIANT.pace);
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
    if (this.state === 'turn') { const s = Math.sin(this.t / this.turnFor * Math.PI); q.footL.y = Math.max(0, Math.sin(this.t / this.turnFor * 2 * Math.PI)) * 0.8; q.footR.y = Math.max(0, -Math.sin(this.t / this.turnFor * 2 * Math.PI)) * 0.8; q.pelvisY -= 0.2 * s; }
    this.loose = null; if (this.build.out && !this.dead && !this.down && !this.downAs && ['idle', 'turn', 'eat'].includes(this.state)) this.slouch(q, go, ph);
    if (this.aggro && player && !this.dead) { // looks at you
      const v = rotY(this.in(player.pos).sub(this.local.eyes), -p.twist), at = toFace(v);
      q.headYaw = at.yaw; q.headPitch = -at.up - p.pitch * 0.55; q.headRoll = at.roll - p.roll * 0.5 + q.headRoll * 0.4;
      if (this.in(player.pos).length() < 22 && !this.king) { q.handL.add(V(0.2, 1.1, -1.4)); q.handR.add(V(-0.2, 1.1, -1.4)); if (this.loose) this.loose.ready = 1; }
    }
    if (this.downAs) { this.lieDown(p, q, player, k, dt); return; }
    p.flat = false; for (const n of ['turn', 'toesL', 'toesR', 'gripL', 'gripR', 'flatL', 'flatR']) p[n] = 0;
    const down = this.dead ? this.wasKneeling : this.down;
    if (down) { q.pelvisY = 4.7; q.footL.set(-1.35, 0, 3.1); q.footR.set(1.35, 0, 3.1); q.pitch = 0.2; q.handL.y -= 3.2; q.handR.y -= 3.2; rate = 0.1; }
    if (this.state === 'attack') this.animateAttack(q, handRate, (r) => { rate = r; });
    this.stance(q, handRate);
    if (this.state === 'eat' && this.holding) {
      const s = this.holding.side, m = clamp01((EAT.raise - (this.eatAt - this.t)) / 0.4); // m: lifts you over its face, head back and mouth wide, to drop you in
      const mouth = this.local.mouth, x = s === 'L' ? -1 : 1;
      q['hand' + s] = V(x * lerp(0.9, 1.25, m), lerp(12.6, 15, m), lerp(-3.4, -3.3, m)); q.headPitch = lerp(0.15, -1, m); q.headYaw = 0; q.jaw = Math.max(0.25, m); handRate[s] = m ? 0.12 : this.t < EAT.close ? 0.004 : lerp(0.02, 0.06, clamp01((this.t - EAT.close) / 0.5)); q.curl = 1.1;
      const chop = this.holding.player.grabbed && this.holding.player.grabbed.chop; if (chop) { q['hand' + s].copy(this.pose['hand' + s]); handRate[s] = 0.002; q.curl = 0; q.headPitch = 0.1; q.jaw = 0.3; } // she's out and standing on its palm
    }
    if (this.state === 'eat' && !this.holding && this.ate && this.t >= this.eatAt) { // you're in: it stays like that while the mouth shuts, then lowers its arm and head slowly
      const s = this.ate, e = this.t - this.eatAt, x = s === 'L' ? -1 : 1, m = 1 - clamp01((e - 0.2) / 0.8); if (e < 0.2) q['hand' + s] = V(x * 1.25, 15, -3.3); handRate[s] = e < 0.2 ? 0.14 : 0.05; q.headPitch = -m; q.headYaw = 0; q.jaw = 0; q.curl = 0.5; q.pitch *= 1 - m;
    }
    this.flinch(q, handRate); if (!this.dead) { const r = { body: rate, foot: footRate, hand: handRate }; injuryPose(this, q, r); if (this.state === 'stunned') this.daze(q, r); rate = r.body; footRate = r.foot; }
    if (this.dead) {
      q.fall = clamp01((this.t - 0.25) / 1.6) ** 2; q.handL.set(-2.6, 7.5, 0.6); q.handR.set(2.6, 7.5, 0.6); q.headPitch = 0.4; q.jaw = 0.5; q.headYaw = 0;
      if (this.wasKneeling) { q.pelvisY = lerp(4.7, 7, q.fall); for (const n of ['footL', 'footR']) { q[n].z = lerp(3.1, 0.3, q.fall); } } // the folded legs straighten out as it goes over
      p.fall = q.fall; footRate = 0.05;
    } else p.fall = 0;
    if (player && player.stun && player.stun.down && !this.dead && !(this.state === 'attack' && this.attack.kind === 'stomp' && this.t < 0.9)) { // with you flat on the ground it keeps its feet off you, and steps round
      const at = this.in(player.pos); if (Math.hypot(at.x, at.z) < 6) for (const [n, x] of [['footL', -1], ['footR', 1]]) { const f = q[n], out = V(f.x - at.x, 0, f.z - 0.5 - at.z), l = out.length(); if (l >= 2.7) continue; if (l > 0.3) out.divideScalar(l); else out.set(x, 0, 0); f.x = at.x + out.x * 2.7; f.z = at.z + 0.5 + out.z * 2.7; f.y = Math.max(f.y, Math.min(1.4, Math.hypot(f.x - p[n].x, f.z - p[n].z) * 0.7)); footRate = 0.2; } }
    if (this.cover) { const s = this.cover.side, x = s === 'L' ? -1 : 1, n = this.local.neckSpot, w = this.local.neck; handRate[s] = 0.2; q.roll -= x * 0.05;
      if (this.cover.front) { const at = player ? this.in(player.pos) : V(0, 0, -9), over = clamp((at.x - w.x) / Math.max(1, w.z - at.z), -1, 1); q['hand' + s] = V(w.x + x * (1 - 0.4 * Math.abs(over)) + over * 1.35, w.y - 0.95, w.z - 1.45 + Math.abs(over) * 0.35); q.curl = 0.4; } // forearm up its chest, the hand across the front of its throat, on the line between it and her
      else { q['hand' + s] = V(n.x + x * 0.8, n.y + 0.7, n.z + 0.75); this.zone = { side: s, up: 1 }; q.curl = 0.55; q.pitch += 0.12; q.headPitch += 0.12; } } // elbow up beside its head, palm on the back of its neck
    const held = this.coverSide; if (held && !this.dead) { const s = held === 'L' ? 'R' : 'L', to = q['hand' + s], n = this.in(this.throat), out = to.clone().sub(n), d = out.length(), far = GIANT.cover.away + (this.reaching === s ? 0.4 : 1.2); if (d < far) { out.x += (s === 'L' ? -1 : 1) * 1.5; out.z -= 0.6; to.copy(n).addScaledVector(dir(out), far); } } // the free hand never comes to his neck as well
    if (this.calling > 0 && !this.dead && ['idle', 'turn'].includes(this.state)) { const u = clamp01((GIANT.call.time - this.calling) / 0.4), low = u < 1 && this.calling > GIANT.call.time - 0.35; q.pitch = low ? 0.3 : -0.2; q.pelvisY -= low ? 0.7 : 0.1; q.headPitch = low ? 0.35 : -0.4; q.headYaw *= 0.4; for (const [n, x] of [['L', -1], ['R', 1]]) if (this.injured[n] <= 0 && this.cover?.side !== n) { q['hand' + n] = low ? V(x * 2.6, 6.4, -2) : V(x * 5.2, 8.6, 0.6); handRate[n] = low ? 0.2 : 0.3; } q.curl = 0.8; rate = 0.18; }
    if (this.perform && !this.dead) rate = this.perform(q, handRate) || rate;
    this.watch(player, p, q); if (this.cover && this.cover.front && this.state !== 'attack') { q.jaw = Math.min(q.jaw, 0.2); q.headPitch = Math.min(q.headPitch, -0.1); } /* it only bares its teeth over the hand: a wide open jaw would come down on it */ const eyesOn = this.aggro && player && !this.dead && !this.holding && this.state !== 'eat', was = [p.headYaw, p.headPitch, p.headRoll], jaw = p.jaw;
    if (this.chipped && !this.dead) this.lockNeck(q, dt);
    for (const n of ['pelvisY', 'pelvisX', 'pelvisZ', 'pitch', 'roll', 'twist', 'headPitch', 'headYaw', 'headRoll', 'jaw', 'curl']) p[n] = lerp(p[n], q[n], k(this.loose && /^head/.test(n) && this.state !== 'eat' ? 0.035 : n === 'jaw' && this.build.out ? Math.max(rate, 0.25) : rate));
    // A heavy head: it gets going, keeps up if you're slow enough, and swings past a little when you stop. Only its own blows and its meal move it any faster, and those never turn it faster.
    const free = this.state !== 'attack' && this.state !== 'eat' && !this.holding && !this.dead, spin = this.headSpin ||= [0, 0, 0];
    HEADS.forEach((n, i) => { if (this.chipped || !(eyesOn && (free || !i))) { spin[i] = 0; if (free) p[n] = clamp(p[n], was[i] - HEAD[RATES[i]] * dt, was[i] + HEAD[RATES[i]] * dt); return; }
      const most = HEAD[RATES[i]], want = clamp((q[n] - was[i]) * 7, -most, most); spin[i] += clamp(want - spin[i], -HEAD.start * dt, HEAD.start * dt); p[n] = was[i] + spin[i] * dt; });
    if (this.gaping && this.state !== 'attack') p.jaw = lerp(jaw, q.jaw, k(0.24)); else if (this.state !== 'attack' && jaw > q.jaw) p.jaw = lerp(jaw, q.jaw, k(0.13));
    near(p.footL, q.footL, k(footRate)); near(p.footR, q.footR, k(footRate));
    this.moveArms(p, q, handRate, dt); this.local = solvePose(p);
    if (this.state === 'fall' && !this.dead && !this.kneed && this.local['knee' + this.kneeSide]?.y < 1.25) { this.kneed = true; this.emit('drop', { points: [this.out(this.local['knee' + this.kneeSide]).setY(this.pos.y)], k: 1, fall: true, knee: true }); } // the knee under him hits the ground
  }
  // Both heels cut (art/falls.js): the whole body follows a set way down, holds there on its hands, and follows one back up.
  lieDown(p, q, player, k, dt) {
    const d = this.goneDown, snow = this.downAs === 'snow', up = this.state === 'rise' || snow, frames = up ? d.rise : d.fall, was = this.at || 0, t = this.at = this.dead ? was : snow ? was + dt : up || this.state === 'fall' ? this.t : 99, f = between(frames, d.from, t), biting = this.state === 'attack' && !snow, ache = this.dead ? 0 : clamp01((t - 1.2) / 0.5) * (up ? 0 : 1);
    if (!this.dead) for (; d.landed < frames.length && frames[d.landed].t <= t; d.landed++) { const { hit, dig } = frames[d.landed]; if (dig) this.emit('burrow', { point: this.out(this.local[['', 'wristR', 'wristL', 'headTop'][dig]]).setY(this.pos.y), dig }); if (hit) d.thud = { hit, k: frames[d.landed].k }; }
    if (snow && !this.dead && this.state !== 'rise' && t > RISE.time) this.downAs = this.goneDown = null;
    const handRate = { L: 0.3, R: 0.3 }, breath = Math.sin(this.sway * 2.1) * ache, shiver = (Math.sin(this.sway * 17) + Math.sin(this.sway * 23.7)) * 0.006 * ache; // it breathes hard, and its arms shake
    f.pitch += breath * 0.035 + shiver; f.headPitch += breath * 0.05; f.jaw = Math.max(f.jaw, 0.12 * ache * (1 + breath));
    let yaw = 0; if (this.aggro && player && !this.dead) { const v = this.in(player.pos).sub(this.local.chest); yaw = clamp(Math.atan2(Math.sin(Math.atan2(-v.x, -v.z) - f.twist), Math.cos(Math.atan2(-v.x, -v.z) - f.twist)), -0.9, 0.9) * (0.3 + 0.7 * ache); }
    let quick = 1; if (biting) { const h = { L: 0, R: 0 }; this.animateAttack(q, h, () => {}); f.jaw = q.jaw; f.headPitch += clamp(q.headPitch, -0.5, 0.45) + (this.t < this.jaws ? -0.25 : 0.2); f.pitch += clamp(q.pitch - 0.1, -0.2, 0.16); yaw = clamp(q.headYaw - f.twist, -0.9, 0.9); quick = 0.4; }
    if (this.chipped && this.downAs !== 'back') { yaw = 0; f.headRoll = -Math.cos(this.chipped.a) * 0.13; }
    let look = 0; if (this.downAs === 'back') { // it can only roll its head from side to side, and follows you with it, if its neck still turns
      yaw = 0; f.pitch -= breath * 0.025; f.headRoll = 0; if (this.aggro && player && !this.dead && !this.chipped && t > 1) { const v = rotY(this.in(player.pos).sub(this.local.neck), -f.twist); look = clamp(Math.atan2(-v.x, Math.max(v.y, 0.4)), -1.35, 1.35); } f.headPitch += 0.18 * Math.abs(look); // chin in as it turns, so its helmet clears the snow
    }
    if (this.downAs === 'back' && !this.dead) for (const s of ['L', 'R']) if (this.severed[s]) f['hand' + s].y += 2.6 * smooth(clamp01(1 - this.injured[s] / GIANT.buds)); // it holds the arm up as the hand grows back
    { const now = this.pose.headTurn || 0, most = this.dead ? 0 : HEAD.turn * (biting ? 2 : 1) * dt; this.pose.headTurn = Math.abs(look - now) < 1e-3 ? look : now + clamp((look - now) * k(biting ? 0.2 : 0.075), -most, most); }
    // A stump can't hold it up: it holds that arm against its chest and leans on the other.
    this.lost ||= { L: 0, R: 0 }; for (const [s, x] of [['L', -1], ['R', 1]]) { this.lost[s] = this.dead ? this.lost[s] : lerp(this.lost[s], +(this.injured[s] > 0 && this.downAs === 'sit' && !up), k(0.1)); const w = smooth(this.lost[s]); if (w > 0.01) { const at = V(f.pelvisX, 0, f.pelvisZ).add(rotY(V(x * 1.7, 4.9 + 0.12 * breath, -2.2), f.twist)); f['hand' + s].lerp(at, w); f['flat' + s] *= 1 - w; f['grip' + s] = lerp(f['grip' + s], 0.85, w); f.roll += x * 0.07 * w; } }
    this.easy = this.easy === undefined || t < 0.05 && !biting ? { pitch: 0, headPitch: 0, jaw: 0 } : this.easy;
    const base = between(frames, d.from, t); for (const n of ['pitch', 'headPitch', 'jaw']) { this.easy[n] = lerp(this.easy[n], f[n] - base[n], k(quick < 1 ? 0.4 : 0.15)); f[n] = base[n] + this.easy[n]; }
    for (const n in f) if (f[n].isVector3) p[n].copy(f[n]); else p[n] = f[n];
    p.headYaw += clamp(lerp(p.headYaw, yaw, k(0.12)) - p.headYaw, -HEAD.turn * dt, HEAD.turn * dt); p.flat = true; p.fall = this.dead ? clamp01((this.t - 0.25) / 1.6) ** 2 : 0;
    q.handL.copy(f.handL); q.handR.copy(f.handR); q.curl = p.curl; const L = p.handL.clone(), R = p.handR.clone(); this.moveArms(p, q, handRate, dt); if (p.gripL) p.handL.copy(L); if (p.gripR) p.handR.copy(R); this.local = solvePose(p);
    if (d.thud) { const { hit, k: hard } = d.thud; d.thud = null; this.emit('drop', { points: hit.map((n) => this.out(this.local[n]).setY(this.pos.y)), k: hard, fall: this.state === 'fall' && hard >= 1 }); } // `fall`: his whole weight comes down, for the thud
  }
  // How a wide, heavy body stands and walks: weight on its right leg, the left one forward and out, knees bent, a hunch, one shoulder lower. It keeps very still: a slow breath, and a head that turns slowly to follow you.
  slouch(q, go, ph) {
    const w = this.state === 'eat' ? 0.5 : 1 - go, t = this.sway, breath = Math.sin(t * 0.9), drift = Math.sin(t * 0.25), step = Math.sin(ph) * go;
    q.pelvisX += w * (0.14 + 0.05 * drift); q.pelvisY -= w * (0.24 - 0.05 * breath) + 0.16 * go; q.pelvisZ = w * 0.3;
    q.pitch += w * (0.08 - 0.03 * breath) + 0.05 * go; q.roll += w * (0.03 + 0.01 * drift) + 0.04 * step; q.twist += w * (0.15 + 0.015 * Math.sin(t * 0.3)) + 0.1 * step;
    q.headPitch += (0.05 + 0.02 * breath) * w; q.headRoll -= w * 0.07; q.headYaw += w * 0.05 * Math.sin(t * 0.2);
    q.footR.x += w * -0.1; q.footR.z += w * 0.35; q.footL.x -= w * 0.3; q.footL.z -= w * 0.3; q.curl = -0.4;
    const idle = (k) => 0.05 * Math.sin(t * 0.5 + k) * w; this.loose = { L: 1.9 * step + 0.2 * w + idle(0), R: -1.9 * step - 0.65 * w + idle(1.9), ready: 0 };
  }
  // Where the hand of an arm that isn't busy goes, in the space of the torso. Loose, it hangs straight down from its shoulder, whichever way the body leans,
  // and swings like a weight when it walks. A hand that reaches or holds goes exactly where it's wanted.
  hang(s, k, to, body) {
    const a = this.attack; if (!this.build.out || this.reaching === s || this.cover?.side === s || this.calling > 0 || this.hands?.[s] || (this.state === 'attack' && a && a.side === s && a.kind !== 'kick' && a.kind !== 'stomp') || (this.holding && this.holding.side === s)) return to;
    if (this.loose && this.injured[s] <= 0) {
      const z = this.loose[s] - 0.15 - 1.3 * this.loose.ready, long = (this.build.long || 5.5) - 0.1 * Math.max(0, -z) - 0.3 * this.loose.ready, at = body.out(V(k * this.build.BODY.shoulder, this.build.BODY.spine - this.build.BODY.shoulderDrop, 0)).add(V(k * 0.25, -Math.sqrt(long * long - z * z), z));
      at.copy(body.in(at)); at.x *= k; return at;
    }
    const low = clamp01((2.2 - to.y) / 2); to.x += this.build.out * low; to.y += this.build.up * low; return to;
  }
  // Both arms move toward where the hands are wanted, round whatever is in the way.
  moveArms(p, q, handRate, dt) {
    const { ARM } = this.build, bare = solvePose({ ...p, fall: 0, arms: null }), body = trunk(p), round = (a, b, r, hand) => (k) => [flip(body.in(bare[a]), k), flip(body.in(bare[b]), k), r, hand], flip = (v, k) => V(v.x * k, v.y, v.z);
    const fixed = [...(this.crown ? this.crown(p, bare).map(([a, b, r, hand]) => (k) => [flip(body.in(a), k), flip(body.in(b), k), r, hand]) : [round('chest', 'neck', 0.5), round('neck', 'headTop', 1.12)]), ...(this.dead ? [] : ['L', 'R'].flatMap((s) => [round('hip' + s, 'knee' + s, 0.62, true), round('knee' + s, 'ankle' + s, 0.45, true)]))], arms = p.arms;
    for (const [s, k] of [['L', -1], ['R', 1]]) {
      const o = s === 'L' ? 'R' : 'L', a = place(ARM, arms[o].c, p.curl), far = (n) => V(-a[n].x, a[n].y, a[n].z), rods = fixed.map((f) => f(k)); if (!(this.cover?.side === s && this.state === 'attack')) rods.push([far('elbow'), far('wrist'), 0.36], [far('wrist'), far('fingers'), 0.36, true]); // the free arm goes round the one at his neck, which stays where it is
      move(ARM, arms[s], this.hang(s, k, flip(body.in(q['hand' + s]), k), body), eager(handRate[s], GIANT.pace), dt, rods, p.curl, lerp(2.2, 9, clamp01((handRate[s] - 0.06) / 0.3)), this.zone && this.zone.side === s ? this.zone.up : 0, !!this.cover && this.cover.side !== s && this.state === 'attack' && this.attack.kind === 'rope');
      p['hand' + s].copy(body.out(flip(place(ARM, arms[s].c, p.curl).wrist, k)));
    }
    this.zone = null;
  }
  animateAttack(q, handRate, setRate) {
    const a = this.attack, t = this.swingTime, s = a.side, x = s === 'L' ? -1 : 1, aim = a.aim;
    if (a.kind === 'throw') return poseThrow(this, q, handRate, setRate);
    q.headYaw = clamp(Math.atan2(-aim.x, -aim.z), -1, 1);
    if (a.kind === 'bite') {
      const w = this.t, back = w < this.jaws, snap = !back && w < this.jaws + 0.3, high = (this.build.high || 13.6) - (this.down ? 3.9 : 0); q.jaw = w < this.jaws + 0.1 ? 1 : 0;
      setRate(back ? 0.2 : snap ? 0.42 : 0.12);
      q.pitch = back ? -0.2 : snap ? clamp(0.3 + (high - aim.y) * 0.17, 0, 0.95) : 0.1; q.pelvisZ = back ? 0.5 : snap ? clamp(aim.z + 1.9 + (high - aim.y) * 0.3, -1.9, 0.2) : 0; q.twist = back ? 0 : clamp(-aim.x * 0.22, -0.55, 0.55);
      if (a.low) { // for you at the front of its neck: chin up and jaw wide first, arms drawn back, then chin to chest with its whole back behind it, and a shake of the head
        const out = clamp01((w - this.jaws - 0.3) / 0.45), e = 1 - out * out * (3 - 2 * out), tilt = clamp(-aim.x * 0.12, -0.35, 0.35), after = w - this.jaws - 0.14; setRate(back ? 0.24 : snap ? 0.5 : 0.14);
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
      if (t < 0.9 || a.killed) { const lift = t < 0.45; q[f].set(clamp(tx, x < 0 ? -4 : -0.6, x < 0 ? 0.6 : 4), lift ? 5.4 : a.killed ? -0.35 : 0, tz); q.pelvisZ = -0.7; q.pelvisY -= lift ? 0.1 : a.killed ? 1.1 : 0.5; q.roll = x * (lift ? 0.2 : 0.12); if (lift) { q['toes' + s] = 0.25; q.handL.x -= 1; q.handR.x += 1; } else if (a.killed) q[f].x += 0.1 * Math.sin(this.t * 7) * Math.max(0, 1 - (this.t - 0.8) / 1.4); /* it leans its weight in */ }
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
    if (a.kind === 'rope') { // he reaches straight for your rope, shuts his hand on it, and hauls you to his mouth
      const R = GIANT.rope, soft = (v) => { const c = clamp01(v); return c * c * (3 - 2 * c); }, o = s === 'L' ? 'R' : 'L', n = this.local.neckSpot; this.zone = { side: s, up: aim.z > 0.2 ? 1 : 0 };
      if (!a.hit) {
        const u = soft(this.t / R.close); setRate(0.2); q.headYaw = clamp(Math.atan2(-aim.x, -aim.z), -0.9, 0.9); q.headPitch = clamp((13 - aim.y) * 0.1, -0.35, 0.5); q.twist = this.cover ? 0.15 : clamp(-aim.x * 0.1, -0.4, 0.4) * u; q.roll += x * 0.08 * u; q.curl = -0.25; // with a hand at his neck his chest stays the way he stands, or that wrist would twist
        const to = aim.clone(); if (to.z > 0) to.z = Math.max(to.z, n.z + 0.3); q['hand' + s] = to; handRate[s] = lerp(0.07, 0.42, u); // the arm gets going, whips out and is there
        if (this.injured[o] <= 0) { q['hand' + o] = V(-x * 3.4, 7.4, -1.6); handRate[o] = 0.08; }
      } else {
        const w = this.t - a.at, u = soft(w / R.haul), heave = Math.abs(Math.sin(w / R.haul * Math.PI * 2)) * (1 - u); setRate(0.2); q.jaw = clamp01(w / 0.7); q.headPitch = -0.15 + (w > R.haul ? 0.5 : 0); q.headYaw = clamp(-aim.x * 0.1, -0.5, 0.5) * (1 - u); q.pitch = -0.12 + (w > R.haul ? 0.4 : 0) - 0.12 * heave; q.twist = x * 0.3 * heave; q.curl = 1;
        const m = this.local.mouth, front = V(m.x + x * 1.7, m.y - 1.6, m.z - 1.4); q['hand' + s] = a.from.clone().lerp(front, clamp01(u * 1.5)); q['hand' + s].z -= Math.sin(Math.PI * clamp01(u * 1.5)) * 1.6; q['hand' + s].x += x * Math.sin(Math.PI * clamp01(u * 1.5)) * 1.8; handRate[s] = 0.3; if (this.injured[o] <= 0) { q['hand' + o] = V(-x * 3.6, 9, -2.4); handRate[o] = 0.14; }
      }
      return;
    }
    if (a.kind === 'back') { // head round to look, then one long reach: back over the shoulder when you're up by its neck, or down and round behind it when you're lower
      const u = this.backAt, soft = (v) => { const c = clamp01(v); return c * c * (3 - 2 * c); }, on = soft((u - 0.04) / 0.5) * (1 - soft((u - GIANT.backGrab[1] - 0.02) / 0.23)), behind = aim.z > -0.4, low = clamp01((8.5 - aim.y) / 5), o = s === 'L' ? 'R' : 'L'; setRate(0.16);
      q.headYaw = behind ? -x * lerp(0.5, a.over ? 0.8 : 1.15, soft(u / 0.2)) : clamp(Math.atan2(-aim.x, -aim.z), -1.1, 1.1); q.headRoll = behind ? x * (a.over ? -0.2 : 0.16) * on : 0; q.headPitch = clamp((aim.y - 13) * -0.06, -0.2, 0.4);
      q.pelvisY -= (low * 3 + 0.35) * on; q.pelvisX = x * 0.3 * on; q.pitch = lerp(q.pitch, a.over ? 0.16 : low * 0.25 - 0.04, on); q.twist = lerp(q.twist, behind ? -x * (a.over ? 0.35 : 0.8) : clamp(-Math.atan2(aim.x, Math.abs(aim.z) + 1) * 0.3, -0.5, 0.5), on); q.roll += x * (a.over ? -0.05 : 0.1) * on;
      if (behind && !a.over) { q['hand' + o].lerp(V(-x * 2.8, 9, -2.6), on); q['foot' + s].z += 0.9 * on; } // the other arm comes forward as it twists
      if (u < GIANT.backGrab[1] + 0.02) { const spot = aim.clone(), back = this.local.neckSpot; if (behind) { spot.z = a.over ? clamp(spot.z, back.z + 0.4, back.z + 1.7) : Math.max(spot.z, 1.5); if (a.over) spot.x = clamp(spot.x * x, -0.7, 1.6) * x; spot.y = a.over ? Math.max(spot.y + 0.2, back.y - 1.2) : Math.min(spot.y, back.y - 3); } q['hand' + s] = spot; handRate[s] = lerp(0.045, 0.3, soft((u - 0.02) / 0.6)); this.zone = { side: s, up: behind ? (a.over ? 1 : -1) : 0 }; q.curl = lerp(-0.2, 0.9, soft((u - 0.58) / 0.14)); } else handRate[s] = 0.06;
      return;
    }
    if (a.strike) { // his arm goes straight out to the side and back, his chest with it, then he steps in and sweeps it round, stretched all the way, through where she is and on past his other shoulder
      const S = GIANT.strike, w = this.t, go = a.strike - S.swing, o = s === 'L' ? 'R' : 'L', soft = (v) => { const c = clamp01(v); return c * c * (3 - 2 * c); }, sh = this.local['shoulder' + s], lead = w + S.ahead; // the arm is a little behind what it's told
      if (a.spent) { const v = this.t - a.at, f = 1 - soft((v - 0.4) / 0.35); q.curl = -0.2 * f; q.twist = x * 0.55 * f; q.headYaw = -x * 0.4 * f; q.pelvisZ = -0.8 * f; if (v < 0.4) { q['hand' + s] = sh.clone().add(V(-x * 4.4, -0.8, -3.6)); handRate[s] = 0.3; } else handRate[s] = 0.1; return; }
      const to = aim.clone().sub(sh), long = Math.min(this.king ? 7 : 5.5, Math.hypot(to.x, to.z, to.y)), at = Math.atan2(to.x * x, -to.z), tall = clamp(to.y / Math.max(1, to.length()), -0.75, 0.75), high = clamp((aim.y - 11) * 0.06, -0.25, 0.2); // at: how far round to his own side she is
      const back = soft(w / 0.34), u = (lead - go) / S.swing, home = soft((w - a.strike - 0.2) / 0.4), out = 1 - home, far = S.from, past = at - S.past, turn = u <= 0 ? far : u < 1 ? lerp(far, at, u * u * (1.6 - 0.6 * u)) : Math.max(past, at - (far - at) * 1.4 * (u - 1)); // it's fastest as it gets to her
      const swung = clamp01((far - turn) / Math.max(0.5, far - past)), up = u <= 0 ? lerp(0.1, 0.16, back) : lerp(0.16, tall, clamp01(u)); setRate(u < 0 ? 0.13 : 0.32); q.curl = -0.35;
      q.twist = -x * lerp(0.62 * back, -0.62, swung) * out; q.pitch = lerp(-0.1 * back, 0.3 - high, swung) * out + 0.06; q.pelvisZ = lerp(0.6 * back, -1.5, soft(u)) * out; q.pelvisY -= (0.25 * back + 0.35 * soft(u)) * out; q.roll += x * lerp(0.1 * back, -0.08, swung) * out; q.headPitch = -q.pitch * 0.5;
      if (!this.down) { q['foot' + s].z += 1.5 * back * out - 2.9 * soft(u * 1.2) * out; q['foot' + s].y += 1 * Math.sin(Math.PI * clamp01(u * 1.2)) * (u < 1 ? 1 : 0); q['foot' + o].z += 0.9 * soft(u) * out; } else { q.pelvisZ *= 0.4; q.pelvisY = Math.max(q.pelvisY, 4.5); } // on one knee it's all in his chest
      if (this.injured[o] <= 0) { q['hand' + o] = V(-x * lerp(2.6, 4.2, swung), lerp(8.6, 8, swung), lerp(-3.4, 1.6, swung)); handRate[o] = 0.16; }
      if (home < 1) { const r = Math.cos(up) * long; q['hand' + s] = sh.clone().add(V(x * Math.sin(turn) * r, Math.sin(up) * long, -Math.cos(turn) * r)); handRate[s] = u <= 0 ? lerp(0.05, 0.2, soft(w / 0.14)) : home ? 0.2 : 0.8; if (home) { q['hand' + s].lerp(V(x * 2.9, 6.6, -1.4), home); handRate[s] = lerp(0.2, 0.09, soft(home * 3)); } } else { q['hand' + s] = V(x * 2.9, 6.6, -1.4); handRate[s] = 0.09; } return;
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
    if (a.spent) { // she was too fast to hold: he flings her off with an open hand, out to the side she goes, and his chest goes with it
      const w = this.t - a.at, u = clamp01((w - 0.4) / 0.35), e = 1 - u * u * (3 - 2 * u); q.curl = -0.2 * e; q.twist = -x * 0.5 * e; q.pitch = lerp(q.pitch, 0.02, e); q.headYaw = -x * 0.6 * e; if (w < 0.4) { q['hand' + s] = shoulder.clone().add(V(x * 3.4, -0.6, -2.4)); handRate[s] = 0.34; } else handRate[s] = 0.1; return;
    }
    if (t < 0.23) { q['hand' + s] = back; handRate[s] = 0.2; } else if (t < 0.7) { q['hand' + s] = through.addScaledVector(dir(to), -0.7); handRate[s] = 0.3; } else handRate[s] = 0.1;
  }
}

// Whether a giant could walk straight from a to within reach of b.
export function walksTo(world, a, b) { const by = b.clone().sub(a).setY(0), far = by.length(); return clear(world, a, a.clone().addScaledVector(by, Math.max(0, far - GIANT.nearEnough) / (far || 1)), 2); }
// How far a moving point's path passes from a body point.
export const sweepDistance = (from, to, point) => closestOnSegment(point, from, to).distanceTo(point);
export { SLASH, UP, angle };
