// The snow a giant climbs out of: it swells into a mound that cracks into slabs, each hand knocks some loose, the head throws the rest,
// and they lie round a rough hole for a while before the hole fills in. Everything is worked out from how long ago it began, so it never drifts from the giant.
import { THREE, V, rng, clamp01, lerp } from '../math.js';
import { RISE } from './falls.js';
import { poly } from './look.js';

const smooth = (x) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
const RINGS = [0, 1.5, 2.9, 4.1], PER = [5, 9, 11], HIGH = 1.55, STAYS = 16; // how wide the rings of slabs are, how many are in each, how high it swells, and how many seconds the hole stays
const [SNOW, SHADE, DEEP] = [0xf4f8ff, 0x9fbce0, 0x24466f].map((c) => new THREE.Color(c));
const dome = (r) => HIGH * Math.max(0, 1 - (r / 4.25) ** 2) ** 1.2;

export class Burrow {
  constructor(scene, giant) {
    const r = rng(giant.id * 7 + 3); this.scene = scene; this.giant = giant; this.age = 0; this.group = new THREE.Group(); this.group.position.copy(giant.pos); this.group.rotation.y = giant.yaw; scene.add(this.group); this.mat = poly({ rim: 0, near: true }); this.mat.userData.near.value = 2.4; // a slab flying past the lens would hide everything
    // Corners are shared, so the slabs fit together until something moves them.
    const cuts = PER.map((n) => { const off = r() * 6.28; return Array.from({ length: n }, (_, i) => off + (i + (r() - 0.5) * 0.45) / n * 6.2832); }), out = RINGS.map((q, i) => (a) => (i === 3 ? q * (1 + 0.09 * Math.sin(a * 5 + 1) + 0.06 * Math.sin(a * 9)) : q * (1 + 0.1 * Math.sin(a * 3 + i * 2))));
    this.slabs = [];
    PER.forEach((n, ring) => cuts[ring].forEach((a, i) => {
      const b = cuts[ring][(i + 1) % n] + (i === n - 1 ? 6.2832 : 0), mid = (a + b) / 2, rim = [[ring, a], [ring, mid], [ring, b], [ring + 1, b], [ring + 1, mid], [ring + 1, a]].filter(([k], j) => k || j === 0), top = rim.map(([k, q]) => { const d = out[k](q); return V(Math.sin(q) * d, dome(d), Math.cos(q) * d); });
      const at = top.reduce((s, v) => s.add(v), V()).divideScalar(top.length), pos = [], col = [], thick = 0.45 + r() * 0.35, low = top.map((v) => v.clone().lerp(at, 0.14).add(V(0, -thick, 0))), tri = (c, ...v) => v.forEach((q) => { pos.push(q.x - at.x, q.y - at.y, q.z - at.z); col.push(c.r, c.g, c.b); }), crown = at.clone().add(V(0, 0.06, 0)), foot = at.clone().add(V(0, -thick, 0));
      top.forEach((v, j) => { const w = top[(j + 1) % top.length], x = low[j], y = low[(j + 1) % top.length]; tri(SNOW, crown, w, v); tri(SHADE, v, w, y); tri(SHADE, v, y, x); tri(SHADE, foot, x, y); });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, this.mat); m.castShadow = m.receiveShadow = true; this.group.add(m);
      // Which one breaks it loose: the hand on its side for the front ones, the head for the rest. Then where it comes to lie.
      const x = Math.sin(mid), z = Math.cos(mid), d = Math.hypot(at.x, at.z), front = Math.hypot(Math.abs(at.x) - 1.9, at.z + 2.9) < 1.7, loose = front ? (at.x > 0 ? 0.66 : 1.27) + r() * 0.05 : 1.84 + ring * 0.05 + r() * 0.08, far = ring === 2 && !front ? d + 0.35 + r() * 0.5 : (front ? 5.4 : 4.6) + r() * 2.1;
      const lies = ring === 2 && !front; this.slabs.push({ m, at, x, z, d, loose, far, up: lies ? 0.5 : front ? 0.9 + r() : 2.2 + r() * 2.6, time: lies ? 0.35 : front ? 0.42 + r() * 0.15 : 0.7 + r() * 0.3, tip: (lies ? 0.3 : 0.5) + r() * 0.5, roll: lies ? 0 : Math.round(r() * 2) * Math.PI, lean: V(z, 0, -x), r: r(), thick });
    }));
    // The dark of the hole under it, darkest in the middle.
    { const n = 22, pos = [], col = [], p = (i) => { const a = i / n * 6.2832, d = 3.5 * (1 + 0.1 * Math.sin(a * 5 + 1) + 0.09 * Math.sin(a * 8)); return V(Math.sin(a) * d, 0, Math.cos(a) * d); }; for (let i = 0; i < n; i++) for (const [v, c] of [[V(), DEEP], [p(i), SHADE], [p(i + 1), SHADE]]) { pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); this.hole = new THREE.Mesh(g, this.mat); this.hole.receiveShadow = true; this.group.add(this.hole); }
    this.pose(0);
  }
  // t: seconds since the snow first moved.
  pose(t) {
    const swell = smooth(t / 0.62) * (1 + 0.05 * Math.sin(t * 38) * clamp01(t / 0.2)), sink = smooth((t - RISE.time - STAYS + 4) / 4); this.hole.visible = t > 0.35; this.hole.position.y = 0.07 - 0.12 * sink; this.hole.scale.setScalar(lerp(0.4, 1, smooth((t - 0.35) / 1.4)) * (1 - 0.35 * sink));
    for (const s of this.slabs) {
      const k = clamp01((t - s.loose) / s.time), crack = smooth((t - 0.15) / 0.5) * (1 - s.d / 5), shove = t > 0.68 ? 0.12 * Math.max(0, 1 - Math.abs(t - 0.72) * 6) + 0.12 * Math.max(0, 1 - Math.abs(t - 1.3) * 6) : 0, m = s.m; // before it goes, it tilts out a little and the cracks open round it
      const d0 = s.d + crack * 0.22, y0 = s.at.y * swell + 0.03 - (1 - swell) * 0.05 + crack * 0.1 * s.r + shove, d = lerp(d0, s.far, 1 - (1 - k) ** 1.5), rest = 0.16 + s.thick * 0.3; let y = lerp(y0, rest, k * k) + 4 * s.up * k * (1 - k);
      m.position.set(s.x * d, y - sink * 1.4, s.z * d); m.quaternion.setFromAxisAngle(s.lean, crack * 0.16 + k * s.tip + s.roll * (k < 1 ? k : 1));
    }
  }
  get stays() { return this.age < RISE.time + STAYS; }
  update(dt) { this.age = this.giant.downAs === 'snow' && !this.giant.dead ? this.giant.t : this.age + dt; this.pose(this.age); }
  dispose() { this.scene.remove(this.group); this.group.children.forEach((m) => m.geometry.dispose()); this.mat.dispose(); }
}
