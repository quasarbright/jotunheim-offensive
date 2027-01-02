import test from 'node:test'; import assert from 'node:assert/strict';
import { THREE, V, dir } from '../src/math.js'; import { GiantArt } from '../src/art/giant.js'; import { Giant } from '../src/giant.js'; import { CHAIN, chop, chopNeck, rehook, swings } from '../src/cuts.js'; import { LIMB, plane, KEYS } from '../src/art/limb.js'; import { Bump } from '../src/art/bump.js'; import { Wounds } from '../src/art/effects.js'; import { World, prism } from '../src/world.js'; import { fresh, input, city } from './help.js';
import { BigWitch } from '../src/bigwitch.js';
import { BigHexArt } from '../src/art/bighex.js';

const flatness = (g, pick) => { const P = g.attributes.position, p = [0, 1, 2].map((i) => V().fromBufferAttribute(P, i)), n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize(); let most = 0; for (let i = 0; i < P.count; i++) most = Math.max(most, Math.abs(V().fromBufferAttribute(P, i).sub(p[0]).dot(n))); return { most, n }; };
test('A cut-off hand or foot has one flat face, on every giant, and so does what is left of the arm or leg', () => {
  for (const kind of [0, 1, 2, 3, 4, 5]) for (const [part, s] of [['hand', 'L'], ['hand', 'R'], ['foot', 'L'], ['foot', 'R']]) {
    const a = new GiantArt(new THREE.Scene(), kind); a.body.pose(new Giant(city, V(3, 0, -4), 0.7, () => 0.5, kind > 2).local); const off = a.cutOff(part, s); assert.ok(off, `${kind} ${part}${s}`); const e = a.ends[part + s];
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
const LINKS = { hand: ['upperArm', 'foreArm'], foot: ['thigh', 'shin'] };
// Away from the other half of a bent limb, or in front of a straight one.
const out = (v, line, ahead) => { const o = v.addScaledVector(line, -v.dot(line)); if (o.length() < 0.3) o.copy(ahead).addScaledVector(line, -ahead.dot(line)); return dir(o); };
// A giant standing there, one of his limbs cut `u` of the way down with the axes going `tilt`, and all there is to measure about it.
function lopped(kind, part, s, u, tilt, warrior = kind > 2) {
  const t = new Giant(city, V(3, 0, -4), 0.7, () => 0.5, warrior), a = new GiantArt(new THREE.Scene(), kind % 3, warrior); t.kind = kind; for (let i = 0; i < 30; i++) t.tick(null, []); a.update(t, 1);
  const J = CHAIN[part].map((n) => t.joints[n + s]), at = u <= 1 ? J[0].clone().lerp(J[1], u) : J[1].clone().lerp(J[2], u - 1), line = dir(u <= 1 ? J[1].clone().sub(J[0]) : J[2].clone().sub(J[1])), pos = at.clone().addScaledVector(out(u <= 1 ? at.clone().sub(J[2]) : at.clone().sub(J[0]), line, t.forward), 1.8), to = at.clone().sub(pos), p = { pos, vel: V(), slice: { side: 1, tilt, pitch: 0, yaw: Math.atan2(-to.x, -to.z), cross: 0 } };
  const spot = chop(t, part, s, p); if (part === 'hand') t.hurtHand(s); else { t.footless[s] = true; t.injured.knee = Infinity; } return { t, a, p, at, spot, off: a.cutOff(part, s, t.cuts[part + s]), e: a.ends[part + s] };
}
test('A limb comes off at the height she slashes it and along the way the axes go, thighs and upper arms too, on every giant', () => {
  for (const kind of [0, 1, 2, 3, 4, 5]) for (const part of ['hand', 'foot']) for (const u of [0.5, 0.8, 1, 1.2, 1.6, 1.85]) for (const tilt of [0, 0.6]) {
    const { t, a, p, at, spot, off, e } = lopped(kind, part, 'R', u, tilt), name = `${kind} ${part} ${u} ${tilt}`; assert.ok(off && e, name); assert.ok(spot.distanceTo(at) < 0.35, `${name}: ${spot.distanceTo(at).toFixed(2)} off`); assert.equal(t.cuts[part + 'R'].u <= 1, LINKS[part].indexOf(e.bone.slice(0, -1)) === 0);
    const c = a.on(e.bone, e.c), n = dir(a.on(e.bone, e.c.clone().add(e.n)).sub(c)), { ways } = swings(p.slice); assert.ok(c.distanceTo(spot) < 0.5, `${name}: drawn ${c.distanceTo(spot).toFixed(2)} from where the rules have it`); assert.ok(Math.abs(n.dot(ways[0])) < (kind > 2 && part === 'hand' && (u === 1 || u === 1.2) ? 0.2 : u === 1.85 ? 0.75 : 0.12), `${name}: ${n.dot(ways[0]).toFixed(2)} off the way she swung`);
    assert.ok(a.body.mesh.geometry.userData.tips[KEYS.indexOf(part + 'R') + 1].every((q) => q.clone().sub(e.c).dot(e.n) > -0.01), `${name}: some of it stayed on`); /* toes and fingers all go, so close to them a steep cut is straightened */
    assert.ok(flatness(e.q.geometry).most < 0.05, name);
  }
});
test('What is past the cut is gone for everything that touches him, and what is left is still there', () => {
  const { t, spot } = lopped(0, 'foot', 'L', 0.6, 0), on = (b) => t.capsules().find((c) => c.bone === b); assert.equal(t.capsules()[0], t.shape[0]); t.cuts.footL.solid = 0; /* till then it still stops her */ assert.equal(t.capsules().length, t.shape.length); assert.ok(on('thighL').b.distanceTo(spot) < 1e-6); for (const b of ['shinL', 'footL']) assert.ok(on(b).r < 0.1 && on(b).a.distanceTo(spot) < 0.1); assert.ok(on('shinR').r > 0.3);
});
test('A replay that starts after the cut shows the same stump', () => {
  for (const u of [0.6, 1.5]) { const { t, a, e } = lopped(4, 'foot', 'R', u, 0.4), b = new GiantArt(new THREE.Scene(), 1, true); b.update(t, 1); const o = b.ends.footR; assert.ok(o && o.c.distanceTo(e.c) < 0.05 && o.n.angleTo(e.n) < 0.35, `${o.n.angleTo(e.n)}`); assert.equal(o.q.visible, true); void a; }
});
test('A hook in a leg that comes off slides up to the end of what is left and holds', () => {
  const t = new Giant(city, V(3, 0, -4), 0.7, () => 0.5), at = t.joints.kneeL.clone().lerp(t.joints.ankleL, 0.8).addScaledVector(t.forward, 0.5), h = { giant: t, bone: 'shinL', local: t.toLocal('shinL', at), localOut: t.toLocal('shinL', at.clone().add(t.forward)) }, spot = t.joints.hipL.clone().lerp(t.joints.kneeL, 0.7);
  const was = chop(t, 'foot', 'L', { pos: spot.clone().addScaledVector(t.forward, 2), vel: V(), slice: { side: 1, tilt: 0, pitch: 0, yaw: 0, cross: 0 } }); t.footless.L = true; rehook(t, 'foot', 'L', h); assert.equal(h.bone, 'thighL'); assert.ok(t.toWorld(h.bone, h.local).distanceTo(was) < 1.2);
});
test('A big witch loses her arm right where it was slashed too, whichever one she is', () => {
  for (const guise of ['glacier', 'sun', 'dead']) for (const [s, u] of [['R', 1.5], ['L', 0.7]]) {
    const t = new BigWitch(city, V(0, 0, 0), 0.4, () => 0.5, [], guise); t.here = 1; t.refresh(); const a = new BigHexArt(new THREE.Scene(), guise); for (let i = 0; i < 90; i++) a.update(t, 1, 1 / 60);
    const J = CHAIN.hand.map((n) => t.joints[n + s]), at = u <= 1 ? J[0].clone().lerp(J[1], u) : J[1].clone().lerp(J[2], u - 1), pos = at.clone().addScaledVector(t.forward, 2), to = at.clone().sub(pos);
    const cut = chop(t, 'hand', s, { pos, vel: V(), slice: { side: 1, tilt: 0, pitch: 0, yaw: Math.atan2(-to.x, -to.z), cross: 0 } }); t.hurtHand(s); const off = a.cutOff('hand', s, t.cuts['hand' + s]), stub = a.stubAt('hand', s).at;
    t.cuts['hand' + s].solid = 0; assert.ok(off && off.geometry.attributes.position.count > 30, guise); assert.ok(stub.distanceTo(cut) < 0.8, `${guise} ${s}: drawn ${stub.distanceTo(cut).toFixed(2)} from where it was slashed`); assert.ok(t.capsules().filter((c) => c.bone === 'foreArm' + s).every((c) => c.b.distanceTo(cut) < 0.01), `${guise} ${s}`); assert.ok(a.whole('hand', s === 'L' ? 'R' : 'L')); a.update(t, 1, 1 / 60); assert.ok(a.ends[s].q.visible);
  }
});
test('The neck comes off along the way the axes went, on him and under the head', () => {
  for (const warrior of [false, true]) for (const tilt of [0.5, -0.5]) {
    const t = new Giant(city, V(3, 0, -4), 0.7, () => 0.5, warrior), a = new GiantArt(new THREE.Scene(), 0, warrior); for (let i = 0; i < 30; i++) t.tick(null, []); a.update(t, 1); const at = t.point('neckSpot'), pos = at.clone().addScaledVector(t.forward, -2.5), to = at.clone().sub(pos), slice = { side: 1, tilt, pitch: 0, yaw: Math.atan2(-to.x, -to.z), cross: 0 };
    chopNeck(t, { pos, slice }); t.dead = true; a.die('iced', t, V(0, 10, 20)); const q = a.stump; assert.ok(q.visible); const up = a.material.userData.cut.value, n = dir(a.on('neck', a.bind.neck.clone().add(V(up.x, up.y, up.z))).sub(a.on('neck', a.bind.neck)));
    assert.ok(Math.abs(n.dot(swings(slice).ways[0])) < 0.12, `${warrior} ${tilt}: ${n.dot(swings(slice).ways[0]).toFixed(2)} off the way she swung`);
  }
});
test('On one knee, what is left of the leg rests on the snow, however high it was cut', () => {
  for (const kind of [0, 4]) for (const u of [0.4, 0.6, 0.8, 1, 1.3, 1.7]) { const { t, a } = lopped(kind, 'foot', 'R', u, 0); t.footless.R = false; t.injured.knee = 0; t.hurtKnee('R'); for (let i = 0; i < 180; i++) t.tick(null, []); a.update(t, 1); const e = a.ends.footR, P = e.q.geometry.attributes.position, v = V(); a.group.updateMatrixWorld(true); let low = 9; for (let i = 0; i < P.count; i++) low = Math.min(low, e.q.getVertexPosition(i, v).applyMatrix4(e.q.matrixWorld).y); assert.ok(t.down && low < 0.6 && low > -0.8, `${kind} ${u}: ${low.toFixed(2)} over the snow`); }
});
test('Growing back from over the elbow or the knee, the end goes on along the part below it', () => {
  for (const kind of [0, 4]) for (const part of ['hand', 'foot']) { const { a } = lopped(kind, part, 'R', 0.6, 0.5), [, mid, far] = CHAIN[part].map((n) => a.bind[n + 'R']), w = a.material.userData, i = KEYS.indexOf(part + 'R'); for (const left of [0.25, 0.15, 0.08, 0.02]) { a.end(part, 'R', 0, 1.8 + left); const e = a.ends[part + 'R']; if (e.past) { const n = V().copy(w.limb.value[i]), end = V().copy(w.limbAt.value[i]).addScaledVector(e.axis, w.limb.value[i].w / e.n.dot(e.axis)); assert.ok(far.clone().sub(end).dot(n) > -0.15, 'the hand is not there yet'); assert.ok(end.clone().sub(mid).cross(dir(far.clone().sub(mid))).length() < 0.05, 'along the lower part'); } assert.ok(e.q.geometry.boundingSphere ? true : !e.q.geometry.computeBoundingSphere()); assert.ok(e.q.geometry.boundingSphere.radius < 1.9, `${kind} ${part} ${left}`); } assert.ok(a.ends[part + 'R'].past > 0); }
});
test('A big witch loses her head along the way the axes went, whichever one she is', () => {
  for (const guise of ['glacier', 'sun', 'dead']) for (const tilt of [0, 0.5, -0.5]) {
    const t = new BigWitch(city, V(0, 14, 0), 0.4, () => 0.5, [], guise); t.here = 1; t.refresh(); const a = new BigHexArt(new THREE.Scene(), guise); for (let i = 0; i < 30; i++) a.update(t, 1, 1 / 60); const at = t.point('neckSpot'), pos = at.clone().addScaledVector(t.forward, 2.4), to = at.clone().sub(pos), slice = { side: 1, tilt, pitch: 0, yaw: Math.atan2(-to.x, -to.z), cross: 0 };
    chopNeck(t, { pos, slice }); const { face } = a.behead(V(1, 0, 0), V(0, 0, 1), t); assert.equal(face.length, 1); const g = face[0].geometry, n = flatness(g).n; assert.ok(Math.abs(n.dot(swings(slice).ways[0])) < 0.12, `${guise} ${tilt}: ${n.dot(swings(slice).ways[0]).toFixed(2)}`);
  }
});
test('A slash anywhere on a bare arm or leg takes it off there, and one on his chest or back takes nothing', () => {
  const fly = (at, off, way = V(-1, 0, 0)) => { const g = fresh(V(0, 1, 0)), t = g.addGiant(V(0, 0, 0), 0), p = g.player; t.tryBite = t.tryAttack = () => false; t.feel = t.turnTo = t.roam = () => {}; g.spawning = false; const log = []; for (let i = 0; i < 70; i++) { const spot = at(t).add(off); if (i < 50) { p.pos.copy(spot).addScaledVector(way, (i - 45) * 0.34); p.vel.copy(way).multiplyScalar(17).setY(0.26); } g.tick(input(p, { look: way.clone(), slash: i > 24 && i < 42 })); log.push(...g.events.map((e) => e.type)); g.events.length = 0; } return { t, log }; };
  const on = (limb, u) => (t) => { const J = CHAIN[limb].map((n) => t.joints[n + 'R']); return u <= 1 ? J[0].clone().lerp(J[1], u) : J[1].clone().lerp(J[2], u - 1); };
  for (const [limb, u] of [['hand', 0.9], ['hand', 1.1], ['hand', 1.5], ['foot', 0.6], ['foot', 0.9], ['foot', 1.5]]) for (const z of [-1.6, 1.6]) { const { t, log } = fly(on(limb, u), V(0, 0, z)), c = [t.cuts[limb + 'R'], t.cuts[limb + 'L']].filter(Boolean).sort((a, b) => Math.abs(a.u - u) - Math.abs(b.u - u))[0], name = `${limb} ${u} ${z}: ${log}`; assert.ok(c, name); assert.ok(Math.abs(c.u - u) < 0.45, `${name} at ${c.u.toFixed(2)}`); }
  for (const z of [-2.2, 2.2]) { const { t, log } = fly((q) => q.joints.chest.clone().lerp(q.joints.pelvis, 0.8), V(0, 0, z), V(0, -0.05, z > 0 ? -1 : 1)); assert.ok(!Object.keys(t.cuts).some((k) => k !== 'neck') && log.includes('dull'), `${z}: ${log}`); }
});
