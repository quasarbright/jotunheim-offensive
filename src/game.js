// The rules of a run: giants arriving, cuts, grabs, score, streak and the end. No drawing here.
import { V, UP, clamp, clamp01, lookRotation, ratio, dir, flat, rng } from './math.js';
import { FREEZE, TICK, SLASH, HANDS, GIANT, SPAWN, TETHER, RANK, SCORE, STRUGGLE, CHOP, BUMP, GRAVITY, BURST, REACH, ARMOR, HEARTS, STARE, HEX, WOLF, RIDE, GRAND, PARRY, CROWD, STONE, BELI, capOf, nextIn, reachOf, wild } from './config.js';
import { Player } from './player.js';
import { Giant, EAT, sweepDistance } from './giant.js';
import { Starer, climbs, footOf } from './starer.js';
import { handOut } from './tokens.js';
import { spread } from './swarm.js';
import { Valkyrie, checkRides, parrySpear, spearMet, unhorse } from './valkyrie.js';
import { Witch } from './witch.js';
import { COVEN, SISTERS } from './coven.js';
import { flyShards, sendWave, shardAt, shardDue } from './icicles.js';
import { ballOf, holding, inHand } from './throw.js';
import { ballAt, ballOpen, dealBall, flyBall, sendBall } from './iceball.js';
import { BigWitch, LOOKS, hers } from './bigwitch.js';
import { bury, wake, wanted } from './graves.js';
import { Beli, breathed, cutBeli, dragged, drawIn, hitPlate, wayIn } from './beli.js';
import { askPowers, burn, endPowers, tickPowers } from './powers.js';
import { Stone, clank, crackChest, punched } from './stone.js';
import { Wolf } from './wolf.js';
import { DRUM, Drummer, reach } from './drummer.js';
import { closestOnSegment } from './world.js';
import { CHOP as CHOPS, chop, chopNeck, cutOn, limbOf, rehook, spot, stumpAt, swings } from './cuts.js';
import { Trees } from './trees.js';
import { answers, meetsHand, parries, inTime, beamDue, spellOpen, spellMet, checkBeams, sendSpell, flySpell, strayed } from './parry.js';

export { REACH };
// `flown` is the same with bursts allowed. `move` is what carried her into it: 'slide', 'wall', 'dash', 'jump', or null for the hook. `front` is 0 from behind to 1 straight at his front, see headOn. `air` is seconds of pure airtime, see noteAir.
// How a ball sits in a box: which way out is nearest, and how deep it is, or null.
const inBox = (p, r, c) => { let best = -Infinity, n = null; for (const pl of c.planes) { const s = pl.n.dot(p) - pl.d; if (s > r) return null; if (s > best) { best = s; n = pl.n; } } return { n, deep: r - best }; };
export function gradeKill({ speed, knee = false, move = null, far = 0, air = 0, flown = 0, front = 0, stunt = false, warrior = false, unseen = false, camped = false }) {
  const S = SCORE.speed, fast = S.points * ratio(speed, S.from, S.to) ** S.bend + S.extra * ratio(speed, S.to, S.top), leg = knee ? SCORE.leg : 1, by = SCORE.move[move] || 0, leapt = stunt && move === 'slide' ? SCORE.stunt.points : 0, long = far >= SCORE.far.from ? Math.min(SCORE.far.most, SCORE.far.points * far) : 0, up = (s) => (s >= SCORE.air.from ? Math.min(SCORE.air.most, SCORE.air.points * s) : 0), alone = up(air), helped = up(flown) * SCORE.air.burst, pure = Math.max(alone, helped), face = SCORE.front.most * front, strong = warrior ? SCORE.warrior : 0, sly = unseen && !camped ? SCORE.stealth : 0, early = camped ? SCORE.camped : 0, extra = by + leapt + strong + sly + early + long + pure + face;
  const worth = SCORE.base + fast, points = (worth + extra) * leg, bonuses = { ...(move && { [move]: by * leg }), stunt: leapt * leg, warrior: strong * leg, stealth: sly * leg, camped: early * leg, far: long * leg, front: face * leg, [alone >= helped ? 'air' : 'flown']: pure * leg, speed: fast * leg };
  return { points, bonuses, great: points - extra * leg >= SCORE.great };
}
// What a kill is called, by what it paid in the end.
export const rankOf = (points) => (points >= RANK.pulverized ? 'pulverized' : points >= RANK.shattered ? 'shattered' : points >= RANK.iced ? 'iced' : 'melted');

// How fast giants arrive this far into a run.
export function arrivals(time) {
  const along = (list) => { const i = list.findIndex(([t]) => t > time); if (i < 1) return list[i < 0 ? list.length - 1 : 0][1]; const [a, x] = list[i - 1], [b, y] = list[i]; return x + (y - x) * (time - a) / (b - a); };
  const few = SPAWN.few.filter(([t]) => t <= time).pop()[1], { from, every, time: long } = SPAWN.rest;
  return { wait: along(SPAWN.wait), alive: Math.floor(along(SPAWN.alive)), few, breather: time >= from && (time - from) % every < long };
}

// How long (s) until she's as near a point as she gets while a cut lasts.
const nearestIn = (point, p) => clamp(point.clone().sub(p.pos).dot(p.vel) / Math.max(1, p.vel.lengthSq()), 0, SLASH.releaseTime * 0.85); // not the very last of the swing: he may still move
// Whether letting go right now would cut, if you keep going the way you are.
export function cutsNow({ giant, part, point }, p) {
  if (part === 'neckSpot' && giant && giant.covers(p.pos)) return false; // its chin is down over it
  if (p.primed && !p.wound) return false; // still winding up
  return point.clone().sub(p.pos).addScaledVector(p.vel, -nearestIn(point, p)).length() <= reachOf(giant, part) * p.reach;
}

// Which way a giant's palm faces, level with the ground.
const palmOf = (t, s) => (t.palm ? dir(flat(t.palm(s))) : dir(UP.clone().cross(dir(flat(t.point('fingers' + s).sub(t.point('wrist' + s)))))));
// Out of his way, to the side she's on, not on along it and into the camera behind her.
const aside = (t, p) => { const h = dir(flat(t.h)), r = V(-h.z, 0, h.x); return r.multiplyScalar(p.pos.clone().sub(t.pos).dot(r) < 0 ? -1 : 1).addScaledVector(h, 0.25); };
const MEETS = { bigwitch: [], glacier: ['glacier'], sun: ['sun'], queen: ['dead'] }, SMALL = { witch: 'star', smallsun: 'sun', smallqueen: 'dead' }, LOOKED = { mountain: 'crag', runestone: 'slab' }; // who `?meet=` brings at once
export class Game {
  constructor(city, { seed = Date.now(), giants = true } = {}) {
    this.city = city; climbs(city); /* worked out while the page loads, not in the middle of a run */  this.world = city.world; this.seed = seed; this.spawning = giants;
    this.player = new Player(this.world, city.playerSpawn, 0); this.trees = new Trees(city);
    this.reset();
  }
  reset() {
    this.rand = rng(this.seed); this.trees.reset();
    this.player.reset(this.city.playerSpawn, 0); this.player.events.length = 0;
    this.giants = []; this.world.giants = this.giants; this.events = [];
    this.time = 0; this.kills = 0; this.score = 0; this.streak = 0; this.streakLeft = 0; this.bestStreak = 0; this.topKill = { points: 0, rank: 'killed', times: 1 }; this.topSpeed = 0; this.over = null; // the best single kill of the run, and the fastest (m/s)
    this.spawned = 0; this.made = 0; this.look = null; this.spawnIn = 0; this.killsSeen = 0; this.air = this.flown = 0; this.lastSpawn = -1; this.struggle = 0; this.grabTime = 0; this.heldF = false; this.dropAt = Infinity; this.playerContact = 0; this.swing = null; this.passes = []; this.lastSpeed = 0;
    this.hearts = HEARTS.full; this.warriorsDue = 0; this.gazeIn = STARE.soon; this.hexIn = HEX.soon; this.wolfIn = WOLF.soon; this.rideIn = RIDE.soon; this.grandIn = GRAND.wait; this.rallyIn = undefined; this.graves = []; this.spear = this.stuck = null; // graves: where giants died lately, for the big witch
  }
  emit(type, data = {}) { if (type === 'spawn') this.meet(data.giant); if (type === 'parry' && !data.more) this.parriedAt = this.time; this.events.push({ type, ...(this.swing && this.swing.sent ? { afar: true } : {}), ...data }); } // `afar`: something she sent back did it, not her own axes

  tick(input) {
    const p = this.player;
    this.time += TICK; if (input.look) this.look = input.look;
    this.world.decks = this.giants.filter((t) => !t.dead && !t.aloft && !t.buried && Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z) < 14).flatMap((t) => t.decks());
    if (!this.over) { drawIn(this); p.tick(askPowers(this, input)); dragged(p); this.noteAir(); }
    this.takeTurns(); for (const t of this.giants) { t.tick(this.over ? null : p, this.giants); for (const k in t.cuts) if (t.cuts[k].solid > 0) t.cuts[k].solid -= TICK; } wake(this);
    if (this.giants.some((t) => t.gone)) for (const g of this.graves) if (g.body?.gone) g.body = null; /* or every picture of a replay holds him for as long as his grave is there */
    this.giants = this.world.giants = this.giants.filter((t) => !t.gone);
    this.shield(); if (!this.over) { tickPowers(this); this.checkGrab(input); this.checkCrash(); this.checkSlash(); if (!p.fire) this.brush(); this.trees.swing(this); this.checkSpells(); checkRides(this); this.checkGiantHits(); if (p.frozen) { if (p.frozen.broke) { if (p.frozen.crashed) this.die('frozen', p.frozen.by, 'crashed'); else this.die('frozen', p.frozen.by); } } else if (this.beaten && (!p.stun || p.stun.down)) this.die('beaten', this.beaten, this.beaten.beast ? 'wolf' : this.beaten.rides ? 'speared' : 'beaten'); }
    this.trees.tick(this);
    if (this.spawning) { this.spawn(); this.seat(); this.conjure(); this.prowl(); this.muster(); this.summon(); this.loom(); this.rally(); }
    if (this.streak && !this.over && (this.streakLeft -= TICK) <= 0) { const down = this.streak >= SCORE.blaze; this.streak = down ? SCORE.fire : 0; this.streakLeft = down ? SCORE.streak : 0; } // Mike: "blue should fade down into yellow, which should fade down into nothing"
    for (const e of p.events) this.events.push({ ...e, who: 'player' });
    p.events.length = 0;
    for (const t of this.giants) { this.events.push(...t.events); t.events.length = 0; }
  }

  // `air` is how long you've flown on nothing but jumps: a hook, a burst, the ground, a roof or a giant's hand starts it over.
  // Running along a wall and jumping off it counts, and holding still on one only stops the clock.
  noteAir() {
    const p = this.player; if (p.grounded || p.grabbed || p.hooks.some((h) => h.state !== 'idle')) this.air = this.flown = 0; else if (!p.slammed && !p.wallSlide && !p.perched && !p.rest && !p.hang) { this.air += TICK; this.flown += TICK; }
    if (p.events.some((e) => e.type === 'burst')) this.air = 0; // `flown` goes on through bursts
  }

  // --- arrivals --------------------------------------------------------------------------------
  spawn() {
    const p = this.player.pos, out = this.giants.filter((t) => !t.dead && !t.perched && !t.beast && !t.raised && !t.king), alive = out.length - Math.min(SPAWN.cripples, out.filter((t) => t.crippled).length), now = arrivals(this.time), d = (n) => Math.hypot(n.x - p.x, n.z - p.z);
    const add = (n) => { const yaw = n.yaw ?? Math.atan2(p.x - n.x, p.z - n.z), t = this.stoneNext() ? this.addStone(V(n.x, 0, n.z), yaw) : this.addGiant(V(n.x, 0, n.z), yaw, this.warriorNext()); if (t.warrior) this.dress(t); this.spawned++; this.spawnIn = now.wait; return t; };
    const only = !this.kills && this.time < SPAWN.alone ? this.giants.reduce((a, t) => (!t.dead && !t.crippled && !t.perched && !t.beast && (!a || d(t.pos) < d(a.pos)) ? t : a), null) : null; for (const t of this.giants) t.lure = only && t !== only ? null : p;
    if (!this.spawned) { // the first few are already in town with their backs to you, so a run starts quickly
      for (let i = 0; i < SPAWN.start; i++) { const near = this.city.nodes.filter((n) => d(n) > SPAWN.from + 40 * i && d(n) < SPAWN.from + 60 + 40 * i && !this.crowded(n, SPAWN.apart)); if (near.length) add(near[Math.floor(this.rand() * near.length)]); }
      if (this.spawned) return;
    }
    const k = Math.min(wild(this.kills), CROWD.giants); now.alive = Math.round(this.most(now.alive) * k); now.wait /= k; now.few *= k; if (this.kills > 2) now.few = Math.max(now.few, 2); now.few = Math.min(now.few, now.alive);
    if (this.kills > this.killsSeen) { this.killsSeen = this.kills; if (alive < now.alive) this.spawnIn = Math.min(this.spawnIn, SPAWN.soon); }
    if (alive < now.few) this.spawnIn = Math.min(this.spawnIn, SPAWN.soon);
    const none = !this.giants.some((t) => !t.dead && !t.crippled); if (none) this.spawnIn = 0; // Mike: "an enemy should spawn in if there are no more enemies"
    if (alive >= now.alive || this.full || (this.spawnIn -= TICK) > 0 || now.breather && !none) return;
    // Up out of the snow in a street, near enough that you see him rise and can be on him in seconds: one you're looking at if there is one. Else in at the furthest gate.
    const open = (list) => list.filter((n) => !this.crowded(n, 9)), [from, to] = SPAWN.ring, ring = open(this.city.nodes).filter((n) => d(n) > from && d(n) < to), seen = ring.filter((n) => this.sees(n)), list = seen.length ? seen : ring;
    const spot = list.length ? list[Math.floor(this.rand() * list.length)] : open(this.city.giantSpawns).reduce((a, n) => (!a || d(n) > d(a) ? n : a), null); if (!spot) { this.spawnIn = 0.5; return; }
    add(spot).climbOut();
    for (let more = Math.min(SPAWN.group.filter(([k]) => k <= this.kills).pop()[1] - 1, now.alive - alive - 1); more > 0 && !this.full; more--) { const off = (n) => Math.hypot(n.x - spot.x, n.z - spot.z), next = open(this.city.nodes).filter((n) => d(n) > SPAWN.clear && off(n) < SPAWN.near).reduce((a, n) => (!a || off(n) < off(a) ? n : a), null); if (!next) break; add(next).climbOut(); }
  }
  // Laser giants come up out of the snow like the others, at the foot of a wall they can climb: the town's or, about half the time, a house's. Where she's looking, if there's one there. Mike: "it doesn't really make sense for the laser guy to just come up through a roof. So maybe he should have to come out of the ground and then climb up".
  seat() {
    const p = this.player.pos, up = this.giants.filter((t) => t.perched && !t.aloft && !t.grand && !t.dead && !t.crippled), most = capOf(STARE, this.kills), apart = STARE.apart[most > 3 ? 1 : 0]; if (this.over || up.length >= most || this.full || (this.gazeIn -= TICK) > 0) return; this.gazeIn = 1;
    const far = (s) => Math.hypot(s.at.x - p.x, s.at.z - p.z), [from, to] = STARE.seat, open = (list) => list.filter((s) => far(s) > from && far(s) < to && !up.some((t) => Math.hypot(t.pos.x - s.at.x, t.pos.z - s.at.z) < apart) && !this.crowded(footOf(s), 14)), walls = open(climbs(this.city)), roofs = walls.filter((s) => s.slope), wall = walls.filter((s) => !s.slope), free = roofs.length && (!wall.length || this.rand() < STARE.roof) ? roofs : wall; if (!free.length) return;
    const seen = free.filter((s) => this.sees(footOf(s))), list = seen.length ? seen : free; this.addStarer(list[Math.floor(this.rand() * list.length)], true).rise(); this.gazeIn = nextIn(STARE, most);
  }
  // As big as the crowd gets.
  get full() { let n = 0; for (const t of this.giants) if (!t.dead) n++; return n >= CROWD.full; }
  // Everybody who shoots, casts or charges needs a token for it (src/tokens.js), and valkyries keep apart in the sky.
  takeTurns() { let n = 0; for (const t of this.giants) if (t.rides && !t.dead) t.fan = n++ % 4; handOut(this); spread(this); dealBall(this); }
  addStarer(s, climbs = false) { const t = new Starer(this.city, s.at, s.yaw, this.rand, s.slope); if (climbs) t.climb(s); this.giants.push(t); this.emit('spawn', { giant: t }); return t; }
  // Witches come out of the sky by themselves, where you can see them if there's a good spot there.
  conjure() {
    const up = this.giants.filter((t) => t.aloft && !t.rides && !t.dead && !t.raised).length, meet = SMALL[this.meets], most = Math.max(meet ? 1 : 0, capOf(HEX, this.kills)); if (this.over || up >= most || this.full || (this.hexIn -= TICK) > 0) return; this.hexIn = meet ? 5 : nextIn(HEX, most); if (meet === 'dead' && !this.graves.length) this.layDead();
    const who = meet || this.nextSister(), dead = who === 'dead' && wanted(this.graves.filter((g) => g.what !== 'grand'), 1)[0], p = this.player.pos; this.addWitch(dead ? COVEN.dead.beside(this.world, this.rand, dead.at, p) : Witch.spot(this.world, this.rand, p, this.look), who); // the one who raises the dead comes straight to them
  }
  // The three of them take turns, the one with the ice tracker first. The one who raises the dead is passed over while there's nobody to raise.
  nextSister() { for (;;) { const k = SISTERS[this.sisters = ((this.sisters ?? -1) + 1) % SISTERS.length]; if (k !== 'dead' || !this.giants.some((t) => t.magic?.raises && !t.dead) && this.graves.some((g) => !g.up && g.what !== 'grand')) return k; }
  }
  addWitch(at, guise = 'star') { const p = this.player.pos, t = new COVEN[guise](this.city, at, Math.atan2(at.x - p.x, at.z - p.z), this.rand); if (t.magic?.raises) t.graves = this.graves; this.giants.push(t); this.emit('spawn', { giant: t }); this.emit('appear', { giant: t, point: t.point('chest') }); return t; }
  // Wolves come trotting in from a street you aren't looking at.
  prowl() {
    const up = this.giants.filter((t) => t.beast && !t.dead).length, most = Math.max(this.meets === 'wolf' ? 1 : 0, WOLF.on ? capOf(WOLF, this.kills, false) : 0); if (this.over || (this.wolfIn -= TICK) > 0 || up >= most || this.full) return; this.wolfIn = 1; const p = this.player.pos, far = (n) => Math.hypot(n.x - p.x, n.z - p.z), list = this.city.nodes.filter((n) => far(n) > 70 && far(n) < 140 && !this.crowded(n, 12) && !this.sees(n)); if (!list.length) return;
    const n = list[Math.floor(this.rand() * list.length)]; this.addWolf(V(n.x, 0, n.z)); this.wolfIn = nextIn(WOLF, most);
  }
  // `?meet=wolf` brings him already after you.
  addWolf(at, yaw = Math.atan2(at.x - this.player.pos.x, at.z - this.player.pos.z)) { const t = new Wolf(this.city, at, yaw, this.rand); t.lure = this.player.pos; if (this.meets === 'wolf') t.alert = 100; /* he howls and comes at once */ this.giants.push(t); this.emit('spawn', { giant: t }); return t; }
  // Which armor a warrior turns up in: on both arms from the start, so nobody flies in from the front for free, and on a leg likelier the more you've killed. One leg at least is always bare. Mike: "we should always have at least one thing unarmored", "make it random which armor a warrior has, and each armor piece becomes more likely over time".
  dress(t) {
    const { from, to, bare, both, legs } = SPAWN.armor, late = ratio(this.kills, from, to), now = ([a, b]) => a + (b - a) * late, arms = this.rand(), one = this.rand() < 0.5; for (const n of ['legL', 'legR']) t.armor[n] = this.rand() < now(legs);
    const none = arms < now(bare), two = arms > 1 - now(both); t.armor.armL = two || !none && one; t.armor.armR = two || !none && !one;
    if (t.armor.legL && t.armor.legR) t.armor[this.rand() < 0.5 ? 'legL' : 'legR'] = false;
  }
  // Valkyries come flying in from far off, where you're looking.
  muster() {
    this.drop(); const up = this.giants.filter((t) => t.rides && !t.dead && !t.raised && !t.dropped).length, most = Math.max(this.meets === 'valkyrie' ? 1 : 0, capOf(RIDE, this.kills)); if (this.over || up >= most || this.full || (this.rideIn -= TICK) > 0) return; this.rideIn = this.meets === 'valkyrie' ? 5 : nextIn(RIDE, most); this.addValkyrie(Valkyrie.spot(this.rand, this.player.pos, this.look));
  }
  // Now and then one comes without a horse: she drops out of the sky into a street ahead of you, so you see her over the roofs, and runs at you. She never counts as one of those who fly. Mike: "maybe we could just have some Valkyrie spawn in on the ground directly, but very rare. And that won't count against the flying Valkyrie spawn count".
  drop() {
    const F = RIDE.foot, meet = this.meets === 'valkyriefoot'; if (this.over || this.giants.some((t) => t.dropped && !t.dead) || (this.dropIn = (this.dropIn ?? (meet ? 2 : F.every / 2)) - (meet || this.kills >= F.from ? TICK : 0)) > 0) return; this.dropIn = 1; const p = this.player.pos, far = (n) => Math.hypot(n.x - p.x, n.z - p.z), list = this.city.nodes.filter((n) => far(n) > F.off[0] && far(n) < F.off[1] && !this.crowded(n, 9) && dir(V(n.x - p.x, 0, n.z - p.z)).dot(dir(flat(this.look || V(0, 0, -1)))) > 0.8); if (!list.length) return;
    const n = list[Math.floor(this.rand() * list.length)], t = this.addValkyrie(V(n.x, Math.max(F.high, p.y + 12), n.z)); t.dropped = true; t.unseat(V()); t.vel.set(0, -F.falls, 0); t.thrown = false; t.dazed = F.lands; this.dropIn = meet ? 5 : F.every;
  }
  // When somebody of a kind you hadn't met in this run last came, and whether that's only just been: then the rare ones wait.
  meet(t) { const known = this.known ||= new Set(), kind = t.constructor.name + (t.warrior ? 'W' : ''); if (!known.has(kind)) { known.add(kind); this.newAt = this.time; } }
  get newcomer() { return this.time < (this.newAt || 0) + STONE.apart; }
  // The war drummer: one at a time, drum or no drum, and rare. He comes up out of the snow a good way off, blows his horn, and then drums. Mike: "drummer should only show up when there are lots of enemies for now", so he waits for a crowd, comes up in the thick of it, and a full town doesn't keep him out. With `?meet=drummer` he comes at once, with a few others about.
  rally() {
    const meet = this.meets === 'drummer'; if (this.over || !meet && (this.meets || this.kills < DRUM.from) || this.giants.some((t) => t.drummer && !t.dead && (t.drum || !meet)) || (this.rallyIn = (this.rallyIn ?? (meet ? 2 : DRUM.soon)) - TICK) > 0 || !meet && (this.newcomer || this.giants.filter((t) => !t.dead).length < DRUM.crowd)) return; const p = this.player.pos, far = (n) => Math.hypot(n.x - p.x, n.z - p.z), list = this.city.nodes.filter((n) => far(n) > (meet ? DRUM.meets[0] : DRUM.close) && far(n) < DRUM.meets[1] && !this.crowded(n, 9)); if (!list.length) return;
    const about = (n) => this.giants.filter((t) => !t.dead && Math.hypot(t.pos.x - n.x, t.pos.z - n.z) < DRUM.near).length, most = meet ? 0 : Math.max(...list.map(about)), best = meet ? list : list.filter((n) => about(n) >= most - 1); if (!meet && most < DRUM.about) return; const n = best[Math.floor(this.rand() * best.length)], yaw = (q) => Math.atan2(p.x - q.x, p.z - q.z) + Math.PI, near = this.city.nodes.filter((q) => q !== n && far(q) > 30 && !this.crowded(q, 9)).sort((a, b) => Math.hypot(a.x - n.x, a.z - n.z) - Math.hypot(b.x - n.x, b.z - n.z)); this.addDrummer(V(n.x, 0, n.z), yaw(n)).climbOut(); this.rallyIn = meet ? 15 : DRUM.every; if (!meet) return;
    for (let i = Math.min(near.length, 4 - this.giants.filter((t) => !t.dead).length); i > 0; i--) { const q = near.shift(), t = this.addGiant(V(q.x, 0, q.z), yaw(q), i % 2 === 0); if (t.warrior) this.dress(t); t.climbOut(); }
  }
  addDrummer(at, yaw = 0) { const t = new Drummer(this.city, at, yaw, this.rand); t.lure = this.player.pos; this.giants.push(t); this.emit('spawn', { giant: t }); return t; }
  // Who the drum protects right now: everybody near him but himself, flyers and witches too, from when a wave off the drum has gone over them. `warding` is how much of one is black, and only all of it protects. They can still do anything to her. When he stops, for whatever reason, it's off everybody at once.
  shield() {
    for (const t of this.giants) if (t.fellOn) { t.fellOn = false; if (!t.dead) this.breakDrum(t, true); } // off his feet he fell on it
    const d = this.giants.find((t) => t.beating), from = d?.joints.drum, off = [], on = [];
    for (const t of this.giants) {
      const was = t.warding || 0, mid = d && !t.drummer && !t.dead && !t.buried && (t.joints?.chest || t.pos), far = mid ? mid.distanceTo(from) : Infinity; let now = 0;
      if (was) { if (far < DRUM.far) now = Math.min(1, was + TICK / DRUM.covers); } else if (far < DRUM.near && d.pulses.some((a) => reach(a) >= far - 3 && reach(a - TICK) < far + 3)) { now = TICK / DRUM.covers; t.wardWay = dir(mid.clone().sub(from)); on.push(t); }
      if (was && !now && !t.dead && !t.buried) off.push(t); if (now !== was) t.warding = now; t.warded = now >= 1;
    }
    const close = (list) => list.reduce((a, t) => (!a || t.pos.distanceTo(this.player.pos) < a.pos.distanceTo(this.player.pos) ? t : a), null); if (on.length) this.emit('wardup', { giants: on, point: close(on).pos.clone().setY(6) }); if (off.length) this.emit('wardbreak', { giants: off, all: !d, point: close(off).pos.clone().setY(6) });
  }
  // A slash on somebody the drum protects rings off: nothing of his breaks, whatever it was going for, and he's stunned. Something sent back at him does the same. Mike: "I guess they just don't die even with a slash. But maybe they get stunned at least".
  clang(t, point, more = false) {
    const p = this.player, s = this.swing, sent = !s || !!s.sent; if (sent && this.time - (t.rungAt ?? -9) < 0.5) return true; t.rungAt = this.time; if (s && !sent) { (s.ended ||= new Set()).add(t); s.hit = true; for (const w of this.passes) if (w.t === t) w.used = true; }
    t.contact = Math.max(t.contact, 0.3); t.alert = 100; if (!sent && !more) p.aimSlice(point); if (!sent) p.earnRunes(); const stuns = t.clang(sent ? null : p.pos, p); this.emit('ward', { more, stuns, sent, giant: t, point: point.clone(), dir: dir(p.vel) }); return true;
  }
  // The drum comes apart, and with it everything it did. He's an ordinary warrior from then on.
  breakDrum(t, more = false) {
    if (!t.drum) return; const p = this.player, point = t.point('drum'), points = this.payCut(point, t, SCORE.tempo); if (this.swing) this.swing.hit = true; for (const w of this.passes) if (w.t === t && w.part === 'drum') w.used = true; if (!t.breakDrum()) return; p.earnRunes(); this.emit('drumbreak', { more, points, giant: t, point, dir: dir(p.vel) });
  }
  addValkyrie(at) { const p = this.player.pos, t = new Valkyrie(this.city, at, Math.atan2(at.x - p.x, at.z - p.z), this.rand); this.giants.push(t); this.emit('spawn', { giant: t }); return t; }
  // The big witches, as different from each other as can be. Whoever was raised never counts toward how many there can be, of any kind. Mike: "Resurrection should not care about limits at all". `?meet=bigwitch` brings her at once, with a few of the dead about.
  summon() {
    const all = this.giants.filter((t) => t.grand && !t.dead), up = all.filter((t) => !t.raised).length, most = Math.max(this.grandMeet ? 1 : 0, capOf(GRAND, this.kills)); if (this.over || up >= most || this.full || (this.grandIn -= TICK) > 0) return; this.grandIn = this.grandMeet ? 8 : nextIn(GRAND, most); const p = this.player.pos;
    if (this.grandMeet && !this.graves.length) this.layDead();
    let at = null; for (let i = 0; i < 6 && (!at || all.some((t) => Math.hypot(t.pos.x - at.x, t.pos.z - at.z) < GRAND.apart)); i++) at = BigWitch.spot(this.world, this.rand, p, this.look); this.addBigWitch(at);
  }
  // Beli comes up out of the snow somewhere he fits, where you aren't looking, one at a time. So far only with `?meet=beli`.
  loom() {
    const meet = this.meets === 'beli', most = meet ? 1 : BELI.come.filter(([k]) => k <= this.kills).pop()[1]; if (this.over || this.giants.filter((t) => t.king && !t.dead).length >= most || (this.beliIn = (this.beliIn ?? (meet ? 2 : BELI.every / 3)) - TICK) > 0) return; this.beliIn = 1;
    const n = wayIn(this); if (!n) return; this.addBeli(V(n.x, 0, n.z)).climbOut(); this.beliIn = meet ? 5 : BELI.every;
  }
  addBeli(at, yaw = Math.atan2(at.x - this.player.pos.x, at.z - this.player.pos.z)) { const t = new Beli(this.city, at, yaw, this.rand); this.giants.push(t); this.emit('spawn', { giant: t }); return t; }
  // A few of the dead not far from you, for `?meet=`.
  layDead() { const p = this.player.pos, far = (n) => Math.hypot(n.x - p.x, n.z - p.z), near = this.city.nodes.filter((n) => far(n) > 35 && far(n) < 100 && !this.crowded(n, 9)); const told = this.events.length; const at = []; for (let i = 0; i < 3 && near.length; i++) { const list = near.filter((n) => at.every((o) => Math.hypot(n.x - o.x, n.z - o.z) < TETHER.close - 4)); if (!list.length) break; const n = list[Math.floor(this.rand() * list.length)]; near.splice(near.indexOf(n), 1); at.push(n); const t = [() => this.addWitch(V(n.x, 20, n.z)), () => this.addValkyrie(V(n.x, 12, n.z)), () => this.addGiant(V(n.x, 0, n.z), 0)][i](); this.giants.pop(); bury(this, t); } this.events.length = told; }
  // `guise`: which of her looks. Left out, it's the next one round, from a different one each run.
  // `?meet=glacier`, `?meet=sun` and `?meet=queen` always bring that one.
  get grandMeet() { return !!MEETS[this.meets]; }
  nextLook() { const next = () => LOOKS[this.guises = ((this.guises ?? Math.floor(this.rand() * LOOKS.length)) + 1) % LOOKS.length], up = (k) => this.giants.filter((t) => t.grand && !t.dead && t.guise === k).length, least = Math.min(...LOOKS.map(up)); let k = next(); while (up(k) > least) k = next(); return k; }
  addBigWitch(at, guise = MEETS[this.meets]?.[0] || this.nextLook()) { const p = this.player.pos, t = new BigWitch(this.city, at, Math.atan2(at.x - p.x, at.z - p.z), this.rand, this.graves, guise); this.giants.push(t); this.emit('spawn', { giant: t }); if (!t.magic.haunts) this.emit('appear', { giant: t, point: t.point('chest') }); return t; }
  warriorNext() { if (this.meets === 'warrior' || this.meets === 'iceball') return true; /* `?meet=warrior`, `?meet=iceball` */ const share = SPAWN.warriors.filter(([k]) => k <= this.kills).pop()[1]; if ((this.warriorsDue += share) < 1) return false; this.warriorsDue -= 1; return true; }
  // The most that can be alive right now: few at first, and more the better you do, up to `limit`.
  most(limit = arrivals(this.time).alive) { return Math.min(limit, Math.max(this.kills + 1, SPAWN.most.filter(([t]) => t <= this.time).pop()[1], this.time > SPAWN.most.at(-1)[0] ? limit : 0)); }
  crowded(n, room) { return this.giants.some((t) => Math.hypot(t.pos.x - n.x, t.pos.z - n.z) < room); }
  // Too close, or in front of you with nothing in the way of its head or chest.
  sees(n) {
    const eye = this.player.pos, to = V(n.x, 7 + (n.y || 0), n.z).sub(eye), d = to.length();
    if (d < SPAWN.clear) return true;
    if (!this.look || to.normalize().dot(this.look) < SPAWN.inView) return false;
    return [7, 14].map((y) => y + (n.y || 0)).some((y) => { const ray = V(n.x, y, n.z).sub(eye), l = ray.length(), hit = this.world.raycast(eye, ray.normalize(), l); return !hit || hit.giant; });
  }
  // Hrungnir's kin. `look`: the Mountain or the Runestone, either one as it comes. Only the looks differ.
  addStone(pos, yaw = 0, look = LOOKED[this.meets] || (this.rand() < 0.5 ? 'crag' : 'slab')) { const t = new Stone(this.city, pos, yaw, this.rand, look); this.giants.push(t); this.emit('spawn', { giant: t }); return t; }
  // Whether the next one up is made of stone: so far only with `?meet=stone` (either look) or `?meet=mountain` and `?meet=runestone`, and then every other one is.
  // Now and then one of those who come up is stone: the last of the new ones you meet, and never in the same moments as another you've never met. Dealt out evenly, like the warriors.
  stoneNext() {
    if (this.meets === 'stone' || LOOKED[this.meets]) return !((this.stones = (this.stones ?? -1) + 1) % 2); if (this.meets) return false;
    const now = STONE.come.filter(([k]) => k <= this.kills).pop();
    if (!now[1]) return false; this.stonesDue = Math.min(1, (this.stonesDue ?? 1) + now[1]); if (this.stonesDue < 1 - 1e-6 || this.newcomer || this.giants.filter((t) => t.stone && !t.dead).length >= now[2]) return false; this.stonesDue = 0; return true;
  }
  addGiant(pos, yaw = 0, warrior = false) { const t = new Giant(this.city, pos, yaw, this.rand, warrior, this.made = (this.made || 0) + 1); this.giants.push(t); this.emit('spawn', { giant: t }); return t; }

  // --- cuts ---------------------------------------------------------------------------------------
  // The parts of a giant you're close enough to cut right now. The neck and the legs count from any side, and the laser giant's open third eye from the front.
  // The whole path since the last step is checked, so nothing is too fast to hit.
  partsInReach(t, to = this.player.pos) { // `to`: the other end of the path, for asking about a little later
    const p = this.player, by = (part) => sweepDistance(p.prevPos, to, t.point(part, p.pos)), now = t.in(to).z, was = t.in(p.prevPos).z, out = [];
    if (t.buried || Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z) > 14 * (t.size || 1)) return out;
    if (t.king) { for (const part of t.spots) { const d = by(part); if (d <= reachOf(t, part) * p.reach && !(part === 'neckSpot' && t.covers(p.pos))) out.push({ part, d }); } return out.sort(this.closer(t)); }
    if (t.stone) { const d = by('neckSpot'); if (d <= REACH.neckSpot * p.reach && (t.shows(p.prevPos) || t.shows(to))) out.push({ part: 'neckSpot', d }); return out; } // only his chest, and only from the front
    if (t.beast) { for (const part of t.parts) { const d = by(part); if (d <= (part === 'neckSpot' ? REACH.neckSpot : REACH.calf) * p.reach) out.push({ part, d }); } return out.sort(this.closer(t)); }
    const neckSpot = by('neckSpot'); if (neckSpot <= (t.climbing && t.perched ? REACH.hangs : REACH.neckSpot) * p.reach && !t.covers(p.pos)) out.push({ part: 'neckSpot', d: neckSpot });
    if (t.drum && t.point('drum')) { const d = Math.max(0, by('drum') - DRUM.size); if (d <= REACH.calf * p.reach) out.push({ part: 'drum', d }); }
    if (t.aloft) return out;
    if (t.perched) { const eye = by('eyes'), flat = t.downAs === 'back'; if (t.eyeOpen && eye <= REACH.eyes * p.reach && (flat || p.vel.dot(t.forward) <= 0.4 * p.speed + 0.5) && (flat || Math.min(now, was) < t.local.eyes.z + 0.35)) out.push({ part: 'eyes', d: eye }); for (const s of ['L', 'R']) if (t.injured[s] <= 0) { const d = Math.min(by('wrist' + s), by('fingers' + s)); if (d <= REACH.calf * p.reach) out.push({ part: 'wrist' + s, d }); } if (t.legsOpen) for (const s of ['L', 'R']) if (!t.footless[s]) { const d = Math.min(by('ankle' + s), by('calf' + s), by('heel' + s)); if (d <= REACH.calf * p.reach) out.push({ part: 'calf' + s, d }); } return out.sort(this.closer(t)); }
    // The leg, from the knee down to the heel.
    // The other one too while it's on a knee, which tips it over.
    if (t.injured.knee <= 0 && !t.down || t.down && !t.downAs && t.injured.knee > 0) for (const s of ['L', 'R']) if (!t.footless[s] && !t.cutLegs[s]) { const d = Math.min(by('knee' + s), by('calf' + s), by('heel' + s)); if (d <= (p.grounded ? REACH.step : REACH.calf) * p.reach) out.push({ part: 'calf' + s, d }); }
    // Down in the snow, a foot that's grown back can come off again, also while it gets up.
    if (t.downAs === 'back' || t.downAs === 'sit' && (t.state !== 'rise' || t.t < 2.7)) for (const s of ['L', 'R']) if (!t.footless[s]) { const d = Math.min(by('knee' + s), by('calf' + s), by('heel' + s)); if (d <= REACH.calf * p.reach) out.push({ part: 'calf' + s, d }); }
    // Both feet gone and sat down in the snow: the hands it props itself up on. Lose those too and it falls on its back.
    if (t.downAs === 'sit' && t.state !== 'rise') for (const s of ['L', 'R']) if (t.injured[s] <= 0) { const d = Math.min(by('wrist' + s), by('fingers' + s)); if (d <= REACH.calf * p.reach) out.push({ part: 'wrist' + s, d }); }
    return out.sort(this.closer(t));
  }
  // Everything letting go right now would cut, for the tests and the Gallery's own hands (nothing on screen shows it): what she's going for first. `now`: it's in reach. Without it, it only will be if she goes on like this.
  // A slash also takes one spot on every other giant, by the same rules as `sweep` and `cut`, and whatever else the blades go through (`brush`). A hand on its way to her comes before the rest of that giant, unless that is in reach already.
  // Where a warrior's hand is in the way of his neck, that hand is what gets cut.
  guarded(c) { const p = this.player; return c.part === 'neckSpot' && c.giant.guards(p.pos); }
  guardNow(c) { return this.guarded(c) && cutsNow({ part: 'guard', point: c.point }, this.player); } // any slash takes a hand, charged or not
  slashTargets() { return [...this.spellMark(), ...this.picks()].map((c) => (this.guarded(c) ? { ...c, part: 'hand' + c.giant.coverSide, now: c.now || this.guardNow(c), point: c.giant.hand(c.giant.coverSide) } : c)); }
  // Her spell on its way, and a beam about to fire. `now`: a slash sends it back.
  spellMark() { const p = this.player; if (p.attacking || p.grabbed) return []; const ball = ballOpen(this); return [...(ball.due < 1 ? [{ giant: this.ball ? this.ball.by : this.scooped.t, part: 'spell', point: ballAt(this).clone(), now: inTime(p, ball.due, ball.lasts) || p.ready && ball.due <= 0 }] : []), ...this.giants.filter((t) => t.coming).sort((a, b) => a.spell.far - b.spell.far).slice(0, 1).map((t) => ({ giant: t, part: 'spell', point: t.spell.pos.clone(), now: inTime(p, spellOpen(t, p).due, spellOpen(t, p).lasts) || p.ready && spellMet(t, p) })), ...this.giants.filter((t) => shardDue(t, p) < 1).slice(0, 1).map((t) => ({ giant: t, part: 'spell', point: shardAt(t, p), now: inTime(p, shardDue(t, p)) || p.ready && shardDue(t, p) <= 0 })), ...this.giants.filter((t) => t.perched && !t.aloft && !t.grand && beamDue(t) < 1 && t.clear(p.pos)).slice(0, 1).map((t) => ({ giant: t, part: 'spell', point: t.source, now: inTime(p, beamDue(t)) }))]; }
  picks() {
    const p = this.player; if (p.attacking || p.grabbed || p.evade) return []; const aim = p.nearestGiant(), hand = p.handComing(), list = aim ? [{ giant: aim.giant, part: aim.part, point: aim.point, now: cutsNow(aim, p) }] : [];
    if (hand && !list.some((c) => c.giant === hand.giant && c.now)) { const h = { ...hand, now: this.handNow(hand) }, i = list.findIndex((c) => c.giant === hand.giant); if (i < 0) list.push(h); else list[i] = h; }
    if (!aim || !p.primed || !p.deadly) return list;
    const ahead = (s) => p.pos.clone().addScaledVector(p.vel, s), soon = ahead(SLASH.sees[0]), later = ahead(SLASH.sees[1]);
    for (const t of this.giants) {
      if (t.dead || t.contact > 0 || list.some((c) => c.giant === t && c.part[0] === 'h')) continue; const mine = t === aim.giant, other = aim.part === 'calfL' ? 'calfR' : 'calfL'; if (mine && (!/^calf/.test(aim.part) || t.down)) continue;
      const pick = (to) => { const parts = this.partsInReach(t, to).map((c) => c.part); return mine ? parts.find((c) => c === other) : parts.find((c) => c === 'neckSpot') || (p.deadly && p.neckAhead(t) ? 'neckSpot' : parts[0]); };
      const near = mine ? p.pos : soon, now = this.partsInReach(t, near).length ? pick(near) : null, /* both heels only fall together if the second is in reach when the first is hit */ part = now || (this.partsInReach(t, later).length ? pick(later) : null); if (part) list.push({ giant: t, part, point: t.point(part, p.pos), now: !!now && this.partsInReach(t, near).some((c) => c.part === part) && !(mine && this.passes.some((w) => w.t === t && w.part === part && this.time - w.at > SLASH.late - 0.06)) });
    }
    return list;
  }
  // Whether slashing now meets a hand that's reaching for her: one let go cuts a hand that arrives within its first few frames, and a fresh press has its wind-up as well.
  handNow({ giant, side, point }) {
    const p = this.player, range = (giant.king ? BELI.reach : REACH)[giant.attack?.kind === 'back' ? 'back' : 'hand']; if (!p.freeHands || p.primed && !p.wound || p.time - p.releasedAt < SLASH.evadeGap || giant.contact > 0 || !giant.liveHands.includes(side)) return false;
    return point.distanceTo(p.pos) - Math.max(0, giant.handSpeed || 0) * (SLASH.evadeFrames / 60 * 0.9 + (p.primed ? 0 : SLASH.windup * 0.8)) < range;
  }
  // Several parts at once: the one you're going for, the same one the mark shows, then the neck from behind, then the closest.
  closer(t) { if (t.perched && t.eyeOpen) return (a, b) => (b.part === 'eyes') - (a.part === 'eyes') || (b.part === 'neckSpot') - (a.part === 'neckSpot') || a.d - b.d; const p = this.player, aim = p.slashTarget, neck = p.deadly || p.vel.dot(t.forward) > 0.4 * p.speed, meant = (c) => !!aim && aim.giant === (c.t || t) && aim.part === c.part; return (a, b) => meant(b) - meant(a) || (neck ? (b.part === 'neckSpot') - (a.part === 'neckSpot') : 0) || a.d - b.d; }
  // Letting go on a red circle cuts what the circle was on.
  wanted(c) { if (this.took(c.t, c.part)) return false; if (c.t.perched || c.t.beast) return true; const sure = this.swing && this.swing.sure; return !(sure && sure.giant === c.t) || c.part === sure.part; }
  checkSlash() {
    const p = this.player, speed = Math.max(p.ownSpeed, this.lastSpeed || 0); this.lastSpeed = p.ownSpeed;
    if (p.grabbed) { this.finishSwing(); this.swing = null; this.passes = []; return; }
    // Remember the closest point of each pass, with the speed you had, so letting go a moment late still cuts.
    this.passes = this.passes.filter((w) => this.time - w.seen < 0.5 && !w.t.dead && !w.used);
    const reached = [];
    for (const t of this.giants) if (!t.dead) for (const c of this.partsInReach(t)) {
      reached.push({ t, ...c }); const w = this.passes.find((x) => x.t === t && x.part === c.part);
      if (!w) this.passes.push({ t, ...c, at: this.time, seen: this.time, speed }); else { w.seen = this.time; w.speed = Math.max(w.speed, speed); if (c.d < w.d - 0.01) { w.d = c.d; w.at = this.time; } }
      if (c.part === 'neckSpot') { const n = w || this.passes[this.passes.length - 1]; if (n.at === this.time && t.guards(p.prevPos)) n.hand = this.time; } // his hand is in between, on her way in
    }
    if (!p.attacking) { // a swing that ended close to a neck without touching it whistles past
      const w = this.swing; this.finishSwing(); this.swing = null;
      if (w && !w.hit && !w.wood && !p.stun) { if (!w.body && this.missed(w)) this.emit('miss', {}); }
      return;
    }
    const frames = p.slashFrames;
    const fresh = !this.swing || frames < this.swing.frames; if (fresh) this.swing = { from: this.time - SLASH.late, big: p.reach, move: p.after.by, stunt: p.after.stunt, near: Infinity, hit: false };
    if (p.fire) return burn(this, speed); // the burning sword has its own rule
    const aim = p.slashTarget;
    if (fresh) { // just let go
      if (!this.swing.landing && aim && !aim.giant.dead && aim.giant.contact <= 0 && (cutsNow(aim, p) || this.guardNow(aim))) { this.swing.sure = { ...aim, near: Infinity, speed }; if (aim.part === 'neckSpot') this.settle(aim.giant); } // its circle was red
      const good = !this.swing.landing && this.passes.filter((w) => !reached.some((c) => c.t === w.t && c.part === w.part) && w.t.contact <= 0 && this.wanted(w)).sort((a, b) => this.closer(a.t)(a, b))[0]; // just past it
      if (good && !(aim && reached.some((c) => c.t === aim.giant && c.part === aim.part))) { // what you're going for is still in reach, so that comes first
        const late = this.time - good.at;
        if (late <= SLASH.late + p.waited + 0.025 && good.t.point(good.part).distanceTo(p.pos) <= SLASH.lateReach) { this.swing.frames = frames; this.land(good.t, good.part, good.speed, good.d); return; }
      }
    }
    this.swing.frames = frames; if (this.swing.landing) { this.land(); if (this.swing.landed) this.sweep(speed); return; }
    const sure = this.swing.sure; if (sure) { const d = sweepDistance(p.prevPos, p.pos, sure.giant.point(sure.part, p.pos)); if (d > sure.near && sure.near <= REACH.sure && !sure.giant.dead && sure.giant.contact <= 0) { this.land(sure.giant, sure.part, sure.speed, REACH.neckSpot); return; } /* he moved a little, and this is as near as she gets */ sure.near = Math.min(sure.near, d); }
    for (const t of this.giants) { if (t.dead) continue; const d = t.point('neckSpot', p.pos).distanceTo(p.pos); if (d < this.swing.near) {
      const s = this.swing, to = t.point('neckSpot', p.pos).sub(p.pos), k = to.dot(p.vel) / Math.max(1, p.vel.lengthSq());
      if (s.t !== t) s.gap = to.clone().addScaledVector(p.vel, -k).length();
      s.off = to.addScaledVector(p.vel, -k); // how far off the path runs, up or sideways
      s.near = d; s.t = t;
    } }
    if (frames >= SLASH.dull && !this.swing.hit && !this.swing.sure && !reached.length) { this.handsNear(); if (!this.swing.hit) this.limbsNear(speed); }
    if (frames >= SLASH.dull && !this.swing.body && !this.swing.hit && !this.swing.sure && !reached.length) for (const t of this.giants) if (!t.dead && !this.swing.body) for (const c of t.capsules()) { if (c.bone === 'hand' + t.activeHand) continue; /* a hand that's coming for her never sounds hit when it isn't cut */ const q = closestOnSegment(p.pos, c.a, c.b), far = q.distanceTo(p.pos) - c.r; if (far < REACH.body) { this.swing.body = { t, at: q.lerp(p.pos, c.r / Math.max(c.r, q.distanceTo(p.pos))) }; if (t.beast && WOLF.oneHit || t.aloft) this.cut(t, t.beast ? this.met(t) : 'neckSpot', speed); /* one slash anywhere is enough for him */ else if (t.warded && !t.grand) this.clang(t, this.swing.body.at); else if (t.stone) { if (!clank(this, t, this.swing.body.at)) this.swing.body = null; } else if (t.grand) this.emit('graze', { giant: t, point: this.swing.body.at.clone(), dir: dir(p.vel) }); /* nothing, and nothing that sounds like a hit */ else if (t.warded) this.clang(t, this.swing.body.at); else this.emit('dull', { giant: t, point: this.swing.body.at.clone(), dir: dir(p.vel) }); break; } } // the steel gets to him, only not anywhere that hurts
    const c = reached.filter((x) => x.t.contact <= 0 && this.wanted(x)).sort((a, b) => this.closer(a.t)(a, b))[0]; if (c) { const w = this.passes.find((x) => x.t === c.t && x.part === c.part); this.land(c.t, c.part, w && this.time - w.at <= SLASH.late + 0.011 + frames / 60 ? Math.max(speed, w.speed) : speed); }
  }
  // Whether a warrior's hand takes this cut instead of his neck: when it was in between as she got to it, also if she let go a little late. Past it, or round the side it isn't on, the neck is open.
  // Mike: "if it's guarding the front of the neck and I'm in the back ... I don't want it to hit the hand", "whichever thing is closest to you".
  settle(t) { const w = this.passes.find((x) => x.t === t && x.part === 'neckSpot'); return w && this.time - w.at < 0.4 ? w.at - w.hand < SLASH.late : t.guards(this.player.pos); }
  // One swing hits the same thing once, with one axe or two, however it got there, so armor and what's under it never go together. `part`: a hand, a leg, or the head and neck.
  // Mike: "it seems like your 2 slashes can count on the same target ... That shouldn't be possible".
  thing(part) { return part === 'drum' ? part : /^([FH][LR]|tail)$/.test(part) ? part : /^(wrist|hand|arm|fore)/.test(part) ? 'hand' + part.slice(-1) : /^(calf|leg)/.test(part) ? 'leg' + part.slice(-1) : 'head'; }
  took(t, part) { const s = this.swing; return !!s?.ended?.has(t) || !!s?.took?.has(t.id + this.thing(part)) || part === 'neckSpot' && !!s?.spent?.has(t); }
  take(t, part) { if (this.took(t, part)) return false; if (this.swing) (this.swing.took ||= new Set()).add(t.id + this.thing(part)); return true; }
  // A swing goes through everything it reaches. Once what you aimed at is cut, it takes a target on every other giant that was in reach at any moment of it.
  sweep(speed) {
    const s = this.swing, first = s.landing[0];
    // On a wall his hands are nearer than his neck, so a slash that took one goes on into the neck if it gets there. Mike: "when the laser giant is climbing a wall and I wall run and slash him from the side, I end up just chopping the hand instead of the neck".
    if (first.perched && (first.climbing || first.wall?.stage === 'fall') && !first.dead && s.landed && /^(wrist|calf)/.test(s.landing[1])) { const w = this.passes.find((w) => w.t === first && w.part === 'neckSpot' && w.seen >= s.from); if (w) { s.landing = [first, 'neckSpot', Math.max(speed, w.speed), w.d]; this.cut(...s.landing); } }
    const open = this.passes.filter((w) => !w.used && w.t !== first && !w.t.dead && w.t.contact <= 0 && w.seen >= s.from && !s.more?.has(w.t) && this.wanted(w));
    for (const t of new Set(open.map((w) => w.t))) {
      const on = open.filter((w) => w.t === t).sort((a, b) => (b.part === 'neckSpot') - (a.part === 'neckSpot') || this.closer(t)(a, b))[0];
      (s.more ||= new Set()).add(t); this.cut(t, on.part, Math.max(speed, on.speed), on.d, true);
    }
  }
  // How far from you this slash cuts: what it's going for decides, or what your axes could cut if it's going for nothing.
  get cutReach() { const p = this.player, s = this.swing, aim = s && (s.landing ? s.landing[1] : s.sure && s.sure.part) || p.slashTarget && p.slashTarget.part || 'neckSpot'; return (aim === 'neckSpot' ? REACH.neckSpot : aim === 'eyes' ? REACH.eyes : p.grounded ? REACH.step : REACH.calf) * p.reach; }
  // The swing is over, or something knocked you out of it. A hit that was on its way still counts, and so does letting go on a red circle when the giant then moved a little out of the way.
  finishSwing() {
    const s = this.swing, p = this.player; if (!s) return;
    if (s.landing) { if (!s.landed) { s.landed = true; if (!s.landing[0].dead) this.cut(...s.landing); } this.sweep(0); return; }
    const a = s.sure; if (a && !s.hit && !a.giant.dead && a.giant.contact <= 0 && a.near <= REACH.sure) { this.cut(a.giant, a.part, a.speed, REACH.neckSpot); }
  }
  // A hit is settled at once, then breaks when the blades reach it, so the axes come first and the ice after.
  land(t, part, speed, off = null) {
    const p = this.player, s = this.swing; if (t) { s.landing = [t, part, speed, off]; s.hit = true; t.contact = 1; p.aimSlice(this.spotOn(t, part)); }
    const h = s.landing[0], near = !h.aloft || h.dead || s.landed || this.lunge(h), by = h.aloft && near && this.player.speed > HEX.lunge; // on the witch the cut waits a moment for the blades to meet her
    if (p.slash < SLASH.lands - 1e-6 && !by || s.landed || !near && p.slash < SLASH.lands + 0.12) return; s.landed = true; if (!s.landing[0].dead) this.cut(...s.landing);
  }
  // A cut on the witch carries you in until the blades are on her, whatever way you fly past. Never backward, so it costs no speed. True once you're there, or by her.
  lunge(t) {
    const p = this.player, to = t.point('neckSpot', p.pos).sub(p.pos), gap = to.length() - HEX.arm, way = p.vel.lengthSq() > 1 ? dir(p.vel) : null, by = way ? to.dot(way) : 1; if (gap <= 0) return true;
    const past = by < 0; if (past || p.speed > HEX.lunge) to.addScaledVector(way, -by); if (to.length() > 0.1) p.pos.addScaledVector(dir(to), Math.min(gap, Math.max(HEX.lunge, p.speed * 0.7) * TICK, Math.max(0, to.length() - 0.8))); return past;
  }
  // Hanging on a hook in her, you stop at arm's length instead of inside her. Coming past, you slide round her and keep your speed.
  hang(t) {
    const p = this.player; if (t.dead || p.attacking || p.hooks[0].giant !== t || p.hooks[0].state !== 'attached') return;
    const out = p.pos.clone().sub(t.point('neckSpot', p.pos)), d = out.length(); if (d >= HEX.hold) return; const n = d > 0.05 ? out.divideScalar(d) : t.forward.clone(), into = p.vel.dot(n) - Math.max(0, t.vel.dot(n)), was = p.vel.length();
    p.pos.addScaledVector(n, Math.min(HEX.hold - d, 0.4)); if (into < 0) { p.vel.addScaledVector(n, -into); const s = p.vel.length(); if (s > 6 && s > was * 0.4) p.vel.multiplyScalar(was / s); }
  }
  // Whether a swing that touched nothing went by a neck, which has a sound of its own. Nothing says why it missed. Mike: "no more any of those miss notices".
  missed(w) {
    const t = w.t, p = this.player; if (!t || t.dead) return false;
    const to = t.point('neckSpot', p.pos).sub(p.pos), v = p.vel, ahead = to.dot(v) / Math.max(1, v.lengthSq()); return w.near < 9 || ahead > 0 && ahead < 0.7 && to.addScaledVector(v, -ahead).length() < 4;
  }
  bitten(t) { const p = this.player; t.bitten = true; t.cool = WOLF.fed; this.emit('wolfbite', { giant: t, point: p.pos.clone() }); this.knock('wolf', t, aside(t, p)); }
  // Where on him her axes go for a part: an arm or a leg right where she is beside it, which is where it comes off.
  spotOn(t, part) { const on = !t.stone && !t.beast && limbOf(part), at = on && spot(t, ...on, this.player); return at ? at.at : t.point(part); }
  // A limb comes off right where she chops it. `off` is the rules' own part of it. Gives the spot, and what `off` gave.
  lop(t, part, more, off) { const on = limbOf(part), by = this.swing?.sent ? null : this.player, at = chop(t, ...on, by, more && !this.turned), got = off(); if (rehook(t, ...on, this.player.hooks[0]) === false) this.player.releaseHook(0); return { at, got }; }
  // Any speed cuts. Speed only counts toward the score.
  cut(t, part, speed, off = null, more = false) { // `more`: another giant in the same swing, so she keeps looking at the first, and the swing on it
    const p = this.player, other = part === 'calfL' ? 'calfR' : 'calfL', heels = /^calf/.test(part) && (!t.down && this.passes.some((w) => w.t === t && w.part === other && this.time - w.at <= SLASH.late) ? [part, other] : null) || [part]; // a slash that reaches both heels takes both
    if (t.warded && !(t.rides && !this.swing.sent && !this.took(t, part) && spearMet(t, p))) return this.took(t, part) ? undefined : this.clang(t, t.point(part, p.pos), more);
    if (t.beast && part !== 'neckSpot') { if (!more) p.aimSlice(t.point(part)); return this.maim(t, part, more); }
    if (t.rides && !this.swing.sent && !this.took(t, part) && spearMet(t, p)) return parrySpear(this, t); // her spear is there first
    const hit = /^wrist/.test(part) ? [part] : heels.filter((k) => this.take(t, k)); if (!hit.length) { if (t.rides) t.contact = 0; return; } t.contact = 1; this.swing.hit = true; for (const w of this.passes) if (w.t === t) w.used = true;
    if (!more && (p.slashTarget?.giant !== t || p.slashTarget?.part !== part)) p.aimSlice(this.spotOn(t, part)); // the axes go through whatever broke
    if (t.stone && crackChest(this, t, this.swing.sent ? 'sent' : null)) return; // the first hit on his chest breaks it open, and the next one is into his heart
    if (t.king && (part !== 'neckSpot' || t.helmet)) { for (const k of hit) cutBeli(this, t, k, more || k !== hit[0]); return; }
    if (part === 'drum') return this.breakDrum(t, more);
    if (/^wrist/.test(part)) return this.cutHand(t, part.slice(5), more);
    if (part === 'neckSpot' && this.settle(t) && t.coverSide) return this.cutHand(t, t.coverSide, more); // his hand is in the way
    if (part === 'neckSpot' && t.helmet) return this.hitArmor(t, 'helmet', t.point('neckSpot', p.pos), more);
    if (t.mounted && !this.swing.sent && !this.onRider(t)) { return unhorse(this, t); } // only the horse: it breaks, and she lives
    if (part === 'neckSpot') return this.killGiant(t, speed, off, false, more, null, !!t.limbless); // `limbless`: all four limbs first, then the neck: Tortured. And on a bare neck any hit kills, and so does one anywhere on the witch
    if (part === 'eyes') return this.killGiant(t, speed, off, false, more, null, false, true); // the open third eye: that's the end of him, however light the cut
    const hard = hit.filter((k) => t.armor['leg' + k.slice(-1)]); if (hard.length) { for (const k of hard) this.hitArmor(t, 'leg' + k.slice(-1), t.point(k), more); return; }
    const points = this.payCut(t.point(part), t), both = hit.length > 1, at = hit.map((k) => t.point(k).clone()); const legs = hit.map((k, i) => ({ k, at: chop(t, 'foot', k.slice(-1), this.swing.sent ? null : p, more || i > 0) })); if (!t.hurtKnee(both ? 'both' : hit[0].slice(-1))) return; legs.forEach((l, i) => { rehook(t, 'foot', l.k.slice(-1), p.hooks[0]); if (l.at) at[i] = l.at; });
    p.earnRunes(); hit.forEach((k, i) => this.emit('knee', { more, side: k.slice(-1), both, again: i > 0, points, giant: t, point: at[i], dir: dir(p.vel) }));
  }
  // Something she sent back gets to him: the same as a slash there, however far she is.
  sentCut(t, part, way, from = null, nth = 1) {
    if (t.dead || t.stone && crackChest(this, t, 'sent')) return; if (t.warded) { const { swing } = this; this.swing = { sent: true, from: this.time }; this.clang(t, t.point(part, this.player.pos)); this.swing = swing; return; } if ((part === 'neckSpot' || part === 'eyes') && !(t.king && t.helmet)) { t.returned = 'home'; t.sender = t === from; t.sentWay = way; t.nth = nth; return this.killGiant(t, 0, 0, false, nth > 1); }
    const { swing, passes } = this; this.swing = { sent: true, from: this.time }; this.passes = []; this.cut(t, part, 0, 0, true); this.swing = swing; this.passes = passes;
  }
  // The laser giant's own beam sweeping over another enemy (`dead`: that always kills), or her spell running into one, the same as a slash there, and whatever it does counts for her. Her blades keep to what they're doing.
  // `nth`: how many the same beam has killed with this one. From the second on they share one report and pay Collateral.
  laserCut(t, part, way, dead = false, nth = 1) {
    if (t.dead) return; if (t.warded) return this.sentCut(t, part, way); const p = this.player, { swing, passes } = this, was = t.returned; p.aimSlice = () => {}; t.returned = 'friend'; t.sentWay = way; this.swing = { sent: true, from: this.time }; this.passes = [];
    t.nth = nth; if (dead) this.killGiant(t, 0, 0, false, nth > 1); else this.cut(t, part, 0, 0, true); if (!t.dead) t.returned = was; this.swing = swing; this.passes = passes; delete p.aimSlice;
  }
  // A warrior's hand, over his neck or on your rope: it comes off, and if it had your rope you're free.
  cutHand(t, s, more = false) { if (!this.take(t, 'hand' + s)) return; if (t.warded) { const at = t.hand(s), held = t.hauling; this.clang(t, at, more); if (held) { this.player.dropHooks(); this.player.vel.multiplyScalar(0.6).add(V(0, 9, 0)); } return; } if (t.claw?.side === s && t.clawDue < GIANT.strike.meets.soonest) return this.handOff(t, s); /* the one she's clawing with */ if (t.attack?.strike && t.attack.side === s && t.armor['arm' + s] && !t.attack.hit && !t.attack.spent && t.in(this.player.pos).z < GIANT.strike.side) return this.clash(t, s); /* the arm he's swiping with */ if (this.swing && t.covered && t.coverSide === s) (this.swing.spent ||= new Set()).add(t); /* that slash is spent on the hand and never gets to the neck behind it */ const p = this.player, point = t.hand(s), hauled = t.hauling, whole = this.armorFirst(t, s, point, more); if ((!whole || t.plates) && t.cover?.side === s) { t.cover = null; t.uncovered = GIANT.cover.off; } /* a hand that only lost its armor stays where it was */ const cut = whole ? null : this.lop(t, 'hand' + s, more, () => t.hurtHand(s)), named = cut?.got || null; /* off a wall that has a name of its own */ t.contact = whole ? GIANT.chipGap : 0.3; if (this.swing) this.swing.hit = true; if (!more) p.aimSlice(cut?.at || this.spotOn(t, 'hand' + s)); if (hauled && !whole) { p.dropHooks(); p.vel.multiplyScalar(0.6).add(V(0, 9, 0)); } if (whole) return; p.earnRunes(); const extra = named ? SCORE[named] : 0; this.score += extra; this.emit('evade', { points: this.payCut(point, t) + extra, named, giant: t, point: cut.at || point, dir: dir(p.vel) }); }
  // Armor goes first: each piece takes ARMOR.hits slashes, and what's under it is still whole after the one that breaks it.
  hitArmor(t, part, point, more = false) {
    const p = this.player, worn = t.worn ||= {}; worn[part] = (worn[part] || 0) + 1; p.earnRunes();
    if (worn[part] < (t.plates || ARMOR.hits)) { t.contact = GIANT.chipGap; t.jolted = 0.5; t.alert = 100; this.emit('armorhit', { more, part, giant: t, point: point.clone(), dir: dir(p.vel) }); return false; }
    this.strip(t, part, point, more); return true;
  }
  strip(t, part, point, more = false) { const how = { more, giant: t, point: point.clone(), dir: dir(this.player.vel) }; if (part === 'helmet') { t.breakHelmet(); this.emit('helmet', how); } else { t.breakArmor(part); this.emit('armor', { ...how, part }); } }
  // Whether armor took this cut on a hand.
  armorFirst(t, s, point, more = false) { if (t.king) return hitPlate(this, t, 'arm' + s, point, more); if (!t.armor['arm' + s]) return false; this.hitArmor(t, 'arm' + s, point, more); return true; }
  // As near as the steel is heard on him, a hand comes off, at any moment of the slash, and the slash goes on. A warrior's swipe keeps its own timing, and a hand at his neck its own rules.
  // Mike, 2027-01-01: "it looked like it hit his hand, and I even got the sound of a hit, but his hand didn't break".
  handsNear() {
    const p = this.player; if (p.slashGap < SLASH.evadeGap) return; /* mashing doesn't work on hands, as in checkGiantHits */ for (const t of this.giants) if (!t.dead && !t.buried && !t.aloft && !t.beast && !t.stone && !t.king && !t.attack?.strike) for (const c of t.capsules()) {
      const k = /^hand([LR])$/.exec(c.bone)?.[1]; if (!k || t.injured[k] > 0 || t.covered && t.coverSide === k || closestOnSegment(p.pos, c.a, c.b).distanceTo(p.pos) - c.r >= REACH.body && !(holding(t) && t.attack.side === k && inHand(t).distanceTo(p.pos) < ballOf(t).size + REACH.ice)) continue; /* the ice he carries counts as his hand */
      const was = t.contact; this.turned = true; /* the blades turn to it */ this.cutHand(t, k, true); this.turned = false; t.contact = was; p.aimSlice(stumpAt(t, 'hand', k) || this.spotOn(t, 'hand' + k));
    }
  }
  // The bare arm or leg her axes meet, all of it and not only the hand or the calf, when that's what of him is nearest to her. Null when something else of him is, like his chest, or for what can't come off now.
  // Mike: "his limbs should chop where you chop them".
  limbMet(t, met) {
    const p = this.player.pos; let best = null, least = Infinity; for (const c of t.capsules()) { const o = /^(upperArm|foreArm|hand|thigh|shin|foot)([LR])$/.exec(c.bone); if (o && cutOn(t, /rm$|hand/.test(o[1]) ? 'hand' : 'foot', o[2])) continue; /* already on its way off */ const q = closestOnSegment(p, c.a, c.b), d = q.distanceTo(p) - c.r; if (d < least && met(c, d)) { least = d; best = { c, q }; } }
    const on = best && /^(upperArm|foreArm|hand|thigh|shin|foot)([LR])$/.exec(best.c.bone); if (!on) return null; const [, bone, s] = on, arm = /rm$|hand/.test(bone); if (/^(upper|thigh)/.test(bone) && best.q.distanceTo(best.c.a) < CHOPS.from[arm ? 'hand' : 'foot'] * best.c.a.distanceTo(best.c.b) - 0.3) return null; /* that's his shoulder or his hip */
    if (arm ? t.injured[s] > 0 || t.attack?.strike && t.attack.side === s || this.player.slashGap < SLASH.evadeGap : t.perched && !t.legsOpen || t.footless[s] || t.cutLegs?.[s] || t.injured.knee > 0 || t.down) return null; return { arm, s, bone };
  }
  limbed(t) { return !t.dead && !t.buried && !t.aloft && !t.beast && !t.stone && !t.king && !t.rides; }
  // A slash that gets to nothing else takes the arm or leg the steel would only ring on.
  limbsNear(speed) {
    for (const t of this.giants) { if (!this.limbed(t)) continue; const m = this.limbMet(t, (c, d) => d < REACH.body); if (!m || m.bone === 'hand' && t.covered && t.coverSide === m.s) continue; const was = t.contact; this.turned = true; if (m.arm) this.cutHand(t, m.s, true); else this.cutLeg(t, m.s); this.turned = false; t.contact = was; this.player.aimSlice(stumpAt(t, m.arm ? 'hand' : 'foot', m.s) || this.spotOn(t, (m.arm ? 'hand' : 'calf') + m.s)); }
  }
  // Whether his neck is in reach of this slash, now or on her way on: then that comes first.
  neckDue(t) { const p = this.player, n = t.point('neckSpot', p.pos), to = p.pos.clone().addScaledVector(p.vel, SLASH.releaseTime); return this.swing.landing?.[0] === t || closestOnSegment(n, p.prevPos, to).distanceTo(n) <= REACH.neckSpot * p.reach && !t.covers(p.pos); }
  // Everything else the blades go through while they cross in front of her comes off too, hands before legs, whatever she was aiming at and however many giants it is. This never takes the swing away from what it's landing on.
  // Mike: "there are often attacks that should hit the hand but dont", "like my blade literally hit it. attacks should have less to do with aim", "attacks being purely hitbox-based".
  brush() {
    const p = this.player, s = this.swing; if (!s || !p.attacking || p.grabbed || p.slash > SLASH.across) return; const done = s.brushed ||= new Set(), mine = (t, part) => s.landing && s.landing[0] === t && s.landing[1] === part;
    for (const t of this.giants) {
      if (t.beast) { if (!t.dead && WOLF.oneHit) { if (!mine(t, 'neckSpot') && t.capsules().some((c) => this.bladeOn(c.a, c.b, c.r))) this.maim(t, this.met(t), true); } else if (!t.dead) for (const k of t.parts) if (k !== 'neckSpot' && !mine(t, k) && this.bladeOn(...t.limb(k), 0.5)) this.maim(t, k, true); continue; }
      if (t.rides && !t.dead) { if (!mine(t, 'neckSpot') || s.landed) { const on = t.capsules().filter((c) => this.bladeOn(c.a, c.b, c.r)); if (on.length && !this.took(t, 'neckSpot')) this.cut(t, 'neckSpot', p.speed, null, true); } continue; }
      if (t.dead || t.buried || t.aloft || t.stone || t.king || Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z) > 14) continue; const blocks = this.settle(t), cover = t.covered && (blocks || this.behind(t) || this.passes.some((w) => w.t === t && w.part === 'neckSpot' && this.time - w.seen < 0.3)) ? t.coverSide : null; // the hand at his neck is only ever hit from its own side: never through the neck, or when the neck is open
      for (const k of ['L', 'R']) if (!(t.injured[k] > 0) && k !== cover && !mine(t, 'wrist' + k) && !done.has(t.id + 'h' + k) && this.bladeOn(t.point('wrist' + k), t.point('fingers' + k), 0.45)) { done.add(t.id + 'h' + k); const was = t.contact; this.cutHand(t, k, true); t.contact = was; }
      if (t.drum && !mine(t, 'drum') && this.bladeOn(t.point('drum').add(V(0, 1.2, 0)), t.point('drum').add(V(0, -1.2, 0)), DRUM.size) && this.take(t, 'drum')) this.breakDrum(t, true);
      if (t.perched && !t.legsOpen) continue;
      for (const k of ['L', 'R']) if (!t.footless[k] && !t.cutLegs[k] && !(t.injured.knee > 0) && !t.down && !mine(t, 'calf' + k) && !done.has(t.id + 'l' + k) && this.bladeOn(t.point('knee' + k), t.point('heel' + k), 0.55)) { done.add(t.id + 'l' + k); const was = t.contact; this.cutLeg(t, k); t.contact = was; }
      if (this.limbed(t) && !this.neckDue(t)) { const m = this.limbMet(t, (c) => this.bladeOn(c.a, c.b, c.r)); if (m && !done.has(t.id + (m.arm ? 'h' : 'l') + m.s) && !(m.arm && m.s === cover) && !mine(t, (m.arm ? 'wrist' : 'calf') + m.s)) { done.add(t.id + (m.arm ? 'h' : 'l') + m.s); const was = t.contact; if (m.arm) this.cutHand(t, m.s, true); else this.cutLeg(t, m.s); t.contact = was; } } /* and the rest of an arm or a leg, where nothing else of him is in front of it */
    }
  }
  // Whether this slash meets the valkyrie herself and not only her horse: now, or in the moment it takes the blades to cross, the way the two of them are going.
  onRider(t) {
    const p = this.player, long = SLASH.blade * this.swing.big, to = p.pos.clone().addScaledVector(p.vel.clone().sub(t.vel), SLASH.across); if (t.stage === 'reel' || !t.nearest(p.pos).horse) return true; // reeling she's open: her horse's head is in front of her then, and going in for the kill has to be one
    return t.capsules().some((c) => !c.horse && (this.bladeOn(c.a, c.b, c.r) || [0, 0.25, 0.5, 0.75, 1].some((k) => { const q = c.a.clone().lerp(c.b, k); return closestOnSegment(q, p.pos, to).distanceTo(q) < long * 0.8 + c.r; })));
  }
  // What of the wolf her blades are nearest to: his neck or a leg.
  met(t) { const p = this.player.pos; return t.parts.map((k) => ({ k, d: t.point(k, p).distanceTo(p) })).reduce((a, b) => (b.d < a.d ? b : a)).k; }
  // A wolf's leg or tail comes off.
  // With `WOLF.oneHit` it kills him instead, wherever it lands, and what it met is what comes off. Mike: "Maybe we should just make the wolf a one-hit kill like the witch."
  maim(t, part, more = false) { if (t.dead) return; if (t.warded) return this.took(t, part) ? undefined : this.clang(t, t.point(part), more); const s = this.swing; if (WOLF.oneHit) { /* from any side, his face too, whatever he's doing. Mike: "The wolf should be a one-shot anywhere on the body like the witch" */ s.hit = true; for (const w of this.passes) if (w.t === t) w.used = true; t.slain = part; return this.killGiant(t, this.player.speed, 0, false, more && !!s.paid); } if (t.cut[part] || !this.take(t, part)) return; const point = t.point(part), points = this.payCut(point, t); this.swing.hit = true; for (const w of this.passes) if (w.t === t && w.part === part) w.used = true; t.contact = Math.max(t.contact, 0.3); this.unhook(t, part); t.lose(part); this.player.earnRunes(); this.emit('maim', { more, part, points, giant: t, point, dir: dir(this.player.vel) }); }
  // A hook in something that isn't there any more lets go.
  unhook(t, part) { const h = this.player.hooks[0]; if (h.giant === t && (part === 'neckSpot' || h.bone === 'paw' + part)) this.player.releaseHook(0); }
  behind(t) { const from = this.player.pos, n = t.throat; return t.hand(t.coverSide).sub(n).dot(from.clone().sub(n)) < 0; } // whether his neck is nearer to her than the hand at it
  cutLeg(t, k) { if (!this.take(t, 'calf' + k)) return; const p = this.player, at = t.point('calf' + k); if (t.warded) return this.clang(t, at, true); this.swing.hit = true; if (t.armor['leg' + k]) { this.hitArmor(t, 'leg' + k, at, true); return; } const points = this.payCut(at, t), { at: spot, got } = this.lop(t, 'calf' + k, true, () => t.hurtKnee(k)), point = spot || at.clone(); if (!got) return; p.earnRunes(); this.emit('knee', { more: true, side: k, both: false, again: false, points, giant: t, point, dir: dir(p.vel) }); }
  // Whether the blades meet this piece of him (from `a` to `b`, `r` thick) on this step: within an axe's length of the way she just went, in front of her or beside her, and no further off the plane she's swinging in than a body is tall.
  bladeOn(a, b, r) {
    const p = this.player, long = SLASH.blade * this.swing.big, { ahead, ways } = swings(p.slice), planes = ways.map((w) => w.cross(ahead).normalize());
    for (let i = 0; i <= 4; i++) { const q = a.clone().lerp(b, i / 4), from = closestOnSegment(q, p.prevPos, p.pos), to = q.clone().sub(from), d = to.length(); if (d <= long + r && (d < 0.8 || to.dot(ahead) > -0.35 * d) && planes.some((n) => Math.abs(to.dot(n)) < SLASH.thick + r)) return true; }
    return false;
  }
  // A cut pays the same bonuses for how she got there as a kill, at a small share and without the streak, also on a part that grew back.
  payCut(at, t, extra = 0) {
    const s = this.swing, move = s && s.move, b = gradeKill({ speed: 0, move, stunt: s?.stunt, far: move ? this.shot(at) : 0, air: this.air, flown: this.flown, front: this.headOn(t) }).bonuses, points = Math.round((SCORE.cut + SCORE.share * Object.values(b).reduce((n, x) => n + x, 0)) / 10) * 10 + extra;
    this.score += points; return points;
  }
  // How far down the line of her dash this point is, in a straight line from where it started, or 0 when it wasn't aimed this way. Mike: "if the ray of the dash is really close and then it ends up being a strike with no dashes or any other stuff in between".
  shot(at) { const { from, way } = this.player.after, to = from && at.clone().sub(from); return to && to.angleTo(way) <= SCORE.far.off * Math.PI / 180 ? to.length() : 0; }
  // How much she came at him from the front: the angle between the way she flies and the way his body faces, up and down too, so from the side or from above it's half. Which side of the neck she cuts and where his head is turned change nothing.
  headOn(t) { const v = this.player.vel; return v.length() < 1 ? 0 : v.angleTo(t.forward) / Math.PI * (1 - (1 - SCORE.front.below) * Math.max(0, dir(v).y)); }
  // A kill sends her on a little faster to the next one.
  shove() { const p = this.player, v = p.speed; if (v > 1) p.vel.setLength(Math.max(v, Math.min(v + SCORE.shove.speed, SCORE.shove.top))); }
  // Running, sliding or hanging with her feet on a wall, or slammed into one. A giant's body isn't one. Mike: "when you kill anybody while you're actually on the wall, it should be called on the wall."
  get onWall() { const p = this.player, w = p.wallRun || p.wallSlide, on = (x) => !(x.giant || x.on && x.on.giant); return !p.grounded && !!(w ? on(w) : p.skim ? on(p.skim) : p.hang && p.hang.n ? !p.hooks[0].giant : p.slammed); }
  killGiant(t, speed, off, light = false, more = false, from = null, tortured = false, unfocused = false) { if (t.warded) return this.clang(t, t.point('neckSpot', this.player.pos), more); // `light`: two light slashes, the lamest way to do it. It pays the least there is and nothing on top. `from`: Berserk's lightning jumped here from another giant, so it pays the same and moves nothing of hers
    const { great, bonuses, points: graded } = light || from || t.returned ? { great: false, bonuses: {}, points: SCORE.base } : gradeKill({ speed, knee: t.down && !t.climbing, camped: t.perched ? t.downAs === 'snow' : t.climbing, move: this.swing?.move, stunt: this.swing?.stunt, warrior: t.warrior, unseen: !t.aggro && !t.down && !t.chipped, far: this.swing?.move ? this.shot(t.point('neckSpot', this.player.pos)) : 0, air: this.air, flown: this.flown, front: this.headOn(t) }), worth = tortured ? Math.max(graded, SCORE.tortured) : graded;
    if (t.aloft && !light && !from) { bonuses[t.rides ? 'ride' : 'hex'] = t.rides ? SCORE.ride : SCORE.hex; }
    if (t.beast && !light && !from) bonuses.wolf = SCORE.wolf;
    if (t.returned === 'home') bonuses.parried = SCORE.parried; if (t.returned === 'friend') bonuses.friendly = SCORE.friendly; if (t.returned && t.nth > 1) bonuses.collateral = SCORE.collateral * (t.nth - 1);
    if (t.grand && !light && !from) bonuses.grand = SCORE.grand; if (t.king && !light && !from) bonuses.beli = SCORE.beli; if (t.magic?.raises && !light && !from) { const n = hers(this, t); if (n) { bonuses.risen = SCORE.risen * n; this.emit('unraise', { giant: t, n, point: t.point('chest') }); } }
    if (t.perched && !t.aloft && !t.grand && !light && !from) { bonuses.gaze = SCORE.gaze; if (unfocused) bonuses.unfocused = SCORE.unfocused; }
    if (!light && !from && !t.returned && (this.onWall || t.climbing && t.perched)) bonuses.offwall = SCORE.offwall;
    // Mike: "a bonus for anti-air where you kill a flying enemy while you're standing on the ground or just standing on anything". Something sent back counts by where she stood when she hit it.
    if (!light && !from && (t.rides ? t.mounted : t.aloft || t.grand) && (t.returned ? t.returned === 'home' && this.player.sentFrom : this.player.grounded)) bonuses.antiair = SCORE.antiair;
    const oop = t.falls && !light && !from && !t.returned; if (oop) bonuses.oop = SCORE.oop;
    if (!light && !from && !t.returned && this.time < t.openTill) bonuses.riposte = SCORE.riposte;
    const gazed = (bonuses.oop || 0) + (bonuses.riposte || 0) + (bonuses.gaze || 0) + (bonuses.unfocused || 0) + (bonuses.hex || 0) + (bonuses.grand || 0) + (bonuses.beli || 0) + (bonuses.risen || 0) + (bonuses.wolf || 0) + (bonuses.ride || 0) + (bonuses.parried || 0) + (bonuses.friendly || 0) + (bonuses.collateral || 0) + (bonuses.offwall || 0) + (bonuses.antiair || 0), sent = !!t.returned;
    if (!sent && !from && !unfocused && t.cuts) chopNeck(t, this.player);
    this.kills++; this.streak++; this.bestStreak = Math.max(this.bestStreak, this.streak);
    const times = this.streak, own = Math.max(10, Math.round((worth + gazed) / 10) * 10), swing = !from && !sent && this.swing || {}, points = own * times + (swing.paid || 0); swing.paid = (swing.paid || 0) + own; // two kills within `SCORE.streak` seconds pay double, three triple, and so on. Ones in the same swing all count as the last of them did, so the earlier ones are made up for here
    const rank = tortured ? 'tortured' : unfocused ? 'unfocused' : t.returned === 'home' && t.sender ? 'returned' : light ? 'killed' : t.stone && rankOf(own * times) !== 'pulverized' ? 'shattered' /* stone doesn't melt */ : rankOf(own * times);
    const called = t.stone ? own * times >= RANK.pulverized ? 'heartbroken' : 'rocked' : t.drum ? own * times >= RANK.pulverized ? 'silenced' : 'beat' : null; // their own names, over every other one. Mike on the drummer: "let's have silenced for high score kill on drummer". Mike: "we could do rocked and then heartbroken for like a higher score one"
    if (own * times > this.topKill.points) this.topKill = { points: own * times, rank, called, times, friendly: t.returned === 'friend', oop }; if (!from && !sent) this.topSpeed = Math.max(this.topSpeed, Math.round(speed));
    this.score += points; this.streakLeft = SCORE.streak; this.player.earnRunes(BURST.kill); if (!from && !sent) this.player.killed(t);
    const drum = t.drum ? t.point('drum') : undefined; if (drum) t.drum = false; this.heal(); t.kill(); t.rank = rank; bury(this, t); if ((t.aloft || t.beast || t.grand) && this.player.hooks[0].giant === t) this.player.releaseHook(0); if (!more && !sent) this.shove(); // on to the next one
    this.emit('kill', { ...(drum ? { drum } : {}), giant: t, points, rank, called, great, bonuses, light, sent, more: more || !!from, hands: sent ? [true, true] : [...this.player.cutHands], streak: this.streak, times, point: t.point(unfocused ? 'eyes' : t.slain || 'neckSpot', this.player.pos), part: t.slain, dir: sent && t.sentWay ? t.sentWay.clone() : dir(this.player.vel), speed });
  }

  // --- being hit -------------------------------------------------------------------------------------
  checkGiantHits() {
    const p = this.player;
    this.playerContact = Math.max(0, this.playerContact - TICK);
    if (p.grabbed || p.evade || p.frozen && !p.iced) return;
    for (const t of this.giants) {
      const reach = t.dead ? null : t.reaching, gap = reach ? t.hand(reach).distanceTo(p.pos) : 0; t.handSpeed = reach && t.handGap ? (t.handGap - gap) / TICK : 0; t.handGap = gap; // how fast its hand is closing in
      if (t.dead) { if (p.through > 0) t.passed = true; /* a burst goes right through a dead giant, and it's never solid again after that, so she can't end up stuck inside */ if (!t.passed && t.deadFor < (t.rank === 'shattered' || t.rank === 'pulverized' ? BUMP.broken : BUMP.dead)) this.bumpInto(t); continue; }
      if (t.beast) { this.hang(t); if (!p.safe && p.canStun && (t.teeth && t.gets(p) || t.plows(p))) { this.bitten(t); return; } continue; }
      if (t.aloft) continue; // she's light: you fly right past, and she never stops you
      if (t.grand) { if (this.clawed(t)) return; this.bumpInto(t); continue; }
      if (t.perched) { if (!p.safe && t.burns(p)) return this.burn(t); /* a dash outlasts only a moment of the beam, which burns her right after if she's still in it */ this.bumpInto(t); continue; }
      if (!p.safe && t.gulping && t.joints.mouth.distanceTo(p.pos) < GIANT.rope.bite) return this.die('eaten', t, 'roped');
      if (t.hauling && t.contact <= 0 && p.slashFrames > 0 && t.hand(t.attack.side).distanceTo(p.pos) < REACH.sure * p.reach) { this.cutHand(t, t.attack.side); return; }
      if (!p.safe && t.biting && t.faces(p.pos) && t.joints.mouth.distanceTo(closestOnSegment(t.joints.mouth, p.prevPos, p.pos)) < (t.attack.low && t.in(p.pos).z < t.local.neckSpot.z ? t.king ? BELI.reach.low : GIANT.biteLow : t.king ? BELI.reach.mouth : REACH.mouth)) return this.die('eaten', t, 'bitten');
      if (t.king && breathed(this, t)) return;
      const s = t.stomping;
      if (s && !p.safe && p.pos.y < 2.2) { const f = closestOnSegment(p.pos, t.joints['heel' + s], t.joints['toe' + s]); if (Math.hypot(f.x - p.pos.x, f.z - p.pos.z) < (t.king ? BELI.reach.foot : REACH.foot) && f.y < 1.6 * (t.size || 1) && p.canStun) { if (t.king) { t.attack.hit = true; return this.knock('stomp', t, flat(p.pos.clone().sub(t.pos))); } t.attack.killed = true; t.attack.hit = true; return this.die('stomped', t); } } // nobody gets up from under that
      const k = t.kicking;
      if (k && !p.safe && p.canStun) { const f = closestOnSegment(p.pos, t.joints['heel' + k], t.joints['toe' + k]); if (f.distanceTo(p.pos) < (t.king ? BELI.reach.kick : REACH.kick)) return this.knock('kick', t, flat(p.pos.clone().sub(t.pos)).addScaledVector(t.forward, 3)); }
      if (t.attack?.strike) { if (t.stone ? punched(this, t) : this.struck1(t)) return; this.bumpInto(t); continue; }
      const R = t.king ? BELI.reach : REACH, range = t.attack?.kind === 'back' ? R.back : R.hand, h = t.canGrab && t.liveHands.find((s) => sweepDistance(p.prevPos, p.pos, t.hand(s)) < range);
      if (h) {
        if (p.freeHands && (p.primed && p.waited > 0 && p.time - p.releasedAt >= SLASH.evadeGap || p.waited > 0 && p.slash === 0 && p.slashGap >= SLASH.evadeGap)) return; // you pressed in time: the hand closes a moment later, once the axes come round
        if (p.slashFrames > 0 && p.slashFrames <= SLASH.evadeFrames && p.slashGap >= SLASH.evadeGap) {
          if (t.warded) { if (this.take(t, 'hand' + h)) this.clang(t, t.hand(h)); return; } const at = t.hand(h), whole = !this.take(t, 'hand' + h) || this.armorFirst(t, h, at); /* this slash may have had its armor already: then it carries her through and the hand stays on */ const cut = whole ? null : this.lop(t, 'hand' + h, false, () => t.hurtHand(h)); t.contact = 1; if (this.swing) this.swing.hit = true; p.aimSlice(cut?.at || at); p.startEvade(); if (!whole) p.earnRunes(); if (!whole) this.emit('evade', { points: this.payCut(at, t), giant: t, point: cut.at || t.hand(h), dir: dir(p.slashVel) });
        } else if (p.safe) continue; // she goes right through his fingers
        else if (t.king || t.warrior && !p.iced && p.speed > GIANT.holds) { if (!p.canStun) continue; t.attack.hit = t.attack.spent = true; t.attack.at = t.t; this.knock('swat', t, flat(p.pos.clone().sub(t.joints.chest)).normalize().addScaledVector(flat(p.vel).normalize(), 0.5)); } // Mike: "I think grab might be the best thing for Warrior": he always goes for the grab, and too fast to hold she's knocked away
        else { p.grab({ giant: t, side: h, taps: p.iced ? p.frozen.grip : this.taps }); /* caught in the ice, it's as hard as before the spell */ if (this.hearts > HEARTS.grab) this.hurt(HEARTS.grab, t); this.grabTime = 0; this.struggle = 0; t.hold(p, h); }
        return;
      }
      if (!t.hauling) { const was = p.vel.clone(); this.bumpInto(t); if (p.iced && was.distanceTo(p.vel) > FREEZE.crash) p.frozen.crashed = was; } // he pulls you past his chest and up
    }
  }
  // A warrior's strike. A slash that's cutting as his hand gets to her meets it: a bare hand comes off and the same slash goes on into his neck if she gets there, and armor on the arm is a clash. Too early or too late and he has her, or knocks her away.
  struck1(t) {
    const p = this.player, a = t.attack, s = a.side; if (a.hit || a.spent) return false; a.ready = meetsHand(p, t.strikeDue); if (a.ready && !a.told) { a.told = true; this.emit('parryready', { giant: t, point: t.hand(s) }); } // now is the moment
    const arm = [t.joints['elbow' + s].clone().lerp(t.joints['wrist' + s], 0.5), t.joints['wrist' + s].clone(), t.hand(s)], was = a.arm || arm; a.arm = arm; if (!t.activeHand) return false; // the arm sweeps as fast as she flies, so both are followed between two steps, and his forearm counts too
    if (this.armGap(arm, was) >= (t.king ? BELI.reach.hand : GIANT.strike.wide)) return false;
    if (this.axesDue) return false; // he's a moment late
    if (p.attacking && p.slash <= GIANT.strike.chop) { const fresh = this.take(t, 'hand' + s); if (fresh && t.warded) return this.clang(t, t.hand(s)); if (fresh && t.armor['arm' + s]) return this.clash(t, s); if (fresh) { this.handOff(t, s); return false; } }
    if (p.safe || p.helpless && !p.iced) return false; if (t.king || !p.iced && p.speed > GIANT.holds) { if (!p.canStun && !p.iced) return false; /* Beli never holds her: he knocks her out of the air, and out of the ice */ a.hit = a.spent = true; a.at = t.t; this.knock('swat', t, flat(p.pos.clone().sub(t.joints.chest)).normalize().addScaledVector(flat(p.vel).normalize(), 0.5)); return true; }
    p.grab({ giant: t, side: s, taps: p.iced ? p.frozen.grip : this.taps }); if (this.hearts > HEARTS.grab) this.hurt(HEARTS.grab, t); this.grabTime = 0; this.struggle = 0; t.hold(p, s); return true;
  }
  // How near an arm (three spots along it) came to her this step, from where it `was`.
  armGap(arm, was) { const p = this.player; let gap = Infinity; for (let k = 0; k <= 4; k++) { const at = p.prevPos.clone().lerp(p.pos, k / 4), on = arm.map((v, i) => was[i].clone().lerp(v, k / 4)); gap = Math.min(gap, closestOnSegment(at, on[0], on[1]).distanceTo(at), closestOnSegment(at, on[1], on[2]).distanceTo(at)); } return gap; }
  // Her axes are nearly there as a hand gets to her, so it waits for them.
  get axesDue() { const p = this.player; return p.waited > 0 && (p.slash === 0 || p.slash < 0 && p.windsUp <= GIANT.strike.waits); }
  // A bare hand that came at her comes clean off, and the same slash goes on, into the neck if she gets there.
  handOff(t, s) { const p = this.player, at = t.hand(s), cut = this.lop(t, 'hand' + s, false, () => t.hurtHand(s)); t.contact = 0; if (this.swing) { this.swing.hit = true; if (t.grand && this.swing.landing?.[0] === t) this.swing.landing = this.swing.landed = null; /* or the blades would stop at her wrist */ } p.earnRunes(); this.emit('evade', { points: this.payCut(at, t), giant: t, point: cut.at || at, dir: dir(p.slashVel || p.vel) }); }
  // Her axe against an armored arm. The slash ends there, so his neck takes another one and a way back in. Mike: "The Valkyrie parry works because you parry and she flies back. And then you have to aggressively go further in for the follow-up".
  // She's the one who's thrown. Mike: "we can't really do that much knockback on the warrior because there's going to be shit behind him".
  clash(t, s) {
    const p = this.player, S = GIANT.strike.throws, at = t.hand(s), v = Math.min(p.speed, S.top), way = flat(p.pos.clone().sub(t.joints.chest)), out = way.lengthSq() > 1 ? dir(way) : t.forward.clone();
    if (this.swing) { this.swing.hit = true; (this.swing.ended ||= new Set()).add(t); } for (const w of this.passes) if (w.t === t) w.used = true; p.aimSlice(at); p.earnRunes(); t.clash(s); t.contact = 0; t.openTill = this.time + GIANT.strike.stuns + RIDE.riposte;
    this.emit('parry', { giant: t, point: at, way: dir(at.clone().sub(p.pos)), arm: true }); if (t.king) hitPlate(this, t, 'arm' + s, at, false, true); else { this.emit('armor', { giant: t, point: at.clone(), dir: dir(p.slashVel || p.vel), part: 'arm' + s, clash: true }); this.payCut(at, t); }
    p.rebound(out.multiplyScalar((S.out[0] + S.out[1] * v) * (t.king ? BELI.throws.clash : 1)).setY(S.up[0] + S.up[1] * v), S.slack); return true;
  }
  // The big witch's claws: met like a warrior's bare hand. Too early or too late, and they knock you away for a heart.
  clawed(t) {
    const p = this.player, s = t.clawing; if (!s || t.claw.hit || t.injured[s] > 0) return false; const arm = [t.joints['shoulder' + s].clone().lerp(t.joints['wrist' + s], 0.55), t.joints['wrist' + s].clone(), t.joints['fingers' + s].clone()], was = t.claw.arm || arm; t.claw.arm = arm; if (this.armGap(arm, was) > GRAND.claw.hit) return false;
    if (this.axesDue) return false; if (p.attacking && p.slash <= GIANT.strike.chop && this.take(t, 'hand' + s)) { t.claw.hit = true; if (t.warded) { this.clang(t, t.hand(s)); return false; } this.handOff(t, s); return false; }
    if (p.safe || !p.canStun || p.iced) return false;
    t.claw.hit = true; this.knock('swat', t, flat(p.pos.clone().sub(t.joints.chest)).normalize().addScaledVector(flat(p.vel).normalize(), 0.5)); return true;
  }
  // Readying a slash, slashing, just done, or near enough to the neck to start.
  cutting(t) { const p = this.player; return p.primed || p.attacking || p.time - p.releasedAt < BUMP.after || t.point('neckSpot', p.pos).distanceTo(p.pos) < BUMP.near; }
  // A blow takes hearts. With none left she goes down where the blow throws her, see `tick`.
  hurt(n, t) { if (this.hearts <= 0) return; this.hearts = Math.max(0, this.hearts - n); this.emit('hurt', { left: this.hearts, giant: t }); if (!this.hearts) { this.beaten = t; if (this.player.stun) this.player.stun.last = true; } }
  heal(n = HEARTS.kill) { if (this.hearts >= HEARTS.full || this.beaten) return; this.hearts = Math.min(HEARTS.full, this.hearts + n); this.emit('healed', { left: this.hearts }); }
  knock(kind, t, out) { this.player.knock(kind, out); this.hurt(t?.king && BELI.hearts[kind] || HEARTS[kind], t); this.emit('stun', { kind, giant: t, point: this.player.pos.clone() }); }
  // The witch's spells: any swing sends one back at any moment of it, and one that gets to her costs a heart. Mike: "A regular supercharge should parry", "Parries should reward focus".
  checkSpells() {
    const p = this.player; checkBeams(this); flyBall(this); for (const t of this.giants) if (t.shards?.length) flyShards(this, t, TICK); for (const t of [...this.giants]) {
      if ((t.aloft || t.grand) && t.buried && p.hooks[0].giant === t && p.hooks[0].state !== 'idle') p.releaseHook(0);
      if (t.aloft) this.hang(t); for (const s of t.aloft || t.grand ? [...t.stars || []] : []) { if (!t.stars.includes(s)) continue; if (t.grand) t.now = s; this.checkStar(t, s); if (t.grand) t.now = null; }
    } this.sendNear();
  }
  // She met something with her axes, so whatever else is as near to her as a slash reaches goes back with it, for the rest of that slash. It never sends anything back by itself.
  // Mike, 2027-01-01: "when you parry something, there's like a little sphere around you where pretty much everything just gets parried", "the sphere should not be that big. Probably like similar radius to like your slash", and "only for when you parry something normally, other things in the sphere also get sent".
  sendNear() {
    const p = this.player; if (!(this.time - (this.parriedAt ?? -9) <= PARRY.sweep) || p.grabbed || p.dead || p.frozen) return;
    const ball = this.ball; if (ball && !ball.back && ball.pos.distanceTo(p.pos) < PARRY.sphere + ballOf(ball.by).size) sendBall(this, ball, { more: true });
    for (const t of this.giants) { if (t.dead) continue; for (const s of t.aloft || t.grand ? [...t.stars || []] : []) { if (s.back || s.met !== undefined || s.pos.distanceTo(p.pos) > PARRY.sphere) continue; if (t.grand) t.now = s; sendSpell(this, t, { more: true }); if (t.grand) t.now = null; } const near = t.shards?.find((s) => !s.back && s.pos.distanceTo(p.pos) < PARRY.sphere); if (near) sendWave(this, t, near.n, true); }
  }
  // One star in the air.
  checkStar(t, s) {
    const p = this.player; if (t.spell && t.spell.back && !t.dead) return flySpell(this, t); if (!t.coming || p.grabbed) { if (t.spell) delete t.spell.met; if (t.coming) strayed(this, t); /* in a fist she's safe from it, but nobody else is */ return; }
    if (s.met !== undefined) { if ((s.met -= TICK) <= 1e-6) sendSpell(this, t); return; } if (parries(p) && spellMet(t, p)) { s.met = Math.max(PARRY.strike - p.slash, Math.min(PARRY.meets, Math.max(0, s.far - PARRY.blade) / 100)); p.aimSlice(s.pos); if (s.met <= TICK) sendSpell(this, t); return; }
    if (strayed(this, t)) return;
    const { due, lasts } = spellOpen(t, p); s.ready = answers(p, due, lasts); /* a slash now would send it back */ if (s.rang && due > SLASH.windup + PARRY.sweep + 0.3) s.rang = false; /* you got away from it, so it says so again when it's back */ if (!s.rang && s.ready) { s.rang = true; this.emit('parryready', { giant: t, point: s.pos.clone() }); }
    if (!t.touches(p) || p.frozen && !p.iced || p.safe) return; const point = t.spell.pos.clone(); t.spell = null; if (p.iced || p.shaken) { this.emit('spellbreak', { giant: t, point }); return; } // ice on ice, and nothing takes a heart while she's stunned
    this.emit('spellhit', { giant: t, point }); const last = this.hearts <= HEARTS.spell, taps = Math.round(STRUGGLE.ice(this.lost)), grip = this.taps; this.hurt(HEARTS.spell, t); if (last) this.beaten = null;
    p.freeze(last ? 0 : taps); p.frozen.by = t; p.frozen.grip = grip; this.emit('frozen', { giant: t, last, point: p.pos.clone() });
  }
  // The laser giant's beam. With hearts to spare it throws her out of the air. Otherwise she goes to pieces. Mike: "your body can just turn into pieces or something with no blood".
  burn(t) {
    const p = this.player; t.burned = true; if ((p.iced || p.shaken) && !p.grabbed && !p.dead) { this.emit('spellbreak', { giant: t, point: p.pos.clone() }); return; } /* it breaks on her while she can't do a thing about it, and she's still in the ice if she was */ if (!p.canStun) return; this.emit('burned', { giant: t, point: p.pos.clone() }); if (this.hearts <= HEARTS.beam) { this.hurt(HEARTS.beam, t); this.beaten = null; this.die('blasted', t); return; }
    this.knock('beam', t, flat(p.pos.clone().sub(t.source)));
  }
  // Bodies are solid. You glance off along them, and only flying straight in costs half your speed. Around a cut nothing does, except its face and chest. One you just killed is as solid until it falls apart, so you pass beside it.
  bumpInto(t) {
    const p = this.player, riding = p.wallRun || p.wallSlide ? !!(p.wallRun || p.wallSlide).on && (p.wallRun || p.wallSlide).on.giant === t : p.rest && p.hooks[0].giant === t;
    if (Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z) > 11 * (t.size || 1) || p.stun && p.stun.down) return; // flat on the ground, a foot lifting off you doesn't push you up
    const parts = t.dead ? t.capsules().filter((c) => !/head|jaw/i.test(c.bone)) : t.capsules(), step = p.prevPos.distanceTo(p.pos), jumps = Math.ceil(step / 0.6); // so fast she could step right over a body: she stops at the first place she'd touch it
    if (step > 1.2 && !riding) for (let i = 1; i < jumps; i++) { const at = p.prevPos.clone().lerp(p.pos, i / jumps); if (parts.some((c) => at.distanceTo(closestOnSegment(at, c.a, c.b)) < c.r + 0.38)) { p.pos.copy(at); break; } }
    if (p.stand && p.stand.giant === t) return; // her feet are on him
    const head = t.dead ? null : t.decks().find((c) => c.bone === 'head'), glance = (n) => { const into = p.vel.dot(n), speed = p.speed; if (into >= 0) return; p.vel.addScaledVector(n, -into); if (p.speed < speed * 0.4 && n.y < 0.7) p.vel.addScaledVector(UP.clone().projectOnPlane(n).normalize(), speed); if (n.y < 0.7 || p.primed || p.attacking) p.vel.setLength(speed * (t.bump <= 0 ? BUMP.keep : 1)); if (t.bump <= 0) { t.bump = 0.5; t.bumpKept = true; this.emit('bump', { giant: t, hard: false }); } };
    if (head && !riding && !p.primed && !p.heldSlash && !p.attacking && p.after.by !== 'jump') { const HEAD = 0.38, at = p.prevPos.clone(), n = Math.max(1, Math.ceil(step / 0.5)); for (let i = 1; i <= n; i++) { at.lerpVectors(p.prevPos, p.pos, i / n); const push = inBox(at, HEAD, head); if (push) { p.pos.copy(at).addScaledVector(push.n, push.deep); glance(push.n); break; } } } // his head as big as it's drawn: she slides off round it. On her way in for a cut, or in a Super Jump, only its middle is in her way, so no neck gets harder to reach
    for (const c of parts) {
      const q = closestOnSegment(p.pos, c.a, c.b), n = p.pos.clone().sub(q), d = n.length(), gap = c.r + 0.38;
      if (d >= gap || d < 1e-4) continue;
      n.divideScalar(d); if (riding) { const out = Math.hypot(n.x, n.z); if (out > 0.3) p.pos.add(V(n.x, 0, n.z).multiplyScalar(Math.min(gap - d, 0.15) / out)); continue; } // running on it, a knee or a hip only moves her out, and never stops her
      p.pos.addScaledVector(n, gap - d);
      const into = p.vel.dot(n), speed = p.speed;
      if (into < 0) {
        p.vel.addScaledVector(n, -into);
        const cut = !t.dead && this.cutting(t) && (t.stone || n.dot(t.forward) < 0.5), hard = t.dead && !t.struck && -into >= speed * BUMP.straight, first = t.bump <= 0 || hard, glances = cut || -into < speed * BUMP.straight || t.bumpKept && !first;
        if (glances) { if (p.speed < 1) p.vel.copy(UP.clone().projectOnPlane(n)); p.vel.setLength(speed * (first ? BUMP.keep : 1)); }
        else if (first) { p.vel.multiplyScalar(0.5); if (t.dead) t.struck = true; }
        if (first) { t.bump = 0.5; t.bumpKept = glances; this.emit('bump', { giant: t, hard: !glances }); }
      }
    }
  }
  // How many taps it takes to get out of whatever gets her now. `gentle`: the tutorial, where it's always the easy one.
  get taps() { return Math.round(STRUGGLE.taps(this.lost)); }
  get lost() { return this.gentle ? 0 : clamp01((HEARTS.full - this.hearts) / (HEARTS.full - 1)); } // 0 with every heart, 1 on the last
  // Tapping in the ice. In a giant's hand it's the ice first, then his fingers.
  mash(tap) {
    const p = this.player, f = p.frozen; if (tap) { f.k += 1 / f.taps; f.tapped = this.time; this.emit('tug', { ice: true, k: f.k }); }
    f.age = (f.age || 0) + TICK; if (f.k >= 1 - 1e-6 || f.age >= FREEZE.melts) p.thaw('out');
  }
  // Flown into something hard in the ice: it breaks, and so does a heart. Mike: "if you have a high-speed collision with something, when you're in a block of ice, it breaks the ice and hits you for another hit".
  checkCrash() {
    const p = this.player, f = p.frozen; if (!p.iced || !f.crashed || p.grabbed) return;
    if (this.hearts <= HEARTS.crash) { this.hurt(HEARTS.crash, f.by); this.beaten = null; f.broke = true; f.hit = f.crashed; return; }
    p.thaw('crash'); this.hurt(HEARTS.crash, f.by);
  }
  // In a giant's hand you tap the slash key to force it open. The fewer hearts she had, the harder.
  checkGrab(input) {
    const p = this.player, g = p.grabbed, tap = (input.slash && !this.heldF) || input.slashTap; this.heldF = input.slash;
    if (!g) { if (p.iced) this.mash(tap); return; }
    this.grabTime += TICK;
    const { giant, side } = g, spot = giant.hand(side);
    if (giant.dead || !giant.holding && !(g.chop && g.chop.cut)) { p.letGo(); return; } // killed, or hurt enough to drop you
    const fall = clamp01(1 - (giant.eatAt - this.grabTime) / EAT.drop); if (fall) spot.lerp(giant.point('mouth').lerp(giant.point('neck'), 0.5), fall * fall); // let go of, over its open mouth
    const out = palmOf(giant, side); g.facing ??= p.forward.dot(out) < 0 ? -1 : 1; // looking into its palm, or out at you, whichever way she was caught
    if (g.chop) { this.tickChop(g, spot, out); return; }
    p.pos.copy(spot); p.next.copy(spot); p.rot.slerp(lookRotation(out.multiplyScalar(g.facing)), 1 - Math.exp(-14 * TICK));
    if (p.iced) { giant.eatAt += TICK * (1 - FREEZE.held); this.mash(tap); if (this.grabTime >= giant.eatAt) this.die('eaten', giant); return; }
    if (tap) { this.struggle += 1 / (g.taps || STRUGGLE.taps(0)); g.tugAt = this.time; this.emit('tug', { giant, side }); }
    if (this.grabTime >= this.dropAt) { // only in the tutorial, where it lets go by itself
      this.struggle = 0; giant.letGo(); giant.settle(); giant.contact = 1; giant.clock.attack = 2; giant.bump = 0.5; p.breakFree(this.away(giant)); this.emit('escape', { giant, side, dropped: true, point: spot.clone(), dir: UP.clone() }); return;
    }
    if (this.struggle >= 1 - 1e-6) { // out: the hand is forced open, and she takes it off at the wrist before she goes
      this.struggle = 0; g.chop = { t: 0, from: p.pos.clone(), arm: side === 'R' ? -1 : 1, cut: false }; this.emit('escape', { giant, side, point: spot.clone(), dir: UP.clone() }); return;
    }
    if (this.grabTime >= giant.eatAt) this.die('eaten', giant);
  }
  away(giant) { return giant.forward.multiplyScalar(CHOP.out).add(V(0, CHOP.up, 0)); }
  // Up out of the opened hand, one axe over her head, and down through the wrist. Then she kicks off, still facing it.
  tickChop(g, spot, out) {
    const p = this.player, { giant, side, chop } = g; chop.t += TICK; giant.eatAt += TICK; // the arm stays where it is meanwhile
    if (!chop.cut) {
      const wrist = giant.point('wrist' + side), in_ = dir(flat(wrist.clone().sub(giant.point('fingers' + side)))), stand = wrist.addScaledVector(in_, -CHOP.back).add(V(0, CHOP.over, 0)), u = clamp01(chop.t / CHOP.rise); chop.way = in_;
      p.pos.copy(chop.from).lerp(stand, 1 - (1 - u) ** 2.4); p.rot.slerp(lookRotation(in_), 1 - Math.exp(-16 * TICK));
      if (chop.t >= CHOP.hit) { chop.cut = true; const point = giant.point('wrist' + side), whole = giant.armor['arm' + side] || giant.warded; if (giant.warded) { giant.letGo(); giant.settle(); this.clang(giant, point); } else if (whole) this.strip(giant, 'arm' + side, point); else this.lop(giant, 'hand' + side, false, () => giant.sever(side)); p.earnRunes(); giant.contact = 1; giant.clock.attack = 2; if (!whole) this.emit('sever', { giant, side, point, dir: dir(in_.clone().multiplyScalar(0.35).add(V(0, -1, 0))) }); }
    }
    p.next.copy(p.pos);
    if (chop.t >= CHOP.leave) { giant.bump = 0.5; p.breakFree(this.away(giant), chop); } // its own body doesn't slow her on the way out
  }
  get grabLeft() { return this.player.grabbed ? clamp01(1 - this.grabTime / GIANT.eatTime) : 1; }
  // What took the last heart, as a player reads it.
  get endedBy() { const t = this.beaten; return t?.rides ? 'speared' : t?.king && { stomp: 'stomped' }[this.player.stun?.kind] || 'beaten'; }
  die(how, giant, by = how) { this.player.dead = true; endPowers(this); this.player.eater = giant?.king && how === 'eaten' ? giant : null; if (how !== 'frozen') this.player.frozen = null; this.player.prevPos.copy(this.player.pos); this.player.prevRot.copy(this.player.rot); this.player.grabbed = null; if (giant) giant.letGo(); this.player.dropHooks(); this.over = { how, by, time: this.time, ...(giant?.king ? { king: how === 'beaten' ? this.endedBy : how } : {}) }; this.emit('dead', { ...(giant?.king && how === 'beaten' ? { said: this.endedBy } : {}), how: by === 'speared' ? by : how, point: this.player.pos.clone() }); }
}
