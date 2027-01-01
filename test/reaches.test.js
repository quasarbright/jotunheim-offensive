// Mike, 2027-01-01: "giants should attack with hands more often. most of the time they go for the bite and it's not much of a threat", "moreso warriors".
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run } from './help.js';

// Flies straight at a giant's neck from the front. `dodge`: this long after he starts (s) she goes 16 m/s sideways.
const fly = (speed, { warrior = true, seed = 0, dodge = 0, prep = () => {} } = {}) => {
  const g = fresh(V(0, 60, -150)), t = g.addGiant(V(0, 0, 60), 0, warrior), p = g.player; for (let i = 0; i < seed; i++) t.rand(); t.alert = 100; prep(t); p.reset(V(2, 18, 60 - Math.max(45, speed * 1.7))); g.events.length = 0; let first = null, at = null, off = 0;
  for (let i = 0; i < 300 && off < 60; i++) {
    const to = t.point('neckSpot', p.pos).sub(p.pos); if (dodge && at !== null && !off && i - at >= dodge * 60) { off = 1; p.vel.add(V(16, 0, 0)); } else if (off || to.length() < 3) off++; else p.vel.copy(to.normalize().multiplyScalar(speed));
    for (const e of run(g, 1, () => ({ look: V(0, 0, 1) }))) { if (e.type === 'attack' && !first) { first = e.kind; at = i; } if (e.type === 'grabbed') return { first, hit: 'grab' }; if (e.type === 'stun') return { first, hit: e.kind }; if (e.type === 'dead') return { first, hit: g.over.how }; }
  }
  return { first, hit: null };
};
test('Fly straight at a warrior and he reaches for you, and gets you: he holds you, or knocks you away if you’re fast', () => { for (const speed of [20, 30, 38, 45, 55]) assert.deepEqual(fly(speed), { first: 'grab', hit: speed > 40 ? 'swat' : 'grab' }, `${speed}`); });
test('Turn aside as his hand comes and it misses, at any speed', () => { for (const speed of [25, 35, 45, 55]) assert.deepEqual(fly(speed, { dodge: 0.45 }), { first: 'grab', hit: null }, `${speed}`); });
test('With both hands gone a warrior bites', () => assert.equal(fly(30, { prep: (t) => { t.injured.L = t.injured.R = 99; } }).first, 'bite'));
test('An ordinary giant reaches for you about half of the time, and bites the other half', () => { const all = Array.from({ length: 24 }, (_, seed) => fly(30, { warrior: false, seed }).first), n = all.filter((k) => k === 'grab').length; assert.ok(n > 6 && n < 18, all.join()); assert.ok(all.includes('bite')); });
