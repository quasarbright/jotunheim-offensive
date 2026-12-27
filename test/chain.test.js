import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAIN, FOCUS, BURST, TICK } from '../src/config.js';
import { focusTime } from '../src/focus.js';
import { Clock } from '../src/clock.js';
import { V, fresh, run, has, FORWARD } from './help.js';

// What a neck kill sets up, and the heels.
const tap = (at) => (i) => (i === at || i === at + 4 ? ['w'] : i === at + 2 ? ['W'] : []);
const killed = (vel = V(6, -9, -30)) => { const g = fresh(V(0, 45, 200)), t = g.addGiant(V(0, 0, -200), 0), p = g.player; p.vel.copy(vel); g.swing = { full: true, held: true }; g.killGiant(t, 30, 1); g.events.length = 0; return { g, p }; };
const LOOK = V(0.35, 0.25, -0.9).normalize(), across = (p, d) => p.vel.clone().addScaledVector(d, -p.vel.dot(d)).length();
test('For a moment after a kill a forward burst takes all her speed to where you look, and none is lost', () => {
  const { g, p } = killed(), had = p.speed; run(g, 5, (i) => ({ look: LOOK, y: 1, taps: tap(0)(i) })); assert.ok(across(p, LOOK) < 1, `${across(p, LOOK)} across`); assert.ok(p.ownSpeed > had + BURST.out.level - 3, `${had} to ${p.ownSpeed}`);
  const late = killed(), n = Math.ceil((FOCUS.lasts(FOCUS.span(30)) + FOCUS.grace) * 50) + 3; run(late.g, n + 5, (i) => ({ look: LOOK, y: 0, taps: tap(n)(i) })); assert.ok(across(late.p, LOOK) < 2, `later on a double tap goes there too: ${across(late.p, LOOK)}`);
});
test('In Focus every slash is charged at once, and after it none is', () => {
  const quick = (wait) => { const { g, p } = killed(); run(g, wait, () => ({})); const log = run(g, 1, () => ({ slash: true })); return [has(log, 'charged'), g, p]; };
  const long = Math.round(FOCUS.lasts(FOCUS.span(30)) * 50); assert.ok(quick(5)[0]); assert.ok(quick(long - 3)[0]); assert.ok(!quick(long + 3)[0]);
  const [, g, p] = quick(5); run(g, 40, () => ({})); assert.equal(p.hot, 0); assert.ok(!p.focusSaved); assert.ok(!has(run(g, 2, () => ({ slash: true })), 'charged'));
});
// Sliding past a giant's heels at 34 m/s, `x` to the side of its middle.
const heels = (x, full, prep = () => {}) => { const g = fresh(V(x, 1.3, 130)), t = g.addGiant(V(0, 0, 85), 0), p = g.player; t.roam = () => {}; t.tryAttack = t.tryBite = () => false; prep(t); p.vel.set(0, 0, -34); let from = 0; const log = []; for (let i = 0; i < 200 && p.pos.z > 78; i++) { const d = p.pos.z - t.point('calfL').z, on = full ? d < full && d > 1.2 : d < 6.8 && (from ||= i) && i - from < 6; log.push(...run(g, 1, () => ({ slash: on, y: 1, look: FORWARD.clone() }))); } return { t, knees: log.filter((e) => e.type === 'knee') }; };
test('Any slash cuts a heel. A full charge between the legs cuts both, and it sits down', () => {
  const light = heels(0, false), full = heels(0, 24); assert.equal(light.knees.length, 1); assert.equal(light.t.downAs, null); assert.deepEqual(full.knees.map((e) => e.side).sort(), ['L', 'R']); assert.ok(full.knees.every((e) => e.both)); assert.equal(full.t.downAs, 'sit');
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
test('A light swing between two necks chips one of them and leaves the other', () => {
  const two = between(false); assert.equal(two.of('chip').length, 1); assert.ok(!two.T.some((t) => t.dead));
  const one = between(false, (T) => T.forEach((t) => t.chip(t.point('neckSpot')))); assert.equal(one.of('kill').length, 1); assert.equal(one.T.filter((t) => t.dead).length, 1);
});
// Mike: "super slowmo duration should scale with airspeed", "slowmo ends on focus burst but resumes on focus charge attack until slowmo expires or the attack ends".
test('Focus lasts longer the faster she went in, and longer still for a jump at low speed', () => {
  assert.deepEqual([10, 20, 45, 70, 90].map((v) => +FOCUS.span(v).toFixed(2)), [1, 1, 1.75, 2.5, 2.5]); assert.equal(FOCUS.span(20, 'jump'), 1.6); assert.equal(FOCUS.span(70, 'jump'), 2.5);
  for (const v of [30, 60]) { const { p } = killed(V(0, 0, -v)); assert.equal(p.focus.how, 'followup'); assert.ok(p.focus.speed > 0 && p.focus.left > 0); }
  const c = new Clock(); let n = 0, now = 0; c.slow(1.4, FOCUS.rate, FOCUS.ease); const pace = []; for (let i = 0; i < 84; i++) { now += 1 / 60; pace.push(c.pace); c.advance(1 / 60, now, () => n++); }
  assert.ok(c.slowed < 0.02 && Math.abs(n * TICK - FOCUS.lasts(1.4)) < 0.05, `${c.slowed} left, ${n * TICK} s of the game`); assert.ok(pace.every((v, i) => !i || v >= pace[i - 1])); assert.ok(pace[30] === FOCUS.rate && pace.at(-1) > 0.9);
});
test('A burst in Focus brings time back at once, the charged attack slows it again, the end of the swing leaves it slow, and a hook ends it', () => {
  const c = new Clock(), say = (type, more) => focusTime({ type, ...more }, c), wait = (s) => { for (let i = 0; i < s * 60; i++) c.advance(1 / 60, Infinity, () => {}); };
  say('strike'); assert.ok(c.pace === CHAIN.rate); say('focus', { how: 'followup', time: 1 }); wait(0.3); say('burst'); assert.equal(c.pace, 1); wait(1); say('focuscut'); assert.ok(c.pace === FOCUS.rate && Math.abs(c.slowed - FOCUS.attack) < 0.03, `${c.slowed}`); say('slashed'); assert.equal(c.pace, FOCUS.rate); say('fire'); assert.equal(c.pace, 1);
  say('focus', { how: 'jump', time: 1 }); say('walljump'); say('focuscut'); wait(FOCUS.attack - 0.2); assert.ok(c.pace > FOCUS.rate); wait(0.3); assert.equal(c.pace, 1); say('focus', { how: 'jump', time: 1 }); say('fire'); assert.equal(c.pace, 1);
});
test('She is in Focus until she uses it, and the slash after it says so', () => {
  const { g, p } = killed(); run(g, 3); assert.ok(p.focusing('followup')); run(g, 1, () => ({ taps: ['w'] })); assert.equal(p.focus, null); assert.ok(p.dash.focus && p.after.by === 'followup'); assert.ok(p.focusSaved); const log = run(g, 50, (i) => ({ slash: i < 14 })); assert.ok(has(log, 'focuscut') && has(log, 'slashed') && !p.focusSaved);
});
test('A Follow-Up is as fast after bumping into the giant as without it', () => {
  const go = (slow) => { const { g, p } = killed(V(0, 0, -45)); if (slow) p.vel.setLength(12); run(g, 1, () => ({ look: LOOK, taps: ['w'] })); return p.speed; }; assert.ok(go(true) > 45); 
});
test('Any burst goes straight through a dead giant, and one still standing stops her', () => {
  for (const key of ['w', 'a']) for (const dead of [true, false]) { const g = fresh(V(0, 11, 92)), t = g.addGiant(V(0, 0, 85), 0), p = g.player; t.roam = () => {}; t.tryAttack = t.tryBite = () => false; if (dead) { t.kill(); t.rank = 'iced'; } p.vel.set(0, 0, -30); const look = key === 'w' ? V(0, 0, -1) : V(1, 0, 0); run(g, 5, (i) => ({ look, taps: [[key], [key.toUpperCase()], [key]][i] || [] })); run(g, 12, () => ({ look })); assert.equal(p.pos.z < 82, dead, `${key} ${dead} ${p.pos.z}`); }
});
