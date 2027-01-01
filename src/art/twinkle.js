// A white four-pointed star that says "now", drawn over everything, with a dark blue edge so it shows on snow too.
import { THREE, lerp } from '../math.js';

const LONG = 0.27, SHORT = 0.19, WAIST = 0.036; // meters from the middle to the tips up and down, to the sides, and to the corners between them
function star() {
  const at = [0, 0, 0], idx = []; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? WAIST : i % 4 ? LONG : SHORT; at.push(Math.cos(a) * r, Math.sin(a) * r, 0); idx.push(0, i + 1, (i + 1) % 8 + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(idx); return g;
}
// The moment to cut: a white star on the witch's ice from the first moment a slash would send it back (`spell.ready`, ../game.js). Mike: "it's hard to tell when the ice tracker is parry-able. maybe it should have a big twinkle once it becomes parry-able". But not over an area much bigger than the ice, of that one: "It's way too big". So it's a small, bright glint on the ice itself.
// It snaps out at its largest, turns once, and stays as a smaller star till the ice gets there. Its size is by the distance to your eye, so it's as big on the screen from any distance.
const READY = { flash: 0.17, stays: 0.09, time: 0.22, turn: 0.9 };
export class Ready {
  constructor(scene, big = 1) { // big: on a warrior's hand, which is bright itself
    this.scene = scene; this.big = big; this.t = -1; const g = star(); this.parts = [[0x0b4fc4, 1.4, 0.75], [0xffffff, 1, 1]].map(([color, k, opacity], i) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide })); m.renderOrder = 8 + i; m.frustumCulled = m.visible = false; m.material.userData.shine = !!i; m.userData.k = k; scene.add(m); return m; });
  }
  update(dt, on, at, eye) {
    this.t = on ? (this.t < 0 ? 0 : this.t + dt) : -1; const u = Math.min(1, Math.max(0, this.t) / READY.time), ease = 1 - (1 - u) ** 3, size = lerp(READY.flash, READY.stays, ease) * this.big * Math.max(2.5, at.distanceTo(eye));
    for (const m of this.parts) { m.visible = on; if (!on) continue; m.position.copy(at); m.lookAt(eye); m.rotateZ(READY.turn * (1 - ease)); m.scale.setScalar(size * m.userData.k); }
  }
  dispose() { for (const m of this.parts) { this.scene.remove(m); m.material.dispose(); } this.parts[0].geometry.dispose(); }
}
