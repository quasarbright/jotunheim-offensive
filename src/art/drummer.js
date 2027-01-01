// How the war drummer looks (his rules are in ../drummer.js): a bald warrior with nothing on his head (Mike: "Let's just make them bald"), fur on his shoulders, a harness that carries the drum, a drum of black ice and a horn to blow.
import { THREE, V, clamp01, lerp, dir } from '../math.js';
import { GiantArt, buildNorse } from './giant.js';
import { bareEyes } from './norse.js';
import { spotColor, poly } from './look.js';
import { Skin } from './body.js';
import { KIT } from '../drummer.js';

const C = (h) => new THREE.Color(h), black = (k) => new THREE.Color(-k, 0, 0), smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
const FUR = [0x565a60, 0x6a6e74, 0x42464c].map(C), TIP = C(0x8f949a), LEATHER = C(0x3a3138), STRAP = C(0x54464a), IRON = C(0x9aa2ab), CORD = C(0x8b9298), HIDE = C(0x9aa3aa), WORN = C(0x6d757c), PALE = C(0xdbe3e8), PALE2 = C(0xc6d0d7), WOOD = C(0x4a3a34), FELT = C(0xdfe4e6);
const W = { a: 1 };

// A tube through points: [point, radius], n sides. `col(i, k)` is the color of each face.
function tube(s, pts, n, col, { w = W, flat = 1, up = V(0.13, 0.2, 0.97), cap = true } = {}) {
  let side = null; s.loft(pts.map(([p, r], i) => { const d = dir(pts[Math.min(pts.length - 1, i + 1)][0].clone().sub(pts[Math.max(0, i - 1)][0])); side = side ? dir(side.addScaledVector(d, -side.dot(d))) : dir(up.clone().cross(d)); const u = side.clone().cross(d); return { w, pts: Array.from({ length: n }, (_, k) => { const q = (k + 0.5) / n * 6.2832; return p.clone().addScaledVector(side, Math.cos(q) * r).addScaledVector(u, Math.sin(q) * r * flat); }) }; }), typeof col === 'function' ? col : () => col, { capStart: cap, capEnd: cap });
}
// Smooth points along a curve through a few.
const along = (pts, n) => { const c = new THREE.CatmullRomCurve3(pts); return Array.from({ length: n + 1 }, (_, i) => c.getPoint(i / n)); };

// --- what bends with his body ---------------------------------------------------------------
// The first thing a line from `from` toward `to` meets on his body: where, and how it's tied to his bones.
function feeler(skin) {
  const P = skin.pos.slice(), SI = skin.si.slice(), SW = skin.sw.slice(), names = skin.names, n = P.length, e1 = V(), e2 = V(), a = V(), h = V(), s = V(), q = V();
  return (from, to, only) => {
    const d = dir(to.clone().sub(from)); let best = null, near = Infinity;
    for (let i = 0; i < n; i += 9) {
      a.fromArray(P, i); e1.fromArray(P, i + 3).sub(a); e2.fromArray(P, i + 6).sub(a); h.copy(d).cross(e2); const k = e1.dot(h); if (Math.abs(k) < 1e-9) continue; s.copy(from).sub(a); const u = s.dot(h) / k; if (u < 0 || u > 1) continue; q.copy(s).cross(e1); const v = d.dot(q) / k; if (v < 0 || u + v > 1) continue; const t = e2.dot(q) / k; if (t < 0 || t > near) continue;
      const m = i / 3, w = {}; for (let c = 0; c < 4; c++) if (SW[m * 4 + c]) w[names[SI[m * 4 + c]]] = SW[m * 4 + c]; if (only && !Object.keys(w).some((x) => only.test(x))) continue; near = t; best = w;
    }
    return best && { at: from.clone().addScaledVector(d, near), w: best };
  };
}
function wear(skin, j, look) {
  const feel = feeler(skin), o = j.pelvis, P = (x, y, z) => o.clone().add(V(x, y, z)), N = look.neck, body = /chest|pelvis|upperArm/;
  // Two wide straps: up from the belt in front, over the shoulders, and crossed on his back. The drum hangs from them.
  for (const k of [-1, 1]) {
    const n = 26, line = Array.from({ length: n + 1 }, (_, i) => { // how far out his body comes at each step round him, evened out so that the strap lies over the bumps
      const q = lerp(-0.8, Math.PI + 0.62, i / n), front = Math.cos(q) > 0, x = k * (front ? lerp(-1.35, 1.95, smooth((Math.sin(q) + 0.55) / 1.45)) : lerp(1.95, -1.0, clamp01(1 - Math.sin(q) * 0.92))), way = V(0, Math.sin(q), -Math.cos(q)), c = P(x, 2.3, 0.15); let far = 0, w = null;
      for (const e of [-0.42, 0, 0.42]) { const at = c.clone().add(V(e, 0, 0)), hit = feel(at.clone().addScaledVector(way, 9), at, body); if (hit) { const d = hit.at.distanceTo(at); if (d > far) { far = d; w = hit.w; } } } return { c, way, far, w }; }).filter((r) => r.w);
    const most = line.map((_, i) => Math.max(...line.slice(Math.max(0, i - 1), i + 2).map((r) => r.far))), rings = line.map(({ c, way, w }, i) => { const near = most.slice(Math.max(0, i - 1), i + 2), r = near.reduce((a, b) => a + b) / near.length, p = (e, d) => c.clone().add(V(e, 0, 0)).addScaledVector(way, r + d); return { w, pts: [p(-0.42, -0.5), p(-0.42, 0.13), p(0.42, 0.13), p(0.42, -0.5)] }; });
    skin.loft(rings, (i, f) => (f === 1 ? STRAP : LEATHER));
  }
  // Fur over his shoulders in three rows, longest at the bottom. None of it near his neck, which has to show from every side.
  const clear = N + 0.5;
  for (const [r, [far, len, wide, many]] of [[3.3, 2.3, 0.62, 19], [2.75, 2.0, 0.6, 16], [2.15, 1.6, 0.56, 13]].entries()) for (const k of [-1, 1]) for (let i = 0; i < many; i++) {
    const a = lerp(-1.42, 1.42, i / (many - 1)) + 0.06 * Math.sin(i * 7 + r), x = k * (0.35 + Math.cos(a) * far), z = 0.15 + Math.sin(a) * far * 0.62, root = feel(P(x, 9, z), P(x, 0, z), body); if (!root || root.at.y < o.y + 2.6) continue;
    const out = V(k * Math.cos(a) * 0.95, -0.85 - 0.12 * ((i * 3) % 3), Math.sin(a) * 1.0), at = root.at.clone().add(V(0, 0.1 + 0.07 * r, 0)); if (Math.hypot(at.x - o.x, at.z - o.z - 0.1) < clear && at.y > o.y + 3.6) continue;
    const w = { chest: 0 }; for (const [n, v] of Object.entries(root.w)) if (/Arm/.test(n)) { w[n] = v * 0.5; w.chest += v * 0.5; } else w[n] = (w[n] || 0) + v; skin.lock(at, len * (0.86 + 0.24 * ((i * 5 + r) % 4) / 3), wide, 0.24, out, w, () => (r === 2 && i % 2 ? TIP : FUR[(i * 2 + r) % 3]));
  }
}

// --- the drum, the mallets and the horn ------------------------------------------------------
// Its middle is at the origin, its skin faces up (+y).
const R = 2.15, TALL = 3, SIDES = 12;
function drumModel() {
  const wood = new Skin(['a']), top = new Skin(['a']), ring = (y, r, n = SIDES, off = 0.5) => ({ w: W, pts: Array.from({ length: n }, (_, i) => { const q = (i + off) / n * 6.2832; return V(Math.cos(q) * r, y, Math.sin(q) * r); }) }), h = TALL / 2;
  wood.loft([ring(-h, R * 0.8), ring(-h * 0.5, R * 0.97), ring(h * 0.25, R * 1.06), ring(h * 0.9, R)], (i, k) => black([1, 1.5, 1.2][(i + k) % 3]));
  for (const [y, r] of [[-h * 0.94, R * 0.86], [h * 0.8, R * 1.08]]) wood.loft([ring(y - 0.17, r * 0.98), ring(y - 0.15, r * 1.05), ring(y + 0.15, r * 1.05), ring(y + 0.17, r * 0.98)], () => black(3.2)); // hoops
  for (let i = 0; i < SIDES; i++) { const a = (i + 0.5) / SIDES * 6.2832, b = (i + 1) / SIDES * 6.2832, c = (i + 1.5) / SIDES * 6.2832, p = (q, y, r) => V(Math.cos(q) * r, y, Math.sin(q) * r), up = [h * 0.64, R * 1.09], low = [-h * 0.78, R * 0.95], mid = (q) => p(q, 0.0, R * 1.12); tube(wood, [[p(a, ...up), 0.07], [mid((a + b) / 2), 0.07], [p(b, ...low), 0.07]], 4, CORD); tube(wood, [[p(b, ...low), 0.07], [mid((b + c) / 2), 0.07], [p(c, ...up), 0.07]], 4, CORD); } // the cords that pull the skin tight, in a zigzag
  top.loft([ring(h * 0.9, R * 1.02), ring(h * 1.0, R * 0.99), ring(h * 1.03, R * 0.5), ring(h * 1.0, R * 0.2)], (i) => (i === 2 ? WORN : HIDE), { capStart: false });
  for (const k of [-1, 1]) for (const z of [0.62]) { const at = V(k * R * 0.98, h * 0.84, z); tube(wood, Array.from({ length: 9 }, (_, i) => { const a = i / 8 * 6.2832; return [at.clone().add(V(k * 0.2, Math.sin(a) * 0.38, Math.cos(a) * 0.38)), 0.12]; }), 5, IRON); } // the rings the straps are tied to
  return { wood: wood.geometry(), top: top.geometry() };
}
const LONG = 2.95; // a mallet, from the fist to the middle of its head
function malletModel() { const s = new Skin(['a']); tube(s, [[V(0, -0.84, 0), 0.15], [V(0, -0.74, 0), 0.13], [V(0, 0.9, 0), 0.12], [V(0, LONG, 0), 0.1]], 6, WOOD); tube(s, [[V(0, LONG - 0.46, 0), 0.3], [V(0, LONG - 0.3, 0), 0.47], [V(0, LONG + 0.28, 0), 0.47], [V(0, LONG + 0.44, 0), 0.28]], 8, FELT); tube(s, [[V(0, LONG - 0.56, 0), 0.17], [V(0, LONG - 0.38, 0), 0.34]], 8, LEATHER); return s.geometry(); }
// The horn: the mouthpiece is at the origin, it runs out along -z and its bell turns up. GRIP is where he holds it.
const LINE = along([V(0, 0, 0), V(0, -0.15, -1.3), V(0, -0.35, -2.7), V(0, 0.35, -4.1), V(0, 1.9, -5)], 14), GRIP = LINE[7];
function hornModel() {
  const s = new Skin(['a']), r = (u) => 0.14 + 0.58 * u ** 1.7; tube(s, LINE.map((p, i) => [p, r(i / 14)]), 9, (i) => (i % 2 ? PALE : PALE2), { up: V(1, 0, 0), cap: false }); const d = dir(LINE[14].clone().sub(LINE[13])), end = LINE[14]; tube(s, [[end, 0.75], [end.clone().addScaledVector(d, 0.22), 0.98]], 9, PALE, { up: V(1, 0, 0), cap: false }); tube(s, [[end.clone().addScaledVector(d, 0.24), 0.84], [end.clone().addScaledVector(d, -0.3), 0.45]], 9, black(1), { up: V(1, 0, 0) });
  for (const i of [3, 10]) { const e = dir(LINE[i + 1].clone().sub(LINE[i - 1])), q = r(i / 14); tube(s, [-0.2, -0.16, 0.16, 0.2].map((x, m) => [LINE[i].clone().addScaledVector(e, x), q * (m % 3 ? 1.22 : 1.02) + 0.03]), 9, black(1.5), { up: V(1, 0, 0) }); } // black bands
  tube(s, [[V(0, 0.03, 0.12), 0.24], [V(0, 0, -0.12), 0.15]], 8, black(1.6), { up: V(1, 0, 0) }); return s.geometry();
}
// A strap from one point to another.
const strap = (s, a, b, wide, face) => { const d = dir(b.clone().sub(a)), x = dir(d.clone().cross(face)).multiplyScalar(wide), t = dir(face).multiplyScalar(0.07), q = (p) => ({ w: W, pts: [p.clone().sub(x).sub(t), p.clone().add(x).sub(t), p.clone().add(x).add(t), p.clone().sub(x).add(t)] }); s.loft([q(a), q(b)], () => STRAP); };

let bits = null; // what the drum breaks into, the same every time
let made = null;
function model() {
  if (made) return made; const m = buildNorse(4, wear);
  return (made = { ...m, eyes: bareEyes(m.look, spotColor), drum: drumModel(), mallet: malletModel(), horn: hornModel() });
}
// Where the drum is, from his pelvis as he stands: on his back with its skin to the back, and hanging in front with its skin up and tipped a little forward.
const BACK = { at: V(0, 1.85, 2.75), tip: 1.42 }, FRONT = { at: V(0, KIT.skin.y - 8.3 - TALL / 2, KIT.skin.z), tip: -0.42 };

export class DrummerArt extends GiantArt {
  constructor(scene, id = 0) {
    const m = model(); super(scene, id, true, m); const ice = (g, to) => { const q = new THREE.Mesh(g, this.material); q.castShadow = q.receiveShadow = true; to.add(q); return q; }, P = (x, y, z) => m.bind.pelvis.clone().add(V(x, y, z));
    this.drum = this.body.attach('chest', new THREE.Group(), m.bind.waist.clone()); ice(m.drum.wood, this.drum); this.hide = new THREE.Mesh(m.drum.top, (this.pale = poly({ rim: 0.2 }))); this.hide.castShadow = this.hide.receiveShadow = true; this.drum.add(this.hide); this.pale.emissive = new THREE.Color(0xbfe9ff); this.pale.emissiveIntensity = 0;
    this.slings = ['back', 'front'].map((n) => { const s = new Skin(['a']), f = n === 'front' ? FRONT : BACK, rim = (x, z) => V(x, TALL * 0.4, z).applyAxisAngle(V(1, 0, 0), f.tip).add(f.at).add(m.bind.pelvis); for (const k of [-1, 1]) { if (n === 'front') strap(s, P(k * 1.72, 3.1, -1.95), rim(k * R * 1.05, 0.55), 0.34, V(0, 0.6, -1)); else { strap(s, P(k * 1.5, 3.7, 1.35), rim(k * 1.25, -1.5), 0.34, V(0, 1, 0.4)); } } const q = ice(s.geometry(), this.body.bones.chest); q.position.copy(this.bind.waist).negate(); return q; });
    this.mallets = Object.fromEntries(['L', 'R'].map((s) => { const q = ice(m.mallet, this.group); q.frustumCulled = false; return [s, q]; })); this.horn = ice(m.horn, this.group); this.horn.frustumCulled = false; const loop = new Skin(['a']); tube(loop, Array.from({ length: 9 }, (_, i) => [V(0, Math.sin(i / 8 * 6.2832) * 0.5 - 0.2, Math.cos(i / 8 * 6.2832) * 0.34), 0.09]), 5, LEATHER); ice(loop.geometry(), this.body.bones.pelvis).position.set(2.3, 0.35, 0.85); // what the horn hangs from
  }
  // The drum in pieces, to throw: its staves and the skin torn in four. He drops the mallets with it.
  breakDrum() {
    const h = TALL / 2, at = (q, y, r) => V(Math.cos(q) * r, y, Math.sin(q) * r), box = (a, b, lo, hi, ro, ri, color) => { const s = new Skin(['a']), face = (q) => ({ w: W, pts: [at(q, lo, ro * 0.84), at(q, hi, ro), at(q, hi, ri), at(q, lo, ri * 0.84)] }); s.loft([face(a), face((a + b) / 2), face(b)], () => color); const geometry = s.geometry(), center = at((a + b) / 2, (lo + hi) / 2, (ro + ri) / 2); return { geometry, center }; };
    bits ||= [...Array.from({ length: 8 }, (_, i) => ({ ...box(i * 0.785, i * 0.785 + 0.74, -h, h * 0.9, R * 1.05, R * 0.86, black([1, 1.5, 1.2][i % 3])), r: 1.3 })), ...Array.from({ length: 4 }, (_, i) => ({ ...box(i * 1.571, i * 1.571 + 1.5, h * 0.92, h, R, R * 0.12, HIDE), r: 1, skin: true }))];
    this.group.updateMatrixWorld(true); const m = this.drum.matrixWorld.clone(); this.drum.visible = this.slings[0].visible = this.slings[1].visible = this.mallets.L.visible = this.mallets.R.visible = false;
    return bits.map((b) => ({ geometry: b.geometry, material: b.skin ? this.pale : this.material, matrix: m, center: b.center.clone().applyMatrix4(m), r: b.r }));
  }
  // Turns a fist about its wrist so that a stick pointing along `d` lies in it, palm down. `k`: how far, 0 to 1.
  grasp(s, d, k) {
    const B = this.body.bones, m = this.bind['palm' + s], H = B['hand' + s].matrix, at = V(), q = new THREE.Quaternion(), size = V(); H.decompose(at, q, size);
    const row0 = dir(V(0, 0, -1).addScaledVector(m.d, m.d.z)), palm0 = m.out.clone().negate(), flip = row0.clone().cross(m.d).dot(palm0) < 0 ? -1 : 1, basis = (row, palm) => new THREE.Matrix4().makeBasis(row, palm, row.clone().cross(palm));
    const palm = dir(V(0, -1, 0).addScaledVector(d, d.y)), to = new THREE.Quaternion().setFromRotationMatrix(basis(d, palm.multiplyScalar(flip)).multiply(basis(row0, row0.clone().cross(m.d)).transpose())), back = H.clone().invert();
    H.compose(at, q.slerp(to, k), size); for (let i = 0; i < 4; i++) for (const n of 'ab') B[`digit${s}${i}${n}`].matrix.premultiply(back).premultiply(H);
  }
  place(t) {
    const B = this.body.bones, bind = this.bind, k = smooth(t.front), a = Math.PI * k, tip = lerp(BACK.tip, FRONT.tip, k), r = lerp(BACK.at.z, -FRONT.at.z, k), y = lerp(BACK.at.y, FRONT.at.y, k);
    this.drum.visible = t.drum; if (t.drum) { const way = Math.cos(a), x = -Math.sin(a) * 3.4; this.drum.position.set(x, y, way * r).add(bind.pelvis).sub(bind.waist); this.drum.rotation.set(tip, 0, 0); } this.slings[0].visible = t.drum && k < 0.25; this.slings[1].visible = t.drum && k > 0.75;
    this.pale.emissiveIntensity = 0.9 * t.lit; this.group.updateMatrixWorld(true);
    const out = (b, v) => v.applyMatrix4(B[b].matrix), fist = (s) => { const m = bind['palm' + s], c = out('hand' + s, m.d.clone().multiplyScalar(0.55 * m.g)); for (const i of [0, 1, 2]) c.add(V().setFromMatrixPosition(B[`digit${s}${i}b`].matrix)).add(V(0, 0, 0)); return c.divideScalar(4).addScaledVector(out('hand' + s, m.out.clone().negate()).sub(out('hand' + s, V())), 0.22 * m.g); }, // the middle of a closed fist
       skin = V(0, TALL / 2, 0).applyMatrix4(this.drum.matrix).applyMatrix4(B.chest.matrix), up = V(0, 1, 0).applyQuaternion(this.drum.quaternion).transformDirection(B.chest.matrix);
    for (const s of ['L', 'R']) {
      const q = this.mallets[s], x = s === 'L' ? -1 : 1, on = t.fists[s]; q.visible = t.drum && on > 0.5 && (t.act === 'drum' || t.act === 'draw'); if (!q.visible) continue;
      // The stick lies across his palm, its butt out past the little finger and the rest on the thumb's side, and the whole fist turns with it: in over the drum and nearly flat as it lands, tilted up and in when it's raised. Palm down, like in Mike's picture.
      const far = skin.clone().add(V(x * 0.5, 0, 0)).addScaledVector(up, 0.42), high = V(-x * 0.5, 0.82, -0.28).transformDirection(B.chest.matrix), k = t.act === 'drum' ? smooth(t.arm(s)) : 1; let d = V();
      for (let i = 0; i < 3; i++) { d = dir(dir(far.clone().sub(fist(s))).multiplyScalar(1 - k).addScaledVector(high, k)); this.grasp(s, d, smooth((on - 0.2) / 0.6)); }
      q.position.copy(fist(s)); q.quaternion.setFromUnitVectors(V(0, 1, 0), d); this.gap ||= {}; this.gap[s] = q.position.clone().addScaledVector(d, LONG).sub(skin).dot(up);
    }
    // The horn hangs from his belt, and goes from there to his mouth.
    const u = smooth(t.horn), hip = out('pelvis', bind.pelvis.clone().sub(bind.pelvis).add(V(2.35, 0.5, 0.9))), down = new THREE.Quaternion().setFromUnitVectors(V(0, 0, -1), dir(V(0.22, -1, 0.25))).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 0.4));
    if (u > 0) { const hold = fist('R'), lips = V(0, 0.22, -this.model.look.head[1] * 1.12).applyMatrix4(this.skull.matrixWorld).applyMatrix4(this.group.matrixWorld.clone().invert()), fwd = dir(hold.clone().sub(lips)), upq = V(0, 1, 0), z = fwd.clone().negate(), xx = dir(upq.clone().cross(z)), yy = z.clone().cross(xx), g = dir(GRIP), turn = new THREE.Quaternion().setFromUnitVectors(g, V(0, 0, -1)), to = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xx, yy, z)).multiply(turn); hip.lerp(lips, u); down.slerp(to, u); this.reach = [hold.distanceTo(lips) - GRIP.length(), lips.toArray(), hold.toArray()]; }
    this.horn.position.copy(hip); this.horn.quaternion.copy(down); this.horn.updateMatrix(); const end = (i) => LINE[i].clone().applyMatrix4(this.horn.matrix).applyMatrix4(this.group.matrixWorld); this.bell = end(14); this.blows = dir(this.bell.clone().sub(end(13))); // where his breath comes out, and which way
  }
  update(t, alpha, dt) { super.update(t, alpha, dt); if (this.halves || this.broken) { this.horn.visible = this.mallets.L.visible = this.mallets.R.visible = false; return; } this.place(t); }
}
