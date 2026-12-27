import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fresh, run, V } from './help.js';
import { dir } from '../src/math.js';

// Mike: "make it so backwards dash behaves the exact same way as front dash, except you go backwards".
const dash = (key, look, vel, { focus, ground } = {}) => {
  const g = fresh(ground ? V(0, 1.03, 60) : V(0, 60, 60)), p = g.player; run(g, 2); if (!ground) { p.grounded = false; p.vel.copy(vel); } else { p.vel.copy(vel); }
  if (focus) p.startFocus?.(focus, 1); const tank = p.tank; p.input = { ...p.input, look: dir(look), eye: p.pos.clone() }; p.startBurst(key); return { v: p.vel.clone(), used: tank - p.tank, safe: p.safeUntil - p.time, by: p.after.by, d: p.dash.d.clone() };
};
test('A back dash is the front dash the other way: up and down too, with all her speed, for the same rune and the same safe moment', () => {
  for (const look of [V(0, 0, -1), V(0, 0.7, -1), V(0, -0.7, -1), V(1, 0.4, -1), V(-1, -1.5, 0.3)]) for (const vel of [V(0, 0, 0), V(0, 0, -40), V(30, 5, 0), V(0, -35, 10)]) {
    const s = dash('s', look, vel), w = dash('w', look.clone().negate(), vel); assert.ok(s.d.dot(dir(look)) < -0.999, 'straight away from the crosshair');
    assert.ok(s.v.distanceTo(w.v) < 0.01, `${look.toArray()} ${vel.toArray()}: ${s.v.toArray()} / ${w.v.toArray()}`); assert.deepEqual([s.used, s.safe, s.by], [w.used, w.safe, w.by]);
    assert.ok(s.v.length() > vel.length() + 10, 'and it only gains speed');
  }
});
test('Off the ground, a back dash looking down takes off, and looking up it skims along', () => {
  const down = dash('s', V(0, -0.6, -1), V(0, 0, -10), { ground: true }), up = dash('s', V(0, 0.6, -1), V(0, 0, -10), { ground: true });
  assert.ok(down.v.y > 5 && down.v.z > 15, down.v.toArray().join()); assert.ok(Math.abs(up.v.y) < 0.5 && up.v.z > 25, up.v.toArray().join());
});
