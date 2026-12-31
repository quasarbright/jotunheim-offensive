// The frost wolf's rules. He trots through the streets, sees you or smells you, howls, and then hunts you over streets, roofs and walls at your own speed.
// Mike: "No jaw cut only decapitation"; a cut leg drops him on his side; ramming a wall "stuns it for a moment and knocks it back"; "If you get kind of close it can do a little sniffing thing and detect you without just sight".
// He's kept with the giants so a hook, a slash and the marks work on him the same way (`beast`: he's no giant, and has a neck and four legs). How he moves is in wolf-pose.js, how he looks in art/wolf.js.
import { THREE, V, clamp, clamp01, dir, flat } from './math.js';
import { Giant } from './giant.js';
import { closestOnSegment } from './world.js';
import { LEGS, WOLF as POSE, facing, moveWolf, solveWolf, wolfJoints, wolfShape } from './wolf-pose.js';
import { TICK, WOLF } from './config.js';

const Y = V(0, 1, 0), BODY = 1.3, turned = (h, from, to) => h.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(from, to)), along = (v, n) => v.clone().addScaledVector(n, -v.dot(n));
// What stands in for a giant's joints on him, for everything that asks where a head or a knee is.
const LIKE = { neckSpot: 'neckCut', eyes: 'head', headTop: 'head', chest: 'breast', pelvis: 'rump', kneeL: 'kneeFL', kneeR: 'kneeFR', calfL: 'kneeHL', calfR: 'kneeHR', heelL: 'footFL', heelR: 'footFR', toeL: 'toeFL', toeR: 'toeFR', ankleL: 'footHL', ankleR: 'footHR', wristL: 'footFL', wristR: 'footFR', fingersL: 'toeFL', fingersR: 'toeFR', FL: 'cutFL', FR: 'cutFR', HL: 'cutHL', HR: 'cutHR', tail: 'tailCut' };

export class Wolf extends Giant {
  constructor(city, at, yaw = 0, rand = Math.random) {
    super(city, at, yaw, rand, false); this.beast = true; this.clock = 0; this.phase = rand(); this.pose = null; this.prevLocal = this.local = null; this.up = Y.clone(); this.vel = V(); this.at = at.clone(); this.slip = V(); this.act = 'run'; this.t = 0; this.cut = { FL: false, FR: false, HL: false, HR: false, tail: false, head: false }; this.look = null; this.left = 0;
    this.h = V(-Math.sin(yaw), 0, -Math.cos(yaw)); this.air = false; this.hunting = false; this.heard = false; this.lost = 0; this.cool = 0; this.bitten = false; this.fell = 'L'; this.speed = 0; this.wasMouth = null; this.pack = []; this.settled(0);
  }
  refresh() { if (this.beast) this.shift(); else super.refresh(); }
  settled(dt) { moveWolf(this, dt); this.shift(); }
  shift() { const J = this.joints = wolfJoints(this); for (const k in LIKE) J[k] = J[LIKE[k]].clone(); this.shape = wolfShape(this); this.cos = Math.cos(this.yaw); this.sin = Math.sin(this.yaw); this.local.eyes = V(0, 0, -0.9 * POSE.size); this.local.neckSpot = V(0, 0, -0.6 * POSE.size); this.local.mouth = V(0, 0, -1.1 * POSE.size); }
  reshape() { this.local = solveWolf(this.pose); } // for a clip, which only keeps the pose
  out(v) { return this.beast ? v.clone().applyQuaternion(facing(this.yaw, this.up)).add(this.pos) : super.out(v); }
  in(p) { return this.beast ? p.clone().sub(this.pos).applyQuaternion(facing(this.yaw, this.up).invert()) : super.in(p); }
  get forward() { return this.h ? this.h.clone() : super.forward; }
  // His neck can be cut all the way round, a little out from the middle on the side you come from.
  point(part, from) { if (part === 'body' && from) return super.point(part, from); const at = (this.joints[part] || this.joints.chest).clone(); if (part !== 'neckSpot' || !from) return at; const out = from.clone().sub(at), d = out.length(); return d > 0.5 ? at.addScaledVector(out, 0.5 / d) : from.clone(); }
  capsules() { return this.dead ? [] : this.shape; }
  decks() { return []; }
  covers() { return false; } guards() { return false; } get covered() { return false; } get coverSide() { return null; } get eyeOpen() { return false; } get whole() { return true; }
  get aggro() { return !!this.hunting; }
  get parts() { return ['neckSpot', ...LEGS.filter((k) => !this.cut[k]), ]; } // what can still be cut off him
  limb(k) { const J = this.joints; return [J['hock' + k], J['foot' + k]]; }
  get lame() { return LEGS.filter((k) => this.cut[k]).length; }
  // His teeth hurt in the air on a leap, and as his jaws shut on a bite.
  get teeth() { return !this.dead && !this.bitten && (this.act === 'leap' && this.left > -0.12 || this.act === 'land' && this.t < 0.06 || this.act === 'skid' && this.t < 0.16 || this.act === 'bite' && Math.abs(this.t - POSE.bite.shut) < 0.09 || this.act === 'side' && this.floored && this.t % 1.1 > 0.88 && this.t % 1.1 < 1); }
  // While he knows you're there his teeth come first: a slash at his neck from in front of his face never lands, and he bites. In a leap his neck is bare, so only one straight into his jaws fails: pass beside them and slash. Mike: "it's completely trivial to just go up to him and chop his face off". Open from anywhere: right after a miss, dazed, down, landing, or before he has noticed you.
  get wary() { return !this.dead && !this.floored && (this.hunting && ['run', 'crouch', 'bite', 'leap'].includes(this.act) && !(this.act === 'leap' && this.left < -0.12) || this.act === 'howl'); }
  get upright() { return this.act === 'crouch' && this.t >= POSE.crouch.rear; }
  snap() { this.bitten = false; this.go('bite'); this.emit('snarl', { point: this.joints.mouth.clone(), k: 1 }); }
  // From the front only his neck can be got at past his teeth, in a leap or reared up: the rest of him is behind them.
  fronts(from) { const { head, mouth } = this.joints; return this.wary && dir(mouth.clone().sub(head)).angleTo(dir(from.clone().sub(head))) < WOLF.face[0]; }
  fends(from) { const { head, mouth } = this.joints; return this.wary && dir(mouth.clone().sub(head)).angleTo(dir(from.clone().sub(head))) < WOLF.face[this.act === 'leap' || this.upright ? 1 : 0]; }
  go(act) { this.act = act; this.t = 0; }

  tick(player, others, dt = TICK) {
    this.prevPos.copy(this.pos); this.prevYaw = this.yaw; this.t += dt; this.contact = Math.max(0, this.contact - dt); this.bump = Math.max(0, this.bump - dt); this.cool = Math.max(0, this.cool - dt); this.wasMouth = this.joints.mouth.clone();
    if (this.dead) { this.deadFor += dt; if (this.deadFor > 4) this.gone = true; this.speed *= Math.exp(-dt * 3); this.move(dt); this.settled(dt); return; }
    const p = this.prey = player && !player.dead ? player : null; if (this.alert >= 100) { this.alert = 0; if (!this.hunting && !['howl', 'stun', 'side'].includes(this.act)) this.wake(); }
    this.sense(p, dt); this.think(p, others || [], dt); this.move(dt); this.settled(dt);
  }

  // --- noticing you ------------------------------------------------------------------------------
  smells(p) { return p.pos.distanceTo(this.pos) < WOLF.nose && p.pos.y - this.pos.y < WOLF.high; } // up high there's nothing to smell
  spots(p) { const to = p.pos.clone().sub(this.joints.head), d = to.length(); return d < (this.hunting ? WOLF.keeps : WOLF.eyes) && (this.hunting || dir(to).dot(this.h) > WOLF.view) && !this.world.blocked(this.joints.head, p.pos); }
  sense(p, dt) {
    this.look = p && (this.hunting || this.act === 'howl') ? p.pos.clone() : null; if (!p) { this.hunting = false; return; }
    if (this.hunting) { this.lost = this.smells(p) || this.spots(p) ? 0 : this.lost + dt; if (this.lost > WOLF.forgets && !this.air && this.act === 'run') { this.hunting = false; this.target = null; this.sniff(); } return; }
    if (this.act !== 'run' || this.air || this.up.y < 0.9) return; this.sniffed = Math.max(0, (this.sniffed || 0) - dt); if (this.spots(p)) this.wake(); else if (this.smells(p) && !this.sniffed) this.sniff();
  }
  sniff() { this.go('sniff'); this.emit('sniff', { point: this.joints.mouth.clone() }); }
  wake() { this.go('howl'); this.called = false; this.emit('alerted'); }
  think(p, others, dt) {
    if (!this.air) this.grounds = Math.max(0, (this.grounds || 0) - dt);
    const a = this.act, S = this.air ? 0 : 1;
    if (a === 'sniff') { this.slow(dt, 30); if (p && this.t > 0.5 && this.spots(p)) this.wake(); else if (this.t >= POSE.sniff.time) { if (p && this.smells(p)) this.wake(); else { this.sniffed = WOLF.again; this.go('run'); } } }
    else if (a === 'howl') { this.slow(dt, 40); if (p) this.steer(p.pos.clone().sub(this.pos), 3, dt);
      if (!this.called && this.t >= POSE.howl.from) { this.called = true; this.emit('howl', { point: this.joints.mouth.clone() }); for (const o of others) if (o !== this && !o.dead && !o.aggro && !o.aloft && !o.perched && o.pos.distanceTo(this.pos) < WOLF.calls) { o.alert = 100; o.angry = true; o.emit('alerted', { by: this }); } }
      const near = p && this.called && this.joints.mouth.distanceTo(p.pos) < WOLF.bites * 1.6; if (near || this.t >= POSE.howl.time) { this.hunting = true; this.lost = 0; this.cool = near ? 0 : 0.1; this.go('run'); if (near) this.hunt(p, dt); } }
    // He growls, rears up and only then jumps. Come straight at his teeth and he bites; once he's up, his neck is open from the sides. Mike: "he growls, and then like rears up for a pounce and then jumps. Because right now it feels like it just comes out of nowhere"
    else if (a === 'crouch') { if (S) { this.slow(dt, WOLF.plants); if (p) this.steer(this.lead(p, 0.2).sub(this.pos), 6, dt);
      if (p && this.fends(p.pos) && this.joints.mouth.distanceTo(p.pos) < WOLF.bites) this.snap(); else if (this.t >= POSE.crouch.time) { if (p) this.leap(p); else this.go('run'); if (this.act === 'leap') this.emit('snarl', { point: this.joints.mouth.clone(), k: 1 }); } } }
    else if (a === 'bite') { if (this.t >= POSE.bite.shut && this.t - dt < POSE.bite.shut && !this.bitten) this.emit('jaws', { point: this.joints.mouth.clone() }); if (this.t < POSE.bite.shut) { this.speed = Math.max(this.speed, WOLF.snaps); if (p) this.speed = Math.min(this.speed, p.speed + this.joints.mouth.distanceTo(p.pos) / Math.max(0.06, POSE.bite.shut - this.t)); if (p) this.steer(p.pos.clone().sub(this.pos), 9, dt); } if (this.t >= POSE.bite.time) { this.cool = this.bitten ? WOLF.fed : WOLF.rest; this.go('run'); } }
    else if (a === 'land') { if (this.t >= POSE.land.time) this.go('run'); }
    else if (a === 'skid') { this.slow(dt, WOLF.skids); if (this.bitten && this.t > 0.16) this.go('land'); else if (this.t >= POSE.skid.time) { this.cool = 0.1; this.go('run'); } }
    else if (a === 'stun') { if (S) this.speed = 0; if (this.t >= POSE.stun.time && S) { this.cool = 0.1; this.go('run'); } }
    else if (a === 'side') { this.slow(dt, WOLF.tumbles); if (this.floored) { if (this.t % 1.1 < dt) this.bitten = false; if (this.t % 1.1 >= 0.95 && this.t % 1.1 - dt < 0.95) this.emit('jaws', { point: this.joints.mouth.clone() }); } else if (this.t >= POSE.side.time && S) { this.cool = 0.1; this.go('run'); } }
    else if (a === 'run' && S) { if (this.hunting && p) this.hunt(p, dt); else this.prowl(dt); }
  }
  slow(dt, by) { if (!this.air) this.speed = Math.max(0, this.speed - by * dt); }
  // Turns toward `to`, over whatever he's on, by at most `rate` radians a second. Gives back how far off he still is.
  steer(to, rate, dt) { const want = along(to, this.up); if (want.lengthSq() < 0.5) return 0; want.normalize(); const off = Math.atan2(this.h.clone().cross(want).dot(this.up), this.h.dot(want)), by = clamp(off, -rate * dt, rate * dt); this.h.applyAxisAngle(this.up, by).normalize(); return Math.abs(off - by); }
  get agile() { return (WOLF.turn / (1 + this.speed / WOLF.stiff)); }
  prowl(dt) { const goal = this.wander(); if (!goal) return; const off = this.steer(goal.clone().sub(this.pos), 3, dt), want = WOLF.prowl * (off > 0.8 ? 0.4 : 1); this.speed += clamp(want - this.speed, -20 * dt, 8 * dt); }
  lead(p, t) { return p.pos.clone().addScaledVector(p.vel, t); }
  // After you, as fast as you go and a bit more while you're far off. He can't turn sharply at speed.
  hunt(p, dt) {
    const to = p.pos.clone().sub(this.pos), d = to.length(), close = d < WOLF.round, off = this.steer(this.lead(p, close ? 0.1 : Math.min(0.5, d / 90)).sub(this.pos), close ? Math.max(WOLF.spins, this.agile) : this.agile, dt), top = WOLF.top * WOLF.legs[this.lame], want = clamp(p.speed + (d - WOLF.near) * WOLF.gains, WOLF.least, WOLF.top) * WOLF.legs[this.lame] * (off > 1 ? (close ? 0.15 : 0.55) : 1); // right by you he turns on the spot, or he'd circle you for good
    this.speed += clamp(Math.min(top, want) - this.speed, -WOLF.brakes * dt, WOLF.spurt * dt); this.growl = (this.growl || 0) - dt; if (this.growl <= 0) { this.growl = 3 + 2 * this.rand(); if (d < 60) this.emit('snarl', { point: this.joints.mouth.clone(), k: 0.5 }); }
    if (this.cool > 0 || p.grabbed || p.stun || p.frozen) return; const m = this.joints.mouth.distanceTo(p.pos), closing = p.vel.clone().sub(this.vel).dot(dir(this.joints.mouth.clone().sub(p.pos)));
    if (off < 1.6 && (m < WOLF.bites || closing > 0 && m < WOLF.meets + closing * POSE.bite.shut)) return this.snap();
    if (m > WOLF.leaps[0] && (off < 0.9 || this.up.y < 0.5) && this.reaches(p) && !this.world.blocked(this.joints.head, p.pos)) { this.go('crouch'); this.emit('snarl', { point: this.joints.mouth.clone(), k: 2 }); }
  }
  // The jump that gets to where you'll be if you go on like this: { vel, t }, or null when it's too far or too high.
  jump(p) {
    const from = this.joints.mouth, d = from.distanceTo(p.pos); if (d > WOLF.leaps[1]) return null; let t = clamp(d / WOLF.flies, ...WOLF.time); for (let i = 0; i < 3; i++) t = clamp(this.lead(p, t).distanceTo(from) / WOLF.flies, ...WOLF.time);
    const aim = this.lead(p, t); aim.y = p.grounded || aim.y < 3 ? from.y + p.pos.y - 1 - this.at.y : aim.y; // at someone on their feet he comes down on top of them
    const vel = aim.sub(from).divideScalar(t); vel.y += WOLF.pull * t / 2; return { vel, t, far: Math.max(flat(vel).length() / WOLF.flies, vel.y / WOLF.hop) };
  }
  reaches(p) { if (this.grounds > 0) return false; const j = this.jump(p); return !!j && j.far < 1.15; }
  // What you do after he has left the ground is mostly up to you: he can only bend his way a little.
  leap(p) {
    const j = this.jump(p); if (!j || j.far > 1.5) { this.grounds = 1.5; return this.go('run'); } this.vel.copy(j.vel); const v = flat(this.vel).length(), most = Math.max(WOLF.flies, Math.min(WOLF.top, this.speed * 1.1)); if (v > most) { this.vel.x *= most / v; this.vel.z *= most / v; } this.vel.y = Math.min(this.vel.y, WOLF.hop);
    this.left = j.t; this.bitten = false; this.grounds = WOLF.between * (1 + this.rand() / 3); this.off(); this.go('leap');
  }
  off() { this.air = true; this.up = Y.clone(); const f = flat(this.vel); if (f.lengthSq() > 1) this.h = dir(f); }

  // --- getting about -----------------------------------------------------------------------------
  move(dt) {
    if (this.air) this.fly(dt); else { this.crawl(dt); if (!this.air) this.vel.copy(this.h).multiplyScalar(this.speed); } if (this.world.bounds) this.world.bounds(this.at, V()); this.slip.multiplyScalar(Math.exp(-dt * 11)); this.pos.copy(this.at).add(this.slip);
    const f = this.h.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, this.up).invert()); this.yaw += Math.atan2(Math.sin(Math.atan2(-f.x, -f.z) - this.yaw), Math.cos(Math.atan2(-f.x, -f.z) - this.yaw));
  }
  // Onto another surface, without a jump in the picture.
  onto(at, n) { this.slip.add(this.at).sub(at); if (this.slip.length() > 4) this.slip.setLength(4); this.h = dir(along(turned(this.h, this.up, n), n)); this.up = n.clone(); this.at.copy(at); }
  crawl(dt) {
    if (this.act === 'stun' && this.t < POSE.stun.back && this.shoved) { this.at.addScaledVector(this.shoved, WOLF.back * (1 - this.t / POSE.stun.back) * dt); }
    const step = this.speed * dt, mid = this.at.clone().addScaledVector(this.up, BODY), W = this.world;
    if (step > 0) {
      const wall = W.raycast(mid, this.h, step + WOLF.nosed.ram), into = wall ? -wall.normal.dot(this.h) : 0;
      if (wall && wall.normal.dot(this.up) < 0.6 && into > 0.1) {
        if (this.dead || this.act === 'side') { this.speed = 0; }
        else if (this.rams(into)) return this.ram(wall.normal); else if (wall.dist > step + WOLF.nosed.climb) { /* not there yet */ }
        else if (into > 0.45 && this.hunting && wall.normal.y > -0.2 && this.lame < 2) { this.onto(wall.point, wall.normal); return; }
        else if (wall.dist <= step + WOLF.nosed.turn) { const h = along(along(this.h, wall.normal), this.up); if (h.lengthSq() > 0.02) this.h = dir(h); else this.h.applyAxisAngle(this.up, 0.3); this.speed *= Math.exp(-dt * 2); return; }
      }
      this.at.addScaledVector(this.h, step);
    }
    const high = this.at.clone().addScaledVector(this.up, BODY), floor = W.raycast(high, this.up.clone().negate(), BODY + 0.9);
    if (floor && floor.normal.y > -0.2) { if (floor.normal.dot(this.up) < 0.999) this.onto(floor.point, floor.normal); else this.at.copy(floor.point); }
    else { // over an edge: up a wall and onto the top of it, or off a roof into the air
      const face = this.up.y < 0.9 && W.raycast(this.at.clone().addScaledVector(this.up, -0.8).addScaledVector(this.h, 1.5), this.h.clone().negate(), 4);
      if (face && face.normal.y > 0.3) this.onto(face.point, face.normal); else { this.vel.copy(this.h).multiplyScalar(Math.max(this.speed, 4)); if (this.up.y > 0.6) { /* he just drops off it */ } else this.vel.addScaledVector(this.up, 3); this.off(); if (['run', 'crouch', 'skid', 'land'].includes(this.act)) { this.left = 0; this.bitten = true; this.go('leap'); /* only a drop, which hurts nobody: every pounce has its growl first */ } }
      return;
    }
    W.collideSphere(this.at.clone().addScaledVector(this.up, 1.7), 1.1, (n, deep) => { const side = along(n, this.up); if (side.lengthSq() > 0.25) this.at.addScaledVector(side.normalize(), Math.min(deep, 6 * dt + 0.02)); });
  }
  // Head on into a wall you've just turned away from. If you went up it, he runs up it after you.
  rams(into) { if (this.act === 'skid') return this.speed > WOLF.ram * 0.7 && into > 0.4; if (!this.hunting || this.act !== 'run' || this.speed < WOLF.ram || into < 0.6 || !this.look) return false; const to = along(this.look.clone().sub(this.at), this.up); if (to.length() < 2 || to.length() > WOLF.juked) return false; return this.h.angleTo(to) > WOLF.fooled || !this.world.blocked(this.joints.head, this.look) && this.h.angleTo(to) > WOLF.fooled * 0.7; }
  ram(n) { this.shoved = dir(flat(n)); this.speed = 0; this.go('stun'); this.emit('ram', { point: this.joints.head.clone(), dir: this.shoved.clone() }); if (this.up.y < 0.7) { this.vel.copy(this.shoved).multiplyScalar(WOLF.back * 0.6); const h = this.h.clone(); this.off(); this.h = dir(flat(h).lengthSq() > 0.1 ? flat(h) : this.shoved.clone().negate()); } }
  fly(dt) {
    if (this.act === 'run') { this.go('leap'); this.left = -0.1; this.bitten = true; }
    this.left -= dt; const p = this.prey, over = this.hunting && this.act === 'leap' && this.left < -0.05; this.vel.y -= WOLF.pull * dt;
    if (over) { const k = Math.exp(-WOLF.drags * dt); this.vel.x *= k; this.vel.z *= k; if (this.vel.y > 0) this.vel.y *= Math.exp(-12 * dt); if (p) { this.vel.addScaledVector(dir(flat(p.pos.clone().sub(this.at))), WOLF.bends * dt); const f = flat(this.vel); if (f.lengthSq() > 1) this.h.lerp(dir(f), 1 - Math.exp(-dt * 8)).normalize(); if (!this.cool && !p.stun && !p.grabbed && this.joints.mouth.distanceTo(p.pos) < WOLF.bites) { this.bitten = false; this.left = 0.16; this.cool = 0.5; this.emit('snarl', { point: this.joints.mouth.clone(), k: 1 }); } } } // still snapping at you as he comes down
    if (p && this.act === 'leap' && !this.bitten && this.left > 0.04) { const miss = this.lead(p, this.left).sub(this.joints.mouth.clone().addScaledVector(this.vel, this.left)); miss.y += WOLF.pull * this.left * this.left / 2; if (p.grounded || p.pos.y < this.at.y + 3) miss.y = Math.max(0, miss.y); miss.multiplyScalar(2 / (this.left * this.left)); if (miss.length() > WOLF.homes) miss.setLength(WOLF.homes); this.vel.addScaledVector(miss, dt); } if (this.vel.lengthSq() > 90 * 90) this.vel.setLength(90); const mid = this.at.clone().addScaledVector(Y, BODY), v = this.vel.length(), step = v * dt, hit = step > 1e-6 ? this.world.raycast(mid, this.vel.clone().divideScalar(v), step + 1.1) : null;
    if (hit && hit.normal.y < 0.5) { const n = hit.normal, into = -this.vel.dot(n); if (into > 0) {
      if (this.act === 'leap' && this.hunting && this.lame < 2 && n.y > -0.2 && hit.point.y > 1.5) { this.air = false; this.up = Y.clone(); this.speed = Math.max(WOLF.least, v * 0.6); this.at.copy(mid); this.h = dir(flat(n)).negate(); this.onto(hit.point, n); this.cool = Math.max(this.cool, WOLF.rest); this.go('run'); return; } // he catches hold of a wall and is off again
      if (into > WOLF.ram && this.act === 'leap' && this.hunting) { this.at.addScaledVector(n, 0.2); this.vel.copy(dir(flat(n))).multiplyScalar(WOLF.back * 0.6); this.shoved = dir(flat(n)); const h = this.h.clone(); this.go('stun'); this.emit('ram', { point: this.joints.head.clone(), dir: this.shoved.clone() }); this.h = h; return; }
      this.vel.addScaledVector(n, into); } }
    this.at.addScaledVector(this.vel, dt); const floor = this.vel.y <= 0 ? this.world.raycast(this.at.clone().addScaledVector(Y, BODY), V(0, -1, 0), BODY - this.vel.y * dt) : null; if (!floor || floor.normal.y < 0.4) return;
    const was = this.vel.clone(); this.air = false; this.up = Y.clone(); this.onto(floor.point, floor.normal); this.speed = this.act === 'stun' || this.dead ? 0 : Math.max(0, was.dot(this.h)); if (this.act === 'stun') this.t = Math.min(this.t, POSE.stun.back); else if (this.act === 'leap' || this.act === 'run') { this.cool = Math.max(this.cool, WOLF.rest); const p = this.prey, near = p && !this.bitten && this.hunting && !p.stun && this.joints.mouth.distanceTo(p.pos) < WOLF.bites && this.h.angleTo(flat(p.pos.clone().sub(this.at))) < 0.7; /* down in front of you he hasn't missed yet: he snaps */ this.go(near ? 'bite' : !this.bitten && this.act === 'leap' && this.hunting ? 'skid' : 'land'); if (near) { const m = this.joints.mouth.distanceTo(p.pos); this.cool = 0; this.speed = Math.min(this.speed, m / POSE.bite.shut); if (m < 4) this.t = POSE.bite.shut - 0.07; } }
    if (was.y < -8 || this.act === 'skid') this.emit('pawland', { point: this.at.clone() });
  }

  // --- being cut ---------------------------------------------------------------------------------
  settle() {}
  hurtHand() {} hurtKnee() { return false; } hurtEyes() { return false; }
  // A leg off and he falls on that side, and gets up on three. With two off he's down for good, and only snaps at what's in front of his mouth. Mike: "when you chop off the legs, it should just fall over on its side".
  lose(part) { this.cut[part] = true; this.fell = part[1]; this.hunting = true; this.lost = 0; if (this.up.y < 0.6) { this.vel.copy(this.up).multiplyScalar(5); this.off(); } if (this.lame > 1) this.floored = true; this.go('side'); }
  kill() { this.dead = true; this.cut[LEGS.includes(this.slain) ? this.slain : 'head'] = true; this.hunting = false; this.look = null; if (this.up.y < 0.6) { this.vel.copy(this.up).multiplyScalar(4); this.off(); } this.go('dead'); this.emit('death'); }
  // Whether his teeth went through her this step, counting how both moved.
  // Running at you or in the middle of a leap, his whole front hits you, not only his teeth. Beside him and behind him you're fine. Mike: "they just damage you if they're pouncing or whatever, or if they're running at you".
  plows(p) {
    if (this.dead || this.bitten || this.floored || !this.hunting || !['run', 'leap'].includes(this.act)) return false; const at = this.joints.chest, to = p.pos.clone().sub(at), d = to.length(); if (d > WOLF.plows.near + 1.5) return false;
    const v = this.air ? this.vel : this.h.clone().multiplyScalar(this.speed), way = dir(v); if (v.length() < WOLF.plows.from || to.dot(way) < 0) return false; return to.addScaledVector(way, -to.dot(way)).length() < WOLF.plows.wide && d < WOLF.plows.near;
  }
  gets(p) { const a = this.wasMouth.clone().sub(p.prevPos), b = this.joints.mouth.clone().sub(p.pos); return closestOnSegment(V(), a, b).length() < WOLF.jaws[this.act === 'leap' ? 1 : 0]; }
}
