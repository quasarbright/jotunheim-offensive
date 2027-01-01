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
const LAYERS = [[0x0b4fc4, 1.4, 0.75], [0xffffff, 1, 1]], paint = ([color, , opacity], i) => { const m = new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide }); m.userData.shine = !!i; return m; };
const look = (t) => { const u = Math.min(1, Math.max(0, t) / READY.time), ease = 1 - (1 - u) ** 3; return [lerp(READY.flash, READY.stays, ease), READY.turn * (1 - ease)]; };
export class Ready {
  constructor(scene, big = 1) { // big: on a warrior's hand, which is bright itself
    this.scene = scene; this.big = big; this.t = -1; const g = star(); this.parts = LAYERS.map((l, i) => { const m = new THREE.Mesh(g, paint(l, i)); m.renderOrder = 8 + i; m.frustumCulled = m.visible = false; m.userData.k = l[1]; scene.add(m); return m; });
  }
  update(dt, on, at, eye) {
    this.t = on ? (this.t < 0 ? 0 : this.t + dt) : -1; const [wide, turn] = look(this.t), size = wide * this.big * Math.max(2.5, at.distanceTo(eye));
    for (const m of this.parts) { m.visible = on; if (!on) continue; m.position.copy(at); m.lookAt(eye); m.rotateZ(turn); m.scale.setScalar(size * m.userData.k); }
  }
  dispose() { for (const m of this.parts) { this.scene.remove(m); m.material.dispose(); } this.parts[0].geometry.dispose(); }
}
// The same star on many things at once: every icicle of a shotgun blast. Mike, 2027-01-01: "we should have that twinkle for all of the little pieces of it, not just one of them". They all come and turn together, smaller than one alone, or they'd hide the icicles.
const O = new THREE.Object3D();
export class Twinkles {
  constructor(scene, most, big = 0.7) { this.scene = scene; this.big = big; this.most = most; this.t = -1; const g = star(); this.parts = LAYERS.map((l, i) => { const m = new THREE.InstancedMesh(g, paint(l, i), most); m.renderOrder = 8 + i; m.frustumCulled = m.visible = false; m.userData.k = l[1]; scene.add(m); return m; }); }
  // `spots`: where they are, or nothing while there's nothing to send back.
  update(dt, spots, eye) {
    const n = Math.min(this.most, spots.length); this.t = n ? (this.t < 0 ? 0 : this.t + dt) : -1; for (const m of this.parts) { m.visible = n > 0; m.count = Math.max(1, n); } if (!n) return; const [wide, turn] = look(this.t);
    for (let i = 0; i < n; i++) { O.position.copy(spots[i]); O.up.set(0, 1, 0); O.lookAt(eye); O.rotateZ(turn); const size = wide * this.big * Math.max(2.5, spots[i].distanceTo(eye)); for (const m of this.parts) { O.scale.setScalar(size * m.userData.k); O.updateMatrix(); m.setMatrixAt(i, O.matrix); } }
    for (const m of this.parts) m.instanceMatrix.needsUpdate = true;
  }
  dispose() { for (const m of this.parts) { this.scene.remove(m); m.material.dispose(); m.dispose(); } this.parts[0].geometry.dispose(); }
}
