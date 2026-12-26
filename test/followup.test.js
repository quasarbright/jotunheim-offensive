import test from 'node:test';
import assert from 'node:assert/strict';
import { THREE, V } from '../src/math.js';
import { Wounds } from '../src/art/effects.js';

test('The Follow-Up dash breaks only the pieces she touches', () => {
  const none = { add() {} }, w = new Wounds(new THREE.Scene(), none, none), piece = (x) => w.slabs.add({ geometry: new THREE.BufferGeometry(), material: new THREE.MeshBasicMaterial(), matrix: new THREE.Matrix4(), center: V(x, 10, -5), r: 1 }, V(), 0);
  piece(0); piece(1.2); piece(6); const broke = w.plow(V(0, 10, 0), V(0, 10, -10), V(0, 0, -40), 1);
  assert.equal(broke.length, 2); assert.deepEqual(w.slabs.list.map((o) => o.g.position.x), [6]); assert.ok(w.shards.list.some((o) => o.life > 0 && o.v.z < -20), 'bits fly on ahead of her');
  assert.equal(w.plow(V(0, 10, 0), V(0, 10, -10), V(0, 0, -40), 1).length, 0);
});

test('Any dash goes right through a dead giant, and big pieces near her path are blown along it', () => {
  const none = { add() {} }, w = new Wounds(new THREE.Scene(), none, none); w.slabs.add({ geometry: new THREE.BufferGeometry(), material: new THREE.MeshBasicMaterial(), matrix: new THREE.Matrix4(), center: V(5, 1, -5), r: 1 }, V(), 0); w.slabs.list[0].down = true;
  assert.equal(w.plow(V(0, 3, 0), V(0, 3, -10), V(0, 0, -40), 1).length, 0); const o = w.slabs.list[0]; assert.ok(!o.down && o.v.z < -20 && o.v.x > 3 && o.v.y > 4, `${o.v.toArray()}`);
});
