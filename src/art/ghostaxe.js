// A see-through copy of each axe, as long as the cut really reaches. It's there only while the axe is cutting: it shoots out of the real one as the slash is let go and draws back into it.
// Mike: "maybe a ghost axe the size of the attack", and "we have to make sure this doesn't feel jittery ... maybe an animation with tweening, but really quick". So it only ever grows once and shrinks once, whatever the rules are doing.
import { THREE, V, clamp, clamp01, lerp } from '../math.js';

const GROW = 0.075, FADE = 0.09, TIP = 0.98, MOST = 4, LOOK = 0.66, RIM = 0.018; // seconds out and back, how far the tip is from the grip (m), the biggest it gets, how solid it looks, and how wide the dark line round it is
const out = (x) => 1 - (1 - clamp01(x)) ** 2, smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
const flat = (o) => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, fog: false, ...o });
export class GhostAxe {
  constructor(blades) {
    this.parts = blades.map((b) => {
      const g = b.geometry.index ? b.geometry.toNonIndexed() : b.geometry, from = Float32Array.from(g.attributes.position.array), n = from.length / 3, sides = new Float32Array(n * 3), sum = new Map(), key = (i) => [0, 1, 2].map((c) => Math.round(from[i * 3 + c] * 1000)).join(), normal = g.attributes.normal;
      for (let i = 0; i < n; i++) { const k = key(i), v = sum.get(k) || V(); sum.set(k, v.add(V(normal.getX(i), normal.getY(i), normal.getZ(i)))); } for (let i = 0; i < n; i++) sum.get(key(i)).clone().normalize().toArray(sides, i * 3);
      const geo = () => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(from.slice(), 3)); return q; }; // the line round it is the same axe a little fatter, seen from the inside
      const mesh = new THREE.Mesh(geo(), flat({ color: 0xffb52e })), rim = new THREE.Mesh(geo(), flat({ color: 0xd0560c, side: THREE.BackSide, depthWrite: false })); mesh.renderOrder = 3; rim.renderOrder = 4; mesh.frustumCulled = rim.frustumCulled = false; mesh.visible = false; mesh.add(rim); b.add(mesh);
      return { mesh, rim, from, sides, t: 0, k: 0, big: 1, on: false };
    });
  }
  // `edge`: how far from `spot`, her middle, the cut reaches. `hand` and `tip` are where the axe is held and where it ends. Gives back where the ghost ends.
  update(i, dt, on, edge, spot, hand, tip) {
    const o = this.parts[i]; if (on && !o.on) { o.t = 0; o.first = o.k; o.edge = edge; } if (!on && o.on) { o.t = 0; o.last = o.k; } o.on = on; o.t += dt; if (on) o.edge = Math.max(o.edge, edge); // it never draws in while it's cutting
    o.k = on ? lerp(o.first, 1, out(o.t / GROW)) : (o.last || 0) * (1 - smooth(o.t / FADE)); o.mesh.visible = o.k > 0.01; if (!o.mesh.visible) return tip.clone();
    const way = tip.clone().sub(hand).normalize(), grip = tip.clone().addScaledVector(way, -TIP), from = grip.clone().sub(spot), along = from.dot(way), long = -along + Math.sqrt(Math.max(0, along * along - from.lengthSq() + o.edge ** 2));
    if (on) o.big = clamp(long / TIP, 1, MOST); const s = lerp(1, o.big, o.k); this.shape(o, s); o.mesh.material.opacity = LOOK * clamp01(o.k * 1.6); o.rim.material.opacity = 0.9 * clamp01(o.k * 1.6);
    return grip.addScaledVector(way, TIP * s);
  }
  // Longer only from the hand on, so nothing sticks out behind her. The head grows with it, the handle stays nearly as thin as it is.
  shape(o, s) {
    const a = o.mesh.geometry.attributes.position, r = o.rim.geometry.attributes.position, w = RIM * Math.sqrt(s);
    for (let i = 0; i < a.count; i++) { const [x, y, z] = [o.from[i * 3], o.from[i * 3 + 1], o.from[i * 3 + 2]], fat = lerp(1 + 0.25 * (s - 1), s, smooth((-z - 0.45) / 0.15)) * 1.01, X = x * fat, Y = y * fat, Z = z < 0 ? z * s : z; a.setXYZ(i, X, Y, Z); r.setXYZ(i, X + o.sides[i * 3] * w, Y + o.sides[i * 3 + 1] * w, Z + o.sides[i * 3 + 2] * w); }
    a.needsUpdate = r.needsUpdate = true;
  }
}
