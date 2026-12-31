// The ice valkyrie: she rides at your speed, cries out, charges, and a slash takes the horse from under her. Then she comes on foot, and her neck ends it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, input } from './help.js';
import { Valkyrie } from '../src/valkyrie.js';
import { HEARTS, HEX, RIDE, SCORE, TICK } from '../src/config.js';
import { dir, flat, rng } from '../src/math.js';

const OPEN = V(0, 60, 60), NORTH = V(0, 0, -1); // over the roofs, with nothing in the way
const met = (pos = OPEN, off = V(0, 0, -48)) => { const g = fresh(pos.clone()), t = g.addValkyrie(pos.clone().add(off)); g.events.length = 0; t.left = 0; return { g, t, p: g.player }; };
// Runs `n` steps, or till `done`. `move(p, i)` puts her somewhere first, and gives her speed.
const play = ({ g, p }, n, { done = () => false, move = () => {}, keys = {} } = {}) => { const log = []; for (let i = 0; i < n && !done(log); i++) { move(p, i); g.tick(input(p, keys)); log.push(...g.events.map((e) => ({ ...e, at: i }))); g.events.length = 0; } return log; };
const still = (at) => (p) => { if (p.stun) return; p.pos.copy(at); p.prevPos.copy(at); p.vel.set(0, 0, 0); }, flying = (vel) => (p) => { if (p.stun) return; p.vel.copy(vel); }, saw = (k) => (log) => log.some((e) => e.type === k);
const swing = (p, both = true) => { p.primed = false; p.slash = 0.05; p.cutHands = [true, both]; };
const onFoot = (at, off) => { const g = fresh(at.clone()), t = g.addValkyrie(at.clone().add(off).setY(0)); t.mounted = false; t.thrown = false; t.pos.y = t.prevPos.y = 0; t.next('hunt', 0); t.shift(); g.events.length = 0; return { g, t, p: g.player }; };
const STREET = V(0, 1.03, 170);

test('She cries out right before she charges, and the spear costs a heart', () => {
  const m = met(), log = play(m, 500, { move: still(OPEN), done: saw('stun') }), at = (k) => log.find((e) => e.type === k)?.at; assert.ok(at('battlecry') >= 0, 'no cry'); assert.ok(Math.abs((at('charge') - at('battlecry')) * TICK - RIDE.cry) < 0.05); assert.ok(at('stun') > at('charge')); assert.equal(m.g.hearts, HEARTS.full - HEARTS.spear); assert.ok(m.p.stun);
});
test('However fast you fly, she gets in front of you, and the charge takes as long', () => {
  const times = []; for (const speed of [0, 25, 45, 70]) { const m = met(V(0, 60, 200), V(0, 0, -90)), log = play(m, 700, { move: (p) => { if (p.stun) return; if (p.pos.z < -100) p.pos.z = p.prevPos.z = p.pos.z; p.pos.y = 60; p.vel.set(0, 0, -speed); if (p.pos.z < -150) { const back = V(0, 0, 350); for (const v of [p.pos, p.prevPos, m.t.pos, m.t.prevPos]) v.add(back); } }, done: saw('stun') }), at = (k) => log.find((e) => e.type === k)?.at; assert.ok(at('stun'), `she never got to you at ${speed}`); times.push((at('stun') - at('charge')) * TICK); }
  assert.ok(Math.max(...times) - Math.min(...times) < 0.35 && Math.min(...times) > 0.35, times.join());
});
test('Turning hard in the last moment gets you out of its way, and turning early does not', () => {
  const run = (when) => { const m = met(); let gone = false; const log = play(m, 500, { move: (p) => { if (p.stun) return; const t = m.t, due = t.stage === 'charge' ? (p.pos.distanceTo(t.hand) - 2.45 * RIDE.size) / RIDE.close : 9; if (due < when) gone = true; if (!gone) still(OPEN)(p); else p.vel.set(30, 0, 0); }, done: (l) => saw('stun')(l) || m.t.stage === 'away' }); return saw('stun')(log); };
  assert.equal(run(RIDE.lock - 0.02), false, 'a late turn should be clear of it'); assert.equal(run(0.65), true, 'she follows an early one');
});
test('A slash in time with the spear knocks her off, costs nothing and kills nobody', () => {
  for (const both of [true, false]) { const m = met(), log = play(m, 500, { move: (p) => { still(OPEN)(p); if (m.t.stage === 'charge' && !(p.slash > 0) && (p.pos.distanceTo(m.t.hand) - 2.45 * RIDE.size) / RIDE.close < 0.1) swing(p, both); }, done: saw('unhorse') }), e = log.find((q) => q.type === 'unhorse'); assert.ok(e, 'she stayed on'); assert.ok(e.parried && log.some((q) => q.type === 'parry')); assert.equal(m.g.hearts, HEARTS.full); assert.equal(m.g.kills, 0); assert.ok(!m.t.dead && !m.t.mounted); assert.ok(m.g.score > 0); }
});
// Mike: "The horse is just like a one-hit kill thing, like the small witch."
test('One slash anywhere on the horse breaks it, and she lives', () => {
  for (const off of [V(0, 1, 2.6), V(3.5, 4.2, 0), V(0, 3, -2.2)]) { const m = met(); m.t.next('ride', 99); m.t.soar = () => {}; const at = m.t.pos.clone().add(off.clone()).add(dir(off).multiplyScalar(1.2)); play(m, 12, { move: (p, i) => { still(at)(p); if (i === 1) swing(p); } }); assert.ok(!m.t.mounted, `missed at ${off.toArray()}`); assert.ok(!m.t.dead); assert.equal(m.g.kills, 0); }
});
test('Off the horse she falls to the snow, lies there, and lies longer after a parry', () => {
  const down = [false, true].map((parried) => { const m = met(V(0, 40, 170), V(0, 0, -20)); m.t.unseat(V(0, 0, 0), parried); let n = 0; play(m, 600, { move: still(V(0, 60, 170)), done: () => { if (m.t.stage === 'down') n++; return m.t.stage === 'hunt'; } }); assert.equal(m.t.stage, 'hunt'); assert.ok(m.t.pos.y < 30); return n * TICK; }); assert.ok(down[1] > down[0] + 1, down.join());
});
test('On foot she runs at you, slower, cries out, charges, and it costs a heart', () => {
  assert.ok(RIDE.rush < RIDE.close); const m = onFoot(STREET, V(0, 0, -45)), log = play(m, 700, { move: still(STREET), done: saw('stun') }), at = (k) => log.find((e) => e.type === k)?.at; assert.ok(at('battlecry') < at('charge') && at('charge') < at('stun')); assert.equal(m.g.hearts, HEARTS.full - HEARTS.spear); assert.ok(m.t.pos.y < 1.5);
});
test('A slash in time with it throws her on her back', () => {
  const m = onFoot(STREET, V(0, 0, -28)), log = play(m, 400, { move: (p) => { still(STREET)(p); if (m.t.stage === 'rush' && !(p.slash > 0) && m.t.comes(p).due < 0.1) swing(p); }, done: saw('parry') }); assert.ok(saw('parry')(log)); assert.equal(m.g.hearts, HEARTS.full); play(m, 60, { move: still(V(0, 30, 170)) }); assert.equal(m.t.stage, 'down');
});
test('Her neck ends it, and it says Valkyrie', () => {
  const m = onFoot(STREET, V(0, 0, -20)); m.t.next('down', 9); let at; const log = play(m, 14, { move: (p, i) => { at = m.t.point('neckSpot').clone().add(V(1.4, 0.3, 0)); still(at)(p); if (i === 1) swing(p); } }), e = log.find((q) => q.type === 'kill'); assert.ok(e && m.t.dead); assert.equal(e.bonuses.ride, SCORE.ride); assert.ok(!e.bonuses.hex); assert.equal(m.g.kills, 1);
});
test('The swing that breaks the horse never takes her neck too', () => { const m = met(); m.t.next('ride', 99); m.t.soar = () => {}; const at = m.t.pos.clone().add(V(0, 5.2, 1)); play(m, 14, { move: (p, i) => { still(at)(p); if (i === 1) swing(p); m.t.vel.set(0, 0, 0); } }); assert.ok(!m.t.mounted && !m.t.dead); });
test('A dash goes through the spear, and she never charges at someone who is down', () => {
  const m = met(); play(m, 500, { move: (p) => { still(OPEN)(p); if (m.t.charging) p.safeUntil = p.time + 0.1; }, done: () => m.t.stage === 'away' }); assert.equal(m.g.hearts, HEARTS.full);
  const o = met(); play(o, 100, { move: (p) => { still(OPEN)(p); p.stun = { kind: 'kick', t: 0, time: 9, down: true, air: 0 }; } }); assert.ok(!o.t.casting);
});
test('A hook in her brings on the charge, and on her way out of one you catch her', () => {
  const held = (m) => Object.create(m.p, { hooks: { value: [{ state: 'attached', giant: m.t }] } }), m = met(); m.t.left = 9; m.p.pos.copy(OPEN); for (let i = 0; i < 3; i++) m.t.tick(held(m), []); assert.ok(m.t.casting);
  const o = met(); o.t.next('away', 1); o.t.vel.set(0, 0, -50); for (let i = 0; i < 80; i++) o.t.tick(held(o), []); assert.equal(o.t.stage, 'away'); assert.ok(o.t.vel.length() < RIDE.towed * 1.3, String(o.t.vel.length()));
});
test('She waits her turn: never with a spell on its way, and the witch waits for her', () => {
  const m = met(), w = m.g.addWitch(OPEN.clone().add(V(20, 0, -50))); w.here = 1; w.next('gather', 1); play(m, 60, { move: still(OPEN) }); assert.ok(!m.t.casting, 'she charged with a spell coming'); w.kill(); play(m, 200, { move: still(OPEN), done: () => m.t.casting }); assert.ok(m.t.casting); const v = m.g.addWitch(OPEN.clone().add(V(-20, 0, -50))); m.g.takeTurns(); assert.ok(v.heldOff);
});
test('They turn up after a few kills where you are looking, and leave the witches their places', () => {
  const g = fresh(OPEN.clone()); g.look = NORTH.clone(); g.kills = 2; for (let i = 0; i < 400; i++) g.muster(); assert.equal(g.giants.length, 0); g.kills = 3; g.rideIn = 0; for (let i = 0; i < 3000; i++) g.muster(); assert.equal(g.giants.filter((t) => t.rides).length, 1); assert.ok(dir(flat(g.giants[0].pos.clone().sub(OPEN))).dot(NORTH) > 0.8); g.kills = 8; g.hexIn = 0; g.conjure(); assert.equal(g.giants.filter((t) => !t.rides).length, 1); assert.equal(HEX.come[1][0], 8);
});
// Whatever she's doing, she never ends up inside a house.
test('Over a real run through the town she stays out of the walls', () => {
  const r = rng(3); let bad = 0, n = 0; for (let run = 0; run < 4; run++) { const m = met(V(0, 20, 150 - 60 * run), V(10, 10, -50)), way = V(); play(m, 1500, { move: (p, i) => { if (i % 60 === 0) way.set(r() - 0.5, 0, r() - 0.5).normalize().multiplyScalar(40); if (!p.stun) { p.vel.copy(way); if (p.pos.y < 14) p.vel.y = 9; } if (i === 700 && m.t.mounted) m.t.unseat(V(), false); const c = m.t.pos.clone().setY(m.t.pos.y + 2.4); n++; let out = false; city.world.collideSphere(c, 0.3, () => { out = true; }); if (out) bad++; assert.ok(Number.isFinite(m.t.pos.x + m.t.pos.y + m.t.pos.z)); } }); } assert.ok(bad < n * 0.02, `${bad} of ${n} steps inside something`);
});
test('Two of them never cry out together, even on the same step', () => {
  const m = met(), b = m.g.addValkyrie(OPEN.clone().add(V(8, 0, -46))); for (const t of [m.t, b]) { t.left = 0; t.seen = 9; } let both = 0; play(m, 400, { move: (p) => { still(OPEN)(p); if (m.t.casting && b.casting) both++; } }); assert.equal(both, 0);
});
test('From the cry on, where her spear is counts as a threat, and a glint says when a slash would meet it', () => {
  const m = met(), log = play(m, 500, { move: (p) => { still(OPEN)(p); assert.equal(!!m.t.threat, m.t.casting); }, done: saw('stun') }), at = (k) => log.find((e) => e.type === k)?.at; assert.ok(at('parryready') > at('charge') && at('parryready') < at('stun')); assert.equal(m.t.stage, 'away', 'she stays on top of you');
});
test('The run ends in her words when her spear takes the last heart', () => {
  const m = met(); m.g.hearts = 1; const log = play(m, 900, { move: still(OPEN), done: saw('dead') }), e = log.find((q) => q.type === 'dead'); assert.equal(e.how, 'speared'); assert.equal(m.g.over.how, 'beaten');
});
test('On foot she charges however near you stand, with her cry first', () => {
  for (const d of [1.5, 2.5, 4, 6, 7, 9]) { const m = onFoot(STREET, V(0, 0, -d)), log = play(m, 400, { move: still(STREET), done: saw('speared') }), at = (k) => log.find((e) => e.type === k)?.at; assert.ok(at('speared') !== undefined, `never from ${d} m`); assert.ok((at('speared') - at('battlecry')) * TICK > RIDE.yell - 0.05, `no warning at ${d} m`); }
});
