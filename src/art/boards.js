// The walls as they're drawn. What she runs along is a flat wall, but its boards, logs and posts stand out from it by up to a third of a meter, so a hand that's to lie on the wall, or stay out of it, asks here.
import { V } from '../math.js';

const CELL = 1.5, key = (x, z) => (Math.floor(x / CELL) + 4096) * 8192 + Math.floor(z / CELL) + 4096;
export class Boards {
  // Every triangle of the town, by the squares of ground it stands over.
  constructor(town) {
    this.n = V(); const at = [], cells = this.cells = new Map(); this.at = at;
    for (const m of town.children) {
      if (!m.isMesh || m.isInstancedMesh || !m.geometry.attributes.normal || !m.geometry.attributes.color || m.name) continue; const P = m.geometry.attributes.position.array, I = m.geometry.index && m.geometry.index.array, N = I ? I.length : P.length / 3;
      for (let t = 0; t < N; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => (I ? I[t + k] : t + k) * 3), ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const i = at.length; at.push(P[a], P[a + 1], P[a + 2], ux, uy, uz, vx, vy, vz); const x0 = Math.min(P[a], P[b], P[c]), x1 = Math.max(P[a], P[b], P[c]), z0 = Math.min(P[a + 2], P[b + 2], P[c + 2]), z1 = Math.max(P[a + 2], P[b + 2], P[c + 2]); if (x1 - x0 > 200 || z1 - z0 > 200) continue;
        for (let x = Math.floor(x0 / CELL) * CELL; x <= x1; x += CELL) for (let z = Math.floor(z0 / CELL) * CELL; z <= z1; z += CELL) { const k = key(x, z), l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); }
      }
    }
    this.at = new Float32Array(at);
  }
  // How far from `o` the first of them is along `d` (length 1), or null with none within `most`. `this.n` is which way that one faces, toward where the ray came from.
  hit(o, d, most) {
    const T = this.at, seen = new Set(); let best = null, tri = 0; for (let s = 0; ; s = Math.min(most, s + CELL / 3)) { seen.add(key(o.x + d.x * s, o.z + d.z * s)); if (s >= most) break; }
    for (const k of seen) for (const i of this.cells.get(k) || []) {
      const ux = T[i + 3], uy = T[i + 4], uz = T[i + 5], vx = T[i + 6], vy = T[i + 7], vz = T[i + 8], px = d.y * vz - d.z * vy, py = d.z * vx - d.x * vz, pz = d.x * vy - d.y * vx, det = ux * px + uy * py + uz * pz; if (Math.abs(det) < 1e-9) continue;
      const sx = o.x - T[i], sy = o.y - T[i + 1], sz = o.z - T[i + 2], a = (sx * px + sy * py + sz * pz) / det; if (a < 0 || a > 1) continue; const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, b = (d.x * qx + d.y * qy + d.z * qz) / det; if (b < 0 || a + b > 1) continue;
      const t = (vx * qx + vy * qy + vz * qz) / det; if (t >= 0 && t <= most && (best === null || t < best)) { best = t; tri = i; }
    }
    if (best !== null && this.n) { const ux = T[tri + 3], uy = T[tri + 4], uz = T[tri + 5], vx = T[tri + 6], vy = T[tri + 7], vz = T[tri + 8]; this.n.set(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx).normalize(); if (this.n.dot(d) > 0) this.n.negate(); }
    return best;
  }
}
