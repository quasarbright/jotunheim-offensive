// A queen of the dead and everybody she raised: she keeps in the middle of them, nobody is ever held back at an edge, and a valkyrie who darts about doesn't drag her along. Mike, 2027-01-01.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, input } from './help.js';
import { GRAND, TETHER, TICK } from '../src/config.js';
import { dir } from '../src/math.js';
import { bury } from '../src/graves.js';
import { Auras, bond, lying, pulls } from '../src/art/aura.js';
import { Threads } from '../src/art/threads.js';
import { THREE } from '../src/math.js';

const SPOTS = [V(0, 0, 100), V(8, 0, 112), V(-6, 0, 90)], ADD = { giant: (g, at) => g.addGiant(at, 0), ride: (g, at) => g.addValkyrie(at.clone().setY(25)), hex: (g, at) => g.addWitch(at.clone().setY(22)), grand: (g, at) => g.addBigWitch(at.clone().setY(14), 'glacier') };
// `who`: 'big' or 'small'. Everybody in `kinds` already walks beside her.
const met = (who, kinds, at) => {
  const g = fresh(at.clone()), q = who === 'big' ? g.addBigWitch(V(0, 15, 84), 'dead') : g.addWitch(V(0, 15, 88), 'dead'); q.here = 1; q.next('wait', 0); for (const [i, k] of kinds.entries()) { const t = ADD[k](g, SPOTS[i]); t.raised = true; t.by = q; t.alert = 100; t.lure = g.player.pos; if (k === 'hex' || k === 'grand') { t.here = 1; t.next('wait', 1); } } g.events.length = 0; return { g, q, p: g.player, at };
};
const run = ({ g, q, p, at }, secs, each = () => {}) => { const log = []; for (let i = 0; i < secs / TICK; i++) { p.pos.copy(at); p.prevPos.copy(at); p.vel.set(0, 0, 0); p.stun = p.frozen = p.grabbed = null; g.hearts = 3; g.over = null; g.grandIn = g.hexIn = g.gazeIn = g.rideIn = g.wolfIn = g.spawnIn = 1e9; g.tick(input(p, { look: dir(q.pos.clone().sub(at)) })); log.push(...g.events); g.events.length = 0; each(i * TICK); } return log; };
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('You hover outside the group: one of them gets to you, she comes after, and the rest come along', () => {
  const m = met('big', ['ride', 'giant', 'hex'], V(0, 40, 250)), start = flat(m.q.pos, m.at); let near = Infinity; const log = run(m, 70, () => { near = Math.min(near, ...m.q.own.map((o) => flat(o.pos, m.at))); });
  assert.ok(log.some((e) => e.type === 'charge'), 'nobody went for you'); assert.ok(near < 45, `${near}`); assert.ok(flat(m.q.pos, m.at) < start - 60, 'she stayed where she was'); for (const o of m.q.own) assert.ok(flat(o.pos, m.q.pos) < 75, `${o.constructor.name} ${flat(o.pos, m.q.pos)}`); assert.ok(!log.some((e) => e.type === 'fade' || e.type === 'appear'));
});
test('With a valkyrie and a giant she never gets jerked about', () => {
  const m = met('big', ['ride', 'giant'], V(0, 30, 165)), speeds = []; const log = run(m, 50, () => speeds.push(Math.hypot(m.q.vel.x, m.q.vel.z))); assert.ok(log.filter((e) => e.type === 'charge').length >= 3); speeds.sort((a, b) => a - b); assert.ok(speeds.at(-1) <= TETHER.pace + 1, `${speeds.at(-1)}`); assert.ok(speeds[Math.floor(speeds.length * 0.9)] < 7, `${speeds[Math.floor(speeds.length * 0.9)]}`);
});
test('Between charges a raised valkyrie circles her, and raised witches never vanish', () => {
  const m = met('small', ['ride'], V(0, 30, 165)), t = m.q.own[0] || m.g.giants.find((o) => o.rides); const far = []; run(m, 30, () => { if (t.circles) far.push(flat(t.pos, m.q.pos)); }); far.sort((a, b) => a - b); assert.ok(far.length > 300); assert.ok(far[Math.floor(far.length / 2)] < TETHER.ring + 8, `${far[Math.floor(far.length / 2)]}`);
  for (const k of ['hex', 'grand']) { const n = met('big', [k], V(0, 60, 220)), log = run(n, 45); assert.ok(!log.some((e) => e.type === 'fade'), k); assert.ok(flat(n.g.giants.find((o) => o.raised).pos, n.q.pos) < 50, k); }
});
for (const who of ['big', 'small']) test(`Kill one of hers and it gets up again, over and over, till the ${who} queen is dead. Then all of them go in the same step, and nobody gets up`, () => {
  const kinds = who === 'big' ? ['ride', 'giant', 'hex'] : ['giant'], m = met(who, kinds, V(0, 60, 165)), { g, q } = m; run(m, 0.1);
  for (let n = 0; n < 2; n++) { const o = g.giants.find((t) => t.raised && !t.dead && !t.rides); g.killGiant(o, 30, 0); assert.equal(g.graves.filter((x) => x.by === q).length, 1); let log = run(m, TETHER.again - 0.2); assert.ok(!log.some((e) => e.type === 'raised')); log = run(m, 0.5); assert.equal(log.filter((e) => e.type === 'raised').length, 1); assert.equal(q.own.length + q.down.length, kinds.length); assert.ok(o.gone, 'his old body still lies there'); }
  g.killGiant(g.giants.find((t) => t.raised && !t.dead), 30, 0); run(m, 0.1); g.events.length = 0; g.killGiant(q, 30, 0); g.tick(input(m.p)); assert.ok(g.giants.every((t) => !t.raised || t.dead)); assert.equal(g.events.filter((e) => e.type === 'crumble').length, kinds.length - 1); assert.ok(!run(m, 8).some((e) => e.type === 'raised')); assert.equal(g.graves.length, 0);
});
test('She never has more than three, or one, however many lie dead', () => {
  for (const [who, most] of [['big', GRAND.most], ['small', 1]]) { const m = met(who, [], V(0, 60, 165)); for (let i = 0; i < 5; i++) { const t = ADD.giant(m.g, V(-8 + 4 * i, 0, 86 + 5 * i)); m.g.giants.pop(); t.kill(); bury(m.g, t); } let all = 0; run(m, 40, () => { all = Math.max(all, m.q.own.length + m.q.down.length); }); assert.equal(all, most); }
});
test('There’s a thread and a dark aura for everybody who’d get up again, walking or lying there, and none once she’s dead', () => {
  const m = met('big', ['ride', 'giant', 'hex'], V(0, 60, 165)), { g, q } = m; run(m, 0.1); g.killGiant(g.giants.find((t) => t.raised && !t.perched), 30, 0); run(m, 0.5); const scene = new THREE.Scene(), a = new Auras(scene, 3), h = new Threads(scene, 3); const all = pulls(q, [V()]); assert.equal(all.length, 3); assert.ok(all.every((o) => o.on > 0.5)); a.update(0.1, q.own, lying(q)); h.update(0.1, all, V(0, 0, 50)); assert.equal(a.mesh.geometry.instanceCount, 3); assert.ok(a.mesh.visible); a.update(0.1, [], []); assert.ok(!a.mesh.visible);
});
test('A giant who gets up under your feet gives you time to get away, and the heap warns you a second before', () => {
  for (const who of ['big', 'small']) {
    const m = met(who, ['giant'], V(0, 1.03, 102)), { g, q } = m, o = g.giants.find((t) => t.raised); run(m, 0.1); g.killGiant(o, 30, 0); let t = 0; const at = {}, stop = TETHER.again + TETHER.dizzy + 3; q.clawIn = 99;
    run(m, stop, (now) => { t = now; const n = g.giants.find((x) => x.raised && !x.dead); if (n && at.up === undefined) at.up = t; if (n?.state === 'attack' && at.hit === undefined) at.hit = t; if (!g.graves.some((x) => x.by === q && x.again > TETHER.stirs) && at.warn === undefined) at.warn = t; });
    assert.ok(at.up - at.warn > TETHER.stirs - 0.1, `${who} warned ${at.up - at.warn}`); assert.ok(at.hit === undefined || at.hit - at.up >= TETHER.dizzy - 0.05, `${who} ${at.hit - at.up}`);
  }
});
test('With both hands off she gets nobody up again, and the auras and threads fade', () => {
  const m = met('big', ['giant'], V(0, 60, 165)), art = {}; for (let i = 0; i < 60; i++) bond(art, m.q, TICK); assert.equal(art.bond, 1); m.q.hurtHand('L'); m.q.hurtHand('R'); for (let i = 0; i < 60; i++) bond(art, m.q, TICK); assert.equal(art.bond, 0); run(m, 0.1); assert.ok(pulls(m.q, [V()], art.bond).every((o) => o.on === 0));
});
// Mike: "when there are many of them, they never really actually attack me", "I wonder if the raised Valkyrie's holding back is more of a range and tugging thing".
test('Three raised valkyries go for you far more often than one, and they don’t hold back from 120 m off', () => {
  const charges = (n, z) => run(met('big', Array(n).fill('ride'), V(0, 40, z)), 60).filter((e) => e.type === 'charge').length, one = charges(1, 165); assert.ok(one >= 3, `${one}`); for (const z of [165, 210]) { const three = charges(3, z); assert.ok(three >= one * (z > 200 ? 1 : 1.5) /* one alone goes for you as often as she can rest */, `${three} at ${z}, ${one}`); }
});
test('There’s one thread to each of hers, and it never strays far from the straight way there', () => {
  const scene = new THREE.Scene(), h = new Threads(scene, 3), from = V(0, 20, 0), all = [V(30, 1, 0), V(0, 1, 30), V(-30, 1, 0)].map((b) => ({ a: from, b, on: 1 })); for (let i = 0; i < 40; i++) {
    h.update(0.1, all, V(0, 10, 60)); const { mesh, rows } = h.bands[1], at = mesh.geometry.attributes.position, each = at.count / 3; assert.equal(mesh.geometry.drawRange.count, 3 * (each / rows.length - 1) * 6);
    for (let k = 0; k < at.count; k++) { const { b } = all[Math.floor(k / each)], p = V(at.getX(k), at.getY(k), at.getZ(k)), on = new THREE.Line3(from, b).closestPointToPoint(p, true, V()); assert.ok(on.distanceTo(p) < 2.6, `${on.distanceTo(p)} m off`); } }
});
test('The thread to somebody who gets up goes on from his heap to him, with no gap and no jump', () => {
  const h = new Threads(new THREE.Scene(), 2), eye = V(0, 10, 60), a = V(0, 20, 0), heap = {}, giant = {}, end = () => h.last[0].b.clone(); for (let i = 0; i < 60; i++) h.update(TICK, [{ who: heap, a, b: V(20, 7, 0), on: 1 }], eye);
  let was = end(); const then = (all) => { h.update(TICK, all, eye); assert.equal(h.last.length, 1); assert.ok(h.bands[0].mesh.visible && h.last[0].on > 0.6); assert.ok(end().distanceTo(was) < 0.6); was = end(); };
  then([]); then([]); for (let i = 0; i < 60; i++) then([{ who: giant, a, b: V(21, 10, 0), on: 0.7 }]); assert.ok(was.distanceTo(V(21, 10, 0)) < 0.05); h.update(TICK, null, eye); assert.equal(h.bands[0].mesh.visible, false);
});
