// The big witch's rules, rough: as tall as a giant, slow, and she has a spell in each hand. Mike: "more and stronger spells. Left hand one spell right hand another".
// Left hand: she raises the dead. The queen of the dead turns up by where they died and stays, holds that hand up for a long, loud while, and he puts himself back together. Mike: she "would have to teleport or fly over", "a long animation so you could kill her while she's doing it", "it needs to have a sound".
// Only taking her head off kills her. Mike: "shouldn't be a one-hit kill, should be a decapitation kill". A slash on the rest of her does nothing, unless something sent back hits her: that kills her in one. Another witch's star or blast that strays into her kills her too if it's her neck, takes a hand off, and anywhere else stuns her (`byFriend` in parry.js).
// Come close and she claws at you with either hand she still has. Mike: "the witch blocking her neck is kind of boring. Instead, it should like claw at you or something", "it should just destroy her hand if you time it". It works like a warrior's bare hand (GIANT.strike in config.js): a star and a ting say when, and a slash then takes the hand off and goes on. Mike, 2027-01-01: "The witch hand attack should also have a twinkle for the parry thing, but it should be like a bare hand situation".
// Each look has its own, and only the queen of the dead raises anybody now. They have magic of their own, out of whichever hand they have left, and the winter sun's is in the fan behind her head (icicles.js). Mike, 2027-01-01: "glacier shoots ice trackers", then "Not more at once. Just more often", and "Skeleton raises the dead and only appears while doing so".
// The glacier throws the small witch's star, and each flies, breaks and is sent back by the same rules (witch.js). She doesn't wait for one to be gone before the next. Mike: "glacier should be able to shoot another while the first one is still out". The queen of the dead comes once somebody lies dead to raise, and then she's there till you kill her (tether.js).
// A hand that's cut stays off. Mike turned one big freezing star down on 12-31. Her neck kills her.
// Kept with the giants. `perched` keeps her out of the count of those in the streets, and `grand` tells her from the laser giants. How she looks is in art/bighex.js, and what's left of the dead in art/remains.js.
import { V, clamp01, dir, flat } from './math.js';
import { Giant, reach } from './giant.js';
import { left } from './cuts.js';
import { BEHIND, GIANT, GRAND, HEX, HUNT, TETHER, TICK } from './config.js';
import { GOWNS, Witch, inGown } from './witch.js';
import { wanted } from './graves.js';
import { follows, mind, roomOf, steer } from './tether.js';
import { MANY, loose, comes, warns, follows as tracks } from './icicles.js';
import { meetsHand } from './parry.js';

const S = GRAND.size, SIDES = [['L', -1], ['R', 1]], NECK = V(0, 1.5, 0), K = GRAND.claw; // where her neck is, in her own measure (she's 1.8 tall)
// She has three looks (art/queens.js), a different one each time she comes. Mike: "I actually kind of like all of these".
export const LOOKS = ['glacier', 'sun', 'dead'];
// Where a hand is, for her right side, and which way its fingers go. It's her real hand, the one you cut, so each look has its own.
const open = { hand: V(0.66, 1.46, 0.1), way: V(1, 0.5, 0.3) };
const PUSH = { hand: V(0.4, 1.3, -0.52), way: V(0.12, 0.25, -1) };
export const SHOULDER = V(0.18, 1.375, 0), POLE = V(1, -0.6, 0.2); // where her arms begin, and which way her elbows point
export const HOLD = {
  glacier: { elbow: V(0.45, 1.24, 0.03), rest: { hand: V(0.76, 1.1, -0.16), way: V(0.8, 0.1, -0.6) }, raise: { hand: V(0.54, 1.86, -0.2), way: V(0.12, 1, -0.2) }, hurl: { hand: V(0.5, 1.36, -0.5), way: V(0, 0.1, -1) }, open },
  sun: { elbow: V(0.42, 1.16, 0.05), rest: { hand: V(0.6, 0.92, -0.2), way: V(0.45, -0.55, -0.75) }, raise: { hand: V(0.54, 1.86, -0.2), way: V(0.12, 1, -0.2) }, open },
  dead: { elbow: V(0.4, 1.08, -0.04), rest: { hand: V(0.56, 0.68, -0.34), way: V(0.25, -0.75, -0.65) }, raise: { hand: V(0.92, 1.74, -0.24), way: V(0.3, 1, -0.25) }, open },
};
// What each look does. `hands`: the hands her magic comes out of, the first one she still has. `throws`: ice trackers. `shoots`: icicles. `raises`: the dead. `haunts`: she only comes once there's somebody to raise, and then she stays.
export const MAGIC = { glacier: { hands: ['L', 'R'], throws: true }, sun: { hands: [], shoots: true }, dead: { hands: ['L', 'R'], raises: true, haunts: true } };

export class BigWitch extends Giant {
  constructor(city, at, yaw = 0, rand = Math.random, graves = [], guise = LOOKS[0]) {
    super(city, at, yaw, rand, false); this.perched = this.grand = true; this.alert = 100; this.graves = graves; this.grave = null; this.group = []; this.here = 0; this.vel = V(); this.claw = null; this.clawIn = 0.5; this.busy = GRAND.first; this.own = []; this.down = []; this.waited = 0; this.fed = 0; this.dazed = 0;
    this.stars = []; this.now = null; this.shards = []; this.shot = 0; this.gather = this.beat = this.unseen = this.due = 0; this.heldOff = false; this.hand1 = 'L'; this.magic = MAGIC[guise]; if (!this.magic.raises) this.busy = GRAND.hop * 2;
    this.guise = guise; const { rest } = HOLD[guise]; this.hands = {}; for (const [s, k] of SIDES) this.hands[s] = { at: rest.hand.clone().setX(k * rest.hand.x), way: rest.way.clone().setX(k * rest.way.x) }; if (this.magic.haunts) this.next('away', 0); else this.next('come', GRAND.fade); this.shift();
  }
  refresh() { if (this.hands) this.shift(); else super.refresh(); }
  shift() {
    this.cos = Math.cos(this.yaw); this.sin = Math.sin(this.yaw); const at = (x, y, z = 0) => this.out(V(x * S, y * S, z * S)), J = this.joints;
    for (const k in J) J[k] = /^(eyes|mouth|jaw|face)/.test(k) ? at(0, 1.65, -0.1) : /^head/.test(k) ? at(0, 1.85) : k === 'neckSpot' ? at(0, NECK.y, 0.06) : /^neck/.test(k) ? at(0, NECK.y) : /^(knee|calf|heel|toe|ankle)/.test(k) ? at(/L$/.test(k) ? -0.1 : 0.1, 0.24) : /^pelvis/.test(k) ? at(0, 0.94) : at(0, 1.25);
    for (const [s, k] of SIDES) { const h = this.hands[s], a = at(h.at.x, h.at.y, h.at.z); J['shoulder' + s] = at(k * SHOULDER.x, SHOULDER.y); J['wrist' + s] = a; { const { elbow, rest } = HOLD[this.guise], e = reach(V(k * SHOULDER.x, SHOULDER.y, 0), h.at, SHOULDER.distanceTo(elbow), elbow.distanceTo(rest.hand), POLE.clone().setX(k * POLE.x)).mid; J['elbow' + s] = at(e.x, e.y, e.z); } /* as her arms are drawn, so a cut goes through them there */ J['fingers' + s] = this.injured[s] > 0 ? a.clone() : at(...h.at.clone().addScaledVector(h.way, 0.26 / h.way.length()).toArray()); }
    this.shape = [{ bone: 'pelvis', a: at(0, -0.6, 0.06), b: at(0, 0.3), r: 0.4 * S }, { bone: 'hips', a: at(0, 0.3), b: at(0, 0.62), r: 0.26 * S }, { bone: 'chest', a: at(0, 0.94), b: at(0, 1.3), r: 0.13 * S }, { bone: 'head', a: at(0, 1.62), b: at(0, 1.76), r: 0.1 * S }, ...SIDES.map(([s]) => ({ bone: 'foreArm' + s, a: J['shoulder' + s].clone().lerp(J['wrist' + s], 0.55), b: J['wrist' + s].clone(), r: 0.045 * S }))];
  }
  capsules() { return this.dead || this.buried ? [] : this.severed.L || this.severed.R ? left(this, this.shape) : this.shape; }
  skirted(a, b, wide = 0) { return inGown(this, GOWNS[this.guise], S, a, b, wide); }
  decks() { return []; }
  covers() { return false; }
  get buried() { return this.here < 0.2; }
  get eyeOpen() { return false; }
  get whole() { return true; }
  // The star the rules are on now (`now`), or else the one that's nearest to you. Setting it to null takes that one out of the air, and a new one joins the rest.
  get spell() { if (this.now) return this.now; let best = null; for (const s of this.stars) if (!best || best.back && !s.back || best.back === s.back && s.far < best.far) best = s; return best; }
  set spell(s) { if (s) { if (!this.stars.includes(s)) this.stars.push(s); return; } const old = this.spell; this.stars = this.stars.filter((o) => o !== old); this.now = null; }
  get coming() { return !this.dead && !!this.spell && !this.spell.back; }
  get casting() { return !this.dead && (this.stage === 'gather' || this.stage === 'throw' || this.coming || this.stage === 'shine' || this.stage === 'loose' || this.shards.length > 0); }
  // How far along lighting her fan is, 0 to 1, and how much of it has grown back.
  get shining() { return this.dead ? 0 : this.stage === 'shine' ? clamp01(1 - this.left / GRAND.sun.build) : this.stage === 'loose' ? 1 : 0; }
  get grown() { return this.stage === 'bare' ? clamp01(1 - this.left / GRAND.sun.grow) : this.stage === 'loose' ? 0 : 1; }
  get blast() { return MANY; }
  // Where the danger is, for the mark at the edge of the picture.
  get threat() { if (this.dead || !this.magic.shoots) return null; const p = this.prey, on = p && comes(this, p); return on ? on.pos : this.shining > 0 ? this.point('headTop') : null; }
  // The hand her magic comes out of now: the one she began with, or else the first one she still has.
  get caster() { return this.busyHand || this.magic.hands.find((s) => !(this.injured[s] > 0)) || null; }
  get busyHand() { return ['raise', 'gather', 'throw'].includes(this.stage) && !(this.injured[this.hand1] > 0) ? this.hand1 : null; }
  get held() { return this.hand(this.hand1).lerp(this.joints['fingers' + this.hand1], 0.9).addScaledVector(this.forward, 1.2); } // the star over her palm
  get stomping() { return null; }
  get live() { return ['L', 'R'].filter((s) => !(this.injured[s] > 0)); }
  get covered() { return false; }
  get coverSide() { return null; }
  guards() { return false; }
  // The hand that's sweeping at you now, or about to.
  get clawing() { const c = this.claw; return !this.dead && c && c.t >= K.wind && c.t < K.wind + K.sweep ? c.side : null; }
  // How long till her claws get to you (s), and whether a slash right now meets them, for the star on that hand. The same times as a warrior's.
  get clawDue() { const c = this.claw; return c && !c.hit && !this.dead && !(this.injured[c.side] > 0) ? K.wind + K.lands - c.t : Infinity; }
  get chops() { return !!this.claw?.ready && Number.isFinite(this.clawDue); }
  get reaching() { const c = this.claw; return !this.dead && c && c.t >= K.wind - 0.2 && c.t < K.wind + K.sweep ? c.side : null; }
  // How far along the ones she's raising are, 0 to 1.
  get raising() { return !this.dead && this.stage === 'raise' ? clamp01(1 - this.left / GRAND.raise) : 0; }
  // Once she's there the queen of the dead never leaves, and neither does one that was raised (tether.js).
  get stays() { return !!this.magic.haunts || !!this.by; }
  // Those of the dead she wants most (graves.js), as many as she has room for, if a hand is on. Near her, unless she's still to come.
  picks(at = this.stage === 'away' ? null : this.pos) { return this.magic.raises && this.caster && roomOf(this) > 0 ? wanted(this.graves, roomOf(this), this, at) : []; }
  dead1() { return this.picks()[0] || null; }
  // She waits till there are enough of them for a whole group, or as long as she can stand it. Mike: "up to 3 at once".
  enough(dt) { const n = this.picks().length; this.waited = n ? this.waited + dt : 0; return n && n >= roomOf(this) || n > 0 && this.waited > GRAND.patience; }

  next(stage, time) { if (stage === 'raise' || stage === 'gather') this.hand1 = this.magic.hands.find((s) => !(this.injured[s] > 0)) || 'L'; this.stage = stage; this.left = time; if (stage === 'raise') this.muster(); }
  // One chant raises all of them, with the one she came to among them.
  muster() { this.group = [this.grave, ...wanted(this.graves, roomOf(this), this, this.grave.at).filter((g) => g !== this.grave)].slice(0, roomOf(this)); }
  tick(player, others, dt = TICK) {
    this.prevPos.copy(this.pos); this.prevYaw = this.yaw; this.t += dt; this.contact = Math.max(0, this.contact - dt); this.bump = Math.max(0, this.bump - dt);
    if (this.dead) { this.deadFor += dt; if (this.deadFor > 4) this.gone = true; return; }
    mind(this, others); this.others = others; if (this.stays) this.busy = Math.max(this.busy, 1); const p = player && !player.dead ? player : null, hooked = !!p && p.hooks.some((h) => h.state === 'attached' && h.giant === this); this.prey = p; if (this.magic.shoots) tracks(this, p, dt);
    for (const s of [...this.stars]) { this.now = s; this.fly(p, dt); } this.now = null; this.lookAhead(p, dt); this.scratch(p, dt); this.float(p, dt); this.cast(p, hooked, dt); this.arms(dt); this.shift(); this.others = null;
  }
  // You're near, or will be by the time her hand comes round: she claws at you. With the hand on your side, but not the one she's raising somebody with if she has another. If it's all she has, he falls down again.
  scratch(p, dt) {
    this.dazed = Math.max(0, this.dazed - dt); this.clawIn -= dt; const d = p ? this.throat.distanceTo(p.pos) : Infinity, near = !!p && !this.buried && d < GRAND.near; this.fed = near ? this.fed + dt : 0;
    if (this.claw) { const c = this.claw, was = c.t; c.t += dt; if (p && c.t < K.wind) c.at = this.in(this.predict(p, K.wind + K.lands - c.t, 0.5)).divideScalar(S); /* where you'll be as it gets there */ if (was < K.wind && c.t >= K.wind) this.emit('claw', { point: this.hand(c.side) }); c.ready = !!p && !this.dazed && meetsHand(p, this.clawDue); if (c.ready && !c.told) { c.told = true; this.emit('parryready', { point: this.hand(c.side) }); } if (this.injured[c.side] > 0 || this.dazed) this.claw = null; else if (c.t > K.wind + K.sweep + K.done) this.claw = null; if (!this.claw) this.clawIn = K.rest; return; }
    if (!p || this.here < 0.8 || this.dazed || this.clawIn > 0 || this.stage === 'bare' || !this.live.length || p.grabbed || p.stun) return; const all = K.wind + K.lands, soon = this.arrives(p); if (soon === null || soon > all) return;
    const at = this.in(p.pos), flat2 = at.clone().sub(NECK.clone().multiplyScalar(S)).setY(0); if (flat2.length() > 0.5 && -flat2.z / flat2.length() < K.front) return;
    const busy = this.busyHand, free = this.live.filter((s) => s !== busy), list = free.length ? free : this.live, side = list.length > 1 ? (at.x < 0 ? 'L' : 'R') : list[0]; if (side === busy) { this.stop(); this.next('wait', this.rests); }
    this.claw = { side, t: Math.min(all - soon, K.hurry), at: at.divideScalar(S), hit: false }; this.emit('clawready', { point: this.hand(side) });
  }
  // How long till you're near enough for her claws (s), the way a warrior judges it: by your curve, or straight on, or else by how fast you're closing in. Null if you aren't coming.
  arrives(p) {
    const to = this.throat.sub(p.pos), d = to.length(); if (d <= K.from) return 0; for (let s = 0.05; s <= K.wind + K.lands + 1e-6; s += 0.05) for (const curve of [1, 0.5, 0]) if (this.predict(p, s, curve).distanceTo(this.throat) <= K.from) return s;
    const closing = p.vel.dot(to) / d; return closing > p.speed * GIANT.strike.toward ? (d - K.from) / closing : null;
  }
  float(p, dt) {
    if (p) { const v = (this.stage === 'raise' && this.grave ? this.grave.at : p.pos).clone().sub(this.pos), off = Math.atan2(-v.x, -v.z) - this.yaw, turn = Math.atan2(Math.sin(off), Math.cos(off)); this.yaw += Math.sign(turn) * Math.min(Math.abs(turn), GRAND.turn * dt); }
    if (this.magic.haunts) { if (this.stage !== 'away') steer(this, p, this.others || [], dt, 16); } else if (this.by) follows(this, TETHER.besideBig, dt); else { const want = V(Math.sin(this.t * 0.5), 0.6 * Math.sin(this.t * 0.8), Math.cos(this.t * 0.37)).multiplyScalar(this.stage === 'raise' ? 0.3 : 1); this.vel.lerp(want, 1 - Math.exp(-dt * 2)); this.pos.addScaledVector(this.vel, dt); }
    BigWitch.fits(this.world, this.pos.clone(), (n, deep) => { this.vel.addScaledVector(n, Math.max(0, -this.vel.dot(n))); this.pos.addScaledVector(n, Math.min(deep, (this.stays ? 7 : 3) * dt)); });
  }
  cast(p, hooked, dt) {
    this.left -= dt; this.busy -= dt; const G = GRAND;
    if (this.stage === 'come') { this.here = clamp01(this.here + dt / G.fade); if (this.here >= 1) { if (this.magic.haunts) this.next('wait', this.grave ? G.before : this.rests); else if (this.grave && this.graves.includes(this.grave) && this.caster) { this.next('raise', G.raise); this.emit('raise', { point: this.grave.at.clone() }); } else { this.grave = null; this.next('wait', this.rests); } } }
    else if (this.stage === 'away') { this.here = 0; if (this.left <= 0 && p && this.enough(dt)) { this.waited = 0; this.hop(p); } } // nobody knows where she is
    else if (this.stage === 'go') { this.here = clamp01(this.here - dt / G.fade); if (hooked || this.stays) this.next('come', G.fade); else if (this.here <= 0) this.hop(p); }
    else if (this.stage === 'gather' || this.stage === 'throw') this.hurl(p);
    else if (this.stage === 'shine' || this.stage === 'loose') this.fan(p);
    else if (this.stage === 'bare') { if (this.left <= 0) { this.shot = 0; this.next('wait', G.sun.rest); } }
    else if (this.stage === 'raise') {
      if (this.injured[this.hand1] > 0 || !this.graves.includes(this.grave)) { this.stop(); this.next('wait', this.rests); }
      else if (this.left <= 0) { this.wakes = this.group.filter((g) => this.graves.includes(g)); for (const g of this.wakes) g.up = true; this.grave = null; this.group = []; this.next('wait', this.rests); }
    } else if (this.magic.haunts) { const any = this.left <= 0 && !this.claw && !this.dazed && (this.own.length + this.down.length ? this.enough(dt) : this.picks().length > 0); if (any) { this.grave = this.dead1(); this.waited = 0; this.next('raise', G.raise); this.emit('raise', { point: this.grave.at.clone() }); } }
    else if (this.aims(p, hooked, dt)) { if (this.magic.throws) this.next('gather', G.ice.gather); else this.next('shine', G.sun.build); } else if (!hooked && !this.stays && this.left <= 0 && p && !this.claw && !this.spell && !this.shards.length && (this.fed > G.fed || this.unseen > HEX.lost || (this.dead1() || this.busy <= 0 || this.pos.distanceTo(p.pos) > G.far))) this.vanish();
  }
  vanish() { this.unseen = 0; this.next('go', GRAND.fade); this.emit('fade', { point: this.point('chest') }); }
  // How long she takes before the next thing she does. The queen of the dead stays on a little. Mike: "she should also stick around for a bit longer before and after".
  get rests() { return this.magic.haunts ? GRAND.after : this.magic.throws ? GRAND.ice.rest : GRAND.sun.rest; }
  // Whether the glacier throws now, or the winter sun lights her fan: when you look her way and nothing is between you. Up close she claws instead.
  aims(p, hooked, dt) {
    if (this.magic.throws && p?.iced) this.left = Math.max(this.left, GRAND.ice.thaw); if (!p || this.left > 0 || this.claw || this.dazed || this.magic.throws && !this.caster || this.busy <= 0 && !hooked) return false; const to = p.pos.clone().sub(this.throat), d = to.length(), seen = BEHIND.on || !p.input?.look || dir(to.clone().negate()).dot(p.input.look) > HEX.view;
    this.unseen = seen ? 0 : this.unseen + dt; this.due = seen ? this.due + dt : 0; if (!seen || this.heldOff || d < GRAND.near || d > GRAND.far || dir(flat(to)).dot(this.forward) < 0.3) return false; if (this.world.blocked(this.held, p.pos)) { this.left = 0.3; return false; } this.due = 0; if (this.magic.shoots) { this.emit('shine', { point: this.point('headTop') }); return true; } this.hand1 = this.caster; this.emit('gather', { point: this.held }); return true;
  }
  fan(p) {
    const G = GRAND.sun; if (!p) { this.stop(); return this.next('wait', G.rest); } if (this.left > 0) return warns(this, p); if (this.stage === 'shine') this.stage = 'loose';
    loose(this, p, this.shot); this.emit('volley', { point: this.point('headTop'), n: this.shot }); this.shot++; if (this.shot >= G.bursts) this.next('bare', G.grow); else this.left = G.gap;
  }
  // She gathers and throws whatever else is in the air. If one got you, she lets you be. With `out` of them already after you, the one that's farthest from you breaks to make room for it.
  hurl(p) {
    if (!p || p.iced && this.stage === 'gather' || this.injured[this.hand1] > 0) { this.stop(); return this.next('wait', GRAND.ice.rest); } this.gather = this.stage === 'gather' ? clamp01(1 - this.left / GRAND.ice.gather) : 0; if (this.left > 0) return; if (this.stage === 'throw') return this.next('wait', GRAND.ice.rest);
    const on = this.stars.filter((s) => !s.back && s.met === undefined); if (on.length >= GRAND.ice.out) { this.now = on.reduce((a, b) => (b.far > a.far ? b : a)); this.fizzle(); }
    const at = this.held; this.next('throw', GRAND.ice.throw); this.gather = 0; this.spell = { pos: at, was: at.clone(), vel: dir(p.pos.clone().sub(at)).multiplyScalar(HUNT.speed), age: 0, back: false, far: p.pos.distanceTo(at) }; this.beat = 0; this.emit('throw', { point: at.clone() });
  }
  stop() { this.gather = 0; this.tinged = false; if (this.stage === 'shine' || this.stage === 'loose') this.emit('shinestop', { point: this.point('headTop') }); if (this.stage === 'raise') this.emit('raisestop', { point: this.point('chest') }); this.grave = null; this.group = []; }
  // Out of sight, she turns up by one of the dead, or else in the sky near you.
  hop(p) {
    const g = this.dead1(); this.grave = g; if (g) this.pos.copy(BigWitch.beside(this.world, this.rand, g.at, p?.pos)); else if (p) this.pos.copy(BigWitch.spot(this.world, this.rand, p.pos, p.input?.look));
    this.prevPos.copy(this.pos); this.vel.set(0, 0, 0); this.busy = GRAND.hop * (this.magic.raises ? 1 : 2); const to = (g ? g.at : p ? p.pos : this.pos).clone().sub(this.pos); this.yaw = this.prevYaw = Math.atan2(-to.x, -to.z); this.next('come', GRAND.fade); this.emit('appear', { point: this.point('chest') });
  }
  // Both hands go at you as her icicles leave.
  get pushes() { return !this.dazed && (this.stage === 'loose' && this.left > GRAND.sun.gap - 0.45 || this.stage === 'bare' && this.left > GRAND.sun.grow - 0.45); }
  // Eases both hands to what they're doing.
  arms(dt) {
    for (const [s, x] of SIDES) {
      const h = this.hands[s], c = this.claw?.side === s ? this.claw : null, H = HOLD[this.guise], P = this.pushes && !c ? PUSH : this.dazed > 0 || this.shining > 0 && !c ? H.open : s === this.busyHand && !c ? (this.stage === 'throw' ? H.hurl : H.raise) : H.rest, at = V(x * P.hand.x, P.hand.y, P.hand.z), way = V(x * P.way.x, P.way.y, P.way.z); let k = 1 - Math.exp(-dt * (P === H.hurl || P === PUSH ? 16 : GRAND.quick));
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
  hurtHand(s) { this.injured[s] = Infinity; this.severed[s] = true; if (s === this.hand1 && ['raise', 'gather', 'throw'].includes(this.stage)) { this.stop(); this.next('wait', this.rests); } }
  // A star got to her, sent back or one that strayed: her arms fly open and whatever she was doing stops.
  daze(way) { this.dazed = GRAND.daze; this.claw = null; this.vel.addScaledVector(way, 5); if (this.stage === 'loose') { this.stop(); this.next('bare', GRAND.sun.grow); } else if (['raise', 'gather', 'throw', 'shine'].includes(this.stage)) { this.stop(); this.next('wait', this.rests); } this.emit('dazzled', { point: this.point('chest') }); }
  clang(from) { if (this.dead || this.dazed > 0) return false; this.daze(from ? this.pos.clone().sub(from).setY(0).normalize() : this.forward.clone().negate()); return true; }
  hurtKnee() { return false; }
  kill() { this.stop(); this.dead = true; for (const s of this.stars) this.emit('spellbreak', { point: s.pos.clone() }); this.stars = []; this.now = null; this.shards = this.shards.filter((s) => s.back); /* what you sent back flies on */ this.go('dead'); this.emit('death'); }
}

// The star she throws is the small witch's own, so it's ruled by the same code.
for (const k of ['fly', 'straight', 'fizzle', 'touches', 'parry']) BigWitch.prototype[k] = Witch.prototype[k];

// How many she raised are still walking.
export const hers = (game, t) => game.giants.filter((o) => o.by === t && !o.dead).length;
