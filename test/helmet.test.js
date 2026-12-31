// A warrior's helmet covers his neck: the first cut only breaks it, and then the neck can be cut like any other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, charge, has } from './help.js';

const above = (warrior) => { const g = fresh(V(0, 20, 30)), t = g.addGiant(V(0, 0, 0), 0, warrior); t.roam = () => {}; t.tryAttack = t.tryBite = () => false; t.feel = () => {}; return [g, t]; };
const cut = (g, t, hits = 2) => { charge(g.player); g.swing = { ...g.swing, hits, both: hits > 1, near: 9 }; t.contact = 0; g.events.length = 0; g.cut(t, 'neckSpot', 30); return g.events.slice(); };

test('The first cut on a warrior’s neck breaks his helmet, and the second kills him', () => {
  const [g, t] = above(true); assert.ok(t.helmet); let log = cut(g, t); assert.ok(has(log, 'helmet') && !has(log, 'kill') && !t.dead && !t.helmet); assert.ok(t.contact > 0, 'one swing can’t do both'); log = cut(g, t); assert.ok(has(log, 'kill') && t.dead);
});
test('A giant with no helmet dies from the first', () => {
  for (const hits of [1, 2]) { const [g, t] = above(false); assert.ok(!t.helmet && has(cut(g, t, hits), 'kill')); }
});
test('With both feet and both hands gone he drops onto his back, one hand back props him up, and he only stands with all four', () => {
  const g = fresh(V(0, 1.03, 40)), t = g.addGiant(V(0, 0, 0)); t.roam = () => {}; t.tryBite = () => false; t.tryAttack = () => false; t.hurtKnee('both'); run(g, 100); assert.equal(t.downAs, 'sit');
  g.cutHand(t, 'L'); assert.equal(t.downAs, 'sit'); run(g, 160); g.cutHand(t, 'R'); assert.equal(t.downAs, 'back'); run(g, 120);
  assert.ok(t.local.neckSpot.y < 2.5 && t.local.pelvis.y < 2, 'flat on the ground'); assert.ok(t.local.eyes.y > t.local.neck.y + 0.5, 'face up');
  while (t.injured.L > 0) { assert.equal(t.downAs, 'back'); run(g, 1); } run(g, 100); assert.equal(t.downAs, 'sit', 'propped on the hand that came back'); assert.ok(t.injured.R > 0 && t.state === 'kneel' && t.local.neck.y > 4);
  assert.ok(t.hurtKnee('L') && t.footless.L, 'a foot that grew back comes off again'); run(g, 420); assert.equal(t.downAs, null); assert.ok(t.state !== 'rise' && !t.severed.L && !t.severed.R && !t.footless.L && !t.footless.R);
});
test('On his back his head follows her from side to side, unless his neck is chipped', () => {
  for (const chipped of [false, true]) { const g = fresh(V(20, 1.03, 0)), t = g.addGiant(V(0, 0, 0)); t.roam = () => {}; t.tryBite = () => false; t.tryAttack = () => false; t.hurtKnee('both'); run(g, 100); g.cutHand(t, 'L'); g.cutHand(t, 'R'); t.chipped = chipped; t.alert = 99; run(g, 150); assert.equal(Math.abs(t.pose.headTurn) > 0.3, !chipped, `turned ${t.pose.headTurn}`); }
});
const hit = (g, t, part, { full = false, blue = false } = {}) => { charge(g.player); g.swing = { ...g.swing, full: full || blue, blue, near: 9 }; t.contact = 0; g.events.length = 0; g.cut(t, part, 30); return g.events.slice(); };
test('Leg armor breaks first: he flinches out of a stomp and stays up, and the next cut takes the foot', () => {
  const [g, t] = above(true); t.attack = { kind: 'stomp', side: 'L', aim: V(0, 0, -3), spot: V(0, 0, -3), hit: false }; t.go('attack'); let log = hit(g, t, 'calfL');
  assert.ok(has(log, 'armor') && !has(log, 'knee')); assert.ok(!t.down && t.state !== 'attack' && t.ouch && !t.armor.legL && t.armor.legR); run(g, 60); assert.ok(!t.ouch && !t.down);
  log = hit(g, t, 'calfL'); assert.ok(has(log, 'knee') && t.down && t.footless.L);
});
test('Arm armor breaks first: the hand is still there and works again right away, and it never gets its armor back', () => {
  const [g, t] = above(true); g.swing = { near: 9 }; g.cutHand(t, 'L'); assert.ok(!t.armor.armL && t.injured.L <= 0 && !t.severed.L); assert.ok(t.clock.attack < 1); t.contact = 0; g.cutHand(t, 'L'); assert.ok(t.injured.L > 0 && t.severed.L); t.injured.L = 0.01; run(g, 60); assert.ok(!t.severed.L && !t.armor.armL);
});
test('A helmet covers his eyes, and a giant that isn’t a warrior wears no armor', () => {
  let [g, t] = above(true), log = hit(g, t, 'eyes'); assert.ok(has(log, 'helmet') && !has(log, 'eyes') && t.blind <= 0); assert.ok(has(hit(g, t, 'eyes'), 'eyes'));
  [g, t] = above(false); assert.ok(Object.values(t.armor).every((x) => !x)); assert.ok(has(hit(g, t, 'calfL'), 'knee'));
});
// Mike: "if his hand is in between you and the neck, the attack should hit the hand instead of the neck", from the front too.
const guarded = (from) => { const g = fresh(), t = g.addGiant(V(0, 0, 85), 0, true), p = g.player; t.helmet = false; t.alert = 100; t.tryAttack = t.tryBite = () => false; t.roam = () => {}; const n = t.point('neckSpot'), at = n.clone().add(from); run(g, 45, () => { p.pos.copy(at); p.vel.set(0, 0, 0); return { look: n.clone().sub(at).normalize() }; }); return { g, t, p, n, at }; };
const flyIn = (c, full) => { const { g, t, p } = c, to = t.point('neckSpot', p.pos).sub(p.pos).normalize(); p.vel.copy(to).multiplyScalar(24); if (full) charge(p); let shown = null, go = false; return { log: run(g, 45, (i) => { const m = g.slashTargets()[0]; if (!go) { shown = m && m.part; go = i > 6 && !!(m && m.now); } return { look: to, slash: !go }; }), shown }; };
test('A bare neck is guarded on the side she’s on, back or front, and the hand takes the cut there, as the mark shows', () => {
  for (const [x, z] of [[0.3, 9], [6, 6], [-6, 6], [0, -9]]) for (const full of [true, false]) { const c = guarded(V(x, 0, z)); assert.ok(c.t.guards(c.p.pos), `${x},${z}: open`); assert.equal(c.t.cover.front, z < 0); const { log, shown } = flyIn(c, full); assert.match(shown, /^hand/, `${x},${z}: ${shown}`); assert.ok(log.some((e) => e.type === 'armor' || e.type === 'evade'), `${x},${z} ${full}: ${log.map((e) => e.type).join()}`); assert.ok(!c.t.dead); }
});
test('From the side his hand isn’t on, a full charge takes the head', () => {
  const c = guarded(V(0, 0, 9)); c.p.pos.copy(c.n).add(V(0, 0, -9)); assert.ok(!c.t.guards(c.p.pos)); const { log, shown } = flyIn(c, true); assert.equal(shown, 'neckSpot'); assert.ok(c.t.dead, log.map((e) => e.type).join());
});
// Mike: a slash with both axes counts as two hits, one axe as one.
test('A piece of armor takes two hits: one slash with both axes, or two with one, and the first of those says it held', () => {
  const [g, t] = above(true); let log = cut(g, t, 1); assert.ok(has(log, 'armorhit') && !has(log, 'helmet') && t.helmet); log = cut(g, t, 1); assert.ok(has(log, 'helmet') && !t.helmet && !t.dead); assert.ok(has(cut(g, t, 1), 'kill'));
  const [h, u] = above(true); assert.ok(has(cut(h, u, 2), 'helmet') && !u.dead);
});
