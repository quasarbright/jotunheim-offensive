import * as THREE from '../vendor/three.module.min.js';
export { THREE };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const UP = Object.freeze(V(0, 1, 0));
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const clamp01 = (x) => clamp(x, 0, 1);
export const lerp = (a, b, t) => a + (b - a) * clamp01(t);
export const ratio = (v, lo, hi) => clamp01((v - lo) / (hi - lo));
export const flat = (v) => V(v.x, 0, v.z);
export const dir = (v) => (v.lengthSq() > 1e-12 ? v.clone().normalize() : V());
export const angle = (a, b) => (a.lengthSq() < 1e-12 || b.lengthSq() < 1e-12 ? 0 : THREE.MathUtils.radToDeg(a.angleTo(b)));
// Forward is -Z here. right(d) is to the right of a horizontal direction d.
export const rightOf = (d) => V(-d.z, 0, d.x);
export const project = (v, on) => { const l = on.lengthSq(); return l < 1e-12 ? V() : on.clone().multiplyScalar(v.dot(on) / l); };
// A per-frame multiplier or lerp from the reference, applied once per physics tick.
export const perFrame = (k, dt, fps = 60) => Math.pow(k, dt * fps);
export const lerpPerFrame = (t, dt, fps = 60) => 1 - Math.pow(1 - t, dt * fps);

const _m = new THREE.Matrix4(), _o = V();
export function lookRotation(d, up = UP) {
  const q = new THREE.Quaternion();
  if (d.lengthSq() < 1e-12) return q;
  let u = up;
  if (Math.abs(dir(d).dot(up)) > 0.9999) u = V(0, 0, 1);
  return q.setFromRotationMatrix(_m.lookAt(_o, d, u));
}
export function rotateTowards(from, to, maxRad) {
  const a = from.angleTo(to), l = from.length();
  if (!(a > 1e-6)) return from.clone();
  const t = Math.min(1, maxRad / a);
  const q = new THREE.Quaternion().setFromUnitVectors(dir(from), dir(to));
  return from.clone().applyQuaternion(new THREE.Quaternion().slerp(q, t)).setLength(l);
}
// Cubic Hermite curve through [time, value, inSlope, outSlope] keys.
export const curve = (keys) => (t) => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1, m1] = keys[i], [t0, v0, , m0] = keys[i - 1];
    if (t <= t1) {
      const d = t1 - t0, s = (t - t0) / d, s2 = s * s, s3 = s2 * s;
      return (2 * s3 - 3 * s2 + 1) * v0 + (s3 - 2 * s2 + s) * d * m0 + (-2 * s3 + 3 * s2) * v1 + (s3 - s2) * d * m1;
    }
  }
  return keys[keys.length - 1][1];
};
export function rng(seed) {
  let s = seed >>> 0;
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Object.assign(next, { at: () => s, to: (n) => { s = n >>> 0; } }); // where it is, and going back there, for a clip
}
