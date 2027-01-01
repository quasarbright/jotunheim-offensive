// Mike, 2026-12-31: "There should be a friendly fire bonus ... when an enemy accidentally kills another enemy."
// WAYS lists every way one enemy can kill another. A new one goes through `laserCut` in game.js, which pays the bonus, and gets a line here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, input, run } from './help.js';
import { BURST, GRAND, HEARTS, HEX, SCORE } from '../src/config.js';
import { THREE } from '../src/math.js';
import { GOWNS } from '../src/witch.js';
import { HexArt } from '../src/art/hex.js';
import { BigHexArt } from '../src/art/bighex.js';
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
// Mike, 2027-01-01, after a run of 219 kills: "shotgun blasts and ice trackers weren't properly doing friendly fire. They were just going right through the enemies, particularly big witches."
// Whatever flies meets everybody it's drawn going through, and does something to them. A new enemy goes in BODIES.
const quiet = (t) => Object.assign(t, { tick() {} }), big = (look) => (g) => quiet(hung(g.addBigWitch(V(12, 45, 30), look)));
const BODIES = { giant: WHO.giant, warrior: (g) => still(g.addGiant(V(12, 45, 30), 0, true)), 'stone giant': (g) => still(g.addStone(V(12, 45, 30), 0, 'crag')), drummer: (g) => still(g.addDrummer(V(12, 45, 30), 0)), runestone: (g) => still(g.addStone(V(12, 45, 30), 0, 'slab')), wolf: WHO.wolf, witch: WHO.witch, 'small sun': (g) => hung(g.addWitch(V(12, 45, 30), 'sun')), 'small queen': (g) => hung(g.addWitch(V(12, 45, 30), 'dead')), 'laser giant': WHO['laser giant'], valkyrie: (g) => quiet(g.addValkyrie(V(12, 45, 30))), 'valkyrie on foot': WHO['valkyrie on foot'], glacier: big('glacier'), 'winter sun': big('sun'), 'queen of the dead': big('dead') };
const shard = (t, at) => { t.shards = [{ i: 0, n: 0, pos: at.clone(), was: at.clone(), way: V(0, 0, 1), from: V(0, 0, 1), left: 170, wall: false, age: 1, speed: t.blast.speed }]; }, star = (t, at) => { t.spell = { pos: at.clone(), was: at.clone(), vel: V(0, 0, 40), age: 0, back: false, far: 200 }; };
const SHOTS = { 'small witch’s tracker': ['addWitch', 'star', star], 'glacier’s tracker': ['addBigWitch', 'glacier', star], 'small sun’s icicle': ['addWitch', 'sun', shard], 'winter sun’s icicle': ['addBigWitch', 'sun', shard] };
// Shoots straight through `at` from 14 m before it, and gives back whether it stopped and what came of it.
function shoot([add, look, put], who, at) {
  const g = open(fresh(V(0, 90, 230))), o = who(g), t = hung(g[add](V(0, 90, -60), look)), p = g.player, spot = at(o), log = []; t.world = g.world; t.aims = () => false; g.events.length = 0; put(t, spot.clone().add(V(0, 0, -14)));
  for (let i = 0; i < 60 && (t.spell || t.shards?.length); i++) { p.pos.set(spot.x, spot.y, 230); p.prevPos.copy(p.pos); p.vel.set(0, 0, 0); g.tick(input(p, { look: V(0, 1, 0) })); log.push(...g.events.map((e) => e.type)); g.events.length = 0; } return { o, log, met: log.some((e) => ['kill', 'evade', 'knee', 'armor', 'chestcrack', 'dazzled'].includes(e)) };
}
for (const [shot, how] of Object.entries(SHOTS)) for (const [name, who] of Object.entries(BODIES)) test(`The ${shot} never goes right through a ${name}`, () => {
  for (const c of who(fresh(AT.clone())).capsules().map((_, i) => i)) { const { log, met } = shoot(how, who, (o) => { const { a, b } = o.capsules()[c]; return a.clone().lerp(b, 0.5); }); assert.ok(met, `part ${c}: ${[...new Set(log)].join()}`); }
});
test('A big witch’s neck is the end of her, a hand comes off, and her gown, as wide as it’s drawn, stuns her', () => {
  for (const how of Object.values(SHOTS)) for (const look of ['glacier', 'sun', 'dead']) {
    const neck = shoot(how, big(look), (o) => o.point('neckSpot')); assert.ok(neck.o.dead && neck.log.includes('kill'), look + neck.log.join()); const hand = shoot(how, big(look), (o) => { const at = o.point('fingersR'); return at; }); assert.ok(hand.o.injured.R > 0 || hand.o.dead || hand.o.dazed > 0, look);
    for (const [y, r] of GOWNS[look].slice(1, 3)) { const hem = shoot(how, big(look), (o) => o.out(V(r * 0.95 * GRAND.size, y * GRAND.size, 0))); assert.ok(!hem.o.dead && hem.o.dazed > 0 && hem.log.filter((e) => e === 'dazzled').length === 1, `${look} at ${y}`); }
  }
});
test('Whoever the war drummer protects rings, and nothing comes off', () => {
  for (const who of [BODIES.giant, BODIES.witch, big('glacier')]) for (const part of ['neckSpot', 'chest']) { const { o, log } = shoot(SHOTS['winter sun’s icicle'], (g) => { const o = who(g); g.shield = () => {}; o.warding = 1; o.warded = true; return o; }, (o) => o.point(part)); assert.ok(log.includes('ward') && !o.dead && !(o.dazed > 5), part + log.join()); }
});
test('The gown that counts is as wide as the one that’s drawn', () => {
  for (const look of ['glacier', 'sun', 'dead', 'small']) {
    const small = look === 'small', g = fresh(), t = hung(small ? g.addWitch(V(0, 30, 0)) : g.addBigWitch(V(0, 30, 0), look)), size = small ? HEX.size : GRAND.size; t.shift(); const scene = new THREE.Scene(), art = small ? new HexArt(scene) : new BigHexArt(scene, look), eye = V(0, 30, 40); art.eye = eye; for (let i = 0; i < 40; i++) art.update(t, 1, 1 / 60, eye); scene.updateMatrixWorld(true);
    const { mesh } = art.body, at = mesh.geometry.attributes, names = art.plan.bones.map((b) => b[0]), v = V(), wide = new Map(); mesh.skeleton.update(); for (let i = 0; i < at.position.count; i++) { if (!/^(skirt|pelvis)/.test(names[at.skinIndex.getX(i)])) continue; v.fromBufferAttribute(at.position, i); mesh.applyBoneTransform(i, v); const q = t.in(v.applyMatrix4(mesh.matrixWorld)), k = Math.round(q.y / size * 5) / 5; if (!wide.has(k)) wide.set(k, []); wide.get(k).push(Math.hypot(q.x, q.z) / size); }
    const rows = GOWNS[look]; for (const [y, all] of wide) { const k = rows.findIndex(([h]) => h >= y); if (k < 1 || all.length < 20) continue; const [[y0, r0], [y1, r1]] = [rows[k - 1], rows[k]], r = r0 + (r1 - r0) * (y - y0) / (y1 - y0), drawn = all.sort((a, b) => a - b)[all.length >> 1]; assert.ok(Math.abs(r - drawn) < 0.15, `${look} at ${y}: ${r.toFixed(2)}, drawn ${drawn.toFixed(2)}`); }
  }
});
test('Her own tracker, turned round after you, doesn’t fly through her either, and a giant with you in his fist isn’t safe from one', () => {
  for (const [add, look] of [['addWitch', 'star'], ['addBigWitch', 'glacier']]) { const g = open(fresh(V(0, 60, 60))), t = quiet(hung(g[add](V(0, 50, 0), look))); t.shift(); const mid = t.point('chest'); star(t, mid.clone().add(V(0, 0, -25))); const log = []; for (let i = 0; i < 60; i++) { const s = t.spell; if (s) { s.was.copy(s.pos); s.pos.z += 0.8; } g.tick(input(g.player, { look: V(0, 1, 0) })); log.push(...g.events.map((e) => e.type)); g.events.length = 0; } assert.ok(log.includes(look === 'star' ? 'kill' : 'dazzled'), log.join()); }
  const g = open(fresh(AT.clone())), o = WHO.giant(g), t = hung(g.addWitch(V(0, 90, -60))); t.world = g.world; g.player.grabbed = { giant: o, side: 'R', taps: 99 }; g.checkGrab = () => {}; star(t, o.point('neckSpot').add(V(0, 0, -8))); go(g, 30); assert.ok(o.dead);
});
test('She isn’t hit by her own tracker as it leaves her, whichever way it goes', () => {
  for (const [add, look] of [['addWitch', 'star'], ['addBigWitch', 'glacier']]) for (let k = 0; k < 8; k++) { const at = V(Math.sin(k * 0.785) * 45, 90 + (k % 3 - 1) * 30, Math.cos(k * 0.785) * 45), g = open(fresh(at)), t = hung(g[add](V(0, 90, 0), look)), log = []; t.world = g.world; t.next('gather', 0.05); for (let i = 0; i < 50; i++) { const p = g.player; p.pos.copy(at); p.prevPos.copy(at); p.vel.set(0, 0, 0); g.tick(input(p, { look: V(0, 1, 0) })); log.push(...g.events.map((e) => e.type)); g.events.length = 0; } assert.ok(log.includes('throw') && !t.dead && !log.includes('dazzled'), `${look} ${k}: ${log.join()}`); }
});
