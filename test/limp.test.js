// Stunned, her body goes limp. Mike: "Your body should just ragdoll when stunned". Only how she's drawn: where she flies, the bounce and the time stay the rules'.
import test from 'node:test';
import assert from 'node:assert/strict';
import { THREE, V } from '../src/math.js';
import { PlayerArt } from '../src/art/player.js';
import { fresh, run } from './help.js';

const at = (a, n) => a.joints[n].clone().applyQuaternion(a.group.quaternion).add(a.group.position);
const knocked = (start, vel, blow, rate = 60, secs = 4) => {
  const g = fresh(start), p = g.player, a = new PlayerArt(new THREE.Scene()), log = []; p.vel.copy(vel); g.spawning = false; for (let i = 0; i < 10; i++) { run(g, 1); a.update(p, 1, 1 / 50); } const t = g.addGiant(V(p.pos.x, 0, p.pos.z + 40), 0); t.roam = () => {}; g.knock('kick', t, blow);
  for (let i = 0; i < 50 * secs; i++) { run(g, 1); const n = Math.round(rate / 50); for (let k = 1; k <= Math.max(1, n); k++) a.update(p, k / Math.max(1, n), 1 / 50 / Math.max(1, n)); log.push({ stun: p.stun && { ...p.stun }, grounded: p.grounded, floor: p.pos.y - 1.03, low: Math.min(...['wristL', 'wristR', 'ankleL', 'ankleR', 'kneeL', 'kneeR', 'elbowL', 'elbowR', 'headTop', 'pelvis'].map((n) => at(a, n).y)), up: V(0, 1, 0).applyQuaternion(a.group.quaternion).y, q: a.group.quaternion.clone(), hands: ['L', 'R'].map((s) => a.joints['wrist' + s].distanceTo(a.joints['shoulder' + s])), finite: ['wristL', 'ankleR', 'headTop'].every((n) => at(a, n).toArray().every(Number.isFinite)) }); }
  return log;
};
test('Kicked, she tumbles, lies flat, and is upright again when she has control', () => { for (const blow of [V(0, 0, -1), V(1, 0, 0), V(-0.7, 0, 0.7)]) for (const rate of [50, 150]) {
  const log = knocked(V(0, 1.03, 120), V(), blow, rate), air = log.filter((o) => o.stun && !o.stun.down), lying = log.filter((o) => o.stun && o.stun.down && o.stun.time - o.stun.t > 0.6 && o.stun.t > 1.6), after = log.findIndex((o, i) => i > 5 && !o.stun); assert.ok(log.every((o) => o.finite)); assert.ok(air.some((o) => o.up < 0.5), 'turned over in the air'); assert.ok(lying.length && lying.slice(-5).every((o) => Math.abs(o.up) < 0.45), 'flat on the ground'); assert.ok(after > 0); assert.ok(log[after + 12].up > 0.97, `${log[after + 12].up}`); for (const o of lying) assert.ok(o.low > o.floor - 0.12, `${(o.low - o.floor).toFixed(2)} m into the ground`); } });
test('She turns smoothly, never a jump from one frame to the next', () => { const log = knocked(V(0, 1.03, 120), V(), V(0, 0, -1)); for (let i = 1; i < log.length; i++) assert.ok(log[i].q.angleTo(log[i - 1].q) < 0.5, `${i}: ${log[i].q.angleTo(log[i - 1].q)}`); });
