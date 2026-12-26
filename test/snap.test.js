// The small snap that pulls a hook onto a giant.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, input, city } from './help.js';
import { steady, unpack } from '../src/record.js';
import { rightOf } from '../src/math.js';

// Looks at a giant from behind, `off` degrees to the side of a spot on it, and says what the hooks aim at.
function look(spot, off, { o = {}, from = V(0, 16, 115), prep = () => {} } = {}) {
  const g = fresh(from), t = g.addGiant(V(0, 0, 85), 0), p = g.player; t.roam = () => {}; t.alert = 0; prep(t); p.vel.set(0, 0, 0); const to = spot(t).sub(p.pos).normalize(), l = to.clone().addScaledVector(rightOf(to), Math.tan(off * Math.PI / 180)).normalize();
  g.tick(input(p, { look: l, snap: true, ...o })); return { t, p, aim: p.aim[0], both: p.aim };
}
const neckSpot = (t) => t.point('neckSpot');
test('Aiming close to a neck snaps the hook to the neck', () => { for (const off of [-3, 0, 3]) { const { t, both } = look(neckSpot, off); for (const a of both) { assert.equal(a.giant, t); assert.ok(a.snapped && a.point.distanceTo(neckSpot(t)) < 1.3, `${off}: ${a.point.distanceTo(neckSpot(t))}`); } } });
test('Aiming just off a giant’s side snaps to its body, and well off it does not', () => {
  const edge = (t) => t.point('pelvis'); let first = null, last = null; for (let off = 0; off < 14; off += 0.25) { const { t, aim, both } = look(edge, off); if (aim.giant === t) { last = off; if (both[0].snapped) first ??= off; } } const plain = Array.from({ length: 56 }, (_, i) => i / 4).filter((off) => { const { t, aim } = look(edge, off, { o: { snap: false } }); return aim.giant === t; }).pop();
  assert.ok(last - plain >= 1 && last - plain <= 4, `snaps from ${first}, holds to ${last} degrees, without it ${plain}`);
});
test('From the front a hook never snaps to the neck, only from behind or beside', () => {
  for (const [from, want] of [[V(0, 16, 55), false], [V(12, 16, 62), false], [V(0, 16, 115), true], [V(11, 16, 95), true]]) { const { t, aim } = look(neckSpot, 1, { from }); assert.equal(!!aim.snapped && aim.point.distanceTo(neckSpot(t)) < 1.6, want, `${from.toArray()}`); }
});
test('With the setting off, or a dead giant, nothing snaps', () => { assert.ok(!look(neckSpot, 3, { o: { snap: false } }).aim.snapped); assert.ok(!look(neckSpot, 3, { prep: (t) => t.kill() }).aim.snapped); });
test('It never snaps to a giant behind a wall, or to one far behind the wall you are aiming at', () => {
  let blocked = 0; const g = fresh(V(0, 5, 120)), p = g.player; for (const n of city.nodes) { g.giants.length = 0; p.reset(V(0, 5, 120)); const t = g.addGiant(V(n.x, 0, n.z), 0), d = t.point('neckSpot').sub(p.pos); if (d.length() > 70 || !city.world.blocked(p.pos, t.point('neckSpot'))) continue; g.tick(input(p, { look: d.normalize(), snap: true })); const h = p.aim[0]; blocked++; if (h.giant) assert.ok(!city.world.blocked(p.pos, h.point.clone().lerp(p.pos, 0.02))); } assert.ok(blocked > 3, `${blocked}`);
});
test('A recorded run keeps the snap setting', () => { for (const snap of [true, false]) assert.equal(unpack(steady({ ...input({ pos: V() }), snap }).numbers).snap, snap); });
// Mike: "if you have a weak reel-in ... by the time you get there, gravity has like pulled you down too much to the point where you miss. So you want a strong reel so that you end up still getting to your target."
test('A hook in the neck takes you to it, from near and far, level, from the ground and from above', async () => {
  const { Game } = await import('../src/game.js'), { city, input } = await import('./help.js'), { V } = await import('../src/math.js');
  for (const far of [15, 45, 68]) for (const up of [0, -99, 12]) { const g = new Game(city, { seed: 7, giants: false }), t = g.addGiant(V(0, 0, 60), 0), p = g.player, n = t.point('neckSpot').clone(), y = Math.max(1.03, n.y + up); t.roam = () => {}; p.reset(V(n.x, y, n.z).addScaledVector(t.forward, -Math.sqrt(far ** 2 - (y - n.y) ** 2))); let near = 99, drop = 0;
    for (let i = 0; i < 200; i++) { t.alert = 0; const at = t.point('neckSpot'); g.tick(input(p, { hooks: [true], reel: true, look: at.clone().sub(p.pos).normalize() })); const d = p.pos.distanceTo(t.point('neckSpot')); if (d < near) { near = d; drop = p.pos.y - t.point('neckSpot').y; } } assert.ok(near < 1 && drop > -0.6, `${far} m, ${up}: ${near.toFixed(1)} off, ${drop.toFixed(1)} high`); }
});
