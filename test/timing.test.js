import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, has, charge, input as inputOf } from './help.js';
import { rng } from '../src/math.js';
import { gradeKill, rankOf, cutsNow } from '../src/game.js';
import { bonusLines } from '../src/hud.js';
import { RANK } from '../src/config.js';

// Flies level past the neck and lets go `off` seconds after the closest point (before it when negative).
const past = (speed, off, dx = 0.9, dy = 0.4, hold = 9) => { const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), n = t.point('neckSpot').clone(), p = g.player; t.roam = () => {}; p.reset(V(n.x + dx, n.y + dy, n.z + speed * 0.7)); p.vel.set(0, 0, -speed); g.events.length = 0; if (hold > 1) charge(p); const when = Math.round((0.7 + off) * 50), log = []; for (let i = 0; i < 80; i++) { if (p.pos.z > n.z - 1) p.vel.y = 0.26; log.push(...run(g, 1, () => ({ slash: i < when && i >= when - hold * 50 }))); } return log; };
test('A neck cut counts if you come close enough during the swing, or were up to 0.2 s before it', () => { for (const v of [22, 35, 55]) { for (const off of [-0.3, -0.2, -0.1, 0, 0.06, Math.min(0.17, 7.6 / v)]) assert.ok(has(past(v, off), 'kill'), `${v} m/s, ${off} s`); for (const off of [-0.6, -0.54, 0.32, 0.4]) assert.ok(!has(past(v, off), 'kill'), `${v} m/s, ${off} s`); } });
test('A swing that goes by a neck says nothing about why it missed', () => { let n = 0; for (const v of [22, 35, 55]) for (const off of [-0.7, -0.5, 0.3, 0.45]) for (const dx of [0, 0.9, 3]) for (const e of past(v, off, dx)) if (e.type === 'miss') { n++; assert.equal(e.why, undefined); } assert.ok(n); });
test('A late release can’t save a pass that was too wide', () => { assert.ok(!has(past(35, 0.06, 3.1, 0, 0.3), 'kill')); assert.ok(!has(past(35, 0.06, 3.7, 0), 'kill')); });
// Hangs at a spot, not moving at all, and lets go.
const still = (spot, prep = () => {}) => { const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), p = g.player; t.roam = () => {}; prep(t, g); p.reset(spot(t)); g.events.length = 0; charge(p); const at = p.pos.clone(), log = []; for (let i = 0; i < 20; i++) { p.pos.copy(at); p.vel.set(0, 0, 0); log.push(...run(g, 1, () => ({ slash: i < 5 }))); } return { log, g, t }; };
test('A cut needs no speed at all', () => { assert.ok(has(still((t) => t.point('neckSpot').add(V(0.4, 0.3, 1.6))).log, 'kill')); assert.ok(has(still((t) => t.point('eyes').add(V(0, 0.2, -2.2)), (t) => { t.tryBite = () => false; }).log, 'eyes')); assert.ok(has(still((t) => t.point('calfR').add(V(0.3, 0, 1.3))).log, 'knee')); });
test('On foot you can cut a heel from behind or beside, and nothing higher', () => {
  for (const [x, z] of [[1.2, 2], [-1.2, 2], [2.8, 0.8], [0, 2.2]]) { const g = fresh(V(x, 1.03, 85 + z)), t = g.addGiant(V(0, 0, 85), 0); t.roam = () => {}; const log = run(g, 25, (i) => ({ slash: i > 8 && i < 14, look: V(-x, 0, -z).normalize() })); assert.ok(g.player.grounded); assert.ok(has(log, 'knee'), `${x},${z}`); assert.ok(!has(log, 'kill') && !has(log, 'eyes')); }
});
test('One pass gives one cut, however often you tap', () => { const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), n = t.point('neckSpot').clone(), p = g.player; t.roam = () => {}; p.reset(V(n.x + 0.9, n.y, n.z + 25)); p.vel.set(0, 0.5, -35); assert.ok(run(g, 80, (i) => ({ slashTap: i % 3 === 0 })).filter((e) => e.type === 'kill').length <= 1); });
test('A decent player’s aim and timing kills most of the time, a sloppy one’s often', () => {
  const r = rng(9), gauss = () => { let s = 0; for (let i = 0; i < 12; i++) s += r(); return s - 6; }, rate = (late, spread, aim) => { let k = 0; for (let i = 0; i < 60; i++) if (has(past([22, 35, 55][i % 3], late + spread * gauss(), 0.7 + aim * 0.7 * gauss(), 0.3 + aim * 0.7 * gauss()), 'kill')) k++; return k / 60; };
  const decent = rate(-0.03, 0.09, 0.8), sloppy = rate(-0.03, 0.14, 1.1), late = rate(0.05, 0.09, 0.8); assert.ok(decent > 0.85, `decent ${decent}`); assert.ok(sloppy > 0.65 && sloppy < 1, `sloppy ${sloppy}`); assert.ok(late > 0.75, `late ${late}`);
});
test('What a kill pays sets the rank, the streak counted in and the hook as good as anything, and speed kept pays up to 300', () => {
  const pay = (speed, kept = 1, o = {}) => gradeKill({ speed, kept, ...o }), rank = (...a) => rankOf(pay(...a).points); assert.equal(rank(45), 'iced'); assert.equal(rank(33), 'melted'); assert.equal(rank(40, 1, { move: 'dash', front: 0.5 }), 'shattered'); assert.equal(rank(60, 1, { front: 0.6 }), 'shattered', 'a fast pass on the hook'); assert.equal(rank(20, 0.5), 'melted'); assert.ok(pay(48).great && !pay(30).great);
  const g = fresh(V(0, 60, 200)), kill = () => { const t = g.addGiant(V(0, 0, 85), 0); g.swing = { full: true }; g.killGiant(t, 38, 0.5); return g.events.filter((e) => e.type === 'kill').pop(); }, got = [kill(), kill(), kill()]; assert.ok(got.every((e) => e.rank === rankOf(e.points) && e.giant.rank === e.rank)); assert.equal(got[2].points, got[0].points * 3); assert.equal(got[2].rank, 'shattered');
  assert.equal(pay(50).bonuses.kept, 300); assert.equal(pay(50, 0.5).bonuses.kept, 0); assert.equal(pay(25).bonuses.kept, 0);
  for (let v = 32; v <= 60; v++) assert.ok(pay(v).points > pay(v - 1).points, `${v}`); for (let v = 0; v <= 30; v++) assert.equal(pay(v).bonuses.speed, 0); /* a sprint, a jump and a burst give 30 */ assert.equal(pay(0).points, 100);
});
// Mike: "if you bonk and lose your speed it's slice", and "sometimes you bonk right after slice".
test('Bonking into the giant just before the cut or right after it is part of the slice, a house or another giant is not, and nothing changes afterwards', () => {
  const go = ({ side = 0.3, up = 0, before = false, other = false, wall = false, twice = false }) => {
    const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), n = t.point('neckSpot').clone(), p = g.player; t.roam = () => {}; t.tryBite = t.tryAttack = () => false; if (other) { const o = g.addGiant(V(1.9, 0, 78), 0); o.roam = () => {}; o.tryBite = o.tryAttack = () => false; } const u = twice && g.addGiant(V(4, 0, 85), 0); if (u) { u.roam = () => {}; u.tryBite = u.tryAttack = () => false; }
    p.reset(V(n.x + side, n.y + up, n.z + 30)); p.vel.set(0, 1.5, -52); g.events.length = 0; charge(p); if (before) t.lost = { at: 1, kept: 0.5 }; const log = run(g, 60, () => { if (before) t.lost = { at: g.time, kept: 0.5 }; if (wall && t.dead) p.vel.multiplyScalar(0.3); return { slash: p.pos.z > n.z + 4 }; }); return log.filter((e) => e.type === 'kill');
  };
  const [clean] = go({ side: 2, up: 1.2 }), [into] = go({ side: 1.7, up: 0.6 }), [was] = go({ side: 2, up: 1.2, before: true }), [house] = go({ side: 2, up: 1.2, wall: true });
  const near = (a, b) => assert.ok(Math.abs(a.points - b.points) <= 60, `${a.points} ${b.points}`); assert.ok(clean.bonuses.kept > 280); assert.equal(into.bonuses.kept, 0); assert.equal(was.bonuses.kept, 0); assert.ok(clean.points - into.points > 250 && clean.points - was.points > 250, `${clean.points} ${into.points} ${was.points}`); near(house, clean); near(go({ side: 2, up: 1.2, other: true })[0], clean);
  const both = go({ side: 2, up: 1.2, twice: true }); assert.equal(both.length, 2); assert.ok(both.every((e) => e.bonuses.kept > 280), both.map((e) => e.bonuses.kept).join());
});
test('Only a kneeling giant pays less: cutting its hands costs nothing, and blinding it pays more', () => {
  const kill = (hurt) => { const { g, t, p } = stage(); hurt(t); const before = g.score; g.killGiant(t, 40, 0.5); void p; return g.score - before; }, full = kill(() => {});
  assert.ok(kill((t) => t.hurtEyes()) > full + 250); assert.equal(kill((t) => { t.hurtHand('L'); t.hurtHand('R'); }), full); assert.ok(Math.abs(kill((t) => { t.down = true; }) - full / 2) <= 10);
});
const stage = () => { const g = fresh(V(0, 60, 200)), t = g.addGiant(V(0, 0, 85), 0); return { g, t, p: g.player }; };
// Mike: "a focus jump kill should be worth more than a focus kill", "a regular dash should be worth more than that", "Grapple hook kill worth less than all those".
test('The move that carried her in pays: a dash most, then a Focus Jump, then a Follow-Up, and the hook nothing', () => {
  const kill = (move, down) => { const { g, t } = stage(); g.swing = { full: true, move }; t.down = down; g.killGiant(t, 40, 0.5); return g.events.find((e) => e.type === 'kill'); }, hook = kill(null);
  assert.deepEqual(['dash', 'jump', 'followup'].map((m) => kill(m).points - hook.points), [300, 200, 100]); assert.ok(Math.abs(kill('dash', true).points * 2 - kill('dash').points) <= 20);
  const { p, g } = stage(), by = (o) => { run(g, 1, () => o); return p.after.by; }; p.grounded = false; p.vel.set(0, 0, -30); by({}); p.killed({}, 1); assert.equal(by({ taps: ['d'] }), 'followup'); run(g, 40); by({ taps: ['d'] }); by({ taps: ['D'] }); assert.equal(by({ taps: ['d'] }), 'dash'); p.hooks[0].state = 'attached'; assert.equal(p.hooked, true); p.hooks[0].giant = null; p.hooks[0].target = p.pos.clone().add(V(0, 20, -20)); assert.equal(by({ hooks: [true] }), null);
});
// Mike: "if the ray of the dash is really close and then it ends up being a strike with no dashes or any other stuff in between, then we could do a dash distance reward".
test('A kill down the line of a dash pays for how far away it began, and one straight up and down on him doesn’t', () => {
  const far = (from, way, move = 'dash') => { const { g, t, p } = stage(), n = t.point('neckSpot', p.pos); p.after.from = n.clone().add(from); p.after.way = way.clone().normalize(); g.swing = { full: true, move }; g.killGiant(t, 40, 0.5); return Math.round(g.events.find((e) => e.type === 'kill').bonuses.far || 0); };
  assert.equal(far(V(0, 0, 50), V(0, 0, -1)), 300); assert.equal(far(V(0, 0, 50), V(0.15, 0, -1)), 300); assert.equal(far(V(0, 0, 50), V(0.3, 0, -1)), 0); assert.equal(far(V(0, 0, 14), V(0, 0, -1)), 0); assert.equal(far(V(0, 0, 200), V(0, 0, -1)), 500); assert.equal(far(V(0, 40, 10), V(0, 1, 0)), 0); assert.equal(far(V(0, 0, 50), V(0, 0, -1), null), 0);
  const { g, p } = stage(); p.grounded = false; run(g, 1); const at = p.pos.clone(); run(g, 5, (i) => ({ taps: i === 0 || i === 4 ? ['w'] : i === 2 ? ['W'] : [] })); run(g, 10); assert.ok(p.after.from.distanceTo(at) < 4 && p.after.way.z < -0.9, 'it is kept from where the dash began');
});
test('With bursts it is plain Airtime at half the points, and a kill gets the better one only', () => { const pay = (air, flown) => { const b = gradeKill({ speed: 40, off: 0.5, air, flown }).bonuses; return [b.air || 0, b.flown || 0]; }; assert.deepEqual([[0, 1.9], [0, 2], [0, 3.5], [1, 9], [2, 9], [3, 5], [4, 4]].map(([a, f]) => pay(a, f)), [[0, 0], [0, 50], [0, 87.5], [0, 125], [0, 125], [150, 0], [200, 0]]);
  const g = fresh(V(0, 90, 60)); run(g, 100); assert.ok(g.air > 1.9 && g.flown > 1.9); run(g, 20, (i) => ({ taps: i === 0 || i === 4 ? ['d'] : i === 2 ? ['D'] : [] })); assert.ok(g.air < 0.5 && g.flown > 2.2, `${g.air} ${g.flown}`); });
test('Pure Airtime runs along walls and off them, waits while you hold still on one, and starts over with a hook, a burst, the ground or a hand', () => {
  const g = fresh(V(0, 40, 60)), p = g.player, off = { grounded: false, wallRun: null, slammed: null, wallSlide: null, perched: false, rest: null, hang: null, grabbed: null }, at = (o, ...e) => { g.air = 3; Object.assign(p, off, o); p.events = e.map((type) => ({ type })); g.noteAir(); p.events = []; return g.air > 3 ? 'runs' : g.air === 3 ? 'waits' : 'over'; };
  assert.deepEqual([at({}), at({ wallRun: {} }), at({}, 'walljump'), at({ slammed: {} }), at({ wallSlide: {} }), at({ perched: true }), at({ grounded: true }), at({ grabbed: {} }), at({}, 'burst')], ['runs', 'runs', 'runs', 'waits', 'waits', 'waits', 'over', 'over', 'over']);
  p.hooks[0].state = 'attached'; assert.equal(at({}), 'over');
});
test('Pure Airtime pays 50 a second from 2 seconds on, up to 250', () => { const pay = (air) => gradeKill({ speed: 40, off: 0.5, air }).bonuses.air; assert.deepEqual([0, 1.98, 2, 3.5, 5, 9].map(pay), [0, 0, 100, 175, 250, 250]); });
test('Kills within 5 seconds of each other count up, and the count multiplies everything they pay', () => {
  const pay = (gaps) => { const g = fresh(V(0, 60, 200)), got = []; for (const wait of gaps) { run(g, Math.round(wait * 50)); const t = g.addGiant(V(0, 0, 85), 0); t.hookAt = g.hookAt = g.time; g.air = 0; g.killGiant(t, 40, 0.5); const e = g.events.find((x) => x.type === 'kill'); g.events.length = 0; got.push([e.streak, e.points, e.times, e.great]); t.gone = true; } return got; };
  const [one] = pay([0]); assert.deepEqual(pay([0, 4.9, 4.9, 1, 1, 1, 1]).map(([n, points, times]) => [n, points / one[1], times]), [1, 2, 3, 4, 5, 6, 7].map((n) => [n, n, n])); assert.deepEqual(pay([0, 5.1]).map(([n]) => n), [1, 1]); assert.ok(pay([0, 1, 1]).every((x) => x[3] === one[3]));
});
test('Letting go on a red ring always cuts, even if the giant shifts aside or its arm knocks you away just before', () => {
  for (const shift of [0, 1.2]) for (const hit of [false, true]) {
    const g = fresh(V(0, 60, 200)), t = g.addGiant(V(0, 0, 85), 0), p = g.player; t.roam = () => {}; t.tryAttack = t.tryBite = () => false; t.alert = 0; g.tick(inputOf(p)); const neckSpot = t.point('neckSpot'); p.reset(V(neckSpot.x, neckSpot.y, neckSpot.z + 9)); p.vel.set(0, 0, -20);
    let go = -1; const log = run(g, 60, (i) => { if (go < 0 && i > 4 && cutsNow({ part: 'neckSpot', point: t.point('neckSpot') }, p) && (!hit || t.point('neckSpot').distanceTo(p.pos) < 3.6)) go = i; if (go >= 0 && i === go + 1) { t.pos.x += shift * 2; if (hit) g.knock('kick', t, V(1, 0, 1)); } return { slash: go < 0 }; });
    assert.ok(go > 0 && log.some((e) => e.type === 'kill'), `moved ${shift}, knocked ${hit}: ${log.map((e) => e.type + (e.why || '')).join(' ')}`);
  }
});
// Mike: "frenzied kill should be a bonus. for anything below shattered it should show chilled out".
test('Killing a giant while it thrashes about blind pays 300 more, and only then', () => { const kill = (blind) => { const { g, t } = stage(); g.time = 100; g.hookAt = t.hookAt = 100; t.blind = blind; g.killGiant(t, 30, 0.5); return g.events.find((e) => e.type === 'kill'); }, calm = kill(0), wild = kill(2); assert.ok(Math.abs(wild.points - calm.points - 300) <= 20, `${wild.points} ${calm.points}`); assert.ok(wild.frenzy && !calm.frenzy); assert.equal(wild.rank, calm.rank); assert.ok(bonusLines(wild.bonuses).some(([n]) => n === 'Frenzied')); });
test('A kill shoves you on a little faster the way you were going, never past its top', () => { for (const [v, to] of [[30, 35], [83, 85], [88, 88]]) { const { g, t, p } = stage(); p.vel.set(0, 0, -v); g.killGiant(t, v, 0.5); assert.ok(Math.abs(p.vel.z + to) < 1e-6 && p.vel.x === 0, `${v}: ${p.vel.z}`); } });
// Mike: "a kill from the front should be worth more because it's more dangerous and difficult", by direction, "maximum at front and minimum at back", "From above is also difficult. From below is less difficult".
test('Coming at him from the front pays up to 300, from the side or above half, from straight behind nothing, and from below less', () => {
  const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), p = g.player, f = t.forward, side = V(f.z, 0, -f.x), pay = (...way) => { p.vel.set(0, 0, 0); way.forEach(([d, k]) => p.vel.addScaledVector(d, k * 30)); return Math.round(gradeKill({ speed: 40, front: g.headOn(t) }).bonuses.front); }, UP = V(0, 1, 0);
  assert.equal(pay([f, 1]), 0); assert.equal(pay([f, -1]), 300); assert.equal(pay([side, 1]), 150); assert.equal(pay([side, -1]), 150); assert.equal(pay([UP, -1]), 150); assert.equal(pay([UP, 1]), 75); assert.equal(pay([f, -1], [side, 1]), 225); assert.ok(pay([f, -1], [UP, 1]) < pay([f, -1], [UP, -1]));
  const names = (v) => bonusLines({ front: v }).map(([n]) => n); assert.deepEqual(names(200), ['Head-On']); assert.deepEqual(names(190), []); // named from 60 degrees off his front
  const paid = (z) => { const h = fresh(), k = h.addGiant(V(0, 0, 85), 0); k.roam = () => {}; h.player.reset(k.point('neckSpot').add(V(0, 0, 1))); h.player.vel.copy(k.forward).multiplyScalar(z * 30); h.swing = { full: true }; h.events.length = 0; h.speedKept = () => 1; h.killGiant(k, 30, 0.5); return h.events.find((e) => e.type === 'kill').points; }; assert.equal(paid(-1) - paid(1), 300);
});
