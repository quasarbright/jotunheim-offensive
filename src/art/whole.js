// A giant's body as one piece of ice. The muscles are round shapes that melt into each other, and one skin is drawn over all of them, so there's no seam where an arm meets a chest.
// Each muscle is cut to a few broad planes with worn edges, the way a statue is roughed out. It has the same joints as the old bodies, so every move and cut works as it is.
import { THREE, V, clamp01, lerp } from '../math.js';

const C = (h) => new THREE.Color(h), smooth = (u) => { const t = clamp01(u); return t * t * (3 - 2 * t); };
// How far p is from a tapered rod, and from an egg, both cut to flat sides. A plate is a block with its edges taken off.
const ROUND = [[0.62, 0], [-0.62, 72 / 2]].flatMap(([y, from]) => [0, 72, 144, 216, 288].map((a) => { const q = (a + from) * Math.PI / 180, c = Math.sqrt(1 - y * y); return V(Math.sin(q) * c, y, -Math.cos(q) * c); })).concat([V(0, 1, 0), V(0, -1, 0)]);
function rod(p, o) { const { a, ab, l, r1, r2, front: f, side: s } = o, x = p.x - a.x, y = p.y - a.y, z = p.z - a.z, raw = (x * ab.x + y * ab.y + z * ab.z) / l, t = clamp01(raw), u = x * f.x + y * f.y + z * f.z, v = x * s.x + y * s.y + z * s.z, flat = Math.abs(u) * 0.5 + Math.abs(v) * 0.8660254, wide = Math.max(Math.abs(u), flat), end = (raw - t) * Math.sqrt(l), r = r1 + (r2 - r1) * t; return end ? Math.hypot(Math.max(wide, 0), end) - r : wide - r; }
function egg(p, o) { const { c } = o, k = o.cut ||= Float64Array.from(o.n.flatMap((d) => [d.x * d.k, d.y * d.k, d.z * d.k, d.far ?? 0.95 * d.k])), x = p.x - c.x, y = p.y - c.y, z = p.z - c.z; let m = -Infinity; for (let i = 0; i < k.length; i += 4) { const e = x * k[i] + y * k[i + 1] + z * k[i + 2] - k[i + 3]; if (e > m) m = e; } return m; }

// The shapes of one side and the middle. s: how softly it melts into what came before it.
// What a body is put together from, all of it gathered in `list`. A shape with `hole` is taken out of the rest.
export function shaper(j) {
  // A block: its middle, half its width, height and depth, which way its front turns out and up, and its roll (degrees), and how much is taken off its edges.
  const plate = (c, [w, h, d], out, up, w8, s, off = 0.16, roll = 0) => { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(up * Math.PI / 180, out * Math.PI / 180, roll * Math.PI / 180, 'YXZ')), n = [], put = (x, y, z, far) => { const v = V(x, y, z).normalize().applyQuaternion(q); v.k = 1; v.far = far; n.push(v); }; for (const a of [-1, 1]) { put(a, 0, 0, w); put(0, a, 0, h); put(0, 0, a, d); for (const b of [-1, 1]) { put(a, 0, b, (w + d) * 0.7071 - off); put(0, a, b, (h + d) * 0.7071 - off); put(a, b, 0, (w + h) * 0.7071 - off); } } add({ f: egg, c, r: V(1, 1, 1).multiplyScalar(Math.hypot(w, h, d)), n }, w8, s); };
  const list = [], P = (x, y, z) => V(x, y, z).add(j.pelvis), add = (o, w, s, sink = false) => list.push({ ...o, w, s: s * 0.5, sink }), chest = { chest: 1 }, hips = { pelvis: 1 }, mid = (a) => ({ pelvis: 1 - a, chest: a });
  const E = (c, r, w, s = 0.4) => add({ f: egg, c, r: V(...r), n: ROUND.map((d) => { const n = V(d.x / r[0], d.y / r[1], d.z / r[2]); n.k = 1 / n.length(); return n; }) }, w, s), R = (a, b, r1, r2, w, s = 0.3) => { const ab = b.clone().sub(a); const al = ab.clone().normalize(), f = V(0, 0, -1); f.addScaledVector(al, -f.dot(al)).normalize(); add({ f: rod, a, ab, l: ab.lengthSq(), r1, r2, front: f, side: al.cross(f) }, w, s); };
  return { list, P, add, E, R, plate, chest, hips, mid };
}
function shapes(j, { gut = 0, hump = 0, thick = 1 } = {}) {
  const { list, P, E, R, plate, chest, hips, mid } = shaper(j);
  E(P(0, -0.25, 0.02), [1.38, 0.85, 0.98], hips); E(P(0, 1.0, -0.02), [1.56, 1.5, 0.84], mid(0.45), 0.6); E(P(0, 2.55, 0.05), [1.85, 1.6, 0.86], chest, 0.5); E(P(0, 3.45, 0.12), [2.1, 0.95, 0.9], chest, 0.5);
  R(P(0, 3.8, 0.12), P(0, 4.8, 0.08), 1.2, 0.93, { chest: 0.4, neck: 0.6 }, 0.45); // the neck comes up out of the shoulders
  if (gut) E(P(0, 1.35, -0.22), [1.95, 1.5, 1.05 + gut], mid(0.45), 0.4); // a heavy belly
  if (hump) E(P(0, 3.75, 0.62), [2.5, 1.15, 0.75 + hump], chest, 0.4); // a bent, humped back
  for (const s of ['L', 'R']) {
    const k = s === 'L' ? -1 : 1, U = { ['upperArm' + s]: 1 }, A = { ['foreArm' + s]: 1 }, T = { ['thigh' + s]: 1 }, S = { ['shin' + s]: 1 }, X = { ['foot' + s]: 1 }, J = (n) => j[n + s], at = (a, b, t, x = 0, z = 0) => a.clone().lerp(b, t).add(V(x * k, 0, z)), sh = J('shoulder'), el = J('elbow'), wr = J('wrist'), hip = J('hip'), kn = J('knee'), an = J('ankle');
    plate(P(k * 1.04, 3.3, -0.6), [1.02, 0.74, 0.55], -k * 14, 4, chest, 0.12, 0.27, -k * 5); // a chest plate, with the center line between the two
    plate(P(k * 0.66 * (1 + gut * 0.3), 2.1, -0.56 - gut * 0.7), [0.68 * (1 + gut * 0.35), 0.55, 0.46], -k * 11, -3, mid(0.7), 0.1, 0.17); plate(P(k * 0.64 * (1 + gut * 0.35), 1.08, -0.56 - gut), [0.66 * (1 + gut * 0.4), 0.52, 0.46], -k * 11, 0, mid(0.35), 0.1, 0.17); // belly, two blocks a side
    E(P(k * 1.3, 2.2, 0.2), [0.74, 1.8, 0.8], mid(0.8), 0.4); // the side
    plate(P(k * 1.02, 3.15, 0.82), [0.96, 0.92, 0.42], k * 14, 8, chest, 0.2, 0.3, -k * 8); plate(P(k * 0.76, 1.3, 0.62), [0.7, 0.95, 0.48], k * 10, -4, mid(0.5), 0.2, 0.26); // a shoulder blade and the lower back, with the spine between
    R(P(k * 0.4, 4.35, 0.2), P(k * 2.15, 3.8, 0.08), 0.88, 0.66, chest, 0.35); // up to the neck
    E(at(sh, el, 0.06, 0.05), [thick, 1.02 * thick, 1.02 * thick], { chest: 0.35, ['upperArm' + s]: 0.65 }, 0.32); // shoulder
    R(at(sh, el, 0.1), el, 0.7 * thick, 0.52, U, 0.3); E(at(sh, el, 0.55, 0, -0.2), [0.68 * thick, 0.74, 0.66 * thick], U, 0.2); E(at(sh, el, 0.48, 0.1, 0.28), [0.62 * thick, 0.86, 0.56 * thick], U, 0.25);
    R(el, at(el, wr, 0.32), 0.52, 0.64, A, 0.2); R(at(el, wr, 0.32), at(el, wr, 1.04), 0.64, 0.38, A, 0.2);
    E(P(k * 0.62, -0.42, 0.5), [0.72, 0.74, 0.66], hips, 0.3); // seat
    R(at(hip, kn, 0.03), kn, 0.95, 0.56, T, 0.35); E(at(hip, kn, 0.42, 0.12, -0.28), [0.74 * Math.min(thick, 1.08), 1.35, 0.68], T, 0.3); E(at(hip, kn, 0.4, -0.05, 0.36), [0.62, 1.25, 0.55], T, 0.3);
    E(at(kn, an, -0.02, 0, -0.2), [0.44, 0.5, 0.42], { ['thigh' + s]: 0.45, ['shin' + s]: 0.55 }, 0.16); // knee
    R(kn, at(kn, an, 0.3, 0.04, 0.06), 0.55, 0.6, S, 0.25); R(at(kn, an, 0.3, 0.04, 0.06), an, 0.6, 0.38, S, 0.25); E(at(kn, an, 0.27, 0.06, 0.36), [0.52, 0.95, 0.48], S, 0.2);
    const F = (x, y, z) => an.clone().add(V(x * k, y, z)); R(F(0, -0.18, 0.42), F(0.06, -0.24, -0.6), 0.4, 0.36, X, 0.3); E(F(0.08, -0.36, -0.5), [0.66, 0.34, 0.72], X, 0.25); R(F(0, 0.05, 0.05), F(0.05, -0.12, -0.6), 0.42, 0.36, X, 0.25);
  }
  return list;
}

const NET = 0.26, BLOCK = 4, SOFT = Math.cos(0.42); // the size of the net the skin is caught in
// Carving a body takes a fifth of a second or so, too long for one frame. `ready` does a few milliseconds of it at a time while nothing needs it yet; whoever needs one that isn't finished waits for it.
const works = new Map(), work = (name, j, tones, build) => { if (!works.has(name)) works.set(name, { steps: carve(j, tones, build), made: null }); return works.get(name); };
const step = (w) => { const s = w.steps.next(); if (s.done) w.made = s.value; return !!w.made; };
export function ready(name, j, build, ms = 4) { const w = work(name, j, TONES, build), end = performance.now() + ms; while (!w.made && performance.now() < end) step(w); return !!w.made; }
export function wholeBody(skin, j, tones, build, name) {
  const w = work(name, j, tones, build), start = skin.pos.length; while (!w.made) step(w);
  w.made.points.forEach(([p, bones, c, n], i) => { skin.point(p, bones, c); skin.smooth(start / 3 + i, n); }); return w.made;
}
function* carve(j, tones, build) {
  const { cell: CELL = NET, wide = 6, deep = [-2.7, 2.4], tall = 13.6, soft = SOFT } = build || {}, all_ = (build?.shapes || shapes)(j, build), list = all_.filter((o) => !o.hole), holes = all_.filter((o) => o.hole), floor = j.ankleR.y - 0.53, p = V(), box = [V(-wide, floor - 0.3, deep[0]), V(wide, tall, deep[1])], [nx, ny, nz] = ['x', 'y', 'z'].map((k) => Math.ceil((box[1][k] - box[0][k]) / CELL) + 1), D = new Float32Array(nx * ny * nz), id = (x, y, z) => x + nx * (y + ny * z);
  for (const o of all_) o.box = o.f === egg ? [o.c.clone().sub(o.r), o.c.clone().add(o.r)] : [o.a.clone().min(o.a.clone().add(o.ab)).subScalar(Math.max(o.r1, o.r2)), o.a.clone().max(o.a.clone().add(o.ab)).addScalar(Math.max(o.r1, o.r2))];
  const off = (o, q) => Math.max(o.box[0].x - q.x, q.x - o.box[1].x, o.box[0].y - q.y, q.y - o.box[1].y, o.box[0].z - q.z, q.z - o.box[1].z);
  const solid = (q) => { let d = 9; for (const o of list) { const far = off(o, q); if (far > 1.1 || far >= d + o.s) continue; const e = o.f(q, o), h = Math.max(o.s - Math.abs(d - e), 0) / o.s; d = Math.min(d, e) - h * h * o.s * 0.25; } const g = floor - q.y, h = Math.max(0.08 - Math.abs(d - g), 0) / 0.08; return Math.max(d, g) + h * h * 0.02; }, field = (q) => { let d = solid(q); for (const o of holes) d = Math.max(d, -o.f(q, o)); return d; }; // cut flat under the feet
  // Most of the net is nowhere near the skin, so it's looked at a block at a time first.
  let n_ = 0; const half = (BLOCK - 1) / 2, reach = half * CELL * 1.7321 + 0.15;
  for (let Z = 0; Z < nz; Z += BLOCK) for (let Y = 0; Y < ny; Y += BLOCK) for (let X = 0; X < nx; X += BLOCK) {
    if (++n_ % 40 === 0) yield;
    const all = field(p.set(box[0].x + (X + half) * CELL, box[0].y + (Y + half) * CELL, box[0].z + (Z + half) * CELL)), away = Math.abs(all) > reach;
    for (let z = Z; z < Math.min(nz, Z + BLOCK); z++) for (let y = Y; y < Math.min(ny, Y + BLOCK); y++) for (let x = X; x < Math.min(nx, X + BLOCK); x++) D[id(x, y, z)] = away ? all : field(p.set(box[0].x + x * CELL, box[0].y + y * CELL, box[0].z + z * CELL)); }
  // One point in every square of the net that the surface runs through, pulled onto it.
  const at = new Map(), pts = [], nrm = [], grad = (q) => { const e = 0.03, r = q.clone(), f = (k) => { r.copy(q); r[k] += e; const a = field(r); r[k] -= 2 * e; return a - field(r); }; return V(f('x'), f('y'), f('z')).normalize(); };
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let n = 0, sx = 0, sy = 0, sz = 0; const v = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => D[id(x + (c & 1), y + (c >> 1 & 1), z + (c >> 2))]); if (v.every((d) => d > 0) || v.every((d) => d <= 0)) continue; if (++n_ % 60 === 0) yield;
    for (const [a, b] of EDGES) if (v[a] > 0 !== v[b] > 0) { const t = v[a] / (v[a] - v[b]); sx += lerp(a & 1, b & 1, t); sy += lerp(a >> 1 & 1, b >> 1 & 1, t); sz += lerp(a >> 2, b >> 2, t); n++; }
    const q = V(box[0].x + (x + sx / n) * CELL, box[0].y + (y + sy / n) * CELL, box[0].z + (z + sz / n) * CELL); // The surface crosses this square in a few places, each facing its own way. The point goes where those flats meet, so edges come out straight.
    const o = q.clone(), cross = []; for (const [a, b] of EDGES) if (v[a] > 0 !== v[b] > 0) { const t = v[a] / (v[a] - v[b]), c = V(box[0].x + (x + lerp(a & 1, b & 1, t)) * CELL, box[0].y + (y + lerp(a >> 1 & 1, b >> 1 & 1, t)) * CELL, box[0].z + (z + lerp(a >> 2, b >> 2, t)) * CELL); cross.push([c, grad(c)]); }
    for (let i = 0; i < 14; i++) { const d = V(); for (const [c, n] of cross) d.addScaledVector(n, n.x * (c.x - q.x) + n.y * (c.y - q.y) + n.z * (c.z - q.z)); q.addScaledVector(d, 1.6 / cross.length); } q.sub(o).clampLength(0, CELL * 0.9).add(o); at.set(id(x, y, z), pts.length); pts.push(q); nrm.push(cross.reduce((a, [, n]) => a.add(n), V()).normalize());
  }
  const tris = [], quad = (a, b, c, d) => { const [A, B, G, H] = [a, b, c, d].map((i) => at.get(i)); if ([A, B, G, H].includes(undefined)) return; // split the way that keeps to the edges
    const one = [[A, B, G], [A, G, H]], two = [[A, B, H], [B, G, H]], bend = (t) => t.reduce((sum, f) => { const m = pts[f[0]].clone().add(pts[f[1]]).add(pts[f[2]]).divideScalar(3); return sum + Math.abs(field(m)); }, 0); tris.push(...(bend(one) <= bend(two) ? one : two)); };
  for (let z = 1; z < nz - 1; z++, yield) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const d = D[id(x, y, z)] > 0; if (d !== D[id(x + 1, y, z)] > 0) quad(id(x, y - 1, z - 1), id(x, y, z - 1), id(x, y, z), id(x, y - 1, z)); if (d !== D[id(x, y + 1, z)] > 0) quad(id(x - 1, y, z - 1), id(x, y, z - 1), id(x, y, z), id(x - 1, y, z)); if (d !== D[id(x, y, z + 1)] > 0) quad(id(x - 1, y - 1, z), id(x, y - 1, z), id(x, y, z), id(x - 1, y, z)); }
  // Which bones a point follows: the shapes nearest to it.
  const weigh = (q) => { const w = {}; let near = 9; const d = list.map((o) => (off(o, q) > 1.6 ? 9 : o.f(q, o))); d.forEach((e) => { near = Math.min(near, e); }); list.forEach((o, i) => { const k = Math.exp(-(d[i] - near) / 0.16); if (k > 0.02) for (const b in o.w) w[b] = (w[b] || 0) + k * o.w[b]; }); const top = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, [, x]) => a + x, 0); return Object.fromEntries(top.map(([b, x]) => [b, x / sum])); }, weights = []; for (const v of pts) { weights.push(weigh(v)); if (++n_ % 200 === 0) yield; }
  const throat = j.pelvis.clone().add(V(0, 4.7, 0.05)), q = V(), tone = build?.tone ? (v, n, i) => build.tone(v, n, dark[i], j, solid) : (v, n, i) => { const high = smooth((v.y - 1) / 12), up = n.y * 0.5 + 0.5; return tones.deep.clone().lerp(tones.mid, smooth(high * 1.0 + up * 0.35 - 0.12)).lerp(tones.pale, 0.7 * smooth(high * 0.7 + up * 0.6 - 0.4)).lerp(tones.fold, dark[i]).lerp(tones.glow, 0.7 * Math.exp(-Math.max(0, v.distanceTo(throat) - 1.15) * 2.2)); };
  yield; const dark = pts.map((v, i) => 0.55 * smooth(1.6 - 1.6 * clamp01(field(q.copy(v).addScaledVector(nrm[i], 0.3)) / 0.3))), out_ = []; // the bottom of a groove is dark
  const top = j.pelvis.y + 0.3, low = j.pelvis.y - 1.3; 
  for (const t of tris) { const [a, b, c] = t; if (!build?.shapes && t.every((v) => pts[v].y < top && pts[v].y > low && Math.abs(pts[v].x) < 2.6)) continue; /* under the hide */ q.copy(pts[b]).sub(pts[a]).cross(pts[c].clone().sub(pts[a])); const back = q.dot(nrm[a]) + q.dot(nrm[b]) + q.dot(nrm[c]) < 0; const out = q.clone().normalize(); if (back) out.negate(); for (const v of back ? [a, c, b] : t) { out_.push([pts[v], weights[v], tone(pts[v], out, v)]); } }
  // Rounded off, except where it bends by more than SOFT.
  const flat = new Map(), sides = out_.length / 3, own = []; for (let i = 0; i < sides; i++) { const [A, B, G] = [0, 1, 2].map((k) => out_[i * 3 + k][0]), n = B.clone().sub(A).cross(G.clone().sub(A)), u = n.clone().normalize(); own.push(u); for (const v of [A, B, G]) { if (!flat.has(v)) flat.set(v, []); flat.get(v).push([n, u]); } if (++n_ % 200 === 0) yield; }
  for (let i = 0; i < out_.length; i++) { const u = own[Math.floor(i / 3)], sum = V(); for (const [n, w] of flat.get(out_[i][0])) if (w.dot(u) > soft) sum.add(n); out_[i].push(sum.normalize()); if (++n_ % 300 === 0) yield; }
  return { field, solid, weigh, points: out_ };
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

const FUR = C(0xa9a3b4);
export const TONES = { fold: C(0x163f78), deep: C(0x24608f), mid: C(0x4590bb), pale: C(0x8fcbe2), glow: C(0x7fd6ea) };

// A hide round the hips under a plain belt. It hangs from the pelvis, swings with the thighs, and falls in soft folds to a torn hem.
export function wrap(skin, j, { field, weigh }, { hide = C(0x574a58), band = C(0x33303f), iron = C(0x8f949c) } = {}) {
  const P = (x, y, z) => j.pelvis.clone().add(V(x, y, z)), N = 40, from = skin.pos.length, rows = [[0.42, 1.3, 0.96], [0.0, 1.5, 1.14], [-0.35, 1.6, 1.22], [-0.7, 1.68, 1.3], [-1.1, 1.74, 1.36], [-1.5, 1.8, 1.42], [-2.2, 1.88, 1.5], [-2.75, 1.92, 1.54]], turn = (m) => m / N * 6.2832;
  const fold = (a) => 0.5 * Math.sin(a * 7 + 0.6) + 0.35 * Math.sin(a * 11 + 2), hem = (a) => 0.24 * Math.sin(a * 5 + 1) + 0.16 * Math.sin(a * 13);
  const wide = []; // no ring is narrower than the one above it, or the cloth dents
  const rings = rows.map(([y, x, z], i) => { const t = i / (rows.length - 1), w = []; return { pts: Array.from({ length: N }, (_, m) => { const a = turn(m), c = Math.cos(a), s = Math.sin(a), k = 1 + 0.08 * t * fold(a); const q = P(c * x * k, y + (i === rows.length - 1 ? hem(a) : 0), s * z * k + 0.04), out = V(c, 0, s); for (let n = 0; n < 12 && field(q) < (i ? 0.3 : 0.03); n++) q.addScaledVector(out, 0.06); const o = P(0, 0, 0.04), far = Math.hypot(q.x - o.x, q.z - o.z); if (i && far < wide[m]) q.addScaledVector(out, wide[m] - far); wide[m] = Math.max(far, wide[m] || 0); w.push(weigh(q)); return q; }), w }; });
  const o = P(0, 0, 0.04), far = (q) => Math.hypot(q.x - o.x, q.z - o.z); // and it hangs taut over any hollow
  for (let n = 0; n < 3; n++) for (const { pts } of rings) { const r = pts.map(far); pts.forEach((q, m) => { const want = (r[(m + 2) % N] + r[(m + N - 2) % N] + r[(m + 1) % N] + r[(m + N - 1) % N]) / 4; if (want > r[m]) { const k = want / r[m]; q.x = o.x + (q.x - o.x) * k; q.z = o.z + (q.z - o.z) * k; } }); }
  skin.loft(rings, (i, m) => hide.clone().multiplyScalar((1.12 - 0.05 * i) * (1 + 0.22 * fold(turn(m)) * Math.min(1, i / 2))).lerp(FUR, i > 5 ? 0.35 : 0), { capStart: false, capEnd: false }); skin.soften(from, 1.2);
  const belt = skin.pos.length, B = (y, k) => ({ w: { pelvis: 1 }, pts: Array.from({ length: 28 }, (_, m) => { const a = m / 28 * 6.2832; const q = P(Math.cos(a) * 1.5 * k, y, Math.sin(a) * 1.06 * k + 0.03), out = V(Math.cos(a), 0, Math.sin(a)); for (let n = 0; n < 20 && field(q) < (k - 0.97) * 1.4; n++) q.addScaledVector(out, 0.04); return q; }) });
  skin.loft([B(0.2, 1.0), B(0.24, 1.1), B(0.6, 1.09), B(0.64, 0.98)], () => band, { capStart: false, capEnd: false }); skin.soften(belt, 0.5);
  const K = (z, r) => ({ w: { pelvis: 1 }, pts: Array.from({ length: 6 }, (_, i) => P(Math.cos(i * 1.0472) * r, 0.42 + Math.sin(i * 1.0472) * r, z)) }); skin.loft([K(-1.0, 0.36), K(-1.4, 0.34), K(-1.46, 0.2)], (i) => iron.clone().multiplyScalar(i === 2 ? 0.75 : 1)); // the buckle
}
