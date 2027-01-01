// The lump of ice a warrior throws (../iceball.js): in his hand, in the air, and what's left of it. Torn out of the street, so it's rough, with no two sides alike and snow still on it. It's never a neat ball.
import { THREE, V, UP, clamp, dir, rng } from '../math.js';
import { BALL, holding, inHand } from '../throw.js';
import { poly } from './look.js';
import { Ready } from './twinkle.js';

const ICE = [0x5fb4e6, 0x86cbee, 0xa9def5, 0x4a9ad4], SNOW = 0xf4faff, READY = new THREE.Color(0x1d55a8), PLAIN = new THREE.Color(0xffffff), TAIL = 14;
// Cut out of a ball by a dozen uneven planes, so it has big flat sides and sharp corners, like something broken off.
function lump() {
  const g = new THREE.IcosahedronGeometry(1, 5).toNonIndexed(), P = g.attributes.position, r = rng(23), C = new Float32Array(P.count * 3), c = new THREE.Color(), v = V(), mid = V(), STRETCH = V(1.24, 0.94, 1.06);
  const sides = Array.from({ length: 13 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 13, a = i * 2.4 + r() * 0.9, k = Math.sqrt(1 - y * y); return { n: V(Math.cos(a) * k, y + 0.35 * (r() - 0.5), Math.sin(a) * k).normalize(), far: 0.74 + 0.26 * r(), color: ICE[i % ICE.length] }; }), cut = (way) => { let best = null, s = 9; for (const q of sides) { const d = way.dot(q.n); if (d > 0.05 && q.far / d < s) { s = q.far / d; best = q; } } return [Math.min(s, 1.3), best]; };
  for (let i = 0; i < P.count; i += 3) { mid.set(0, 0, 0); for (let k = 0; k < 3; k++) mid.add(v.fromBufferAttribute(P, i + k)); const side = cut(mid.normalize())[1]; c.setHex(side.n.y > 0.45 ? SNOW : side.color); for (let k = 0; k < 3; k++) { v.fromBufferAttribute(P, i + k).normalize(); v.multiplyScalar(cut(v)[0]).multiply(STRETCH); P.setXYZ(i + k, v.x, v.y, v.z); c.toArray(C, (i + k) * 3); } }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeVertexNormals(); return g;
}
export class BallArt {
  constructor(scene) {
    this.scene = scene; this.mesh = new THREE.Mesh(lump(), poly({ rim: 0.55 })); this.mesh.castShadow = true; this.mesh.visible = this.mesh.frustumCulled = false; this.ready = new Ready(scene, 1.25); this.path = []; this.spin = 0; this.axis = V(0.8, 0.3, 0.5).normalize();
    this.tail = Array.from({ length: TAIL }, (_, i) => { const m = new THREE.Mesh(this.tail0 ||= new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xbfe6fa : 0xffffff, transparent: true, opacity: 0.4 * (1 - i / TAIL), depthWrite: false })); m.visible = false; scene.add(m); return m; }); scene.add(this.mesh);
  }
  // `powder`: snow off it as it flies.
  update(game, alpha, dt, eye, powder) {
    const b = game.ball, t = b ? null : game.giants.find(holding), on = !!(b || t), at = b ? b.was.clone().lerp(b.pos, alpha) : t ? inHand(t) : eye, star = on && !!game.ballReady; this.mesh.visible = on; this.ready.update(dt, star, at, eye);
    if (!b) this.path.length = 0; else { if (this.of !== b || this.back !== b.back) this.path.length = 0; this.path.unshift(at.clone()); this.path.length = Math.min(this.path.length, TAIL + 2); } this.of = b; this.back = b?.back;
    const way = b ? dir(b.vel) : UP; for (const [i, m] of this.tail.entries()) { const q = this.path[i + 1]; m.visible = !!q && q.distanceTo(eye) > 3; if (!m.visible) continue; const s = BALL.size * 0.5 * (1 - i / TAIL); m.position.copy(q); m.quaternion.setFromUnitVectors(UP, way); m.scale.set(s, b.back ? 3.4 : 1.8, s); }
    if (!on) return; const far = at.distanceTo(eye); if (b) this.spin += dt * (b.back ? 22 : 9); this.mesh.position.copy(at); this.mesh.quaternion.setFromAxisAngle(this.axis, this.spin); this.mesh.scale.setScalar(BALL.size * clamp(b && !b.back ? far / 60 : 1, 1, 1.5)); /* a little bigger far off, or it starts as a speck */
    this.mesh.material.color.copy(star ? READY : PLAIN); if (b && dt > 0) powder(at, b);
  }
  hide() { this.mesh.visible = false; for (const m of this.tail) m.visible = false; this.path.length = 0; this.ready.update(0, false, this.mesh.position, this.mesh.position); }
}
