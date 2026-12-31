import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { ChaseCamera } from '../src/camera.js';
import { World, prism, closestOnSegment, rayCapsule } from '../src/world.js';
import { city, V, fresh } from './help.js';
import { Stage } from '../src/stage.js';
import { SCENES } from '../src/scenes.js';
import { TICK } from '../src/config.js';

// Walks the camera sideways past one solid standing behind the hero, and says the biggest jump and the closest it came.
const pass = (kind, w) => {
  const world = new World([prism({ x: 0, z: 1.4 + w / 2, w, d: w, y1: 40, kind })], []), c = new ChaseCamera(world), look = V(0, 0, -1), at = (x) => ({ pos: V(x, 20, 0), vel: V(8, 0, 0), speed: 8, speedXZ: 8, grounded: false, grabbed: null, hooks: [] });
  c.reset(at(-20).pos, 0, 0); let last = null, jump = 0, close = 99;
  for (let i = 0; i < 250; i++) { c.tick(at(-20 + i * 0.16), look, 1 / 50); const d = c.now.dist; if (last !== null) jump = Math.max(jump, Math.abs(d - last)); last = d; if (i > 25) close = Math.min(close, d); }
  return { jump, close };
};
test('a mast passing behind you does not move the camera', () => { const a = pass('mast', 1.5); assert.ok(a.jump < 0.35 && a.close > 2.9, JSON.stringify(a)); });
test('a house passing behind you brings the camera in without one big jump, and never into it', () => { const a = pass('hall', 12); assert.ok(a.close > 0.9 && a.close < 1.2, JSON.stringify(a)); assert.ok(a.jump < 0.6, JSON.stringify(a)); });
test('a wall that hides you for only a moment does not move the camera, and one that stays does', () => {
  const world = new World([prism({ x: 0, z: 1.4, w: 8, d: 0.6, y1: 40 })], []), c = new ChaseCamera(world), p = (x) => ({ pos: V(x, 20, 0), vel: V(40, 0, 0), speed: 40, speedXZ: 40, grounded: false, grabbed: null, hooks: [] });
  c.reset(p(-10).pos); const seen = []; for (let i = 0; i < 30; i++) { c.tick(p(-10 + i * 0.8), V(0, 0, -1)); seen.push(c.now.dist); } assert.ok(seen.slice(6).every((d, i) => d >= seen[i + 5] - 0.02), seen.map((d) => d.toFixed(2)).join(' '));
  const still = { ...p(0), vel: V(), speed: 0, speedXZ: 0 }; c.reset(still.pos); for (let i = 0; i < 60; i++) c.tick(still, V(0, 0, -1)); assert.ok(c.now.dist < 1.1, String(c.now.dist));
});
test('a giant or a post in between is left alone, but the camera is never inside one', () => {
  const g = fresh(V(0, 60, 180)), t = g.addGiant(V(0, 0, 100)), p = g.player, c = new ChaseCamera(g.world); let between = 0;
  for (let a = 0; a < 6.3; a += 0.05) for (const r of [2, 3.5, 5, 7]) { const at = V(Math.sin(a) * r, 7, 100 + Math.cos(a) * r); p.pos.copy(at); p.vel.set(0, 0, 0); c.reset(at, a + 1.6, 0); for (let i = 0; i < 4; i++) c.tick(p);
    for (const s of t.capsules()) { const d = c.eye.distanceTo(closestOnSegment(c.eye, s.a, s.b)) - s.r; if (d < 0 && at.distanceTo(closestOnSegment(at, s.a, s.b)) > s.r + 0.9) assert.fail('inside at ' + [a, r, d]); } const d = c.eye.clone().sub(at), l = d.length(), h = g.world.raycast(at, d.divideScalar(l), l, 4); if (h) between++; }
  assert.ok(between > 0);
});
test('A giant that stays between her and the camera brings it in front of him, and one that passes does not', () => {
  const g = fresh(V(0, 60, 180)), t = g.addGiant(V(0, 0, 100)), p = g.player, c = new ChaseCamera(g.world), big = t.capsules().filter((s) => s.r >= 0.5); let hidden = 0;
  for (let a = 0; a < 6.3; a += 0.3) for (const y of [1, 4, 7, 9]) for (const r of [1.8, 2.4]) { const at = V(Math.sin(a) * r, y, 100 + Math.cos(a) * r); if (t.capsules().some((s) => at.distanceTo(closestOnSegment(at, s.a, s.b)) < s.r + 0.6)) continue; p.pos.copy(at); p.vel.set(0, 0, 0); c.reset(at, a + Math.PI, 0);
    const between = () => { const from = at.clone().setY(at.y + 0.3), d = c.eye.clone().sub(from), l = d.length(); d.divideScalar(l); return big.some((s) => { const h = rayCapsule(from, d, l, s.a, s.b, s.r); return h !== null && h > 0; }); };
    for (let i = 0; i < 10; i++) c.tick(p); hidden += +between(); for (let i = 0; i < 60; i++) c.tick(p); assert.ok(!between(), `hidden at ${a.toFixed(1)}, ${y}`); }
  assert.ok(hidden > 0);
});
test('the picture holds still once you die', () => { const g = new Game(city, { seed: 1, giants: false }), p = g.player; p.prevPos.copy(p.pos).add(V(3, 0, 0)); g.die('eaten'); assert.equal(p.prevPos.distanceTo(p.pos), 0); });
test('beside a roof the camera never ends up inside it, where all you would see is black', () => {
  let bad = 0, n = 0;
  for (const r of city.world.convexes.filter((c) => c.roof && c.y1 > 5).slice(0, 12)) for (const k of [1, -1]) for (const up of [-1.5, 0.5]) for (let a = 0; a < 360; a += 90) for (const tilt of [-0.4, 0.4]) {
    const g = fresh(V(0, 60, 180)), p = g.player, at = V(r.x, 0, r.z).addScaledVector(r.az, k * (r.d / 2 + 0.7)).setY(r.y1 + up), out = Math.max(...r.planes.map((q) => q.n.dot(at) - q.d)); if (out < 0.5 || out > 4) continue;
    p.reset(at); const c = new ChaseCamera(city.world); c.reset(p.pos, a * Math.PI / 180, tilt); for (let i = 0; i < 30; i++) { p.pos.copy(at); p.vel.set(0, 0, 0); c.tick(p); } c.draw(p, p.pos, 1, 1 / 60); n++;
    if (city.world.convexes.some((q) => q.roof && c.position.y > q.y1 - 1.5 && q.planes.every((x) => x.n.dot(c.position) - x.d < 0))) bad++;
  }
  assert.ok(n > 60 && bad / n < 0.01, `${bad} of ${n}`);
});
test('Only the gym’s own camera says it is `free`, so the game’s one comes round when she’s grabbed or knocked down', () => {
  assert.equal(ChaseCamera.prototype.free, undefined);
});
// The coordinator saw it in an old clip: only her helmet's tip was left, at the bottom edge.
test('Sliding up a steep roof and off over its ridge she stays in the picture', () => {
  const s = new Stage(city, SCENES.find((x) => x.id === 'ridgefast')), p = s.game.player, c = s.chase; let slid = 0;
  for (let i = 0; i < 150; i++) { s.tick(); c.draw(p, p.pos, 1, TICK); const l = c.look, to = p.pos.clone().sub(c.position), f = to.dot(l), up = l.clone().cross(V(0, 1, 0)).normalize().cross(l), y = to.dot(up) / f / Math.tan(c.fov * Math.PI / 360); if (p.sliding) slid++; assert.ok(f > 0.9 && y > -0.75, `${i}: ${y.toFixed(2)}, ${f.toFixed(1)} m ahead`); }
  assert.ok(slid > 3);
});
test('A post that stays right behind her brings the camera in front of it, never just behind it', () => {
  for (const at of [2.2, 2.6, 3]) { const world = new World([prism({ x: 0.3, z: at, w: 1.5, d: 1.5, y1: 40 })], []), c = new ChaseCamera(world), p = { pos: V(0, 20, 0), vel: V(), speed: 0, speedXZ: 0, grounded: true, grabbed: null, hooks: [] }; c.reset(p.pos, 0, 0); for (let i = 0; i < 80; i++) c.tick(p); c.draw(p, p.pos, 1, TICK); assert.ok(c.position.z > 0.3 && c.position.z < at - 0.75, `${at}: ${c.position.z}`); }
});
test('With her back flat against a ship, a house or the wall the camera is never inside it', () => {
  for (const [x, z, yaw, pitch] of [[83.42, 85.89, 3.23, -0.04], [92.16, 41.31, 1.37, 0.1], [-27.98, 178.77, 1.12, 0.08], [16.41, 204.45, 5.78, 0.15]]) { const p = fresh(V(x, 1.03, z)).player, c = new ChaseCamera(city.world); p.grounded = true; c.reset(p.pos, yaw, pitch); for (let i = 0; i < 80; i++) c.tick(p); c.draw(p, p.pos, 1, TICK);
    city.world.collideSphere(c.position, 0.05, (n, deep, s) => assert.ok(!s?.planes, `inside ${s?.kind} at ${x}, ${z}`)); assert.ok(c.position.distanceTo(p.pos.clone().setY(p.pos.y + 0.6)) > 0.5, 'inside her head'); }
});
test('The camera is never inside a warrior’s helmet or shoulders', () => {
  const g = fresh(V(0, 60, 180)), t = g.addGiant(V(0, 0, 100), 0, true), p = g.player, c = new ChaseCamera(g.world), boxes = g.world.decks = t.decks(), out = (at, b) => Math.max(...b.planes.map((q) => q.n.dot(at) - q.d)); let n = 0;
  for (let a = 0; a < 6.3; a += 0.4) for (const y of [10, 11.5, 13]) for (const r of [2.6, 3.6]) for (const turn of [0, 0.6, 3.1]) { const at = V(Math.sin(a) * r, y, 100 + Math.cos(a) * r); if (boxes.some((b) => out(at, b) < 0.55)) continue; p.reset(at); c.reset(at, a + Math.PI + turn, 0); for (let i = 0; i < 50; i++) { p.pos.copy(at); p.vel.set(0, 0, 0); c.tick(p); } c.draw(p, p.pos, 1, TICK); n++; for (const b of boxes) assert.ok(out(c.position, b) > 0, `in his ${b.bone} at ${a.toFixed(1)}, ${y}, ${r}`); }
  assert.ok(n > 100);
});
