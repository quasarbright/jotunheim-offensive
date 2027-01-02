// Beli: twice the size of any other giant, and the cold is in his lungs. He takes a deep breath that drags you to his mouth, and then he blows, and ice sweeps after you wherever you go.
// He walks, bites, kicks, stomps, kneels and falls the way they all do (giant.js), on his own bones. What's his: the breath, the armor that takes more than one slash, and the helmet he wears over his neck.
// Mike, 12-31: "I like the idea of him having to breathe in, take a deep breath in before he does the ice breath, and maybe that could suck you into his mouth too", "Maybe he could turn at similar speed to a warrior". How he looks is in art/beli.js.
import { THREE, V, UP, clamp, clamp01, dir, flat, lerp } from './math.js';
import { Giant, toFace, rotY } from './giant.js';
import { closestOnSegment } from './world.js';
import { ballsOf } from './throw.js';
import { clear } from './city.js';
import { YMIR, YARM } from './art/ymirpose.js';
import { CHOP } from './cuts.js';
import { BELI, GIANT, HEARTS, STRUGGLE, TICK } from './config.js';

const half = (n) => YMIR[n] / 2, SIDES = ['L', 'R'], soft = (v) => { const c = clamp01(v); return c * c * (3 - 2 * c); };
// His bones at half size, so the giants' own poses fit him. `skull`: where things are on his head, from his neck, except the first three, which are from his hips.
// `LONG`: how much higher he carries his head than the model was built, so he can hold it up and back with the beard clear of his chest.
const LONG = 0.6;
export const BUILD = {
  BODY: { hip: half('hip'), hipDrop: 0, thigh: half('thigh'), shin: half('shin'), ankle: half('ankle'), waist: half('waist'), spine: half('spine'), shoulder: half('shoulder'), shoulderDrop: half('shoulderDrop'), upperArm: half('upperArm'), foreArm: half('foreArm'), hand: half('hand'), neck: half('neck'), head: half('head'), pelvis: half('pelvis'),
    low: [1.4, 0.728, 1.2], skull: { neck: V(0, half('spine') + half('neck') + LONG, -0.35), spot: V(0, 5.6, 0.8), chest: V(0, half('spine'), -0.1), mouth: V(0, 0.375, -1.5), at: { headTop: V(0, 2.2, -0.45), eyes: V(0, 1.25, -1.5), face: V(0, 1.1, -1.8), helmF: V(0, 2.875, -1.285), helmB: V(0, 2.875, 0.485) } } },
  ARM: YARM, out: 1.2, up: -0.6, high: 12.4, long: 7.1,
};
const PARTS = [['pelvis', 'pelvis', 'waist', 2.2], ['chest', 'waist', 'chest', 3.4], ['neck', 'chest', 'neck', 1.3], ['head', 'neck', 'headTop', 1.9],
  ...SIDES.flatMap((s) => [['upperArm' + s, 'shoulder' + s, 'elbow' + s, 1.5], ['foreArm' + s, 'elbow' + s, 'wrist' + s, 1.4], ['hand' + s, 'wrist' + s, 'fingers' + s, 1], ['thigh' + s, 'hip' + s, 'knee' + s, 1.8], ['shin' + s, 'knee' + s, 'ankle' + s, 1.4], ['foot' + s, 'heel' + s, 'toe' + s, 0.8]])];
const HORN = [V(0.8, 2.05, -0.3), V(1.7, 2.7, -0.2), V(2.3, 3.7, -0.15), V(2.6, 5.1, -0.25)];

// --- where he fits ---------------------------------------------------------------------------------
// The town as he walks it: he needs `BELI.girth` on every side, trees are nothing to him, and he can't get his horns under the two beams over the main street. Streets he doesn't fit down aren't on his map.
const BEAMS = [70, 135], under = (x) => Math.abs(x) < 19, maps = new WeakMap();
export function roomy(city) {
  if (maps.has(city)) return maps.get(city);
  const world = Object.create(city.world); world.collideSphere = (p, r, hit) => {
    const wide = Math.max(r, BELI.girth); city.world.collideSphere(p, wide, (n, deep, c) => { if (c && (c.kind === 'pine' || c.top !== undefined)) return; hit(n, deep, c); });
    if (under(p.x)) for (const z of BEAMS) { const d = p.z - z; if (Math.abs(d) < BELI.stoop) hit(V(0, 0, d < 0 ? -1 : 1), BELI.stoop - Math.abs(d)); }
  };
  const fits = city.nodes.filter((n) => clear(world, n.pos, n.pos, BELI.girth)), crosses = (a, b) => BEAMS.some((z) => (a.z - z) * (b.z - z) < 0 && under(a.x + (b.x - a.x) * (z - a.z) / (b.z - a.z))), made = new Map(fits.map((n) => [n, { ...n, links: [] }]));
  for (const n of fits) for (const m of n.links) if (made.has(m) && !crosses(n, m) && clear(world, n.pos, m.pos, BELI.girth)) made.get(n).links.push(made.get(m));
  let best = []; const seen = new Set(); for (const n of made.values()) { if (seen.has(n)) continue; const all = [n]; seen.add(n); for (const o of all) for (const m of o.links) if (!seen.has(m)) { seen.add(m); all.push(m); } if (all.length > best.length) best = all; } // only the part of it he can get all over
  const map = { ...city, plain: city, world, nodes: best }; maps.set(city, map); return map;
}

const TOWNS = new WeakMap(), WORLDS = new WeakMap();
export class Beli extends Giant {
  constructor(city, pos, yaw = 0, rand = Math.random) {
    super(roomy(city), pos, yaw, rand, false, 1); this.king = true; this.plates = BELI.hits; this.helmet = true; for (const n of ['armL', 'armR', 'legL', 'legR']) this.armor[n] = true; this.left = BELI.rest[0]; this.air = null;
    this.t0 = this.t1 = this.still = this.waits = this.skip = 0; this.view = this.after = null; this.bad = new Map(); this.was0 = V(); this.worn = {}; this.balls = ballsOf(BELI.ball); this.off = { helmF: false, helmB: false }; this.alert = 100;
  }
  // His own map of the town, whoever hands him one.
  get city() { return TOWNS.get(this); }
  set city(c) { TOWNS.set(this, c.plain ? c : roomy(c)); }
  get world() { return WORLDS.get(this); }
  set world(w) { const own = this.city?.world; WORLDS.set(this, own && w === Object.getPrototypeOf(own) ? own : w); }
  get build() { return BUILD; }
  set build(v) { /* always his own */ }
  get size() { return BELI.size; }
  get pieces() { return PARTS; }
  get girth() { return BELI.girth; }
  get strides() { return BELI.walk; }
  get jaws() { return BELI.jaws; }
  get quick() { return GIANT.wary.turns * BELI.turns; }
  get swipes() { return !this.air; }
  get patience() { return BELI.feels; }
  feel(...a) { if (!this.down) super.feel(...a); } // on one knee he can't reach round behind himself: that's your way in
  get canGrab() { return super.canGrab && !this.air; }
  // He always knows where you are, and never forgets.
  notice(player, dt) { this.alert = 100; this.hiddenFor = this.world.blocked(this.joints.headTop, player.pos) ? this.hiddenFor + dt : 0; this.blockedFor = Math.min(this.blockedFor, 2); }
  emit(type, data = {}) { super.emit(type, type === 'step' ? { ...data, king: true } : data); }
  // The flat top of his head and shoulders is no place to stand. Coordinator: "no fighting on top of him".
  decks() { return []; }

  // --- what you can cut ------------------------------------------------------------------------------
  // Every part a slash can take right now: his neck, which the helmet takes for him while he has it, the top of the helmet, and his arms and legs, through the armor first.
  get spots() {
    const out = this.helmet ? ['neckSpot', 'helmF', 'helmB'] : ['neckSpot'];
    for (const s of SIDES) { if (this.injured[s] <= 0) out.push('fore' + s); if (!this.footless[s] && (this.downAs ? this.downAs !== 'snow' && this.state !== 'rise' : !this.down && this.injured.knee <= 0 || this.down && !this.cutLegs[s])) out.push('calf' + s); }
    return out;
  }
  // Everything is thick on him, so what you reach for is the side of it that faces you.
  point(part, from) {
    if (part === 'neckSpot' && from && this.air?.stage === 'in' && !this.helmet) { const n = super.point(part, from), m = this.joints.mouth; return m.distanceTo(from) < n.distanceTo(from) ? m.clone() : n; } // down his open throat is as good as from behind
    const [a, b, r] = /^fore/.test(part) ? ['elbow', 'wrist', 1.3] : /^calf/.test(part) ? ['knee', 'ankle', 1.3] : []; if (!a) return super.point(part, from);
    const s = part.slice(-1), A = this.joints[a + s], B = this.joints[b + s], bare = from && !this.armor[(a === 'elbow' ? 'arm' : 'leg') + s], over = this.joints[(a === 'elbow' ? 'shoulder' : 'hip') + s], low = from && closestOnSegment(from, A.clone().lerp(B, 0.15), A.clone().lerp(B, 0.9)), high = bare && closestOnSegment(from, over.clone().lerp(A, CHOP.from.hand), A); /* once it's bare, all of it */
    const at = !from ? A.clone().lerp(B, 0.5) : high && high.distanceTo(from) < low.distanceTo(from) ? high : low; return from ? at.addScaledVector(dir(from.clone().sub(at)), r) : at;
  }
  // A piece breaks. It never stops him, whatever he's doing, like a warrior's.
  breakArmor(part) { if (!this.armor[part]) return false; this.armor[part] = false; this.shed(); return true; }
  lasts() { return BELI.heals; }
  // His arm met her axe: what that does to the armor on it is up to `hitPlate`, and he stands there stunned.
  clash(side) { this.stung = side; this.attack = null; this.clock.attack = 0; this.go('stunned'); }

  // One of his ice balls sent back at him takes what a slash would, off whatever part of him it was sent at: armor first, then a bare hand or leg, and his bare neck for good.
  ballBack(at, way, by, game) { const off = (n) => { const to = this.point(n, at).clone().sub(at); return to.addScaledVector(way, -to.dot(way)).length(); }, spots = this.spots.filter((n) => (this.helmet || n !== 'neckSpot') && off(n) < this.balls.size + 2); /* never his bare neck: that's hers to cut, up close, or she could stand on the wall and kill him with his own ice */ if (!spots.length) return; this.contact = 0; game.sentCut(this, spots.reduce((a, b) => (off(b) < off(a) ? b : a)), way, by); }

  // --- the breath ------------------------------------------------------------------------------------
  // He needs you within his reach, and his turn for it (tokens.js). He can do it on one knee too.
  get casting() { return !!this.air; }
  get threat() { return this.air && (!this.after || this.after.distanceTo(this.joints.mouth) < BELI.breath.range) ? this.joints.mouth : null; } // marked at the edge of the picture when he's out of sight, from the first of the breath in till the ice is over
  ready(player) { return !this.air && this.left <= 0 && this.ableTo && this.reachable(player); }
  get ableTo() { return !this.dead && !this.downAs && ['idle', 'kneel'].includes(this.state); }
  reachable(player) { return !player.dead && this.joints.mouth.distanceTo(player.pos) < BELI.breath.from && this.hiddenFor < 0.5; }
  // Near her and in sight of her he just comes. Otherwise he goes to the nearest place, by the streets, where he can see her over the roofs: near enough to breathe on her, or else near enough to throw. From there he throws before he goes any nearer, and he never walks off from a place he can throw from unless the next one is nearer to her.
  follow(goal, free = false) {
    const at = this.after || goal, off = (n) => Math.hypot(n.x - at.x, n.z - at.z), from = (n) => Math.hypot(n.x - this.pos.x, n.z - this.pos.z), close = BELI.breath.from * 0.8, far = BELI.ball.far * 0.97, mine = off(this.pos), seen = this.hiddenFor < 0.8, come = () => { if (!free) return super.follow(goal); this.path = null; return goal; }, sees = (n) => !this.world.blocked(V(n.x, BELI.looks, n.z), at);
    if (this.bad.size && this.her.distanceTo(at) > 20) this.bad.clear(); /* she's somewhere else now */ if (seen && mine < close) { this.view = null; return come(); }
    if (this.ballIn > 2.5) this.waits = 0; if (this.waits > 3) { this.waits = 0; this.skip = 5; } const stay = seen && mine < far && this.skip <= 0; if (stay && this.ballIn < 2.5) { if (Math.abs(this.facing(at)) < 0.9) this.waits += TICK; this.path = null; return this.pos; } // he stands and faces her till he has thrown, unless something is in the way of it
    const v = this.view; if (v) { if (from(this.was0) > 3) { this.was0.copy(this.pos); this.still = 3; } /* he's getting on */ if (this.still < 0 || from(v) < 4 && !seen) { this.bad.set(v, 45); this.her = at.clone(); } /* he can't get there, or can't see her from there after all */ if (this.bad.has(v) || from(v) < 4 || this.t0 < 0 && (off(v) > far || !sees(v))) this.view = null; if (this.t0 < 0) this.t0 = 1.2; }
    if (!this.view && (!v || this.t1 < 0)) { this.t1 = 0.6; const cost = this.streets(), ok = (most) => [...cost.keys()].filter((n) => off(n) < most && from(n) > 5 && !this.bad.has(n) && sees(n)), first = (all) => all.reduce((a, b) => (!a || cost.get(b) < cost.get(a) ? b : a), null), near = first(ok(close)), wide = first(ok(seen ? Math.min(far, mine - 15) : far)); this.view = near && wide && cost.get(near) > cost.get(wide) + 60 ? wide : near || wide; /* not all the way round the town for the better place */ this.still = 3; this.was0.copy(this.pos); }
    if (this.view) return super.follow(this.view.pos); if (stay) { this.path = null; return this.pos; } return come();
  }
  // How far it is to every crossing he can get to, by the streets.
  streets() { const d = (n) => Math.hypot(n.x - this.pos.x, n.z - this.pos.z), near = [...this.city.nodes].sort((a, b) => d(a) - d(b)).slice(0, 8), can = near.filter((n) => clear(this.world, this.pos, n.pos, this.girth + 0.1)), cost = new Map((can.length ? can : near.slice(0, 1)).map((n) => [n, d(n)])), open = [...cost.keys()]; while (open.length) { open.sort((a, b) => cost.get(b) - cost.get(a)); const n = open.pop(); for (const m of n.links) { const c = cost.get(n) + n.pos.distanceTo(m.pos); if (c < (cost.get(m) ?? Infinity)) { cost.set(m, c); if (!open.includes(m)) open.push(m); } } } return cost; }
  tryAttack(player) { if (!this.heldOff && this.ready(player)) { this.breathe(player); return true; } return super.tryAttack(player); }
  breathe(player) { const m = this.joints.mouth; this.air = { stage: 'in', t: 0, way: dir(player.pos.clone().sub(m)), hit: false, front: 0 }; this.go('breathe'); this.emit('inhale', { point: m.clone() }); }
  // How far into the breath in he is, and how hard the wind blows toward his mouth here (m/s^2).
  pull(at) { const B = BELI.breath, a = this.air; if (!a || a.stage !== 'in' || this.dead) return 0; const d = at.distanceTo(this.joints.mouth); return d > B.range ? 0 : soft(a.t / 0.5) * lerp(...B.pull, d / B.range); }
  // The cone of it: how far off the middle of it this is (m) against how wide it is there, or null where it hasn't got to.
  inBreath(at) { const a = this.air, B = BELI.breath; if (!a || a.stage !== 'out' || this.dead) return false; const to = at.clone().sub(this.joints.mouth), far = to.dot(a.way); return far > 0 && far < a.front && to.addScaledVector(a.way, -far).length() < B.wide[0] + B.wide[1] * far && !this.world.blocked(this.joints.mouth, at); }
  // How fast he comes round after you with it (rad/s): quick while he fills his lungs, hardly at all in the last moment of it, and then the ice starts behind you and gathers speed.
  get turning() { const a = this.air, B = BELI.breath, [fill, late, slow, top] = B.turns; return THREE.MathUtils.degToRad(a.stage === 'in' ? (a.t < B.in - B.sets ? fill : late) : lerp(slow, top, clamp01(a.t / B.out))); }
  tickBreath(player, others, dt) {
    const a = this.air, B = BELI.breath, here = player && !player.dead, m = this.joints.mouth; a.t += dt; this.speed = lerp(this.speed, 0, 0.1);
    if (here) { // his whole body comes round after you, and the breath with it: quicker while he fills his lungs than while he blows
      const to = dir(player.pos.clone().sub(m)), rate = this.turning * dt, off = a.way.angleTo(to); if (off > 1e-4) a.way.lerp(to, Math.min(1, rate / off)).normalize(); // near enough to a turn at these angles
      if (off > 3) a.way.add(V(0.01 * this.cos, 0, -0.01 * this.sin)).normalize(); // straight behind him, he has to pick a side
      const yaw = Math.atan2(-a.way.x, -a.way.z), d = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)), most = this.turning * dt; if (Math.hypot(a.way.x, a.way.z) > 0.2) this.yaw += clamp(d, -most, most);
    }
    this.move(others, dt, true);
    if (a.stage === 'in' && a.t >= B.in) { a.stage = 'out'; a.t = 0; this.emit('exhale', { point: m.clone() }); }
    else if (a.stage === 'out') { a.front = Math.min(B.range, a.front + B.speed * dt); if (a.t >= B.out) { this.stopBreath(); this.clock.attack = Math.max(this.clock.attack, 0.8); this.settle(); } }
  }
  stopBreath() { if (!this.air) return; this.air = null; this.left = BELI.rest[1]; this.emit('breathstop'); }
  go(state) { if (state !== 'breathe') this.stopBreath(); super.go(state); }
  roam(player, others, dt) { if (this.air) this.tickBreath(player, others, dt); else if (this.ate > 0) { this.ate -= dt; this.speed = 0; this.move(others, dt, true); } /* she's down his throat: he stands there and swallows */ else super.roam(player, others, dt); }
  tick(player, others, dt = TICK) { this.t0 -= dt; this.t1 -= dt; this.still -= dt; this.skip -= dt; for (const [n, left] of this.bad) left > dt ? this.bad.set(n, left - dt) : this.bad.delete(n); this.after = player?.pos.clone() || null; if (!this.air) this.left = Math.max(0, this.left - dt); super.tick(player, others, dt); }
  kill() { this.stopBreath(); super.kill(); }

  // --- body ------------------------------------------------------------------------------------------
  // In: he rears up, chest out and arms drawn back, his mouth wide. Out: he bends into it, his face along the breath.
  stance(q, hand) {
    const a = this.air; if (!a) return; const B = BELI.breath, full = a.stage === 'in' ? soft(a.t / (B.in * 0.8)) : 1 - soft(a.t / 0.18), blow = a.stage === 'out' ? soft(a.t / 0.18) * (1 - soft((a.t - B.out + 0.3) / 0.3)) : 0, shake = blow * 0.03 * Math.sin(a.t * 47);
    q.pitch = -0.32 * full + 0.34 * blow; q.pelvisZ = 0.7 * full - 0.9 * blow; q.pelvisY += 0.25 * full - 0.5 * blow; q.twist = 0; q.roll = shake;
    const at = toFace(rotY(a.way.clone(), -this.yaw)); q.headYaw = at.yaw; q.headPitch = -at.up - q.pitch * 0.45 - 0.12 * full; q.headRoll = shake; q.jaw = a.stage === 'in' ? 0.55 + 0.45 * full : 1;
    for (const [s, x] of [['L', -1], ['R', 1]]) if (this.injured[s] <= 0) { q['hand' + s] = V(x * 5.2, 8.6, 3.2).lerp(V(x * 4.9, 5.6, -1.6), blow); hand[s] = 0.1; }
    q.curl = 0.7; if (!this.down) { q.footL.z -= 0.9 * full; q.footR.z += 1.2; }
  }
  // His jaw comes open at whoever flies at his face, and he only lifts his chin for it.
  watch(player, p, q) { const at = [q.pitch, q.pelvisZ]; super.watch(player, p, q); [q.pitch, q.pelvisZ] = at; if (['idle', 'turn'].includes(this.state) && !this.down) q.headPitch = Math.min(q.headPitch, 0.1); /* he looks down his nose at you */ }
  slouch(q, go, ph) {
    const breath = Math.sin(this.sway * 0.9), w = 1 - go, step = Math.sin(ph) * go; q.pelvisY += 0.1 * w + 0.04 * breath; q.pitch = -0.07 + 0.04 * go + 0.012 * breath * w; /* upright, his chest out. Mike, 2027-01-02: "new beli looks better but should not hunch" */ q.footL.x -= 0.2; q.footR.x += 0.2; q.footL.z += 0.2; q.footR.z += 0.2; q.curl = 0.3;
    this.loose = { L: 1.5 * step + 0.05 * breath, R: -1.5 * step - 0.05 * breath, ready: 0 };
  }
  // What his arms go round: his neck and head, both horns, and the beard.
  crown(p, j) {
    const turn = p.twist + p.headYaw, side = dir(j.shoulderR.clone().sub(j.shoulderL)), up = dir(j.headTop.clone().sub(j.neck)), front = V(-Math.sin(turn), 0, -Math.cos(turn)), right = dir(front.clone().cross(UP)).lerp(side, 0.2), on = (v) => j.neck.clone().addScaledVector(right, v.x).addScaledVector(up, v.y).addScaledVector(front, -v.z), chin = on(V(0, 0.1, -1.7));
    const list = [[j.chest, j.neck, 0.95], [j.neck, j.headTop, 1.15], [chin, chin.clone().add(V(front.x * 0.7, -3.75, front.z * 0.7)), 0.6]];
    for (const x of [-1, 1]) for (let i = 1; i < HORN.length; i++) list.push([on(HORN[i - 1].clone().multiply(V(x, 1, 1))), on(HORN[i].clone().multiply(V(x, 1, 1))), [0.6, 0.45, 0.35][i - 1]]);
    return list;
  }
}

// --- the rules, each step -----------------------------------------------------------------------------
// The wind into his mouth, before she moves. On her feet she's only dragged along (`dragged`), so she can run out of it. It lets go of her while she can't do a thing about it.
export function drawIn(game) {
  const p = game.player, B = BELI.breath; p.drawn = 0; p.slid = null; if (p.dead || p.grabbed || p.evade || p.helpless) return;
  for (const t of game.giants) {
    const k = t.king ? t.pull(p.pos) : 0; if (!k || t.world.blocked(t.joints.mouth, p.pos)) continue; const to = dir(t.joints.mouth.clone().sub(p.pos)), full = k / B.pull[0]; p.drawn = Math.max(p.drawn, full);
    if (p.grounded && !p.stand) { if (t.air.t < B.lifts) { p.slid = flat(to).multiplyScalar(soft(t.air.t / B.lifts) * B.feet * TICK); continue; } p.grounded = false; p.vel.y = Math.max(p.vel.y, B.up); p.pos.y += 0.1; p.next.copy(p.pos); } // he has his lungs half full, and she's off the ground
    if (!p.hooks.some((h) => h.state === 'attached')) { const side = p.vel.clone().addScaledVector(to, -p.vel.dot(to)); p.vel.addScaledVector(side, -Math.min(1, B.funnel * full * TICK)); } // it draws in from all round, so drifting past his mouth ends in it
    if (p.dash || p.burst) t.air.off = B.dash; const roped = p.hooks.some((h) => h.state === 'attached' && h.giant !== t), less = p.wallRun || p.wallSlide || p.skim || p.perched || t.air.off > 0 ? B.wall : roped ? B.rope : 1; t.air.off = Math.max(0, (t.air.off || 0) - TICK);
    p.vel.addScaledVector(to, k * less * clamp01((B.top - p.vel.dot(to)) / 12) * TICK);
  }
}
// Her feet hold her, so there the wind drags her over the snow (after her own step, and never into a wall).
export function dragged(p) { const s = p.slid; if (!s || !p.grounded || p.dead) return; for (const y of [-0.5, 0.4]) { const at = p.pos.clone().add(V(0, y, 0)); if (p.world.blocked(at, at.clone().addScaledVector(dir(s), 0.9))) return; } p.pos.add(s); p.next.add(s); }
// His mouth is wide open while he breathes in, and whoever gets to it is gone. What he blows turns her into a block of ice and takes a heart, once a breath. Mike never wants to be hit while she's stunned.
export function breathed(game, t) {
  const p = game.player, a = t.air; if (!a || p.safe || !p.canStun || p.helpless) return false;
  if (a.stage === 'in' || a.t < 0.1) { const m = t.joints.mouth; if ((a.stage === 'out' || a.t > BELI.breath.eats) && m.distanceTo(closestOnSegment(m, p.prevPos, p.pos)) < BELI.reach.mouth && !p.attacking) { t.stopBreath(); t.settle(); t.ate = 6; p.vel.set(0, 0, 0); game.die('eaten', t, 'bitten'); return true; } if (a.stage === 'in') return false; }
  if (a.hit || !t.inBreath(p.pos)) return false; a.hit = true; const last = game.hearts <= HEARTS.breath, grip = game.taps; game.hurt(HEARTS.breath, t); if (last) game.beaten = null;
  p.vel.multiplyScalar(0.4).addScaledVector(a.way, BELI.breath.throws * 0.5); p.freeze(last ? 0 : Math.round(STRUGGLE.ice(game.lost))); p.frozen.by = t; p.frozen.grip = grip; game.emit('frozen', { giant: t, last, point: p.pos.clone() }); return true; // solid, the moment it touches her. Mike: "his ice breath should instafreeze"
}
// One slash on his armor: the first cracks the piece, the second breaks it off. His helmet hangs down over his neck and is one thing wherever it's hit, the neck and its collar included. Every one throws her back off him, and a broken one a long way, so it's another way in each time. True if there was armor there.
// `clash`: her slash met the arm he was swiping with, and it's the clash that throws her (game.js).
export function hitPlate(game, t, part, point, more = false, clash = false) {
  const helm = /^(helm|neck)/.test(part), piece = helm ? 'helm' : part; if (helm ? !t.helmet : !t.armor[piece]) return false; const p = game.player, list = helm ? ['helmF', 'helmB'] : [piece], n = (t.worn[list[0]] || 0) + 1, broken = n >= BELI.hits; for (const k of list) t.worn[k] = n; t.alert = 100;
  if (broken) { if (!helm) t.breakArmor(piece); else { t.off.helmF = t.off.helmB = true; t.helmet = false; t.shed(); } t.left = Math.min(t.left, BELI.again); } t.contact = GIANT.chipGap; t.jolted = 0.5; p.earnRunes();
  game.emit('plate', { more, part: piece, broken, off: helm && broken, clash, giant: t, point: point.clone(), dir: dir(p.slashVel || p.vel), points: broken && !game.swing?.sent ? game.payCut(point, t) : 0 });
  if (!clash && !more && !game.swing?.sent) { (game.swing.ended ||= new Set()).add(t); const T = BELI.throws, v = Math.min(p.speed, T.top), way = flat(p.pos.clone().sub(helm ? t.joints.headTop : t.joints.chest)), out = way.lengthSq() > 0.5 ? dir(way) : t.forward.clone().negate(), far = broken ? T.broken : 1; p.rebound(out.multiplyScalar((T.out[0] + T.out[1] * v) * far).setY(T.up[0] + T.up[1] * v), T.slack); }
  return true;
}
// A slash on him anywhere but his bare neck.
export function cutBeli(game, t, part, more) {
  const p = game.player, s = part.slice(-1), at = t.point(part, p.pos); if (/^(helm|neck)/.test(part)) return hitPlate(game, t, part, at, more);
  if (/^fore/.test(part) && t.attack?.strike && t.attack.side === s && !t.attack.hit && !t.attack.spent && t.armor['arm' + s] && !game.swing?.sent) return game.clash(t, s); // the arm he's swiping with
  if (/^fore/.test(part)) { if (hitPlate(game, t, 'arm' + s, at, more)) return true; const cut = game.lop(t, 'hand' + s, more, () => t.hurtHand(s)); p.earnRunes(); game.emit('evade', { more, side: s, points: game.payCut(at, t), giant: t, point: cut.at || t.point('wrist' + s), dir: dir(p.slashVel || p.vel) }); return true; }
  if (hitPlate(game, t, 'leg' + s, at, more)) return true; const cut = game.lop(t, 'foot' + s, more, () => t.hurtKnee(s)); if (!cut.got) return false; p.earnRunes(); game.emit('knee', { more, side: s, both: false, again: false, points: game.payCut(at, t), giant: t, point: cut.at || t.point('ankle' + s), dir: dir(p.slashVel || p.vel) }); return true;
}
// Somewhere he fits, out of her sight if there is one.
export function wayIn(game) {
  const p = game.player.pos, far = (n) => Math.hypot(n.x - p.x, n.z - p.z), [from, to] = BELI.ring, all = roomy(game.city).nodes.filter((n) => far(n) > from && far(n) < to && !game.crowded(n, 9)), list = all.filter((n) => !game.sees(n)), open = list.length ? list : all; return open.length ? open[Math.floor(game.rand() * open.length)] : null;
}
