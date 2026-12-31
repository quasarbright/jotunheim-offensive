// The witch in the sky: her spell hunts you, a Supercharged slash sends it back, what kills her, and what her spell does with your last heart.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, input } from './help.js';
import { Witch, hunt } from '../src/witch.js';
import { SEATS } from '../src/starer.js';
import { HEX, HUNT, SCORE, HEARTS, FREEZE } from '../src/config.js';
import { diedAs } from '../src/effects.js';
import { rng, dir } from '../src/math.js';

const OPEN = V(0, 60, 60); // over the roofs, with nothing in the way
const met = (pos = OPEN, off = V(0, 0, -50)) => { const g = fresh(pos.clone()), t = g.addWitch(pos.clone().add(off)); t.here = 1; t.next('wait', 0.05); t.away = 99; return { g, t, p: g.player }; };
// Holds her still in the air while `n` steps go by, or till `done`.
const hold = ({ g, p }, at, n, done = () => false, more = {}) => { const log = []; for (let i = 0; i < n && !done(log); i++) { if (!p.frozen) { p.pos.copy(at); p.prevPos.copy(at); p.vel.set(0, 0, 0); } g.tick(input(p, more)); log.push(...g.events); g.events.length = 0; } return log; };
const thrown = (m, at = OPEN) => { hold(m, at, 300, (l) => l.some((e) => e.type === 'throw'), { look: dir(m.t.pos.clone().sub(at)) }); assert.ok(m.t.spell, 'she never threw'); return m; };
const swing = (p, blue = true) => { p.primed = false; p.slash = 0.05; p.heavy = true; p.cutBlue = blue; };

test('She gathers for a while where you can hear it, throws, and the spell costs you a heart', () => {
  const m = met(), log = hold(m, OPEN, 700, (l) => l.some((e) => e.type === 'spellhit')), when = (k) => log.findIndex((e) => e.type === k); assert.ok(when('gather') >= 0 && when('gather') < when('throw') && when('throw') < when('spellhit')); assert.equal(m.g.hearts, HEARTS.full - HEARTS.spell); assert.ok(log.filter((e) => e.type === 'seek').length > 3); assert.ok(!m.p.stun && m.p.iced, 'it turns her to ice'); assert.equal(m.t.spell, null);
});
test('Her spell only gets faster, and catches anyone who just flies away from it', () => {
  const pos = V(0, 60, 0), vel = V(0, 0, 1).multiplyScalar(HUNT.start), run = V(0, 60, 40); let was = 0, hit = 0; for (let i = 1; i <= HUNT.life * 50 && !hit; i++) { run.z += 30 / 50; hunt(pos, vel, run, i / 50, 0.02); assert.ok(vel.length() >= was - 1e-9); was = vel.length(); if (pos.distanceTo(run) < 1.5) hit = i / 50; } assert.ok(hit > 2 && hit < 8, String(hit));
});
test('It breaks on something solid put in its way, and dies out by itself after a while', () => {
  const m = thrown(met()); m.t.spell.pos.set(0, 60, 40); m.t.world = { ...city.world, raycast: () => ({ dist: 0, normal: V(0, 1, 0), point: V(0, 60, 40) }), blocked: () => false }; hold(m, OPEN, 1); assert.equal(m.t.spell, null);
  const o = thrown(met()); o.t.spell.age = HUNT.life; const log = hold(o, OPEN, 2); assert.ok(log.some((e) => e.type === 'spellbreak')); assert.equal(o.g.hearts, HEARTS.full);
});
test('A Supercharged slash sends it back round anything, it kills her, and nothing runs slow', () => {
  for (const block of [false, true]) {
    const m = thrown(met()), { g, t, p } = m; t.spell.pos.copy(OPEN).add(V(0, 0, -4)); t.spell.was.copy(t.spell.pos); swing(p); let log = hold(m, OPEN, 4); assert.ok(log.some((e) => e.type === 'parry')); assert.ok(t.spell?.back || t.dead); assert.ok(!log.some((e) => e.type === 'focus' && log.findIndex((q) => q.type === 'kill') < 0)); assert.equal(g.hearts, HEARTS.full);
    if (block) t.world = { ...city.world, raycast: (a, d, far) => (a.z < 40 && a.z > 30 ? { dist: 1, normal: V(1, 0, 0), point: a.clone().add(d) } : null), blocked: () => false };
    const kills = g.kills; log = hold(m, OPEN, 200, () => t.dead); const e = log.find((q) => q.type === 'kill'); assert.ok(e, 'it never got to her'); assert.equal(g.kills, kills + 1); assert.equal(e.rank, 'returned'); assert.equal(e.bonuses.parried, SCORE.parried); assert.equal(e.bonuses.hex, SCORE.hex); assert.ok(e.sent); assert.ok(log.length < 400);
  }
});
// Mike: "Let's just make it so every attack parries."
test('A slash that isn’t Supercharged sends it back too', () => { const m = thrown(met()); m.t.spell.pos.copy(OPEN).add(V(0, 0, -4)); m.t.spell.was.copy(m.t.spell.pos); swing(m.p, false); assert.ok(hold(m, OPEN, 1).some((e) => e.type === 'parry')); });
test('The mark on her spell turns red in time: letting go then always meets it', () => {
  for (const off of [V(0, 0, -50), V(40, 10, 20), V(-20, 30, -30)]) { const m = thrown(met(OPEN, off)), { g, t, p } = m; let red = false; for (let i = 0; i < 400 && t.spell && !red; i++) { hold(m, OPEN, 1); if (!t.spell) break; p.primed = true; p.super = p.charged = true; p.heldSlash = true; p.wound = 1.3; red = g.spellMark().some((c) => c.now); p.primed = p.super = p.charged = p.heldSlash = false; } assert.ok(red, 'never red'); let sent = false; for (let i = 0; i < 20 && !sent; i++) { if (i < 16) { swing(p); p.slash = i / 50; } sent = hold(m, OPEN, 1).some((e) => e.type === 'parry'); } assert.ok(sent, 'let go on red, and it still hit'); }
});
test('One full charge kills her, and so do two light slashes', () => {
  const cut = (full, chipped) => { const { g, t } = met(); if (chipped) t.chip(); g.swing = { full }; g.passes = []; g.cut(t, 'neckSpot', 40, 1); return { t, e: g.events.find((e) => e.type === 'kill') }; }; assert.ok(cut(true).e.bonuses.hex); const one = cut(false); assert.ok(!one.e && one.t.chipped && !one.t.dead); assert.ok(cut(false, true).t.dead);
});
test('Any part of her can be cut, but not while she’s out of sight', () => {
  const { g, t, p } = met(); for (const y of [0.3, 1.5, 2.8]) { p.pos.copy(t.pos).add(V(1.6, y, 0)); p.prevPos.copy(p.pos); assert.deepEqual(g.partsInReach(t).map((c) => c.part), ['neckSpot']); } t.here = 0.1; assert.equal(g.partsInReach(t).length, 0); assert.equal(t.capsules().length, 0); t.stage = 'go'; t.here = 0.6; assert.equal(g.partsInReach(t).length, 1, 'she can be hit while she fades');
});
test('Now and then she goes slowly out of sight and turns up somewhere else in the sky, with you in plain sight', () => {
  const m = met(V(0, 30, 100)), { t } = m; t.away = 0; t.next('wait', 9); const was = t.pos.clone(), log = hold(m, V(0, 30, 100), Math.ceil((HEX.fade * 2 + 0.3) * 50)); assert.ok(log.some((e) => e.type === 'fade') && log.some((e) => e.type === 'appear')); assert.ok(t.pos.distanceTo(was) > 8); assert.ok(t.here > 0.9);
  let clear = 0; const rand = rng(4); for (let i = 0; i < 60; i++) { const from = V(-60 + 120 * rand(), 3 + 30 * rand(), 170 * rand()), at = Witch.spot(city.world, rand, from); assert.ok(at.y >= HEX.up[0] && at.y <= HEX.up[1]); if (!city.world.blocked(at, from)) clear++; } assert.ok(clear > 45, String(clear));
});
test('A hook in her takes you to her, and she stays where she is', () => {
  const { g, t, p } = met(OPEN, V(0, 0, -40)); t.away = 0; const h = p.hooks[0]; p.pos.copy(OPEN); let gap = null; for (let i = 0; i < 60; i++) { g.tick(input(p, { look: dir(t.point('chest').sub(p.pos)), eye: p.pos.clone(), snap: true, hooks: [true], reel: true })); if (h.state === 'attached' && gap === null) { gap = [t.pos.clone(), p.pos.clone()]; } } assert.ok(gap, 'the hook never caught her'); assert.ok(t.pos.distanceTo(p.pos) < gap[0].distanceTo(gap[1])); assert.ok(t.pos.distanceTo(gap[0]) < 4 && t.vel.length() < 4); assert.ok(t.here > 0.2);
});
test('With one heart left you turn to ice, go on falling, and shatter on what you hit', () => {
  const m = thrown(met()), { g, p } = m; g.hearts = 1; hold(m, OPEN, 400, () => !!p.frozen); assert.ok(p.frozen && !g.over); p.vel.set(12, 0, 0); const from = p.pos.clone(); let n = 0; while (!g.over && n++ < 400) g.tick(input(p, { x: 1, y: 1, jumpPressed: true })); assert.equal(g.over.how, 'frozen'); assert.equal(diedAs('frozen'), 'Frozen'); assert.ok(p.pos.y < from.y - 5 && p.pos.x > from.x + 5, 'she stopped in the air'); assert.ok(n < FREEZE.most * 50 + 3);
});
test('Frozen standing still, she stands there a moment first', () => { const g = fresh(V(0, 1.03, 60)), p = g.player; for (let i = 0; i < 20; i++) g.tick(input(p)); p.freeze(); let n = 0; while (!g.over && n++ < 200) g.tick(input(p)); assert.ok(Math.abs(n / 50 - FREEZE.stand) < 0.1, String(n)); });
test('Frozen in the middle of a charge, nothing of it goes on in the ice', () => { const g = fresh(V(0, 60, 60)), p = g.player; for (let i = 0; i < 90; i++) { p.pos.set(0, 60, 60); p.vel.set(0, 0, 0); g.tick(input(p, { slash: true })); } assert.ok(p.super); p.freeze(); for (let i = 0; i < 5; i++) { assert.ok(!p.super && !p.charged && !p.primed && !p.blue); g.tick(input(p, { slash: true })); } });
test('Her spell is marked from the throw on, and never red before you’re Supercharged', () => { const { g, t, p } = thrown(met()); p.primed = false; assert.equal(g.spellMark().length, 1); t.spell.pos.copy(p.pos); t.spell.far = 1; assert.ok(!g.spellMark()[0].now); });
test('She comes only after some kills, and never counts as one of the giants in the streets', () => {
  const g = fresh(V(0, 1.03, 60)); g.spawning = true; const up = () => g.giants.filter((t) => t.aloft).length; for (let i = 0; i < 400; i++) g.conjure(); assert.equal(up(), 0); g.kills = HEX.come.at(-1)[0]; for (let i = 0; i < 6000; i++) g.conjure(); assert.equal(up(), HEX.come.at(-1)[1]); g.giants.forEach((t) => assert.ok(t.perched));
});
test('The arrow goes to the spell that’s coming, nearest first', () => { const m = thrown(met()), { t } = m; const far = t.danger; assert.ok(far > 0); t.spell.far = 5; assert.ok(t.danger > far); t.parry(); assert.equal(t.danger, 0); });
test('She only casts where you can see her, and comes to where you look when you never do', () => { const m = met(), { t } = m; t.next('wait', 0.05); const away = { look: V(0, 0, 1) }, log = hold(m, OPEN, 200, () => false, away); assert.ok(!log.some((e) => e.type === 'gather')); const more = hold(m, OPEN, 400, (l) => l.some((e) => e.type === 'gather'), away); assert.ok(more.some((e) => e.type === 'fade') && more.some((e) => e.type === 'gather')); assert.ok(t.pos.clone().sub(OPEN).normalize().dot(away.look) > HEX.view); });
test('She and a laser giant never go for you at the same moment, and both get their turn', () => {
  const m = met(), { g, t, p } = m, s = g.addStarer(SEATS.reduce((a, b) => (b.at.distanceTo(OPEN) < a.at.distanceTo(OPEN) ? b : a))); let both = 0, cast = 0, beams = 0; p.hearts = 3;
  for (let i = 0; i < 4000; i++) { g.hearts = 3; t.away = 99; s.sees = () => true; const look = t.pos.clone().sub(OPEN).normalize(); for (const e of hold(m, OPEN, 1, () => false, { look })) { if (e.type === 'gather') cast++; if (e.type === 'beam') beams++; } if (t.casting && s.stage !== 'rest') both++; if (p.stun || p.frozen) { p.stun = null; p.frozen = null; } if (g.over) break; }
  assert.equal(both, 0); assert.ok(cast >= 3 && beams >= 3, `${cast} spells, ${beams} beams`);
});
test('Flying straight into her as she shatters carries you on through the pieces', () => { const { g, t, p } = met(OPEN, V(0, 0, -30)); t.away = 99; const at = t.point('chest'); p.pos.copy(at).add(V(0, 0, 9)); p.prevPos.copy(p.pos); p.vel.set(0, 0, -40); g.killGiant(t, 0, 0); for (let i = 0; i < 25; i++) g.tick(input(p)); assert.ok(p.pos.z < at.z - 4 && p.vel.z < -30, `${p.pos.z - at.z} ${p.vel.z}`); });
test('Hanging on a hook in her, you stop at arm’s length, and she hardly moves', () => {
  const { g, t, p } = met(OPEN, V(0, 0, -40)); t.away = 99; const from = t.pos.clone(); let least = 99; p.pos.copy(OPEN);
  for (let i = 0; i < 160; i++) { t.spell = null; g.tick(input(p, { look: dir(t.point('chest').sub(p.pos)), eye: p.pos.clone(), snap: true, hooks: [true], reel: true })); least = Math.min(least, t.point('neckSpot', p.pos).distanceTo(p.pos)); }
  assert.ok(least > HEX.hold * 0.8, String(least)); assert.ok(t.point('neckSpot', p.pos).distanceTo(p.pos) < HEX.arm + 2, 'they never met'); assert.ok(t.pos.distanceTo(from) < 11, String(t.pos.distanceTo(from)));
});
test('However fast or wide you go by, the blades are on her when a charged cut lands', () => {
  for (const speed of [15, 45, 80]) for (const wide of [0, 2, 3]) for (const blue of [false, true]) {
    const { g, t, p } = met(OPEN, V(0, 0, -20)); t.away = 99; t.here = 1; const reach = 2.5 * (blue ? 1.8 : 1.3); if (wide + 0.4 > reach) continue; p.pos.set(wide, 60 + 2, 60); p.vel.set(0, 0, -speed); let gap = null, swung = false;
    for (let i = 0; i < 120 && gap === null; i++) { p.vel.set(0, 0, -speed); if (!swung && g.partsInReach(t).length) { swung = true; p.primed = false; p.charge = 9; p.slash = 0; p.heavy = true; p.cutBlue = blue; p.cutHeld = true; g.swing = null; } g.tick(input(p)); if (t.dead) gap = t.point('neckSpot', p.pos).distanceTo(p.pos); }
    assert.ok(gap !== null, `missed at ${speed}, ${wide} wide`); assert.ok(gap < HEX.arm + 0.3 + speed * 0.01, `${gap.toFixed(1)} m off at ${speed}, ${wide} wide`);
  }
});
