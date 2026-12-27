// Mike's run of 2026-12-27 18:31: reeled right through the hook at 80 m/s into a wall run, and the rope paid out behind her with no pull, to 72 m. "super stretchy or something".
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, has } from './help.js';
import { World, prism } from '../src/world.js';

const GROUND = { x: 0, z: 0, w: 900, d: 900, y0: -1, y1: 0 }, WALL = { x: 0, z: -5, w: 800, d: 10, y1: 90 };
const go = (speed, up = 0.5) => {
  const at = V(-30, 40, 0.7), target = V(0, 40 + up, 0), g = fresh(at), p = g.player; p.world = new World([GROUND, WALL].map(prism)); p.world.giants = []; g.spawning = false; p.reset(at); p.vel.set(speed, 0, 0); p.lastVel.copy(p.vel);
  Object.assign(p.hooks[0], { state: 'attached', target, normal: V(0, 0, 1), giant: null, drift: V(), max: 99, current: target.distanceTo(at), least: Infinity });
  let most = 0, yank = 0, was = null; const log = run(g, 400, () => { const past = p.pos.x > 4; if (past) { most = Math.max(most, p.pos.distanceTo(target)); if (was) yank = Math.max(yank, was.distanceTo(p.vel) * 50); } was = past ? p.vel.clone() : null; return { x: 0, y: 1, hooks: [true], reel: true, look: V(1, 0, -0.05).normalize() }; });
  return { p, log, most, yank, target };
};
test('Running on past a hook she was reeled right up to, the rope stretches, brings her back smoothly and never lets go', () => {
  for (const speed of [50, 77]) { const { p, log, most, yank, target } = go(speed); assert.ok(has(log, 'wallrun')); assert.ok(most > 12 && most < 40, `${speed}: out to ${most}`); assert.ok(yank < 420, `${speed}: a yank of ${yank}`); assert.ok(p.hooked && !has(log, 'release'), 'the hook is still in'); assert.ok(p.pos.distanceTo(target) < 3 && p.speed < 1, `${speed}: she ends up at the hook, ${p.pos.distanceTo(target)} at ${p.speed}`); }
});
