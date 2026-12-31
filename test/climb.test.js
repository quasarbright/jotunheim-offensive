// The laser giant on the side of a house: what he does when, and what a cut does to him there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city } from './help.js';
import { CLIMB } from '../src/climb.js';
import { SEATS, Starer, roofSeats } from '../src/starer.js';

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
test('Both hands off: he falls away from the wall onto his back, once, with one big thud', () => { const t = start(); run(t, 3.3); t.hurtHand('R'); run(t, 2); t.hurtHand('L'); const seen = run(t, 4); assert.equal(seen.filter(([e]) => e === 'drop').length, 1); assert.equal(t.wall.stage, 'lie'); const j = t.local; assert.ok(j.pelvis.y < 2.5 && j.headTop.y < 3, `${j.pelvis.y} ${j.headTop.y}`); assert.ok(j.headTop.z > j.pelvis.z + 4, 'head away from the wall'); });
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
