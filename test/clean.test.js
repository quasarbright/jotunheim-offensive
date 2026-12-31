import test from 'node:test'; import assert from 'node:assert/strict';
import { THREE, V, dir } from '../src/math.js'; import { GiantArt } from '../src/art/giant.js'; import { Giant } from '../src/giant.js'; import { LIMB, plane, KEYS } from '../src/art/limb.js'; import { Bump } from '../src/art/bump.js'; import { Wounds } from '../src/art/effects.js'; import { World, prism } from '../src/world.js'; import { fresh, input, city } from './help.js';

const flatness = (g, pick) => { const P = g.attributes.position, p = [0, 1, 2].map((i) => V().fromBufferAttribute(P, i)), n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize(); let most = 0; for (let i = 0; i < P.count; i++) most = Math.max(most, Math.abs(V().fromBufferAttribute(P, i).sub(p[0]).dot(n))); return { most, n }; };
test('A cut-off hand or foot has one flat face, on every giant, and so does what is left of the arm or leg', () => {
  for (const kind of [0, 1, 2, 3, 4, 5]) for (const [part, s] of [['hand', 'L'], ['hand', 'R'], ['foot', 'L'], ['foot', 'R']]) {
    const a = new GiantArt(new THREE.Scene(), kind); a.body.pose(new Giant(city, V(3, 0, -4), 0.7, () => 0.5, kind > 2).local); const off = a.cutOff(part, s, V(1, 0.3, 0).normalize()); assert.ok(off, `${kind} ${part}${s}`); const e = a.ends[part + s];
    assert.ok(flatness(off.cap.geometry).most < 0.12 && flatness(e.q.geometry).most < 0.12, `${kind} ${part}${s}: ${flatness(off.cap.geometry).most.toFixed(2)} ${flatness(e.q.geometry).most.toFixed(2)}`);
    const P = off.geometry.attributes.position; let low = 0; for (let i = 0; i < P.count; i++) low = Math.min(low, V().fromBufferAttribute(P, i).sub(off.at).dot(off.out)); assert.ok(low > -0.2, `${kind} ${part}${s} sticks back through the face ${low}`); assert.ok(off.r > 0.4 && off.r < 3.5, `${kind} ${part}${s} ${off.r}`);
    assert.ok(a.material.userData.limbAt.value[KEYS.indexOf(part + s)].w > 0); assert.ok(e.q.visible);
  }
});
test('The cut follows the axe, but never so slanted that the arm is split down its length', () => {
  const a = V(0, 10, 0), b = V(0, 6, 0); for (let k = 0; k < 40; k++) { const { n, axis } = plane(a, b, 0.7, V(Math.sin(k), Math.cos(k * 1.7), Math.sin(k * 0.6))); assert.ok(n.dot(axis) > Math.cos(LIMB.tilt) - 1e-6); }
  const { n } = plane(a, b, 0.7, dir(V(1, 0.4, 0))); assert.ok(Math.abs(n.dot(dir(V(1, 0.4, 0)))) < 1e-6, 'the axe went along the face');
});
test('The end stays flat until just before the new hand buds, then grows out to meet it', () => {
  const a = new GiantArt(new THREE.Scene(), 0); a.cutOff('hand', 'L'); const i = KEYS.indexOf('handL'), far = () => a.material.userData.limb.value[i].w; a.end('hand', 'L', 0, 9); assert.equal(far(), 0); a.end('hand', 'L', 0, 1.8 + LIMB.back / 2); assert.ok(far() > 0.1); a.end('hand', 'L', 0.2, 1.79); assert.ok(!a.ends.handL && a.material.userData.limbAt.value[i].w === 0);
});
const wounds = (puffs = []) => new Wounds(new THREE.Scene(), { add: (p) => puffs.push(p.clone()) }, { round() {}, add() {} });
test('Flying ice breaks on a wall and on the ground into tiny bits and mist, and all of it is gone in half a second', () => {
  const world = new World([prism({ x: 0, z: -10, w: 8, d: 4, y1: 12 })]), puffs = [], w = wounds(puffs); w.chip(V(0, 6, 0), V(0, 0, -40), 0.4); w.ice.add(V(20, 6, 0), V(0, -20, 0), { size: V(0.5, 0.5, 0.5), life: 3 }); w.ice.add(V(40, 1, 0), V(0, 0, 0), { size: V(0.5, 0.5, 0.5), life: 3 });
  const all = () => [...w.shards.list, ...w.ice.list].filter((o) => o.life > 0); let t = 0; for (; t < 0.6; t += 1 / 60) { w.update(1 / 60, V(0, 5, 30), world); for (const o of all()) assert.ok(!(Math.abs(o.p.x) < 4 && o.p.z < -8.05 && o.p.z > -11.9), 'nothing inside the house'); }
  assert.ok(puffs.length >= 4, `${puffs.length}`); for (; t < 1.2; t += 1 / 60) w.update(1 / 60, V(0, 5, 30), world); assert.equal(all().length, 1, 'only the one that was set down gently is left');
});
test('A big piece of a giant breaks up on a wall, and a frozen head bounces off it', () => {
  const world = new World([prism({ x: 0, z: -10, w: 20, d: 4, y1: 20 })]), piece = (x) => ({ geometry: new THREE.BufferGeometry(), material: new THREE.MeshBasicMaterial(), matrix: new THREE.Matrix4(), center: V(x, 12, 0), r: 1 }), w = wounds(); w.slabs.add(piece(-4), V(0, 0, -30), 1); w.slabs.add(piece(4), V(0, 0, -30), 1, 5, { whole: true });
  for (let t = 0; t < 0.5; t += 1 / 60) w.update(1 / 60, V(0, 5, 30), world); assert.equal(w.slabs.list.length, 1); assert.ok(w.slabs.list[0].v.z > 0 && w.slabs.list[0].g.position.z > -8);
});
test('Sorting the town into squares finds what a plain ray finds', () => {
  const g = fresh(V(0, 1, 30)), world = g.world, bump = new Bump().use(world); let met = 0; for (let k = 0; k < 400; k++) { const a = V(Math.sin(k * 1.3) * 60, 1 + (k % 13), Math.cos(k * 2.1) * 120 + 60), b = a.clone().add(V(Math.sin(k * 7), -0.2, Math.cos(k * 7)).multiplyScalar(1.5)), way = b.clone().sub(a), l = way.length(), r = world.raycast(a, way.divideScalar(l), l, 1), h = bump.hit(a, b); if (h && !h.normal) continue; assert.equal(!!r, !!h); if (r) { met++; assert.ok(r.point.distanceTo(h.point) < 1e-6); } } assert.ok(met > 5, `${met}`);
});
test('One thud each time a giant goes down, on a knee or all the way', () => {
  for (const both of [false, true]) { const g = fresh(V(0, 1.03, 60)), t = g.addGiant(V(0, 0, 40), 0); g.spawning = false; for (let k = 0; k < 20; k++) g.tick(input(g.player)); t.hurtKnee(both ? 'both' : 'L'); let n = 0; for (let k = 0; k < 130; k++) { g.tick(input(g.player)); n += g.events.filter((e) => e.type === 'drop' && e.fall).length; g.events.length = 0; } assert.equal(n, 1, `${both}`); }
});
test('The cut goes where the axe is: level with her on the arm or leg, and lying the way she swings', () => {
  for (const kind of [0, 1, 4]) for (const part of ['hand', 'foot']) { const cuts = [0.4, 0.6, 0.8].map((u) => { const a = new GiantArt(new THREE.Scene(), kind); a.body.pose(new Giant(city, V(3, 0, -4), 0.7, () => 0.5, kind > 2).local); a.group.updateMatrixWorld(true); const [bone, from, to] = part === 'foot' ? ['shinR', 'kneeR', 'ankleR'] : ['foreArmR', 'elbowR', 'wristR'], A = a.on(bone, a.bind[from]), B = a.on(bone, a.bind[to]), line = dir(B.clone().sub(A)), side = dir(line.clone().cross(V(0.3, 0.2, 1))), sweep = side.clone().cross(line).addScaledVector(line, 0.3).normalize(), eye = A.clone().lerp(B, u).addScaledVector(side, 3);
      const off = a.cutOff(part, 'R', sweep, eye); assert.ok(off, `${kind} ${part} ${u}`); const e = a.ends[part + 'R'], at = a.on(bone, e.c), n = dir(a.on(bone, e.c.clone().add(e.n)).sub(at)); assert.ok(at.distanceTo(A.clone().lerp(B, u)) < 0.05); assert.ok(Math.abs(n.dot(sweep)) < 0.05 && Math.abs(n.dot(side)) < 0.05, 'in the plane of the swing'); return at.distanceTo(A); }); assert.ok(cuts[0] < cuts[1] && cuts[1] < cuts[2]); }
});
