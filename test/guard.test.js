// A warrior with one hand at his neck fights on with the other. Mike: "When a warrior is guarding his neck, he should be able to move his other hand freely to try to grab you".
import test from 'node:test'; import assert from 'node:assert/strict';
import { city, fresh, V } from './help.js'; import { Game } from '../src/game.js'; import { Giant } from '../src/giant.js'; import { rng } from '../src/math.js';
const stage = (kind, deg, far, y) => {
  const g = fresh(V(0, 30, 60)), t = g.addGiant(V(0, 0, 0), 0, true), p = g.player, a = deg * Math.PI / 180, at = V(Math.sin(a) * far, y, -Math.cos(a) * far), h = p.hooks[0]; Object.assign(t, { helmet: false, alert: 100, angry: true, calling: 0, roam() {}, feel() {}, feelRope() {}, tryAttack: () => false, tryBite: () => false });
  if (kind === 'rope') { h.state = 'attached'; h.giant = t; Object.defineProperty(h, 'target', { get: () => t.point('chest').add(V(0, 0, -1)), set() {} }); } const step = () => { p.pos.copy(at); p.vel.set(0, 0, 0); t.tick(p, g.giants, 1 / 50); };
  t.coverNeck(9, p); for (let i = 0; i < 60; i++) step(); const s = t.freeHand(at.x < 0 ? 'L' : 'R'); t.attack = { kind, side: s, aim: t.in(kind === 'rope' ? t.ropeAt(p, s) : at), hit: false }; t.go('attack'); return { t, s, step }; };
for (const [kind, spots] of [['rope', [[0, 10, 10], [45, 11, 13], [-45, 12, 7], [20, 14, 9], [-20, 11, 12]]], ['grab', [[0, 5, 11], [20, 5, 12], [-20, 5, 12]]]]) for (const [deg, far, y] of spots) test(`${kind} from ${deg} degrees, ${far} m off and ${y} m up: his other hand stays at his neck till he has it`, () => {
  const { t, s, step } = stage(kind, deg, far, y); let caught = 0, was = t.hand(s), speed = 0, jerks = 0; const time = kind === 'rope' ? 1 : 1.8;
  for (let i = 0; i < time * 50 && t.state === 'attack' && !t.hauling; i++) { step(); if (t.hauling) { caught = t.t; break; } assert.ok(t.covered, `open at ${t.t.toFixed(2)} s`); assert.notEqual(t.cover.side, s); const now = t.hand(s), v = now.distanceTo(was) * 50; if (kind === 'rope' && !caught && Math.abs(v - speed) > 18) jerks++; speed = v; was = now; if (t.attack?.hit) caught ||= t.t; }
  if (kind === 'rope') { assert.ok(caught && caught < 0.65, `has the rope at ${caught}`); assert.ok(jerks < 2, `his hand jerks ${jerks} times`); }
});
// Mike: "it should be impossible for a warrior to cover with both hands at once."
test('Both hands are never at his neck at once, whatever she does round him and wherever her hook is', () => {
  let guarded = 0, taken = 0; for (const seed of [1, 2]) for (const R of [5, 9, 14]) for (const w of [0.5, 2]) for (const part of [null, 'neckSpot', 'chest', 'headTop']) {
    const g = new Game(city, { giants: false, seed }), p = g.player, h = p.hooks[0], t = new Giant(city, V(0, 0, 150), 0, rng(seed), false, 0, true); g.giants = [t]; t.warrior = true; t.often = 1; t.takesRopes = true; t.helmet = false; t.alert = 100; t.angry = true; t.feel = t.roam = () => {}; let a = 0;
    for (let i = 0; i < 400; i++) { a += w * 0.02 * (Math.sin(i / 50) < 0 ? -1 : 1); p.pos.set(t.pos.x + Math.sin(a) * R, 12 + 3 * Math.sin(i / 70), t.pos.z + Math.cos(a) * R); p.prevPos.copy(p.pos); p.vel.set(Math.cos(a) * R * w, 0, -Math.sin(a) * R * w); if (part && !h.caught) { h.state = 'attached'; h.giant = t; h.bone = 'chest'; h.target.copy(t.joints[part]); }
      if (i === 200) { t.helmet = true; t.breakHelmet(); } t.tick(p, [], 0.02); guarded += t.covered; taken += t.hauling; const n = t.throat, near = ['L', 'R'].filter((s) => Math.min(t.joints['wrist' + s].distanceTo(n), t.joints['fingers' + s].distanceTo(n)) < 2.7); assert.ok(near.length < 2, `${part}, ${R} m, ${w}, tick ${i}: ${t.state} ${t.attack?.kind}`); } }
  assert.ok(guarded > 4000, `${guarded}`); assert.ok(taken > 100, `${taken}`);
});
test('He guards on only some of your approaches, about a quarter of them, and fights with both arms on the rest', () => {
  let n = 0; for (let i = 0; i < 60; i++) { const g = new Game(city, { seed: i + 1, giants: false }), t = g.addGiant(V(0, 0, 0), 0, true), p = g.player; t.helmet = false; t.alert = 100; t.tryBite = t.tryAttack = () => false; t.roam = () => {}; for (let k = 0; k < 100 && !t.cover; k++) { p.pos.set(0, 11, 9); p.vel.set(0, 0, 0); t.alert = 100; t.tick(p, [], 0.02); } if (t.cover) n++; }
  assert.ok(n >= 7 && n <= 24, `${n} of 60`);
});
