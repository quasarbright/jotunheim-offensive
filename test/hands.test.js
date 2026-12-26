import test from 'node:test';
import assert from 'node:assert/strict';
import { SCORE, HANDS, SLASH } from '../src/config.js';
import { cutsNow } from '../src/game.js';
import { V, fresh, run, has, FORWARD } from './help.js';

// The hook comes out of her left wrist, and that hand can't swing its axe while the hook is out.
const at = (part, off, o = {}) => { const g = fresh(), t = g.addGiant(V(0, 0, 85), o.yaw || 0), p = g.player, spot = () => t.point(part).clone().add(off); t.roam = () => {}; p.reset(spot()); g.events.length = 0; return { g, t, p, spot }; };
// The hook caught by hand on a wall high above, so nothing else changes.
const rope = (p) => Object.assign(p.hooks[0], { state: 'attached', target: p.pos.clone().add(V(-6, 25, -6)), normal: V(0, 0, 1), giant: null, max: 60, length: 26 });
const swing = (c, hook, { hold = 4, letGo = 99, ticks = hold + 20 } = {}) => run(c.g, ticks, (i, p) => { p.pos.copy(c.spot()); p.vel.set(0, 0, 0); return { slash: i < hold, hooks: [hook && i < letGo], look: FORWARD.clone() }; });
const NECK = V(0, 0, 1.6), HEEL = V(0, 0.3, 1.2), FULL = Math.ceil(SLASH.charge * 50) + 2;
test('Only a full charge breaks a neck, on the hook or off it, and a quick slash chips it', () => { for (const on of [false, true]) { const c = at('neckSpot', NECK), d = at('neckSpot', NECK); if (on) { rope(c.p); rope(d.p); } assert.ok(has(swing(c, on, { hold: FULL }), 'kill')); const quick = swing(d, on); assert.ok(!has(quick, 'kill')); assert.ok(has(quick, 'chip')); } });
test('Charging never lets go of the hook, and throwing the hook never spends the charge', () => {
  const c = at('neckSpot', NECK); rope(c.p); const log = swing(c, true, { hold: FULL }); assert.ok(has(log, 'charged') && !has(log, 'release')); assert.ok(c.p.hooked, 'and a kill leaves a hook in a wall alone');
  const g = fresh(V(0, 20, 150)), p = g.player, look = V(-0.8, 0, -0.6); run(g, FULL, () => ({ slash: true, look })); assert.ok(has(run(g, 20, () => ({ slash: true, hooks: [true], look })), 'fire')); assert.ok(p.charged);
});
test('A hook in the giant you kill comes loose, and stays home until you press again', () => {
  const c = at('neckSpot', NECK); rope(c.p); const h = c.p.hooks[0]; Object.assign(h, { giant: c.t, bone: 'neck', local: c.t.toLocal('neck', h.target), localOut: c.t.toLocal('neck', h.target.clone().add(h.normal)), localTurn: c.t.turnOf('neck').invert().multiply(h.turn) });
  const log = run(c.g, FULL + 40, (i, p) => { if (!c.t.dead) { p.pos.copy(c.spot()); p.vel.set(0, 0, 0); } return { slash: i < FULL, hooks: [true], look: V(-0.8, 0, -0.6) }; }); assert.ok(has(log, 'kill') && has(log, 'release')); assert.ok(!has(log, 'fire'));
});
test('Letting go just before the charge fills still fills it', () => { const c = at('neckSpot', NECK); rope(c.p); assert.ok(has(swing(c, true, { hold: Math.ceil((SLASH.charge - SLASH.nearly) * 50) + 1 }), 'kill')); });
test('With the hook out, the left axe still cuts a leg, and the hook stays in', () => { const c = at('calfL', HEEL); rope(c.p); const log = swing(c, true); assert.ok(has(log, 'knee'), log.map((e) => e.type).join()); assert.ok(c.p.hooked); assert.ok(c.p.free(0) && !c.p.free(1)); });
test('With the hook out, a light slash chips a neck and the hook stays in', () => { const c = at('neckSpot', NECK); rope(c.p); const log = swing(c, true, { ticks: 30 }); assert.ok(!has(log, 'kill') && !has(log, 'miss')); assert.ok(has(log, 'chip')); assert.ok(c.p.hooked); });
test('A second light slash kills for the lowest rank and the plain 100, and a full charge on a chipped neck pays like any other', () => {
  const twice = (hold, prep = () => {}) => { const c = at('neckSpot', NECK); swing(c, false); assert.ok(c.t.chipped && !c.t.dead); prep(c); const e = swing(c, false, { hold }).find((x) => x.type === 'kill'); assert.ok(e); return e; };
  const light = twice(4), wild = twice(4, (c) => { c.t.blind = 5; }), full = twice(FULL), plain = swing(at('neckSpot', NECK), false, { hold: FULL }).find((x) => x.type === 'kill');
  for (const e of [light, wild]) { assert.ok(e.light); assert.equal(e.points, 100); assert.deepEqual(e.bonuses, {}); } assert.ok(!full.light); assert.equal(full.points, plain.points - SCORE.stealth); // the unhurt one never knew she was there
});
test('One slash never lands twice on a neck, a chip never heals, and it costs no speed', () => {
  const c = at('neckSpot', NECK), log = swing(c, false, { ticks: 60 }); assert.equal(log.filter((e) => e.type === 'chip').length, 1); c.t.hurtKnee('L'); c.t.hurtEyes(); c.p.reset(V(0, 60, 250)); run(c.g, 900); assert.ok(c.t.chipped);
  const fly = (chipped) => { const g = fresh(V(1.2, 13.4, 100)), t = g.addGiant(V(0, 0, 85), 0); t.roam = () => {}; g.player.vel.set(0, 1, -30); const l = run(g, 40, (i) => ({ slash: chipped && i < 15 })); return [l, g.player.speed]; }; const [hit, v] = fly(true), [, w] = fly(false); assert.ok(has(hit, 'chip')); assert.ok(v > w - 1.5, `${v} against ${w}`);
});
test('A giant with a chipped neck never turns its head, and bites only straight ahead', () => {
  const look = (chipped) => { const g = fresh(V(8, 13, 79)), t = g.addGiant(V(0, 0, 85), 0), p = g.player; t.roam = () => {}; if (chipped) t.chip(p.pos); t.alert = 100; let most = 0; for (let i = 0; i < 60; i++) { p.pos.set(8, 13, 79); p.vel.set(0, 0, 0); t.yaw = 0; run(g, 1); most = Math.max(most, Math.abs(t.pose.headYaw)); } return most; }; assert.ok(look(false) > 0.5); assert.ok(look(true) < 0.05);
  const bites = (chipped, x) => { const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), p = g.player, m = t.point('mouth'); if (chipped) t.chip(p.pos); t.alert = 100; p.reset(m.clone().add(V(x, 0, -2))); return t.tryBite(p); }; assert.ok(bites(false, 2.4)); assert.ok(!bites(true, 2.4)); assert.ok(bites(true, 0));
});
test('The ring on a neck never turns red with the hook out', () => { const c = at('neckSpot', NECK); rope(c.p); run(c.g, 10, (i, p) => { p.pos.copy(c.spot()); p.vel.set(0, 0, 0); return { hooks: [true], slash: true }; }); assert.ok(!cutsNow({ part: 'neckSpot', point: c.t.point('neckSpot') }, c.p)); assert.ok(cutsNow({ part: 'eyes', point: c.p.pos.clone() }, c.p)); });
test('A swing on the hook winds up on the right when there is nothing near', () => { const g = fresh(V(0, 60, 200)), p = g.player; p.slashSide = -1; rope(p); run(g, 3, () => ({ slash: true, hooks: [true] })); assert.equal(p.slashSide, 1); });
test('The free hand can cut the hand that reaches for you, and the rope holds', () => {
  const g = fresh(V(0, 11, 78)), t = g.addGiant(V(0, 0, 85), 0), p = g.player; t.alert = 100; let cut = false;
  for (let n = 0; n < 300 && !cut && !g.over && !p.grabbed; n++) { p.pos.set(0, 11, 78); p.vel.set(0, 0, 0); rope(p); const h = t.activeHand; cut = has(run(g, 1, () => ({ hooks: [true], look: V(0, 0, 1), slash: !(h && t.hand(h).distanceTo(p.pos) < 4.2) })), 'evade'); }
  assert.ok(cut); assert.ok(p.hooked); run(g, 45, () => ({ hooks: [true] })); assert.ok(p.hooked);
});
test('A hook pressed in the middle of a swing waits for the swing, then fires', () => {
  const g = fresh(V(0, 20, 150)), log = run(g, 40, (i) => ({ slash: i < 10, hooks: [i > 10], look: V(-0.3, -0.05, -1).normalize() })), fired = log.find((e) => e.type === 'fire')?.i ?? -1, cut = log.find((e) => e.type === 'slash').i; assert.ok(fired >= 0 && (fired - cut) / 50 >= HANDS.busy - 0.021 && (fired - cut) / 50 < HANDS.busy + 0.05, `slash ${cut}, fire ${fired}`);
});
test('On a touch screen a slice lets go of the hook, and a charged one breaks the neck', () => { const c = at('neckSpot', NECK); rope(c.p); const log = run(c.g, FULL + 16, (i, p) => { p.pos.copy(c.spot()); p.vel.set(0, 0, 0); return { slash: i < FULL, hooks: [i < FULL], cutDrops: true }; }); assert.ok(has(log, 'kill')); assert.ok(!c.p.hooked); });
test('Her arm stays a hook after a throw until she swings, then stays an axe until she throws, and nothing waits for it', () => {
  const g = fresh(V(0, 20, 150)), p = g.player, shapes = []; assert.equal(p.form, 'axe');
  const plan = (i) => ({ hooks: [i >= 5 && i < 40 || i >= 160 && i < 190], slash: i >= 100 && i < 102, look: V(-0.8, 0, -0.6) }), log = run(g, 230, (i) => { shapes.push(p.form); return plan(i); });
  const at = (type, n = 0) => log.filter((e) => e.type === type)[n]; assert.equal(shapes[99], 'hook', 'it closed by itself'); assert.equal(shapes[159], 'axe'); assert.equal(shapes[225], 'hook');
  assert.equal(log.filter((e) => e.type === 'reshape').length, 3); assert.ok(at('fire') && at('fire', 1) && at('slash'));
  const twin = fresh(V(0, 20, 150)); twin.player.reshape = () => {}; const other = run(twin, 230, plan), only = (l) => l.filter((e) => e.type === 'slash' || e.type === 'fire').map((e) => e.type + (e.tick ?? e.i ?? '')); assert.deepEqual(only(log), only(other));
  assert.ok(p.pos.distanceTo(twin.player.pos) < 1e-9);
});
