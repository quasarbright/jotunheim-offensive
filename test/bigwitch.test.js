// The big witch: a giant-sized witch who raises the dead with her left hand and claws at you when you get close.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, input, has } from './help.js';
import { BigWitch, LOOKS } from '../src/bigwitch.js';
import { BigHexArt } from '../src/art/bighex.js';
import { GRAND, SCORE, TICK } from '../src/config.js';
import { THREE, dir, rng } from '../src/math.js';
import { flySpell, strayed } from '../src/parry.js';

const FAR = V(0, 1.03, 175), LIES = V(2, 0, 118), AT = V(0, 11, 104);
const met = (dead = true, pos = FAR) => { const g = fresh(pos.clone()), t = g.addBigWitch(AT.clone()); t.here = 1; t.next('wait', 99); g.events.length = 0; if (dead) { g.graves.push({ at: LIES.clone(), yaw: 0, kind: 1, warrior: true, left: 60, up: false }); t.grave = g.graves[0]; t.next('raise', GRAND.raise); } return { g, t, p: g.player }; };
const play = ({ g, p }, n, at, slash = () => false) => { const log = []; for (let i = 0; i < n; i++) { const q = typeof at === 'function' ? at(i) : at; p.pos.copy(q); p.prevPos.copy(q); p.vel.set(0, 0, 0); if (slash(i)) { p.primed = false; p.slash = 0.05; p.cutHands = [true, false]; } g.hearts = 3; g.tick(input(p, { look: dir(AT.clone().setY(23).sub(q)) })); log.push(...g.events.map((e) => ({ ...e, i }))); g.events.length = 0; } return log; };
const by = (t, turn, far = 1.6) => { const n = t.point('neckSpot'), a = t.throat; return V(a.x + Math.sin(turn) * far, n.y + 0.2, a.z + Math.cos(turn) * far); };

test('Left alone she raises one of the dead, bare of armor and coming for you, and he can’t get up twice', () => {
  const m = met(), log = play(m, Math.ceil(GRAND.raise / TICK) + 5, FAR), up = log.find((e) => e.type === 'raised'); assert.ok(up, 'nobody got up'); assert.ok(Math.abs(up.i * TICK - GRAND.raise) < 0.1); const o = up.giant; assert.ok(o.pos.distanceTo(LIES) < 3 && !o.dead && o.aggro); assert.ok(!o.helmet && !Object.values(o.armor).some(Boolean)); assert.equal(m.g.graves.length, 0);
  m.g.killGiant(o, 30, 0); assert.equal(m.g.graves.length, 0);
});
test('Cutting her left hand or killing her stops it, and he stays down', () => {
  for (const how of ['hand', 'kill']) { const m = met(); play(m, 100, FAR); if (how === 'hand') m.t.hurtHand('L'); if (how === 'kill') m.g.killGiant(m.t, 30, 0); const log = play(m, 400, how === 'near' ? by(m.t, 0, 9) : FAR); assert.ok(!has(log, 'raised'), how); if (how !== 'kill') assert.equal(m.t.dead, false); }
});
test('A cut hand never comes back, and without the left one she raises nobody', () => {
  const m = met(false); m.t.hurtHand('L'); m.g.graves.push({ at: LIES.clone(), yaw: 0, kind: 0, warrior: false, left: 1e9, up: false }); m.t.next('wait', 0); const log = play(m, 3000, FAR); assert.ok(!has(log, 'raise') && !has(log, 'raised')); assert.deepEqual(m.t.live, ['R']);
});
// Hovering in front of her neck, a slash let go `when` seconds into the wind-up of her claws.
const clash = (m, when, from = 0, secs = 1.4) => { const { t, g, p } = m, log = []; for (let i = 0; i < secs / TICK; i++) { if (!p.stun) { const q = by(t, from, 4); p.pos.copy(q); p.prevPos.copy(q); p.vel.set(0, 0, 0); } if (when !== null && t.claw && Math.abs(t.claw.t - when) < TICK / 2) { p.primed = false; p.slash = 0; p.cutHands = [true, false]; } g.tick(input(p, { look: dir(t.point('neckSpot').sub(p.pos)) })); log.push(...g.events); g.events.length = 0; if (log.some((e) => ['stun', 'evade', 'kill'].includes(e.type))) break; } return log; };
test('Her neck is never covered: one good slash takes her head', () => {
  const m = met(false), { t, g } = m; t.clawIn = 99; const log = play(m, 60, () => by(t, 0), (i) => i === 30); assert.ok(has(log, 'kill')); assert.ok(log.find((e) => e.type === 'kill').bonuses.grand === SCORE.grand); assert.equal(g.kills, 1);
});
test('Come close and she claws at you, with a warning first, and it costs a heart', () => {
  const m = met(false), { g } = m, log = clash(m, null), of = (k) => log.findIndex((e) => e.type === k); assert.ok(of('clawready') >= 0 && of('clawready') < of('claw') && of('claw') < of('stun'), log.map((e) => e.type).join()); assert.equal(g.hearts, 2);
});
test('A slash timed to her claws takes that hand off and costs nothing; too early or too late she gets you', () => {
  const K = GRAND.claw, m = met(false), log = clash(m, K.wind); assert.ok(has(log, 'evade') && !has(log, 'stun')); assert.equal(m.g.hearts, 3); assert.equal(m.t.live.length, 1);
  for (const when of [0.05, K.wind + K.sweep + 0.05]) { const o = met(false), l = clash(o, when); assert.ok(has(l, 'stun'), `at ${when}`); assert.equal(o.g.hearts, 2); }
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
test('A star that hits her stuns her and stops what she’s doing, and doesn’t kill her or take a hand', () => {
  for (const sent of [true, false]) { const m = met(), { t, g } = m; play(m, 30, FAR); const w = g.addWitch(V(0, 20, 130)); w.here = 1; w.spell = { pos: t.point('neckSpot').clone(), was: t.point('neckSpot').add(V(0, 0, 4)), vel: V(0, 0, -40), goal: sent ? { giant: t, part: 'neckSpot' } : null }; if (sent) flySpell(g, w); else strayed(g, w); assert.equal(w.spell, null); assert.equal(t.dead, false); assert.equal(t.live.length, 2); assert.ok(t.dazed > 0 && t.stage !== 'raise'); w.dead = true;
    const log = play(m, 40, () => by(t, 0, 4)); assert.ok(!has(log, 'clawready'), 'she’s stunned'); assert.ok(has(play(m, 120, () => by(t, 0, 4)), 'clawready'), 'and then she isn’t'); }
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
