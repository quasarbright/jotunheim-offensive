import test from 'node:test';
import assert from 'node:assert/strict';
import { TREE, SLASH } from '../src/config.js';
import { OBSTACLE } from '../src/world.js';
import { trunkRadius, lying } from '../src/trees.js';
import { offStreet } from '../src/layout.js';
import { V, city, fresh, run, has } from './help.js';

// Standing next to a pine, looking at it. `i` is which pine, `from` the way you stand from it.
const flatOne = (i) => { const c = city.pines[i], g = fresh(V(0, 60, 200)); return [V(-0.6, 0, -0.8), V(0, 0, -1)].every((way) => g.trees.pick({ c, cut: 1.3 }, way, []).stop > 1.57); };
const roomy = city.pines.findIndex((c, i) => c.h > 24 && city.pines.every((o) => o === c || Math.hypot(o.x - c.x, o.z - c.z) > 9) && city.world.convexes.every((o) => o.kind === 'pine' || Math.max(o.min.x - c.x, c.x - o.max.x, o.min.z - c.z, c.z - o.max.z) > 5) && flatOne(i));
const beside = (i = roomy, { from = V(0, 0, 1), gap = 1.4 } = {}) => { const c = city.pines[i], pos = V(c.x, 1.03, c.z).addScaledVector(from, trunkRadius(c.h) + gap), g = fresh(pos); g.player.grounded = true; run(g, 5, () => ({ look: from.clone().negate() })); return { g, c, i, look: from.clone().negate(), of: () => g.trees.of(i) }; };
const swing = (s, hold = 12, more = 24) => run(s.g, hold + more, (k) => ({ look: s.look, slash: k < hold }));
const count = (log, type) => log.filter((e) => e.type === type).length;

test('One plain slash fells a tree', () => { const s = beside(), a = swing(s); assert.equal(count(a, 'treehit'), 1); assert.ok(has(a, 'treegoes')); assert.ok(!has(a, 'miss')); assert.ok(!city.world.convexes.includes(s.c)); });
test('Every pine in town can be felled from the ground, from at least one side', () => {
  const missed = city.pines.filter((c, i) => ![V(0, 0, 1), V(1, 0, 0), V(0, 0, -1), V(-1, 0, 0)].some((from) => { const s = beside(i, { from, gap: 1.6 }); return has(swing(s, 28), 'treegoes'); })); assert.equal(missed.length, 0, missed.map((c) => `${c.x.toFixed()},${c.z.toFixed()} h${c.h.toFixed()}`).join(' '));
});
test('A tree out of reach, behind you, or with its boughs between you and the trunk isn’t cut', () => {
  assert.ok(!has(swing(beside(roomy, { gap: TREE.reach * SLASH.reach + 0.4 }), 12), 'treehit')); const s = beside(); s.look.negate(); assert.ok(!has(swing(s), 'treehit'));
  const c = city.pines[roomy], g = fresh(V(c.x, c.h * 0.4, c.z + 5)); assert.ok(!has(run(g, 20, (k) => ({ slash: k < 10 })), 'treehit'));
});
test('Flying past fast and low still cuts it, a moment late too', () => {
  const i = city.pines.findIndex((c) => c.h > 28 && [-6, -3, 0, 3, 6].every((z) => !city.world.blocked(V(c.x + 1.9, 1.9, c.z + z), V(c.x + 1.9, 1.9, c.z + z - 3)) && city.pines.every((o) => o === c || Math.hypot(o.x - c.x, o.z - c.z) > 8.4))), c = city.pines[i];
  for (const late of [-4, 2]) { const g = fresh(V(c.x + trunkRadius(c.h) + 1.2, 2.4, c.z + 9)), p = g.player; p.vel.set(0, 1.5, -40); const past = 9 / 40 * 50; assert.ok(has(run(g, 30, (k) => ({ slash: k < past + late })), 'treehit'), `${late}`); }
});
test('A giant in reach always comes first, and the tree is left alone', () => {
  const s = beside(), { g, c, look } = s, p = g.player, t = g.addGiant(V(c.x, 0, c.z), 0); t.roam = () => {}; t.tryBite = t.tryAttack = () => false; t.contact = 0; const heel = t.point('calfL'); t.pos.add(V(p.pos.x - heel.x, 0, p.pos.z - heel.z - 0.6)); run(g, 1, () => ({ look })); const log = swing(s); assert.ok(has(log, 'knee'), log.map((e) => e.type).join()); assert.ok(!log.some((e) => e.type === 'treehit' && !e.by));
});
test('It falls away from you and toward the side the blades went, and lies flat', () => {
  const s = beside(), log = swing(s, 28, 240), t = s.of(), go = log.find((e) => e.type === 'treegoes'); assert.ok(go.dir.z < -0.3, 'away'); assert.ok(t.way.angleTo(V(-0.6, 0, -0.8)) < 1.4); assert.equal(count(log, 'treelands'), 1); const took = (log.find((e) => e.type === 'treelands').i - go.i) / 50; assert.ok(took > 1 && took < 3, `${took}`); assert.equal(t.state, 'down'); assert.ok(t.stop > 1.57 && lying(t).along.y < 0.01);
});
test('A hook in a tree lets go when it falls, and a new one can’t catch it on the way down', () => {
  const s = beside(), h = s.g.player.hooks[0]; Object.assign(h, { state: 'attached', convex: s.c, target: V(s.c.x, 12, s.c.z), length: 12, max: 14, giant: null }); s.g.trees.hit(s.g, { i: s.i, c: s.c, point: V(s.c.x, 1.3, s.c.z) }); assert.equal(h.state, 'returning');
  const hit = city.world.raycast(V(s.c.x, 10, s.c.z + 15), V(0, 0, -1), 15, OBSTACLE); assert.ok(!hit || hit.convex !== s.c);
});
test('Once down it’s solid, and never closes on top of you', () => {
  const s = beside(); swing(s, 28, 200); const t = s.of(); assert.ok(t.shape); const { foot, along, long } = lying(t), mid = foot.clone().addScaledVector(along, long * 0.4), top = city.world.raycast(mid.clone().setY(5), V(0, -1, 0), 14); assert.ok(top.convex && top.point.y > 1 && top.point.y < 4, `${top.point.y}`);
  const u = beside(); u.g.trees.hit(u.g, { i: u.i, c: u.c, point: V(u.c.x, 1.3, u.c.z) }); const w = u.of(), spot = V(u.c.x, 1.03, u.c.z).addScaledVector(w.way, 9), was = []; run(u.g, 200, () => { u.g.player.pos.copy(spot); u.g.player.vel.set(0, 0, 0); was.push(!!w.shape); return {}; }); assert.ok(!was.includes(true)); run(u.g, 5, () => { u.g.player.pos.copy(spot).setY(20); return {}; }); assert.ok(w.shape);
});
test('One across a street sinks away, and one beside it stays', () => {
  const all = city.pines.map((c, i) => { const g = fresh(V(0, 60, 200)), way = V(0, 0, -1); g.trees.hit(g, { i, c, point: V(c.x, 1.3, c.z) }); const t = g.trees.of(i); return { i, on: g.trees.onStreet({ ...t, th: t.stop }), flat: t.stop > 1.57 }; }).filter((x) => x.flat);
  for (const on of [true, false]) { const { i } = all.find((x) => x.on === on), g = fresh(V(0, 60, 200)), c = city.pines[i]; g.trees.hit(g, { i, c, point: V(c.x, 1.3, c.z) }); run(g, (TREE.lies + TREE.sinks + 4) * 50, () => { g.player.pos.set(0, 60, 200); g.player.vel.set(0, 0, 0); return {}; }); assert.equal(g.trees.of(i).state, on ? 'gone' : 'down'); assert.equal(!!g.trees.of(i).shape, !on); }
});
test('A tree that comes down on a giant goes to pieces, and the giant is fine', () => {
  const s = beside(), g = s.g; s.g.trees.hit(g, { i: s.i, c: s.c, point: V(s.c.x, 1.3, s.c.z) }); const w = s.of(), t = g.addGiant(V(s.c.x, 0, s.c.z).addScaledVector(w.way, 10), 0); t.roam = () => {}; g.player.pos.set(0, 60, 200); const log = run(g, 150, () => { g.player.pos.set(0, 60, 200); return {}; });
  assert.ok(has(log, 'treebreaks')); assert.ok(!has(log, 'treelands')); assert.ok(!t.dead && !t.down && t.blind <= 0 && t.injured.knee <= 0); assert.equal(g.score, 0); assert.ok(!w.shape);
});
test('A new run has every tree back', () => { const s = beside(), before = city.world.whole.length; swing(s, 28, 200); assert.notEqual(city.world.convexes.length, before); s.g.reset(); assert.equal(city.world.convexes, city.world.whole); assert.equal(s.g.trees.cut.length, 0); assert.ok(offStreet(s.c.x, s.c.z) > 0); });
test('You can’t walk through a trunk, or through the stump it leaves', () => {
  const s = beside(), c = s.c, far = () => Math.hypot(s.g.player.pos.x - c.x, s.g.player.pos.z - c.z); let low = 9; run(s.g, 60, () => { low = Math.min(low, far()); return { y: 1, look: s.look }; }); assert.ok(low > trunkRadius(c.h) + 0.1, `${low}`);
});
test('You can stand on a stump, and on top of the fallen tree’s boughs', () => {
  const s = beside(), { g, c } = s, p = g.player; swing(s); run(g, 250, () => ({ look: s.look })); const t = s.of(), at = t.way.clone().multiplyScalar(0.25 * c.h).add(V(c.x, 9, c.z)); assert.equal(t.state, 'down');
  p.reset(V(c.x, 5, c.z)); run(g, 80); assert.ok(p.grounded && Math.abs(p.pos.y - 1.03 - t.cut) < 0.1, `stump ${p.pos.y}`); p.reset(at); run(g, 80); assert.ok(p.grounded && p.pos.y - 1.03 > 0.075 * c.h, `boughs ${p.pos.y}`);
});
test('One slash that sends a tree at a house leaves it leaning there, and on a slope it slides, down and never up', () => {
  let leans = 0, slides = 0, off = 0; for (let i = 0; i < city.pines.length; i += 5) for (const from of [V(0, 0, 1), V(1, 0, 0)]) {
    const c = city.pines[i], g = fresh(V(0, 60, 200)); g.player.pos.set(c.x + from.x * 2, 1.03, c.z + from.z * 2); g.trees.hit(g, { i, c, point: V(c.x, 1.3, c.z) }); g.player.pos.set(0, 60, 200); const t = g.trees.of(i); if (t.stop > 1.57) continue; leans++;
    let slid = false, th = 0, falls = 0, way = t.way.clone(); for (let k = 0; k < 900; k++) { g.trees.tick(g); if (t.sliding) { slid = true; assert.ok(t.th >= th - 1e-3, `climbed ${i}`); assert.ok(t.way.angleTo(way) < 0.0045, 'slowly'); } way = t.way.clone(); th = t.th; falls += g.events.filter((e) => e.type === 'treelands').length; g.events.length = 0; }
    assert.ok(!t.sliding && ['down', 'gone', 'sinking'].includes(t.state), `${i} ${t.state}`); if (slid) slides++; if (falls > 1) off++;
  }
  assert.ok(leans > 12 && slides > 5 && off > 3 && slides < leans, `${leans} ${slides} ${off}`);
});
test('A blind giant’s arm or a body falling dead knocks a tree over, the way it was going, and walking past doesn’t', () => {
  const near = (set, ticks) => { let n = 0; const was = []; for (let i = 0; i < 24; i += 3) { const c = city.pines[i], g = fresh(V(0, 60, 200)), t = g.addGiant(V(c.x + 2.6, 0, c.z + 2), i); set(t); const log = run(g, ticks, () => { g.player.pos.set(0, 60, 200); g.player.vel.set(0, 0, 0); return {}; }), hit = log.find((e) => e.type === 'treehit' && e.by === t); if (hit) { n++; was.push(hit.tree); } } return { n, was }; };
  assert.ok(near((t) => t.hurtEyes(), 200).n >= 5); assert.ok(near((t) => t.kill(), 150).n >= 3); assert.equal(near((t) => { t.roam = () => { t.speed = 5; t.pos.x -= 0.1; }; }, 60).n, 0);
});
test('A grab, a low swat, a kick, a stomp or a bite that hits a tree at speed knocks it over', () => {
  for (const kind of ['grab', 'low', 'kick', 'stomp', 'bite']) { let n = 0; for (const i of [0, 10, 20, 30]) for (const x of [-1.5, 1.5]) {
    const c = city.pines[i], g = fresh(V(0, 60, 200)), t = g.addGiant(V(c.x + x, 0, c.z + 3.5), 0); t.notice = t.roam = () => {}; t.attack = { kind, side: x < 0 ? 'R' : 'L', aim: t.in(V(c.x, ['grab', 'bite'].includes(kind) ? 7 : 1, c.z)), hit: false, kneeling: false }; t.go('attack');
    if (run(g, 100, () => { g.player.pos.set(0, 60, 200); g.player.vel.set(0, 0, 0); return {}; }).some((e) => e.type === 'treehit' && e.by === t)) n++;
  } assert.ok(n >= 2, `${kind} ${n} of 8`); }
});
// Mike: "Big shit should knock the snow off a tree. Brushing against is should just imprint that snow".
import { PineSnow } from '../src/art/pinesnow.js';
import { pineTrees, MARKS } from '../src/art/pine.js';
test('A tree falling through another shakes it, and standing trees nowhere near are left alone', () => {
  const g = fresh(), near = city.pines.findIndex((c, i) => city.pines.some((o, k) => k !== i && Math.hypot(o.x - c.x, o.z - c.z) < 11)), c = city.pines[near], o = city.pines.find((q, k) => k !== near && Math.hypot(q.x - c.x, q.z - c.z) < 11), way = V(o.x - c.x, 0, o.z - c.z).normalize();
  const t = { i: near, c, cut: 1.2, way }; g.trees.careless = true; g.trees.cut.push(t); g.trees.fell(g, t, way); const log = run(g, 200).filter((e) => e.type === 'treeshakes'); assert.ok(log.some((e) => e.c === o)); assert.equal(new Set(log.map((e) => e.i)).size, log.length, 'once each'); assert.ok(log.every((e) => Math.hypot(e.c.x - c.x, e.c.z - c.z) < c.h + 4));
});
test('A shake takes all the snow off, a brush only marks it, and it settles again once you are gone', () => {
  const pines = city.pines.slice(0, 3), c = pines[0], s = new PineSnow(pineTrees(pines.map((q) => ({ x: q.x, z: q.z, h: q.h }))), pines), a = () => [...s.mesh.geometry.attributes.aSnow.array.slice(0, 2)], stand = () => true, here = V(c.x, 1, c.z);
  assert.ok(s.brush('her', V(c.x + 0.09 * c.h, 0.47 * c.h, c.z), 1.7)); assert.deepEqual(a(), [0, 1]); assert.ok(MARKS.value.some((m) => m.w > 0)); assert.ok(!s.brush('her', V(c.x + 30, 5, c.z), 1.7), 'not in the open');
  assert.ok(s.knock(0, V(1, 0, 0))); for (let i = 0; i < 40; i++) s.update(0.02, here, stand); assert.deepEqual(a(), [1, 0]); assert.ok(!s.knock(0), 'nothing left to fall');
  s.update(100, here, stand); assert.ok(s.bare(0), 'not while you watch'); s.update(1, V(500, 0, 0), stand); assert.deepEqual(a(), [0, 0]); s.clear(); assert.ok(MARKS.value.every((m) => m.w === 0));
});
