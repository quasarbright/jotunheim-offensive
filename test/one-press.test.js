// One fresh press of a direction is a dash in every kind of Focus, wherever she is. Mike: "Sometimes you end up in a focused state, awaiting a dash while you're on the ground. When that happens, the W key should still do the dash", "You should be able to do the regular W jump without space from the wall focus".
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, has } from './help.js';
import { World, prism } from '../src/world.js';
import { BURST } from '../src/config.js';

const N = V(0, 0, -1), GROUND = { x: 0, z: 0, w: 900, d: 900, y0: -1, y1: 0 }, WALL = { x: 0, z: -5, w: 800, d: 10, y1: 90 };
const place = (shapes, at, vel, still = false) => { const g = fresh(at), p = g.player; p.world = new World(shapes.map(prism)); p.world.giants = []; g.spawning = false; p.reset(at); p.grounded = still; p.vel.copy(vel); p.lastVel.copy(vel); return g; };
const hook = (p, target) => Object.assign(p.hooks[0], { state: 'attached', target, normal: V(0, 0, 1), giant: null, drift: V(), max: target.distanceTo(p.pos), current: target.distanceTo(p.pos) });
const settle = (g, how, until, most = 200) => { for (let i = 0; i < most; i++) { run(g, 1, () => how); if (i > 3 && until(g.player)) return true; } return false; };
// Where she can be: how to get there, what she's holding meanwhile, and how to tell she's there.
const PLACES = {
  air: { go: () => place([GROUND], V(0, 200, 0), V(0, 0, -20)), hold: {}, there: () => true },
  ground: { go: () => place([GROUND], V(0, 1.03, 0), V(), true), hold: {}, there: (p) => p.grounded },
  running: { go: () => place([GROUND], V(0, 1.03, 0), V(), true), hold: { y: 1 }, there: (p) => p.grounded && p.speedXZ > 6 },
  roof: { go: () => place([GROUND, { kind: 'hall', x: 0, z: 0, w: 60, d: 60, y1: 12, roof: 0.1 }], V(5, 20, 5), V()), hold: {}, there: (p) => p.grounded && p.pos.y > 10 && !p.landing },
  slide: { go: () => place([GROUND], V(0, 3, 0), V(0, -6, -28)), hold: { y: 1 }, there: (p) => p.sliding || !!p.drag },
  'wall run': { go: () => place([GROUND, WALL], V(-200, 40, 0.7), V(26, 1, 0)), hold: { y: 1, look: V(1, 0, -0.05).normalize() }, there: (p) => !!p.wallRun },
  'wall slide': { go: () => place([GROUND, WALL], V(0, 60, 0.9), V(0, -12, -4)), hold: { y: 1 }, there: (p) => !!p.wallSlide },
  hooked: { go: () => { const g = place([GROUND, { x: 0, z: 0, w: 4, d: 4, y0: 200, y1: 204 }], V(0, 150, 20), V(0, 0, -10)); hook(g.player, V(0, 200, 0)); return g; }, hold: { hooks: [true] }, there: (p) => p.hooked },
  hanging: { go: () => { const g = place([{ x: 0, z: 0, w: 1, d: 1, y0: 60, y1: 61 }], V(0, 52, 0), V()); hook(g.player, V(0, 60, 0)); return g; }, hold: { hooks: [true], reel: true }, there: (p) => !!p.hang },
};
// Ways into Focus that go with her anywhere: a kill, a tap of the key and holding it.
const WAYS = { kill: (g) => { g.player.startFocus('followup', 30); return {}; }, tapped: (g, hold) => { g.gauge.left = 2; run(g, 1, () => ({ ...hold, focus: true })); return {}; }, held: (g, hold) => { g.gauge.left = 2; run(g, 1, () => ({ ...hold, focus: true })); return { focus: true }; } };
for (const [where, P] of Object.entries(PLACES)) test(`One press dashes in every Focus: ${where}`, () => {
  for (const [how, enter] of Object.entries(WAYS)) for (const k of ['w', 'a', 's', 'd']) {
    const g = P.go(), p = g.player, say = `${where}, ${how}, ${k}`; assert.ok(settle(g, P.hold, P.there), `${say}: never got there`); p.tank = BURST.tank; const also = enter(g, P.hold); run(g, 2, () => ({ ...P.hold, ...also }));
    assert.ok(p.focus && p.focus.left > 0, `${say}: no Focus`); assert.equal(p.tank, BURST.tank, `${say}: a held key does nothing`); const log = run(g, 3, (i) => ({ ...P.hold, ...also, taps: i ? [] : [k] })); assert.ok(log.some((e) => e.type === 'burst' && e.key === k), `${say}: ${log.map((e) => e.type)}`);
  }
});
test('With no Focus one press is still only a step, and with no rune it just runs', () => {
  const g = PLACES.ground.go(), p = g.player; assert.ok(!has(run(g, 10, (i) => ({ y: 1, taps: i ? [] : ['w'] })), 'burst')); p.startFocus('followup', 30); p.tank = 0; const log = run(g, 10, (i) => ({ y: 1, taps: i ? [] : ['w'] })); assert.ok(!has(log, 'burst') && !has(log, 'noburst') && p.speedXZ > 3);
});
test('Held against a wall or the ground in Focus, one press is the Focus Jump that way, and Space alone is still the straight one', () => {
  const slam = (o) => { const g = place([GROUND, WALL], V(0, 30, 8), V(0, 3, -30)), p = g.player, look = V(0, 0.2, 1).normalize(); assert.ok(settle(g, { y: 1 }, (q) => q.slammed && q.slammed.t > 0.1)); const held = run(g, 3, () => ({ y: 1, look })); assert.ok(p.slammed && !has(held, 'walljump'), 'a key held since before does nothing'); const log = run(g, 3, (i) => (i ? { look } : { look, ...o })); assert.ok(has(log, 'walljump'), JSON.stringify(o)); assert.ok(p.flip?.slam); return p; };
  const land = (o) => { const g = place([GROUND], V(0, 14, 0), V(0, -24, 0)), p = g.player, look = V(0, 0.5, -1).normalize(); assert.ok(settle(g, {}, (q) => q.landing && q.focusing('jump'))); assert.ok(!has(run(g, 3, () => ({ y: 1, look })), 'walljump')); const log = run(g, 3, (i) => (i ? { look } : { look, ...o })); assert.ok(has(log, 'walljump'), JSON.stringify(o)); assert.ok(p.flip?.ground); return p; };
  for (const go of [slam, land]) for (const [k, x, y] of [['w', 0, 1], ['s', 0, -1], ['a', -1, 0], ['d', 1, 0]]) { const one = go({ x, y, taps: [k] }), quick = go({ taps: [k] }), space = go({ x, y, jumpPressed: true }); assert.ok(one.vel.distanceTo(space.vel) < 0.01, `${k}: ${one.vel.toArray()} ${space.vel.toArray()}`); assert.ok(quick.vel.distanceTo(space.vel) < 0.01, k); assert.equal(one.tank, BURST.tank); }
  assert.ok(slam({ jumpPressed: true }).vel.distanceTo(slam({ y: 1, taps: ['w'] }).vel) > 3);
});

// From a clip of Mike's: slammed into the outer wall, the crosshair on a kneeling giant's neck, W and Space one step apart. The Space burst her up out of the jump, 10 m over the neck.
test('W and Space pressed together out of a slam is one Focus Jump, and it goes by the neck she aims at', () => {
  for (const knee of [true, false]) for (const space of [null, 0, 1, 2, 5, 10]) {
    const g = fresh(V(0, 4, 12)), p = g.player, t = g.addGiant(V(0, 0, 26), Math.PI); t.roam = () => {}; t.tryBite = t.tryAttack = () => false; if (knee) t.hurtKnee('L'); run(g, 60, () => ({}));
    p.world = new World([GROUND, { ...WALL, y1: 40 }].map(prism)); p.world.giants = g.giants; p.reset(V(0, 3, 10)); p.vel.set(0, 3, -40); p.lastVel.copy(p.vel); assert.ok(settle(g, { y: 1 }, (q) => !!q.slammed)); run(g, 5, () => ({ y: 1 }));
    let near = 99; const log = run(g, 60, (k) => { const n = t.point('neckSpot', p.pos), eye = p.pos.clone().add(V(0, 1.2, -1.5)); near = Math.min(near, p.pos.distanceTo(n)); return { y: 1, eye, look: n.clone().sub(eye).normalize(), taps: k ? [] : ['w'], jumpPressed: k === space }; });
    assert.ok(has(log, 'walljump') && !has(log, 'burst') && near < 2, `${knee ? 'kneeling' : 'standing'}, Space ${space}: ${near.toFixed(1)} m`);
  }
});
