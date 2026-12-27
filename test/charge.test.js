import { BUILDS } from '../src/giant.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAIN, SLASH, SCORE, FOCUS } from '../src/config.js';
import { cutsNow, gradeKill } from '../src/game.js';
import { V, fresh, run, has } from './help.js';

// Every cut has a wind-up, and holding it to the full makes the cut bigger.
const TICK = 1 / 50, air = () => { const g = fresh(V(0, 60, 200)); g.events.length = 0; return g; };
const slashAt = (keys, n = 60) => { const g = air(); return run(g, n, (i) => ({ ...keys(i) })).filter((e) => ['ready', 'charged', 'slash'].includes(e.type)).map((e) => [e.type, e.i]); };
test('A tap always swings, after the whole wind-up and never before', () => { for (const keys of [(i) => ({ slashTap: i === 5 }), (i) => ({ slash: i === 5 }), (i) => ({ slash: i >= 5 && i < 9 })]) { const log = slashAt(keys); assert.deepEqual(log.map((e) => e[0]), ['ready', 'slash']); const took = (log[1][1] - log[0][1]) * TICK; assert.ok(took >= SLASH.windup - 1e-6 && took < SLASH.windup + 0.03, `${took}`); } });
test('Once wound up, the swing starts the moment you let go', () => { const log = slashAt((i) => ({ slash: i >= 5 && i < 20 })); assert.equal(log.find((e) => e[0] === 'slash')[1], 20); });
test('Tapping over and over swings again and again, each with its own wind-up', () => { const log = slashAt(() => ({ slashTap: true }), 150).filter((e) => e[0] === 'slash').map((e) => e[1]); assert.ok(log.length >= 4, log.join()); for (let i = 1; i < log.length; i++) assert.ok((log[i] - log[i - 1]) * TICK >= SLASH.windup + SLASH.releaseTime - 1e-6); });
test('A full hold charges once, and the next cut starts from nothing', () => {
  const log = slashAt((i) => ({ slash: i < 60 || i > 62 && i < 78 || i > 92 && i < 104 }), 140); assert.equal(log.filter((e) => e[0] === 'charged').length, 1, JSON.stringify(log)); assert.ok(Math.abs(log.find((e) => e[0] === 'charged')[1] * TICK - SLASH.charge) < 0.03);
});
test('Being knocked down or caught loses the wind-up and the charge', () => { const g = air(), p = g.player, t = g.addGiant(V(0, 0, 85), 0); run(g, 40, () => ({ slash: true })); assert.ok(p.charged); g.knock('kick', t, V(1, 0, 1)); run(g, 2, () => ({ slash: true })); assert.ok(!p.charged && !p.primed); assert.equal(p.reach, 1); });
test('The charge builds while the hooks are out', () => { const g = air(), p = g.player; for (const h of p.hooks) Object.assign(h, { state: 'attached', target: p.pos.clone().add(V(0, 25, -6)), giant: null, max: 60, length: 26 }); const log = run(g, 30, () => ({ slash: true, hooks: [true] })); assert.ok(has(log, 'charged')); });
// Hangs in one place beside a part, further out than a plain cut reaches.
const beside = (part, off, hold) => { const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), p = g.player, at = t.point(part).add(off); t.roam = () => {}; t.tryBite = t.tryAttack = () => false; if (part === 'eyes') t.covers = () => true; /* chin down, so the eyes are all there is */ p.reset(at); g.events.length = 0; let red = false; const log = run(g, hold + 25, (i) => { p.pos.copy(at); p.vel.set(0, 0, 0); if (i === hold - 1 && p.slashTarget) red = cutsNow(p.slashTarget, p); return { slash: i < hold, look: t.point(part).sub(at).normalize() }; }); return { log, red }; };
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

// Mike: "add another level of charge only possible when a charge starts and stays unhooked for its duration".
const hook = (p, on) => Object.assign(p.hooks[0], on ? { state: 'attached', target: p.pos.clone().add(V(0, 25, -6)), giant: null, max: 60, length: 26, normal: V(0, 1, 0) } : { state: 'idle' });
const blueAt = (hooked, n = 80) => { const g = air(), p = g.player, log = run(g, n, (i) => { const on = hooked(i, p); if (on !== undefined) hook(p, on); return { slash: true, hooks: [p.hooks[0].state === 'attached'], look: V(0, 1, 0) }; }); return { g, p, at: log.find((e) => e.type === 'supercharged')?.i, log }; };
test('Held 1.2 seconds with no hook out, a slash is Supercharged, once, and stays it until the swing is over', () => {
  const { g, p, at, log } = blueAt(() => {}); assert.ok(Math.abs(at * TICK - SLASH.super) < 0.05, `${at}`); assert.equal(log.filter((e) => e.type === 'supercharged').length, 1); assert.ok(p.super && p.superAt === 1);
  let during = true; run(g, 10, () => { during &&= p.super; return {}; }); assert.ok(during && p.super && p.attacking); run(g, 20); assert.ok(!p.super && p.superAt === 0);
});
test('A hook at any moment of it keeps it to a full charge, also after it turned blue', () => {
  for (const f of [(i) => (i === 0 ? true : i === 12 ? false : undefined), (i) => (i === 10 ? true : i === 14 ? false : undefined), (i) => (i === 50 ? true : i === 54 ? false : undefined)]) { const { p, at } = blueAt(f); assert.equal(at, undefined); assert.ok(p.charged && !p.super); }
  const { p, at } = blueAt((i) => (i === 65 ? true : i === 70 ? false : undefined)); assert.ok(at && !p.super && p.superAt === 0 && p.charged);
  const g = air(), q = g.player; run(g, 40, (i) => { if (i === 20) q.hooks[0].state = 'flying'; if (i === 21) q.hooks[0].state = 'returning'; return { slash: true, look: V(0, 1, 0) }; }); assert.ok(!q.solo); // a miss counts too
});
test('In Focus a slash starts charged, and holding it as long as a normal charge takes, by her own clock, makes it Supercharged', () => { const g = air(), p = g.player; p.slowed = 1; const log = run(g, 60, () => ({ slash: true })), at = log.find((e) => e.type === 'supercharged').i; assert.equal(log.find((e) => e.type === 'charged').i, 0); assert.ok(Math.abs(at * TICK / FOCUS.rate - SLASH.charge) < 0.1, `${at}`); });
test('A Supercharged kill pays 300 more for each giant', () => {
  const pay = (o) => gradeKill({ speed: 40, off: 0.5, ...o }), a = pay({}), b = pay({ charged: true }); assert.equal(b.points - a.points, SCORE.super); assert.equal(b.bonuses.super, 300); assert.equal(a.great, b.great); 
  const full = beside('neckSpot', V(0, 0.2, 2.3), 32), blue = beside('neckSpot', V(0, 0.2, 2.3), 70), kill = (r) => r.log.find((e) => e.type === 'kill'); assert.ok(!kill(full).super && !kill(full).bonuses.super); assert.ok(kill(blue).super && kill(blue).bonuses.super === 300);
});
// Mike: "supercharge should have even more range".
for (const [part, off, event] of [['neckSpot', V(0, 0.3, 4), 'kill'], ['eyes', V(0, 0.3, -3), 'eyes'], ['calfR', V(2.6, 0, 0.4), 'knee']]) test(`Supercharged reaches ${part} from where a full charge can’t, and the ring agrees`, () => {
  const full = beside(part, off, 32), blue = beside(part, off, 70); assert.ok(!has(full.log, event) && !full.red, 'full charge'); assert.ok(has(blue.log, event), `blue ${blue.log.map((e) => e.type)}`); assert.ok(blue.red); assert.equal(blueAt(() => {}).p.reach, SLASH.biggest);
});

test('Slash pressed at any moment of hooking, reeling in, landing and sliding charges at once, and one pressed during a cut counts from the press', () => {
  for (const drop of [0, 25]) for (let k = 0; k < 75; k += 3) { const g = fresh(V(0, 9, 120)), p = g.player, to = V(0, 1.5, 60); p.vel.set(0, -4 - drop, -28); let at = null; run(g, k + 27, (i) => { if (p.charged && at === null) at = i; return { look: i < 40 ? to.clone().sub(p.pos).normalize() : V(0, 0, -1), y: 1, reel: true, stop: false, hooks: [i > 1 && i < 40], slash: i >= k }; }); assert.ok(at !== null && at - k <= 26, `pressed at ${k}, falling at ${drop}: ${at}`); }
  for (const late of [2, 8, 14]) { const g = fresh(V(0, 40, 120)), p = g.player; run(g, 12, (i) => ({ slash: i < 10 })); assert.ok(p.attacking); run(g, late); let n = 0; run(g, 40, () => { if (!p.charged) n++; return { slash: true }; }); assert.ok(n <= 27, `${late} into the cut: ${n}`); }
});

// Mike: "post double kill should supercharge briefly instead of regular charge".
const after = (n, hooked = false) => { const g = air(), p = g.player; for (let i = 0; i < n; i++) { const t = g.addGiant(V(0, 0, -200), 0); if (i === n - 1 && hooked) hook(p, true); g.swing = { full: true, held: true }; g.killGiant(t, 30, 1); } return { g, p }; };
test('From the second kill in a row on, the charge a kill leaves her with is Supercharged, in its Focus or saved for later', () => {
  const one = after(1); run(one.g, 5); assert.ok(one.p.hot > 0 && !one.p.super);
  for (const n of [2, 3]) { const { g, p } = after(n), log = run(g, 5); assert.equal(log.filter((e) => e.type === 'supercharged').length, 1); assert.ok(p.super && p.superAt === 1); run(g, 25, () => ({ slash: true })); assert.ok(p.super && p.reach === SLASH.biggest); run(g, 3); assert.ok(p.attacking && p.blue && p.reach === SLASH.biggest); run(g, 60); assert.ok(!p.super && !p.hot); }
  const { g, p } = after(2); run(g, 60); assert.ok(p.focusSaved && !p.super && p.superAt === 0); run(g, 2, () => ({ slash: true })); assert.ok(!p.charged); run(g, 25, () => ({ slash: true })); assert.ok(p.super && !p.focusSaved);
});
test('With a hook out it stays a plain charge, and throwing one drops it to that', () => {
  const held = after(2, true); run(held.g, 3, () => ({ hooks: [true] })); assert.ok(held.p.hot > 0 && !held.p.super);
  const { g, p } = after(2); run(g, 3); assert.ok(p.super); hook(p, true); run(g, 3, () => ({ hooks: [true], slash: true })); assert.ok(p.charged && !p.super);
});
test('The swing that makes the double pays as the swing it was', () => {
  const g = air(), p = g.player, T = [0, 1, 2].map(() => g.addGiant(V(0, 0, -200), 0)); run(g, 32, () => ({ slash: true })); run(g, 2); assert.ok(p.attacking && p.heavy); g.events.length = 0; for (const t of T) g.killGiant(t, 30, 1); run(g, 1, () => ({})); assert.ok(p.super && !p.blue && p.reach === SLASH.bigger); void g;
});
