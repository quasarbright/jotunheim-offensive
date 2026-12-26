// The moment to parry: a white star on both axe blades, exactly while `left` is above 0. (The moment for a Berserk attack is the lightning turning red, Glow in player.js. Each shows without the other.) It's at its full size on the first frame and shrinks to nothing as the chance runs out.
// Four thin points and white, like nothing else on her: Supercharged is blue arcs, a saved Focus a soft blue outline. It's drawn over everything, so her own back never hides it, with a dark blue edge so it shows on snow too. Small enough that the red lightning shows all around it.
import { THREE, lerp } from '../math.js';

const LONG = 0.27, SHORT = 0.19, WAIST = 0.036, NEAR = 4.2; // meters from the middle to the tips up and down, to the sides, and to the corners between them; and from how many meters off it keeps its size on the screen, since the camera falls back when she's fast
function star() {
  const at = [0, 0, 0], idx = []; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? WAIST : i % 4 ? LONG : SHORT; at.push(Math.cos(a) * r, Math.sin(a) * r, 0); idx.push(0, i + 1, (i + 1) % 8 + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(idx); return g;
}
export class Twinkle {
  constructor(blades) {
    const g = star(); this.parts = blades.map((b) => {
      const [edge, core] = [0x0b4fc4, 0xffffff].map((color, i) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide })); m.renderOrder = 8 + i; m.frustumCulled = m.visible = false; m.position.set(0, -0.08, -0.79); m.material.userData.shine = !!i; m.onBeforeRender = (r, scene, camera) => { const e = m.matrixWorld.elements, far = Math.hypot(e[12] - camera.matrixWorld.elements[12], e[13] - camera.matrixWorld.elements[13], e[14] - camera.matrixWorld.elements[14]), k = Math.min(4, Math.max(1, far / NEAR)); for (let q = 0; q < 11; q++) if (q % 4 < 3) e[q] *= k; }; b.add(m); return m; });
      return { b, edge, core };
    });
  }
  // `face` turns a flat thing toward the camera, as for the halos.
  update(left, shown, face) {
    this.parts.forEach(({ b, edge, core }, i) => { const on = left > 0 && shown[i]; edge.visible = core.visible = on; if (!on) return; const size = lerp(0.35, 1, Math.min(1, left * 1.4)), turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (1 - left) * 0.5);
      for (const [m, k] of [[edge, 1.4], [core, 1]]) { m.scale.setScalar(size * k); m.quaternion.copy(b.quaternion).invert().multiply(face).multiply(turn); } edge.material.opacity = 0.7; });
  }
}
