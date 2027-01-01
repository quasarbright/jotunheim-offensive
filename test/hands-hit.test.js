// Whenever the steel is heard on a hand, the hand comes off. Mike, 2027-01-01, with a clip: "I sliced and it looked like it hit his hand, and I even got the sound of a hit, but his hand didn't break".
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, input } from './help.js';
import { REACH, TICK } from '../src/config.js';

// Slashes, and `late` seconds into it she's beside his left hand, `off` metres from the skin of it. In the clip it was 0.18 s in and 1.6 down to 0.8 m.
function slash(off, late, { side = V(-1, 0, 0), armor = false, injured = false, part = 'handL' } = {}) {
  const g = fresh(V(0, 30, 60)), p = g.player, t = g.addGiant(V(0, 0, 20), 0); g.spawning = false; t.tryBite = t.tryAttack = () => false; t.feel = t.turnTo = () => {}; t.armor.armL = armor; if (injured) t.hurtHand('L'); const log = []; let n = -1;
  for (let i = 0; i < 70; i++) {
    if (p.slash >= 0) n++; const c = t.capsules().find((x) => x.bone === part), at = n * TICK >= late ? c.a.clone().lerp(c.b, 0.5).addScaledVector(side, c.r + off) : V(-25, 30, 20); p.pos.copy(at); p.prevPos.copy(at); p.vel.set(0, 0, 0); g.tick(input(p, { look: V(0, 0, 1), slash: i < 5 })); log.push(...g.events.map((e) => e.type)); g.events.length = 0;
  }
  return { log, t, g };
}
test('At any moment of a slash, a hand as near as the hit is heard comes off, and no dull hit sounds', () => {
  for (const late of [0, 0.08, 0.14, 0.18, 0.24]) for (const off of [0.2, 0.8, 1.2, REACH.body - 0.1]) { const { log, t } = slash(off, late); assert.ok(log.includes('evade') && t.injured.L > 0 && !log.includes('dull'), `${late} s in, ${off} m: ${log}`); }
});
test('Farther off it stays on, armor still takes the first slash, and a stump only gives the dull hit', () => {
  const far = slash(REACH.body + 1.2, 0.1, { side: V(-1, 0, 0) }); assert.ok(!far.log.includes('evade'), `${far.log}`);
  const hard = slash(0.8, 0.14, { armor: true }); assert.ok(hard.log.includes('armor') && !hard.log.includes('evade') && !(hard.t.injured.L > 0), `${hard.log}`);
  assert.ok(!slash(0.8, 0.14, { injured: true }).log.includes('evade'));
});
