// Dashes from the ground. Mike: "You should be able to burst on the ground", "we need ground dashes".
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, has } from './help.js';
import { BURST } from '../src/config.js';

const N = V(0, 0, -1);
function dash(k, { look = N, running = 0, tank = BURST.tank } = {}) {
  const g = fresh(V(0, 1.03, 100)), p = g.player; g.spawning = false; run(g, 20); run(g, running, () => ({ y: 1, look })); p.tank = tank; const from = p.pos.clone(), was = p.speedXZ; let top = 0, low = 99;
  const log = run(g, 40, (i) => ({ look, y: running ? 1 : 0, taps: i === 0 || i === 6 ? [k] : i === 3 ? [k.toUpperCase()] : [] })); const tick = log.find((e) => e.type === 'burst')?.i; run(g, 0); return { g, p, log, tick, was, from, to: p.pos.clone().sub(from) };
}
test('On the ground a double tap dashes any way, standing or running, and ends in a slide', () => {
  for (const [k, way] of [['w', V(0, 0, -1)], ['s', V(0, 0, 1)], ['a', V(-1, 0, 0)], ['d', V(1, 0, 0)]]) for (const running of [0, 50]) { const r = dash(k, { running }); assert.ok(has(r.log, 'burst'), k); assert.ok(r.to.dot(way) > 7, `${k} ${running}: ${r.to.toArray()}`); assert.ok(has(r.log, 'slide'), `${k} ${running}`); assert.ok(r.p.pos.y < 1.2, 'stays low'); assert.ok(r.p.tank < BURST.tank); }
});
test('Looking down it still goes along the ground, and looking up it takes off toward the crosshair', () => {
  assert.ok(dash('w', { look: V(0, -0.4, -1).normalize() }).to.z < -7); const up = dash('w', { look: V(0, 0.7, -0.7).normalize() }); assert.ok(up.to.y > 6, `${up.to.y}`); assert.ok(!has(up.log, 'slide'));
});
test('With no rune it says so, and up is still a jump', () => {
  assert.ok(has(dash('w', { tank: 0 }).log, 'noburst')); const g = fresh(V(0, 1.03, 100)), log = run(g, 20, (i) => ({ vertical: i === 2 ? -1 : 0, jumpPressed: i === 8 })); assert.ok(has(log, 'jump') && !has(log, 'burst') && !has(log, 'noburst'));
});
// Mike: "I'm sliding and then I do a forward dash a little bit up, but I just kind of keep sliding". It used to take 12 degrees.
test('Out of a slide, a dash aimed even a little up lifts her off, and one aimed level or down slides on', () => {
  for (const v of [25, 40, 60]) for (const [deg, up] of [[-4, false], [0, false], [4, true], [8, true], [15, true]]) {
    const g = fresh(V(0, 1.03, 110)), p = g.player, a = deg * Math.PI / 180, look = V(0, Math.sin(a), -Math.cos(a)); g.spawning = false; p.vel.set(0, -2, -v); run(g, 20, () => ({ y: 1, look })); assert.ok(p.sliding); let high = 0;
    run(g, 40, (i) => { high = Math.max(high, p.pos.y); return { y: 1, look, taps: i === 0 || i === 6 ? ['w'] : i === 3 ? ['W'] : [] }; }); assert.equal(high > 1.35, up, `${v} m/s, ${deg} degrees: up to ${high}`);
  }
});

// Mike: "when you W dash on the ground, you end up sliding very slowly, which is unsatisfying".
test('A dash along the ground leaves her well above running speed, no slower than one in the air, and is back to a run before it crawls', () => {
  for (const running of [0, 50]) for (const k of 'ws') { // to the sides there are houses in the way
    const r = dash(k, { running }), p = r.p; assert.ok(p.sliding && p.speedXZ > 22, `${k} ${running}: ${p.speedXZ}`); let low = 99; run(r.g, 300, () => { if (p.sliding) low = Math.min(low, p.speedXZ); return { look: N, y: 1 }; }); assert.ok(!p.sliding && low > 15, `${k} ${running}: slid down to ${low}`);
  }
  const fast = (air) => { const g = fresh(V(0, air ? 60 : 1.6, 150)), p = g.player; g.spawning = false; p.vel.set(0, air ? 0 : -2, -30); run(g, 15, () => ({ y: 1, look: N })); run(g, 18, (i) => ({ y: 1, look: N, taps: i === 0 || i === 6 ? ['w'] : i === 3 ? ['W'] : [] })); return p.speedXZ; }; assert.ok(fast(false) <= fast(true) + 0.5, 'nothing for free when she’s already fast');
});
test('A dash along the ground into a wall is over when she hits it: no sliding on the spot', () => {
  for (const [k, look] of [['w', V(-1, 0, 0)], ['a', N], ['d', N]]) { const g = fresh(V(-5, 1.03, 112)), p = g.player; g.spawning = false; run(g, 20); let still = 0, most = 0, was = p.pos.clone(); run(g, 200, (i) => { still = p.sliding && p.pos.distanceTo(was) < 0.05 ? still + 1 : 0; most = Math.max(most, still); was = p.pos.clone(); return { look, x: k === 'a' ? -1 : k === 'd' ? 1 : 0, y: k === 'w' ? 1 : 0, taps: i === 0 || i === 6 ? [k] : i === 3 ? [k.toUpperCase()] : [] }; }); assert.ok(most < 8, `${k}: ${most} steps`); }
});
