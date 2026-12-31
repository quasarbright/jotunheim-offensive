// The laser giant's rules. He sits on top of the town's wall or on the ridge of a house's roof, shuts his own two eyes, opens a third one in his forehead, and burns whoever he can see that isn't going really fast.
// He's kin of Hymir, the giant in Hymiskviða whose stare bursts a pillar. He's built on the giants' bones, so his neck and hands are where the others' are. How he looks is in art/starer.js.
// Mike: "we either have to get to cover or we have to be moving super fast ... faster than a burst, maybe ... like screen shaking fast".
import { V, clamp, clamp01, dir } from './math.js';
import { Giant, BUILDS, restPose, solvePose } from './giant.js';
import { closestOnSegment } from './world.js';
import { RING, INWARD, SEAGATE, WALL_HEIGHT, WALL_THICK } from './layout.js';
import { GIANT, STARE, TICK, PARRY } from './config.js';

const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
// How he sits on a roof's ridge, in meters: `sits` from the ridge up to his hips, `feet` how far down in front of him each one is, `foot` and `hand` how far over the roof. `w`, `top`: only on houses at least this wide and this high. `open`: he has to see this much of the streets around.
const ROOF = { sits: 1.1, feet: [3.6, 3.1], foot: 0.7, hand: 0.45, w: 12, top: 20, open: 0.3 };
const arm = () => ({ c: V(), v: V() });
const pine = (c) => c.kind === 'pine';
export class Starer extends Giant {
  // `at` is a spot on the wall's middle line, `yaw` the way he faces, into the town. On a roof it's a spot on its ridge, and `slope` how far the roof drops per meter in front of him.
  constructor(city, at, yaw, rand = Math.random, slope = 0) {
    super(city, at, yaw, rand, false); this.perched = true; this.build = BUILDS.kinds[3]; this.pose = { ...restPose(this.build), arms: { L: null, R: null }, brow: 2.62 }; this.eye = { open: 0, power: 0 }; this.time = 0; this.head = [0, 0]; this.spin = [0, 0]; this.lean = 0; this.shut = 0;
    this.stage = 'rest'; this.left = STARE.first; this.target = null; this.end = null; this.lost = 0; this.aim = 0; this.fire = 0; this.wake = 0; this.beats = 0; this.burned = false; this.back = null; /* his beam, sent back: { from, to, left }, see parry.js */ this.heldOff = false; this.slip = 0;
    this.slope = slope; this.pos.copy(at); if (slope) this.pos.y = at.y + ROOF.sits - 8.62; else { this.pos.addScaledVector(V(-Math.sin(yaw), 0, -Math.cos(yaw)), WALL_THICK / 2 - 2.1); this.pos.y = WALL_HEIGHT + 1.35 - 8.62; } this.prevPos.copy(this.pos); this.refresh(); this.sit(1); this.sit(1); this.prevLocal = this.local;
  }
  // The third eye can only be cut while it's open, and then it's the end of him.
  get eyeOpen() { return !this.dead && this.eye.open > 0.45; }
  get whole() { return true; }
  get staring() { return ['aim', 'hold', 'fire'].includes(this.stage); }
  // How close he is to burning somebody, from 0. The arrow on screen goes to whoever is closest to it.
  get danger() { return this.dead || !this.staring ? 0 : (this.stage === 'fire' ? 3 : this.stage === 'hold' ? 2 : this.aim) + (this.lost > 0 ? 0 : 0.5); }
  get lit() { return this.stage === 'fire' ? STARE.fire - this.left : 0; } // how long the beam has been out (s)
  get source() { return this.joints.eyes.clone(); }
  sees(player) { return this.clear(player.pos) && Math.abs(this.facing(player.pos)) < STARE.wide && this.joints.eyes.distanceTo(player.pos) < STARE.far; }
  // Where his head points, and how far his eye is turned in it to look at something (radians). It turns no further than `STARE.eye`, so his head has to bring it round to you. Mike: "There should be a maximum angle that the eye can rotate along his head, and his head should try to keep track of you."
  get ahead() { const [turn, down] = this.head, a = this.yaw + turn, c = Math.cos(down); return V(-Math.sin(a) * c, -Math.sin(down), -Math.cos(a) * c); }
  turned(at) { return at.clone().sub(this.source).angleTo(this.ahead); }
  // The way from his eye to there, or as near to it as the eye can turn.
  wayTo(at) { const way = dir(at.clone().sub(this.source)), front = this.ahead, off = way.angleTo(front); if (off <= STARE.eye) return way; const side = way.addScaledVector(front, -way.dot(front)); if (side.lengthSq() < 1e-6) side.set(0, 1, 0); return front.multiplyScalar(Math.cos(STARE.eye)).addScaledVector(side.normalize(), Math.sin(STARE.eye)); }
  // Nothing solid between his eye and there. A pine hides you from him (`sees`), but his beam goes through it (`through`).
  clear(p, through = false) { const from = this.source, to = p.clone().sub(from), d = to.length(), way = to.divideScalar(d), hit = this.world.raycast(from.addScaledVector(way, 5), way, d - 5, undefined, through ? pine : null); return !hit || !!hit.giant; }

  tick(player, others, dt = TICK) {
    this.prevPos.copy(this.pos); this.prevYaw = this.yaw; this.prevLocal = this.local; this.t += dt; this.time += dt; this.sway += dt; this.contact = Math.max(0, this.contact - dt); this.bump = Math.max(0, this.bump - dt);
    for (const k of ['L', 'R']) { const was = this.injured[k]; this.injured[k] = Math.max(0, was - dt); if (was > GIANT.buds && this.injured[k] <= GIANT.buds) this.emit('regrow', { part: 'wrist' + k, point: this.point('wrist' + k) }); if (!this.injured[k]) this.severed[k] = false; }
    if (this.dead) { this.deadFor += dt; if (this.deadFor > 9) this.gone = true; this.fire = 0; } else this.stare(player && !player.dead ? player : null, dt);
    this.topple(dt); this.sit(dt);
  }
  // Rests, wakes, follows you with a thin light, holds dead still for a moment, burns, and shuts the eye again.
  next(stage) { this.stage = stage; this.left = STARE[stage]; }
  stare(p, dt) {
    this.was = this.end; const see = !!p && this.sees(p); this.left -= dt; this.slip += ((p && p.speed >= STARE.dodge ? 1 : 0) - this.slip) * (1 - Math.exp(-dt * 9)); // while you're too fast for him his light goes faint, so you can tell
    if (this.stage === 'rest') { this.wake = Math.max(0, this.wake - dt / 0.8); this.fire = this.aim = 0; this.end = null; if (this.left <= 0) { this.target = null; if (see && this.heldOff) this.left = 0.2; else if (see) { this.next('wake'); this.alert = 100; this.emit('alerted'); this.emit('stare'); } else this.alert = 0; } return; }
    if (see) { this.lost = 0; if (this.stage === 'wake' || this.stage === 'aim') this.target = this.target ? this.target.lerp(p.pos, 1 - Math.exp(-dt * STARE.follow)) : p.pos.clone(); } else this.lost += dt;
    if (this.stage === 'wake') { this.wake = clamp01(this.wake + dt / STARE.wake); if (this.left <= 0) { this.next('aim'); this.beats = 0; } }
    else if (this.stage === 'aim') { // behind something the light fades again, and he gives up when it's gone
      this.aim = clamp01(this.aim + (see && this.target && this.turned(p.pos) > STARE.eye ? 0 : see || this.lost < STARE.blink ? 1 : -STARE.fades) * dt / STARE.aim); // while his head is still coming round to you it grows no brighter
      this.beats -= dt; if (this.beats <= 0 && see) { this.beats = 0.62 * (1 - this.aim) ** 1.1 + 0.11; this.emit('lock', { k: this.aim, point: this.source }); }
      if (this.aim >= 1) this.next('hold'); else if (this.aim <= 0 && !see) this.rest();
    } else if (this.stage === 'hold') { if (this.left <= 0) { this.next('fire'); this.burned = false; this.behind = null; this.emit('beam', { point: this.source }); } }
    else if (this.stage === 'fire') { if (!p && this.burned) this.left = Math.min(this.left, 0.22); /* she's in pieces: the light goes, so you see them */ this.fire = clamp01((STARE.fire - this.left) / 0.07) * clamp01(this.left / 0.25); if (p && !this.burned) this.chase(p, see, dt); if (this.left <= 0) { this.emit('rested'); return this.rest(); } }
    if (this.target) this.end = this.back && p ? this.back.from.clone().addScaledVector(dir(this.source.sub(this.back.from)), 1.7) : this.reachOf(this.target); // sent back, it stops at her blades
  }
  rest() { this.next('rest'); this.lost = 0; }
  // The beam sweeps after you, faster than you can run or swing at an easy pace, and always in one smooth line. Going really fast it never gets there: it slides off to burn just behind you.
  chase(p, see, dt) {
    if (!see) return; const from = this.source, way = dir(p.pos.clone().sub(from)), side = p.vel.clone().addScaledVector(way, -p.vel.dot(way)); if (side.lengthSq() < 4) side.set(0, 1, 0).addScaledVector(way, -way.y); // where the light is, seen from his eye
    side.normalize().negate(); this.behind = this.behind ? this.behind.lerp(side, 1 - Math.exp(-dt * STARE.swing)) : side; this.behind.addScaledVector(way, -this.behind.dot(way)); if (this.behind.lengthSq() < 0.01) this.behind.copy(side); this.behind.normalize();
    const to = p.pos.clone().addScaledVector(this.behind, STARE.miss * this.slip).sub(this.target), step = Math.min(to.length() * (1 - Math.exp(-dt * STARE.hunt)), STARE.sweep * dt); this.target.add(to.setLength(step));
  }
  // Where the light stops: the first solid thing on its way, or far off past what it's aimed at.
  reachOf(at) { const from = this.source, way = this.wayTo(at), out = from.clone().addScaledVector(way, 5), hit = this.world.raycast(out, way, 400, undefined, pine); return hit && !hit.giant ? out.addScaledVector(way, hit.dist) : out.addScaledVector(way, Math.max(hit ? 400 : 0, 400)); }
  // Where it ends in a picture drawn `alpha` of the way from the last step to this one. It turns smoothly even when what it hits jumps from a near roof to a far wall.
  endAt(alpha) { if (!this.end || !this.was) return this.end; const from = this.source, to = this.end.clone().sub(from), was = dir(this.was.clone().sub(from)); return from.addScaledVector(dir(was.lerp(dir(to.clone()), alpha)), to.length()); }
  // Whether the beam is on her right now. It counts from the moment it's at full strength.
  burns(p) { return this.stage === 'fire' && !this.burned && this.fire >= 1 && this.lit >= PARRY.window && /* not while it can be sent back */ !!this.end && p.speed < STARE.dodge && closestOnSegment(p.pos, this.source, this.end).distanceTo(p.pos) < STARE.width && this.clear(p.pos, true); }

  // --- being cut -------------------------------------------------------------------------------
  // A cut hand, or a chip out of his neck, makes him shut the eye and start over.
  settle() { if (this.stage !== 'rest') { this.rest(); this.left = STARE.hurt; } }
  hurtHand(side) { this.injured[side] = GIANT.handHeals; this.severed[side] ||= true; this.settle(); this.tip ||= { side, a: 0, v: 0.5, hits: 0, up: 0 }; }
  // His hands are all that keeps him upright. Losing one tips him over onto that side, and he lies there, eye shut, until both are back. Mike: "Losing just one hand should make him fall over onto that side."
  topple(dt) {
    const d = this.tip, T = STARE.tip; if (!d || this.dead) return; const s = d.side; this.stage = 'rest'; this.left = Math.max(this.left, STARE.first);
    if (this.injured.L > 0 || this.injured.R > 0) { if (d.up) Object.assign(d, { up: 0, v: 0 }); d.v += T.pull * Math.sin(d.a + 0.25) * dt; d.a += d.v * dt; if (d.a >= T.to) { d.a = T.to; if (d.v > 0.3) { d.hits++; if (d.hits === 1) this.emit('drop', { points: ['shoulder' + s, 'headTop'].map((n) => this.out(this.local[n]).setY(this.pos.y + 8.62 - 1.1)), k: T.thud, fall: true }); } d.v = d.v > 0.6 ? -0.16 * d.v : 0; } }
    else { d.from ??= d.a; d.up = Math.min(1, d.up + dt / T.up); d.a = d.from * (1 - smooth(d.up)); if (d.up >= 1) this.tip = null; }
  }
  hurtKnee() { return false; }
  hurtEyes() { return false; }
  chip(from) { const was = super.chip(from); this.settle(); return was; }
  kill() { this.dead = true; this.eye.open = this.eye.power = 0; this.aim = this.fire = 0; this.end = null; this.emit('death'); }

  // --- body ------------------------------------------------------------------------------------
  // The spot between his brows moves with his head, and that's what gets cut.
  sit(dt) {
    const w = smooth((this.wake - 0.38) / 0.62), a = this.aim, fire = this.fire; if (!this.dead) { this.eye.open = w * (0.82 + 0.06 * Math.sin(this.time * 1.3)) + 0.16 * smooth(a * 1.4 - 0.4) * w + 0.06 * fire; this.eye.power = w * (0.3 + 0.6 * a) + 1.1 * fire; this.shut = smooth(this.wake / 0.34); } this.blind = this.shut > 0.9 ? 1 : 0; // his own eyes shut first, then a beat, and then the third one opens
    this.lean += ((0.5 * w + 0.5 * fire) - this.lean) * (1 - Math.exp(-dt * 3)); const look = this.target && this.stage !== 'rest' ? this.target.clone().sub(this.joints.eyes) : null, yaw = look ? clamp(Math.atan2(-look.x, -look.z) - this.yaw, -9, 9) : 0, turn = Math.atan2(Math.sin(yaw), Math.cos(yaw)), down = look ? Math.atan2(-look.y, Math.hypot(look.x, look.z)) : 0.1;
    if (dt < 1) [clamp(turn, -1.15, 1.15), clamp(down, -0.3, 0.95)].forEach((want, i) => { this.spin[i] = clamp(this.spin[i] + ((want - this.head[i]) * 7 - this.spin[i] * 5) * dt, -STARE.turn, STARE.turn); this.head[i] += this.spin[i] * dt; }); // slow to start and slow to stop: he's old
    const p = this.pose, breath = Math.sin(this.time * 0.8), [hy, hp] = this.head, l = this.lean;
    p.pelvisY = 8.62; p.pelvisZ = 0.1; p.pelvisX = 0; p.pitch = 0.42 + 0.02 * breath + 0.1 * l; p.roll = 0.04; p.twist = hy * 0.35; p.headYaw = hy * 0.65; p.headPitch = hp - p.pitch * 0.55 - 0.02 - 0.06 * fire; p.headRoll = -0.05 * (1 - l);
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
    this.local = solvePose(p); if (this.slope) { const a = Math.atan(this.slope) * 0.85, c = Math.cos(a), n = Math.sin(a); for (const s of ['L', 'R']) for (const k of ['heel', 'toe']) { const at = this.local['ankle' + s], v = this.local[k + s], y = v.y - at.y, z = v.z - at.z; v.y = at.y + y * c + z * n; v.z = at.z + z * c - y * n; } } // his feet lie along the roof
    this.refresh();
  }
}

// The places he can sit: along every side of the wall but the harbor's gate.
export const SEATS = RING.flatMap(([ax, az], i) => { if (i === SEAGATE) return []; const [bx, bz] = RING[(i + 1) % RING.length], long = Math.hypot(bx - ax, bz - az), n = INWARD[i], many = Math.floor(long / 45); return Array.from({ length: many }, (_, k) => { const u = (k + 0.5) / many; return { at: V(ax + (bx - ax) * u, 0, az + (bz - az) * u), yaw: Math.atan2(-n.x, -n.z) }; }); });

// And on the ridges of the bigger houses, facing whichever side shows him more of the streets. Never where another house, a tower or a tree would be in his lap.
const roofs = new WeakMap();
export function roofSeats(city) {
  if (roofs.has(city)) return roofs.get(city);
  const out = []; for (const c of city.houses || []) {
    const top = c.y1 + c.roof; if (!['hall', 'store'].includes(c.kind) || c.w < ROOF.w || top < ROOF.top) continue; const slope = c.roof / (c.d / 2); let best = null;
    for (const k of [1, -1]) {
      const f = V(c.az.x * k, 0, c.az.z * k), at = V(c.x, top, c.z), eye = at.clone().setY(top + 11.5).addScaledVector(f, 3); let room = true;
      for (const [up, out2, r] of [[4.5, 1, 3.4], [9, 2, 3], [0, 6, 1.6]]) city.world.collideSphere(at.clone().setY(top + up).addScaledVector(f, out2), r, () => { room = false; }); if (!room) continue;
      let all = 0, seen = 0; for (const n of city.nodes) { const to = V(n.x - eye.x, 0, n.z - eye.z), d = to.length(); if (d < 20 || d > 130 || Math.acos(Math.min(1, to.dot(f) / d)) > STARE.wide) continue; all++; if (!city.world.blocked(eye, V(n.x, 5, n.z))) seen++; }
      const open = all ? seen / all : 0; if (open >= ROOF.open && (!best || seen > best.seen)) best = { at, yaw: Math.atan2(-f.x, -f.z), slope, seen, open };
    }
    if (best) out.push(best);
  }
  roofs.set(city, out); return out;
}
