// Low poly bodies: skins stretched over hand-placed rings of points, that bend with a set of bones.
import { THREE, V } from '../math.js';

// Collects flat triangles, each point tied to one or two bones.
export class Skin {
  constructor(bones) { this.names = bones; this.pos = []; this.col = []; this.si = []; this.sw = []; this.ways = new Map(); }
  point(p, w, c) { this.pos.push(p.x, p.y, p.z); this.col.push(c.r, c.g, c.b); const e = Object.entries(w); for (let i = 0; i < 4; i++) { this.si.push(e[i] ? this.names.indexOf(e[i][0]) : 0); this.sw.push(e[i] ? e[i][1] : 0); } }
  // Which way the skin faces at point i, where that isn't square to its face.
  smooth(i, n) { this.ways.set(i, n); }
  // Rounds off everything built since `from` (as pos.length was then), except where it bends by more than `most`.
  soften(from, most) {
    const P = this.pos, V3 = (i) => V(P[i], P[i + 1], P[i + 2]), at = new Map(), flat = []; for (let i = from; i < P.length; i += 9) { const a = V3(i), n = V3(i + 3).sub(a).cross(V3(i + 6).sub(a)); for (let k = 0; k < 3; k++) { const q = i + k * 3, key = [0, 1, 2].map((m) => Math.round(P[q + m] * 500)).join(); if (!at.has(key)) at.set(key, []); at.get(key).push(n); flat.push([q / 3, key, n]); } }
    for (const [i, key, n] of flat) { const u = n.clone().normalize(), sum = V(); for (const m of at.get(key)) if (m.clone().normalize().dot(u) > Math.cos(most)) sum.add(m); this.smooth(i, sum.normalize()); }
  }
  // `inside` is any point behind the face, so faces never need winding by hand.
  tri(a, b, c, wa, wb, wc, color, inside) {
    const n = b.clone().sub(a).cross(c.clone().sub(a)); if (n.lengthSq() < 1e-14) return;
    if (n.dot(a.clone().add(b).add(c).divideScalar(3).sub(inside)) < 0) { [b, c] = [c, b]; [wb, wc] = [wc, wb]; }
    this.point(a, wa, color); this.point(b, wb, color); this.point(c, wc, color);
  }
  // Rings: [{ pts, w }], all with the same number of points; w is one set of weights, or a list with one for each point. color(ring, side) picks each face's color.
  loft(rings, color, { capStart = true, capEnd = true } = {}) {
    const mid = (r) => r.pts.reduce((a, p) => a.add(p), V()).divideScalar(r.pts.length), n = rings[0].pts.length, of = (r, k) => (Array.isArray(r.w) ? r.w[k] : r.w);
    for (let i = 1; i < rings.length; i++) {
      const A = rings[i - 1], B = rings[i], inside = mid(A).add(mid(B)).multiplyScalar(0.5);
      for (let k = 0; k < n; k++) { const m = (k + 1) % n, c = color(i - 1, k), flip = k >= n / 2; // split quads the same way on both sides of the body
        if (flip) { this.tri(A.pts[k], A.pts[m], B.pts[k], of(A, k), of(A, m), of(B, k), c, inside); this.tri(A.pts[m], B.pts[m], B.pts[k], of(A, m), of(B, m), of(B, k), c, inside); } else { this.tri(A.pts[k], A.pts[m], B.pts[m], of(A, k), of(A, m), of(B, m), c, inside); this.tri(A.pts[k], B.pts[m], B.pts[k], of(A, k), of(B, m), of(B, k), c, inside); } }
    }
    const cap = (r, o, i) => { const c = mid(r); for (let k = 0; k < n; k++) this.tri(c, r.pts[k], r.pts[(k + 1) % n], r.mid || of(r, 0), of(r, k), of(r, (k + 1) % n), color(i, k), mid(o)); };
    if (capStart) cap(rings[0], rings[1], 0); if (capEnd) cap(rings[rings.length - 1], rings[rings.length - 2], rings.length - 2);
  }
  // A tapering spike or wedge from a base polygon to a point.
  spike(base, tip, w, color) { const c = base.reduce((a, p) => a.add(p), V()).divideScalar(base.length); base.forEach((p, i) => this.tri(p, base[(i + 1) % base.length], tip, w, w, w, color, c.clone().lerp(tip, 0.2))); base.forEach((p, i) => this.tri(p, base[(i + 1) % base.length], c, w, w, w, color, tip)); }
  // A thick lock of hair (or any tapering tuft): rooted at o, w wide, t thick, ending in a point.
  lock(o, len, w, t, aim, weight, color) {
    const d = aim.clone().normalize(), s = d.clone().cross(V(0, 1, 0.001)).normalize(), u = s.clone().cross(d).normalize(), q = (a, b, f) => o.clone().addScaledVector(s, a).addScaledVector(u, b).addScaledVector(d, f);
    const base = [q(-w, 0, 0), q(0, t, len * 0.1), q(w, 0, 0), q(0, -t, len * 0.1)], mid = [q(-w * 0.8, t * 0.2, len * 0.5), q(0, t * 1.15, len * 0.5), q(w * 0.8, t * 0.2, len * 0.5), q(0, -t * 0.5, len * 0.5)];
    this.loft([{ w: weight, pts: base }, { w: weight, pts: mid }], color, { capEnd: false }); this.spike(mid, q(0, t * 0.5, len), weight, color());
  }
  // A flat patch facing away from `inside`.
  patch(pts, w, color, inside) { for (let i = 2; i < pts.length; i++) this.tri(pts[0], pts[i - 1], pts[i], w, w, w, color, inside); }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.pos.length / 3, sum = new Map(), round = new Float32Array(n * 3), key = (i) => [0, 1, 2].map((k) => Math.round(this.pos[i * 3 + k] * 2000)).join();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); g.computeVertexNormals();
    const N = g.attributes.normal; // averaged at shared corners, so the outline has no gaps
    for (let i = 0; i < n; i++) { const k = key(i); sum.set(k, (sum.get(k) || V()).add(V().fromBufferAttribute(N, i))); }
    for (let i = 0; i < n; i++) { const v = sum.get(key(i)).clone().normalize(); round.set([v.x, v.y, v.z], i * 3); }
    g.setAttribute('round', new THREE.BufferAttribute(round, 3)); for (const [i, v] of this.ways) N.setXYZ(i, v.x, v.y, v.z); return g;
  }
}

// Mirrored ring from half a profile: [x, z] pairs from the middle of the front to the middle of the back.
export const mirror = (half, y, w, k = 1, at = V()) => ({ w, pts: [...half.map(([x, z]) => V(x * k, y, z * k)), ...half.slice(1, -1).reverse().map(([x, z]) => V(-x * k, y, z * k))].map((p) => p.add(at)) });
// Ring around a limb. pts are [outward, forward]; k is -1 on the left side of the body.
export function around(center, along, k, pts, w, size = 1) {
  const f = V(0, 0, -1).addScaledVector(along, along.z).normalize(), s = along.clone().cross(f).normalize(); if (s.x * k < 0) s.negate();
  return { w, pts: pts.map(([a, b]) => center.clone().addScaledVector(s, a * size).addScaledVector(f, b * size)) };
}

// A posable copy of a sculpted body. `frames` gives each bone's matrix from the joints.
export class Body {
  constructor(geometry, material, parts, bindJoints) {
    this.parts = parts; this.bind = bindJoints; this.group = new THREE.Group();
    this.bones = {}; const bones = parts.map(([name]) => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; this.group.add(b); this.bones[name] = b; return b; });
    // Arms carry the direction of their elbow's hinge, so sleeves bend at the elbow without wringing. Hands carry the way the thumb points.
    this.hinge = parts.map(([name]) => (/Arm/.test(name) && bindJoints['hinge' + name.slice(-1)]) || (/^hand/.test(name) && bindJoints['thumb' + name.slice(-1)]) || null);
    this.rest = parts.map(([, a, b]) => bindJoints[b].clone().sub(bindJoints[a]).normalize());
    const inverses = parts.map(([, a]) => new THREE.Matrix4().makeTranslation(bindJoints[a]).invert());
    this.mesh = new THREE.SkinnedMesh(geometry, material); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.mesh.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4()); this.group.add(this.mesh);
  }
  // turns: how far each of the torso and head bones is twisted about the vertical
  pose(joints, turns = {}, rolls = {}) { // rolls: how far a part is turned round its own length
    const q = new THREE.Quaternion(), y = new THREE.Quaternion(), up = V(0, 1, 0), one = V(1, 1, 1);
    this.parts.forEach(([name, a, b], i) => { if (!joints[b]) return; // posed by its owner
      const d = joints[b].clone().sub(joints[a]).normalize(), t = turns[name] || 0;
      y.setFromAxisAngle(up, t); d.applyQuaternion(y.clone().invert());
      if (this.hinge[i]) { const f = (along, h) => { const x = h.clone().addScaledVector(along, -h.dot(along)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, along, x.clone().cross(along))); }; q.copy(f(d, joints[(/^hand/.test(name) ? 'thumb' : 'hinge') + name.slice(-1)])).multiply(f(this.rest[i], this.hinge[i]).invert()); }
      else { q.setFromUnitVectors(this.rest[i], d); q.premultiply(y); }
      if (rolls[name]) q.multiply(y.setFromAxisAngle(this.rest[i], rolls[name]));
      this.bones[name].matrix.compose(joints[a], q, one);
    });
  }
  // Hang something on a bone, placed in bind-pose coordinates.
  attach(name, object, at) { const a = this.parts.find(([n]) => n === name)[1]; object.position.copy(at).sub(this.bind[a]); this.bones[name].add(object); return object; }
}
