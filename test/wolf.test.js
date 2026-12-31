// The frost wolf's moves: no joint past where a wolf's stops, planted feet stay put, nothing under the ground, and no snaps.
import test from 'node:test'; import assert from 'node:assert/strict';
import { V } from '../src/math.js';
import { LEGS, WOLF, foot, moveWolf, wolfShape } from '../src/wolf-pose.js';
const wolf = (o) => ({ pos: V(), yaw: 0, up: V(0, 1, 0), speed: 0, act: 'stand', t: 0, cut: {}, ...o });
const play = (act, seconds, speed, cut, see) => { const w = wolf({ cut }); for (let i = 0; i < 20; i++) moveWolf(w, 1 / 60); w.act = act; w.speed = speed; w.dead = act === 'dead'; for (let i = 0; i < seconds * 60; i++) { w.t = i / 60; w.pos.z -= speed / 60; moveWolf(w, 1 / 60); see(w, i); } };
const RUNS = [[4], [12], [25], [45], [60], [30, 'FL'], [30, 'HR']].map(([v, c]) => ['run', 2, v, c]), REST = [['stand', 1], ['sniff', WOLF.sniff.time], ['howl', WOLF.howl.time], ['crouch', WOLF.crouch.time], ['leap', 0.8], ['bite', WOLF.bite.time], ['land', WOLF.land.time], ['stun', WOLF.stun.time], ['tumble', WOLF.tumble.time, 0, 'FR'], ['dead', 1.4, 0, 'head']];
for (const [act, seconds, speed = 0, cut] of [...RUNS, ...REST]) test(`${act}${speed ? ` at ${speed}` : ''}${cut ? ` without ${cut}` : ''}`, () => {
  let was; const planted = {};
  play(act, seconds, speed, cut ? { [cut]: true } : {}, (w, i) => {
    const j = w.local.j;
    for (const n of LEGS) {
      const bend = (a, b, c) => { const u = b.clone().sub(a), v = c.clone().sub(b); return Math.atan2(u.y * v.z - u.z * v.y, u.y * v.y + u.z * v.z) * 57.3; }, way = n[0] === 'F' ? 1 : -1, mid = bend(j['top' + n], j['knee' + n], j['hock' + n]) * way, low = -bend(j['knee' + n], j['hock' + n], j['foot' + n]) * way;
      assert.ok(mid > -1 && mid < 155, `${n} elbow or knee at ${mid.toFixed()}, ${w.t.toFixed(2)} s`); assert.ok(low > -25 && low < 125, `${n} wrist or hock at ${low.toFixed()}, ${w.t.toFixed(2)} s`);
      if (act === 'run' && i > 30 && !w.cut[n]) { const f = foot(n, w.phase, speed), at = w.joints['toe' + n]; if (f.down && planted[n]) assert.ok(Math.abs(at.z - planted[n].z) < 0.06, `${n} slides ${Math.abs(at.z - planted[n].z).toFixed(3)} m in a tick`); planted[n] = f.down ? at : null; }
    }
    for (const k in w.joints) assert.ok(w.joints[k].y > -0.3, `${k} is ${w.joints[k].y.toFixed(2)} m down at ${w.t.toFixed(2)} s`);
    if (was) for (const k in j) assert.ok(j[k].distanceTo(was[k]) < Math.max(0.16, speed / 60 / WOLF.size * 1.15), `${k} snaps ${(j[k].distanceTo(was[k]) * WOLF.size).toFixed(2)} m at ${w.t.toFixed(2)} s`); was = j;
  });
});
test('a part that is off can\'t be hit again', () => { const w = moveWolf(wolf({ cut: { FL: true, tail: true, head: true } }), 1 / 60), bones = wolfShape(w).map((s) => s.bone); for (const b of ['pawFL', 'tail', 'head', 'neck']) assert.ok(!bones.includes(b), b); assert.ok(bones.includes('pawFR')); });
test('on a wall he stands out from it', () => { const w = wolf({ up: V(1, 0, 0), pos: V(3, 10, 0) }); for (let i = 0; i < 60; i++) moveWolf(w, 1 / 60); assert.ok(w.joints.head.x > 5); for (const n of LEGS) assert.ok(Math.abs(w.joints['toe' + n].x - 3) < 0.1); });
