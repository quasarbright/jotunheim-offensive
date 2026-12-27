import test from 'node:test';
import assert from 'node:assert';
import { THREE, V, UP } from '../src/math.js';
import { follow, WIDE } from '../src/art/sunlit.js';

test('as she flies, the shadow area moves by whole dots of its picture, so no edge shivers', () => {
  const sun = new THREE.DirectionalLight(), dot = WIDE / 2048; sun.shadow.mapSize.set(2048, 2048);
  for (const way of [V(-0.36, 0.5, 0.8).normalize(), V(-0.84, 0.25, 0.44).normalize()]) {
    const side = V().crossVectors(UP, way).normalize(), up = V().crossVectors(way, side), at = [];
    for (let i = 0; i < 200; i++) { const x = i * 0.71, z = -i * 0.33; follow(sun, way, x, z); const t = sun.target.position; at.push([t.dot(side) / dot, t.dot(up) / dot]);
      assert.ok(Math.hypot(t.x - x, t.y, t.z - z) < dot, 'it stays with her'); assert.ok(sun.position.clone().sub(t).normalize().distanceTo(way) < 1e-9, 'the light keeps its slant'); }
    for (const p of at) for (const n of p) assert.ok(Math.abs(n - Math.round(n)) < 1e-6, `moved by a part of a dot: ${n}`);
  }
});
