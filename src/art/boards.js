// The walls as they're drawn. What she runs along is a flat wall, but its boards, logs and posts stand out from it by up to a third of a meter, so a hand that's to lie on the wall, or stay out of it, asks here.
import { V } from '../math.js';

const CELL = 1.5, SIDE = 512, square = (v) => Math.min(SIDE - 1, Math.max(0, Math.floor(v / CELL) + SIDE / 2)), key = (x, z) => square(x) * SIDE + square(z);
export class Boards {
  // Every triangle of the town, by the squares of ground it stands over: `list` from `from[square]` to `from[square + 1]`. Wide flat ones, like the ground, are left out.
  constructor(town) {
    const parts = town.children.filter((m) => m.isMesh && !m.isInstancedMesh && m.geometry.attributes.normal && m.geometry.attributes.color && !m.name).map((m) => ({ P: m.geometry.attributes.position.array, I: m.geometry.index && m.geometry.index.array })).map((q) => ({ ...q, N: q.I ? q.I.length : q.P.length / 3 }));
    const most = parts.reduce((n, q) => n + q.N / 3, 0), T = this.at = new Float32Array(most * 9), box = new Uint16Array(most * 4), from = this.from = new Uint32Array(SIDE * SIDE + 1); let n = 0; this.n = V();
    for (const { P, I, N } of parts) for (let t = 0; t < N; t += 3) {
      const a = (I ? I[t] : t) * 3, b = (I ? I[t + 1] : t + 1) * 3, c = (I ? I[t + 2] : t + 2) * 3, o = n * 9, x0 = square(Math.min(P[a], P[b], P[c])), x1 = square(Math.max(P[a], P[b], P[c])), z0 = square(Math.min(P[a + 2], P[b + 2], P[c + 2])), z1 = square(Math.max(P[a + 2], P[b + 2], P[c + 2])); if (x1 - x0 > 16 && z1 - z0 > 16) continue;
      for (let q = 0; q < 3; q++) { T[o + q] = P[a + q]; T[o + 3 + q] = P[b + q] - P[a + q]; T[o + 6 + q] = P[c + q] - P[a + q]; } box[n * 4] = x0; box[n * 4 + 1] = x1; box[n * 4 + 2] = z0; box[n * 4 + 3] = z1; n++;
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) from[x * SIDE + z + 1]++;
    }
    for (let i = 0; i < SIDE * SIDE; i++) from[i + 1] += from[i]; const list = this.list = new Uint32Array(from[SIDE * SIDE]), next = from.slice();
    for (let i = 0; i < n; i++) for (let x = box[i * 4]; x <= box[i * 4 + 1]; x++) for (let z = box[i * 4 + 2]; z <= box[i * 4 + 3]; z++) list[next[x * SIDE + z]++] = i * 9;
  }
  // How far from `o` the first of them is along `d` (length 1), or null with none within `most`. `this.n` is which way that one faces, toward where the ray came from.
  hit(o, d, most) {
    const T = this.at, seen = new Set(), { from, list } = this; let best = null, tri = 0; for (let s = 0; ; s = Math.min(most, s + CELL / 3)) { seen.add(key(o.x + d.x * s, o.z + d.z * s)); if (s >= most) break; }
    for (const k of seen) for (let e = from[k]; e < from[k + 1]; e++) {
      const i = list[e], ux = T[i + 3], uy = T[i + 4], uz = T[i + 5], vx = T[i + 6], vy = T[i + 7], vz = T[i + 8], px = d.y * vz - d.z * vy, py = d.z * vx - d.x * vz, pz = d.x * vy - d.y * vx, det = ux * px + uy * py + uz * pz; if (Math.abs(det) < 1e-9) continue;
      const sx = o.x - T[i], sy = o.y - T[i + 1], sz = o.z - T[i + 2], a = (sx * px + sy * py + sz * pz) / det; if (a < 0 || a > 1) continue; const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, b = (d.x * qx + d.y * qy + d.z * qz) / det; if (b < 0 || a + b > 1) continue;
      const t = (vx * qx + vy * qy + vz * qz) / det; if (t >= 0 && t <= most && (best === null || t < best)) { best = t; tri = i; }
    }
    if (best !== null) { const ux = T[tri + 3], uy = T[tri + 4], uz = T[tri + 5], vx = T[tri + 6], vy = T[tri + 7], vz = T[tri + 8]; this.n.set(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx).normalize(); if (this.n.dot(d) > 0) this.n.negate(); }
    return best;
  }
}
