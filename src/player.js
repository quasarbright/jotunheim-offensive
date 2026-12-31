// The player's movement: running, jumping, the hook, reeling, air gas, bursts and wall runs.
// The rules and their order follow the reference game step by step, because the order is part of
// the feel. No drawing here.
import { followRunes } from './runes.js';
import { THREE, V, UP, clamp, clamp01, lerp, ratio, flat, dir, angle, rightOf, project, perFrame, lerpPerFrame, lookRotation, rotateTowards } from './math.js';
import { STAND, CHAIN, FOCUS, PERFECT, PUNCH, SLIDEJUMP, STRUGGLE, HANDS, TICK, GRAVITY, SPEED, PULL, SWING, LIMIT, REEL_CURVE, HOOK, BURST, CORNER, RUNWALL, JUMP, LAND, SLASH, STUN, CAMERA, REST, SLIDEIN, FLAT_HOOK, FEEL, EASE, AIR, KNEE, DRAG, SNAP, CHOP, REACH, SCORE, FREEZE } from './config.js';
import { SOLID, OBSTACLE, GIANT, DECK, HOOKABLE, nearestToRay, closestOnSegment } from './world.js';
import { givenBack, hanging, onRope, pushOff, nearly, skim, tickSlam, tickSlide, tickWallRun, wallToJump } from './wallrun.js';


export const WALL = { none: 0, run: 1, stop: 2, slide: 3 };

// How hard reeling pulls at a given speed: strong from a standstill, weak near top speed,
// a little stronger when you are moving away from the hook.
const reelCurve = (() => {
  const { max: B, quadratic, linear: L1 } = REEL_CURVE, M = LIMIT.reel;
  const Q = quadratic * quadratic * B / (M * M), L2 = 1 / (L1 * B) - 1;
  const b = L1 * L2 * B / M, c = L1 * B - B;
  const cross = (-b + Math.sqrt(b * b - 4 * Q * c)) / (2 * Q);
  return { B, Q, L1, L2, M, cross };
})();
export function reelAcceleration(speed, angleToHook) {
  const { B, Q, L1, L2, M, cross } = reelCurve;
  const base = Math.max(1, speed < cross ? B - Q * speed * speed : L1 * B * (L2 * speed / M + 1));
  return Math.min(B, base + B * Math.max(0, angleToHook) / 360);
}

// `normal` is the way out of what it bit into. On a giant both move with that part of its body, and `drift` is how fast.
const makeHook = () => ({ state: 'idle', target: V(), normal: V(0, 0, 1), drift: V(), turn: new THREE.Quaternion(), length: 0, max: 0, giant: null, bone: null, local: null, impulse: false });

// How the hook sits once it bites: just as it flew in, or nearly head on if it came in at a slant. It stays exactly like that however you swing. -Z is the way in.
export function biteTurn(normal, came) {
  const into = normal.clone().negate(), way = dir(came), off = angle(into, way); return lookRotation(off > 35 ? rotateTowards(into, way, THREE.MathUtils.degToRad(35)) : way);
}
// The spot where you hang from a hook, with the hook off to the side of the hand that's on it, or null on top of something, where you'd stand.
// How far it is to the wall in front of each foot when her hips rest at `at` by a wall facing `n`: null where there's nothing to stand on.
export const FEET = [[-0.13, -0.16], [0.13, -0.46]]; // how far to the side and how high they go
export function footing(world, at, n, on = SOLID) { const right = V(n.z, 0, -n.x); return FEET.map(([x, y]) => { const hit = world.raycast(at.clone().addScaledVector(right, x).add(V(0, y, 0)), n.clone().negate(), 1, on); return hit ? hit.dist : null; }); }
// She hangs to the left of her hook, since it's on her right hand.
function restAt(h, pos, ahead, world) {
  const n = h.normal; if (!n || n.y > 0.6 && !h.giant) return null; if (n.y < -0.6) return h.target.clone().addScaledVector(rightOf(dir(flat(ahead))), -REST.free.side * 0.4).add(V(0, -REST.under, 0));
  const out = dir(flat(n.y > 0.6 ? pos.clone().sub(h.target) : n)), by = (r) => h.target.clone().addScaledVector(out, r.out).addScaledVector(rightOf(out), r.side).add(V(0, -r.down, 0)), at = by(REST);
  return at.distanceTo(pos) > REST.reach || footing(world, at, out, h.giant ? OBSTACLE | GIANT : SOLID).some((d) => d !== null) ? at : by(REST.free);
}

// Her as the drawing and the sounds should see her: reeled along the ground, she's on it.
export const onFoot = (p) => (p.drag && !p.grabbed && !p.dead ? Object.create(p, { grounded: { value: true }, sliding: { value: p.drag.slide }, runSpeed: { value: p.speedXZ } }) : p);
export class Player {
  constructor(world, pos = V(0, 1, 0), yaw = 0) {
    this.world = world;
    this.events = [];          // things that happened this tick, for sound and effects
    this.reset(pos, yaw);
  }

  reset(pos, yaw = 0) {
    this.pos = pos.clone(); this.prevPos = pos.clone(); this.next = pos.clone();
    this.vel = V(); this.lastVel = V(); this.accel = V();
    this.rot = new THREE.Quaternion().setFromAxisAngle(UP, yaw); this.prevRot = this.rot.clone();
    this.hooks = [makeHook()]; // just one, on her right wrist (HANDS.hook). Still a list, so nothing else has to care how many there are
    this.aim = [{ ok: false, inRange: false }];
    this.grounded = false; this.sloped = false; this.height = 99; this.takeOff = false; this.takeOffTimer = 0;
    this.stationary = false; this.stillTicks = 0;
    this.jump = null; this.landing = null; this.slide = null; this.sliding = false; this.slideRise = 0; this.uphill = null; this.launched = this.skimmed = -9;
    this.runSpeed = 0; this.landDir = V(0, 0, -1); this.wasGrounded = false;
    this.axisX = 0; this.lowPass = 0; this.slidOff = -9; this.gasTime = this.reeled = 0;
    this.tank = BURST.tank; this.runes = null; this.endless = false; this.heldVertical = 0;
    this.burst = this.dash = this.chop = null; this.burstAt = this.safeUntil = -9; this.tap = { key: null, at: -9 };
    this.goOn = this.lip = this.faced = this.leapt = this.drag = this.rest = this.hang = this.wallRun = this.skim = this.flip = this.kick = this.wallUsed = this.leftWall = this.early = null; this.slack = 0; this.whip = null; this.slipped = [null]; this.snappedTo = null; this.wall = WALL.none; this.slammed = this.wallSlide = this.vault = null; this.wallTime = 0; this.perched = false; this.perchTicks = 0; this.wallNormal = null;
    this.primed = this.charged = this.heavy = this.super = this.solo = false; this.superAt = 0; this.slowed = this.perfect = 0; this.pace = 99; this.saved = this.blaze = this.lent = this.owed = this.tried = false; this.pressed = 0; this.perfectFor = { rage: PERFECT.rage }; this.frozen = null; this.hotBlue = this.cutBlue = this.cutRed = this.cutHeld = this.given = false; this.focus = this.sway = null; this.through = 0; this.after = { kill: false, by: null, from: null, way: null, stunt: false }; this.spent = false; this.sprung = -9; this.wound = this.waited = 0; this.base = this.rot.clone(); this.turned = null; this.slice = { side: 1, tilt: 0, pitch: 0, yaw: 0, cross: 0 }; this.sliceGoal = null; this.stun = null; this.stunSafe = -9; this.waitSlash = false; this.freedAt = this.hookedAt = -9; this.jumpUsed = this.releasedAt = -9; this.slashGap = 9; this.slash = -1; this.slashSide = 1; this.slashSpeed = 0; this.slashTarget = null;
    this.heldHooks = [false]; this.form = 'axe'; this.heldSlash = false; this.cutHands = [false, false];
    this.wedged = 0; this.hopped = -9; this.stoodAt = V(0, -99, 0); this.reeling = this.steering = false; this.input = null; this.grabbed = null; this.dead = false; this.evade = null;
    this.time = 0;
  }

  // --- small queries -----------------------------------------------------------------------
  get hooked() { return this.hooks[0].state === 'attached'; }
  get forward() { return V(0, 0, -1).applyQuaternion(this.rot); }
  get side() { return V(1, 0, 0).applyQuaternion(this.rot); }
  get speed() { return this.vel.length(); }
  get speedXZ() { return Math.hypot(this.vel.x, this.vel.z); }
  get moving() { return !!this.input && (this.input.x !== 0 || this.input.y !== 0); }
  get gas() { return !!this.burst; }
  get attacking() { return this.slash >= 0; }
  get slashFrames() { return this.slash < 0 ? -1 : this.slash * 60; }
  get locked() { return !!this.landing || this.wall === WALL.stop; } // landing recovery
  // Hands are 0 left, 1 right. The right one is always free, the left one unless the hook is out and still held. On a touch screen the slice itself lets go.
  free(i) { const s = this.hooks[0].state, n = this.input; return i !== HANDS.hook || s !== 'flying' && s !== 'attached' || !!n && (n.cutDrops || !n.hooks[0]); }
  // Whether the slash you're holding, or the one that's going, breaks a neck.
  get deadly() { return this.primed ? this.charged : this.heavy && this.attacking || SLASH.taps && this.twoHanded; }
  get freeHands() { return this.free(0) + this.free(1); }
  get twoHanded() { return this.cutHands[0] && this.cutHands[1]; } // the swing that's going has both axes in it
  hookRange(look) { return LIMIT.hookRange + project(flat(this.vel), flat(look)).length() / 2; }
  hookDirection() { return this.hooked ? dir(this.hooks[0].target.clone().sub(this.pos)) : V(); }
  steerDirection() {
    const s = this.axisX > 0 ? this.side : this.axisX < 0 ? this.side.negate() : V();
    return dir(s.multiplyScalar(0.21 * (1 + AIR.steer * FEEL.control)).add(this.hookDirection()));
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); if (type === 'burst' && this.recalled && this.slowed) return; /* Mike: "Dashing should not take you out of slow-mo. For the charge slow-mo" */ if (FOCUS.park.includes(type)) { this.slowed = 0; this.owed = false; if (this.primed) this.lent = true; } else if (FOCUS.over.includes(type)) { this.slowed = 0; this.owed = false; } } // the same moves that end the slow motion (src/focus.js)
  // Focus: `slowed` is how long the slow motion still lasts, in the game's own time. While it does, her slashes run on her own clock, at normal speed while the world is slow, and every one is charged.
  // Mike: "any attack moves should happen at normal speed for you, including charging". `saved` is a Focus for a charge attack that she hasn't used. It waits for her next one, however long that takes. A Supercharged kill gives it, and so does a Focus Jump.
  get own() { return this.slowed > 0 ? 1 / FOCUS.rate : 1; }
  // (Never Infinity: a saved clip can't hold one.) `pace` holds a swing in Focus back when what its circle was red on is still a moment away, so it's still going when she gets there.
  get swinging() { return Math.min(this.own, this.pace); }
  get hot() { return this.slowed; }
  get focusSaved() { return this.saved && !this.slowed && !this.endless && !this.dead; }
  spendFocus() { this.saved = this.lent = false; if (!this.slowed && !this.endless) { this.slowed = FOCUS.lasts(FOCUS.attack); this.recalled = true; this.emit('focuscut'); } }

  // input: { x, y, stop (hold the reel), reel (the opposite), jumpPressed, hooks:[bool], snap, vertical (1 to burst up), focus (held: slow time),
  //          taps: [keys], slash, look (unit vector), eye (where aiming rays start) }
  tick(input) {
    const dt = TICK;
    this.time += dt;
    this.prevPos.copy(this.pos); this.prevRot.copy(this.rot);
    if (this.dead) return; followRunes(this);
    if (this.grabbed) { this.prevPos.copy(this.pos); if (this.grabbed.chop) this.reshape('axe'); return; }
    if (this.turned && this.rot.equals(this.turned)) this.rot.copy(this.base); // see faceCut
    if (this.frozen) return this.tickFrozen(input);
    if (this.stun) input = this.tickStun(input);
    this.input = input; this.dt = dt; this.jumpUsed = false; if (this.hooked) this.hookedAt = this.time;
    if ((this.slammed || this.landing) && this.focusing('jump') && !input.jumpPressed) { // held against a wall or the ground in Focus, one fresh press of a direction jumps that way, like the one press after a kill
      const way = (input.taps || []).find((k) => k === k.toLowerCase()); if (way) { this.sprung = this.time; this.input = input = { ...input, jumpPressed: true, taps: [], x: input.x || { a: -1, d: 1 }[way] || 0, y: input.y || { s: -1, w: 1 }[way] || 0 }; }
    }
    if (this.evade) { this.tickEvade(); return; }

    const target = input.x;
    this.axisX = target === 0 ? Math.sign(this.axisX) * Math.max(0, Math.abs(this.axisX) - 3 * dt)
      : (this.axisX * target < 0 ? 0 : clamp(this.axisX + target * 3 * dt, -1, 1));

    this.ridesAlong(); this.checkGround(); this.checkDrag(); this.checkStill(); this.checkJump(); this.checkLanding();
    if (this.stun) this.wall = WALL.none; else this.checkWall(); this.checkAir(); this.checkDoubleJump(); this.checkBurstKeys(); this.checkSlash(); this.tickFocus();
    this.aimHooks(); this.controlHooks();
    this.turn();

    this.reelProjection(); this.notePull();
    this.moveHooks();
    this.integrate();
    this.afterStep();
    this.capSpeed();
    if (this.stand) { this.stand.spot = this.stand.giant.toLocal(this.stand.bone, this.pos); this.stand.from = this.pos.clone(); }
    this.next.copy(this.pos).addScaledVector(this.vel, dt);
    this.lastVel.copy(this.vel);
    this.faceCut(); this.foldArm();
  }
  // Her right arm stays whatever she last used it as: a throw makes it a hook, and winding up a swing with it makes it an axe.
  // Only the look and the sound follow this. No cut or throw ever waits for it.
  foldArm() { const out = this.hooks[0].state !== 'idle'; if (this.hooked || this.hooks[0].state === 'flying') this.reshape('hook'); else if (this.chop || this.attacking && this.cutHands[HANDS.hook] || !out && (this.primed || this.heldSlash)) this.reshape('axe'); }
  reshape(form) { if (this.form === form) return; this.form = form; this.emit('reshape', { form }); }

  // --- standing, jumping, landing -----------------------------------------------------------
  // What counts as a floor. A giant does too, once she comes down on him no faster than `STAND.fast` and isn't going for a cut or on a rope: flying past his neck, his shoulders never catch her.
  get floor() { const on = this.stand; return this.world.decks?.length && !this.stun && !this.grabbed && !this.wallRun && (on || !this.attacking && !this.hooked && !this.burst && !this.primed && !this.heldSlash && this.vel.y < 1 && this.speedXZ < STAND.fast) ? SOLID | DECK : SOLID; }
  // Standing on a giant she goes where he goes.
  ridesAlong() { const s = this.stand; if (!s) return; if (!this.grounded || s.giant.dead) { this.stand = null; return; } const by = s.giant.toWorld(s.bone, s.spot).sub(s.from); if (by.length() > STAND.shakes * TICK) { this.stand = null; this.grounded = false; this.launched = this.time; return; } this.pos.add(by); }
  noteStand(hit) { const c = this.grounded && hit && hit.deck; this.stand = c ? { giant: c.giant, bone: c.bone } : null; }
  checkGround() {
    const { input, dt } = this;
    const down = V(0, -1, 0);
    const hit = this.world.raycast(this.pos, down, 500, this.floor);
    this.height = hit ? hit.dist : 500;
    this.wasGrounded = this.grounded;

    // 1 when skimming the ground fast, 0 when clear of it.
    let want = this.height >= 2.5 ? 0 : this.height > 1.5 ? 1 - (this.height - 1.5) : 1;
    if (this.height >= 1.5 && this.speedXZ <= 30) want = 0;
    this.lowPass = lerp(this.lowPass, want, lerpPerFrame(0.1, dt));
    if ((want === 0 && this.lowPass <= 0.05) || (want === 1 && this.lowPass >= 0.95)) this.lowPass = want;

    let air = this.time - this.launched < 0.2 || !!this.stun && !this.stun.down && this.vel.y > 0;
    if (this.hooked && this.takeOff) {
      if (this.height > 2 || !input.reel) { this.takeOffTimer += dt; if (this.takeOffTimer > 0.25) this.takeOff = false; }
      air = true;
    } else this.takeOffTimer = 0;
    if (!this.hooked) this.takeOff = false;
    if (this.hooked && input.reel && this.lowPass > 0) air = true;

    this.sloped = false;
    if (air) this.grounded = false;
    else if (this.height <= 1.1 || this.stand && this.height <= 1.6) this.grounded = true; // on a giant she keeps to him, also when his helmet goes from under her
    else if (this.height <= 1.5) {
      const f = this.forward, r = this.side;
      const feet = [f, f.clone().negate(), r.clone().negate(), r].map((o) => this.pos.clone().addScaledVector(o, 0.25));
      this.grounded = this.sloped = feet.some((o) => this.world.raycast(o, down, 1.2, this.floor));
    } else this.grounded = false;
    this.noteStand(hit); if (this.grounded) this.pos.y += 1.025 - this.height;
    else { this.sliding = false; this.landDir = dir(flat(this.vel)).lengthSq() ? dir(flat(this.vel)) : this.landDir; this.landV = this.speedXZ; this.landVy = this.vel.y + (this.burst ? this.surge * Math.max(0, -this.burst.d.y) : 0); }
  }

  // Reeled along the ground or a roof she runs, or slides when fast. Nothing changes in how the cable pulls: only her legs, and Space jumps.
  checkDrag() {
    const was = this.drag, v = this.speedXZ; this.drag = null;
    if (!this.hooked || !this.input.reel || this.grounded || this.perched || this.rest || this.burst || this.flip || this.wallRun || this.skim || this.time - this.launched < 0.2 || this.height > (was ? DRAG.lose : DRAG.near) || v < DRAG.slow || this.vel.y > Math.max(DRAG.up, v)) return;
    this.drag = { t: was ? was.t + this.dt : 0, slide: v >= (was && was.slide ? KNEE.end : KNEE.start) }; if (this.drag.slide && !(was && was.slide)) this.emit('slide', { speed: v });
  }
  checkStill() {
    if (Math.round(this.speed) <= 3) { if (this.stillTicks++ >= 8) this.stationary = true; } else { this.stationary = false; this.stillTicks = 0; }
  }

  checkJump() {
    const { input, dt } = this;
    if (input.jumpPressed && this.landing && this.focusing('jump')) return this.groundFlip();
    if (input.jumpPressed && this.landing && this.landing.kind !== 'rise') this.landing = null; // later it's a plain jump
    if (input.jumpPressed && (this.drag || this.grounded && !(this.hooked && input.reel)) && !this.jump && !this.landing) {
      this.jumpUsed = true;
      // You're in the air at once, with no windup, and out of a knee slide or off a sloping roof as high as from a run.
      const run = input.x !== 0 || input.y !== 0 || !!this.drag || this.sliding || this.slideRise > 0;
      const slid = this.sliding || this.slideRise > 0 || !!this.drag && this.drag.slide; this.drag = null; this.jump = { slid, t: 0, run, end: run ? JUMP.runTime : JUMP.idleTime, fired: false }; this.sliding = this.grounded = false; this.slideRise = 0; this.launched = this.time; this.vel.y = Math.max(0, this.vel.y);
    } else if (input.reel && this.grounded && this.hooked) { this.takeOff = true; this.grounded = false; }
    if (this.jump) {
      const j = this.jump; j.t += dt;
      if (!j.fired) {
        j.fired = true;
        if (j.run || !this.hooked) { this.vel.y += j.run ? SPEED.runJump : SPEED.idleJump; if (j.slid) this.slideJump(); else this.emit('jump'); }
      }
      if (j.t >= j.end || this.hooked && j.fired) this.jump = null;
    }
  }

  // Early in a hard landing a jump is the big flip off a slam (see bigFlip), with the ground for a wall. No key held: straight up. W: at the crosshair.
  groundFlip() {
    const L = LAND.jump, look = dir(flat(this.input.look)), { x, y } = this.input, go = x || y ? dir(look.clone().multiplyScalar(y).addScaledVector(rightOf(look), x)) : look, back = givenBack(this.landing.speed), aim = !x && y > 0 || !x && !y && this.onGiant ? this.aimAt(back) : null, up = !x && !y && !aim ? 1 : aim ? Math.max(L.low, Math.min(0.98, aim.y)) : L.rise, d = (aim ? dir(flat(aim)) : go.clone()).multiplyScalar(Math.sqrt(1 - up * up)).setY(up);
    this.vel.copy(d).multiplyScalar(back + BURST.surge); this.burst = { key: 'flip', d, t: 0, surge: BURST.surge }; this.flip = { t: 0, time: L.straight + 0.55, n: go, slam: true, ground: true, spin: up > RUNWALL.slam.spin, roped: null }; this.heat();
    this.jumpUsed = true; this.landing = this.jump = null; this.grounded = this.sliding = false; this.launched = this.time; this.punchy('walljump', 'slam', { kind: 'flip', n: UP.clone(), ground: true, way: go.clone(), keys: [x, y] }); // `way`: level, where she's off to
  }
  // Out of a slide, ground or roof, the jump also throws her on the way she's going.
  slideJump() {
    const v = flat(this.vel), s = v.length(), ready = ratio(this.time - this.slidOff, ...SLIDEJUMP.again); this.slidOff = this.time; this.vel.y += SLIDEJUMP.up;
    if (s > 1) this.vel.addScaledVector(v, SLIDEJUMP.speed * (1 - ratio(s, ...SLIDEJUMP.fades)) * ready / s);
    this.punchy('jump', 'slide', { n: UP.clone() }); this.carry('slide');
  }
  // The jump that carries her now, for the score, until she touches something or does anything else. Mike: "where you slide jump and then kill with nothing else", "similar for walljump", "extra for off a ramp or a rooftop. call it stunt jump".
  carry(by) { Object.assign(this.after, { by, from: null, stunt: by === 'slide' && (this.sloped || this.pos.y - this.height > SCORE.stunt.from) }); }
  // Every jump that isn't the plain one off the ground says so here, so the camera, blast, sound and pose all follow.
  punchy(event, how, data = {}) { this.emit(event, { how, punch: PUNCH[how], dir: dir(this.vel.clone()), ...data }); }

  checkLanding() {
    const { input, dt } = this;
    const moving = input.x !== 0 || input.y !== 0;
    if (this.grounded && !this.wasGrounded) {
      const fall = -(this.landVy || 0);
      this.startRunning();
      if (this.runSpeed < this.slideStart() && !moving && !this.jump && !this.hooked) {
        this.landing = fall > LAND.fallSpeed ? { kind: 'fall', t: 0, end: Infinity } : fall > LAND.hardSpeed ? { kind: 'hard', t: 0, end: LAND.hard } : { kind: 'soft', t: 0, end: LAND.soft };
      }
      if (this.landing && this.landing.kind !== 'soft') { Object.assign(this.landing, { speed: Math.hypot(fall, this.speedXZ), vel: this.vel.clone() }); this.startFocus('jump', this.landing.speed); }
      if (fall > 3) this.emit('land', { fall, hard: !!this.landing && this.landing.kind !== 'soft' });
    }
    if (this.landing) {
      const l = this.landing; l.t += dt;
      if (l.kind === 'fall' && !this.focusing('jump') && (moving || l.t > LAND.down)) { l.kind = 'rise'; l.t = 0; l.end = LAND.rise; }
      if (l.t >= l.end || !this.grounded || this.hooked) this.landing = null;
    }
  }

  // --- running and sliding ------------------------------------------------------------------
  startRunning() {
    const a = angle(flat(this.forward), this.landDir);
    const v = dir(flat(this.vel)).lengthSq() ? dir(flat(this.vel)) : this.landDir;
    this.slide = a <= 60 ? 'front' : a <= 120 ? (angle(this.side, v) > 90 ? 'right' : 'left') : 'back';
    this.runSpeed = this.speedXZ;
    const roof = this.world.raycast(this.pos, V(0, -1, 0), 2, this.floor), along = roof && roof.normal && roof.normal.y < 0.99 && this.vel.clone().addScaledVector(roof.normal, -this.vel.dot(roof.normal)); if (along && along.y > 0) { this.runSpeed = along.length(); this.uphill = dir(along); } // onto a roof and up it, the climb is part of your speed
    if (this.speedXZ >= this.slideStart()) this.runSpeed += SLIDEIN * Math.max(0, Math.hypot(Math.max(this.speedXZ, this.landV || 0), Math.max(0, -(this.landVy || 0))) - this.runSpeed);
    if (this.runSpeed < this.slideStart()) this.runSpeed *= a <= 135 ? 1 - a / 135 : 0;
  }
  slideStart() { return this.time - this.skimmed < 0.5 ? KNEE.end + 1 : KNEE.start; } // a dash along the ground ends in a slide, however slowly she set off
  slideEnd() { return KNEE.end; }

  runOnGround() {
    const { input, dt } = this;
    const wasSliding = this.sliding;
    const moving = (input.x !== 0 || input.y !== 0) && !this.locked;
    const target = moving || this.sliding ? SPEED.run : 0;
    this.sliding = this.sliding ? this.runSpeed > this.slideEnd() : this.runSpeed >= this.slideStart();
    if (wasSliding && !this.sliding) this.slideRise = 0.45;
    if (!wasSliding && this.sliding) { // any way she faces: she keeps facing it, and a forward key that was already down doesn't brake
      const f = flat(this.forward), l = this.landDir; this.slideTurn = Math.atan2(l.z * f.x - l.x * f.z, l.dot(f)); this.slideHeld = moving && input.y >= 0; this.emit('slide', { speed: this.runSpeed });
    }
    if (!moving) this.slideHeld = false;
    let grip = 1; // how hard the knees dig in
    if (this.sliding && moving) {
      const l = dir(flat(input.look)), d = dir(l.clone().multiplyScalar(input.y).addScaledVector(rightOf(l), input.x)), along = d.dot(this.landDir);
      if (along < -0.5) grip = this.slideHeld ? 1 : KNEE.brake; else { this.slideHeld = false;  this.landDir = rotateTowards(this.landDir, d, THREE.MathUtils.degToRad(KNEE.steer) * dt); if (along > 0.9) grip = KNEE.coast; }
    }
    if (this.slideRise > 0) this.slideRise -= dt;
    const slideAnim = this.sliding || this.slideRise > 0;
    let rate = target === 0 ? 0.2 : this.runSpeed >= SPEED.run ? 0.04 : 0.1;
    if (slideAnim) {
      const face = this.landDir.clone().applyAxisAngle(UP, this.slideTurn || 0);
      rate = KNEE.drag * grip;
      this.rot.copy(lookRotation(rotateTowards(dir(flat(this.forward)), face, THREE.MathUtils.degToRad(120) * dt)));
    }
    if (slideAnim && !this.sliding) rate /= 4;
    if (Math.abs(target - this.runSpeed) <= 1) this.runSpeed = target;
    let s = lerp(this.runSpeed, target, rate);
    if (slideAnim && !this.sliding) s = Math.max(s, SPEED.run);
    this.runSpeed = s;

    let d = slideAnim ? this.landDir.clone() : flat(this.forward);
    if (this.sloped || this.onSlope(d)) {
      const down = V(0, -1, 0), n = dir(d);
      const a = this.world.raycast(this.pos.clone().addScaledVector(n, 0.25), down, 2, this.floor);
      const b = this.world.raycast(this.pos.clone().addScaledVector(n, -0.25), down, 2, this.floor);
      if (a && b) d = a.point.clone().sub(b.point);
    }
    // Over the top of a roof with speed: straight on, like off a ramp.
    d = dir(d); const up = this.uphill; this.uphill = this.sliding && (d.y > 0.2 || up && d.y > up.y - 0.2) ? (up && up.y > d.y ? up : d.clone()) : null;
    if (up && !this.uphill && this.sliding && this.runSpeed >= KNEE.ramp) { d = up; this.launched = this.time; this.sliding = this.grounded = false; this.emit('launch', { speed: this.runSpeed }); this.carry('slide'); }
    this.vel.copy(d).multiplyScalar(this.runSpeed);
    const f = dir(flat(this.forward)), x = rightOf(f); this.room = this.runSpeed > 1 && !slideAnim ? Math.min(...[-0.2, 0, 0.2].map((k) => { const h = this.world.raycast(this.pos.clone().addScaledVector(x, k).setY(this.pos.y + 0.6), f, 2, OBSTACLE); return h ? h.dist : 9; })) : 9; // how far it is to what's in front of her face, so she doesn't lean into it
  }
  onSlope() { const h = this.world.raycast(this.pos, V(0, -1, 0), 2, this.floor); return !!h && h.normal.y < 0.99; }

  // --- walls --------------------------------------------------------------------------------
  findWall() {
    const o = V(this.next.x, this.pos.y - 0.7, this.next.z);
    const reach = Math.hypot(o.x - this.pos.x, o.z - this.pos.z);
    const v = dir(flat(this.vel)); if (!v.lengthSq()) return null;
    const l = rightOf(v).negate(), r = rightOf(v);
    for (const [d, m] of [[v, 0.9375], [dir(v.clone().add(l)), 1.25], [dir(v.clone().add(r)), 1.25]]) {
      const h = this.world.raycast(o, d, m + reach, OBSTACLE);
      if (h) return h;
    }
    return null;
  }
  checkWall() {
    const { input, dt } = this;
    const before = this.wall;
    this.wall = this.wallState();
    if (this.wall === WALL.none) this.wallTime = 0; else if (before === WALL.none) this.wallTime = 0;
    if (this.wall !== WALL.none) this.wallTime += dt;

    // Reeled right up to the hook you come to rest there. Hanging lower on a cable you've stopped, you lean on the wall.
    this.checkRest();
    if (!this.rest) {
      const still = this.hooked && !this.slack && this.stationary && !this.grounded && !input.reel && !this.takeOff;
      this.perched = still && (this.perched || !!this.world.raycast(V(this.pos.x, this.pos.y - 0.7, this.pos.z), dir(flat(this.forward)), 1, OBSTACLE | GIANT));
    }
    if (this.sway && (!this.rest || !this.hang || this.hang.n || input.jumpPressed && this.sway.v.length() > 1)) { const S = this.sway; this.sway = null; if (input.jumpPressed || !this.hooked) { if (this.hooked) { this.releaseHook(0); this.spent = true; this.vel.y = 0; } this.rest = null; this.perched = false; this.jumpUsed = true; this.vel.copy(S.v).multiplyScalar(RUNWALL.sway.throw); if (input.jumpPressed) { this.vel.y += RUNWALL.sway.up; this.emit('jump'); } return; } }
    if (this.perched && input.jumpPressed) { this.perched = false; this.rest = null; this.jumpUsed = true; pushOff(this); }
    this.hang = hanging(this); this.skim = skim(this);
  }
  // Where you end up when a hook has reeled you all the way in: hips back from the wall, the hook just above your head, or straight below
  // a beam. You glide there and stop. Without this you fly past the hook, get yanked back by it and swing about for seconds.
  checkRest() {
    const h = this.hooks[0], out = this.rest;
    if (!this.hooked || this.grounded || this.takeOff && this.height < 1.6 || this.burst || this.slack || this.evade || this.wallRun && !onRope(this) || this.flip) { this.rest = null; if (out) this.perched = false; return; }
    const at = restAt(h, this.pos, this.forward, this.world); if (!at) { this.rest = null; return; }
    const v = this.vel.clone().sub(h.drift), d = at.distanceTo(this.pos), speed = v.length(), near = REST.near + (h.giant && !this.moving ? REST.body : 0); // a body is round, and she can end up a little way round it
    if (!out) { // a movement key means you're on your way somewhere, and a giant's body is something you fly up to and cut
      if (!this.input.reel || d > REST.reach || d > Math.max(near, speed / REST.pull) || (this.moving || h.giant) && (speed > REST.slow || d > near)) return;
    }
    this.rest = at; this.perched = true;
  }
  // The pull to that spot: as firm as it can be without swinging past it.
  tickRest() {
    const h = this.hooks[0], w = REST.pull, v = this.vel.clone().sub(h.drift), S = this.tickSway(); if (S) { this.accel.copy(this.rest).add(S.at).sub(this.pos).multiplyScalar(w * w).addScaledVector(v.sub(S.v), -2 * w); return; }
    this.accel.copy(this.rest).sub(this.pos).multiplyScalar(w * w).addScaledVector(v, -2 * w);
  }
  // Hanging free, with nothing under her feet, the keys swing her: more with every swing while one is held, up to a limit, and she settles when none is.
  tickSway() {
    const { x, y } = this.input, C = RUNWALL.sway; if (!this.hang || this.hang.n || this.hooks[0].giant) { this.sway = null; return null; } if (!this.sway && !x && !y) return null;
    const S = this.sway ||= { s: V(), u: V(), v: V(), at: V() }, look = dir(flat(this.input.look)), want = dir(look.clone().multiplyScalar(y).addScaledVector(rightOf(look), x)), far = Math.hypot(S.s.length(), S.u.length() / C.back) / C.most;
    const a = S.s.clone().multiplyScalar(-C.back * C.back).addScaledVector(S.u, -C.drag * (x || y ? 0.4 : 3)); if (x || y) a.addScaledVector(want, C.push * clamp01((1 - far) * 4) * (S.u.dot(want) < -0.2 ? -1 : 1)); // pumping, whichever way she's swinging along that line
    S.u.addScaledVector(a, this.dt); S.s.addScaledVector(S.u, this.dt); if (!x && !y && far < 0.03) { this.sway = null; return null; }
    const l = Math.min(S.s.length(), C.long * 0.95), rise = C.long - Math.sqrt(C.long ** 2 - l * l), was = S.at.clone(); S.at.copy(S.s).setY(rise); S.v.copy(S.at).sub(was).divideScalar(this.dt); return S;
  }
  wallState() {
    if (this.hooks[0].caught) { this.wallRun = this.wallSlide = null; return WALL.none; } // on a warrior's rope there's no running on him
    if (tickSlam(this)) return WALL.stop;
    if (tickWallRun(this)) { this.wallSlide = null; return WALL.run; }
    if (this.slammed) return WALL.stop;
    if (tickSlide(this)) return WALL.slide;
    if (this.grounded || this.perched) return WALL.none;
    const hit = this.findWall();
    if (!hit || Math.abs(hit.normal.y) > 0.5) return WALL.none;
    this.wallNormal = hit.normal;
    return WALL.none;
  }

  // --- moving in the air, and bursts --------------------------------------------------------
  // Hooks reel in by themselves until you hold them, and the movement keys push you whenever you're in the air. Only bursts use gas.
  checkAir() {
    this.reeling = this.hooked && this.input.reel && !this.grounded && !this.perched;
    this.steering = this.moving && !this.hooked && !this.grounded && !this.perched && this.wall === WALL.none;
  }

  // Jump again in the air and you burst up, unless that press already threw you off a wall or out of a slide.
  // A press before another burst is allowed does nothing.
  checkDoubleJump() {
    const { input } = this;
    if (this.time < this.sprung + LIMIT.burstCooldown) return; // a direction already made the Focus Jump, and Space pressed along with it meant the same one. Mike's clip: "the wall super jump sent me out way higher than I meant to be"
    if (input.jumpPressed && !this.jumpUsed && !this.grounded) this.input = { ...input, vertical: 1 };
  }
  // Whether the jump key would jump now, off the ground or a wall. If not, it bursts up. The on-screen button says which.
  get wouldJump() { if (this.grounded || this.drag) return true; return !!(this.slammed || this.perched || wallToJump(this) || nearly(this)); }
  // A burst is one kick, all at once. Up takes a single press, the movement keys a double tap.
  checkBurstKeys() {
    const { input, time } = this, press = input.vertical !== this.heldVertical ? input.vertical : 0; this.heldVertical = input.vertical;
    const low = this.grounded; if (low) this.endBurst(); // on the ground the four ways work, and up is a jump
    let first = time, key = low ? null : press > 0 ? 'up' : null;
    for (const k of input.taps || []) { // a capital letter is that key coming back up
      if (k !== k.toLowerCase()) { if (this.tap.key === k.toLowerCase()) this.tap.up = time - this.tap.at; continue; }
      if (this.tap.key === k && this.tap.up <= BURST.quickTap + 0.01 && time - this.tap.at <= BURST.doubleTap + 0.01) { first = this.tap.at; this.tap = { key: null, at: -9 }; key ||= k; } else if (this.focus?.how === 'followup' && this.focus.left > 0 && this.slowed > 0 && this.tank >= BURST.cost - 0.01) { this.tap = { key: null, at: -9 }; key ||= k; } // in Focus one press is enough, whichever way, on the ground too, but only while it's slow: after that a single tap only steers
      else this.tap = { key: k, at: time, up: 9 };
    }
    if (!key || time < this.burstAt + LIMIT.burstCooldown - 1e-6 || this.wall === WALL.stop && !this.slammed) return;
    if (this.tank < BURST.cost - 0.01) this.emit('noburst'); else this.startBurst(key, first);
  }
  // It only changes your speed along its own line: what you had that way is added to, what you had against it is gone,
  // and everything across it is left alone, except that forward and back turn it along (see turnTo). On top comes a short surge that's over in a moment.
  // Right after a kill, while time runs slow or just after, any burst turns all of it: she goes exactly that way, forward being where you look. A double tap counts from its first tap.
  startBurst(key, first = this.time) {
    this.endBurst(); const low = this.grounded;
    const look = dir(flat(this.input.look)), side = rightOf(look), d = { w: this.ahead(look), s: this.ahead(look.clone().negate(), -1), d: side, a: side.clone().negate(), up: V(0, 1, 0) }[key].clone(); if (low) this.offGround(d);
    const f = this.focus, strong = !!f && f.how !== 'jump' && first <= f.until + 1e-6;
    if (strong) { this.vel.copy(d.clone().multiplyScalar(Math.max(this.speed, f.speed))); } else if (key === 'w' || key === 's') this.turnTo(d); this.after.by = strong && f.how === 'followup' ? 'followup' : 'dash'; this.after.from = null; if (f && f.how !== 'jump') this.focus = null; // with the speed she went in with, whatever the body took
    this.through = FOCUS.through; // Mike: "any dash should blow away corpses"
    const along = this.vel.dot(d), out = BURST.out[key] ?? BURST.out.level;
    this.vel.addScaledVector(d, Math.max(0, along) + out - along); this.capSpeed();
    this.vel.addScaledVector(d, BURST.surge); this.burst = { key, d, t: 0, surge: BURST.surge };
    this.dash = { key, t: 0, focus: strong, d: d.clone(), rise: d.y, face: key === 'up' ? dir(flat(this.forward)) : look }; this.chop = null;
    this.burstAt = this.time; this.safeUntil = this.time + BURST.safe; if (!this.endless) this.tank -= BURST.cost;
    this.emit('burst', { key, dir: d.clone(), ground: low });
  }
  // A dash off the ground skims it for a moment and comes down into a slide or a run. Along a roof it follows the slope, and with the crosshair a little up it takes off that way. Mike: "it brings me back down into the slide".
  offGround(d) {
    const h = this.world.raycast(this.pos, V(0, -1, 0), 2, this.floor), n = h ? h.normal : V(0, 1, 0); if (d.y < BURST.off) { d.y = 0; d.normalize(); if (d.dot(n) < 0 || n.y < 0.99) d.addScaledVector(n, -d.dot(n)); } else if (d.dot(n) < 0) d.addScaledVector(n, -d.dot(n)); d.normalize();
    this.landing = this.jump = null; this.slideRise = 0; this.skimmed = this.time; this.grounded = this.sliding = false; this.launched = this.time; this.landDir = dir(flat(d)); this.vel.y = Math.max(0, this.vel.y);
  }
  // Forward turns the speed she has toward where you look, and back straight away from there, without losing any: by `turn` of the way, which is all of it. Mike: "allow all W dashes to just go right where you're aiming".
  turnTo(d) { const v = this.speed, off = angle(this.vel, d), k = ratio(v, 4, 12); if (k && off > 0.1) this.vel.copy(rotateTowards(this.vel, d, THREE.MathUtils.degToRad(k * off * BURST.turn))); }
  // Forward is where you look, up and down too: at whatever the crosshair is on, as the camera is a little behind and beside her. Aimed into the ground or a wall she's right at, it goes along it.
  // Back is that same way turned round (`way` -1), so aiming down at the street goes up and away. Mike: "you just go in the opposite direction that you would go in if you did the W dash".
  ahead(level, way = 1) {
    const { look, eye } = this.input, hit = eye && this.world.raycast(eye, look, 500, HOOKABLE), to = hit ? hit.point.clone().sub(this.pos) : null, d = (to && to.length() > BURST.aim && dir(to).dot(look) > 0.7 ? dir(to) : dir(look)).multiplyScalar(way);
    const at = this.world.raycast(this.pos, d, 1.6, OBSTACLE), n = this.slammed || this.wall || this.wallRun ? this.wallNormal : at && at.normal; if (n && d.dot(n) < 0) d.addScaledVector(n, -d.dot(n));
    if (this.height < 2) d.y = Math.max(0, d.y); return d.length() > 0.2 ? dir(d) : n && Math.abs(n.y) < 0.5 ? V(0, 1, 0) : level.clone();
  }
  // The way a big flip at `speed` takes her where you look: at whatever the crosshair is on. Close to a giant's neck it goes for a pass
  // beside that, on the side you're aiming, and not into the body, with a little for how far she falls on the way.
  // Whether the crosshair is on a giant, or about on its neck. Then a Focus Jump goes for it, whatever key is held.
  get onGiant() { const { look, eye } = this.input, A = RUNWALL.slam.aimed, hit = this.world.raycast(eye, look, A.range, HOOKABLE); return !!hit?.giant && !hit.giant.dead || this.world.giants.some((g) => { if (g.dead) return false; const to = g.point('neckSpot', this.pos).sub(eye), along = to.dot(look); return along > 5 && along < A.range && to.addScaledVector(look, -along).length() < Math.min(A.most, along * A.wide); }); }
  aimAt(speed) {
    const { look, eye } = this.input, A = RUNWALL.slam.aimed, lead = (to) => { let up = 0; for (let i = 0; i < 4; i++) { const t = Math.max(0, (Math.hypot(to.x, to.y + up, to.z) - BURST.surge * BURST.time / 3) / speed - BURST.time); /* she doesn't fall while the surge lasts */ up = Math.min(GRAVITY / 2 * t * t, to.length()); } return dir(to.setY(to.y + up)); }; let best = null;
    for (const g of this.world.giants) { if (g.dead) continue; const neck = g.point('neckSpot', this.pos), to = neck.clone().sub(eye), along = to.dot(look), off = to.clone().addScaledVector(look, -along), far = off.length(); if (along < 5 || along > A.range || far > Math.min(A.most, along * A.wide) || best && far > best.far) continue; const hit = this.world.raycast(this.pos, dir(neck.clone().sub(this.pos)), neck.distanceTo(this.pos) - 1.5, HOOKABLE); if (!hit || hit.giant === g) best = { neck, off, far }; }
    if (best) { const to = best.neck.clone().sub(this.pos), r = rightOf(dir(flat(to))); return lead(to.addScaledVector(r, (best.off.dot(r) > 0 ? -1 : 1) * A.beside).setY(to.y + A.over)); }
    const hit = this.world.raycast(eye, look, A.range, HOOKABLE), to = hit && hit.point.clone().sub(this.pos); return to && to.length() > BURST.aim && dir(to.clone()).dot(look) > 0.7 ? dir(to) : look.clone(); // at anything else she leaves right at the crosshair. Aiming over it for the fall looked like missing it
  }
  // What's left of the surge, which is less if something stopped you.
  get ownSpeed() { const s = this.surge; return s ? this.vel.clone().addScaledVector(this.burst.d, -s).length() : this.speed; } // without the kick's extra shove, for the score
  get surge() { const b = this.burst; return b ? Math.min(b.surge, Math.max(0, this.vel.dot(b.d))) : 0; }
  tickBurst() {
    const b = this.burst; if (this.dash && (this.dash.t += this.dt) >= BURST.show) this.dash = null;
    if (!b) return; b.t += this.dt; const had = this.surge, left = Math.min(had, BURST.surge * Math.max(0, 1 - b.t / BURST.time) ** 2);
    this.vel.addScaledVector(b.d, left - had); b.surge = left; if (this.dash && this.vel.dot(b.d) < 2) this.dash.t = Math.max(this.dash.t, BURST.hold); // stopped by a wall
    if (b.t >= BURST.time - 1e-6) this.burst = null;
  }
  endBurst() { if (this.burst) this.vel.addScaledVector(this.burst.d, -this.surge); this.burst = this.dash = null; }

  push(d, a) { this.accel.addScaledVector(d, a); }
  setXZ(v) { this.vel.x = v.x; this.vel.z = v.z; }

  // Runes come back by themselves, slowly, but not while she holds a slash. A cut gives one and a kill two. `endless`: they never run out for now (src/rush.js).
  earnRunes(n = BURST.cut) { this.tank = Math.min(BURST.tank, this.tank + n * BURST.cost); }
  fillTank() {
    if (this.endless) this.tank = BURST.tank; else if (!(this.primed && this.heldSlash)) this.tank = Math.min(BURST.tank, this.tank + BURST.back * this.dt);
  }

  // --- slash: hold to ready, release to cut ---------------------------------------------------
  checkSlash() {
    const { input } = this, dt = this.dt * this.own; if (this.slowed > 0 && (this.slowed -= this.dt) < 1e-6) { this.slowed = 0; if (this.owed) this.saved = true; this.owed = false; } // Mike: "You should also get your focus charge even if you run out of slow-mo on the dash part"
    if (!input.slash && this.time > this.freedAt + STRUGGLE.after) this.waitSlash = false; const can = (this.wall !== WALL.stop || this.slammed && this.focusing('jump')) && !this.stun && !this.waitSlash && !this.chop; // taps left over from breaking out of a giant's hand don't cut
    this.heldSlash = input.slash; this.slashFor = input.slash && !this.waitSlash ? (this.slashFor || 0) + dt : 0; if (!this.primed) { this.wound = 0; this.charged = this.lent = false; } // every cut earns its charge again
    this.supercharge(dt);
    if (this.slash >= 0) {
      this.slash += Math.min(dt, this.dt * this.pace); if (this.slash > SLASH.releaseTime) { this.slash = -1; this.cutHands = [false, false]; this.heavy = false; this.emit('slashed'); } else { if (this.slash <= HANDS.late + 1e-6) for (const i of [0, 1]) if (this.free(i)) this.cutHands[i] = true; return; }
    }
    // Every cut has a wind-up, and one that's nearly charged gets there. Let go early, or press and let go between two ticks, and it still finishes, then swings.
    if (can && (input.slash || input.slashTap && !this.primed && !this.attacking || this.primed && (this.wound < SLASH.windup - 1e-6 || this.wound >= SLASH.charge - SLASH.nearly - 1e-6 && !this.charged))) {
      const fresh = !this.primed; if (fresh && !this.endless && !this.blaze) { this.solo = this.hooks[0].state === 'idle'; if (!this.hotBlue) { this.super = this.given = false; this.superAt = this.perfect = 0; } } // pressed before the last swing was over, what that one had is gone. Mike: "if I do a supercharged slice and then right afterwards I start charging again, my weapons stay blue and no charge happens"
      if (fresh) { this.primed = true; this.wound = Math.min(SLASH.releaseTime, Math.max(0, this.slashFor - dt)); /* pressed while the last cut was still going, it has been charging since */ this.emit('ready'); this.pressed = this.wound; this.tried = false; if (this.slowed) { if (this.after.kill) this.after.by ||= 'followup'; this.charged = true; this.wound = SLASH.charge; this.emit('charged'); } } // in Focus every slash is charged from the start
      // Pressing one brings a saved Focus back at once, and holding one through a dash or a jump does as soon as that push is over. Let go before the wind-up is done, it was only a tap: time goes on and the Focus stays saved.
      // Mike: "after I do my focus dash, there's a period of time where I can't do the charge slow-mo. It should be able to happen immediately".
      if (this.saved && !this.slowed && input.slash && !(this.lent && this.burst)) { this.spendFocus(); this.tried = this.wound < SLASH.windup - 1e-6; }
      if (this.tried && this.wound >= SLASH.windup - 1e-6) this.tried = false; else if (this.tried && !input.slash) { this.tried = false; this.slowed = 0; this.saved = true; this.emit('focuskept'); }
      this.wound += dt; this.pressed += dt; this.waited = input.slash ? 0 : Math.min(this.wound, this.waited + dt); // a tap, and one let go a bit early, is judged from when you let go
      if (!this.charged && this.wound >= SLASH.charge - 1e-6) { this.charged = true; this.emit('charged'); }
      this.slashTarget = this.nearestGiant(); this.pickSide(fresh);
    } else if (this.primed) {
      if (can) this.releaseSlash();
      this.primed = false;
    }
  }
  // Supercharged: the same slash held on past a full charge, with no hook out from start to finish. `superAt` runs from 0 to 1 on the way there.
  // From the second kill in a row on, the charge a kill leaves her with is this one (`hotBlue`), unless there's a hook out.
  supercharge(dt) {
    this.perfect = this.primed && !this.endless ? Math.max(0, this.perfect - dt / PERFECT.window) : 0; if (this.perfect < 1e-6) this.perfect = 0;
    const was = this.super; this.blueUp(dt); // red as it gets there, and red again at the usual moment after the press when it got there sooner or was given to her. Mike: "just giving another red flash at the time it would usually be"
    if (was && this.super && !this.endless && this.primed && this.heldSlash && this.pressed >= SLASH.super - 1e-6 && this.pressed - dt < SLASH.super - 1e-6) { this.perfect = 1; this.emit('supercharged', { again: true }); }
  }
  blueUp(dt) {
    if (this.endless || this.blaze) { this.super = true; this.superAt = 1; this.solo = false; if (this.primed) this.charged = true; return; } // Berserk, and a blue streak: every slash is all the way there from the start, hook or no hook
    if (['attached', 'flying'].includes(this.hooks[0].state)) this.solo = this.hotBlue = false; else if (!this.primed && !this.attacking) this.solo = true;
    if (this.hotBlue && (this.primed ? this.charged : this.slowed)) { if (this.primed) this.hotBlue = false; this.superAt = 1; if (!this.super) { this.super = this.given = true; this.emit('supercharged'); } return; }
    if (!this.solo || !this.primed && !this.attacking) { this.super = false; this.superAt = 0; return; }
    if (this.super || !this.primed) return; this.superAt = this.charged && this.heldSlash ? clamp01((this.wound - SLASH.charge) / (this.slowed ? SLASH.charge : SLASH.super - SLASH.charge) + 1e-6) : 0;
    if (this.superAt >= 1) { this.super = true; this.given = false; this.perfect = 1; this.emit('supercharged'); } // let go right now and it's perfect
  }
  // A kill: your axes are charged for the next one, you can burst straight away, and a hook in what you killed comes loose, until you press again.
  // A big flip off a wall or a hard landing leaves her charged for as long as a kill does. One she already has from a double kill stays the stronger kind.
  heat() { if (this.primed) { if (!this.charged) { this.charged = true; this.wound = Math.max(this.wound, SLASH.charge); this.emit('charged'); } this.lent = true; } this.saved = true; this.after.by = 'jump'; this.after.from = null; this.emit('slamlate', { used: true }); this.focus = null; }
  // `again`: it leaves her a second Focus, for a charge attack. A game decides that by FOCUS.again.
  killed(t, n = 1, speed = this.speed, again = false) { if (again) this.saved = true; this.hotBlue = n >= CHAIN.blue; this.burstAt = -9; this.after.kill = true; this.after.by = null; this.startFocus('followup', speed); if (this.hooks[0].giant === t) { this.releaseHook(0); this.spent = true; } }
  // Focus, one state for both moves: blue, slow motion and one strong move, for a time that grows with how fast she was going (FOCUS). `left` of `of` seconds, in the game's own time.
  startFocus(how, speed) { const time = FOCUS.span(speed, how), of = FOCUS.lasts(time); this.focus = { how, speed, t: 0, left: of, of, until: this.time + of + FOCUS.grace }; this.slowed = of; this.recalled = false; this.owed = how === 'jump'; this.emit('focus', { how, time, speed, ground: this.grounded }); }
  focusing(how) { return this.focus?.how === how && this.focus.left > 0; }
  tickFocus() {
    this.through = Math.max(0, this.through - this.dt); const f = this.focus, a = this.after; if (this.grounded || this.wallRun || this.wallSlide || this.slammed || this.perched) { a.kill = false; a.by = null; } else if (this.hooked) a.by = null; if (!a.by) a.from = null; else if (!a.from) { a.from = this.pos.clone(); a.way = dir(this.vel); } // the move that's carrying her, for the score. A hook takes over from any of them
    if (!f) return; if (f.how === 'jump' && !this.slammed && !this.landing) { this.focus = null; return; }
    if (f.left > 0 && f.t > 0 && (f.left = f.left - this.dt < 1e-6 ? 0 : f.left - this.dt) === 0 && f.how === 'jump') { this.emit('slamlate', { used: false }); this.focus = null; return; }
    f.t += this.dt; if (this.time > f.until + 1e-6 || f.how === 'followup' && (this.grabbed || this.dead)) this.focus = null;
  }
  // How much further a charged cut reaches, from the moment it's charged until the swing is over.
  // A full charge goes for the neck and leaves the eyes alone, unless the neck can't be hit from where she is. Mike: "unless you wouldn't hit the neck, you would only hit the eyes". Not in the lesson about the eyes.
  // The swing she'd let go now, or the one going on, kills whatever it touches, anywhere on the body: the red moment of a Supercharge, and everything in Berserk. Mike: "should just kill anything in one hit", "this goes for the whole body".
  get slays() { return this.attacking ? this.cutRed : this.primed && (this.endless || this.perfect > 0 && !!this.perfectFor.rage); }
  get takesNecks() { return this.deadly && !this.favor?.includes('eyes'); }
  // How close the way she's flying takes her to a giant's part in the next `seconds`, if nothing changes.
  nears(giant, part, seconds) {
    const to = giant.point(part, this.pos).sub(this.pos), drop = this.hooked || this.grounded ? 0 : GRAVITY / 2, was = V(), at = V(); let least = to.length();
    for (let t = SLASH.look; t <= seconds + 1e-6; t += SLASH.look) { at.copy(this.vel).multiplyScalar(t); at.y -= drop * t * t; least = Math.min(least, closestOnSegment(to, was, at).distanceTo(to)); was.copy(at); }
    return least;
  }
  neckAhead(giant, near = 1) { return !giant.covers(this.pos) && this.nears(giant, 'neckSpot', SLASH.ahead) <= REACH.neckSpot * this.reach * near; }
  get reach() { return this.primed && this.charged || this.heavy && this.attacking ? (this.blue ? SLASH.biggest : SLASH.bigger) : 1; }
  // Whether the slash she's holding or swinging is Supercharged. A swing stays what it was when she let go, though its kill may charge her for the next.
  get blue() { return this.attacking ? this.cutBlue : this.super; }
  // Which side the blades wind up on: 1 is your right, -1 your left. It's the side the target will be on
  // as you pass it, and it only changes when the target is clearly across, so it doesn't flicker.
  pickSide(fresh = false) {
    const hand = this.reachingHand(), t = hand ? { point: hand } : this.wood || this.slashTarget, one = this.freeHands === 1; if (fresh && (one || !t)) this.slashSide = one ? -1 : 1; if (!t) return; // nothing near: right to left. With the hook out only the left axe is free, and that one swings left to right
    const to = flat(t.point.clone().sub(this.pos)), v = dir(flat(this.vel)), dist = to.length();
    if (!hand && this.speedXZ > 5 && to.dot(v) > 0) to.addScaledVector(v, -to.dot(v)); // where it is at the closest point
    const across = to.dot(rightOf(dir(flat(this.input.look)))); // left or right as you see it
    if (Math.abs(across) > (hand ? 0.25 : Math.max(0.6, dist * 0.06))) this.slashSide = Math.sign(across);
  }
  // A hand on its way to you, close enough that cutting it is the thing to do.
  reachingHand() { return this.handComing()?.point || null; }
  handComing() {
    let best = null, near = 11;
    for (const giant of this.world.giants) { const side = giant.reaching; if (!side) continue; const point = giant.hand(side), d = point.distanceTo(this.pos); if (d < near) { near = d; best = { giant, side, part: 'hand' + side, point }; } }
    return best;
  }
  // A tree close by, when no giant is near enough to be what you're after.
  get wood() { const t = this.slashTarget; return this.world.trees && !(t && t.dist < Math.max(SLASH.near, this.speed * 0.45)) ? this.world.trees.near(this, 3.2) : null; }
  releaseSlash() {
    this.heavy = this.charged; this.cutBlue = this.super; this.perfectCut = this.perfect > 0; this.cutAuto = this.endless || this.blaze; this.cutHeld = this.super && !this.cutAuto && !this.given; /* she held it all the way herself */ this.cutRed = this.endless || this.perfectCut && this.perfectFor.rage; this.cutHands = [this.free(0), this.free(1)];
    this.slashTarget = this.nearestGiant(); this.pickSide(!this.primed); // fixed from here until the cut is over
    this.slashGap = this.time - this.releasedAt; this.releasedAt = this.time;
    if (this.saved && this.charged) this.spendFocus(); this.lent = false; this.slash = 0; this.pace = 99; this.slashSpeed = this.lastVel.length(); this.slashVel = this.lastVel.clone();
    this.emit('slash');
  }
  // --- the slice: the one direction that the wind-up, the swing and what you see of the hit all share ---
  // side: 1 winds up on your right, -1 on your left.
  // tilt: which way the blades travel. 0 is sideways, π/2 straight up, -π/2 straight down, and between them it slants.
  // pitch: how far up or down the swing points, so that it goes through the target. yaw: where the body turns to.
  // cross: 1 for the cross slice of a knee slide, where each arm cuts across to the other side. A target beside you gets a side slice.
  // It follows you and the target while you hold, and stays as it is from the moment you let go.
  sliceNow() {
    const hand = this.reachingHand(), t = this.slashTarget, soon = Math.max(SLASH.near, this.speed * 0.45), spot = hand || (t && t.dist < soon ? t.point : this.wood ? this.wood.point : null);
    const at = this.pointAt(spot), climb = this.grounded ? 0 : ratio(this.speed, ...SLASH.tiltSpeed);
    // How steeply you fly decides the tilt. The slower you go, the more the target's height does.
    const steep = lerp(spot ? at.rise : 0, Math.atan2(this.vel.y, this.speedXZ), climb), tilt = Math.sign(steep) * Math.PI / 2 * ratio(Math.abs(steep), ...SLASH.tilt.map(THREE.MathUtils.degToRad));
    if (this.sliding) { // decided by where it will be as you pass it, so the wind-up settles early. An upward slant would start in the snow
      const aim = hand || (t && t.point), off = aim ? Math.abs(aim.clone().sub(this.pos).dot(rightOf(this.landDir))) : 0; this.crossing = off < SLASH.slideSide + (this.crossing ? 0.2 : 0);
      return { side: this.slashSide, tilt: this.crossing ? 0 : clamp(tilt * 0.3 - 0.15, -0.47, 0), pitch: at.pitch, yaw: at.yaw, cross: +this.crossing };
    }
    return { side: this.slashSide, tilt: this.grounded ? tilt * 0.4 : tilt, pitch: at.pitch, yaw: at.yaw, cross: 0 };
  }
  // Running on a wall the legs go on running, and only the chest and arms go for it: down past her feet at what's under her, up over her head at what's above, whichever way she runs. Mike: "some kind of animation for wall running and slicing something below you ... Same thing for above you, for legs."
  sliceOnWall() {
    const hand = this.reachingHand(), t = this.slashTarget, spot = hand || (t && t.dist < Math.max(SLASH.near, this.speed * 0.6) ? t.point : null), at = this.pointAt(spot), far = Math.sign(at.rise) * ratio(Math.abs(at.rise), 0.12, 0.7);
    return { side: this.slashSide, tilt: far * 1.35, pitch: at.pitch, yaw: this.slice.yaw, cross: 0, over: far };
  }
  // Turned toward a spot, or left as you are with none. Always out ahead of the camera, never back toward it.
  pointAt(spot) {
    const look = this.input.look, deg = THREE.MathUtils.degToRad, l = dir(flat(look)), yawOf = (d) => Math.atan2(-d.x, -d.z);
    if (!spot) { const f = dir(flat(V(0, 0, -1).applyQuaternion(this.base))), d = f.lengthSq() ? f : l; return { yaw: yawOf(rotateTowards(l.clone(), d, deg(SLASH.free))), pitch: Math.asin(clamp(look.y, -1, 1)) * 0.5, rise: 0 }; }
    const to = spot.clone().sub(this.pos), out = Math.hypot(to.x, to.z), f = dir(flat(to).addScaledVector(l, Math.max(0, 1.5 - out))), away = f.lengthSq() ? angle(l, f) : 0; // right above or below you there's no way to turn
    const most = SLASH.yaw, turn = away <= most ? away : most * (180 - away) / (180 - most), rise = to.length() < 0.3 ? 0 : Math.atan2(to.y, Math.max(out, 0.8)); // something behind you doesn't swing you round and back
    return { yaw: yawOf(turn < 0.1 ? l : rotateTowards(l.clone(), f, deg(turn))), pitch: clamp(rise, -deg(SLASH.pitch), deg(SLASH.pitch)), rise };
  }
  easeSlice(want, k) { const s = this.slice; s.side = want.side; for (const n of ['tilt', 'pitch']) s[n] += (want[n] - s[n]) * k; s.over = (s.over || 0) + ((want.over || 0) - (s.over || 0)) * k; s.cross += ((want.cross || 0) - s.cross) * (k < 1 ? k * 0.5 : 1); s.yaw += Math.atan2(Math.sin(want.yaw - s.yaw), Math.cos(want.yaw - s.yaw)) * k; }
  // Bends a swing that's already going toward what it really hit.
  aimSlice(point) { if (this.attacking && point) this.sliceGoal = { ...this.slice, ...this.pointAt(point) }; }
  // On your knees only the upper body can swing far round, so the legs keep sliding the way you go.
  slideYaw(yaw) { const f = V(0, 0, -1).applyQuaternion(this.base), at = Math.atan2(-f.x, -f.z), off = Math.atan2(Math.sin(yaw - at), Math.cos(yaw - at)), most = THREE.MathUtils.degToRad(SLASH.slideTurn); return at + clamp(off, -most, most); }
  // Turns the body for a cut. That's only how you're seen: how you move goes on from `base`, so aiming a cut never steers you.
  faceCut() {
    this.slice.was = { tilt: this.slice.tilt, pitch: this.slice.pitch, cross: this.slice.cross, over: this.slice.over || 0 }; // the figure glides between steps
    this.base = this.rot.clone(); const on = (this.primed || this.attacking) && !this.wallRun && !this.flip && !this.evade; if (!this.primed && !this.attacking) this.sliceGoal = null; if (!on && !this.turned && !(this.wallRun && (this.primed || this.attacking))) { this.sliced = false; return; }
    if ((this.primed || this.attacking) && this.wallRun && !this.evade) { const want = !this.attacking || !this.sliced ? this.sliceOnWall() : null; if (!this.sliced) this.slice.yaw = Math.atan2(-this.forward.x, -this.forward.z); if (want) this.easeSlice(want, this.sliced ? 0.5 : 1); this.sliced = true; this.turned = null; return; }
    if (on) {
      const held = this.primed && !this.attacking, want = held || !this.sliced ? this.sliceNow() : this.sliceGoal; // a tap has had no wind-up, so it takes its direction at once
      if (want) this.easeSlice(want, this.sliced ? SLASH.follow : 1); if (!this.sliced) Object.assign(this.slice.was, { tilt: this.slice.tilt, pitch: this.slice.pitch, cross: this.slice.cross }); this.sliced = true; // a new one starts there instead of gliding over from the last
    } else this.sliced = false;
    this.rot.copy(this.prevRot).slerp(on ? new THREE.Quaternion().setFromAxisAngle(UP, this.sliding ? this.slideYaw(this.slice.yaw) : this.slice.yaw) : this.base, this.attacking ? SLASH.swingIn : SLASH.turnIn);
    if (!on && this.rot.angleTo(this.base) < 0.04) { this.rot.copy(this.base); this.turned = null; } else this.turned = this.rot.clone();
  }
  // What you're obviously going for: near, and close to where you look. It's the neck, unless something else is much closer. In front of its face, it's whichever of the eyes and the neck you look and fly closest to, and with a full charge it's the neck unless only the eyes can be hit.
  nearestGiant() {
    let best = null, kept = null; const held = this.primed ? this.slashTarget : null; // while you hold, it stays on one spot unless another is clearly nearer
    for (const giant of this.world.giants) {
      if (giant.dead || giant.aloft && giant.buried) continue;
      const mine = held && held.giant === giant ? held.part : null, front = giant.downAs === 'back' || giant.in(this.pos).z < giant.local.eyes.z || mine === 'eyes' && giant.point('eyes').distanceTo(this.pos) < 5; // still the eyes as you brush past them
      const off = (from, d, at) => { const to = at.clone().sub(from); return to.addScaledVector(d, -to.dot(d)).length(); }, look = this.input ? this.input.look : this.forward, path = dir(this.vel);
      const beside = (part) => { const at = giant.point(part, this.pos); return off(this.input ? this.input.eye : this.pos, look, at) + (this.speed > 5 && path.dot(giant.forward) < 0 ? 0.5 * off(this.pos, path, at) : 0); }; // where you look, and half as much where you're flying
      const face = front && giant.eyeOpen && (giant.perched || (this.takesNecks ? !this.neckAhead(giant, mine === 'neckSpot' ? 1.1 : 1) && /* it stays on the neck through a near thing */ this.nears(giant, 'eyes', SLASH.releaseTime) <= REACH.eyes * this.reach : (look.dot(giant.forward) < 0 || giant.downAs === 'back') && (this.favor?.includes('eyes') || beside('eyes') < beside('neckSpot') * (mine === 'eyes' ? 1.4 : mine === 'neckSpot' ? 0.7 : 1) * (this.freeHands === 1 ? 1.5 : 1)))); // while you hold, it only changes when that's clear
      for (const part of giant.climbing ? [giant.eyeOpen && front && beside('eyes') < beside('neckSpot') ? 'eyes' : 'neckSpot', ...['L', 'R'].flatMap((s) => [...(giant.injured[s] <= 0 ? ['wrist' + s] : []), ...(giant.footless[s] ? [] : ['calf' + s])])] : front ? [face ? 'eyes' : 'neckSpot'] : giant.perched || giant.down || giant.injured.knee > 0 ? ['neckSpot'] : ['neckSpot', 'calfL', 'calfR']) {
        const p = giant.point(part, this.pos), d = p.distanceTo(this.pos);
        if (d >= SLASH.range) continue; const off = 1 - dir(p.clone().sub(this.pos)).dot(this.input ? this.input.look : this.forward), c = { giant, part, dist: d, rank: d * (1 + off) * (part !== 'neckSpot' ? 1 : 0.7) * (this.favor && this.favor.includes(part) ? 0.2 : 1) * (part !== 'neckSpot' && d < 7 && this.freeHands === 1 ? 0.35 : 1), point: p, side: this.side.dot(p.clone().sub(this.pos)) < 0 ? -1 : 1 };
        if (!best || c.rank < best.rank) best = c; if (held && held.giant === giant && held.part === part) kept = c;
      }
    }
    return kept && kept.rank < best.rank * 2 + 3 ? kept : best;
  }

  // --- hooks ----------------------------------------------------------------------------------
  // A small help with aiming: close to a neck you can see, the hook goes for the neck, and just off a giant's body it goes for the body.
  snapAim(range) {
    const { eye, look } = this.input, deg = THREE.MathUtils.degToRad, straight = this.world.raycast(eye, look, range, HOOKABLE); let best = null;
    const reach = (giant, spot, most, degrees, neck) => { // the hook must really be able to land there
      const to = spot.clone().sub(eye), d = to.length(), along = to.dot(look); if (along < 3 || d > range || straight && !straight.giant && straight.dist < d * 0.6) return null; // aiming at something much closer means that
      const off = to.clone().addScaledVector(look, -along).length(); if (off > Math.min(most, Math.tan(deg(degrees)) * along) * (this.snappedTo === giant && this.snappedNeck === !!neck ? SNAP.keep : 1)) return null; // what it already holds keeps it a little longer
      const hit = this.world.raycast(eye, dir(to), range, HOOKABLE); return hit && hit.giant === giant ? { hit, off } : null;
    };
    const wall = !!straight && !straight.giant, most = wall ? SNAP.wallMost : SNAP.bodyMost, wide = wall ? SNAP.wall : SNAP.body; // a building in reach under the crosshair is probably what you want
    for (const giant of this.world.giants) {
      if (giant.dead || giant.pos.distanceTo(eye) > range + 14) continue;
      if (giant.perched && giant.eyeOpen) { const third = reach(giant, giant.point('eyes'), SNAP.neckMost, SNAP.neck, true); if (third && (!best || !best.neck || third.off < best.off)) { best = { ...third, neck: true }; continue; } } // the laser giant's open third eye
      const neck = (giant.aloft || giant.in(eye).z > giant.local.neckSpot.z - 0.55) && reach(giant, giant.point('neckSpot'), SNAP.neckMost, SNAP.neck, true); // never through the throat from the front
      if (neck && (!best || !best.neck || neck.off < best.off)) { best = { ...neck, neck: true }; continue; }
      if (straight && straight.giant || best && best.neck) continue; // already on a giant
      for (const c of giant.capsules()) { // the spot on this bone nearest the line you're aiming along, just inside its surface
        const s = nearestToRay(eye, look, c.a, c.b), out = s.on.clone().sub(s.line), gap = out.length() - c.r; if (gap > most * SNAP.keep) continue;
        const body = reach(giant, s.on.clone().addScaledVector(dir(out), -c.r * 0.9), most + c.r * 0.1, wide + (wall ? 0.25 : 0.5)); if (body && (!best || body.off < best.off)) best = body;
      }
    }
    return best;
  }
  // Looks well past the hooks' reach, so you can be told when something is too far.
  aimHooks() {
    const { input } = this;
    const range = this.hookRange(input.look);
    const snap = input.snap ? this.snapAim(range) : null, snapped = snap && snap.hit; this.snappedTo = snapped && snapped.giant; this.snappedNeck = !!(snap && snap.neck);
    for (const aim of this.aim) {
      const hit = snapped || this.world.raycast(input.eye, input.look, 500, HOOKABLE);
      aim.ok = !!hit; aim.snapped = !!snapped;
      if (hit) { aim.point = hit.point; aim.giant = hit.giant || null; aim.bone = hit.bone; aim.normal = hit.normal; aim.kind = hit.kind; aim.convex = hit.convex; }
      aim.inRange = false;
      if (hit) {
        aim.inRange = hit.point.distanceTo(this.pos) <= range && hit.dist <= range; // only distance matters, whichever way she's facing
      }
      aim.dist = hit ? hit.point.distanceTo(this.pos) : 0;
    }
  }

  controlHooks() {
    const { input } = this; { const h = this.hooks[0]; if (h.caught) { if (h.state === 'attached') { const near = h.target.distanceTo(this.pos) < h.short; input.hooks[0] = true; input.reel = !near; input.stop = near; if (near) this.vel.multiplyScalar(0.8); } else h.caught = null; } } // a warrior has your rope: you can't let go, and he does the pulling, till you dangle just off his hand
    this.hooks.forEach((h, i) => {
      if (this.attacking && this.cutHands[HANDS.hook] && this.slash < HANDS.busy && input.hooks[i] && h.state === 'idle') return; // still swinging
      if (this.locked && !this.sliding && !['rise', 'fall', 'hard'].includes(this.landing?.kind)) return; // a hook pulls you up off the ground
      if (!input.hooks[i]) this.spent = false; else if (this.spent) return;
      const aim = this.aim[i]; if (!input.hooks[i] || !this.heldHooks[i]) this.slipped[i] = null;
      if (this.slipped[i] && !(aim.ok && aim.dist > 6 && dir(aim.point.clone().sub(this.pos)).dot(this.slipped[i]) > 0.3)) return; // a hook at her feet let go for her, so it only fires again ahead of her
      if (input.hooks[i] && h.state === 'idle' && aim.ok && aim.inRange) {
        Object.assign(h, { state: 'flying', target: aim.point.clone(), length: 0, giant: aim.giant, bone: aim.bone, normal: aim.normal, kind: aim.kind, convex: aim.convex });
        h.drift.set(0, 0, 0); h.local = aim.giant ? aim.giant.toLocal(aim.bone, aim.point) : null; h.localOut = aim.giant ? aim.giant.toLocal(aim.bone, aim.point.clone().add(aim.normal)) : null;
        if (this.attacking) this.cutHands[HANDS.hook] = false; this.emit('fire', { side: i });
      } else if (!input.hooks[i] && h.state === 'attached') this.releaseHook(i);
      else if (input.hooks[i] && !this.heldHooks[i] && h.state === 'idle') this.emit('nohook', { side: i });
    });
    this.heldHooks = [...input.hooks];
  }
  releaseHook(i) {
    const h = this.hooks[i];
    if (h.state !== 'attached' && h.state !== 'flying') return;
    h.state = 'returning'; h.giant = null; h.caught = null; this.emit('release', { side: i });
  }
  dropHooks() { this.releaseHook(0); }

  moveHooks() {
    const step = HOOK.speed * this.dt;
    this.hooks.forEach((h, i) => {
      if (h.state === 'idle') return;
      if (h.giant) {
        if (h.giant.gone) { this.releaseHook(i); return; }
        const at = h.giant.toWorld(h.bone, h.local); h.drift.copy(at).sub(h.target).divideScalar(this.dt); h.target.copy(at);
        h.normal = dir(h.giant.toWorld(h.bone, h.localOut).sub(at)); if (h.state === 'attached') h.turn.copy(h.giant.turnOf(h.bone)).multiply(h.localTurn);
      }
      const dist = h.target.distanceTo(this.pos);
      if (h.state === 'flying') {
        h.length += step - this.vel.dot(dir(h.target.clone().sub(this.pos))) * this.dt; // the tip flies at its own speed, however fast you follow it
        if (h.length >= dist) { h.state = 'attached'; this.reeled = 0; h.length = h.max = dist; h.current = dist; h.turn.copy(biteTurn(h.normal, h.target.clone().sub(this.pos))); if (h.giant) h.localTurn = h.giant.turnOf(h.bone).invert().multiply(h.turn); this.slipped[i] = null; if (!this.wallRun) this.wallUsed = null; this.emit('attach', { side: i, point: h.target.clone(), normal: h.normal, giant: h.giant, kind: h.kind }); }
      } else if (h.state === 'returning') { h.length = Math.min(h.length, dist) - step; if (h.length <= 0) h.state = 'idle'; } else {
        h.length = dist; if (this.height < 1.3 && !h.giant && !h.moving && h.normal.y > FLAT_HOOK.up && dist < FLAT_HOOK.near) { this.slipped[i] = dir(this.vel.lengthSq() > 1 ? this.vel : this.forward); this.releaseHook(i); } // standing right over a hook in the ground, it would only tie you there
      }
    });
  }

  // How the thing she's hooked to pulls: a giant harder than the town.
  get pull() { const kind = FEEL.all || this.hooks[0].giant ? 'giant' : 'world', { pull, sink, keep } = PULL[kind], k = FEEL[kind]; return { pull: pull * k, sink: sink / k, keep: keep.map((v) => v ** k), swing: kind === 'world' ? FEEL.swing : 0 }; }
  // While reeling, speed across the line you are being pulled along bleeds off.
  reelProjection() {
    if (this.burst || this.slack || this.rest || this.wallRun && !onRope(this) || this.lip || !this.hooked || !this.input.reel || !this.vel.lengthSq()) return;
    const steer = this.steerDirection();
    if (this.whip) { const v = this.vel.length(), d = this.vel.clone().divideScalar(v), to = steer.clone().addScaledVector(this.whip, 1.2); to.addScaledVector(d, -to.dot(d)); if (to.lengthSq() > 1e-4) this.vel.copy(rotateTowards(d, dir(to), RUNWALL.whip * this.dt)).multiplyScalar(v); return; }
    const away = Math.max(90, angle(flat(this.vel), flat(steer))) / 90 - 1;
    const along = project(this.vel, steer);
    let across = this.vel.clone().sub(along);
    const { keep } = this.pull, xz = keep[0] + (1 - keep[0]) * away, y = keep[1];
    across.x *= xz; across.z *= xz; across.y *= y;
    if (across.lengthSq() > 1e-9 && along.lengthSq() > 1e-9) across = rotateTowards(across, along, 0.0019634955);
    const swing = this.pull.swing * this.swingShare(steer), speed = this.vel.length(), was = this.vel.clone();
    this.vel.copy(across.add(along));
    if (!swing) return;
    // Round a corner the rope turns her instead of slowing her: all her speed, bent toward the hook, more the nearer it is.
    // Coming up to the hook the rope hangs loose. It goes taut as she passes, and gives a little first (`spring`), so she swings wide. It never bounces.
    const taut = clamp01((angle(was, steer) - SWING.taut[0]) / (SWING.taut[1] - SWING.taut[0])), give = lerp(1, taut * taut * (3 - 2 * taut), FEEL.spring * (1 - this.winding)), tighten = Math.max(FEEL.tighten, SWING.tighten * this.winding);
    const sin = Math.sqrt(Math.max(0, 1 - (was.dot(steer) / speed) ** 2)), near = Math.max(SWING.least, this.hooks[0].target.distanceTo(this.pos));
    this.vel.lerp(rotateTowards(was, steer.multiplyScalar(speed), (speed / near + tighten) * sin * give * this.dt), swing);
  }
  // Flying toward the hook or past it is all swing. Flying away the rope stretches and springs back as ever.
  swingShare(steer) { return clamp01((SWING.away - angle(this.vel, steer)) / (SWING.away - 90)); }
  // The pull goes by your speed before this step, as in the reference.
  notePull() { this.pullSpeed = this.speed; this.pullAngle = angle(this.vel, this.hookDirection()); }

  hookForces() {
    const { input } = this;
    this.reeled = input.reel ? this.reeled + this.dt : 0;
    this.gasTime = clamp(this.gasTime + (input.reel ? this.dt : -2 * this.dt), 0, EASE.time);
    if (this.slack || this.whip) { this.gasTime = 0; if (!this.burst && !this.perched) this.accel.y -= GRAVITY; return; }
    if (this.perched || this.burst) return;
    if (input.reel) {
      const pull = reelAcceleration(this.pullSpeed, this.pullAngle) * this.reelShare() * (input.y < 0 ? 1 - Math.min(0.9, AIR.brake * FEEL.control) : 1);
      this.haul(this.steerDirection(), pull * this.pull.pull);
      this.airKeys(1);
    } else this.airKeys(AIR.free);
    this.accel.y -= !input.reel ? SPEED.reelGravBrake : this.pull.sink;
  }

  // How far the rope has wound in, 0 to 1. Until then it's loose enough to sweep her round a corner, and after that it brings her to the hook.
  get winding() { return ratio(this.reeled, ...SWING.winds); }
  // The reel hauls her in. In the town the part of it that would bend her path sideways is softer, so she sweeps past a corner instead of into it. Along the way she's going, and up, it pulls in full.
  haul(steer, pull) {
    const v = flat(this.vel), l = v.length(), soft = this.pull.swing ? (1 - FEEL.across) * clamp01(l / 8) * this.swingShare(steer) * (1 - this.winding) : 0; if (!soft) return this.push(steer, pull);
    if (steer.y > RUNWALL.above && flat(steer).dot(v) > 0.7 * l * flat(steer).length()) { const at = this.world.raycast(this.pos, v.clone().divideScalar(l), l * 0.6 + 2, OBSTACLE); if (at && Math.abs(at.normal.y) < 0.3) steer = dir(steer.clone().setY(steer.y * (1 + 0.8 * (1 - this.winding)))); } // a hook up the wall she's flying at bends her path up it early
    const side = flat(steer).addScaledVector(v, -flat(steer).dot(v) / (l * l)); this.push(steer.addScaledVector(side, -soft), pull); // what's left of the pull once her own line is taken out of it
  }
  // A reel softer than the reference also builds up over its first moments instead of kicking.
  reelShare() { const soft = clamp01((1 - FEEL.reel) * 4); return FEEL.reel * lerp(lerp(1, EASE.from, soft), 1, this.gasTime / EASE.time); }
  // The movement keys push where you're looking, less the closer you are to top speed that way.
  airKeys(share) {
    const { input } = this; if (!FEEL.control || (!input.x && !input.y)) return;
    const look = dir(flat(input.look)), want = dir(look.clone().multiplyScalar(input.y).addScaledVector(rightOf(look), input.x));
    this.push(want, AIR.push * share * FEEL.control * clamp01(1.25 - this.vel.dot(want) / (0.8 * LIMIT.reel)));
  }

  // Caught in a crack in the rock with nothing to stand on: a small hop the way you're steering, so nothing ever holds you there.
  // If you're steering into the rock, the next hop is higher and back toward the town.
  hopOut() { const l = dir(flat(this.input.look)), way = dir(l.clone().multiplyScalar(this.input.y).addScaledVector(rightOf(l), this.input.x)); const again = this.time - this.hopped < 1.5; if (again) way.copy(dir(flat(this.pos)).negate()); this.vel.copy(way.multiplyScalar(6)).setY(again ? 10 : 7); this.hopped = this.time; this.wedged = 0; }

  // In the air without a hook. The keys bend your path and push you, and never slow you down unless you pull back.
  // It only pushes up to `AIR.top`, so the hooks are what's fast. Just off a hook it still helps at speed.
  airPush() {
    if (this.burst) return;
    const l = dir(flat(this.input.look)), want = dir(l.clone().multiplyScalar(this.input.y).addScaledVector(rightOf(l), this.input.x)), v = flat(this.vel), top = this.time - this.hookedAt < AIR.after ? 0.8 * LIMIT.reel : AIR.top;
    if (v.lengthSq() > 1 && v.dot(want) > -0.2 * v.length()) this.setXZ(rotateTowards(v, want, THREE.MathUtils.degToRad(AIR.bend) * this.dt));
    this.push(want, (LIMIT.freeGas + AIR.push * AIR.free * FEEL.control) * clamp01(1 - v.dot(want) / top));
  }

  // --- the physics step -------------------------------------------------------------------------
  integrate() {
    const { dt, input } = this;
    const freeFall = !this.grounded && !this.hooked && this.wall === WALL.none;
    if (freeFall && !this.burst || (this.grounded && this.height > 1.1)) this.accel.y -= GRAVITY;
    if (this.rest) this.tickRest(); else if (this.perched) { this.accel.y -= GRAVITY; this.vel.multiplyScalar(Math.max(0, 1 - 0.5 * dt)); }
    this.vel.addScaledVector(this.accel, dt); this.accel.set(0, 0, 0);
    if (this.hooked && !input.reel && this.height <= 2.5 && !this.grounded) this.vel.multiplyScalar(perFrame(0.99, dt));

    // Cables only ever get shorter: they hold you at the closest you have been.
    this.hooks.forEach((h) => { if (h.state === 'attached') this.holdCable(h, false); });
    const steps = Math.max(1, Math.ceil(this.speed * dt / 0.25)), s = dt / steps, thrown = this.stun && !this.stun.down;
    for (let i = 0; i < steps; i++) { const was = thrown && this.vel.clone(); this.pos.addScaledVector(this.vel, s); this.collide(); if (was) this.bounce(was); }
    this.hooks.forEach((h) => { if (h.state === 'attached') this.holdCable(h, true); });
    this.collide();
    if (this.world.bounds) { const was = this.outside || 0, out = this.outside = this.world.bounds(this.pos, this.vel, !this.grounded || this.outside > 0) || 0; if (out && !was) this.emit('gust', { point: this.pos.clone(), dir: dir(flat(this.vel)) }); }
  }
  // Stunned in the air she can't hold on to anything, so a wall throws her back. Mike: "you should bounce off of walls". It takes nothing from the stun's clock and adds nothing.
  bounce(was) {
    const n = flat(this.vel.clone().sub(was)), hard = n.length(); if (hard < STUN.wall.from || Math.abs(this.vel.y - was.y) > hard) return;
    this.vel.addScaledVector(n.divideScalar(hard), Math.max(STUN.wall.least, hard * STUN.wall.back)); this.emit('bounce', { point: this.pos.clone().addScaledVector(n, -0.4), dir: n.clone(), speed: hard });
  }
  holdCable(h, fix) {
    const out = this.pos.clone().sub(h.target), d = out.length(); if (d < 1e-3) return;
    out.divideScalar(d);
    if (this.rest) { h.max = h.current = d; return; }
    if (this.wallRun) { h.max = h.current = Math.min(d + 1, this.hookRange(this.input.look)); return; } // running on a wall she goes right past her hook, close by, so there the rope gives and pulls her back instead of stopping her dead. Mike: "you shouldn't stop stretching once you pass the hook either"
    if (this.burst || this.slack || this.whip || this.evade || this.lip) { h.max = h.current = Math.max(Math.min(d, this.hookRange(this.input.look)), Math.min(h.max, d)); if (d <= h.max) return; } // and during a burst or a dodge, so it never stops one short
    const v = this.vel.dot(out);
    if (!fix) { const room = Math.max(0, h.max - d) / this.dt; if (v > room) this.vel.addScaledVector(out, room - v); return; }
    if (this.grounded) { h.max = Math.min(d + 1, this.hookRange(this.input.look)); return; }
    if (d > h.max) this.pos.addScaledVector(out, Math.max(h.max - d, -0.6)); else h.max = d;
    h.current = d;
  }
  // Flying or running past a house and about to clip only its corner, she moves out round it and keeps all her speed.
  clearCorner() {
    const v = flat(this.vel), s = v.length(), C = CORNER; if (this.grounded || this.perched || this.slammed || s < C.speed || Math.abs(this.vel.y) > s) return;
    const d = v.divideScalar(s), right = rightOf(d); let hit = null;
    for (const k of [0, C.body + 0.03, -C.body - 0.03]) for (const y of [0.35, -0.72]) { const h = this.world.raycast(this.pos.clone().addScaledVector(right, k).setY(this.pos.y + y), d, s * C.ahead + 0.5, OBSTACLE); if (h && h.convex && (!hit || h.dist < hit.dist)) hit = h; }
    if (!hit || Math.abs(hit.normal.y) > 0.3 || hit.normal.dot(d) > -0.5 || this.hooks.some((h) => h && h.convex === hit.convex)) return;
    const at = this.pos.clone().addScaledVector(d, hit.dist); let out = null;
    for (const { n, d: far } of hit.convex.planes) { if (Math.abs(n.y) > 0.3 || n.dot(d) < -0.5 || n.dot(d) > 0.8) continue; const need = C.body + 0.05 - (n.dot(at) - far); if (need > 0 && need <= C.most && (!out || need < out.need)) out = { n: dir(flat(n)), need }; }
    if (!out || this.world.raycast(this.pos.clone().addScaledVector(out.n, out.need), d, hit.dist + 1, OBSTACLE)) return;
    this.pos.addScaledVector(out.n, out.need * Math.min(1, this.dt / Math.max(this.dt, (hit.dist - C.clear) / s))); const into = this.vel.dot(out.n); if (into < 0) this.vel.addScaledVector(out.n, -into);
  }
  collide() {
    this.clearCorner();
    const body = this.grounded ? [[-0.2, 0.2], [0.35, 0.25]] : [[-0.72, 0.32], [-0.2, 0.32], [0.35, 0.28]];
    for (const [y, r] of body) {
      const p = this.pos.clone(); p.y += y;
      this.world.collideSphere(p, r, (n, depth) => {
        this.pos.addScaledVector(n, depth); p.addScaledVector(n, depth);
        const into = this.vel.dot(n); if (into < 0) this.vel.addScaledVector(n, -into);
      });
    }
  }

  afterStep() {
    if (this.grounded && this.wall === WALL.none) this.runOnGround();
    if (this.wall === WALL.none) {
      if (this.steering && !this.burst && this.pos.distanceTo(this.stoodAt) < 0.3) this.wedged += this.dt; else { this.wedged = 0; this.stoodAt.copy(this.pos); } // by where she is, as her speed still reads as falling
      if (this.wedged > 0.3) this.hopOut(); else if (this.steering) this.airPush();
    }
    if ((this.wall === WALL.none || onRope(this)) && this.hooked && !this.lip) this.hookForces();
    this.tickBurst(); if (this.wallRun || this.flip || this.kick) this.dash = null;
    if (this.chop && ((this.chop.t += this.dt) >= CHOP.hit + CHOP.after || this.grounded || this.wallRun)) this.chop = null;
    this.fillTank();
  }

  capSpeed() { // the surge of a burst goes over the limit for its moment
    const over = this.surge; if (over) this.vel.addScaledVector(this.burst.d, -over);
    this.vel.y = clamp(this.vel.y, -LIMIT.vertical, LIMIT.vertical);
    const s = this.speedXZ; if (s > LIMIT.horizontal) { this.vel.x *= LIMIT.horizontal / s; this.vel.z *= LIMIT.horizontal / s; }
    if (over) this.vel.addScaledVector(this.burst.d, over);
  }

  // --- facing -------------------------------------------------------------------------------------
  face(d, rate, roll = 0) {
    if (d.lengthSq() < 1e-9) return;
    const q = lookRotation(d);
    if (roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), THREE.MathUtils.degToRad(roll)));
    this.rot.slerp(q, clamp01(rate * this.dt));
  }
  lean() {
    const h = this.hookDirection(), hf = flat(h);
    const side = angle(flat(this.side), hf);
    const a = Math.min(37.5, angle(flat(this.vel), hf) / 2) + 37.5 - Math.min(37.5, angle(h, hf) / 2);
    const low = this.height < LIMIT.takeOffHeight ? 0.33 : 1;
    return Math.min(75, a) * low * (side <= 88.5 ? -1 : side < 91.5 ? 0 : 1);
  }
  turn() {
    const { input } = this;
    if (this.locked || this.wall !== WALL.none || this.flip || this.chop) {
      if (this.landing) { const f = flat(this.forward); this.face(f, 20); }
      return;
    }
    if (this.dash && this.dash.t < BURST.hold) return this.face(this.dash.face, 20); // squared up to where you look, and the pose does the rest
    const toHook = () => { const h = flat(this.hookDirection()); return h.lengthSq() > 1e-4 ? h : flat(this.forward); };
    if (this.rest) { const h = this.hooks[0]; return this.face(Math.abs(h.normal.y) < 0.6 ? flat(h.normal).negate() : h.giant ? toHook() : flat(this.forward), REST.turn); }
    if (this.perched) return this.face(toHook(), 5);
    if (this.skim) return this.face(this.skim.heading, 12);
    if (!this.grounded && this.hooked) {
      if (this.stationary) return this.face(toHook(), 5);
      const d = input.reel ? dir(this.vel) : this.hookDirection().addScaledVector(this.vel, 0.1);
      return this.face(d, 5, this.lean());
    }
    if (this.sliding || this.slideRise > 0 && this.grounded) return;
    const l = dir(flat(input.look));
    let d = l.clone().multiplyScalar(input.y).addScaledVector(rightOf(l), input.x);
    if (!d.lengthSq()) d = flat(this.forward);
    this.face(d, 5);
  }

  // --- knocked down -------------------------------------------------------------------------
  // A kick or a wild arm throws you, a stomp flattens you. You lie there for a moment and can't do anything about it.
  // The first moment of every dash, when nothing can hurt or grab her. Mike: "iframes on the dash. Pretty brief".
  get safe() { return this.time < this.safeUntil && !this.dead; }
  get canStun() { return !this.stun && !this.grabbed && !this.evade && !this.dead && this.time >= this.stunSafe; }
  knock(kind, out) {
    this.thaw('blow');
    this.dropHooks(); this.wallRun = this.skim = this.flip = this.kick = this.leftWall = null; this.burst = this.dash = this.chop = this.jump = this.landing = this.slammed = this.wallSlide = this.vault = null; this.wall = WALL.none; this.perched = this.takeOff = this.sliding = false; this.primed = false; this.slash = -1;
    if (kind === 'stomp') { this.vel.set(0, Math.min(0, this.vel.y), 0); this.runSpeed = 0; } else { this.vel.copy(dir(flat(out))).multiplyScalar(STUN.out).setY(STUN.up); this.grounded = false; this.pos.y += 0.15; this.next.copy(this.pos); }
    this.stun = { kind, t: 0, time: STUN[kind], down: kind === 'stomp', air: 0 }; if (this.stun.down) this.emit('dazed', { time: this.stun.time });
  }
  // One clock for all of it, in the air and on the ground, so a long fall can end with her in control again before she lands. Mike: "a concept of total stun time". Only the blow that ends the run (`last`) holds her till she's down.
  tickStun(input) {
    const s = this.stun; this.landing = null; s.t += TICK; if (!s.down) { s.air += TICK; if (this.grounded && s.air > 0.15 || s.air > STUN.longest && s.last) { s.down = true; this.emit('land', { fall: 24, hard: true, stunned: true }); if (s.time - s.t > 0.3) this.emit('dazed', { time: s.time - s.t }); } }
    if (s.t >= s.time && (s.down || !s.last)) { this.stun = null; this.stunSafe = this.time + STUN.safe; this.emit('up'); return input; }
    if (s.down) this.runSpeed *= 0.85; this.heldHooks = [...input.hooks];
    return { ...input, x: 0, y: 0, reel: true, stop: false, jumpPressed: false, hooks: [false], vertical: 0, taps: [], slash: false, slashTap: false };
  }

  // The witch's spell turns her into a block of ice. With hearts left (`taps` over 0) she can tap her way out, see `mash` in game.js. Mike: "it should turn you into a block of ice and you should have to mash out of it".
  // Out of hearts, that's the end of her. She goes on the way she was flying or sliding, and shatters on what she hits. Mike: "you watch yourself fall and shatter if you were in the air or sliding".
  freeze(taps = 0) {
    this.dropHooks(); this.hooks.forEach((h) => { h.state = 'idle'; }); this.wallRun = this.skim = this.flip = this.kick = this.leftWall = null; this.burst = this.dash = this.chop = this.jump = this.landing = this.slammed = this.wallSlide = this.vault = this.focus = this.turned = null; this.wall = WALL.none; this.perched = this.takeOff = this.sliding = this.primed = this.saved = this.charged = this.heavy = this.super = this.blaze = this.hotBlue = this.lent = this.given = false; this.slowed = this.perfect = this.superAt = this.wound = 0; this.slash = -1; this.accel.set(0, 0, 0);
    this.frozen = { t: 0, sky: !this.grounded, still: this.speed < 3, broke: false, taps, k: 0, tapped: -9 }; this.next.copy(this.pos);
  }
  // In the ice, but not for good.
  get iced() { return !!this.frozen && this.frozen.taps > 0 && !this.frozen.broke; }
  // Can't do a thing about whatever comes at her. Giants only pick her up then.
  get helpless() { return !!this.stun || !!this.frozen; }
  // The ice breaks off her: she broke it herself or it melted ('out'), she crashed ('crash'), or something hit it ('blow'). She keeps her speed.
  thaw(how) {
    if (!this.iced) return; this.frozen = null; this.grounded = false; if (how !== 'blow' && !this.grabbed) this.safeUntil = this.time + FREEZE.safe; this.base = this.rot.clone(); this.emit('icebreak', { how, point: this.pos.clone() });
  }
  tickFrozen(input) {
    const f = this.frozen, was = this.vel.clone(); f.t += TICK; this.dt = TICK; this.input = { ...input, x: 0, y: 0, reel: true, stop: false, jumpPressed: false, hooks: [false], vertical: 0, taps: [], slash: false }; this.grounded = false; this.integrate(); this.accel.set(0, 0, 0);
    const down = this.world.raycast(this.pos, V(0, -1, 0), 1.06, this.floor), lost = Math.max(was.clone().sub(this.vel).add(V(0, -GRAVITY * TICK, 0)).length(), down ? -this.vel.y : 0), hit = lost > FREEZE.knock || f.sky && down; if (f.taps && lost > FREEZE.crash && lost > was.length() * Math.cos(THREE.MathUtils.degToRad(FREEZE.headOn))) f.crashed = was; if (down) { this.pos.y += 1.03 - down.dist; if (this.vel.y < 0) this.vel.y = 0; this.vel.multiplyScalar(1 - 0.9 * TICK); }
    this.grounded = !!down; this.next.copy(this.pos).addScaledVector(this.vel, TICK); this.lastVel.copy(this.vel); if (f.taps) return; if (hit || f.t > (f.sky ? FREEZE.most : f.still ? FREEZE.stand : FREEZE.slide)) { f.broke = true; f.hit = was; } // the pieces keep the speed she had
  }

  // --- being caught ---------------------------------------------------------------------------------
  startEvade() { // a slash at the instant of a grab cuts the hand and carries you through
    const v = (this.slashVel || this.vel).clone();
    this.evade = { t: 0, v }; this.burst = this.dash = this.chop = null; this.primed = false; this.releasedAt = -9; this.slashGap = 9; this.slash = -1;
    this.turned = null; if (v.lengthSq() > 1) this.rot.copy(lookRotation(v));
  }
  tickEvade() {
    const e = this.evade; e.t += this.dt * 1.4925; this.hooks.forEach((h, i) => { if (h.state === 'attached' && !this.input.hooks[i]) this.releaseHook(i); });
    this.accel.set(0, 0, 0);
    this.vel.copy(e.v).multiplyScalar(lerp(1, 0.4, e.t));
    this.moveHooks(); this.integrate(); this.accel.set(0, 0, 0); this.checkGround(); this.grounded = false;
    this.next.copy(this.pos).addScaledVector(this.vel, this.dt); this.lastVel.copy(this.vel);
    if (e.t >= 1) this.evade = null;
  }
  grab(by) {
    this.dropHooks(); this.hooks.forEach((h) => { h.state = 'idle'; });
    this.grabbed = by; this.stun = null; this.vel.set(0, 0, 0); this.accel.set(0, 0, 0);
    this.wallRun = this.skim = this.flip = this.kick = null; this.burst = this.dash = this.chop = this.jump = this.landing = this.slammed = this.wallSlide = this.vault = null; this.wall = WALL.none; this.primed = false; this.releasedAt = -9; this.slashGap = 9; this.slash = -1; this.reeling = this.steering = false;
    this.emit('grabbed');
  }
  // Out of a giant's hand: away from it, still facing it while the axe comes round to the front.
  breakFree(out, chop = null) { const at = this.rot.clone(); this.letGo(); this.vel.copy(out); this.rot.copy(at); this.turned = null; this.base = at; this.chop = chop && { t: chop.t, arm: chop.arm }; }
  letGo() { this.waitSlash = true; this.freedAt = this.time; this.grabbed = null; this.grounded = false; this.vel.set(0, 0, 0); this.next.copy(this.pos); this.emit('freed'); }
}
export { CAMERA };
