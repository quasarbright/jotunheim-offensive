// How many of each kind there can be. Mike, 2027-01-01: "I want laser giants. I want way more of those. Way more small witches, way more big witches", "after like 100 kills ... we can make the spawn limits go crazy. Not remove them", "Resurrection should not care about limits at all. ... Spawn limits are just for like actual spawning", "after a certain point, we should have almost all warriors rather than giants".
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh } from './help.js';
import { allowed } from '../src/tokens.js';
import { CROWD, GRAND, HEX, PACE, RIDE, SPAWN, STARE, WOLF, capOf, deep } from '../src/config.js';

const KINDS = [['seat', 'gazeIn', STARE, (t) => t.perched && !t.aloft && !t.grand], ['conjure', 'hexIn', HEX, (t) => t.aloft && !t.rides], ['summon', 'grandIn', GRAND, (t) => t.grand], ['muster', 'rideIn', RIDE, (t) => t.rides && !t.dropped], ['prowl', 'wolfIn', WOLF, (t) => t.beast]];
// Everything there can be after `kills`, with nobody moving.
const fill = (kills, before = () => {}) => { const g = fresh(V(0, 1.03, 60)); g.kills = kills; before(g); for (let i = 0; i < 400; i++) { const a = i * 0.7; g.look = V(Math.sin(a), 0, Math.cos(a)); for (const [come, clock] of KINDS) { g[clock] = 0; g[come](); } } return g; };

test('Each kind fills up to its own limit, and from 100 kills on to well over that, and no wolves come', () => {
  for (const kills of [0, 15, 50, 100, 300]) { const g = fill(kills); for (const [come, , K, is] of KINDS) { const n = g.giants.filter(is).length, cap = K === WOLF ? 0 : capOf(K, kills); if (K === STARE && kills >= 100) assert.ok(n >= 7 && n <= cap, `${n} laser giants of ${cap}: there are only so many walls`); else assert.equal(n, cap, `${come} at ${kills}`); } }
  for (const K of [STARE, HEX, GRAND, RIDE]) assert.ok(capOf(K, CROWD.from) >= 1.6 * K.come.at(-1)[1]);
});
// Mike: "After 25 kills, it gets crazy a little bit too fast. I think we could ramp up a little bit more slowly".
test('It climbs steadily: never fewer than before, and hardly more than one or two at a time', () => {
  const sum = (kills) => [STARE, HEX, GRAND, RIDE].reduce((n, K) => n + capOf(K, kills), 0), turns = (kills) => ['laser', 'spell', 'charge'].reduce((n, k) => n + allowed(k, kills), 0);
  for (let kills = 1; kills <= 100; kills++) for (const of of [sum, turns]) { const more = of(kills) - of(kills - 1); assert.ok(more >= 0 && more <= 3, `${of.name} ${kills}: ${more}`); }
  for (const of of [sum, turns]) for (let kills = 20; kills <= 90; kills += 10) assert.ok(of(kills + 10) - of(kills) <= 8, `${of.name} ${kills}`);
});
test('The big witches are as different from each other as can be', () => { for (let i = 0; i < 3; i++) { const g = fill(68); assert.equal(new Set(g.giants.filter((t) => t.grand).map((t) => t.guise)).size, 3); } });
test('Whoever was raised takes nobody’s place', () => {
  const g = fill(50, (g) => { for (let i = 0; i < 3; i++) for (const t of [g.addWitch(V(40 * i, 30, 200)), g.addValkyrie(V(40 * i, 30, 240)), g.addBigWitch(V(60 * i, 30, 300), 'sun')]) t.raised = true; }); for (const [, , K, is] of KINDS) if (K !== STARE) assert.equal(g.giants.filter((t) => is(t) && !t.raised).length, K === WOLF ? 0 : capOf(K, 50));
});
// Mike: "wolves are just really boring", "maybe we could just have some Valkyrie spawn in on the ground directly, but very rare. And that won't count against the flying Valkyrie spawn count".
test('A valkyrie without a horse drops out of the sky now and then, one at a time, lands, and comes for you, in nobody’s place', () => {
  const g = fresh(V(0, 1.03, 60)), run = (s, n = () => false) => { for (let i = 0; i < s * 50 && !n(); i++) { g.look = V(0, 0, -1); g.muster(); g.rideIn = 1e9; } }, them = () => g.giants.filter((t) => t.dropped && !t.dead); g.kills = RIDE.foot.from - 1; run(200); assert.equal(them().length, 0); g.kills++; run(200); assert.equal(them().length, 1);
  const t = them()[0], log = []; assert.ok(!t.mounted && t.pos.y > 30); g.rideIn = 0; g.muster(); assert.equal(g.giants.filter((o) => o.rides && !o.dropped).length, 1); for (let i = 0; i < 150; i++) { t.tick(g.player, g.giants); log.push(...t.events.map((e) => e.type)); t.events.length = 0; } assert.ok(log.includes('thrown')); assert.ok(t.pos.y < 20); assert.ok(['hunt', 'cry', 'rush'].includes(t.stage), t.stage);
  g.killGiant(t, 30, 0); let took = 0; for (; took < 5000 && !them().length; took++) { g.look = V(0, 0, -1); g.muster(); g.rideIn = 1e9; } assert.ok(took * 0.02 >= RIDE.foot.every - 1, `${took * 0.02} s`);
});
test('Later in a run nearly everybody in the streets is a warrior', () => { const g = fresh(V(0, 1.03, 60)), share = (kills) => { g.kills = kills; let n = 0; for (let i = 0; i < 100; i++) n += g.warriorNext(); return n; }; assert.equal(share(0), 0); assert.ok(Math.abs(share(3) - 34) < 2); assert.ok(share(20) >= 94 && share(20) < 100); assert.equal(SPAWN.warriors.at(-1)[1], 0.95); });

// Mike, after 219 kills: "the game got really slow"; "do a spawn cap, but then increase the pool a lot. But then there will be a ceiling on how hard it gets... I'm okay with there being a cap".
test('The crowd stops growing at `CROWD.full`, raised ones counted too, and the three ways it gets harder go on past that', () => {
  const g = fill(300, (g) => { for (let i = 0; i < CROWD.full; i++) g.addGiant(V(200 + 9 * i, 0, 300), 0).raised = i % 2 === 0; }); assert.equal(g.giants.filter((t) => !t.dead).length, CROWD.full); assert.ok(g.full);
  g.giants[0].dead = true; assert.ok(!g.full, 'a kill makes room');
  for (const kind of ['laser', 'spell', 'charge']) assert.ok(allowed(kind, 300) > allowed(kind, 100)); assert.equal(deep(50), 0); assert.ok(deep(100) < deep(200)); assert.equal(deep(PACE.to), 1); assert.equal(deep(999), 1); assert.ok(PACE.least < 1 && PACE.rests > 1);
});
