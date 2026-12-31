// Mike, 2026-12-27: "when you're wall running and you do a wall jump up to 45 degrees away from the wall or something, it just jumps in the direction that you're facing. If you're only holding W."
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, has } from './help.js';
import { World, prism } from '../src/world.js';

const GROUND = { x: 0, z: 0, w: 900, d: 900, y0: -1, y1: 0 }, WALL = { x: 0, z: -5, w: 800, d: 10, y1: 90 }, OUT = V(0, 0, 1), DEG = Math.PI / 180;
// Runs along the wall, jumps while looking `turn` degrees away from it, and says how far off the wall she goes (degrees), how fast, and how near it she is later.
const jump = (v, turn, x = 0, way = 1, y = 1) => {
  const at = V(-60 * way, 40, 0.7), g = fresh(at), p = g.player; p.world = new World([GROUND, WALL].map(prism)); p.world.giants = []; g.spawning = false; p.reset(at); p.vel.set(v * way, 2, -1); p.lastVel.copy(p.vel);
  run(g, 20, () => ({ y: 1, look: V(way, 0, 0) })); assert.ok(p.wallRun, 'on the wall'); const was = p.speedXZ, a = turn * DEG, look = V(way * Math.cos(a), 0, Math.sin(a)), log = run(g, 1, () => ({ x: x * way, y, look, jumpPressed: true })); assert.ok(has(log, 'walljump'));
  const off = Math.atan2(p.vel.dot(OUT), p.vel.x * way) / DEG, now = p.speedXZ, up = p.vel.y, z = p.pos.z, again = run(g, 40, () => ({ y: 1, look })); return { off, now, was, up, far: p.pos.z - z, again: has(again, 'wallrun') };
};
test('With W held a wall jump goes where she faces, up to 45 degrees off the wall, on both sides and at any speed', () => {
  for (const way of [1, -1]) for (const v of [20, 40, 70]) for (const turn of [35, 40, 45]) { const j = jump(v, turn, 0, way); assert.ok(Math.abs(j.off - turn) < 4, `${v} m/s, facing ${turn}: went ${j.off}`); assert.ok(j.now > j.was - 1, `kept ${j.now} of ${j.was}`); }
});
test('The key away from the wall takes it a little further out', () => { for (const way of [1, -1]) for (const turn of [0, 20, 40]) { const more = jump(40, turn, 1, way).off - jump(40, turn, 0, way).off; assert.ok(more > 2 && more < 14, `facing ${turn}: ${more} more`); } });
test('Facing along the wall she still clears it, and doesn’t catch it again', () => { for (const v of [20, 40, 70]) for (const turn of [0, 5]) { const j = jump(v, turn); assert.ok(j.far > 0.6 && !j.again, `${v} m/s, facing ${turn}: ${j.far} m off it`); } });
test('Turning the camera never makes it jump from one way to another', () => { for (const x of [0, 1]) { let was = null; for (let turn = -80; turn <= 175; turn += 5) { const { off } = jump(40, turn, x); if (was !== null) assert.ok(Math.abs(off - was) < 9, `at ${turn}: from ${was} to ${off}`); was = off; } } });
test('It is as fast as without W', () => { const a = jump(40, 30), b = jump(40, 30, 0, 1, 0); assert.ok(Math.abs(a.now - b.now) < 1, `${a.now} ${b.now}`); });
// Mike, 2026-12-31: "When I jump off the wall, sometimes it sends me above where I'm looking instead of where I'm looking." All but the Super Jump left 12 to 35 degrees up, whatever she aimed at.
const from = (at, vel, rope = null) => { const g = fresh(at), p = g.player; p.world = new World([GROUND, { ...WALL, y1: 120 }].map(prism)); p.world.giants = []; g.spawning = false; p.reset(at); p.grounded = false; p.vel.copy(vel); p.lastVel.copy(vel); if (rope) Object.assign(p.hooks[0], { state: 'attached', target: rope, normal: V(0, 0, 1), giant: null, drift: V(), max: rope.distanceTo(at), current: rope.distanceTo(at) }); return g; };
const KINDS = {
  'side run': [() => from(V(-200, 40, 0.7), V(30, 1, 0)), { y: 1, look: V(1, 0, -0.05).normalize() }, (p) => p.wallRun && p.wallRun.t > 0.2],
  'side run, rising': [() => from(V(-200, 40, 0.7), V(30, 12, 0)), { y: 1, look: V(1, 0.35, -0.05).normalize() }, (p) => p.wallRun && p.wallRun.t > 0.2],
  climb: [() => from(V(0, 30, 3), V(0, 12, -15)), { y: 1, look: V(0, 0.3, -1).normalize() }, (p) => p.wallRun && p.wallRun.kind === 'up' && p.wallRun.t > 0.2],
  slide: [() => from(V(0, 60, 0.9), V(0, -12, -4)), { look: V(0, 0, -1) }, (p) => p.wallSlide],
  slam: [() => from(V(0, 40, 14), V(0, 3, -40)), { y: 1, look: V(0, 0, -1) }, (p) => p.slammed && p.slammed.t > 0.2],
  'hooked run': [() => from(V(0, 40, 0.9), V(25, 2, 0), V(60, 60, 0)), { y: 1, hooks: [true], reel: true, look: V(1, 0.2, 0).normalize() }, (p) => p.wallRun || p.skim],
};
// Mike: "Wall jump go where you look should only apply within that 45° cone". `turn`: how far she looks off the wall, 0 along it and 90 straight away from it. Gives how steeply she leaves.
const leave = (kind, turn, tilt) => {
  const [make, held, there] = KINDS[kind], g = make(), p = g.player; let i = 0; while (i++ < 150 && !there(p)) run(g, 1, () => held); assert.ok(there(p), 'never got there');
  const a = turn * DEG, b = tilt * DEG, look = V(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)), eye = p.pos.clone().addScaledVector(look, -4).add(V(0, 1, 0)), log = run(g, 1, () => ({ ...held, y: 1, look, eye, jumpPressed: true })), went = Math.asin(p.vel.y / p.speed) / DEG, to = p.vel.clone().normalize(); assert.ok(has(log, 'walljump'));
  assert.ok(!has(run(g, 14, () => ({ ...held, y: 1, look })), 'burst'), 'one press is one jump'); return { went, to };
};
for (const kind of Object.keys(KINDS)) test(`With W held a jump leaves as high or low as the crosshair within 45 degrees off the wall, and plainly further out: ${kind}`, () => {
  const all = kind === 'slam'; // the Super Jump always goes where she looks
  for (const tilt of [-30, -10, 0, 15, 30]) for (const turn of [10, 30, 44, ...(all ? [62, 90] : [])]) { const { went } = leave(kind, turn, tilt); assert.ok(Math.abs(went - tilt) < 4, `${turn} off the wall, looking ${tilt} up: went ${went.toFixed(1)}`); }
  if (all) return; for (const turn of [62, 75, 90]) { const plain = leave(kind, turn, 0).went; assert.ok(plain > 5); for (const tilt of [-30, 30]) assert.ok(Math.abs(leave(kind, turn, tilt).went - plain) < 0.5, `${turn} off the wall: ${tilt} up changes it`); }
  let was = null; for (let turn = 36; turn <= 70; turn += 1) { const { to } = leave(kind, turn, -20); if (was) assert.ok(to.angleTo(was) / DEG < 9, `${turn}: turns ${(to.angleTo(was) / DEG).toFixed(1)} at once`); was = to; }
});
