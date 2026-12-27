// The south gate as Ymir breaks through it: a stretch of the great wall comes out of the town's meshes, splintered stumps stand where it stood, and the logs fly into the main street, roll to a stop and sink away in the snow. The hole stays until the next run.
import { THREE, V, clamp01, rng } from '../math.js';
import { KING } from '../config.js';
import { WALL_HEIGHT as H } from '../layout.js';
import { DEEP } from './snow.js';

const SIDE = 6, FALL = 24, REST = 7, SINK = 2.5, OUT = 210, WOOD = [0x6e4a3c, 0x85583f, 0x986a48], PALE = 0xd9b483, SNOW = 0xf1f5ff;
// A broken log from `a` to `b`, r thick, each end torn into long pale splinters.
function broken(out, a, b, r, color, rand, ends = [1, 1]) {
  const way = b.clone().sub(a), l = way.length(); way.normalize(); const u = V(way.y, way.z, way.x).cross(way).normalize(), v = way.clone().cross(u), at = (i, k, q) => { const t = i / SIDE * 6.2832; return a.clone().addScaledVector(way, k * l).addScaledVector(u, Math.cos(t) * r * q).addScaledVector(v, Math.sin(t) * r * q); };
  const tri = (p, c) => { for (const q of p) { out.pos.push(q.x, q.y, q.z); out.col.push(c.r, c.g, c.b); } }, dark = new THREE.Color(color), pale = new THREE.Color(PALE);
  for (let i = 0; i < SIDE; i++) { const A = at(i, 0, 1), B = at(i + 1, 0, 1), C = at(i + 1, 1, 1), D = at(i, 1, 1), c = dark.clone().multiplyScalar(0.85 + 0.3 * rand()); tri([A, B, C], c); tri([A, C, D], c); }
  for (const [e, k, s] of [[0, 0, -1], [1, 1, 1]]) if (ends[e]) for (let i = 0; i < SIDE; i++) { // a spike on each side, and the pale heart of it between them
    const A = at(i, k, 1), B = at(i + 1, k, 1), T = at(i + 0.5, k, 0.8).addScaledVector(way, s * r * (0.7 + 2.6 * rand() ** 2)), M = at(0, k, 0).addScaledVector(way, s * r * 0.3), q = (p) => (s > 0 ? p : [p[1], p[0], p[2]]); tri(q([A, B, T]), dark); tri(q([A, T, M]), pale); tri(q([T, B, M]), pale); }
}
const mesh = (o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.col, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; return m; };
const FLAT = new THREE.Matrix4();
const inHole = (x, y, z) => Math.abs(x) < KING.hole && z > OUT - 14 && z < OUT + 9 && y < H + 8;

export class Breach {
  constructor(scene, town, wounds) { Object.assign(this, { scene, town, wounds }); this.cut = null; this.open = false; this.logs = []; }
  // Which triangles of the town are in the hole. Worked out once, a little before it's needed.
  find() {
    if (this.cut) return; this.cut = []; const gate = this.town.getObjectByName('gate'); if (!gate) return;
    { const I = gate.geometry.index, P = gate.geometry.attributes.position; for (const [from, to] of gate.userData.pieces) { let lo = 1e9, hi = -1e9; for (let i = from; i < to; i++) { const x = P.getX(I.getX(i)); lo = Math.min(lo, x); hi = Math.max(hi, x); } if (Math.abs(lo + hi) / 2 < KING.hole) this.cut.push({ mesh: gate, from, to }); } }
    const tops = []; this.scene.traverse((m) => { if (m.isMesh && !m.isSkinnedMesh && m.parent !== this.town && m.geometry.index?.count < 3000 && !m.geometry.morphAttributes.position && m.matrixWorld.equals(FLAT)) tops.push(m); });
    for (const m of [...this.town.children, ...tops]) { // the rail along the top belongs to the big mesh, and the snow on it is one of its own
      if (m === gate || !m.isMesh || m.isInstancedMesh || !m.geometry.index) continue; const I = m.geometry.index, P = m.geometry.attributes.position; let run = null;
      for (let i = 0; i < I.count; i += 3) { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { const v = I.getX(i + k); x += P.getX(v) / 3; y += P.getY(v) / 3; z += P.getZ(v) / 3; } if (y > H - 3 && inHole(x, y, z)) { if (run) run.to = i + 3; else this.cut.push(run = { mesh: m, from: i, to: i + 3 }); } else run = null; }
    }
    this.fires = this.town.getObjectByName('flames')?.userData.spots.filter((o) => o.y > H - 3 && inHole(o.x, o.y, o.z)).map((o) => ({ o, s: o.s })) || [];
  }
  show(on) { for (const c of this.cut) { const I = c.mesh.geometry.index; c.was ||= I.array.slice(c.from, c.to); if (on) I.array.set(c.was, c.from); else I.array.fill(c.was[0], c.from, c.to); I.addUpdateRange(c.from, c.to - c.from); I.needsUpdate = true; } for (const { o, s } of this.fires) o.s = on ? s : 0; }
  // What's left standing: tall splintered logs up both sides, low ones across, and the ends of the rail along the top.
  build() {
    if (this.left) return; const rand = rng(5), o = { pos: [], col: [] }, wood = () => WOOD[Math.floor(rand() * WOOD.length)], pick = (a, b) => a + (b - a) * rand();
    for (const z of [204.9, OUT + 3.2]) for (const e of [-1, 1]) for (const [x, h] of [[18.6, 38], [17.3, 25], [16, 14], [14.7, 7]]) broken(o, V(e * x, 0, z + pick(-0.3, 0.3)), V(e * (x + pick(-0.4, 0.4)), h * pick(0.75, 1.25), z + pick(-0.4, 0.4)), pick(1, 1.35), wood(), rand, [0, 1]);
    for (let x = -12.6; x < 13; x += 1.9) if (rand() < 0.75) broken(o, V(x, 0, OUT + 3.4), V(x + pick(-0.5, 0.5), pick(0.4, 1.9), OUT + pick(2.6, 4.2)), pick(0.7, 1.1), wood(), rand, [0, 1]);
    for (const e of [-1, 1]) for (const [y, l] of [[H - 0.6, 4.5], [H - 4, 1.6], [H - 9, 3], [H - 14, 1.2], [33, 3.6], [29, 1.4], [25, 2.6], [21, 1.6], [17, 3], [12, 2]]) for (const z of [OUT - 5.6, OUT - 1]) { const r = pick(0.6, 1.3); broken(o, V(e * 21.5, y - pick(0, 3), z), V(e * (20.6 - l * pick(0.5, 1.3)), y + pick(-2, 2.5), z + pick(-0.6, 0.6)), r, wood(), rand, [0, 1]); } // and torn boards sticking out all the way up, so no edge of it is straight
    const c = new THREE.Color(SNOW); for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const m = V(e * pick(12.5, 18), pick(0.8, 2.2), OUT + pick(-6, 6)), r = pick(2, 3.6), P = (k) => V(m.x + Math.cos(-k) * r, 0, m.z + Math.sin(-k) * r); for (let k = 0; k < 7; k++) for (const q of [P(k / 7 * 6.2832), P((k + 1) / 7 * 6.2832), m]) { o.pos.push(q.x, q.y, q.z); o.col.push(c.r, c.g, c.b); } } // snow heaped at the foot of it
    this.left = mesh(o);
  }
  burst(game) {
    const rand = rng(9), pick = (a, b) => a + (b - a) * rand(); this.drop();
    for (let i = 0; i < 46; i++) { // from the middle out, the low ones first and hardest
      const x = pick(-15, 15), y = pick(2, 44), long = i % 4 !== 3, l = long ? pick(5, 11) : pick(1.5, 3.5), r = long ? pick(0.6, 1.1) : pick(0.3, 0.6), o = { pos: [], col: [] }; broken(o, V(0, -l / 2, 0), V(0, l / 2, 0), r, WOOD[i % 3], rand); const m = mesh(o), k = 1 - Math.abs(x) / 24;
      m.position.set(x, y, OUT - 4); m.quaternion.setFromAxisAngle(V(rand() - 0.5, 0, rand() - 0.5).normalize(), pick(0, 0.5)); this.scene.add(m); this.logs.push({ m, v: V(x * pick(0.2, 1.1), pick(2, 15), -pick(10, 30) * k), axis: V(pick(0.5, 1), pick(-0.4, 0.4), pick(-0.5, 0.5)).normalize(), spin: -pick(1, 5), r, l, age: 0, down: 0 });
    }
    const w = this.wounds; for (const [x, y, n, r] of [[0, 1, 60, 9], [-11, 1, 36, 5], [11, 1, 36, 5]]) { w.snow(V(x, y, OUT - 6), n, r); w.ring(V(x, 0, OUT - 6), r * 3, 0.8); }
  }
  drop() { for (const o of this.logs) { this.scene.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); } this.logs = []; }
  update(game, dt) {
    const s = game.siege, hole = !!s?.hole; if (s?.stage === 'coming') { this.find(); this.build(); }
    if (hole !== this.open) { this.open = hole; this.find(); this.build(); this.show(!hole); if (hole) { this.scene.add(this.left); if (s.stage === 'here' && s.t < 0.3) this.burst(game); } else { this.scene.remove(this.left); this.drop(); } }
    for (const o of this.logs) {
      o.age += dt; const p = o.m.position; if (!o.still) {
        o.v.y -= FALL * dt; p.addScaledVector(o.v, dt); o.m.rotateOnWorldAxis(o.axis, o.spin * dt); const tilt = Math.abs(V(0, 1, 0).applyQuaternion(o.m.quaternion).y), low = DEEP + o.r * 0.7 + tilt * o.l / 2;
        if (p.y < low) { // it hits the snow, tips over flat and slides to a stop
          p.y = low; if (o.v.y < -6) this.wounds.snow(p.clone().setY(0.4), 7, 1.6 + o.r); o.v.y = o.v.y < -9 ? -o.v.y * 0.22 : 0; const k = Math.exp(-dt * 2.4); o.v.x *= k; o.v.z *= k; o.spin *= Math.exp(-dt * 1.5); o.down += dt;
          if (tilt > 0.05) { const lay = V(0, 1, 0).applyQuaternion(o.m.quaternion), flat = lay.clone().setY(0); if (flat.lengthSq() < 0.01) flat.set(0, 0, -1); flat.normalize(); o.m.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(lay, lay.clone().lerp(flat, clamp01(dt * 5)).normalize())); } else if (o.v.lengthSq() < 0.6) o.still = true;
        }
      }
      if (o.age > REST) { p.y -= dt * (o.r * 2 + 1) / SINK; if (o.age > REST + SINK) { this.scene.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); o.gone = true; } }
    }
    if (this.logs.some((o) => o.gone)) this.logs = this.logs.filter((o) => !o.gone);
  }
}
