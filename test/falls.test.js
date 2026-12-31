// Both heels cut: how a giant goes down, holds itself up and gets back on its feet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Giant, BODY } from '../src/giant.js';
import { V } from '../src/math.js';

const open = { raycast: () => null, blocked: () => false };
const make = (world = open) => { const t = new Giant({ world }, V(), 0, () => 0.5); t.world = world; t.roam = () => {}; return t; };
const run = (t, s, each = () => {}) => { for (let i = 0; i < s * 50; i++) { t.tick(null, []); each(t); } };
const down = (kind, side = 'R', world) => { const t = make(world); run(t, 0.5); if (kind === 'both') t.hurtKnee('both'); else { t.hurtKnee(side === 'R' ? 'L' : 'R'); run(t, 1.6); assert.ok(t.hurtKnee(side)); } return t; };
const seg = (a, b, c, d) => { let best = 9; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) best = Math.min(best, a.clone().lerp(b, i / 8).distanceTo(c.clone().lerp(d, j / 8))); return best; };

// Mike: "his neck should be exposed to behind him, since that is often where you end up after a heel slice".
test('Both heels at once drops it straight on its backside, the second heel sits it down toward that leg, and either way its neck is open from low behind', () => {
  for (const kind of ['both', 'sit']) for (const side of ['L', 'R']) {
    const t = down(kind, side); assert.equal(t.downAs, 'sit'); run(t, 1.8); const l = t.local, back = l.pelvis.clone().setY(0), away = l.pelvis.clone().sub(l.ankleL.clone().add(l.ankleR).multiplyScalar(0.5)).setY(0).normalize(); assert.ok(l.neckSpot.y > 4.5, `${kind} neck at ${l.neckSpot.y}`);
    for (const far of [6, 10, 16]) for (const turn of [-0.9, -0.45, 0, 0.45, 0.9]) for (const y of [0.9, 2.5]) { const from = away.clone().applyAxisAngle(V(0, 1, 0), turn).multiplyScalar(far).add(back).setY(y), to = l.neckSpot.clone().lerp(from, 0.12);
      for (const [a, b, r] of [['pelvis', 'waist', 1.0], ['waist', 'chest', 0.9], ['neck', 'headTop', 0.7]]) { let d = 9; for (let i = 0; i < 6; i++) d = Math.min(d, seg(from.clone().lerp(to, i / 6), from.clone().lerp(to, (i + 1) / 6), l[a], l[b])); assert.ok(d > r, `${kind} ${side}: ${a}-${b} hides the neck from ${far} m at ${turn}, ${y} up: ${d.toFixed(2)}`); } }
  }
  for (const [side, k] of [['R', 1], ['L', -1]]) { const t = down('sit', side); assert.equal(t.downAs, 'sit'); run(t, 1.8); const j = t.local; assert.ok(j.pelvis.x * k > 2 && j.pelvis.y < 1.5); for (const s of ['L', 'R']) { assert.ok(j['hip' + s].distanceTo(j['ankle' + s]) > BODY.thigh + BODY.shin - 0.06, 'legs are straight'); assert.ok(j['wrist' + s].y < 0.6); assert.ok(j['toe' + s].y > 1.5); } assert.ok(j.chest.y > 4); }
});
test('One heel alone still drops it to a knee, and the same heel twice does nothing', () => {
  const t = make(); assert.ok(t.hurtKnee('L')); assert.equal(t.downAs, null); run(t, 1.5); assert.equal(t.hurtKnee('L'), false); assert.ok(t.hurtKnee('R')); run(t, 2); assert.equal(t.hurtKnee('L'), false); assert.equal(t.hurtKnee('both'), false);
});
test('Nothing jumps, stretches, goes underground or slides once it has landed', () => {
  for (const kind of ['both', 'sit']) for (const side of ['L', 'R']) {
    const t = down(kind, side); t.heals = true; t.injured.knee = 5; let was = null, held = null; const from = t.pos.clone(), hands = [];
    run(t, 11, () => {
      const l = t.local; for (const s of ['L', 'R']) { const near = (a, b, d) => assert.ok(Math.abs(l[a + s].distanceTo(l[b + s]) - d) < 0.03, `${kind} ${a} to ${b} at ${t.state} ${t.t.toFixed(2)}: ${l[a + s].distanceTo(l[b + s])}`); near('hip', 'knee', BODY.thigh); near('knee', 'ankle', BODY.shin); near('shoulder', 'elbow', BODY.upperArm); near('elbow', 'wrist', BODY.foreArm); }
      for (const n in l) if (!/^hinge/.test(n)) { assert.ok(l[n].y > 0.1, `${n} is at ${l[n].y}`); if (was) assert.ok(l[n].distanceTo(was[n]) < (/elbow|wrist|fingers/.test(n) ? 1.7 : 0.8), `${kind} ${side} ${n} jumps ${l[n].distanceTo(was[n]).toFixed(2)} at ${t.state} ${t.t.toFixed(2)}`); } was = Object.fromEntries(Object.entries(l).map(([k, v]) => [k, v.clone()]));
      if (t.state === 'kneel' && t.downAs) { held ||= was; for (const n of ['wristL', 'wristR', 'ankleL', 'ankleR']) assert.ok(l[n].distanceTo(held[n]) < 0.02, `${n} slides`); }
    }); assert.equal(t.state, 'idle'); assert.equal(t.downAs, null); assert.ok(t.pos.distanceTo(from) < 0.01); assert.ok(t.hurtKnee('L')); void hands;
  }
});
test('Its arms and legs stay out of its body and out of each other', () => {
  for (const kind of ['both', 'sit']) for (const side of ['L', 'R']) {
    const t = down(kind, side); run(t, 10, () => { const l = t.local, at = `${kind} ${side} ${t.state} ${t.t.toFixed(2)}`; if (!t.downAs) return; for (const s of ['L', 'R']) { const o = s === 'L' ? 'R' : 'L'; const clear = (a, b, c, d, r) => { const x = seg(l[a], l[b], l[c], l[d]); assert.ok(x > r, `${a}-${b} and ${c}-${d}: ${x.toFixed(2)} at ${at}`); };
      clear('elbow' + s, 'wrist' + s, 'waist', 'chest', 1.0); clear('elbow' + s, 'wrist' + s, 'neck', 'headTop', 0.95); clear('elbow' + s, 'wrist' + s, 'elbow' + o, 'wrist' + o, 0.8); for (const m of [s, o]) { clear('elbow' + s, 'wrist' + s, 'hip' + m, 'knee' + m, 0.7); clear('elbow' + s, 'wrist' + s, 'knee' + m, 'ankle' + m, 0.7); } clear('knee' + s, 'ankle' + s, 'knee' + o, 'ankle' + o, 0.7); } });
  }
});
test('It sits down where there is no house, and keeps its hands on the ground when blinded', () => {
  const wall = { ...open, raycast: (o, d, max) => { if (d.x <= 1e-6) return null; const dist = (4.5 - o.x) / d.x; return dist > 0 && dist < max ? { dist } : null; } }, t = down('sit', 'R', wall); t.heals = true; t.injured.knee = 5; run(t, 1.8); for (const n in t.local) if (!/^hinge/.test(n)) assert.ok(t.local[n].x < 4.6, `${n} is in the wall at ${t.local[n].x}`);
  t.hurtEyes(); run(t, 0.5); assert.equal(t.state, 'kneel'); assert.ok(t.local.wristL.y < 0.6); run(t, 9); assert.equal(t.downAs, null);
});
// Mike: "i thought the feet are like gone in these cases and just a bloody stump", "similar with hands".
test('Every cut takes the foot or hand clean off, and one whose limbs grow back has them in time', () => {
  const t = make(); t.heals = true; t.hurtKnee('L'); assert.deepEqual(t.footless, { L: true, R: false }); run(t, 1.6); t.hurtKnee('R'); assert.deepEqual(t.footless, { L: true, R: true });
  let bare = 0; run(t, 12, () => { if (t.state === 'rise' || t.state === 'idle') { assert.ok(!t.footless.L && !t.footless.R, 'it never stands on a stump'); } else bare++; }); assert.equal(t.state, 'idle'); assert.ok(bare > 100);
  t.hurtHand('R'); assert.ok(t.severed.R && !t.severed.L); while (t.injured.R > 0) t.tick(null, []); assert.ok(!t.severed.R);
});

test('a new giant climbs out of the snow: nothing to cut at first, then its head and hands, and it ends on its feet where it began', () => {
  const t = make(); const from = t.pos.clone(); t.climbOut(); const heard = []; t.events.length = 0; let seen = false, held = null;
  for (let i = 0; i < 50 * 4.3; i++) { t.tick(null, []); for (const e of t.events) heard.push(e.type + (e.dig || '')); t.events.length = 0;
    if (t.downAs) { if (t.t < 0.5) { assert.ok(t.buried); for (const n of ['headTop', 'fingersL', 'fingersR', 'neckSpot']) assert.ok(t.local[n].y < 0, `${n} shows too early`); } if (t.t > 1.75 && t.t < 2.8) { held ||= t.local; for (const n of ['wristL', 'wristR']) assert.ok(t.local[n].distanceTo(held[n]) < 0.03, `${n} slides`); } if (t.t > 2.2 && !t.buried) seen ||= t.local.neckSpot.y > 0; } }
  assert.ok(seen); assert.deepEqual(heard.filter((n) => n.startsWith('burrow')), ['burrow1', 'burrow2', 'burrow3']); assert.equal(t.state, 'idle'); assert.equal(t.downAs, null); assert.ok(t.pos.distanceTo(from) < 0.3); assert.ok(t.local.headTop.y > 14);
});
