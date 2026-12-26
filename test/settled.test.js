// The movement Mike has signed off on: a hook in a building ("this springiness feels GREAT", "when you go against the reel it feels so good"), the wall jump, and the reeled run. A change that moves one of these numbers needs Mike's yes first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run } from './help.js';
import { World, prism } from '../src/world.js';
import { SWING, FEEL, PUNCH, RUNWALL, PULL } from '../src/config.js';

const LOOK = V(0, 0, -1), HOOK_AT = V(0, 30, 5);
// Hooked to a tower's face 25 m in front of her at her own height, reeling, and moving like this at the start: how far the rope lets her go (m), the step she turns back on, and her distance and speed every tenth step.
function flight(vel) {
  const g = fresh(V(0, 30, 30)), p = g.player, rows = []; p.world = new World([prism({ kind: 'hall', x: 0, z: 0, w: 10, d: 10, y1: 60, roof: 0.1 })]); p.vel.copy(vel); let far = 0, back = null;
  for (let i = 0; i < 100 && p.pos.z > 7; i++) { run(g, 1, () => ({ look: LOOK, reel: true, stop: false, hooks: [true, false] })); const d = p.pos.distanceTo(HOOK_AT); if (d > far) far = d; else back ??= i; if (i % 10 === 9) rows.push([d, p.speed]); }
  return { far, back, rows };
}

test('A hook in a building pulls, stretches and springs as it was signed off, with her flying at it, away from it and across it', () => {
  const was = [ // speed at the start, farthest, the step she turns back on, then distance and speed every tenth step
    [[0, 2, 28], 27.24, 4, [[27, 4.1], [24.9, 15.4], [21.3, 20.3], [16.9, 23.8], [11.9, 27.2], [6.3, 30.2]]],
    [[0, 2, 15], 26.2, 5, [[26, 4.3], [23.8, 15.6], [20.2, 20.3], [15.8, 23.8], [10.8, 27.2], [5.2, 30.2]]],
    [[25, 2, 10], 25.88, 4, [[25.9, 24], [25.9, 23.8], [25.9, 23.6], [25.8, 23.8], [25, 25], [22.6, 27.8], [18.5, 31.1]]],
    [[25, 2, 0], 25.08, 5, [[25.1, 24.8], [25.1, 24.5], [25.1, 24.3], [25, 24.4], [24.2, 25.6], [21.9, 28.3], [17.8, 31.5]]],
  ];
  for (const [vel, far, back, rows] of was) {
    const f = flight(V(...vel)), say = `starting at ${vel}`; assert.ok(Math.abs(f.far - far) < 0.1, `${say}: the rope let her go ${f.far.toFixed(2)} m, it was ${far}`); assert.ok(Math.abs(f.back - back) <= 1, `${say}: turned back at ${f.back}, it was ${back}`);
    rows.forEach(([d, v], i) => { assert.ok(Math.abs(f.rows[i][0] - d) < 0.3 && Math.abs(f.rows[i][1] - v) < 0.5, `${say}, step ${i * 10 + 10}: ${f.rows[i].map((x) => x.toFixed(1))}, it was ${[d, v]}`); });
  }
});
test('The settled numbers behind the hook, the wall jump and the reeled run', () => {
  assert.deepEqual(SWING, { taut: [70, 110], winds: [0.5, 1], tighten: 1, least: 4, away: 125 }); assert.deepEqual(PULL.world, { pull: 2.97, sink: 6, keep: [0.97, 0.97] });
  const { reel, world, across, spring, tighten } = FEEL; assert.deepEqual({ reel, world, across, spring, tighten }, { reel: 0.75, world: 0.85, across: 0.2, spring: 1, tighten: 0 });
  const { window, most, whole, back, straight, speed } = RUNWALL.slam; assert.deepEqual({ window, most, whole, back, straight, speed }, { window: 0.8, most: 90, whole: 40, back: 0.75, straight: 0.95, speed: 16 }); assert.deepEqual([RUNWALL.slamOut, RUNWALL.slamUp, PUNCH.slam], [16, 15, 1.3]); // Mike on the blue wall jump: "feels great", then a longer window, then "you shouldn’t retain all your speed on the blue jumps. just more than before"
  assert.deepEqual(RUNWALL.kick, { speed: 13, out: [0.75, 0.88] }); assert.deepEqual([RUNWALL.tow, RUNWALL.towTop], [16, 34]);
});
