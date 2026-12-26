import { BUILDS } from '../src/giant.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { SLASH } from '../src/config.js';
import { cutsNow } from '../src/game.js';
import { V, fresh, run, has } from './help.js';

// Every cut has a wind-up, and holding it to the full makes the cut bigger.
const TICK = 1 / 50, air = () => { const g = fresh(V(0, 60, 200)); g.events.length = 0; return g; };
const slashAt = (keys, n = 60) => { const g = air(); return run(g, n, (i) => ({ ...keys(i) })).filter((e) => ['ready', 'charged', 'slash'].includes(e.type)).map((e) => [e.type, e.i]); };
test('A tap always swings, after the whole wind-up and never before', () => { for (const keys of [(i) => ({ slashTap: i === 5 }), (i) => ({ slash: i === 5 }), (i) => ({ slash: i >= 5 && i < 9 })]) { const log = slashAt(keys); assert.deepEqual(log.map((e) => e[0]), ['ready', 'slash']); const took = (log[1][1] - log[0][1]) * TICK; assert.ok(took >= SLASH.windup - 1e-6 && took < SLASH.windup + 0.03, `${took}`); } });
test('Once wound up, the swing starts the moment you let go', () => { const log = slashAt((i) => ({ slash: i >= 5 && i < 20 })); assert.equal(log.find((e) => e[0] === 'slash')[1], 20); });
test('Tapping over and over swings again and again, each with its own wind-up', () => { const log = slashAt(() => ({ slashTap: true }), 150).filter((e) => e[0] === 'slash').map((e) => e[1]); assert.ok(log.length >= 4, log.join()); for (let i = 1; i < log.length; i++) assert.ok((log[i] - log[i - 1]) * TICK >= SLASH.windup + SLASH.releaseTime - 1e-6); });
test('A full hold charges once, and the next cut starts from nothing', () => {
  const log = slashAt((i) => ({ slash: i < 60 || i > 62 && i < 90 || i > 92 && i < 104 }), 140); assert.equal(log.filter((e) => e[0] === 'charged').length, 1, JSON.stringify(log)); assert.ok(Math.abs(log.find((e) => e[0] === 'charged')[1] * TICK - SLASH.charge) < 0.03);
});
test('Being knocked down or caught loses the wind-up and the charge', () => { const g = air(), p = g.player, t = g.addGiant(V(0, 0, 85), 0); run(g, 40, () => ({ slash: true })); assert.ok(p.charged); g.knock('kick', t, V(1, 0, 1)); run(g, 2, () => ({ slash: true })); assert.ok(!p.charged && !p.primed); assert.equal(p.reach, 1); });
test('The charge builds while the hooks are out', () => { const g = air(), p = g.player; for (const h of p.hooks) Object.assign(h, { state: 'attached', target: p.pos.clone().add(V(0, 25, -6)), giant: null, max: 60, length: 26 }); const log = run(g, 30, () => ({ slash: true, hooks: [true] })); assert.ok(has(log, 'charged')); });
// Hangs in one place beside a part, further out than a plain cut reaches.
const beside = (part, off, hold) => { const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), p = g.player, at = t.point(part).add(off); t.roam = () => {}; t.tryBite = t.tryAttack = () => false; p.reset(at); g.events.length = 0; let red = false; const log = run(g, hold + 25, (i) => { p.pos.copy(at); p.vel.set(0, 0, 0); if (i === hold - 1 && p.slashTarget) red = cutsNow(p.slashTarget, p); return { slash: i < hold, look: t.point(part).sub(at).normalize() }; }); return { log, red }; };
for (const [part, off, event] of [['neckSpot', V(0, 0.2, 2.95), 'kill'], ['eyes', V(0, 0.2, -2.2), 'eyes']]) test(`A charged cut reaches ${part === 'neckSpot' ? 'a neck' : 'eyes'} a plain one can’t, and the ring agrees`, () => {
  const plain = beside(part, off, 15), full = beside(part, off, 32); assert.ok(!has(plain.log, event), 'plain'); assert.ok(!plain.red); assert.ok(has(full.log, event), `charged ${full.log.map((e) => e.type)}`); assert.ok(full.red);
});
test('A charge doesn’t make giants catch you from further away', () => { const far = (slash) => { let n = 0; for (let k = 0; k < 6; k++) { const g = fresh(V(0, 9 + k * 0.4, 78)), t = g.addGiant(V(0, 0, 85), 0), p = g.player; t.alert = 100; for (let i = 0; i < 200 && !p.grabbed && !g.over; i++) { p.pos.set(0, 9 + k * 0.4, 78); p.vel.set(0, 0, 0); run(g, 1, () => ({ slash, look: V(0, 0, 1) })); n++; } } return n; }; assert.equal(far(true), far(false)); });
test('A tap just after the hand starts to come still cuts it, though the swing has a wind-up', () => {
  for (let lag = BUILDS.wide ? 16 : 14; lag <= 24; lag += 2) { const g = fresh(V(0, 10, 78)), t = g.addGiant(V(0, 0, 85), 0), p = g.player; t.alert = 100; let s = -1, cut = false; for (let i = 0; i < 250 && !cut && !p.grabbed; i++) { p.pos.set(0, 10, 78); p.vel.set(0, 0, 0); if (s < 0 && t.reaching) s = i; cut = has(run(g, 1, () => ({ slashTap: s >= 0 && i === s + lag, look: V(0, 0, 1) })), 'evade'); } assert.ok(cut, `${lag * 20} ms`); }
});

// Knee slides, from a landing at speed.
const slide = (x, ticks, slash) => { const g = fresh(V(x, 2.2, 114)), t = g.addGiant(V(0, 0, 85), 0), p = g.player, seen = []; t.roam = () => {}; p.vel.set(0, -5, -34); const log = run(g, ticks, (i) => { seen.push({ z: p.pos.z, sliding: p.sliding, cross: p.slice.cross, turn: p.forward.x, on: p.primed || p.attacking }); return { y: 1, slash: slash(i, p, t), look: V(0, -0.1, -0.995) }; }); return { g, t, p, log, seen }; };
test('Sliding straight at something you get the cross slice, and beside you a side slice', () => {
  const ahead = slide(0, 30, (i) => i > 12); assert.ok(ahead.p.sliding && ahead.p.slice.cross > 0.95, String(ahead.p.slice.cross));
  for (const x of [3.1, -3.1]) { const by = slide(x, 60, (i, p, t) => i > 12 && p.pos.z > t.point('calfL').z + 0.4); assert.ok(has(by.log, 'knee'), String(x)); assert.ok(by.p.slice.cross < 0.4, `${x}: ${by.p.slice.cross}`); assert.equal(by.p.slashSide, -Math.sign(x)); assert.ok(by.seen.every((s) => !s.sliding || !s.on || Math.abs(s.turn) < Math.sin((SLASH.slideTurn + 2) * Math.PI / 180)), 'the body turns too far'); }
});
test('A slice in a slide doesn’t steer or slow it', () => { const a = slide(6, 40, () => false), b = slide(6, 40, (i) => i > 12 && i < 26); assert.ok(a.p.pos.distanceTo(b.p.pos) < 0.01, `${a.p.pos.distanceTo(b.p.pos)}`); });
