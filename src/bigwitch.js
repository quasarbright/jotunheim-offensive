// The big witch's rules, rough: as tall as a giant, slow, and she has a spell in each hand. Mike: "more and stronger spells. Left hand one spell right hand another".
// Left hand: she raises the dead. She spins away and turns up by where a giant died, holds that hand up for a long, loud while, and he puts himself back together. Mike: she "would have to teleport or fly over", "a long animation so you could kill her while she's doing it", "it needs to have a sound".
// Only taking her head off kills her. Mike: "shouldn't be a one-hit kill, should be a decapitation kill". A slash on the rest of her does nothing, and a star that hits her stuns her.
// Come close and she claws at you with either hand she still has. Mike: "the witch blocking her neck is kind of boring. Instead, it should like claw at you or something", "shouldn't be parryable, it should just destroy her hand if you time it".
// Her right hand has no spell, only claws. Mike turned the big freezing star down on 12-31. A hand that's cut stays off, and its spell with it. Her neck kills her.
// Kept with the giants. `perched` keeps her out of the count of those in the streets, and `grand` tells her from the laser giants. How she looks is in art/bighex.js, and what's left of the dead in art/remains.js.
import { V, clamp01, dir, flat } from './math.js';
import { Giant } from './giant.js';
import { GRAND, TICK } from './config.js';
import { Witch } from './witch.js';

const S = GRAND.size, SIDES = [['L', -1], ['R', 1]], NECK = V(0, 1.5, 0), K = GRAND.claw; // where her neck is, in her own measure (she's 1.8 tall)
// She has three looks (art/queens.js), a different one each time she comes, all with the same rules. Mike: "I actually kind of like all of these".
export const LOOKS = ['glacier', 'sun', 'dead'];
// Where a hand is, for her right side, and which way its fingers go. It's her real hand, the one you cut, so each look has its own.
const open = { hand: V(0.66, 1.46, 0.1), way: V(1, 0.5, 0.3) };
export const HOLD = {
  glacier: { rest: { hand: V(0.76, 1.1, -0.16), way: V(0.8, 0.1, -0.6) }, raise: { hand: V(0.54, 1.86, -0.2), way: V(0.12, 1, -0.2) }, open },
  sun: { rest: { hand: V(0.6, 0.92, -0.2), way: V(0.45, -0.55, -0.75) }, raise: { hand: V(0.54, 1.86, -0.2), way: V(0.12, 1, -0.2) }, open },
  dead: { rest: { hand: V(0.56, 0.68, -0.34), way: V(0.25, -0.75, -0.65) }, raise: { hand: V(0.92, 1.74, -0.24), way: V(0.3, 1, -0.25) }, open },
};
// What each hand can do. `ready(t)`: whether it could now. A spell for the right hand goes here, with a stage of its own in `cast`.
export const SPELLS = { L: { stage: 'raise', ready: (t) => !!t.dead1() }, R: null };

export class BigWitch extends Giant {
  constructor(city, at, yaw = 0, rand = Math.random, graves = [], guise = LOOKS[0]) {
    super(city, at, yaw, rand, false); this.perched = this.grand = true; this.alert = 100; this.graves = graves; this.grave = null; this.group = []; this.here = 0; this.vel = V(); this.claw = null; this.clawIn = 0.5; this.busy = GRAND.first; this.crowd = 0; this.fed = 0; this.dazed = 0;
    this.guise = guise; const { rest } = HOLD[guise]; this.hands = {}; for (const [s, k] of SIDES) this.hands[s] = { at: rest.hand.clone().setX(k * rest.hand.x), way: rest.way.clone().setX(k * rest.way.x) }; this.next('come', GRAND.fade); this.shift();
  }
  refresh() { if (this.hands) this.shift(); else super.refresh(); }
  shift() {
    this.cos = Math.cos(this.yaw); this.sin = Math.sin(this.yaw); const at = (x, y, z = 0) => this.out(V(x * S, y * S, z * S)), J = this.joints;
    for (const k in J) J[k] = /^(eyes|mouth|jaw|face)/.test(k) ? at(0, 1.65, -0.1) : /^head/.test(k) ? at(0, 1.85) : k === 'neckSpot' ? at(0, NECK.y, 0.06) : /^neck/.test(k) ? at(0, NECK.y) : /^(knee|calf|heel|toe|ankle)/.test(k) ? at(/L$/.test(k) ? -0.1 : 0.1, 0.24) : /^pelvis/.test(k) ? at(0, 0.94) : at(0, 1.25);
    for (const [s, k] of SIDES) { const h = this.hands[s], a = at(h.at.x, h.at.y, h.at.z); J['shoulder' + s] = at(k * 0.17, 1.375); J['wrist' + s] = a; J['fingers' + s] = this.injured[s] > 0 ? a.clone() : at(...h.at.clone().addScaledVector(h.way, 0.26 / h.way.length()).toArray()); }
    this.shape = [{ bone: 'pelvis', a: at(0, -0.6, 0.06), b: at(0, 0.3), r: 0.4 * S }, { bone: 'hips', a: at(0, 0.3), b: at(0, 0.62), r: 0.26 * S }, { bone: 'chest', a: at(0, 0.94), b: at(0, 1.3), r: 0.13 * S }, { bone: 'head', a: at(0, 1.62), b: at(0, 1.76), r: 0.1 * S }, ...SIDES.map(([s]) => ({ bone: 'foreArm' + s, a: J['shoulder' + s].clone().lerp(J['wrist' + s], 0.55), b: J['wrist' + s].clone(), r: 0.045 * S }))];
  }
  capsules() { return this.dead || this.buried ? [] : this.shape; }
  decks() { return []; }
  covers() { return false; }
  get buried() { return this.here < 0.2; }
  get eyeOpen() { return false; }
  get whole() { return true; }
  get coming() { return false; }
  get stomping() { return null; }
  get live() { return ['L', 'R'].filter((s) => !(this.injured[s] > 0)); }
  get covered() { return false; }
  get coverSide() { return null; }
  guards() { return false; }
  // The hand that's sweeping at you now, or about to.
  get clawing() { const c = this.claw; return !this.dead && c && c.t >= K.wind && c.t < K.wind + K.sweep ? c.side : null; }
  get reaching() { const c = this.claw; return !this.dead && c && c.t >= K.wind - 0.2 && c.t < K.wind + K.sweep ? c.side : null; }
  // How far along the ones she's raising are, 0 to 1.
  get raising() { return !this.dead && this.stage === 'raise' ? clamp01(1 - this.left / GRAND.raise) : 0; }
  // The nearest of the dead nobody is raising yet, if that hand is on and there aren't enough walking already.
  dead1() { if (this.injured.L > 0 || this.crowd >= GRAND.most) return null; const open = this.graves.filter((g) => !g.up); return open.length ? open.reduce((a, g) => (g.at.distanceTo(this.pos) < a.at.distanceTo(this.pos) ? g : a)) : null; }

  next(stage, time) { this.stage = stage; this.left = time; if (stage === 'raise') this.gather(); }
  // One chant raises as many of them as there's room for, the nearest to the one she came to first, wherever they lie.
  gather() { const at = this.grave.at, rest = this.graves.filter((g) => !g.up && g !== this.grave).sort((a, b) => a.at.distanceTo(at) - b.at.distanceTo(at)); this.group = [this.grave, ...rest].slice(0, Math.max(1, GRAND.most - this.crowd)); }
  tick(player, others, dt = TICK) {
    this.prevPos.copy(this.pos); this.prevYaw = this.yaw; this.t += dt; this.contact = Math.max(0, this.contact - dt); this.bump = Math.max(0, this.bump - dt);
    if (this.dead) { this.deadFor += dt; if (this.deadFor > 4) this.gone = true; return; }
    this.own = others.filter((o) => o.by === this && !o.dead); this.crowd = others.filter((o) => o.raised && !o.dead && !o.grand).length; const p = player && !player.dead ? player : null, hooked = !!p && p.hooks.some((h) => h.state === 'attached' && h.giant === this);
    this.scratch(p, dt); this.float(p, dt); this.cast(p, hooked, dt); this.arms(dt); this.shift();
  }
  // You're near, or will be by the time her hand comes round: she claws at you. With the hand on your side, but not the one she's raising somebody with if she has another. If it's all she has, he falls down again.
  scratch(p, dt) {
    this.dazed = Math.max(0, this.dazed - dt); this.clawIn -= dt; const d = p ? this.throat.distanceTo(p.pos) : Infinity, near = !!p && !this.buried && d < GRAND.near; this.fed = near ? this.fed + dt : 0;
    if (this.claw) { const c = this.claw, was = c.t; c.t += dt; if (p && c.t < K.wind) c.at = this.in(p.pos.clone().addScaledVector(p.vel, Math.min(0.12, K.wind - c.t))).divideScalar(S); if (was < K.wind && c.t >= K.wind) this.emit('claw', { point: this.hand(c.side) }); if (this.injured[c.side] > 0 || this.dazed) this.claw = null; else if (c.t > K.wind + K.sweep + K.done) this.claw = null; if (!this.claw) this.clawIn = K.rest; return; }
    if (!p || this.here < 0.8 || this.dazed || this.clawIn > 0 || !this.live.length || p.grabbed || p.stun) return; const soon = this.throat.distanceTo(p.pos.clone().addScaledVector(p.vel, K.wind + K.sweep * 0.4)); if (Math.min(soon, d) > K.from) return;
    const at = this.in(p.pos), flat2 = at.clone().sub(NECK.clone().multiplyScalar(S)).setY(0); if (flat2.length() > 0.5 && -flat2.z / flat2.length() < K.front) return;
    const busy = this.stage === 'raise' ? 'L' : null, free = this.live.filter((s) => s !== busy), list = free.length ? free : this.live, side = list.length > 1 ? (at.x < 0 ? 'L' : 'R') : list[0]; if (side === busy) { this.stop(); this.next('wait', GRAND.rest); }
    this.claw = { side, t: 0, at: at.divideScalar(S), hit: false }; this.emit('clawready', { point: this.hand(side) });
  }
  float(p, dt) {
    if (p) { const v = (this.stage === 'raise' && this.grave ? this.grave.at : p.pos).clone().sub(this.pos), off = Math.atan2(-v.x, -v.z) - this.yaw, turn = Math.atan2(Math.sin(off), Math.cos(off)); this.yaw += Math.sign(turn) * Math.min(Math.abs(turn), GRAND.turn * dt); }
    const want = V(Math.sin(this.t * 0.5), 0.6 * Math.sin(this.t * 0.8), Math.cos(this.t * 0.37)).multiplyScalar(this.stage === 'raise' ? 0.3 : 1); this.vel.lerp(want, 1 - Math.exp(-dt * 2)); this.pos.addScaledVector(this.vel, dt);
    BigWitch.fits(this.world, this.pos.clone(), (n, deep) => { this.vel.addScaledVector(n, Math.max(0, -this.vel.dot(n))); this.pos.addScaledVector(n, Math.min(deep, 3 * dt)); });
  }
  cast(p, hooked, dt) {
    this.left -= dt; this.busy -= dt; const G = GRAND;
    if (this.stage === 'come') { this.here = clamp01(this.here + dt / G.fade); if (this.here >= 1) { if (this.grave && this.graves.includes(this.grave) && !(this.injured.L > 0)) { this.next('raise', G.raise); this.emit('raise', { point: this.grave.at.clone() }); } else { this.grave = null; this.next('wait', G.rest); } } }
    else if (this.stage === 'go') { this.here = clamp01(this.here - dt / G.fade); if (hooked) this.next('come', G.fade); else if (this.here <= 0) this.hop(p); }
    else if (this.stage === 'raise') {
      if (this.injured.L > 0 || !this.graves.includes(this.grave)) { this.stop(); this.next('wait', G.rest); }
      else if (this.left <= 0) { this.wakes = this.group.filter((g) => this.graves.includes(g)); for (const g of this.wakes) g.up = true; this.grave = null; this.group = []; this.next('wait', G.rest); }
    } else if (!hooked && this.left <= 0 && p && !this.claw && (this.fed > G.fed || (this.dead1() || this.busy <= 0 || this.pos.distanceTo(p.pos) > G.far))) { this.next('go', G.fade); this.emit('fade', { point: this.point('chest') }); }
  }
  stop() { if (this.stage === 'raise') this.emit('raisestop', { point: this.point('chest') }); this.grave = null; this.group = []; }
  // Out of sight, she turns up by one of the dead, or else in the sky near you.
  hop(p) {
    const g = this.dead1(); this.grave = g; if (g) this.pos.copy(BigWitch.beside(this.world, this.rand, g.at, p?.pos)); else if (p) this.pos.copy(BigWitch.spot(this.world, this.rand, p.pos, p.input?.look));
    this.prevPos.copy(this.pos); this.vel.set(0, 0, 0); this.busy = GRAND.hop; const to = (g ? g.at : p ? p.pos : this.pos).clone().sub(this.pos); this.yaw = this.prevYaw = Math.atan2(-to.x, -to.z); this.next('come', GRAND.fade); this.emit('appear', { point: this.point('chest') });
  }
  // Eases both hands to what they're doing.
  arms(dt) {
    for (const [s, x] of SIDES) {
      const h = this.hands[s], c = this.claw?.side === s ? this.claw : null, H = HOLD[this.guise], P = this.dazed > 0 ? H.open : s === 'L' && this.stage === 'raise' && !c ? H.raise : H.rest, at = V(x * P.hand.x, P.hand.y, P.hand.z), way = V(x * P.way.x, P.way.y, P.way.z); let k = 1 - Math.exp(-dt * GRAND.quick);
      if (c) { // back and up on her own side, then right through where you are and out the other way
        const sh = V(x * 0.17, 1.375, 0), to = c.at.clone().sub(sh), out = dir(to), across = V(-out.z, 0, out.x).multiplyScalar(-x * Math.sign(-out.z || 1)); if (across.lengthSq() < 0.01) across.set(-x, 0, 0); across.normalize();
        const u = clamp01((c.t - K.wind) / K.sweep), a = -1.5 + 2.7 * u, far = Math.min(K.long, Math.max(0.3, to.length())); at.copy(sh).addScaledVector(out, far * Math.cos(a * (a > 0 ? 0.4 : 0.75))).addScaledVector(across, far * Math.sin(a) * (a > 0 ? 0.72 : 0.9)).add(V(0, 0.22 * (1 - u) - 0.12 * u, 0)); way.copy(out).addScaledVector(across, 0.5 * u).add(V(0, 0.7 * (1 - u), 0)); if (c.t < K.wind) { at.lerp(V(x * 0.5, 1.72, 0.1), 0.6); k = 1 - Math.exp(-dt * 11); } else k = 1 - Math.exp(-dt * 45);
      }
      h.at.lerp(at, k); h.way.lerp(way, k);
    }
  }
  // Whether all of her fits there. `touch` hears which way is out of whatever is too close, and how far.
  // The lower ones are wider, for her skirt.
  static fits(world, at, touch = null) { let ok = true; for (const [y, wide] of GRAND.room) world.collideSphere(at.clone().setY(at.y + y), wide, (n, deep) => { ok = false; if (touch) touch(n, deep); }); return ok; }
  // As low and as near to him as there's room, with him in plain sight. Not right on top of the hero (`from`).
  static beside(world, rand, at, from = null) {
    let best = null, least = Infinity; const turn = rand() * 6.283; for (const y of GRAND.low) for (const d of [13, 18, 24]) for (let i = 0; i < 10; i++) { const a = turn + i * 0.628, q = V(at.x + Math.sin(a) * d, y, at.z + Math.cos(a) * d), was = q.clone(); if (world.bounds) world.bounds(q, V()); const score = y + d * 0.4 + q.distanceTo(was) * 3; if (score >= least || from && q.clone().setY(q.y + 0.8 * S).distanceTo(from) < GRAND.off || !BigWitch.fits(world, q) || world.blocked(q.clone().setY(q.y + 1.4 * S), at.clone().setY(5))) continue; least = score; best = q; }
    return best || at.clone().setY(30);
  }
  static spot(world, rand, from, look = null) { const at = Witch.spot(world, rand, from, look); while (!BigWitch.fits(world, at) && at.y < 90) at.y += 3; return at; }

  // --- being cut -------------------------------------------------------------------------------
  settle() {}
  hurtHand(s) { this.injured[s] = Infinity; this.severed[s] = true; if (s === 'L') { this.stop(); if (this.stage === 'raise') this.next('wait', GRAND.rest); } }
  // A star got to her, sent back or one that strayed: her arms fly open and whatever she was doing stops.
  daze(way) { this.dazed = GRAND.daze; this.claw = null; this.vel.addScaledVector(way, 5); if (this.stage === 'raise') { this.stop(); this.next('wait', GRAND.rest); } this.emit('dazzled', { point: this.point('chest') }); }
  hurtKnee() { return false; }
  kill() { this.stop(); this.dead = true; this.go('dead'); this.emit('death'); }
}

// How many she raised are still walking.
export const hers = (game, t) => game.giants.filter((o) => o.by === t && !o.dead).length;
// Where the dead are, every step, and what she does with them. Once her head is off, all she raised fall to bits, the nearest first.
export function bury(game, t) { if (t.perched || t.beast || t.raised) return; /* once each */ game.graves.push({ at: t.pos.clone().setY(0), yaw: t.yaw, kind: t.kind, warrior: t.warrior, left: GRAND.lies, up: false }); if (game.graves.length > GRAND.keeps) game.graves.splice(game.graves.findIndex((g) => !game.giants.some((w) => w.group?.includes(g))), 1); }
export function wake(game) {
  for (const t of game.giants) if (t.wakes) { const all = t.wakes; t.wakes = null; all.forEach((g, nth) => { const o = new Giant(game.city, g.at, g.yaw, game.rand, g.warrior, g.kind); o.helmet = false; for (const k in o.armor) o.armor[k] = false; o.raised = true; o.by = t; o.alert = 100; o.lure = game.player.pos; game.giants.push(o); game.graves.splice(game.graves.indexOf(g), 1); game.emit('spawn', { giant: o }); game.emit('raised', { giant: o, by: t, nth, point: o.point('chest') }); }); }
  for (const t of game.giants) if (t.raised && !t.dead && t.by?.dead) { t.crumbles ??= GRAND.crumble[0] + t.pos.distanceTo(t.by.pos) / GRAND.crumble[1]; if ((t.crumbles -= TICK) <= 0) { t.kill(); t.rank = 'crumbled'; game.emit('crumble', { giant: t, point: t.point('chest') }); } }
  for (const g of game.graves) if (!game.giants.some((t) => t.grave === g || t.group?.includes(g))) g.left -= TICK; if (game.graves.some((g) => g.left <= 0)) game.graves = game.graves.filter((g) => g.left > 0); for (const t of game.giants) if (t.grand) t.graves = game.graves;
}
