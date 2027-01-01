// Keeps how the game stood at every step for the last half minute, so any of it can be shown again. This is the state itself: whatever the rules
// hold about her, the giants and the trees goes in, whatever it's called, so a new rule or a new field needs nothing here.
// Each step is a list of kinds (one byte each) and a list of numbers. The buffers go round, so playing makes no garbage.
import { THREE, V, rng } from './math.js';
import { Game } from './game.js';
import { Player } from './player.js';
import { Giant, solvePose } from './giant.js';
import { Starer } from './starer.js';
import { Witch } from './witch.js';
import { SmallSun, SmallQueen } from './coven.js';
import { Wolf } from './wolf.js';
import { Valkyrie } from './valkyrie.js';
import { BigWitch } from './bigwitch.js';
import { Stone } from './stone.js';
import { Drummer } from './drummer.js';
import { Beli } from './beli.js';
import { asked } from './record.js';
import { buildCity } from './city.js';
import { TICK } from './config.js';
import { Clip, KINDS as K } from './clip.js';
import { Trees, trunkRadius, trunkTop } from './trees.js';

export const STEPS = 50, KEEP = 30, LONGEST = 90; // steps in a reel, and seconds that are kept
const LASTS = 1000; // steps the hole a giant climbs out of stays
const [UNDEF, NULL, NO, YES, NUM, ZERO, INF, LOW, NAN, TEXT, VEC, QUAT, LIST, THING, SAME, PLACE, MAP, SET] = Array(K).keys();
// What is never written: the town, what follows from the rest, and what's only passing through.
<<<<<<< HEAD
const SKIP = { Game: ['city', 'world', 'player', 'giants', 'trees', 'events', 'rand'], Player: ['world'], Giant: ['city', 'world', 'rand', 'joints', 'shape', 'cos', 'sin', 'local', 'prevLocal'], Trees: ['city', 'world', 'were'] };
SKIP.Starer = SKIP.Witch = SKIP.Wolf = SKIP.Valkyrie = SKIP.BigWitch = SKIP.SmallSun = SKIP.SmallQueen = SKIP.Stone = SKIP.Drummer = SKIP.Giant; SKIP.Beli = [...SKIP.Giant, 'path', 'view', 'after']; export const CAST = { Game, Player, Giant, Trees, Starer, Witch, Wolf, Valkyrie, BigWitch, SmallSun, SmallQueen, Stone, Drummer, Beli }; /* every enemy there is: one that isn't in here breaks every replay he's in (test/clips.test.js) */ const KINDS = CAST, NAMES = new Map(Object.entries(KINDS).map(([k, c]) => [c.prototype, k]));
=======
const SKIP = { Game: ['city', 'world', 'player', 'giants', 'trees', 'events', 'rand'], Player: ['world'], Giant: ['city', 'world', 'rand', 'joints', 'shape', 'cos', 'sin', 'local', 'prevLocal', 'sounded'], Trees: ['city', 'world', 'were'] };
SKIP.Starer = SKIP.Witch = SKIP.Wolf = SKIP.Valkyrie = SKIP.BigWitch = SKIP.SmallSun = SKIP.SmallQueen = SKIP.Stone = SKIP.Drummer = SKIP.Giant; export const CAST = { Game, Player, Giant, Trees, Starer, Witch, Wolf, Valkyrie, BigWitch, SmallSun, SmallQueen, Stone, Drummer }; /* every enemy there is: one that isn't in here breaks every replay he's in (test/clips.test.js) */ const KINDS = CAST, NAMES = new Map(Object.entries(KINDS).map(([k, c]) => [c.prototype, k]));
>>>>>>> origin/master

// Everything in the town that never changes, in a fixed order, so a step can point at a wall or a street corner by number.
const places = new WeakMap();
export function placesOf(city) {
  let all = places.get(city); if (all) return all; const list = [], at = new Map(); all = { list, at };
  const walk = (o) => { if (!o || typeof o !== 'object' || at.has(o) || ArrayBuffer.isView(o) || NAMES.has(Object.getPrototypeOf(o))) return; if (o.isVector3) return; at.set(o, list.length); list.push(o); if (Array.isArray(o)) o.forEach(walk); else for (const k of Object.keys(o)) walk(o[k]); };
  for (const k of ['houses', 'extras', 'pines', 'wall', 'nodes', 'giantSpawns']) walk(city[k]); walk(city.world.whole || city.world.convexes); walk(city.world.eaves);
  let h = 5381; for (const o of list) if (o.min) for (const n of [o.min.x, o.min.y, o.min.z, o.max.x, o.max.y, o.max.z]) h = (Math.imul(h, 33) ^ Math.round(n * 100)) >>> 0; all.mark = h.toString(36); // the same town has the same mark
  places.set(city, all); return all;
}

class Reel { constructor(size) { this.kinds = new Uint8Array(size[0]); this.nums = new Float32Array(size[1]); this.first = null; this.ends = []; this.keys = []; this.shots = []; } }
export class Film {
  constructor(city) { this.city = city; this.places = placesOf(city); this.words = []; this.wordAt = new Map(); this.shapes = []; this.shapeAt = new Map(); this.shapeOf = new WeakMap(); this.k = new Uint8Array(1 << 16); this.n = new Float64Array(1 << 15); this.size = [90000, 90000]; this.spare = []; this.reset(); }
  reset() { this.notes = []; this.hold = Infinity; this.ids = new WeakMap(); this.nextId = 1; /* a thing keeps its number from step to step, so the picture knows it's the same one */ this.spare.push(...(this.reels || [])); this.spare.length = Math.min(this.spare.length, KEEP + 2); this.reels = []; this.steps = 0; this.gone = 0; } // gone: steps already let go of
  get length() { return this.steps - this.gone; }

  // --- writing ---------------------------------------------------------------------------------
  // One step: `more` is anything else to keep with it (`events`, where she looks), `numbers` what she was asked to do, as `steady` in record.js gave it.
  // `shot` is how the camera stood (shots.js).
  // Steps from `hold` on stay longer than the rest, up to `LONGEST` seconds.
  keep(game, more, numbers = null, shot = null) {
    for (const e of more.events || []) if (e.type === 'kill') this.note({ what: 'kill', points: e.points, speed: Math.round(e.speed), rank: e.rank, times: e.times || 1, ...(e.called ? { called: e.called } : {}), ...(e.bonuses?.friendly ? { friendly: true } : {}), ...(e.bonuses?.oop ? { oop: true } : {}) }); else if (e.type === 'dead') this.note({ what: 'dead', how: e.how }); else if (e.type === 'burrow' && !e.dig) this.note({ what: 'hole', id: e.giant.id, at: e.giant.pos.toArray(), yaw: e.giant.yaw });
    let r = this.reels[this.reels.length - 1]; if (!r || r.ends.length === STEPS) { r = this.fresh(); this.reels.push(r); }
    this.frame = (this.frame || 0) + 1; this.seen = new Set(); this.ki = this.ni = 0; if (this.steps % 25 === 0 && (this.k.length < 200000)) this.room();
    this.write(game); this.write(game.player); this.write(game.giants); this.write(game.trees); this.write(more); this.write(!r.ends.length && game.trees.cut.length ? game.world.convexes.filter((c) => !this.places.at.has(c)) : null);
    this.k[this.ki++] = NUM; this.n[this.ni++] = game.rand.at ? game.rand.at() : 0;
    const was = r.ends[r.ends.length - 1] || [0, 0], to = [was[0] + this.ki, was[1] + this.ni];
    if (to[0] > r.kinds.length) r.kinds = grown(r.kinds, to[0], this.size, 0); if (to[1] > r.nums.length) r.nums = grown(r.nums, to[1], this.size, 1);
    r.kinds.set(this.k.subarray(0, this.ki), was[0]); r.nums.set(this.n.subarray(0, this.ni), was[1]); if (!r.ends.length) r.first = this.n.slice(0, this.ni); // the first step of each reel exactly, for playing on from it
    r.ends.push(to); r.keys.push(numbers); r.shots.push(shot); this.steps++;
    while (this.reels.length > KEEP + 1 && (this.gone + STEPS <= this.hold || this.reels.length > LONGEST)) { const old = this.reels.shift(); this.gone += STEPS; this.spare.push(old); if (this.notes.length && this.notes[0].step < this.gone - LASTS) this.notes = this.notes.filter((n) => n.step >= this.gone - LASTS); }
  }
  fresh() { const r = this.spare.pop() || new Reel(this.size); r.ends = []; r.keys = []; r.shots = []; r.first = null; return r; }
  // The scratch space doubles well before it could run out.
  room() { if (this.most > this.k.length / 2) { this.k = new Uint8Array(this.k.length * 2); this.n = new Float64Array(this.n.length * 2); } }
  word(s) { let i = this.wordAt.get(s); if (i === undefined) { i = this.words.length; this.words.push(s); this.wordAt.set(s, i); } return i; }
  shape(o, id) {
    const was = this.shapeOf.get(o); if (was) { const all = was.all; let i = 0, same = true; for (const k in o) if (all[i++] !== k) { same = false; break; } if (same && i === all.length) return was; }
    const kind = NAMES.get(Object.getPrototypeOf(o)) || '', all = Object.keys(o), key = kind + ':' + all.join(); let s = this.shapeAt.get(key);
    if (!s) { const not = SKIP[kind] || []; s = { at: this.shapes.length, kind, all, keys: all.filter((k) => !not.includes(k)) }; this.shapes.push(s); this.shapeAt.set(key, s); } this.shapeOf.set(o, s); return s;
  }
  write(v) {
    const k = this.k, n = this.n;
    if (typeof v === 'number') { if (v === 0) k[this.ki++] = ZERO; else if (v === Infinity) k[this.ki++] = INF; else if (v === -Infinity) k[this.ki++] = LOW; else if (v !== v) k[this.ki++] = NAN; else { k[this.ki++] = NUM; n[this.ni++] = v; } return; }
    if (v === undefined || typeof v === 'function') { k[this.ki++] = UNDEF; return; } if (v === null) { k[this.ki++] = NULL; return; } if (v === true) { k[this.ki++] = YES; return; } if (v === false) { k[this.ki++] = NO; return; }
    if (typeof v === 'string') { k[this.ki++] = TEXT; n[this.ni++] = this.word(v); return; }
    if (v.isVector3) { k[this.ki++] = VEC; n[this.ni++] = v.x; n[this.ni++] = v.y; n[this.ni++] = v.z; return; }
    if (v.isQuaternion) { k[this.ki++] = QUAT; n[this.ni++] = v.x; n[this.ni++] = v.y; n[this.ni++] = v.z; n[this.ni++] = v.w; return; }
    const place = this.places.at.get(v); if (place !== undefined) { k[this.ki++] = PLACE; n[this.ni++] = place; return; }
    let id = this.ids.get(v); if (id === undefined) { id = this.nextId++; this.ids.set(v, id); } if (this.seen.has(id)) { k[this.ki++] = SAME; n[this.ni++] = id; return; } this.seen.add(id);
    if (Array.isArray(v)) { k[this.ki++] = LIST; n[this.ni++] = id; n[this.ni++] = v.length; for (let i = 0; i < v.length; i++) this.write(v[i]); return; }
    if (v instanceof Map) { k[this.ki++] = MAP; n[this.ni++] = id; n[this.ni++] = v.size; for (const [a, b] of v) { this.write(a); this.write(b); } return; }
    if (v instanceof Set) { k[this.ki++] = SET; n[this.ni++] = id; n[this.ni++] = v.size; for (const a of v) this.write(a); return; }
    const s = this.shape(v); k[this.ki++] = THING; n[this.ni++] = id; n[this.ni++] = s.at; for (let i = 0; i < s.keys.length; i++) this.write(v[s.keys[i]]); if (this.ki > (this.most || 0)) this.most = this.ki;
  }

  note(what) { this.notes.push({ step: this.steps, ...what }); } // something worth a mark on the clip's line, in the step about to be kept
  // The steps from `from` to `to`, counted from the start of the run, as a clip of their own. It starts on a whole reel, so it can be played on from. The film keeps going round without touching them.
  cut(from, to) {
    from = Math.max(this.gone, Math.floor(from / STEPS) * STEPS); to = Math.min(to, this.steps); const steps = [], keys = [], shots = [];
    for (let i = from; i < to; i++) { const at = i - this.gone, r = this.reels[Math.floor(at / STEPS)], j = at % STEPS, [a, b] = j ? r.ends[j - 1] : [0, 0], [c, d] = r.ends[j]; steps.push({ kinds: r.kinds.slice(a, c), nums: r.nums.slice(b, d), exact: i === from ? r.first : null }); if (i > from) keys.push(r.keys[j]); if (r.shots[j]) shots.push(r.shots[j]); }
    return Object.assign(new Clip({ steps, words: this.words.slice(), shapes: this.shapes.map(({ kind, keys }) => ({ kind, keys })), town: this.places.mark, keys, shots: shots.length === steps.length ? shots : [], marks: this.notes.filter((n) => n.step >= from - (n.what === 'hole' ? LASTS : 0) && n.step < to).map((n) => ({ ...n, step: n.step - from })) }), { ours: true });
  }
}
function grown(a, need, size, i) { size[i] = Math.ceil(need * 1.5); const b = new a.constructor(size[i]); b.set(a); return b; }

// A clip kept or copied before a release may lack what that release added to the game. It gets those as they are at the start of a run, from a town of its own.
let spare = null;
// Puts a step of a clip back into a game that only gets looked at: the rules never run in it.
export class Projector {
  constructor(city, clip) { this.city = city; this.clip = clip; this.places = placesOf(city); this.same = clip.town === this.places.mark; this.things = new Map(); this.at = -1; this.shapes = Object.fromEntries(Object.entries(clip.shapes).map(([i, s]) => [i, (!s.kind && s.keys.includes('stone') && s.keys.includes('pose') ? { ...s, kind: 'Stone', drop: SKIP.Giant } : s)])); /* clips kept on 2027-01-01, before he was in CAST, have him as nobody, with the town inside him */ this.game = Object.assign(Object.create(Game.prototype), { city, world: city.world, events: [], rand: rng(1) }); if (!clip.ours) { const now = new Game(spare ||= buildCity()); for (const k of Object.keys(now)) if (!(k in this.game)) this.game[k] = now[k]; } }
  // Shows step `i`. Going on by one keeps what it was before, so the picture can be drawn in between.
  show(i, exact = false) {
    const s = this.clip.steps[i], on = i === this.at + 1 && this.at >= 0; this.k = s.kinds; this.n = exact && s.exact || s.nums; this.ki = this.ni = 0; this.on = on; this.at = i; const g = this.game;
    this.root = g; this.read(); g.player = this.read(); g.giants = this.read(); g.trees = this.read(); this.more = this.read(); this.extra = this.read() || []; this.ki++; this.rand = this.n[this.ni++];
    for (const o of this.things.values()) if (o instanceof Giant) { const was = on && o.shown === i - 1 && o.local; if (o.reshape) o.reshape(); else o.local = solvePose(o.pose); o.prevLocal = was || o.local; o.shown = i; o.refresh(); } if (!on) g.player.prevPos = g.player.pos.clone();
    if (this.things.size > 4000) { const live = new Set(); for (const [id, o] of this.things) if (g.giants.includes(o) || o === g.player || o === g.trees) live.add(id); for (const id of this.things.keys()) if (!live.has(id)) this.things.delete(id); }
    return this.more;
  }
  read() {
    const k = this.k[this.ki++], n = this.n;
    switch (k) {
      case UNDEF: return undefined; case NULL: return null; case NO: return false; case YES: return true; case ZERO: return 0; case INF: return Infinity; case LOW: return -Infinity; case NAN: return NaN;
      case NUM: return n[this.ni++]; case TEXT: return this.clip.words[n[this.ni++]]; case VEC: return V(n[this.ni++], n[this.ni++], n[this.ni++]); case QUAT: return new THREE.Quaternion(n[this.ni++], n[this.ni++], n[this.ni++], n[this.ni++]);
      case PLACE: { const i = n[this.ni++]; return this.same ? this.places.list[i] : null; } case SAME: return this.things.get(n[this.ni++]);
    }
    const id = n[this.ni++], many = n[this.ni++]; let o = this.things.get(id);
    if (k === LIST) { if (!Array.isArray(o)) this.things.set(id, o = []); for (let i = 0; i < many; i++) o[i] = this.read(); o.length = many; return o; }
    if (k === MAP) { this.things.set(id, o = new Map()); for (let i = 0; i < many; i++) { const a = this.read(); o.set(a, this.read()); } return o; }
    if (k === SET) { this.things.set(id, o = new Set()); for (let i = 0; i < many; i++) o.add(this.read()); return o; }
    const s = this.shapes[many]; if (this.root) { o = this.root; this.root = null; this.things.set(id, o); } else if (!o) this.things.set(id, o = s.kind ? blank(s.kind, this.city) : {});
    if (!s.kind) for (const key in o) if (!s.keys.includes(key)) delete o[key];
    for (const key of s.keys) { const v = this.read(); if (!s.drop?.includes(key)) o[key] = v; } return o;
  }
}
// A real game from an exact step (the first of any reel), to play on from with the same keys. It goes the way it went, to the last digit.
export function playOn(city, clip, i) {
  const p = new Projector(city, clip); p.show(i, true); const g = p.game, w = city.world, trees = g.trees, whole = w.whole || w.convexes; g.rand.to(p.rand); g.spawning = g.spawning !== false;
  for (const o of p.things.values()) if (o instanceof Giant) o.rand = g.rand;
  const cut = new Set(trees.cut.map((t) => t.c)); w.whole = whole; w.convexes = [...whole.filter((c) => !cut.has(c)), ...p.extra]; w.trees = trees; w.giants = g.giants; w.trunks = city.pines.map((c) => ({ x: c.x, z: c.z, r: trunkRadius(c.h), top: trunkTop(c.h) })); for (const t of trees.cut) w.trunks[t.i].top = t.stump ? 0 : t.cut;
  for (const t of g.giants) trees.were.set(t, t.capsules().map((c) => [c.a.clone(), c.b.clone().lerp(c.a, 0.5), c.b.clone()]));
  return g;
}
// Plays the steps in `keys` with nobody watching. `each(events, n)` hears what happened in each.
export function goOn(g, keys, each = () => {}) { for (const n of keys) { g.tick(n.look ? n : asked(n)); each(g.events.splice(0), n); } }
// How far it is from one step to the next, in real time: `since` the last step, against how long till the next one, with whatever holds the picture meanwhile.
export const towards = (clock, since) => since / (since + clock.held + TICK - clock.left);
// Plays a pasted moment out again and films it, to watch what somebody copied.
export function acted(city, { clip, keys }) {
  const g = playOn(city, clip, 0), film = new Film(city), keep = (n, events) => film.keep(g, { events, yaw: n ? n[0] / 65536 : g.player.yaw || 0, pitch: n ? n[1] / 65536 : 0 }, n);
  film.hold = 0; keep(keys[0], []); goOn(g, keys, (events, n) => keep(n, events)); return film.cut(0, film.steps);
}
// A thing of the game with everything a newer release may have added to it already in place, for a clip kept from an older one.
let made = 0;
function blank(kind, city) {
  if (kind === 'Player') return new Player(city.world, city.playerSpawn, 0);
  if (kind === 'Starer') return new Starer(city, V(), 0, () => 0.5);
  if (kind === 'Witch') return new Witch(city, V(0, 30, 0), 0, () => 0.5);
  if (kind === 'SmallSun' || kind === 'SmallQueen') return new KINDS[kind](city, V(0, 30, 0), 0, () => 0.5);
  if (kind === 'Wolf') return new Wolf(city, V(), 0, () => 0.5);
  if (kind === 'Valkyrie') return new Valkyrie(city, V(0, 30, 0), 0, () => 0.5);
  if (kind === 'BigWitch') return new BigWitch(city, V(0, 30, 0), 0, () => 0.5);
  if (kind === 'Stone' || kind === 'Drummer' || kind === 'Beli') return new KINDS[kind](city, V(0, -99, 0), 0, () => 0.5);
  if (kind === 'Giant') return new Giant(city, V(0, -99, 0), 0, () => (made = (made + 0.37) % 1));
  if (kind === 'Trees') return Object.assign(Object.create(Trees.prototype), { city, world: city.world, cut: [], passed: null, were: new Map(), shook: new Map() }); return Object.create(KINDS[kind].prototype);
}
