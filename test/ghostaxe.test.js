// The ghost axe: as long as the cut reaches, out once and back once. Mike: "we have to make sure this doesn't feel jittery".
import test from 'node:test';
import assert from 'node:assert/strict';
import { THREE, V } from '../src/math.js';
import { GhostAxe } from '../src/art/ghostaxe.js';
const swing = (edges, dt = 1 / 60) => { // an axe sweeping from right to left for as long as `edges` says how far it cuts, then half a second at rest
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1)), g = new GhostAxe([b]), spot = V(3, 20, -5), out = [];
  for (let i = 0; i < edges.length + 30; i++) { const a = 1.2 - 2.4 * Math.min(1, i / edges.length), way = V(Math.sin(a), 0, -Math.cos(a)), grip = spot.clone().add(V(0.3, 0.3, -0.4)), end = g.update(0, dt, i < edges.length, edges[Math.min(i, edges.length - 1)], spot, grip.clone().addScaledVector(way, 0.35), grip.clone().addScaledVector(way, 0.98)); out.push({ far: end.distanceTo(spot), k: g.parts[0].k, seen: g.parts[0].mesh.visible }); }
  return out;
};
test('While it cuts the ghost axe ends where the cut does, and it is gone soon after', () => {
  for (const edge of [2.4, 3, 3.75]) { const s = swing(Array(12).fill(edge)); assert.ok(Math.abs(s[8].far - edge) < 0.05, `${s[8].far.toFixed(2)} for ${edge}`); assert.ok(!s[12 + 9].seen, 'still there'); }
});
test('It grows once and shrinks once, even when the reach changes in the middle of a swing', () => {
  for (const dt of [1 / 30, 1 / 60, 1 / 144]) { const s = swing([3, 3.75, 3, 3.75, 2.4, 2.4, 3.75, 3, 3, 2.4, 3, 3], dt).map((x) => x.k), top = s.indexOf(Math.max(...s)); for (let i = 1; i < s.length; i++) assert.ok(i <= top ? s[i] >= s[i - 1] : s[i] <= s[i - 1], `step ${i}`); }
  const far = swing([3, 3, 3, 3, 3, 2.4, 3, 2.4, 3, 2.4, 3, 2.4]).map((x) => x.far); for (let i = 4; i < 11; i++) assert.ok(Math.abs(far[i + 1] - far[i]) < 0.03, `it jumps ${Math.abs(far[i + 1] - far[i]).toFixed(2)} m`);
});
