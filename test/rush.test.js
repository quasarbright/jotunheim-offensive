// Infinite runes for a while, what fills their gauge, and the slow motion that comes by itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, input } from './help.js';
import { World } from '../src/world.js';
import { Game } from '../src/game.js';
import { Clock } from '../src/clock.js';
import { focusTime } from '../src/focus.js';
import { BURST, FOCUS, RUSH, TICK } from '../src/config.js';

const step = (g, o) => { g.tick(input(g.player, o)); return g.events.splice(0); };
const run = (g, s, o = () => ({})) => { const seen = []; for (let i = 0; i < Math.round(s / TICK); i++) seen.push(...step(g, o(i)).map((e) => e.type)); return seen; };
const kill = (g) => { const t = g.addGiant(V(0, 0, -99), 0), was = g.rush.left; g.swing = { full: true }; g.killGiant(t, 45, 0); return g.rush.left - was; };
// Mike: "there could be a gauge that fills up. And once that fills up, you could press Q".
test('The gauge starts empty, only scoring fills it, more in a streak but only so much more, and it says so once it is full', () => {
  const g = fresh(V(0, 60, 0)); run(g, 2); assert.equal(g.rush.left, 0); const got = [kill(g), kill(g), kill(g)]; assert.ok(got[0] > 0.15 && got[0] < 0.3, `${got}`); assert.ok(Math.abs(got[1] - got[0] * RUSH.streak) < 1e-9 && Math.abs(got[2] - got[1]) < 1e-9, `${got}`);
  g.events.length = 0; kill(g); kill(g); assert.equal(g.rush.left, 1); assert.equal(g.events.filter((e) => e.type === 'rushready').length, 1);
});
test('Its key does nothing until it is full. Then runes never run out for as long as it says, points fill nothing meanwhile, and it ends empty', () => {
  const g = fresh(V(0, 300, 0)), p = g.player; g.rush.left = 0.99; assert.deepEqual(run(g, 0.02, () => ({ rush: true })), ['norush']); assert.ok(!g.rush.on);
  g.rush.left = 1; p.tank = 0; assert.ok(run(g, 0.02, () => ({ rush: true })).includes('berserk')); let n = 0; const log = run(g, RUSH.time - 0.1, (i) => { if (i % 50 === 25) kill(g); return { vertical: i % 15 === 0 ? 1 : 0, slash: i % 100 > 60 }; }); n = log.filter((e) => e === 'burst').length; assert.ok(n >= 24, `${n} bursts`); assert.equal(p.tank, BURST.tank); assert.ok(g.rush.on && g.rush.left < 0.03, `${g.rush.left}`);
  assert.ok(run(g, 0.2).includes('berserkend')); assert.deepEqual(g.rush, { left: 0, on: false }); run(g, 0.04, (i) => ({ vertical: i ? 0 : 1 })); assert.ok(p.tank < BURST.tank, 'and a burst costs one again');
});
// Mike: "2 runes for a kill, 1 rune for a cut, and you also get them slowly over time".
test('A kill gives two runes, a cut one, and by themselves they come one every 6 seconds, the same on the ground, a wall and in the air', () => {
  const g = fresh(V(0, 60, 0)), p = g.player; p.tank = 0; kill(g); assert.ok(Math.abs(p.tank - 2 * BURST.cost) < 1e-9); p.tank = 0; g.chip(g.addGiant(V(0, 0, -99), 0)); assert.ok(Math.abs(p.tank - BURST.cost) < 1e-9);
  for (const at of [V(0, 200, 0), V(0, 1.03, 100)]) { const q = fresh(at); q.spawning = false; run(q, 0.4); q.player.tank = 0; run(q, 6); assert.ok(Math.abs(q.player.tank - BURST.cost) < 0.2, `${q.player.tank}`); }
});
test('Slow motion that comes by itself is long enough to look round in, and the charged attack after it has time of its own', () => {
  const c = new Clock(), wait = (s) => { for (let i = 0; i < s * 60; i++) c.advance(1 / 60, i / 60, () => {}); }; assert.ok(FOCUS.span(0) >= 1 && FOCUS.span(99) >= 2.5 && FOCUS.span(0, 'jump') >= 1.5);
  focusTime({ type: 'focus', how: 'followup', time: 1 }, c); wait(0.6); assert.equal(c.pace, FOCUS.rate); focusTime({ type: 'burst' }, c); assert.equal(c.pace, 1); wait(0.4); focusTime({ type: 'focuscut' }, c); wait(FOCUS.attack - FOCUS.ease - 0.05); assert.equal(c.pace, FOCUS.rate); focusTime({ type: 'slashed' }, c); assert.equal(c.pace, 1, 'and over with the swing');
});
test('Two necks in one swing both count as a Double Kill', () => {
  const g = fresh(V(0, 40, 0)), a = g.addGiant(V(0, 0, 0), 0), b = g.addGiant(V(20, 0, 0), 0); g.swing = { full: true }; g.events.length = 0; g.killGiant(a, 40, 0); g.killGiant(b, 40, 0, false, true); const [x, y] = g.events.filter((e) => e.type === 'kill'); assert.equal(y.times, 2); assert.equal(y.points, x.points * 3); assert.equal(g.score, x.points * 4); assert.equal(g.topKill.points, x.points * 2);
});
// Mike: "charge attacks should be the only thing that can multi-hit".
test('Only a fully charged swing cuts more than one thing', () => { const g = fresh(V(0, 40, 0)), a = g.addGiant(V(0, 0, 0), 0), b = g.addGiant(V(20, 0, 0), 0); for (const full of [false, true]) { g.swing = { full, landing: [a, 'neckSpot'], from: -1 }; g.passes = [{ t: b, part: 'neckSpot', seen: 0, d: 1, at: 0, speed: 30 }]; let n = 0; g.cut = () => n++; g.sweep(30); assert.equal(n, full ? 1 : 0); delete g.cut; } });
// Mike: "We could also reward other types of cuts in similar ways", "farming focus off of something that keeps growing back would be fine".
test('A cut pays a quarter of the bonuses a kill would, every time', () => { const g = fresh(V(0, 40, 0)), t = g.addGiant(V(0, 0, 0), 0), pay = (move) => { g.swing = { move }; const was = g.score, f = g.rush.left; g.payCut(t.point('eyes')); assert.ok(g.rush.left > f); return g.score - was; }; assert.deepEqual([pay(null), pay(null), pay('jump'), pay('dash')], [30, 30, 80, 110]); });
