// A Focus kept for her next charge attack: both axes turn the soft blue she is in Focus, with the same smooth outline round them. It can stay for a long time, so it's calm: one swell when she gets it,
// then a slow breath, and it bursts off the blades when it's spent. No white steel, no halo and no arcs, which all mean Supercharged.
import { THREE, V, clamp01, lerp } from '../math.js';
import { outline } from './ghost.js';

const SHELLS = [[1, 0.2], [0.66, 0.26], [0.36, 0.42]], WIDE = 0.075; // how far out each one is, and how strong; and how far the outermost reaches, in meters
// The same shape with its corners' normals averaged, so the outline has no gaps.
function rounded(from) {
  const g = from.clone(), P = g.attributes.position, N = g.attributes.normal, sum = new Map(), key = (i) => [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v * 2000)).join(), round = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) sum.set(key(i), (sum.get(key(i)) || V()).add(V().fromBufferAttribute(N, i))); for (let i = 0; i < P.count; i++) sum.get(key(i)).clone().normalize().toArray(round, i * 3);
  g.setAttribute('round', new THREE.BufferAttribute(round, 3)); return g;
}
export class Saved {
  constructor(blades) {
    this.k = 0; this.t = 9; this.age = 0; this.on = false;
    this.parts = blades.map((b) => {
      const g = rounded(b.geometry), tint = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x2ab4f4, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); b.add(tint);
      const shells = SHELLS.map(([out, a], i) => { const { m, wide } = outline(false), mesh = new THREE.Mesh(g, m); m.color.set(i === SHELLS.length - 1 ? 0xa8ecff : 0x35cfff); mesh.renderOrder = 2; b.add(mesh); return { mesh, m, wide, out, a }; }); return { tint, shells };
    });
  }
  // `on`: she has one. `free`: which hands hold an axe right now. `hot`: the slash is charged, so the steel goes gold and only the outline stays blue.
  update(dt, on, free, hot) {
    if (on !== this.on) { this.on = on; this.t = 0; } this.t += dt; this.age += dt; this.k = lerp(this.k, on ? 1 : 0, 1 - Math.exp(-(on ? 14 : 9) * dt)); this.hot = lerp(this.hot || 0, hot ? 1 : 0, 1 - Math.exp(-12 * dt));
    const pulse = (1 - clamp01(this.t / 0.4)) ** 2, swell = Math.sin(Math.PI * Math.sqrt(clamp01(this.t / 0.4))), breath = 0.9 + 0.1 * Math.sin(this.age * 2.4), wide = WIDE * (on ? breath + 0.9 * swell : 1 + 1.6 * (1 - pulse)), k = this.k;
    this.parts.forEach(({ tint, shells }, i) => { const shown = k > 0.01 && free[i]; tint.visible = shown; tint.material.opacity = k * 0.62 * (1 - this.hot); for (const s of shells) { s.mesh.visible = shown; s.wide.value = wide * s.out; s.m.opacity = k * s.a * breath * (1 + 0.6 * pulse); } });
  }
}
