// The magic between a queen of the dead and whoever she raises: loose strands that wave about each other, like the northern lights, in a green nothing else in the game has.
// It was lightning before. Mike: "she has like kind of lasers that are confusing because they kind of look like the laser guy's lasers ... maybe it could look a little bit like wavy, wobbly or something".
import { THREE, V } from '../math.js';

const STRANDS = 3, SEG = 44, GREEN = new THREE.Color(0.16, 1.15, 0.62), PALE = new THREE.Color(0.55, 1.35, 1.0), SIDE = V(), WAY = V(), A = V(), B = V(), P = V(), Q = V(), ACROSS = V();
export class Threads {
  constructor(scene, most = 3) {
    this.scene = scene; this.most = most; this.t = 0; const n = most * STRANDS * (SEG + 1) * 2, g = this.geometry = new THREE.BufferGeometry(), index = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    for (let s = 0; s < most * STRANDS; s++) for (let i = 0; i < SEG; i++) { const k = (s * (SEG + 1) + i) * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } g.setIndex(index);
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }); m.userData.shine = true; this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = 4; scene.add(this.mesh);
  }
  // `all`: what goes where, { a, b, on }, from her to them, and how strong it is, 0 to 1.
  update(dt, all, eye) {
    this.t += dt; const list = all.filter((o) => o.on > 0.01).slice(0, this.most), { position: pos, color } = this.geometry.attributes, T = this.t; this.mesh.visible = list.length > 0; this.geometry.setDrawRange(0, list.length * STRANDS * SEG * 6); let k = 0;
    list.forEach(({ a, b, on }, n) => { const far = a.distanceTo(b), turns = Math.max(1.5, far / 11); WAY.copy(b).sub(a).normalize(); SIDE.set(-WAY.z, 0, WAY.x); if (SIDE.lengthSq() < 0.01) SIDE.set(1, 0, 0); SIDE.normalize(); ACROSS.crossVectors(SIDE, WAY);
      for (let s = 0; s < STRANDS; s++) {
        const off = s * 2.094 + n * 1.3, at = (u, to) => { const free = Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.7, w = free * Math.min(2.6, far * 0.11), x = u * turns * 6.283 - T * 4.2 + off; return to.copy(a).lerp(b, u).addScaledVector(SIDE, w * (Math.sin(x) + 0.35 * Math.sin(x * 2.3 + T * 2.7))).addScaledVector(ACROSS, w * 0.8 * Math.cos(x * 0.8 + off)).setY(to.y + free * far * 0.05 * Math.sin(T * 1.7 + off)); };
        for (let i = 0; i <= SEG; i++, k++) {
          const u = i / SEG; at(u, P); at(Math.min(1, u + 0.01), A); at(Math.max(0, u - 0.01), B); A.sub(B); Q.copy(eye).sub(P).cross(A).normalize(); const flow = 0.5 + 0.5 * Math.sin(u * 9 - T * 6 + off * 2), wide = (0.1 + 0.16 * flow) * (0.5 + 0.5 * on) * Math.max(1, P.distanceTo(eye) / 45) * Math.min(1, 0.25 + 6 * Math.min(u, 1 - u));
          for (const way of [1, -1]) { const q = k * 2 + (way < 0 ? 1 : 0); pos.setXYZ(q, P.x + Q.x * wide * way, P.y + Q.y * wide * way, P.z + Q.z * wide * way); const c = s ? GREEN : PALE; color.setXYZW(q, c.r, c.g, c.b, on * (0.45 + 0.55 * flow)); }
        }
      } });
    pos.needsUpdate = color.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.mesh); this.geometry.dispose(); this.mesh.material.dispose(); }
}
