// The ice valkyrie's moves, on her horse and off it: no joint past where it stops, planted feet stay put, nothing under the ground, no snaps, and her spear clear of her horse.
import test from 'node:test'; import assert from 'node:assert/strict';
import { V } from '../src/math.js';
import { VALKYRIE as K, moveValkyrie, step, unseat, valkyrieShape } from '../src/valkyrie-pose.js';
const SIDES = ['L', 'R'], her = (o) => ({ pos: V(), yaw: 0, speed: 0, act: 'fly', t: 0, cut: {}, ...o });
const bend = (a, b, c) => { const u = b.clone().sub(a), v = c.clone().sub(b); return Math.atan2(u.y * v.z - u.z * v.y, u.y * v.y + u.z * v.z) * 57.3; };
const apart = (a, b, c, d) => { let m = 9; for (let i = 0; i <= 20; i++) for (let k = 0; k <= 10; k++) m = Math.min(m, a.clone().lerp(b, i / 20).distanceTo(c.clone().lerp(d, k / 10))); return m; };
const ACTS = [['fly', 2], ['aim', K.aim.time], ['charge', 2], ['pass', K.pass.time], ['parried', K.parried.time], ['stand', 1, 0, 1], ['run', 2, 3, 1], ['run', 2, 9, 1], ['run', 2, 15, 1], ['run', 2, 20, 1], ['fall', 1, 0, 1], ['land', K.land.time, 0, 1], ['thrust', K.thrust.time, 0, 1], ['stun', K.stun.time, 0, 1], ['dead', 1.4, 0, 1]];
const BEFORE = { aim: 'fly', pass: 'charge', parried: 'charge', land: 'fall', thrust: 'run' };
for (const [act, seconds, speed = 0, afoot = 0] of ACTS) test(`${act}${speed ? ` at ${speed}` : ''}`, () => {
  const w = her({ afoot: !!afoot, act: BEFORE[act] || (afoot ? 'stand' : 'fly') }), planted = {}; let was; for (let i = 0; i < 40; i++) { w.t += 1 / 60; moveValkyrie(w, 1 / 60); } w.act = act; w.speed = speed; w.dead = act === 'dead';
  for (let i = 0; i < seconds * 60; i++) {
    w.t = i / 60; w.pos.z -= speed / 60; moveValkyrie(w, 1 / 60); const j = w.local.j, when = `at ${w.t.toFixed(2)} s`, within = (what, x, lo, hi) => assert.ok(x >= lo && x <= hi, `${what} ${x.toFixed(2)}, ${when}`);
    for (const n of SIDES) {
      within(n + ' elbow', j['her_arm' + n].clone().sub(j['her_forearm' + n]).angleTo(j['her_hand' + n].clone().sub(j['her_forearm' + n])) * 57.3, 35, 175);
      if (afoot) { within(n + ' knee', -bend(j['her_thigh' + n], j['her_shin' + n], j['her_foot' + n]), 0, 145); within(n + ' ankle', bend(j['her_shin' + n], j['her_foot' + n], j['toe' + n]), 42, 119); if (act === 'run' && i > 30) { const down = step(n, w.phase, speed).down, at = w.joints['her_foot' + n]; if (down && planted[n]) within(n + ' foot slides', Math.abs(at.z - planted[n].z), 0, 0.05); planted[n] = down ? at : null; } }
      else { within(n + ' fore elbow', bend(j[`fore${n}_upper`], j[`fore${n}_lower`], j[`fore${n}_shank`]), 0, 90); within(n + ' fore knee', bend(j[`fore${n}_lower`], j[`fore${n}_shank`], j[`fore${n}_hoof`]), -110, 0); within(n + ' hind knee', bend(j[`hind${n}_upper`], j[`hind${n}_lower`], j[`hind${n}_shank`]), -100, 0); within(n + ' hock', bend(j[`hind${n}_lower`], j[`hind${n}_shank`], j[`hind${n}_hoof`]), 0, 100); }
    }
    const s = [j.spearButt, j.spearTip]; if (!afoot) { within('spear to neck', Math.min(apart(...s, j.neck1, j.neck2), apart(...s, j.neck2, j.head)), 0.2, 9); for (const n of SIDES) within(`spear to wing ${n}`, Math.min(apart(...s, j[`wing${n}1`], j[`wing${n}2`]), apart(...s, j[`wing${n}2`], j[`wing${n}3`])), 0.15, 9); } else { within('spear to body', apart(...s, j.her_hips, j.her_neck), 0.2, 9); for (const k in w.joints) within(`${k} height`, w.joints[k].y, -0.1, 99); }
    if (was && i > 6) for (const k in j) within(`${k} snaps`, j[k].distanceTo(was[k]), 0, 0.18); was = j;
  }
});
test('when her horse is gone she leaves the saddle from where she sat, and there is no horse left to hit', () => {
  const w = her({ act: 'charge', pos: V(0, 9, 0), pitch: 0.2 }); for (let i = 0; i < 40; i++) moveValkyrie(w, 1 / 60); assert.ok(valkyrieShape(w).some((s) => s.bone === 'horse')); const at = w.joints.her_hips; unseat(w); moveValkyrie(w, 1 / 60);
  assert.ok(at.distanceTo(w.joints.her_hips) < 0.5, `${at.distanceTo(w.joints.her_hips)}`); assert.ok(!valkyrieShape(w).some((s) => s.bone.startsWith('horse'))); assert.equal(w.act, 'fall'); });
test('her spear goes for what she looks at', () => { const w = her({ act: 'charge', look: V(1, 6, -30) }); for (let i = 0; i < 60; i++) moveValkyrie(w, 1 / 60); const to = w.look.clone().sub(w.joints.her_handR), way = w.joints.spearTip.clone().sub(w.joints.her_handR); assert.ok(way.angleTo(to) < 0.06, `${way.angleTo(to)}`); });
