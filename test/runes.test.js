// The runes' light and sound follow the tank: out the moment one is spent, and back as the blast run backward, which ends as it lights.
import test from 'node:test';
import assert from 'node:assert/strict';
import { followRunes, runeLook, RUNE } from '../src/runes.js';
import { BURST, TICK } from '../src/config.js';

const play = (tank, each, steps = 200) => { const p = { tank, time: 0, heard: [], emit(type, d) { this.heard.push({ type, at: this.time, ...d }); } }; followRunes(p); const N = [...Array(BURST.runes).keys()], lit = N.map(() => null); for (let i = 0; i < steps; i++) { p.time += TICK; each(p, i); followRunes(p); for (const n of N) if (runeLook(p, n).lit && lit[n] === null) lit[n] = p.time; } return { p, lit }; };
test('All of them at once come back one after another, each lighting as its sound ends', () => {
  const { p, lit } = play(0, (q, i) => { if (i === 10) q.tank = BURST.tank; }); assert.deepEqual(p.heard.map((e) => e.n), [0, 1, 2, 3, 4, 5]); assert.ok(p.heard.every((e) => e.quick)); assert.ok(p.heard[5].last && !p.heard[2].last);
  for (const e of p.heard) assert.ok(Math.abs(lit[e.n] - e.at - RUNE.back) < 0.045, `${e.n}`); assert.ok(lit[5] - lit[0] < 0.55);
});
test('By itself each one starts just before it’s full, and lights when it is', () => {
  let full = 0; const { p, lit } = play(0, (q) => { q.tank = Math.min(BURST.tank, q.tank + BURST.back * TICK); if (!full && q.tank >= BURST.cost * 0.997) full = q.time; }, 930); assert.equal(p.heard.length, 3); assert.ok(Math.abs(lit[0] - full) < 0.05, `${lit[0]} ${full}`);
});
test('Full runes stay quiet, and spending one puts out just that one', () => {
  const { p } = play(BURST.tank, (q, i) => { if (i === 190) q.tank -= BURST.cost; }); assert.equal(p.heard.length, 0); assert.deepEqual([0, 1, 2, 3, 4, 5].map((n) => runeLook(p, n).lit), [true, true, true, true, true, false]); assert.ok(runeLook(p, 5).out > 0);
});
test('One spent while it’s still being pulled in goes out again', () => {
  const { p } = play(0, (q, i) => { if (i === 10) q.tank = BURST.tank; if (i === 14) q.tank -= BURST.cost; }); assert.deepEqual([0, 1, 2, 3, 4, 5].map((n) => runeLook(p, n).lit), [true, true, true, true, true, false]);
});
