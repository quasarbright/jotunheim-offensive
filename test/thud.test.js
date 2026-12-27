import test from 'node:test'; import assert from 'node:assert/strict';
import { V } from '../src/math.js'; import { fresh, input } from './help.js';

test('One thud each time a giant goes down, on a knee or all the way', () => {
  for (const both of [false, true]) { const g = fresh(V(0, 1.03, 60)), t = g.addGiant(V(0, 0, 40), 0); g.spawning = false; for (let k = 0; k < 20; k++) g.tick(input(g.player)); t.hurtKnee(both ? 'both' : 'L'); let n = 0; for (let k = 0; k < 130; k++) { g.tick(input(g.player)); n += g.events.filter((e) => e.type === 'drop' && e.fall).length; g.events.length = 0; } assert.equal(n, 1, `${both}`); }
});
