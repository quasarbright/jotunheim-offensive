// Crooked blue lines of light that jump about: round a witch's spell, and off the axe that parries it.
import { THREE, V } from '../math.js';

export const STORM = { zap: 0.13, flick: 0.022 }; // in seconds: how long a line lasts, and how often every line changes its shape
const MOST = 1400, CORE = new THREE.Color(0xeaf6ff), HALO = new THREE.Color(0x2f86ff), rand = () => V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);

// A crooked line from a to b, in short pieces. `bow` is how far it strays.
function crooked(a, b, bow, piece = 0.45) {
  const n = Math.max(3, Math.min(20, Math.ceil(a.distanceTo(b) / piece))), out = [a.clone()]; let off = V();
  for (let i = 1; i < n; i++) { off = off.multiplyScalar(0.55).addScaledVector(rand(), bow); out.push(a.clone().lerp(b, i / n).addScaledVector(off, Math.sin(i / n * Math.PI) ** 0.5)); } out.push(b.clone()); return out;
}

export class Storm {
  constructor(scene) {
    const make = (across, more) => { const g = new THREE.BufferGeometry(), idx = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOST * across * 2 * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MOST * across * 2 * 4), 4)); for (let i = 0; i < MOST; i++) for (let j = 0; j < across - 1; j++) { const o = i * across * 2 + j; idx.push(o, o + 1, o + across, o + 1, o + across + 1, o + across); } g.setIndex(idx); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, ...more })); m.frustumCulled = false; m.visible = false; m.renderOrder = 4; scene.add(m); return m; };
    this.halo = make(3); this.core = make(2, { }); this.core.renderOrder = 5; this.bolts = []; this.wait = 0; this.n = this.m = 0;
  }
  clear() { this.bolts = []; this.halo.visible = this.core.visible = false; }
  // One line between two places that may move. `w` is half its width.
  bolt(from, to, { life = STORM.zap, w = 0.03, bow = 0.35, late = 0, hot = 1, piece } = {}) { this.bolts.push({ from, to, life, w, bow, hot, piece, age: -late }); }
  update(dt, eye) {
    this.eye = eye; this.wait -= dt; const fresh = this.wait <= 0 && dt > 0; if (fresh) this.wait = STORM.flick;
    this.bolts = this.bolts.filter((b) => (b.age += dt) < b.life); this.halo.visible = this.core.visible = !!this.bolts.length; if (!this.bolts.length) { this.drawn = false; return; } if (!fresh && this.drawn) return; this.drawn = true;
    this.n = this.m = 0; for (const b of this.bolts) if (b.age >= 0) this.line(crooked(b.from(), b.to(), b.bow, b.piece), b.w, 1 - (b.age / b.life) ** 2, b.hot > 1 ? 0.1 : 0.65, b.hot);
    for (const [m, across, n] of [[this.halo, 3, this.m], [this.core, 2, this.n]]) { m.geometry.setDrawRange(0, n * (across - 1) * 6); m.geometry.attributes.position.needsUpdate = m.geometry.attributes.color.needsUpdate = true; }
  }
  // Draws one line, facing the camera: a white core that thins out toward its end in a soft blue halo.
  line(path, w, strong, thin = 0.65, hot = 1) {
    const P = this.halo.geometry.attributes, Q = this.core.geometry.attributes, N = path.length - 1, rows = path.map((p, i) => { const along = path[Math.min(N, i + 1)].clone().sub(path[Math.max(0, i - 1)]), side = along.cross(this.eye.clone().sub(p)).normalize(); return { p, side, w: w * Math.max(0.35, p.distanceTo(this.eye) / 11) * (1 - thin * i / N) }; });
    for (let i = 0; i < N && this.n < MOST && this.m < MOST; i++, this.n++, this.m++) for (const [e, row] of [rows[i], rows[i + 1]].entries()) {
      for (let j = 0; j < 3; j++) { const v = row.p.clone().addScaledVector(row.side, (j - 1) * row.w * 5.5), o = this.m * 6 + e * 3 + j; P.position.setXYZ(o, v.x, v.y, v.z); P.color.setXYZW(o, HALO.r, HALO.g, HALO.b, j === 1 ? 0.75 * strong : 0); }
      for (let j = 0; j < 2; j++) { const v = row.p.clone().addScaledVector(row.side, (j * 2 - 1) * row.w), o = this.n * 4 + e * 2 + j; Q.position.setXYZ(o, v.x, v.y, v.z); Q.color.setXYZW(o, CORE.r * hot, CORE.g * hot, CORE.b * hot, strong); } }
  }
}
