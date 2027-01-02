// A shot close behind her, the small ring round a parry, and the Riposte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, input, charge } from './help.js';
import { GIANT, PARRY, RIDE, SCORE } from '../src/config.js';
import { parrySpear } from '../src/valkyrie.js';
import { spellOpen } from '../src/parry.js';

const open = (g) => { g.world = Object.create(g.world, { raycast: { value: () => null }, blocked: { value: () => false } }); return g; };
const shot = (g, at, vel, add = 'addWitch', look = 'star') => { const t = g[add](V(0, 190, -120), look); t.here = 1; t.next('wait', 99); t.world = g.world; t.stars.length = 0; t.spell = { pos: at.clone(), was: at.clone(), vel, age: 2, back: false, far: at.distanceTo(g.player.pos) }; return t; };
// She flies north at `speed` and looks that way. The tracker comes from `side` (1: behind her, -1: ahead) at 40 m/s. Slashes at step `press`, or at the first ting.
function run(speed, { side = 1, from = 9, x = 0, press = null, ting = false, held = false } = {}) {
  const g = open(fresh(V(0, 150, 60))), p = g.player; g.hurt = () => {}; const t = shot(g, V(x, 150, 60 + side * from), V(0, 0, -side * 40)), on = []; let tap = false, end = null, rang = null, let_ = false; if (held) charge(p);
  for (let i = 0; i < 320 && !end; i++) { g.grandIn = g.hexIn = g.gazeIn = g.rideIn = g.spawnIn = 1e9; p.pos.y = 150; if (!p.attacking) p.vel.set(0, 0, -speed); const now = i === press || tap; if (now) let_ = true; g.tick(input(p, { look: V(0, 0, -1), slash: held && !let_, slashTap: !held && now })); tap = false; if (t.spell?.ready && !t.spell.back) on.push(i + 1); for (const e of g.events) { if (e.type === 'parry') end = 'parry'; if (e.type === 'spellhit') end = 'hit'; if (e.type === 'parryready') { rang ??= i; if (ting) tap = true; } } g.events.length = 0; }
  return { end, on, rang, far: t.spell ? t.spell.pos.distanceTo(p.pos) : 0 };
}
// Mike, 2027-01-01: "if you're running away from an ice tracker, it's like impossible to parry it because your swipes only go in front of you".
test('Running from a tracker that hangs close behind her, a slash sends it back', () => { for (const speed of [36, 38, 40]) for (const from of [4, 5.5]) for (const held of [false, true]) { const r = run(speed, { from, press: 5, held }); assert.equal(r.end, 'parry', `${speed} m/s, ${from} m behind, ${held}`); } });
test('Too far behind her it isn’t, however she slashes', () => { assert.notEqual(run(40, { from: 12, press: 5 }).end, 'parry'); });
test('The star and the ting say so for one behind her too, and a slash on them always works', () => {
  for (const speed of [0, 20, 30, 36]) for (const held of [false, true]) { const r = run(speed, { from: 20, held }); if (!r.on.length) continue; assert.ok(Math.abs(r.rang - r.on[0]) <= 1); for (const k of [0, r.on.length >> 1, r.on.length - 2]) assert.equal(run(speed, { from: 20, held, press: r.on[k] }).end, 'parry', `${speed} m/s, ${k} of ${r.on.length}, ${held}`); } assert.ok(run(36, { from: 20 }).on.length > 5);
});
// "just make an exception for when it's behind you, and otherwise we just do the normal thing. Like how it works now".
test('In front of her nothing changed: only the last moment before it gets to her counts', () => {
  const g = open(fresh(V(0, 150, 60))), p = g.player; p.vel.set(0, 0, 0); p.input = input(p, { look: V(0, 0, -1) }); const t = shot(g, V(0, 150, 54.5), V(0, 0, 4)); t.spell.pace = 0.1; assert.ok(spellOpen(t, p).due > 0.3, 'creeping up in front'); t.spell.pos.set(0, 150, 65.5); t.spell.vel.set(0, 0, -4); assert.equal(spellOpen(t, p).due, 0, 'creeping up behind');
});
// "only for when you parry something normally, other things in the sphere also get sent".
test('Sending one back takes whatever else is as near as a slash reaches, and nothing further off, and the ring does nothing by itself', () => {
  const slashes = (far, first) => { const g = open(fresh(V(0, 150, 60))), p = g.player; g.hurt = () => {}; const b = shot(g, V(0, 150, 0), V(0, 0, 0.1)), a = first && shot(g, V(0, 150, 60 - 16), V(0, 0, 40)); let sent = 0, both = 0;
    for (let i = 0; i < 45; i++) { g.grandIn = g.hexIn = g.gazeIn = g.rideIn = g.spawnIn = 1e9; if (b.spell && !b.spell.back) { b.spell.pos.copy(p.pos).add(V(far, 0, -0.5)); b.spell.was.copy(b.spell.pos); b.spell.vel.set(0.1, 0, 0); b.spell.pace = 0.01; } p.vel.set(0, 0, 0); g.tick(input(p, { look: V(0, 0, -1), slashTap: i === 2 })); for (const e of g.events) if (e.type === 'parry') { sent++; if (e.giant === b) both++; } g.events.length = 0; } return { sent, both, a }; };
  assert.deepEqual([slashes(PARRY.sphere - 0.8, true).both, slashes(PARRY.sphere + 4, true).both], [1, 0]); { const g = open(fresh(V(0, 150, 60))), b = shot(g, V(2, 150, 60), V(0.1, 0, 0)); g.sendNear(); assert.ok(!b.spell.back, 'by itself'); } assert.ok(slashes(PARRY.sphere + 4, true).sent >= 1);
});
test('Near icicles of another blast go back with it', () => { const g = open(fresh(V(0, 150, 60))), p = g.player, t = g.addBigWitch(V(0, 150, 0), 'sun'); t.world = g.world; t.shards = [1, 2, 9].map((x) => ({ i: 0, n: 0, pos: V(x, 150, 60), was: V(x, 150, 60), way: V(0, 0, 1), from: V(0, 0, 1), left: 90, wall: false, age: 1, speed: 130 })); g.emit('parry', { point: p.pos.clone() }); g.sendNear(); assert.deepEqual(t.shards.map((s) => !!s.back), [true, true, false]); });
// Mike, 2027-01-01: "anytime you kill someone in parry stun, that should be a riposte bonus".
const parried = { warrior: (g) => { const t = g.addGiant(V(0, 0, 40), Math.PI, true); t.attack = { kind: 'grab', side: 'L' }; g.clash(t, 'L'); return [t, GIANT.strike.stuns]; }, valkyrie: (g) => { const t = g.addValkyrie(V(0, 20, 30)); parrySpear(g, t); return [t, RIDE.reel]; }, 'stone giant': (g) => { const t = g.addStone(V(0, 0, 40), Math.PI, 'crag'), p = g.player; for (let i = 0; i < 260 && t.state !== 'stunned'; i++) { g.spawnIn = 1e9; t.alert = 100; const to = t.point('neckSpot').clone().sub(p.pos); if (t.attack || i < 2) p.vel.copy(to.normalize().multiplyScalar(18)); else { p.pos.set(0, 11, 62); p.vel.set(0, 0, -18); } g.tick(input(p, { look: V(0, 0, -1), slashTap: !!t.chops })); } assert.equal(t.state, 'stunned'); return [t, GIANT.strike.stuns]; } };
for (const [who, set] of Object.entries(parried)) test(`Kill a ${who} while your parry has them stunned and it pays the Riposte, and not after`, () => {
  for (const [wait, pays] of [[0.3, true], [1, true], [1 + 0.8 + 0.3, false]]) { const g = fresh(V(0, 14, 62)), [t, stuns] = set(g); g.time += wait > 1 ? stuns + 0.8 : wait; g.events.length = 0; g.killGiant(t, 30, 0.5); assert.equal(g.events.find((e) => e.type === 'kill').bonuses.riposte || 0, pays ? SCORE.riposte : 0, `${wait} s`); }
});
test('No parry, no Riposte', () => { const g = fresh(V(0, 14, 50)), t = g.addGiant(V(0, 0, 40), Math.PI, true); g.events.length = 0; g.killGiant(t, 30, 0.5); assert.ok(!g.events.find((e) => e.type === 'kill').bonuses.riposte); });
