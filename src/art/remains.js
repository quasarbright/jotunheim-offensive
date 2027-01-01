// What's left of the dead while somebody who can raise them is about: a low heap of ice where each of them fell. As she raises one, his pieces lift off the snow and find their places, till he stands there.
import { THREE, V, clamp01, rng } from '../math.js';
import { restPose, solvePose } from '../giant.js';
import { GRAND, TETHER } from '../config.js';

const EACH = 46, LIMBS = [['pelvis', 'waist', 8, 1.15], ['waist', 'chest', 8, 1.2], ['neck', 'headTop', 6, 0.9], ...['L', 'R'].flatMap((s) => [['shoulder' + s, 'elbow' + s, 3, 0.65], ['elbow' + s, 'wrist' + s, 3, 0.6], ['hip' + s, 'knee' + s, 3, 0.85], ['knee' + s, 'ankle' + s, 3, 0.75]])];
// What the pieces of each kind come together as: how big, and how high up. A giant builds himself on the spot, and the rest gather into a whirl where they'll turn up.
const AS = { hex: [0.3, 1], ride: [0.5, 1], grand: [0.8, 1], wolf: [0.4, 0], starer: [0.5, 0] }, GOES = { hex: 1.3, ride: 0.45, grand: 1.6, wolf: 0.4, starer: 1.1, giant: 0.4, warrior: 0.4 }; // and how long it takes to melt away as they turn up (s)
const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
export class Remains {
  constructor(scene) {
    const r = rng(5), j = solvePose(restPose()); this.lumps = LIMBS.flatMap(([a, b, n, wide]) => Array.from({ length: n }, (_, i) => { const way = r() * 6.283, far = 0.6 + 3.6 * Math.sqrt(r()); const on = j[a].clone().lerp(j[b], (i + 0.5) / n); return { on, up: j[a].clone().lerp(j[b], (i + 0.5) / n).add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(wide)), down: V(Math.cos(way) * far, 0.15 + 0.5 * r() * (1 - far / 5), Math.sin(way) * far), size: V(wide * (0.6 + 0.4 * r()), wide * (0.6 + 0.4 * r()), wide * (0.6 + 0.4 * r())), turn: new THREE.Quaternion().setFromAxisAngle(V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), r() * 6), late: r() }; }));
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x7fb4d6, emissive: 0x16364c, flatShading: true }), EACH * (GRAND.keeps + GRAND.most)); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.count = 0; scene.add(this.mesh); this.shown = 0; this.up = new Map(); // who's being raised, and once they're up, how long ago
  }
  update(game, dt) {
    const all = game.giants.filter((t) => t.magic?.raises && !t.dead), by = all.length, who = (g) => all.find((t) => t.group.includes(g) || g.by === t), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0); this.shown = clamp01(this.shown + (by ? dt : -dt) / 0.8); let n = 0; this.mesh.visible = this.shown > 0; if (!this.shown) { this.mesh.count = 0; return; }
    for (const g of [...all.flatMap((t) => t.group), ...game.graves.filter((o) => o.by)]) if (GOES[g.what]) this.up.set(g, 0); for (const [g, t] of this.up) if (game.graves.includes(g)) { if (!who(g)) this.up.delete(g); } else if (t + dt > GOES[g.what]) this.up.delete(g); else this.up.set(g, t + dt);
    for (const g of [...game.graves.slice(0, GRAND.keeps), ...this.up.keys()].filter((g, i, all) => all.indexOf(g) === i).slice(0, GRAND.keeps + GRAND.most)) {
      const left = this.up.has(g) && !game.graves.includes(g) ? 1 - this.up.get(g) / GOES[g.what] : 1;
      const k = left < 1 ? 1 : g.by ? 1 - Math.max(0, g.again) / TETHER.again : who(g)?.raising || 0; q.setFromAxisAngle(up, g.yaw); const shake = g.by && left === 1 ? 0.35 * clamp01(1 - g.again / TETHER.stirs) : 0; const small = this.shown * clamp01(g.left / 3) * smooth(left), [big, up1] = AS[g.what] || [1, 0];
      for (const l of this.lumps) { const u = smooth(k * 1.35 - 0.35 * l.late), tight = smooth((k - 0.86) / 0.14), up2 = l.up.clone().lerp(l.on, 0.8 * tight) /* at the end they pull in on his bones, so he comes out of them and not in front of them */, at = l.down.clone().lerp(up2.multiplyScalar(big).setY(up2.y + up1 * (g.high || 0)), u); if (u > 0 && u < 1) { const a = (1 - u) * 5 + l.late * 6, w = 2.2 * Math.sin(Math.PI * u); at.x += Math.cos(a) * w; at.z += Math.sin(a) * w; } if (shake) { at.x += shake * Math.sin(g.again * 70 + l.late * 40); at.z += shake * Math.cos(g.again * 83 + l.late * 55); } at.applyQuaternion(q).add(g.at); this.mesh.setMatrixAt(n++, m.compose(at, q.clone().multiply(l.turn), l.size.clone().multiplyScalar(Math.max(1e-3, small * (0.62 + 0.38 * u + 0.8 * tight))))); }
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true;
  }
}
