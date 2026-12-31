// The wind that brings her back from past the big wall, drawn: a few thin wavy lines that rush by the way it blows, some with a curl at the front.
// Mike: "Let's just add a little bit of a wind effect, like maybe some wavy lines flying around or something."
import { THREE, V, clamp01, dir } from '../math.js';

export const GUST = { lines: 16, points: 30, every: 0.055, life: [0.7, 1.15], speed: [34, 56], long: [7, 14], wide: 0.075, near: 4, far: 20, light: 0.55 };
const UP = V(0, 1, 0), smooth = (x) => x * x * (3 - 2 * x);

export class Gust {
  constructor(scene) {
    const n = GUST.lines * GUST.points, g = new THREE.BufferGeometry(), idx = []; for (let l = 0; l < GUST.lines; l++) for (let i = 0; i + 1 < GUST.points; i++) { const a = (l * GUST.points + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx); g.setAttribute('position', this.at = new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('seen', this.seen = new THREE.BufferAttribute(new Float32Array(n * 2), 1)); for (const a of [this.at, this.seen]) a.setUsage(THREE.DynamicDrawUsage);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute float seen; varying float vSeen; void main() { vSeen = seen; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float vSeen; void main() { gl_FragColor = vec4(0.93, 0.97, 1.0, vSeen); }' }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 5; scene.add(this.mesh); this.lines = []; this.due = 0; this.k = 0;
  }
  // `way`: where the wind blows, or null when it's still. `her`: what the lines go round.
  update(dt, way, her, eye, random = Math.random) {
    const few = (a, b) => a + (b - a) * random(); this.k += ((way ? 1 : 0) - this.k) * (1 - Math.exp(-(way ? 9 : 4) * dt));
    if (way && dt > 0) for (this.due -= dt; this.due <= 0; this.due += GUST.every) if (this.lines.length < GUST.lines) {
      const f = dir(way), side = V(-f.z, 0, f.x), a = random() * 6.283, r = few(GUST.near, GUST.far), speed = few(...GUST.speed), life = few(...GUST.life);
      this.lines.push({ f, side, at: her.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(UP, Math.sin(a) * r * 0.55 + 1).addScaledVector(f, -speed * life * few(0.4, 0.75)), speed, life, age: 0, long: few(...GUST.long), bow: few(0.35, 0.95), waves: few(0.9, 1.7), turn: random() * 6.283, roll: few(-0.7, 0.7), curl: random() < 0.4 ? few(0.7, 1.3) * (random() < 0.5 ? -1 : 1) : 0 });
    }
    for (const l of this.lines) { l.age += dt; l.at.addScaledVector(l.f, l.speed * dt); } this.lines = this.lines.filter((l) => l.age < l.life); this.mesh.visible = this.lines.length > 0; if (!this.mesh.visible) return;
    this.seen.array.fill(0); const P = GUST.points, across = V(), way_ = V(), to = V();
    this.lines.forEach((l, k) => {
      const lift = UP.clone().multiplyScalar(Math.cos(l.roll)).addScaledVector(l.side, Math.sin(l.roll)), pts = Array.from({ length: P }, (_, i) => { // from its tail to its head
        const u = i / (P - 1), body = l.curl ? 0.68 : 1, s = Math.min(1, u / body), p = l.at.clone().addScaledVector(l.f, l.long * s).addScaledVector(lift, l.bow * Math.sin(s * l.waves * 6.283 + l.turn + l.age * 3) * (0.35 + 0.65 * s)); if (u <= body) return p;
        const a = (u - body) / (1 - body) * 4.6, r = Math.abs(l.curl) * (1 - 0.55 * (u - body) / (1 - body)); return p.addScaledVector(l.f, Math.sin(a) * r).addScaledVector(lift, Math.sign(l.curl) * (Math.abs(l.curl) - Math.cos(a) * r)); }); // it rolls up on itself at the front
      const fade = Math.sin(Math.PI * clamp01(l.age / l.life)) ** 0.7 * this.k * GUST.light;
      for (let i = 0; i < P; i++) { const p = pts[i], u = i / (P - 1); way_.subVectors(pts[Math.min(P - 1, i + 1)], pts[Math.max(0, i - 1)]); to.subVectors(eye, p); const far = to.length(); across.crossVectors(way_, to).normalize().multiplyScalar(GUST.wide * (0.5 + far / 26) * Math.sin(Math.PI * Math.min(0.97, u * 0.94 + 0.03)) ** 0.6);
        const o = (k * P + i) * 2; this.at.setXYZ(o, p.x + across.x, p.y + across.y, p.z + across.z); this.at.setXYZ(o + 1, p.x - across.x, p.y - across.y, p.z - across.z); this.seen.array[o] = this.seen.array[o + 1] = fade * smooth(clamp01(u / 0.3)) * clamp01((far - 2) / 4); } // never across the lens
    });
    this.mesh.geometry.setDrawRange(0, this.lines.length * (P - 1) * 6); this.at.needsUpdate = this.seen.needsUpdate = true;
  }
  clear() { this.lines = []; this.k = 0; this.mesh.visible = false; }
}
