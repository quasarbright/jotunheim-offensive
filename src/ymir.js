// Ymir, the last one: a giant twice the size of the rest, with the same head on his shoulders as the warriors. He walks, reaches, stomps, bites, guards his neck, goes for a rope, kneels,
// sits and falls on his back the way they do (giant.js), on his own bones. What's different is here: his armor and helmet take more than one hit, his stomp shakes the ground, and he always knows where you are.
// Mike: "basically just be a really big, smart" giant "with strong armor". How he looks is in art/king.js.
import { V, dir } from './math.js';
import { Giant } from './giant.js';
import { closestOnSegment } from './world.js';
import { YMIR, YARM } from './art/ymirpose.js';
import { GIANT, KING, TICK } from './config.js';

const half = (n) => YMIR[n] / 2;
// His bones at half size, so the giants' own poses fit him. `skull`: where things are on his head, from his neck, except the first three, which are from his hips.
export const BUILD = {
  BODY: { hip: half('hip'), hipDrop: 0, thigh: half('thigh'), shin: half('shin'), ankle: half('ankle'), waist: half('waist'), spine: half('spine'), shoulder: half('shoulder'), shoulderDrop: half('shoulderDrop'), upperArm: half('upperArm'), foreArm: half('foreArm'), hand: half('hand'), neck: half('neck'), head: half('head'), pelvis: half('pelvis'),
    low: [1.4, 0.728, 1.2], skull: { neck: V(0, half('spine') + half('neck'), -0.35), spot: V(0, 5.6, 0.8), chest: V(0, half('spine'), -0.1), mouth: V(0, 0.375, -1.5), at: { headTop: V(0, 2.2, -0.45), eyes: V(0, 1.25, -1.5), face: V(0, 1.1, -1.8), helmF: V(0, 2.875, -1.285), helmB: V(0, 2.875, 0.485) } } },
  ARM: YARM, out: 1.2, up: -0.6, high: 12.4, long: 7.1, nape: [1.5, 1, 0.95],
};
const PARTS = [['pelvis', 'pelvis', 'waist', 2.2], ['chest', 'waist', 'chest', 3.4], ['neck', 'chest', 'neck', 1.3], ['head', 'neck', 'headTop', 1.9],
  ...['L', 'R'].flatMap((s) => [['upperArm' + s, 'shoulder' + s, 'elbow' + s, 1.5], ['foreArm' + s, 'elbow' + s, 'wrist' + s, 1.4], ['hand' + s, 'wrist' + s, 'fingers' + s, 1], ['thigh' + s, 'hip' + s, 'knee' + s, 1.8], ['shin' + s, 'knee' + s, 'ankle' + s, 1.4], ['foot' + s, 'heel' + s, 'toe' + s, 0.8]])];
const HORN = [V(0.8, 2.05, -0.3), V(1.7, 2.7, -0.2), V(2.3, 3.7, -0.15), V(2.6, 5.1, -0.25)];

export class Ymir extends Giant {
  constructor(city, pos, yaw = 0, rand = Math.random) {
    super(city, pos, yaw, rand, true); this.king = true; this.left = Object.fromEntries(['armL', 'armR', 'legL', 'legR', 'helmF', 'helmB'].map((n) => [n, KING.hits[n.slice(0, -1)]])); this.alert = 100; this.clock.quake = KING.shock.first; this.walkTo = null; this.shook = null;
  }
  get build() { return BUILD; }
  set build(v) { /* always his own */ }
  get size() { return KING.size; }
  get parts() { return PARTS; }
  get girth() { return 3.4; }
  get heals() { return KING.heals; }
  get ready() { return false; }
  get quick() { return KING.walk; }

  tick(player, others, dt = TICK) {
    if (this.walkTo !== null && !this.dead) { // in through the hole: straight up the street, through whatever is left of the gate
      this.prevPos.copy(this.pos); this.prevYaw = this.yaw; this.prevLocal = this.local; const d = dt * KING.pace; this.t += d; this.sway += d; this.contact = Math.max(0, this.contact - dt); this.speed = GIANT.chaseSpeed * this.quick;
      const step = this.speed * d, was = this.phase; this.pos.addScaledVector(this.forward, step); this.phase = (this.phase + step / (8.6 * this.size)) % 1; for (const at of [0.25, 0.75]) if (was < at && this.phase >= at) this.emit('step', { king: true });
      if (this.pos.z <= this.walkTo) { this.walkTo = null; this.angry = false; } this.animate(player, d); this.refresh(); return;
    }
    super.tick(player, others, dt * KING.pace);
  }
  emit(type, data = {}) { super.emit(type, type === 'step' ? { ...data, king: true } : data); }
  // He always knows where you are. Only whether he can see you right now changes, for his mouth.
  notice(player, dt) { this.alert = 100; this.hiddenFor = this.world.blocked(this.joints.headTop, player.pos) ? this.hiddenFor + dt : 0; this.blockedFor = Math.min(this.blockedFor, 2); }

  // --- what you can cut ------------------------------------------------------------------------
  // Every part a slash can take right now. His neck and eyes only once the helmet is off, his arms and legs always, and through the armor first.
  get spots() {
    const out = this.helmet ? ['helmF', 'helmB'].filter((n) => this.left[n] > 0) : ['neckSpot', ...(this.eyeOpen ? ['eyes'] : [])];
    for (const s of ['L', 'R']) {
      if (this.injured[s] <= 0) out.push('fore' + s);
      if (!this.footless[s] && (this.downAs ? this.state !== 'rise' : !this.down && this.injured.knee <= 0 || this.down && !this.cutLegs[s])) out.push('calf' + s);
    }
    return out;
  }
  // Everything is thick on him, so what you reach for is the side of it that faces you.
  point(part, from) {
    const [bone, a, b, r] = /^fore/.test(part) ? [part, 'elbow', 'wrist', 1.3] : /^calf/.test(part) ? [part, 'knee', 'ankle', 1.3] : []; if (!bone) return super.point(part, from);
    const s = part.slice(-1), A = this.joints[a + s], B = this.joints[b + s], at = from ? closestOnSegment(from, A.clone().lerp(B, 0.15), A.clone().lerp(B, 0.9)) : A.clone().lerp(B, 0.5); return from ? at.addScaledVector(dir(from.clone().sub(at)), r) : at;
  }
  // Every part of his armor takes `KING.hits` worth of cuts. Gives back 'cracked' or 'broke', or null when there's nothing there.
  wear(part, power) {
    if (!(this.left[part] > 0)) return null; this.left[part] = Math.max(0, this.left[part] - power); this.alert = 100; if (this.left[part] > 1e-6) return 'cracked'; this.left[part] = 0;
    if (!/^helm/.test(part)) this.breakArmor(part); else if (!(this.left.helmF > 0 || this.left.helmB > 0)) this.breakHelmet(); return 'broke';
  }

  get jaws() { return KING.jaws; }
  // --- what he does ------------------------------------------------------------------------------
  tryAttack(player) {
    if (super.tryAttack(player)) return true; const S = KING.shock;
    if (this.state !== 'idle' || this.clock.attack > 0 || this.clock.quake > 0 || this.ouch || this.saving || player.grabbed || !player.canStun || !this.low(player) || this.pos.distanceTo(player.pos) > S.far * 0.8) return false;
    const at = this.in(player.pos); this.attack = { kind: 'stomp', side: at.x < 0 ? 'L' : 'R', aim: at, hit: false, far: true }; this.go('attack'); this.emit('attack', { kind: 'stomp' }); return true;
  }
  // Whether a shock along the ground would get you: standing on it, or low on a wall.
  low(player) { return player.grounded && player.pos.y < KING.shock.ground || !!(player.wallRun || player.wallSlide || player.hang || player.perched || player.rest) && player.pos.y < KING.shock.wall; }
  tickAttack(player, dt) {
    const a = this.attack, was = a.hit; super.tickAttack(player, dt);
    if (a.kind === 'stomp' && a.hit && !was) { this.clock.quake = KING.shock.every; this.shook = this.joints['toe' + a.side].clone().lerp(this.joints['heel' + a.side], 0.5).setY(this.pos.y); this.emit('shock', { point: this.shook.clone() }); }
  }

  // --- body ---------------------------------------------------------------------------------------
  slouch(q, go, ph) {
    const breath = Math.sin(this.sway * 0.9), w = 1 - go, step = Math.sin(ph) * go; q.pelvisY -= 0.1 * go - 0.04 * breath; q.pitch += 0.02 * breath * w; q.footL.x -= 0.2; q.footR.x += 0.2; q.footL.z += 0.2; q.footR.z += 0.2; q.curl = 0.3;
    this.loose = { L: 1.5 * step + 0.05 * breath, R: -1.5 * step - 0.05 * breath, ready: 0 };
  }
  // What his arms go round: his neck and head, both horns, and the beard.
  crown(p, j) {
    const turn = p.twist + p.headYaw, side = dir(j.shoulderR.clone().sub(j.shoulderL)), up = dir(j.headTop.clone().sub(j.neck)), front = V(-Math.sin(turn), 0, -Math.cos(turn)), right = dir(front.clone().cross(V(0, 1, 0))).lerp(side, 0.2), on = (v) => j.neck.clone().addScaledVector(right, v.x).addScaledVector(up, v.y).addScaledVector(front, -v.z), chin = on(V(0, 0.1, -1.7));
    const list = [[j.chest, j.neck, 0.95], [j.neck, j.headTop, 1.15], [chin, chin.clone().add(V(front.x * 0.7, -3.75, front.z * 0.7)), 0.6]];
    for (const x of [-1, 1]) for (let i = 1; i < HORN.length; i++) list.push([on(HORN[i - 1].clone().multiply(V(x, 1, 1))), on(HORN[i].clone().multiply(V(x, 1, 1))), [0.6, 0.45, 0.35][i - 1]]);
    return list;
  }
}

