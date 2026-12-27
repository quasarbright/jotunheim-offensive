// A Focus kept for her next charge attack: both axes look like they always do, with a blue line round them like in a cartoon, the same one she gets in Focus. Mike: "look like normal, but have a blue outline". It can stay for a long time, so it's calm: one swell when she gets it,
// then a slow breath, and it bursts off the blades when it's spent. No blue or white steel, no halo and no arcs, which all mean Supercharged.
import { THREE, V, clamp01, lerp } from '../math.js';
import { outline } from './ghost.js';

const SHELLS = [[1, 0.2], [0.8, 0.3], [0.62, 0.85], [0.3, 1]], WIDE = 0.07; // how far out each one is, and how strong; and how far the outermost reaches, in meters
// The same shape with its corners' normals averaged, so the outline has no gaps.
function rounded(from) {
  const g = from.clone(), P = g.attributes.position, N = g.attributes.normal, sum = new Map(), key = (i) => [P.getX(i), P.getY(i), P.getZ(i)].map((v) => Math.round(v * 2000)).join(), round = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) sum.set(key(i), (sum.get(key(i)) || V()).add(V().fromBufferAttribute(N, i))); for (let i = 0; i < P.count; i++) sum.get(key(i)).clone().normalize().toArray(round, i * 3);
  g.setAttribute('round', new THREE.BufferAttribute(round, 3)); return g;
}
export class Saved {
  // `looks`: for each arm, the ways it can look, as lists of what's drawn then. The hook arm is an axe, blades swinging open, or a bare wooden arm while its blades are out on the rope.
  constructor(looks) {
    this.k = 0; this.t = 9; this.age = 0; this.on = false;
    this.parts = []; looks.forEach((ways, arm) => ways.forEach((meshes, way) => this.add(meshes, arm, way)));
  }
  add(meshes, arm, way) {
    for (const b of meshes) {
      const g = rounded(b.geometry);
      const shells = SHELLS.map(([out, a], i) => { const { m, wide } = outline(false), mesh = new THREE.Mesh(g, m); m.color.set(i === SHELLS.length - 1 ? 0xa8ecff : 0x35cfff); mesh.renderOrder = 2; b.add(mesh); return { mesh, m, wide, out, a }; }); this.parts.push({ shells, arm, way });
    }
  }
  // `on`: she has one. `look`: how each arm looks right now, so the line is always round both. Mike: "it should always show both arms".
  update(dt, on, look) {
    if (on !== this.on) { this.on = on; this.t = 0; } this.t += dt; this.age += dt; this.k = lerp(this.k, on ? 1 : 0, 1 - Math.exp(-(on ? 14 : 9) * dt));
    const pulse = (1 - clamp01(this.t / 0.4)) ** 2, swell = Math.sin(Math.PI * Math.sqrt(clamp01(this.t / 0.4))), breath = 0.9 + 0.1 * Math.sin(this.age * 2.4), wide = WIDE * (on ? breath + 0.9 * swell : 1 + 1.6 * (1 - pulse)), k = this.k;
    this.parts.forEach(({ shells, arm, way }) => { const shown = k > 0.01 && look[arm] === way; for (const s of shells) { s.mesh.visible = shown; s.wide.value = wide * s.out; s.m.opacity = Math.min(1, k * s.a * (1 + 0.6 * pulse)); } });
  }
}
