// The laser giant on the side of a house: what he does when, and what a cut does to him there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, input } from './help.js';
import { Game } from '../src/game.js';
import { CLIMB } from '../src/climb.js';
import { SEATS, Starer, climbs, footOf, roofSeats } from '../src/starer.js';
import { SCORE, STARE } from '../src/config.js';
import { crags } from '../src/layout.js';

const spots = roofSeats(city).filter((s) => s.climb), best = spots.reduce((a, s) => (s.top > a.top ? s : a), spots[0]);
const start = () => new Starer(city, best.at, best.yaw, () => 0.5, best.slope).climb(best), run = (t, time, p = null, each = () => {}) => { const seen = []; for (let i = 0; i < time / 0.02; i++) { t.tick(p, []); for (const e of t.events) seen.push([e.type, i * 0.02]); t.events.length = 0; each(t); } return seen; };
const tall = () => new Starer(city, SEATS[3].at, SEATS[3].yaw, () => 0.5).climb(SEATS[3]);
const her = (side = 24) => { const f = V(-Math.sin(best.yaw), 0, -Math.cos(best.yaw)); return { pos: best.at.clone().addScaledVector(f, best.run + 13).addScaledVector(V(-f.z, 0, f.x), side).setY(1), vel: V(), speed: 0, dead: false }; };

test('There are houses he can climb, and every one has a wall under a level roof edge', () => { assert.ok(spots.length >= 3, `${spots.length} walls`); });
test('Nothing jumps: no joint moves faster than a big body can, from the ground to the roof', () => {
  const t = start(); let was = null, most = 0, who = ''; const seen = run(t, 30, null, (g) => { if (was) for (const k in g.joints) { const d = g.joints[k].distanceTo(was[k]) / 0.02; if (d > most) { most = d; who = `${k} ${g.wall ? g.wall.stage + ' ' + g.wall.t.toFixed(2) : 'sat'}`; } } was = g.joints; });
  assert.ok(seen.some(([e]) => e === 'seated'), 'he never sat down'); assert.ok(most < 24, `${most.toFixed(1)} m/s: ${who}`);
});
// Mike's photo, "this is more what climbing looks like", and "each stride of climbing should be much bigger".
test('Held still he looks like the climber in the photo, first one side and then the other', () => {
  const t = tall(), seen = []; t.left = 999; run(t, 14, null, (g) => { g.left = 999; if (!g.wall || g.wall.stage !== 'climb' || g.wall.mix) return; const j = g.local; for (const k of ['kneeL', 'kneeR', 'elbowL', 'elbowR', 'pelvis', 'chest', 'headTop']) assert.ok(j[k].z > -CLIMB.off + 0.5, `${k} ${j[k].z.toFixed(2)}`); if (g.wall.n % 0.5 === 0 && seen.at(-1)?.n !== g.wall.n) seen.push({ n: g.wall.n, j }); });
  assert.ok(seen.length >= 2); for (const { n, j } of seen) { const [H, O, k] = n % 1 ? ['R', 'L', 1] : ['L', 'R', -1], say = `at ${n}`, bend = (a, b, c) => j[a].clone().sub(j[b]).angleTo(j[c].clone().sub(j[b])) * 57.3;
    assert.ok(j['wrist' + H].y > j.headTop.y + 0.1 && j['fingers' + H].y > j.headTop.y + 1.2, `${say}: the high hand is at ${j['wrist' + H].y.toFixed(1)}, his head at ${j.headTop.y.toFixed(1)}`); assert.ok(bend('shoulder' + H, 'elbow' + H, 'wrist' + H) > 140, `${say}: that arm is bent ${bend('shoulder' + H, 'elbow' + H, 'wrist' + H).toFixed(0)}`);
    assert.ok(Math.abs(j['wrist' + O].y - j['shoulder' + O].y) < 1.2, `${say}: the other hand is ${(j['wrist' + O].y - j['shoulder' + O].y).toFixed(1)} from his shoulder`); assert.ok(j['elbow' + O].y < j['wrist' + O].y - 0.8 && (j['elbow' + O].x - j['shoulder' + O].x) * -k > 0.8, `${say}: that elbow isn't out and down`);
    assert.ok(Math.abs(j['knee' + H].y - j['hip' + H].y) < 1 && (j['knee' + H].x - j['hip' + H].x) * k > 2, `${say}: the knee under the high arm isn't up and out`); assert.ok(bend('hip' + O, 'knee' + O, 'ankle' + O) > 150, `${say}: the other leg is bent ${bend('hip' + O, 'knee' + O, 'ankle' + O).toFixed(0)}`); }
  assert.ok(seen[1].j.pelvis.y - seen[0].j.pelvis.y > 4, `a stride is only ${(seen[1].j.pelvis.y - seen[0].j.pelvis.y).toFixed(1)} m`);
});
test('He holds still while he shoots', () => { const t = start(), p = her(); let y = null, shot = false; run(t, 25, p, (g) => { if (['aim', 'hold', 'fire'].includes(g.stage) && g.wall) { shot = true; if (y !== null) assert.ok(Math.abs(g.local.pelvis.y - y) < 0.05); y = g.local.pelvis.y; } else y = null; }); assert.ok(shot, 'he never shot'); });
test('One hand off: he hangs from the other, which never slips, and climbs on when it is back', () => { const t = start(); run(t, 3.3); t.hurtHand('R'); t.injured.R = 6; run(t, 0.6); assert.equal(t.wall.stage, 'hang'); const at = t.joints.wristL.clone(); run(t, 4, null, (g) => assert.ok(g.joints.wristL.distanceTo(at) < 0.25, `slips ${g.joints.wristL.distanceTo(at).toFixed(2)}`)); run(t, 3); assert.equal(t.wall.stage, 'climb'); });
test('Both hands off: he falls away from the wall onto his back, once, with one big thud', () => { const t = start(); run(t, 3.3); t.hurtHand('R'); run(t, 2); t.hurtHand('L'); const seen = run(t, 2.4); assert.equal(seen.filter(([e]) => e === 'drop').length, 1); assert.equal(t.wall.stage, 'lie'); const j = t.local; assert.ok(j.pelvis.y < 2.5 && j.headTop.y < 3, `${j.pelvis.y} ${j.headTop.y}`); assert.ok(j.headTop.z > j.pelvis.z + 4, 'head away from the wall'); });
test('Feet off: he climbs on, slower', () => { const a = tall(), b = tall(); run(a, 2); run(b, 2); b.hurtKnee('both'); b.injured.knee = 99; const h = (g) => g.local.pelvis.y; run(a, 3); run(b, 3); assert.ok(h(b) > 9 && h(b) < h(a) - 0.4, `${h(a)} ${h(b)}`); });
test('He climbs the town wall too, and ends up sitting on its edge like any other', () => {
  const s = SEATS[3], t = new Starer(city, s.at, s.yaw, () => 0.5).climb(s), sat = new Starer(city, s.at, s.yaw, () => 0.5); let was = null, most = 0, who = '';
  for (let i = 0; i < 6000 && t.wall; i++) { t.left = 999; t.tick(null, []); t.events.length = 0; if (was) for (const k in t.joints) { const d = t.joints[k].distanceTo(was[k]) / 0.02; if (d > most) { most = d; who = `${k} ${t.wall ? t.wall.stage + ' ' + t.wall.t.toFixed(2) : 'sat'}`; } } was = t.joints; }
  assert.ok(!SEATS.some((q) => Math.abs(q.at.z - 210) < 3 && Math.abs(q.at.x) < 17), 'he climbs through the gate’s frame'); assert.ok(!t.wall, 'he never got up there'); assert.ok(most < 29, `${most.toFixed(1)} m/s: ${who}`); assert.ok(t.pos.distanceTo(sat.pos) < 0.01, 'he sits somewhere else');
});
test('He reaches round the eaves of a roof, never through them', () => {
  for (const s of [best, spots.reduce((a, q) => (q.top < a.top ? q : a), best)]) { const t = new Starer(city, s.at, s.yaw, () => 0.5, s.slope).climb(s); let bad = 0, say = '', done = false;
    run(t, 30, null, (g) => { g.left = 999; if (!g.wall || g.wall.stage === 'turn') { done = true; return; } for (const [a, b] of [['elbow', 'wrist'], ['wrist', 'fingers'], ['shoulder', 'elbow'], ['knee', 'ankle'], ['hip', 'knee']]) for (const q of ['L', 'R']) for (const k of [0, 0.5, 1]) { const at = g.local[a + q].clone().lerp(g.local[b + q], k), out = at.z + CLIMB.off, y = s.top - s.slope * out; if (out > 0.05 && out < 0.85 && at.y < y - 0.02 && at.y > y - 0.25) { bad++; say ||= `${b + q} at ${g.wall.stage} ${g.wall.t.toFixed(2)}, ${out.toFixed(2)} out`; } } });
    assert.ok(done, 'he never got up'); assert.ok(bad < 3, `${bad} times on the house ${s.top} m high: ${say}`); }
});

// He's in the game now: out of the snow, to the wall and up, and what cuts, falls and kills do on the way.
const walls = climbs(city), high = walls.find((s) => !s.slope), house = walls.filter((s) => s.slope).reduce((a, s) => (s.top > a.top ? s : a)), out = (s = high) => new Starer(city, s.at, s.yaw, () => 0.5, s.slope).climb(s).rise();
const till = (t, stage, more = 0, p = null) => { const seen = []; for (let i = 0; i < 6000 && t.wall && t.wall.stage !== stage; i++) seen.push(...run(t, 0.02, p)); assert.equal(t.wall?.stage, stage); seen.push(...run(t, more, p)); return seen; };
test('There are plenty of walls to climb, on houses and round the town, and never a watchtower', () => {
  assert.ok(walls.filter((s) => s.slope).length >= 6 && walls.filter((s) => !s.slope).length >= 20, `${walls.length}`);
  for (const s of walls) { let hit = false; city.world.collideSphere(footOf(s).setY(4), 2, () => { hit = true; }); assert.ok(!hit, `something stands where he comes up, ${s.at.x | 0}, ${s.at.z | 0}`); assert.ok(s.slope || s.top === high.top); assert.ok(!city.houses || !s.slope || city.houses.some((c) => ['hall', 'store'].includes(c.kind) && Math.hypot(c.x - s.at.x, c.z - s.at.z) < 0.1), 'not a house'); }
});
// Mike: "Don't let laser giants climb up those big ice things, because they end up sitting like in the big ice thing on the wall".
test('Nobody climbs or sits where the big rocks of ice come through the wall', () => { const rock = crags().flatMap((c) => c.rows.flat()); for (const s of walls) if (!s.slope) assert.ok(Math.min(...rock.map((v) => Math.hypot(v.x - s.at.x, v.z - s.at.z))) > 6, `${s.at.x | 0}, ${s.at.z | 0}`); });
test('He comes up out of the snow, walks to the wall, climbs it and sits down, and nothing jumps on the way', () => {
  for (const s of [house, high]) { const t = out(s), stages = []; let was = null, most = 0, who = ''; const seen = run(t, s.slope ? 24 : 60, null, (g) => { g.left = 99; const st = g.wall ? g.wall.stage : 'sat'; if (stages.at(-1) !== st) stages.push(st); if (was && st !== 'rise') for (const k in g.joints) { const d = g.joints[k].distanceTo(was[k]) / 0.02; if (d > most) { most = d; who = `${k} ${st}`; } } was = g.joints; });
    assert.deepEqual(stages.filter((q) => q !== 'stand'), ['rise', 'step', 'grab', 'climb', 'over', 'turn', 'sat']); assert.equal(seen.filter(([e]) => e === 'seated').length, 1); assert.ok(most < 29, `${most.toFixed(1)} m/s: ${who}`); }
});
test('Cut down, he gets up when his hands are back, and climbs again', () => {
  const t = out(); till(t, 'climb', 4); assert.equal(t.hurtHand('R'), 'hanging'); run(t, 1); assert.equal(t.hurtHand('L'), 'belayed'); t.injured.L = t.injured.R = 4; assert.equal(t.wall.stage, 'fall'); till(t, 'lie', 1); assert.equal(t.wall.stage, 'lie'); assert.ok(!t.climbing, 'nobody is off the wall lying in the snow'); const seen = till(t, 'climb'); assert.ok(seen.some(([e]) => e === 'getup')); run(t, 40, null, (g) => { g.left = 99; }); assert.ok(!t.wall, 'he never got back up');
});
test('Limbs gone for good: he gets up as far as his legs let him, comes round to you, and shoots from the foot of the wall', () => {
  for (const [how, feet, hands] of [['stand', [], 'LR'], ['stand', [], 'R'], ['kneel', ['L'], 'LR'], ['kneel', ['R'], ''], ['sit', ['both'], 'L'], ['sit', ['both'], 'R'], [null, ['both'], 'LR']]) {
    const t = out(), who = `${how}, no ${feet} ${hands}`, at = t.pos.clone(), f = V(-Math.sin(high.yaw), 0, -Math.cos(high.yaw)), p = { pos: at.clone().addScaledVector(f, 22).setY(3), vel: V(), speed: 0, dead: false }; till(t, 'climb', 4); for (const s of feet) t.hurtKnee(s); for (const s of hands) t.hurtHand(s); if (t.wall.stage !== 'fall') t.drop();
    let was = null, most = 0, name = '', deep = 9, hit = false; const seen = run(t, 45, p, (g) => { if (was && !['fall', 'lie'].includes(g.wall.stage)) for (const k in g.joints) { if (/^(heel|toe)/.test(k) && g.footless[k.at(-1)]) continue; const d = g.joints[k].distanceTo(was[k]) / 0.02; if (d > most) { most = d; name = `${k} ${g.wall.stage} ${g.wall.t.toFixed(2)}`; } } was = g.joints; if (g.low) deep = Math.min(deep, ...Object.values(g.joints).filter((v) => v.isVector3).map((v) => v.y)); hit ||= g.burns(p); });
    assert.equal(t.wall.stage, how ? 'low' : 'lie', who); assert.equal(t.crippled, !how, who); assert.ok(most < 34, `${who}: ${most.toFixed(1)} m/s, ${name}`); if (!how) { assert.ok(!hit); continue; }
    assert.equal(t.wall.how, how, who); assert.ok(deep > -0.5, `${who}: ${deep.toFixed(2)}`); assert.ok(Math.abs(t.facing(p.pos)) < 0.9, `${who}: ${t.facing(p.pos)}`); assert.ok(seen.some(([e]) => e === 'beam'), who); assert.ok(hit, `${who}: he never hits`);
    if (how === 'sit') { t.hurtHand(t.injured.L ? 'R' : 'L'); run(t, 8, p); assert.equal(t.wall.stage, 'lie', 'nothing left to sit up with'); }
  }
});
test('A leg cut on the ground drops him on his back; on the wall he keeps his hands', () => { const a = out(); till(a, 'step', 0.4); a.hurtKnee('L'); assert.equal(a.wall.stage, 'fall'); const b = out(); till(b, 'climb', 3); b.hurtKnee('L'); assert.equal(b.wall.stage, 'climb'); });
test('A hand cut before he has hold of the wall has no name, and he waits for it at the foot', () => { const t = out(); till(t, 'step', 0.4); assert.ok(!t.hurtHand('R')); t.injured.R = 5; run(t, 4); assert.equal(t.wall.stage, 'stand'); till(t, 'climb'); });
test('Killed on the wall he falls off it and stays down', () => { const t = out(); till(t, 'climb', 5); t.kill(); run(t, 5); assert.equal(t.wall.stage, 'lie'); assert.ok(t.local.pelvis.y < 2.5); run(t, 6); assert.equal(t.wall.stage, 'lie'); });
test('Stay beside him on the wall and he turns his head to you and shoots, where otherwise he climbs on', () => {
  const f = V(-Math.sin(high.yaw), 0, -Math.cos(high.yaw)), side = V(-f.z, 0, f.x), go = (d) => { const t = out(); till(t, 'climb', 1.5); t.left = 6; const off = (k) => t.point('eyes').clone().addScaledVector(side, d * k).addScaledVector(f, 9), p = { pos: t.clear(off(1)) ? off(1) : off(-1), vel: V(), speed: 0, dead: false }; let first = null; run(t, 5, p, (g) => { if (first === null && g.stage !== 'rest') first = g.time; }); return [first !== null, t]; };
  assert.ok(go(16)[0], 'he never minded her'); assert.ok(!go(STARE.near + 20)[0], 'he minds her from far off');
});
// Mike: "A lot of times when the laser giant is climbing a wall and I wall run and slash him from the side, I end up just chopping the hand instead of the neck".
test('Run past him along the wall at the height of his neck and a slash takes his head, from both sides, also through a hand, and too far below it only the hand', () => {
  const past = (from, n, up, speed, near) => {
    const g = new Game(city, { giants: false, seed: 1 }), p = g.player, t = g.addStarer(high, true); for (let i = 0; i < 3000 && (t.wall.stage !== 'climb' || t.wall.n < n); i++) t.tick(null, []); t.wall.wait = true; for (let i = 0; i < 50; i++) { t.left = 999; t.tick(null, []); } t.events.length = 0;
    const f = V(-Math.sin(high.yaw), 0, -Math.cos(high.yaw)), r = V(-f.z, 0, f.x).multiplyScalar(from), log = []; p.reset(high.at.clone().addScaledVector(f, high.run + 0.9).addScaledVector(r, -16).setY(t.point('neckSpot').y + up)); p.vel.copy(r).multiplyScalar(speed).addScaledVector(f, -3).setY(1.5); let let1 = false;
    for (let i = 0; i < 110; i++) { t.left = 999; const at = t.point('neckSpot', p.pos); let1 ||= Math.min(...['neckSpot', 'wristL', 'wristR'].map((k) => t.point(k, p.pos).distanceTo(p.pos))) < near; g.tick(input(p, { look: r.clone().addScaledVector(f, -0.2).normalize().lerp(at.sub(p.pos).normalize(), 0.3).normalize(), move: { x: 0, y: 1 }, slash: !let1 && i > 4 })); log.push(...g.events.map((e) => e.type)); g.events.length = 0; } return log;
  };
  for (const from of [-1, 1]) for (const n of [2, 3]) for (const speed of [17, 28]) for (const near of [3.2, 5.5]) for (const up of [0, 2]) assert.ok(past(from, n, up, speed, near).includes('kill'), `${from} ${n} ${up} ${speed} ${near}`);
  assert.ok([-1, 1].some((from) => { const log = past(from, 3, -2, 28, 4.5); return log.includes('evade') && !log.includes('kill'); }));
});
test('Left Him Hanging, Belayed and On the Wall pay once each, and only on the wall', () => {
  const g = fresh(V(0, 1.03, 60)), t = g.addStarer(high, true).rise(), paid = (go) => { const was = g.score; g.events.length = 0; go(); return [g.score - was, g.events.slice()]; }; till(t, 'climb', 4);
  let [n, ev] = paid(() => g.cutHand(t, 'R')); assert.equal(ev.find((e) => e.type === 'evade').named, 'hanging'); assert.ok(n >= SCORE.hanging); g.swing = null; run(t, 0.6); [n, ev] = paid(() => g.cutHand(t, 'L')); assert.equal(ev.find((e) => e.type === 'evade').named, 'belayed');
  const k = g.addStarer(walls.filter((s) => !s.slope).at(-1), true).rise(); till(k, 'climb', 4); [n, ev] = paid(() => g.killGiant(k, 38, 0.5)); const b = ev.find((e) => e.type === 'kill').bonuses; assert.equal(b.offwall, SCORE.offwall); assert.ok(!b.camped);
  const c = g.addStarer(walls.filter((s) => !s.slope)[8], true).rise(); run(c, 2.6); [n, ev] = paid(() => g.killGiant(c, 38, 0.5)); const d = ev.find((e) => e.type === 'kill').bonuses; assert.ok(!d.offwall && d.camped, JSON.stringify(d));
});
// Mike: "Generally, when you kill anybody while you're actually on the wall, it should be called on the wall."
test('A kill while she is on a wall pays On the Wall, and not on the ground, in the air or on a giant', () => {
  const pays = (as) => { const g = fresh(V(0, 1.03, 60)), t = g.addWitch(V(0, 8, 70)), p = g.player; Object.assign(p, { grounded: false }, as(t)); g.events.length = 0; g.killGiant(t, 30, 0.5); return g.events.find((e) => e.type === 'kill').bonuses.offwall || 0; }, n = V(1, 0, 0);
  for (const [say, as] of [['running', { wallRun: { n } }], ['running on the rope', { skim: { n, giant: null } }], ['sliding', { wallSlide: { n } }], ['slammed', { slammed: { n } }], ['hanging', { hang: { n, feet: [null, null] } }]]) assert.equal(pays(() => as), SCORE.offwall, say);
  for (const [say, as] of [['in the air', () => ({})], ['standing', () => ({ grounded: true })], ['hanging free', () => ({ hang: { n: null } })], ['on a giant', (t) => ({ wallRun: { n, on: { giant: t } } })], ['past a giant on the rope', (t) => ({ skim: { n, giant: t } })]]) assert.equal(pays(as), 0, say);
});
// Mike: "a bonus for anti-air where you kill a flying enemy while you're standing on the ground or just standing on anything".
test('Killing one who flies while standing on something pays Anti-Air, by hand or with what you sent back, and not in the air, on a wall or off her horse', () => {
  const pays = (who, as, more = () => {}) => { const g = fresh(V(0, 1.03, 60)), p = g.player, t = { witch: () => g.addWitch(V(0, 8, 70)), big: () => g.addBigWitch(V(0, 20, 30)), rider: () => g.addValkyrie(V(0, 8, 70)), giant: () => g.addGiant(V(0, 0, 70), 0) }[who](); Object.assign(p, { grounded: false }, as); more(g, t); g.events.length = 0; g.killGiant(t, 30, 0.5); return g.events.find((e) => e.type === 'kill').bonuses.antiair || 0; }, up = { grounded: true }, n = V(1, 0, 0);
  for (const who of ['witch', 'big', 'rider']) { assert.equal(pays(who, up), SCORE.antiair, who); assert.equal(pays(who, {}), 0, who); assert.equal(pays(who, { wallRun: { n } }), 0, who); }
  assert.equal(pays('giant', up), 0); assert.equal(pays('rider', up, (g, t) => t.unseat(V())), 0);
  assert.equal(pays('witch', { sentFrom: true }, (g, t) => { t.returned = 'home'; }), SCORE.antiair); assert.equal(pays('witch', { grounded: true, sentFrom: false }, (g, t) => { t.returned = 'home'; }), 0); assert.equal(pays('witch', { grounded: true, sentFrom: true }, (g, t) => { t.returned = 'friend'; }), 0);
});
