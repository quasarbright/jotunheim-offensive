// The big witch: a giant-sized witch who raises the dead with her left hand and claws at you when you get close.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, input, has } from './help.js';
import { loose, flyShards, glints, MANY, starred, waveOf } from '../src/icicles.js';
import { BigWitch, LOOKS } from '../src/bigwitch.js';
import { BigHexArt } from '../src/art/bighex.js';
import { HexArt } from '../src/art/hex.js';
import { SisterArt } from '../src/art/smallhex.js';
import { GAZE } from '../src/art/witch.js';
import { HEARTS, BEHIND, GIANT, GRAND, HEX, HUNT, PARRY, SCORE, TETHER, TICK } from '../src/config.js';
import { THREE, dir, rng } from '../src/math.js';
import { flySpell, strayed } from '../src/parry.js';

const FAR = V(0, 1.03, 175), LIES = V(2, 0, 118), AT = V(0, 11, 104);
const met = (dead = true, pos = FAR) => { const g = fresh(pos.clone()), t = g.addBigWitch(AT.clone(), 'dead'); t.here = 1; t.next('wait', 99); g.events.length = 0; if (dead) { g.graves.push({ at: LIES.clone(), yaw: 0, kind: 1, warrior: true, left: 60, up: false }); t.grave = g.graves[0]; t.next('raise', GRAND.raise); } return { g, t, p: g.player }; };
const play = ({ g, p }, n, at, slash = () => false) => { const log = []; for (let i = 0; i < n; i++) { const q = typeof at === 'function' ? at(i) : at; p.pos.copy(q); p.prevPos.copy(q); p.vel.set(0, 0, 0); if (slash(i)) { p.primed = false; p.slash = 0.05; p.cutHands = [true, false]; } g.hearts = 3; g.tick(input(p, { look: dir(AT.clone().setY(23).sub(q)) })); log.push(...g.events.map((e) => ({ ...e, i }))); g.events.length = 0; } return log; };
const by = (t, turn, far = 1.6) => { const n = t.point('neckSpot'), a = t.throat; return V(a.x + Math.sin(turn) * far, n.y + 0.2, a.z + Math.cos(turn) * far); };

test('Left alone she raises one of the dead, bare of armor and coming for you, and he gets up again when you kill him', () => {
  const m = met(), log = play(m, Math.ceil(GRAND.raise / TICK) + 5, FAR), up = log.find((e) => e.type === 'raised'); assert.ok(up, 'nobody got up'); assert.ok(Math.abs(up.i * TICK - GRAND.raise) < 0.1); const o = up.giant; assert.ok(o.pos.distanceTo(LIES) < 3 && !o.dead && o.aggro); assert.ok(!o.helmet && !Object.values(o.armor).some(Boolean)); assert.equal(m.g.graves.length, 0);
  m.g.killGiant(o, 30, 0); assert.equal(m.g.graves.length, 1); assert.equal(m.g.graves[0].by, m.t); assert.ok(has(play(m, Math.ceil(TETHER.again / TICK) + 3, FAR), 'raised'));
});
test('Cutting her left hand or killing her stops it, and he stays down', () => {
  for (const how of ['hand', 'kill']) { const m = met(); play(m, 100, FAR); if (how === 'hand') m.t.hurtHand('L'); if (how === 'kill') m.g.killGiant(m.t, 30, 0); const log = play(m, 400, how === 'near' ? by(m.t, 0, 9) : FAR); assert.ok(!has(log, 'raised'), how); if (how !== 'kill') assert.equal(m.t.dead, false); }
});
test('A cut hand never comes back, and without either she raises nobody', () => {
  const m = met(false); m.t.hurtHand('L'); assert.deepEqual(m.t.live, ['R']); m.t.hurtHand('R'); m.g.graves.push({ at: LIES.clone(), yaw: 0, kind: 0, warrior: false, left: 1e9, up: false }); m.t.next('wait', 0); const log = play(m, 3000, FAR); assert.ok(!has(log, 'raise') && !has(log, 'raised')); assert.deepEqual(m.t.live, []);
});
// Hovering in front of her neck, a slash let go `when` seconds into the wind-up of her claws.
const clash = (m, when, from = 0, secs = 1.4) => { const { t, g, p } = m, log = []; for (let i = 0; i < secs / TICK; i++) { if (!p.stun) { const q = by(t, from, 4); p.pos.copy(q); p.prevPos.copy(q); p.vel.set(0, 0, 0); } if (when !== null && t.claw && Math.abs(t.claw.t - when) < TICK / 2) { p.primed = false; p.slash = 0; p.cutHands = [true, false]; } g.tick(input(p, { look: dir(t.point('neckSpot').sub(p.pos)) })); log.push(...g.events); g.events.length = 0; if (log.some((e) => ['stun', 'evade', 'kill'].includes(e.type))) break; } return log; };
test('Her neck is never covered: one good slash takes her head', () => {
  const m = met(false), { t, g } = m; t.clawIn = 99; const log = play(m, 60, () => by(t, 0), (i) => i === 30); assert.ok(has(log, 'kill')); assert.ok(log.find((e) => e.type === 'kill').bonuses.grand === SCORE.grand); assert.equal(g.kills, 1);
});
test('Come close and she claws at you, with a warning first, and it costs a heart', () => {
  const m = met(false), { g } = m, log = clash(m, null), of = (k) => log.findIndex((e) => e.type === k); assert.ok(of('clawready') >= 0 && of('clawready') < of('claw') && of('claw') < of('stun'), log.map((e) => e.type).join()); assert.equal(g.hearts, HEARTS.full - 1);
});
test('A slash timed to her claws takes that hand off and costs nothing; too early or too late she gets you', () => {
  const K = GRAND.claw, m = met(false), log = clash(m, K.wind); assert.ok(has(log, 'evade') && !has(log, 'stun')); assert.equal(m.g.hearts, HEARTS.full); assert.equal(m.t.live.length, 1);
  for (const when of [0.05, K.wind + K.sweep + 0.05]) { const o = met(false), l = clash(o, when); assert.ok(has(l, 'stun'), `at ${when}`); assert.equal(o.g.hearts, HEARTS.full - 1); }
});
// Flies at her neck from the front, `curve` degrees off the straight line. `when(t, far, since)`: whether to slash now, `since` the twinkle in steps.
const raid = (speed, when, { curve = 0, x = 0, guise = 'glacier' } = {}) => {
  const g = fresh(V(0, 20, 170)), t = g.addBigWitch(V(0, 14, 80), guise), p = g.player, o = { log: [], ting: null, hit: null, star: 0, t }; t.here = 1; t.next('wait', 99); p.reset(V(x, t.point('neckSpot').y, 80 + Math.min(100, speed * 2.2))); let tapped = false;
  for (let i = 0; i < 260; i++) { const to = t.point('neckSpot', p.pos).sub(p.pos), far = to.length(), q = to.normalize(); if (far < 1.5) break; const a = curve * Math.PI / 180 * Math.min(1, far / 20); p.vel.set(q.x * Math.cos(a) + q.z * Math.sin(a), q.y, q.z * Math.cos(a) - q.x * Math.sin(a)).multiplyScalar(speed); const tap = !tapped && when(t, far, o.ting === null ? null : i - o.ting); tapped ||= tap; g.grandIn = g.hexIn = g.gazeIn = 1e9; g.tick(input(p, { look: q, slashTap: tap })); if (t.chops) o.star++; for (const e of g.events) { o.log.push(e); if (e.type === 'parryready') o.ting ??= i; if (e.type === 'stun') o.hit = i; } g.events.length = 0; if (o.hit || t.dead) break; } return o;
};
const SPEEDS = [20, 35, 55, 75], WAYS = [{}, { curve: 12 }, { guise: 'sun' }, { curve: -12, x: 8, guise: 'dead' }];
test('Her hand twinkles about half a second before it gets to you, like a warrior’s bare hand, and without a slash it always gets you', () => {
  for (const speed of SPEEDS) for (const way of WAYS) { const o = raid(speed, () => false, way), s = (o.hit - o.ting) * TICK; assert.ok(o.hit && o.ting !== null && s > 0.45 && s < 0.65, `${speed}: ${s}`); assert.ok(o.star * TICK > 0.2 && o.star * TICK < 0.32, `the star is on ${o.star * TICK} s`); assert.equal(o.log.filter((e) => e.type === 'parryready').length, 1); }
});
test('Slash while the star is on and her hand comes off, with no clash and no knock, and the same slash takes her head', () => {
  for (const speed of [20, 35, 45, 55]) for (const way of WAYS) for (const n of [1, 6, 12]) { const o = raid(speed, (t, far, since) => since === n, way); assert.ok(has(o.log, 'evade') && (has(o.log, 'kill') || speed < 30) /* slower than that the slash is over before she gets there */ && !has(o.log, 'stun') && !has(o.log, 'parry'), `${speed} ${n}: ${o.log.map((e) => e.type)}`); }
});
test('A slash timed for her neck alone is too late for her hand, and one before the star is too early', () => {
  for (const speed of [20, 35, 50]) for (const way of WAYS) for (const when of [(t, far) => (far - 2.5) / speed <= 0.3, (t) => !!t.claw && t.clawDue < GIANT.strike.tells + 0.2]) { const o = raid(speed, when, way); assert.ok(has(o.log, 'stun') && !o.t.dead, `${speed}: ${o.log.map((e) => e.type)}`); }
});
// Which way her drawn head looks, and how far that is from `at` (radians).
const looks = (a, at) => { const q = new THREE.Quaternion(), from = a.out(a.j.neck.clone().lerp(a.j.headTop, 0.4)); a.body.bones.head.matrixWorld.decompose(V(), q, V()); return V(0, 0, -1).applyQuaternion(q).angleTo(at.clone().sub(from)); };
test('Every witch, big and small, turns her head to look at you, and never farther than a neck goes', () => {
  for (const k of [...LOOKS, 'star', 'small sun', 'small dead']) {
    const big = LOOKS.includes(k), S = big ? GRAND.size : HEX.size, g = fresh(FAR.clone()), t = big ? g.addBigWitch(AT.clone(), k) : g.addWitch(AT.clone(), k.replace('small ', '')), a = big ? art(t) : Object.assign(k === 'star' ? new HexArt(new THREE.Scene()) : new SisterArt(new THREE.Scene(), t.guise), { eye: V(0, 20, 140) }); t.here = 1; t.yaw = t.prevYaw = Math.PI;
    const at = (turn, up, far = 4 * S) => t.pos.clone().add(V(Math.sin(turn) * far, 1.6 * S + up * far, Math.cos(turn) * far)), see = (turn, up, n = 60) => { let jump = 0; t.prey = { pos: at(turn, up) }; for (let i = 0; i < n; i++) { const was = a.head.turn; a.update(t, 1, TICK); jump = Math.max(jump, Math.abs(a.head.turn - was)); assert.ok(Math.abs(a.head.turn) <= GAZE.turn + 0.02); } return jump; };
    for (const [turn, up] of [[0, 0], [0.9, 0], [-0.9, 0.2], [0.5, -0.3], [-0.4, 0.3]]) { const jump = see(turn, up); assert.ok(looks(a, t.prey.pos) < 0.12, `${k} ${turn} ${up}: ${looks(a, t.prey.pos)} off`); assert.ok(jump < 0.2, `${k}: ${jump} in one step`); }
    for (let i = 0; i < 120; i++) { const was = a.head.turn; t.prey = { pos: t.pos.clone().add(V(Math.sin(i * 0.16) * 0.09 * S, 3.5 * S, Math.cos(i * 0.16) * 0.09 * S)) }; a.update(t, 1, TICK); if (i > 40) assert.ok(Math.abs(a.head.turn - was) < 0.05, `${k}: her head whips as you turn right over her`); }
    see(1.2, 0); see(2.9, 0); const side = Math.sign(a.head.turn); see(-2.9, 0); assert.equal(Math.sign(a.head.turn), side, `${k} whips round as you cross behind her`); see(-1.5, 0); assert.equal(Math.sign(a.head.turn), -side); t.prey = null; for (let i = 0; i < 90; i++) a.update(t, 1, TICK); assert.ok(Math.abs(a.head.turn) < 0.02, `${k}: nobody to look at`);
  }
});
test('She claws with the hand she isn’t raising with, and with only that one left the raising stops', () => {
  const m = met(); clash(m, null, Math.PI * 0); assert.equal(m.t.stage, 'raise'); const o = met(); o.t.hurtHand('R'); const log = clash(o, null); assert.ok(has(log, 'raisestop')); assert.notEqual(o.t.stage, 'raise');
});
test('With both hands gone, or from behind, she can’t claw', () => {
  const m = met(false); m.t.hurtHand('L'); m.t.hurtHand('R'); assert.ok(!has(clash(m, null), 'clawready')); for (const [k, sees] of [[1, true], [-1, false]]) { const o = met(false), q = o.t.throat.clone().addScaledVector(o.t.forward, 4 * k); o.t.clawIn = 0; o.p.pos.copy(q); o.p.vel.set(0, 0, 0); o.t.scratch(o.p, TICK); assert.equal(!!o.t.claw, sees); }
});
test('She comes after enough kills, one at a time, and the giants she raises are on top of the usual ones', () => {
  const g = fresh(FAR.clone()); g.grandIn = 0; g.summon(); assert.ok(!g.giants.some((t) => t.grand)); g.kills = GRAND.come[1][0]; g.summon(); g.grandIn = 0; g.summon(); assert.equal(g.giants.filter((t) => t.grand).length, 1); g.takeTurns();
  const near = fresh(FAR.clone()); near.meets = 'bigwitch'; near.grandIn = 0; near.summon(); assert.equal(near.giants.filter((t) => t.grand).length, 1); assert.equal(near.graves.length, 3);
});
test('Wherever one of the dead lies, she finds room beside him or over him', () => {
  const rand = rng(4), nodes = city.nodes.filter((_, i) => i % 9 === 0); let low = 0; for (const n of nodes) { const at = BigWitch.beside(city.world, rand, V(n.x, 0, n.z)); if (BigWitch.fits(city.world, at)) low++; assert.ok(at.distanceTo(V(n.x, 0, n.z)) < 40); } assert.ok(low >= nodes.length * 0.95, `${low} of ${nodes.length}`);
});
test('Only what died in the streets can get up, for a while, and only so many', () => {
  const g = fresh(FAR.clone()); for (let i = 0; i < GRAND.keeps + 2; i++) g.killGiant(g.addGiant(V(i * 12 - 40, 0, 60), 0), 30, 0); g.killGiant(g.addWitch(V(0, 30, 60)), 30, 0); assert.equal(g.graves.length, GRAND.keeps); for (const o of g.graves) o.left = 0.01; g.tick(input(g.player)); assert.equal(g.graves.length, 0);
});
test('Only losing her head kills her: a slash on her body does nothing at all', () => {
  const m = met(false), { t, g, p } = m, at = t.point('pelvis').add(V(0, 0, 3.2)); t.clawIn = 99; const log = play(m, 120, () => at, (i) => i === 60); assert.equal(t.dead, false); assert.equal(t.live.length, 2); assert.ok(has(log, 'graze')); assert.ok(!has(log, 'dull') && !has(log, 'evade') && !has(log, 'kill')); assert.equal(g.kills, 0); void p;
});
test('A star sent back at her kills her in one, in every look. One that only strays into her stuns her', () => {
  for (const look of LOOKS) { const g = fresh(FAR.clone()), t = g.addBigWitch(AT.clone(), look); t.here = 1; const w = g.addWitch(V(0, 20, 130)); w.here = 1; w.spell = { pos: t.point('chest').clone(), was: t.point('chest').add(V(0, 0, 4)), vel: V(0, 0, -40), goal: { giant: t, part: 'wristL' } }; for (const part of ['wristL', 'neckSpot']) if (w.spell) { w.spell.goal.part = part; w.spell.pos.copy(t.point(part)); w.spell.was.copy(w.spell.pos).add(V(0, 0, 4)); flySpell(g, w); } assert.ok(t.dead, look); assert.equal(g.kills, 1); }
  const m = met(), { t, g } = m; play(m, 30, FAR); const w = g.addWitch(V(0, 20, 130)); w.here = 1; w.spell = { pos: t.point('neckSpot').clone(), was: t.point('neckSpot').add(V(0, 0, 4)), vel: V(0, 0, -40), goal: null }; strayed(g, w); assert.equal(w.spell, null); assert.equal(t.dead, false); assert.equal(t.live.length, 2); assert.ok(t.dazed > 0 && t.stage !== 'raise'); w.dead = true;
  const log = play(m, 40, () => by(t, 0, 4)); assert.ok(!has(log, 'clawready'), 'she’s stunned'); assert.ok(has(play(m, 120, () => by(t, 0, 4)), 'clawready'), 'and then she isn’t');
});
test('A laser takes her head off too, as it does a giant’s', () => { const m = met(false); m.g.laserCut(m.t, 'neckSpot', V(0, 0, -1), true); assert.ok(m.t.dead); });

test('She never appears right on top of the hero', () => {
  const { t } = met(false); for (let i = 0; i < 12; i++) { const r = rng(i + 1), at = V(-2 + i % 4, 0, 60 + 9 * i), from = at.clone().add(V(12, 9, 8)), q = BigWitch.beside(t.world, r, at, from); assert.ok(q.clone().setY(q.y + 0.8 * GRAND.size).distanceTo(from) >= GRAND.off - 0.01, String(i)); }
});

// A few more graves beside the one she's raising.
const more = (m, n) => { for (let i = 0; i < n; i++) m.g.graves.push({ at: V(-6 + 5 * i, 0, 130 + 6 * i), yaw: 0, kind: 0, warrior: false, left: 60, up: false }); m.t.next('raise', GRAND.raise); return m; };
test('One chant raises up to three at once, and no more than three of hers ever walk', () => {
  const m = more(met(), 4), log = play(m, Math.ceil(GRAND.raise / TICK) + 5, FAR), up = log.filter((e) => e.type === 'raised'); assert.equal(up.length, 3); assert.equal(m.g.graves.length, 2); assert.equal(m.t.dead1(), null);
  const few = more(met(), 1); assert.equal(play(few, Math.ceil(GRAND.raise / TICK) + 5, FAR).filter((e) => e.type === 'raised').length, 2);
});
test('Breaking the chant stops them all, and they can be raised later', () => { const m = more(met(), 2); play(m, 200, FAR); m.t.daze(V(0, 0, -1)); assert.ok(!has(play(m, 300, FAR), 'raised')); assert.equal(m.g.graves.filter((g) => !g.up).length, 3); });
test('Her head comes off and all she raised fall, for one bonus each and no kills; other giants stay', () => {
  const m = more(met(), 2), { g, t } = m; const other = g.addGiant(V(20, 0, 60), 0); play(m, Math.ceil(GRAND.raise / TICK) + 5, FAR); const mine = g.giants.filter((o) => o.by === t); assert.equal(mine.length, 3); g.killGiant(t, 30, 0); const k = g.events.find((e) => e.type === 'kill'); assert.equal(k.bonuses.risen, 3 * SCORE.risen); const score = g.score;
  const log = play(m, 120, FAR); assert.equal(log.filter((e) => e.type === 'crumble').length, 3); assert.ok(mine.every((o) => o.dead)); assert.equal(other.dead, false); assert.equal(g.kills, 1); assert.equal(g.score, score); assert.equal(g.graves.length, 0);
});
test('One she raised that holds you lets go when she dies', () => {
  const m = met(), { g, t, p } = m; play(m, Math.ceil(GRAND.raise / TICK) + 5, FAR); const o = g.giants.find((q) => q.by === t); o.holding = 'L'; p.grabbed = { giant: o, side: 'L' }; g.killGiant(t, 30, 0); for (let i = 0; i < 90; i++) g.tick(input(p)); assert.ok(o.dead); assert.equal(p.grabbed, null);
});

// --- her three looks -----------------------------------------------------------------------------
const art = (t) => Object.assign(new BigHexArt(new THREE.Scene(), t.guise), { eye: V(0, 20, 140) });
test('She looks different each time she comes, and all three looks come up before one is repeated', () => {
  const g = fresh(FAR.clone()), seen = Array.from({ length: 6 }, () => g.addBigWitch(AT.clone()).guise); assert.deepEqual([...seen.slice(0, 3)].sort(), [...LOOKS].sort()); assert.deepEqual(seen.slice(3), seen.slice(0, 3));
});
test('In every look her neck and hands are drawn where the rules have them, at rest, chanting and clawing', () => {
  for (const guise of LOOKS) for (const how of ['rest', 'raise', 'claw']) {
    const g = fresh(FAR.clone()), t = g.addBigWitch(AT.clone(), guise), a = art(t); t.here = 1; t.next('wait', 99); if (how === 'raise') { g.graves.push({ at: LIES.clone(), yaw: 0, kind: 1, warrior: true, left: 60, up: false }); t.grave = g.graves[0]; t.next('raise', GRAND.raise); }
    for (let i = 0; i < 90; i++) { if (how === 'claw') { const q = by(t, 0, 4); g.player.pos.copy(q); g.player.vel.set(0, 0, 0); g.hearts = 3; } g.tick(input(g.player)); a.update(t, 1, TICK); }
    assert.ok(a.out(a.j.neck).distanceTo(t.joints.neck) < 1, `${guise} ${how} neck`); for (const s of ['L', 'R']) assert.ok(a.out(a.j['wrist' + s]).distanceTo(t.joints['wrist' + s]) < 1.3, `${guise} ${how} ${s} ${a.out(a.j['wrist' + s]).distanceTo(t.joints['wrist' + s])}`);
  }
});
test('In every look her head comes off with a clean neck, and her skirt stays with the body', () => {
  for (const guise of LOOKS) { const g = fresh(FAR.clone()), t = g.addBigWitch(AT.clone(), guise), a = art(t); t.here = 1; t.shift(); a.update(t, 1, TICK); const { head, body, at } = a.halved(V(1, 0, 0)); head.geometry.computeBoundingBox(); body.geometry.computeBoundingBox(); assert.ok(body.geometry.boundingBox.min.y < at.y - 12 && head.geometry.boundingBox.max.y > at.y + 2, guise); const P = head.geometry.attributes.position; if (guise !== 'sun') assert.ok(head.geometry.boundingBox.min.y > at.y - 9, guise); assert.ok(P.count > 300); }
});
// --- what each of them does ---
// One of them with the hero standing in plain sight. Gives back everything that happens over `secs`.
const one = (guise, { pos = V(0, 20, 165), dead = 0 } = {}) => { const g = fresh(pos.clone()); for (let i = 0; i < dead; i++) g.graves.push({ at: V(2 - i * 4, 0, 118 + i * 9), yaw: 0, kind: i, warrior: false, left: 1e9, up: false }); const t = g.addBigWitch(AT.clone(), guise); return { g, t, p: g.player, at: pos }; };
const watch = (m, secs, each = () => {}) => { const log = [], { g, t, p } = m; for (let i = 0; i < secs / TICK; i++) { p.pos.copy(m.at); p.prevPos.copy(m.at); p.vel.set(0, 0, 0); p.frozen = p.stun = null; g.hearts = 3; g.grandIn = g.hexIn = g.gazeIn = 1e9; each(i * TICK, log); g.tick(input(p, { look: dir(t.point('neckSpot').sub(m.at)) })); log.push(...g.events.map((e) => ({ ...e, at: i * TICK }))); g.events.length = 0; } return log; };
const times = (log, type, t) => log.filter((e) => e.type === type && e.giant === t).map((e) => e.at);

test('The glacier throws ice trackers, far more often than the small witch, and raises nobody', () => {
  const m = one('glacier', { dead: 3 }); const log = watch(m, 40), thrown = times(log, 'throw', m.t); assert.ok(thrown.length >= 11, `${thrown.length} in 40 s`); assert.ok(!has(log, 'raise') && !has(log, 'raised'));
  const s = fresh(V(0, 20, 165)), w = s.addWitch(V(0, 26, 104)), small = watch({ g: s, t: w, p: s.player, at: V(0, 20, 165) }, 40); assert.ok(thrown.length >= 2 * times(small, 'throw', w).length, `${thrown.length} and ${times(small, 'throw', w).length}`);
});
test('Her tracker sent back at the glacier kills her', () => {
  const m = one('glacier'); let sent = false; const log = watch(m, 12, () => { const s = m.t.spell; if (s && !s.back && !sent && s.age > 0.4) { sent = true; m.t.parry(dir(m.t.point('neckSpot').sub(s.pos)), { giant: m.t, part: 'neckSpot' }); } }); assert.ok(has(log, 'kill') && m.t.dead); assert.equal(m.t.rank, 'returned');
});
test('A cut hand leaves the glacier the other one to throw with, and without hands she throws nothing', () => {
  const m = one('glacier'); watch(m, 3); m.t.hurtHand('L'); const log = watch(m, 20); assert.ok(times(log, 'throw', m.t).length >= 2); assert.equal(m.t.hand1, 'R'); m.t.hurtHand('R'); m.t.stars = []; assert.equal(times(watch(m, 15), 'throw', m.t).length, 0);
});
test('The glacier throws behind your back too, and with `BEHIND` off only when you could see it coming', () => {
  const m = one('glacier'); m.t.here = 1; m.t.next('wait', 0); m.t.yaw = Math.PI; const see = (look) => m.t.aims(Object.assign(m.p, { input: { look } }), false, TICK), to = dir(m.t.throat.clone().sub(m.p.pos)); assert.equal(see(to.clone().negate()), true); BEHIND.on = false; const back = see(to.clone().negate()), front = see(to); BEHIND.on = true; assert.deepEqual([back, front], [false, true]);
});
test('The queen of the dead is nowhere till somebody lies dead, comes to raise them, and then she never goes', () => {
  const m = one('dead'); let seen = false; const quiet = watch(m, 12, () => { seen ||= !m.t.buried; }); assert.ok(!seen && !has(quiet, 'appear')); m.g.graves.push({ at: LIES.clone(), yaw: 0, kind: 0, warrior: false, left: 1e9, up: false });
  const log = watch(m, GRAND.patience + GRAND.raise + GRAND.fade + GRAND.before + 40); assert.ok(has(log, 'appear') && has(log, 'raised') && !has(log, 'fade')); assert.ok(!m.t.buried && !m.t.dead);
});
test('Stopped halfway she stays and tries again with her other hand. With both cut nobody gets up, and who you kill stays dead', () => {
  const m = one('dead', { dead: 3 }); watch(m, GRAND.fade + GRAND.before + 1); assert.equal(m.t.stage, 'raise'); m.t.hurtHand('L'); const log = watch(m, GRAND.after + GRAND.raise + 1); assert.ok(has(log, 'raise') && has(log, 'raised') && !m.t.buried);
  m.t.hurtHand('R'); const o = m.g.giants.find((q) => q.raised); m.g.killGiant(o, 30, 0); assert.ok(!has(watch(m, 20), 'raised')); assert.ok(!m.t.buried && !m.t.dead); assert.equal(m.g.graves.length, 0);
});
test('She’s still yours to kill while she raises them, and those who got up fall with her', () => {
  const m = one('dead', { dead: 3 }), log = watch(m, GRAND.fade + GRAND.before + GRAND.raise + 1.5); assert.ok(has(log, 'raised')); m.g.killGiant(m.t, 30, 0); assert.ok(has(watch(m, 6), 'crumble'));
});

test('The winter sun lights her fan for a long while, then shoots it all in bursts, and her fan is bare till it grows back', () => {
  const S = GRAND.sun, m = one('sun', { dead: 2 }); let most = 0, clawed = false; const log = watch(m, GRAND.fade + S.rest + S.build + S.bursts * S.gap + S.grow, () => { most = Math.max(most, m.t.shards.length); m.p.stunSafe = 1e9; clawed ||= m.t.stage === 'bare' && !!m.t.claw; }), lit = times(log, 'shine', m.t), flown = times(log, 'volley', m.t); assert.equal(lit.length, 1); assert.equal(flown.length, S.bursts); assert.ok(Math.abs(flown[0] - lit[0] - S.build) < 0.1); assert.ok(most >= waveOf(MANY) && most <= S.bursts * waveOf(MANY)); assert.ok(!has(log, 'raise') && !clawed);
});
test('Each wave of icicles you stand in costs a heart', () => {
  const m = one('sun'), log = watch(m, GRAND.fade + GRAND.sun.rest + GRAND.sun.build + 8); assert.equal(times(log, 'volley', m.t).length, 3); const hurt = log.filter((e) => e.type === 'hurt').map((e) => e.at); assert.ok(hurt.length >= 2 && hurt.length <= 3, `${hurt.length} hearts`); for (let i = 1; i < hurt.length; i++) assert.ok(hurt[i] - hurt[i - 1] > 0.8, 'no moment between the waves');
});
// A player who slashes as the next wave gets to her, looking `at` something.
const slasher = (at, waves = 9, pos = V(0, 20, 165)) => { const m = one('sun', { pos }), { g, t, p } = m, log = []; let held = 0, used = 0; for (let i = 0; i < 12 / TICK && !t.dead; i++) { p.pos.copy(m.at); p.prevPos.copy(m.at); p.vel.set(0, 0, 0); g.grandIn = g.hexIn = g.gazeIn = 1e9; const now = g.spellMark().some((c) => c.now); if (!held && now && used < waves) { held = 12; used++; } g.tick(input(p, { look: at(t, m), slash: held > 1 })); if (held) held--; log.push(...g.events.map((e) => ({ ...e, at: i * TICK }))); g.events.length = 0; } return { ...m, log }; };
test('A slash sends a wave of icicles back, and it kills her in one', () => {
  const { log, t, g } = slasher((t, m) => dir(t.point('neckSpot').sub(m.at))); assert.ok(has(log, 'parryready') && has(log, 'parry')); assert.ok(!has(log, 'hurt')); assert.ok(t.dead); assert.equal(g.kills, 1); assert.equal(t.rank, 'returned');
});
test('What you sent back flies on after she dies', () => {
  const m = one('sun'), { t, g } = m; t.here = 1; loose(t, m.p, 0); t.shards.slice(0, 5).forEach((s) => { s.back = true; s.pos.set(0, 60, 0); s.way.set(0, 0, 1); }); g.killGiant(t, 30, 0); assert.equal(t.shards.length, 5); const z = t.shards[0].pos.z; g.tick(input(m.p)); assert.ok(t.shards[0].pos.z > z + 2);
});
// Mike: "at least one of them should go right where you're aiming, but the others can spread a little bit".
test('A wave sent back goes one right where you aim, and the rest spread a little round it', () => {
  const look = dir(V(0.3, 0.8, 1)), m = one('sun'), { t, p } = m; t.here = 1; p.pos.copy(m.at); p.vel.set(0, 0, 0); p.input = { look, eye: p.pos.clone().add(V(0, 2, -6)) }; loose(t, p, 0); m.g.world.raycast = () => null; Object.assign(p, { slash: PARRY.strike, startSlice() {} });
  let sent = null; for (let i = 0; i < 80 && !sent; i++) { p.input = { look, eye: p.pos.clone().add(V(0, 2, -6)) }; Object.defineProperty(p, 'attacking', { value: true, configurable: true }); flyShards(m.g, t, TICK); if (t.shards.some((s) => s.back)) sent = t.shards.filter((s) => s.back); }
  const off = sent.map((s) => s.way.angleTo(look) * 180 / Math.PI).sort((a, b) => a - b); assert.ok(off[0] < 1.5, `${off[0]}`); assert.ok(off.at(-1) > 4 && off.at(-1) < 9, `${off.at(-1)}`); assert.ok(off.filter((a) => a > 2).length > sent.length / 2);
});
test('A wave goes back where you look, and each one takes its own slash', () => {
  const up = (t, m) => (t.stage === 'wait' || t.stage === 'come' ? dir(t.point('neckSpot').sub(m.at)) : dir(V(0, 1, 0.4))), all = slasher(up), two = slasher(up, 1); assert.equal(all.log.filter((e) => e.type === 'parry').length, 3); assert.ok(!has(all.log, 'hurt') && !all.t.dead); assert.equal(two.log.filter((e) => e.type === 'parry').length, 1); assert.ok(has(two.log, 'hurt'), 'the next wave still gets her');
});
test('A wave has no gap to slip through, and the ting comes about 0.6 s before it gets to you, from near and far', () => {
  const S = GRAND.sun, at = [[0, 0], ...S.rings.flatMap(([many, wide]) => Array.from({ length: many }, (_, k) => [Math.cos(k / many * 6.283) * wide, Math.sin(k / many * 6.283) * wide]))], edge = S.rings.at(-1)[1];
  for (let x = -edge; x <= edge; x += 0.5) for (let y = -edge; y <= edge; y += 0.5) if (Math.hypot(x, y) < edge) assert.ok(at.some(([u, v]) => Math.hypot(u - x, v - y) < S.hit + 0.7), `a gap at ${x}, ${y}`);
  for (const z of [134, 165, 180]) { const m = one('sun', { pos: V(0, 20, z) }), log = watch(m, GRAND.fade + S.rest + S.build + 1.2), ting = log.find((e) => e.type === 'parryready').at, hit = log.find((e) => e.type === 'hurt').at; assert.ok(hit - ting > 0.5 && hit - ting < 0.75, `${z}: ${hit - ting} s`); }
});
test('A star that hits her while her fan is lit puts it out, and nothing flies', () => {
  const m = one('sun'); watch(m, GRAND.fade + GRAND.sun.rest + 1.5); assert.equal(m.t.stage, 'shine'); m.t.daze(V(0, 0, -1)); const log = watch(m, 2.5); assert.ok(has(log, 'dazzled') && !has(log, 'volley'));
});
test('the glacier leaves you alone for a moment once you are out of the ice', () => {
  const g = fresh(V(0, 20, 144)), t = g.addBigWitch(V(0, 11, 104), 'glacier'), p = g.player; t.here = 1; t.next('wait', 0); p.freeze?.(5); p.frozen ||= { t: 0, sky: true, still: true, broke: false, taps: 5, k: 0, tapped: -9 };
  assert.ok(p.iced); t.aims(p, null, 0.02); assert.ok(t.left >= GRAND.ice.thaw); assert.equal(t.stage, 'wait');
});
test('one icicle of the first burst comes right through where you will be if you just keep going, as fast as you swing', () => {
  for (const [far, speed] of [[35, 9], [25, 25], [60, 25], [60, 40], [90, 40], [60, 60], [60, 80]]) {
    const g = fresh(V(0, 20, 104 + far)), t = g.addBigWitch(V(0, 11, 104), 'sun'), p = g.player; t.here = 1; t.world = { raycast: () => null }; p.pos.set(0, 20, 104 + far); p.vel.set(speed, 0, 0); loose(t, p, 0);
    const at = p.pos.clone(), game = { player: { dead: true, pos: at }, giants: [], emit() {} }; let near = 99; for (let i = 0; i < 5 / TICK; i++) { at.addScaledVector(p.vel, TICK); flyShards(game, t, TICK); for (const s of t.shards) near = Math.min(near, s.pos.distanceTo(at)); }
    assert.ok(near < GRAND.sun.hit, `${far} m, ${speed} m/s: ${near.toFixed(1)} m`);
  }
});
test('The glacier throws every 1.8 s from near and far, while others are still out, never more than three, and stops while you are in the ice', () => {
  for (const far of [35, 61, 100]) { // nobody in the way, and every one of them gets where it's going
    const m = one('glacier', { pos: V(0, 20, 104 + far) }), at = []; let most = 0; m.t.here = 1; m.t.next('wait', 0); m.t.busy = 99; m.g.world.raycast = () => null; const log = watch(m, 14, () => { most = Math.max(most, m.t.stars.length); }); delete m.g.world.raycast; at.push(...times(log, 'throw', m.t)); const gaps = at.slice(1).map((t, i) => t - at[i]);
    assert.ok(gaps.length >= 5 && gaps.every((g) => g > 1.7 && g < 1.95), `${far} m: ${gaps.map((g) => g.toFixed(2)).join(' ')}`); assert.ok(most <= GRAND.ice.out && (far < 75 || most > 1), `${most} at ${far} m`);
  }
  const m = one('glacier'); m.t.next('gather', 0.5); m.t.hurl(Object.create(m.p, { iced: { value: true } })); assert.equal(m.t.stage, 'wait');
});
test('With three stars after you the farthest one breaks for the next, and every star rings and goes back on its own', () => {
  const m = one('glacier'), { t, g, p } = m, star = (x, z) => ({ pos: V(x, 20, z), was: V(x, 20, z), vel: V(0, 0, 40), age: 1, back: false, far: m.at.distanceTo(V(x, 20, z)) }), S = [star(0, 145), star(30, 130), star(-60, 100)]; for (const s of S) t.spell = s; assert.equal(t.stars.length, 3); assert.equal(t.spell, S[0]);
  t.hand1 = 'L'; t.stage = 'gather'; t.left = 0; t.hurl(p); assert.equal(t.stars.length, 3); assert.ok(!t.stars.includes(S[2]) && t.stars.includes(S[0]));
  p.pos.copy(m.at); p.prevPos.copy(m.at); g.events.length = 0; g.checkSpells(); assert.equal(S[0].ready, true); assert.ok(!S[1].ready); assert.equal(g.events.filter((e) => e.type === 'parryready').length, 1);
  t.now = S[0]; t.parry(V(1, 0, 0)); t.now = null; assert.ok(S[0].back && !S[1].back && t.coming); t.kill(); assert.equal(t.stars.length, 0);
});
test('Fly on, straight or turning, and the blast gets you at any speed, the big one’s and the small one’s', () => {
  for (const big of [true, false]) for (const speed of [25, 45, 60]) for (const bend of [0, 0.5]) { // `bend`: radians a second she turns
    const g = fresh(V(0, 150, 60)), t = big ? g.addBigWitch(V(0, 150, 0), 'sun') : g.addWitch(V(0, 150, 0), 'sun'), p = g.player; t.here = 1; t.next(big ? 'shine' : 'shine', 1); let a = Math.PI / 2, hit = false; p.pos.set(-speed * 0.9, 150, 55);
    for (let i = 0; i < 3 / TICK && !hit; i++) { g.grandIn = g.hexIn = g.gazeIn = 1e9; a += bend * TICK; if (!p.stun) p.vel.set(Math.sin(a) * speed, 0, Math.cos(a) * speed); g.tick(input(p, { look: dir(t.pos.clone().sub(p.pos)) })); hit ||= g.events.some((e) => e.type === 'hurt'); g.events.length = 0; }
    assert.ok(hit, `${big ? 'big' : 'small'} ${speed} m/s, turning ${bend}`);
  }
});

test('The star on her blast shows from the ting, first on her, and with a slash on its way then on an icicle of the wave', () => {
  const m = one('sun', { pos: V(0, 20, 165) }); let before = 0, riding = 0; watch(m, GRAND.fade + GRAND.sun.rest + GRAND.sun.build + 1, () => { if (glints(m.t, m.p)) { before++; m.p.primed = true; m.p.winds = [0.01, 0.01]; } const s = starred(m.t, m.p); if (s) { riding++; assert.ok(s.told && !s.back); } }); assert.ok(before > 1 && riding > 1, `${before} ${riding}`);
});
