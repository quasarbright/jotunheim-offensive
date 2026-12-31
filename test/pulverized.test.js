import test from 'node:test';
import assert from 'node:assert/strict';
import { V } from './help.js';
import { THREE } from '../src/math.js';
import { Wounds } from '../src/art/effects.js';
import { RANK } from '../src/config.js';

const lump = (at, r = 1.5) => ({ geometry: new THREE.BoxGeometry(r, r, r), material: new THREE.MeshLambertMaterial(), matrix: new THREE.Matrix4().makeTranslation(at.x, at.y, at.z), center: at.clone(), r });
test('Pulverized sets off the biggest few pieces, and the rest stay ice', () => {
  const w = new Wounds(new THREE.Scene()), sizes = [1, 3, 2, 1.5, 0.5]; w.shatter(sizes.map((r, i) => lump(V(i * 4, 8, 0), r)), V(8, 8, 4), { fuse: RANK.fuse });
  assert.deepEqual(w.slabs.list.filter((o) => o.pop).map((o) => o.r).sort(), [2, 3].slice(0, RANK.blasts)); assert.equal(w.slabs.list.length, 5);
});
