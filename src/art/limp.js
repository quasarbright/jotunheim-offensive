// Stunned, she has no say in it: her body goes limp and falls about like a rag doll. Mike: "Your body should just ragdoll when stunned".
// Where she flies is the rules' business (player.js). This only decides how her body hangs on that: it turns over with whatever hit it, arms, legs, head and axes swing after it on their joints, and the ground and the walls stop them.
import { THREE, V, clamp, clamp01, dir } from '../math.js';
import { SOLID } from '../world.js';
import { GRAVITY } from '../config.js';

// `arm`, `leg`, `axe`: how far a wrist can get from its shoulder, an ankle from its hip, an axe head from the hand (m). `air`: how much the air holds a loose limb back (1/s). `fold`: how close they can fold up. `most`: her fastest turn (radians a second). `spin`: how much of a blow turns her. `lie`, `calm`: how hard the ground lays her flat, and how fast that settles.
export const LIMP = { arm: 0.5, leg: 0.8, axe: 0.55, fold: 0.24, air: 1.5, most: 11, spin: 0.62, lie: 95, calm: 7.5, low: 0.66, up: 0.42 };
const ENDS = [['handL', 'shoulderL', 'arm'], ['handR', 'shoulderR', 'arm'], ['footL', 'hipL', 'leg'], ['footR', 'hipR', 'leg']], UP = V(0, 1, 0);

export class Limp {
  // `rot`, `pos`: how she stands as it hits her. `joints`: where everything on her is, in her own space.
  constructor(p, rot, pos, joints) {
    this.q = rot.clone(); this.was = p.vel.clone(); this.low = 0; this.flat = 0; const flat = p.vel.clone().setY(0), way = flat.lengthSq() > 1 ? flat.normalize() : V(0, 0, 1).applyQuaternion(rot), out = (n) => joints[n].clone().applyQuaternion(rot).add(pos);
    this.w = UP.clone().cross(way).multiplyScalar(clamp(2 + p.vel.length() * 0.35, 3, 8)).add(V(0, 1.5 * Math.sin(p.time * 91), 0)).addScaledVector(way, 1.6 * Math.sin(p.time * 57)); // thrown off her feet, over and a bit round, never twice the same
    this.ends = ENDS.map(([to, from, kind]) => ({ to, from, long: LIMP[kind], side: kind === 'leg' ? (to === 'footL' ? -1 : 1) : 0, at: out(kind === 'arm' ? 'wrist' + to.slice(-1) : 'ankle' + to.slice(-1)), v: p.vel.clone() })); this.axes = ['L', 'R'].map((s, i) => ({ hand: this.ends[i], long: LIMP.axe, at: out('wrist' + s).add(V(0, -0.3, 0)), v: p.vel.clone() })); this.nod = V(); this.nodding = V();
  }
  // One frame. `down`: she's on the ground.
  update(p, pos, joints, down, dt) {
    const steps = Math.max(1, Math.ceil(dt * 120 - 1e-6)), h = dt / steps, world = p.world, hit = p.vel.clone().sub(this.was); hit.y += GRAVITY * dt; this.was.copy(p.vel);
    const hard = hit.length(); if (hard > 5) { const n = hit.clone().divideScalar(hard); this.w.addScaledVector(V(0.1 * Math.sin(p.time * 43), 0.42, 0.1 * Math.cos(p.time * 43)).cross(n), Math.min(hard, 22) * LIMP.spin); this.w.clampLength(0, LIMP.most); } // a wall or the ground: it catches one end of her, and the rest goes on round
    this.flat = down ? Math.min(1, this.flat + dt / 0.14) : Math.max(0, this.flat - dt / 0.2); this.low = LIMP.low * this.flat;
    for (let i = 0; i < steps; i++) {
      if (down) { // laid flat whichever way she came down, on her back or her front, and she rocks a little before she's still
        const s = UP.clone().applyQuaternion(this.q), f = V(0, 0, -1).applyQuaternion(this.q), to = s.clone().setY(0); if (to.lengthSq() < 0.04) to.copy(this.w).cross(UP).setY(0); if (to.lengthSq() < 1e-4) to.set(0, 0, 1); to.normalize(); this.w.addScaledVector(s.clone().cross(to), LIMP.lie * h); const face = UP.clone().multiplyScalar(f.y >= -0.2 ? 1 : -1); this.w.addScaledVector(s, clamp(f.cross(face).dot(s), -1, 1) * LIMP.lie * 0.5 * h); this.w.multiplyScalar(Math.exp(-LIMP.calm * h));
      } else this.w.multiplyScalar(Math.exp(-0.25 * h));
      const l = this.w.length(); if (l > 1e-5) this.q.premultiply(new THREE.Quaternion().setFromAxisAngle(this.w.clone().divideScalar(l), l * h)).normalize();
      const body = pos.clone().addScaledVector(p.vel, h * (i + 1 - steps)), base = (n) => joints[n].clone().applyQuaternion(this.q).add(body).setY(body.y - this.low + joints[n].clone().applyQuaternion(this.q).y);
      for (const e of this.ends) this.swing(e, base(e.from), h, world, p.vel, down); for (const a of this.axes) this.swing(a, a.hand.at, h, world, p.vel, down);
    }
    const push = hit.applyQuaternion(this.q.clone().invert()), limp = V(-0.35 * this.w.dot(V(1, 0, 0).applyQuaternion(this.q)) * 0.25 + 0.03 * push.z, 0, 0.03 * push.x); this.nodding.addScaledVector(limp.sub(this.nod), 60 * dt).multiplyScalar(Math.exp(-6 * dt)); this.nod.addScaledVector(this.nodding, dt).clampLength(0, 0.6); // the head lolls behind the rest of her
  }
  // One limb end on its joint: gravity, air, then as far as the limb goes, and not into anything solid.
  swing(e, base, h, world, vel, down) {
    e.v.y -= GRAVITY * h; e.v.addScaledVector(e.v, -Math.min(0.5, LIMP.air * h * (down ? 3 : 1))); e.at.addScaledVector(e.v, h); const d = e.at.clone().sub(base); let l = d.length(); if (l < 1e-4) { d.set(0, -1, 0); l = 1; } d.divideScalar(l);
    if (e.side) { const o = d.clone().applyQuaternion(this.q.clone().invert()), x = clamp(o.x * e.side, -0.12, 0.55) * e.side, y = Math.min(o.y, -0.3), z = Math.min(o.z, 0.42); if (x !== o.x || y !== o.y || z !== o.z) { d.set(x, y, z).normalize().applyQuaternion(this.q); const to = base.clone().addScaledVector(d, l), slow = to.clone().sub(e.at); e.at.copy(to); const n = slow.length(); if (n > 1e-5) { slow.divideScalar(n); const rel = e.v.clone().sub(vel).dot(slow); if (rel < 0) e.v.addScaledVector(slow, -rel); } } } // a hip only goes so far: knees never up past her belt, and hardly back
    const stop = clamp(l, LIMP.fold, e.long); if (stop !== l) { e.at.copy(base).addScaledVector(d, stop); const rel = e.v.clone().sub(vel).dot(d); if (l > stop ? rel > 0 : rel < 0) e.v.addScaledVector(d, -rel * 1.05); }
    if (world) { const r = world.raycast(base, d, Math.min(l, stop) + 0.08, SOLID); if (r) { e.at.copy(base).addScaledVector(d, Math.max(0, r.dist)).addScaledVector(r.normal, 0.08); const into = e.v.dot(r.normal); if (into < 0) e.v.addScaledVector(r.normal, -into * 1.15); e.v.multiplyScalar(1 - Math.min(1, 9 * h)); } }
    const over = e.v.clone().sub(vel); if (over.length() > 14) e.v.copy(vel).add(over.setLength(14));
  }
  // Her pose, in her own space as it's drawn now: `q` is the pose the drawing solves its joints from.
  pose(q, pos, rot, k = 1) {
    const back = rot.clone().invert(), own = (at) => at.clone().sub(pos).applyQuaternion(back), [hl, hr, fl, fr] = this.ends.map((e) => own(e.at)), to = (n, v) => q[n].lerp(v, k);
    for (const [n, v] of [['handL', hl], ['handR', hr]]) to(n, V(v.x / 0.88, v.y + 0.08, v.z / 0.9)); to('footL', fl.add(V(0, -0.08, 0))); to('footR', fr.add(V(0, -0.08, 0)));
    this.axes.forEach((a, i) => to('blade' + 'LR'[i], dir(own(a.at).sub(own(a.hand.at))))); q.pitch += (this.nod.x * 0.5 - q.pitch) * k; q.head += (this.nod.x - q.head) * k; q.look += (this.nod.z - q.look) * k; q.toe += (0.7 - q.toe) * k;
  }
}
// How far she is into getting up, 0 to 1.
export const rising = (st) => { const k = clamp01((st.t - (st.time - LIMP.up)) / (LIMP.up - 0.02)); return st.last && !st.down ? 0 : k * k * (3 - 2 * k); };
