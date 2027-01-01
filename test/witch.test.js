// The witch in the sky: her spell hunts you, a slash sends it back, what kills her, and what her spell does with your last heart.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, input } from './help.js';
import { Witch, hunt } from '../src/witch.js';
import { capOf, BEHIND, HEX, HUNT, SCORE, HEARTS, FREEZE, SLASH } from '../src/config.js';
import { diedAs } from '../src/effects.js';
import { rng, dir } from '../src/math.js';
import { closestOnSegment } from '../src/world.js';
import { inView } from '../src/hud.js';

const OPEN = V(0, 60, 60); // over the roofs, with nothing in the way
const met = (pos = OPEN, off = V(0, 0, -50)) => { const g = fresh(pos.clone()), t = g.addWitch(pos.clone().add(off)); t.here = 1; t.next('wait', 0.05); t.away = 99; return { g, t, p: g.player }; };
// Holds her still in the air while `n` steps go by, or till `done`.
const hold = ({ g, p }, at, n, done = () => false, more = {}) => { const log = []; for (let i = 0; i < n && !done(log); i++) { if (!p.frozen) { p.pos.copy(at); p.prevPos.copy(at); p.vel.set(0, 0, 0); } g.tick(input(p, more)); log.push(...g.events); g.events.length = 0; } return log; };
const thrown = (m, at = OPEN) => { hold(m, at, 300, (l) => l.some((e) => e.type === 'throw'), { look: dir(m.t.pos.clone().sub(at)) }); assert.ok(m.t.spell, 'she never threw'); return m; };
const swing = (p, both = true) => { p.primed = false; p.slash = 0.05; p.cutHands = [true, both]; };

test('She gathers for a while where you can hear it, throws, and the spell costs you a heart', () => {
  const m = met(), log = hold(m, OPEN, 700, (l) => l.some((e) => e.type === 'spellhit')), when = (k) => log.findIndex((e) => e.type === k); assert.ok(when('gather') >= 0 && when('gather') < when('throw') && when('throw') < when('spellhit')); assert.equal(m.g.hearts, HEARTS.full - HEARTS.spell); assert.ok(log.filter((e) => e.type === 'seek').length >= 2, 'you hear it on its way, till the ting'); assert.ok(!m.p.stun && m.p.iced, 'it turns her to ice'); assert.equal(m.t.spell, null);
});
test('Her spell only gets faster, and catches anyone who just flies away from it', () => {
  const pos = V(0, 60, 0), vel = V(0, 0, 1).multiplyScalar(HUNT.speed), run = V(0, 60, 40); let hit = 0; for (let i = 1; i <= HUNT.life * 50 && !hit; i++) { run.z += 30 / 50; hunt(pos, vel, run, i / 50, 0.02); assert.ok(Math.abs(vel.length() - HUNT.speed) < 1e-6); if (pos.distanceTo(run) < 1.5) hit = i / 50; } assert.ok(hit > 2 && hit < 8, String(hit));
});
test('It breaks on something solid put in its way, and dies out by itself after a while', () => {
  const m = thrown(met()); m.t.spell.pos.set(0, 60, 40); m.t.world = { ...city.world, collideSphere() {}, raycast: () => ({ dist: 0, normal: V(0, 1, 0), point: V(0, 60, 40) }), blocked: () => false }; hold(m, OPEN, 1); assert.equal(m.t.spell, null);
  const o = thrown(met()); o.t.spell.age = HUNT.life; const log = hold(o, OPEN, 2); assert.ok(log.some((e) => e.type === 'spellbreak')); assert.equal(o.g.hearts, HEARTS.full);
});
test('A slash sends it back round anything, it kills her, and nothing runs slow', () => {
  for (const block of [false, true]) {
    const m = thrown(met()), { g, t, p } = m; t.spell.pos.copy(OPEN).add(V(0, 0, -4)); t.spell.was.copy(t.spell.pos); swing(p); let log = hold(m, OPEN, 4); assert.ok(log.some((e) => e.type === 'parry')); assert.ok(t.spell?.back || t.dead); assert.ok(!log.some((e) => e.type === 'focus' && log.findIndex((q) => q.type === 'kill') < 0)); assert.equal(g.hearts, HEARTS.full);
    if (block) t.world = { ...city.world, collideSphere() {}, raycast: (a, d, far) => (a.z < 40 && a.z > 30 ? { dist: 1, normal: V(1, 0, 0), point: a.clone().add(d) } : null), blocked: () => false };
    const kills = g.kills; log = hold(m, OPEN, 200, () => t.dead); const e = log.find((q) => q.type === 'kill'); assert.ok(e, 'it never got to her'); assert.equal(g.kills, kills + 1); assert.equal(e.rank, 'returned'); assert.equal(e.bonuses.parried, SCORE.parried); assert.equal(e.bonuses.hex, SCORE.hex); assert.ok(e.sent); assert.ok(log.length < 400);
  }
});
// Mike: "Let's just make it so every attack parries."
test('A slash with one axe sends it back too', () => { const m = thrown(met()); m.t.spell.pos.copy(OPEN).add(V(0, 0, -4)); m.t.spell.was.copy(m.t.spell.pos); swing(m.p, false); assert.ok(hold(m, OPEN, 1).some((e) => e.type === 'parry')); });
test('A slash let go once her spell is in time always meets it', () => {
  for (const off of [V(0, 0, -50), V(40, 10, 20), V(-20, 30, -30)]) { const m = thrown(met(OPEN, off)), { g, t, p } = m; let red = false; for (let i = 0; i < 400 && t.spell && !red; i++) { hold(m, OPEN, 1); if (!t.spell) break; p.primed = p.heldSlash = true; p.winds = [1, 1]; red = g.spellMark().some((c) => c.now); p.primed = p.heldSlash = false; } assert.ok(red, 'never red'); let sent = false; for (let i = 0; i < 20 && !sent; i++) { if (i < 16) { swing(p); p.slash = i / 50; } sent = hold(m, OPEN, 1).some((e) => e.type === 'parry'); } assert.ok(sent, 'let go on red, and it still hit'); }
});
// Mike, 12-31: "Witches should die in one hit."
test('Any slash kills her, with one axe or two, and pays the same', () => {
  const cut = (hits) => { const { g, t } = met(); g.swing = { hits }; g.passes = []; g.cut(t, 'neckSpot', 40, 1); assert.ok(t.dead); return g.events.find((e) => e.type === 'kill'); }; assert.ok(cut(2).bonuses.hex); assert.equal(cut(1).points, cut(2).points);
});
test('Any part of her can be cut, but not while she’s out of sight', () => {
  const { g, t, p } = met(); for (const y of [0.3, 1.5, 2.8]) { p.pos.copy(t.pos).add(V(1.6, y, 0)); p.prevPos.copy(p.pos); assert.deepEqual(g.partsInReach(t).map((c) => c.part), ['neckSpot']); } t.here = 0.1; assert.equal(g.partsInReach(t).length, 0); assert.equal(t.capsules().length, 0); t.stage = 'go'; t.here = 0.6; assert.equal(g.partsInReach(t).length, 1, 'she can be hit while she fades');
});
test('Now and then she goes slowly out of sight and turns up somewhere else in the sky, with you in plain sight', () => {
  const m = met(V(0, 30, 100)), { t } = m; t.away = 0; t.next('wait', 9); const was = t.pos.clone(), log = hold(m, V(0, 30, 100), Math.ceil((HEX.fade * 2 + 0.3) * 50)); assert.ok(log.some((e) => e.type === 'fade') && log.some((e) => e.type === 'appear')); assert.ok(t.pos.distanceTo(was) > 8); assert.ok(t.here > 0.9);
  let clear = 0; const rand = rng(4); for (let i = 0; i < 60; i++) { const from = V(-60 + 120 * rand(), 3 + 30 * rand(), 170 * rand()), at = Witch.spot(city.world, rand, from); assert.ok(at.y >= HEX.up[0] && at.y <= HEX.up[1]); if (!city.world.blocked(at, from)) clear++; } assert.ok(clear > 45, String(clear));
});
// Mike: "It's possible for the witch to teleport into the wall." Her reach, from the drawn model: 2.6 m out from the middle, from 2.3 m under her spot to 4.1 over it.
const parts = (at) => [-2.3, -1, 0.5, 2, 4.1].flatMap((y) => [[0, 0], ...Array.from({ length: 8 }, (_, i) => [2.6 * Math.sin(i * Math.PI / 4), 2.6 * Math.cos(i * Math.PI / 4)])].map(([x, z]) => at.clone().add(V(x, y, z)))), stuck = (at) => parts(at).some((q) => q.y < 0 || city.world.convexes.some((c) => c.planes.every((pl) => pl.n.dot(q) < pl.d)));
test('Wherever she turns up or drifts, all of her is clear of walls, houses, towers and trees', () => {
  const rand = rng(7), xs = city.world.convexes.map((c) => [c.min.x, c.max.x, c.min.z, c.max.z]), x0 = Math.min(...xs.map((c) => c[0])), x1 = Math.max(...xs.map((c) => c[1])), z0 = Math.min(...xs.map((c) => c[2])), z1 = Math.max(...xs.map((c) => c[3])), bad = [];
  for (let i = 0; i < 1500; i++) { const from = V(x0 + (x1 - x0) * rand(), 2 + 60 * rand() ** 2, z0 + (z1 - z0) * rand()); city.world.bounds(from, V()); const look = i % 2 ? V(rand() - 0.5, 0, rand() - 0.5).normalize() : null, at = Witch.spot(city.world, rand, from, look); if (stuck(at)) bad.push(at.toArray().map(Math.round).join()); } assert.deepEqual(bad, [], `${bad.length} of 1500`);
  for (let i = 0; i < 60; i++) { const from = V(x0 + (x1 - x0) * rand(), 20, z0 + (z1 - z0) * rand()); city.world.bounds(from, V()); const t = new Witch(city, Witch.spot(city.world, rand, from), 0, rand); for (let k = 0; k < 1500; k++) { t.float({ pos: from }, 0.02); if (k % 25 === 0 && stuck(t.pos)) bad.push(t.pos.toArray().map(Math.round).join()); } } assert.deepEqual(bad, [], 'drifting');
});
test('A hook in her takes you to her, and she stays where she is', () => {
  const { g, t, p } = met(OPEN, V(0, 0, -40)); t.away = 0; const h = p.hooks[0]; p.pos.copy(OPEN); let gap = null; for (let i = 0; i < 60; i++) { g.tick(input(p, { look: dir(t.point('chest').sub(p.pos)), eye: p.pos.clone(), snap: true, hooks: [true], reel: true })); if (h.state === 'attached' && gap === null) { gap = [t.pos.clone(), p.pos.clone()]; } } assert.ok(gap, 'the hook never caught her'); assert.ok(t.pos.distanceTo(p.pos) < gap[0].distanceTo(gap[1])); assert.ok(t.pos.distanceTo(gap[0]) < 4 && t.vel.length() < 4); assert.ok(t.here > 0.2);
});
test('With one heart left you turn to ice, go on falling, and shatter on what you hit', () => {
  const m = thrown(met()), { g, p } = m; g.hearts = 1; hold(m, OPEN, 400, () => !!p.frozen); assert.ok(p.frozen && !g.over); p.vel.set(12, 0, 0); const from = p.pos.clone(); let n = 0; while (!g.over && n++ < 400) g.tick(input(p, { x: 1, y: 1, jumpPressed: true })); assert.equal(g.over.how, 'frozen'); assert.equal(diedAs('frozen'), 'Frozen'); assert.ok(p.pos.y < from.y - 5 && p.pos.x > from.x + 5, 'she stopped in the air'); assert.ok(n < FREEZE.most * 50 + 3);
});
test('Frozen standing still, she stands there a moment first', () => { const g = fresh(V(0, 1.03, 60)), p = g.player; for (let i = 0; i < 20; i++) g.tick(input(p)); p.freeze(); let n = 0; while (!g.over && n++ < 200) g.tick(input(p)); assert.ok(Math.abs(n / 50 - FREEZE.stand) < 0.1, String(n)); });
test('Frozen while she winds up, nothing of it goes on in the ice', () => { const g = fresh(V(0, 60, 60)), p = g.player; for (let i = 0; i < 90; i++) { p.pos.set(0, 60, 60); p.vel.set(0, 0, 0); g.tick(input(p, { slash: true })); } assert.ok(p.ready); p.freeze(); for (let i = 0; i < 5; i++) { assert.ok(!p.ready && !p.primed); g.tick(input(p, { slash: true })); } });
test('Her spell counts from the throw on, and never in time before you’re ready', () => { const { g, t, p } = thrown(met()); p.primed = false; assert.equal(g.spellMark().length, 1); t.spell.pos.copy(p.pos); t.spell.far = 1; assert.ok(!g.spellMark()[0].now); });
test('She comes only after some kills, and never counts as one of the giants in the streets', () => {
  const g = fresh(V(0, 1.03, 60)); g.spawning = true; const up = () => g.giants.filter((t) => t.aloft).length; for (let i = 0; i < 400; i++) g.conjure(); assert.equal(up(), 0); g.kills = HEX.come.at(-1)[0]; for (let i = 0; i < 6000; i++) g.conjure(); assert.equal(up(), capOf(HEX, g.kills)); g.giants.forEach((t) => assert.ok(t.perched));
});
test('With `BEHIND` off she only casts where you can see her, and comes to where you look when you never do', () => { BEHIND.on = false; const m = met(), { t } = m; t.next('wait', 0.05); const away = { look: V(0, 0, 1) }, log = hold(m, OPEN, 200, () => false, away); assert.ok(!log.some((e) => e.type === 'gather')); const more = hold(m, OPEN, 400, (l) => l.some((e) => e.type === 'gather'), away); BEHIND.on = true; assert.ok(more.some((e) => e.type === 'fade') && more.some((e) => e.type === 'gather')); assert.ok(t.pos.clone().sub(OPEN).normalize().dot(away.look) > HEX.view); });
// Mike: "let's try dropping it ... Right now I want there to be threats that you have to deal with ASAP".
test('She casts behind your back too, from where she is', () => { const m = met(), { t } = m; t.next('wait', 0.05); const log = hold(m, OPEN, 200, () => false, { look: V(0, 0, 1) }); assert.ok(log.some((e) => e.type === 'gather') && !log.some((e) => e.type === 'fade')); assert.ok(t.pos.z < OPEN.z); });
// Mike: "I have multiple laser guys constantly on me, which is actually a really good thing".
test('She and a laser giant both go for you, at the same time too, but never begin within half a second of each other', () => {
  const m = met(), { g, t, p } = m, s = g.addStarer({ at: V(12, 0, 210), yaw: 0, slope: 0 }) /* straight behind her, where his beam never cuts the witch down */; let cast = 0, beams = 0, both = 0; const began = []; p.hearts = 3;
  for (let i = 0; i < 4000; i++) { g.hearts = 3; t.away = 99; s.sees = () => true; const look = t.pos.clone().sub(OPEN).normalize(); for (const e of hold(m, OPEN, 1, () => false, { look })) { if (e.type === 'gather') { cast++; began.push(i); } if (e.type === 'stare') began.push(i); if (e.type === 'beam') beams++; } if (t.casting && s.stage !== 'rest') both++; if (p.stun || p.frozen) { p.stun = null; p.frozen = null; } if (g.over) break; }
  assert.ok(both > 0 && cast >= 3 && beams >= 3, `${both} ${cast} spells, ${beams} beams`); for (let i = 1; i < began.length; i++) assert.ok(began[i] - began[i - 1] >= 25, `${began[i - 1]} ${began[i]}`);
});
test('Flying straight into her as she shatters carries you on through the pieces', () => { const { g, t, p } = met(OPEN, V(0, 0, -30)); t.away = 99; const at = t.point('chest'); p.pos.copy(at).add(V(0, 0, 9)); p.prevPos.copy(p.pos); p.vel.set(0, 0, -40); g.killGiant(t, 0, 0); for (let i = 0; i < 25; i++) g.tick(input(p)); assert.ok(p.pos.z < at.z - 4 && p.vel.z < -30, `${p.pos.z - at.z} ${p.vel.z}`); });
test('Hanging on a hook in her, you stop at arm’s length, and she hardly moves', () => {
  const { g, t, p } = met(OPEN, V(0, 0, -40)); t.away = 99; const from = t.pos.clone(); let least = 99; p.pos.copy(OPEN);
  for (let i = 0; i < 160; i++) { t.spell = null; g.tick(input(p, { look: dir(t.point('chest').sub(p.pos)), eye: p.pos.clone(), snap: true, hooks: [true], reel: true })); least = Math.min(least, t.point('neckSpot', p.pos).distanceTo(p.pos)); }
  assert.ok(least > HEX.hold * 0.8, String(least)); assert.ok(t.point('neckSpot', p.pos).distanceTo(p.pos) < HEX.arm + 2, 'they never met'); assert.ok(t.pos.distanceTo(from) < 11, String(t.pos.distanceTo(from)));
});
test('However fast or wide you go by, the blades are on her when a cut lands', () => {
  for (const speed of [15, 45, 80]) for (const wide of [0, 2, 3]) for (const blue of [false, true]) {
    const { g, t, p } = met(OPEN, V(0, 0, -20)); t.away = 99; t.here = 1; const reach = 2.5 * SLASH.reach; if (wide + 0.4 > reach) continue; p.pos.set(wide, 60 + 2, 60); p.vel.set(0, 0, -speed); let gap = null, swung = false;
    for (let i = 0; i < 120 && gap === null; i++) { p.vel.set(0, 0, -speed); if (!swung && g.partsInReach(t).length) { swung = true; p.primed = false; p.slash = 0; p.cutHands = [true, blue]; g.swing = null; } g.tick(input(p)); if (t.dead) gap = t.point('neckSpot', p.pos).distanceTo(p.pos); }
    assert.ok(gap !== null, `missed at ${speed}, ${wide} wide`); assert.ok(gap < HEX.arm + 0.3 + speed * 0.01, `${gap.toFixed(1)} m off at ${speed}, ${wide} wide`);
  }
});

test('A spell on its way only gets a mark while it’s off the screen, and one right at the edge doesn’t flicker', () => {
  const at = (x, y, z = 0.9) => V(x, y, z); for (const q of [at(0, 0), at(0.9, -0.9)]) assert.ok(inView(q)); for (const q of [at(1.1, 0), at(0, -1.2), at(0, 0, 1.4)]) assert.ok(!inView(q)); assert.ok(!inView(at(1.05, 0))); assert.ok(inView(at(1.05, 0), true)); });
// Mike: "It also seems like the witch misses you so badly with the tracker. She shoots like below herself when you're right next to her."
test('Close to her the spell leaves straight at you, never through her own body, and gets you if you hold still or come at her', () => {
  const rand = rng(5), clear = { raycast: () => null, blocked: () => false, collideSphere() {} }, moves = { still: () => V(), falling: () => V(0, -25, 0), swinging: (o) => V(-o.z, 0, o.x).normalize().multiplyScalar(30), 'coming at her': (o) => o.clone().normalize().multiplyScalar(-20) };
  for (const [how, move] of Object.entries(moves)) for (let k = 0; k < 24; k++) {
    const { g, t, p } = met(V(0, 150, 60)); t.world = clear; const a = k * 0.8, e = (rand() - 0.5) * 1.6, o = V(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(3 + 12 * k / 24), say = `${how}, ${o.length().toFixed(0)} m off`; p.pos.copy(t.point('chest')).add(o); p.prevPos.copy(p.pos); p.vel.copy(move(o)); t.next('gather', 0.001); t.tick(p, []); const s = t.spell, [c] = t.shape, way = dir(s.vel); assert.ok(s, say);
    assert.ok(way.angleTo(dir(p.pos.clone().sub(s.pos))) < 0.15, `${say}: aimed ${(way.angleTo(dir(p.pos.clone().sub(s.pos))) * 57.3).toFixed(0)} degrees off`); for (let d = 0; d < 3; d += 0.2) assert.ok(closestOnSegment(s.pos.clone().addScaledVector(way, d), c.a, c.b).distanceTo(s.pos.clone().addScaledVector(way, d)) > c.r, `${say}: through her`);
    let hit = false; for (let i = 0; i < 100 && t.spell && !hit; i++) { p.prevPos.copy(p.pos); if (how !== 'coming at her' || p.pos.distanceTo(t.point('chest')) > 3) p.pos.addScaledVector(p.vel, 0.02); t.tick(p, []); hit = !!t.spell && t.touches(p); } if (['still', 'coming at her'].includes(how)) assert.ok(hit, `${say}: missed`);
  }
});
test('Even from right beside her a slash as she throws sends it back', () => {
  for (const d of [4, 7]) { const m = met(OPEN, V(0, 0, -d)), { g, t, p } = m; t.next('gather', 0.05); let back = false; for (let i = 0; i < 40 && !back; i++) { if (t.stage === 'throw' && !p.attacking && !m.cut) { m.cut = true; swing(p); } back = hold(m, OPEN, 1, () => false, { look: dir(t.pos.clone().sub(OPEN)) }).some((e) => e.type === 'parry'); } assert.ok(back, `${d} m`); }
});
// Mike: "the ice tracker should always just get launched right at you, regardless of distance. No need to do the where you're going."
test('Her spell is launched straight at you from any distance, however fast you go', () => {
  for (const d of [8, 20, 40, 70, 110]) for (const v of [V(60, 0, 0), V(0, 0, 45), V(-30, 20, 30)]) { const { g, t, p } = met(V(0, 150, 60)); t.world = { raycast: () => null, blocked: () => false, collideSphere() {} }; p.pos.copy(t.point('chest')).add(V(0, -0.3, 1).normalize().multiplyScalar(d)); p.vel.copy(v); t.next('gather', 0.001); t.tick(p, []); const s = t.spell; assert.ok(s, `${d} m`); assert.ok(dir(s.vel).angleTo(dir(p.pos.clone().sub(s.pos))) < 0.02, `${d} m`); }
});
// Mike: "something is going for you, and then you make it hit a wall by running into the wall, but then quickly changing direction, and it can't turn that fast, so it just hits the wall".
// Then, 2027-01-01: "maybe we could just make it better at turning. So that like you actually have to kind of worry about it or be going really fast or really crazy directions." So now it often makes that turn too, a little wide, and you still get away.
test('Flying at a wall with her spell behind you and turning away late gets you away from it, and it gets you if you dawdle', () => {
  const chase = (go, gap, side, secs, wall) => { const p = V(-60, 20, 0), s = V(-60 - gap, 20, side), vel = dir(p.clone().sub(s)).multiplyScalar(HUNT.speed); for (let t = 0; t < secs; t += 0.02) { const v = go(p, t); p.addScaledVector(v, 0.02); if (wall) p.x = Math.min(p.x, -1); hunt(s, vel, p, t, 0.02); if (s.distanceTo(p) < HEX.hit) return 'hit'; if (wall && s.x > 0) return 'wall'; } return 'lost'; };
  for (const v of [40, 50, 60]) for (const gap of [5, 10, 15]) for (const side of [-6, 0, 6]) { const end = chase((p) => (-p.x > v * 0.2 + 1 ? V(v, 0, 0) : V(0, 0, v)), gap, side, 5, true), at = `${v} m/s, ${gap} behind, ${side} off: ${end}`; assert.notEqual(end, 'hit', at); }
  for (const v of [0, 5]) for (const turn of [0, 0.4]) for (const a of [0, 1.5, 3, 4.6]) assert.equal(chase((p, t) => V(Math.cos(a + turn * t), 0, Math.sin(a + turn * t)).multiplyScalar(v), 50, 0, HUNT.life, false), 'hit', `drifting at ${v}, ${a}, turning ${turn}`);
});
test('Swinging about or curving at an ordinary speed doesn’t shake her spell, and flying really fast does', () => {
  const rate = (speed, way) => { let hits = 0; const r = rng(5), N = 60; for (let i = 0; i < N; i++) { const a = r() * 6.28, f = r() * 6, o = (0.3 + 0.5 * r()) * (r() < 0.5 ? -1 : 1), b = r() * 6.28, d = 38 + 30 * r(), p = V(0, 60, 0), s = V(Math.sin(b) * d, 60 + 15 * r(), Math.cos(b) * d), vel = dir(p.clone().sub(s)).multiplyScalar(HUNT.speed); for (let t = 0.02; t < HUNT.life; t += 0.02) { const [yaw, up] = way(t, a, f, o); p.add(V(Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up)).multiplyScalar(speed * 0.02)); hunt(s, vel, p, t, 0.02); if (s.distanceTo(p) < HEX.hit) { hits++; break; } } } return hits / N; };
  const swing = (t, a, f) => [a + 0.7 * Math.sin(t * 2.1 + f), 0.6 * Math.sin(t * 4.2 + f)], curve = (t, a, f, o) => [a + o * t, 0]; for (const way of [swing, curve]) { assert.ok(rate(25, way) > 0.7, `${rate(25, way)}`); assert.ok(rate(60, way) < 0.1); }
});
test('Slashed right in front of her as she throws, it’s an ordinary kill: her spell was never seen flying', () => {
  for (const [far, rank] of [[5, null], [25, 'returned']]) { const at = V(0, 60, far), m = thrown(met(at)), { g, t, p } = m, c = t.point('neckSpot'); p.pos.copy(c).add(V(0, 0, far)); t.spell.pos.copy(c).lerp(p.pos, 0.6); t.spell.was.copy(t.spell.pos); swing(p); const here = p.pos.clone(), log = hold(m, here, 60, () => t.dead), e = log.find((q) => q.type === 'kill'); assert.ok(e, `${far}: ${log.map((q) => q.type)}`); assert.equal(e.rank === 'returned', rank === 'returned', `${far}: ${e.rank}`); assert.equal(e.bonuses.hex, SCORE.hex); assert.equal(!!e.bonuses.parried, rank === 'returned'); }
});
// Mike: "make the same noise as the valkyrie parry-able when an ice tracker becomes parry-able. and the same twinkle". It did all along, under a chime just as loud, on a star just as white.
test('From the moment a slash would send it back, nothing chimes over the “ting”, and it says so again if you got away', () => {
  const m = met(), log = hold(m, OPEN, 700, (l) => l.some((e) => e.type === 'spellhit')), at = log.findIndex((e) => e.type === 'parryready'); assert.ok(at > 0); assert.ok(log.slice(0, at).some((e) => e.type === 'seek')); assert.ok(!log.slice(at).some((e) => e.type === 'seek'), 'it chimes over the ting');
  const n = met(); hold(n, OPEN, 700, (l) => l.some((e) => e.type === 'parryready')); assert.ok(n.t.spell.ready); const away = n.t.spell.pos.clone().add(dir(OPEN.clone().sub(n.t.spell.pos)).multiplyScalar(90)); hold(n, away, 1); assert.ok(!n.t.spell || !n.t.spell.ready, 'still twinkling at somebody far away');
});
