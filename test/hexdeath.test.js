// How a witch comes apart: each kind of kill in its own way, once, into heavy pieces that go on with you.
import test from 'node:test';
import assert from 'node:assert/strict';
import { THREE, V } from '../src/math.js';
import { World } from '../src/world.js';
import { HexArt, DEATH } from '../src/art/hex.js';
import { Rubble } from '../src/art/rubble.js';

const DT = 1 / 60, alive = { chipped: null, here: 1, act: 'drift', prevPos: V(0, 30, 0), pos: V(0, 30, 0), spell: null, yaw: 0, vel: V(), gather: 0, dead: false };
const die = (how, along) => {
  const scene = new THREE.Scene(), art = new HexArt(scene); art.update(alive, 1, DT); scene.updateMatrixWorld(true); const before = scene.children.length; let broke = 0, pieces = null, time = 0;
  art.onBreak = (p) => { broke++; pieces = p; }; art.end(how, V(1, 0.1, 0), V(0.5, 32.4, 2), along); while (time < 1) { art.update({ ...alive, dead: true }, 1, DT); if (!broke) time += DT; else break; } for (let i = 0; i < 30; i++) art.update({ ...alive, dead: true }, 1, DT); return { art, scene, before, broke, pieces, time };
};
for (const how of ['cut', 'bolt', 'crumble', 'sent']) test(`${how}: she breaks once, right on time, and nothing of her body stays behind`, () => { const d = die(how, V(0, 0, -30)); assert.equal(d.broke, 1); assert.ok(Math.abs(d.time - DEATH[how]) < 0.04, String(d.time)); assert.equal(d.scene.children.length, d.before); assert.ok(d.art.broken); assert.ok(d.pieces.length > 40); });
test('Cut in two, her pieces go on nearly as fast as she was cut, and spread out', () => { const { pieces } = die('cut', V(0, 0, -30)), mean = pieces.reduce((n, o) => n - o.v.z, 0) / pieces.length; assert.ok(mean > 22 && mean < 34, String(mean)); });
test('They land, lie there a while and are gone, and there are never more than fit', () => {
  const heap = new Rubble(new THREE.Scene(), {}, 60), world = new World([]); heap.add(world, die('cut', V()).pieces); heap.add(world, die('bolt', V()).pieces); assert.equal(heap.list.length, 60); for (let i = 0; i < 60 * 5; i++) heap.update(DT, V(0, 200, 0)); assert.ok(heap.list.length > 40 && heap.list.every((o) => o.p.y < 2)); for (let i = 0; i < 60 * 12; i++) heap.update(DT, V(0, 200, 0)); assert.equal(heap.list.length, 0);
});
test('Cut in two, both halves are solid, the cut runs where the axe was, and working it out is quick', () => {
  const heights = [31.4, 32.2, 32.8].map((y) => { const art = new HexArt(new THREE.Scene()); art.update(alive, 1, DT); art.scene.updateMatrixWorld(true); const t = performance.now(); art.end('cut', V(1, 0, 0), V(0, y, 3), V(0, 0, -30)); assert.ok(performance.now() - t < 60); const [up, low] = art.death.parts; assert.ok(up.caps.length && up.caps.length === low.caps.length); art.update({ ...alive, dead: true }, 1, DT * 8); assert.ok(up.off.y > low.off.y + 0.3); const s = art.dying.uSlash.value; return s.w / s.y; }); assert.ok(heights[0] < heights[1] - 0.3 && heights[1] < heights[2] - 0.2, heights.join());
});
