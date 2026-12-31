// Giants show red through whatever hides them while she's in Focus, and never otherwise. Mike: "when you're in focus, you should see enemies as red things through walls".
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh } from './help.js';
import { THREE } from '../src/math.js';
import { Seen } from '../src/art/seen.js';
import { GiantArt } from '../src/art/giant.js';
import { Slabs, Wounds } from '../src/art/effects.js';
import { RANK } from '../src/config.js';
import { Clock } from '../src/clock.js';
import { focusTime } from '../src/focus.js';

test('The red shapes come and go with Focus, for living giants, over the town and under everybody', () => {
  const scene = new THREE.Scene(), town = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial()); scene.add(town); const seen = new Seen(scene.children), g = fresh(), giants = new Map(); for (const x of [0, 20]) { const t = g.addGiant(V(x, 0, 0), 0), a = new GiantArt(scene, t.id); a.update(t, 1, 0.02); giants.set(t, a); }
  const shown = () => [...giants.values()].map((a) => { let n = 0; a.group.traverse((o) => { if (o.userData.seen && o.visible) n++; }); return n; }); const run = (on, s) => { for (let t = 0; t < s; t += 0.02) seen.update(scene, giants, on, 0.02, V(0, 10, 60), { blocked: () => wall }); }; let wall = true;
  run(false, 0.2); assert.deepEqual(shown(), [0, 0]); run(true, 0.2); assert.ok(shown().every((n) => n === 3), `${shown()}`); [...giants.keys()][0].dead = true; run(true, 0.04); assert.deepEqual(shown(), [0, 3]); run(false, 0.3); assert.deepEqual(shown(), [0, 3], 'it holds from one kill to the next'); run(false, 0.4); assert.deepEqual(shown(), [0, 0]); wall = false; run(true, 0.4); assert.deepEqual(shown(), [0, 0], 'in plain sight it stays as it is'); wall = true;
  const [, a] = giants.values(), order = (o) => o.renderOrder; let red = null; a.group.traverse((o) => { if (o.userData.seen) red = o; }); assert.ok(order(town) < order(red) && order(red) < order(a.body.mesh)); assert.equal(red.material.depthFunc, THREE.GreaterDepth); assert.ok(!red.material.transparent && !red.material.depthWrite);
});
test('A hard landing slows time, and no cut, kill or parry does', () => {
  const c = new Clock(); for (const type of ['strike', 'kill', 'parry', 'slash']) { focusTime({ type }, c); assert.equal(c.pace, 1, type); } focusTime({ type: 'focus', how: 'jump', time: 1 }, c); assert.ok(c.remains > 0 && c.pace < 1);
});
// Mike: "sometimes it's hard to see enemies through the kill effects. let's treat shit like that as walls", "the explosions end up cluttering the screen sometimes".
const lump = (at, r = 1.5) => ({ geometry: new THREE.BoxGeometry(r, r, r), material: new THREE.MeshLambertMaterial(), matrix: new THREE.Matrix4().makeTranslation(at.x, at.y, at.z), center: at.clone(), r });
test('A piece of a dead giant in front of a live one shows it red without Focus, under the red and over the town', () => {
  const scene = new THREE.Scene(), seen = new Seen([]), g = fresh(), t = g.addGiant(V(0, 0, 0), 0), a = new GiantArt(scene, t.id), eye = V(0, 6, 60), slabs = new Slabs(scene, () => {}); a.update(t, 1, 0.02); const giants = new Map([[t, a]]), red = () => { let n = 0; a.group.traverse((o) => { if (o.userData.seen && o.visible) n++; }); return n; }, run = (s) => { for (let k = 0; k < s; k += 0.02) seen.update(scene, giants, false, 0.02, eye, { blocked: () => true }, slabs); };
  run(0.2); assert.equal(red(), 0, 'walls alone need Focus'); slabs.add(lump(eye.clone().lerp(t.point('chest'), 0.5)), V(), 0); run(0.2); assert.equal(red(), 3); const m = slabs.list[0].g.children[0]; assert.ok(m.renderOrder > 0 && m.renderOrder < 1); slabs.clear(); run(0.4); assert.equal(red(), 0);
});
test('Pulverized sets off the biggest few pieces, and the rest stay ice', () => {
  const w = new Wounds(new THREE.Scene()), sizes = [1, 3, 2, 1.5, 0.5]; w.shatter(sizes.map((r, i) => lump(V(i * 4, 8, 0), r)), V(8, 8, 4), { fuse: RANK.fuse });
  assert.deepEqual(w.slabs.list.filter((o) => o.pop).map((o) => o.r).sort(), [2, 3].slice(0, RANK.blasts)); assert.equal(w.slabs.list.length, 5);
});
