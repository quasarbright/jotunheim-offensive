// A hand or a foot cut clean through: the plane goes right across the arm or leg, and both sides of it get a flat face of pale ice.
// Mike: "the slice in half looks really good. I think maybe we should do clean slice things for everything, like for the hand and for the leg."
import { THREE, V, clamp01, dir } from '../math.js';
import { GLASS } from './finish.js';

// Where a cut goes along the limb is up to the rules (../cuts.js). It leans at most `lean`. `tilt`: how far it may lean from straight across when nobody says how the blade went. `back`: seconds the end takes to grow out again before the new hand or foot buds.
export const LIMB = { tilt: 0.52, lean: 0.8, back: 0.35, slide: 0.1, burst: 0.62, melt: 1.5 };
export const KEYS = ['handL', 'handR', 'footL', 'footR'];
const C = (h) => new THREE.Color(h), EDGE = C(0xf4fbff), RIM = GLASS ? C(0x86c6e0) : C(0x8fcbe2), HEART = C(0xeafaff).multiplyScalar(1.25);

// The plane of a cut at rest: where it crosses the limb from `a` to `b`, and which way the piece that comes off is. `sweep` is the way the axe went, at rest too.
// `to`: which way the blade reaches, from her to the limb. With it the cut lies just as the blade went, turned only when it would run along the limb and not across.
export function plane(a, b, at, sweep = null, to = null) {
  if (sweep && to) { const axis = dir(b.clone().sub(a)), c = a.clone().lerp(b, at), n = sweep.clone().cross(to); if (n.lengthSq() > 1e-3) { n.normalize(); return { c, axis, n: upright(n, axis) }; } }
  const axis = dir(b.clone().sub(a)), c = a.clone().lerp(b, at), n = axis.clone(); let s = sweep && sweep.lengthSq() > 1e-6 ? dir(sweep) : V(axis.y, -axis.x, axis.z).cross(axis).normalize();
  let lean = Math.asin(Math.max(-1, Math.min(1, s.dot(axis)))); const flat = dir(s.clone().addScaledVector(axis, -s.dot(axis))); if (!(flat.lengthSq() > 0.5)) return { c, n, axis }; if (Math.abs(lean) < 0.2) lean = lean < 0 ? -0.2 : 0.2; lean = Math.max(-LIMB.tilt, Math.min(LIMB.tilt, lean)); // never dead straight, and never so slanted that it isn't clearly the hand that's off
  n.multiplyScalar(Math.cos(lean)).addScaledVector(flat, -Math.sin(lean)); return { c, n, axis };
}
// A cut's normal leaned back toward `axis` until it slants no more than `lean`, so what it takes off is clearly the end.
export function upright(n, axis) {
  if (n.dot(axis) < 0) n.negate(); const side = n.clone().addScaledVector(axis, -n.dot(axis)), lean = Math.min(LIMB.lean, Math.acos(Math.min(1, n.dot(axis))));
  return side.lengthSq() < 1e-6 ? axis.clone() : side.normalize().multiplyScalar(Math.sin(lean)).addScaledVector(axis, Math.cos(lean));
}
// Which way a cut through a whole body faces: it goes through `at`, along the way the axe went (`sweep`), level with where it came from (`eye`). `along`: the way she flies, for when she's right on top of it.
export function across(at, sweep, eye, along) { const to = at.clone().sub(eye), n = sweep.clone().cross(to.lengthSq() > 0.05 ? to : along); if (n.lengthSq() < 1e-4) n.set(0, 1, 0); n.normalize(); return n.y < 0 ? n.negate() : n; }
export const CLEAN = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, emissive: 0x3f7f9c }); // what those faces are made of
// The flat face: a thin bright edge, then ice that gets paler toward the middle. `rim` is the outline in order, `mid` its middle, both already where they're drawn.
function face(rim, mid) {
  const pos = [], col = [], tri = (...v) => { for (const [q, k] of v) { pos.push(q.x, q.y, q.z); col.push(k.r, k.g, k.b); } }, inner = rim.map((p) => p.clone().lerp(mid, 0.09));
  for (let i = 0; i < rim.length; i++) { const j = (i + 1) % rim.length; tri([rim[i], EDGE], [rim[j], EDGE], [inner[j], EDGE]); tri([rim[i], EDGE], [inner[j], EDGE], [inner[i], EDGE]); tri([inner[i], RIM], [inner[j], RIM], [mid, HEART]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
// The outline of a cut: a line stretched round everything it went through, so nothing inside shows. `cut`: points as { at, rest }, all on the plane at rest.
function outline(cut, n) {
  const mid = cut.reduce((s, q) => s.add(q.rest), V()).divideScalar(cut.length), x = dir(Math.abs(n.y) < 0.9 ? V(0, 1, 0).cross(n) : V(1, 0, 0).cross(n)), y = n.clone().cross(x);
  const flat = cut.map((q) => { const o = q.rest.clone().sub(mid); return { ...q, r: o.length(), x: o.dot(x), y: o.dot(y) }; }).sort((a, b) => a.x - b.x || a.y - b.y), half = (list) => { const h = []; for (const q of list) { while (h.length > 1) { const a = h[h.length - 2], b = h[h.length - 1]; if ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x) > 1e-4) break; h.pop(); } h.push(q); } h.pop(); return h; };
  const rim = [...half(flat), ...half(flat.reverse())]; if (rim.length < 3) return null; return { rim, center: rim.reduce((s, q) => s.add(q.at), V()).divideScalar(rim.length), middle: rim.reduce((s, q) => s.add(q.rest), V()).divideScalar(rim.length) };
}
// Where every corner of a body with bones is right now, in the world: how high each is over a plane (`high`), and the spot itself (`at`).
export function standing(mesh, n, w) {
  mesh.updateMatrixWorld(true); mesh.skeleton.update(); const g = mesh.geometry, P = g.attributes.position.array, I = g.attributes.skinIndex, W = g.attributes.skinWeight, count = g.attributes.position.count, bones = mesh.skeleton.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, mesh.skeleton.boneInverses[i])), M = new THREE.Matrix4(), high = new Float32Array(count);
  const world = mesh.matrixWorld, bind = mesh.bindMatrix, back = mesh.bindMatrixInverse, all = bones.map((b) => M.clone().multiplyMatrices(world, back).multiply(b).multiply(bind).elements), rows = all.map((e) => [e[0] * n.x + e[1] * n.y + e[2] * n.z, e[4] * n.x + e[5] * n.y + e[6] * n.z, e[8] * n.x + e[9] * n.y + e[10] * n.z, e[12] * n.x + e[13] * n.y + e[14] * n.z]); // how high over the plane a spot is, bone by bone
  const ia = I.array, wa = W.array, unit = W.normalized ? 1 / (wa instanceof Uint8Array ? 255 : 65535) : 1; for (let i = 0; i < count; i++) { let h = 0; for (let k = 0; k < 4; k++) { const q = wa[i * 4 + k] * unit; if (q) { const r = rows[ia[i * 4 + k]]; h += q * (r[0] * P[i * 3] + r[1] * P[i * 3 + 1] + r[2] * P[i * 3 + 2] + r[3]); } } high[i] = h - w; }
  const at = (i, o = V()) => { o.set(0, 0, 0); for (let k = 0; k < 4; k++) { const q = wa[i * 4 + k] * unit; if (q) { const e = all[ia[i * 4 + k]], x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; o.x += q * (e[0] * x + e[4] * y + e[8] * z + e[12]); o.y += q * (e[1] * x + e[5] * y + e[9] * z + e[13]); o.z += q * (e[2] * x + e[6] * y + e[10] * z + e[14]); } } return o; };
  return { P, count, high, at, bone: (i) => ia[i * 4] };
}
// What the plane goes through, a list of spots for each part of it.
function loops(mesh, n, w, now = standing(mesh, n, w)) {
  const { count, high, at, bone } = now;
  const id = new Map(), up = [], find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, spots = [], name = (p) => { const k = `${Math.round(p.x * 200)},${Math.round(p.y * 200)},${Math.round(p.z * 200)}`; if (!id.has(k)) { id.set(k, up.length); up.push(up.length); } return id.get(k); };
  for (let i = 0; i < count; i += 3) { const a = high[i] > 0, b = high[i + 1] > 0, c = high[i + 2] > 0; if (a === b && b === c) continue; const v = [at(i), at(i + 1), at(i + 2)], two = []; for (let j = 0; j < 3; j++) { const k = (j + 1) % 3, h = high[i + j], l = high[i + k]; if (h > 0 !== l > 0) two.push(v[j].clone().lerp(v[k], h / (h - l))); } const [x, y] = two.map(name); up[find(x)] = find(y); two.forEach((p, k) => spots.push({ at: p, rest: p, k: k ? y : x, bone: mesh.skeleton.bones[bone(i)].name })); }
  const parts = new Map(); for (const q of spots) { const k = find(q.k); if (!parts.has(k)) parts.set(k, []); parts.get(k).push(q); }
  return [...parts.values()];
}
// The faces of a cut right through a whole body as it stands now, in the world: one for each part the plane goes through (the middle of her, a sleeve, a braid), and not the parts inside another one.
// Only the triangles the blade really meets are worked out, so it costs a millisecond or two whatever the body.
// `meshes`: one, or all those that make up the body.
export function through(meshes, n, w, now = []) {
  const outs = [meshes].flat().flatMap((mesh, i) => loops(mesh, n, w, now[i])).map((q) => { const o = outline(q, n); return o && { ...o, bone: q[0].bone }; }).filter(Boolean).map((o) => ({ ...o, size: Math.max(...o.rim.map((q) => q.at.distanceTo(o.center))) })).filter((o) => o.size > 0.06).sort((a, b) => b.size - a.size), kept = [];
  const inside = (p, o) => o.rim.every((q, i) => o.rim[(i + 1) % o.rim.length].at.clone().sub(q.at).cross(p.clone().sub(q.at)).dot(n) >= -1e-4); for (const o of outs) if (!kept.some((k) => inside(o.center, k))) kept.push(o);
  return kept.map((o) => ({ face: face(o.rim.map((q) => q.at), o.center), at: o.center, size: o.size, bone: o.bone }));
}
// Both sides of that cut as solid pieces with no bones left in them, just as the body stands now: the side the plane faces, then the other. Null where there's nothing.
// `piece(bone, side)`: a name for what comes off by itself, like the end of a wing, or null for the half. Those come back in `ends`, by name.
export function halves(mesh, n, w, piece = null, now = standing(mesh, n, w)) {
  const { count, high, at, bone } = now, K = mesh.geometry.attributes.color.array, sides = [0, 1].map(() => ({ pos: new Float32Array(count * 6), col: new Float32Array(count * 6), k: 0 })), o = V(), v = [V(), V(), V()], ends = {}, known = {}, where = (i, k) => { if (!piece) return sides[k]; const b = bone(i), c = b * 2 + k; if (!(c in known)) known[c] = piece(mesh.skeleton.bones[b].name, k); const key = known[c]; return key ? ends[key] ||= { pos: [], col: [], k: 0 } : sides[k]; };
  const put = (s, i, q) => { s.pos[s.k] = q.x; s.pos[s.k + 1] = q.y; s.pos[s.k + 2] = q.z; s.col[s.k] = K[i * 3]; s.col[s.k + 1] = K[i * 3 + 1]; s.col[s.k + 2] = K[i * 3 + 2]; s.k += 3; };
  for (let i = 0; i < count; i += 3) {
    const h = [high[i], high[i + 1], high[i + 2]], up = (h[0] > 0) + (h[1] > 0) + (h[2] > 0); if (up % 3 === 0) { const s = where(i, up ? 0 : 1); for (let j = i; j < i + 3; j++) put(s, i, at(j, o)); continue; }
    for (let j = 0; j < 3; j++) at(i + j, v[j]); for (const k of [0, 1]) { const s = where(i, k), mine = (x) => (k ? x <= 0 : x > 0), out = []; for (let j = 0; j < 3; j++) { const l = (j + 1) % 3; if (mine(h[j])) out.push(v[j]); if (mine(h[j]) !== mine(h[l])) out.push(v[j].clone().lerp(v[l], h[j] / (h[j] - h[l]))); } for (let j = 1; j + 1 < out.length; j++) { put(s, i, out[0]); put(s, i, out[j]); put(s, i, out[j + 1]); } }
  }
  const fit = (a, k) => (Array.isArray(a) ? new Float32Array(a) : a.slice(0, k)), solid = ({ pos, col, k }) => { if (!k) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(fit(pos, k), 3)); g.setAttribute('color', new THREE.BufferAttribute(fit(col, k), 3)); if (!mesh.material.flatShading) g.computeVertexNormals(); return g; };
  return Object.assign(sides.map(solid), { ends: Object.fromEntries(Object.entries(ends).map(([k, s]) => [k, solid(s)])) });
}
// Which arm or leg every corner of a giant's body belongs to, once for each model: 1 to 4 as in KEYS, 0 for the rest of him. look.js leaves out what's past a cut by it, and `sever` takes the same triangles. A triangle that's partly his trunk counts as that.
export function limbs(geometry, names) {
  if (geometry.attributes.limb) return; const of = names.map((n) => 1 + KEYS.indexOf((/^(upperArm|foreArm|hand|digit)[LR]/.test(n) ? 'hand' : /^(thigh|shin|foot)[LR]/.test(n) ? 'foot' : 'x') + (/^(?:upperArm|foreArm|hand|digit|thigh|shin|foot)([LR])/.exec(n)?.[1] || ''))), I = geometry.attributes.skinIndex, W = geometry.attributes.skinWeight, out = new Float32Array(I.count);
  const main = (i) => { let b = 0, w = -1; for (let k = 0; k < 4; k++) { const x = W.getComponent(i, k); if (x > w) { w = x; b = I.getComponent(i, k); } } return of[b]; }; for (let i = 0; i < I.count; i += 3) { const a = main(i); if (a && a === main(i + 1) && a === main(i + 2)) out.fill(a, i, i + 3); }
  geometry.setAttribute('limb', new THREE.BufferAttribute(out, 1)); const ends = names.map((n) => (/^(hand|digit|foot)[LR]/.test(n) ? of[names.indexOf(n)] : 0)), tips = geometry.userData.tips = [[], [], [], [], []], seen = new Set(), P = geometry.attributes.position;
  for (let i = 0; i < I.count; i++) { let b = 0, w = -1; for (let k = 0; k < 4; k++) { const x = W.getComponent(i, k); if (x > w) { w = x; b = I.getComponent(i, k); } } if (!ends[b] || !out[i]) continue; const p = V().fromBufferAttribute(P, i), k = p.toArray().map((x) => x.toFixed(2)).join(); if (!seen.has(k)) { seen.add(k); tips[ends[b]].push(p); } }
}
// A cut near a hand or a foot is straightened until all of that is past it: toes never stay behind on the stump.
export function past(geometry, id, { c, n }, axis) { const d = V(); for (let k = 0; k < 10 && geometry.userData.tips[id].some((p) => d.copy(p).sub(c).dot(n) < 0); k++) n.lerp(axis, 0.25).normalize(); }
// The flat face on what's left of a limb, tied to his bones just as the skin round it is, so it still fits when the cut is at a knee or an elbow and that bends.
function bound(geometry, rim, c, heart) {
  const all = rim.map((q) => q.tie), mid = new Map(); for (const t of all) for (const [b, w] of t) mid.set(b, (mid.get(b) || 0) + w / all.length); const ties = (t) => { const top = [...t].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((s, [, w]) => s + w, 0); return top.map(([b, w]) => [b, w / sum]); }, near = rim.map((q) => ties(q.tie)), core = ties(mid);
  const P = geometry.attributes.position, si = new Uint16Array(P.count * 4), sw = new Float32Array(P.count * 4), v = V(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); let t = core; if (v.distanceToSquared(heart) > 1e-8) { let d = Infinity; rim.forEach((q, k) => { const e = v.distanceToSquared(q.rest); if (e < d) { d = e; t = near[k]; } }); } t.forEach(([b, w], k) => { si[i * 4 + k] = b; sw[i * 4 + k] = w; }); }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geometry.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return geometry;
}
// Everything of limb `id` (limbs) past the plane, as it stands right now in the world, with the face it was cut along; and that face at rest, for what's left. `piece` false: only the last, for a cut nobody saw being made.
export function sever(mesh, id, { c, n }, piece = true) {
  mesh.skeleton.update(); const g = mesh.geometry, P = g.attributes.position, stem = g.attributes.stem || P, /* where each corner counts as being: a spike on an arm goes or stays whole, by where it grows from */ K = g.attributes.color, L = g.attributes.limb.array, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pos = [], col = [], cut = [], v = V(), d = n.dot(c);
  const tie = (i, k, m) => { for (let q = 0; q < 4; q++) { const w = sw.getComponent(i, q) * k; if (w > 0) { const b = si.getComponent(i, q); m.set(b, (m.get(b) || 0) + w); } } return m; };
  for (let i = 0; i < P.count; i += 3) {
    if (L[i] !== id) continue; const h = [0, 1, 2].map((j) => v.fromBufferAttribute(stem, i + j).dot(n) - d); if (h.every((x) => x <= 0) || !piece && h.every((x) => x > 0)) continue;
    const p = [0, 1, 2].map((j) => { const rest = V().fromBufferAttribute(P, i + j), at = rest.clone(); if (piece) mesh.applyBoneTransform(i + j, at).applyMatrix4(mesh.matrixWorld); return { i: i + j, rest, at, h: h[j] }; }), out = [], color = [K.getX(i), K.getY(i), K.getZ(i)];
    for (let j = 0; j < 3; j++) { const a = p[j], b = p[(j + 1) % 3]; if (a.h > 0) out.push(a.at); if (a.h > 0 !== b.h > 0) { const t = a.h / (a.h - b.h), at = a.at.clone().lerp(b.at, t); out.push(at); cut.push({ at, rest: a.rest.clone().lerp(b.rest, t), tie: tie(b.i, t, tie(a.i, 1 - t, new Map())) }); } }
    if (piece) for (let j = 1; j + 1 < out.length; j++) for (const q of [out[0], out[j], out[j + 1]]) { pos.push(q.x, q.y, q.z); col.push(...color); }
  }
  if (cut.length < 6) return null; const o = outline(cut, n); if (!o) return null; const { rim, center, middle } = o, stub = bound(face(rim.map((q) => q.rest), middle), rim, c, middle); if (!piece) return { stub }; if (pos.length < 9) return null;
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geometry.computeVertexNormals(); geometry.computeBoundingSphere();
  return { geometry, face: face(rim.map((q) => q.at), center), stub, at: center };
}
// How far the cut end has grown out again, 0 to 1, `left` seconds before the new one buds.
export const regrown = (left) => clamp01(1 - left / LIMB.back);
