// What hangs off her and swings: the two ends of her scarf and her braid. Each is a short chain of points pulled by its weight and
// by the air she moves through, kept off her back, chest and head. At rest the scarf's ends lie down her front, one shorter than the
// other. Once she moves they slide round her neck and stream behind her.
// The points live in the town's directions, measured from where she is, so her speed is simply a wind.
import { THREE, V, clamp01, lerp } from '../math.js';

const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
// How many links and how long each is, how thick it is for keeping off her body, how strongly the air takes it, and how much it keeps straight.
export const STRANDS = {
  scarfL: { on: 'chest', n: 4, link: 0.098, r: 0.014, air: 2.3, stiff: 0.02, rest: -0.36, back: -2.55 }, // where round her neck it leaves the scarf, from the middle of her front
  scarfR: { on: 'chest', n: 3, link: 0.084, r: 0.024, air: 2.6, stiff: 0.02, rest: 0.3, back: 2.55 },
  braid: { on: 'head', n: 4, link: 0.087, r: 0.034, air: 1.1, stiff: 0.1 },
};
export const STRAND_PARTS = Object.entries(STRANDS).flatMap(([name, s]) => Array.from({ length: s.n }, (_, i) => [name + i, name + i, name + (i + 1)]));
const COLLAR = { y: 0.452, x: 0.108, z: 0.104 }, GRAVITY = 9.8, FASTEST = 12, DAMP = 8;
// Her body from the hem of the coat to the collar, as ovals: height over the hips, half width, half depth.
const BODY = [[-0.16, 0.215, 0.18], [0.0, 0.2, 0.176], [0.1, 0.172, 0.158], [0.17, 0.14, 0.12], [0.33, 0.152, 0.124], [0.43, 0.13, 0.114], [0.5, 0.11, 0.1]], SKULL = { y: 0.19, z: 0.005, r: 0.158 };
const girth = (y) => { let i = 1; while (i < BODY.length - 1 && y > BODY[i][0]) i++; const a = BODY[i - 1], b = BODY[i], k = clamp01((y - a[0]) / (b[0] - a[0])); return [lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; };

// Where each strand hangs in the pose she was sculpted in: straight down.
export function hangs(j, braid) { const out = {}; for (const [name, s] of Object.entries(STRANDS)) { const top = s.on === 'head' ? braid.clone() : j.pelvis.clone().add(collar(s.rest)); for (let i = 0; i <= s.n; i++) out[name + i] = top.clone().add(V(0, -i * s.link, 0)); } return out; }
const collar = (a) => V(Math.sin(a) * COLLAR.x, COLLAR.y, -Math.cos(a) * COLLAR.z);
// Which bones carry a point `t` links down a strand.
export const along = (name, t) => { const n = STRANDS[name].n, i = Math.min(n - 1, Math.floor(t)), f = t - i; return f < 0.5 && i > 0 ? { [name + (i - 1)]: 0.5 - f, [name + i]: 0.5 + f } : f > 0.5 && i < n - 1 ? { [name + i]: 1.5 - f, [name + (i + 1)]: f - 0.5 } : { [name + i]: 1 }; };

export class Strands {
  constructor(body) { this.body = body; this.slide = 0; this.t = 0; this.all = Object.entries(STRANDS).map(([name, s], k) => ({ name, s, k, at: null, v: null, side: null })); }
  update(p, dt) {
    const { group, bones, bind } = this.body, turn = new THREE.Matrix4().makeRotationFromQuaternion(group.quaternion), from = (bone, joint) => turn.clone().multiply(bones[bone].matrix).multiply(new THREE.Matrix4().makeTranslation(bind[joint].clone().negate()));
    const chest = from('chest', 'waist').multiply(new THREE.Matrix4().makeTranslation(bind.pelvis)), head = from('head', 'neck').multiply(new THREE.Matrix4().makeTranslation(bind.neck)), out = chest.clone().invert(), off = head.clone().invert(); this.t += dt;
    const air = p.vel.clone().multiplyScalar(-1), speed = 14 * (1 - Math.exp(-air.length() / 14)); air.setLength(speed); const /* a gale pulls hardly harder than a strong wind */ ahead = air.clone().transformDirection(out).z; // 1 with the wind in her face
    const to = smooth((speed - 1.5) / 3.5) * smooth((ahead + 0.45) / 0.3); this.slide = lerp(to, this.slide, Math.exp(-(to > this.slide ? 13 : 3) * dt)) /* quick to blow back, slow to settle in front */; this.bird = this.keep && this.keep.at.clone().applyMatrix4(turn); const unturn = turn.clone().invert(), fresh = dt > 0.12;
    for (const o of this.all) {
      const { s, name } = o, a = s.on === 'chest' ? lerp(s.rest, s.back, this.slide) : 0, root = s.on === 'chest' ? collar(a).applyMatrix4(chest) : bind[name + 0].clone().sub(bind.neck).applyMatrix4(head);
      if (!o.at || fresh) { o.at = Array.from({ length: s.n + 1 }, (_, i) => root.clone().add(V(0, -i * s.link, 0))); o.v = o.at.map(() => V()); }
      const steps = dt > 0 ? Math.ceil(dt * 119.9) : 1, h = dt / steps, first = o.at[0].clone(), gust = V();
      for (let q = 1; q <= steps; q++) {
        const was = o.at.map((v) => v.clone()); o.at[0].lerpVectors(first, root, q / steps);
        for (let i = 1; i <= s.n && h; i++) { // its weight, and the air, which never blows quite evenly
          const w = this.t * (6 + speed * 0.7) - i * 1.25 + o.k * 2.1, k = 0.35 + speed * 0.28; gust.set(Math.sin(w) * k, Math.sin(w * 0.83 + 1) * k * 0.8, Math.cos(w * 0.9) * k);
          o.v[i].addScaledVector(gust, s.air * h * 1.6).lerp(air, 1 - Math.exp(-s.air * h)); o.v[i].y -= GRAVITY * h; if (this.bird) { const d = o.at[i].clone().sub(this.bird), l = d.length(), R = this.keep.r + s.r + 0.03; if (l < R && l > 1e-4) o.v[i].addScaledVector(d, (R - l) / l * 150 * h); } /* the raven on her shoulder nudges it off */ o.v[i].clampLength(0, FASTEST); o.at[i].addScaledVector(o.v[i], h);
        }
        for (let n = 0; n < 5; n++) {
          for (let i = 1; i <= s.n; i++) { if (i > 1) o.at[i].lerp(o.at[i - 1].clone().multiplyScalar(2).sub(o.at[i - 2]), s.stiff); this.clear(o.at[i], s.r, chest, out, head, off); }
          for (let i = 1; i <= s.n; i++) { const d = o.at[i].clone().sub(o.at[i - 1]), l = d.length() || 1; o.at[i].copy(o.at[i - 1]).addScaledVector(d, s.link / l); }
        }
        if (h) for (let i = 1; i <= s.n; i++) { const v = o.at[i].clone().sub(was[i]).divideScalar(h); o.v[i].copy(v.multiplyScalar(Math.exp(-DAMP * h))); }
      }
      // The flat side faces away from her, and turns over slowly rather than snapping round.
      const wide = V(Math.cos(a), 0, Math.sin(a)).transformDirection(s.on === 'chest' ? chest : head); if (!o.side) o.side = o.at.map(() => wide.clone());
      for (let i = 0; i < s.n; i++) {
        const y = o.at[i].clone().sub(o.at[i + 1]).normalize(), x = o.side[i].lerp(wide, i ? 1 - Math.exp(-9 * dt) : 1); x.addScaledVector(y, -x.dot(y)); if (x.lengthSq() < 1e-4) x.copy(V(0, 0, 1).cross(y)); x.normalize();
        bones[name + i].matrix.makeBasis(x, y, x.clone().cross(y)).setPosition(o.at[i]).premultiply(unturn);
      }
    }
  }
  // Pushes a point out of her body and head.
  clear(v, r, chest, out, head, off) {
    const a = v.clone().applyMatrix4(out); if (a.y > BODY[0][0] && a.y < 0.5) { const [x, z] = girth(a.y), k = Math.hypot(a.x / (x + r), a.z / (z + r)); if (k < 1) { if (k < 0.05) a.z = z + r; else { a.x /= k; a.z /= k; } v.copy(a.applyMatrix4(chest)); } }
    const b = v.clone().applyMatrix4(off); b.y -= SKULL.y; b.z -= SKULL.z; const l = b.length(), R = SKULL.r + r * 0.6; if (l < R && l > 1e-4) { b.multiplyScalar(R / l); b.y += SKULL.y; b.z += SKULL.z; v.copy(b.applyMatrix4(head)); }
  }
}
