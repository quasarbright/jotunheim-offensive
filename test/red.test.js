// Mike, 2026-12-27: "a perfectly timed supercharge like the red attack should just kill anything in one hit", "Same thing for attacks in Fury mode. And this goes for the whole body."
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, has, FORWARD } from './help.js';
import { SLASH } from '../src/config.js';

// Flies past a giant at a height, `side` meters to his right, from behind or the front, with a swing of this kind let go as she gets there.
const by = ({ kind = 'red', y = 8, side = 2.6, warrior = true, front = false, speed = 30, tough = false, from = 5 }) => {
  const g = fresh(V(side, y, 85 + (front ? -from : from))), t = g.addGiant(V(0, 0, 85), 0, warrior), p = g.player, way = front ? 1 : -1, look = V(0, 0, way); t.roam = () => {}; t.tryAttack = t.tryBite = () => false; t.tough = tough; g.world.gravity = 0; p.vel.set(0, 0, speed * way); p.lastVel.copy(p.vel);
  Object.assign(p, { primed: true, charged: true, super: true, wound: SLASH.super, heldSlash: true }); if (kind === 'red') p.perfect = 0.9; if (kind === 'berserk') { g.rush.on = true; g.rush.left = 1; p.endless = true; } run(g, 1, () => ({ slash: true, y: 1, look })); const red = g.slashTargets().filter((c) => c.now && c.giant === t).map((c) => c.part), log = run(g, 40, () => ({ y: 1, look })); return { g, t, log, red, dead: t.dead };
};
test('A red swing and any in Berserk kill in one hit wherever they land, armor and helmet or not, and the mark is red', () => {
  for (const kind of ['red', 'berserk']) for (const warrior of [true, false]) for (const front of [true, false]) for (const [y, side] of [[2.5, 1.9], [5, 1.9], [8, 2.2], [11, 2.4], [13, 2]]) { const r = by({ kind, y, side, warrior, front }), say = `${kind}, ${warrior ? 'warrior' : 'plain'}, ${front ? 'front' : 'back'}, ${y} m up`; assert.ok(r.dead, `${say}: he lives, red on ${r.red}`); assert.ok(r.red.length, `${say}: no red mark`); assert.equal(r.log.filter((e) => e.type === 'kill').length, 1); }
});
test('A plain Supercharge still has to go for the neck, and a boss keeps his own rules', () => { assert.ok(!by({ kind: 'blue', y: 8, side: 2.2 }).dead); for (const kind of ['red', 'berserk']) assert.ok(!by({ kind, y: 8, side: 2.2, tough: true }).dead); });
test('Out of reach of all of him it kills nothing, and nothing is red', () => { for (const kind of ['red', 'berserk']) { const r = by({ kind, y: 8, side: 9 }); assert.ok(!r.dead && !r.red.length); } });
test('The witch and the laser giant fall to it too', () => {
  for (const kind of ['red', 'berserk']) for (const who of ['addWitch', 'addStarer']) {
    const g = fresh(V(0, 40, 85)), p = g.player, t = who === 'addWitch' ? g.addWitch(V(0, 38, 70)) : g.addStarer({ at: V(0, 30, 70), yaw: 0, slope: 0.6 }); g.world.gravity = 0; if (who === 'addWitch') { t.here = 1; t.next('wait', 9); } t.stare = () => {}; const from = t.point('body', p.pos).add(V(2, 0, 5)); p.pos.copy(from); p.prevPos.copy(from); p.next?.copy(from); p.vel.set(0, 0, -30); p.lastVel.copy(p.vel);
    Object.assign(p, { primed: true, charged: true, super: true, wound: SLASH.super, heldSlash: true }); if (kind === 'red') p.perfect = 0.9; else { g.rush.on = true; g.rush.left = 1; p.endless = true; } const look = V(0, 0, -1); run(g, 1, () => ({ slash: true, y: 1, look })); run(g, 40, () => ({ y: 1, look })); assert.ok(t.dead, `${kind}, ${who}`);
  }
});
