import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerArt } from '../src/art/player.js';
import { THREE, dir } from '../src/math.js';
import { joint, INWARD, WALL_THICK } from '../src/layout.js';
import { SOLID } from '../src/world.js';
import { V, city, fresh, input, FORWARD } from './help.js';

// Mike: "When you're charging up an attack while running, your leg should still work." So the wind-up, the full charge and the cut only take her arms and chest.
const n = INWARD[1], a = joint(1, WALL_THICK / 2), along = dir(joint(2, WALL_THICK / 2).sub(a)), byWall = (y) => a.clone().addScaledVector(along, 10).addScaledVector(n, 1.2).setY(y);
const roof = (() => { for (let x = -60; x < 60; x += 1) for (let z = -100; z < 150; z += 3) { const at = (d) => city.world.raycast(V(x, 60, z - d), V(0, -1, 0), 60, SOLID), hits = [0, 6, 13].map(at); if (hits.every((h) => h && 60 - h.dist > 5 && Math.abs(h.dist - hits[0].dist) < 0.3 && h.normal.y > 0.6)) return V(x, 61.1 - hits[0].dist, z); } return null; })();
const PLACES = {
  'on snow': { pos: V(0, 1.03, 60), look: FORWARD, warm: 30, on: (p) => p.grounded },
  'on snow, turning': { pos: V(0, 1.03, 20), look: (i) => V(Math.sin(i / 25), 0, -Math.cos(i / 25)), warm: 30, on: (p) => p.grounded },
  'on snow, sideways': { pos: V(0, 1.03, 60), look: FORWARD, keys: { x: 1 }, warm: 30, on: (p) => p.grounded },
  'on a roof': { pos: roof, look: FORWARD, warm: 25, on: (p) => p.grounded && p.pos.y > 5 },
  'along a wall': { pos: byWall(14), look: along.clone().addScaledVector(n, -0.2).normalize(), vel: 26, warm: 10, on: (p) => p.wallRun?.kind === 'side' },
  'up a wall': { pos: byWall(2), look: n.clone().negate(), vel: 14, rise: 20, warm: 8, on: (p) => p.wallRun?.kind === 'up' },
};
for (const [name, c] of Object.entries(PLACES)) test(`her legs keep running ${name} while she winds up, holds a full charge and cuts`, () => {
  assert.ok(c.pos, 'found a place'); const steps = (slashFor) => { const g = fresh(c.pos.clone()), p = g.player, art = new PlayerArt(new THREE.Scene()), look = (i) => (typeof c.look === 'function' ? c.look(i) : c.look); if (c.vel) p.vel.copy(c.look).multiplyScalar(c.vel).setY(c.rise ?? 4); const seen = [];
    for (let i = 0; i < c.warm + 46; i++) { g.tick(input(p, { y: c.keys ? 0 : 1, ...c.keys, look: look(i), slash: i >= c.warm && i < c.warm + slashFor })); g.events.length = 0; art.update(p, 1, 0.02); if (i >= c.warm + 4 && c.on(p)) seen.push(['L', 'R'].map((s) => art.joints['ankle' + s].clone())); }
    assert.ok(seen.length > 25, `${name}: only ${seen.length} steps on it`); const reach = (k) => { const v = seen.map((x) => x[k]); return Math.max(...['y', 'z'].map((q) => Math.max(...v.map((x) => x[q])) - Math.min(...v.map((x) => x[q])))); }, still = (k) => { let most = 0, run = 0; seen.forEach((x, i) => { run = i && x[k].distanceTo(seen[i - 1][k]) < 0.012 ? run + 1 : 0; most = Math.max(most, run); }); return most; }; return [0, 1].map((k) => [reach(k), still(k)]); };
  const plain = steps(0); for (const [how, t] of [['a light one', 8], ['a full charge', 32], ['still holding', 60]]) steps(t).forEach(([far, stop], k) => { assert.ok(far > plain[k][0] * 0.8, `${how}: a leg swings ${far.toFixed(2)}, running ${plain[k][0].toFixed(2)}`); assert.ok(stop <= plain[k][1] + 2, `${how}: a leg stands still for ${stop} steps, running ${plain[k][1]}`); });
});
