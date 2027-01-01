// The small witch's two sisters. Mike, 2027-01-01: "small less grand variants of all 3 witches. small shotgun is one wave with fewer pieces. small necro resurrects one at a time". The small witch herself (witch.js) is the small glacier: she's the one who throws ice trackers.
// They come, drift, go and die just as she does: one slash anywhere kills them, and so does anything sent back. Only what they do is their own. How they look is in art/smallhex.js.
import { V, clamp01 } from './math.js';
import { HEX, TICK } from './config.js';
import { Witch } from './witch.js';
import { FEW, loose, comes, warns, follows } from './icicles.js';
import { wanted } from './graves.js';
import { mind, roomOf, steer } from './tether.js';

// Her fan lights up, and then all of it flies at where you're going, in one wave. The rules of the icicles are her big sister's (icicles.js).
export class SmallSun extends Witch {
  constructor(...a) { super(...a); this.guise = 'sun'; this.magic = { shoots: true }; this.shards = []; this.shot = 0; }
  get blast() { return FEW; }
  get casting() { return !this.dead && (this.stage === 'shine' || this.shards.length > 0); }
  get shining() { return !this.dead && this.stage === 'shine' ? clamp01(1 - this.left / FEW.build) : 0; }
  get grown() { return this.stage === 'bare' ? clamp01(1 - this.left / FEW.grow) : 1; }
  get threat() { if (this.dead) return null; const p = this.prey, on = p && comes(this, p); return on ? on.pos : this.shining > 0 ? this.point('chest') : null; }
  tick(player, ...more) { this.prey = player && !player.dead ? player : null; follows(this, this.prey, TICK); super.tick(player, ...more); }
  starts() { this.next('shine', FEW.build); this.emit('shine', { point: this.point('chest') }); }
  works(p) {
    if (this.stage === 'shine') { this.act = 'spread'; if (!p) { this.tinged = false; this.emit('shinestop', { point: this.point('chest') }); this.next('wait', HEX.rest); } else if (this.left > 0) warns(this, p); else { loose(this, p, 0); this.shot = 1; this.emit('volley', { point: this.point('chest'), n: 0 }); this.next('bare', FEW.grow); } }
    else if (this.stage === 'bare') { this.act = this.left > FEW.grow - 0.5 ? 'throw' : 'drift'; if (this.left <= 0) { this.shot = 0; this.next('wait', FEW.rest); } }
  }
  kill() { if (this.stage === 'shine') this.emit('shinestop', { point: this.point('chest') }); this.shards = this.shards.filter((s) => s.back); this.tinged = false; super.kill(); }
}

// She turns up over one of the dead and gets them up, those who fly first, but never a big witch. Only one at a time. She stays: how she keeps near hers, and what becomes of them, is in tether.js.
export class SmallQueen extends Witch {
  constructor(...a) { super(...a); this.guise = 'dead'; this.magic = { raises: true }; this.graves = []; this.grave = null; this.group = []; this.own = []; this.down = []; }
  get casting() { return false; } // she does nothing to you herself, so nobody waits for her
  get stays() { return true; }
  get raising() { return !this.dead && this.stage === 'raise' ? clamp01(1 - this.left / HEX.dead.raise) : 0; }
  tick(player, others, ...more) { mind(this, others); this.others = others; super.tick(player, others, ...more); this.others = null; }
  dead1(at = this.pos) { return roomOf(this) > 0 ? wanted(this.graves, 1, this, at)[0] || null : null; }
  begins() { const g = this.dead1(); if (!g) { this.left = 0.3; return; } this.grave = g; this.group = [g]; this.next('raise', HEX.dead.raise); this.emit('raise', { point: g.at.clone() }); }
  works() {
    if (this.stage !== 'raise') return; this.act = 'call'; if (!this.graves.includes(this.grave)) { this.stop(); return this.next('wait', HEX.dead.rest); }
    if (this.left <= 0) { this.grave.up = true; this.wakes = [this.grave]; this.grave = null; this.group = []; this.next('wait', HEX.dead.rest); }
  }
  stop() { if (this.stage === 'raise') this.emit('raisestop', { point: this.point('chest') }); this.grave = null; this.group = []; }
  // She turns to the one she's raising, or else to you.
  float(p, dt) {
    const at = this.stage === 'raise' && this.grave ? this.grave.at : p?.pos; if (at) { const off = Math.atan2(this.pos.x - at.x, this.pos.z - at.z) - this.yaw; this.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-dt * 4)); }
    steer(this, p, this.others || [], dt, 13); Witch.fits(this.world, this.pos.clone(), (n, deep) => { this.vel.addScaledVector(n, Math.max(0, -this.vel.dot(n))); this.pos.addScaledVector(n, Math.min(deep, 6 * dt)); });
  }
  place(p) { const g = this.dead1(null); return g ? SmallQueen.beside(this.world, this.rand, g.at, p?.pos) : super.place(p); }
  // As low and as near to him as there's room, with him in plain sight. Not right on top of the hero (`from`).
  static beside(world, rand, at, from = null) {
    let best = null, least = Infinity; const turn = rand() * 6.283; for (const y of [12, 15, 19, 24, 30]) for (const d of [7, 11, 16]) for (let i = 0; i < 8; i++) { const a = turn + i * 0.785, q = V(at.x + Math.sin(a) * d, y, at.z + Math.cos(a) * d), was = q.clone(); if (world.bounds) world.bounds(q, V()); const score = y + d * 0.4 + q.distanceTo(was) * 3; if (score >= least || from && q.distanceTo(from) < HEX.dead.off || !Witch.fits(world, q) || world.blocked(q.clone().setY(q.y + 2), at.clone().setY(4))) continue; least = score; best = q; }
    return best || at.clone().setY(36);
  }
  kill() { this.stop(); super.kill(); }
}
export const COVEN = { star: Witch, sun: SmallSun, dead: SmallQueen }, SISTERS = Object.keys(COVEN);
