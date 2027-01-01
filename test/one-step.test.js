import { STRAY, TICK } from '../src/config.js';
import { Game } from '../src/game.js';
import { prism } from '../src/world.js';
// Mike, 2027-01-01: "Just got teleported out of the map." The wall she was lined up to run onto next stayed in mind when she turned a corner, and was then measured along the wrong wall: 20 m in each step, out of the town.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, run } from './help.js';

const look = (yaw, pitch) => V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
// Every step of a run, and the farthest any of them took her past her own speed.
function farthest(g, ticks, how) { const p = g.player; let most = 0, at = ''; run(g, ticks, (i) => { const was = p.prevPos.distanceTo(p.pos) - Math.max(p.speed, p.fast || 0) * TICK; if (was > most) { most = was; at = p.prevPos.toArray().map(Math.round).join(', '); } return how(i, p); }); return { most, at }; }

test('Round the corner of a house with another lined up ahead, she stays where she was running', () => { // Mike's own run, from just before the wall
  const yaws = [0.236, 0.23, 0.225, 0.22, 0.215, 0.215, 0.215, 0.215, 0.215, 0.215, 0.22, 0.225, 0.236, 0.251, 0.262, 0.278, 0.288, 0.304, 0.309, 0.319, 0.335, 0.346, 0.361, 0.372, 0.382, 0.398, 0.408, 0.414, 0.419, 0.419, 0.419, 0.419, 0.419, 0.419, 0.414, 0.408, 0.398, 0.393, 0.387, 0.377, 0.367, 0.351];
  const g = fresh(V(-107.578, 6.561, 147.298)), p = g.player; p.vel.set(4.502, -1.888, -16.181); p.lastVel.copy(p.vel); p.grounded = false; let round = false;
  const { most, at } = farthest(g, yaws.length, (i) => { round ||= p.wallRun?.corner > 0; return { x: i < 17 ? -1 : 0, y: 1, reel: true, stop: false, look: look(yaws[i], -0.155) }; });
  assert.ok(round, 'she never went round the corner'); assert.ok(most < 1, `${most.toFixed(1)} m too far in one step, from ${at}`); assert.ok(p.pos.distanceTo(V(-104.5, 5.8, 133.7)) < 4, `ends at ${p.pos.toArray().map(Math.round)}`); assert.equal(p.strays, 0);
});
test('The same round any corner, far from the middle of the town, whichever way she goes and wherever the next wall stands', () => {
  for (const far of [0, 60, 170]) for (const step of [-0.8, 0, 0.8]) for (const gap of [0, 2, 4]) for (const turn of [8, 12, 16, 20]) for (const back of [0, 10, 40]) {
    const house = (x, z0, z1) => prism({ kind: 'hall', x: far + x - 5, z: far + (z0 + z1) / 2, w: 10, d: Math.abs(z1 - z0), y1: 14, roof: 0.1, yaw: 0 }), g = fresh(V(far + 0.8, 6, far + 30)), p = g.player; p.world.convexes = [house(0, 34, 10), house(step, 10 - gap, -20)]; p.vel.set(-2, 3, -26); p.lastVel.copy(p.vel);
    const { most, at } = farthest(g, 90, (i) => (i < turn ? { y: 1 } : i < turn + back ? { x: -1, y: 1, look: look(-0.9, 0) } : { y: 1, look: look(back > 10 ? -1.5 : 0, 0) }));
    assert.ok(most < 1, `${most.toFixed(1)} m too far from ${at}: ${[far, step, gap, turn, back]}`); assert.equal(p.strays, 0);
  }
});
test('Anyone mashing keys all over the town never goes farther in a step than her speed takes her', () => {
  for (let s = 1; s <= 24; s++) {
    let r = s * 9301 + 7; const R = () => (r = r * 16807 % 2147483647) / 2147483647, g = new Game(city, { seed: s, giants: s % 3 === 0 }), p = g.player, n = city.nodes[Math.floor(R() * city.nodes.length)]; p.reset(V(n.x, 2 + R() * 25, n.z));
    let yaw = R() * 6.28, pitch = 0, x = 0, y = 1, reel = false, hook = false; p.vel.copy(look(yaw, 0.15)).multiplyScalar(30);
    const { most, at } = farthest(g, 1200, () => {
      if (R() < 0.04) x = Math.floor(R() * 3) - 1; if (R() < 0.02) y = R() < 0.85 ? 1 : -1; if (R() < 0.03) reel = R() < 0.6; if (R() < 0.025) hook = R() < 0.55; yaw += (R() - 0.5) * (R() < 0.01 ? 3 : 0.12); pitch += (R() * 0.9 - 0.4 - pitch) * 0.05;
      return { x, y, reel, stop: !reel, hooks: [hook, false], jumpPressed: R() < 0.03, vertical: R() < 0.01 ? -1 : 0, taps: R() < 0.01 ? [['w', 'a', 's', 'd'][Math.floor(R() * 4)]] : [], look: look(yaw, pitch) };
    });
    assert.equal(p.strays, 0, `run ${s}: ${most.toFixed(1)} m too far from ${at}`);
  }
});
test('Should anything else ever try to throw her across the town, she goes on by her own speed instead', () => {
  const g = fresh(V(0, 30, 60)), p = g.player; p.vel.set(0, 0, -20); run(g, 2); const was = p.pos.clone(), air = p.checkAir; p.checkAir = function () { air.call(this); this.pos.x += 21; }; run(g, 1); assert.ok(p.pos.distanceTo(was) < STRAY, `${p.pos.distanceTo(was).toFixed(1)} m`); assert.equal(p.strays, 1);
});
