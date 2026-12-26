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
// Mike: "when you do something like a super jump or a kill, you should get at least that amount of focus in terms of time. Like for free just by doing that".
test('Slow motion that comes by itself is free, and there with an empty bar', () => {
  for (const left of [0, 1]) { const c = new Clock(), fuel = c.fuel = { left }; focusTime({ type: 'focus', how: 'followup', time: 1 }, c); tick(c, 0.5); assert.equal(c.pace, FOCUS.rate); assert.ok(fuel.busy); tick(c, 0.6); assert.equal(c.pace, 1); assert.equal(fuel.left, left); assert.ok(!fuel.busy); }
});
test('A run starts with an empty bar, scoring fills it, more in a streak but only so much more', () => {
  const g = fresh(V(0, 60, 0)); assert.equal(g.gauge.left, 0); for (let i = 0; i < 100; i++) step(g, {}); assert.ok(Math.abs(g.gauge.left - 2 * G.back) < 1e-6, 'and it creeps back by itself'); const got = []; for (let i = 0; i < 4; i++) { const t = g.addGiant(V(0, 0, -99), 0), was = g.gauge.left = 0; g.swing = { full: true }; g.killGiant(t, 40, 0); got.push(g.gauge.left - was); }
  assert.ok(got[0] > 0.1 && got[0] < 0.5, `${got}`); assert.ok(Math.abs(got[1] - got[0] * G.streak) < 0.01 && got[2] === got[1] && got[3] === got[1], `${got}`); g.refill(99); assert.equal(g.gauge.left, G.full);
});
// Mike: "we don't need an initial cost of using focus anymore, because the gauge is only for manual".
const flight = (left = 2) => { const g = fresh(V(0, 120, 0)), c = new Clock(); c.fuel = g.gauge; g.gauge.left = left; let now = 0; return { g, c, go: (s, o) => { const seen = []; let taps = o.taps || []; for (let i = 0; i < s * 60; i++) { now += 1 / 60; c.advance(1 / 60, now, () => { for (const e of step(g, { ...o, taps })) { focusTime(e, c); seen.push(e.type); } taps = []; }); } return seen; } }; };
test('Holding Focus runs the bar down by the second, until she lets go or it is empty', () => {
  const { g, c, go } = flight(0.1); assert.ok(go(0.2, { focus: true }).includes('nofocus')); assert.equal(c.pace, 1); go(0.1, {});
  g.gauge.left = 2; go(0.5, { focus: true }); assert.equal(c.pace, FOCUS.rate); assert.ok(Math.abs(g.gauge.left - 1.5) < 0.06, `${g.gauge.left}`); go(0.1, {}); assert.equal(c.pace, 1); const left = g.gauge.left; go(0.5, {}); assert.ok(Math.abs(g.gauge.left - left - 0.5 * G.back) < 0.01);
  g.gauge.left = 1; assert.deepEqual(go(2, { focus: true }).filter((e) => /focus/.test(e)), ['focushold', 'focushold']); assert.equal(c.pace, 1);
});
// Mike: "tapping shift should put you into focus mode until you next do something", "if you hold it, it should like keep focusing while you're held".
test('A tap of Focus lasts until her next move, and a charged attack after a dash brings it back once', () => {
  const { g, c, go } = flight(3); go(0.1, { focus: true }); go(1, {}); assert.equal(c.pace, FOCUS.rate, 'still on'); assert.ok(g.player.focus.left > 0, 'she glows');
  go(0.1, { taps: ['d'] }); assert.equal(g.player.after.by, 'dash', 'one press is a dash, and it pays as one'); assert.equal(c.pace, 1); go(0.3, {}); assert.equal(c.pace, 1); go(0.3, { slash: true }); assert.equal(c.pace, FOCUS.rate); go(1.8, {}); assert.equal(c.pace, 1, 'over with the swing'); assert.equal(g.shift, null);
  g.gauge.left = 2; go(0.1, { focus: true }); go(0.4, {}); go(0.1, { focus: true }); assert.equal(c.pace, 1, 'a second tap ends it'); go(0.3, {}); assert.equal(c.pace, 1);
  g.gauge.left = 3; go(0.1, { focus: true }); go(0.2, {}); go(0.1, { taps: ['a'] }); go(2, {}); assert.equal(g.shift, null, 'nothing after the dash'); assert.equal(c.pace, 1);
});
test('Held, a dash is still at full speed, and time slows again after it', () => {
  const { g, c, go } = flight(3); go(0.4, { focus: true }); const left = g.gauge.left; go(0.2, { focus: true, taps: ['d'] }); assert.equal(c.pace, 1); assert.ok(g.gauge.left >= left - 0.07); go(0.5, { focus: true }); assert.equal(c.pace, FOCUS.rate); go(0.05, {}); assert.equal(c.pace, 1);
});
test('Held as a free one runs, it goes on without a break, and the bar only runs once that one is over', () => {
  const g = fresh(V(0, 90, 0)), c = new Clock(); c.fuel = g.gauge; let now = 0; const pace = [], go = (s, focus) => { for (let i = 0; i < s * 60; i++) { now += 1 / 60; c.advance(1 / 60, now, () => { for (const e of step(g, { focus })) focusTime(e, c); }); pace.push(c.pace); } };
  g.gauge.left = 2; focusTime({ type: 'focus', how: 'followup', time: 0.8 }, c); go(0.3, false); go(0.4, true); assert.ok(g.gauge.left > 1.98, `${g.gauge.left}`); go(0.6, true); assert.ok(Math.abs(g.gauge.left - 1.5) < 0.06, `${g.gauge.left}`); assert.ok(pace.every((v) => v === FOCUS.rate)); go(0.1, false); assert.equal(c.pace, 1);
  g.gauge.left = 0.05; focusTime({ type: 'focus', how: 'followup', time: 0.3 }, c); go(0.6, true); assert.equal(c.pace, 1, 'an empty bar has nothing to go on with');
});
test('Kill after kill in the free slow motion alone, the bar is never touched', () => {
  const chain = (react) => { // she waits `react` real seconds in the slow motion, bursts past the next neck and cuts it
    const g = new Game(city, { seed: 1, giants: false }), p = g.player, c = new Clock(); c.fuel = g.gauge; g.spawning = false; p.world = g.world = new World([]); let k = 0, kills = 0, now = 0, since = 0, off = false, out = false;
    const next = () => { const t = g.addGiant(V((k++ % 2 ? 6 : -6) + p.pos.x * 0.5, 0, p.pos.z - 32), 0); t.roam = () => {}; t.tryBite = t.tryAttack = () => false; g.world.giants = g.giants; return t; };
    g.gauge.left = G.full; p.reset(V(0, 16, 10)); p.grounded = false; p.vel.set(0, 4, -40); let t = next(); p.killed(t, 1, 40);
    while (!out) { now += 1 / 60; c.advance(1 / 60, now, () => {
       const to = t.point('neckSpot').clone().sub(p.pos), look = to.clone().addScaledVector(V(to.z, 0, -to.x).normalize(), 1.8).setY(to.y + 0.6).normalize(), taps = !off && now - since > react ? ['w'] : []; off ||= !!taps.length;
      for (const e of step(g, { look, taps, slash: off && to.length() > Math.max(3, p.speed * 0.08) })) { focusTime(e, c); if (e.type === 'kill') { kills++; since = now; off = false; t = next(); if (kills === 6) out = true; } } if (p.grounded || kills > 40 || now - since > 4) out = true; }); }
    return kills === 6 ? g.gauge.left : NaN; };
  for (const react of [0.3, 0.7]) assert.equal(chain(react), G.full);
});
test('Two necks in one swing both count as a Double Kill', () => {
  const g = fresh(V(0, 40, 0)), a = g.addGiant(V(0, 0, 0), 0), b = g.addGiant(V(20, 0, 0), 0); g.swing = { full: true }; g.events.length = 0; g.killGiant(a, 40, 0); g.killGiant(b, 40, 0, false, true); const [x, y] = g.events.filter((e) => e.type === 'kill'); assert.equal(y.times, 2); assert.equal(y.points, x.points * 3); assert.equal(g.score, x.points * 4); assert.equal(g.topKill.points, x.points * 2);
});
// Mike: "charge attacks should be the only thing that can multi-hit".
test('Only a fully charged swing cuts more than one thing', () => { const g = fresh(V(0, 40, 0)), a = g.addGiant(V(0, 0, 0), 0), b = g.addGiant(V(20, 0, 0), 0); for (const full of [false, true]) { g.swing = { full, landing: [a, 'neckSpot'], from: -1 }; g.passes = [{ t: b, part: 'neckSpot', seen: 0, d: 1, at: 0, speed: 30 }]; let n = 0; g.cut = () => n++; g.sweep(30); assert.equal(n, full ? 1 : 0); delete g.cut; } });
// Mike: "We could also reward other types of cuts in similar ways", "farming focus off of something that keeps growing back would be fine".
test('A cut pays a quarter of the bonuses a kill would, every time', () => { const g = fresh(V(0, 40, 0)), t = g.addGiant(V(0, 0, 0), 0), pay = (move) => { g.swing = { move }; const was = g.score, f = g.gauge.left; g.payCut(t.point('eyes')); assert.ok(g.gauge.left > f); return g.score - was; }; assert.deepEqual([pay(null), pay(null), pay('jump'), pay('dash')], [30, 30, 80, 110]); });
