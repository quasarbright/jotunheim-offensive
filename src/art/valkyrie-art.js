// The ice valkyrie in the game: her look and bones (valkyrie.js) following ../valkyrie-pose.js, on her horse and off it. The rules' valkyrie says where she is and what she's doing.
import { THREE, V } from '../math.js';
import { valkyrie } from './valkyrie.js';
import { broken, loose } from './rig.js';
import { AFOOT, MOUNTED, VALKYRIE, facing, tilted } from '../valkyrie-pose.js';

const ONE = V(1, 1, 1), kept = { ride: [], foot: [] }, PART = { head: 'herHead', spear: 'herSpear' }; // sculpting her takes a while, so the last one's body is used again
// The big pieces her horse breaks into.
const PIECE = (n) => (/^wing/.test(n) ? n : /_/.test(n) ? n.split('_')[0] + (/upper|lower/.test(n) ? '' : 'Low') : /^tail/.test(n) ? 'tail' : n);
export class ValkyrieArt {
  constructor(scene) { this.scene = scene; this.off = {}; this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; scene.add(this.group); this.ride = kept.ride.pop() || valkyrie(); this.foot = kept.foot.pop() || valkyrie({ foot: true }); for (const m of [this.ride, this.foot]) { this.group.add(m); for (const k in PART) m.cut(PART[k], false); } this.ride.cut('horse', false); this.foot.visible = false; this.foot.children.forEach((m) => { m.castShadow = m.isMesh; }); }
  update(w, alpha = 1) {
    if (!w.local) return; const now = w.local, was = w.prevLocal || now, S = w.afoot ? AFOOT : MOUNTED, model = w.afoot ? this.foot : this.ride, B = model.bones, turn = {}, yaw = w.prevYaw ?? w.yaw, dy = w.yaw - yaw; this.ride.visible = !w.afoot; this.foot.visible = !!w.afoot;
    this.group.matrix.compose((w.prevPos || w.pos).clone().lerp(w.pos, alpha), facing({ yaw: yaw + Math.atan2(Math.sin(dy), Math.cos(dy)) * alpha }), ONE.clone().multiplyScalar(VALKYRIE.size)).multiply(tilted(w.pose, w)); this.group.matrixWorldNeedsUpdate = true;
    for (const n in S.bones) { const up = S.bones[n][0], q = turn[n] = was.turn[n].clone().slerp(now.turn[n], alpha); B[n].quaternion.copy(up ? turn[up].clone().invert().multiply(q) : q); } for (const n in now.root) B[n].position.lerpVectors(was.root[n], now.root[n], alpha);
    for (const k in PART) { const off = !!w.cut?.[k]; for (const m of [this.ride, this.foot]) m.cut(PART[k], off); }
  }
  // Her 'head', or 'spear' (her spear arm from the elbow, spear and all), as it is right now, as a piece to throw (Slabs.add). In the same tick, set it in the rules' `cut`.
  cutOff(key) { this.group.updateMatrixWorld(true); return loose((this.ride.visible ? this.ride : this.foot).parts[PART[key]], key); }
  // Her horse in pieces, as it is right now, for Slabs.add. Then call `unseat(w)`.
  shatterHorse() { this.group.updateMatrixWorld(true); const out = broken(this.ride.parts.horse, PIECE); this.ride.cut('horse', true); return out; }
  dispose() { this.scene.remove(this.group); this.group.remove(this.ride, this.foot); this.ride.visible = this.foot.visible = true; kept.ride.push(this.ride); kept.foot.push(this.foot); }
}
