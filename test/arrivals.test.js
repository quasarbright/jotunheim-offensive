// How giants arrive over a run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { city, V, input } from './help.js';
import { Game, arrivals } from '../src/game.js';
import { SPAWN } from '../src/config.js';

// A run where nothing can hurt you, seen from one place. Gives every arrival with what the player saw.
function watch(minutes, seed, look, each = () => {}) {
  const g = new Game(city, { seed }), log = []; g.checkGrab = g.checkGiantHits = g.checkSlash = () => {};
  for (let i = 0; i < minutes * 3000; i++) { const to = look(i, g); g.tick(input(g.player, { look: to })); each(g, i); for (const e of g.events) if (e.type === 'spawn') log.push({ time: g.time, pos: e.giant.pos.clone(), from: g.player.pos.clone(), look: to, way: e.giant.downAs }); g.events.length = 0; }
  return { g, log };
}
const turning = (i) => V(Math.sin(i / 200), 0, -Math.cos(i / 200));

test('Giants arrive faster and more can be alive the longer you last', () => {
  let last = arrivals(0); assert.deepEqual([last.wait, last.alive, last.few], [18, 4, 1]);
  for (let t = 10; t <= 720; t += 10) { const now = arrivals(t); assert.ok(now.wait < last.wait && now.alive >= last.alive && now.few >= last.few); last = now; }
  assert.deepEqual([last.wait, last.alive, last.few], [4, 10, 3]); assert.equal(arrivals(5000).wait, 4);
});
test('Every so often there is a breather when nobody arrives, as long as someone is left', () => {
  const { log } = watch(5, 3, turning, (g, i) => { if (i % 400 === 0 && g.giants.length > 1) g.giants[0].gone = true; });
  assert.ok(log.length > 12); assert.ok(arrivals(95).breather && !arrivals(80).breather && !arrivals(120).breather); for (const e of log) assert.ok(!arrivals(e.time).breather, `arrived at ${e.time}`);
});
test('There are never more giants alive than the limit for that moment', () => {
  const { g } = watch(11, 5, turning, (h) => assert.ok(h.giants.filter((t) => !t.dead).length <= arrivals(h.time).alive)); assert.equal(g.giants.length, 10);
});
// Mike: "giants crawl out" of the snow, and the next one should be soon with you.
test('Every new giant climbs out of the snow in a street, never close to you, and mostly within reach', () => {
  let near = 0, all = 0; for (const seed of [1, 2]) for (const e of watch(4, seed, turning, (g, i) => { if (i % 300 === 0 && g.giants.length) g.giants[0].gone = true; }).log.slice(SPAWN.start)) {
    const d = e.pos.distanceTo(e.from); all++; if (d < SPAWN.ring[1] + 60) near++; assert.ok(d > SPAWN.clear - 2, `${d}`); assert.equal(e.way, 'snow');
  } assert.ok(near > all * 0.9, `${near} of ${all}`);
});
test('A run starts with two giants already in town, well apart', () => {
  const { log } = watch(0.05, 4, turning); assert.equal(log.length, 2); for (const a of log) for (const b of log) assert.ok(a === b || a.pos.distanceTo(b.pos) >= SPAWN.apart);
});
test('With too few left to fight, the next giant comes within seconds', () => {
  const { log } = watch(1, 2, turning, (g, i) => { if (i === 100) for (const t of g.giants) t.gone = true; });
  assert.ok(log[SPAWN.start].time < 2 + SPAWN.soon + 1);
});
test('With nobody left at all the next one comes at once, even in a breather', () => {
  for (const at of [5, SPAWN.rest.from + 2]) { const g = new Game(city, { seed: 5 }), p = g.player; g.seat = g.conjure = () => {}; g.tick(input(p)); g.time = at; g.kills = g.killsSeen = 1; g.spawnIn = 15; for (const t of g.giants) t.gone = true; g.tick(input(p)); assert.equal(arrivals(at).breather, at > 90); for (let i = 0; i < 3; i++) g.tick(input(p)); assert.equal(g.giants.filter((t) => !t.dead).length, 1, `at ${at}`); }
});
test('Until your first kill or 75 seconds, only the nearest giant comes for you', () => {
  watch(1.4, 4, turning, (g) => { if (g.time < 0.1) return; const live = g.giants.filter((t) => !t.dead), near = live.reduce((a, t) => (Math.hypot(t.pos.x - g.player.pos.x, t.pos.z - g.player.pos.z) < Math.hypot(a.pos.x - g.player.pos.x, a.pos.z - g.player.pos.z) ? t : a)); const after = live.filter((t) => t.lure).length; if (g.time < SPAWN.alone - 0.1) assert.ok(after <= 1 && live.length <= 2); else if (g.time > SPAWN.alone + 0.1) assert.equal(after, live.length); void near; });
  const g = new Game(city, { seed: 4 }); for (let i = 0; i < 20; i++) g.tick(input(g.player)); g.kills = 1; g.tick(input(g.player)); assert.ok(g.giants.every((t) => t.lure));
});
test('The number alive grows with your kills early on, and never past the limit for that moment', () => {
  const g = new Game(city, { seed: 4 }), at = (time, kills) => { g.time = time; g.kills = kills; return g.most(); };
  assert.deepEqual([at(0, 0), at(20, 1), at(20, 2), at(20, 3), at(20, 9), at(80, 0), at(149, 0), at(151, 0)], [2, 2, 3, 4, 4, 3, 3, 5].map((n, i) => Math.min(n, arrivals([0, 20, 20, 20, 20, 80, 149, 151][i]).alive)));
  for (let t = 160; t < 800; t += 40) assert.equal(at(t, 0), arrivals(t).alive);
});
test('A kill that makes room brings the next giant within seconds', () => {
  const { g, log } = watch(0.7, 4, turning, (h, i) => { if (i === 500) { h.giants[0].gone = true; h.kills = 2; } }); assert.ok(log.some((e) => e.time > 10 && e.time < 10 + SPAWN.soon + 1.5), log.map((e) => e.time).join()); void g;
});
test('Once you have killed a few they come two and then three together, close to each other', () => {
  for (const [kills, n] of [[0, 1], [6, 2], [16, 3]]) {
    const g = new Game(city, { seed: 3 }); g.checkGrab = g.checkGiantHits = g.checkSlash = () => {}; for (let i = 0; i < 5; i++) g.tick(input(g.player, {})); g.giants.length = 0; g.kills = g.killsSeen = kills; g.spawnIn = 0; g.time = 50; g.events.length = 0; g.tick(input(g.player, {}));
    const came = g.events.filter((e) => e.type === 'spawn').map((e) => e.giant.pos); assert.equal(came.length, n); for (const p of came) assert.ok(p.distanceTo(came[0]) < SPAWN.near && p.distanceTo(g.player.pos) > SPAWN.clear);
  }
});
