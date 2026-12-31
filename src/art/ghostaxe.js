// A see-through copy of each axe, as long as the cut really reaches. It's there only while the axe is cutting: it shoots out of the real one as the slash is let go and draws back into it.
// Mike: "maybe a ghost axe the size of the attack", and "we have to make sure this doesn't feel jittery ... maybe an animation with tweening, but really quick". So it only ever grows once and shrinks once, whatever the rules are doing.
import { THREE, V, clamp, clamp01, lerp } from '../math.js';
const GROW = 0.05, FADE = 0.13, TIP = 0.98, MOST = 4, LOOK = 0.5; // seconds out and back, how far the tip is from the grip (m), the biggest it gets, and how solid it looks
const ease = (x) => 1 - (1 - clamp01(x)) ** 3;
export class GhostAxe {
  constructor(blades) {
    this.parts = blades.map((b) => {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffc84a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false }), mesh = new THREE.Mesh(b.geometry, mat);
      const line = new THREE.LineSegments(new THREE.EdgesGeometry(b.geometry, 35), new THREE.LineBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0, depthWrite: false, fog: false })); mesh.userData.ghost = line.userData.ghost = true;
      mesh.visible = false; mesh.add(line); b.add(mesh); return { b, mesh, line, t: 0, k: 0, big: 1, on: false };
    });
  }
  // `edge`: how far from `spot`, her middle, the cut reaches. `hand` and `tip` are where the axe is held and where it ends. Gives back where the ghost ends.
  update(i, dt, on, edge, spot, hand, tip) {
    const o = this.parts[i]; if (on && !o.on) { o.t = o.k * GROW; o.edge = edge; } if (!on && o.on) o.t = 0; o.on = on; o.t += dt; if (on) o.edge = Math.max(o.edge, edge); // it never draws in while it's cutting
    o.k = on ? ease(o.t / GROW) : Math.max(0, 1 - o.t / FADE); o.mesh.visible = o.k > 0.01; if (!o.mesh.visible) return tip.clone();
    const way = tip.clone().sub(hand).normalize(), grip = tip.clone().addScaledVector(way, -TIP), from = grip.clone().sub(spot), along = from.dot(way), long = -along + Math.sqrt(Math.max(0, along * along - from.lengthSq() + (o.edge || 0) ** 2));
    if (on) o.big = clamp(long / TIP, 1, MOST); const s = lerp(1, o.big, on ? o.k : ease(o.k)); o.mesh.scale.setScalar(s); o.mesh.material.opacity = LOOK * o.k; o.line.material.opacity = 0.9 * o.k;
    return grip.addScaledVector(way, TIP * s);
  }
}
