// Her spell turns you to ice. You tap your way out, the fewer hearts the harder, and a hard crash in it costs one more.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, input } from './help.js';
import { FREEZE, HEARTS, STRUGGLE, BURST } from '../src/config.js';

const iced = (hearts = 2, at = V(0, 60, 60), vel = V()) => { const g = fresh(at.clone()), p = g.player; g.hearts = hearts + 1; const taps = STRUGGLE.ice(g.lost); g.hearts = hearts; p.vel.copy(vel); p.next.copy(p.pos); p.freeze(taps); return { g, p }; };
// Plays `n` steps, tapping `rate` times a second, or till `done`.
const play = ({ g, p }, n, rate = 0, done = () => false, more = {}) => { const log = []; let i = 0; for (; i < n && !g.over && !done(log); i++) { g.tick(input(p, { slash: rate > 0 && Math.floor(i * rate / 25) % 2 === 1, ...more })); log.push(...g.events); g.events.length = 0; } log.steps = i; return log; };
const has = (log, type) => log.some((e) => e.type === type);

test('Tapping breaks the ice, she can do nothing before that, and she flies on as fast as she was', () => {
  const m = iced(2, V(0, 60, 60), V(0, 0, -20)), log = play(m, 200, 5, (l) => has(l, 'icebreak'), { x: 1, jumpPressed: true, hooks: [true], vertical: 1 }); assert.ok(has(log, 'icebreak') && !m.p.frozen); assert.ok(log.steps < 100, String(log.steps)); assert.ok(Math.abs(Math.hypot(m.p.vel.x, m.p.vel.z) - 20) < 0.5, 'she lost her speed'); assert.equal(m.g.hearts, 2); assert.ok(!has(log, 'burst') && !has(log, 'fire')); assert.ok(m.p.safe);
  play(m, Math.ceil((FREEZE.safe + BURST.safe) * 50)); assert.ok(!m.p.safe); play(m, 20, 0, () => false, { hooks: [true], look: V(0, -1, 0), eye: m.p.pos.clone() }); assert.notEqual(m.p.hooks[0].state, 'idle', 'she can’t hook after it');
});
test('Holding slash isn’t tapping, and left alone the ice melts by itself', () => { const m = iced(2, V(0, 200, 60)), log = play(m, 400, 0, (l) => has(l, 'icebreak'), { slash: true }); assert.ok(Math.abs(log.steps / 50 - FREEZE.melts) < 0.1, String(log.steps)); });
test('The fewer hearts you had, the more taps, for the ice and for a grab, and it’s never harder for having got out before', () => {
  const g = fresh(V(0, 60, 60)); const n = [3, 2, 1].map((h) => { g.hearts = h; return Math.round(g.taps); }); assert.deepEqual(n, [0, 1, 2].map(STRUGGLE.taps)); assert.ok(n[0] < n[1] && n[1] < n[2]); g.hearts = 3; for (let i = 0; i < 3; i++) { g.player.freeze(g.taps); play({ g, p: g.player }, 200, 8, (l) => has(l, 'icebreak')); } assert.equal(g.taps, STRUGGLE.taps(0)); g.hearts = 1; g.gentle = true; assert.equal(g.taps, STRUGGLE.taps(0));
});
test('A hard crash in the ice breaks it and costs a heart, a soft landing doesn’t', () => {
  const hard = iced(2, V(0, 40, 140), V(0, -10, 0)), log = play(hard, 250, 0, (l) => has(l, 'icebreak')); assert.equal(log.find((e) => e.type === 'icebreak').how, 'crash'); assert.equal(hard.g.hearts, 2 - HEARTS.crash); assert.ok(!hard.g.over);
  const soft = iced(2, V(0, 5, 140), V(0, 0, -30)), low = play(soft, 100); assert.ok(!has(low, 'icebreak') && soft.p.iced); assert.equal(soft.g.hearts, 2); assert.ok(soft.p.speed > 5, 'she stopped dead');
});
// Mike: "it should matter the direction that you hit the surface in", "high velocity and almost normal to the surface", "Otherwise, you should kind of just slide".
test('A fast crash breaks the ice only close to head-on: any flatter it slides along the wall, and so does a slow one', () => {
  const at = (off, speed) => { const a = off * Math.PI / 180, m = iced(2, V(-12.4 + 10 * Math.cos(a), 17, 82 + 10 * Math.sin(a)), V(-speed * Math.cos(a), 13 * 10 / speed, -speed * Math.sin(a))), log = play(m, 40); return { broke: has(log, 'icebreak'), along: -m.p.vel.z, hearts: m.g.hearts }; };
  for (const speed of [40, 60]) for (const off of [0, 8, FREEZE.headOn - 2, FREEZE.headOn + 2, 35, 60]) { const r = at(off, speed), breaks = off < FREEZE.headOn; assert.equal(r.broke, breaks, `${speed} m/s, ${off} degrees`); assert.equal(r.hearts, breaks ? 2 - HEARTS.crash : 2); if (!breaks) assert.ok(r.along > speed * Math.sin(off * Math.PI / 180) * 0.8, 'she slides on'); }
  assert.ok(!at(0, FREEZE.crash - 4).broke);
});
test('Crashing on the last heart, she shatters', () => { const m = iced(1, V(0, 40, 140), V(0, -10, 0)); play(m, 250); assert.equal(m.g.over?.how, 'frozen'); assert.equal(m.g.over.by, 'crashed'); assert.equal(m.g.hearts, 0); });
test('With one heart left after the spell, a fair number of taps gets her out of a fall off a roof', () => { const { g, p } = iced(1, V(0, 21, 140), V(0, 0, -25)); play({ g, p }, 200, 7, (l) => has(l, 'icebreak')); assert.ok(!g.over && !p.frozen); assert.equal(g.hearts, 1); assert.ok(STRUGGLE.ice(1) > STRUGGLE.ice(0)); });
test('A giant can grab the ice: tap out of the ice first, then out of his hand', () => {
  const { g, p } = iced(2, V(0, 11, 78)), t = g.addGiant(V(0, 0, 85), 0); p.grab({ giant: t, side: 'R', taps: STRUGGLE.taps(0) }); g.grabTime = 0; t.hold(p, 'R'); assert.ok(p.iced);
  const log = play({ g, p }, 300, 7, (l) => has(l, 'escape')), at = (k) => log.findIndex((e) => e.type === k); assert.ok(at('icebreak') >= 0 && at('icebreak') < at('escape')); const own = log.filter((e) => e.type === 'tug'); assert.ok(own.filter((e) => e.ice).length >= 8 && own.filter((e) => !e.ice).length >= 7);
  const lazy = iced(2, V(0, 11, 78)), u = lazy.g.addGiant(V(0, 0, 85), 0); lazy.p.grab({ giant: u, side: 'R', taps: 8 }); lazy.g.grabTime = 0; u.hold(lazy.p, 'R'); play(lazy, 600); assert.equal(lazy.g.over?.how, 'eaten'); assert.ok(!lazy.p.frozen);
});
test('A giant picks her up in the ice, he never kicks or stomps her', () => { let grabs = 0; for (const x of [0, 0.8, 2.6]) for (let r = 0; r < 6; r++) { const { g, p } = iced(2, V(x, 1.03, 81)), t = g.addGiant(V(0, 0, 85), 0); for (let i = 0; i < r; i++) t.rand(); t.alert = 100; t.clock.turn = 9; const log = []; for (let i = 0; i < 300 && !p.grabbed && !g.over; i++) { if (p.frozen) p.frozen.age = 0; log.push(...play({ g, p }, 1)); } assert.ok(!has(log, 'stun') && !g.over, 'he hurt her in the ice'); if (p.grabbed) grabs++; } assert.ok(grabs >= 9, String(grabs)); });
test('A blow knocks the ice off, and another spell only breaks on it', () => {
  const m = iced(3), { g, p } = m, t = g.addGiant(V(0, 0, 0), 0); g.knock('kick', t, V(1, 0, 0)); assert.ok(!p.frozen && p.stun); assert.equal(g.hearts, 3 - HEARTS.kick);
  const o = iced(2), w = o.g.addWitch(V(0, 60, 0)); w.spell = { pos: o.p.pos.clone(), was: o.p.pos.clone(), vel: V(0, 0, 1), age: 1, back: false, far: 0 }; o.g.checkSpells(); assert.equal(w.spell, null); assert.equal(o.g.hearts, 2); assert.ok(o.p.iced); assert.ok(o.g.events.some((e) => e.type === 'spellbreak'));
});
