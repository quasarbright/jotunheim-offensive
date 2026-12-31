// Shared by the pose tests: ways she can be posed, and what a person's arms and legs can do.
import assert from 'node:assert/strict';
import { THREE, V } from '../src/math.js';
import { pace } from '../src/wallrun.js';
import { armFaults, shoulderTurn, LEG } from '../src/art/player.js';

// Every way the player can be posed. Each starts from standing, so the moves in between are checked too.
export const base = () => ({ prevPos: V(), pos: V(), prevRot: new THREE.Quaternion(), rot: new THREE.Quaternion(), time: 0, runSpeed: 0, grounded: true, speed: 0, vel: V(), wall: 0, hooks: [], winds: [1, 1], cutHands: [true, true] });
export const air = { grounded: false, vel: V(0, -4, -24), speed: 24 };
export const POSES = {
  standing: {}, running: { runSpeed: 10 }, sliding: { sliding: true }, crouching: { jump: { fired: false } }, 'soft landing': { landing: { kind: 'soft' } }, 'hard landing': { landing: { kind: 'hard' } },
  falling: air, swinging: { ...air, hooked: true }, reeling: { ...air, hooked: true, gas: true }, bursting: { ...air, burst: true }, dodging: { ...air, evade: { t: 0.3 } }, 'wall running': { grounded: false, wall: 1 }, perched: { perched: true }, grabbed: { grabbed: true },
  'wound up': { ...air, primed: true }, 'wound up standing': { heldSlash: true }, 'wound up running': { heldSlash: true, runSpeed: 10 },
  'running along a wall on the right': { ...air, wall: 1, wallRun: { kind: 'side', side: 1, t: 0.5, steps: 0.5, n: V(-1, 0, 0) }, wallNormal: V(-1, 0, 0) }, 'running along a wall on the left': { ...air, wall: 1, wallRun: { kind: 'side', side: -1, t: 0.5, steps: 0.5, n: V(1, 0, 0) }, wallNormal: V(1, 0, 0) }, 'running up a wall': { ...air, speed: 12, wall: 1, wallRun: { kind: 'up', side: 1, t: 0.5, steps: 0.5, n: V(0, 0, 1) }, wallNormal: V(0, 0, 1) },
  'wound up in a slide': { sliding: true, speed: 24, runSpeed: 24, primed: true, slice: { side: 1, tilt: 0, pitch: 0, yaw: 0, cross: 1 } }, 'wound up to the side in a slide': { sliding: true, speed: 24, runSpeed: 24, primed: true, slice: { side: 1, tilt: 0, pitch: 0, yaw: 0, cross: 0 } },
  'wound up along a wall': { ...air, wall: 1, primed: true, slice: { side: 1, tilt: 0, pitch: 0, yaw: 0, cross: 0 }, wallRun: { kind: 'side', side: 1, t: 0.5, steps: 0.5, n: V(-1, 0, 0) }, wallNormal: V(-1, 0, 0) }, 'wound up going up a wall': { ...air, speed: 12, wall: 1, primed: true, slice: { side: 1, tilt: 0, pitch: 0, yaw: 0, cross: 0 }, wallRun: { kind: 'up', side: 1, t: 0.5, steps: 0.5, n: V(0, 0, 1) }, wallNormal: V(0, 0, 1) },
  'slammed into a wall': { ...air, vel: V(), speed: 0, wall: 2, wallNormal: V(0, 0, 1), slammed: { n: V(0, 0, 1), t: 0.2, time: 0.45, k: 1 } },
  'sliding down a wall': { ...air, vel: V(0, -4, 0), speed: 4, wall: 2, wallNormal: V(0, 0, 1), wallSlide: { n: V(0, 0, 1), t: 0.6, speed: 4, along: 0 } },
  'sliding along a wall to the right': { ...air, vel: V(10, -2, 0), speed: 10, wall: 2, wallNormal: V(0, 0, 1), wallSlide: { n: V(0, 0, 1), t: 0.6, speed: 2, along: 10 } },
  'sliding along a wall to the left': { ...air, vel: V(-10, -2, 0), speed: 10, wall: 2, wallNormal: V(0, 0, 1), wallSlide: { n: V(0, 0, 1), t: 0.6, speed: 2, along: -10 } },
  'sliding on the knees': { sliding: true, speed: 18, runSpeed: 18 }, 'rising from the slide': { slideRise: 0.2, runSpeed: 11 },
};
export const tick = (p) => { p.time += 1 / 60; if (p.wallRun) p.wallRun.steps += pace(p.wallRun, p.speed) / 60; };
export const inner = (art, v) => { const o = art.pose, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-o.pitch, o.twist, o.roll, 'YXZ')); return v.clone().sub(art.joints.pelvis).applyQuaternion(q.invert()); };
export const check = (art, name, deep = 0.02) => { for (const s of ['L', 'R']) { const [a, b, c] = ['shoulder', 'elbow', 'wrist'].map((n) => inner(art, art.joints[n + s])), f = armFaults(a, b, c, art.joints.skull); assert.ok(f.head < deep && f.chest < 0.03 && f.limit < 0.1, `${name}, ${s} arm: ${JSON.stringify(f)} ${[a, b, c].map((v) => v.toArray().map((n) => n.toFixed(2)))}`); } };
// What people can do, checked from the outside, whatever the solver thinks. Mike: "her arms should bend forwards in front of her and then up ... human arms don't go around the back like that."
export const human = (art, name) => { const j = art.joints, skull = j.neck.clone().lerp(j.headTop, 0.53), S = inner(art, skull); for (const [s, k] of [['L', -1], ['R', 1]]) {
  const [a, b, c] = ['shoulder', 'elbow', 'wrist'].map((n) => inner(art, j[n + s])), up = b.clone().sub(a).normalize(), fore = c.clone().sub(b).normalize(), fist = c.clone().addScaledVector(fore, 0.05), say = `${name}, ${s} arm: ` + [a, b, c].map((v) => v.toArray().map((n) => n.toFixed(2)).join(' ')).join(' | ');
  assert.ok(fist.distanceTo(S) > 0.22, `${say}: the hand is ${fist.distanceTo(S).toFixed(2)} from the middle of the head`);
  if (b.y > a.y + 0.03) assert.ok(b.z < a.z + 0.17 - 0.5 * (b.y - a.y), `${say}: a raised elbow is behind the shoulder`);
  if (c.y > a.y + 0.22 && Math.abs(c.x) < 0.34 && c.z > -0.1) assert.ok(b.z < a.z + 0.02 && up.x * k < 0.86, `${say}: the hand is over the head with the elbow straight out to the side`);
  const { turn, bend } = shoulderTurn(k, up, fore); if (bend > 0.35) assert.ok(turn < 1.75 && turn > -1.95, `${say}: the upper arm is turned ${(turn * 57.3).toFixed(0)} degrees`);
  const haft = V(0, 0, -1).applyQuaternion(art.blades[k < 0 ? 0 : 1].quaternion), wrist = art.ropes[k < 0 ? 0 : 1].out ? 0 : j['wrist' + s].clone().sub(j['elbow' + s]).angleTo(haft); assert.ok(wrist < 1.76, `${say}: the wrist is bent ${(wrist * 57.3).toFixed(0)} degrees`);
  const un = (v) => v.applyAxisAngle(V(0, 1, 0), -art.pose.twist * art.pose.hips), t = un(j['knee' + s].clone().sub(j['hip' + s])).normalize(), shin = un(j['ankle' + s].clone().sub(j['knee' + s])).normalize();
  assert.ok(t.clone().cross(shin).x < 0.02, `${name}, ${s} knee bends the wrong way`); assert.ok(t.angleTo(shin) < LEG.fold + 0.02, `${name}, ${s} knee folded ${(t.angleTo(shin) * 57.3).toFixed(0)} degrees`); if (t.y < 0) assert.ok(Math.atan2(t.z, -t.y) < LEG.back + 0.02, `${name}, ${s} thigh too far back`); } };
