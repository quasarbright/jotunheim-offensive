// The player's figure: joints for each thing you can be doing, and the look on top of them.
import { THREE, V, clamp, clamp01, lerp, dir, flat, rng } from '../math.js';
import { reach } from '../giant.js';
import { axes, footFor, kneeFor, toesFor } from '../limits.js';
import { footing, FEET, onFoot } from '../player.js';
import { OBSTACLE, GIANT } from '../world.js';
import { LAND, SLASH, TICK, GRAVITY, BURST, CHOP, HANDS, SWINGS } from '../config.js';
import { POWERS } from '../powers.js';
import { pace, sideways } from '../wallrun.js';
import { Skin, Body, mirror, around } from './body.js';
import { poly } from './look.js';
import { SIMPLE, simpleHero } from './simple.js';
import { Raven } from './raven.js';
import { Thin, Struck } from './thin.js';
import { seated } from './stick.js';
import { closedAxe, foldingAxe, forearm, HUB, ringAt as ropeRing, POINT, BLADE } from './hook.js';
import { STRANDS, STRAND_PARTS, Strands, hangs, along } from './strands.js';
import { RuneBelt } from './runes.js';
import { nearest, offLegs, part as untangle } from './apart.js';
import { Limp, rising } from './limp.js';
import { hang, pointing, clear, miss, strain, ARM } from './ropes.js';

// About six heads tall, slim, in a short plum coat with white fur, an iron cap and an orange scarf, with a
// hatchet in her left hand, a wooden right arm that ends in a three-bladed axe, which is also her hook, and a belt of runes that drive her bursts.
const BITE = { from: 0.03, time: 0.27 }; // a charged cut going into a neck: the quick part of the swing, then the drag through the ice, in game seconds
const TWIRL = 2; // how many times round, in a jump almost straight off a wall or the ground
const B = { pelvis: -0.09, thigh: 0.41, shin: 0.41, upperArm: 0.285, foreArm: 0.262, spine: 0.44, neck: 0.075, head: 0.24, hip: 0.08, shoulder: 0.158 };
export const PLAYER_PARTS = [['pelvis', 'pelvis', 'waist'], ['chest', 'waist', 'chest'], ['head', 'neck', 'headTop'],
  ...['L', 'R'].flatMap((s) => [['collar' + s, 'collar' + s, 'shoulder' + s], ['upperArm' + s, 'shoulder' + s, 'elbow' + s], ['foreArm' + s, 'elbow' + s, 'wrist' + s], ['hand' + s, 'wrist' + s, 'knuckle' + s], ['thigh' + s, 'hip' + s, 'knee' + s], ['shin' + s, 'knee' + s, 'ankle' + s], ['foot' + s, 'ankle' + s, 'toe' + s]]), ...STRAND_PARTS];
const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
const spin = (v, x, y = 0, z = 0) => v.clone().applyEuler(new THREE.Euler(x, y, z, 'YXZ'));
// Running straight up a wall. Where a boot comes down and leaves it, from her middle; when the back leg starts through and when its boot is up again, in steps; how far it's off the wall behind her; how far she holds herself out, and leans back.
const CLIMB = { top: -0.3, low: -0.9, swing: 0.92, ready: 1.5, off: 0.16, out: 0.24, lean: 0.12 };
export const rest = () => ({ sole: 0, tuck: 0, y: -0.025, pitch: 0.04, twist: 0.16, roll: 0, head: 0, look: 0, cock: 0, hips: 0.3, handL: V(-0.34, -0.07, 0.03), handR: V(0.35, -0.07, -0.02), footL: V(-0.13, -1, 0.1), footR: V(0.17, -1, -0.09), toe: 0, bladeL: V(-0.42, -0.36, -0.83), bladeR: V(0.5, -0.36, -0.79), edgeL: V(0, -1, 0), edgeR: V(0, -1, 0), elbowL: V(), elbowR: V() });

// Arms are solved against the chest they hang from, in its own space: hips at 0, front is -Z.
const HEAD_R = 0.13, ARM_R = 0.045, SLACK = 0.005; let taut = 0; // an arm pulled straight keeps only this much bend, and less with her whole weight on it (`taut`), her shoulder up by her ear
const inHead = (v, at) => Math.max(0, HEAD_R + ARM_R - v.distanceTo(at));
const inChest = (v) => (v.y < 0.02 || v.y > 0.47 ? 0 : Math.max(0, 1 - Math.hypot(v.x / 0.185, v.z / 0.145)) * 0.145);
// What a person's arm can do, for `k` 1 on the right and -1 on the left. The upper arm goes far back only when it hangs low, a
// little when it's level and not at all when it's raised: you get your hands behind your head by bringing the elbows up in front.
// The elbow is a hinge, and which way it folds is set by how the upper arm is turned about itself: a quarter turn out or in.
const UPPER = [[-0.6, 0.8], [0, 0.44], [0.5, 0.06], [1, 0]], TURN = { out: 1.62, in: 1.8 }, OUT = 0.7, FIST = 0.27;
const backMost = (h) => { for (let i = 1; i < UPPER.length; i++) if (h <= UPPER[i][0]) return lerp(UPPER[i - 1][1], UPPER[i][1], clamp01((h - UPPER[i - 1][0]) / (UPPER[i][0] - UPPER[i - 1][0]))); return 0; };
export function shoulderTurn(k, up, fore) { // how far the upper arm is turned out (or in, below 0) from an elbow that folds straight up in front
  const n = V(0, 0, -1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), up)), f = fore.clone().addScaledVector(up, -fore.dot(up)); return { turn: k * Math.atan2(n.clone().cross(f).dot(up), n.dot(f)), bend: f.length() };
}
export const armFaults = (shoulder, elbow, wrist, skull) => { // how deep an arm sits in the head or chest, and how far it leaves what a joint can do
  let head = 0, chest = 0; for (let i = 0; i <= 8; i++) { const u = shoulder.clone().lerp(elbow, i / 8), f = elbow.clone().lerp(wrist, i / 8); head = Math.max(head, inHead(u, skull), inHead(f, skull)); if (i > 5) chest = Math.max(chest, inChest(u)); chest = Math.max(chest, inChest(f)); }
  const k = Math.sign(shoulder.x), up = dir(elbow.clone().sub(shoulder)), { turn, bend } = shoulderTurn(k, up, dir(wrist.clone().sub(elbow))), least = smooth(bend / 0.35), over = clamp01((wrist.y - shoulder.y - 0.1) / 0.12) * clamp01((0.44 - wrist.x * k) / 0.1) * clamp01((wrist.z + 0.25) / 0.15); // hands over or behind the head: elbows ahead of them, not out to the sides
  return { head, chest, limit: Math.max(0, up.z - backMost(up.y), -up.x * k - lerp(0.72, 0.1, clamp01((up.z + 0.1) / 0.35)), 0.7 * least * (turn - TURN.out), 0.7 * least * (-turn - TURN.in), over * (up.x * k - OUT)) };
};
// The shoulder rises and rolls forward with the hand, then the elbow swings to the most natural free spot. A hand that no
// person could hold there is drawn in toward the front of the shoulder, or down beside it from behind, just as far as it takes.
const bendLeft = () => lerp(SLACK, 0.0008, taut);
function solveArm(k, hand, hint, skull, swing, grip) {
  const from = hand.clone(), safe = V(k * 0.24, 0.27, -0.34).lerp(V(k * 0.5, 0.08, 0.2), clamp01((hand.z + 0.1) / 0.3)), bad = (a) => Math.max(a.f.head - 0.015, a.f.chest - 0.025, a.f.limit - 0.06), at = (s) => placeArm(k, from.clone().lerp(safe, s), hint, skull, swing && swing.at[k], grip); let best = at(0);
  // How far in it's drawn follows on from the last moment, so a hand gliding along the edge of what an arm can do never snaps.
  const before = swing ? swing.pull[k] || 0 : 0, slack = swing ? swing.most * 0.2 : 1; let pull = 0;
  if (before > slack || bad(best) > 0) {
    pull = Math.max(0, before - slack); best = at(pull); if (bad(best) > 0) { let lo = pull, hi = null; for (let s = pull + 0.08; s < 1.08 && hi === null; s += 0.08) { const a = at(Math.min(1, s)); if (bad(a) > 0) lo = Math.min(1, s); else { hi = Math.min(1, s); best = a; } }
      if (hi === null) best = at(hi = 1); else for (let i = 0; i < 5; i++) { const mid = (lo + hi) / 2, a = at(mid); if (bad(a) > 0) lo = mid; else { hi = mid; best = a; } } pull = hi; }
  }
  if (swing) swing.pull[k] = pull;
  // The best spot for the elbow can hop to the other side of the arm from one moment to the next. It swings there instead, when there's room.
  const axis = dir(best.wrist.clone().sub(best.shoulder)), flat = (v) => dir(v.clone().addScaledVector(axis, -v.dot(axis))), now = flat(best.elbow.clone().sub(best.shoulder));
  if (swing) {
    const was = swing.at[k] && flat(swing.at[k]), turned = (t) => { const way = was.clone().applyAxisAngle(axis, t), arm = reach(best.shoulder, best.wrist, B.upperArm, B.foreArm, way, bendLeft()); return { way, arm, bad: bad({ f: armFaults(best.shoulder, arm.mid, arm.end, skull) }) }; };
    let a = was ? Math.atan2(was.clone().cross(now).dot(axis), was.dot(now)) : 0; if (Math.abs(a) > Math.max(1, swing.most)) { const other = a - Math.sign(a) * Math.PI * 2, worst = (to) => Math.max(...[0.3, 0.5, 0.7].map((u) => turned(to * u).bad)); if (worst(other) < worst(a) - 0.1) a = other; } // round the side a person's elbow would go
    for (let t = swing.most; t < Math.abs(a); t += 0.12) { // no further round than it has to go this frame
      const o = turned(Math.sign(a) * t); if (o.bad > 0 && t < swing.most * 12) continue; // through a spot it can't stay in, it goes much faster
      best.elbow = o.arm.mid; best.wrist = o.arm.end; best.hinge = dir(o.arm.mid.clone().sub(best.shoulder).cross(o.arm.end.clone().sub(o.arm.mid))); now.copy(o.way); break;
    }
    swing.at[k] = now;
  }
  return best;
}
// The forearm only turns the fist a quarter turn either way, so the elbow goes where the hand can hold its axe without wringing the arm.
const wrung = (shoulder, arm, grip) => { const fore = dir(arm.end.clone().sub(arm.mid)), mid = arm.mid.clone().sub(shoulder).cross(fore).cross(fore), t = grip.clone().addScaledVector(fore, -grip.dot(fore)); return grip.length() * 1.6 * Math.max(0, mid.angleTo(t) - 1.4) * clamp01(t.length() / grip.length() * 2); };
function placeArm(k, hand, hint, skull, was, grip) {
  const base = V(k * B.shoulder, B.spine - 0.035, 0), to = hand.clone().sub(base), lift = clamp01((to.y + 0.12) / 0.45), across = clamp01(-k * to.x / 0.3), ahead = clamp01(-to.z / 0.45);
  const shoulder = base.clone().add(V(k * (0.012 - 0.035 * across), 0.055 * lift + 0.035 * taut, -0.04 * ahead - 0.035 * across));
  const deep = FIST - hand.distanceTo(skull); if (deep > 0) hand.addScaledVector(dir(hand.clone().sub(skull)), deep); const r = Math.hypot(hand.x / 0.205, (hand.z - 0.04) / 0.2), low = clamp01(hand.y / 0.05) * clamp01((0.52 - hand.y) / 0.05); if (r < 1 && low) { const out = lerp(1, 1 / Math.max(r, 0.05), low); hand.x *= out; hand.z = 0.04 + (hand.z - 0.04) * out; } // hands go round you, never through you
  const axis = dir(hand.clone().sub(shoulder)), want = V(0.45, -0.5, 0.8).lerp(V(0.75, -0.7, -0.2), lift).lerp(V(0.3, -0.6, -0.7), across); want.x *= k; want.lerp(hint, Math.min(1, hint.length()));
  const start = dir(want.addScaledVector(axis, -want.dot(axis))), stay = was && dir(was.clone().addScaledVector(axis, -was.dot(axis))), lean = stay ? Math.atan2(start.clone().cross(stay).dot(axis), start.dot(stay)) : 0; let best = null; // between two spots as good, the one it's in
  const at = (a) => { const arm = reach(shoulder, hand, B.upperArm, B.foreArm, start.clone().applyAxisAngle(axis, a), bendLeft()), f = armFaults(shoulder, arm.mid, arm.end, skull); return { a, arm, f, cost: 1 - Math.cos(a) + (stay ? 0.45 * (1 - Math.cos(a - lean)) : 0) + 60 * (f.head + f.chest) + 8 * f.limit + 12 * Math.max(0, f.limit - 0.05) + (grip ? wrung(shoulder, arm, grip) : 0) }; };
  for (let i = 0; i < 36; i++) { const o = at((i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.1745); if (!best || o.cost < best.cost) best = o; }
  for (let step = 0.0873; step > 0.004; step /= 2) for (const way of [-1, 1]) { const o = at(best.a + way * step); if (o.cost < best.cost) best = o; } // and settle in between, so it glides instead of ticking round
  const { arm, f } = best; return { f, shoulder, elbow: arm.mid, wrist: arm.end, hinge: dir(arm.mid.clone().sub(shoulder).cross(arm.end.clone().sub(arm.mid))) };
}
// Which way an axe really points: a wrist only bends so far from the forearm, and the haft goes past the head, not into it.
const WRIST = 1.7, HAT = 0.17;
const COCK = { time: 0.13, back: 0.07, up: 0.02 }; // the tug as an axe gets ready: how long, and how far back along the axe and up (m)
const LINGER = { time: 0.36, hold: 0.6, sink: 0.08 }; // seconds she stays in the end of a cut, how much of that before she starts back, and how much deeper she sinks into it (radians)
function haft(d, grip, fore, skull) {
  const bent = (most) => { const bend = d.angleTo(fore); if (bend > most) d.applyAxisAngle(dir(d.clone().cross(fore)), bend - most); }; d = dir(d.clone()); bent(WRIST);
  for (let i = 0; i < 3; i++) { const t = clamp01(skull.clone().sub(grip).dot(d)), near = grip.clone().addScaledVector(d, t).sub(skull), gap = near.length(); if (t < 0.02 || gap >= HAT) break; d = dir(near.multiplyScalar(HAT / Math.max(gap, 1e-4)).add(skull).sub(grip)); }
  bent(WRIST + 0.05); return d;
}

// Her grip on an axe doesn't change: it goes where her forearm goes, and turns about its handle no faster than `turn` a step. Before and during a cut it turns so the sharp side leads (`sharp`). After one it stays as it is, and only
// eases back to where her knuckles are behind the sharp side. Mike: "it seems like the weapons just kind of rotate around her wrists for no reason", "it'd be even better if they just didn't spin".
// `was` is the hand a moment ago: which way the forearm and the handle ran, and the flat of the axe (`n`).
const PALM = 1.8; // how far the thumb turns from halfway, either way
const angleOn = (axis, a, b) => Math.atan2(a.clone().cross(b).dot(axis), a.dot(b));
function hold(was, fore, hinge, d, edge, rate) {
  const flat = (v) => dir(v.addScaledVector(d, -v.dot(d))), mid = dir(hinge.clone().cross(fore)), own = d.clone().cross(fore), bent = own.length(), lead = d.clone().cross(edge); let n;
  if (!was) n = flat(rate.sharp || bent < 0.2 ? lead : own); else {
    const moved = new THREE.Quaternion().setFromUnitVectors(was.fore, fore); n = was.n.clone().applyQuaternion(moved); n = flat(n.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(was.d.clone().applyQuaternion(moved), d)));
    if (rate.sharp || bent > 0.3) n.applyAxisAngle(d, clamp(angleOn(d, n, flat(rate.sharp ? lead : own)), -rate.turn, rate.turn));
  }
  const t = fore.clone().cross(n), thumb = t.length() < 0.05 ? mid : mid.clone().applyAxisAngle(fore, clamp(angleOn(fore, mid, dir(t)), -PALM, PALM));
  return { edge: n.clone().cross(d), thumb, was: { fore: fore.clone(), d: d.clone(), n } };
}

// Her hips come round with her chest once her waist has turned as far as it goes, and her face with her neck.
const seat = (p) => p.twist - clamp(p.twist * (1 - p.hips), -0.85, 0.85), face = (p) => p.twist + clamp(p.look - p.twist, -1.42, 1.42);
const SOLE = { down: 0.28, up: 2.1, lying: 0.5 };
// Knees only fold back, and no tighter than heel to seat. A thigh goes a third of the way back behind you, and only so far out to the side.
export const LEG = { fold: 2.5, back: 0.62, out: 0.95 };
function solveLeg(k, hip, foot, turn, lunge = 0) {
  const most = LEG.back + 1 * lunge; // with her hips tipped far forward a leg goes further back
  const to = foot.clone().sub(hip), least = 2 * B.thigh * Math.sin((Math.PI - LEG.fold) / 2); if (to.length() < least) foot = hip.clone().addScaledVector(dir(to), least);
  const leg = reach(hip, foot, B.thigh, B.shin, spin(V(k * 0.12, 0, -1), 0, turn)), t = spin(leg.mid.clone().sub(hip), 0, -turn), back = Math.atan2(t.z, Math.max(1e-3, -t.y)), out = Math.asin(clamp(k * t.x / B.thigh, -1, 1));
  if ((t.y < 0 && back > most) || out > LEG.out) { if (t.y < 0 && back > most) t.applyAxisAngle(V(1, 0, 0), back - most); if (out > LEG.out) { const s = Math.sin(LEG.out) * B.thigh, r = Math.hypot(t.y, t.z) || 1, c = Math.sqrt(B.thigh ** 2 - s * s) / r; t.set(k * s, t.y * c, t.z * c); } leg.mid = hip.clone().add(spin(t, 0, turn)); leg.end = leg.mid.clone().addScaledVector(dir(foot.clone().sub(leg.mid)), B.shin); }
  return leg;
}

// The fist turns with the axe: the haft leaves on the thumb's side. Halfway, the thumb points back at the shoulder.
export function joints(p, swing = null) {
  const j = {}; j.pelvis = V(0, B.pelvis + p.y, 0);
  const torso = (v) => spin(v, -p.pitch, p.twist, p.roll).add(j.pelvis);
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(-p.pitch, p.twist, p.roll, 'YXZ'));
  j.waist = spin(V(0, 0.15, 0), -p.pitch * 0.6, p.twist * 0.5, p.roll * 0.5).add(j.pelvis); j.chest = torso(V(0, B.spine, 0)); j.neck = torso(V(0, B.spine + 0.05, -0.01));
  j.headTop = spin(V(0, B.neck + B.head, -0.02), -p.pitch * 0.35 - p.head, face(p), p.cock || 0).add(j.neck);
  { const up = dir(j.headTop.clone().sub(j.neck)), right = V(Math.cos(face(p)), 0, -Math.sin(face(p))), x = dir(right.addScaledVector(up, -right.dot(up))), lean = Math.asin(clamp(x.dot(torso(V(0, 1, 0)).sub(j.pelvis)), -1, 1)), much = Math.abs(lean) - 0.7; if (much > 0) j.headTop = j.neck.clone().add(j.headTop.sub(j.neck).applyAxisAngle(up.clone().cross(x), Math.sign(lean) * much)); } // her head tips to one side only as far as a neck does
  const inner = (v) => v.clone().sub(j.pelvis).applyQuaternion(turn.clone().invert()); j.skull = inner(j.neck.clone().lerp(j.headTop, 0.53));
  for (const [s, k] of [['L', -1], ['R', 1]]) {
    const h = p['hand' + s];
    taut = s === 'LR'[HANDS.hook] ? p.taut || 0 : 0; const a = solveArm(k, inner(V(h.x * 0.88, h.y - 0.08, h.z * 0.9)), p['elbow' + s], j.skull, swing, p.gripping ? dir(p['blade' + s].clone()).applyQuaternion(turn.clone().invert()).multiplyScalar(p.gripping) : null);
    j['collar' + s] = torso(V(k * 0.045, B.spine - 0.04, -0.01)); for (const n of ['shoulder', 'elbow', 'wrist']) j[n + s] = torso(a[n]); j['hinge' + s] = a.hinge.applyQuaternion(turn);
    j['hip' + s] = spin(V(k * B.hip, -0.04, 0), 0, seat(p)).add(j.pelvis);
    const leg = solveLeg(k, j['hip' + s], p['foot' + s].clone().add(V(0, 0.08, 0)), seat(p), p.lunge); j['knee' + s] = leg.mid; j['ankle' + s] = leg.end;
    j['toe' + s] = leg.end.clone().add(spin(V(k * 0.05, -0.05 - p.toe * 0.13, -0.17 + p.toe * 0.1).lerp(V(k * 0.02, 0.17, -0.03), p['sole' + s] ?? p.sole).lerp(V(k * 0.03, -0.03, 0.17), (p.tuck || 0) * (k < 0 ? 1 - (p.planted || 0) : 1)), 0, seat(p) * 0.6));
  }
  { const across = j.hipR.clone().sub(j.hipL), hips = axes(across, j.waist.clone().sub(j.pelvis)); for (const [s, k] of [['L', -1], ['R', 1]]) { const at = j['ankle' + s], knee = kneeFor(j['hip' + s], j['knee' + s], at, hips, k); if (knee) j['knee' + s] = knee; const shin = dir(at.clone().sub(j['knee' + s])), foot = j['toe' + s].clone().sub(at), by = footFor(shin, foot, shin.clone().applyQuaternion(hips).z, SOLE); if (by) foot.applyAxisAngle(...by); const round = toesFor(j['hip' + s], j['knee' + s], at, foot, 0.85); if (round) foot.applyAxisAngle(...round); j['toe' + s] = at.clone().add(foot); } }
  j.skullAt = j.neck.clone().lerp(j.headTop, 0.53); for (const s of ['L', 'R']) { const fore = dir(j['wrist' + s].clone().sub(j['elbow' + s])); j['grip' + s] = j['wrist' + s].clone().addScaledVector(fore, 0.05); j['knuckle' + s] = j['wrist' + s].clone().addScaledVector(fore, 0.09);
    j['haft' + s] = haft(p['blade' + s], j['grip' + s], fore, j.skullAt); const g = hold(swing && swing.grip[s], fore, j['hinge' + s], j['haft' + s], p['edge' + s], swing && swing.rate || { turn: 9 }); j['edge' + s] = g.edge; j['thumb' + s] = g.thumb; if (swing) swing.grip[s] = g.was; }
  return j;
}

const C = Object.fromEntries(Object.entries({ jacket: 0x9d5cae, jacketDark: 0x74428a, shirt: 0xeadfca, skin: 0xffb48a, hair: 0xe0b65f, pants: 0x566386, cloth: 0x4a5676, belt: 0x6b4830, boot: 0x7a4e38, fur: 0xf3eee4, scarf: 0xff8a2a, wood: 0xb67c4a, steel: 0xc3d0dc, steelDark: 0x66748a, iron: 0x3b4152, edge: 0xffb14a, rope: 0xd8452c, horn: 0xffe6b0, eye: 0x2a2233, brow: 0xb98a3e }).map(([k, v]) => [k, new THREE.Color(v)]));

// Half outlines around the body, by height above the hips: [side, front to back], front middle first.
const HIPS = [
  [-0.12, [[0, -0.05], [0.05, -0.045], [0.065, 0.01], [0.045, 0.06], [0, 0.05]]],
  [-0.04, [[0, -0.082], [0.08, -0.072], [0.125, 0.005], [0.085, 0.098], [0, 0.085]]],
  [0.05, [[0, -0.08], [0.07, -0.072], [0.11, 0.005], [0.072, 0.08], [0, 0.066]]],
  [0.13, [[0, -0.078], [0.066, -0.07], [0.1, 0.005], [0.068, 0.07], [0, 0.056]]],
];
// A cropped jacket: square across the shoulders, straight down, a turned hem above the belt.
const JACKET = [
  [0.1, [[0, -0.102], [0.076, -0.096], [0.124, 0.008], [0.082, 0.1], [0, 0.088]]],
  [0.135, [[0, -0.1], [0.076, -0.094], [0.12, 0.006], [0.08, 0.094], [0, 0.08]]],
  [0.28, [[0, -0.116], [0.086, -0.108], [0.144, 0.0], [0.1, 0.106], [0, 0.09]]],
  [0.385, [[0, -0.104], [0.09, -0.094], [0.158, 0.0], [0.11, 0.104], [0, 0.096]]],
  [0.445, [[0, -0.07], [0.075, -0.064], [0.135, 0.006], [0.088, 0.088], [0, 0.088]]],
  [0.49, [[0, -0.046], [0.042, -0.042], [0.068, 0.01], [0.046, 0.062], [0, 0.066]]],
];
const HEAD = [ // by height above the neck, before SKULL scales it up
  [-0.05, [[0, -0.036], [0.034, -0.016], [0.041, 0.018], [0.025, 0.042], [0, 0.044]]],
  [0.05, [[0, -0.036], [0.034, -0.016], [0.039, 0.018], [0.025, 0.042], [0, 0.044]]],
  [0.052, [[0, -0.098], [0.026, -0.09], [0.054, 0.0], [0.034, 0.05], [0, 0.055]]],
  [0.095, [[0, -0.106], [0.044, -0.088], [0.074, 0.0], [0.05, 0.075], [0, 0.086]]],
  [0.165, [[0, -0.104], [0.054, -0.088], [0.08, 0.0], [0.056, 0.082], [0, 0.098]]],
  [0.24, [[0, -0.072], [0.038, -0.062], [0.056, 0.0], [0.04, 0.062], [0, 0.074]]],
], SKULL = 1.16;
const HORN = [[0.082, 0.262, 0.002], [0.15, 0.272, -0.004], [0.205, 0.325, -0.012], [0.222, 0.405, -0.02], [0.2, 0.478, -0.03]]; // down the middle of a horn, from the neck
const HEX = [[0.5, 0.87], [1, 0], [0.5, -0.87], [-0.5, -0.87], [-1, 0], [-0.5, 0.87]];
const hex = (s, f, df = 0) => HEX.map(([a, b]) => [a * s, b * f * 1.1 + df]);

// A hard prop with no bones, drawn with the same flat faces as the body.
function solid(draw) { const s = new Skin(['a']); draw(s, { a: 1 }); const m = new THREE.Mesh(s.geometry(), poly()); m.castShadow = m.receiveShadow = true; return m; }
const ringAt = (z, pts, w) => ({ w, pts: pts.map(([x, y]) => V(x, y, z)) });
const ngon = (n, r, ry = r, cx = 0, cy = 0, turn = 0) => Array.from({ length: n }, (_, i) => { const a = (i + turn) / n * Math.PI * 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry]; });

let shared = null;
// Her braid and the scarf's two ends, which swing by themselves (see strands.js).
function dangling(skin, j, root, C, vary) {
  Object.assign(j, hangs(j, root)); const L = STRANDS.braid.n, knot = (t, k = 1) => ({ w: along('braid', t * L), pts: ngon(6, (t > 0.95 ? 0.014 : 0.034 - t * 0.008) * k, (t > 0.95 ? 0.012 : 0.028 - t * 0.006) * k).map(([x, z]) => root.clone().add(V(x * SKULL, -t * L * STRANDS.braid.link, z * SKULL))) });
  skin.loft([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7].map((t, i) => knot(t, i % 2 ? 0.68 : 1)), () => vary(C.hair, 1.05)); skin.loft([knot(0.7), knot(0.76)], () => C.scarf); skin.loft([knot(0.76), knot(0.86), knot(1)], () => vary(C.hair, 1.15));
  for (const name of ['scarfL', 'scarfR']) { // the scarf's two ends, one longer than the other
    const { n } = STRANDS[name], end = (t, a, b = 0.007) => { const i = Math.min(n - 1, Math.floor(t)), c = j[name + i].clone().lerp(j[name + (i + 1)], t - i); return { w: along(name, t), pts: [[-a, -b], [a, -b], [a, b], [-a, b]].map(([x, z]) => c.clone().add(V(x, 0, z))) }; };
    skin.loft(Array.from({ length: n * 2 }, (_, i) => end(i / 2, 0.034 + i * 0.0016)), (i) => C.scarf.clone().multiplyScalar(i >> 1 & 1 ? 0.92 : 1)); skin.loft([end(n - 0.5, 0.044), end(n, 0.046)], () => C.scarf.clone().multiplyScalar(1.25));
  }
}
function build() {
  const j = joints({ ...rest(), y: 0, pitch: 0, twist: 0, handL: V(-0.7, -0.05, 0), handR: V(0.7, -0.05, 0), footL: V(-0.15, -1, 0), footR: V(0.15, -1, 0) }), skin = new Skin(PLAYER_PARTS.map((p) => p[0])), rand = rng(9);
  const vary = (c, k = 1) => c.clone().multiplyScalar(k * (0.94 + rand() * 0.12)), spine = (y) => (y < 0.09 ? { pelvis: 1 } : y < 0.2 ? { pelvis: 0.45, chest: 0.55 } : { chest: 1 }), P = (x, y, z) => j.pelvis.clone().add(V(x, y, z));
  if (SIMPLE) { simpleHero({ skin, j, mirror, limb: around, hex, ngon, HORN, HEAD, SKULL, tails: (root, colors) => dangling(skin, j, root, { ...C, ...colors }, vary) }); for (const s of ['L', 'R']) j['thumb' + s] = V(0, 0, -1); return { geometry: skin.geometry(), bind: j }; }
  skin.loft(HIPS.map(([y, h]) => mirror(h, y, { pelvis: 1 }, 1, j.pelvis)), () => vary(C.cloth));
  skin.loft([mirror(HIPS[2][1], 0.012, { pelvis: 1 }, 1.12, j.pelvis), mirror(HIPS[2][1], 0.05, { pelvis: 1 }, 1.12, j.pelvis)], () => C.belt); // belt
  // The coat is closed, with a flared skirt trimmed in fur.
  skin.loft(JACKET.map(([y, h]) => mirror(h, y, spine(y), 1, j.pelvis)), (i, k) => vary(k === 0 || k === 7 ? C.jacketDark : C.jacket, i > 2 ? 1.08 : 1));
  const flare = (y, g, follow = 0) => { const pts = ngon(12, 0.13 * g, 0.108 * g, 0, 0, 0.5).map(([x, z]) => P(x, y, z)); return { pts, mid: { pelvis: 1 }, w: pts.map((v) => (v.x < 0 ? { pelvis: 1 - follow, thighL: follow } : { pelvis: 1 - follow, thighR: follow })) }; }; // the hem swings with the legs
  skin.loft([flare(0.12, 1.02), flare(-0.02, 1.42, 0.45), flare(-0.1, 1.6, 0.8)], () => vary(C.jacket)); skin.loft([flare(-0.085, 1.67, 0.8), flare(-0.15, 1.7, 0.88)], () => vary(C.fur)); skin.loft([flare(0.035, 1.22), flare(0.085, 1.17)], () => C.belt);
  for (const y of [0.17, 0.25, 0.33]) skin.spike([P(-0.028, y + 0.012, -0.108), P(0.028, y + 0.012, -0.108), P(0.028, y - 0.012, -0.108), P(-0.028, y - 0.012, -0.108)], P(0, y, -0.128), { chest: 1 }, C.wood); // toggles
  skin.loft([[0.415, 0.098, 0.092], [0.45, 0.118, 0.112], [0.5, 0.11, 0.106], [0.53, 0.086, 0.084]].map(([y, a, b]) => ({ w: { chest: 1 }, pts: ngon(9, a, b, 0, 0.004, 0.5).map(([x, z]) => P(x, y, z)) })), () => vary(C.scarf)); // scarf
  const N = j.neck, h = (x, y, z) => N.clone().add(V(x, y, z).multiplyScalar(SKULL)), W = { head: 1 }, deep = h(0, 0.14, 0.03);
  skin.loft(HEAD.map(([y, half]) => mirror(half, y * SKULL, y < 0 ? { chest: 0.6, head: 0.4 } : W, SKULL, N)), (i) => vary(C.skin, i < 2 ? 0.8 : i === 2 ? 0.94 : 1));
  skin.spike([h(-0.01, 0.155, -0.104), h(0.01, 0.155, -0.104), h(0.02, 0.105, -0.102), h(-0.02, 0.105, -0.102)], h(0, 0.108, -0.134), W, C.skin); // nose
  for (const k of [-1, 1]) { const e = (x, y, z) => h(x * k, y, z);
    skin.patch([e(0.022, 0.146, -0.1065), e(0.052, 0.151, -0.0945), e(0.054, 0.134, -0.0935), e(0.027, 0.13, -0.106)], W, C.eye, deep);
    skin.spike([e(0.014, 0.172, -0.106), e(0.062, 0.171, -0.09), e(0.066, 0.163, -0.088), e(0.015, 0.164, -0.107)], e(0.036, 0.17, -0.111), W, C.brow);
    skin.spike([e(0.076, 0.155, -0.012), e(0.076, 0.145, 0.022), e(0.07, 0.095, 0.002)], e(0.098, 0.14, 0.02), W, C.skin); }
  skin.patch([h(-0.024, 0.077, -0.107), h(0.024, 0.077, -0.107), h(0.016, 0.07, -0.107), h(-0.016, 0.07, -0.107)], W, C.belt, deep);
  // Hair: a few big wedges, all swept back the same way.
  const lock = (c, len, w, t, aim, tone) => skin.lock(h(...c), len * 0.8 * SKULL, w * 1.2 * SKULL, t * SKULL, aim, W, () => vary(C.hair, tone));
  skin.loft([[0.07, 0.82, 0.03], [0.14, 1.06, 0.022], [0.2, 1.1, 0.01], [0.25, 0.92, 0.01], [0.276, 0.46, 0.014]].map(([y, r, dz]) => ({ w: W, pts: ngon(8, 0.083 * r, 0.1 * r, 0, 0, 0.5).map(([x, z]) => h(x, z < -0.03 ? Math.max(y, 0.195) : z < 0.045 ? Math.max(y, 0.15) : y, z + dz)) })), () => vary(C.hair, 1.1));
  for (const [a, y, len, w, down, tone] of [[-0.95, 0.125, 0.075, 0.045, -0.9, 0.95], [0.95, 0.125, 0.08, 0.045, -0.9, 1.05], [-0.32, 0.105, 0.07, 0.045, -1.3, 1.1], [0.32, 0.105, 0.075, 0.045, -1.2, 0.95]]) lock([Math.sin(a) * 0.06, y, Math.cos(a) * 0.06 + 0.01], len, w, 0.03, V(Math.sin(a), down, Math.cos(a)), tone);
  for (const [x, len, side, tone] of [[-0.05, 0.07, -0.4, 1], [0.0, 0.06, 0.25, 1.1], [0.045, 0.075, 0.4, 1.05]]) lock([x, 0.205, -0.082], len, 0.03, 0.02, V(side, -1, -0.3), tone); // a little hair under the hat
  { // An iron cap with gilded ribs and a nose guard, and a thick braid down the back.
    const ring = (y, a, b, dz = 0, c = W) => ({ w: c, pts: ngon(10, a, b, 0, dz, 0.5).map(([x, z]) => h(x, y, z)) }), dome = [[0.205, 0.106, 0.13, 0], [0.235, 0.108, 0.132, 0], [0.285, 0.1, 0.121, 0.004], [0.322, 0.066, 0.08, 0.01], [0.34, 0.022, 0.026, 0.012]];
    skin.loft([ring(0.196, 0.108, 0.132), ring(0.222, 0.114, 0.138)], () => vary(C.edge, 0.95)); skin.loft([[0.215, 0.017, -0.139], [0.165, 0.013, -0.138], [0.118, 0.018, -0.146]].map(([y, a, z]) => ({ w: W, pts: [h(-a, y, z), h(a, y, z), h(a, y, z + 0.014), h(-a, y, z + 0.014)] })), () => C.edge); skin.loft(dome.map((r) => ring(...r)), (i, k) => vary(k % 2 ? C.steel : C.steelDark, k % 2 ? 0.9 : 1.15));
    for (const turn of [0, 1]) for (const k of [-1, 1]) { const at = ([y, a, b, dz], o) => { const r = turn ? [k * (a + 0.006), 0] : [0, k * (b + 0.006)]; return { w: W, pts: [[-0.013, 0], [0.013, 0], [0.013, 0.014], [-0.013, 0.014]].map(([u, q]) => (turn ? h(r[0] * (1 + q * 2) , y + q, dz + u) : h(u, y + q, dz + r[1] * (1 + q * 2)))) }; }; skin.loft((k > 0) === !!turn ? dome.map(at) : dome.map((d) => { const l = at(d); l.pts.reverse(); return l; }), () => C.edge); }
    skin.spike(ngon(6, 0.024, 0.024, 0, 0.012).map(([x, z]) => h(x, 0.336, z)), h(0, 0.385, 0.012), W, C.edge);
    // Two horns, out from the sides of the cap and curving up to a point.
    for (const k of [-1, 1]) { const line = new THREE.CatmullRomCurve3(HORN.map(([x, y, z]) => V(x * k, y, z))), wide = [0.036, 0.034, 0.03, 0.0245, 0.0175, 0.003];
      const horn = (u, r) => { const c = line.getPoint(u), d = line.getTangent(u), a = V(0, 0, 1), b = d.clone().cross(a).normalize(); return { w: W, pts: ngon(6, r, r).map(([x, y]) => { const v = c.clone().addScaledVector(b, x * k).addScaledVector(a, y); return h(v.x, v.y, v.z); }) }; };
      skin.loft(wide.map((r, i) => horn(i / 5, r)), (i) => vary(C.horn, 1.06 - i * 0.1)); skin.loft([horn(0.1, 0.042), horn(0.2, 0.041)], () => C.edge); }
    dangling(skin, j, h(0, 0.13, 0.112), C, vary);
  }
  for (const s of ['L', 'R']) {
    const k = s === 'L' ? -1 : 1, J = (q) => j[q + s], limb = (a, b, t, pts, w) => around(a.clone().lerp(b, t), b.clone().sub(a).normalize(), k, pts, w), Q = 'collar' + s, U = 'upperArm' + s, F = 'foreArm' + s, H = 'hand' + s, T = 'thigh' + s, S = 'shin' + s, X = 'foot' + s, sh = J('shoulder'), el = J('elbow'), wr = J('wrist'), hip = J('hip'), kn = J('knee'), an = J('ankle');
    // Sleeves to the wrist, ending in a cuff of fur. Her right one stops below the elbow, where the wooden arm begins.
    const wood = s === 'LR'[HANDS.hook];
    skin.loft([limb(sh, el, -0.34, hex(0.04, 0.05), { chest: 0.7, [Q]: 0.3 }), limb(sh, el, -0.12, hex(0.066, 0.074), { [Q]: 1 }), limb(sh, el, 0.1, hex(0.064, 0.068), { [Q]: 0.35, [U]: 0.65 }), limb(sh, el, 0.4, hex(0.054, 0.057), { [U]: 1 }), limb(sh, el, 0.97, hex(0.043, 0.045), { [U]: 0.5, [F]: 0.5 }), ...(wood ? [limb(el, wr, 0.14, hex(0.045, 0.046), { [F]: 1 })] : [limb(el, wr, 0.35, hex(0.046, 0.047), { [F]: 1 }), limb(el, wr, 0.8, hex(0.038, 0.039), { [F]: 1 }), limb(el, wr, 0.76, hex(0.054, 0.055), { [F]: 1 }), limb(el, wr, 0.97, hex(0.054, 0.055), { [F]: 1 })])], (i) => vary(i > 6 ? C.fur : C.jacket, i < 3 ? 1.08 : 1));
    // A closed fist in a leather glove. The handle runs through it crosswise, so the blade leaves the front of the hand.
    if (!wood) { const d = dir(wr.clone().sub(el)), fist = (t, a, b) => around(wr.clone().addScaledVector(d, t), d, k, [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([x, y]) => [x * a, y * b]), { [H]: 1 }); skin.loft([fist(-0.035, 0.024, 0.027), fist(0.006, 0.032, 0.044), fist(0.076, 0.034, 0.048), fist(0.092, 0.025, 0.038)], () => vary(C.belt, 1.25));
    const thumb = (t, x, f0) => around(wr.clone().addScaledVector(d, t).add(V(0, 0, -f0)).addScaledVector(dir(d.clone().cross(V(0, 0, -1))), x), d, k, [[0.017, 0.017], [0.017, -0.017], [-0.017, -0.017], [-0.017, 0.017]], { [H]: 1 }); skin.loft([thumb(0.0, 0.034, 0.045), thumb(0.055, 0.034, 0.056)], () => vary(C.belt, 1.1)); }
    // Warm trousers, and boots with a fur cuff just below the knee.
    skin.loft([limb(hip, kn, -0.08, hex(0.066, 0.078), { pelvis: 0.6, [T]: 0.4 }), limb(hip, kn, 0.12, hex(0.083, 0.092), { [T]: 1 }), limb(hip, kn, 0.3, hex(0.08, 0.088), { [T]: 1 }), limb(hip, kn, 0.34, hex(0.071, 0.078), { [T]: 1 }), limb(hip, kn, 0.98, hex(0.052, 0.057), { [T]: 0.5, [S]: 0.5 }), limb(kn, an, 0.16, hex(0.047, 0.05), { [S]: 1 })], (i) => vary(i < 3 ? C.cloth : C.pants));
    skin.loft([limb(kn, an, 0.1, hex(0.068, 0.073), { [S]: 1 }), limb(kn, an, 0.24, hex(0.07, 0.075), { [S]: 1 }), limb(kn, an, 0.25, hex(0.055, 0.058), { [S]: 1 }), limb(kn, an, 0.45, hex(0.056, 0.06, -0.01), { [S]: 1 }), limb(kn, an, 1.02, hex(0.039, 0.046), { [S]: 0.5, [X]: 0.5 })], (i) => vary(i < 1 ? C.fur : C.boot));
    const foot = (z, w, top) => [[-w, -0.08], [-w * 0.7, top - 0.08], [w * 0.7, top - 0.08], [w, -0.08]].map(([x, y]) => an.clone().add(V(x * k, y, z))); skin.loft([[0.07, 0.034, 0.07], [0.025, 0.044, 0.12], [-0.06, 0.044, 0.1], [-0.14, 0.05, 0.055], [-0.215, 0.018, 0.026]].map((r) => ({ pts: foot(...r), w: { [X]: 1 } })), () => vary(C.boot, 0.92));
  }
  for (const s of ['L', 'R']) j['thumb' + s] = V(0, 0, -1); return { geometry: skin.geometry(), bind: j }; // the fists were sculpted with the handle pointing ahead
}

// A long-hafted hatchet: a dark steel head with a bright ground edge and a spike behind it.
function hatchet() {
  return solid((s, w) => {
    const bar = (z0, z1, x, y, c, dy = 0) => s.loft([z0, z1].map((z) => ringAt(z, [[-x, -y + dy], [x, -y + dy], [x, y + dy], [-x, y + dy]], w)), () => c), slab = (y, t, z0, z1) => ({ w, pts: [V(-t, y, z0), V(t, y, z0), V(t, y, z1), V(-t, y, z1)] });
    bar(-0.9, -0.08, 0.013, 0.019, C.wood); bar(-0.07, 0.1, 0.018, 0.022, C.belt); bar(0.1, 0.125, 0.024, 0.03, C.iron); for (const z of [-0.2, -0.24]) bar(z - 0.018, z, 0.016, 0.022, C.scarf);
    bar(-0.86, -0.72, 0.026, 0.04, C.iron);
    s.loft([slab(-0.03, 0.02, -0.85, -0.73), slab(-0.12, 0.014, -0.89, -0.69), slab(-0.19, 0.009, -0.95, -0.62)], (i, k) => C.steelDark.clone().multiplyScalar(k % 2 ? 1.12 : 0.92)); s.loft([slab(-0.19, 0.009, -0.95, -0.62), slab(-0.235, 0.001, -0.98, -0.585)], () => C.edge);
    s.spike([V(-0.016, 0.035, -0.83), V(0.016, 0.035, -0.83), V(0.016, 0.035, -0.75), V(-0.016, 0.035, -0.75)], V(0, 0.17, -0.77), w, C.steel);
  });
}
const AXE_ENDS = [[V(0, 0, -1), V(0, -0.235, -0.98), V(0, -0.235, -0.585)], BLADE.map(([y, z]) => V(0, y, z))]; // the corners of each axe that could touch the ground
// The light on an axe while it swings: the steel lights up and a soft halo swells and fades. Each axe has its own. Nothing shows that an axe is ready. Mike: "the whole yellow thing seems kind of pointless now. And the ding for charged seems kind of pointless. And the little twinkle".
export class Glow {
  constructor(blades) {
    const g = new THREE.RingGeometry(0, 1, 24, 8), at = g.attributes.position, c = new Float32Array(at.count * 3); for (let i = 0; i < at.count; i++) c.fill((1 - Math.min(1, Math.hypot(at.getX(i), at.getY(i)))) ** 3, i * 3, i * 3 + 3); // soft to nothing at the rim
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); this.age = 0;
    this.parts = blades.map((b) => { const add = (o) => { const m = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, ...o }); m.userData.shine = true; return m; }, lit = new THREE.Mesh(b.geometry, add({ color: 0xffa63d })), halo = new THREE.Mesh(g, add({ color: 0xff9a2e, vertexColors: true, side: THREE.DoubleSide })); halo.material.userData.shine = false; lit.scale.setScalar(1.004); halo.position.set(0, -0.08, -0.79); b.add(lit, halo); return { b, lit, halo, t: 9, w: 0, k: 0, on: false }; });
  }
  // `cutting` says for each hand whether its axe is cutting.
  update(dt, cutting, face) {
    this.age += dt; const breath = 0.92 + 0.08 * Math.sin(this.age * 9);
    this.parts.forEach((o, i) => {
      const on = SWINGS.gold && !!cutting[i]; if (on && !o.on) o.t = 0; o.on = on; o.t += dt; const { b, lit, halo, t } = o, k = o.k = t < 0.07 ? smooth(t / 0.07) : (1 - clamp01((t - 0.07) / 0.38)) ** 2;
      o.w = lerp(o.w, on ? 1 : 0, 1 - Math.exp(-(on ? 16 : 7) * dt)); const low = o.w * breath, at = Math.max(k * o.w, low * 0.5), shown = at > 0.003; lit.visible = halo.visible = shown; if (!shown) return;
      lit.material.opacity = 0.95 * at; halo.material.opacity = 0.8 * Math.max(k * o.w, low * 0.42); halo.scale.setScalar(lerp(0.52, 0.4 + 0.4 * Math.sqrt(clamp01(t / 0.3)), clamp01(k * 4))); halo.quaternion.copy(b.quaternion).invert().multiply(face);
    });
  }
}
// A smooth path through evenly spaced points, from 0 to 1.
const path = (...keys) => { const c = new THREE.CatmullRomCurve3(keys.map((k) => V(...k))); return (e) => c.getPoint(clamp01(e)); };
// The cut, measured from the hips, as wound up on the right: a flat swing with both arms, like a forehand and a
// two-hander's backhand at once. The right arm reels far back and the left reaches across the chest (0). Both
// blades trail the hands, meet out in front (0.5), and finish out to the left (1), still ahead of the chest: a
// cut only ever goes forward, never back toward the camera.
const CUT = {
  handR: path([0.4, 0.45, 0.55], [0.62, 0.34, -0.26], [0.33, 0.28, -0.64], [-0.08, 0.29, -0.72], [-0.34, 0.34, -0.62]),
  handL: path([0.27, 0.27, -0.24], [0.1, 0.32, -0.5], [-0.28, 0.29, -0.6], [-0.58, 0.31, -0.48], [-0.68, 0.35, -0.34]),
  bladeR: path([0.36, 0.5, 0.8], [0.96, 0.04, 0.26], [0.4, 0, -0.92], [-0.62, -0.02, -0.78], [-0.86, 0.06, -0.5]),
  bladeL: path([0.86, 0.0, 0.5], [0.95, 0.06, -0.3], [0.1, 0, -1], [-0.72, -0.02, -0.7], [-0.97, 0.1, -0.24]),
};
// The X cuts, for flying steeply. Each axe swings on its own side and crosses the other out in front.
// Down: both reeled back over the shoulders, elbows high, then chopped down through the middle to the opposite hip.
const mirrorX = ([x, y, z]) => [-x, y, z], both = (hand, blade, gap, ahead = 0) => ({ handR: path(...hand), bladeR: path(...blade), handL: path(...hand.map(mirrorX).map(([x, y, z], i) => [x, y + gap * [0.6, 0.6, 1, 1, 1][i], z - ahead * [0, 0, 0.6, 1, 1][i]])), bladeL: path(...blade.map(mirrorX)) });
const DOWN = both([[0.3, 0.76, 0.1], [0.36, 0.86, -0.16], [0.27, 0.5, -0.6], [0.04, 0.18, -0.64], [-0.1, 0.06, -0.56]], [[-0.5, -0.2, 0.8], [0.25, 0.95, 0.15], [0.1, 0.25, -0.96], [-0.4, -0.6, -0.7], [-0.6, -0.7, -0.4]], 0.17, 0.14);
// Up: both arms long and low behind the hips with the palms turned forward, so the axes stick out to the sides, then swung up underhand through the middle and out over the opposite shoulder.
const RISE = both([[0.38, 0, 0.26], [0.42, -0.06, -0.1], [0.27, 0.18, -0.55], [0.04, 0.46, -0.5], [-0.1, 0.62, -0.4]], [[0.72, -0.1, 0.7], [0.6, -0.75, 0.1], [0.12, -0.25, -0.96], [-0.45, 0.55, -0.7], [-0.6, 0.76, -0.25]], -0.12, 0.14);
// The cross slice of a knee slide: both arms wound wide open, then the right cuts left and the left cuts right, over each other in front.
const CROSS = both([[0.56, 0.46, 0.38], [0.66, 0.38, -0.2], [0.24, 0.32, -0.62], [0, 0.28, -0.52], [-0.14, 0.28, -0.42]], [[0.93, 0.12, 0.3], [0.96, 0.1, 0.1], [0.2, 0.02, -0.98], [-0.72, 0, -0.66], [-0.92, 0.0, -0.3]], 0.16, 0.12);
// How the steep cuts are held before you let go. Every arm stays on its own side: nothing crosses until the axes are on their way.
// Down: the arms go up and out, then the forearms fold back behind the head, so only the axes cross there. Up: arms long, down and back,
// palms forward, axes out to the sides. Both are measured from the chest, since the back arches and twists under them.
// Swoop: both arms and both axes lie in the plane of the slice, over the shoulder it comes from, the right ones always right of the left ones.
const HELD = {
  down: { handR: V(0.27, 0.8, 0.1), bladeR: V(-0.55, -0.4, 0.74), handL: V(-0.27, 0.8, 0.02), bladeL: V(0.55, -0.62, 0.5), elbowR: V(0.8, 0.1, -0.5), elbowL: V(-0.8, 0.1, -0.5) },
  swoop: { handR: V(0.38, 0.8, 0.3), bladeR: V(0.4, 0.5, 0.77), handL: V(0.2, 0.58, -0.3), bladeL: V(0.42, 0.62, 0.66), elbowR: V(0.6, 0.3, 0.3), elbowL: V(-0.3, -0.7, -0.5), flat: true }, // measured from the hips, like the slice itself
  scoop: { handR: V(0.38, 0.04, 0.28), bladeR: V(0.55, -0.3, 0.78), handL: V(0.17, 0.2, -0.34), bladeL: V(0.68, -0.3, 0.68), elbowR: V(0.6, 0.2, 0.5), elbowL: V(-0.5, -0.2, -0.4), flat: true }, // the same from below
  overFace: { handR: V(0.42, 0.84, 0), bladeR: V(0.3, 0.75, 0.6), handL: V(-0.1, 0.62, -0.46), bladeL: V(-0.25, 0.95, -0.1), flat: true }, pastKnees: { handL: V(-0.16, 0.2, -0.52), bladeL: V(0.45, 0, -0.9), flat: true },
  up: { handR: V(0.4, -0.02, 0.34), bladeR: V(0.72, -0.1, 0.7), handL: V(-0.4, -0.01, 0.33), bladeL: V(-0.72, -0.08, 0.7), elbowR: V(0.2, 0.2, 0.95), elbowL: V(-0.2, 0.2, 0.95), low: true }, // measured from the hips: however far she crouches, the hands stay low
};
// Both knees down, side by side, with the shins flat behind them.
const BESIDE = 0.45; // how far her middle stays from a wall beside her, as drawn. Her body stops at 0.25
const kneel = (q) => { q.footL.set(-0.2, -1.03, 0.19); q.footR.set(0.2, -1.03, 0.19); };
const swooping = (tilt, x) => smooth((Math.abs(tilt) - 0.3) / 0.45) * (1 - x); // the slants, between level and the X
// Where the arms and axes are at one moment of a cut. `tilt` is the way the blades travel (0 sideways, a quarter turn up
// or down for the X cuts, anything between is a slant) and `aim` how far up or down the whole swing points.
// A swing aimed steeply up or down levels out once it's past the middle, so it ends out in front and never wraps back over or under you.
const STEEP = 0.9, CHEST = 0.3, SHOULDER = 0.36, Z = V(0, 0, 1), X = V(1, 0, 0);
// The X is for steep flying. In between she's never held half in one and half in the other: past this slant the arms go over to the X in a moment, and back again a little below it.
const STEEPER = { on: 1.15, off: 1.0, time: 0.42 };
const swivel = (a, b, k) => { a = dir(a.clone()); b = dir(b.clone()); return a.applyQuaternion(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(a, b), k)); }; // turns one way into another at an even pace
function arc(e, tilt, aim, torso, level = 0, x = 0) {
  tilt -= 0.3 * Math.exp(-((tilt / 0.3) ** 2)); // a level cut still comes down a little, so you see the flat of the blades and it crosses the middle of what it cuts
  const g = 1 - smooth(e / 0.35), w = swooping(tilt, x), slant = clamp(tilt, -STEEP, STEEP), T = tilt < 0 ? DOWN : RISE, out = {}, point = aim * (1 - (tilt * aim < 0 ? 0.7 * clamp01(1 - Math.abs(tilt) / 1.1) : 0.76 + 0.08 * clamp01(Math.abs(tilt) / 1.1)) * smooth((e - 0.45) / 0.5)) * lerp(1, lerp(0.35, 1, smooth(e / 0.4)), x), about = (v, axis, a, y) => { v.y -= y; v.applyAxisAngle(axis, a); v.y += y; return v; };
  for (const s of ['L', 'R']) {
    const hand = about(CUT['hand' + s](e), Z, -slant, CHEST).lerp(T['hand' + s](e), x * (1 - g)), blade = dir(CUT['blade' + s](e)).applyAxisAngle(Z, -slant).lerp(dir(T['blade' + s](e)), x * (1 - g));
    if (level > 0) { hand.lerp(CROSS['hand' + s](e), level); blade.lerp(dir(CROSS['blade' + s](e)), level); const mid = 4 * level * (1 - level) * (1 - smooth(e / 0.4)); hand.z -= 0.5 * mid; blade.y += 1.3 * mid; } // from one to the other the hands go round in front
    if (s === 'L') { const over = 4 * x * (1 - x) * smooth((e - 0.3) / 0.3); hand.z -= 0.14 * over; hand.y += 0.05 * over; } // half an X still has one arm over the other
    out['hand' + s] = about(hand, X, point, SHOULDER); out['blade' + s] = dir(blade).applyAxisAngle(X, point);
    const into = (pose, k) => { if (k <= 0) return; out['hand' + s].lerp(torso(pose['hand' + s], pose), k); out['blade' + s] = swivel(out['blade' + s], torso(pose['blade' + s], pose), k); };
    into(tilt < 0 ? HELD.down : HELD.up, g * x); into(tilt < 0 ? HELD.swoop : HELD.scoop, g * w); const mid = tilt < 0 ? HELD.overFace : HELD.pastKnees; if (mid['hand' + s]) into(mid, g * 4 * x * (1 - x) * smooth(Math.abs(tilt) / 0.3)); // from a slant to the X the arms go round in front, not through her
  }
  return out;
}
function cut(q, e, y, pitch, lean, tilt = 0, aim = 0, level = 0, steep = 0) {
  const x = Math.max(steep, level), up = clamp(tilt / 1.4, -1, 1), chest = clamp01(e * 1.25), hand = (v) => V(v.x / 0.88, v.y + B.pelvis + y + 0.08, v.z / 0.9); // the body leads and the arms follow
  q.y = y; q.hips = 0.35; q.look = lerp(0.12, -0.05, e) * (1 - x); q.twist = lerp(-1.42, 0.9, chest) * (1 - 0.35 * Math.abs(up)) * (1 - x);
  // Going down the back arches and then folds over the cut. Going up you crouch over it and then open out.
  q.pitch = pitch - aim * 0.55 + (up < 0 ? lerp(0.62, -0.3, chest) * up : lerp(0.16, -0.62, chest) * up); q.roll = lerp(lean, -lean, chest) * (1 - x) - 0.28 * up * (1 - x) * lerp(1, 0.4, chest);
  const w = swooping(tilt, steep);
  const torso = (v, on = {}) => (on.flat ? v.clone() : spin(v, on.low ? 0 : -q.pitch, q.twist, q.roll)), now = arc(e, tilt, aim, torso, level, steep), a = arc(Math.max(0, e - 0.03), tilt, aim, torso, level, steep), b = arc(Math.min(1, e + lerp(lerp(0.17, 0.27, w), 0.03, smooth(e / 0.3))), tilt, aim, torso, level, steep), g = 1 - smooth(e / 0.35);
  for (const s of ['L', 'R']) {
    const tip = (o) => o['hand' + s].clone().addScaledVector(o['blade' + s], 0.9); q['edge' + s].copy(dir(tip(b).sub(tip(a)))); // the sharp side always faces the way it's about to go
    q['hand' + s].copy(hand(now['hand' + s])); q['blade' + s].copy(now['blade' + s]); q['elbow' + s].set(0, 0, 0);
    q['elbow' + s].lerp((tilt < 0 ? HELD.down : HELD.up)['elbow' + s], g * x).lerp((tilt < 0 ? HELD.swoop : HELD.scoop)['elbow' + s], g * w); if (x) q['elbow' + s].lerp(s === 'L' ? V(-1, 0.35, -0.35) : V(1, -0.5, 0.25), x * (1 - g)); // elbows stay out on their own sides while the forearms cross
  }
}
const copy = (q) => Object.fromEntries(Object.entries(q).map(([k, v]) => [k, v.clone ? v.clone() : v]));
// The same pose from the other side.
function flip(q) {
  for (const n of ['twist', 'roll', 'look', 'cock']) q[n] = -q[n];
  for (const n of ['hand', 'blade', 'foot', 'elbow', 'edge']) { const l = q[n + 'L'].clone(), r = q[n + 'R']; q[n + 'L'].set(-r.x, r.y, r.z); q[n + 'R'].set(-l.x, l.y, l.z); }
  return q;
}

// A burst: the shove throws your head and legs for a moment, then you ride it, braced. The chest and arms go straight to where they stay, and hold still.
// `tip` is how the whole body turns for it [forward or back, sideways]. Down is a dive, but only until you still see her back.
const TIP = { w: [-0.8, 0], up: [-0.28, 0], down: [-1.85, 0], s: [0.34, 0], d: [-0.1, -0.4], a: [-0.1, 0.4] };
// For each way: [thrown by the shove, in hold of it]. Sideways is drawn as a burst to the right.
const BRACE = {
  w: [{ head: -0.3, footL: [-0.17, -0.74, 0.58], footR: [0.17, -0.9, 0.4] },
    { pitch: 0.08, head: -0.42, handL: [-0.4, -0.04, 0.2], bladeL: [-0.3, -0.62, 0.78], footL: [-0.13, -0.6, 0.16], footR: [0.13, -0.95, 0.24] }],
  s: [{ head: 0.1, footL: [-0.15, -0.3, -0.92], footR: [0.15, -0.46, -0.86] },
    { pitch: 0.42, head: -0.12, handL: [-0.4, 0.14, -0.46], bladeL: [-0.42, 0.3, -0.9], footL: [-0.3, -0.62, -0.72], footR: [0.26, -0.88, -0.38] }],
  up: [{ head: -0.5, footL: [-0.08, -0.96, 0.32], footR: [0.08, -0.99, 0.24] },
    { pitch: -0.16, head: -0.44, handL: [-0.44, -0.14, 0.24], bladeL: [-0.4, -0.8, 0.45], footL: [-0.07, -0.97, 0.24], footR: [0.07, -1, 0.16] }],
  down: [{ head: -0.5, footL: [-0.08, -0.93, 0.26], footR: [0.08, -0.97, 0.16] },
    { pitch: 0.02, head: -0.42, handL: [-0.36, -0.1, 0.24], bladeL: [-0.24, -0.85, 0.46], footL: [-0.07, -0.97, 0.16], footR: [0.07, -0.99, 0.1] }],
  d: [{ look: -0.3, head: 0, footL: [-0.5, -0.76, 0.16], footR: [-0.3, -0.9, -0.04] },
    { pitch: 0.26, roll: -0.14, twist: 0.24, look: -0.24, head: -0.06, handL: [-0.54, 0.08, 0.08], bladeL: [-0.8, -0.45, 0.4], handR: [0.22, 0.12, -0.46], bladeR: [-0.35, 0.45, -0.85], footL: [-0.34, -0.72, 0.1], footR: [-0.16, -0.94, 0.02] }],
};
// A forward burst goes wherever you look, and a backward one straight away from there. `steep` is how far off level, from -1 straight down to 1 straight up: the more it climbs or dives, the more it's drawn as the burst that way.
const steepness = (dash) => ((dash.key === 'w' || dash.key === 's') && dash.d ? Math.asin(clamp(dash.d.y, -1, 1)) / (Math.PI / 2) : 0), blendTo = (steep) => smooth(Math.abs(steep));
const tipFor = (dash) => { const s = steepness(dash), to = TIP[s > 0 ? 'up' : 'down'], k = blendTo(s); return TIP[dash.key].map((a, i) => lerp(a, to[i], k)); };
function burstPose(q, dash, t) {
  const s = steepness(dash); wayPose(q, dash.key, t); if (Math.abs(s) < 0.02) return; const b = copy(q), k = blendTo(s); wayPose(b, s > 0 ? 'up' : 'down', t);
  for (const n of ['pitch', 'roll', 'twist', 'look', 'head']) q[n] = lerp(q[n], b[n], k); for (const n of ['handL', 'bladeL', 'footL', 'footR', 'handR', 'bladeR']) q[n].lerp(b[n], k);
}
function wayPose(q, key, t) {
  const [a, b] = BRACE[key === 'a' ? 'd' : key], hold = smooth((t - 0.07) / 0.2), mix = (n) => lerp(a[n] || 0, b[n] || 0, hold);
  q.toe = 1; q.hips = 0.3; q.y = 0; for (const n of ['pitch', 'roll', 'twist']) q[n] = b[n] || 0; for (const n of ['look', 'head']) q[n] = mix(n);
  for (const n of ['handL', 'bladeL', 'footL', 'footR', 'handR', 'bladeR']) { const of = (p) => (p[n] ? V(...p[n]) : V(...p[n.replace('R', 'L')]).multiply(V(-1, 1, 1))); q[n].copy(of(b)); if (/foot/.test(n)) q[n].copy(of(a)).lerp(of(b), hold); }
  if (key === 'a') flip(q);
}

// Held in a fist: arms pressed to her sides, axes flat along her legs. Each heave strains against the fingers.
function pinned(q, t, heave) {
  const kick = (at) => Math.max(0, Math.sin(t * 7 + at)); arms2(q, [0.25, -0.13, 0.03], [0.06, -0.98, 0.16]); q.elbowL.set(-0.2, 0, 0.6); q.elbowR.set(0.2, 0, 0.6);
  q.pitch = 0.04 - 0.2 * heave; q.roll = 0.07 * Math.sin(t * 4.1) * (1 - heave); q.twist = 0.1 * Math.sin(t * 3.3) * (1 - heave); q.hips = 0.4; q.head = 0.12 - 0.5 * heave; q.look = 0.3 * Math.sin(t * 2.3) * (1 - heave); q.y = 0.05 * heave;
  q.footL.set(-0.1, -0.95 + 0.16 * kick(0), 0.05 + 0.2 * kick(0)); q.footR.set(0.1, -0.95 + 0.16 * kick(Math.PI), 0.05 + 0.2 * kick(Math.PI)); q.toe = 0.8;
}
const arms2 = (q, hand, blade) => { q.handL.set(-hand[0], hand[1], hand[2]); q.handR.set(...hand); q.bladeL.set(-blade[0], blade[1], blade[2]); q.bladeR.set(...blade); };

// Taking the hand off: the right arm goes up and out, turns the axe over behind her head, and comes straight down through the wrist.
// Times are seconds since the last heave. The blow is drawn a little early, since the arm follows its pose a few frames late. The other arm balances. Mirrored when it is the left.
const CLEAVE = [
  [0, { pitch: -0.1, twist: 0, head: 0, hand: [0.26, -0.1, 0.02], blade: [0.1, -0.95, 0.2], off: [-0.26, -0.1, 0.02], offBlade: [-0.1, -0.95, 0.2], footL: [-0.1, -0.95, 0.05], footR: [0.1, -0.95, 0.05] }],
  [0.11, { pitch: -0.1, twist: -0.22, head: 0.02, hand: [0.56, 0.5, -0.24], blade: [0.5, 0.85, -0.1], off: [-0.46, 0.1, -0.22], offBlade: [-0.7, -0.1, -0.7], footL: [-0.17, -0.8, -0.24], footR: [0.17, -0.86, 0.22] }],
  [0.22, { pitch: -0.16, twist: -0.34, head: 0.16, hand: [0.36, 0.84, -0.06], blade: [-0.12, 0.05, 1], off: [-0.44, 0.24, -0.4], offBlade: [-0.55, 0.1, -0.83], footL: [-0.2, -0.93, -0.26], footR: [0.2, -0.95, 0.26] }],
  [CHOP.hit - 0.05, { pitch: 0.62, twist: 0.2, head: 0.05, hand: [0.1, 0.2, -0.62], blade: [-0.08, -0.62, -0.78], off: [-0.46, 0.02, 0.06], offBlade: [-0.7, -0.4, 0.5], footL: [-0.2, -0.93, -0.3], footR: [0.2, -0.93, 0.3] }],
  [CHOP.hit + 0.04, { pitch: 0.78, twist: 0.34, head: 0, hand: [-0.06, -0.14, -0.46], blade: [-0.32, -0.94, 0.05], off: [-0.5, 0.06, 0.14], offBlade: [-0.75, -0.3, 0.55], footL: [-0.18, -0.9, -0.24], footR: [0.18, -0.93, 0.3] }],
  [CHOP.hit + CHOP.after, { pitch: 0.24, twist: 0.08, head: 0.05, hand: [0.34, -0.02, -0.2], blade: [0.3, -0.7, -0.6], off: [-0.46, 0.08, -0.02], offBlade: [-0.6, -0.6, -0.3], footL: [-0.15, -0.7, -0.2], footR: [0.15, -0.88, 0.22] }],
];
function cleave(q, t, arm) {
  let i = 0; while (i < CLEAVE.length - 2 && t > CLEAVE[i + 1][0]) i++; const [t0, a] = CLEAVE[i], [t1, b] = CLEAVE[i + 1], u = clamp01((t - t0) / (t1 - t0)), k = i === 2 ? u ** 1.7 : i === 3 ? 1 - (1 - u) ** 1.8 : smooth(u), way = { hand: 'handR', blade: 'bladeR', off: 'handL', offBlade: 'bladeL', footL: 'footL', footR: 'footR' };
  for (const n of ['pitch', 'twist', 'head']) q[n] = lerp(a[n], b[n], k); q.hips = 0.4; q.roll = 0; q.look = 0; q.y = 0; q.toe = 0.3; for (const n in way) q[way[n]].copy(V(...a[n]).lerp(V(...b[n]), k));
  if (i === 2) { const over = Math.sin(Math.PI * k); q.handR.add(V(0, 0.16 * over, -0.12 * over)); q.bladeR.add(V(0.05, 0.9 * over, 0)); } // over the top, not through her head
  if (i === 1) q.bladeR.add(V(0.25, 0.35, 0).multiplyScalar(Math.sin(Math.PI * k)));
  q.edgeR.set(0, -0.7, -0.7); if (arm < 0) flip(q);
}


const facing = (to, edge) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), to, edge.clone().negate().addScaledVector(to, edge.dot(to)).add(V(0.001, 0.002, 0.003)))); // an axe pointing one way with its sharp side another

// After the last fight her blade arm stands on its head in the ice in front of her, and her left axe hangs at her hip: where the
// grip is (feet at -1), which way the head points and which way the edge faces. `p.plant` is how much lower the ice is there than under her boots.
export const PLANTED = { at: V(0, -0.1, -0.3), way: V(0, -1, 0), edge: V(1, 0, 0) }, HUNG = { at: V(-0.24, -0.62, 0.36), way: V(0.02, 0.8, -0.55), edge: V(0, -0.55, -0.8) };

const EMPTY = new THREE.BufferGeometry();
const mix = (q, u, k) => { for (const n in u) if (u[n] && u[n].isVector3) q[n].lerp(u[n], k); else if (typeof u[n] === 'number') q[n] = lerp(q[n] || 0, u[n], k); };
const UP3 = V(0, 1, 0);
// Mike, with a drawing of a thrower in a deep lunge: "hold like this for a moment after throwing". All of it, and the end of that, when she comes out of it (s).
const THROW = 0.95, EASED = 0.25, FLUNG = 0.92, WHIP = 2.5;
export class PlayerArt {
  constructor(scene) {
    shared = shared || build(); this.scene = scene; this.elbows = { at: {}, pull: {}, most: 0, grip: {}, rate: null }; this.pose = rest(); this.phase = 0; this.windup = 0; this.cocked = [-1, -1]; this.ready = false; this.swing = -1; this.turn = 1;
    this.body = new Body(shared.geometry, poly({ rim: 0.5 }), PLAYER_PARTS, shared.bind); this.group = this.body.group; scene.add(this.group);
    const c = shared.bind; this.blades = [hatchet(), closedAxe()]; this.whole = this.blades[1].geometry; this.fan = foldingAxe(); this.fan.visible = false; this.blades[1].add(this.fan); this.open = 0; this.group.add(...this.blades); this.glow = new Glow(this.blades);
    this.belt = new RuneBelt(this, c.pelvis.clone());
    { const s = 'LR'[HANDS.hook], a = c['elbow' + s], out = c['wrist' + s].clone().sub(a), long = out.length() + 0.05, m = forearm(long); out.normalize(); m.quaternion.setFromUnitVectors(V(0, 0, -1), out); this.body.attach('foreArm' + s, m, a.clone().addScaledVector(out, long)); }
    this.ropes = [0, 1].map(() => ({ on: 0, way: null, out: false })); this.brace = { k: 0, t: 0, on: 0, sway: 0, phase: 0, foot: [0, 0], hit: [null, null], far: [0.78, 0.78], n: V(0, 0, 1), was: 0.72 }; this.hang = new THREE.Quaternion(); this.hung = null; this.shove = [V(), V()]; this.sides = [0, 0];
    this.raven = new Raven(this);
    this.strands = new Strands(this.body); // the ends of her scarf, and her braid
    this.thin = new Thin(this.group); this.struck = new Struck(this.thin.parts);
    this.lean = V(); this.aside = V(); this.tip = V(); this.tips = [V(), V()]; this.hands = [V(), V()]; this.apart = [V(), V()];
  }

  steepen(tilt, dt, cutting) {
    const now = !this.windup; if (!cutting || now) this.steep = Math.abs(tilt) > (this.steep && !now ? STEEPER.off : STEEPER.on);
    this.steeped = now ? +this.steep : clamp(this.steeped + (cutting ? 0 : this.steep ? 1 : -1) * dt / STEEPER.time, 0, 1); return smooth(this.steeped);
  }
  // Running along a wall, the arm next to it is straight and trails behind her, with her knuckles on the boards and the axe in line with it. Mike: "your hand is dragging behind you with your arm straight", "touching the wall but not inside of it".
  // The boards stand out from the wall by up to a third of a meter and go by too fast to follow, so her hand rides on the ones that stand out furthest around it (boards.js).
  // Whatever she does next to a wall, a roof or a post, her hands, elbows, boots and axes stay out of it: a hand that would go in moves out, and an axe turns away about the hand that holds it, and takes the hand along when that isn't enough. Only as drawn.
  // `own` is where the hands were going, and `again` works the joints out anew.
  // `kept` is how far each is moved out, in meters, and how each axe is turned: around which way, by how much.
  clearOf(p, j, shown, own, dt, again) {
    const K = this.kept ||= { hand: [V(), V()], blade: [V(), V()], foot: [V(), V()], body: [V()] }, pos0 = this.group.position.clone(), back = this.group.quaternion.clone().invert(), W = (v) => v.clone().applyQuaternion(this.group.quaternion).add(this.group.position), fade = Math.exp(-9 * dt), last = ['hand', 'blade', 'foot', 'body'].flatMap((n) => K[n].map((v) => v.clone())); for (const n of ['hand', 'blade', 'foot', 'body']) for (const v of K[n]) v.multiplyScalar(v.lengthSq() < 1e-6 ? 0 : fade);
    // In a spot too tight for that she draws the axe in against her instead, and lets it out again a moment later.
    const tuck = this.tucked ||= [{ k: 0, wait: 0 }, { k: 0, wait: 0 }], bad = [0, 0], loose = { L: own.L.clone(), R: own.R.clone() };
    for (const [i, s, x] of [[0, 'L', -1], [1, 'R', 1]]) { const t = tuck[i], cut = this.cutting ? 0.5 : 1; t.wait = Math.max(0, t.wait - dt); if (!t.wait) t.k = Math.max(0, t.k - 3 * dt); if (!t.k) continue; const k = smooth(t.k) * cut, up = V(x * 0.12, B.spine - 0.12, -0.34).applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(-shown.pitch, shown.twist, shown.roll, 'YXZ'))).add(V(0, B.pelvis + shown.y, 0)); own[s] = loose[s].lerp(V(up.x / 0.88, up.y + 0.08, up.z / 0.9), k); shown['blade' + s] = swivel(shown['blade' + s], V(x * 0.1, 0.9, -0.3), k); }
    const base = { L: shown.bladeL.clone(), R: shown.bladeR.clone(), footL: shown.footL.clone(), footR: shown.footR.clone() }, set = () => { for (const [i, s] of [[0, 'L'], [1, 'R']]) { const v = K.hand[i]; shown['hand' + s] = own[s].clone().add(V(v.x / 0.88, v.y, v.z / 0.9)); { const w = K.blade[i], l = w.length(); shown['blade' + s] = dir(base[s].clone()); if (l > 1e-4) shown['blade' + s].applyAxisAngle(w.clone().divideScalar(l), l); } shown['foot' + s] = base['foot' + s].clone().add(K.foot[i]); } return again(); };
    const floor = p.grounded && !p.victor && !p.landing && !p.jump ? pos0.y - 1.02 : -99;
    const deep = (from, to, spare) => { const under = floor - to.y; if (under > 0.004) return { floor: true, by: under, n: V(0, 1, 0).applyQuaternion(back) }; const d = to.clone().sub(from), l = d.length(); if (l < 1e-3) return null; const at = this.boards.hit(from, d.divideScalar(l), l + spare); if (at === null) return null; const n = this.boards.n, in_ = (l + spare - at) * -d.dot(n); return in_ > 0.004 ? { by: in_, n: n.clone().applyQuaternion(back) } : null; };
    if (tuck[0].k || tuck[1].k || [...K.hand, ...K.blade, ...K.foot].some((v) => v.lengthSq())) j = set(); this.group.position.copy(pos0).add(K.body[0]);
    const all = [...K.hand, ...K.blade, ...K.foot, ...K.body]; let least = Infinity, best = null; // stuck between two walls it can't get clear of both, so it keeps the best it had
    for (let round = 0; round <= 8; round++) {
      let moved = false, sum = 0; if (round === 8 && best) { all.forEach((v, i) => v.copy(best[i])); this.group.position.copy(pos0).add(K.body[0]); j = set(); break; } const was = all.map((v) => v.clone()); { let worst = null; const at = pos0.clone().addScaledVector(V(0, 1, 0), -0.1); for (const n of ['kneeL', 'kneeR', 'pelvis', 'chest', 'skullAt']) { const d = deep(at, W(j[n]), n === 'skullAt' ? 0.14 : n[0] === 'k' ? 0.06 : 0.1); if (d && (!worst || d.by > worst.by)) worst = d; } if (worst) { sum += worst.by; K.body[0].addScaledVector(worst.n.applyQuaternion(this.group.quaternion), worst.by).clampLength(0, 0.5); this.group.position.copy(pos0).add(K.body[0]); moved = true; } }
      const mid = W(j.chest.clone().lerp(j.waist, 0.4));
      for (const [i, s] of [[0, 'L'], [1, 'R']]) {
        let worst = null; for (const [a, n] of [['knee', 'ankle'], ['ankle', 'toe']]) { const d = deep(W(j[a + s]), W(j[n + s]), 0.05); if (d && !d.floor && (!worst || d.by > worst.by)) worst = d; } if (worst) { sum += worst.by; K.foot[i].addScaledVector(worst.n, worst.by).clampLength(0, 0.6); moved = true; } if (this.ropes[i].out) continue;
        worst = null; for (const [a, n, r] of [['', 'elbow', 0.05], ['elbow', 'wrist', 0.045], ['wrist', 'knuckle', 0.05]]) { const d = deep(a ? W(j[a + s]) : W(j['shoulder' + s]).lerp(mid, 0.3), W(j[n + s]), r); if (d && (!worst || d.by > worst.by)) worst = d; }
        if (worst) { sum += worst.by; K.hand[i].addScaledVector(worst.n, worst.by).clampLength(0, 0.7); moved = true; continue; }
        if (i === HANDS.hook && !this.blades[i].visible && !this.fan.visible) continue; const grip = j['grip' + s], turn = facing(j['haft' + s], j['edge' + s]).slerp(facing(dir(j['wrist' + s].clone().sub(j['elbow' + s])), j['edge' + s]), smooth(this.ropes[i].line || 0)), from = W(j['wrist' + s].clone().lerp(j['shoulder' + s], 0.3)); let far = 1; for (const c of [V(0, 0, -0.35), V(0, 0, -0.65), ...AXE_ENDS[i], V(0, -0.23, -0.95)]) { const to = c.clone().applyQuaternion(turn), at = W(to.clone().add(grip)), d = deep(from, at, 0.012); if (d && (!worst || d.by > worst.by)) { worst = d; far = c.length(); } }
        if (!worst && !bad[i]) { const d = deep(W(grip), W(V(0, 0, -0.93).applyQuaternion(turn).add(grip)), 0); if (d && !d.floor) bad[i] = d.by; } // something between her and the axe
        if (worst && round > 5) bad[i] = Math.max(bad[i], worst.by); if (worst) { sum += worst.by; K.blade[i].addScaledVector(j['haft' + s].clone().cross(worst.n), worst.by / far * (round > 2 ? 0.5 : 1)).clampLength(0, 1.6); K.hand[i].addScaledVector(worst.n, worst.by * (round > 2 ? 0.8 : 0.25)).clampLength(0, 0.7); moved = true; }
      }
      if (!moved) break; if (sum < least) { least = sum; best = was; } j = set();
    }
    tuck.forEach((t, i) => { if (bad[i] > 0.03) { t.k = Math.min(1, t.k + 14 * dt); t.wait = 0.25; } });
    // It goes out of a wall at once, but turning straight back it's no faster than an arm could, or she'd shake between two ways out of a tight spot.
    let slow = false; ['hand', 'blade', 'foot', 'body'].flatMap((name) => K[name].map((v) => [v, (name === 'blade' ? 18 : 7) * dt])).forEach(([v, most], i) => { const by = v.clone().sub(last[i]), l = by.length(), went = (K.went ||= [])[i]; K.went[i] = by; if (l > most && went && went.dot(by) < 0) { v.copy(last[i]).addScaledVector(by, most / l); slow = true; } }); if (slow) { this.group.position.copy(pos0).add(K.body[0]); j = set(); }
    return j;
  }
  // Eaves stick out over the walls and she isn't solid with them, so shooting up past one she'd go through the wood. She's drawn swinging out round it: how far, along the wall's normal. Nothing about how she moves changes.
  roundEave(p, pos, dt) {
    const E = this.eave ||= { off: 0, n: V(), left: 9 }, w = p.wallRun || p.wallSlide, up = p.vel.y; if (w && p.wallNormal) { E.n.copy(p.wallNormal).setY(0).normalize(); E.left = 0; } else E.left += dt;
    let want = 0; if (this.boards && dt && up > 4 && E.left < 1.2 && !p.grounded && !p.grabbed && !p.stun) {
      const side = V(-E.n.z, 0, E.n.x), lead = up * 0.18, low = pos.y - 1.2, tall = 2.2 + lead, clear = (d) => [[0, 0], [-0.3, 0], [0.3, 0], [0, 0.32], [0, -0.5]].every(([x, z]) => { const at = pos.clone().addScaledVector(E.n, d + z).addScaledVector(side, x).setY(low); return this.boards.hit(at, UP3, tall) === null; });
      if (!clear(0)) { for (want = 0.2; want < 3.4 && !clear(want); want += 0.2); if (want >= 3.4) want = 0; }
    }
    const by = want - E.off; E.off += Math.sign(by) * Math.min(Math.abs(by), (by > 0 ? 5 + up * 0.6 : 5) * dt); return E.n.clone().multiplyScalar(E.off);
  }
  // Her boots land on those boards too, not in them.
  boots(n, shown, dt) {
    const inv = this.group.quaternion.clone().invert(), out = n.clone().setY(0).normalize(), own = out.clone().applyQuaternion(inv), lift = this.lifted ||= { L: 0, R: 0 };
    for (const s of ['L', 'R']) { const f = shown['foot' + s], at = f.clone().add(V(0, 0.08, 0)).applyQuaternion(this.group.quaternion).add(this.group.position), d = this.boards.hit(at.addScaledVector(out, 0.7), out.clone().negate(), 0.8); lift[s] = Math.max(d === null ? 0 : 0.8 - d, lift[s] - 2.5 * dt, 0); if (lift[s]) shown['foot' + s] = f.clone().addScaledVector(own, lift[s]); }
  }
  trail(p, { on, side, climb, shown, chest, hips, rot, pos }, dt) {
    const o = this.dragging ||= { k: 0, off: 0, side: 1, n: V(1, 0, 0), way: V(0, 0, -1) }; if (on) { const n = o.n.copy(p.wallNormal).setY(0).normalize(), v = p.wallRun && p.wallRun.way || p.vel; if (o.side !== side && side) { o.side = side; o.k = 0; } o.way.copy(v).addScaledVector(n, -v.dot(n)); if (o.way.lengthSq() > 0.01) o.way.normalize(); }
    const i = o.side > 0 ? 1 : 0, s = 'LR'[i], roped = this.ropes[i].on; o.k = clamp01(o.k + (on ? dt / 0.12 : -dt / 0.15)); const k = smooth(o.k) * (1 - smooth(climb)) * (1 - smooth(roped)); if (k <= 0) { if (!o.k) o.off = 0; return; }
    const from = V(o.side * B.shoulder, B.spine - 0.035, 0).applyQuaternion(chest).add(hips).applyQuaternion(rot).add(pos), into = o.n.clone().negate(), palm = i === HANDS.hook ? 0.075 : 0.06, back = o.way.clone().multiplyScalar(-1), low = V(0, -1, 0).addScaledVector(back, back.y).normalize();
    let far = null; for (let q = 0; q < 6; q++) { const at = from.clone().addScaledVector(back, q * 0.3 - 0.1).addScaledVector(low, 0.12 + q * 0.09), base = at.addScaledVector(o.n, 0.6), d = this.boards ? this.boards.hit(base, into, 1.8) : p.world ? p.world.raycast(base, into, 1.8, OBSTACLE)?.dist ?? null : null; if (d !== null && (far === null || d - 0.6 < far)) far = d - 0.6; }
    const want = far === null ? 0.1 : far - palm; o.off = o.off ? Math.min(want, lerp(o.off, want, 1 - Math.exp(-9 * dt))) : want; // out at once for a board that stands further out, and back in slowly
    const long = B.upperArm + B.foreArm - 0.006, out = clamp(o.off, -0.3, long * 0.8), way = back.clone().multiplyScalar(0.84).addScaledVector(low, 0.54).normalize().multiplyScalar(Math.sqrt(long * long - out * out)).addScaledVector(into, out), inv = rot.clone().invert(), at = from.clone().add(way).sub(pos).applyQuaternion(inv), dirTo = (v) => dir(v.applyQuaternion(inv));
    shown['hand' + s] = shown['hand' + s].clone().lerp(V(at.x / 0.88, at.y + 0.08, at.z / 0.9), k); shown['elbow' + s] = shown['elbow' + s].clone().lerp(dirTo(o.n.clone().multiplyScalar(0.6).addScaledVector(low, -0.8)), k);
    shown['blade' + s] = dir(shown['blade' + s].clone().lerp(dirTo(back.clone().multiplyScalar(0.84).addScaledVector(low, 0.54).normalize().addScaledVector(o.n, 0.02)), k)); shown['edge' + s] = dir(shown['edge' + s].clone().lerp(dirTo(low.clone().multiplyScalar(0.84).addScaledVector(back, -0.54)), k)); // the flat of the axe lies along the wall
  }
  // Running on a wall she can go any way: along it, straight up, over the top of a swing and back. `turn` is that way as an angle on the wall, 0 to her right as she faces it, a quarter turn straight up.
  // She faces along the wall when she runs along it and the wall itself when she climbs, turning smoothly through everything between, and her body tips toward where she's going and toward the hook that swings her.
  onWall(p, wr, rot, dt) {
    const o = this.wallway ||= { k: 0, turn: 0, side: 1, tip: 0, q: new THREE.Quaternion() }, n = wr && p.wallNormal && V(p.wallNormal.x, 0, p.wallNormal.z).normalize(); let climb = 0;
    if (wr) {
      const right = V(-n.z, 0, n.x).negate(), way = wr.way || p.vel, h = way.dot(right), v = way.y, aim = (wr.way || wr.kind === 'side') && Math.hypot(h, v) > (wr.way ? 0.01 : 2) ? Math.atan2(v, h) : wr.kind === 'up' ? Math.PI / 2 : wr.side > 0 ? Math.PI : 0, off = Math.atan2(Math.sin(aim - o.turn), Math.cos(aim - o.turn));
      const by = o.on ? off * (1 - Math.exp(-15 * dt)) : off; o.turn += by; if (dt) o.rate = lerp(o.on ? o.rate || 0 : 0, o.on ? clamp(by / dt, -9, 9) : 0, 1 - Math.exp(-14 * dt)); o.on = true; const c = Math.cos(o.turn), up = Math.sin(o.turn); const drop = smooth((-up - 0.72) / 0.24); climb = Math.max(smooth((up - 0.3) / 0.62), drop); // straight down she faces the wall again, as she does when she slides
       if (Math.abs(c) > 0.12) o.side = c > 0 ? -1 : 1;
      const face = right.clone().multiplyScalar(up < 0 ? clamp(c * 3, -1, 1) : c).addScaledVector(n, -Math.max(0, up) * smooth(up / 0.5) - drop).normalize();
      let tip = up < 0 ? clamp(c * 3, -1, 1) * (1 - drop) * Math.min(1.05, Math.asin(-up) * 0.9) : 0.42 * Math.sin(2 * o.turn);
      // Turning, she banks into it like a runner on a curve. Swinging round her hook she hangs off the rope: her head toward it, her feet out on the wall.
      const hook = p.hooks[0], d = hook && hook.state === 'attached' && dir(hook.target.clone().sub(p.pos)), soon = d && wr.way ? 0.85 * smooth((0.45 - d.dot(wr.way)) / 0.4) * smooth((d.y - 0.25) / 0.3) : 0; /* already as she passes under it */ o.swing = lerp(o.swing || 0, wr.swing ? 1 : soon, 1 - Math.exp(-(wr.swing ? 22 : 14) * dt)); if (up > 0) tip = lerp(tip, 0, Math.min(1, Math.abs(o.rate) / 5)) - clamp(o.rate * 0.1, -0.62, 0.62) * (1 - o.swing);
      if (d) { const over = d.dot(right), at = Math.atan2(Math.abs(over), d.y); tip = lerp(tip + over * (0.2 + 0.5 * climb), Math.sign(over) * Math.min(at, 1.7 * smooth((Math.PI - at) / 1.5)), o.swing); } // `at`: how far round from straight up the rope pulls. Past level she's over on her side, and she comes upright again as the hook goes under her
      const most = lerp(1.1, 1.7, o.swing); o.tip = lerp(o.tip, clamp(tip, -most, most), 1 - Math.exp(-lerp(12, 45, o.swing) * dt));
      o.q.setFromAxisAngle(n, -o.tip).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.atan2(-face.x, -face.z)));
    } else { o.on = false; o.swing = 0; o.tip *= Math.exp(-10 * dt); }
    o.k = lerp(o.k, wr ? 1 : 0, 1 - Math.exp(-(wr ? 18 : 14) * dt)); if (o.k < 0.004) o.k = 0; if (o.k) rot.slerp(o.q, o.k); return { side: wr ? o.side : 0, climb };
  }
  spring(k, kind) { this.sprung = { t: 0, k: Math.min(1, k), kind, odd: this.leapFoot = !this.leapFoot }; } // she has just jumped off something, this hard
  // Frozen in the ice, the axes go dark: she holds still, and so does everything on her.
  chill(dt) { this.struck.update(dt); const none = [false, false], q = this.group.quaternion; this.glow.update(dt, none, q); }
  update(her, alpha, dt) {
    this.alpha = alpha;
    const p = onFoot(her), pos = p.prevPos.clone().lerp(p.pos, alpha), rot = p.prevRot.clone().slerp(p.rot, alpha);
    // The whole body tips on walls and turns over in a backflip. The poses below are drawn inside that.
    // On the ground close beside a wall she keeps a little off it, so her shoulder, arm and axe on that side stay out of the wood. Mike: "you're walking right alongside a wall, your arm just kind of clips into the wall."
    { const off = this.aside, want = V(), fwd = V(0, 0, -1).applyQuaternion(rot).setY(0); if (p.world && p.grounded && !p.grabbed && !p.wallRun && !p.sliding && fwd.lengthSq() > 0.01) { fwd.normalize(); const right = V(-fwd.z, 0, fwd.x); for (const [x, z] of [[1, 0], [-1, 0], [0.7, 0.7], [-0.7, 0.7], [0.8, -0.6], [-0.8, -0.6]]) for (const y of [-0.3, 0.35]) { const way = right.clone().multiplyScalar(x).addScaledVector(fwd, z).normalize(), hit = p.world.raycast(pos.clone().setY(pos.y + y), way, BESIDE, OBSTACLE); if (!hit || Math.abs(hit.normal.y) > 0.3) continue; const n = V(hit.normal.x, 0, hit.normal.z).normalize(), near = -way.dot(n) * hit.dist, more = BESIDE - near - want.dot(n); if (more > 0) want.addScaledVector(n, more); } } off.lerp(want, 1 - Math.exp(-14 * dt)); if (off.lengthSq() > 1e-6) pos.add(off); }
    const onWall = p.wallRun || p.skim, wall = p.wall || (p.skim ? 1 : 0), wr = !p.grabbed && !p.grounded && onWall, run_ = this.onWall(p, wr, rot, dt), side = run_.side, climb = run_.climb, flipping = !p.grabbed && p.flip ? clamp01((p.flip.t + (alpha - 1) * TICK) / p.flip.time) : -1, kick = !p.grabbed && !p.flip && p.kick ? clamp01(p.kick.t / p.kick.time) : -1;
    const sliding = !p.grabbed && !!p.wallSlide; this.across = lerp(this.across || 0, sliding ? sideways(p.wallSlide) : 0, 1 - Math.exp(-12 * dt)); if (!sliding) this.near = 0; else if (Math.abs(this.across) > 0.1 || !this.near) this.near = this.across > 0.02 ? -1 : this.across < -0.02 ? 1 : -1; // which way she slides along it, and which side of her is on the wall: 1 is her right
    const lean = this.lean, ease = 1 - Math.exp(-13 * dt); lean.z = lerp(lean.z, (side * (1 - climb) - (sliding ? this.across : 0)) * 0.46, ease); lean.x = lerp(lean.x, climb * CLIMB.lean, ease); 
    // The backflip whips round and is upright again before it's over, so she opens out of it ready. Cut short, she snaps the rest of the way round, or back if she'd barely begun.
    const spun = clamp01(flipping / 0.84), turned = this.turned || 0; const slung = flipping >= 0 && p.flip.slam, line = slung && p.flip.ground ? LAND.jump.straight : 0.2, whip = slung ? clamp01((p.flip.t + (alpha - 1) * TICK - line) / 0.45) : 0; if (slung && this.turned !== undefined && p.flip.t <= 2 * TICK) this.tipped = p.flip.ground ? 0.02 : 0.25; /* off a slam she starts flat out from the wall, or upright off the ground, lines up with the way she flies, holds it, and only then whips over */ if (slung) this.tipped = lerp(this.tipped ?? 0.25, clamp(Math.atan2(flat(p.vel).dot(p.flip.n), Math.max(0.1, p.vel.y)) / (Math.PI * 2), p.flip.ground ? 0.04 : 0.1, 0.25), whip > 0 && !p.flip.spin ? 0 : 1 - Math.exp(-14 * dt)); this.turned = slung && p.flip.spin ? this.tipped * (1 - smooth((whip - 0.7) / 0.3)) : slung ? lerp(this.tipped, 1, 0.3 * whip + 0.7 * smooth(whip)) : flipping >= 0 ? 0.45 * spun + 0.55 * smooth(spun) : turned ? (turned > 0.3 ? Math.min(1, turned + dt * Math.max(2.4, 14 * (1 - turned))) % 1 : Math.max(0, turned - dt * 5)) : 0; if (flipping >= 0) this.front = !!p.flip.front; const over = this.turned * Math.PI * (this.front ? -2 : 2); // `front`: over the top of a wall she goes forward, head first
    // Knocked down: thrown head over heels, then flat in the snow, then up again.
    if (!p.landing) this.slam = 0; const st = !p.grabbed && p.stun; let rise = 0;
    rot.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(lean.x + (this.round ? 0 : over) , 0, lean.z, 'XYZ')));
    if (st) { // limp from the blow until she gets up, or has control again in the air
      if (!this.limp) this.limp = { doll: new Limp(p, rot, pos, this.joints), out: 0 }; const { doll } = this.limp; doll.update(p, pos, this.joints, st.down, dt); rise = st.down ? rising(st) : 0; this.limp.out = 0; rot.copy(doll.q.clone().slerp(rot, rise)); pos.y -= doll.low * (1 - rise); this.limp.left = rise;
    } else if (this.limp) { const m = this.limp; m.out += dt; const k = lerp(m.left || 0, 1, smooth(m.out / 0.2)); rot.copy(m.doll.q.clone().slerp(rot, k)); pos.y -= m.doll.low * (1 - k); if (m.out >= 0.2 || p.grabbed) this.limp = null; }
    if (flipping >= 0) this.round = p.flip.ground ? V(p.flip.n.z, 0, -p.flip.n.x).applyQuaternion(rot.clone().invert()).normalize() : null; if (this.round && over) rot.multiply(new THREE.Quaternion().setFromAxisAngle(this.round, over)); // off the ground she goes over the way she's thrown: forward, back or to a side
    if (slung && p.flip.spin) this.twirl = TWIRL * (0.35 * whip + 0.65 * smooth(whip)) % 1; else if (this.twirl) { const left = this.twirl > 0.5 ? 1 - this.twirl : this.twirl, d = Math.min(left, dt * 6); this.twirl = left - d < 0.001 ? 0 : this.twirl + (this.twirl > 0.5 ? d : -d); } if (this.twirl) rot.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), this.twirl * Math.PI * 2)); // almost straight off, she spins round her own length instead, and cut short she comes round the short way
    const slicing = p.attacking || this.swing >= 0, winding = !slicing && (p.primed || p.heldSlash), dash = !p.grabbed && !p.grounded && !wall && !p.evade && p.dash ? p.dash : null, dashing = dash && dash.t + (alpha - 1) * TICK, chop = p.grabbed ? p.grabbed.chop : p.chop, chopping = chop ? chop.t + (alpha - 1) * TICK : -1;
    const land = p.grounded || dash && (dash.key === 'down' || (dash.key === 'w' || dash.key === 's') && dash.rise < -0.5) && p.height < 1.2 + p.speed * 0.14, tipTo = dash && dashing < BURST.hold && !slicing && !land ? tipFor(dash).map((a) => a * (winding ? 0.55 : 1)) : [0, 0], tip = this.tip, snap = 1 - Math.exp(-(p.grounded ? 38 : tipTo[0] || tipTo[1] || land ? 26 : slicing ? 24 : 9) * dt); // feet under you before you hit the ground
    tip.x = lerp(tip.x, tipTo[0], snap); tip.z = lerp(tip.z, tipTo[1], snap); if (Math.abs(tip.x) + Math.abs(tip.z) > 0.002) rot.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(tip.x, 0, tip.z, 'ZXY')));
    // Hanging from her rope: which hand is on it, which way it goes, and how the body turns to suit. By hand, 0 left and 1 right, though only the right one has a hook.
    const loose = p.grabbed || st || flipping >= 0 || chop || this.dropTo, roped = this.ropes.map((r, i) => { const h = !loose && i === HANDS.hook && p.hooks && p.hooks[0]; return !!h && !!h.target && (h.state === 'attached' || h.state === 'flying') && !(p.attacking && p.cutHands && p.cutHands[i]); }), hung = roped.some(Boolean);
    // At rest by her hook (see player.js) she braces: hips back, feet on the wall, one hand on the hook. Where a foot has no wall in front of it, that leg hangs, and with neither she dangles by a straight arm, swaying a little from side to side.
    { const b = this.brace, h = hung && p.rest ? p.hooks[0] : null, ease = (r) => 1 - Math.exp(-r * dt); b.k = lerp(b.k, h ? 1 : 0, ease(h ? 13 : 12)); if (b.k < 0.002 && !h) b.k = 0;
      if (h) { // what's in front of each foot there
        const beam = Math.abs(h.normal.y) > 0.6, n = dir(beam ? V(0, 0, 1).applyQuaternion(p.rot).setY(0) : V(h.normal.x, 0, h.normal.z)); b.n = n; this.wallward = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.atan2(n.x, n.z));
        b.hit = beam ? [null, null] : p.world ? footing(p.world, p.rest, n, h.giant ? OBSTACLE | GIANT : undefined) : [0.78, 0.78]; b.hit.forEach((d, i) => { if (d !== null) b.far[i] = d; });
      }
      for (const i of [0, 1]) b.foot[i] = lerp(b.foot[i], b.hit[i] !== null ? b.k : 0, ease(14));
      b.t = h && b.k > 0.5 ? b.t + dt : 0; b.on = b.k ? Math.min(1, Math.max(...b.foot) / b.k) : 0; if (b.k) rot.slerp(this.wallward, b.k);
      const free = b.k * (1 - b.on); b.sway = free * smooth(b.t / 0.6) * (0.12 + 0.1 * Math.exp(-0.9 * b.t)); b.phase = b.t * 2.7; // like a pendulum along the wall, never toward it, wide at first as her arm goes tight
      if (h && b.sway) { const ring = ropeRing(seated(h)), turn = new THREE.Quaternion().setFromAxisAngle(b.n, Math.sin(b.phase) * b.sway); pos.sub(ring).applyQuaternion(turn).add(ring); rot.premultiply(turn); } }
    // Slammed head-on into a wall: she takes it like the ground, crouched against it with her back out over the street and her face up the wall.
    { const b = this.slab ||= { k: 0, n: V(0, 0, 1), d: 0.6 }, on = !!p.slammed && !p.grabbed && !st; b.out ||= 0; if (slung) b.k = 0; if (on) { b.n.copy(p.slammed.n).setY(0).normalize(); const hit = p.world && p.world.raycast(pos, b.n.clone().negate(), 1.6); b.d = hit ? hit.dist : 0.6; }
      b.k = lerp(b.k, on ? 1 : 0, 1 - Math.exp(-(on ? 30 : 13) * dt)); if (b.k < 0.004) b.k = 0; if (b.k) { rot.slerp(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, -1, 0).cross(b.n).negate(), b.n, V(0, -1, 0))), b.k); } b.out = lerp(b.out, on ? b.k : 0, slung ? 1 - Math.exp(-13 * dt) : 1); if (!slung) b.out = b.k; if (b.out > 0.004) pos.addScaledVector(b.n, (1 - b.d) * b.out); }
    const bare = rot.clone().invert(); roped.forEach((on, i) => { const r = this.ropes[i]; if (!on) { r.far = null; return; } const v = ropeRing(seated(p.hooks[0])).sub(pos).add(V(0, -0.35, 0)), d = v.length(); r.long = d; if (r.far && d < 2.4 && !p.rest) return; /* flying past a hook, the arm keeps the way it had: the rope is too short to follow */ v.normalize(); if (wr && p.wallNormal) v.addScaledVector(p.wallNormal, Math.max(0, 0.25 - v.dot(p.wallNormal))).normalize(); r.far = r.far && d < 4 ? dir(r.far.lerp(v, 1 - Math.exp(-20 * dt))) : v; });
    const wayTo = (i) => this.ropes[i].far.clone().applyQuaternion(bare); // as the body stood before it hung
{ const firm = p.grounded || wall || p.perched || this.brace.k > 0.3, room = firm ? 0 : clamp01(((p.height ?? 9) - 1.2) / 1.5), o = this.pose, chest = new THREE.Quaternion().setFromEuler(new THREE.Euler(-o.pitch, o.twist, o.roll, 'YXZ')), most = this.brace.k > 0.3 ? 0.35 : p.perched || wall > 1 ? 1.3 : wall ? 0 : Math.PI; // with her feet on something she only turns, and not into a wall
      this.hung = hung ? hang(roped.map((on, i) => (on ? wayTo(i) : null)), chest, this.hung, slicing || winding || !!dash && dashing < BURST.hold || !!p.evade, firm) : null;
      const to = new THREE.Quaternion(); if (hung) { const stand = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), clamp(this.hung.yaw, -most, most)); to.copy(firm ? stand : stand.slerp(this.hung.q, room)); }
      { // Swinging hard, she's in line with the rope all the way round, like a gymnast on a bar: head to the hook, feet flung outward, upside down as she whips over it. `spun` is how much, by the pull of the turn against her weight, so drifting over a hook leaves her upright.
        const h = hung && !firm && p.hooks[0].state === 'attached' && !p.rest ? p.hooks[0] : null, up = h && this.ropes[HANDS.hook].far, v = h && p.vel.clone().addScaledVector(up, -p.vel.dot(up)), hard = h ? smooth((v.lengthSq() / Math.max(2, this.ropes[HANDS.hook].long) / GRAVITY - 0.7) / 1.3) * room * (slicing || dash && dashing < BURST.hold || p.evade ? 0.25 : winding ? 0.7 : 1) : 0;
        this.spun = lerp(this.spun || 0, hard, 1 - Math.exp(-(hard > this.spun ? 14 : 7) * dt)); if (h && v.lengthSq() > 4) { this.whirl = { n: v.clone().cross(up).normalize(), rate: v.length() / Math.max(2, this.ropes[HANDS.hook].long) }; const ahead = v.normalize(), face = ahead.dot(V(0, 0, -1).applyQuaternion(this.shown || rot)); if (this.spun < 0.15 || !this.along) this.along = face < -0.35 ? -1 : 1; ahead.multiplyScalar(-this.along); this.round = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(up.clone().cross(ahead), up, ahead)); }
        if (h && this.round && this.spun > 0.01) to.slerp(rot.clone().invert().multiply(this.round), this.spun);
        // Letting go upside down, she keeps turning the way the rope was turning her, at the speed it did, until her head is up, and twists about her own length on the way so she ends up facing where she's going. Anything she does ends it.
        const free = !hung && !firm && !slicing && !winding && !dash && !p.evade && flipping < 0 && room > 0.05;
        if (this.wasHung && free && this.spun > 0.3 && this.whirl && this.shown) { const Y = V(0, 1, 0), { n, rate } = this.whirl, u = Y.clone().applyQuaternion(this.shown);
          if (u.y < 0.3) { let left = Math.atan2(u.clone().cross(Y).dot(n), u.dot(Y) - u.dot(n) * n.y); if (left < 0) left += Math.PI * 2; const q = rot.clone().invert().multiply(new THREE.Quaternion().setFromAxisAngle(n, left)).multiply(this.shown), t = new THREE.Quaternion(0, q.y, 0, q.w).normalize(), twist = 2 * Math.atan2(t.y, t.w); this.tumble = { n, rate: clamp(rate, 3, 9), left, all: left, twist: twist - Math.PI * 2 * Math.round(twist / (Math.PI * 2)), off: q.multiply(t.clone().invert()) }; } }
        const m = this.tumble; if (m && !free) this.tumble = null; else if (m) { const down = p.vel.y < -1 ? Math.max(0.12, ((p.height ?? 9) - 1.2) / -p.vel.y) : 9; m.left -= Math.min(m.left, dt * Math.min(Math.max(m.rate, m.left / down), 0.5 + 7 * m.left)); const k = m.left / m.all; if (m.left < 0.01) this.tumble = null;
          to.setFromAxisAngle(m.n, -m.left).premultiply(rot.clone().invert()).multiply(rot).multiply(m.off.clone().slerp(new THREE.Quaternion(), smooth((1 - k) / 0.6))).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), m.twist * (1 - smooth((0.92 - k) / 0.8)))); this.hang.copy(to); }
        this.wasHung = !!hung; }
      this.hang.slerp(to, 1 - Math.exp(-(slicing ? 20 : !hung && this.spun > 0.05 ? 9 : 14 * this.spun + lerp(11, 24, smooth((this.hang.angleTo(to) - 0.8) / 1.2))) * dt)); this.ahead = this.hang.clone().slerp(to, smooth((this.hang.angleTo(to) - 0.7) / 0.7)); } /* halfway through a big turn the arms already go where they'll end up, or a hand would wait at the hip with the rope across her */
    // Going up, the hips hang out from the wall. Jumping off a side run, the body stays by the wall for a moment, coiled, before it goes.
    this.out = lerp(this.out || 0, climb * CLIMB.out, ease); const spring = kick >= 0 ? p.kick.t : flipping >= 0 && p.flip.n && Math.abs(p.flip.n.y) < 0.6 && !p.flip.front ? p.flip.t : -1, coil = spring >= 0 && !wall ? Math.max(0, 1 - spring / 0.11) ** 2 * Math.min(spring, 0.05) * 9 : 0; if (p.wallNormal) pos.addScaledVector(p.wallNormal, this.out - coil - 0.1 * (this.close = lerp(this.close || 0, sliding ? 1 - 0.5 * Math.abs(this.across) : 0, ease))); // sliding down it, close enough for her boots, knee and blade to touch
    this.held = p.grabbed ? lerp(this.held || 0, chop ? 0 : 0.2, 1 - Math.exp(-(chop ? 16 : 9) * dt)) : 0; pos.y += this.held; // in the fist: head and shoulders out of the top, boots out of the bottom
    const down = this.dropTo ? this.dropTo.k : 0; if (down) { pos.lerp(this.dropTo.at, down * down); if (!this.dropTo.bite) pos.y += Math.sin(down * Math.PI) * 0.5; } this.group.scale.setScalar(1 - 0.4 * clamp01((down - 0.8) / 0.2)); // and in you go
    if (p.grabbed && !this.caught) this.caught = { off: (this.last || pos).clone().sub(pos), t: 0 }; else if (!p.grabbed) this.caught = null; if (this.caught && (this.caught.t += dt) < 0.24 && this.caught.off.length() < 6) pos.addScaledVector(this.caught.off, 1 - smooth(this.caught.t / 0.24)); this.last = pos.clone(); // swept into the hand, not put there
    { // Turning over beside a wall or under a ledge, her head and legs swing out further than she's solid. The whole of her is drawn that much further off.
      const shy = this.shy ||= V(), was = this.joints && this.shown, want = V(); if (was && p.world && !p.grounded && !p.grabbed && !st && !this.brace.k && !this.slab.k && !onWall) for (const k of ['headTop', 'kneeL', 'kneeR', 'toeL', 'toeR']) {
        const d = this.joints[k].clone().applyQuaternion(was), l = d.length(); if (l < 0.1) continue; d.divideScalar(l); const hit = p.world.raycast(pos, d, l + 0.12, OBSTACLE); if (!hit) continue; const n = hit.normal, deep = (l + 0.12 - hit.dist) * -d.dot(n) - Math.max(0, want.dot(n)); if (deep > 0) want.addScaledVector(n, deep);
      }
      shy.lerp(want, 1 - Math.exp(-(want.lengthSq() > shy.lengthSq() ? 70 : 9) * dt)); pos.add(shy); }
    rot.multiply(this.hang); this.shown = rot.clone(); pos.add(this.roundEave(p, pos, dt)); this.group.position.copy(pos); this.group.quaternion.copy(rot); const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(lean.x, 0, lean.z, 'XYZ')).invert(), wallAt = (x, y, z) => { const v = V(x, y, z).applyQuaternion(tilt); return v.set(v.x / 0.88, v.y + 0.08, v.z / 0.9); }, wallDir = (x, y, z) => V(x, y, z).applyQuaternion(tilt);
    const q = rest(), t = p.time; let run = clamp01(p.runSpeed / 10); let rate = 14, fast = 14, feet = 10;
    // Which way a slide takes her, as she faces: [ahead, to her right].
    if (p.sliding) { const v = flat(p.vel || V()); if (v.lengthSq() < 0.01) v.set(0, 0, -1); else v.normalize().applyQuaternion(rot.clone().invert()); const m = this.gliding ? 1 - Math.exp(-14 * dt) : 1, g = this.gliding || [0, 0]; this.gliding = [lerp(g[0], -v.z, m), lerp(g[1], v.x, m)]; } else this.gliding = null;
    const gliding = this.gliding || [1, 0];
    const cycle = (k, amp, lift) => { const a = this.phase + (k > 0 ? Math.PI : 0); return V(k * 0.09, -1 + Math.max(0, Math.cos(a)) * lift, -Math.sin(a) * amp); };
    const alongWall = (q, side) => { // running along a wall on that side, at this.phase. Sliding along one is the same pose held still
      const w = Math.sin(this.phase), near = side > 0 ? 'R' : 'L', far = side > 0 ? 'L' : 'R';
      q.footL = cycle(-1, 0.6, 0.46); q.footR = cycle(1, 0.6, 0.46); for (const n of ['footL', 'footR']) { q[n].x = q[n].x * 0.5 - side * 0.3 * Math.max(0, q[n].y + 1); } q.y = -0.05 + 0.05 * Math.abs(w); q.pitch = 0.3; q.twist = -side * 0.22 + 0.16 * w; q.hips = 0.2; q.head = 0.06; q.look = side * 0.12;
      q['hand' + near].copy(wallAt(side * 0.41, 0.45 + 0.03 * w, 0.24)); q['blade' + near].copy(wallDir(-side * 0.38, -0.62, 0.8)); q['elbow' + near].set(0, 0.2, 0.5);
      q['hand' + far].set(-side * 0.4, 0.06, 0.02 - side * 0.2 * w); q['blade' + far].set(-side * 0.62, -0.25, -0.72); q['elbow' + far].set(-side * 0.75, -0.05, 0.7); // the elbow stays out and back while the fist swings, or it hops from one side of the arm to the other every step
    };
    // Straight up a wall: a sprint, one knee driven high and the other leg long under her, chest open, chin up, both arms trailing. Mike sent a picture of the pose: "but with both of her arms back."
    // A boot on the wall stays where it's put: it goes down past her as fast as she goes up. That's over in a blink, so in between she holds the long stride, off the wall.
    const upWall = (u) => {
      const w = Math.sin(this.phase), { top, low, swing, ready, off } = CLIMB, on = clamp((top - low) * pace(wr, p.speed) / Math.max(1, p.speed), 0.16, 0.7), z = -0.35 - this.out;
      const step = (k) => { const a = (((this.phase / Math.PI - 0.5 + (k > 0 ? 1 : 0)) % 2) + 2) % 2; let y, lift; // steps since this boot came down
        if (a < on) { y = lerp(top, low, a / on); lift = 0; }
        else if (a < swing) { const v = (a - on) / (swing - on); y = low - 0.05 * Math.sin(v * Math.PI); lift = off * smooth(Math.min(1, v * 1.6)); } // pushed off: the leg stays long behind the stride
        else { const v = clamp01((a - swing) / (ready - swing)), e = smooth(v); y = lerp(low, top + 0.05, e) - 0.05 * smooth((a - ready) / (2 - ready)); lift = off * (1 - e) + 0.3 * Math.sin(v * Math.PI) + 0.07 * e * (1 - smooth((a - 1.86) / 0.14)); } // the knee comes through and up, and the boot waits by the wall for its turn
        return wallAt(k * 0.13, y, z + lift); };
      u.footL = step(-1); u.footR = step(1); u.sole = 0.75; u.y = 0.03 + 0.045 * Math.cos(this.phase * 2 + 0.6); u.pitch = -0.02; u.twist = 0.2 * w; u.hips = 0.9; u.head = -0.6; u.look = -0.1 * w;
      for (const [n, k] of [['L', -1], ['R', 1]]) { const a = k * w; u['hand' + n].set(k * 0.4, 0.14 + 0.05 * a, 0.46 + 0.1 * a); u['blade' + n].set(k * 0.3, -0.5 + 0.15 * a, 0.82); u['elbow' + n].set(k * 0.35, 0, 1); }
    };
    // Braking along a wall: both boots jammed against it out ahead of her, knees bent, hips low, leaning back over them, with the near axe dragging behind.
    const skid = (q, side, k) => {
      const near = side > 0 ? 'R' : 'L', far = side > 0 ? 'L' : 'R', shake = 0.02 * Math.sin(p.time * 70) * clamp01(p.speedXZ / 20), to = (n, v) => q[n].lerp(v, k); feet = 44; q.moves = 1;
      to('foot' + near, wallAt(side * 0.3, -0.82, -0.62)); to('foot' + far, wallAt(side * 0.3, -0.5 + shake, -0.74)); q.y = lerp(q.y, -0.2 + shake, k); q.pitch = lerp(q.pitch, -0.42, k); q.twist = lerp(q.twist, -side * 0.35, k); q.hips = lerp(q.hips, -0.1, k); q.head = lerp(q.head, 0.3, k); q.toe = lerp(q.toe || 0, -0.4, k);
      to('hand' + near, wallAt(side * 0.44, 0.08 + shake, 0.46)); to('blade' + near, wallDir(side * 0.25, -0.45, 0.85)); to('hand' + far, V(-side * 0.66, 0.42, -0.2)); to('blade' + far, V(-side * 0.6, 0.6, -0.4));
    };
    const arms = (hand, blade) => { q.handL.set(-hand[0], hand[1], hand[2]); q.handR.set(...hand); q.bladeL.set(-blade[0], blade[1], blade[2]); q.bladeR.set(...blade); };
    if (chop) { cleave(q, chopping, chop.arm); rate = 60; fast = 90; feet = 40; }
    else if (p.grabbed || down) {
      const since = p.grabbed && p.grabbed.tugAt !== undefined ? t - TICK * (1 - alpha) - p.grabbed.tugAt : 9; pinned(q, t - TICK * (1 - alpha), this.strain = lerp(this.strain || 0, smooth(since / 0.05) * (1 - smooth((since - 0.05) / 0.2)), 1 - Math.exp(-9 * dt))); feet = 22; rate = 20; fast = 24;
      if (down) { q.handL.set(-0.36, 0.85, 0.05); q.handR.set(0.36, 0.85, 0.05); q.bladeL.set(-0.4, 0.8, 0.1); q.bladeR.set(0.4, 0.8, 0.1); const tuck = smooth((down - 0.35) / 0.35); for (const [s, k] of [['L', -1], ['R', 1]]) { q['hand' + s].lerp(V(k * 0.3, 0.12, -0.12), tuck); q['blade' + s].lerp(V(k * 0.12, -0.98, -0.1), tuck); } }
    } else if (p.victor) { // the fight is won: feet apart, chin up, leaning on the axe that is her right arm, her left hand resting on top of it
      const breath = Math.sin(t * 1.7), { x, y, z } = PLANTED.at, low = p.plant || 0; feet = 40; q.twist = 0; q.hips = 0; q.y = -0.03 - 0.4 * low; q.pitch = -0.02 + 0.5 * low - 0.012 * breath; q.head = -0.2; q.look = 0.05 * Math.sin(t * 0.5); q.footL.set(-0.31, -1, 0.05); q.footR.set(0.31, -1, 0.01);
      q.handR.set((x + 0.03) / 0.88, y - low + 0.08, z / 0.9); q.handL.set((x - 0.03) / 0.88, y - low + 0.2, (z - 0.02) / 0.9); q.elbowL.set(-0.8, -0.2, 0.35); q.elbowR.set(0.7, 0.9, 0.1);
      for (const s of ['L', 'R']) { q['blade' + s].copy(PLANTED.way); q['edge' + s].copy(PLANTED.edge); }
    } else if (st) {
      feet = fast = 60; rate = 40; const up = rise; q.twist = 0; q.hips = 0.3; q.pitch = 0.6 * up; q.y = -0.5 * Math.sin(up * Math.PI) ** 0.8;
      q.footL.set(-0.3, -1, -0.2); q.footR.set(0.24, -1, 0.24); q.handL.set(-0.4, -0.1, -0.2); q.handR.set(0.4, -0.1, -0.1); q.bladeL.set(-0.8, -0.2, -0.7); q.bladeR.set(0.9, -0.3, -0.7); this.limp.doll.pose(q, pos, rot, 1 - up); // then onto a knee and up
    } else if (p.vault) { // over an edge without breaking stride: one hand planted on it, her weight on that straight arm, and both legs swung past on the other side
      const u = clamp01((p.vault.t + (alpha - 1) * TICK) / p.vault.time), k = p.vault.side < 0 ? -1 : 1, s = k > 0 ? 'R' : 'L', f = k > 0 ? 'L' : 'R', up = smooth(u / 0.35), off = smooth((u - 0.62) / 0.38), over = up * (1 - off); feet = 34; fast = 40; rate = 30; q.sole = 0;
      q.pitch = lerp(0.35, 0.62, over) - 0.3 * off; q.roll = -k * 0.78 * over; q.twist = k * lerp(0.05, 0.32, over); q.head = -0.12 * over; q.hips = 0.4; q.toe = 0.5; q.y = 0;
      q['hand' + s].set(k * 0.36, lerp(-0.1, -0.42, up), lerp(-0.62, 0.42, smooth(u / 0.75))); q['elbow' + s] && q['elbow' + s].set(k * 0.7, -0.2, 0.7); q['blade' + s].set(k * 0.55, 0.35, 0.75);
      q['hand' + f].set(-k * lerp(0.42, 0.66, over), lerp(0.05, 0.4, over), lerp(-0.2, -0.3, over)); q['blade' + f].set(-k * 0.7, 0.5, 0.35);
      q['foot' + s].set(-k * lerp(-0.12, 0.42, over), lerp(-0.86, -0.44, over) - 0.2 * off, lerp(0.35, -0.12, up) - 0.2 * off); q['foot' + f].set(-k * lerp(0.12, 0.7, over), lerp(-0.62, -0.26, over) - 0.4 * off, lerp(0.05, -0.38, up) + 0.6 * off);
    } else if (wr) { // on a wall, any way at all: along it, her feet plant on it and the near hand drags behind with its axe. The steeper she goes, the more it's the climb, and both are at the same step
      this.climbing = climb > 0.5 ? (this.climbing || 0) + dt : 0; feet = lerp(30, lerp(60, 200, smooth(this.climbing / 0.25)), climb); this.phase = (wr.steps + (alpha - 1) * TICK * pace(wr, p.speed) + 0.5) * Math.PI; alongWall(q, side); if (climb > 0) { const u = rest(); upWall(u); mix(q, u, climb); }
      const dug = this.braked = wr.braking && climb < 0.5 ? Math.min(1, (this.braked || 0) + dt / 0.12) : Math.max(0, (this.braked || 0) - dt / 0.15); if (dug > 0) skid(q, side, smooth(dug)); // pressing back: she digs in
    } else if (flipping >= 0 && p.flip.slam && p.flip.spin) { // straight off: the same long line, then the arms snap in to her chest and she spins on it, and opens out as it ends
      const s = p.flip.t + (alpha - 1) * TICK - (line - 0.2), open = smooth((s - 0.58) / 0.14), tight = smooth((s - 0.17) / 0.08) * (1 - open), long = 1 - open; feet = 60; fast = 48; rate = 48; q.twist = 0; q.y = 0; q.pitch = lerp(-0.1, -0.06, long); q.head = lerp(0.3, -0.05, long); q.toe = lerp(0.6, 1, long);
      q.footL.set(lerp(-0.1, -0.05, long), -1.02, lerp(-0.12, 0.04, long)); q.footR.set(lerp(0.1, 0.05, long), lerp(-0.92, -1.04, long), lerp(0.2, -0.02, long));
      arms([lerp(lerp(0.56, 0.4, long), 0.13, tight), lerp(lerp(0.4, -0.3, long), 0.2, tight), lerp(lerp(-0.15, 0.26, long), -0.27, tight)], [lerp(lerp(0.85, 0.35, long), 0.12, tight), lerp(lerp(0.3, -0.75, long), -0.97, tight), lerp(lerp(0.1, 0.6, long), -0.2, tight)]);
    } else if (flipping >= 0 && p.flip.slam) { // the big one, off a slam: she fires off dead straight, boots together and arms swept back, holds the line, then snaps shut and whips over
      const s = p.flip.t + (alpha - 1) * TICK - (line - 0.2), tuck = smooth((s - 0.19) / 0.09) * (1 - smooth((s - 0.55) / 0.12)), long = 1 - smooth((s - 0.19) / 0.09); feet = 60; fast = 48; rate = 48; q.twist = 0; q.y = 0; q.pitch = lerp(lerp(-0.1, -0.16, long), 1.05, tuck); q.head = lerp(lerp(0.3, -0.05, long), -0.1, tuck); q.toe = lerp(0.6, 1, long);
      q.footL.set(-0.1, lerp(-1.02, -0.3, tuck), lerp(lerp(-0.12, 0.06, long), -0.32, tuck)); q.footR.set(0.1, lerp(lerp(-0.92, -1.04, long), -0.33, tuck), lerp(lerp(0.2, 0.02, long), -0.28, tuck));
      arms([lerp(lerp(0.56, 0.4, long), 0.36, tuck), lerp(lerp(0.4, -0.3, long), -0.02, tuck), lerp(lerp(-0.15, 0.26, long), -0.24, tuck)], [lerp(0.85, 0.35, long), lerp(lerp(0.3, -0.75, long), -0.25, tuck), lerp(0.1, 0.6, long)]);
    } else if (flipping >= 0) { // a backflip, or a front flip off the top of a wall: she snaps into a tight tuck right off the wall, whips over, and kicks open at the end
      feet = 46; fast = 44; rate = 40; const tuck = smooth((flipping - 0.1) / 0.14) * (1 - smooth((flipping - 0.62) / 0.16)); q.twist = 0; q.pitch = lerp(-0.2, 1, tuck); q.head = lerp(0.5, -0.1, tuck); q.toe = 0.7;
      q.footL.set(-0.12, lerp(-0.96, -0.32, tuck), lerp(-0.14, -0.3, tuck)); q.footR.set(0.13, lerp(-0.92, -0.35, tuck), lerp(0.2, -0.27, tuck)); arms([lerp(0.5, 0.36, tuck), lerp(0.5, -0.02, tuck), lerp(-0.2, -0.24, tuck)], [0.85, lerp(0.3, -0.25, tuck), lerp(-0.4, 0.45, tuck)]);
      if (p.flip.front) { const open = smooth((flipping - 0.55) / 0.2); arms([lerp(0.42, 0.24, tuck), lerp(lerp(0.14, 0.2, open), -0.2, tuck), lerp(lerp(0.4, 0.12, open), -0.36, tuck)], [lerp(0.35, 0.22, tuck), lerp(-0.45, -0.75, tuck), lerp(lerp(0.8, 0.5, open), 0.55, tuck)]); } // off the run: her arms start back where they trailed, wrap in round her shins, and open low at the end
    } else if (kick >= 0 && wall === 0) { // off a side run: coiled for two frames, then the wall-side leg drives out dead straight in one snap, the other knee comes up, the arms fly open, and she holds the line before she loosens
      const s = p.kick.side > 0 ? 'R' : 'L', o = s === 'R' ? 'L' : 'R', k = p.kick.side > 0 ? 1 : -1, go = clamp01((kick - 0.07) / 0.12), out = go * go * (3 - 2 * go), done = clamp01((kick - 0.7) / 0.3); feet = lerp(48, 16, done); fast = lerp(38, 11, done); rate = lerp(34, 14, done);
      q.y = -0.12 * (1 - out); q.twist = -k * lerp(-0.1, 0.35, out); q.roll = k * lerp(-0.12, 0.42, out) * (1 - done); q.pitch = lerp(0.6, 0.12, out); q.toe = 0.9 * out; q.head = 0.05;
      q['foot' + s].set(k * lerp(0.34, 0.46, out), lerp(-0.5, -1.02, out), lerp(-0.02, 0.3, out)); q['foot' + o].set(k * lerp(0.2, -0.12, out), lerp(-0.7, -0.46, out), lerp(0.16, -0.24, out)); q['hand' + s].set(k * lerp(0.34, 0.5, out), lerp(-0.12, 0.34, out), lerp(0.06, 0.12, out)); q['hand' + o].set(-k * lerp(0.34, 0.46, out), lerp(-0.12, 0.42, out), lerp(-0.16, -0.28, out)); q['blade' + s].set(k * 0.6, lerp(-0.4, 0.05, out), 0.65); q['blade' + o].set(-k * 0.6, lerp(-0.4, 0.3, out), -0.6);
    } else if (wall === 1) {
      feet = 40; this.phase += dt * 16; q.twist = 0; q.footL = cycle(-1, 0.42, 0.42); q.footR = cycle(1, 0.42, 0.42); q.pitch = 0.35; arms([0.36, 0.0, -0.06], [0.4, 0.2, -0.9]); q.handL.z += 0.15 * Math.sin(this.phase); q.handR.z -= 0.15 * Math.sin(this.phase);
    } else if (p.slammed) { // the hard landing again, with the wall for a floor: one boot planted, one knee and a fist against it. It drives her in, she holds it, and looks up to where she can go
      const s = p.slammed.t + (alpha - 1) * TICK, hit = Math.exp(-7 * Math.max(0, s)), look = smooth((s - 0.14) / 0.2); if (s < 0.14) rate = fast = 36; feet = 36;
      const breath = Math.sin(Math.max(0, s - 0.3) * 5.5) * smooth((s - 0.3) / 0.3), slip = smooth((s - 0.4) / 0.9); /* held longer she sinks a little and breathes */ q.y = -0.47 - 0.1 * hit - 0.035 * slip + 0.012 * breath; q.pitch = 0.98 + 0.22 * hit - 0.04 * breath; q.head = lerp(0.35, 0.08, look) + 0.05 * breath; q.twist = -0.14; q.hips = 0.1; q.tuck = 1; kneel(q); q.footL.set(-0.22, -1, -0.36);
      q.handL.set(-0.42, -0.82, -0.66); q.bladeL.set(-0.95, 0.12, -0.3); q.handR.set(0.62, 0.02 + 0.2 * hit + 0.03 * breath - 0.05 * slip, 0.06); q.bladeR.set(0.62, 0.62, 0.48);
    } else if (sliding) { // down a wall, facing it: a forearm on it with that leg straight down against it, the other boot planted high with the knee bent. The more she goes along it, the more it's the wall run held still: the wall leg back, the other in front
      const bump = Math.sin(t * 34) * 0.008 + Math.sin(t * 21.7) * 0.008, go = Math.abs(this.across); feet = 24; fast = 20; rate = 16;
      q.sole = 1; q.y = -0.06 + bump; q.pitch = 0.16; q.twist = 0.1; q.head = 0.02; q.look = 0.3; q.hips = 0.3; q.footL.set(-0.13, -1, -0.42); q.footR.set(0.2, -0.5, -0.4);
      q.handL.set(-0.27, 0.6 + bump, -0.5); q.elbowL.set(-0.4, -0.3, -0.9); q.bladeL.set(-0.35, 0.9, 0.1); q.handR.set(0.52, -0.02 - bump, 0.08); q.bladeR.set(0.72, 0.1, 0.5);
      if (this.near > 0) flip(q); if (go > 0.01) { const run = rest(); this.phase = this.near > 0 ? Math.PI / 2 : Math.PI * 1.5; alongWall(run, this.near); run.y += bump; for (const n in run) if (q[n] !== undefined) { if (q[n].lerp) q[n].lerp(run[n], go); else q[n] = lerp(q[n], run[n], go); } }
    } else if (p.perched || wall > 1) {
      q.twist = 0; q.footL.set(-0.16, -0.66, -0.32); q.footR.set(0.14, -0.86, -0.34); q.pitch = 0.12; arms([0.38, -0.04, -0.1], [0.55, -0.4, -0.7]);
    } else if (p.grounded) {
      feet = 40;
      if (p.sliding) { // on both knees, shins flat in the snow, leaning away from wherever she's going, with both arms swept out behind and the axes up in front
        const slow = 1 - clamp01((p.runSpeed - 11) / 14), bump = (1 - slow * 0.6) * (Math.sin(t * 31) * 0.012 + Math.sin(t * 19.3) * 0.012), sway = Math.sin(t * 6.1) * 0.05 + Math.sin(t * 9.7) * 0.03; feet = 20; fast = 14; rate = 11;
        const [ahead, across] = gliding, back = Math.max(0, -ahead);
        q.y = -0.47 - 0.02 * slow + bump; q.pitch = lerp(-0.46 + 0.2 * slow, 0.48 - 0.18 * slow, (1 - ahead) / 2) + bump * 2; q.twist = -0.3 * (1 - back) + sway; q.roll = -0.1 * Math.max(0, ahead) + (0.36 - 0.14 * slow) * across + sway * 0.8; q.hips = 0.1; q.head = lerp(-0.12, -0.38, back); q.look = 0.28 * (1 - back) - sway; q.toe = 0; q.tuck = 1; kneel(q);
        for (const [s, k] of [['L', -1], ['R', 1]]) { q['hand' + s].set(k * 0.64 - 0.12 * across, -0.4 + bump + k * sway * 0.6, 0.6 - 0.3 * Math.max(Math.abs(across), back)); q['blade' + s].set(k * 0.42, 0.55 + k * sway, -0.72); }
      } else if (p.landing) {
        const l = p.landing, k = l.kind === 'soft' ? 0.32 : 0.54; q.y = -k; q.pitch = 0.55; q.footL.set(-0.2, -1, -0.2); q.footR.set(0.2, -1, 0.24); arms([0.42, -0.3, 0.04], [0.6, 0.0, -0.8]); if (k > 0.4) { q.handL.set(-0.3, -0.84, -0.32); q.bladeL.set(-0.95, 0.12, -0.3);
          // It hits her: she's driven down over her knees, head and all, holds it with a fist in the snow, looks up, and only then pushes herself off the ground.
          this.slam = (this.slam || 0) + dt; const s = this.slam, hit = Math.exp(-6 * s), left = l.kind === 'fall' ? 9 : (l.end ?? 9) - (l.t ?? 0), up = 1 - smooth(left / 0.5), look = smooth((s - 0.35) / 0.35);
          if (s < 0.14) { rate = 34; fast = 34; feet = 34; } q.y = lerp(-0.55 - 0.14 * hit + 0.012 * Math.sin(s * 9) * look, -0.08, up); q.pitch = lerp(0.62 + 0.28 * hit, 0.12, up); q.head = lerp(lerp(0.45, -0.3, look), 0, up); q.twist = lerp(-0.18, 0.1, up);
          q.handR.set(0.62, 0.12 + 0.2 * hit, 0.42).lerp(V(0.4, -0.1, 0), up); q.bladeR.set(0.5, 0.45, 0.75).lerp(V(0.5, -0.4, -0.75), up); q.handL.lerp(V(-0.38, -0.2, -0.1), up); q.bladeL.lerp(V(-0.5, -0.5, -0.7), up);
        }
      } else {
        const was = Math.floor(this.phase / Math.PI - 0.5); this.phase += dt * lerp(0, 15.5, run); if (run > 0.05 && Math.floor(this.phase / Math.PI - 0.5) > was) her.footfall = { on: p.pos.y > 2.2 ? 'roof' : 'snow', k: 0.55 + 0.45 * run }; /* a boot just came down, see cycle; the sound follows it */ const w = Math.sin(this.phase), open = clamp01(((p.room ?? 9) - 0.5) / 0.7), full = run; run *= lerp(0.3, 1, open); // up against a wall: upright, with short steps
        if (run > 0.02) { // leaning into it, blades trailing low
          const idle = rest(); q.footL.copy(idle.footL).lerp(cycle(-1, 0.5, 0.44), Math.min(1, run * 3)); q.footR.copy(idle.footR).lerp(cycle(1, 0.5, 0.44), Math.min(1, run * 3)); q.y = -0.03 + Math.abs(w) * 0.06 * run - 0.05 * run; q.pitch = 0.05 + 0.4 * run - 0.16 * (1 - open) * full; q.twist = lerp(0.16, w * 0.24, run * 3); q.head = -0.12 * run;
          q.handL.lerp(V(-0.35, 0.0, 0.02 + 0.17 * w), run); q.handR.lerp(V(0.35, 0.0, 0.02 - 0.17 * w), run); q.bladeL.lerp(V(-0.42, -0.3 - 0.15 * w, -0.85), run); q.bladeR.lerp(V(0.42, -0.3 + 0.15 * w, -0.85), run);
        } else { q.y += Math.sin(t * 2) * 0.006; q.handL.y += Math.sin(t * 2) * 0.008; q.handR.y += Math.sin(t * 2) * 0.008; }
        if (p.slideRise > 0) { rate = 7; fast = 8; feet = 12; } // up off the knee and into the run
      }
    } else {
      // In the air: one knee up, the other leg trailing, arms loose at your sides.
      const up = clamp(p.vel.y / 20, -1, 1), s = clamp01(p.speed / 30);
      q.twist = 0; q.pitch = lerp(0.2, 0.75, s); q.head = -0.35 * s; q.footL.set(-0.13, -0.86 + 0.1 * up, 0.34 + 0.34 * s); q.footR.set(0.14, -0.62 + 0.08 * up, -0.06 + 0.3 * s); q.toe = 0.9;
      arms([0.37, -0.02, 0.06], [0.46, -0.42, -0.78]); q.handL.add(V(-0.03, 0.05, -0.06)); // elbows bent, fists by the gear, blades out in front
      const off = p.jump && !p.hooked ? 1 - smooth((p.jump.t - 0.12) / 0.16) : 0; if (off > 0) { // a jump leaves at once, so she pushes off while she's already rising: both legs long under her, chest up, fists thrown up
        if (p.jump.t < 0.14) { feet = 34; fast = 26; rate = 24; } const back = p.jump.run ? 0.3 : 0.06; q.pitch = lerp(q.pitch, p.jump.run ? 0.3 : 0.02, off); q.head = lerp(q.head, -0.12, off); q.footL.lerp(V(-0.13, -1, back + 0.08), off); q.footR.lerp(p.jump.run ? V(0.14, -0.55, -0.34) : V(0.13, -0.98, back), off); q.handL.lerp(V(-0.42, 0.3, -0.3), off); q.handR.lerp(V(0.42, 0.3, -0.3), off); q.bladeL.lerp(V(-0.5, 0.55, -0.66), off); q.bladeR.lerp(V(0.5, 0.55, -0.66), off); }
      if (p.hooked) { q.pitch = lerp(0.3, 0.6, s); arms([0.35, -0.04, 0.0], [0.42, -0.36, -0.83]); q.roll = 0.06; }
      if (hung) { // the shoulder on the rope leads and the body hangs long under it, legs trailing. The free axe is held out, ready
        const k = roped[0] === roped[1] ? 0 : roped[1] ? 1 : -1, sway = Math.sin(t * 3.1) * 0.05; q.pitch = lerp(0.1, 0.3, s); q.twist = 0.32 * k; q.roll = 0.14 * k; q.head = -0.1 * s; arms([0.42, 0.02, -0.05], [0.55, -0.1, -0.8]);
        q.footL.set(-0.12, -0.94, 0.16 + 0.3 * s + sway); q.footR.set(0.13, -0.7, -0.1 + 0.28 * s - sway); if (k < 0) { const l = q.footL.clone(), r = q.footR; q.footL.set(-r.x, r.y, r.z); q.footR.set(-l.x, l.y, l.z); }
      }
      if (dash && dashing < BURST.hold) { burstPose(q, dash, Math.max(0, dashing)); fast = 34; feet = 26; rate = 30; } else if (dash) { fast = 10; feet = 8; rate = 9; } // snaps into it, and floats out of it
    }
    // On the ground a slash can't cut, but the swords still move.
    const held = p.heldSlash && !p.primed && !p.attacking && !p.grabbed; if (this.ready && !held && !p.primed && !p.attacking && !p.grabbed) this.swing = 0; this.ready = held; if (this.swing > -1 && ((this.swing += dt) > SLASH.releaseTime || p.primed || p.attacking || held)) this.swing = -1;
    const cutting = p.attacking || this.swing >= 0, since = p.attacking ? p.slash + alpha * TICK : this.swing; this.cutting = cutting; if (!cutting) this.bite = false;
    if ((p.primed || cutting || held)) {
      const between = (n) => (!p.slice ? 0 : p.slice.was && p.slice.was[n] !== undefined ? lerp(p.slice.was[n], p.slice[n] || 0, alpha) : p.slice[n] || 0); // drawn between two steps, like everything else
      const wound = this.wound = p.primed && p.winds && p.winds.some((w) => w !== null) ? p.winds.map((w) => w ?? 0) : [0, 0].fill(clamp01(this.windup / SLASH.windup)), short = !cutting && Math.max(...wound) < 1;
      const legs = [q.footL.clone(), q.footR.clone()], low = { y: q.y, roll: q.roll, sole: q.sole, toe: q.toe, feet }, onWall = !p.grounded && !!(p.wallRun || p.wallSlide || p.slammed), bob = q.y, still = p.grounded && run <= 0.02, side = p.slashSide < 0 ? -1 : 1, before = this.turn, tilt = between('tilt'), steep = this.steepen(tilt, dt * (this.windup < 0.6 ? 1.75 : 1), cutting), aim = p.sliding ? clamp(between('pitch'), -0.2, 0.35) : between('pitch') * (tilt * between('pitch') < 0 ? 1 - 0.5 * steep : 1), level = p.slice && p.slice.cross !== undefined ? between('cross') : 0, slid = p.sliding, x = Math.max(steep, level), up = clamp(tilt / 1.4, -1, 1);
      // Winds up on the target's side. If the side changes while holding, the arms sweep round the front, along the first half of a cut and back up the mirrored one.
      if (!this.windup) { this.turn = side; this.short = 1; } else if (!cutting) this.turn += clamp(side - this.turn, -dt * 8, dt * 8); if (!cutting) this.short = 1 - clamp01(this.windup / 0.1); this.windup += dt; const lone = cutting && p.cutHands && p.cutHands[0] !== p.cutHands[1] ? 1 : 0;
      const u = (1 - this.turn) / 2, across = 0.5 - 0.5 * Math.cos(u * Math.PI), round = Math.min(across, 1 - across) * (1 - x), quick = 1 - (1 - clamp01(since / 0.15)) ** 2.2, swung = !cutting ? 0 : this.bite && since > BITE.from ? lerp(1 - (1 - BITE.from / 0.15) ** 2.2, 1, 1 - (1 - clamp01((since - BITE.from) / BITE.time)) ** 1.5) : quick, e = cutting ? lerp(Math.max(round, 0.3 * this.short), 1, swung) : round; /* with no time to wind up she whips it round from her side */
      cut(q, e, slid ? bob : p.grounded ? (still ? lerp(-0.12, -0.2, e) : bob - 0.05) : 0, slid ? lerp(lerp(0.08, -0.42, (1 + gliding[0]) / 2), lerp(0.3, -0.08, (1 + gliding[0]) / 2), e) : p.grounded ? lerp(0.34, 0.42, e) : lerp(0.36, 0.5, e), slid ? 0.04 : 0.12, tilt, aim, level, steep);
      q.head = lerp(0.16, -0.1, e); q.toe = p.grounded ? 0 : 0.9;
      if (slid) { q.hips = 0.1; q.tuck = 1; q.roll += 0.22 * gliding[1]; } else if (still) { q.footL.set(-0.26, -1, lerp(-0.2, -0.36, e)); q.footR.set(0.26, -1, lerp(0.3, 0.26, e)); } // steps into it
      else { q.footL.set(-0.14, lerp(-0.62, -0.78, e), lerp(-0.34, 0.05, e)); q.footR.set(0.16, lerp(-0.78, -0.66, e), lerp(0.42, 0.2, e)); }
      if (!p.grounded) { // the legs answer the arms: kicked back before a chop and pulled in under it, tucked before a rising cut and stretched out below it
        const down = Math.max(0, -up), rise = Math.max(0, up), after = cutting ? smooth((since - 0.02) / 0.2) : 0, mix = (n, a, b, k) => q[n].lerp(V(...a).lerp(V(...b), after), k); // they come through last, behind the arms
        mix('footL', [-0.14, -0.72, 0.42], [-0.15, -0.6, -0.3], down); mix('footR', [0.14, -0.86, 0.26], [0.15, -0.74, -0.06], down); mix('footL', [-0.15, -0.5, -0.26], [-0.13, -0.9, 0.22], rise); mix('footR', [0.15, -0.62, 0.02], [0.14, -0.8, 0.42], rise); q.head = lerp(q.head, lerp(0.2, 0.05, e), down); q.head = lerp(q.head, lerp(0.1, 0.35, e), rise);
      }
      if (winding && dash && dashing < BURST.hold) { const b = copy(q); burstPose(b, dash, Math.max(0, dashing)); for (const n of ['footL', 'footR']) q[n].copy(b[n]); q.head = b.head * 0.6; q.toe = 1; } // a burst with a slash held: the axes stay wound up, the rest of you is yanked along
      if (cutting) { // the hands are done early, then the weight keeps going: hips catch up, chest sinks past them, legs swing round last
        const after = clamp01((since - 0.1) / 0.16), carry = after * after * (3 - 2 * after); q.hips = lerp(q.hips, q.hips + 0.27, slid ? 0 : carry); q.twist += (0.12 + 0.5 * lone) * carry; q.roll -= 0.22 * lone * carry * (1 - x); q.pitch += (0.08 + 0.14 * Math.max(0, -up) - 0.16 * Math.max(0, up)) * carry; for (const n of ['bladeL', 'bladeR']) q[n].applyAxisAngle(V(Math.sin(tilt), Math.cos(tilt), 0), 0.12 * carry * (1 - x)); if (!p.grounded) { q.footL.z += (0.25 + 0.2 * lone) * carry * (1 - x); q.footR.z -= (0.3 + 0.2 * lone) * carry * (1 - x); }
      } else {
        const by = (i) => wound[u > 0.5 ? 1 - i : i], late = (i) => 1 - smooth((by(i) - 0.15) / 0.5); /* `q` is still as wound up on the right */ for (const [s, k, i] of [['L', -1, 0], ['R', 1, 1]]) { const lift = late(i) * smooth(-tilt / 0.6); if (lift <= 0) continue; q['hand' + s].lerp(V(k * 0.6, 0.6, -0.1), lift); q['blade' + s].lerp(V(k * 0.5, 0.85, 0.1), lift); } // the arms go up and out to their own sides, then fold back behind the head
        const round = late(0) * (1 - x) * smooth((tilt + 0.6) / 0.3); if (round > 0) { q.handL.lerp(V(0.1, 0.3, -0.62), round); q.bladeL.lerp(V(1, 0.1, -0.2), round); } // the far axe comes round the front and the outside, not through the legs or the chest
        const breath = Math.sin(this.windup * 7.5) * clamp01(this.windup * 2 - 0.4); q.twist -= 0.06 * breath; q.pitch -= 0.03 * breath; q.handL.y += 0.014 * breath; q.handR.y += 0.02 * breath; if (!p.grounded) { q.footL.add(V(0, 0.03, 0.05).multiplyScalar(breath)); q.footR.add(V(0, -0.02, -0.06).multiplyScalar(breath)); } } // held tight, never frozen
      const far = cutting ? +(u > 0.5) : clamp01((across - 0.35) / 0.3); if (far) { const other = flip(copy(q)); for (const n in q) { if (q[n].lerp) q[n].lerp(other[n], far); else q[n] = lerp(q[n], other[n], far); } }
      // Each arm winds up for itself, from low at her side till its axe is ready, and she turns into it with the one that's furthest. An axe that isn't in the swing stays back, for balance.
      for (const [s, k, i] of [['L', -1, 0], ['R', 1, 1]]) {
        if (cutting) { if (p.attacking && p.cutHands && !p.cutHands[i]) { q['hand' + s].set(k * 0.52, 0.02, 0.26); q['blade' + s].set(k * 0.55, -0.45, 0.6); q['elbow' + s].set(k * 0.3, 0.1, 0.8); q['edge' + s].set(0, -1, 0); } continue; }
        const low = 1 - smooth(wound[i] / 0.55); if (low) { q['hand' + s].lerp(V(k * 0.46, -0.04, -0.12), low); q['blade' + s].lerp(V(k * 0.35, -0.5, -0.8), low); q['elbow' + s].multiplyScalar(1 - low); }
        const c = this.cocked[i] = wound[i] >= 1 ? this.cocked[i] + dt : -1, snap = c < 0 ? 0 : Math.sin(Math.PI * clamp01(c / COCK.time)) * (1 - x), back = q['blade' + s]; if (snap) q['hand' + s].addScaledVector(back, COCK.back * snap).y += COCK.up * snap; // a short tug further back as it locks in
      }
      if (!cutting) {
        const most = smooth(Math.max(...wound)); q.twist *= lerp(0.35, 1, most); q.roll *= lerp(0.5, 1, most);
      } else { this.cocked = [-1, -1]; }
      if (slid) { q.footL.copy(legs[0]); q.footR.copy(legs[1]); q.hips = 0.1; } // the knees and the lean stay as they are, only the arms and chest swing
      if (p.grounded && !still && !slid) { // her legs go on running under it. Only a slow walk plants its foot for the cut
        const lead = side > 0 ? ['footL', 'footR'] : ['footR', 'footL'], swing = cutting ? smooth(since / 0.07) * (1 - smooth((since - 0.24) / 0.08)) : 0, plant = swing * (1 - smooth((run - 0.3) / 0.4)); q.footL.copy(legs[0]).lerp(V(-0.2, -1, lead[0] === 'footL' ? -0.52 : 0.5), plant); q.footR.copy(legs[1]).lerp(V(0.2, -1, lead[0] === 'footR' ? -0.52 : 0.5), plant); q.y -= 0.16 * plant + 0.05 * (swing - plant); }
      if (onWall) { q.footL.copy(legs[0]); q.footR.copy(legs[1]); q.y = low.y; q.sole = low.sole; q.toe = low.toe; q.roll = lerp(q.roll, low.roll, 0.6); q.hips = 0.12; // for something under her she bends right down past her knees and out from the wall, and for something over her she stretches up at it
        const over = p.wallRun ? between('over') : 0, down = Math.max(0, -over), rise = Math.max(0, over), hit = cutting ? smooth(since / 0.12) : 0.35; if (over) { q.pitch += (0.5 * down - 0.4 * rise) * lerp(0.4, 1, hit) * (1 - climb); q.roll += -side * 0.4 * down * hit * (1 - climb) + 0.55 * down * hit * climb * (this.turn < 0 ? -1 : 1); q.twist += 0.5 * down * hit * climb * (this.turn < 0 ? -1 : 1); q.y += (-0.16 * down + 0.1 * rise) * hit; q.head = lerp(q.head, 0.35 * down - 0.35 * rise, 0.8); } } // on a wall too: only the arms and chest are the slash's
      if (cutting) { fast = 90; rate = 60; feet = onWall ? low.feet : p.grounded && run > 0.3 ? 26 : 16; } else { fast = this.turn === before ? (short ? 45 : Math.min(...wound) < 1 ? 38 : 26) : 45; rate = this.turn === before ? 16 : 30; }
    } else { this.windup = 0; this.cocked = [-1, -1]; }
    // With a hand on a rope the chest can't wind up quite so far, or that arm would have to go through her.
    if (hung && (p.primed || cutting || held)) { let worst = 0; roped.forEach((on, i) => { if (on) worst = Math.max(worst, strain(i ? 1 : -1, wayTo(i).applyQuaternion(this.hang.clone().invert()).applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(-q.pitch, q.twist, q.roll, 'YXZ')).invert()))); }); q.twist *= lerp(1, 0.3, smooth((worst - 55) / 60)); }
    { const long = this.tumble ? Math.max(this.spun, smooth(this.tumble.left / 1.2)) : hung && !cutting ? this.spun : 0; if (long > 0.01) { q.footL.lerp(V(-0.15, -0.9, 0.16), 0.75 * long); q.footR.lerp(V(0.13, -0.96, 0.02), 0.75 * long); } } // flung out long behind the turn
    if (hung) { const chest = new THREE.Quaternion().setFromEuler(new THREE.Euler(-this.pose.pitch, this.pose.twist, this.pose.roll, 'YXZ')).invert(), back = this.hang.clone().invert(); roped.forEach((on, i) => { if (on) { const v = wayTo(i).applyQuaternion(back).applyQuaternion(chest), k = i ? 1 : -1; q.cock += k * (p.primed || cutting || held ? 0.1 : 0.34) * smooth((v.y - 0.25) / 0.5) * smooth((0.75 - v.x * k) / 0.5); } }); } // the head leans out of the arm's way
    if (p.evade && !hung) { q.pitch = 0.4; q.twist = p.evade.t * 6.28; q.hips = 1; for (const n of ['handL', 'handR', 'bladeL', 'bladeR', 'footL', 'footR']) q[n].applyAxisAngle(V(0, 1, 0), q.twist); }
    // The swing is over, but its weight isn't: the axes stay where they ended up, sink a little further, and only then come back. Only her chest and arms, and only until you do something else. Mike: "after an attack the animation should linger a little longer on the recovery to make it feel heavier".
    let stay = 0; if (cutting) { this.end = copy(q); this.linger = LINGER.time; } else if (this.linger > 0) {
      if (p.primed || held || p.grabbed || p.evade || p.burst || flipping >= 0) this.linger = 0; else { this.linger -= dt; const u = 1 - Math.max(0, this.linger) / LINGER.time; stay = 1 - smooth((u - LINGER.hold) / (1 - LINGER.hold)); const sink = LINGER.sink * smooth(u / LINGER.hold), e = this.end;
        for (const n of ['pitch', 'twist', 'roll', 'head']) q[n] = lerp(q[n], e[n] + (n === 'pitch' ? sink : n === 'twist' ? sink * 0.4 : 0), stay * (p.sliding ? 0.5 : 1)); for (const n of ['handL', 'handR', 'bladeL', 'bladeR', 'elbowL', 'elbowR']) q[n].lerp(e[n], stay); for (const n of ['handL', 'handR']) q[n].y -= sink * 0.35 * stay; if (u < LINGER.hold) { this.settle = 0.4; rate = Math.min(rate, 16); } }
    }
    if (cutting) this.settle = 0.4; else if (stay < 1 && this.settle > 0 && !p.primed && !held && !p.grabbed) { this.settle -= dt; const s = 1 - this.settle / 0.4; rate = Math.min(rate, lerp(4, rate, s)); fast = Math.min(fast, lerp(4, fast, s)); feet = Math.min(feet, lerp(6, feet, s)); { const m = (1 - smooth(s * 1.4 - 0.2)) * (1 - this.brace.k); fast = Math.max(fast, 7); for (const [n, x] of [['L', -1], ['R', 1]]) { q['hand' + n].lerp(p.sliding ? V(x * 0.62, 0.1, -0.3) : V(x * 0.5, 0.12, x < 0 ? -0.6 : -0.45), m); q['blade' + n].lerp(p.sliding ? V(x * 0.75, 0.35, -0.55) : V(x * 0.3, -0.05, -1), m); } } } // eases back out of the follow-through
    if (this.brace.k > 0.01 && !p.grabbed) { // braced on the wall, or dangling from her hook
      const b = this.brace, on = b.on, busy = cutting || stay > 0.5 || p.primed || held, w = b.k * (busy ? 0.4 : 1), body = lerp(Math.max(w, b.k * 0.85), w, on), lag = Math.sin(b.phase - 0.9) * b.sway * 2, idle = Math.sin(t * 1.9) * 0.05; feet = 22;
      q.pitch = lerp(q.pitch, lerp(0.02, -0.08, on), body); q.twist = lerp(q.twist, lerp(0.12, 0, on), body); q.head = lerp(q.head, 0.1, w); q.cock = lerp(q.cock, lerp(0.28, 0, on), w); q.roll = lerp(q.roll, lerp(0.16, 0, on), w); q.y = lerp(q.y, 0, b.k); q.hips = lerp(q.hips, lerp(0.4, 0.2, on), b.k); q.toe = lerp(q.toe, lerp(0.75, 0, on), b.k);
      if (!busy) for (const [s, x] of [['L', -1], ['R', 1]]) { const m = this.settle > 0 ? 1 - smooth((0.4 - this.settle) / 0.4 * 1.8 - 0.8) : 0; q['hand' + s].lerp(V(x * 0.32 + lag * 0.3, -0.12, 0.04).lerp(V(x * 0.4, -0.1, 0.02), on).lerp(V(x * 0.36, 0.42, lerp(-0.24, -0.34, on)), m), w); q['blade' + s].lerp(V(x * 0.22 + lag * 0.5, -0.95, 0.12).lerp(V(x * 0.62, -0.7, -0.22), on).lerp(V(x * 0.25, 0.9, lerp(-0.2, -0.3, on)), m), w); } // after a cut the axe comes back up and over, clear of her knees
      ['footL', 'footR'].forEach((n, i) => { const x = i ? 1 : -1, hang = V(x * 0.07 - 0.03 + lag * (0.8 - x * 0.12), i ? -0.98 : -0.95, 0.05).lerp(V(x * 0.09, -0.86 - x * 0.03, 0.04 + idle * (1 + x * 0.4)), on), plant = V(x * 0.13, FEET[i][1] - 0.08, -b.far[i] + 0.075); q[n].lerp(hang.lerp(plant, smooth(b.foot[i] / Math.max(0.01, b.k))), b.k); });
    }
    // A leap up the wall she's running on: one leg drives out dead straight, the whole body stretches up after a hand, and as the rise runs out her boots reach back for the wall.
    if (this.sprung && this.sprung.kind === 'hop') { const h = this.sprung; if (h.t > 0.1 && (p.wallRun || p.slammed || p.wallSlide) || p.grounded || p.flip || p.burst || p.grabbed || st || hung || h.t > 1.4) this.sprung = null; else {
      h.t += dt; const go = smooth((h.t - 0.02) / 0.06), reach = smooth((5 - p.vel.y) / 9), busy = p.primed || cutting || held, w = 1 - smooth((h.t - 1) / 0.4); feet = lerp(feet, lerp(46, 14, reach), w); rate = lerp(rate, lerp(38, 12, reach), w); if (!busy) fast = lerp(fast, lerp(40, 12, reach), w);
      q.y = lerp(q.y, -0.14 * (1 - go), w); q.pitch = lerp(q.pitch, lerp(lerp(0.5, -0.06, go), 0.16, reach), w); q.head = lerp(q.head, 0.28 * go, w); q.toe = lerp(q.toe, go * (1 - reach), w); q.roll = lerp(q.roll, 0.07 * go * (1 - reach) * (h.odd ? 1 : -1), w);
      const [a, b, A, B, x] = h.odd ? ['footR', 'footL', 'handL', 'handR', 1] : ['footL', 'footR', 'handR', 'handL', -1]; q[a].lerp(V(x * 0.1, lerp(lerp(-0.62, -1.05, go), -0.86, reach), lerp(lerp(-0.2, 0.2, go), -0.36, reach)), w); q[b].lerp(V(-x * 0.13, lerp(lerp(-0.62, -0.42, go), -0.6, reach), lerp(lerp(-0.2, -0.36, go), -0.48, reach)), w);
      if (!busy) { q[A].lerp(V(-x * lerp(0.36, 0.4, reach), lerp(lerp(-0.2, 0.68, go), 0.2, reach), lerp(lerp(0.1, -0.22, go), 0.02, reach)), w); q[B].lerp(V(x * 0.44, lerp(lerp(-0.2, -0.3, go), 0.05, reach), lerp(0.1, 0.16, go)), w); }
    } }
    // Any punchy jump that has no pose of its own: a flash of crouch, then one leg drives out dead straight, the other knee and both arms fly up, and it melts into whatever comes next.
    if (this.sprung && this.sprung.kind !== 'hop' && (this.sprung.t += dt) < 0.3 && !p.grabbed && !st && !p.grounded && flipping < 0 && kick < 0) {
      const { t: s, k } = this.sprung, go = smooth((s - 0.025) / 0.06), w = Math.min(1, 0.35 + 0.65 * k) * (1 - smooth((s - 0.15) / 0.15)), busy = hung || p.primed || cutting || held; feet = Math.max(feet, 44 * w); rate = Math.max(rate, 34 * w); if (!busy) fast = Math.max(fast, 38 * w);
      q.y = lerp(q.y, -0.16 * (1 - go), w); q.pitch = lerp(q.pitch, lerp(0.55, 0.05, go), w); q.toe = lerp(q.toe, go, w); q.footL.lerp(V(-0.12, lerp(-0.6, -1.03, go), lerp(-0.12, 0.16, go)), w); q.footR.lerp(V(0.13, lerp(-0.66, -0.5, go), lerp(0, -0.34, go)), w);
      if (!busy) { q.handL.lerp(V(-0.42, lerp(-0.2, 0.5, go), lerp(0.12, -0.2, go)), w); q.handR.lerp(V(0.44, lerp(-0.2, 0.42, go), lerp(0.16, -0.06, go)), w); }
    }
    // The spear (powers.js), like a javelin thrower: side on, the far shoulder back, her eyes on him, and then her whole chest whips round with the throw.
    if ((p.cast || this.threw > 0) && !p.grabbed && !st) { const drawn = p.cast && p.cast.let === undefined, l = this.aimed(p, rot), yaw = Math.atan2(-l.x, -l.z), flat = V(l.x, 0, l.z).normalize(), rise = Math.asin(clamp(l.y, -1, 1)), stands = p.grounded && !p.sliding && p.speedXZ < 2, free = !p.grounded && !p.wallRun && !p.wallSlide && !p.skim && this.brace.k < 0.1, w = drawn ? 1 : smooth(this.threw / EASED), side = V(-flat.z, 0, flat.x);
      const want = drawn ? { twist: yaw + 1.15, hips: 0.45, pitch: 0, roll: 0.1 + l.y * 0.5, head: -l.y * 0.8 } : { twist: yaw - 0.4, hips: 0.5, pitch: stands ? clamp(0.9 - rise * 0.5, 0.4, 1.05) : free ? clamp(1 - rise * 0.8, 0.1, 1.5) : 0.35, roll: 0, head: -0.25 - l.y * 0.5 }; for (const n in want) q[n] = lerp(q[n], want[n], w); { const see = (p.input?.look || p.forward).clone().applyQuaternion(rot.clone().invert()); q.look = lerp(q.look, yaw + Math.atan2(Math.sin(Math.atan2(-see.x, -see.z) - yaw), Math.cos(Math.atan2(-see.x, -see.z) - yaw)), w); } q.cock *= 1 - w; rate = drawn ? 18 : lerp(rate, 26, w); if (drawn) { this.coiled = { look: this.pose.look }; this.round = 0; for (const n in want) this.coiled[n] = this.pose[n]; } else if (this.coiled && p.cast) { const u = (p.cast.let + (this.alpha - 1) * TICK) / POWERS.spear.swings, down = this.round = 0.2 * smooth(u); for (const n in this.coiled) q[n] = lerp(this.coiled[n], q[n], n === 'pitch' || n === 'head' ? down : smooth(u / 0.9)); rate = 1e4; } else this.round = 1; /* she turns first, then it's all arm, and she only sinks the rest of the way once the spear is gone */
      // Drawn back she stands with her feet apart. Thrown, she's in a deep lunge, the front knee bent and the other leg out long behind, and in the air one line from her hand to that foot.
      const foot = (n, f, x, y) => q[n].lerp(flat.clone().multiplyScalar(f).addScaledVector(side, x).setY(y ?? q[n].y), w); if (stands) { foot('footR', drawn ? 0.3 : 0.42, 0.06); foot('footL', drawn ? -0.3 : -0.76, -0.06, drawn ? undefined : -0.97); q.y = lerp(q.y, lerp(-0.06, -0.34, this.round ?? 1), w); feet = drawn ? 18 : 24; }
      else if (free && !drawn) { q.footL.lerp(dir(V(l.x, Math.max(l.y, -0.5), l.z)).multiplyScalar(-0.78).addScaledVector(side, -0.06).add(V(0, -0.22, 0)), w); foot('footR', 0.34, 0.08, -0.62); feet = 20; } }
    const o = this.pose, k = (r) => 1 - Math.exp(-r * dt);
    for (const n of ['y', 'pitch', 'twist', 'roll', 'head', 'look', 'cock', 'hips', 'toe', 'sole', 'tuck']) o[n] = lerp(o[n], q[n], k(rate));
    if (p.evade && !hung) { o.twist = q.twist; for (const n of ['handL', 'handR', 'bladeL', 'bladeR', 'footL', 'footR']) o[n].copy(q[n]); }
    for (const n of ['footL', 'footR']) o[n].lerp(q[n], k(feet));
    for (const n of ['handL', 'handR', 'bladeL', 'bladeR', 'elbowL', 'elbowR', 'edgeL', 'edgeR']) o[n].lerp(q[n], k(fast));
    if (p.grounded && !p.victor && !p.landing && !p.jump && !p.stun) for (const s of ['L', 'R']) { // hands and axes stay out of the ground, however low she is
      const h = o['hand' + s], b = dir(o['blade' + s]), sharp = Math.min(0, dir(o['edge' + s]).y) * 0.235, low = -0.86, under = low - (h.y + b.y * 0.98 + sharp); if (under <= 0) continue;
      h.y += under * 0.5; b.y = Math.min(0.9, Math.max(b.y, (low - sharp - h.y) / 0.98)); const f = Math.sqrt((1 - b.y * b.y) / Math.max(0.01, b.x * b.x + b.z * b.z)); b.x *= f; b.z *= f; o['blade' + s].copy(b);
    }
    if (this.brace.k > 0.05) for (const s of ['L', 'R']) { // the axe in her free hand stays out of the wall she hangs on
      const h = o['hand' + s], b = dir(o['blade' + s]), wall = lerp(-0.34, -0.64, this.brace.on) - 0.6 * (1 - this.brace.k); h.z = Math.max(h.z, (wall + 0.16) / 0.9); const most = (wall - h.z * 0.9) / 0.98; if (b.z >= most) continue; const f = Math.sqrt((1 - most * most) / Math.max(0.01, b.x * b.x + b.y * b.y)); b.x *= f; b.y *= f; b.z = most; o['blade' + s].copy(b);
    }
    // An arm on a rope points along it, whatever the rest of her is doing.
    if (p.vault && p.vault.at) { // the planted hand stays on the edge while she goes past it, as far as her arm reaches
      const u = p.vault.t / p.vault.time, k = p.vault.side < 0 ? -1 : 1, on = clamp01(u / 0.08) * (1 - smooth((u - 0.62) / 0.2)), turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(-o.pitch, o.twist, o.roll, 'YXZ')), to = p.vault.at.clone().add(V(0, 0.06, 0)).sub(this.group.position).applyQuaternion(this.group.quaternion.clone().invert()), root = V(k * B.shoulder, B.spine, -0.03).applyQuaternion(turn).add(V(0, B.pelvis + o.y, 0)), arm = to.sub(root).clampLength(0, ARM), at = root.add(arm); o[k > 0 ? 'handR' : 'handL'].lerp(V(at.x / 0.88, at.y + 0.08, at.z / 0.9), on);
    }
    if (sliding && p.world) { // her boots press on the wall she slides down, and never go through it, however she's turned
      const n = V(p.wallSlide.n.x, 0, p.wallSlide.n.z).normalize(), at = this.group.position, hit = p.world.raycast(at, n.clone().negate(), 1.6); if (hit) { const own = n.clone().applyQuaternion(this.group.quaternion.clone().invert()); for (const f of ['footL', 'footR']) o[f].addScaledVector(own, Math.max(0, 0.09 - hit.dist - o[f].dot(own) - 0.08 * own.y)); }
    }
    const clearAxes = p.world && !cutting && !p.primed && !held && !p.grabbed && !st && !p.landing && !p.sliding && this.brace.k < 0.3; this.gripping = clamp01((this.gripping || 0) + (winding || cutting ? 8 : -5) * dt); const shown = { ...o, planted: this.slab.k, gripping: this.gripping, taut: this.brace.k * (1 - this.brace.on) * this.ropes[HANDS.hook].on, soleL: lerp(o.sole, 1, this.brace.foot[0]), soleR: lerp(o.sole, 1, this.brace.foot[1]) }, chest = new THREE.Quaternion().setFromEuler(new THREE.Euler(-o.pitch, o.twist, o.roll, 'YXZ')), hips = V(0, B.pelvis + o.y, 0);
    const ways = roped.map((on, i) => { if (!on) return false; const way = pointing(i ? 1 : -1, wayTo(i).applyQuaternion(this.ahead.clone().invert()).applyQuaternion(chest.clone().invert())); if (!this.brace.k) return way; /* dangling, the arm goes straight to the hook, wherever a rope would have looked best */ const to = ropeRing(seated(p.hooks[0])).sub(pos).applyQuaternion(bare).applyQuaternion(this.ahead.clone().invert()).sub(hips).applyQuaternion(chest.clone().invert()).sub(V((i ? 1 : -1) * B.shoulder, B.spine, -0.03)); this.ropes[i].near = to.length(); return dir(way.lerp(dir(to), smooth(this.brace.k))); }); if (hung && this.joints) { const head = this.body.bones.head.matrix, back = chest.clone().invert(), horns = [-1, 1].map((e) => HORN.map(([x, y, z]) => V(x * e, y, z).multiplyScalar(SKULL).applyMatrix4(head).sub(hips).applyQuaternion(back))); ways.forEach((w, i) => { if (w) ways[i] = miss(w, V((i ? 1 : -1) * B.shoulder, B.spine, -0.03), horns); }); }
    this.ropes.forEach((r, i) => {
      const s = i ? 'R' : 'L', side = i ? 1 : -1; r.out = roped[i] || !loose && i === HANDS.hook && !!p.hooks && !!p.hooks[0] && p.hooks[0].state === 'returning' && !(p.attacking && p.cutHands && p.cutHands[i]); r.on = clamp01(r.on + (roped[i] ? dt / 0.05 : -dt / (cutting ? 0.06 : 0.2))); // `out`: that axe is at the end of the rope
      if (roped[i]) { const way = ways[i]; r.way = r.way && r.on > 0.2 ? dir(r.way.lerp(way, k(32))) : way; }
      if (!r.on || !r.way) return; const at = V(side * B.shoulder, B.spine, -0.03).addScaledVector(r.way, r.reach = clamp(this.brace.k ? clamp(r.near - 0.08, 0.3, ARM) : ARM, (r.reach || ARM) - 2.6 * dt, (r.reach || ARM) + 2.6 * dt)).applyQuaternion(chest).add(hips);
      if (wr && p.wallNormal) { const n = p.wallNormal.clone().applyQuaternion(rot.clone().invert()); at.addScaledVector(n, Math.max(0, -0.34 - at.dot(n))); } // never into the wall she's running on
      const from = shown['hand' + s] || o['hand' + s]; shown['hand' + s] = from.clone().lerp(V(at.x / 0.88, at.y + 0.08, at.z / 0.9), smooth(r.on)); shown['elbow' + s] = shown['elbow' + s].clone().multiplyScalar(1 - r.on);
    });
    this.trail(p, { on: !!(wr && p.wallNormal && !cutting && !p.primed && !held && !p.vault), side, climb, shown, chest, hips, rot, pos }, dt);
    // One hand on a rope and the other swinging: the free arm and its axe go round the rope arm, always on the side they came from.
    this.ropes.forEach((r, i) => {
      const f = 1 - i, S = 'LR'[i], F = 'LR'[f]; if (!r.on || this.ropes[f].on) { if (this.ropes[f].on || !r.on) this.shove[f].multiplyScalar(1 - k(12)); return; }
      const h = shown['hand' + F], push = clear([V((i ? 1 : -1) * B.shoulder, B.spine, -0.03).applyQuaternion(chest).add(hips), V(shown['hand' + S].x * 0.88, shown['hand' + S].y - 0.08, shown['hand' + S].z * 0.9)], [V((f ? 1 : -1) * B.shoulder, B.spine, -0.03).applyQuaternion(chest).add(hips), V(h.x * 0.88, h.y - 0.08, h.z * 0.9)], dir(shown['blade' + F]), this.sides, i);
      this.shove[f].lerp(push.multiplyScalar(r.on), k(cutting ? 60 : 40)); const by = this.shove[f]; shown['hand' + F] = h.clone().add(V(by.x / 0.88, by.y, by.z / 0.9));
    });
    if (wr && p.wallNormal && this.boards) this.boots(p.wallNormal, shown, dt);
    const two = this.twoHands(p, shown, chest, hips, rot, dt); // both hands on one weapon, or the left one back to throw
    const turns = cutting || p.victor || chop ? { turn: 60 * dt, sharp: true } : p.primed || held ? { turn: 14 * dt, sharp: true } : { turn: 1.5 * dt }; // how fast an axe may turn in her hand
    const axeOf = (j, i) => (this.ropes[i].out ? null : { position: j['grip' + 'LR'[i]], quaternion: facing(j['haft' + 'LR'[i]], j['edge' + 'LR'[i]]) });
    // Arms and axes that would pass through each other, or through her, are moved apart until they don't.
    const apartNow = !two && (winding || cutting || this.settle > 0), before = { at: { ...this.elbows.at }, pull: { ...this.elbows.pull }, grip: { ...this.elbows.grip } }, own = { L: shown.handL, R: shown.handR }; this.apart.forEach((v) => v.multiplyScalar(1 - k(12)));
    let j; for (let round = 0; ; round++) {
      for (const [i, s] of [[0, 'L'], [1, 'R']]) { const by = this.apart[i]; shown['hand' + s] = own[s].clone().add(V(by.x / 0.88, by.y, by.z / 0.9)); }
      this.elbows = { at: { ...before.at }, pull: { ...before.pull }, grip: { ...before.grip }, most: 32 * dt, rate: turns }; if (two && this.threw > 0 && (p.cast?.let !== undefined || this.since < 0.1)) this.elbows.most = 9; /* nothing holds the throwing arm back */ j = this.joints = joints(shown, this.elbows); if (round > 18) break;
      if (!apartNow) { const step = !two && !this.ropes[0].on && offLegs(j, axeOf(j, 0)); if (!step) break; this.apart[0].add(step).clampLength(0, 0.3); continue; }
      const free = [0, 1].map((i) => !this.ropes[i].on), move = (free[0] || free[1]) && untangle(j, [axeOf(j, 0), axeOf(j, 1)], V(0, 0.6, -0.8), free, this.turn < 0 ? 0.35 : 0.65); if (!move) break; move.forEach((m, i) => this.apart[i].add(m).clampLength(0, cutting ? 0.3 : 0.38));
    } if (this.boards && !p.grabbed && !st) { const now = { L: shown.handL, R: shown.handR }; j = this.clearOf(p, j, shown, now, dt, () => { this.elbows = { at: { ...before.at }, pull: { ...before.pull }, grip: { ...before.grip }, most: 32 * dt, rate: turns }; return this.joints = joints(shown, this.elbows); }); pos.copy(this.group.position); }
    this.body.pose(j, { pelvis: seat(o), chest: o.twist, head: face(o) });
    this.blades.forEach((g, i) => {
      const s = i ? 'R' : 'L', side = i ? 1 : -1, r = this.ropes[i], d = j['haft' + s]; g.position.copy(j['grip' + s]);
      g.quaternion.copy(facing(d, j['edge' + s]));
      r.line = r.out ? Math.min(1, (r.line || 0) + dt / 0.03) : Math.max(0, (r.line || 0) - dt / (cutting ? 0.05 : 0.18)); if (r.line) { const fore = dir(j['wrist' + s].clone().sub(j['elbow' + s])); g.quaternion.slerp(facing(fore, j['edge' + s]), smooth(r.line)); } // it comes back in line with her arm, then turns to where she holds it
      if (!this.boards && !r.out && p.grounded && !p.victor && !p.landing && !p.jump && !p.stun) { const deep = -1 - Math.min(...AXE_ENDS[i].map((c) => c.clone().applyQuaternion(g.quaternion).y + g.position.y)); if (deep > 0) { const out = V(d.x, 0, d.z).normalize(), up = new THREE.Quaternion().setFromAxisAngle(V(-out.z, 0, out.x), Math.min(0.5, deep * 1.15)); g.quaternion.premultiply(up); } } // the last bit, measured on the axe itself
      if (this.brace.k > 0.3) { const off = this.brace.n.clone().applyQuaternion(rot.clone().invert()); for (let n = 0; n < 6; n++) { // a cut made hanging on a wall slides along it, however she's turned (`off` is the way out from the wall)
        const way = V(0, 0, -1).applyQuaternion(g.quaternion), least = Math.min(0, ...AXE_ENDS[i].map((c) => c.clone().applyQuaternion(g.quaternion).dot(off))), wall = Math.min(-0.02, lerp(-0.4, -0.7, this.brace.on) - g.position.dot(off)); if (least >= wall) break;
        const was = way.dot(off), now = Math.min(0.95, was + (wall - least) * 1.1), side = way.clone().addScaledVector(off, -was); g.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(way, dir(side.setLength(Math.sqrt(1 - now * now)).addScaledVector(off, now)))); }
      }
      if (clearAxes && !this.boards && !r.out) for (let n = 0; n < 5; n++) { // beside a wall the axe leans away from it, turned about the hand that holds it
        let most = 0.004, arm = null, push = null; for (const c of AXE_ENDS[i]) {
          const at = c.clone().applyQuaternion(g.quaternion), to = at.clone().add(g.position).applyQuaternion(rot), l = to.length(), hit = p.world.raycast(pos, to.clone().divideScalar(l), l + 0.03, OBSTACLE); if (!hit || p.grounded && Math.abs(hit.normal.y) > 0.6) continue;
          const deep = (l + 0.03 - hit.dist) * -to.dot(hit.normal) / l; if (deep > most) { most = deep; arm = at; push = hit.normal; }
        }
        if (!arm) break; g.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(dir(arm), dir(arm.clone().addScaledVector(push.clone().applyQuaternion(rot.clone().invert()), most * 1.15))));
      }
      for (let n = 0; !i && n < 3; n++) { // leaning off a wall or the snow mustn't put it through a leg: the hand stays, the axe turns
        const step = offLegs(j, g); if (!step) break; const way = V(0, 0, -1).applyQuaternion(g.quaternion); g.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(way, dir(way.clone().addScaledVector(step, 2.4))));
      }
      if (p.victor && !i) { g.position.copy(HUNG.at); g.quaternion.copy(facing(HUNG.way, HUNG.edge)); }
      const out = V(0, 0, -1).applyQuaternion(g.quaternion); this.tips[i].copy(g.position).addScaledVector(out, 0.98).applyQuaternion(rot).add(pos); this.hands[i].copy(g.position).addScaledVector(out, 0.35).applyQuaternion(rot).add(pos);
    });
    { const L = j.gripL, R = j.gripR; this.grip = p.fire ? { at: L.clone().lerp(R, 0.5).applyQuaternion(rot).add(pos), turn: rot.clone().multiply(facing(dir(shown.bladeL.clone()), shown.edgeL)) } : null; this.spearAt = p.cast || this.threw > 0 ? { at: L.clone().applyQuaternion(rot).add(pos), way: dir((this.level || V(0, 0, -1)).clone().applyQuaternion(rot)) } : null; }
    this.glow.update(dt, p.fire ? [false, false] : p.attacking ? p.cutHands : [false, false], rot.clone().invert().multiply(this.eye || rot)); // the halo faces the camera
    this.strands.update(p, dt); this.raven.update(p, rot, dt, this.eye); this.thin.update(p.safe ? p.safeUntil - p.time : 0); this.struck.update(dt);
    this.belt.update({ p, dt });
    this.world = (v) => v.clone().applyQuaternion(rot).add(pos);
    // The end of her wooden arm, where the rope comes out.
    this.headPoint = this.world(V(0, 0, HUB).applyQuaternion(this.blades[HANDS.hook].quaternion).add(this.blades[HANDS.hook].position));
    this.reelPoint = [this.world(j['grip' + 'LR'[HANDS.hook]])];
  }
  // Where she's looking, as her body stands, and once the spear is off, the way it went.
  // How far through the throw her arm is. It gets faster all the way, lets go of the spear at `FLUNG`, and stops a moment later.
  swung(p) { const c = p.cast; if (!c) return 1 - (1 - FLUNG) * Math.exp(-(this.since ?? 9) * FLUNG * WHIP / POWERS.spear.swings / (1 - FLUNG)); return c.let === undefined ? 0 : FLUNG * clamp01((c.let + (this.alpha - 1) * TICK) / POWERS.spear.swings) ** WHIP; }
  aimed(p, rot) { const look = p.input?.look || p.forward; if (p.cast) this.sent = look.clone(); return dir((p.cast ? look : this.sent || look).clone().applyQuaternion(rot.clone().invert())); }
  // The burning sword (powers.js): both hands close together on its hilt, halfway between where the two axes would be. The spear: her left hand drawn back along the way she looks, and then flung out ahead.
  twoHands(p, shown, chest, hips, rot, dt) {
    // Whatever she does next ends it: a slash, a dash, a hook, running, leaving the ground or coming down on it.
    if (p.cast) this.since = 0; else this.since = (this.since ?? 9) + dt; const hook = p.hooks?.[0]?.state !== 'idle', away = this.sent && (p.input?.look || p.forward).dot(this.sent) < 0.5, busy = p.primed || p.attacking || p.fire, cut = busy || p.stun || p.grabbed || this.since > 0.2 && (away || p.burst || p.flip || p.evade || hook && !this.from?.hook || !!p.grounded !== this.from?.ground || p.grounded && p.speedXZ > 2); /* the swing of her arm itself always goes through, unless she's hit or strikes */ if (p.cast) this.from = { hook, ground: !!p.grounded };
    this.threw = p.cast ? THROW : Math.max(0, (cut ? Math.min(EASED, this.threw || 0) : this.threw || 0) - dt * (busy ? 3 : 1)); this.both = clamp01((this.both || 0) + (p.fire ? dt / 0.07 : -dt / 0.12)); const to = (v) => V(v.x / 0.88, v.y + 0.08, v.z / 0.9), from = (v) => V(v.x * 0.88, v.y - 0.08, v.z * 0.9);
    if (p.fire) { const k = smooth(this.both), way = dir(dir(shown.bladeL.clone()).add(dir(shown.bladeR.clone()))), mid = from(shown.handL).lerp(from(shown.handR), 0.5); for (const [s, off] of [['L', -0.09], ['R', 0.09]]) { shown['hand' + s] = shown['hand' + s].clone().lerp(to(mid.clone().addScaledVector(way, off)), k); shown['blade' + s] = way.clone(); shown['elbow' + s] = V(); } const edge = dir(dir(shown.edgeL.clone()).add(dir(shown.edgeR.clone()))); shown.edgeL = edge.clone(); shown.edgeR = edge; return true; }
    if (this.threw > 0) { // drawn back level with her shoulder, the elbow bent, the other arm straight out at him. Her left hand throws, since the right arm is the hook, and if that's out on its rope it stays there
      const l = this.aimed(p, rot), up = V(0, 1, 0), front = dir(l.clone().cross(up)).negate(), at = (k) => V(k * B.shoulder, B.spine, -0.01).applyQuaternion(chest).add(hips), go = this.swung(p), arc = Math.sin(Math.PI * clamp01(go) ** (1 / WHIP)), wall = (p.wallRun || p.wallSlide || p.skim) && p.wallNormal ? p.wallNormal.clone().applyQuaternion(rot.clone().invert()) : null, back = p.cast ? smooth(p.cast.t / (POWERS.spear.winds * 0.8)) : smooth(this.threw / EASED), full = B.upperArm + B.foreArm, high = clamp01((l.y - 0.4) / 0.4); /* thrown steeply up, her other arm goes down beside her, out of the camera's way */
      const drawn = at(-1).addScaledVector(l, -0.4).addScaledVector(up, 0.1).addScaledVector(front, 0.1), ahead = p.grounded ? dir(V(l.x, Math.max(l.y, -0.3), l.z)) : l.clone(), flung = at(-1).addScaledVector(l, full * 0.98).addScaledVector(up, 0.06); shown.lunge = back * go; shown.handL = shown.handL.clone().lerp(to(drawn.lerp(flung, go).addScaledVector(up, 0.2 * arc).addScaledVector(front, 0.1 * arc)), back); shown.bladeL = l.clone(); shown.elbowL = V(-0.3, -1, 0.3); this.level = l.clone(); if (wall) { const off = Math.max(0, 0.42 - drawn.dot(wall)) * (1 - go); shown.handL.add(wall.clone().multiplyScalar(off * back)); this.level = dir(l.clone().addScaledVector(wall, -0.3)); shown.bladeL = this.level.clone(); } // along a wall it stays out of the wood, its back end furthest
      if (!this.ropes[HANDS.hook].on) { const out = at(1).addScaledVector(ahead, full * 0.97).addScaledVector(up, 0.03), down = at(1).addScaledVector(dir(V(l.x, 0, l.z)), -full * lerp(0.86, 0.25, high)).addScaledVector(up, lerp(0.02, -0.45, high)).addScaledVector(front, -0.14); shown.handR = shown.handR.clone().lerp(to(out.lerp(down, go)), back); shown.bladeR = dir(shown.bladeR.clone()).lerp(dir(ahead.addScaledVector(up, 0.5)).lerp(dir(V(-l.x, lerp(0.1, -0.35, high), -l.z)).addScaledVector(front, -0.3), go), back); } // its blade up a little, clear of the snow and of the spear's line
      return true; }
    return false;
  }
  // Whether the blades are on her arm (`far` false), and how far open they are. It stays a hook there until she swings it.
  fold(far, open) { const b = this.blades[HANDS.hook], moving = !far && open > 0; this.fan.visible = moving; if (moving) this.fan.open(open); b.visible = !far; b.geometry = moving ? EMPTY : this.whole;
  }
  setVisible(v) { this.group.visible = v; }
}
