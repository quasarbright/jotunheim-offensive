// What a human body can do, joint by joint, checked on the joints and bones as they're drawn. Mike: "you have shit where hands don't work that way. We still have lots of problems with joints bending the wrong way and twisting the wrong way."
// Everyone faces -z with x to their right. Angles in degrees. `over(...)` lists every joint that's past what a person's goes to, and by how much.
import { THREE, V, dir } from '../src/math.js';

const deg = 180 / Math.PI, sub = (a, b) => a.clone().sub(b), flat = (v, n) => { const f = v.clone().addScaledVector(n, -v.dot(n)); return f.lengthSq() < 1e-8 ? null : f.normalize(); };
const about = (axis, from, to) => { const a = flat(from, axis), b = flat(to, axis); return a && b ? Math.atan2(a.clone().cross(b).dot(axis), a.dot(b)) * deg : 0; };
const swung = (from, to, v) => v.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(from, to));
const frame = (x, up) => { const y = dir(up), X = flat(x, y) || V(1, 0, 0), m = new THREE.Matrix4().makeBasis(X, y, X.clone().cross(y)); return new THREE.Quaternion().setFromRotationMatrix(m); };
export const LIMITS = {
  elbow: [0, 155], arm: [-115, 115], armBack: [0, 75], armAcross: [0, 62], wrist: [0, 90], palm: [0, 105],
  knee: [0, 160], thigh: [-58, 58], thighBack: [0, 46], thighAcross: [0, 40], ankle: [14, 128], foot: [0, 55],
  neckTurn: [-88, 88], neckNod: [-78, 62], neckTilt: [-52, 52], waistTurn: [-50, 50], waistNod: [-40, 95], waistTilt: [-50, 50],
};
// `palms`: which way each palm faces. `turns`: how pelvis, chest and head are turned from standing straight.
export function measure(j, palms = {}, turns = null) {
  const out = {}, put = (n, v) => { out[n] = v; }, chest = turns?.chest, body = frame(sub(j.shoulderR, j.shoulderL), sub(j.chest, j.pelvis)), hips = turns?.pelvis, seat = frame(sub(j.hipR, j.hipL), sub(j.waist, j.pelvis)), C = body.clone().invert(), H = seat.clone().invert();
  for (const [s, k] of [['L', -1], ['R', 1]]) {
    { const raw = dir(sub(j['elbow' + s], j['shoulder' + s])), u = raw.clone().applyQuaternion(C), f = dir(sub(j['wrist' + s], j['elbow' + s])), F = f.clone().applyQuaternion(C), bend = u.angleTo(F) * deg; put('elbow' + s, bend);
      put('armBack' + s, u.z > 0 && u.y < 0.5 ? Math.asin(Math.min(1, u.z)) * deg : 0); put('armAcross' + s, Math.asin(Math.max(0, Math.min(1, -u.x * k))) * deg);
      if (bend > 15 && u.y < 0.9) { const a = k * about(u, swung(V(0, -1, 0), u, V(1, 0, 0)), u.clone().cross(F)), free = 52 * Math.min(1, Math.max(0, (u.y - 0.4) / 0.45)); put('arm' + s, Math.sign(a) * Math.max(0, Math.abs(a) - free)); } // over the head the forearm can go nearly any way
      const h = dir(sub(j['fingers' + s], j['wrist' + s])); put('wrist' + s, f.angleTo(h) * deg);
      if (palms[s] && bend > 25 && Math.abs(palms[s].dot(f)) < 0.9) put('palm' + s, Math.abs(about(f, raw.clone().cross(f).multiplyScalar(-k), palms[s])));
    }
    { const raw = dir(sub(j['knee' + s], j['hip' + s])), t = raw.clone().applyQuaternion(H), c = dir(sub(j['ankle' + s], j['knee' + s])), c2 = c.clone().applyQuaternion(H), bend = t.angleTo(c2) * deg; put('knee' + s, bend);
      put('thighBack' + s, t.z > 0 ? Math.asin(Math.min(1, t.z)) * deg : 0); put('thighAcross' + s, Math.asin(Math.max(0, Math.min(1, -t.x * k))) * deg);
      if (bend > 15 && t.y < 0.7) { const a = k * about(t, swung(V(0, -1, 0), t, V(-1, 0, 0)), t.clone().cross(c2)); put('thigh' + s, a > 0 ? a - 42 * Math.max(0, t.x * k) : a); } // a knee out to the side lets the shin hang straight down from it
      if (j['toe' + s] && j['heel' + s]) { const toe = dir(sub(j['toe' + s], j['heel' + s])); put('ankle' + s, c.angleTo(toe) * deg); if (bend > 25) { const ahead = c.clone().cross(raw.clone().cross(c)).negate(), on = flat(toe, c); if (on && Math.sin(c.angleTo(toe)) > 0.8) put('foot' + s, on.angleTo(flat(ahead, c).negate()) * deg); } }
    }
  }
  if (turns) for (const [n, a, b] of [['neck', chest, turns.head], ['waist', hips, chest]]) { const r = a.clone().invert().multiply(b), e = new THREE.Euler().setFromQuaternion(r, 'YXZ'); put(n + 'Turn', e.y * deg); put(n + 'Nod', -e.x * deg); put(n + 'Tilt', Math.asin(Math.max(-1, Math.min(1, V(1, 0, 0).applyQuaternion(r).y))) * deg); /* one ear or shoulder down */ }
  return out;
}
export const over = (m) => Object.entries(m).flatMap(([n, v]) => { const [lo, hi] = LIMITS[n.replace(/[LR]$/, '')], by = Math.max(lo - v, v - hi); return by > 0 ? [[n, v, by]] : []; });
