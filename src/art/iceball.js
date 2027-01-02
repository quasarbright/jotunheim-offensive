// The lump of ice a warrior throws (../iceball.js): in his hand, in the air, and what's left of it. Torn out of the street, so it's rough, with no two sides alike, chipped corners and snow still on it. It's the same deep glassy ice as he is, so it stands out from the snow. It's never a neat ball.
import { THREE, V, UP, clamp, dir, rng } from '../math.js';
import { ballOf, holding, inHand } from '../throw.js';
import { ice } from './look.js';
import { Ready } from './twinkle.js';

const ICE = [0x24609c, 0x4c9bcd, 0x2f74b2, 0x3b86bf], CHIP = 0xa6dbec, CHIPS = 6, SNOW = 0xf1f6fb, READY = new THREE.Color(0x1d55a8), PLAIN = new THREE.Color(0xffffff), TAIL = 14;
// Cut out of a block by a dozen uneven planes, so it has big flat sides and sharp corners, like something broken off.
function lump() {
  const r = rng(23), pos = [], col = [], c = new THREE.Color(), STRETCH = V(1.24, 0.94, 1.06), N = 13;
  const sides = Array.from({ length: N }, (_, i) => { const y = 1 - 2 * (i + 0.5) / N, a = i * 2.4 + r() * 0.9, k = Math.sqrt(1 - y * y); return { n: V(Math.cos(a) * k, y + 0.35 * (r() - 0.5), Math.sin(a) * k).normalize(), far: 0.74 + 0.26 * r(), color: ICE[i % ICE.length], at: [] }; });
  const meet = () => { const all = [], N = sides.length; for (const o of sides) o.at = []; for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) for (let k = j + 1; k < N; k++) { // a corner is where three of them meet, if no other one cuts it off
    const [a, b, d] = [sides[i], sides[j], sides[k]], bd = b.n.clone().cross(d.n), det = a.n.dot(bd); if (Math.abs(det) < 1e-3) continue; const q = bd.multiplyScalar(a.far).add(d.n.clone().cross(a.n).multiplyScalar(b.far)).add(a.n.clone().cross(b.n).multiplyScalar(d.far)).divideScalar(det); if (sides.every((o) => o.n.dot(q) < o.far + 1e-6)) { all.push(q); for (const o of [a, b, d]) o.at.push(q); }
  } return all; };
  for (const q of meet().sort((a, b) => b.length() - a.length()).slice(0, CHIPS)) sides.push({ n: q.clone().normalize(), far: q.length() * (0.84 + 0.08 * r()), color: CHIP, at: [] }); meet(); // the sharpest corners are knocked off
  for (const o of sides) { if (o.at.length < 3) continue; const mid = o.at.reduce((m, q) => m.add(q), V()).divideScalar(o.at.length), u = o.at[0].clone().sub(mid).normalize(), w = o.n.clone().cross(u), turn = (q) => { const d = q.clone().sub(mid); return Math.atan2(d.dot(w), d.dot(u)); }; o.at.sort((a, b) => turn(a) - turn(b)); c.setHex(o.n.y > 0.8 ? SNOW : o.color); o.at.forEach((q, i) => { for (const v of [mid, q, o.at[(i + 1) % o.at.length]]) { const z = v.clone().multiply(STRETCH); pos.push(z.x, z.y, z.z); col.push(c.r, c.g, c.b); } }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
export class BallArt {
  constructor(scene) {
    this.scene = scene; this.mesh = new THREE.Mesh(lump(), ice()); this.mesh.castShadow = true; this.mesh.visible = this.mesh.frustumCulled = false; this.ready = new Ready(scene, 1.8); this.path = []; this.spin = 0; this.base = new THREE.Quaternion(); this.axis = V(0.8, 0.3, 0.5).normalize();
    this.tail = Array.from({ length: TAIL }, (_, i) => { const m = new THREE.Mesh(this.tail0 ||= new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xbfe6fa : 0xffffff, transparent: true, opacity: 0.4 * (1 - i / TAIL), depthWrite: false })); m.visible = false; scene.add(m); return m; }); scene.add(this.mesh);
  }
  // `powder`: snow off it as it flies.
  update(game, alpha, dt, eye, powder) {
    const b = game.ball, t = b ? null : game.giants.find(holding), on = !!(b || t), B = ballOf(b ? b.by : t), at = b ? b.was.clone().lerp(b.pos, alpha) : t ? inHand(t) : eye, star = on && !!game.ballReady; this.mesh.visible = on; this.ready.update(dt, star, at.clone().addScaledVector(dir(eye.clone().sub(at)), Math.min(B.size * 1.3, at.distanceTo(eye) * 0.5)), eye); /* on the near side of it */
    if (!b) this.path.length = 0; else { if (this.of !== b || this.back !== b.back) this.path.length = 0; this.path.unshift(at.clone()); this.path.length = Math.min(this.path.length, TAIL + 2); } this.of = b; this.back = b?.back;
    const way = b ? dir(b.vel) : UP; for (const [i, m] of this.tail.entries()) { const q = this.path[i + 1]; m.visible = !!q && q.distanceTo(eye) > 3 && !(b.back && Math.abs(way.dot(dir(q.clone().sub(eye)))) > 0.94); /* end on they pile up into a white diamond */ if (!m.visible) continue; const s = B.size * (b.back ? 0.2 : 0.5) * (1 - i / TAIL); /* thin behind one she sent back, since she sees it from behind */ m.position.copy(q); m.quaternion.setFromUnitVectors(UP, way); m.scale.set(s, b.back ? 3.4 : 1.8, s); }
    if (!on) return; const far = at.distanceTo(eye); if (b) this.spin += dt * (b.back ? 22 : 9); else { this.spin = 0; this.base.setFromAxisAngle(UP, t.yaw); } /* it turns with him */ this.mesh.position.copy(at); if (t) this.mesh.position.y -= B.size * 1.7 * (1 - clamp((t.t - B.scoops) / 0.25, 0, 1)) ** 2; /* up out of the ground */ this.mesh.quaternion.setFromAxisAngle(this.axis, this.spin).multiply(this.base); this.mesh.scale.setScalar(B.size * (b?.back ? clamp(0.5 + (B.range - b.left) / 24, 0.5, 1) /* small at her axe, so you see who you're sending it at */ : clamp(far / 20, 0.25, 1))); /* never so big right at the camera that it hides her */
    this.mesh.material.color.copy(star ? READY : PLAIN); if (b && dt > 0) powder(at, b);
  }
  hide() { this.mesh.visible = false; for (const m of this.tail) m.visible = false; this.path.length = 0; this.ready.update(0, false, this.mesh.position, this.mesh.position); }
}
