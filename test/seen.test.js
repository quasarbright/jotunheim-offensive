// Giants show red through whatever hides them while she's in Focus, and never otherwise. Mike: "when you're in focus, you should see enemies as red things through walls".
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh } from './help.js';
import { THREE } from '../src/math.js';
import { Seen } from '../src/art/seen.js';
import { GiantArt } from '../src/art/giant.js';
import { Clock } from '../src/clock.js';
import { focusTime } from '../src/focus.js';

test('The red shapes come and go with Focus, for living giants, over the town and under everybody', () => {
  const scene = new THREE.Scene(), town = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial()); scene.add(town); const seen = new Seen(scene.children), g = fresh(), giants = new Map(); for (const x of [0, 20]) { const t = g.addGiant(V(x, 0, 0), 0), a = new GiantArt(scene, t.id); a.update(t, 1, 0.02); giants.set(t, a); }
  const shown = () => [...giants.values()].map((a) => { let n = 0; a.group.traverse((o) => { if (o.userData.seen && o.visible) n++; }); return n; }); const run = (on, s) => { for (let t = 0; t < s; t += 0.02) seen.update(scene, giants, on, 0.02, V(0, 10, 60), { blocked: () => wall }); }; let wall = true;
  run(false, 0.2); assert.deepEqual(shown(), [0, 0]); run(true, 0.2); assert.ok(shown().every((n) => n === 3), `${shown()}`); [...giants.keys()][0].dead = true; run(true, 0.04); assert.deepEqual(shown(), [0, 3]); run(false, 0.3); assert.deepEqual(shown(), [0, 3], 'it holds from one kill to the next'); run(false, 0.4); assert.deepEqual(shown(), [0, 0]); wall = false; run(true, 0.4); assert.deepEqual(shown(), [0, 0], 'in plain sight it stays as it is'); wall = true;
  const [, a] = giants.values(), order = (o) => o.renderOrder; let red = null; a.group.traverse((o) => { if (o.userData.seen) red = o; }); assert.ok(order(town) < order(red) && order(red) < order(a.body.mesh)); assert.equal(red.material.depthFunc, THREE.GreaterDepth); assert.ok(!red.material.transparent && !red.material.depthWrite);
});
test('Time slowed for Focus shows them, time slowed for the blades going in does not', () => {
  const c = new Clock(); assert.ok(!c.focus); focusTime({ type: 'strike' }, c); assert.ok(!c.focus); c.holding(true); assert.ok(c.focus); c.reset(); focusTime({ type: 'focus', how: 'jump', time: 1 }, c); assert.ok(c.focus);
});
