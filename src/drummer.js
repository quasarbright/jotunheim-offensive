// The war drummer: a warrior with a drum of black ice. He blows a horn that carries across town, walks on a little, and then swings the drum round and beats it.
// While he beats it, everyone near him is black as armor and can't be hurt (see `warded` in game.js). He can: his neck kills him, and a slash on the drum breaks it and leaves an ordinary warrior.
import { V, clamp01, lerp } from './math.js';
import { Giant } from './giant.js';
import { TICK } from './config.js';

// He walks up to within `comes` of you (m), or for `most` seconds at the longest and `first` at the least, before the horn goes up.
// Seconds: `horn` how long he blows it, `blow` how far into that the sound starts, `walk` how long he goes on before the drum comes round, `draw` how long that takes, and `beat` between beats.
// `from`: from so many kills on he comes, but only with `crowd` enemies alive, `soon` after that at first and `every` so often after the last one died. He comes up where the most enemies are, at least `about` of them, no closer to you than `close`.
// `near`: who's this close to him is protected, until they're `far`. `loses`: with you further off than this for `follows` seconds, he slings the drum and comes after you.
export const DRUM = { first: 3, most: 14, comes: 42, horn: 2.9, blow: 0.55, walk: 4.5, draw: 0.8, beat: 0.9, near: 45, far: 48, loses: 75, follows: 5, size: 1.9, out: 1.05, covers: 0.35, every: 75, soon: 5, from: 25, crowd: 25, close: 35, about: 6, meets: [55, 95] };
// Each beat sends a black wave out of the drum in every direction. It slows down and stops exactly as far out as he protects them, `out` seconds later. Whoever it reaches turns black from the drummer's side on, for `covers` seconds, and is protected once that's done. Mike: "we should have black pulses and the enemies should blacken along those pulses", "that indicates the range".
export const reach = (age) => DRUM.near * (1 - (1 - clamp01(age / DRUM.out)) ** 1.6);
const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
// Where things are on him, from his chest, in meters: the middle of the drum's skin, and how the hands go.
export const KIT = { skin: V(0, 10.9, -4.15), lift: 1.25, hit: V(3.25, 11.7, -3.4), up: V(4.2, 13.7, -2.5), horn: V(2.5, 13.5, -2.7) };

export class Drummer extends Giant {
  constructor(city, pos, yaw, rand) { super(city, pos, yaw, rand, true, 0); this.drummer = true; this.helmet = false; for (const n in this.armor) this.armor[n] = false; this.drum = true; this.act = 'come'; this.acted = 0; this.beats = 0; this.beatAge = 9; this.pulses = []; /* how old every wave is that's still on its way */ this.fists = { L: 0, R: 0 }; this.hands = { L: false, R: false }; this.front = 0; this.horn = 0; this.lost = 0; this.refresh(); }
  refresh() {
    super.refresh(); if (!this.drum || this.front === undefined || !this.local.pelvis) return;
    const k = smooth(this.front), a = Math.PI * k, r = lerp(2.75, 4.15, k), q = this.local.pelvis; this.joints.drum = this.out(V(q.x - Math.sin(a) * 3.4, q.y + lerp(1.85, 1.1, k), q.z + Math.cos(a) * r)); // the middle of it, on his back, on its way round, or in front (the same places as in art/drummer.js)
  }
  point(part, from) { return part === 'drum' && !this.joints.drum ? this.joints.chest.clone() : super.point(part, from); }
  // Still at his own work: until the drum is broken, or he has no hand left to beat it with, he never goes for you. After that he's a warrior like any other.
  get busy() { return this.drum && !this.dead && !(this.injured.L > 0 && this.injured.R > 0); }
  get standing() { return this.state === 'idle' || this.state === 'turn'; }
  get beating() { return this.busy && this.act === 'drum' && this.standing; }
  tick(player, others, dt = TICK) { if (!this.dead) this.work(player, dt); super.tick(player, others, dt); if (!this.beating && this.pulses.length) this.pulses = []; }
  begin(act) { this.act = act; this.acted = 0; }
  work(player, dt) {
    const up = this.act === 'drum' || this.act === 'draw'; this.front = clamp01(this.front + (this.drum && up ? dt : -dt) / 0.7); this.beatAge += dt;
    for (const s of ['L', 'R']) this.fists[s] = clamp01(this.fists[s] + (this.busy && !(this.injured[s] > 0) && (this.act === 'drum' || this.act === 'draw' && this.acted > 0.3 || this.act === 'horn' && s === 'R') ? dt : -dt) / 0.25);
    if (!this.busy) { if (this.drum && this.act !== 'come') this.begin('come'); return; }
    if (!this.standing) { if (up) this.begin('walk'); else if (this.act === 'horn') this.begin('come'); return; } // whatever stopped him, he starts that part over once he's up
    this.pulses = this.pulses.map((a) => a + dt).filter((a) => a < DRUM.out); const was = this.acted; this.acted += dt; const far = player && !player.dead ? Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z) : 0;
    if (this.act === 'come') { if (this.state === 'idle' && !(this.injured.R > 0) && this.acted > DRUM.first && (far < DRUM.comes || this.acted > DRUM.most)) { this.begin('horn'); this.alert = 100; } else if (this.injured.R > 0 && this.acted > DRUM.first) this.begin('walk'); }
    else if (this.act === 'horn') { if (this.injured.R > 0) this.begin('walk'); else if (was < DRUM.blow && this.acted >= DRUM.blow) this.emit('horn', { point: this.point('mouth') }); if (this.act === 'horn' && this.acted >= DRUM.horn) this.begin('walk'); }
    else if (this.act === 'walk') { if (this.acted > DRUM.walk && this.state === 'idle' && (far < DRUM.comes || this.acted > DRUM.most)) { this.begin('draw'); this.emit('drumup', { point: this.point('drum') }); } }
    else if (this.act === 'draw') { if (this.acted >= DRUM.draw && this.state === 'idle') { this.begin('drum'); this.beats = 0; this.lost = 0; } }
    else if (this.act === 'drum') {
      const n = Math.floor(this.acted / DRUM.beat); if (n > Math.floor(was / DRUM.beat)) { const side = n % 2 ? 'R' : 'L'; if (!(this.injured[side] > 0)) { this.beats++; this.beatAge = 0; this.pulses.push(0); this.emit('beat', { side, n: this.beats, point: this.point('drum') }); } }
      this.lost = far > DRUM.loses ? this.lost + dt : 0; if (this.lost > DRUM.follows) this.begin('walk');
    }
  }
  // Standing while he blows or beats, and on his way to you otherwise, along the streets.
  roam(player, others, dt) { if (!this.busy) return super.roam(player, others, dt); if (this.act === 'come' || this.act === 'walk') super.roam(null, others, dt); else this.speed = 0; }
  wander() { const p = this.lure; if (!this.busy || !p) return super.wander(); return Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > DRUM.comes * 0.6 ? this.follow(p) : super.wander(); }
  tryBite(player) { return this.busy ? false : super.tryBite(player); }
  tryAttack(player, soon) { return this.busy ? false : super.tryAttack(player, soon); }
  feel(player, dt) { if (!this.busy) super.feel(player, dt); }
  feelRope(player, dt) { if (!this.busy) super.feelRope(player, dt); }
  guardNeck(player, dt) { if (this.busy) this.cover = null; else super.guardNeck(player, dt); }
  // The drum is in pieces, and he stands there for a moment before he comes for you.
  breakDrum() { if (!this.drum) return false; this.drum = false; this.begin('broken'); this.alert = 100; if (this.standing) this.clang(null); return true; }
  // Off his feet he falls on his drum.
  hurtKnee(side) { const was = this.dead, did = super.hurtKnee(side); if (did && !was && this.drum) this.fellOn = true; return did; }
  // 0 to 1: how far up an arm is. They take turns: each falls hard on its own beat and goes slowly back up.
  arm(s) { const every = DRUM.beat * 2, u = (((this.acted - (s === 'L' ? 0 : DRUM.beat)) % every) + every) % every / every; return u < 0.5 ? smooth(u / 0.5) : u < 0.82 ? 1 : 1 - clamp01((u - 0.82) / 0.18) ** 2.2; }
  get lit() { return this.act === 'drum' && this.beats ? Math.exp(-this.beatAge * 5) : 0; } // how bright the skin is
  perform(q, rate) {
    const a = this.busy && this.standing ? this.act : '', has = { L: !(this.injured.L > 0), R: !(this.injured.R > 0) }; this.hands = { L: has.L && (a === 'drum' || a === 'draw'), R: has.R && (a === 'drum' || a === 'draw' || a === 'horn') };
    if (a === 'horn') {
      const u = this.acted, up = smooth(u / 0.5) * (1 - smooth((u - DRUM.horn + 0.35) / 0.35)), blow = smooth((u - 0.45) / 0.2) * up; this.horn = up;
      q.pitch = lerp(q.pitch, -0.16, up); q.headPitch = lerp(q.headPitch, -0.3, up); q.headYaw *= 1 - up; q.pelvisY -= 0.1 * up; q.handR = V(lerp(2.6, KIT.horn.x, up), lerp(8.2, KIT.horn.y + 0.35 * blow, up), lerp(0, KIT.horn.z, up)); rate.R = 0.25; return 0.16;
    }
    this.horn = 0;
    if (a === 'draw') { const u = smooth(this.acted / DRUM.draw); for (const [s, x] of [['L', -1], ['R', 1]]) if (has[s]) { q['hand' + s] = V(x * lerp(4.2, KIT.up.x, u), lerp(10, KIT.up.y, u), lerp(1, KIT.up.z, u)); rate[s] = 0.3; } q.pitch = 0.05; q.headYaw *= 0.5; return 0.2; }
    if (a === 'drum') {
      for (const [s, x] of [['L', -1], ['R', 1]]) if (has[s]) { const k = this.arm(s), to = KIT.hit.clone().lerp(KIT.up, k); to.x *= x; to.z -= 0.5 * Math.sin(Math.PI * k); q['hand' + s] = to; rate[s] = 0.6; this.pose['grip' + s] = smooth(this.fists[s]); /* elbows out wide, and the fist exactly where the stick needs it */ }
      const l = this.arm('L'), r = this.arm('R'), down = Math.min(l, r); q.pitch = lerp(0.2, -0.06, down); q.twist = 0.16 * (r - l); q.roll = 0.05 * (l - r); q.pelvisY -= 0.35 * (1 - down) + 0.15; q.headPitch = lerp(0.22, -0.05, down); q.headYaw *= 0.5; q.footL.x = -2.2; q.footR.x = 2.2; return 0.35;
    }
  }
}
