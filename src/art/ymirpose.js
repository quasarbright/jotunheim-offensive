// How Ymir stands, walks, guards his neck, roars, grabs, kneels and falls. Only numbers here, no drawing,
// so the rules can use the same joints. Local space is the giants': forward -Z, right +X, feet on y = 0.
import { V, clamp01, lerp, dir } from '../math.js';
import { reach } from '../giant.js';
import { rig, arm, place, move, eager } from '../arms.js';

export const SIDES = [['L', -1], ['R', 1]];
export const PLATES = ['armL', 'armR', 'legL', 'legR']; // the armor that comes off, besides the two pieces of the strip along his helmet (ymirhelm.js). The chest plate never does.
// Twice a normal giant: 29.4 m to the top of the head, and the horns go higher.
export const YMIR = { pelvis: 13.6, hip: 1.97, thigh: 6.25, shin: 6.42, ankle: 1.2, waist: 3.1, spine: 9.9, shoulder: 6.47, shoulderDrop: 0.1, upperArm: 7.0, foreArm: 7.5, hand: 2.3, neck: 1.5, head: 4.4 };

// His arms go by the same limits as every giant's. The solver works at a normal giant's size, so everything is halved on the way in.
const HALF = 0.5, B0 = YMIR;
export const YARM = rig({ shoulder: V(B0.shoulder, B0.spine - B0.shoulderDrop, 0).multiplyScalar(HALF), upper: B0.upperArm * HALF, fore: B0.foreArm * HALF, hand: B0.hand * HALF, fat: 0.85, solid: [[V(0, 3.8, -0.15), V(2.55, 1.9, 1.5)], [V(0, 0.9, 0), V(1.35, 2.2, 1.15)]] });
const REST = [-1.36, 0.1, 0, 0.42];

const turnX = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return V(v.x, v.y * c - v.z * s, v.y * s + v.z * c); };
const turnY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return V(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); };
const turnZ = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return V(v.x * c - v.y * s, v.x * s + v.y * c, v.z); };

export const standing = () => ({
  pelvisX: 0, pelvisY: YMIR.pelvis, pelvisZ: 0, pitch: 0, roll: 0, twist: 0, headPitch: 0, headYaw: 0, headRoll: 0, jaw: 0, fall: 0,
  handL: V(-8.1, 10.1, -1.75), handR: V(8.1, 10.1, -1.75), footL: V(-2.7, 0, 0.4), footR: V(2.7, 0, 0.4), tiptoeL: 0, tiptoeR: 0,
  curlL: 0.3, curlR: 0.3, coverL: 0, coverR: 0, arms: { L: arm(REST), R: arm(REST) }, // cover: how far that hand is laid over the back of the neck, 0 to 1
});

export function solveYmir(p) {
  const j = {}, B = YMIR; j.pelvis = V(p.pelvisX, p.pelvisY, p.pelvisZ);
  const turn = (v) => turnY(turnZ(turnX(v, -p.pitch), p.roll), p.twist), torso = (v) => turn(v).add(j.pelvis);
  j.waist = turnY(turnX(V(0, B.waist, 0), -p.pitch * 0.5), p.twist * 0.4).add(j.pelvis); j.chest = torso(V(0, B.spine, -0.2));
  const head = (v) => turnY(turnZ(turnX(v, -p.pitch * 0.45 - p.headPitch), p.roll * 0.5 + p.headRoll), p.twist + p.headYaw).add(j.neck);
  j.neck = torso(V(0, B.spine + B.neck, -0.7)); j.headTop = head(V(0, B.head, -0.9)); j.eyes = head(V(0, 2.5, -3.0)); j.face = head(V(0, 2.2, -3.6)); j.mouth = head(V(0, 0.75, -3.0));
  j.neckSpot = torso(V(0, B.spine + 1.3, 1.6));
  for (const [s, k] of SIDES) {
    const a = place(YARM, p.arms[s].c, p['curl' + s] * 0.7), side = (v) => V(v.x * k, v.y, v.z), far = (v) => torso(side(v).divideScalar(HALF));
    for (const n of ['shoulder', 'elbow', 'wrist', 'fingers']) j[n + s] = far(a[n]);
    const arm = { mid: j['elbow' + s], end: j['wrist' + s] }; j['hinge' + s] = turn(side(a.upper).cross(side(a.bend))); j['palm' + s] = turn(side(a.palm));
    const hip = j['hip' + s] = turnY(V(k * B.hip, 0, 0), p.twist * 0.3).add(j.pelvis), foot = p['foot' + s], leg = reach(hip, V(foot.x, foot.y + B.ankle, foot.z), B.thigh, B.shin, V(k * 0.14, 0, -1)), tip = p['tiptoe' + s];
    j['knee' + s] = leg.mid; j['ankle' + s] = leg.end; j['calf' + s] = leg.mid.clone().lerp(leg.end, 0.72).add(V(0, 0, 1));
    const f = (z) => leg.end.clone().add(turnX(V(0, -0.5, z), -tip)); j['heel' + s] = f(1.4); j['toe' + s] = f(-2.8);
    // The middle of each glowing crack: outside of the forearm, outside of the calf, 
    const out = j['hinge' + s].clone().multiplyScalar(k); j['crackArm' + s] = arm.mid.clone().lerp(arm.end, 0.5).addScaledVector(out, 1.9); j['crackLeg' + s] = leg.mid.clone().lerp(leg.end, 0.34).add(V(k * 1.9, 0, -0.3));
  }
  if (p.fall) for (const n in j) { if (/^(hinge|palm)/.test(n)) { j[n] = turnX(j[n], -p.fall * 1.52); continue; } const v = turnX(j[n], -p.fall * 1.52); j[n].set(v.x, Math.max(v.y + p.fall * 2.9, 0.9), v.z); }
  return j;
}

// What he is doing, as a pose to move toward. `y` is anything with these fields:
// hit: the plate that broke at the start of this. speed 0 to 1, phase, sway (seconds), guard 'L' | 'R' | null, limp { L, R }, act 'roar' | 'grab' | null, t (seconds into it), kneel 'L' | 'R' | null, dead, look (yaw), aim (where a grab goes)
export function ymirPose(y) {
  const q = standing(), go = y.speed || 0, ph = (y.phase || 0) * 6.283, breath = Math.sin(y.sway * 0.9), t = y.t || 0;
  const foot = (off) => { const u = ((y.phase || 0) + off) % 1, l = 3.9 * go; return u < 0.5 ? { z: lerp(-l, l, u * 2), y: 0, tip: 0 } : { z: lerp(l, -l, (u - 0.5) * 2), y: Math.sin((u - 0.5) * 6.283) * 2 * go, tip: Math.sin(Math.min(1, (u - 0.5) * 3) * Math.PI) * 0.5 * go }; };
  for (const [s, off] of [['L', 0.75], ['R', 0.25]]) { const f = foot(off); q['foot' + s].z += f.z; q['foot' + s].y = f.y; q['tiptoe' + s] = f.tip; }
  q.pelvisY -= 0.55 * go - 0.3 * go * Math.cos(ph * 2) - breath * 0.05; q.pelvisX = -0.45 * go * Math.sin(ph); q.pitch = 0.03 + 0.09 * go + breath * 0.012; q.twist = 0.13 * go * Math.sin(ph); q.roll = 0.03 * go * Math.sin(ph);
  q.handL.z += Math.sin(ph) * 2.6 * go; q.handR.z -= Math.sin(ph) * 2.6 * go; q.handL.y += breath * 0.12; q.handR.y += breath * 0.12; q.headYaw = y.look || 0; q.headPitch = 0.05 + breath * 0.02 - Math.abs(q.headYaw) * 0.25; // his chin lifts as he looks aside, so the beard clears his chest
 
  if (y.act === 'roar') { const k = clamp01(t / 0.5) * clamp01((2.4 - t) / 0.5), shake = Math.sin(t * 41) * 0.02 * k; q.pitch += 0.15 * k; q.headPitch -= 0.2 * k - shake; /* he roars out over his collar: with his head thrown back, the beard's root sank behind it */ q.jaw = 0.7 * k; q.pelvisY -= 0.5 * k; for (const [s, x] of SIDES) { q['hand' + s].add(V(x * 5.4, 7.5, 0.5).multiplyScalar(k)); q['curl' + s] = lerp(0.3, -0.05, k); } }
  if (y.act === 'grab') { // draws the arm back for a second, sweeps out, closes and lifts
    const s = y.hand, x = s === 'L' ? -1 : 1, aim = y.aim || V(x * 2, 12, -11);
    if (t < 1) { q['hand' + s] = V(x * 11.5, 19, 4); q.twist = -x * 0.38; q.pitch = -0.04; q['curl' + s] = -0.1; } else { const low = clamp01((17 - aim.y) / 14); q['hand' + s] = aim.clone(); q.twist = x * 0.36; q.pitch = 0.14 + 0.4 * low; q.pelvisY -= 2.2 * low; q['curl' + s] = t < 1.45 ? -0.15 : 1.25; if (t > 1.9) q['hand' + s].lerp(V(x * 2.6, 22, -9.5), clamp01((t - 1.9) / 1)); }
    q.headPitch += 0.12;
  }
  if (y.kneel) { const x = y.kneel === 'L' ? -1 : 1, good = x < 0 ? 'R' : 'L'; q.pelvisY = 7.9; q.pelvisX = -x * 0.4; q['foot' + y.kneel] = V(x * 2.4, 0.15, 5.4); q['tiptoe' + y.kneel] = 1.15; q['foot' + good] = V(-x * 3, 0, -4.4); q.pitch = 0.2; q.roll = x * 0.06; q.headPitch -= 0.05; q['hand' + good] = V(-x * 3.4, 10.4, -6.2); q['hand' + y.kneel] = V(x * 7.6, 4.2, -2.6); }
  for (const [s, x] of SIDES) if (y.limp && y.limp[s]) { q['hand' + s] = V(x * 7.4 + q.roll * 6, q.pelvisY - (y.kneel ? 5.2 : 4.4), 0.9 + Math.sin(ph - 1.1) * 1.3 * go); q['curl' + s] = 0.12; }
  if (y.hit) { const x = /L$/.test(y.hit) ? -1 : 1, k = clamp01(t / 0.12) * clamp01((1 - t) / 0.6) * 1.9; q.twist -= x * 0.34 * k; q.roll -= x * 0.12 * k; q.headRoll += x * 0.16 * k; q.jaw = Math.max(q.jaw, 0.35 * k); if (/^leg/.test(y.hit)) { q.pelvisY -= 1.5 * k; q.pitch += 0.16 * k; } else { q.pitch -= 0.06 * k; if (/^arm/.test(y.hit)) q['hand' + y.hit.slice(-1)].add(V(x * 2.5, 3, 2).multiplyScalar(k)); } } // a plate just broke off him
  if (y.guard) q['cover' + y.guard] = 1; if (y.guard) { const x = y.guard === 'L' ? -1 : 1; q['curl' + y.guard] = 0.5; q.roll += x * 0.03; q.headPitch += 0.08; }
  if (y.dead) { q.fall = clamp01((t - 0.3) / 2.4) ** 2.2; q.coverL = q.coverR = 0; q.handL = V(-7.2, 11.5, 1); q.handR = V(7.2, 11.5, 1); q.headPitch = 0.25; q.jaw = 0.35; if (y.kneel) q.pelvisY = lerp(7.9, YMIR.pelvis - 0.4, q.fall); }
  return q;
}

// Moves one pose a step toward another, each part at its own weight. He is huge, so nothing is quick.
export function ease(p, q, dt, quick = 1) {
  const k = (r) => 1 - Math.exp(-r * quick * dt);
  for (const n in q) { if (/^(arms|hand|cover)/.test(n)) continue; if (n === 'fall') p.fall = q.fall; else if (q[n].isVector3) p[n].lerp(q[n], k(/^foot/.test(n) ? 11 : 4.2)); else p[n] += (q[n] - p[n]) * k(/^curl|jaw/.test(n) ? 6 : 4.5); }
  return moveArms(p, q, dt, quick);
}
// From the space of his upper body, at the solver's size, to his own, and back.
const trunk = (p) => { const at = V(p.pelvisX, p.pelvisY, p.pelvisZ); return { out: (v) => turnY(turnZ(turnX(v.clone().divideScalar(HALF), -p.pitch), p.roll), p.twist).add(at), in: (v) => turnX(turnZ(turnY(v.clone().sub(at), -p.twist), -p.roll), p.pitch).multiplyScalar(HALF) }; };
// The middle line of each horn, from the neck joint, for a head that looks straight ahead.
const HORN = [V(1.6, 4.1, -0.6), V(3.4, 5.4, -0.4), V(4.6, 7.4, -0.3), V(5.2, 10.2, -0.5)];
const NAPE = V(1.5, 6.6, 1.75); // where the wrist goes to cover the back of the neck, in the solver's space
export function around(p) { // what an arm has to stay out of: [a, b, radius, the hand may touch it], for the right arm. The left one is mirrored.
  const j = solveYmir({ ...p, fall: 0 }), body = trunk(p), head = (v) => turnY(turnZ(turnX(v, -p.pitch * 0.45 - p.headPitch), p.roll * 0.5 + p.headRoll), p.twist + p.headYaw).add(j.neck), chin = head(V(0, 0.2, -3.4));
  const list = [[j.chest, j.neck, 0.95], [j.neck, j.headTop, 1.15], [chin, chin.clone().add(V(-Math.sin(p.twist + p.headYaw) * 1.4, -7.5, -Math.cos(p.twist + p.headYaw) * 1.4)), 0.6]];
  for (const x of [-1, 1]) for (let i = 1; i < HORN.length; i++) list.push([head(V(HORN[i - 1].x * x, HORN[i - 1].y, HORN[i - 1].z)), head(V(HORN[i].x * x, HORN[i].y, HORN[i].z)), [0.6, 0.45, 0.35][i - 1]]);
  if (!p.fall) for (const [s] of SIDES) list.push([j['hip' + s], j['knee' + s], 1, true], [j['knee' + s], j['ankle' + s], 0.85, true]);
  return list.map(([a, b, r, hand]) => [body.in(a), body.in(b), r, hand]);
}
const flip = (v, k) => V(v.x * k, v.y, v.z);
export function moveArms(p, q, dt, quick = 1) {
  const body = trunk(p), fixed = around(p), wide = p.arms;
  for (const [s, k] of SIDES) {
    const o = s === 'L' ? 'R' : 'L', a = place(YARM, wide[o].c, p['curl' + o]), far = (n) => V(-a[n].x, a[n].y, a[n].z), rods = fixed.map(([u, v, r, hand]) => [flip(u, k), flip(v, k), r, hand]); rods.push([far('elbow'), far('wrist'), 0.7], [far('wrist'), far('fingers'), 0.6, true]);
    const guard = q['cover' + s] > 0.5, to = guard ? NAPE : flip(body.in(q['hand' + s]), k);
    move(YARM, wide[s], to, 4.2 * quick, dt, rods, p['curl' + s], 1.5 * quick, guard ? 1 : 0);
    const wrist = place(YARM, wide[s].c).wrist; p['hand' + s].copy(body.out(flip(wrist, k))); p['cover' + s] = guard ? clamp01((3.4 - wrist.distanceTo(NAPE)) / 2.6) : p['cover' + s] * Math.exp(-5 * dt);
  }
  return p;
}

// Ymir with nobody at the controls, for the gym: plays a list of moments over and over.
// Each is [seconds, what he does, plate that breaks at the start].
export class YmirShow {
  constructor(pos, yaw, list) { this.pos = pos.clone(); this.prevPos = pos.clone(); this.home = pos.clone(); this.yaw = this.prevYaw = yaw; this.list = list; this.i = -1; this.sway = 0; this.phase = 0; this.blind = 0; this.pose = standing(); this.local = this.prevLocal = solveYmir(this.pose); this.broken = []; this.cracked = []; this.fresh = 0; this.next(); }
  next() { this.i = (this.i + 1) % this.list.length; const [secs, doing, what] = this.list[this.i], plate = what && what.replace('~', ''), few = plate !== what; if (this.i === 0) { this.broken = []; this.cracked = []; this.fresh++; this.pose = standing(); this.pos.copy(this.home); this.prevPos.copy(this.home); } this.left = secs; this.t = 0; Object.assign(this, { act: null, speed: 0, guard: null, limp: null, kneel: null, dead: false, look: 0, aim: null, hit: plate || null,  ...doing }); if (plate) (few ? this.cracked : this.broken).push(plate); /* a '~' in front: only cracked further */ }
  tick(dt) {
    this.prevPos.copy(this.pos); this.prevYaw = this.yaw; this.prevLocal = this.local; if ((this.left -= dt) <= 0) this.next();
    this.t += dt; this.sway += dt; this.phase = (this.phase + this.speed * dt * 0.3) % 1; this.pos.add(V(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).multiplyScalar(this.speed * dt * 4.7));
    ease(this.pose, ymirPose(this), dt, this.act === 'grab' && this.t > 1 && this.t < 1.5 ? 1.5 : this.hit && this.t < 0.5 ? 2.6 : 1); this.local = solveYmir(this.pose);
  }
}
export const MOMENTS = [
  [3, {}], [6, { speed: 1 }], [3, { act: 'roar' }], [4, { guard: 'R', act: 'grab', hand: 'L' }], [3, { guard: 'L', limp: { R: true } }], [4, { guard: 'L', limp: { R: true }, look: -0.7 }],
  [4, { limp: { L: true, R: true } }], [4, { kneel: 'L', limp: { L: true, R: true } }], [5, { kneel: 'L', limp: { L: true, R: true }, dead: true }],
];
export const BREAKING = [
  [3, {}], [2, {}, '~armR'], [2.5, {}, 'armR'], [3, { guard: 'L' }], [2, {}, '~armL'], [2.5, {}, 'armL'], [2, {}, '~helmF'], [2.5, {}, 'helmF'],
  [2, {}, '~helmB'], [3, {}, 'helmB'], [2, {}, '~legL'], [3, {}, 'legL'], [2, {}, '~legR'], [4, {}, 'legR'],
];
// Only his helmet: each piece of the strip cracks further, then breaks, and the second takes the rest off.
export const UNHELMED = [[1.6, {}], [1.6, {}, '~helmF'], [2, {}, 'helmF'], [1.6, {}, '~helmB'], [3.2, {}, 'helmB']];
