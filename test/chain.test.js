import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAIN, BURST, TICK } from '../src/config.js';
import { Clock } from '../src/clock.js';
import { V, fresh, run, has, FORWARD } from './help.js';

// What a neck kill sets up, and the heels.
const tap = (at) => (i) => (i === at || i === at + 4 ? ['w'] : i === at + 2 ? ['W'] : []);
const killed = (vel = V(6, -9, -30)) => { const g = fresh(V(0, 45, 200)), t = g.addGiant(V(0, 0, -200), 0), p = g.player; p.vel.copy(vel); g.killGiant(t, 30, 1); g.events.length = 0; return { g, p }; };
const LOOK = V(0.35, 0.25, -0.9).normalize(), across = (p, d) => p.vel.clone().addScaledVector(d, -p.vel.dot(d)).length();
test('For a moment after a kill a forward burst takes all her speed to where you look, and none is lost', () => {
  const { g, p } = killed(), had = p.speed; run(g, 5, (i) => ({ look: LOOK, y: 1, taps: tap(0)(i) })); assert.ok(across(p, LOOK) < 1, `${across(p, LOOK)} across`); assert.ok(p.ownSpeed > had + BURST.out.level - 3, `${had} to ${p.ownSpeed}`);
  const late = killed(), n = Math.ceil((CHAIN.slow * CHAIN.rate + CHAIN.grace) * 50) + 2; run(late.g, n + 5, (i) => ({ look: LOOK, y: 0, taps: tap(n)(i) })); assert.ok(across(late.p, LOOK) > across(p, LOOK) + 2, 'later on it turns her only most of the way');
});
test('A kill leaves her axes charged for a while, one slash uses it up', () => {
  const quick = (wait) => { const { g, p } = killed(); run(g, wait, () => ({})); const log = run(g, 1, () => ({ slash: true })); return [has(log, 'charged'), g, p]; };
  assert.ok(quick(5)[0]); assert.ok(quick(Math.floor(CHAIN.hot * 50) - 3)[0]); assert.ok(!quick(Math.ceil(CHAIN.hot * 50) + 3)[0]);
  const [, g, p] = quick(5); run(g, 40, () => ({})); assert.equal(p.hot, 0); assert.ok(!has(run(g, 2, () => ({ slash: true })), 'charged'));
});
// Sliding past a giant's heels at 34 m/s, `x` to the side of its middle.
const heels = (x, full, prep = () => {}) => { const g = fresh(V(x, 1.3, 130)), t = g.addGiant(V(0, 0, 85), 0), p = g.player; t.roam = () => {}; t.tryAttack = t.tryBite = () => false; prep(t); p.vel.set(0, 0, -34); let from = 0; const log = []; for (let i = 0; i < 200 && p.pos.z > 78; i++) { const d = p.pos.z - t.point('calfL').z, on = full ? d < full && d > 1.2 : d < 6.8 && (from ||= i) && i - from < 6; log.push(...run(g, 1, () => ({ slash: on, y: 1, look: FORWARD.clone() }))); } return { t, knees: log.filter((e) => e.type === 'knee') }; };
test('Any slash cuts a heel. A full charge between the legs cuts both, and it drops onto its hands', () => {
  const light = heels(0, false), full = heels(0, 24); assert.equal(light.knees.length, 1); assert.equal(light.t.downAs, null); assert.deepEqual(full.knees.map((e) => e.side).sort(), ['L', 'R']); assert.ok(full.knees.every((e) => e.both)); assert.equal(full.t.downAs, 'fours');
  assert.equal(heels(3, 24).knees.length, 1, 'only one in reach'); assert.equal(heels(3, 45).knees.length, 2, 'Supercharged reaches both from beside them');
});
test('On one knee, the other heel can be cut too, and it tips over', () => {
  const r = heels(3.4, 24, (t) => { t.hurtKnee('L'); t.injured.knee = 9; for (let i = 0; i < 100; i++) t.tick(null, []); }); assert.deepEqual(r.knees.map((e) => e.side), ['R']); assert.equal(r.t.downAs, 'sit');
});
// Flying between two giants standing shoulder to shoulder.
const between = (full, prep = () => {}) => {
  const g = fresh(V(0, 15.5, 115)), p = g.player, w = full ? 2.4 : 1.2, T = [-w, w].map((x) => { const t = g.addGiant(V(x, 0, 85), 0); t.roam = () => {}; t.tryAttack = t.tryBite = () => false; return t; }); prep(T, p); p.vel.set(0, 2, -30);
  const log = run(g, 60, () => ({ slash: full ? p.pos.z > 86 : p.pos.z > 87 && p.pos.z < 93 })); return { g, T, log, of: (type) => log.filter((e) => e.type === type) };
};
test('One swing cuts every giant in reach: a full charge kills two at once, the second one counting double', () => {
  const { g, T, of } = between(true), kills = of('kill'); assert.equal(kills.length, 2); assert.ok(T.every((t) => t.dead)); assert.deepEqual(kills.map((e) => [e.times, !!e.more]), [[1, false], [2, true]]); assert.equal(g.streak, 2); assert.equal(of('slash').length, 1);
});
test('A light swing chips both necks, and one that is chipped already dies', () => {
  const two = between(false); assert.equal(two.of('chip').length, 2); assert.ok(!two.T.some((t) => t.dead));
  const one = between(false, (T) => T[1].chip(T[1].point('neckSpot'))); assert.equal(one.of('chip').length, 1); assert.equal(one.of('kill').length, 1); assert.ok(one.T[1].dead && !one.T[0].dead);
});
// Mike: "longer slowmo".
test('The slow motion of a kill lasts 0.9 s, eases back to full speed, uses up under half that of the 5 second streak, and her next move ends it', () => {
  const c = new Clock(); let n = 0, now = 0; c.slow(CHAIN.slow, CHAIN.rate, CHAIN.ease); const pace = []; for (let i = 0; i < 54; i++) { now += 1 / 60; pace.push(c.pace); c.advance(1 / 60, now, () => n++); }
  assert.equal(CHAIN.slow, 0.9); assert.ok(c.slowed < 0.02, `${c.slowed} left`); assert.ok(Math.abs(n * TICK - CHAIN.lasts) < 0.04 && CHAIN.lasts < 0.5, `${n * TICK} s of the game`); assert.ok(pace.every((v, i) => !i || v >= pace[i - 1])); assert.ok(pace[30] === CHAIN.rate && pace.at(-1) > 0.9);
  for (const e of ['burst', 'fire', 'jump', 'walljump']) assert.ok(CHAIN.over.includes(e)); assert.ok(!CHAIN.over.includes('slash'), 'the next cut keeps it');
});
