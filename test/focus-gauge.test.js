// The gauge that slow motion runs on, and what one swing through two necks pays.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, input } from './help.js';
import { World } from '../src/world.js';
import { Game } from '../src/game.js';
import { Clock } from '../src/clock.js';
import { focusTime } from '../src/focus.js';
import { FOCUS, TICK } from '../src/config.js';

const G = FOCUS.gauge;
const step = (g, o) => { g.tick(input(g.player, o)); return g.events.splice(0); };
test('The gauge runs down in real time while time is slow, comes back with time, and without any there is no slow motion', () => {
  const c = new Clock(), fuel = c.fuel = { left: 1 }; c.slow(0.6, 0.4, 0.3); for (let i = 0; i < 30; i++) c.advance(1 / 60, i / 60, () => {}); assert.ok(Math.abs(fuel.left - 0.5) < 0.03, `${fuel.left}`);
  c.slow(2, 0.4, 0.3); for (let i = 0; i < 60; i++) c.advance(1 / 60, i / 60, () => {}); assert.equal(c.pace, 1); assert.ok(fuel.left < 0.01); c.slow(1, 0.4); assert.equal(c.pace, 1);
  const g = fresh(V(0, 40, 0)); g.gauge.left = 1; for (let i = 0; i < 60; i++) step(g, {}); assert.ok(Math.abs(g.gauge.left - 1 - G.back * 60 * TICK) < 1e-6); g.refill(99); assert.equal(g.gauge.left, G.full);
});
// Mike: "even in a fire streak with focus attacks it shoudln't bw trivial to keep your focus up".
test('Kill after kill with a Focus Follow-Up each time, a full gauge runs out: a few kills at an easy pace, and some more played fast', () => {
  const chain = (react) => { // she waits `react` real seconds in the slow motion, bursts past the next neck and cuts it
    const g = new Game(city, { seed: 1, giants: false }), p = g.player, c = new Clock(); c.fuel = g.gauge; g.spawning = false; p.world = g.world = new World([]); let k = 0, kills = 0, now = 0, since = 0, off = false, out = false;
    const next = () => { const t = g.addGiant(V((k++ % 2 ? 6 : -6) + p.pos.x * 0.5, 0, p.pos.z - 32), 0); t.roam = () => {}; t.tryBite = t.tryAttack = () => false; g.world.giants = g.giants; return t; };
    p.reset(V(0, 16, 10)); p.grounded = false; p.vel.set(0, 4, -40); let t = next(); p.killed(t, 1, 40);
    while (!out) { now += 1 / 60; c.advance(1 / 60, now, () => {
      p.tank = 100; const to = t.point('neckSpot').clone().sub(p.pos), look = to.clone().addScaledVector(V(to.z, 0, -to.x).normalize(), 1.8).setY(to.y + 0.6).normalize(), taps = !off && now - since > react ? ['w'] : []; off ||= !!taps.length;
      for (const e of step(g, { look, taps, slash: off && to.length() > Math.max(3, p.speed * 0.08) })) { focusTime(e, c); if (e.type === 'kill') { kills++; since = now; off = false; t = next(); if (g.gauge.left < 0.3) out = true; } } if (p.grounded || kills > 30 || now - since > 4) out = true; }); }
    return kills; };
  const easy = chain(0.6), good = chain(0.35), fast = chain(0.25); assert.ok(easy >= 3 && easy <= 5, `${easy}`); assert.ok(good > easy && good <= 7, `${good}`); assert.ok(fast > good && fast <= 12, `${fast}`);
});
test('Two necks in one swing both count as a Double Kill', () => {
  const g = fresh(V(0, 40, 0)), a = g.addGiant(V(0, 0, 0), 0), b = g.addGiant(V(20, 0, 0), 0); g.swing = { full: true }; g.events.length = 0; g.killGiant(a, 40, 0); g.killGiant(b, 40, 0, false, true); const [x, y] = g.events.filter((e) => e.type === 'kill'); assert.equal(y.times, 2); assert.equal(y.points, x.points * 3); assert.equal(g.score, x.points * 4); assert.equal(g.topKill.points, x.points * 2);
});
