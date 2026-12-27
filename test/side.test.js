import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, has, pass } from './help.js';

// Holds slash while flying at a giant's neck, passing dx to one side of it. Flying toward -Z, +X is on the right.
const hold = (dx, from = 1, ticks = 12, wobble = 0) => { const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), at = t.point('neckSpot'), p = g.player; t.roam = () => {}; p.reset(V(at.x - dx, at.y, at.z + 20)); p.vel.set(0, 2, -30); p.slashSide = from; const sides = []; for (let i = 0; i < ticks; i++) { if (wobble) p.vel.x = i % 2 ? wobble : -wobble; run(g, 1, () => ({ slash: true })); sides.push(p.slashSide); } return { g, p, t, sides }; };
test('The slash winds up on the side the neck will pass on', () => { for (const from of [1, -1]) { assert.equal(hold(3, from).p.slashSide, 1, 'neck on the right'); assert.equal(hold(-3, from).p.slashSide, -1, 'neck on the left'); } });
test('Drifting across counts, not just where the neck is now', () => { const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), at = t.point('neckSpot'), p = g.player; p.reset(V(at.x - 2, at.y, at.z + 20)); p.vel.set(10, 2, -28); run(g, 1, () => ({ slash: true })); assert.equal(p.slashSide, -1); });
test('With the neck straight ahead the side stays put', () => { for (const from of [1, -1]) assert.ok(hold(0, from, 14, 0.4).sides.every((s) => s === from)); });
test('With no giant near, the slash always goes from right to left', () => { for (const from of [1, -1]) { const g = fresh(V(0, 60, 200)), p = g.player; p.slashSide = from; run(g, 10, (i) => ({ slash: i < 5 })); assert.equal(p.slashSide, 1); } });
test('With the hook out only the left axe is free, and with nothing near it swings left to right', () => { for (const from of [1, -1]) { const g = fresh(V(0, 60, 200)), p = g.player; p.slashSide = from; p.free = (i) => i === 0; run(g, 10, (i) => ({ slash: i < 5 })); assert.equal(p.slashSide, -1); } });
test('A quick tap picks a side too, and it can’t change during the cut', () => { const { g, p, t } = hold(3, -1, 0); run(g, 1, () => ({ slashTap: true })); assert.equal(p.slashSide, 1); for (let i = 0; i < 12 && !p.attacking; i++) run(g, 1); assert.ok(p.attacking); p.pos.x = t.point('neckSpot').x + 4; run(g, 6, () => ({ slash: true })); assert.ok(p.attacking); assert.equal(p.slashSide, 1); });
test('Both sides reach equally far', () => { for (const d of [0.6, 1.2, 1.6]) assert.equal(has(pass({ dx: d }).log, 'kill'), has(pass({ dx: -d }).log, 'kill'), String(d)); });
test('With a hand coming for you, the slash winds up toward the hand', () => {
  let right = 0, n = 0; for (const x of [-2.5, 2.5]) { const g = fresh(V(x, 9, 79)), t = g.addGiant(V(0, 0, 85), 0), p = g.player, at = p.pos.clone(); t.alert = 100; for (let i = 0; i < 200 && !g.over && !p.grabbed; i++) { p.pos.copy(at); p.vel.set(0, 0.26, 0); run(g, 1, () => ({ slash: true })); const h = p.reachingHand(); if (h) { const across = h.sub(p.pos).x; if (Math.abs(across) > 0.4) { n++; if (Math.sign(across) === p.slashSide) right++; } } } }
  assert.ok(n > 10, `${n} frames`); assert.ok(right / n > 0.85, `${right} of ${n}`);
});
test('While you hold, the target stays on one spot instead of flipping to one barely nearer', () => {
  const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), p = g.player, neck = t.point('neckSpot'), heel = t.point('calfL'); t.roam = () => {}; const mid = neck.clone().lerp(heel, 0.5).add(V(0, 0, 6)), seen = new Set(); p.reset(mid);
  for (let i = 0; i < 40; i++) { p.pos.copy(mid).setY(mid.y + Math.sin(i / 2) * 0.8); p.vel.set(0, 0, 0); run(g, 1, () => ({ slash: true })); if (p.slashTarget) seen.add(p.slashTarget.part.slice(0, 4)); } assert.equal(seen.size, 1, [...seen].join());
  p.pos.copy(heel).add(V(0, 1, 2)); run(g, 1, () => ({ slash: true })); assert.match(p.slashTarget.part, /calf/);
});
