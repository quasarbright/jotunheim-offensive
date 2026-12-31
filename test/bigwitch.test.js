// The big witch: a giant-sized witch who raises the dead with her left hand and covers her neck with both when you get close.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, input, has } from './help.js';
import { BigWitch } from '../src/bigwitch.js';
import { GRAND, SCORE, TICK } from '../src/config.js';
import { dir, rng } from '../src/math.js';

const FAR = V(0, 1.03, 175), LIES = V(2, 0, 118), AT = V(0, 5, 104);
const met = (dead = true, pos = FAR) => { const g = fresh(pos.clone()), t = g.addBigWitch(AT.clone()); t.here = 1; t.next('wait', 99); g.events.length = 0; if (dead) { g.graves.push({ at: LIES.clone(), yaw: 0, kind: 1, warrior: true, left: 60, up: false }); t.grave = g.graves[0]; t.next('raise', GRAND.raise); } return { g, t, p: g.player }; };
const play = ({ g, p }, n, at, slash = () => false) => { const log = []; for (let i = 0; i < n; i++) { const q = typeof at === 'function' ? at(i) : at; p.pos.copy(q); p.prevPos.copy(q); p.vel.set(0, 0, 0); if (slash(i)) { p.primed = false; p.slash = 0.05; p.cutHands = [true, false]; } g.hearts = 3; g.tick(input(p, { look: dir(AT.clone().setY(17).sub(q)) })); log.push(...g.events.map((e) => ({ ...e, i }))); g.events.length = 0; } return log; };
const by = (t, turn, far = 1.6) => { const n = t.point('neckSpot'), a = t.throat; return V(a.x + Math.sin(turn) * far, n.y + 0.2, a.z + Math.cos(turn) * far); };

test('Left alone she raises one of the dead, bare of armor and coming for you, and he can’t get up twice', () => {
  const m = met(), log = play(m, Math.ceil(GRAND.raise / TICK) + 5, FAR), up = log.find((e) => e.type === 'raised'); assert.ok(up, 'nobody got up'); assert.ok(Math.abs(up.i * TICK - GRAND.raise) < 0.1); const o = up.giant; assert.ok(o.pos.distanceTo(LIES) < 3 && !o.dead && o.aggro); assert.ok(!o.helmet && !Object.values(o.armor).some(Boolean)); assert.equal(m.g.graves.length, 0);
  m.g.killGiant(o, 30, 0); assert.equal(m.g.graves.length, 0);
});
test('Cutting her left hand, killing her, or coming near stops it, and he stays down', () => {
  for (const how of ['hand', 'kill', 'near']) { const m = met(); play(m, 100, FAR); if (how === 'hand') m.t.hurtHand('L'); if (how === 'kill') m.g.killGiant(m.t, 30, 0); const log = play(m, 400, how === 'near' ? by(m.t, 0, 9) : FAR); assert.ok(!has(log, 'raised'), how); if (how !== 'kill') assert.equal(m.t.dead, false); }
});
test('A cut hand never comes back, and without the left one she raises nobody', () => {
  const m = met(false); m.t.hurtHand('L'); m.g.graves.push({ at: LIES.clone(), yaw: 0, kind: 0, warrior: false, left: 1e9, up: false }); m.t.next('wait', 0); const log = play(m, 3000, FAR); assert.ok(!has(log, 'raise') && !has(log, 'raised')); assert.deepEqual(m.t.live, ['R']);
});
test('Up close she covers her neck: two slashes for the hands, and the third takes her head, from any side', () => {
  for (const turn of [0, 1.6, Math.PI, -1.6]) { const m = met(false), { t, g } = m; const log = play(m, 170, () => by(t, turn), (i) => i > 60 && i % 40 === 0); const cuts = log.filter((e) => ['evade', 'kill'].includes(e.type)).map((e) => e.type); assert.deepEqual(cuts, ['evade', 'evade', 'kill'], `from ${turn}`); assert.ok(log.find((e) => e.type === 'kill').bonuses.grand === SCORE.grand); assert.equal(g.kills, 1); }
});
test('With one hand left it follows you round her neck, and going round it faster finds the neck bare', () => {
  const m = met(false), { t } = m; t.hurtHand('L'); play(m, 80, () => by(t, 0)); assert.ok(t.guards(by(t, 0))); assert.ok(!t.guards(by(t, Math.PI)), 'behind it is open'); play(m, 100, () => by(t, Math.PI)); assert.ok(t.guards(by(t, Math.PI)), 'in the end it’s there too');
});
test('Fly in fast while she raises the dead and you get to her neck before her hands do', () => {
  const m = met(), { t, p, g } = m; play(m, 60, FAR); const speed = 50, to = t.point('neckSpot', V(0, 17, 200)); const log = []; p.pos.copy(to).add(V(0.4, 0.6, 40)); p.prevPos.copy(p.pos); for (let i = 0; i < 60 && !t.dead; i++) { p.vel.copy(dir(t.point('neckSpot', p.pos).add(V(0.4, 0.3, 0)).sub(p.pos)).multiplyScalar(speed)); g.tick(input(p, { slash: p.pos.distanceTo(t.throat) > 6 && p.pos.distanceTo(t.throat) < 30 })); log.push(...g.events); g.events.length = 0; } assert.ok(t.dead, 'her hands were there first');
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
