// Mike, 2026-12-27: "the helmet is kind of intangible. Like I just pass right through it, and on any surface of a giant that is like the right level to be a floor, you should be able to stand on it and stuff. It's just geometry."
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, has } from './help.js';

const calm = (t) => { t.tryBite = t.tryAttack = () => false; t.notice = () => { t.alert = 0; }; return t; };
const over = (at, { warrior = false, helmet = false, vel = V(0, -4, 0), roam = null } = {}) => { const g = fresh(V(0, 40, 0)), t = calm(g.addGiant(V(0, 0, 0), 0, warrior)), p = g.player; t.helmet = helmet; t.roam = roam || (() => { t.speed = 0; }); run(g, 3, () => ({})); const c = at(t); p.pos.copy(c); p.prevPos.copy(c); p.next.copy(c); p.vel.copy(vel); p.grounded = false; return { g, t, p }; };
const crown = (t) => t.toWorld('head', V(0, 6, 0)), shoulder = (t) => t.toWorld('chest', V(1.9, 7, 0)), stay = () => ({ look: V(0, 0, -1) });

test('She lands on the top of a head, helmet or not, and on a shoulder, and stays there', () => {
  for (const [at, warrior, up, bone] of [[crown, false, 2.75, 'head'], [crown, true, 2.75, 'head'], [crown, true, 3.1, 'head'], [shoulder, false, 3.45, 'chest'], [shoulder, true, 3.45, 'chest']]) { const { g, t, p } = over(at, { warrior, helmet: up === 3.1 }); run(g, 100, stay); assert.ok(p.grounded && p.stand && p.stand.bone === bone, `${bone} ${warrior}: ${p.pos.toArray().map((x) => x.toFixed(1))}`); const y = t.toLocal(bone, p.pos).y - up; assert.ok(Math.abs(y - 1.03) < 0.25, `${bone}: ${y}`); }
});
test('She goes along when he walks, and a helmet that breaks under her puts her on the head', () => {
  const walk = function () { this.speed = 4; this.pos.z -= 4 * 0.02; }, { g, t, p } = over(crown, { warrior: true, helmet: true, roam: null }); run(g, 60, stay); assert.ok(p.stand); t.roam = walk.bind(t); const was = t.pos.z; run(g, 100, stay); assert.ok(was - t.pos.z > 5 && p.stand && Math.hypot(p.pos.x - t.joints.headTop.x, p.pos.z - t.joints.headTop.z) < 1.7, `he left her behind ${was - t.pos.z} ${!!p.stand} ${p.pos.toArray()} ${t.joints.headTop.toArray()}`);
  t.roam = () => { t.speed = 0; }; t.breakHelmet(); run(g, 60, stay); assert.ok(p.stand && p.stand.bone === 'head' && Math.abs(t.toLocal('head', p.pos).y - 2.75 - 1.03) < 0.3, `${p.stand && p.stand.bone} ${t.toLocal('head', p.pos).toArray()} ${p.grounded}`);
});
test('From there she jumps, slashes and walks off like anywhere', () => {
  const a = over(crown); run(a.g, 60, stay); const y = a.p.pos.y; assert.ok(has(run(a.g, 8, (i) => ({ ...stay(), jumpPressed: i === 0 })), 'jump')); run(a.g, 6, stay); assert.ok(a.p.pos.y > y + 0.8);
  const b = over(crown); run(b.g, 60, stay); let low = 99; run(b.g, 60, (i) => { low = Math.min(low, b.p.pos.y); return { ...stay(), slash: i < 15 }; }); assert.ok(b.t.dead || low > b.t.joints.headTop.y && b.p.stand, 'she sank into him as she slashed');
  const c = over(crown); run(c.g, 60, stay); run(c.g, 80, () => ({ look: V(1, 0, 0), y: 1 })); assert.ok(!c.p.stand && c.p.pos.y < c.t.joints.headTop.y);
});
test('Nothing passes through his head, and flying past it costs nearly nothing', () => {
  for (const speed of [20, 40, 80]) for (const way of [V(1, 0, 0), V(0, 0, 1), V(0, 0, -1)]) { const { g, t, p } = over((q) => q.toWorld('head', V(0, 1.9, 0)).addScaledVector(way, -8), { warrior: true, vel: way.clone().multiplyScalar(speed) }); g.world.gravity = 0; let inside = 0; for (let i = 0; i < 40; i++) { run(g, 1, () => ({ look: way })); const at = t.toLocal('head', p.pos); if (Math.abs(at.x) < 1.1 && Math.abs(at.z) < 1.15 && at.y > 0.7 && at.y < 3) inside++; } assert.equal(inside, 0, `${speed}`); assert.ok(p.speed > speed * 0.6, `${speed}: ${p.speed}`); }
});
