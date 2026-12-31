// The swing round to the hook as she comes off a wall with the rope out (`whip`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run } from './help.js';
import { dir } from '../src/math.js';

// Mike: "I held my grapple hook that whole time, and I was going to the right, but it kept pushing me to the left." The wall faced away from the hook, and the two pulled her against each other for 6 seconds.
test('Off a wall that faces away from the hook, the rope still turns her round to it at once, whichever way she’s going', () => {
  for (const a of [0, 60, 120, 180, -120, -60]) {
    const g = fresh(V(0, 60, 100)), p = g.player, h = p.hooks[0], n = V(-1, 0, 0), target = V(45, 62, 100); p.vel.copy(V(24, 0, 0).applyAxisAngle(V(0, 1, 0), a * Math.PI / 180));
    Object.assign(h, { state: 'attached', target, normal: n.clone(), giant: null, kind: 'wood', length: 45, max: 45, current: 45 }); p.heldHooks = [true]; p.whip = n.clone(); p.slack = 0; let best = -9;
    run(g, 60, (i) => { if (i === 59 || p.pos.distanceTo(target) < 8) best = Math.max(best, dir(target.clone().sub(p.pos)).dot(p.vel) / p.speed, p.pos.distanceTo(target) < 8 ? 1 : -9); return { hooks: [p.pos.distanceTo(target) >= 8], reel: true, x: 1, look: V(1, 0, 0) }; });
    assert.ok(best > 0.4, `${a} degrees: ${best.toFixed(2)}`);
  }
});
