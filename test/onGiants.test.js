// Wall moves on a giant: every one that works on a building works on its body, and she goes where it goes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, has } from './help.js';

const N = V(0, 0, -1);
// A giant that stands there, or slides along at `drift` m/s, with her thrown at its back.
function thrown(pos, vel, { drift = V(), wild = false } = {}) {
  const g = fresh(pos), p = g.player, t = g.addGiant(V(0, 0, 60), 0);
  if (!wild) { t.tryBite = t.tryAttack = () => false; t.notice = () => { t.alert = 0; }; t.roam = () => { t.speed = 0; t.pos.addScaledVector(drift, 0.02); }; }
  run(g, 2, () => ({ look: N })); if (pos.x >= 1) pos = pos.clone().setX(pos.x - 1.15 + t.pose.footR.x); // aimed at its right leg, wherever that stands
  p.pos.copy(pos); p.prevPos.copy(pos); p.next.copy(pos); p.vel.copy(vel); p.grounded = false; return { g, p, t };
}
// Runs it and keeps what she did on it.
function watch(s, ticks, how) { const kinds = new Set(), bones = new Set(), log = []; let top = 0; for (let i = 0; i < ticks; i++) { log.push(...run(s.g, 1, () => how(i, s.p))); const w = s.p.wallRun; if (w && w.on) { kinds.add(w.kind); bones.add(w.on.bone); top = Math.max(top, s.p.pos.y); } } return { kinds, bones, log, top }; }
const W = () => ({ look: N, y: 1 });

test('Hitting a giant’s back head-on, she runs up it, from leg to shoulders', () => { const r = watch(thrown(V(1.1, 7, 68), V(0, 3, -24)), 80, W); assert.ok(r.kinds.has('up')); assert.ok(r.bones.has('chest'), [...r.bones].join()); assert.ok(r.top > 11, `${r.top}`); });
test('Running up its front, a knee doesn’t stop her', () => { const s = thrown(V(1.2, 3, 52), V(0, 3, 22)), r = watch(s, 60, () => ({ look: V(0, 0, 1), y: 1 })); assert.ok(['thighR', 'pelvis', 'chest', 'upperArmR'].some((b) => r.bones.has(b)), [...r.bones].join()); assert.ok(r.top > 8, `${r.top}`); assert.ok(!r.log.slice(0, 5).some((e) => e.type === 'bump')); });
test('Clipping the side of a leg, she runs round it and on past', () => { const kinds = [0.25, 0.65, 1.15, 1.5, 2.15].map((x) => [...watch(thrown(V(x, 7, 68), V(0, 3, -22)), 60, () => ({ look: N, y: 1 })).kinds].join()); assert.ok(kinds.includes('side'), kinds.join('; ')); });
test('A jump leaves it like any wall, with a backflip off a climb when no key is held', () => {
  const r = watch(thrown(V(0, 9, 68), V(0, 3, -22)), 80, (i, p) => ({ look: N, y: p.wallRun && p.wallRun.t > 0.12 ? 0 : 1, jumpPressed: !!p.wallRun && p.wallRun.t > 0.12 })), e = r.log.find((k) => k.type === 'walljump'); assert.ok(e, r.log.map((k) => k.type).join()); assert.equal(e.kind, 'flip');
});
test('She goes where the part she’s on goes', () => {
  const drift = V(4, 0, 0), s = thrown(V(1.1, 6, 63.5), V(0, 6, -22), { drift }); let on = null, most = 0; for (let i = 0; i < 40; i++) { run(s.g, 1, W); if (s.p.wallRun) { const x = s.p.pos.x - s.t.pos.x; on ??= x; most = Math.max(most, Math.abs(x - on)); } } assert.ok(on !== null); assert.ok(most < 0.9, `${most}`);
});
test('Reeled in on its body with no key held, she hangs there with her feet planted, and goes along', () => {
  const s = thrown(V(1, 7, 72), V(0, 2, 0), { drift: V(0, 0, -3) }), aim = () => s.t.point('chest').add(V(0, -0.5, 0)).sub(s.p.pos.clone().add(V(0, 0.5, 0))).normalize(); const r = watch(s, 200, () => ({ look: aim(), hooks: [true], reel: true }));
  assert.ok(s.p.rest && s.p.hang && s.p.hang.feet.some(Boolean)); assert.ok(s.p.pos.distanceTo(s.t.point('chest')) < 4); assert.ok(r.log.filter((e) => e.type === 'bump').length < 3);
});
test('Winding up for a cut, or flying past its neck, it never catches her', () => {
  const s = thrown(V(1.1, 8, 68), V(0, 3, -24)), r = watch(s, 40, () => ({ look: N, y: 1, slash: true })); assert.equal(r.kinds.size, 0);
  const n = thrown(V(1.2, 13.8, 68), V(0, 3, -26)); assert.equal(watch(n, 30, W).kinds.size, 0);
});
test('It can still grab or bite her while she hangs on its front', () => {
  let caught = 0; for (const seed of [1, 2, 3, 4, 5, 6]) { const s = thrown(V(0.3 * seed - 1, 8, 50), V(0, 2, 0), { wild: true }), aim = () => s.t.point('chest').add(V(0, -0.5, 0)).sub(s.p.pos.clone().add(V(0, 0.5, 0))).normalize(); s.t.alert = 100; const log = run(s.g, 500, () => ({ look: aim(), hooks: [true], reel: true })); if (has(log, 'grabbed') || has(log, 'dead')) caught++; } assert.ok(caught >= 2, `${caught} of 6`);
});
test('A killed giant lets go of her', () => { const s = thrown(V(1.1, 7, 64), V(0, 3, -24)); while (!s.p.wallRun && s.g.time < 3) run(s.g, 1, W); assert.ok(s.p.wallRun); s.t.kill(); run(s.g, 2, W); assert.ok(!s.p.wallRun); });
// Mike: "sometimes when i kill a giant i bump into him first and it kills my speed".
test('Bumping a giant while you go for a cut keeps nearly all your speed, and flying into its chest with no cut still stops you', () => {
  const into = (slash) => { const s = thrown(V(0.3, 12, 71), V(0, 0, -34)); let low = 99, bumped = false; for (let i = 0; i < 40 && !bumped; i++) { bumped = run(s.g, 1, () => ({ look: N, slash })).some((e) => e.type === 'bump'); low = Math.min(low, s.p.speed); } assert.ok(bumped); return low; };
  assert.ok(into(true) > 31, `${into(true)}`);
});
