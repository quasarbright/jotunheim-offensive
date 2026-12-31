// Mike, 2026-12-31: "lasers should go right through enemies and be able to collateral them. Same with trees."
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, input, has } from './help.js';
import { HEARTS, SCORE } from '../src/config.js';
import { bonusLines } from '../src/hud.js';
import { dir } from '../src/math.js';

const AT = V(0, 60, 60), still = (t) => { t.roam = () => {}; t.tryAttack = t.tryBite = () => false; t.tick = () => {}; return t; };
const go = (g, n, look = V(0, 1, 0)) => { const log = []; for (let i = 0; i < n; i++) { const p = g.player; if (!p.stun) { p.pos.copy(AT); p.prevPos.copy(AT); p.vel.set(0, 0, 0); } g.tick(input(p, { look, eye: AT.clone() })); log.push(...g.events); g.events.length = 0; } return log; };
// The beam runs from (0, about 60, 0) to her at z 60. `wall`: something solid at that z. Three giants stand in between, their necks on the line.
const line = ({ wall = null, zs = [18, 30, 42] } = {}) => {
  const g = fresh(AT.clone()); g.world = Object.create(g.world, { raycast: { value: (a, d, far) => { const k = wall === null ? -1 : (wall - a.z) / d.z; return k > 0 && k <= far ? { dist: k, normal: V(0, 0, -Math.sign(d.z)), point: a.clone().addScaledVector(d, k) } : null; } } });
  const t = g.addStarer({ at: V(0, 45, 0), yaw: Math.PI, slope: 0.6 }); t.world = g.world; t.wake = 1; for (let i = 0; i < 60; i++) t.sit(0.02); t.stage = 'fire'; t.left = 1.25; t.target = AT.clone(); t.end = AT.clone();
  const all = zs.map((z) => { const o = still(g.addGiant(V(0, 0, z), 0)), n = o.point('neckSpot', AT), on = t.source.lerp(AT, z / 60); o.pos.add(V(on.x - n.x, on.y - n.y, 0)); o.prevPos.copy(o.pos); o.refresh(); return o; }); g.events.length = 0; return { g, t, all, p: g.player };
};
const kills = (log) => log.filter((e) => e.type === 'kill');

test('One beam goes through three giants, kills them all and still gets to her', () => {
  const { g, all } = line(), log = go(g, 40), k = kills(log); assert.ok(all.every((o) => o.dead) && k.length === 3); assert.ok(has(log, 'burned')); assert.equal(g.hearts, HEARTS.full - HEARTS.beam);
  assert.ok(k.every((e) => e.bonuses.friendly === SCORE.friendly)); assert.deepEqual(k.map((e) => e.bonuses.collateral || 0), [0, SCORE.collateral, 2 * SCORE.collateral]); assert.deepEqual(k.map((e) => e.more), [false, true, true], 'they share one report'); assert.ok(bonusLines(k[1].bonuses).some(([n]) => n === 'Collateral')); assert.equal(g.score, k.reduce((n, e) => n + e.points, 0));
});
test('A wall still stops it: only who’s in front of it dies, and she’s safe', () => {
  const { g, all } = line({ wall: 24 }), log = go(g, 40); assert.deepEqual(all.map((o) => o.dead), [true, false, false]); assert.ok(!has(log, 'burned')); assert.equal(kills(log)[0].bonuses.collateral, undefined);
});
test('The next beam starts counting again', () => {
  const { g, t, all } = line({ zs: [30] }); go(g, 20); assert.ok(all[0].dead && t.toll === 1); t.rest(); go(g, 2); assert.equal(t.toll, 0);
});
// They stand off to the side, because his own beam goes on past her too until she meets it.
test('Sent back, it goes on through the one she aimed at, and a wall stops that too', () => {
  for (const wall of [null, 96]) { const { g, p, t } = line({ zs: [], wall }), far = [80, 90, 104].map((z) => { const o = still(g.addGiant(V(z - 60, 0, z), 0)), n = o.point('neckSpot', AT); o.pos.add(V(z - 60 - n.x, 60 - n.y, z - n.z)); o.prevPos.copy(o.pos); o.refresh(); return o; }); t.clear = () => true; Object.assign(p, { primed: false, slash: 0.05, cutHands: [true, true] });
    const log = go(g, 8, dir(far[0].point('neckSpot', AT).sub(AT))), k = kills(log); assert.deepEqual(far.map((o) => o.dead), [true, true, wall === null], log.map((e) => e.type).join()); assert.ok(k.every((e) => e.bonuses.parried === SCORE.parried)); assert.equal(k[1].bonuses.collateral, SCORE.collateral); }
});
