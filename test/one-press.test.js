// A dash takes two presses everywhere, and the Super Jump takes the jump key, off a wall too. Mike, 2026-12-31: "when you're off the wall, it should require the jump input."
// Nothing goes off on one press. Mike, 2026-12-31: "Is that AD bug fixed, where it gives you a boost with a single tap?" It was the Super Jump: 65 m/s in one step.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, has } from './help.js';
import { World, prism } from '../src/world.js';
import { BURST } from '../src/config.js';
import { Input } from '../src/input.js';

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
for (const [where, P] of Object.entries(PLACES)) test(`One press never dashes, and two do: ${where}`, () => {
  for (const k of ['w', 'a', 's', 'd']) {
    const g = P.go(), p = g.player, say = `${where}, ${k}`; assert.ok(settle(g, P.hold, P.there), `${say}: never got there`); p.tank = BURST.tank; const log = run(g, 8, (i) => ({ ...P.hold, taps: i ? [] : [k] })); assert.ok(!has(log, 'burst'), `${say}: one press`); assert.equal(p.tank, BURST.tank);
    run(g, 20, () => P.hold); if (!P.there(p)) continue; assert.ok(run(g, 6, (i) => ({ ...P.hold, taps: i === 0 || i === 4 ? [k] : i === 2 ? [k.toUpperCase()] : [] })).some((e) => e.type === 'burst' && e.key === k), `${say}: two presses`);
  }
});
const slammed = () => { const g = place([GROUND, WALL], V(0, 30, 8), V(0, 3, -30)); assert.ok(settle(g, { y: 1 }, (q) => q.slammed && q.slammed.t > 0.1)); return g; }, landed = () => { const g = place([GROUND], V(0, 14, 0), V(0, -24, 0)); assert.ok(settle(g, {}, (q) => q.landing && q.canSuper)); return g; };
const go = (at, o) => { const g = at(), p = g.player, look = at === slammed ? V(0, 0.2, 1).normalize() : V(0, 0.5, -1).normalize(); assert.ok(!has(run(g, 3, () => ({ y: 1, look })), 'walljump'), 'a key held since before does nothing'); let most = 0, was = p.vel.clone(); const log = run(g, 12, (i) => { most = Math.max(most, p.vel.distanceTo(was)); was = p.vel.clone(); return i ? { look } : { look, ...o }; }); return { p, log, most }; };
test('One tap of W, A, S or D never throws her off a wall or the ground after a slam or a hard landing', () => {
  for (const at of [slammed, landed]) for (const [k, x, y] of [['a', -1, 0], ['d', 1, 0], ['s', 0, -1], ['w', 0, 1]]) { const { log, most, p } = go(at, { x, y, taps: [k] }), say = `${at === landed ? 'ground' : 'wall'}, ${k}`; assert.ok(!has(log, 'walljump') && !has(log, 'burst'), say); assert.ok(most < 6, `${say}: ${most.toFixed(1)} m/s in one step`); assert.equal(p.tank, BURST.tank); }
});
test('Off a wall Space with W held is the Super Jump at the crosshair, and off the ground Space with a direction goes that way', () => {
  const vel = (at, o) => { const g = at(), p = g.player, look = V(0, 0.2, 1).normalize(); const log = run(g, 3, (i) => (i ? { look } : { look, ...o })); assert.ok(has(log, 'walljump') && p.flip?.slam, JSON.stringify(o)); return p.vel.clone(); };
  const w = vel(slammed, { y: 1, jumpPressed: true }); assert.ok(vel(slammed, { jumpPressed: true }).distanceTo(w) > 3);
  const l = vel(landed, { x: -1, jumpPressed: true }), r = vel(landed, { x: 1, jumpPressed: true }); assert.ok(l.x * r.x < 0 && Math.abs(l.x - r.x) > 10, `${l.toArray()} ${r.toArray()}`);
});
// The game's clock stands still while a hit holds the picture, so two slow taps round one looked quick to it.
test('Two taps are only a dash if they were quick on your own clock, and a key that bounces is one press', () => {
  globalThis.document ??= { pointerLockElement: null, addEventListener() {} }; const was = globalThis.addEventListener; globalThis.addEventListener = () => {}; const input = new Input({}); globalThis.addEventListener = was;
  const dashes = (list) => { input.clear(); const g = place([GROUND], V(0, 200, 0), V(0, 0, -20)), p = g.player, log = []; for (const [t, on] of list) { input.press('left', on, t); const i = input.read(p.forward, p.pos.clone(), t); g.tick(i); log.push(...g.events.splice(0)); } return has(log, 'burst'); };
  assert.ok(dashes([[1, 'down'], [1.08, 'up'], [1.2, 'down']])); assert.ok(!dashes([[1, 'down'], [1.08, 'up'], [1.4, 'down']]), 'slow, with the game held between them'); assert.ok(!dashes([[1, 'down'], [1.08, 'up'], [1.085, 'down']]), 'a bounce'); assert.ok(dashes([[1, 'down'], [1.08, 'up'], [1.4, 'down'], [1.48, 'up'], [1.55, 'down']]), 'the second counts as a first');
});

// From a clip of Mike's: slammed into the outer wall, the crosshair on a kneeling giant's neck, W and Space a step or so apart. It has to go by the neck.
test('W and Space pressed together out of a slam is one Super Jump, and it goes by the neck she aims at', () => {
  for (const knee of [true, false]) for (const space of [0, 1, 2, 5, 10]) {
    const g = fresh(V(0, 4, 12)), p = g.player, t = g.addGiant(V(0, 0, 26), Math.PI); t.roam = () => {}; t.tryBite = t.tryAttack = () => false; if (knee) t.hurtKnee('L'); run(g, 60, () => ({}));
    p.world = new World([GROUND, { ...WALL, y1: 40 }].map(prism)); p.world.giants = g.giants; p.reset(V(0, 3, 10)); p.vel.set(0, 3, -40); p.lastVel.copy(p.vel); assert.ok(settle(g, { y: 1 }, (q) => !!q.slammed)); run(g, 5, () => ({ y: 1 }));
    let near = 99; const log = run(g, 60, (k) => { const n = t.point('neckSpot', p.pos), eye = p.pos.clone().add(V(0, 1.2, -1.5)); near = Math.min(near, p.pos.distanceTo(n)); return { y: 1, eye, look: n.clone().sub(eye).normalize(), taps: k ? [] : ['w'], jumpPressed: k === space }; });
    assert.ok(has(log, 'walljump') && !has(log, 'burst') && near < 2, `${knee ? 'kneeling' : 'standing'}, Space ${space}: ${near.toFixed(1)} m`);
  }
});
// Mike: "there's a period where you can't do the super jump and you still can't move. You should be able to just super jump in that still."
test('From just before a hard landing or a wall slam till she can move again, Space is the Super Jump on every single step', () => {
  const HARD = { ground: [[GROUND], V(0, 12, 0), V(0, -24, 0), {}], 'ground, a long fall': [[GROUND], V(0, 20, 0), V(0, -45, 0), {}], 'ground, steering in the end': [[GROUND], V(0, 20, 0), V(0, -45, 0), {}, { y: 1 }], wall: [[GROUND, WALL], V(0, 40, 14), V(0, 3, -30), { y: 1 }], 'wall, fast': [[GROUND, WALL], V(0, 40, 20), V(0, 3, -60), { y: 1 }] };
  for (const [where, [shapes, at, vel, before, after = before]] of Object.entries(HARD)) {
    const go = (press) => { const g = place(shapes, at, vel), p = g.player, stuck = []; p.tank = BURST.tank; const log = run(g, 170, (i) => { const held = p.landing || p.slammed; if (held) stuck.push(i); return { ...(held ? after : before), jumpPressed: i === press }; }); return { stuck, how: log.find((e) => ['walljump', 'jump', 'burst'].includes(e.type)) }; };
    const { stuck } = go(-1), first = stuck[0], last = stuck.at(-1); assert.ok(stuck.length > 25, `${where}: ${stuck.length}`); for (let i = first - 4; i <= last; i++) { const { how } = go(i); assert.equal(how?.how, 'slam', `${where}: step ${i - first} of ${last - first}: ${how?.type}`); }
  }
});
