// What the giants' drawn hands and armor do, checked on the model itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, input, city } from './help.js';
import { THREE, dir } from '../src/math.js';
import { GiantArt } from '../src/art/giant.js';
import { Slabs } from '../src/art/effects.js';
import { Saved } from '../src/art/saved.js';
import { Glow, PlayerArt } from '../src/art/player.js';
import { Twinkle } from '../src/art/twinkle.js';
import { Fire } from '../src/art/fire.js';

const drawn = (g, warrior) => { const t = g.addGiant(V(0, 0, 0), 0, warrior), a = new GiantArt(new THREE.Scene(), t.id); t.roam = () => {}; t.tryBite = t.tryAttack = () => false; return [t, a]; };
const palm = (a, s) => a.bind['palm' + s].out.clone().negate().transformDirection(a.body.bones['hand' + s].matrix); // the way his palm faces
test('A giant leaning on his hands has his palms on the ground, not turned up', () => {
  for (const warrior of [false, true]) { const g = fresh(V(0, 1.03, 40)), [t, a] = drawn(g, warrior); t.armor = {}; t.hurtKnee('both'); for (let i = 0; i < 110; i++) { run(g, 1); a.update(t, 1, 0.02); } assert.equal(t.downAs, 'sit');
    for (const s of ['L', 'R']) assert.ok(t.pose['flat' + s] > 0.9 && palm(a, s).y < -0.9, `${s} ${palm(a, s).y}`); }
});
test('A piece of armor that was hit flies off white, and is black again soon after', () => {
  const s = new Slabs(new THREE.Scene(), () => {}), piece = () => ({ geometry: new THREE.BoxGeometry(), material: new THREE.MeshLambertMaterial(), matrix: new THREE.Matrix4(), center: V(0, 40, 0), r: 1 }), eye = V(0, 40, 30);
  s.add(piece(), V(), 0, 5, { flash: true }); s.add(piece(), V(), 0); const [hit, other] = s.list; s.update(0.02, eye); assert.equal(hit.lit.material.opacity, 1); assert.ok(!other.lit); for (let i = 0; i < 20; i++) s.update(0.02, eye); assert.ok(!hit.lit && hit.g.children.length === 1 && hit.life > 0);
});
test('A saved Focus draws a blue line round both arms until it’s spent, whatever the hook arm looks like, and leaves the axes themselves as they are', () => {
  const box = () => new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1)), looks = [[[box()]], [[box()], [box(), box()], [box()]]], s = new Saved(looks), go = (on, look = [0, 0]) => { for (let i = 0; i < 30; i++) s.update(0.02, on, look); return s.parts.filter((p) => p.shells.every((q) => q.mesh.visible)).map((p) => `${p.arm}${p.way}`).join(' '); };
  assert.equal(go(false), ''); assert.equal(go(true), '00 10'); assert.ok(Math.max(...s.parts[0].shells.map((q) => q.m.opacity)) > 0.9); assert.equal(go(true, [0, 1]), '00 11 11'); assert.equal(go(true, [0, 2]), '00 12'); assert.equal(go(false), '');
  for (const b of looks.flat(2)) for (const m of b.children) assert.equal(m.material.side, THREE.BackSide, 'something is painted over the axe'); // the far side of a bigger shape, so it only shows round the edge
});
test('The blue fire turns yellow without going out first', () => {
  const g = fresh(), f = new Fire(new THREE.Scene()), art = { group: new THREE.Group() }; g.streak = 5; g.streakLeft = 3; let low = 1; const run = (s) => { for (let t = 0; t < s; t += 0.02) { g.streakLeft -= 0.02; f.update(g, art, 0.02); low = Math.min(low, f.k); } };
  run(0.6); low = 1; run(2.3); g.streak = 3; g.streakLeft = 3; run(1.5); assert.ok(low > 0.5 && f.blue < 0.1, `${low} ${f.blue}`);
});
test('The star on both blades is there from the first moment of the chance to the last, and not a frame longer', () => {
  const s = new Twinkle([0, 1].map(() => new THREE.Mesh())), go = (k, shown = [true, true]) => { s.update(k, shown, new THREE.Quaternion()); return s.parts.map((p) => p.core.visible); };
  assert.deepEqual(go(0), [false, false]); assert.deepEqual(go(1), [true, true]); assert.equal(s.parts[0].core.scale.x, 1); assert.deepEqual(go(0.01), [true, true]); assert.deepEqual(go(0), [false, false]); assert.deepEqual(go(1, [true, false]), [true, false]);
});
test('The lightning is fully red while the chance lasts, then runs through purple back to blue at once', () => {
  const g = new Glow([0, 1].map(() => new THREE.Mesh(new THREE.BoxGeometry()))), step = (now) => { g.update(0.02, true, 1, [true, true], new THREE.Quaternion(), true, 1, false, now); return g.parts[0].lit.material.color; };
  for (let i = 0; i < 20; i++) step(false); assert.ok(step(false).b > step(false).r); for (let i = 0; i < 7; i++) { const c = step(true); assert.ok(c.r > 0.9 && c.b < 0.1, 'red from the first frame to the last'); }
  for (let i = 0; i < 4; i++) step(false); const c = step(false).clone(); assert.ok(c.b > 0.5 && c.r > 0.2, 'purple'); for (let i = 0; i < 5; i++) step(false); assert.ok(step(false).r < 0.1);
});

test('With a Focus saved, both of her arms are outlined on the ground, with the hook on its way, hanging from it and as it comes back', () => {
  const g = fresh(V(0, 20, 100)), scene = new THREE.Scene(), art = new PlayerArt(scene), p = g.player; p.saved = true; const seen = new Set();
  for (let i = 0; i < 160; i++) { g.tick(input(p, { hooks: [i > 30 && i < 90, false], look: V(0.5, 0.35, -1).normalize() })); p.saved = true; art.update(p, 1, 0.02, null); if (i < 12) continue; const arms = new Set(art.saved.parts.filter((q) => q.shells[0].mesh.visible).map((q) => q.arm)); assert.equal(arms.size, 2, `tick ${i}, ${p.hooks[0].state}`); seen.add(p.hooks[0].state); }
  assert.ok(seen.size > 1, [...seen].join());
});
test('On the ground right beside a wall, her arm and axe on that side stay out of it, standing still or running, and nothing pops', async () => {
  const { plainWall } = await import('../src/wallrun.js'), w = plainWall(city), n = w.out; for (const side of [1, -1]) for (const go of [0, 1]) {
    const al = w.along.clone().multiplyScalar(side), g = fresh(w.foot.clone().addScaledVector(n, 0.27).addScaledVector(al, -8).setY(1.03)), p = g.player, a = new PlayerArt(new THREE.Scene()); g.spawning = false; p.reset(p.pos.clone(), Math.atan2(-al.x, -al.z)); p.grounded = true; let low = 9, was = null, most = 0;
    for (let i = 0; i < 85; i++) { g.tick(input(p, { look: dir(al.clone().addScaledVector(n, go ? -0.12 : 0)), y: go })); a.update(p, 1, 1 / 50); const at = a.group.position, off = at.clone().sub(p.pos).setY(0).length(); if (was !== null) most = Math.max(most, Math.abs(off - was)); was = off; if (i < 20) continue; for (const k of ['elbowL', 'elbowR', 'wristL', 'wristR', 'knuckleL', 'knuckleR']) low = Math.min(low, a.joints[k].clone().applyQuaternion(a.group.quaternion).add(at).sub(w.foot).dot(n)); }
    assert.ok(low > 0.06, `${side} ${go}: ${low.toFixed(2)} from the wall`); assert.ok(most < 0.08, `${most}`);
  }
});
// Mike sent a picture of somebody sprinting up a wall, "but with both of her arms back."
test('Straight up a wall a boot on it stays put, never goes into it, one knee is up while the other leg is long, and both arms and axes trail behind her', async () => {
  const { plainWall } = await import('../src/wallrun.js'), w = plainWall(city), out = w.out, g = fresh(w.foot.clone().addScaledVector(out, 3).setY(3)), p = g.player, a = new PlayerArt(new THREE.Scene()); g.spawning = false; p.vel.copy(out).multiplyScalar(-11).setY(6);
  let was = null, still = 0, planted = 0, apart = 0, n = 0;
  for (let i = 0; i < 52; i++) { g.tick(input(p, { look: dir(out.clone().negate().setY(0.35)), y: 1 })); for (let s = 1; s <= 4; s++) {
    a.update(p, s / 4, 1 / 200); if (i < 24 || p.wallRun?.kind !== 'up') continue; const at = (k) => a.joints[k].clone().applyQuaternion(a.group.quaternion).add(a.group.position), off = (k) => at(k).sub(w.foot).dot(out), body = off('waist'), feet = ['ankleL', 'ankleR'].map(at); n++;
    for (const k of ['toeL', 'toeR', 'ankleL', 'ankleR', 'kneeL', 'kneeR', 'headTop']) assert.ok(off(k) > 0.05, `${k} ${off(k).toFixed(2)}`); for (const k of ['wristL', 'wristR']) assert.ok(off(k) > body + 0.15, `${k} ${off(k).toFixed(2)}`); assert.ok(off('headTop') > body);
    if (Math.abs(feet[0].y - feet[1].y) > 0.45) apart++; if (was) { const v = Math.min(...feet.map((f, k) => Math.abs(f.y - was[k].y) * 200)); if (v < 5) planted++; } was = feet; } }
  assert.ok(n > 60 && apart > n * 0.6, `${apart} of ${n}`); assert.ok(planted > n * 0.1, `${planted} of ${n}`);
});
