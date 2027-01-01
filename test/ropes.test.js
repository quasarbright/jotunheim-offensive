// Hooks come out of her wrists. Mike: "your arm should be outstretched in the direction that the grapple is hooked. Just make sure that your arm doesn't go through your head or something."
import test from 'node:test';
import assert from 'node:assert/strict';
import { THREE, V } from '../src/math.js';
import { RUNWALL } from '../src/config.js';
import { PlayerArt } from '../src/art/player.js';
import { faults } from '../tools/motion-graph.mjs';
import { SCENES } from '../src/scenes.js';
import { Stage } from '../src/stage.js';
import { MenuScene } from '../src/menu-scene.js';
import { city, input, fresh, run as run_ } from './help.js';
import { Game } from '../src/game.js';
import { plainWall } from '../src/wallrun.js';
import { ringAt } from '../src/art/hook.js';
import { POSES, base, air, tick, check, human } from './poses.js';

const rad = Math.PI / 180, WAYS = []; for (const el of [-60, -20, 20, 55, 88]) for (let az = 0; az < 360; az += el > 80 ? 360 : 60) WAYS.push(V(Math.sin(az * rad) * Math.cos(el * rad), Math.sin(el * rad), -Math.cos(az * rad) * Math.cos(el * rad)));
const name = (v) => (v ? v.toArray().map((n) => n.toFixed(1)).join(' ') : 'free'), hooked = (v) => [v ? { state: 'attached', target: v.clone().multiplyScalar(25) } : { state: 'idle' }];
const run = (art, p, n, see) => { for (let i = 0; i < n; i++) { tick(p); if (p.attacking) p.slash += 1 / 60; art.update(p, 1, 1 / 60); if (see) see(i); } };
const off = (art, p) => { const fore = art.joints.wristR.clone().sub(art.joints.elbowR).applyQuaternion(art.group.quaternion); return fore.angleTo(p.hooks[0].target.clone().sub(art.reelPoint[0])) / rad; };
const flying = (way, set = {}) => { const art = new PlayerArt(new THREE.Scene()), p = { ...base(), ...air, height: 20, slashSide: 1, ...set }; run(art, p, 4); p.hooks = hooked(way); p.hooked = !!way; return [art, p]; };

test('Hanging from a hook in any direction, that arm points along the rope and no arm goes through her', () => {
  for (const w of WAYS) { const [art, p] = flying(w), say = `hook ${name(w)}`; run(art, p, 60, (f) => { check(art, `${say}, frame ${f}`); human(art, `${say}, frame ${f}`); }); assert.ok(off(art, p) < 50, `${say}: the arm is ${off(art, p).toFixed(0)} degrees off the rope`); }
});
test('One-handed slices work in every slant with the other hand on a rope', () => {
  for (const w of WAYS) for (const side of [1, -1]) for (const tilt of [-90, -50, 0, 50, 90]) { if ((WAYS.indexOf(w) + tilt / 10 + (side < 0)) % 2) continue; const [art, p] = flying(w, { slashSide: side, slice: { side, tilt: tilt * rad, pitch: 0, yaw: 0 } }), say = `hook ${name(w)}, side ${side}, tilt ${tilt}`;
    run(art, p, 20); p.primed = true; run(art, p, 30, (f) => check(art, `${say}, wind-up ${f}`)); const from = art.tips[0].clone(); p.primed = false; p.attacking = true; p.slash = 0; p.cutHands = [true, false]; let moved = 0; run(art, p, 16, (f) => { check(art, `${say}, cut ${f}`); human(art, `${say}, cut ${f}`); moved = Math.max(moved, from.distanceTo(art.tips[0])); });
    assert.ok(moved > 1, `${say}: the free axe only moved ${moved.toFixed(2)}`); assert.ok(art.ropes[1].out, `${say}: the axe on the rope isn't back`); }
});
test('Her right axe is the hook: gone from her arm while it’s out, and back a moment after, or at once for a cut', () => {
  const [art, p] = flying(V(0.3, 0.6, -0.7)); run(art, p, 8); assert.equal(art.ropes[1].out, true); assert.equal(art.ropes[0].out, false); p.hooks = [{ state: 'returning', target: V(3, 6, -7) }]; p.hooked = false; run(art, p, 1); assert.ok(art.ropes[1].out, 'still on its way back');
  p.attacking = true; p.slash = 0; p.cutHands = [true, true]; run(art, p, 1); assert.ok(!art.ropes[1].out, 'a cut has it back at once'); run(art, p, 12); assert.ok(art.ropes[1].on === 0 && art.blades[1].position.distanceTo(art.joints.gripR) < 1e-6);
});
test('The free axe and the rope arm stay out of the snow, her legs and walls', () => {
  const walls = { 'running along a wall on the right': V(1, 0, 0), 'running along a wall on the left': V(-1, 0, 0), 'running up a wall': V(0, 0, -1) }, v = V();
  for (const [pose, set] of Object.entries(POSES)) { if (pose === 'grabbed') continue; for (const w of WAYS) { const to = walls[pose], ground = set.grounded !== false; if (to && w.dot(to) > 0.2 || ground && w.y < 0) continue; const art = new PlayerArt(new THREE.Scene()), p = { ...base(), slashSide: 1, ...set }, say = `${pose}, hook ${name(w)}`; run(art, p, 20); p.hooks = hooked(w); p.hooked = true; run(art, p, 45, (f) => {
    human(art, say); if (f < 16) return; art.group.updateMatrixWorld(true); const j = art.joints; art.blades.forEach((b, n) => { if (art.ropes[n].out) return; for (let u = 0; u <= 1; u += 0.1) { b.localToWorld(v.set(0, 0, -u)); if (ground) assert.ok(v.y > -1.03, `${say}: an axe is ${(-1 - v.y).toFixed(2)} into the snow`); if (to) assert.ok(v.dot(to) < RUNWALL.gap + 0.03, `${say}: an axe is in the wall`); } });
    if (to) for (const n of ['wristL', 'wristR']) { art.group.localToWorld(v.copy(j[n])); assert.ok(v.dot(to) < RUNWALL.gap + 0.02, `${say}: ${n} is in the wall`); } }); } }
});
test('Flying past what she’s hooked to, the arm follows it round without a jump', () => {
  for (const at of [V(3, 6, -14), V(-3, 6, -14), V(8, 0, -14), V(-8, 0, -14), V(0.5, 10, -14)]) { const [art, p] = flying(null); p.hooks[0] = { state: 'attached', target: at }; p.hooked = true; const seen = { hand: [], elbow: [] }, s = 'R', i = 1; for (let f = 0; f < 160; f++) { p.pos.z = p.prevPos.z = -Math.max(0, f - 40) * 0.25; run(art, p, 1); if (f < 40) continue; seen.hand.push(art.joints['wrist' + s].toArray()); seen.elbow.push(art.joints['elbow' + s].toArray()); check(art, `past ${name(at)}, ${s} arm, frame ${f}`, 0.045); }
    for (const [n, v] of Object.entries(seen)) { const o = faults(v); assert.ok(Math.max(...o.move) < 0.25, `past ${name(at)}, ${s} hook: the ${n} moves ${Math.max(...o.move).toFixed(2)} in a frame`); } }
});
test('The hero on the title screen has a real pose, both axes in hand, just through the cut', () => {
  const m = new MenuScene(city), p = m.game.player, art = new PlayerArt(new THREE.Scene()); run(art, p, 40); for (const [n, v] of Object.entries(art.joints)) if (v.isVector3) assert.ok(Number.isFinite(v.x + v.y + v.z), n); human(art, 'title screen'); for (const r of art.ropes) assert.equal(r.on, 0); m.hold(m.shot.path.length - 1); run(art, p, 1); human(art, 'title screen, after the cut'); assert.ok(p.slash > 0 && p.cutHands.every(Boolean));
});
// Mike: "When near a wall your feet should be on it like before. The hang is just when your feet have no wall to plant themselves on."
for (const [id, feet] of [['perch', [1, 1]], ['perch-edge', null], ['perch-beam', [0, 0]], ['perch-slice', [1, 1]]]) test(`Reeled up to a hook, scene ${id}: feet go on the wall where there is one, and nothing goes into it`, () => {
  const s = new Stage(city, SCENES.find((x) => x.id === id)), art = new PlayerArt(new THREE.Scene()), v = V(), inside = (at) => city.world.convexes.some((c) => at.x > c.min.x && at.x < c.max.x && at.z > c.min.z && at.z < c.max.z && at.y < c.max.y && c.planes.every((f) => f.n.dot(at) < f.d - 0.03)); let last = null;
  for (let n = 0; n < 190; n++) { s.tick(); const p = s.game.player; art.update(p, 1, 1 / 50); if (n < 15) continue; human(art, `${id} at ${(n / 50).toFixed(2)} s`); art.group.updateMatrixWorld(true); const j = art.joints;
    for (const k of ['pelvis', 'chest', 'headTop', 'kneeL', 'kneeR', 'ankleL', 'ankleR', 'toeL', 'toeR', 'wristL', 'wristR', 'elbowL', 'elbowR']) assert.ok(!inside(art.group.localToWorld(v.copy(j[k]))), `${id} at ${(n / 50).toFixed(2)} s: ${k} is in the wall`);
    art.blades.forEach((b, i) => { if (art.ropes[i].out) return; for (let u = 0; u <= 1; u += 0.1) assert.ok(!inside(b.localToWorld(v.set(0, 0, -u))), `${id} at ${(n / 50).toFixed(2)} s: axe ${i} is in the wall`); });
    const now = [j.pelvis, j.ankleL, j.ankleR].map((q) => art.group.localToWorld(q.clone())); if (last && n > 40) now.forEach((q, i) => assert.ok(q.distanceTo(last[i]) < 0.12, `${id} at ${(n / 50).toFixed(2)} s jumps ${q.distanceTo(last[i]).toFixed(2)}`)); last = now; }
  const j = art.joints, free = id === 'perch-beam', up = j.wristR.clone().sub(j.shoulderR); if (free) { assert.ok(up.length() > 0.53, `${id}: her arm is bent, ${up.length().toFixed(2)}`); assert.ok(up.angleTo(V(0, 1, 0)) / rad < 28, `${id}: her arm leans ${(up.angleTo(V(0, 1, 0)) / rad).toFixed(0)} degrees`); }
  if (free) for (const k of 'LR') assert.ok(j['hip' + k].distanceTo(j['ankle' + k]) > 0.7, `${id}: leg ${k} is pulled up`);
  const b = art.brace; if (feet) feet.forEach((on, i) => assert.ok(Math.abs(b.foot[i] - on) < 0.05, `foot ${i}`)); else assert.ok(Math.abs(b.foot[0] - b.foot[1]) > 0.9, 'one foot on, one hanging');
  ['L', 'R'].forEach((k, i) => { if (b.foot[i] < 0.9) return; const at = art.group.localToWorld(art.joints['ankle' + k].clone()), hit = city.world.raycast(at, b.n.clone().negate(), 1); assert.ok(hit && hit.dist < 0.14, `${id}: foot ${k} is ${hit && hit.dist.toFixed(2)} from the wall`); });
});
// Mike: "you thrash around a lot before actually stabilizing", and "the hook is in her head".
test('Reeled into a wall from anywhere, she comes to rest in under a second, facing it, with the hook clear of her', () => {
  const w = plainWall(city), from = [[12, 0, 4, V(), 6], [25, 0, 8, V(), 3], [12, 6, 3, V(0, 3, 0), 8], [10, 0, 0, V(0, 5, 0), 10], [14, -8, 6, V(4, 0, 4), 4], [12, 0, -3, V(0, 3, 0), 12], [6, 0, 8, V(), 3], [14, 5, 2, V(12, 0, 0), 9], [10, 0, 5, V(0, -14, 0), 12]];
  for (const [d, s, up, v, y] of from) { const g = new Game(city, { seed: 7, giants: false }), p = g.player, art = new PlayerArt(new THREE.Scene()), to = w.foot.clone().setY(y + up), say = `${d} m out, ${s} along, ${up} up`; p.reset(w.foot.clone().addScaledVector(w.out, d).addScaledVector(w.along, s).setY(y), Math.atan2(w.out.x, w.out.z)); p.vel.copy(v); let near = 0, last = null, turned = 0;
    for (let i = 0; i < 200; i++) { const eye = p.pos.clone(), f = p.forward; g.tick(input(p, { hooks: [true], reel: true, look: to.clone().sub(eye).normalize(), eye })); art.update(p, 1, 1 / 50); const h = p.hooks[0]; if (h.state !== 'attached') continue;
      if (!near && h.target.distanceTo(p.pos) < 2.6) near = i; if (!near) continue; turned += f.angleTo(p.forward) / rad; if (i > near + 45) assert.ok(p.speed < 0.05 && f.angleTo(p.forward) < 0.002, `${say}: still moving ${((i - near) / 50).toFixed(1)} s later`);
      if (i <= near + 20) continue; art.group.updateMatrixWorld(true); const j = art.joints, claw = h.target.clone(), ring = ringAt(h); for (const [a, b, room] of [['neck', 'headTop', 0.45], ['pelvis', 'chest', 0.4]]) for (const q of [claw, ring]) { const line = new THREE.Line3(art.group.localToWorld(j[a].clone()), art.group.localToWorld(j[b].clone())), off = line.closestPointToPoint(q, true, V()).distanceTo(q); assert.ok(off > (q === ring ? 0.36 : room), `${say}, ${((i - near) / 50).toFixed(2)} s: the hook is ${off.toFixed(2)} from her ${b}`); }
      const turn = h.turn.clone(); if (last) assert.ok(turn.angleTo(last) < 1e-6, 'a stuck hook never turns'); last = turn; }
    assert.ok(near && turned < 110, `${say}: turned ${turned.toFixed(0)} degrees`); assert.ok(-p.forward.dot(w.out) > 0.99, say); }
});
test('A hook stuck in a giant turns with the part it is stuck in', () => {
  const g = fresh(V(6, 14, 100)), t = g.addGiant(V(0, 0, 85), 0), p = g.player; t.roam = () => {}; const at = t.point('pelvis'); run_(g, 20, () => ({ hooks: [true], look: at.clone().sub(p.pos).normalize() })); const h = p.hooks[0]; assert.equal(h.giant, t); const before = h.turn.clone(), off = h.target.clone().sub(t.pos); t.yaw += 0.5; run_(g, 2, () => ({ hooks: [true] })); assert.ok(Math.abs(h.turn.angleTo(before) - 0.5) < 0.1, String(h.turn.angleTo(before))); assert.ok(h.target.clone().sub(t.pos).distanceTo(off.applyAxisAngle(V(0, 1, 0), 0.5)) < 0.3);
});
