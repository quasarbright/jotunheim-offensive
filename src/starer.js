// The laser giant's rules. He sits on top of the town's wall, shuts his own two eyes, opens a third one in his forehead, and burns whoever he can see that isn't going really fast.
// He's kin of Hymir, the giant in Hymiskviða whose stare bursts a pillar. He's built on the giants' bones, so his neck and hands are where the others' are. How he looks is in art/starer.js.
// Mike: "we either have to get to cover or we have to be moving super fast ... faster than a burst, maybe ... like screen shaking fast".
import { V, clamp, clamp01, dir } from './math.js';
import { Giant, BUILDS, restPose, solvePose } from './giant.js';
import { closestOnSegment } from './world.js';
import { RING, INWARD, SEAGATE, WALL_HEIGHT, WALL_THICK } from './layout.js';
import { GIANT, STARE, TICK } from './config.js';

const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
const arm = () => ({ c: V(), v: V() });
export class Starer extends Giant {
  // `at` is a spot on the wall's middle line, `yaw` the way he faces, into the town.
  constructor(city, at, yaw, rand = Math.random) {
    super(city, at, yaw, rand, false); this.perched = true; this.build = BUILDS.kinds[3]; this.pose = { ...restPose(this.build), arms: { L: null, R: null }, brow: 2.62 }; this.eye = { open: 0, power: 0 }; this.time = 0; this.head = [0, 0]; this.spin = [0, 0]; this.lean = 0; this.shut = 0;
    this.stage = 'rest'; this.left = STARE.first; this.target = null; this.end = null; this.lost = 0; this.aim = 0; this.fire = 0; this.wake = 0; this.beats = 0; this.burned = false; this.heldOff = false; this.slip = 0;
    this.pos.copy(at).addScaledVector(V(-Math.sin(yaw), 0, -Math.cos(yaw)), WALL_THICK / 2 - 2.1); this.pos.y = WALL_HEIGHT + 1.35 - 8.62; this.prevPos.copy(this.pos); this.refresh(); this.sit(1); this.sit(1); this.prevLocal = this.local;
  }
  // The third eye can only be cut while it's open, and then it's the end of him.
  get eyeOpen() { return !this.dead && this.eye.open > 0.45; }
  get whole() { return true; }
  get staring() { return ['aim', 'hold', 'fire'].includes(this.stage); }
  // How close he is to burning somebody, from 0. The arrow on screen goes to whoever is closest to it.
  get danger() { return this.dead || !this.staring ? 0 : (this.stage === 'fire' ? 3 : this.stage === 'hold' ? 2 : this.aim) + (this.lost > 0 ? 0 : 0.5); }
  get source() { return this.joints.eyes.clone(); }
  sees(player) { return this.clear(player.pos) && Math.abs(this.facing(player.pos)) < STARE.wide && this.joints.eyes.distanceTo(player.pos) < STARE.far; }
  clear(p) { const from = this.source, to = p.clone().sub(from), d = to.length(), way = to.divideScalar(d), hit = this.world.raycast(from.addScaledVector(way, 5), way, d - 5); return !hit || !!hit.giant; }

  tick(player, others, dt = TICK) {
    this.prevPos.copy(this.pos); this.prevYaw = this.yaw; this.prevLocal = this.local; this.t += dt; this.time += dt; this.sway += dt; this.contact = Math.max(0, this.contact - dt); this.bump = Math.max(0, this.bump - dt);
    for (const k of ['L', 'R']) { const was = this.injured[k]; this.injured[k] = Math.max(0, was - dt); if (was > GIANT.buds && this.injured[k] <= GIANT.buds) this.emit('regrow', { part: 'wrist' + k, point: this.point('wrist' + k) }); if (!this.injured[k]) this.severed[k] = false; }
    if (this.dead) { this.deadFor += dt; if (this.deadFor > 9) this.gone = true; this.fire = 0; } else this.stare(player && !player.dead ? player : null, dt);
    this.sit(dt);
  }
  // Rests, wakes, follows you with a thin light, holds dead still for a moment, burns, and shuts the eye again.
  next(stage) { this.stage = stage; this.left = STARE[stage]; }
  stare(p, dt) {
    const see = !!p && this.sees(p); this.left -= dt; this.slip += ((p && p.speed >= STARE.dodge ? 1 : 0) - this.slip) * (1 - Math.exp(-dt * 9)); // while you're too fast for him his light goes faint, so you can tell
    if (this.stage === 'rest') { this.wake = Math.max(0, this.wake - dt / 0.8); this.fire = this.aim = 0; this.end = null; if (this.left <= 0) { this.target = null; if (see && this.heldOff) this.left = 0.2; else if (see) { this.next('wake'); this.alert = 100; this.emit('alerted'); this.emit('stare'); } else this.alert = 0; } return; }
    if (see) { this.lost = 0; if (this.stage === 'wake' || this.stage === 'aim') this.target = this.target ? this.target.lerp(p.pos, 1 - Math.exp(-dt * STARE.follow)) : p.pos.clone(); } else this.lost += dt;
    if (this.stage === 'wake') { this.wake = clamp01(this.wake + dt / STARE.wake); if (this.left <= 0) { this.next('aim'); this.beats = 0; } }
    else if (this.stage === 'aim') { // behind something the light fades again, and he gives up when it's gone
      this.aim = clamp01(this.aim + (see || this.lost < STARE.blink ? 1 : -STARE.fades) * dt / STARE.aim); this.beats -= dt; if (this.beats <= 0 && see) { this.beats = 0.62 * (1 - this.aim) ** 1.1 + 0.11; this.emit('lock', { k: this.aim, point: this.source }); }
      if (this.aim >= 1) this.next('hold'); else if (this.aim <= 0 && !see) this.rest();
    } else if (this.stage === 'hold') { if (this.left <= 0) { this.next('fire'); this.burned = false; this.emit('beam', { point: this.source }); } }
    else if (this.stage === 'fire') { if (!p && this.burned) this.left = Math.min(this.left, 0.22); /* she's in pieces: the light goes, so you see them */ this.fire = clamp01((STARE.fire - this.left) / 0.07) * clamp01(this.left / 0.25); if (p && !this.burned) this.chase(p, see, dt); if (this.left <= 0) { this.emit('rested'); return this.rest(); } }
    if (this.target) this.end = this.reachOf(this.target);
  }
  rest() { this.next('rest'); this.lost = 0; }
  // The beam sweeps after you, faster than you can run or swing at an easy pace. Going really fast it never gets there: it burns just behind you.
  chase(p, see, dt) {
    const to = p.pos.clone().sub(this.target), step = STARE.sweep * dt; if (see) this.target.add(to.length() > step ? to.setLength(step) : to); if (p.speed < STARE.dodge) return;
    const from = this.source, way = dir(p.pos.clone().sub(from)), side = p.vel.clone().addScaledVector(way, -p.vel.dot(way)); if (side.lengthSq() < 4) side.set(0, 1, 0).addScaledVector(way, -way.y); // where the light is, seen from his eye
    const off = this.target.clone().sub(p.pos); off.addScaledVector(way, -off.dot(way)); if (off.length() < STARE.miss) this.target.copy(p.pos).addScaledVector(dir(side), -STARE.miss);
  }
  // Where the light stops: the first solid thing on its way, or far off past what it's aimed at.
  reachOf(at) { const from = this.source, way = dir(at.clone().sub(from)), out = from.clone().addScaledVector(way, 5), hit = this.world.raycast(out, way, 400); return hit && !hit.giant ? out.addScaledVector(way, hit.dist) : out.addScaledVector(way, Math.max(hit ? 400 : 0, 400)); }
  // Whether the beam is on her right now. It counts from the moment it's at full strength.
  burns(p) { return this.stage === 'fire' && !this.burned && this.fire >= 1 && !!this.end && p.speed < STARE.dodge && closestOnSegment(p.pos, this.source, this.end).distanceTo(p.pos) < STARE.width && this.clear(p.pos); }

  // --- being cut -------------------------------------------------------------------------------
  // A cut hand, or a chip out of his neck, makes him shut the eye and start over.
  settle() { if (this.stage !== 'rest') { this.rest(); this.left = STARE.hurt; } }
  hurtHand(side) { this.injured[side] = GIANT.handHeals; this.severed[side] ||= true; this.settle(); }
  hurtKnee() { return false; }
  hurtEyes() { return false; }
  chip(from) { const was = super.chip(from); this.settle(); return was; }
  kill() { this.dead = true; this.eye.open = this.eye.power = 0; this.aim = this.fire = 0; this.end = null; this.emit('death'); }

  // --- body ------------------------------------------------------------------------------------
  // The spot between his brows moves with his head, and that's what gets cut.
  sit(dt) {
    const w = smooth((this.wake - 0.38) / 0.62), a = this.aim, fire = this.fire; if (!this.dead) { this.eye.open = w * (0.82 + 0.06 * Math.sin(this.time * 1.3)) + 0.16 * smooth(a * 1.4 - 0.4) * w + 0.06 * fire; this.eye.power = w * (0.3 + 0.6 * a) + 1.1 * fire; this.shut = smooth(this.wake / 0.34); } this.blind = this.shut > 0.9 ? 1 : 0; // his own eyes shut first, then a beat, and then the third one opens
    this.lean += ((0.5 * w + 0.5 * fire) - this.lean) * (1 - Math.exp(-dt * 3)); const look = this.target && this.stage !== 'rest' ? this.target.clone().sub(this.joints.eyes) : null, yaw = look ? clamp(Math.atan2(-look.x, -look.z) - this.yaw, -9, 9) : 0, turn = Math.atan2(Math.sin(yaw), Math.cos(yaw)), down = look ? Math.atan2(-look.y, Math.hypot(look.x, look.z)) : 0.1;
    if (dt < 1) [clamp(turn, -1.15, 1.15), clamp(down, -0.3, 0.95)].forEach((want, i) => { this.spin[i] += ((want - this.head[i]) * 7 - this.spin[i] * 5) * dt; this.head[i] += this.spin[i] * dt; }); // slow to start and slow to stop: he's old
    const p = this.pose, breath = Math.sin(this.time * 0.8), [hy, hp] = this.head, l = this.lean, shake = fire * 0.012 * Math.sin(this.time * 71);
    p.pelvisY = 8.62; p.pelvisZ = 0.1; p.pelvisX = 0; p.pitch = 0.42 + 0.02 * breath + 0.1 * l; p.roll = 0.04; p.twist = hy * 0.35; p.headYaw = hy * 0.65; p.headPitch = hp - p.pitch * 0.55 - 0.02 - 0.06 * fire + shake; p.headRoll = -0.05 * (1 - l);
    // Legs over the edge, one hanging a little lower. Both hands on the wall's edge, one further forward, and his weight on them.
    p.footL.set(-1.7, 3.95, -4.35); p.footR.set(1.55, 3.6, -3.7 + 0.08 * Math.sin(this.time * 0.7)); p.toesL = p.toesR = 0; p.curl = 0.1;
    p.handL.set(-3.35, 7.95, -0.9); p.handR.set(3.15, 7.95, -1.75); p.gripL = p.gripR = p.flatL = p.flatR = 1;
    this.local = solvePose(p); this.refresh();
  }
}

// The places he can sit: along every side of the wall but the harbor's gate.
export const SEATS = RING.flatMap(([ax, az], i) => { if (i === SEAGATE) return []; const [bx, bz] = RING[(i + 1) % RING.length], long = Math.hypot(bx - ax, bz - az), n = INWARD[i], many = Math.floor(long / 45); return Array.from({ length: many }, (_, k) => { const u = (k + 0.5) / many; return { at: V(ax + (bx - ax) * u, 0, az + (bz - az) * u), yaw: Math.atan2(-n.x, -n.z) }; }); });
