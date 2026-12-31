// A warrior with one hand at his neck fights on with the other. Mike: "When a warrior is guarding his neck, he should be able to move his other hand freely to try to grab you".
import test from 'node:test'; import assert from 'node:assert/strict';
import { fresh, V } from './help.js';
const stage = (kind, deg, far, y) => {
  const g = fresh(V(0, 30, 60)), t = g.addGiant(V(0, 0, 0), 0, true), p = g.player, a = deg * Math.PI / 180, at = V(Math.sin(a) * far, y, -Math.cos(a) * far), h = p.hooks[0]; Object.assign(t, { helmet: false, alert: 100, angry: true, calling: 0, roam() {}, feel() {}, feelRope() {}, tryAttack: () => false, tryBite: () => false });
  if (kind === 'rope') { h.state = 'attached'; h.giant = t; Object.defineProperty(h, 'target', { get: () => t.point('chest').add(V(0, 0, -1)), set() {} }); } const step = () => { p.pos.copy(at); p.vel.set(0, 0, 0); t.tick(p, g.giants, 1 / 50); };
  t.coverNeck(9, p); for (let i = 0; i < 60; i++) step(); const s = t.freeHand(at.x < 0 ? 'L' : 'R'); t.attack = { kind, side: s, aim: t.in(kind === 'rope' ? t.ropeAt(p, s) : at), hit: false }; t.go('attack'); return { t, s, step }; };
for (const [kind, spots] of [['rope', [[0, 10, 10], [45, 11, 13], [-45, 12, 7], [20, 14, 9], [-20, 11, 12]]], ['grab', [[0, 5, 11], [20, 5, 12], [-20, 5, 12]]]]) for (const [deg, far, y] of spots) test(`${kind} from ${deg} degrees, ${far} m off and ${y} m up: his other hand never leaves his neck`, () => {
  const { t, s, step } = stage(kind, deg, far, y); let caught = 0, was = t.hand(s), speed = 0, jerks = 0; const time = kind === 'rope' ? 1 : 1.8;
  for (let i = 0; i < time * 50 && t.state === 'attack'; i++) { step(); assert.ok(t.covered, `open at ${t.t.toFixed(2)} s`); assert.notEqual(t.cover.side, s); const now = t.hand(s), v = now.distanceTo(was) * 50; if (kind === 'rope' && !caught && Math.abs(v - speed) > 18) jerks++; speed = v; was = now; if (t.attack?.hit) caught ||= t.t; }
  if (kind === 'rope') { assert.ok(caught && caught < 0.65, `has the rope at ${caught}`); assert.ok(jerks < 2, `his hand jerks ${jerks} times`); }
});
