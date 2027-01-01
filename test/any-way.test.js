// One wall run that goes any way: along, slanting, up or down, bending smoothly from one to the other. Mike, 2027-01-01: "we should be more fluid and basically just allow 360-degree wall run".
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, has } from './help.js';
import { World, prism } from '../src/world.js';

const D = Math.PI / 180, big = () => new World([prism({ kind: 'hall', x: 0, z: -10, w: 800, d: 20, y1: 300, roof: 0.1 })]); // its face is at z = 0, and it goes on along x
const look = (off, pitch = 0) => V(Math.sin(off * D) * Math.cos(pitch * D), Math.sin(pitch * D), -Math.cos(off * D) * Math.cos(pitch * D)); // `off` the way straight into the wall: 90 along +x, -90 back along it
const start = (x, y, into, off = 1.2) => { const g = fresh(V(0, 60, off)); g.player.world = big(); g.player.vel.set(x, y, -into); return g; };
const way = (p) => Math.atan2(p.vel.y, p.vel.x) / D;
// Running along it at `v`, then looking that way for `ticks` with forward held.
const ran = (v, off, pitch, ticks = 50) => { const g = start(v, 0, 4), p = g.player; run(g, 20, () => ({ y: 1, look: look(90) })); let most = -99; run(g, ticks, () => { if (p.wallRun) most = Math.max(most, way(p)); return { y: 1, look: look(off, pitch) }; }); return { p, most }; };

// The end of his clip, on the curve of the big wall, as he played it: position and speed as he let go of the last jump, then where he looked every 6 steps (yaw, pitch). He's looking back along the wall, a little up. It used to turn her straight up to the top.
test('Mike’s clip: looking back and a little up on a run never sends her straight up the wall', () => {
  const at = [[-0.928, 0.149], [-0.326, 0.227], [-0.362, 0.254], [-0.294, 0.316], [-0.216, 0.316], [-0.195, 0.264], [-0.216, 0.227], [-0.263, 0.306], [-0.237, 0.364], [-0.184, 0.311], [-0.163, 0.196], [-0.09, -0.066], [-0.079, -0.286], [-0.095, -0.275], [-0.069, -0.275], [-0.017, -0.343], [0.01, -0.438]];
  const g = fresh(V(-173.019, 6.15, 40.075)), p = g.player; p.vel.set(-40.875, 2.491, 20.455); let ticks = 0, steep = 0, top = 0;
  run(g, 100, (i) => { const [yaw, pitch] = at[Math.floor(i / 6)], c = Math.cos(pitch); if (p.wallRun) { ticks++; steep = Math.max(steep, Math.asin(p.vel.y / Math.max(1, p.speed)) / D); } top = Math.max(top, p.pos.y); return { y: i < 6 ? 0 : 1, look: V(Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c) }; });
  assert.ok(ticks > 30, `ran for ${ticks}`); assert.ok(steep < 30, `${steep.toFixed(0)} degrees up`); assert.ok(top < 12, `up to ${top.toFixed(0)} m`);
});
test('Turning from looking along a wall to facing it bends the run smoothly up, and no small turn of the head makes a big change', () => {
  for (const pitch of [-20, 0, 20, 35]) { let last = null; for (let off = 90; off >= 0; off -= 5) { const { p } = ran(30, off, pitch); assert.ok(p.wallRun, `${off} ${pitch}: off the wall`); const a = way(p); if (last !== null) assert.ok(a > last - 2 && a < last + 24, `${off} off, ${pitch} up: ${last.toFixed(0)} became ${a.toFixed(0)}`); last = a; } assert.ok(last > 85, `facing it: ${last}`); }
  const at45 = way(ran(30, 45, 0).p), at30 = way(ran(30, 30, 0).p); assert.ok(at45 > 5 && at45 < 30, `45 off: ${at45}`); assert.ok(at30 > 30 && at30 < 60, `30 off: ${at30}`);
});
test('Looking up or down along a wall runs her that way, as steep as she looks', () => {
  let last = -90; for (const pitch of [-50, -35, -20, 0, 20, 35, 50]) { const a = way(ran(30, 85, pitch).p); assert.ok(a > last + 3, `${pitch}: ${a.toFixed(0)}`); last = a; } assert.ok(last > 45);
});
test('Looking back along a wall, she goes up only if she looks well up, and never back', () => {
  for (const off of [-60, -75, -90]) for (const pitch of [-30, 0, 10, 20]) { const { p, most } = ran(40, off, pitch, 30); assert.ok(most < 30, `${off} ${pitch}: ${most.toFixed(0)}`); assert.ok(p.vel.x > 0, `${off} ${pitch}: back at ${p.vel.x}`); }
  for (const off of [-45, -60]) { const { p } = ran(40, off, 60, 50); assert.ok(way(p) > 75 && p.vel.x > -1, `${off}: ${way(p)}`); }
});
test('She sets off over a wall the way she flew into it, and a little more or less changes it a little', () => {
  for (const rise of [0, 6, 15, 30]) { let last = null; for (let a = 25; a <= 80; a += 2.5) { const g = start(30 * Math.sin(a * D), rise, 30 * Math.cos(a * D), 1.6), p = g.player; let first = null, most = 0, was = Math.hypot(30, rise); run(g, 30, () => { if (p.wallRun && first === null) { first = way(p); most = p.speed; } return { y: 1, look: look(a) }; }); assert.ok(first !== null, `${a} ${rise}: no run`); assert.ok(most > was * (first > 60 ? 0.6 : 0.68) && most < was + 1, `${a} ${rise}: ${was.toFixed(0)} became ${most.toFixed(0)}`); if (last !== null) assert.ok(Math.abs(first - last) < 16, `${a} off head-on, rising ${rise}: ${last.toFixed(0)} became ${first.toFixed(0)}`); last = first; } }
  const g = start(20, 20, 15, 1.6), p = g.player; let first = null; run(g, 20, () => { if (p.wallRun) first ??= way(p); return { y: 1, look: look(50) }; }); assert.ok(first > 35 && first < 65, `rising at 45: ${first}`);
});
test('A hook overhead bends a run up, it never snaps it into a climb', () => {
  for (const v of [20, 40]) for (const a of [30, 45, 60, 80]) for (const h of [60, 90]) {
    const g = fresh(V(0, 60, 10 * Math.cos(a * D) + 0.6)), p = g.player; p.world = big(); p.vel.set(v * Math.sin(a * D), 2, -v * Math.cos(a * D)); const hook = V(10 * Math.sin(a * D) + 25 * Math.cos(h * D), 60 + 25 * Math.sin(h * D), 0); let was = null, worst = 0, first = null, n = 0;
    run(g, 90, () => { if (p.wallRun && n++ < 20) { first ??= way(p); if (was) worst = Math.max(worst, was.angleTo(p.vel) / D); was = p.vel.clone(); } return { y: 1, look: hook.clone().sub(p.pos).normalize(), hooks: [true], reel: true }; });
    assert.ok(n, `${v} ${a} ${h}: no run`); assert.ok(worst < 14, `${v} ${a} ${h}: ${worst.toFixed(0)} degrees in one step`); if (a >= 45) assert.ok(first < 70, `${v} ${a} ${h}: straight up at once, ${first.toFixed(0)}`);
  }
});
test('With no key held a climb wears down, and with forward held she keeps going', () => {
  const go = (y) => { const g = start(0, 20, 6), p = g.player; run(g, 15, () => ({ y: 1, look: look(0) })); assert.equal(p.wallRun?.kind, 'up'); run(g, 60, () => ({ y, look: look(0) })); return p; }; assert.ok(go(1).vel.y > 18); const p = go(0); assert.ok(p.vel.y < 8, `${p.vel.y}`);
});
test('Her body, and the way the camera tips, turn with the run and never jump', () => {
  const g = start(30, 0, 4), p = g.player; run(g, 20, () => ({ y: 1, look: look(90) })); let was = null, worst = 0; run(g, 120, (i) => { const f = p.forward.clone(); if (was) worst = Math.max(worst, was.angleTo(f) / D); was = f; const k = i < 60 ? i / 60 : 2 - i / 60; return { y: 1, look: look(90 - 90 * k) }; }); assert.ok(p.wallRun); assert.ok(worst < 12, `${worst.toFixed(0)} degrees in one step`);
});
