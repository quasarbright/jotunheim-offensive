// Mike, 2026-12-28 and 12-31: what a shot does on its way, and the one window in which it can be sent back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, input, has } from './help.js';
import { dir } from '../src/math.js';
import { HEARTS, PARRY, SCORE, SLASH, STRUGGLE, TICK } from '../src/config.js';

const AT = V(0, 60, 60), still = (t) => { t.roam = () => {}; t.tryAttack = t.tryBite = () => false; return t; };
const go = (g, n, done = () => false, each = () => {}) => { const log = []; for (let i = 0; i < n && !done(log); i++) { const p = g.player; if (!p.frozen) { p.pos.copy(AT); p.prevPos.copy(AT); p.vel.set(0, 0, 0); } each(i, p); g.tick(input(p, { look: V(0, 1, 0), eye: AT.clone() })); log.push(...g.events); g.events.length = 0; } return log; };
const cut = (p, k = 0) => Object.assign(p, { primed: false, slash: k * TICK, heavy: false, cutBlue: false, cutRed: false });
const laser = () => { const g = fresh(AT.clone()), t = g.addStarer({ at: V(0, 45, 0), yaw: Math.PI, slope: 0.6 }); t.wake = 1; for (let i = 0; i < 60; i++) t.sit(0.02); t.stage = 'hold'; t.left = 0.4; t.target = AT.clone(); t.end = AT.clone(); t.clear = () => true; return { g, t }; };
const spell = (speed, far = 60) => { const g = fresh(AT.clone()), t = g.addWitch(AT.clone().add(V(0, 0, -70))); t.here = 1; t.next('wait', 99); t.away = 999; const at = AT.clone().add(V(0, 0, -far)); t.spell = { pos: at, was: at.clone(), vel: V(0, 0, speed), age: 0, back: false, far }; return { g, t }; };
// How many steps a slash can start in and still send it back.
const starts = (make) => { let n = 0; for (let s = 0; s < 200; s++) { const { g } = make(); const log = go(g, 260, (l) => has(l, 'parry') || has(l, 'burned') || has(l, 'spellhit'), (i, p) => { if (i >= s && i < s + SLASH.releaseTime / TICK) cut(p, i - s); }); if (has(log, 'parry')) n++; } return n; };

// Mike: "Laser parry window should be same size as other. All windows same size".
test('The laser and her spell can be sent back for the same time', () => {
  const beam = starts(laser), want = (PARRY.window + PARRY.sweep) / TICK; assert.ok(Math.abs(beam - want) <= 2, `${beam} steps, not ${want}`);
  for (const make of [() => spell(40, 30), () => spell(40, 60)]) { const n = starts(make); assert.ok(Math.abs(n - beam) <= 3, `${n} steps for the spell, ${beam} for the beam`); }
});
test('Once his beam has been out that long, a slash does nothing to it', () => {
  const { g, t } = laser(); let log = go(g, 60, () => t.stage === 'fire' && t.lit >= PARRY.window - 1e-6); t.burned = false; log = go(g, 1, undefined, (i, p) => cut(p)); assert.ok(!has(log, 'parry')); assert.ok(!g.spellMark().length, 'and it isn’t marked');
});
// Mike: "you can parry like at the end of the swipe. Like after the swipe is really done."
test('The follow-through of a slash parries nothing, only the blades as they sweep', () => {
  for (const make of [laser, () => spell(40, 30)]) { const { g } = make(), late = Math.ceil(PARRY.sweep / TICK) + 1; assert.ok(late * TICK < SLASH.releaseTime * 0.6); const log = go(g, 260, (l) => has(l, 'burned') || has(l, 'spellhit') || has(l, 'parry'), (i, p) => cut(p, late)); assert.ok(!has(log, 'parry'), log.map((e) => e.type).join()); }
});
// Mike: "Because right now, if it hits a wall or a house or something, it kind of just, like, wraps around it and then keeps going at you."
test('Her spell breaks on the first wall in its way', () => {
  const { g, t } = spell(30, 40), wall = AT.z - 20; t.world = { collideSphere() {}, raycast: (a, d, far) => { const k = (wall - a.z) / d.z; return d.z > 0 && k > 0 && k <= far ? { dist: k, normal: V(0, 0, -1), point: a.clone().addScaledVector(d, k) } : null; }, blocked: () => true };
  const log = go(g, 200, (l) => has(l, 'spellbreak') || has(l, 'spellhit')); assert.ok(has(log, 'spellbreak')); assert.equal(g.hearts, HEARTS.full);
});
// Mike: "you should also be able to make it hit an enemy and it should count like a supercharge attack".
test('Her spell hits a giant standing in its way, and breaks', () => {
  const { g, t } = spell(30, 60), o = still(g.addGiant(V(0, 40, 30), Math.PI)); o.helmet = false; o.armor = {}; const at = o.point('neckSpot', AT); o.pos.add(V(-at.x, 60 - at.y, 0)); o.prevPos.copy(o.pos); o.refresh(); for (const k of Object.keys(g)) if (k === 'world') g.world = Object.create(g.world, { raycast: { value: () => null } }); t.world = g.world; o.tick = () => {};
  const log = go(g, 200, (l) => has(l, 'spellbreak') || has(l, 'spellhit')), k = log.find((e) => e.type === 'kill'); assert.ok(has(log, 'spellbreak') && k && o.dead, log.map((e) => e.type).join()); assert.equal(k.bonuses.friendly, SCORE.friendly); assert.equal(g.hearts, HEARTS.full);
});
// Mike: "mashing at 1hp is like impossible. maybe make it like 60% of its current requirement".
test('With one heart left it takes 24 taps to get out of a hand, not 40', () => { assert.deepEqual([0, 0.5, 1].map(STRUGGLE.taps), [8, 16, 24]); });
