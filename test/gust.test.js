// The wavy lines of the wind past the big wall.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { THREE, V } from '../src/math.js';
import { Gust, GUST } from '../src/art/gust.js';

test('Wind lines fly the way the wind blows, stay few, keep off her, and are gone soon after it stops', () => {
  let n = 7; const random = () => (n = (n * 16807) % 2147483647) / 2147483647, g = new Gust(new THREE.Scene()), way = V(0, 0, -1), her = V(0, 60, 210), eye = V(0, 62, 202);
  for (let i = 0; i < 100; i++) { const was = new Map(g.lines.map((l) => [l, l.at.clone()])); g.update(0.02, way, her, eye, random); assert.ok(g.lines.length <= GUST.lines); for (const l of g.lines) { if (was.has(l)) assert.ok(l.at.z < was.get(l).z - 0.4); assert.ok(Math.hypot(l.at.x - her.x, l.at.y - her.y) > 2); } }
  assert.ok(g.mesh.visible && g.lines.length > 8); assert.ok(g.at.array.every(Number.isFinite) && Math.max(...g.seen.array) > 0.3 && Math.max(...g.seen.array) <= GUST.light);
  for (let i = 0; i < 70; i++) g.update(0.02, null, her, eye, random); assert.equal(g.mesh.visible, false);
});
