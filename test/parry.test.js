// Mike, 2026-12-27: "you should be able to parry the laser", "the beam should go wherever you're aiming when you parry it. And same thing for the tracker projectile from the witch", "it should auto track to the nearest thing that you hit it at", "in frenzy mode, like regular attack should parry".
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, input, has } from './help.js';
import { dir } from '../src/math.js';
import { HEARTS, SCORE, SLASH, TICK } from '../src/config.js';

const AT = V(0, 60, 60), slash = (p, one = false) => { Object.assign(p, { primed: false, slash: 0.05, cutHands: [true, !one] }); };
const go = (g, n, look, done = () => false) => { const log = []; for (let i = 0; i < n && !done(log); i++) { const p = g.player; if (!p.frozen) { p.pos.copy(AT); p.prevPos.copy(AT); p.vel.set(0, 0, 0); } g.tick(input(p, { look, eye: AT.clone() })); log.push(...g.events); g.events.length = 0; } return log; };
const still = (t) => { t.roam = () => {}; t.tryAttack = t.tryBite = () => false; return t; };
// A laser giant in the open whose beam is just about to be on her.
const burning = () => { const g = fresh(AT.clone()), t = g.addStarer({ at: V(0, 45, 0), yaw: Math.PI, slope: 0.6 }); t.wake = 1; for (let i = 0; i < 60; i++) t.sit(0.02); t.stage = 'fire'; t.left = 1.25; t.fire = 0; t.target = AT.clone(); t.end = AT.clone(); t.clear = () => true; return { g, t, p: g.player }; };
const spell = (off = V(0, 0, -50)) => { const g = fresh(AT.clone()), t = g.addWitch(AT.clone().add(off)); t.here = 1; t.next('wait', 99); t.away = 999; const at = AT.clone().addScaledVector(dir(off), 4); t.spell = { pos: at, was: at.clone(), vel: dir(off).multiplyScalar(-50), age: 1, back: false, far: 4 }; return { g, t, p: g.player }; };

test('His beam sent back at him kills him, costs nothing, and pays like her spell does', () => {
  const { g, t, p } = burning(); slash(p); const log = go(g, 8, dir(t.source.sub(AT))), k = log.find((e) => e.type === 'kill'), b = log.find((e) => e.type === 'beamback'); assert.ok(has(log, 'parry') && b && k); assert.equal(b.giant, t); assert.equal(b.hit, t); assert.ok(t.dead); assert.equal(k.rank, 'returned'); assert.equal(k.bonuses.parried, SCORE.parried); assert.equal(g.hearts, HEARTS.full);
  assert.ok(t.back && t.back.from.distanceTo(p.pos) < 0.1); const from = t.back.from.clone(); p.pos.add(V(9, 0, 0)); g.tick(input(p, { look: V(0, 0, -1), eye: AT.clone() })); assert.ok(t.back.from.distanceTo(from) < 1e-6, 'its start went along with her'); go(g, 60, V(0, 0, -1)); assert.equal(t.back, null, 'it never ends');
});
test('Aimed anywhere at another giant it kills that one, a warrior in all his armor too, at nothing it only burns the wall', () => {
  const next = (pick, warrior = false) => { const { g, t, p } = burning(), o = still(g.addGiant(V(24, 30, 40), 0, warrior)); g.world.raycast = () => null; slash(p); const log = go(g, 8, pick(o)); return { g, t, o, log }; };
  const a = next((o) => dir(o.point('neckSpot', AT).sub(AT))); assert.ok(a.o.dead && !a.t.dead);
  for (const warrior of [false, true]) for (const part of ['calfR', 'wristL', 'chest', 'neckSpot']) { const b = next((o) => dir(o.point(part).sub(AT)), warrior), k = b.log.find((e) => e.type === 'kill'); assert.ok(b.o.dead && !b.t.dead && k.bonuses.parried === SCORE.parried, `${part} ${warrior}: ${b.log.map((e) => e.type)}`); }
  const c = next(() => V(0, 1, 0)); assert.ok(!c.o.dead && !c.t.dead && has(c.log, 'beamback')); assert.equal(c.g.hearts, HEARTS.full); go(c.g, 70, V(0, 1, 0)); assert.equal(c.g.hearts, HEARTS.full, 'the beam she met still burned her');
});
// Mike: "Let's just make it so every attack parries."
test('Any slash meets the beam and her spell, one with a single axe too', () => {
  const a = burning(); slash(a.p, true); assert.ok(has(go(a.g, 8, dir(a.t.source.sub(AT))), 'parry')); assert.ok(a.t.dead, 'and it still hits like it always did');
  const c = spell(); slash(c.p, true); assert.ok(has(go(c.g, 1, V(0, 0, -1)), 'parry')); const none = spell(); assert.ok(!has(go(none.g, 1, V(0, 0, -1)), 'parry'), 'with no slash at all');
});
test('A tap on the red mark sends her spell back, with nothing wound up', () => {
  for (const speed of [25, 45, 70]) { const { g, t, p } = spell(V(0, 0, -50)); t.spell.pos.copy(AT).add(V(0, 0, -45)); t.spell.was.copy(t.spell.pos); t.spell.vel.set(0, 0, speed); t.spell.age = 0; let red = false, sent = false; for (let i = 0; i < 200 && t.spell && !sent; i++) { p.pos.copy(AT); p.prevPos.copy(AT); p.vel.set(0, 0, 0); red ||= g.spellMark().some((m) => m.part === 'spell' && m.now); g.tick(input(p, { look: V(0, 0, -1), eye: AT.clone(), slash: false, slashTap: red && !p.primed && !p.attacking })); sent = g.events.some((e) => e.type === 'parry'); assert.ok(!g.events.some((e) => e.type === 'spellhit'), `${speed}: it hit her`); g.events.length = 0; } assert.ok(red && sent, `${speed}`); }
});
test('Her spell chases whoever is nearest to her aim, wherever he goes, and only flies straight with nobody there', () => {
  const o = spell(V(0, 20, -40)), t = still(o.g.addGiant(V(40, 0, 50), 0)), look = dir(t.point('neckSpot', AT).sub(AT).add(V(0, 0, 12))); slash(o.p); let log = go(o.g, 1, look); assert.equal(o.t.spell.goal.giant, t); for (let i = 0; i < 150 && !t.dead; i++) { t.pos.x += 14 * TICK; log = log.concat(go(o.g, 1, look)); } assert.ok(t.dead && !o.t.dead); { const k = log.find((e) => e.type === 'kill'); assert.equal(k.bonuses.parried, SCORE.parried); assert.notEqual(k.rank, 'returned', 'he never sent it'); }
  const n = spell(V(0, 20, -40)); slash(n.p); go(n.g, 1, V(0, 1, 0)); assert.equal(n.t.spell.goal, null); const was = n.t.spell.pos.clone(); go(n.g, 10, V(0, 1, 0)); assert.ok(dir(n.t.spell.pos.clone().sub(was)).y > 0.999); assert.ok(has(go(n.g, 300, V(0, 1, 0)), 'spellbreak')); assert.ok(!n.t.dead && !n.t.spell);
  const s = spell(V(0, 5, -40)); slash(s.p); go(s.g, 60, dir(V(0, 5, -40)), () => s.t.dead); assert.ok(s.t.dead, 'and at herself');
});
test('Letting go on the red mark always meets the beam', () => {
  for (const early of [0.02, 0.06, 0.1]) { const { g, t, p } = burning(); t.stage = 'hold'; t.left = early; t.fire = 0; Object.assign(p, { primed: true, winds: [1, 1], heldSlash: true }); const m = g.spellMark().find((c) => c.giant === t); assert.ok(m && m.now, String(early)); const log = go(g, 40, dir(t.source.sub(AT)), (l) => has(l, 'parry') || has(l, 'burned')); assert.ok(has(log, 'parry'), `${early}: ${log.map((e) => e.type)}`); }
});
// Mike: "his laser actually hurts other enemies. So you could trick him into lasering people".
test('His beam kills whoever else stands in it, wherever it touches him, armor or not, and the kill is hers', () => {
  const met = (pick, setup = () => {}) => { const { g, t, p } = burning(), o = still(g.addGiant(V(3, 30, 30), 0)); o.helmet = false; o.armor = {}; setup(o); g.world.raycast = () => null; const at = pick(o), aim = () => { t.target = t.source.clone().lerp(at, 1.6); t.end = t.target.clone(); }; t.chase = aim; aim(); p.vel.set(0, 0, 0); const log = go(g, 20, V(0, 1, 0)); return { g, t, o, log }; };
  const a = met((o) => o.point('eyes').clone()), k = a.log.find((e) => e.type === 'kill'); assert.ok(a.o.dead && k && !a.t.dead, a.log.map((e) => e.type).join()); assert.equal(k.bonuses.friendly, SCORE.friendly); assert.equal(a.g.kills, 1); assert.ok(a.g.score >= SCORE.friendly && k.rank !== 'returned');
  for (const armored of [false, true]) for (const part of ['calfR', 'wristL', 'chest', 'eyes']) { const b = met((o) => o.point(part).clone(), (o) => { if (armored) { o.helmet = true; o.armor = { armL: true, armR: true, legL: true, legR: true }; } }); assert.ok(b.o.dead && !b.t.dead && b.log.filter((e) => e.type === 'kill').length === 1, `${part} ${armored}: ${b.log.map((e) => e.type)}`); }
  const far = met((o) => o.point('eyes').clone().add(V(0, 9, 0))); assert.ok(!far.o.dead && !has(far.log, 'scorched'));
});
// Mike: "If a laser hits an enemy anywhere, they die. That includes parries too."
test('Sent back, the beam also kills whoever is between her and what she aimed at, a witch or another laser giant as well', () => {
  const { g, t, p } = burning(); g.world.raycast = () => null; const far = still(g.addGiant(V(0, 60 - 14, -10), 0)); void far; const way = V(0, 0, 1), near = still(g.addGiant(V(0, 50, 90), 0, true)), witch = g.addWitch(V(1, 60, 130)); witch.here = 1; witch.next('wait', 99); witch.away = 999; witch.pos.copy(V(0, 60 - witch.point('chest').y + witch.pos.y, 130)); witch.tick?.(null, []);
  slash(p); const log = go(g, 8, way); assert.ok(near.dead && witch.dead && !t.dead, log.map((e) => e.type).join()); assert.equal(log.filter((e) => e.type === 'kill').length, 2);
});
