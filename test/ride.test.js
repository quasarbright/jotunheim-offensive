// The ice valkyrie: she rides at your speed, cries out, charges, and and one slash anywhere on her kills her. One on the horse alone breaks it, and then she comes on foot. Meeting her spear stuns her.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, input } from './help.js';
import { Valkyrie, parrySpear } from '../src/valkyrie.js';
import { HEARTS, HEX, RIDE, SCORE, TICK } from '../src/config.js';
import { dir, flat, rng } from '../src/math.js';
import { MOVES } from '../src/moves.js';
import { bonusLines, killName } from '../src/hud.js';
import { diedAs } from '../src/effects.js';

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
// Mike: "Parry in the sky should also just stun her. So she just like reels back a little bit and then you can go in for the kill."
const meet = (p, m) => { if (m.t.charging && !(p.slash > 0) && m.t.comes(p).due < 0.1) swing(p); };
test('A slash in time with the spear stuns her, riding or on foot, costs nothing, and does nothing else', () => {
  for (const foot of [false, true]) { const m = foot ? onFoot(STREET, V(0, 0, -28)) : met(), at = foot ? STREET : OPEN, log = play(m, 500, { move: (p) => { still(at)(p); meet(p, m); }, done: saw('parry') }); assert.ok(saw('parry')(log), 'never met'); log.push(...play(m, 20, { move: still(at) })); assert.ok(!saw('unhorse')(log) && !saw('kill')(log) && !saw('speared')(log), log.map((e) => e.type).join()); assert.equal(m.t.stage, 'reel'); assert.equal(m.t.mounted, !foot); assert.equal(m.g.hearts, HEARTS.full); const from = m.t.pos.distanceTo(at); play(m, 40, { move: still(at) }); const far = m.t.pos.distanceTo(at); assert.ok(far > from && far < 16, `${far} m off`); play(m, 60, { move: still(at) }); assert.notEqual(m.t.stage, 'reel'); }
});
test('While she reels, one slash ends it', () => { for (const foot of [false, true]) { const m = foot ? onFoot(STREET, V(0, 0, -20)) : met(); m.t.way = V(0, 0, 1); m.t.reel(m.p); play(m, 25, { move: still(foot ? STREET : OPEN) }); assert.equal(m.t.stage, 'reel'); const log = play(m, 14, { move: (p, i) => { still(m.t.nearest(p.pos).at.clone().add(V(0, 0.3, 1)))(p); if (i === 1) swing(p); } }); assert.ok(m.t.dead, `foot ${foot}`); assert.ok(saw('kill')(log)); } });
// Mike: "don't give her any weak spots. Make her a one-shot slice in half kind of character."
const STATES = { ride: (t) => t.next('ride', 99), cry: (t) => t.next('cry', 9), away: (t) => t.next('away', 9), charge: (t) => t.next('charge', 9), reel: (t, p) => { t.reel(p); }, hunt: (t) => t.next('hunt', 9), rush: (t) => t.next('rush', 9), down: (t) => { t.dazed = 1; t.next('down', 9); }, 'foot reel': (t, p) => { t.reel(p); } };
test('Wherever a slash touches her or her horse, from any side and whatever she is doing, it does something, and on her it always kills', () => {
  let n = 0; const bad = [], seen = { kill: 0, unhorse: 0 };
  for (const k in STATES) { const foot = ['hunt', 'rush', 'down', 'foot reel'].includes(k), parts = (foot ? onFoot(STREET, V(0, 0, -20)) : met()).t.capsules().length;
    for (let c = 0; c < parts; c++) for (const way of [V(1, 0, 0), V(-1, 0, 0), V(0, 0, 1), V(0, 0, -1), V(0, 1, 0), V(0, -1, 0)]) {
      const m = foot ? onFoot(STREET, V(0, 0, -20)) : met(), { t, p } = m; STATES[k](t, p); for (let i = 0; i < 30; i++) { t.tick(null, []); if (!foot && k !== 'reel') { t.vel.set(0, 0, 0); } } t.tick = () => { t.contact = 0; t.prevPos.copy(t.pos); if (t.dead) return; t.shift(); }; const s = t.capsules()[c]; if (!s) continue; const at = s.a.clone().lerp(s.b, 0.5).addScaledVector(way, s.r + 0.7); if (at.y < 0.6) continue; n++; const own = t.nearest(at).horse, look = way.clone().negate(), log = [];
      for (let i = 0; i < 14; i++) { still(at)(p); if (i === 1) swing(p); p.input = null; m.g.tick(input(p, { look: Math.abs(look.y) > 0.9 ? V(0.1, look.y, 0).normalize() : look })); log.push(...m.g.events.map((e) => e.type)); m.g.events.length = 0; }
      const did = log.includes('kill') ? 'kill' : log.includes('unhorse') ? 'unhorse' : log.includes('parry') ? 'parry' : null; if (!did || !own && did !== 'kill' && did !== 'parry' || did === 'parry' && !t.charging || log.includes('dull')) bad.push(`${k} ${c} ${way.toArray()} ${did}`); else seen[did] = (seen[did] || 0) + 1; } }
  assert.equal(bad.length, 0, `${bad.length} of ${n}: ${bad.slice(0, 6).join(' | ')}`); assert.ok(seen.unhorse > 20 && seen.kill > 100, JSON.stringify(seen));
});
test('Flying past her or her horse at any speed, one swing that gets there is never wasted', () => {
  const r = rng(5); let wasted = 0, n = 0, kills = 0; for (let k = 0; k < 150; k++) { const m = met(), { g, t, p } = m, v = 15 + r() * 55, a = r() * 6.28, way = V(Math.cos(a), (r() - 0.5) * 0.6, Math.sin(a)).normalize(); t.next('ride', 99); t.soar = () => {}; for (let i = 0; i < 5; i++) t.tick(null, []); const c = t.capsules()[Math.floor(r() * t.capsules().length)], to = c.a.clone().lerp(c.b, r()).addScaledVector(V(-way.z, 0, way.x).normalize(), (r() < 0.5 ? -1 : 1) * (c.r + 0.6)), log = []; p.pos.copy(to).addScaledVector(way, -v * 0.12); p.prevPos.copy(p.pos); swing(p);
    for (let i = 0; i < 20; i++) { p.vel.copy(way).multiplyScalar(v); g.tick(input(p, { look: way })); log.push(...g.events.map((e) => e.type)); g.events.length = 0; } n++; if (log.includes('kill')) kills++; if (!log.includes('kill') && !log.includes('unhorse') || log.includes('dull')) wasted++; }
  assert.equal(wasted, 0, `${wasted} of ${n}`); assert.ok(kills > n * 0.3 && kills < n, `${kills} kills of ${n}`);
});
// Mike: "it should be a little bit easier to dodge the attack. Like, her tracking is a little bit too good".
test('In the sky a dash to the side in the last half second gets you clear, and flying straight on never does', () => {
  for (const v of [0, 25, 45]) for (const side of [1, -1]) for (const when of [0.5, 0.4, 0.3, 0.2, 0]) { const m = met(V(0, 60, 120)); let gone = 0; const log = play(m, 500, { move: (p) => { const t = m.t, due = t.stage === 'charge' ? (p.pos.distanceTo(t.hand) - 2.45 * RIDE.size) / RIDE.close : 9; if (!p.stun) p.vel.set(due < when || gone ? 16 * side : 0, 0, -v); if (due < when) gone = 1; }, done: (l) => saw('speared')(l) || m.t.stage === 'away' }); assert.equal(saw('speared')(log), !when, `${v} m/s, ${when} s before`); }
});
test('After a parry a dash or a hook at her gets there while she still reels', () => {
  for (const v of [0, 20, 40]) for (const how of ['dash', 'hook']) { const m = met(V(0, 60, 120)), { g, t, p } = m; let n = -1; for (let i = 0; i < 700 && !t.dead && (n < 0 || t.stage === 'reel'); i++) { const o = {}; if (n < 0) { p.vel.set(0, 0, -v); p.pos.y = 60; meet(p, m); } else { const k = n - 15, to = t.point('body', p.pos).sub(p.pos), d = to.length(); Object.assign(o, { look: dir(to), y: 1, slash: k > -1 && k < 16 || d > 3.2 }); if (k >= 0 && how === 'dash') o.taps = k === 0 || k === 4 ? ['w'] : k === 2 ? ['W'] : []; if (k >= 0 && how === 'hook') Object.assign(o, { hooks: [true], reel: true }); n++; } g.tick(input(p, o)); if (n < 0 && g.events.some((e) => e.type === 'parry')) n = 0; g.events.length = 0; } assert.ok(t.dead && t.mounted, `${how} at ${v}`); }
});
test('A slash on the horse alone breaks it and she lives, and killed in the saddle she never leaves it', () => {
  const horse = met(); horse.t.next('ride', 99); horse.t.soar = () => {}; const wing = horse.t.capsules().filter((c) => c.horse).pop().b.clone(); play(horse, 14, { move: (p, i) => { still(wing.clone().add(V(0.8, 0.8, 0)))(p); if (i === 1) swing(p); } }); assert.ok(!horse.t.mounted && !horse.t.dead); assert.equal(horse.g.kills, 0);
  const own = met(); own.t.next('ride', 99); own.t.soar = () => {}; const crown = own.t.capsules().filter((c) => !c.horse)[2].b.clone(); const log = play(own, 14, { move: (p, i) => { still(crown.clone().add(V(0, 1.2, 0.8)))(p); if (i === 1) swing(p); } }); assert.ok(own.t.dead && own.t.mounted); assert.ok(!saw('unhorse')(log)); assert.equal(own.g.kills, 1);
});
test('Off the horse she falls to the snow, lies there a moment, and gets up', () => { const m = met(V(0, 40, 170), V(0, 0, -20)); m.t.unseat(V()); let n = 0; play(m, 600, { move: still(V(0, 60, 170)), done: () => { if (m.t.stage === 'down') n++; return m.t.stage === 'hunt'; } }); assert.equal(m.t.stage, 'hunt'); assert.ok(m.t.pos.y < 30); assert.ok(Math.abs(n * TICK - RIDE.downed) < 0.1); });
test('On foot she runs at you, slower, cries out, charges, and it costs a heart', () => {
  assert.ok(RIDE.rush < RIDE.close); const m = onFoot(STREET, V(0, 0, -45)), log = play(m, 700, { move: still(STREET), done: saw('stun') }), at = (k) => log.find((e) => e.type === k)?.at; assert.ok(at('battlecry') < at('charge') && at('charge') < at('stun')); assert.equal(m.g.hearts, HEARTS.full - HEARTS.spear); assert.ok(m.t.pos.y < 1.5);
});
test('A kill says Valkyrie', () => {
  const m = onFoot(STREET, V(0, 0, -20)); m.t.next('down', 9); let at; const log = play(m, 14, { move: (p, i) => { at = m.t.point('neckSpot').clone().add(V(1.4, 0.3, 0)); still(at)(p); if (i === 1) swing(p); } }), e = log.find((q) => q.type === 'kill'); assert.ok(e && m.t.dead); assert.equal(e.bonuses.ride, SCORE.ride); assert.ok(!e.bonuses.hex); assert.equal(m.g.kills, 1);
});
test('A dash goes through the spear, and she never charges at someone who is down', () => {
  const m = met(); play(m, 500, { move: (p) => { still(OPEN)(p); if (m.t.charging) p.safeUntil = p.time + 0.1; }, done: () => m.t.stage === 'away' }); assert.equal(m.g.hearts, HEARTS.full);
  const o = met(); play(o, 100, { move: (p) => { still(OPEN)(p); p.stun = { kind: 'kick', t: 0, time: 9, down: true, air: 0 }; } }); assert.ok(!o.t.casting);
});
// Mike: "There should be a longer cooldown between how often the Valkyrie could charge."
// Then, of the many a necromancer raises: "they never really actually attack me". So each rests as long as before, and another goes in the meantime.
test('After every charge comes a real rest, a hook in her never cuts it short, and a second one fills half of it, never at the same time', () => {
  for (const two of [false, true]) { const m = met(V(0, 60, 60)); const all = [m.t]; if (two) all.push(m.g.addValkyrie(V(14, 60, 12))); let end = null, was = false, least = 99, n = 0; for (let i = 0; i < 2000; i++) { m.g.hearts = 3; m.p.stun = null; still(OPEN)(m.p); m.g.tick(input(m.p)); m.g.events.length = 0; const on = all.some((t) => t.charging), cry = all.some((t) => t.stage === 'cry'); if (was && !on) end = i; if (cry && end !== null) { least = Math.min(least, (i - end) * TICK); end = null; n++; } was = on; } assert.ok(n >= 2, `${n} charges`); assert.ok(two ? least > RIDE.next - 0.2 && least < 8 : least > 10.4 && least < 13, `${least} s with ${all.length}`); }
});
test('A hook in her doesn’t hurry her, and on her way out of a charge you catch her', () => {
  const held = (m) => Object.create(m.p, { hooks: { value: [{ state: 'attached', giant: m.t }] } }), m = met(); m.t.left = 9; m.p.pos.copy(OPEN); for (let i = 0; i < 100; i++) m.t.tick(held(m), []); assert.ok(!m.t.casting); assert.ok(m.t.vel.length() < RIDE.towed * 1.3);
  const o = met(); o.t.next('away', 1); o.t.vel.set(0, 0, -50); for (let i = 0; i < 80; i++) o.t.tick(held(o), []); assert.equal(o.t.stage, 'away'); assert.ok(o.t.vel.length() < RIDE.towed * 1.3, String(o.t.vel.length()));
});
test('She charges with a spell on its way too, but the two never begin in the same moment', () => {
  const m = met(), w = m.g.addWitch(OPEN.clone().add(V(20, 0, -50))); w.here = 1; w.next('gather', 30); m.g.takeTurns(); assert.ok(m.t.heldOff && w.heldOff); play(m, 400, { move: still(OPEN), done: () => m.t.casting }); assert.ok(m.t.casting && w.casting);
});
test('They turn up after a few kills where you are looking, and leave the witches their places', () => {
  const g = fresh(OPEN.clone()); g.look = NORTH.clone(); g.kills = 2; for (let i = 0; i < 400; i++) g.muster(); assert.equal(g.giants.length, 0); g.kills = 3; g.rideIn = 0; for (let i = 0; i < 3000; i++) g.muster(); assert.equal(g.giants.filter((t) => t.rides).length, 1); assert.ok(dir(flat(g.giants[0].pos.clone().sub(OPEN))).dot(NORTH) > 0.8); g.kills = 8; g.hexIn = 0; g.conjure(); assert.equal(g.giants.filter((t) => !t.rides).length, 1); assert.equal(HEX.come[1][0], 8);
});
// Whatever she's doing, she never ends up inside a house.
test('Over a real run through the town she stays out of the walls', () => {
  const r = rng(3); let bad = 0, n = 0; for (let run = 0; run < 4; run++) { const m = met(V(0, 20, 150 - 60 * run), V(10, 10, -50)), way = V(); play(m, 1500, { move: (p, i) => { if (i % 60 === 0) way.set(r() - 0.5, 0, r() - 0.5).normalize().multiplyScalar(40); if (!p.stun) { p.vel.copy(way); if (p.pos.y < 14) p.vel.y = 9; } if (i === 700 && m.t.mounted) m.t.unseat(V()); const c = m.t.pos.clone().setY(m.t.pos.y + 2.4); n++; let out = false; city.world.collideSphere(c, 0.3, () => { out = true; }); if (out) bad++; assert.ok(Number.isFinite(m.t.pos.x + m.t.pos.y + m.t.pos.z)); } }); } assert.ok(bad < n * 0.02, `${bad} of ${n} steps inside something`);
});
test('Two of them never cry out together, even on the same step', () => {
  const m = met(), b = m.g.addValkyrie(OPEN.clone().add(V(8, 0, -46))); for (const t of [m.t, b]) { t.left = 0; t.seen = 9; } let both = 0; play(m, 400, { move: (p) => { still(OPEN)(p); if (m.t.casting && b.casting) both++; } }); assert.equal(both, 0);
});
test('From the cry on, where her spear is counts as a threat, and a glint says when a slash would meet it', () => {
  const m = met(), log = play(m, 500, { move: (p) => { still(OPEN)(p); assert.equal(!!m.t.threat, m.t.casting); }, done: saw('stun') }), at = (k) => log.find((e) => e.type === k)?.at; assert.ok(at('parryready') > at('charge') && at('parryready') < at('stun')); assert.equal(m.t.stage, 'away', 'she stays on top of you');
});
test('The run ends in her words when her spear takes the last heart', () => {
  for (const foot of [false, true]) { const at = foot ? STREET : OPEN, m = foot ? onFoot(STREET, V(0, 0, -28)) : met(); m.g.hearts = 1; const log = play(m, 900, { move: still(at), done: saw('dead') }), e = log.find((q) => q.type === 'dead'); assert.equal(e?.how, 'speared', foot ? 'on foot' : 'riding'); assert.equal(m.g.over.how, 'beaten'); assert.equal(diedAs(e.how), 'Ran Through'); } // Mike: "valkyrie death should be ran through"
});
test('On foot she charges however near you stand, with her cry first', () => {
  for (const d of [1.5, 2.5, 4, 6, 7, 9]) { const m = onFoot(STREET, V(0, 0, -d)), log = play(m, 400, { move: still(STREET), done: saw('speared') }), at = (k) => log.find((e) => e.type === k)?.at; assert.ok(at('speared') !== undefined, `never from ${d} m`); assert.ok((at('speared') - at('battlecry')) * TICK > RIDE.yell - 0.05, `no warning at ${d} m`); }
});
// Mike: "When you destroy the Valkyrie's horse and then kill her as she's falling, it should be called alley-oop."
test('Killed as she falls off her horse it is an Alley-Oop, and not once she has landed, nor in the saddle', () => {
  const s = MOVES.find((m) => m.id === 'ride-oop'), g = fresh(V(0, 1, 0)); s.set(g, null); const log = []; for (let i = 0; i < 200 && !log.some((e) => e.type === 'kill'); i++) { const u = s.act(g); g.tick(input(g.player, { eye: g.player.pos.clone(), ...u })); log.push(...g.events.map((e) => ({ ...e, at: i }))); g.events.length = 0; }
  const [horse, kill] = ['unhorse', 'kill'].map((n) => log.find((e) => e.type === n)); assert.ok(horse && kill, log.map((e) => e.type).join()); assert.ok(kill.at > horse.at + 10, 'one slash took both'); assert.equal(kill.bonuses.oop, SCORE.oop); assert.equal(killName(kill), 'Alley-Oop'); assert.equal(killName(g.topKill), 'Alley-Oop');
  for (const [say, ready] of [['landed', (t) => { t.unseat(V()); for (let i = 0; i < 200 && t.falls; i++) t.tick(null, []); }], ['riding', () => {}]]) { const g = fresh(V(0, 1.03, 170)), t = g.addValkyrie(V(0, 6, 160)); ready(t); g.events.length = 0; g.killGiant(t, 30, 0.5); assert.ok(!g.events.find((e) => e.type === 'kill').bonuses.oop, say); }
});
test('Low over the snow she still falls long enough to be caught', () => { const g = fresh(V(0, 1.03, 170)), t = g.addValkyrie(V(0, 1, 160)); t.unseat(V()); let n = 0; while (t.falls && n < 300) { t.tick(null, []); n++; } assert.ok(n / 50 > 1.3 && n < 300, `${n / 50} s`); });
// Mike: "If you kill a Valkyrie shortly after parrying, it should be called riposte." Then: "not called that, but a bonus."
test('Killed while she reels from a parry or half a second after, there is a Riposte bonus and the kill keeps its name', () => {
  for (const [wait, pays] of [[0.5, true], [1.8, true], [2.3, false]]) { const g = fresh(V(0, 1.03, 170)), t = g.addValkyrie(V(0, 20, 150)); parrySpear(g, t); g.time += wait; g.events.length = 0; g.killGiant(t, 30, 0.5); const k = g.events.find((e) => e.type === 'kill'); assert.equal(k.bonuses.riposte || 0, pays ? SCORE.riposte : 0, `${wait} s`); assert.ok(!/Riposte/.test(killName(k))); assert.equal(bonusLines(k.bonuses).some(([n]) => n === 'Riposte'), pays); }
  const g = fresh(V(0, 1.03, 170)), t = g.addValkyrie(V(0, 20, 150)); g.events.length = 0; g.killGiant(t, 30, 0.5); assert.ok(!g.events.find((e) => e.type === 'kill').bonuses.riposte, 'no parry, no bonus');
});

test('Every third charge comes from behind you', () => {
  const m = met(); m.t.left = 0; const from = []; for (let i = 0; i < 3600 && from.length < 3; i++) { m.g.hearts = 3; m.p.stun = null; still(OPEN)(m.p); m.g.tick(input(m.p, { look: NORTH })); for (const e of m.g.events) if (e.type === 'charge') from.push(dir(flat(m.t.pos.clone().sub(m.p.pos))).dot(NORTH)); m.g.events.length = 0; } assert.ok(from.length === 3 && from[0] > 0.6 && from[1] > 0.6 && from[2] < -0.3, `${from}`);
});
