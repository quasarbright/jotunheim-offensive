// Mike, 2026-12-31: "There should be a friendly fire bonus ... when an enemy accidentally kills another enemy."
// WAYS lists every way one enemy can kill another. A new one goes through `laserCut` in game.js, which pays the bonus, and gets a line here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, input, run } from './help.js';
import { BURST, HEARTS, SCORE } from '../src/config.js';
import { bonusLines, killName } from '../src/hud.js';

const AT = V(0, 60, 60), still = (t) => { t.roam = () => {}; t.tryAttack = t.tryBite = () => false; return t; };
const hung = (t) => { t.here = 1; t.next('wait', 99); t.away = 999; return t; };
// One step at a time with her held in the air, looking up, so nothing here is her doing.
const go = (g, n, each = () => {}) => { const log = []; for (let i = 0; i < n; i++) { const p = g.player; p.pos.copy(AT); p.prevPos.copy(AT); p.vel.set(0, 0, 0); each(); g.tick(input(p, { look: V(0, 1, 0), eye: AT.clone() })); log.push(...g.events); g.events.length = 0; } return log; };
const open = (g) => { g.world = Object.create(g.world, { raycast: { value: () => null } }); return g; };

const WAYS = {
  'a laser giant’s beam': (g, o) => { const t = g.addStarer({ at: V(0, 45, 0), yaw: Math.PI, slope: 0.6 }); t.wake = 1; for (let i = 0; i < 60; i++) t.sit(0.02); t.stage = 'fire'; t.left = 1.25; t.clear = () => true;
    const aim = () => { t.target = t.source.clone().lerp(o.point('neckSpot', AT), 1.3); t.end = t.target.clone(); }; t.chase = aim; aim(); return aim; },
  'a witch’s spell': (g, o) => { const t = hung(g.addWitch(V(0, 60, -10))); t.world = g.world; const to = o.point('neckSpot', AT), at = to.clone().add(V(0, 0, -6)); t.spell = { pos: at, was: at.clone(), vel: V(0, 0, 40), age: 0, back: false, far: at.distanceTo(AT) }; },
};
const WHO = {
  giant: (g) => still(g.addGiant(V(12, 45, 30), 0)),
  warrior: (g) => Object.assign(still(g.addGiant(V(12, 45, 30), 0, true)), { helmet: false }),
  wolf: (g) => Object.assign(g.addWolf(V(12, 57, 30)), { tick() {} }),
  witch: (g) => hung(g.addWitch(V(12, 57, 30))),
  'laser giant': (g) => { const t = g.addStarer({ at: V(12, 50, 30), yaw: 0, slope: 0.6 }); t.left = 99; return t; },
  ...(fresh().addValkyrie && { 'valkyrie on foot': (g) => Object.assign(g.addValkyrie(V(12, 57, 30)), { mounted: false, tick() {} }) }), // in the saddle a spell only takes her horse
};
for (const [way, set] of Object.entries(WAYS)) for (const [who, add] of Object.entries(WHO)) test(`Friendly Fire: ${way} kills a ${who}`, () => {
  const g = open(fresh(AT.clone())), o = add(g), each = set(g, o); g.hearts = 1; g.player.tank = 0;
  const log = go(g, 30, each || undefined), kills = log.filter((e) => e.type === 'kill'), k = kills[0];
  assert.ok(o.dead && kills.length === 1 && k.giant === o, log.map((e) => e.type).join());
  assert.equal(k.bonuses.friendly, SCORE.friendly); assert.ok(bonusLines(k.bonuses).some(([name]) => name === 'Friendly Fire'), 'it has to be named on screen');
  assert.equal(g.kills, 1, 'it counts for what comes next'); assert.equal(g.streak, 1); assert.equal(g.score, k.points); assert.ok(g.player.tank >= BURST.kill * BURST.cost - 1e-6, 'and fills her runes'); assert.equal(g.hearts, Math.min(HEARTS.full, 1 + HEARTS.kill));
});
// Mike: "just saw sliced and iced when i didn't kill anything".
test('A kill she had no part in is called Friendly Fire, never a slash of hers', () => {
  for (const rank of ['melted', 'iced', 'shattered']) assert.equal(killName({ rank, times: 1, bonuses: { friendly: 600 } }), 'Friendly Fire'); assert.equal(killName({ rank: 'iced', times: 2, friendly: true }), 'Friendly Fire, Double Kill'); assert.equal(killName({ rank: 'iced', times: 1, bonuses: { speed: 600 } }), 'Sliced and Iced');
  const g = open(fresh(AT.clone())), o = WHO.giant ? WHO.giant(g) : Object.values(WHO)[0](g), each = Object.values(WAYS)[0](g, o); go(g, 30, each || undefined); assert.equal(killName(g.topKill), 'Friendly Fire');
});
// Mike: "Lasers should also go through you too, by the way."
test('His beam goes through her and kills who stands behind her', () => {
  const g = open(fresh(V(0, 30, 60))), p = g.player, t = g.addStarer({ at: V(0, 50, 0), yaw: Math.PI, slope: 0.6 }), at = p.pos.clone(), log = []; let o = null;
  for (let i = 0; i < 500 && !(o && o.dead); i++) { p.pos.copy(at); p.prevPos.copy(at); p.vel.set(0, 0, 0); if (t.stage === 'rest') t.left = 0; if (t.stage === 'aim') t.aim = 1; g.hearts = 3; if (t.end) { const spot = at.clone().addScaledVector(at.clone().sub(t.source).normalize(), 12); o ||= hung(still(g.addWitch(spot))); o.pos.add(spot.sub(o.point('neckSpot'))); o.refresh(); } g.tick(input(p, { look: V(0, 1, 0), eye: at.clone() })); log.push(...g.events); g.events.length = 0; }
  assert.ok(o?.dead, log.map((e) => e.type).join()); assert.ok(log.find((e) => e.type === 'kill').bonuses.friendly); assert.ok(run(g, 60).concat(log).some((e) => e.type === 'burned'), 'and it still burns her');
});
// Nothing else they do reaches another enemy. If that changes, it belongs in WAYS.
test('A wolf hunting through a giant leaves him whole', () => {
  const g = fresh(V(0, 1.03, 130)); g.hurt = () => {}; g.die = () => {}; const o = still(g.addGiant(V(0, 0, 100), 0)), was = { ...o.injured }, wolf = g.addWolf(V(0, 0, 80)); wolf.hunting = true;
  const log = run(g, 500); assert.ok(!log.some((e) => e.type === 'kill') && !o.dead && !wolf.dead); assert.deepEqual({ ...o.injured }, was);
});
