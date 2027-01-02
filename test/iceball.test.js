// The ice ball: now and then a warrior who can't reach her scoops ice off the ground and throws it (src/iceball.js, src/throw.js).
// Mike, 2027-01-01: "I like the idea of ice thrower. Maybe warriors can just pick up off the ground and throw an ice ball at you, but it should be kind of rare."
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, has, input } from './help.js';
import { dir } from '../src/math.js';
import { HEARTS, PARRY, TICK } from '../src/config.js';
import { BALL, ballsOf, throwing } from '../src/throw.js';
import { ballAt, ballDue, ballOpen, flyBall } from '../src/iceball.js';

const SKY = V(0, 24, 60);
function met({ at = SKY, z = 10, warrior = true, meets = 'iceball', n = 1 } = {}) { const g = fresh(at); g.meets = meets; g.spawning = false; const all = Array.from({ length: n }, (_, i) => { const t = g.addGiant(V((i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.5, 0, z - i * 14), Math.PI, warrior); t.alert = 100; t.tryAttack = () => false; t.roam = () => {}; for (const k in t.armor) t.armor[k] = false; return t; }); g.events.length = 0; return { g, p: g.player, t: all[0], all }; }
// Goes on for `s` seconds, hanging where she is. `how(i)` gives her keys, `each` is called every step.
function go({ g, p, t }, s, how = () => ({}), each = () => {}) { const log = []; for (let i = 0; i < s / TICK; i++) { g.grandIn = g.hexIn = g.gazeIn = g.rideIn = 1e9; if (!p.stun && !p.dead) p.vel.set(0, 0.26, 0); g.tick(input(p, { look: dir(t.point('chest').clone().sub(p.pos)), ...how(i, log) })); log.push(...g.events.splice(0).map((e) => ({ ...e, i }))); each(i, log); } return log; }
const times = (log, type) => log.filter((e) => e.type === type).length, slash = (g) => { let at = null; return (i) => { if (g.ballReady) at ??= i; return { slash: at !== null && i - at < 15 }; }; };

// Mike, 2027-01-02: "ice balls can go in runs".
test('It is in ordinary runs, and can be switched off', () => { assert.equal(BALL.on, true); BALL.on = false; try { const m = met({ meets: null }); m.g.kills = 50; assert.equal(times(go(m, 20), 'scoop'), 0); } finally { BALL.on = true; } });
test('It comes after a few kills, and it is rare', () => {
  const m = met({ meets: null, n: 4 }); m.p.stunSafe = 1e9; m.g.kills = BALL.from - 1; assert.equal(times(go(m, 12), 'scoop'), 0); m.g.kills = BALL.from; const log = go(m, 60), n = times(log, 'scoop'); assert.ok(n >= 1 && n <= 2, `${n} in a minute, with four of them there`);
});
test('One ball in the whole game at a time, however many warriors there are', () => { const m = met({ n: 5 }); m.p.stunSafe = 1e9; let most = 0; const log = go(m, 25, undefined, () => { most = Math.max(most, m.all.filter(throwing).length + (m.g.ball && !throwing(m.g.ball.by) ? 1 : 0)); }); assert.ok(times(log, 'scoop') >= 3); assert.equal(most, 1); });
test('Only a warrior throws, only while she is out of his reach and in his sight, and not from too far', () => {
  for (const [o, n] of [[{}, 1], [{ warrior: false }, 0], [{ z: 50 }, 0], [{ z: -60 }, 0]]) assert.equal(Math.min(1, times(go(met(o), 6), 'scoop')), n, JSON.stringify(o));
  const w = met(), was = w.g.world.blocked; w.g.world.blocked = () => true; try { assert.equal(times(go(w, 6), 'scoop'), 0); } finally { w.g.world.blocked = was; }
});
test('Nobody begins while she is stunned', () => { const m = met(); let n = 0; const log = go(m, 6, undefined, () => { m.p.stun ||= { kind: 'swat', t: 0, left: 9 }; m.p.stun.left = 9; n++; }); assert.ok(n); assert.equal(times(log, 'scoop'), 0); });
test('It costs one heart and knocks her away, and then there is no ball', () => { const m = met(), log = go(m, 7, undefined, (i, l) => { if (has(l, 'hurt')) m.g.ballIn = 99; }); assert.equal(times(log, 'hurt'), 1); assert.equal(m.g.hearts, HEARTS.full - 1); assert.ok(log.find((e) => e.type === 'ballbreak').hit); assert.equal(m.g.ball, null); assert.ok(log.find((e) => e.type === 'hurl').i > log.find((e) => e.type === 'scoop').i + 30, 'plenty of warning'); });
test('It takes no heart while she can do nothing about it', () => {
  for (const how of [(p) => p.knock('kick', V(0, 0, 1)), (p) => p.freeze(8)]) { const m = met(); how(m.p); m.g.ball = { by: m.t, pos: m.p.pos.clone().add(V(0, 0, -1)), was: m.p.pos.clone().add(V(0, 0, -3)), vel: V(0, 0, 95), age: 1, back: false }; m.g.events.length = 0; flyBall(m.g); assert.equal(m.g.hearts, HEARTS.full); assert.equal(m.g.ball, null); assert.ok(has(m.g.events, 'ballbreak')); }
});
// Mike, 2027-01-02: "ice ball should shatter on first impact, not collat".
test('Sent back it kills the first one it hits and shatters there, and the ones behind live', () => {
  const m = met({ n: 4 }), log = go(m, 6, slash(m.g), (i, l) => { if (has(l, 'parry')) m.g.ballIn = 99; }); assert.equal(times(log, 'parry'), 1, log.map((e) => e.type).join()); assert.equal(times(log, 'kill'), 1); assert.deepEqual(m.all.map((t) => t.dead), [true, false, false, false]); assert.ok(log.find((e) => e.type === 'ballbreak').on); assert.equal(m.g.ball, null);
});
test('Sent into the street it breaks there', () => { const m = met(); m.g.ball = { by: m.t, back: true, pos: V(0, 20, 60), was: V(0, 20, 60), way: V(0, -0.5, -0.866), vel: V(0, -0.5, -0.866).multiplyScalar(BALL.back), age: 0, left: 300 }; m.t.pos.z = -80; for (let i = 0; i < 40 && m.g.ball; i++) flyBall(m.g); assert.ok(has(m.g.events, 'ballbreak') && !has(m.g.events, 'kill')); });
test('It kills a big witch wherever it touches her', () => {
  for (const up of [2, 9, 15]) { const m = met(), w = m.g.addBigWitch(V(0, 14, 0), 'glacier'); w.here = 1; w.next('wait', 99); w.clawIn = 99; m.g.ball = { by: m.t, back: true, pos: w.pos.clone().add(V(0, up - 4, 25)), was: w.pos.clone().add(V(0, up - 4, 25)), way: V(0, 0, -1), vel: V(0, 0, -BALL.back), age: 0, left: 200 }; m.t.pos.z = -80; for (let i = 0; i < 30 && m.g.ball; i++) flyBall(m.g); assert.ok(w.dead, `${up} m up`); }
});
test('He needs a hand for it: cut it, and the ball drops and breaks', () => {
  const m = met(); let s = null; const log = go(m, 6, undefined, (i, l) => { if (!s && m.t.attack?.has) { s = m.t.attack.side; m.g.cutHand(m.t, s); m.g.ballIn = 99; } }); assert.ok(s); assert.equal(times(log, 'hurl'), 0); assert.equal(times(log, 'hurt'), 0); assert.ok(log.find((e) => e.type === 'ballbreak').dropped); assert.equal(ballAt(m.g), null);
  const b = met(); b.t.injured.L = b.t.injured.R = 99; assert.equal(times(go(b, 6), 'scoop'), 0);
});
test('Killed with it in his hand he drops it, killed after the throw it still comes', () => {
  for (const late of [false, true]) { const m = met(); let done = false; const log = go(m, 6, undefined, () => { if (!done && (late ? m.g.ball : m.t.attack?.has)) { done = true; m.t.kill(); } }); assert.ok(done); assert.equal(times(log, 'hurt'), late ? 1 : 0); }
});
test('Come in reach before he has his arm back, and he strikes at her instead', () => { const m = met(); let n = 0; m.t.strike = () => { n++; m.t.settle(); return true; }; const log = go(m, 5, undefined, () => { m.g.ballIn = Math.max(m.g.ballIn, n ? 99 : 0); }); assert.ok(n); assert.equal(times(log, 'hurl'), 0); });
test('One of his own in the way takes it', () => { const m = met({ at: V(0, 17, 60) }), o = m.g.addGiant(V(0, 0, 34), Math.PI); o.roam = () => {}; o.tryAttack = () => false; m.g.ballIn = 0; m.t.throwBall(m.p); const log = go(m, 3); assert.ok(has(log, 'ballbreak') && !has(log, 'hurt')); assert.ok(o.dead || has(log, 'evade') || has(log, 'knee') || has(log, 'sever')); });
// By ear it takes about a quarter of a second, and there's a fight going on. The same as for a blast of icicles (answers.test.js).
test('The ting leaves time to hear it and slash, from near and far', () => { for (const z of [30, 20, 0, -25]) { const m = met({ z }); let ting = null; const log = go(m, 7, (i) => ({ slashTap: ting !== null && i === ting + Math.round(0.3 / TICK) }), (i, l) => { if (has(l, 'parryready')) { ting ??= i; m.g.ballIn = 99; } }); assert.ok(has(log, 'parry') && !has(log, 'hurt'), `from z ${z}: ${log.map((e) => e.type).join()}`); } });
// The two rules Mike gave for everything else that flies at her.
test('Close behind her a slash sends it back, and not when it is as close in front but still far off in time', () => {
  for (const [z, sent] of [[7.5, true], [-7.5, false]]) { const m = met(); m.p.vel.set(0, 0, -z * 16); m.g.ball = { by: m.t, back: false, pos: m.p.pos.clone().add(V(0, 0, z)), was: m.p.pos.clone().add(V(0, 0, z)), vel: V(0, 0, -z * 16 - Math.sign(z) * 9), age: 1 }; m.p.reset(m.p.pos.clone()); m.p.vel.set(0, 0, -z * 16); const o = ballOpen(m.g); assert.equal(o.due <= 0, sent, `${z}: ${o.due}`); }
});
test('Parry something else, and a ball this close goes back with it', () => { const m = met(), { g, p, t } = m; for (const [far, sent] of [[PARRY.sphere + BALL.size - 1, true], [PARRY.sphere + BALL.size + 2, false]]) { g.ball = { by: t, back: false, pos: p.pos.clone().add(V(far, 0, 0)), was: p.pos.clone().add(V(far, 0, 0)), vel: V(0, 0, 95), age: 1 }; g.parriedAt = g.time; p.stun = null; g.sendNear(); assert.equal(g.ball.back, sent); } });
test('Nothing of it touches the game’s own dice', () => { const m = met(); let n = 0; const rand = m.g.rand; m.g.rand = () => { n++; return rand(); }; m.g.throws = 0; m.g.ballIn = 0; const before = n; m.t.throwBall(m.p); for (let i = 0; i < 120; i++) { m.t.tick(m.p, []); flyBall(m.g); } assert.equal(n, before); });
test('With no ball about there is nothing due', () => { assert.equal(ballDue(met().g), Infinity); });
// She flies on while her blades come round. Once it's caught, nothing she does in that moment makes it miss them.
test('A slash on the star sends it back at full speed too', () => { for (const v of [0, 40, 60]) { let good = 0, all = 0; for (const side of [-30, -10, 10, 30]) for (const way of [-1, 1]) { const m = met({ at: V(side, 46, 70), z: 10 }); m.g.ballIn = 1e9; m.p.pos.x -= way * v * 1.8; m.p.prevPos?.copy(m.p.pos); m.t.throwBall(m.p); let star = null, back = false, threw = false; for (let i = 0; i < 200; i++) { m.g.grandIn = m.g.hexIn = m.g.gazeIn = m.g.rideIn = 1e9; if (!m.p.stun) m.p.vel.set(way * v, 0.26, 0); if (m.g.ballReady) star ??= i; m.g.tick(input(m.p, { look: dir(m.t.point('chest').clone().sub(m.p.pos)), slash: star !== null && i >= star + 5 && i < star + 8 })); for (const e of m.g.events.splice(0)) { if (e.type === 'parry') back = true; if (e.type === 'hurl') threw = true; } } if (threw && star !== null) { all++; if (back) good++; } } assert.ok(all >= 4 && good === all, `at ${v} m/s ${good} of ${all}`); } });
test('Somebody with his own kind of ball throws that, on his own clock, and its edge is what counts', () => {
  const m = met({ meets: null, z: 0 }); m.g.kills = 0; m.t.balls = ballsOf({ size: 5, speed: 60, every: [4, 5], first: 1 }); assert.equal(m.t.balls.hit, 6); let size = 0, star = 0; const log = go(m, 16, undefined, () => { m.p.health = m.p.hearts = 4; if (m.g.ball) size ||= m.g.ball.by.balls.size; if (m.g.ballReady && m.g.ball) star ||= m.g.ball.pos.distanceTo(m.p.pos); });
  assert.ok(times(log, 'hurl') >= 2, `${times(log, 'hurl')} throws`); assert.equal(size, 5); assert.ok(star > 5); assert.equal(m.g.ballIn, undefined, 'the warriors’ clock never ran');
  const n = met({ meets: null, z: 0 }); n.t.balls = ballsOf({ size: 5, first: 1 }); let hit = null; n.t.ballBack = (at, way, by) => { hit = by; }; const back = go(n, 8, slash(n.g)); assert.ok(has(back, 'parry')); assert.equal(hit, n.t); assert.ok(!n.t.dead, 'he has his own rule for one sent back');
});
test('However early the slash, the ball is seen coming and never jumps to her', () => {
  const m = met({ z: 10 }); m.t.throwBall(m.p); let last = null, most = 0; const log = go(m, 4, slash(m.g), () => { const b = m.g.ball; if (b && !b.back) { if (last) most = Math.max(most, last.distanceTo(b.pos)); last = b.pos.clone(); } }); assert.ok(has(log, 'parry')); assert.ok(most > 1 && most < 7, `${most.toFixed(1)} m in one step`);
});
// Mike, 2027-01-02: "we need a specific kind of shout before the throw".
test('He shouts before every throw, once, over a second before it leaves his hands, and his mouth is open for it', () => {
  const m = met(); let open = 0; const log = go(m, 12, undefined, () => { if (m.t.attack?.kind === 'throw') open = Math.max(open, m.t.pose.jaw); }), shouts = log.filter((e) => e.type === 'heave'), throws = log.filter((e) => e.type === 'hurl'); assert.ok(throws.length >= 2); assert.ok(shouts.length - throws.length <= 1 && shouts.length >= throws.length);
  throws.forEach((e, n) => assert.ok((e.i - shouts[n].i) * TICK > 1, `${((e.i - shouts[n].i) * TICK).toFixed(2)} s`)); assert.ok(open > 0.5, `${open}`);
});
