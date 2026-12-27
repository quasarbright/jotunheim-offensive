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
test('It is as high and as fast as without W', () => { const a = jump(40, 30), b = jump(40, 30, 0, 1, 0); assert.ok(Math.abs(a.now - b.now) < 1 && Math.abs(a.up - b.up) < 1, `${a.now} ${b.now} ${a.up} ${b.up}`); });
