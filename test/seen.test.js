// Giants show red through what a kill throws up, and never through the town.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh } from './help.js';
import { THREE } from '../src/math.js';
import { Seen } from '../src/art/seen.js';
import { GiantArt } from '../src/art/giant.js';
import { Slabs, Wounds } from '../src/art/effects.js';
import { RANK } from '../src/config.js';

// Mike: "sometimes it's hard to see enemies through the kill effects. let's treat shit like that as walls", "the explosions end up cluttering the screen sometimes".
const lump = (at, r = 1.5) => ({ geometry: new THREE.BoxGeometry(r, r, r), material: new THREE.MeshLambertMaterial(), matrix: new THREE.Matrix4().makeTranslation(at.x, at.y, at.z), center: at.clone(), r });
test('A piece of a dead giant in front of a live one shows it red, under the red and over the town, for living giants only', () => {
  const scene = new THREE.Scene(), seen = new Seen([]), g = fresh(), t = g.addGiant(V(0, 0, 0), 0), a = new GiantArt(scene, t.id), eye = V(0, 6, 60), slabs = new Slabs(scene, () => {}); a.update(t, 1, 0.02); const giants = new Map([[t, a]]), red = () => { let n = 0; a.group.traverse((o) => { if (o.userData.seen && o.visible) n++; }); return n; }, run = (s) => { for (let k = 0; k < s; k += 0.02) seen.update(scene, giants, 0.02, eye, slabs); };
  run(0.2); assert.equal(red(), 0, 'nothing in the way'); slabs.add(lump(eye.clone().lerp(t.point('chest'), 0.5)), V(), 0); run(0.2); assert.equal(red(), 3); t.dead = true; run(0.04); assert.equal(red(), 0); t.dead = false; run(0.2); assert.equal(red(), 3); const m = slabs.list[0].g.children[0]; assert.ok(m.renderOrder > 0 && m.renderOrder < 1); slabs.clear(); run(0.4); assert.equal(red(), 0);
});
test('Pulverized sets off the biggest few pieces, and the rest stay ice', () => {
  const w = new Wounds(new THREE.Scene()), sizes = [1, 3, 2, 1.5, 0.5]; w.shatter(sizes.map((r, i) => lump(V(i * 4, 8, 0), r)), V(8, 8, 4), { fuse: RANK.fuse });
  assert.deepEqual(w.slabs.list.filter((o) => o.pop).map((o) => o.r).sort(), [2, 3].slice(0, RANK.blasts)); assert.equal(w.slabs.list.length, 5);
});
