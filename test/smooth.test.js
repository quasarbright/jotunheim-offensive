import test from 'node:test';
import assert from 'node:assert/strict';
import { THREE, V } from '../src/math.js';
import { TICK } from '../src/config.js';
import { PlayerArt } from '../src/art/player.js';
import { faults } from '../tools/motion-graph.mjs';

test('The graph check finds a stair, a snap and a hidden beat, and leaves a clean swing alone', () => {
  const ease = (i) => 1 / (1 + Math.exp(-(i - 60) / 8)), clean = Array.from({ length: 120 }, (_, i) => ease(i)), rough = (o) => o.steps.length + o.jumps.length + o.pulses.length;
  assert.equal(rough(faults(clean)), 0); assert.ok(faults(clean.map((_, i) => ease(i - i % 6))).steps.length > 5); assert.ok(faults(clean.map((v, i) => v + (i > 60 ? 0.5 : 0))).jumps.includes(61));
  let y = 0; assert.ok(faults(clean.map((_, i) => (y += (ease(i - i % 6) - y) * 0.3))).pulses.some(([, , gap]) => Math.abs(gap - 6) < 0.5));
});
// Mike: "all of your slow-mos are very choppy". The arms only moved on the game's own steps, 50 a second, so slowed down five times they moved ten times a second.
test('Drawn five times slower, hands, elbows and axes glide between the game’s steps', () => {
  for (const tilt of [-90, -50, 0, 50, 90]) { const art = new PlayerArt(new THREE.Scene()), rad = Math.PI / 180, p = { prevPos: V(), pos: V(), prevRot: new THREE.Quaternion(), rot: new THREE.Quaternion(), time: 0, runSpeed: 0, grounded: false, speed: 24, vel: V(0, -4, -24), wall: 0, hooks: [], winds: [1, 1], cutHands: [true, true], slashSide: 1, primed: true, slash: -1, slice: { side: 1, tilt: tilt * rad, pitch: 0, yaw: 0 } }, seen = {};
    let left = 0, ticks = 0; for (let f = 0; f < 420; f++) { left += 1 / 300; while (left >= TICK - 1e-9) { left -= TICK; ticks++; p.slice.was = { tilt: p.slice.tilt, pitch: 0 }; if (ticks < 45) p.slice.tilt = (tilt + 25 * Math.sin(ticks / 9)) * rad; if (p.attacking && (p.slash += TICK) > 0.32) { p.attacking = false; } if (ticks === 60) { p.primed = false; p.attacking = true; p.slash = 0; } } art.update(p, left / TICK, 1 / 300); if (f < 100) continue; const j = art.joints; for (const [n, v] of Object.entries({ 'left hand': j.wristL, 'right hand': j.wristR, 'left elbow': j.elbowL, 'right elbow': j.elbowR, 'left axe': art.tips[0], 'right axe': art.tips[1] })) (seen[n] ??= []).push(v.toArray()); }
    for (const [n, v] of Object.entries(seen)) { const o = faults(v), beat = o.pulses.filter(([, , gap]) => Math.abs(gap - 6) < 0.6); assert.ok(!beat.length, `tilt ${tilt}: the ${n} pulses with the game's steps, ${JSON.stringify(beat)}`); assert.ok(!o.jumps.length, `tilt ${tilt}: the ${n} jumps at ${o.jumps}`); assert.ok(Math.max(...o.move) < 0.75, `tilt ${tilt}: the ${n} moves ${Math.max(...o.move).toFixed(2)} in a frame`); } }
});
