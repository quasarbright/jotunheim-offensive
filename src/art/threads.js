// The magic between a queen of the dead and whoever she raises: one thin strand to each of them that waves a little, dark as the sky at night, with a soft blue edge.
// It was lightning before. Mike: "she has like kind of lasers that are confusing because they kind of look like the laser guy's lasers ... maybe it could look a little bit like wavy, wobbly or something", then "dark center thing, like a dark thread with some blue kind of, not glow, but something similar to glow around it ... but make it like a little wavy and shit, so it's like a spell". There were two or three to each, hanging wide: "tighten the thread a little bit and only do 1 thread per enemy" (2027-01-01), which also keeps them off her.
import { THREE, V } from '../math.js';

const SEG = 44, DARK = new THREE.Color(0.012, 0.014, 0.05), BLUE = new THREE.Color(0.1, 0.42, 1.25), SIDE = V(), WAY = V(), A = V(), B = V(), P = V(), Q = V(), ACROSS = V();
const ROWS = [[-3.6, 0], [-1.1, 0.75], [1.1, 0.75], [3.6, 0]], CORE = [[-1, 1], [1, 1]]; // across a strand: how far out, and how solid
// One layer of it: the blue edge fades to nothing on both sides, and the dark middle is drawn over that.
function band(scene, most, rows, color, order) {
  const wide = rows.length, n = most * (SEG + 1) * wide, g = new THREE.BufferGeometry(), index = [], c = new Float32Array(n * 4); for (let k = 0; k < n; k++) c.set([color.r, color.g, color.b, 0], k * 4); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 4));
  for (let s = 0; s < most; s++) for (let i = 0; i < SEG; i++) for (let r = 0; r < wide - 1; r++) { const k = (s * (SEG + 1) + i) * wide + r; index.push(k, k + 1, k + wide, k + 1, k + wide + 1, k + wide); } g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })); mesh.frustumCulled = mesh.visible = false; mesh.renderOrder = order; scene.add(mesh); return { mesh, rows, each: SEG * (wide - 1) * 6 };
}
export class Threads {
  constructor(scene, most = 3) { this.scene = scene; this.most = most; this.t = 0; this.last = []; this.bands = [band(scene, most, ROWS, BLUE, 4), band(scene, most, CORE, DARK, 5)]; }
  // A strand goes on from where it was: whoever gets up turns from a heap into a giant, and for a moment he's neither. So each new one takes over the nearest old one and eases the rest of the way, and one that's no longer wanted fades.
  eased(dt, all) {
    const keep = Math.exp(-7 * dt), old = this.last, mine = all.map((o) => old.find((q) => q.who && q.who === o.who)); for (const q of mine) if (q) q.taken = true;
    const now = all.map((o, i) => { let q = mine[i]; const off = V(); if (q) off.copy(q.off).multiplyScalar(keep); else { q = old.filter((x) => !x.taken && x.b.distanceTo(o.b) < 9).sort((x, y) => x.b.distanceTo(o.b) - y.b.distanceTo(o.b))[0]; if (q) { q.taken = true; off.copy(q.b).sub(o.b); } } return { ...o, off, b: o.b.clone().add(off), on: q ? o.on + (q.on - o.on) * keep : o.on * (1 - keep)}; });
    return (this.last = [...now, ...old.filter((q) => !q.taken && q.on > 0.03).map((q) => ({ ...q, on: q.on * keep}))]);
  }
  // `all`: what goes where, { who, a, b, on }, from her to them, and how strong it is, 0 to 1, or null to end them all at once. `loose`: when she raises several at once, calmer ones that come out of her hand side by side, or they'd be a scribble.
  update(dt, all, eye) {
    this.t += dt; if (!all) this.last = []; const list = this.eased(dt, all || []).filter((o) => o.on > 0.01).slice(0, this.most), T = this.t; for (const o of this.bands) { o.mesh.visible = list.length > 0; o.mesh.geometry.setDrawRange(0, list.length * o.each); } if (!list.length) return; let k = 0;
    list.forEach(({ a, b, on, loose = false }, n) => { const far = a.distanceTo(b), turns = loose ? Math.max(1, far / 24) : Math.max(1.5, far / 11); WAY.copy(b).sub(a).normalize(); SIDE.set(-WAY.z, 0, WAY.x); if (SIDE.lengthSq() < 0.01) SIDE.set(1, 0, 0); SIDE.normalize(); ACROSS.crossVectors(SIDE, WAY);
      const near = P.copy(a).lerp(b, 0.5).distanceTo(eye), fat = Math.max(1, Math.min(2.2, near / 45)), off = n * 1.3;
      const at = (u, to) => { const free = Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.7, w = free * (loose ? u : 1) * Math.min(0.9, far * 0.04), x = u * turns * 6.283 - T * 4.2 + off; return to.copy(a).lerp(b, u).addScaledVector(SIDE, w * (Math.sin(x) + 0.35 * Math.sin(x * 2.3 + T * 2.7))).addScaledVector(ACROSS, w * 0.8 * Math.cos(x * 0.8 + off)).setY(to.y + free * far * 0.018 * Math.sin(T * 1.7 + off)); };
      for (let i = 0; i <= SEG; i++, k++) {
        const u = i / SEG; at(u, P); at(Math.min(1, u + 0.01), A); at(Math.max(0, u - 0.01), B); A.sub(B); Q.copy(eye).sub(P).cross(A).normalize(); const flow = 0.5 + 0.5 * Math.sin(u * 9 - T * 6 + off * 2), wide = (0.1 + 0.08 * flow) * (0.5 + 0.5 * on) * fat * Math.min(1, 0.25 + 6 * Math.min(u, 1 - u));
        for (const { mesh, rows } of this.bands) { const { position: pos, color } = mesh.geometry.attributes; rows.forEach(([out, solid], r) => { const q = k * rows.length + r, w = wide * out; pos.setXYZ(q, P.x + Q.x * w, P.y + Q.y * w, P.z + Q.z * w); color.setW(q, Math.min(1, on * 1.4) /* a weaker one is thinner, not paler, or it's a gray ribbon on the snow */ * solid * (0.88 + 0.12 * flow)); }); }
      }
    });
    for (const { mesh } of this.bands) mesh.geometry.attributes.position.needsUpdate = mesh.geometry.attributes.color.needsUpdate = true;
  }
  dispose() { for (const { mesh } of this.bands) { this.scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); } }
}
