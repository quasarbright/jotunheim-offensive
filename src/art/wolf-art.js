// The frost wolf in the game: the look and the bones (wolf.js) following ../wolf-pose.js. The rules' wolf says where he is and what he's doing.
import { THREE, V } from '../math.js';
import { wolf } from './wolf.js';
import { BONES, LIMB, WOLF, facing, rolled } from '../wolf-pose.js';

const ORDER = Object.keys(BONES), ONE = V(1, 1, 1);
let kept = []; // sculpting him takes a while, so a dead one's body is used again
export class WolfArt {
  constructor(scene) { this.scene = scene; this.model = kept.pop() || wolf(); this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; this.group.add(this.model); scene.add(this.group); this.off = {}; for (const k in LIMB) this.model.cut(LIMB[k], false); }
  update(w, alpha = 1) {
    if (!w.local) return; const now = w.local, was = w.prevLocal || now, B = this.model.bones, turn = {}, yaw = w.prevYaw ?? w.yaw, dy = w.yaw - yaw;
    this.group.matrix.compose((w.prevPos || w.pos).clone().lerp(w.pos, alpha), facing(yaw + Math.atan2(Math.sin(dy), Math.cos(dy)) * alpha, w.lean), ONE.clone().multiplyScalar(WOLF.size)).multiply(rolled(w.pose)); this.group.matrixWorldNeedsUpdate = true;
    for (const n of ORDER) { const up = BONES[n][0], q = turn[n] = was.turn[n].clone().slerp(now.turn[n], alpha); B[n].quaternion.copy(up ? turn[up].clone().invert().multiply(q) : q); } B.hips.position.lerpVectors(was.root, now.root, alpha);
    for (const k in LIMB) { const off = !!w.cut?.[k]; if (off !== !!this.off[k]) { this.off[k] = off; this.model.cut(LIMB[k], off); } }
  }
  // A leg ('FL' and so on), the tail or the head as it is right now, as a piece to throw (Slabs.add). Call it before the rules' cut is drawn. From then on it isn't drawn on him.
  cutOff(key) {
    this.group.updateMatrixWorld(true); const parts = this.model.parts[LIMB[key]].map((mesh) => { mesh.skeleton.update(); const g = mesh.geometry.clone(), P = g.attributes.position, v = V(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(mesh.geometry.attributes.position, i); mesh.applyBoneTransform(i, v); v.applyMatrix4(mesh.matrixWorld); P.setXYZ(i, v.x, v.y, v.z); } g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); g.computeVertexNormals(); g.computeBoundingSphere(); return { geometry: g, material: mesh.material }; });
    this.off[key] = true; this.model.cut(LIMB[key], true); const { center, radius } = parts[0].geometry.boundingSphere; return { bone: key, ...parts[0], face: parts.slice(1), matrix: new THREE.Matrix4(), center: center.clone(), r: radius * 0.6 };
  }
  dispose() { this.scene.remove(this.group); this.group.remove(this.model); kept.push(this.model); }
}
