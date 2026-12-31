// The big witch's rules, rough: as tall as a giant, slow, and she has a spell in each hand. Mike: "more and stronger spells. Left hand one spell right hand another. And she covers her neck with a two handed spell when you get close so you have to chop hands".
// Left hand: she raises the dead. She spins away and turns up by where a giant died, holds that hand up for a long, loud while, and he puts himself back together. Mike: she "would have to teleport or fly over", "a long animation so you could kill her while she's doing it", "it needs to have a sound".
// Only taking her head off kills her. Mike: "shouldn't be a one-hit kill, should be a decapitation kill". A slash on the rest of her does nothing, and a star that hits her opens her guard.
// Right hand: nothing yet (`SPELLS.R`). A hand that's cut stays off, and its spell with it. Her neck kills her.
// Kept with the giants. `perched` keeps her out of the count of those in the streets, and `grand` tells her from the laser giants. How she looks is in art/bighex.js, and what's left of the dead in art/remains.js.
import { V, clamp01, dir, flat } from './math.js';
import { Giant } from './giant.js';
import { GRAND, TICK } from './config.js';
import { Witch } from './witch.js';

const S = GRAND.size, SIDES = [['L', -1], ['R', 1]], NECK = V(0, 1.44, 0), OUT = 0.15; // where her neck is, in her own measure (she's 1.8 tall), and how far from the middle of it a hand over it is
// Where a hand is, for her right side, and which way its fingers go.
const HOLD = { rest: { hand: V(0.42, 1.06, -0.16), way: V(0.7, -0.5, -0.5) }, raise: { hand: V(0.36, 1.78, -0.16), way: V(0.15, 1, -0.2) }, open: { hand: V(0.46, 1.5, 0.12), way: V(1, 0.5, 0.3) } };
// What each hand can do. `ready(t)`: whether it could now. A spell for the right hand goes here, with a stage of its own in `cast`.
export const SPELLS = { L: { stage: 'raise', ready: (t) => !!t.dead1() }, R: null };

export class BigWitch extends Giant {
  constructor(city, at, yaw = 0, rand = Math.random, graves = []) {
    super(city, at, yaw, rand, false); this.perched = this.grand = true; this.alert = 100; this.graves = graves; this.grave = null; this.here = 0; this.vel = V(); this.cover = 0; this.hush = 0; this.faced = V(0, 0, -1); this.turned = 0; this.busy = GRAND.first; this.crowd = 0; this.fed = 0; this.opened = 0;
    this.hands = {}; for (const [s, k] of SIDES) this.hands[s] = { at: HOLD.rest.hand.clone().setX(k * HOLD.rest.hand.x), way: HOLD.rest.way.clone().setX(k * HOLD.rest.way.x) }; this.next('come', GRAND.fade); this.shift();
  }
  refresh() { if (this.hands) this.shift(); else super.refresh(); }
  shift() {
    this.cos = Math.cos(this.yaw); this.sin = Math.sin(this.yaw); const at = (x, y, z = 0) => this.out(V(x * S, y * S, z * S)), J = this.joints;
    for (const k in J) J[k] = /^(eyes|mouth|jaw|face)/.test(k) ? at(0, 1.6, -0.1) : /^head/.test(k) ? at(0, 1.8) : k === 'neckSpot' ? at(0, NECK.y, 0.06) : /^neck/.test(k) ? at(0, NECK.y) : /^(knee|calf|heel|toe|ankle)/.test(k) ? at(/L$/.test(k) ? -0.1 : 0.1, 0.24) : /^pelvis/.test(k) ? at(0, 0.94) : at(0, 1.25);
    for (const [s, k] of SIDES) { const h = this.hands[s], a = at(h.at.x, h.at.y, h.at.z); J['shoulder' + s] = at(k * 0.17, 1.375); J['wrist' + s] = a; J['fingers' + s] = this.injured[s] > 0 ? a.clone() : at(...h.at.clone().addScaledVector(h.way, 0.15 / h.way.length()).toArray()); }
    this.shape = [{ bone: 'pelvis', a: at(0, 0.1), b: at(0, 0.8), r: 0.24 * S }, { bone: 'chest', a: at(0, 0.94), b: at(0, 1.3), r: 0.13 * S }, { bone: 'head', a: at(0, 1.56), b: at(0, 1.7), r: 0.1 * S }, ...SIDES.map(([s]) => ({ bone: 'foreArm' + s, a: J['shoulder' + s].clone().lerp(J['wrist' + s], 0.55), b: J['wrist' + s].clone(), r: 0.045 * S }))];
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
  // The palm over her neck follows you round it, but only so fast. With both hands there nothing gets by from any side. With one, only what comes at that side of her neck is stopped.
  get covered() { return !this.dead && this.cover > 0.7 && this.live.length > 0; }
  get coverSide() { const L = this.live; return !L.length || this.cover < 0.4 ? null : L.length === 1 ? L[0] : this.in(this.throat.add(this.faced)).x < 0 ? 'L' : 'R'; }
  guards(from) { return this.covered && (this.live.length > 1 || dir(flat(from.clone().sub(this.throat))).dot(this.faced) > GRAND.side); }
  // How far along the one she's raising is, 0 to 1.
  get raising() { return !this.dead && this.stage === 'raise' ? clamp01(1 - this.left / GRAND.raise) : 0; }
  // The nearest of the dead nobody is raising yet, if that hand is on and there aren't enough walking already.
  dead1() { if (this.injured.L > 0 || this.crowd >= GRAND.most) return null; const open = this.graves.filter((g) => !g.up); return open.length ? open.reduce((a, g) => (g.at.distanceTo(this.pos) < a.at.distanceTo(this.pos) ? g : a)) : null; }

  next(stage, time) { this.stage = stage; this.left = time; }
  tick(player, others, dt = TICK) {
    this.prevPos.copy(this.pos); this.prevYaw = this.yaw; this.t += dt; this.contact = Math.max(0, this.contact - dt); this.bump = Math.max(0, this.bump - dt);
    if (this.dead) { this.deadFor += dt; if (this.deadFor > 4) this.gone = true; return; }
    this.crowd = others.filter((o) => o.raised && !o.dead && !o.grand).length; const p = player && !player.dead ? player : null, hooked = !!p && p.hooks.some((h) => h.state === 'attached' && h.giant === this);
    this.wary(p, dt); this.float(p, dt); this.cast(p, hooked, dt); this.arms(dt); this.shift();
  }
  // You're near, or will be in a moment: hands to her neck. While she's raising the dead she only notices you later, so coming in fast gets you there first.
  wary(p, dt) {
    const d = p ? this.throat.distanceTo(p.pos) : Infinity, deep = this.stage === 'raise', near = !!p && !this.buried && d < (deep ? GRAND.deep : Math.max(GRAND.near, p.vel.length() * GRAND.soon)); this.close = near; this.fed = near ? this.fed + dt : 0;
    if (near) { const want = dir(flat(p.pos.clone().sub(this.throat))), a = Math.atan2(this.faced.x, this.faced.z), b = Math.atan2(want.x, want.z), off = Math.atan2(Math.sin(b - a), Math.cos(b - a)), go = a + Math.sign(off) * Math.min(Math.abs(off), GRAND.follow * dt); this.faced.set(Math.sin(go), 0, Math.cos(go)); }
    this.opened = Math.max(0, this.opened - dt); this.cover = clamp01(this.cover + (near && this.live.length && !this.opened ? 1 : -1) * dt / GRAND.covers);
  }
  float(p, dt) {
    if (p) { const v = (this.stage === 'raise' && this.grave ? this.grave.at : p.pos).clone().sub(this.pos), off = Math.atan2(-v.x, -v.z) - this.yaw, turn = Math.atan2(Math.sin(off), Math.cos(off)); this.yaw += Math.sign(turn) * Math.min(Math.abs(turn), GRAND.turn * dt); }
    const want = V(Math.sin(this.t * 0.5), 0.6 * Math.sin(this.t * 0.8), Math.cos(this.t * 0.37)).multiplyScalar(this.stage === 'raise' ? 0.3 : 1); this.vel.lerp(want, 1 - Math.exp(-dt * 2)); this.pos.addScaledVector(this.vel, dt);
    BigWitch.fits(this.world, this.pos.clone(), (n, deep) => { this.vel.addScaledVector(n, Math.max(0, -this.vel.dot(n))); this.pos.addScaledVector(n, Math.min(deep, 3 * dt)); });
  }
  cast(p, hooked, dt) {
    this.left -= dt; this.busy -= dt; const G = GRAND;
    if (this.stage === 'come') { this.here = clamp01(this.here + dt / G.fade); if (this.here >= 1) { if (this.grave && this.graves.includes(this.grave) && !this.close && !(this.injured.L > 0)) { this.next('raise', G.raise); this.emit('raise', { point: this.grave.at.clone() }); } else { this.grave = null; this.next('wait', G.rest); } } }
    else if (this.stage === 'go') { this.here = clamp01(this.here - dt / G.fade); if (hooked) this.next('come', G.fade); else if (this.here <= 0) this.hop(p); }
    else if (this.stage === 'raise') {
      if (this.close || this.injured.L > 0 || !this.graves.includes(this.grave)) { this.stop(); this.next('wait', G.rest); }
      else if (this.left <= 0) { this.grave.up = true; this.wakes = this.grave; this.grave = null; this.next('wait', G.rest); }
    } else if (!hooked && this.left <= 0 && p && (this.fed > G.fed || !this.close && (this.dead1() || this.busy <= 0 || this.pos.distanceTo(p.pos) > G.far))) { this.next('go', G.fade); this.emit('fade', { point: this.point('chest') }); }
  }
  stop() { if (this.stage === 'raise') this.emit('raisestop', { point: this.point('chest') }); this.grave = null; }
  // Out of sight, she turns up by one of the dead, or else in the sky near you.
  hop(p) {
    const g = this.dead1(); this.grave = g; if (g) this.pos.copy(BigWitch.beside(this.world, this.rand, g.at)); else if (p) this.pos.copy(BigWitch.spot(this.world, this.rand, p.pos, p.input?.look));
    this.prevPos.copy(this.pos); this.vel.set(0, 0, 0); this.busy = GRAND.hop; const to = (g ? g.at : p ? p.pos : this.pos).clone().sub(this.pos); this.yaw = this.prevYaw = Math.atan2(-to.x, -to.z); this.next('come', GRAND.fade); this.emit('appear', { point: this.point('chest') });
  }
  // Eases both hands to what they're doing.
  arms(dt) {
    const k = 1 - Math.exp(-dt * GRAND.quick), face = this.in(this.pos.clone().add(this.faced)), aside = V(-face.z, 0, face.x), u = this.cover;
    for (const [s, x] of SIDES) {
      const h = this.hands[s], P = this.opened > 0 ? HOLD.open : s === 'L' && this.stage === 'raise' ? HOLD.raise : HOLD.rest, at = V(x * P.hand.x, P.hand.y, P.hand.z), way = V(x * P.way.x, P.way.y, P.way.z);
      if (u > 0.05) { const by = aside.dot(V(x, 0, 0)) < 0 ? -1 : 1, m = u * u * (3 - 2 * u), over = NECK.clone().addScaledVector(face, OUT).addScaledVector(aside, by * (this.live.length > 1 ? 0.07 : 0)); over.y -= 0.06; at.lerp(over, m); way.lerp(aside.clone().multiplyScalar(-by * 0.6).setY(1), m); } // crossed over it, fingers up
      h.at.lerp(at, k); h.way.lerp(way, k);
    }
  }
  // Whether all of her fits there. `touch` hears which way is out of whatever is too close, and how far.
  static fits(world, at, touch = null) { let ok = true; for (const y of GRAND.middles) world.collideSphere(at.clone().setY(at.y + y), GRAND.room, (n, deep) => { ok = false; if (touch) touch(n, deep); }); return ok; }
  // As low and as near to him as there's room, with him in plain sight.
  static beside(world, rand, at) {
    let best = null, least = Infinity; const turn = rand() * 6.283; for (const y of [3, 9, 16, 24]) for (const d of [13, 18, 24]) for (let i = 0; i < 10; i++) { const a = turn + i * 0.628, q = V(at.x + Math.sin(a) * d, y, at.z + Math.cos(a) * d), was = q.clone(); if (world.bounds) world.bounds(q, V()); const score = y + d * 0.4 + q.distanceTo(was) * 3; if (score >= least || !BigWitch.fits(world, q) || world.blocked(q.clone().setY(q.y + 1.4 * S), at.clone().setY(5))) continue; least = score; best = q; }
    return best || at.clone().setY(30);
  }
  static spot(world, rand, from, look = null) { const at = Witch.spot(world, rand, from, look); while (!BigWitch.fits(world, at) && at.y < 90) at.y += 3; return at; }

  // --- being cut -------------------------------------------------------------------------------
  settle() {}
  hurtHand(s) { this.injured[s] = Infinity; this.severed[s] = true; if (s === 'L') { this.stop(); if (this.stage === 'raise') this.next('wait', GRAND.rest); } }
  // A star got to her, sent back or one that strayed: her arms fly open and whatever she was doing stops.
  knockOpen(way) { this.opened = GRAND.open; this.cover = 0; this.vel.addScaledVector(way, 5); if (this.stage === 'raise') { this.stop(); this.next('wait', GRAND.rest); } this.emit('opened', { point: this.point('chest') }); }
  hurtKnee() { return false; }
  kill() { this.stop(); this.dead = true; this.go('dead'); this.emit('death'); }
}

// Where the dead are, every step, and what she does with them.
export function bury(game, t) { if (t.perched || t.beast || t.raised) return; /* once each */ game.graves.push({ at: t.pos.clone().setY(0), yaw: t.yaw, kind: t.kind, warrior: t.warrior, left: GRAND.lies, up: false }); if (game.graves.length > GRAND.keeps) game.graves.splice(game.graves.findIndex((g) => !game.giants.some((w) => w.grave === g)), 1); }
export function wake(game) {
  for (const t of game.giants) if (t.wakes) { const g = t.wakes; t.wakes = null; const o = new Giant(game.city, g.at, g.yaw, game.rand, g.warrior, g.kind); o.helmet = false; for (const k in o.armor) o.armor[k] = false; o.raised = true; o.alert = 100; o.lure = game.player.pos; game.giants.push(o); game.graves.splice(game.graves.indexOf(g), 1); game.emit('spawn', { giant: o }); game.emit('raised', { giant: o, by: t, point: o.point('chest') }); }
  for (const g of game.graves) if (!game.giants.some((t) => t.grave === g)) g.left -= TICK; if (game.graves.some((g) => g.left <= 0)) game.graves = game.graves.filter((g) => g.left > 0); for (const t of game.giants) if (t.grand) t.graves = game.graves;
}
