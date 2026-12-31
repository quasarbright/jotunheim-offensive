// The ice valkyrie's rules. She rides a winged horse at your speed, gets in front of you, gives a battle cry and charges with her spear. Mike: "have her make like a noise, like a battle cry when she's charging at you... that should start right before the charge".
// A slash in time with the spear knocks her off, and so does any slash on the horse, which breaks. Mike: "The horse is just like a one-hit kill thing". Then she comes at you on foot, slower, till her neck is cut.
// Like the witch she's kept with the giants, and `aloft` the whole time: nothing of hers is solid, and she has one part to hit. In the air that's any of the horse or her, on foot it's her neck. How she moves is in valkyrie-pose.js, and how she breaks in art/rider.js.
import { V, clamp, clamp01, dir, flat } from './math.js';
import { Giant } from './giant.js';
import { closestOnSegment, OBSTACLE } from './world.js';
import { BURST, GRAVITY, HEARTS, PARRY, RIDE, TICK } from './config.js';
import { inTime, parries } from './parry.js';
import { VALKYRIE, moveValkyrie } from './valkyrie-pose.js';

const S = RIDE.size, HAND = { up: 1.2 * S, foot: 0.73 * S }, TIP = 2.45 * S; // how high her spear is, on the horse and on foot, and how far in front of her its point
// Everything on the horse a slash can hit, as it was modeled: its body, her, its neck and head, and the wings out to where they thin.
const RIDDEN = [[V(0, 0.95, -0.4), V(0, 0.95, 0.45), 0.3], [V(0, 1, 0.1), V(0, 1.5, -0.15), 0.25], [V(0, 1.1, -0.5), V(0, 1.6, -0.95), 0.18], [V(-1.3, 1.25, 0), V(1.3, 1.25, 0), 0.2]], WALKS = [[V(0, 0.15, 0), V(0, 1.1, -0.15), 0.25]];
const turned = (way, to, most) => { const off = way.angleTo(to); return off < 1e-4 ? way : dir(way.clone().lerp(to, Math.min(1, most / off))); };

export class Valkyrie extends Giant {
  constructor(city, at, yaw = 0, rand = Math.random) {
    super(city, at, yaw, rand, false); this.perched = this.aloft = this.rides = this.mounted = true; this.alert = 100; this.vel = V(); this.lead = V(); this.way = V(0, 0, -1); this.time = 0; this.pitch = 0; this.side = rand() < 0.5 ? -1 : 1; this.heldOff = false; this.due = 0; this.seen = 0; this.thrown = false; this.body = { pos: this.pos.clone(), yaw, prevPos: this.pos.clone(), prevYaw: yaw, cut: {}, afoot: false }; this.next('ride', RIDE.first); this.moves(null, 0); this.shift();
  }
  // What her body (valkyrie-pose.js) is doing, from what she's up to here: { act, t }.
  get acts() {
    const k = this.stage, u = this.went, v = Math.hypot(this.vel.x, this.vel.z); if (this.dead) return { act: 'dead', t: this.deadFor }; if (this.mounted) return { act: { ride: 'fly', cry: 'aim', charge: 'charge', away: 'pass' }[k], t: k === 'cry' ? Math.min(1, u / RIDE.cry) * VALKYRIE.aim.time * 0.95 : u };
    if (k === 'fall') return { act: 'fall', t: u }; if (k === 'down') return u < VALKYRIE.land.time ? { act: 'land', t: u } : this.dazed > RIDE.downed ? { act: 'stun', t: Math.max(Math.min(u - VALKYRIE.land.time, 1.2), VALKYRIE.stun.time - this.left) } : { act: 'stand', t: u };
    if (k === 'cry') return { act: 'thrust', t: Math.min(u, 0.18) }; /* her spear drawn back */ return { act: v > 1.5 ? 'run' : 'stand', t: u };
  }
  moves(p, dt) { const b = this.body; b.pos.copy(this.pos); b.prevPos.copy(this.prevPos); b.yaw = this.yaw; b.prevYaw = this.prevYaw; b.afoot = !this.mounted; b.dead = this.dead; b.speed = Math.hypot(this.vel.x, this.vel.z); b.pitch = this.mounted ? this.pitch + (this.stage === 'cry' ? 0.55 * Math.sin(Math.PI * clamp01(this.went / RIDE.cry) ** 0.7) : 0) : 0; /* the horse rears right up as she cries out */ b.look = p && this.pos.distanceTo(p.pos) < 60 ? p.pos : null; Object.assign(b, this.acts); moveValkyrie(b, dt); }
  refresh() { if (this.joints) this.shift(); else super.refresh(); }
  shift() {
    this.cos = Math.cos(this.yaw); this.sin = Math.sin(this.yaw); const m = this.mounted, B = !m && this.body?.afoot && this.body.joints, at = (x, y, z) => this.out(V(x * S, y * S, z * S)), J = this.joints;
    for (const k in J) J[k] = /^(eyes|mouth|jaw|head)/.test(k) ? B ? B.her_head.clone() : (m ? at(0, 1.55, -0.25) : at(0, 1.15, -0.25)) : /^neck/.test(k) ? B ? B.neckCut.clone() : (m ? at(0, 1.4, -0.15) : at(0, 1.02, -0.18)) : /^(knee|calf|heel|toe|ankle)/.test(k) ? at(0, 0.2, 0) : m ? at(0, 1.1, 0) : B ? B.her_chest.clone() : at(0, 0.8, -0.08);
    this.shape = (m ? RIDDEN : WALKS).map(([a, b, r]) => ({ bone: 'chest', a: at(a.x, a.y, a.z), b: at(b.x, b.y, b.z), r: r * S }));
  }
  // On the horse, whatever of the two is nearest to you. On foot, only her neck.
  point(part, from) {
    if (part !== 'neckSpot' && part !== 'body' || !this.mounted) return super.point(part === 'body' ? 'chest' : part); if (!from) return this.joints.chest.clone(); let best = null, near = Infinity;
    for (const c of this.shape) { const q = closestOnSegment(from, c.a, c.b), d = q.distanceTo(from) - c.r; if (d < near) { near = d; best = d > 0 ? q.lerp(from, c.r / (d + c.r)) : from.clone(); } } return best;
  }
  capsules() { return this.dead ? [] : this.shape; }
  get buried() { return false; }
  get eyeOpen() { return false; }
  get whole() { return true; }
  get coming() { return false; } // she has no spell
  get threat() { return this.casting ? this.tip : null; } // where the danger is, from the cry on: marked at the edge of the picture when you can't see it
  get charging() { return !this.dead && (this.stage === 'charge' || this.stage === 'rush'); }
  get casting() { return !this.dead && (this.stage === 'cry' || this.charging); } // the others hold off
  get hand() { return this.pos.clone().setY(this.pos.y + (this.mounted ? HAND.up : HAND.foot)); }
  get tip() { return this.hand.addScaledVector(this.way, TIP); }

  next(stage, time = 0) { this.stage = stage; this.left = time; this.went = 0; }
  tick(player, others, dt = TICK) {
    if (others?.some((o) => o !== this && o.rides && o.casting)) this.heldOff = true; // never two at once, even in the same step
    this.prevPos.copy(this.pos); this.prevYaw = this.yaw; this.wasPitch = this.pitch; this.t += dt; this.time += dt; this.contact = Math.max(0, this.contact - dt); this.bump = Math.max(0, this.bump - dt); this.left -= dt; this.went += dt;
    if (this.dead) { this.deadFor += dt; this.moves(null, dt); if (this.deadFor > 4) this.gone = true; return; }
    const p = player && !player.dead ? player : null; if (this.mounted) this.fly(p, dt); else this.walk(p, dt); this.keepOut(); this.moves(p, dt); this.shift();
  }
  // Never into anything solid, nor out of the town.
  keepOut() { const up = this.mounted ? HAND.up : 1.6, c = this.pos.clone().setY(this.pos.y + up); this.world.collideSphere(c, this.mounted ? 1.6 : 0.9, (n, deep) => { if (n.y > 0.7 && !this.mounted) return; this.pos.addScaledVector(n, deep); this.vel.addScaledVector(n, -Math.min(0, this.vel.dot(n))); }); if (this.world.bounds) this.world.bounds(this.pos, V()); }
  // Turns her whole body to `way`: her spear always points where she's going for.
  face(way, dt, rate = 9) { const off = Math.atan2(-way.x, -way.z) - this.yaw, k = 1 - Math.exp(-dt * rate); this.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * k; this.pitch += (Math.asin(clamp(dir(way).y, -0.9, 0.9)) - this.pitch) * k; }
  clear(at) { return !this.world.blocked(this.hand, at); }

  // --- on the horse ----------------------------------------------------------------------------
  // Where she wants to be before a charge: in front of where you're looking, a little to one side and above, and going along with you.
  slot(p) { const look = dir(flat(p.input?.look || p.forward)), a = this.side * RIDE.off, way = V(look.x * Math.cos(a) - look.z * Math.sin(a), 0, look.x * Math.sin(a) + look.z * Math.cos(a)); return p.pos.clone().addScaledVector(way, RIDE.at).setY(Math.max(RIDE.low, p.pos.y + RIDE.above) - HAND.up); }
  soar(want, dt, rate = 3) {
    this.vel.lerp(want, 1 - Math.exp(-dt * rate)); const ahead = this.vel.length() > 2 && this.world.raycast(this.hand, dir(this.vel), Math.max(10, this.vel.length() * 0.5), OBSTACLE); if (ahead) this.vel.y += RIDE.lift * dt; // over the roofs, never through them
    this.pos.addScaledVector(this.vel, dt); if (this.pos.y < 1) this.pos.y = 1;
  }
  fly(p, dt) {
    if (!p) return this.soar(V(0, 6, 0).addScaledVector(this.way, 20), dt);
    const to = p.pos.clone().sub(this.hand), far = to.length(), hooked = p.hooks.some((h) => h.state === 'attached' && h.giant === this);
    if (this.stage === 'ride') { // a hook in her brings on the charge. Too near for one, or on her way out of one, she drags on the rope and you catch her
      if (hooked) { this.left = 0; this.seen = 1; }
      const gap = this.slot(p).sub(this.pos), want = p.vel.clone().setY(0).add(gap.multiplyScalar(1.7).clampLength(0, RIDE.speed)); this.soar(hooked ? want.setLength(RIDE.towed) : want, dt); this.face(far < 90 ? to : this.vel, dt, 5);
      const ready = far > RIDE.from[0] && far < RIDE.from[1] && dir(to).negate().dot(dir(p.input?.look || p.forward)) > RIDE.view && this.clear(p.pos) && !p.stun && !p.grabbed && !p.frozen; this.seen = ready ? this.seen + dt : 0;
      if (this.left > 0) return; this.due = ready ? this.due + dt : 0; if (ready && !this.heldOff && this.seen > RIDE.sees) { this.due = 0; this.next('cry', RIDE.cry); this.lead.copy(p.vel); this.emit('battlecry', { point: this.hand }); } else if (this.went > 9) { this.side = -this.side; this.went = 0; }
    } else if (this.stage === 'cry') { // she keeps her distance and lines up, spear down
      this.lead.lerp(p.vel, 1 - Math.exp(-dt * RIDE.follow)); this.vel.copy(this.lead).clampLength(0, RIDE.most); if (this.world.raycast(this.hand, dir(this.vel), 14, OBSTACLE)) this.pos.y += 14 * dt; this.pos.addScaledVector(this.vel, dt); if (this.pos.y < 1) this.pos.y = 1; this.way = dir(to); this.face(to, dt);
      if (this.left <= 0) { if (!this.clear(p.pos)) { if (this.went > RIDE.cry + 0.8) this.away(); return; } this.next('charge', RIDE.lasts); this.emit('charge', { point: this.hand }); }
    } else if (this.stage === 'charge') { // straight at you, as fast as you're moving and `close` on top, so it takes the same time however fast you go. The last moment she can't turn any more, and that's when to get out of the way
      if ((far - TIP) / RIDE.close > RIDE.lock) { this.lead.lerp(p.vel, 1 - Math.exp(-dt * RIDE.follow)); this.lead.clampLength(0, RIDE.most); this.way = turned(this.way, dir(to), RIDE.turn * dt); }
      this.vel.copy(this.lead).addScaledVector(this.way, RIDE.close); if (this.world.raycast(this.hand, dir(this.vel), this.vel.length() * dt + 1, OBSTACLE)) return this.away(); this.pos.addScaledVector(this.vel, dt); if (this.pos.y < 0.5) this.pos.y = 0.5; this.face(this.way, dt, 25);
      if (to.dot(this.way) < -4 || this.left <= 0) this.away();
    } else { const on = flat(this.way); this.soar(dir(on).multiplyScalar(hooked ? RIDE.towed : RIDE.speed * 0.7).setY(hooked ? 3 : 16), dt, hooked ? 5 : 2); if (hooked) this.left = Math.max(this.left, 0.3); this.way = dir(this.vel); this.face(this.vel, dt, 4); if (this.left <= 0) { this.side = -this.side; this.next('ride', RIDE.rest); } } // past you, up and round again
  }
  away() { this.next('away', RIDE.away); this.vel.multiplyScalar(0.6); }

  // Off the horse: it breaks, and she's thrown clear. Off a parry she lies there longer.
  unseat(vel, parried) { this.mounted = false; this.pos.y += 0.47 * S; this.prevPos.copy(this.pos); this.vel.copy(vel).setY(Math.max(vel.y * 0.3, 0) + RIDE.toss); this.pitch = 0; this.thrown = true; this.dazed = parried ? RIDE.dazed : RIDE.downed; this.next('fall'); this.contact = RIDE.gap; this.shift(); }

  // --- on foot ---------------------------------------------------------------------------------
  floor() { const hit = this.world.raycast(this.pos.clone().setY(this.pos.y + 2.2), V(0, -1, 0), 80, OBSTACLE); return hit ? Math.max(0, hit.point.y) : 0; }
  // One step over the ground along `way`, sliding round whatever is in front of her. False if there's nowhere to go.
  step(way, speed, dt) {
    const eye = this.pos.clone().setY(this.pos.y + 1.8); let go = null; for (const a of [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 1.9, -1.9]) { const k = a * this.side, w = V(way.x * Math.cos(k) - way.z * Math.sin(k), 0, way.x * Math.sin(k) + way.z * Math.cos(k)); if (!this.world.raycast(eye, w, 4.5, OBSTACLE)) { go = w; if (Math.abs(a) > 1.2) this.side = k > 0 ? 1 : -1; break; } }
    this.vel.lerp(go ? go.multiplyScalar(speed) : V(), 1 - Math.exp(-dt * 7)).setY(0); const hit = this.vel.lengthSq() > 0.01 && this.world.raycast(eye, dir(this.vel), 1.2 + this.vel.length() * dt, OBSTACLE); if (hit) this.vel.addScaledVector(hit.normal, -Math.min(0, this.vel.dot(hit.normal))); this.pos.addScaledVector(this.vel, dt); return !!go;
  }
  walk(p, dt) {
    const down = this.floor();
    if (this.stage === 'fall' || this.pos.y > down + 0.6) { if (this.stage !== 'fall') { this.dazed = 0; this.next('fall'); } this.vel.y -= GRAVITY * 1.6 * dt; const hit = flat(this.vel).lengthSq() > 1 && this.world.raycast(this.pos.clone().setY(this.pos.y + 1.5), dir(flat(this.vel)), 1.5 + this.vel.length() * dt, OBSTACLE); if (hit) this.vel.addScaledVector(hit.normal, -this.vel.dot(hit.normal)); this.pos.addScaledVector(this.vel, dt); if (this.pos.y <= down) { this.pos.y = down; this.vel.set(0, 0, 0); if (this.dazed) this.emit('thrown', { point: this.pos.clone() }); this.next(this.dazed ? 'down' : 'hunt', this.dazed); } return; }
    this.pos.y = down; const to = p ? p.pos.clone().sub(this.pos) : this.forward.clone(), flatTo = flat(to), far = flatTo.length();
    if (this.stage === 'down') { this.vel.multiplyScalar(0.8); if (this.left <= 0) { this.thrown = false; this.next('hunt', 0.3); } }
    else if (this.stage === 'hunt') {
      if (p && far > 6) this.step(dir(flatTo), RIDE.run, dt); else this.vel.multiplyScalar(0.85); this.face(far > 30 ? this.vel.lengthSq() > 1 ? this.vel : flatTo : flatTo, dt, 7); this.pitch = 0; this.way = this.forward.clone();
      if (p && this.left <= 0 && !this.heldOff && far > 8 && far < RIDE.near && p.pos.y - this.pos.y < RIDE.tall && this.clear(p.pos) && !p.stun && !p.grabbed && !p.frozen) { this.next('cry', RIDE.yell); this.emit('battlecry', { point: this.hand, foot: true }); }
    } else if (this.stage === 'cry') { this.vel.multiplyScalar(0.8); this.way = dir(to.clone().setY(to.y - HAND.foot)); this.face(flatTo, dt, 12); if (this.left <= 0) { this.next('rush', RIDE.rushes); this.emit('charge', { point: this.hand, foot: true }); } }
    else if (this.stage === 'rush') { if (p && far > TIP + RIDE.rush * RIDE.lock) this.way = turned(this.way, dir(to.clone().setY(to.y - HAND.foot)), RIDE.turn * dt); this.face(this.way, dt, 25); const go = this.step(dir(flat(this.way)), RIDE.rush, dt); if (!go || this.left <= 0 || p && flatTo.dot(this.way) < -3) this.next('hunt', RIDE.tired); }
  }
  // Her spear met your axe on the ground: she's thrown back and down.
  floored(way) { this.dazed = RIDE.dazed; this.vel.copy(flat(way)).multiplyScalar(9).setY(5); this.pos.y += 0.7; this.thrown = true; this.next('fall'); this.contact = RIDE.gap; }

  // How near the spear came to you in this step, counting how both of you moved, and how long till its point is there.
  comes(p) {
    const now = this.hand, was = now.clone().add(this.prevPos).sub(this.pos); let near = Infinity; for (let i = 0; i <= 5; i++) { const a = was.clone().lerp(now, i / 5); near = Math.min(near, closestOnSegment(p.prevPos.clone().lerp(p.pos, i / 5), a, a.clone().addScaledVector(this.way, TIP)).distanceTo(p.prevPos.clone().lerp(p.pos, i / 5))); }
    const to = p.pos.clone().sub(this.tip), closing = this.vel.clone().sub(p.vel).dot(this.way), along = to.dot(this.way), wide = to.addScaledVector(this.way, -along).length(); return { near, due: near < RIDE.hit ? 0 : along > 0 && closing > 1 && wide < PARRY.reach ? along / closing : Infinity };
  }

  static spot(rand, from, look) { const f = dir(flat(look || V(0, 0, -1))), a = (rand() - 0.5) * 0.9; return V(from.x + (f.x * Math.cos(a) - f.z * Math.sin(a)) * RIDE.appears, RIDE.high, from.z + (f.x * Math.sin(a) + f.z * Math.cos(a)) * RIDE.appears); }
  settle() {}
  hurtHand() {} hurtKnee() { return false; } hurtEyes() { return false; }
  kill() { this.dead = true; this.go('dead'); this.emit('death'); }
}

// She's knocked off: by a slash on the horse, or by one in time with the spear.
export function unhorse(game, t, parried = t.charging) {
  const p = game.player, point = t.point('body', p.pos).clone(), points = game.payCut(point, t); p.earnRunes(parried ? BURST.kill : undefined); const vel = p.vel.clone().multiplyScalar(0.45).addScaledVector(flat(t.way), parried ? -8 : 6); t.unseat(vel, parried); game.emit('unhorse', { giant: t, point, parried, points, dir: dir(p.vel) });
}
// Every step: her spear against your axes, then against you.
export function checkRides(game) {
  const p = game.player; if (p.grabbed || p.evade || p.frozen) return;
  for (const t of game.giants) {
    if (!t.rides || !t.charging || t.met) { if (t.rides && !t.charging) t.met = t.ready = false; continue; } const { near, due } = t.comes(p); if (!t.ready && inTime({ primed: false }, due)) { t.ready = true; game.emit('parryready', { giant: t, point: t.tip }); } // a slash started now would meet it
    if (parries(p) && due <= PARRY.window) { const point = p.pos.clone().addScaledVector(t.way, -1.2); if (game.swing) game.swing.hit = true; p.aimSlice(point); game.emit('parry', { giant: t, point, way: t.way.clone().negate() }); if (t.mounted) unhorse(game, t, true); else { p.earnRunes(); game.payCut(point, t); t.floored(t.way.clone().negate()); } continue; }
    if (near > RIDE.hit || p.safe || !p.canStun) continue; t.met = true; game.emit('speared', { giant: t, point: p.pos.clone() }); game.knock('spear', t, t.way.clone()); if (t.mounted) t.away(); else { t.vel.multiplyScalar(0.2); t.next('hunt', RIDE.tired); } // on past you, not on top of you
  }
}
