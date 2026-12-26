import test from 'node:test';
import assert from 'node:assert/strict';
import { THREE } from '../src/math.js';
import { PlayerArt } from '../src/art/player.js';
import { SCENES } from '../src/scenes.js';
import { V, fresh, run, FORWARD } from './help.js';

// The one direction that the wind-up, the swing and the hit share (player.slice).
const deg = (r) => r * 180 / Math.PI, high = () => fresh(V(0, 60, 200));
const flying = (vel, o = {}, n = 25) => { const g = high(), p = g.player; for (let i = 0; i < n; i++) { p.vel.copy(vel); run(g, 1, () => ({ slash: true, ...o })); } return { g, p }; };
test('Flying level slices sideways, diving slices down and climbing slices up', () => {
  assert.ok(Math.abs(deg(flying(V(0, 0, -25)).p.slice.tilt)) < 8); assert.ok(deg(flying(V(0, -25, -2)).p.slice.tilt) < -85); assert.ok(deg(flying(V(0, 25, -2)).p.slice.tilt) > 85);
  const slant = deg(flying(V(0, 14, -24)).p.slice.tilt); assert.ok(slant > 20 && slant < 60, String(slant));
});
test('With no giant near, the body doesn’t turn, and the slice goes right to left', () => {
  const g = high(), p = g.player, before = p.forward; run(g, 25, () => ({ slash: true })); assert.ok(p.forward.setY(0).normalize().dot(before) > 0.999); assert.equal(p.slice.side, 1);
});
test('The body only ever turns around the vertical axis for a slice', () => {
  for (const vel of [V(0, -25, -4), V(0, 25, -4), V(10, 5, -20)]) { const { p } = flying(vel); assert.ok(V(0, 1, 0).applyQuaternion(p.rot).y > 0.999); }
});
test('The swing uses the tilt you saw while holding, whatever happens after you let go', () => {
  const { g, p } = flying(V(0, -25, -2)), held = { ...p.slice }; for (let i = 0; i < 10; i++) { p.vel.set(0, 20, -10); run(g, 1); assert.ok(p.attacking); for (const n of ['tilt', 'pitch', 'yaw', 'side']) assert.ok(Math.abs(p.slice[n] - held[n]) < 0.02, n); }
});
test('A quick tap takes its direction at once', () => {
  const g = high(), p = g.player; p.vel.set(0, -25, -2); run(g, 1); p.vel.set(0, -25, -2); run(g, 1, () => ({ slashTap: true })); assert.ok(p.primed); assert.ok(deg(p.slice.tilt) < -80, String(deg(p.slice.tilt)));
});
test('The wind-up for a dive starts as the overhead X, never as the level one', () => { // both arms go up together from the very first picture
  const g = high(), p = g.player, art = new PlayerArt(new THREE.Scene()); p.vel.set(0, -25, -2); run(g, 1); art.update(p, 1, 1 / 60); p.vel.set(0, -25, -2); run(g, 1, () => ({ slash: true })); assert.ok(p.primed);
  for (const alpha of [0, 0.3, 0.9]) { art.update(p, alpha, 1 / 180); assert.equal(art.steep, true, String(alpha)); assert.equal(art.steeped, 1); }
});
const at = (off, look = FORWARD, vel = V(0, 0, 0)) => { const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), p = g.player, spot = t.point('neckSpot').clone(); t.roam = () => {}; const pos = spot.clone().add(off); p.reset(pos); for (let i = 0; i < 25; i++) { p.pos.copy(pos); p.vel.copy(vel); run(g, 1, () => ({ slash: true, look: look.clone() })); } return { g, p, t, spot }; };
test('The swing points at the target, up, down and to the side', () => {
  const low = at(V(0, -3, 4)), top = at(V(0, 3, 4)), left = at(V(4, 0, 4)); for (const { p } of [low, top, left]) assert.equal(p.slashTarget.part, 'neckSpot'); assert.ok(deg(low.p.slice.pitch) > 25); assert.ok(deg(top.p.slice.pitch) < -25); assert.ok(left.p.forward.x < -0.5);
});
test('Hovering, the target’s height decides the tilt', () => { assert.ok(at(V(0, -4, 3)).p.slice.tilt > 0.5); assert.ok(at(V(0, 4, 3)).p.slice.tilt < -0.5); assert.ok(Math.abs(at(V(0, 0, 4)).p.slice.tilt) < 0.2); });
test('With the target nearly behind the camera the swing still goes forward, and doesn’t flip about', () => {
  for (const x of [-0.6, -0.1, 0.1, 0.6]) { const { g, p } = at(V(x, 0, -3), FORWARD); let last = p.slice.yaw; for (let i = 0; i < 30; i++) { p.pos.x += i % 2 ? 0.25 : -0.25; p.vel.set(0, 0, 0); run(g, 1, () => ({ slash: true })); assert.ok(p.forward.dot(FORWARD) > 0.1, `x ${x}`); assert.ok(Math.abs(p.slice.yaw - last) < 0.15); last = p.slice.yaw; } }
});
test('A swing bends smoothly toward what it really hit', () => {
  const { g, p } = flying(V(0, 0, -20)); run(g, 1); assert.ok(p.attacking); const from = p.slice.pitch; p.aimSlice(p.pos.clone().add(V(0, 3, -3))); let last = from; for (let i = 0; i < 12; i++) { p.vel.set(0, 0, 0); run(g, 1); assert.ok(Math.abs(p.slice.pitch - last) < 0.2); last = p.slice.pitch; } assert.ok(last > 0.5, String(last));
});
test('Readying and swinging never changes where you fly, until the charge is full', () => {
  const path = (slash) => { const g = fresh(V(6, 30, 150)), p = g.player; g.addGiant(V(0, 0, 120), 0).roam = () => {}; p.vel.set(-4, 4, -18); run(g, 45, (i) => ({ slash: slash && i < 18, x: 1, y: 1 })); return p.pos.clone(); }; assert.ok(path(true).distanceTo(path(false)) < 0.02);
});
test('In every direction the neck breaks when the axes get to it, not before', () => {
  for (const s of SCENES.filter((x) => /^slice-(?!hold)/.test(x.id))) { const g = fresh(), art = new PlayerArt(new THREE.Scene()); s.set(g); let neck, near = [], at = -1;
    for (let i = 0; i < 80 && (at < 0 || near.length < at + 5); i++) { const t = g.giants[0]; if (t && !t.dead) neck = t.point('neckSpot').clone(); const log = run(g, 1, () => s.act(g, {})); art.update(g.player, 1 / g.player.own, 0.02); if (!g.player.attacking) continue; if (log.some((e) => e.type === 'kill')) at = near.length;
      near.push(Math.min(...art.tips.map((tip, k) => { const b = art.hands[k]; let m = 9; for (let u = 0; u <= 1; u += 0.2) m = Math.min(m, b.clone().lerp(tip, u).distanceTo(neck)); return m; }))); }
    assert.ok(at > 0, `${s.id}: never broke`); assert.ok(near[at] < 1.8 && near[at] < Math.min(...near) + 0.75, `${s.id}: axes ${near[at].toFixed(1)} away when it broke, ${Math.min(...near).toFixed(1)} at best`); }
});
