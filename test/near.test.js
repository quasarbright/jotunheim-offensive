// A ray or a ball that only asks the solids near it must find just what it would by asking all of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCity } from '../src/city.js';
import { World, rayConvex, OBSTACLE } from '../src/world.js';
import { V } from '../src/math.js';
import { rng } from '../src/math.js';

const all = buildCity().world.convexes, world = new World(all), r = rng(4), few = (a, b) => a + (b - a) * r();
test('a ray finds the same wall as when it asks every one', () => {
  let hits = 0; for (let i = 0; i < 6000; i++) {
    const o = V(few(-330, 330), few(0, 60), few(-330, 330)), kind = i % 6, d = (kind === 0 ? V(1, 0, 0) : kind === 1 ? V(0, 0, -1) : kind === 2 ? V(0, -1, 0) : V(few(-1, 1), few(-0.5, 0.5), few(-1, 1))).normalize(), max = [0.5, 3, 40, 400][i % 4];
    let best = null; for (const c of all) { const h = rayConvex(o, d, best ? best.dist : max, c); if (h && (!best || h.dist < best.dist)) best = { ...h, c }; }
    const got = world.raycast(o, d, max, OBSTACLE); if (best) hits++; assert.equal(got?.dist, best?.dist); assert.equal(got?.convex, best?.c);
  } assert.ok(hits > 500, `${hits} hits`);
});
test('a ball touches the same solids, in the same order', () => {
  let hits = 0; for (let i = 0; i < 20000; i++) {
    const p = V(few(-300, 300), few(0.5, 25), few(-300, 300)), size = i % 9 ? 0.6 : 3, got = [], want = []; world.collideSphere(p, size, (n, depth, c) => c && got.push(c));
    for (const c of all) { if (p.x < c.min.x - size || p.x > c.max.x + size || p.z < c.min.z - size || p.z > c.max.z + size || p.y < c.min.y - size || p.y > c.max.y + size) continue; if (c.planes.every((q) => q.n.dot(p) - q.d < size)) want.push(c); }
    hits += want.length; assert.deepEqual(got.map((c) => all.indexOf(c)), want.map((c) => all.indexOf(c)));
  } assert.ok(hits > 300, `${hits} hits`);
});
