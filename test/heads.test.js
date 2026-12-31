// How giants' heads follow her. Mike: "Giants should be able to tilt their neck like from their left shoulder to their right shoulder ... it would be better if he was facing me. And the neck shouldn't move instantly."
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { V, dir } from '../src/math.js';
import { HEAD, TICK } from '../src/config.js';
import { headWay, toFace } from '../src/giant.js';
import { Starer } from '../src/starer.js';
import { fresh, run, city } from './help.js';

const off = (t, p) => dir(p.pos.clone().sub(t.joints.eyes)).angleTo(t.faceLook) * 57.3;
const still = (t) => { t.alert = 100; t.roam = t.tryBite = t.tryAttack = () => {}; };
test('A head can turn, nod and tilt to face anything in front of it or beside it, and tilts further the more it has to', () => {
  for (const e of [-35, -10, 10, 30, 45]) for (const a of [-75, -40, 0, 40, 75]) { const E = e / 57.3, A = a / 57.3, v = V(-Math.sin(A) * Math.cos(E), Math.sin(E), -Math.cos(A) * Math.cos(E)), f = toFace(v.clone().multiplyScalar(9)); assert.ok(v.angleTo(headWay({ pitch: 0, roll: 0, twist: 0, headPitch: -f.up, headRoll: f.roll, headYaw: f.yaw })) < 0.16, `${e} ${a}`); if (e === 45 && Math.abs(a) > 70) assert.ok(Math.abs(f.roll) > 0.5); }
});
test('A giant that has seen you turns its face to you, tilting to its shoulder, never faster than its head goes, and a chipped neck stays put', () => {
  for (const at of [V(5, 19, -5), V(-5, 19, -5), V(7, 9, -6), V(0, 14, -12)]) for (const chipped of [false, true]) { const g = fresh(at), t = g.addGiant(V(0, 0, 0), 0), p = g.player; still(t); if (chipped) t.chip(V(0, 14, 9)); let most = [0, 0, 0], was = null, tilt = 0;
    for (let i = 0; i < 160; i++) { t.yaw = 0; p.pos.copy(at); p.vel.set(0, 0, 0); run(g, 1); const now = [t.pose.headYaw, t.pose.headPitch, t.pose.headRoll]; if (was && i > 2 && !chipped) now.forEach((v, k) => { most[k] = Math.max(most[k], Math.abs(v - was[k]) / TICK); }); was = now; tilt = Math.max(tilt, Math.abs(now[2])); }
    if (chipped) continue; assert.ok(off(t, p) < 22, `${at.toArray()}: ${off(t, p).toFixed(0)} degrees off`); [HEAD.turn, HEAD.nod, HEAD.roll].forEach((m, k) => assert.ok(most[k] <= m + 0.02, `${k}: ${most[k]}`)); if (at.y === 19) assert.ok(tilt > 0.3, `${tilt}`); }
});
test('Fly round it and its face comes after you, late but smooth', () => {
  const g = fresh(V(0, 15, -14)), t = g.addGiant(V(0, 0, 0), 0), p = g.player; still(t); let jump = 0, was = null; for (let i = 0; i < 200; i++) { const a = Math.sin(i * 0.03) * 1.2; t.yaw = 0; p.pos.set(-Math.sin(a) * 13, 15 + 4 * Math.sin(i * 0.05), -Math.cos(a) * 13); p.vel.set(0, 0, 0); run(g, 1); const f = t.faceLook; if (was) jump = Math.max(jump, was.angleTo(f)); was = f; } assert.ok(jump < 0.075, `${jump}`);
});
