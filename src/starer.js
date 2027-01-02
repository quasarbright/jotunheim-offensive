// The laser giant's rules. He sits on top of the town's wall or on the ridge of a house's roof, shuts his own two eyes, opens a third one in his forehead, and burns whoever he can see that isn't going really fast.
// He's kin of Hymir, the giant in Hymiskviða whose stare bursts a pillar. He's built on the giants' bones, so his neck and hands are where the others' are. How he looks is in art/starer.js.
// Mike: "we either have to get to cover or we have to be moving super fast ... faster than a burst, maybe ... like screen shaking fast".
import { V, clamp, clamp01, dir } from './math.js';
import { Giant, BUILDS, reach, restPose, rotY, solvePose, toFace } from './giant.js';
import { closestOnSegment } from './world.js';
import { BURIED, CLIMB, EAVE, HIPS, WAYS, blend, dangle, fallTime, falling, gait, lowly, onWall, onWay, over, round, stands, stepsIn, walkTime, walkedTo, walking } from './climb.js';
import { CRAGS, RING, INWARD, SEAGATE, WALL_HEIGHT, WALL_THICK, joint } from './layout.js';
import { GIANT, HEAD, STARE, TICK, PARRY } from './config.js';

const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
// How he sits on a roof's ridge, in meters: `sits` from the ridge up to his hips, `feet` how far down in front of him each one is, `foot` and `hand` how far over the roof. `w`, `top`: only on houses at least this wide and this high. `open`: he has to see this much of the streets around.
const ROOF = { sits: 1.1, feet: [3.6, 3.1], foot: 0.7, hand: 0.45, w: 12, top: 20, open: 0.3 };
const arm = () => ({ c: V(), v: V() });
// Where he is (his hips are 8.62 m up from it) when he sits on `seat`.
const sitsAt = (s) => (s.slope ? s.at.clone().setY(s.at.y + ROOF.sits - 8.62) : s.at.clone().addScaledVector(V(-Math.sin(s.yaw), 0, -Math.cos(s.yaw)), WALL_THICK / 2 - 2.1).setY(WALL_HEIGHT + 1.35 - 8.62));
const pine = (c) => c.kind === 'pine';
export class Starer extends Giant {
  // `at` is a spot on the wall's middle line, `yaw` the way he faces, into the town. On a roof it's a spot on its ridge, and `slope` how far the roof drops per meter in front of him.
  constructor(city, at, yaw, rand = Math.random, slope = 0) {
    super(city, at, yaw, rand, false); this.perched = true; this.build = BUILDS.kinds[3]; this.pose = { ...restPose(this.build), arms: { L: null, R: null }, brow: 2.62 }; this.eye = { open: 0, power: 0 }; this.time = 0; this.head = [0, 0, 0]; this.spin = [0, 0, 0]; this.lean = 0; this.shut = 0;
    this.stage = 'rest'; this.left = STARE.first; this.target = null; this.end = null; this.lost = 0; this.aim = 0; this.fire = 0; this.wake = 0; this.beats = 0; this.burned = false; this.caught = null; this.back = null; /* his beam, sent back: { from, to, left }, see parry.js */ this.heldOff = false; this.slip = 0;
    this.slope = slope; this.pos.copy(at); if (slope) this.pos.y = at.y + ROOF.sits - 8.62; else { this.pos.addScaledVector(V(-Math.sin(yaw), 0, -Math.cos(yaw)), WALL_THICK / 2 - 2.1); this.pos.y = WALL_HEIGHT + 1.35 - 8.62; } this.prevPos.copy(this.pos); this.refresh(); this.sit(1); this.sit(1); this.prevLocal = this.local;
  }
  // Mike: "maybe the laser guys should actually just spawn like normal and have feet and arms and stuff ... but they try to climb onto roofs". He starts at the foot of the wall under `seat`, a spot from roofSeats() with `climb`, facing it.
  climb(seat) {
    const f = V(-Math.sin(seat.yaw), 0, -Math.cos(seat.yaw)); this.yaw = this.prevYaw = Math.atan2(f.x, f.z); this.pos.copy(seat.at).addScaledVector(f, seat.run + CLIMB.off).setY(0); this.prevPos.copy(this.pos); this.slope = 0; this.left = 2.2; this.wall = { stage: 'grab', t: 0, n: 0, from: 8.4, first: 8.4, h: 8.62, seat, wait: false, mix: null, look: { yaw: 0, up: 0, roll: 0 } }; this.head = [0, 0, 0]; this.spin = [0, 0, 0]; this.sit(TICK); this.prevLocal = this.local; return this;
  }
  // How far a whole stride takes him: big ones, a little less so that the last hold is just under the edge.
  get stride() { const w = this.wall; if (w.limp || this.footless.L || this.footless.R) return CLIMB.limp.step; const far = this.ledge - 1.4 - CLIMB.up - w.first, many = Math.max(1, Math.ceil(far / (CLIMB.step / 2) - 0.05)); return clamp(2 * far / many, 5, CLIMB.step); }
  // The underside of what's over the wall: a roof's eaves stick out and hang lower than the wall is high. His fingers stay under it until he reaches round it.
  get ledge() { const s = this.wall.seat; return s.slope ? s.top - EAVE.out * s.slope - 0.25 : s.top + 0.2; }
  // A house no taller than he is needs no climbing: he takes hold of the eaves from the ground.
  get short() { return this.ledge - 1.4 - CLIMB.up < this.wall.first - 0.1; }
  // Up out of the snow like any other giant, a few steps from the foot of that wall. Then he walks up to it and climbs.
  rise() { const w = this.wall; w.stage = 'rise'; w.landed = 0; w.off = CLIMB.from; w.foot = this.pos.clone(); this.downAs = 'snow'; this.stand(w.off); this.sit(TICK); this.prevLocal = this.local; this.emit('burrow', { point: this.pos.clone(), dig: 0 }); return this; }
  // Puts him `off` meters out from where he hangs on the wall.
  stand(off, still = true) { const w = this.wall; w.foot ||= this.pos.clone(); w.off = off; this.pos.copy(w.foot).addScaledVector(this.forward, -off); if (still) this.prevPos.copy(this.pos); }
  get climbing() { return !!this.wall && ['grab', 'climb', 'hang'].includes(this.wall.stage); }
  get buried() { return !!this.wall && this.wall.stage === 'rise' && this.wall.t < BURIED; }
  // Whether his feet can be cut: on the wall, and stood at the foot of it. Mike: "their feet can actually still be weak spots".
  get legsOpen() { return this.climbing || this.afoot; }
  get afoot() { return !!this.wall && ['stand', 'step', 'low'].includes(this.wall.stage); }
  // At the foot of the wall for good: he can't climb anymore, so he shoots from there. Mike, about limbs that stay off: "if he has an arm, he should keep using it".
  get low() { return !!this.wall && this.wall.stage === 'low'; }
  get lame() { return this.injured.L === Infinity || this.injured.R === Infinity || this.injured.knee === Infinity && (this.footless.L || this.footless.R); } // something he climbs with won't grow back
  // As far up as his legs let him: on his feet, on one knee, or sat in the snow, held up by a hand. With neither he stays on his back.
  get rises() { const feet = 2 - this.footless.L - this.footless.R; return feet === 2 ? 'stand' : feet ? 'kneel' : this.handless ? null : 'sit'; }
  get whole() { return this.injured.L <= 0 && this.injured.R <= 0 && !this.footless.L && !this.footless.R; }
  // Whether he holds still enough to shoot: never while he moves. Mike: "He shouldn't be able to move, like walk around or anything when he is lasering you."
  get steady() { const w = this.wall; return !w || w.stage === 'low' && w.t > 1 && !w.spin || w.stage === 'hang' && w.t > 1.2 || w.stage === 'climb' && w.wait && w.n % 0.5 === 0; }
  // The third eye can only be cut while it's open, and then it's the end of him.
  get eyeOpen() { return !this.dead && this.eye.open > 0.45; }
  get staring() { return ['aim', 'hold', 'fire'].includes(this.stage); }
  // How close he is to burning somebody, from 0. The arrow on screen goes to whoever is closest to it.
  get lit() { return this.stage === 'fire' ? STARE.fire - this.left : 0; } // how long the beam has been out (s)
  get source() { return this.joints.eyes.clone(); }
  sees(player) { if (this.wall && !this.low) return this.climbing && Math.abs(this.facing(player.pos)) < STARE.round && this.joints.eyes.distanceTo(player.pos) < STARE.far && this.clear(player.pos); return this.clear(player.pos) && Math.abs(this.facing(player.pos)) < STARE.wide && this.joints.eyes.distanceTo(player.pos) < STARE.far; }
  // Where his head points, and how far his eye is turned in it to look at something (radians). It turns no further than `STARE.eye`, so his head has to bring it round to you. Mike: "There should be a maximum angle that the eye can rotate along his head, and his head should try to keep track of you."
  get ahead() { const [turn, down, roll] = this.head, a = this.yaw + turn - Math.atan2(Math.sin(down) * Math.sin(roll), Math.cos(down)), e = Math.sin(down) * Math.cos(roll), c = Math.sqrt(1 - e * e); return V(-Math.sin(a) * c, -e, -Math.cos(a) * c); }
  turned(at) { return at.clone().sub(this.source).angleTo(this.ahead); }
  // The way from his eye to there, or as near to it as the eye can turn.
  wayTo(at) { const way = dir(at.clone().sub(this.source)), front = this.ahead, off = way.angleTo(front); if (off <= STARE.eye) return way; const side = way.addScaledVector(front, -way.dot(front)); if (side.lengthSq() < 1e-6) side.set(0, 1, 0); return front.multiplyScalar(Math.cos(STARE.eye)).addScaledVector(side.normalize(), Math.sin(STARE.eye)); }
  // Nothing solid between his eye and there. A pine hides you from him (`sees`), but his beam goes through it (`through`).
  // On a wall his own arms and shoulders are in the way of anything above him, and the wall of anything behind it. Mike: "the laser shouldn't end up going through him".
  clear(p, through = false) { const from = this.source, to = p.clone().sub(from), d = to.length(), way = to.divideScalar(d), near = this.wall && !this.low ? 0 : 5; if (this.wall && !this.low) { const j = this.joints, end = from.clone().addScaledVector(way, 8); if (way.y > 0.75) return false; for (const s of ['L', 'R']) for (const [a, b] of [['shoulder', 'elbow'], ['elbow', 'wrist']]) for (const u of [0.35, 0.7, 1]) { const q = j[a + s].clone().lerp(j[b + s], u); if (closestOnSegment(q, from, end).distanceTo(q) < 0.75) return false; } } const hit = this.world.raycast(from.addScaledVector(way, near), way, d - near, undefined, through ? pine : null); return !hit || !!hit.giant; }

  tick(player, others, dt = TICK) {
    this.prevPos.copy(this.pos); this.prevYaw = this.yaw; this.prevLocal = this.local; this.t += dt; this.time += dt; this.sway += dt; this.contact = Math.max(0, this.contact - dt); this.bump = Math.max(0, this.bump - dt);
    for (const k of ['L', 'R']) { const was = this.injured[k]; this.injured[k] = Math.max(0, was - dt); if (was > GIANT.buds && this.injured[k] <= GIANT.buds) this.emit('regrow', { part: 'wrist' + k, point: this.point('wrist' + k) }); if (!this.injured[k]) this.severed[k] = false; }
    if (!this.dead && this.injured.knee > 0) { const was = this.injured.knee; this.injured.knee = Math.max(0, was - dt); for (const k of ['L', 'R']) { if (this.footless[k] && was - GIANT.footGrows > GIANT.buds && this.injured.knee - GIANT.footGrows <= GIANT.buds) this.emit('regrow', { part: 'heel' + k, point: this.point('heel' + k) }); if (this.injured.knee <= GIANT.footGrows) this.footless[k] = false; } if (!this.injured.knee) this.cutLegs = { L: false, R: false }; }
    if (this.dead) { this.deadFor += dt; if (this.deadFor > 9) this.gone = true; this.fire = 0; if (this.wall && this.wall.stage === 'fall') this.scale(dt); } else { if (this.wall && !this.climbing && !this.low) { if (this.stage !== 'rest') this.settle(); this.wake = Math.max(0, this.wake - dt / 0.3); this.fire = this.aim = 0; this.end = null; } else this.stare(player && !player.dead ? player : null, dt); if (this.wall) { this.mind(player && !player.dead ? player : null, dt); if (this.low) this.shuffle(player && !player.dead ? player : null, dt); this.scale(dt); } }
    this.topple(dt); this.sit(dt);
  }
  // Stay near him on the wall, where he can see you, and his head comes round to you. Then he stops and shoots. Mike: "if you spend too much time, like, to the right of him or something, he just, like, turns his head at you".
  mind(p, dt) { const w = this.wall, by = p && this.climbing && p.pos.distanceTo(this.joints.eyes) < STARE.near && this.sees(p); w.near = clamp((w.near || 0) + (by ? dt : -2 * dt), 0, STARE.minds + 0.5); if (w.near >= STARE.minds && by) { w.watch = p.pos.clone(); if (this.stage === 'rest') this.left = Math.min(this.left, 0.3); } else if (!w.near) w.watch = null; }
  // Rests, wakes, follows you with a thin light, falls silent for a moment, burns, and shuts the eye again.
  // 0 to 1 over the last moment before he fires: how much of his light is back in his eye.
  get brew() { return this.stage === 'hold' && !this.dead ? clamp01(1 - this.left / STARE.hold) : 0; }
  next(stage) { this.stage = stage; this.left = STARE[stage]; }
  stare(p, dt) {
    this.was = this.end; const see = !!p && this.sees(p); this.left -= dt; this.slip += ((p && p.speed >= STARE.dodge ? 1 : 0) - this.slip) * (1 - Math.exp(-dt * 9)); // while you're too fast for him his light goes faint, so you can tell
    if (this.stage === 'rest') { this.wake = Math.max(0, this.wake - dt / 0.8); this.fire = this.aim = 0; this.end = null; this.due = 0; if (this.left <= 0) { this.target = this.behind = null; if (see) this.due = 1; if (see && this.heldOff) this.left = 0; else if (see && !this.steady) this.wall.wait = true; else if (see) { this.next('wake'); this.alert = 100; this.emit('alerted'); this.emit('stare'); } else this.alert = 0; } return; }
    if (see) { this.lost = 0; if (['wake', 'aim', 'hold'].includes(this.stage)) { this.target ||= p.pos.clone(); this.chase(p, see, dt, STARE.track); } } else this.lost += dt;
    if (this.stage === 'wake') { this.wake = clamp01(this.wake + dt / STARE.wake); if (this.left <= 0) { this.next('aim'); this.beats = 0; } }
    else if (this.stage === 'aim') { // behind something the light fades again, and he gives up when it's gone
      this.aim = clamp01(this.aim + (see && this.target && this.turned(p.pos) > STARE.eye ? 0 : see || this.lost < STARE.blink ? 1 : -STARE.fades) * dt / STARE.aim); // while his head is still coming round to you it grows no brighter
      this.beats -= dt; if (this.beats <= 0 && see) { this.beats = 0.62 * (1 - this.aim) ** 1.1 + 0.11; this.emit('lock', { k: this.aim, point: this.source }); }
      if (this.aim >= 1) { this.next('hold'); this.emit('brew', { point: this.source, time: STARE.hold }); } else if (this.aim <= 0 && !see) this.rest();
    } else if (this.stage === 'hold') { if (this.left <= 0) { this.next('fire'); this.burned = false; this.emit('beam', { point: this.source }); } }
    else if (this.stage === 'fire') { if (!p && this.burned) this.left = Math.min(this.left, 0.22); /* she's in pieces: the light goes, so you see them */ this.fire = clamp01((STARE.fire - this.left) / 0.07) * clamp01(this.left / 0.25); if (p && !this.burned) this.chase(p, see, dt); if (this.left <= 0) { this.emit('rested'); return this.rest(); } }
    if (this.target) { const from = this.back ? this.back.from : this.caught && this.caught.met && p ? p.pos : null; this.end = from && p ? from.clone().addScaledVector(dir(this.source.sub(from)), 1.7) : this.reachOf(this.target); } // sent back, it stops at her blades
  }
  clang() { if (this.dead || this.stage === 'rest') return false; this.emit('rested'); this.rest(); return true; } // rung while the drum protects him: the eye shuts, and he starts over
  rest() { this.next('rest'); this.lost = 0; if (this.wall) this.wall.wait = false; }
  // The thin light and the beam both come after you in one smooth line, the light faster, right up to the moment he fires. So what you see while he charges is what you get: if it's on you, he'll hit. Mike: "Laser tracking should be faster on the charge than when he's actually firing".
  // Going really fast neither gets there: they slide off to just behind you.
  chase(p, see, dt, most = STARE.sweep) {
    if (!see) return; const from = this.source, way = dir(p.pos.clone().sub(from)), side = p.vel.clone().addScaledVector(way, -p.vel.dot(way)); if (side.lengthSq() < 4) side.set(0, 1, 0).addScaledVector(way, -way.y); // where the light is, seen from his eye
    side.normalize().negate(); this.behind = this.behind ? this.behind.lerp(side, 1 - Math.exp(-dt * STARE.swing)) : side; this.behind.addScaledVector(way, -this.behind.dot(way)); if (this.behind.lengthSq() < 0.01) this.behind.copy(side); this.behind.normalize();
    const to = p.pos.clone().addScaledVector(this.behind, STARE.miss * this.slip).sub(this.target), step = Math.min(to.length() * (1 - Math.exp(-dt * STARE.hunt)), most * dt); this.target.add(to.setLength(step));
  }
  // Where the light stops: the first solid thing on its way, or far off past what it's aimed at.
  reachOf(at) { const from = this.source, way = this.wayTo(at), out = from.clone().addScaledVector(way, 5), hit = this.world.raycast(out, way, 400, undefined, pine); return hit && !hit.giant ? out.addScaledVector(way, hit.dist) : out.addScaledVector(way, Math.max(hit ? 400 : 0, 400)); }
  // Where it ends in a picture drawn `alpha` of the way from the last step to this one. It turns smoothly even when what it hits jumps from a near roof to a far wall.
  endAt(alpha) { if (!this.end || !this.was) return this.end; const from = this.source, to = this.end.clone().sub(from), was = dir(this.was.clone().sub(from)); return from.addScaledVector(dir(was.lerp(dir(to.clone()), alpha)), to.length()); }
  // Whether the beam is on her right now. It counts from the moment it's at full strength.
  burns(p) { return this.stage === 'fire' && !this.burned && !this.caught && this.fire >= 1 && this.lit >= PARRY.window && /* not while it can be sent back */ !!this.end && p.speed < STARE.dodge && closestOnSegment(p.pos, this.source, this.end).distanceTo(p.pos) < STARE.width && this.clear(p.pos, true); }

  // --- being cut -------------------------------------------------------------------------------
  // A cut hand, or a chip out of his neck, makes him shut the eye and start over.
  settle() { if (this.stage !== 'rest') { this.rest(); this.left = STARE.hurt; } }
  // With one hand left he still sits up again. With none he lies there for good, and on the ground only once he has no foot to get up on either.
  get handless() { return this.injured.L === Infinity && this.injured.R === Infinity; }
  get crippled() { return this.handless && (!this.wall || this.footless.L && this.footless.R); }
  hurtHand(side) {
    this.injured[side] = this.lasts('hands', GIANT.handHeals); this.severed[side] ||= true; this.settle(); const w = this.wall; if (this.climbing || w && w.stage === 'over' && w.t < CLIMB.over * 0.42) return this.loose(side);
    if (!w) { this.tip ||= { side, a: 0, v: 0.5, hits: 0, up: 0 }; this.tip.lies = STARE.tip.lies; } else if (this.low && w.how === 'sit' && this.handless) this.drop(side === 'L' ? 1 : -1); // that hand was all that held him up
  }
  // His hands are all that keeps him upright. Losing one tips him over onto that side, and he lies there, eye shut, for `STARE.tip.lies` seconds before he pushes himself up with the other. Mike: "Losing just one hand should make him fall over onto that side."
  topple(dt) {
    const d = this.tip, T = STARE.tip; if (!d || this.dead || this.wall) return; const s = d.side; this.stage = 'rest'; this.left = Math.max(this.left, STARE.first);
    d.lies = (d.lies || 0) - dt; if (this.crippled || (this.injured.L > 0 || this.injured.R > 0) && d.lies > 0) { if (d.up) Object.assign(d, { up: 0, v: 0 }); d.v += T.pull * Math.sin(d.a + 0.25) * dt; d.a += d.v * dt; if (d.a >= T.to) { d.a = T.to; if (d.v > 0.3) { d.hits++; if (d.hits === 1) this.emit('drop', { points: ['shoulder' + s, 'headTop'].map((n) => this.out(this.local[n]).setY(this.pos.y + 8.62 - 1.1)), k: T.thud, fall: true }); } d.v = d.v > 0.6 ? -0.16 * d.v : 0; } }
    else { d.from ??= d.a; d.up = Math.min(1, d.up + dt / T.up); d.a = d.from * (1 - smooth(d.up)); if (d.up >= 1) this.tip = null; }
  }
  hurtKnee(side) { if (!this.legsOpen) return false; const off = (side === 'both' ? ['L', 'R'] : [side]).filter((s) => !this.footless[s]); if (!off.length) return false; for (const s of off) this.cutLegs[s] = this.footless[s] = true; this.injured.knee = this.lasts('legs', GIANT.kneeHeals); this.settle(); if (this.afoot) this.drop(side === 'L' ? 1 : -1); else this.mixIn(0.5); return true; }
  chip(from) { const was = super.chip(from); this.settle(); return was; }
  kill() { if (this.climbing || this.afoot || this.wall && this.wall.stage === 'over' && this.wall.t < CLIMB.over * 0.5) this.drop(); this.dead = true; this.eye.open = this.eye.power = 0; this.aim = this.fire = 0; this.end = null; this.emit('death'); }

  // --- on the side of a house ------------------------------------------------------------------
  mixIn(time) { this.wall.mix = { from: this.local, t: 0, time }; }
  to(stage, time = 0.4) { const w = this.wall; if (time) this.mixIn(time); else w.mix = null; w.stage = stage; w.t = 0; }
  // Off the wall, or over from where he stands: onto his back.
  drop(turn = 1) { const w = this.wall; w.h = Math.max(4, this.local.pelvis.y); w.land = fallTime(w.h); w.turn = turn; this.to('fall', 0.22); this.downAs = 'back'; }
  // A hand is off: he hangs from the other one, or he falls. Says which. With only the ground under him he just waits for it to grow back.
  loose(side) {
    const w = this.wall, held = side === 'L' ? 'R' : 'L', at = this.local['wrist' + held].clone(); if (w.stage === 'grab') { this.to('stand', 0.5); return null; } if (w.stage === 'hang' ? side === w.held : this.injured[held] > 0) { this.drop(side === 'L' ? 1 : -1); this.emit('letgo', { point: this.point('chest') }); return 'belayed'; }
    w.held = held; w.at = V((held === 'R' ? 1 : -1) * CLIMB.wide, at.y, -(CLIMB.off - 0.5)); this.to('hang', 0.45); this.emit('hang', { side: held, point: this.point('wrist' + held) }); return 'hanging';
  }
  scale(dt) {
    const w = this.wall, limp = this.footless.L || this.footless.R, was = w.n; w.t += dt; if (w.mix && (w.mix.t += dt) >= w.mix.time) w.mix = null; const grip = (s, k = 1) => this.emit('grip', { k, point: this.point((k < 1 ? 'toe' : 'fingers') + s) });
    if (WAYS[w.stage]) { // out of the snow, or up off his back
      const { frames, time } = WAYS[w.stage], snow = w.stage === 'rise'; for (; w.landed < frames.length && frames[w.landed].t <= w.t; w.landed++) { const { hit, dig, k } = frames[w.landed]; if (dig && snow) this.emit('burrow', { point: this.point(['', 'wristR', 'wristL', 'headTop'][dig]).clone().setY(0), dig }); if (hit) this.emit('drop', { points: hit.map((n) => this.point(n).clone().setY(0)), k }); }
      if (w.t >= time) { this.downAs = null; if (w.stage === 'prop') this.settleLow(0.9); else this.to('stand', 0.25); }
    } else if (w.stage === 'stand') { if (w.t > 0.15 && this.lame) this.settleLow(0.4); else if (w.t > 0.15 && this.whole) { if (w.off > 0.05) { w.walk = w.off; w.steps = 0; this.to('step', 0.3); } else { w.n = 0; w.from = w.first; w.limp = false; this.to('grab', 0); } } }
    else if (w.stage === 'step') { this.stand(walkedTo(w.walk, w.t), false); for (; w.steps < stepsIn(w.walk) && w.t >= (w.steps + 0.85) * CLIMB.pace; w.steps++) this.emit('step', { heavy: true }); if (w.t >= walkTime(w.walk)) { this.stand(0, false); this.to('stand', 0.2); } }
    else if (w.stage === 'grab') { if (w.t >= CLIMB.grab) { grip('L'); grip('R'); w.stage = 'climb'; w.t = 0; if (this.short) { w.h = this.local.pelvis.y; this.to('over', 0.5); } } }
    else if (w.stage === 'climb') {
      const at = (n) => n % 0.5 === 0; if (at(w.n)) { if (w.wait || this.stage !== 'rest') return; if (gait(w.from, w.n, limp, this.stride).h + CLIMB.up + (limp ? 3.5 : 1.6) >= this.ledge) { w.h = this.local.pelvis.y; return this.to('over', 0.5); } if (w.limp !== limp) { w.from = gait(w.from, w.n, w.limp, this.stride).h - gait(0, w.n, limp, this.stride).h; w.limp = limp; this.mixIn(0.6); } }
      const next = Math.floor(w.n * 2 + 1) / 2, n = Math.min(next, w.n + dt / (limp ? CLIMB.limp.beat : CLIMB.beat)); w.n = next - n < 1e-6 ? next : n; w.h = gait(w.from, w.n, limp, this.stride).h; for (const [u, s, k] of [[0.36, 'R', 1], [0.46, 'R', 0.5], [0.86, 'L', 1], [0.96, 'L', 0.5]]) { const x = Math.floor(was) + u; if (was < x && w.n >= x && (k === 1 || !this.footless[s])) grip(s, k); }
    } else if (w.stage === 'hang') { if (this.injured.L <= 0 && this.injured.R <= 0 && this.stage === 'rest') { const up = w.at.y, S = this.stride; w.limp = limp; w.n = w.held === 'L' ? 0 : 0.5; w.from = w.held === 'L' ? up - CLIMB.up : up - CLIMB.up - S / 2; w.from += up - gait(w.from, w.n, limp, this.stride)[w.held].y; w.wait = false; this.to('climb', 0.9); } }
    else if (w.stage === 'fall') { if (w.t >= w.land) { w.stage = 'lie'; this.emit('drop', { points: ['pelvis', 'chest', 'headTop'].map((k) => this.point(k).setY(0)), k: 1, fall: true }); } }
    else if (w.stage === 'lie') { if (this.dead) return; const lame = this.lame, how = lame && this.rises; if ((lame ? how : this.whole) && w.t > w.land + (lame ? STARE.tip.lies : 1.5)) { // he gets up: for the wall again if he's whole, else as far as his legs let him
      const by = this.local.pelvis.z - HIPS, back = (j) => { const o = {}; for (const n in j) o[n] = /^(hinge|palm)/.test(n) ? j[n] : j[n].clone().setZ(j[n].z - by); return o; }; this.stand((w.off || 0) + by); this.local = back(this.local); this.prevLocal = back(this.prevLocal); w.landed = 0; w.hand = this.injured.R > 0 && this.injured.L <= 0 ? 'L' : 'R'; this.to(lame && how !== 'stand' ? 'prop' : 'up', 0.6); this.emit('getup'); } }
    else if (w.stage === 'over') { const u = w.t / CLIMB.over; for (const [x, s, k] of [[0.2, 'R', 0.5], [0.3, 'L', 0.5], [0.62, 'R', 1], [0.6, 'R', 0.5], [0.72, 'L', 1], [0.7, 'L', 0.5], [0.88, 'R', 1], [0.95, 'L', 0.7]]) if (u >= x && u - dt / CLIMB.over < x) grip(s, k); if (u >= (w.seat.slope ? 1 : 0.82)) this.to('turn', 0); }
    else if (w.stage === 'turn') this.about(dt);
  }
  // Down there for good: his hips go over the spot he turns on.
  settleLow(time) { const w = this.wall, how = w.how = this.rises, z = how === 'sit' ? this.local.pelvis.z : 0; if (z) { const back = (j) => { const o = {}; for (const n in j) o[n] = /^(hinge|palm)/.test(n) ? j[n] : j[n].clone().setZ(j[n].z - z); return o; }; this.stand((w.off || 0) + z); this.local = back(this.local); this.prevLocal = back(this.prevLocal); } w.off = 0; w.foot = this.pos.clone(); w.spin = null; w.cool = 0.3; w.spare = this.footless.L ? 'L' : 'R'; this.left = STARE.first; this.head = [0, 0, 0]; this.spin = [0, 0, 0]; if (how === 'sit') this.downAs = 'sit'; this.to('low', time); }
  // You get round behind him and he comes round after you, in steps, or shoving himself along in the snow. Never while he's shooting.
  shuffle(p, dt) {
    const w = this.wall, T = CLIMB.turns; if (w.spin) { const s = w.spin; s.t += dt; const u = clamp01(s.t / s.time); this.yaw = s.from + s.by * smooth(u); if (s.steps < s.beats && u >= (s.steps + 0.8) / s.beats) { s.steps++; this.emit('step', { heavy: w.how === 'stand' }); } if (u >= 1) { w.spin = null; w.cool = 0.25; } return; }
    w.cool -= dt; if (!p || this.stage !== 'rest' || w.t < 0.8 || w.cool > 0) return; const off = this.facing(p.pos); if (Math.abs(off) < T.from) return; const by = clamp(off, -T[w.how], T[w.how]); w.spin = { from: this.yaw, by, t: 0, time: T.time[w.how] * (0.5 + 0.5 * Math.abs(by) / T[w.how]), steps: 0, beats: w.how === 'stand' ? 3 : 1 };
  }
  // On the ridge: up onto his feet, round to face the street, and down on it.
  about() { const w = this.wall, u = clamp01(w.t / (w.seat.slope ? CLIMB.turn : CLIMB.turn + 1.6)); w.end ||= { yaw: this.yaw, pos: this.pos.clone(), from: this.local }; if (u >= 1) { const s = w.seat; this.wall = null; this.slope = s.slope; this.yaw = this.prevYaw = s.yaw; this.pos.copy(sitsAt(s)); this.prevPos.copy(this.pos); this.left = 0.8; this.head = [0, 0, 0]; this.spin = [0, 0, 0]; this.lean = 0; for (const q of ['L', 'R']) if (this.injured[q] > 0) this.tip ||= { side: q, a: 0, v: 0.5, hits: 0, up: 0 }; this.emit('seated', { point: this.point('pelvis') }); } }
  // Where he is now, in the wall's frame.
  cling(dt) {
    const w = this.wall, B = this.build, legs = { L: !this.footless.L, R: !this.footless.R }, sees = this.stage !== 'rest' ? this.target : this.climbing ? w.watch : null, look = sees ? rotY(sees.clone().sub(this.joints.eyes), -this.yaw) : null, L = CLIMB.look; let want = { yaw: 0, up: w.stage === 'climb' && !w.wait ? 0.55 : 0.2 };
    if (look) { let a = Math.atan2(-look.x, -look.z); if (Math.abs(a) > 2.5) a = Math.abs(a) * Math.sign(this.head[0] || a); want = { yaw: clamp(a, -L.side, L.side), up: clamp(Math.atan2(look.y, Math.hypot(look.x, look.z)), -L.down, L.up) }; }
    [[want.yaw, STARE.turn], [-want.up, STARE.turn], [-want.yaw * 0.12, STARE.turn]].forEach(([to, most], i) => { this.spin[i] = clamp(this.spin[i] + ((to - this.head[i]) * 7 - this.spin[i] * 5) * dt, -most, most); this.head[i] += this.spin[i] * dt; }); const face = { yaw: this.head[0], up: -this.head[1], roll: this.head[2] };
    let j; const stay = () => this.short ? over(B, 8.62, w.seat.top, w.seat.slope, w.seat.run, 0) : onWall(B, gait(w.from, w.n, w.limp, this.stride), face, { legs, time: this.time, effort: 0 });
    if (this.low) return this.crouched(dt);
    if (WAYS[w.stage]) j = onWay(B, w.stage, w.t, w.hand);
    else if (w.stage === 'stand') j = stands(B, this.time);
    else if (w.stage === 'step') j = walking(B, w.walk, w.t);
    else if (w.stage === 'grab') j = blend(stands(B, this.time), stay(), smooth(w.t / CLIMB.grab));
    else if (w.stage === 'climb') { const g = gait(w.from, w.n, w.limp, this.stride); j = onWall(B, g, face, { legs, time: this.time, effort: g.work, sag: w.sag = (w.sag || 0) + ((w.wait && w.n % 0.5 === 0 ? 0.55 : 0) - (w.sag || 0)) * (1 - Math.exp(-dt * 2.6)) }); }
    else if (w.stage === 'hang') j = dangle(B, w.held, w.at, w.t, face, { legs });
    else if (w.stage === 'fall' || w.stage === 'lie') j = falling(B, w.h, w.t, w.turn);
    else if (w.stage === 'over') j = over(B, w.h, w.seat.top, w.seat.slope, w.seat.run, clamp01(w.t / CLIMB.over), this.time, this.short ? null : gait(w.from, w.n, w.limp, this.stride));
    else if (w.stage === 'turn') j = this.turning(clamp01(w.t / (w.seat.slope ? CLIMB.turn : CLIMB.turn + 1.6)));
    if (w.mix) j = blend(w.mix.from, j, smooth(w.mix.t / w.mix.time)); this.local = j; for (const n of ['gripL', 'gripR', 'flatL', 'flatR']) this.pose[n] = 0; this.refresh();
  }
  // For a clip, which only keeps the pose: on a wall, or tipped over, his shape isn't in that alone.
  reshape() { this.local = this.prevLocal = solvePose(this.pose); if (this.dead || !this.wall && !this.tip) return; this.refresh(); this.sit(0); }
  // At the foot of the wall, his head on you like when he sits up there.
  crouched(dt) {
    const w = this.wall, look = this.target && this.stage !== 'rest' ? this.target.clone().sub(this.joints.eyes) : null, at = look ? toFace(rotY(look, -this.yaw), 0.95) : { yaw: 0, up: 0, roll: 0 };
    [[at.yaw, STARE.turn], [clamp(-at.up, -0.95, 0.6), STARE.turn], [at.roll, STARE.turn]].forEach(([want, most], i) => { this.spin[i] = clamp(this.spin[i] + ((want - this.head[i]) * 7 - this.spin[i] * 5) * dt, -most, most); this.head[i] += this.spin[i] * dt; });
    const s = w.spin, u = s ? clamp01(s.t / s.time) : 0; let j = lowly(this.build, w.how, { hand: w.hand, cut: w.spare, head: this.head, time: this.time, heave: s && w.how !== 'stand' ? Math.sin(Math.PI * u) : 0 }); if (s && w.how === 'stand') j = round(j, u, s.by * smooth(u), s.by);
    if (w.mix) j = blend(w.mix.from, j, smooth(w.mix.t / w.mix.time)); this.local = j; for (const n of ['gripL', 'gripR', 'flatL', 'flatR']) this.pose[n] = 0; this.refresh();
  }
  turning(u) {
    const w = this.wall, s = w.seat; w.end ||= { yaw: this.yaw, pos: this.pos.clone(), from: this.local }; if (!w.sat) { const t = new Starer(this.city, s.at, s.yaw, () => 0.5, s.slope); w.sat = t.local; w.up = (() => { const p = { ...restPose(this.build), arms: { L: null, R: null }, brow: 2.62 }; p.pelvisY = 8.62 + 5.4; p.pitch = 0.65; p.headPitch = -0.2; for (const [q, i] of [['L', -1], ['R', 1]]) { p['foot' + q].set(i * 2, 8.62 + (s.slope ? -0.6 : 0.6), 0.3 * i); p['hand' + q].set(i * 3.6, 8.62 + 5.6, -2.4); } return solvePose(p); })(); if (!s.slope) w.out = (() => { const p = { ...restPose(this.build), arms: { L: null, R: null }, brow: 2.62 }; p.pelvisY = 9.1; p.pitch = 0.15; p.headPitch = 0.2; for (const [q, i] of [['L', -1], ['R', 1]]) { p['foot' + q].set(i * 1.7, 8.7, -5.6 - 0.5 * i); p['hand' + q].set(i * 3.4, 7.95, 1.1); } return solvePose(p); })(); }
    // The first half in the wall's frame, moved to the ridge, then the seat's own.
    const flat = !s.slope, sit = sitsAt(s), ridge = flat ? sit.clone().addScaledVector(V(Math.sin(s.yaw), 0, Math.cos(s.yaw)), 1.6).setY(WALL_HEIGHT - 8.62) : s.at.clone().setY(s.at.y - 8.62), part = flat ? (u - 0.12) / 0.42 : (u - 0.18) / 0.72, come = Math.PI * smooth(part), yaw = w.end.yaw + come, feet = (j) => (part > 0 && part < 1 ? round(j, part, come, Math.PI) : j), c = Math.cos(w.end.yaw), n = Math.sin(w.end.yaw), d = ridge.clone().sub(w.end.pos), off = V(d.x * c - d.z * n, d.y, d.x * n + d.z * c), first = {}; for (const k in w.end.from) first[k] = /^hinge/.test(k) ? w.end.from[k] : w.end.from[k].clone().sub(off);
    this.yaw = yaw; this.pos.copy(ridge); if (flat) { this.pos.lerp(sit, smooth((u - 0.54) / 0.26)); return u < 0.54 ? feet(blend(first, w.up, smooth(u / 0.3))) : u < 0.8 ? blend(w.up, w.out, smooth((u - 0.54) / 0.26)) : blend(w.out, w.sat, smooth((u - 0.8) / 0.2)); } // on the town wall he sits down on its edge and swings his legs over it
    this.pos.y += ROOF.sits * smooth((u - 0.5) * 2); return feet(u < 0.45 ? blend(first, w.up, smooth(u / 0.32)) : blend(w.up, w.sat, smooth((u - 0.45) / 0.55)));
  }

  // --- body ------------------------------------------------------------------------------------
  // The spot between his brows moves with his head, and that's what gets cut.
  sit(dt) {
    const w = smooth((this.wake - 0.38) / 0.62), a = this.aim, fire = this.fire; if (!this.dead) { this.eye.open = w * (0.82 + 0.06 * Math.sin(this.time * 1.3)) + 0.16 * smooth(a * 1.4 - 0.4) * w + 0.06 * fire + 0.05 * this.brew; this.eye.power = w * (0.3 + 0.6 * a) + 0.8 * this.brew ** 2 + 1.1 * fire; this.shut = smooth(this.wake / 0.34); } this.lidded = this.shut > 0.9; if (this.wall) return this.cling(dt); // his own eyes shut first, then a beat, and then the third one opens
    this.lean += ((0.5 * w + 0.5 * fire) - this.lean) * (1 - Math.exp(-dt * 3)); const look = this.target && this.stage !== 'rest' ? this.target.clone().sub(this.joints.eyes) : null, at = look ? toFace(rotY(look, -this.yaw), 0.95) : { yaw: 0, up: -0.1, roll: 0 };
    if (dt < 1) [[at.yaw, STARE.turn], [clamp(-at.up, -0.6, 0.95), STARE.turn], [at.roll, STARE.turn]].forEach(([want, most], i) => { this.spin[i] = clamp(this.spin[i] + ((want - this.head[i]) * 7 - this.spin[i] * 5) * dt, -most, most); this.head[i] += this.spin[i] * dt; }); // slow to start and slow to stop: he's old
    const p = this.pose, breath = Math.sin(this.time * 0.8), [hy, hp, hr] = this.head, l = this.lean;
    p.pelvisY = 8.62; p.pelvisZ = 0.1; p.pelvisX = 0; p.pitch = 0.42 + 0.02 * breath + 0.1 * l; p.roll = 0.04; p.twist = hy * 0.35; p.headYaw = hy * 0.65; p.headPitch = hp - p.pitch * 0.55 - 0.02 - 0.06 * fire; p.headRoll = hr - 0.02 - 0.05 * (1 - l) * (1 - w);
    // Legs over the edge, one hanging a little lower. Both hands on the wall's edge, one further forward, and his weight on them.
    p.footL.set(-1.7, 3.95, -4.35); p.footR.set(1.55, 3.6, -3.7 + 0.08 * Math.sin(this.time * 0.7)); p.toesL = p.toesR = 0; p.curl = 0.1;
    p.handL.set(-3.35, 7.95, -0.9); p.handR.set(3.15, 7.95, -1.75);
    if (this.slope) { // astride nothing, on the ridge itself: both feet flat on the slope in front of him, and a hand on the ridge to each side
      const ridge = 8.62 - ROOF.sits, on = (z, up) => ridge - this.slope * z + up; p.footL.set(-1.9, on(ROOF.feet[0], ROOF.foot), -ROOF.feet[0]); p.footR.set(1.8, on(ROOF.feet[1], ROOF.foot), -ROOF.feet[1]); p.handL.set(-3.5, on(0, ROOF.hand), -0.1); p.handR.set(3.4, on(0, ROOF.hand), -0.25);
    }
    p.gripL = p.gripR = p.flatL = p.flatR = 1; p.pelvisX = 0;
    if (this.tip) { // over on his side: the stump tucked in under him, the other hand on the edge in front of his chest, and his head hanging a little
      const { side, a } = this.tip, k = side === 'L' ? -1 : 1, u = smooth(a / STARE.tip.to), o = side === 'L' ? 'R' : 'L'; p.roll -= k * a; p.pelvisY += 1.1 * u; p.pelvisX = -k * 0.5 * u; p.pitch = p.pitch * (1 - 0.35 * u); p.headRoll -= k * 0.44 * a; p.twist *= 1 - u; p.headYaw *= 1 - 0.6 * u;
      p['hand' + side].lerp(V(k * 1.7, 8.7, -3.7), u); p['hand' + o].lerp(V(k * 1.6, 7.95, -3.1), u); p['grip' + side] = p['flat' + side] = 1 - u; p['foot' + side].y += 0.3 * u; p['foot' + o].x += k * 1.1 * u;
    }
    this.local = solvePose(p); if (this.tip) { const j = this.local, B = this.build.BODY, w = (this.tip.side === 'L' ? 1 : -1) * this.tip.a * 0.62, tilt = (v) => v.sub(j.pelvis).applyAxisAngle(V(0, 0, 1), w).add(j.pelvis); tilt(j.waist); for (const [s, k] of [['L', -1], ['R', 1]]) { tilt(j['hip' + s]); const leg = reach(j['hip' + s], j['ankle' + s], B.thigh, B.shin, V(k * 0.2, 0.2, -1)), by = leg.end.clone().sub(j['ankle' + s]); j['knee' + s] = leg.mid; for (const n of ['ankle', 'heel', 'toe']) j[n + s].add(by); j['calf' + s] = leg.mid.clone().lerp(leg.end, 0.7).add(V(0, 0, 0.45)); } } // his hips go over with him
    if (this.slope) { const a = Math.atan(this.slope) * 0.85, c = Math.cos(a), n = Math.sin(a); for (const s of ['L', 'R']) for (const k of ['heel', 'toe']) { const at = this.local['ankle' + s], v = this.local[k + s], y = v.y - at.y, z = v.z - at.z; v.y = at.y + y * c + z * n; v.z = at.z + z * c - y * n; } } // his feet lie along the roof
    this.refresh();
  }
}

// The places he can sit: along every side of the wall but the harbor's gate.
export const SEATS = RING.flatMap(([ax, az], i) => { if (i === SEAGATE) return []; const [bx, bz] = RING[(i + 1) % RING.length], long = Math.hypot(bx - ax, bz - az), n = INWARD[i], many = Math.floor(long / 45); return Array.from({ length: many }, (_, k) => { const u = (k + 0.5) / many, at = V(ax + (bx - ax) * u, 0, az + (bz - az) * u); if (Math.abs(at.z - 210) < 3 && Math.abs(at.x) < 20) at.x = Math.sign(at.x) * 26; /* clear of the gate's frame and the fires on it */ return { at, yaw: Math.atan2(-n.x, -n.z), slope: 0, top: WALL_HEIGHT, run: WALL_THICK / 2, climb: true }; }); });

// Whether he can get up the wall under that side: straight up under the roof's edge, never the pointed end, with room for all of him and a bit more, and nothing built against it.
const roomy = (city, c, f, run, top) => { const r = V(-f.z, 0, f.x); let room = true; for (let y = 3; y < c.y1 + 2; y += 3) for (const k of [-3.4, 0, 3.4]) city.world.collideSphere(V(c.x, y, c.z).addScaledVector(f, run + 3).addScaledVector(r, k), 2.4, () => { room = false; }); return room; };
const climbable = (city, c, f) => c.y1 >= 15 && c.w >= 12 && roomy(city, c, f, c.d / 2, c.y1);
// And room in front of it for him to come up out of the snow, and to land on his back.
const CLEAR = 16.5, lands = (city, at, f, run) => { const r = V(-f.z, 0, f.x); let room = true; for (let z = 6; z <= CLEAR; z += 2.5) for (const k of [-3, 0, 3]) city.world.collideSphere(V(at.x, 2.6, at.z).addScaledVector(f, run + z).addScaledVector(r, k), 1.8, () => { room = false; }); return room; };
// The walls new ones climb, worked out once for a town: every such side of a house, and every such stretch of the town's own wall. Never a watchtower. Mike: "don't let him climb the watchtower if you can't stand on top of it".
const ways = new WeakMap();
// Nor where the big rocks of ice come through the wall, with room for all of him beside them. Mike: "Don't let laser giants climb up those big ice things, because they end up sitting like in the big ice thing on the wall".
const inCrag = (i, at) => CRAGS.some(([side, u, w]) => side === i && Math.abs(at.clone().sub(joint(i, 0)).dot(dir(joint(i + 1, 0).sub(joint(i, 0)))) - u) < w / 2 + 7);
export function climbs(city) {
  if (ways.has(city)) return ways.get(city); roofSeats(city); const out = [];
  RING.forEach(([ax, az], i) => { if (i === SEAGATE) return; const [bx, bz] = RING[(i + 1) % RING.length], long = Math.hypot(bx - ax, bz - az), n = INWARD[i], f = V(n.x, 0, n.z); for (let d = 12; d < long - 12; d += 6) { const u = d / long, at = V(ax + (bx - ax) * u, 0, az + (bz - az) * u); if (Math.abs(at.z - 210) < 3 && Math.abs(at.x) < 26 || inCrag(i, at)) continue; if (roomy(city, at, f, WALL_THICK / 2, WALL_HEIGHT) && lands(city, at, f, WALL_THICK / 2)) out.push({ at, yaw: Math.atan2(-n.x, -n.z), slope: 0, top: WALL_HEIGHT, run: WALL_THICK / 2, climb: true }); } });
  out.push(...sides.get(city).filter((s) => lands(city, s.at, V(-Math.sin(s.yaw), 0, -Math.cos(s.yaw)), s.run))); ways.set(city, out); return out;
}
// Where he comes up for that seat.
export const footOf = (s) => s.at.clone().addScaledVector(V(-Math.sin(s.yaw), 0, -Math.cos(s.yaw)), s.run + CLIMB.off + CLIMB.from).setY(0);
// And on the ridges of the bigger houses, facing whichever side shows him more of the streets. Never where another house, a tower or a tree would be in his lap.
const roofs = new WeakMap(), sides = new WeakMap();
export function roofSeats(city) {
  if (roofs.has(city)) return roofs.get(city);
  const out = [], both = []; for (const c of city.houses || []) {
    const top = c.y1 + c.roof; if (!['hall', 'store'].includes(c.kind) || c.w < ROOF.w || top < ROOF.top) continue; const slope = c.roof / (c.d / 2); let best = null;
    for (const k of [1, -1]) {
      const f = V(c.az.x * k, 0, c.az.z * k), at = V(c.x, top, c.z), eye = at.clone().setY(top + 11.5).addScaledVector(f, 3); let room = true;
      for (const [up, out2, r] of [[4.5, 1, 3.4], [9, 2, 3], [0, 6, 1.6]]) city.world.collideSphere(at.clone().setY(top + up).addScaledVector(f, out2), r, () => { room = false; }); if (!room) continue;
      let all = 0, seen = 0; for (const n of city.nodes) { const to = V(n.x - eye.x, 0, n.z - eye.z), d = to.length(); if (d < 20 || d > 130 || Math.acos(Math.min(1, to.dot(f) / d)) > STARE.wide) continue; all++; if (!city.world.blocked(eye, V(n.x, 5, n.z))) seen++; }
      const open = all ? seen / all : 0; if (open >= ROOF.open && (!best || seen > best.seen)) best = { at, yaw: Math.atan2(-f.x, -f.z), slope, seen, open, top: c.y1, run: c.d / 2, climb: climbable(city, c, f) };
      if (open >= ROOF.open && climbable(city, c, f)) both.push({ at, yaw: Math.atan2(-f.x, -f.z), slope, top: c.y1, run: c.d / 2, climb: true });
    }
    if (best) out.push(best);
  }
  roofs.set(city, out); sides.set(city, both); return out;
}
