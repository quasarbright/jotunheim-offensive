// The ice valkyrie's rules. She rides a winged horse at your speed, gets in front of you, gives a battle cry and charges with her spear. Mike: "have her make like a noise, like a battle cry when she's charging at you... that should start right before the charge".
// One slash anywhere on her kills her, riding or on foot. Mike: "don't give her any weak spots. Make her a one-shot slice in half kind of character". One that only meets the horse breaks it, and she comes at you on foot, slower.
// A slash in time with the spear stuns her and does nothing else. Mike: "Parry in the sky should also just stun her. So she just like reels back a little bit and then you can go in for the kill".
// Like the witch she's kept with the giants, and `aloft` the whole time: nothing of hers is solid, and she has one part to hit, which is all of her. How she moves is in valkyrie-pose.js, and how she breaks in art/rider.js.
import { V, clamp, clamp01, dir, flat } from './math.js';
import { Giant } from './giant.js';
import { closestOnSegment, OBSTACLE } from './world.js';
import { BEHIND, BURST, GRAVITY, HEARTS, PARRY, RIDE, TETHER, TICK } from './config.js';
import { answers, parries } from './parry.js';
import { VALKYRIE, moveValkyrie, valkyrieShape } from './valkyrie-pose.js';

const S = RIDE.size, HAND = { up: 1.2 * S, foot: 0.73 * S }, TIP = 2.45 * S; // how high her spear is, on the horse and on foot, and how far in front of her its point
const turned = (way, to, most) => { const off = way.angleTo(to); return off < 1e-4 ? way : dir(way.clone().lerp(to, Math.min(1, most / off))); };

export class Valkyrie extends Giant {
  constructor(city, at, yaw = 0, rand = Math.random) {
    super(city, at, yaw, rand, false); this.perched = this.aloft = this.rides = this.mounted = true; this.alert = 100; this.vel = V(); this.lead = V(); this.way = V(0, 0, -1); this.time = 0; this.pitch = 0; this.side = rand() < 0.5 ? -1 : 1; this.heldOff = false; this.due = 0; this.seen = 0; this.since = 99; this.turn = 0; this.thrown = false; this.body = { pos: this.pos.clone(), yaw, prevPos: this.pos.clone(), prevYaw: yaw, cut: {}, afoot: false }; this.next('ride', RIDE.first); this.moves(null, 0); this.shift();
  }
  // What her body (valkyrie-pose.js) is doing, from what she's up to here: { act, t }.
  get acts() {
    const k = this.stage, u = this.went, v = Math.hypot(this.vel.x, this.vel.z); if (this.dead) return { act: 'dead', t: this.deadFor }; if (k === 'reel') return { act: 'reel', t: u }; if (this.mounted) return { act: { ride: 'fly', cry: 'aim', charge: 'charge', away: 'pass' }[k], t: k === 'cry' ? Math.min(1, u / RIDE.cry) * VALKYRIE.aim.time * 0.95 : u };
    if (k === 'fall') return { act: 'fall', t: u }; if (k === 'down') return u < VALKYRIE.land.time ? { act: 'land', t: u } : { act: 'stand', t: u };
    if (k === 'cry') return { act: 'thrust', t: Math.min(u, 0.18) }; /* her spear drawn back */ return { act: v > 1.5 ? 'run' : 'stand', t: u };
  }
  moves(p, dt) { const b = this.body; b.pos.copy(this.pos); b.prevPos.copy(this.prevPos); b.yaw = this.yaw; b.prevYaw = this.prevYaw; b.afoot = !this.mounted; b.dead = this.dead; b.speed = Math.hypot(this.vel.x, this.vel.z); b.pitch = this.mounted ? this.pitch + (this.stage === 'cry' ? 0.55 * Math.sin(Math.PI * clamp01(this.went / RIDE.cry) ** 0.7) : 0) : 0; /* the horse rears right up as she cries out */ b.look = p && this.pos.distanceTo(p.pos) < 60 ? p.pos : null; Object.assign(b, this.acts); moveValkyrie(b, dt); }
  refresh() { if (this.joints) this.shift(); else super.refresh(); }
  shift() {
    this.cos = Math.cos(this.yaw); this.sin = Math.sin(this.yaw); const m = this.mounted, B = !m && this.body?.afoot && this.body.joints, at = (x, y, z) => this.out(V(x * S, y * S, z * S)), J = this.joints;
    for (const k in J) J[k] = /^(eyes|mouth|jaw|head)/.test(k) ? B ? B.her_head.clone() : (m ? at(0, 1.55, -0.25) : at(0, 1.15, -0.25)) : /^neck/.test(k) ? B ? B.neckCut.clone() : (m ? at(0, 1.4, -0.15) : at(0, 1.02, -0.18)) : /^(knee|calf|heel|toe|ankle)/.test(k) ? at(0, 0.2, 0) : m ? at(0, 1.1, 0) : B ? B.her_chest.clone() : at(0, 0.8, -0.08);
    this.shape = this.body?.joints ? valkyrieShape(this.body).map((s) => ({ bone: 'chest', horse: s.bone.startsWith('horse'), a: s.a.clone(), b: s.b.clone(), r: s.r })) : [{ bone: 'chest', horse: false, a: at(0, 0.15, 0), b: at(0, 1.1, -0.15), r: 0.25 * S }]; // as she's drawn
  }
  // Whatever of her is nearest to `from`, or of the horse when that's nearer by more than `RIDE.her`: she's what you're after.
  nearest(from) { let best = null, by = Infinity; for (const c of this.shape) { const q = closestOnSegment(from, c.a, c.b), d = q.distanceTo(from) - c.r, w = d + (c.horse ? RIDE.her : 0); if (w < by) { by = w; best = { horse: c.horse, at: d > 0 ? q.lerp(from, c.r / (d + c.r)) : from.clone() }; } } return best; }
  point(part, from) { if (part !== 'neckSpot' && part !== 'body') return super.point(part); return from ? this.nearest(from).at : this.joints.chest.clone(); }
  capsules() { return this.dead ? [] : this.shape; }
  get buried() { return false; }
  get eyeOpen() { return false; }
  get whole() { return true; }
  get coming() { return false; } // she has no spell
  get threat() { return this.casting ? this.tip : null; } // where the danger is, from the cry on: marked at the edge of the picture when you can't see it
  get circles() { return !!this.by && this.mounted && this.stage === 'ride' && this.left > this.sets; } // round the queen who raised her
  get sets() { return RIDE.gathers + Math.max(0, (this.gap || 0) - RIDE.from[1]) / RIDE.speed; } // how long before a charge she sets off to get in front of you: sooner from farther away
  get waits() { return this.mounted ? RIDE.between : RIDE.tired; }
  get charging() { return !this.dead && (this.stage === 'charge' || this.stage === 'rush'); }
  get casting() { return !this.dead && (this.stage === 'cry' || this.charging); } // the others hold off
  get hand() { return this.pos.clone().setY(this.pos.y + (this.mounted ? HAND.up : HAND.foot)); }
  get tip() { return this.hand.addScaledVector(this.way, TIP); }

  next(stage, time = 0) { this.stage = stage; this.left = time; this.went = 0; }
  tick(player, others, dt = TICK) {
    this.prevPos.copy(this.pos); this.prevYaw = this.yaw; this.wasPitch = this.pitch; this.t += dt; this.time += dt; this.contact = Math.max(0, this.contact - dt); this.bump = Math.max(0, this.bump - dt); this.left -= dt; this.went += dt;
    this.since = this.casting ? 0 : this.since + dt; if (!this.dead && (this.stage === 'ride' || this.stage === 'hunt')) { const all = (others?.includes(this) ? others : [this, ...others || []]).filter((o) => o.rides && (!o.dead || o === this)); for (const o of all) this.left = Math.max(this.left, (o === this ? this.waits : Math.max(RIDE.next, this.waits / all.length)) - o.since); } // a real rest after every charge, and the others in between. Mike: "There should be a longer cooldown between how often the Valkyrie could charge"
    if (this.dead) { this.deadFor += dt; this.moves(null, dt); if (this.deadFor > 4) this.gone = true; return; }
    const p = player && !player.dead ? player : null; if (this.mounted) this.fly(p, dt); else this.walk(p, dt); this.keepOut(); this.moves(p, dt); this.shift();
  }
  // Never into anything solid, nor out of the town.
  keepOut() { const up = this.mounted ? HAND.up : 1.6, c = this.pos.clone().setY(this.pos.y + up); this.world.collideSphere(c, this.mounted ? 1.6 : 0.9, (n, deep) => { if (n.y > 0.7 && !this.mounted) return; this.pos.addScaledVector(n, deep); this.vel.addScaledVector(n, -Math.min(0, this.vel.dot(n))); }); if (this.world.bounds) this.world.bounds(this.pos, V()); }
  // Turns her whole body to `way`: her spear always points where she's going for.
  face(way, dt, rate = 9) { const off = Math.atan2(-way.x, -way.z) - this.yaw, k = 1 - Math.exp(-dt * rate); this.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * k; this.pitch += (Math.asin(clamp(dir(way).y, -0.9, 0.9)) - this.pitch) * k; }
  clear(at) { return !this.world.blocked(this.hand, at); }

  // --- on the horse ----------------------------------------------------------------------------
  // Where she wants to be before a charge: in front of where you're looking, a little to one side and above, and going along with you. Every third time it's behind you, to one side.
  get behind() { return BEHIND.on && (this.charges || 0) % 3 === 2; }
  slot(p) { const look = dir(flat(p.input?.look || p.forward)), a = this.side * ((this.behind ? RIDE.back1 : RIDE.off) + RIDE.fans * (this.fan || 0)), way = V(look.x * Math.cos(a) - look.z * Math.sin(a), 0, look.x * Math.sin(a) + look.z * Math.cos(a)); return p.pos.clone().addScaledVector(way, RIDE.at).setY(Math.max(RIDE.low, p.pos.y + RIDE.above) + 4 * (this.fan || 0) - HAND.up); }
  soar(want, dt, rate = 3) {
    this.vel.lerp(want, 1 - Math.exp(-dt * rate)); const ahead = this.vel.length() > 2 && this.world.raycast(this.hand, dir(this.vel), Math.max(10, this.vel.length() * 0.5), OBSTACLE); if (ahead) this.vel.y += RIDE.lift * dt; // over the roofs, never through them
    this.pos.addScaledVector(this.vel, dt); if (this.pos.y < 1) this.pos.y = 1;
  }
  fly(p, dt) {
    if (!p && this.stage !== 'reel') return this.soar(V(0, 6, 0).addScaledVector(this.way, 20), dt);
    if (this.stage === 'reel') { this.reels(dt); if (this.left <= 0) { this.side = -this.side; this.seen = 0; this.next('ride', RIDE.rest); } return; }
    const to = p.pos.clone().sub(this.hand), far = to.length(), hooked = p.hooks.some((h) => h.state === 'attached' && h.giant === this);
    if (this.stage === 'ride') { // a hook in her makes her drag on the rope, and you catch her
      const q = this.by, home = q && !q.dead; if (home && Math.hypot(p.pos.x - q.pos.x, p.pos.z - q.pos.z) > TETHER.leash) this.left = Math.max(this.left, this.sets + 0.3); this.gap = far; const idle = this.left > this.sets; if (idle) this.turn += dt * RIDE.wheels * this.side; // between charges she wheels about in front of you, slow enough to go after
      const gap = (home && idle ? V(q.pos.x + Math.cos(this.turn) * TETHER.ring, Math.max(RIDE.low, q.pos.y + 4 + Math.sin(this.turn * 2) * 3) - HAND.up, q.pos.z + Math.sin(this.turn) * TETHER.ring) /* one who was raised goes round the queen who did it, till it's time */ : this.slot(p).add(idle ? V(Math.cos(this.turn) * RIDE.wide, Math.sin(this.turn * 2) * 3, Math.sin(this.turn) * RIDE.wide) : V())).sub(this.pos), off = gap.length(), want = (home && idle ? q : p).vel.clone().setY(0).add(gap.multiplyScalar(1.7).clampLength(0, RIDE.speed)); if (idle) want.clampLength(0, off > RIDE.loses ? RIDE.speed + p.speed : RIDE.glides); this.soar(hooked ? want.setLength(RIDE.towed) : want, dt); this.face(far < 90 && !idle ? to : this.vel, dt, 5);
      const ready = far > RIDE.from[0] && far < RIDE.from[1] && (BEHIND.on || dir(to).negate().dot(dir(p.input?.look || p.forward)) > RIDE.view) && this.clear(p.pos) && !p.stun && !p.grabbed && !p.frozen; this.seen = ready ? this.seen + dt : 0;
      if (this.left > 0) return; this.due = ready ? this.due + dt : 0; if (ready && !this.heldOff && this.seen > RIDE.sees) { this.due = 0; this.next('cry', RIDE.cry); this.lead.copy(p.vel); this.emit('battlecry', { point: this.hand }); } else if (this.went > 9) { this.side = -this.side; this.went = 0; }
    } else if (this.stage === 'cry') { // she keeps her distance and lines up, spear down
      this.lead.lerp(p.vel, 1 - Math.exp(-dt * RIDE.follow)); this.vel.copy(this.lead).clampLength(0, RIDE.most); if (this.world.raycast(this.hand, dir(this.vel), 14, OBSTACLE)) this.pos.y += 14 * dt; this.pos.addScaledVector(this.vel, dt); if (this.pos.y < 1) this.pos.y = 1; this.way = dir(to); this.face(to, dt);
      if (this.left <= 0) { if (!this.clear(p.pos)) { if (this.went > RIDE.cry + 0.8) this.away(); return; } this.next('charge', RIDE.lasts); this.charges = (this.charges || 0) + 1; this.emit('charge', { point: this.hand }); }
    } else if (this.stage === 'charge') { // straight at you, as fast as you're moving and `close` on top, so it takes the same time however fast you go. The last moment she can't turn any more, and that's when to get out of the way
      if ((far - TIP) / RIDE.close > RIDE.lock) { this.lead.lerp(p.vel, 1 - Math.exp(-dt * RIDE.trails)); this.lead.clampLength(0, RIDE.most); this.way = turned(this.way, dir(to), RIDE.turn * dt); }
      this.vel.copy(this.lead).addScaledVector(this.way, RIDE.close); if (this.world.raycast(this.hand, dir(this.vel), this.vel.length() * dt + 1, OBSTACLE)) return this.away(); this.pos.addScaledVector(this.vel, dt); if (this.pos.y < 0.5) this.pos.y = 0.5; this.face(this.way, dt, 25);
      if (to.dot(this.way) < -4 || this.left <= 0) this.away();
    } else { const on = flat(this.way); this.soar(dir(on).multiplyScalar(hooked ? RIDE.towed : RIDE.speed * 0.7).setY(hooked ? 3 : 16), dt, hooked ? 5 : 2); if (hooked) this.left = Math.max(this.left, 0.3); this.way = dir(this.vel); this.face(this.vel, dt, 4); if (this.left <= 0) { this.side = -this.side; this.next('ride', RIDE.rest); } } // past you, up and round again
  }
  away() { this.next('away', RIDE.away); this.vel.multiplyScalar(0.6); }

  // Her spear met your axe: she reels back from you, open, and goes along with you for a while so you can get to her.
  reel(p) { const back = this.way.clone().negate(); if (!this.mounted) back.setY(0).normalize(); this.vel.copy(p.vel).multiplyScalar(RIDE.along); if (!this.mounted) this.vel.setY(0); this.push = back.multiplyScalar(RIDE.back); this.pitch = 0; this.thrown = false; this.contact = 0; this.next('reel', RIDE.reel); }
  clang(from, p) { if (this.dead || ['reel', 'fall', 'down'].includes(this.stage)) return false; this.reel(p); return true; } // rung while the drum protects her
  reels(dt) { this.vel.multiplyScalar(Math.exp(-dt * RIDE.settles)); this.push.multiplyScalar(Math.exp(-dt * 3)); const v = this.vel.clone().add(this.push), l = v.length(); if (l > 1) { const hit = this.world.raycast(this.hand, v.clone().divideScalar(l), 2.5 + l * dt, OBSTACLE); if (hit) { for (const w of [this.vel, this.push, v]) w.addScaledVector(hit.normal, -Math.min(0, w.dot(hit.normal))); } } this.pos.addScaledVector(v, dt); if (this.pos.y < 0) this.pos.y = 0; }
  get falls() { return this.thrown && this.stage === 'fall'; } // off her horse and not down yet: a kill now is an Alley-Oop
  // Off the horse: it breaks, and she's thrown clear.
  unseat(vel) { this.mounted = false; this.pos.y += 0.47 * S; this.prevPos.copy(this.pos); this.vel.copy(vel).setY(Math.max(vel.y * 0.3, 0) + RIDE.toss); this.pitch = 0; this.thrown = true; this.dazed = RIDE.downed; this.next('fall'); this.contact = 0; this.shift(); }

  // --- on foot ---------------------------------------------------------------------------------
  floor() { const hit = this.world.raycast(this.pos.clone().setY(this.pos.y + 2.2), V(0, -1, 0), 80, OBSTACLE); return hit ? Math.max(0, hit.point.y) : 0; }
  // One step over the ground along `way`, sliding round whatever is in front of her. False if there's nowhere to go.
  step(way, speed, dt) {
    const eye = this.pos.clone().setY(this.pos.y + 1.8); let go = null; for (const a of [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 1.9, -1.9]) { const k = a * this.side, w = V(way.x * Math.cos(k) - way.z * Math.sin(k), 0, way.x * Math.sin(k) + way.z * Math.cos(k)); if (!this.world.raycast(eye, w, 4.5, OBSTACLE)) { go = w; if (Math.abs(a) > 1.2) this.side = k > 0 ? 1 : -1; break; } }
    this.vel.lerp(go ? go.multiplyScalar(speed) : V(), 1 - Math.exp(-dt * 7)).setY(0); const hit = this.vel.lengthSq() > 0.01 && this.world.raycast(eye, dir(this.vel), 1.2 + this.vel.length() * dt, OBSTACLE); if (hit) this.vel.addScaledVector(hit.normal, -Math.min(0, this.vel.dot(hit.normal))); this.pos.addScaledVector(this.vel, dt); return !!go;
  }
  walk(p, dt) {
    const down = this.floor(); if (this.stage === 'reel' && this.pos.y < down + 0.6) { this.reels(dt); this.pos.y = this.floor(); if (this.left <= 0) this.next('hunt', 0.3); return; }
    if (this.stage === 'fall' || this.pos.y > down + 0.6) { if (this.stage !== 'fall') { this.dazed = 0; this.next('fall'); } this.vel.y -= GRAVITY * 1.6 * dt; const hit = flat(this.vel).lengthSq() > 1 && this.world.raycast(this.pos.clone().setY(this.pos.y + 1.5), dir(flat(this.vel)), 1.5 + this.vel.length() * dt, OBSTACLE); if (hit) this.vel.addScaledVector(hit.normal, -this.vel.dot(hit.normal)); this.pos.addScaledVector(this.vel, dt); if (this.pos.y <= down) { this.pos.y = down; this.vel.set(0, 0, 0); if (this.dazed) this.emit('thrown', { point: this.pos.clone() }); this.next(this.dazed ? 'down' : 'hunt', this.dazed); } return; }
    this.pos.y = down; const to = p ? p.pos.clone().sub(this.pos) : this.forward.clone(), flatTo = flat(to), far = flatTo.length();
    if (this.stage === 'down') { this.vel.multiplyScalar(0.8); if (this.left <= 0) { this.thrown = false; this.next('hunt', 0.3); } }
    else if (this.stage === 'hunt') {
      if (p && far > 6) this.step(dir(flatTo), RIDE.run, dt); else this.vel.multiplyScalar(0.85); this.face(far > 30 ? this.vel.lengthSq() > 1 ? this.vel : flatTo : flatTo, dt, 7); this.pitch = 0; this.way = this.forward.clone();
      if (p && this.left <= 0 && !this.heldOff && far < RIDE.near && p.pos.y - this.pos.y < RIDE.tall && this.clear(p.pos) && !p.stun && !p.grabbed && !p.frozen) { this.next('cry', RIDE.yell); this.emit('battlecry', { point: this.hand, foot: true }); }
    } else if (this.stage === 'cry') { this.vel.multiplyScalar(0.8); this.way = dir(to.clone().setY(to.y - HAND.foot)); this.face(flatTo, dt, 12); if (this.left <= 0) { this.next('rush', RIDE.rushes); this.emit('charge', { point: this.hand, foot: true }); } }
    else if (this.stage === 'rush') { if (p && far > TIP + RIDE.rush * RIDE.lock) this.way = turned(this.way, dir(to.clone().setY(to.y - HAND.foot)), RIDE.turns * dt); this.face(this.way, dt, 25); const go = this.step(dir(flat(this.way)), RIDE.rush, dt); if (!go || this.left <= 0 || p && flatTo.dot(this.way) < -3) this.next('hunt', RIDE.tired); }
  }
  // How near the spear came to you in this step, counting how both of you moved, and how long till its point is there.
  comes(p) {
    const now = this.hand, was = now.clone().add(this.prevPos).sub(this.pos); let near = Infinity; for (let i = 0; i <= 5; i++) { const a = was.clone().lerp(now, i / 5); near = Math.min(near, closestOnSegment(p.prevPos.clone().lerp(p.pos, i / 5), a, a.clone().addScaledVector(this.way, TIP)).distanceTo(p.prevPos.clone().lerp(p.pos, i / 5))); }
    const to = p.pos.clone().sub(this.tip), closing = this.vel.clone().sub(p.vel).dot(this.way), along = to.dot(this.way), wide = to.addScaledVector(this.way, -along).length(); return { near, due: near < RIDE.hit ? 0 : along > 0 && closing > 1 && wide < PARRY.reach ? along / closing : Infinity };
  }

  static spot(rand, from, look) { const f = dir(flat(look || V(0, 0, -1))), a = (rand() - 0.5) * 0.9; return V(from.x + (f.x * Math.cos(a) - f.z * Math.sin(a)) * RIDE.appears, RIDE.high, from.z + (f.x * Math.sin(a) + f.z * Math.cos(a)) * RIDE.appears); }
  settle() {}
  hurtHand() {} hurtKnee() { return false; }
  kill() { this.dead = true; this.go('dead'); this.emit('death'); }
}

// The slash met only the horse: it breaks, and she's off it.
export function unhorse(game, t) { const p = game.player, point = t.point('body', p.pos).clone(), points = game.payCut(point, t); p.earnRunes(); game.emit('unhorse', { giant: t, point, points, dir: dir(p.vel) }); t.unseat(p.vel.clone().multiplyScalar(0.45).addScaledVector(flat(t.way), 6)); }
// Whether the slash she's making now meets the spear, and what that does: she reels, and this swing does nothing more to her.
export const spearMet = (t, p) => t.charging && !t.met && parries(p) && t.comes(p).due <= PARRY.window;
export function parrySpear(game, t) { const p = game.player, point = p.pos.clone().addScaledVector(t.way, -1.2); if (game.swing) game.swing.hit = true; game.take(t, 'neckSpot'); for (const w of game.passes) if (w.t === t) w.used = true; p.aimSlice(point); game.emit('parry', { giant: t, point, way: t.way.clone().negate(), spear: true }); p.earnRunes(); if (!t.warded) { game.payCut(point, t); t.openTill = game.time + RIDE.reel + RIDE.riposte; } /* the drum's protection: she reels, and it pays nothing */ t.reel(p); t.ready = false; }
// Every step: her spear against your axes, then against you.
export function checkRides(game) {
  const p = game.player; if (p.grabbed || p.evade || p.frozen) return;
  for (const t of game.giants) {
    if (!t.rides || !t.charging || t.met) { if (t.rides && !t.charging) t.met = t.ready = t.rang = false; continue; } const { near, due } = t.comes(p); t.ready = answers(p, due - PARRY.window); if (!t.rang && t.ready) { t.rang = true; game.emit('parryready', { giant: t, point: t.tip }); } // a slash started now would meet it
    if (spearMet(t, p) && !game.took(t, 'neckSpot')) { parrySpear(game, t); continue; }
    if (near > RIDE.hit || p.safe || !p.canStun) continue; t.met = true; game.emit('speared', { giant: t, point: p.pos.clone() }); game.knock('spear', t, t.way.clone()); if (t.mounted) t.away(); else { t.vel.multiplyScalar(0.2); t.next('hunt', RIDE.tired); } // on past you, not on top of you
  }
}
