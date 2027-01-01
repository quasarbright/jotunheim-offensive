// The magic between a queen of the dead and whoever she raises: loose strands that wave about each other, dark as the sky at night, with a soft blue edge.
// It was lightning before. Mike: "she has like kind of lasers that are confusing because they kind of look like the laser guy's lasers ... maybe it could look a little bit like wavy, wobbly or something", then "dark center thing, like a dark thread with some blue kind of, not glow, but something similar to glow around it ... but make it like a little wavy and shit, so it's like a spell".
import { THREE, V } from '../math.js';

const STRANDS = 3, SEG = 44, DARK = new THREE.Color(0.012, 0.014, 0.05), BLUE = new THREE.Color(0.1, 0.42, 1.25), SIDE = V(), WAY = V(), A = V(), B = V(), P = V(), Q = V(), ACROSS = V();
const ROWS = [[-3.6, 0], [-1.1, 0.75], [1.1, 0.75], [3.6, 0]], CORE = [[-1, 1], [1, 1]]; // across a strand: how far out, and how solid
// One layer of it: the blue edge fades to nothing on both sides, and the dark middle is drawn over that.
function band(scene, most, rows, color, order) {
  const wide = rows.length, n = most * STRANDS * (SEG + 1) * wide, g = new THREE.BufferGeometry(), index = [], c = new Float32Array(n * 4); for (let k = 0; k < n; k++) c.set([color.r, color.g, color.b, 0], k * 4); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 4));
  for (let s = 0; s < most * STRANDS; s++) for (let i = 0; i < SEG; i++) for (let r = 0; r < wide - 1; r++) { const k = (s * (SEG + 1) + i) * wide + r; index.push(k, k + 1, k + wide, k + 1, k + wide + 1, k + wide); } g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })); mesh.frustumCulled = mesh.visible = false; mesh.renderOrder = order; scene.add(mesh); return { mesh, rows, each: STRANDS * SEG * (wide - 1) * 6 };
}
export class Threads {
  constructor(scene, most = 3) { this.scene = scene; this.most = most; this.t = 0; this.bands = [band(scene, most, ROWS, BLUE, 4), band(scene, most, CORE, DARK, 5)]; }
  // `all`: what goes where, { a, b, on }, from her to them, and how strong it is, 0 to 1. `thin`: fewer and finer, for those who just walk about with her, or from far off she's lost in a tangle. `loose`: when she raises several at once, calmer ones that come out of her hand side by side, or they'd be a scribble.
  update(dt, all, eye) {
    this.t += dt; const list = all.filter((o) => o.on > 0.01).slice(0, this.most), T = this.t; for (const o of this.bands) { o.mesh.visible = list.length > 0; o.mesh.geometry.setDrawRange(0, list.length * o.each); } if (!list.length) return; let k = 0;
    list.forEach(({ a, b, on, thin = false, loose = false }, n) => { const far = a.distanceTo(b), turns = loose ? Math.max(1, far / 24) : Math.max(1.5, far / 11); WAY.copy(b).sub(a).normalize(); SIDE.set(-WAY.z, 0, WAY.x); if (SIDE.lengthSq() < 0.01) SIDE.set(1, 0, 0); SIDE.normalize(); ACROSS.crossVectors(SIDE, WAY);
      const many = thin || loose ? 2 : STRANDS, near = P.copy(a).lerp(b, 0.5).distanceTo(eye), fat = Math.max(1, Math.min(thin || loose ? 2 : 4, near / 45)); for (let s = 0; s < STRANDS; s++) {
        const off = s * 2.094 + n * 1.3, at = (u, to) => { const free = Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.7, w = free * (loose ? u : 1) * Math.min(loose ? 1.6 : 2.6, far * 0.11), x = u * turns * 6.283 - T * 4.2 + off; return to.copy(a).lerp(b, u).addScaledVector(SIDE, w * (Math.sin(x) + 0.35 * Math.sin(x * 2.3 + T * 2.7))).addScaledVector(ACROSS, w * 0.8 * Math.cos(x * 0.8 + off)).setY(to.y + free * far * 0.05 * Math.sin(T * 1.7 + off)); };
        for (let i = 0; i <= SEG; i++, k++) {
          const u = i / SEG; at(u, P); at(Math.min(1, u + 0.01), A); at(Math.max(0, u - 0.01), B); A.sub(B); Q.copy(eye).sub(P).cross(A).normalize(); const flow = 0.5 + 0.5 * Math.sin(u * 9 - T * 6 + off * 2), wide = (0.1 + 0.13 * flow) * (0.5 + 0.5 * on) * (s < many ? fat : 0) * Math.min(1, 0.25 + 6 * Math.min(u, 1 - u));
          for (const { mesh, rows } of this.bands) { const { position: pos, color } = mesh.geometry.attributes; rows.forEach(([out, solid], r) => { const q = k * rows.length + r, w = wide * out; pos.setXYZ(q, P.x + Q.x * w, P.y + Q.y * w, P.z + Q.z * w); color.setW(q, on * solid * (0.7 + 0.3 * flow)); }); }
        }
      } });
    for (const { mesh } of this.bands) mesh.geometry.attributes.position.needsUpdate = mesh.geometry.attributes.color.needsUpdate = true;
  }
  dispose() { for (const { mesh } of this.bands) { this.scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); } }
}
