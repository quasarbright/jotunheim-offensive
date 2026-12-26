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
const tick = (c, s) => { for (let i = 0; i < s * 60; i++) c.advance(1 / 60, i / 60, () => {}); };
test('Slow motion runs the bar down in real time, cheaper when it comes by itself, and without any there is none', () => {
  const c = new Clock(), fuel = c.fuel = { left: 1 }, say = (type, more) => focusTime({ type, ...more }, c); say('focus', { how: 'followup', time: 0.6 }); tick(c, 0.5); assert.ok(Math.abs(fuel.left - (1 - 0.5 * G.free)) < 0.02, `${fuel.left}`);
  say('focus', { how: 'followup', time: 9 }); tick(c, 2); assert.equal(c.pace, 1); assert.ok(fuel.left < 0.02); say('focus', { how: 'followup', time: 1 }); assert.equal(c.pace, 1); say('strike'); assert.equal(c.pace, FOCUS.rate, 'the moment of a kill is free'); tick(c, 0.3); say('slashed'); assert.ok(fuel.left < 0.02);
});
test('A run starts with an empty bar, scoring fills it, more in a streak but only so much more', () => {
  const g = fresh(V(0, 60, 0)); assert.equal(g.gauge.left, 0); for (let i = 0; i < 100; i++) step(g, {}); assert.ok(Math.abs(g.gauge.left - 2 * G.back) < 1e-6, 'and it creeps back by itself'); const got = []; for (let i = 0; i < 4; i++) { const t = g.addGiant(V(0, 0, -99), 0), was = g.gauge.left = 0; g.swing = { full: true }; g.killGiant(t, 40, 0); got.push(g.gauge.left - was); }
  assert.ok(got[0] > 0.1 && got[0] < 0.5, `${got}`); assert.ok(Math.abs(got[1] - got[0] * G.streak) < 0.01 && got[2] === got[1] && got[3] === got[1], `${got}`); g.refill(99); assert.equal(g.gauge.left, G.full);
});
// Mike: "hold shift to focus whenever you want would be good, except when you do it yourself, it has an initial high cost".
test('Holding Focus costs a lot at once and then runs the bar down, until she lets go or it is empty, and each press pays once', () => {
  const g = fresh(V(0, 90, 0)), c = new Clock(); c.fuel = g.gauge; let now = 0; const go = (s, focus) => { const seen = []; for (let i = 0; i < s * 60; i++) { now += 1 / 60; c.advance(1 / 60, now, () => { for (const e of step(g, { focus })) { focusTime(e, c); seen.push(e.type); } }); } return seen; };
  g.gauge.left = 0.5; assert.ok(go(0.2, true).includes('nofocus')); assert.equal(c.pace, 1); go(0.1, false);
  g.gauge.left = 2; go(0.5, true); assert.equal(c.pace, FOCUS.rate); assert.ok(Math.abs(g.gauge.left - (2 - G.open - 0.5)) < 0.06, `${g.gauge.left}`); go(0.1, false); assert.equal(c.pace, 1); const left = g.gauge.left; go(0.5, false); assert.ok(Math.abs(g.gauge.left - left - 0.5 * G.back) < 0.01);
  g.gauge.left = 1; const end = go(2, true); assert.deepEqual(end.filter((e) => /focus/.test(e)), ['focushold', 'focushold']); assert.equal(c.pace, 1); go(0.1, false);
  g.gauge.left = 2; g.gauge.busy = true; focusTime({ type: 'focus', how: 'followup', time: 0.5 }, c); go(0.3, true); assert.ok(g.gauge.left > 1.7, 'while it is slow by itself she pays nothing up front'); go(0.5, true); assert.ok(g.gauge.left < 1.25 && c.pace < 1, 'and then hers takes over');
});
test('A dash in Focus she holds herself stays slow', () => { const c = new Clock(); c.fuel = { left: 2 }; focusTime({ type: 'focushold', on: true }, c); focusTime({ type: 'burst' }, c); assert.equal(c.pace, FOCUS.rate); focusTime({ type: 'focushold', on: false }, c); assert.equal(c.pace, 1); });
// Mike: "even in a fire streak with focus attacks it shoudln't bw trivial to keep your focus up".
test('Kill after kill with a Focus Follow-Up each time, the bar lasts if she is quick and runs out if she takes her time', () => {
  const chain = (react) => { // she waits `react` real seconds in the slow motion, bursts past the next neck and cuts it
    const g = new Game(city, { seed: 1, giants: false }), p = g.player, c = new Clock(); c.fuel = g.gauge; g.spawning = false; p.world = g.world = new World([]); let k = 0, kills = 0, now = 0, since = 0, off = false, out = false;
    const next = () => { const t = g.addGiant(V((k++ % 2 ? 6 : -6) + p.pos.x * 0.5, 0, p.pos.z - 32), 0); t.roam = () => {}; t.tryBite = t.tryAttack = () => false; g.world.giants = g.giants; return t; };
    g.gauge.left = G.full; p.reset(V(0, 16, 10)); p.grounded = false; p.vel.set(0, 4, -40); let t = next(); p.killed(t, 1, 40);
    while (!out) { now += 1 / 60; c.advance(1 / 60, now, () => {
       const to = t.point('neckSpot').clone().sub(p.pos), look = to.clone().addScaledVector(V(to.z, 0, -to.x).normalize(), 1.8).setY(to.y + 0.6).normalize(), taps = !off && now - since > react ? ['w'] : []; off ||= !!taps.length;
      for (const e of step(g, { look, taps, slash: off && to.length() > Math.max(3, p.speed * 0.08) })) { focusTime(e, c); if (e.type === 'kill') { kills++; since = now; off = false; t = next(); if (kills === 6) out = true; } } if (p.grounded || kills > 40 || now - since > 4) out = true; }); }
    return kills === 6 ? g.gauge.left : NaN; };
  const easy = chain(0.7), fine = chain(0.5), fast = chain(0.3); assert.ok(easy < 1, `${easy}`); assert.ok(fine > easy && fine < 2.3, `${fine}`); assert.ok(fast > 2.3, `${fast}`);
});
test('Two necks in one swing both count as a Double Kill', () => {
  const g = fresh(V(0, 40, 0)), a = g.addGiant(V(0, 0, 0), 0), b = g.addGiant(V(20, 0, 0), 0); g.swing = { full: true }; g.events.length = 0; g.killGiant(a, 40, 0); g.killGiant(b, 40, 0, false, true); const [x, y] = g.events.filter((e) => e.type === 'kill'); assert.equal(y.times, 2); assert.equal(y.points, x.points * 3); assert.equal(g.score, x.points * 4); assert.equal(g.topKill.points, x.points * 2);
});
// Mike: "charge attacks should be the only thing that can multi-hit".
test('Only a fully charged swing cuts more than one thing', () => { const g = fresh(V(0, 40, 0)), a = g.addGiant(V(0, 0, 0), 0), b = g.addGiant(V(20, 0, 0), 0); for (const full of [false, true]) { g.swing = { full, landing: [a, 'neckSpot'], from: -1 }; g.passes = [{ t: b, part: 'neckSpot', seen: 0, d: 1, at: 0, speed: 30 }]; let n = 0; g.cut = () => n++; g.sweep(30); assert.equal(n, full ? 1 : 0); delete g.cut; } });
// Mike: "We could also reward other types of cuts in similar ways", "farming focus off of something that keeps growing back would be fine".
test('A cut pays a quarter of the bonuses a kill would, every time', () => { const g = fresh(V(0, 40, 0)), t = g.addGiant(V(0, 0, 0), 0), pay = (move) => { g.swing = { move }; const was = g.score, f = g.gauge.left; g.payCut(t.point('eyes')); assert.ok(g.gauge.left > f); return g.score - was; }; assert.deepEqual([pay(null), pay(null), pay('jump'), pay('dash')], [30, 30, 80, 110]); });
