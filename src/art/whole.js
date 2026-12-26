// A giant's body as one piece of ice. The muscles are round shapes that melt into each other, and one skin is drawn over all of them, so there's no seam where an arm meets a chest.
// The skin is then cut into broad soft planes, the way a statue is roughed out. It has the same joints as the old bodies, so every move and cut works as it is.
import { THREE, V, clamp01, dir, lerp } from '../math.js';

const C = (h) => new THREE.Color(h), smooth = (u) => { const t = clamp01(u); return t * t * (3 - 2 * t); };
// How far p is from a tapered rod, and from an egg.
function rod(p, { a, ab, l, r1, r2 }) { const x = p.x - a.x, y = p.y - a.y, z = p.z - a.z, t = Math.min(1, Math.max(0, (x * ab.x + y * ab.y + z * ab.z) / l)), u = x - ab.x * t, v = y - ab.y * t, w = z - ab.z * t; return Math.sqrt(u * u + v * v + w * w) - (r1 + (r2 - r1) * t); }
function egg(p, { c, r }) { const x = (p.x - c.x) / r.x, y = (p.y - c.y) / r.y, z = (p.z - c.z) / r.z, k = Math.sqrt(x * x + y * y + z * z); if (k < 1e-6) return -Math.min(r.x, r.y, r.z); const u = x / r.x, v = y / r.y, w = z / r.z; return k * (k - 1) / Math.sqrt(u * u + v * v + w * w); }

// The shapes of one side and the middle. s: how softly it melts into what came before it.
function shapes(j) {
  const list = [], P = (x, y, z) => V(x, y, z).add(j.pelvis), add = (o, w, s, sink = false) => list.push({ ...o, w, s, sink }), chest = { chest: 1 }, hips = { pelvis: 1 }, mid = (a) => ({ pelvis: 1 - a, chest: a });
  const E = (c, r, w, s = 0.4) => add({ f: egg, c, r: V(...r) }, w, s), R = (a, b, r1, r2, w, s = 0.3) => { const ab = b.clone().sub(a); add({ f: rod, a, ab, l: ab.lengthSq(), r1, r2 }, w, s); };
  E(P(0, -0.25, 0.02), [1.38, 0.85, 0.98], hips); E(P(0, 1.0, -0.02), [1.58, 1.5, 1.06], mid(0.45), 0.6); E(P(0, 2.55, 0.05), [1.85, 1.6, 1.22], chest, 0.5); E(P(0, 3.45, 0.12), [2.1, 0.95, 1.12], chest, 0.5);
  for (const s of ['L', 'R']) {
    const k = s === 'L' ? -1 : 1, U = { ['upperArm' + s]: 1 }, A = { ['foreArm' + s]: 1 }, T = { ['thigh' + s]: 1 }, S = { ['shin' + s]: 1 }, X = { ['foot' + s]: 1 }, J = (n) => j[n + s], at = (a, b, t, x = 0, z = 0) => a.clone().lerp(b, t).add(V(x * k, 0, z)), sh = J('shoulder'), el = J('elbow'), wr = J('wrist'), hip = J('hip'), kn = J('knee'), an = J('ankle');
    E(P(k * 0.95, 3.38, -0.72), [1.08, 0.66, 0.5], chest, 0.16); // chest muscle, with a groove down the middle
    E(P(k * 1.3, 2.2, 0.3), [0.72, 1.8, 0.74], mid(0.8), 0.5); E(P(k * 1.08, 3.35, 0.86), [0.8, 0.95, 0.42], chest, 0.16); R(P(k * 0.42, 0.7, 0.72), P(k * 0.5, 2.7, 0.92), 0.42, 0.42, mid(0.6), 0.2); // the sides of the back, and a shoulder blade
    E(P(k * 0.38, 1.85, -0.94), [0.42, 0.5, 0.26], mid(0.6), 0.2); E(P(k * 0.36, 0.95, -0.92), [0.4, 0.5, 0.24], mid(0.4), 0.2); // belly
    R(P(k * 0.4, 4.35, 0.2), P(k * 2.15, 3.8, 0.08), 0.88, 0.66, chest, 0.35); // up to the neck
    E(at(sh, el, 0.06, 0.05), [1.0, 1.02, 1.02], { chest: 0.35, ['upperArm' + s]: 0.65 }, 0.32); // shoulder
    R(at(sh, el, 0.1), el, 0.7, 0.52, U, 0.3); E(at(sh, el, 0.55, 0, -0.2), [0.68, 0.74, 0.66], U, 0.2); E(at(sh, el, 0.48, 0.1, 0.28), [0.62, 0.86, 0.56], U, 0.25);
    R(el, at(el, wr, 0.32), 0.52, 0.64, A, 0.2); R(at(el, wr, 0.32), at(el, wr, 1.04), 0.64, 0.38, A, 0.2);
    E(P(k * 0.62, -0.42, 0.5), [0.72, 0.74, 0.66], hips, 0.3); // seat
    R(at(hip, kn, 0.03), kn, 0.95, 0.56, T, 0.35); E(at(hip, kn, 0.42, 0.12, -0.28), [0.74, 1.35, 0.68], T, 0.3); E(at(hip, kn, 0.4, -0.05, 0.36), [0.62, 1.25, 0.55], T, 0.3);
    E(at(kn, an, -0.02, 0, -0.2), [0.44, 0.5, 0.42], { ['thigh' + s]: 0.45, ['shin' + s]: 0.55 }, 0.16); // knee
    R(kn, at(kn, an, 0.3, 0.04, 0.06), 0.55, 0.6, S, 0.25); R(at(kn, an, 0.3, 0.04, 0.06), an, 0.6, 0.38, S, 0.25); E(at(kn, an, 0.27, 0.06, 0.36), [0.52, 0.95, 0.48], S, 0.2);
    const F = (x, y, z) => an.clone().add(V(x * k, y, z)); R(F(0, -0.18, 0.42), F(0.08, -0.22, -0.95), 0.4, 0.42, X, 0.3); E(F(0.12, -0.36, -0.85), [0.72, 0.36, 0.72], X, 0.25); R(F(0, 0.05, 0.05), F(0.05, -0.12, -0.6), 0.42, 0.36, X, 0.25);
    for (let i = 0; i < 4; i++) { const x = -0.42 + i * 0.35, big = i ? 0.17 : 0.23; R(F(x, -0.34, -1.2), F(x * 1.1, -0.38, -1.68 + i * 0.09), big, big * 0.92, X, 0.07); }
  }
  return list;
}

const CELL = 0.17, PLANE = 0.95, CUT = 0.5, EDGE = 0.08; // the size of the net the skin is caught in, how wide a plane is, and how flat: 0 is round, 1 is a hard facet
export function wholeBody(skin, j, tones) {
  const list = shapes(j), floor = j.ankleR.y - 0.53, p = V(), box = [V(-6, floor - 0.3, -2.7), V(6, 13.6, 2.4)], [nx, ny, nz] = ['x', 'y', 'z'].map((k) => Math.ceil((box[1][k] - box[0][k]) / CELL) + 1), D = new Float32Array(nx * ny * nz), id = (x, y, z) => x + nx * (y + ny * z);
  for (const o of list) o.box = o.f === egg ? [o.c.clone().sub(o.r), o.c.clone().add(o.r)] : [o.a.clone().min(o.a.clone().add(o.ab)).subScalar(Math.max(o.r1, o.r2)), o.a.clone().max(o.a.clone().add(o.ab)).addScalar(Math.max(o.r1, o.r2))];
  const off = (o, q) => Math.max(o.box[0].x - q.x, q.x - o.box[1].x, o.box[0].y - q.y, q.y - o.box[1].y, o.box[0].z - q.z, q.z - o.box[1].z);
  const field = (q) => { let d = 9; for (const o of list) { if (off(o, q) > 1.1) continue; const e = o.f(q, o), h = Math.max(o.s - Math.abs(d - e), 0) / o.s; d = Math.min(d, e) - h * h * o.s * 0.25; } const g = floor - q.y, h = Math.max(0.08 - Math.abs(d - g), 0) / 0.08; return Math.max(d, g) + h * h * 0.02; }; // cut flat under the feet
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) D[id(x, y, z)] = field(p.set(box[0].x + x * CELL, box[0].y + y * CELL, box[0].z + z * CELL));
  // One point in every square of the net that the surface runs through, pulled onto it.
  const at = new Map(), pts = [], nrm = [], grad = (q) => { const e = 0.03, r = q.clone(), f = (k) => { r.copy(q); r[k] += e; const a = field(r); r[k] -= 2 * e; return a - field(r); }; return V(f('x'), f('y'), f('z')).normalize(); };
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let n = 0, sx = 0, sy = 0, sz = 0; const v = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => D[id(x + (c & 1), y + (c >> 1 & 1), z + (c >> 2))]); if (v.every((d) => d > 0) || v.every((d) => d <= 0)) continue;
    for (const [a, b] of EDGES) if (v[a] > 0 !== v[b] > 0) { const t = v[a] / (v[a] - v[b]); sx += lerp(a & 1, b & 1, t); sy += lerp(a >> 1 & 1, b >> 1 & 1, t); sz += lerp(a >> 2, b >> 2, t); n++; }
    const q = V(box[0].x + (x + sx / n) * CELL, box[0].y + (y + sy / n) * CELL, box[0].z + (z + sz / n) * CELL); for (let i = 0; i < 2; i++) q.addScaledVector(grad(q), -field(q)); at.set(id(x, y, z), pts.length); pts.push(q); nrm.push(grad(q));
  }
  const tris = [], quad = (a, b, c, d) => { const [A, B, G, H] = [a, b, c, d].map((i) => at.get(i)); if ([A, B, G, H].includes(undefined)) return; if (pts[A].distanceToSquared(pts[G]) < pts[B].distanceToSquared(pts[H])) tris.push([A, B, G], [A, G, H]); else tris.push([A, B, H], [B, G, H]); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const d = D[id(x, y, z)] > 0; if (d !== D[id(x + 1, y, z)] > 0) quad(id(x, y - 1, z - 1), id(x, y, z - 1), id(x, y, z), id(x, y - 1, z)); if (d !== D[id(x, y + 1, z)] > 0) quad(id(x - 1, y, z - 1), id(x, y, z - 1), id(x, y, z), id(x - 1, y, z)); if (d !== D[id(x, y, z + 1)] > 0) quad(id(x - 1, y - 1, z), id(x, y - 1, z), id(x, y, z), id(x - 1, y, z)); }
  // Which bones each point follows: the shapes nearest to it.
  const weights = pts.map((q) => { const w = {}; let near = 9; const d = list.map((o) => (off(o, q) > 1.1 ? 9 : o.f(q, o))); d.forEach((e) => { near = Math.min(near, e); }); list.forEach((o, i) => { const k = Math.exp(-(d[i] - near) / 0.13); if (k > 0.02) for (const b in o.w) w[b] = (w[b] || 0) + k * o.w[b]; }); const top = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, [, x]) => a + x, 0); return Object.fromEntries(top.map(([b, x]) => [b, x / sum])); });
  // Broad planes: each point leans toward the way the nearest of a scatter of points on the skin faces, and halfway between two it's shared, so every plane has a soft straight edge.
  const seeds = []; for (let i = 0; i < pts.length; i++) { const n = (i * 7919) % pts.length, size = pts[n].y < 1.2 ? 0.4 : PLANE; if (seeds.every((s) => gap(pts[n], nrm[n], s) > size * size)) seeds.push({ at: pts[n], n: nrm[n] }); }
  const flat = pts.map((q, i) => { let near = 99; const d = seeds.map((s) => { const e = Math.sqrt(gap(q, nrm[i], s)); near = Math.min(near, e); return e; }), sum = V(); let tone = 0, all = 0; seeds.forEach((s, k) => { const w = Math.exp(-(d[k] - near) / EDGE); if (w < 0.02) return; sum.addScaledVector(s.n, w); tone += w * (Math.abs(Math.sin(s.at.x * 12.7 + s.at.y * 7.3 + s.at.z * 5.1))); all += w; }); return { n: nrm[i].clone().lerp(sum.normalize(), CUT).normalize(), tone: tone / all }; });
  const q = V(), tone = pts.map((v, i) => { const open = (d) => clamp01(field(q.copy(v).addScaledVector(nrm[i], d)) / d), fold = clamp01(1.9 - open(0.35) - open(0.9)), high = smooth((v.y - 1) / 12), up = nrm[i].y * 0.5 + 0.5; return tones.deep.clone().lerp(tones.mid, smooth(high * 1.0 + up * 0.35 - 0.12)).lerp(tones.pale, 0.7 * smooth(high * 0.7 + up * 0.6 - 0.4)).multiplyScalar(0.94 + 0.12 * flat[i].tone).lerp(tones.fold, 0.85 * smooth(fold * 1.5)); });
  for (const t of tris) { const [a, b, c] = t; q.copy(pts[b]).sub(pts[a]).cross(pts[c].clone().sub(pts[a])); const back = q.dot(nrm[a]) + q.dot(nrm[b]) + q.dot(nrm[c]) < 0; for (const v of back ? [a, c, b] : t) { skin.smooth(skin.pos.length / 3, flat[v].n); skin.point(pts[v], weights[v], tone[v]); } }
  return { field, points: pts.length, faces: tris.length };
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
const gap = (p, n, s) => p.distanceToSquared(s.at) + Math.max(0, 1 - n.dot(s.n)) * 0.55;

const FUR = C(0xa9a3b4);
export const TONES = { fold: C(0x1f4f86), deep: C(0x2f6f9c), mid: C(0x5aa6c8), pale: C(0xb4e0ea) };

// A hide round the hips under a plain belt. It hangs from the pelvis, swings with the thighs, and falls in soft folds to a torn hem.
export function wrap(skin, j, field, { hide = C(0x574a58), band = C(0x33303f), iron = C(0x9fb9cc) } = {}) {
  const P = (x, y, z) => j.pelvis.clone().add(V(x, y, z)), N = 40, from = skin.pos.length, rows = [[0.42, 1.3, 0.96], [0.0, 1.5, 1.14], [-0.7, 1.68, 1.3], [-1.5, 1.8, 1.42], [-2.2, 1.88, 1.5], [-2.75, 1.92, 1.54]], turn = (m) => m / N * 6.2832;
  const fold = (a) => 0.5 * Math.sin(a * 7 + 0.6) + 0.35 * Math.sin(a * 11 + 2), hem = (a) => 0.24 * Math.sin(a * 5 + 1) + 0.16 * Math.sin(a * 13);
  const rings = rows.map(([y, x, z], i) => { const t = i / (rows.length - 1), w = []; return { pts: Array.from({ length: N }, (_, m) => { const a = turn(m), c = Math.cos(a), s = Math.sin(a), k = 1 + 0.08 * t * fold(a), hang = Math.min(0.94, t * 1.5), right = smooth(0.5 + c * 1.2); w.push({ pelvis: 1 - hang, thighL: hang * (1 - right), thighR: hang * right }); const q = P(c * x * k, y + (i === rows.length - 1 ? hem(a) : 0), s * z * k + 0.04), out = V(c, 0, s); for (let n = 0; n < 12 && field(q) < 0.14; n++) q.addScaledVector(out, 0.06); return q; }), w }; });
  skin.loft(rings, (i, m) => hide.clone().multiplyScalar((1.12 - 0.07 * i) * (1 + 0.22 * fold(turn(m)) * Math.min(1, i / 2))).lerp(FUR, i > 3 ? 0.35 : 0), { capStart: false, capEnd: false }); skin.soften(from, 1.2);
  const belt = skin.pos.length, B = (y, k) => ({ w: { pelvis: 1 }, pts: Array.from({ length: 28 }, (_, m) => { const a = m / 28 * 6.2832; const q = P(Math.cos(a) * 1.5 * k, y, Math.sin(a) * 1.06 * k + 0.03), out = V(Math.cos(a), 0, Math.sin(a)); for (let n = 0; n < 20 && field(q) < (k - 0.97) * 1.4; n++) q.addScaledVector(out, 0.04); return q; }) });
  skin.loft([B(0.2, 1.0), B(0.24, 1.1), B(0.6, 1.09), B(0.64, 0.98)], () => band, { capStart: false, capEnd: false }); skin.soften(belt, 0.5);
  const K = (z, r) => ({ w: { pelvis: 1 }, pts: Array.from({ length: 6 }, (_, i) => P(Math.cos(i * 1.0472) * r, 0.42 + Math.sin(i * 1.0472) * r, z)) }); skin.loft([K(-1.1, 0.36), K(-1.36, 0.34), K(-1.42, 0.2)], (i) => iron.clone().multiplyScalar(i === 2 ? 0.75 : 1)); // the buckle
}
