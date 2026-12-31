// The frost wolf in the game: the look and the bones (wolf.js) following ../wolf-pose.js. The rules' wolf says where he is and what he's doing.
import { THREE, V, dir } from '../math.js';
import { wolf } from './wolf.js';
import { loose } from './rig.js';
import { closestOnSegment } from '../world.js';
import { across, upright } from './limb.js';
import { Halves } from './halves.js';
import { BONES, LIMB, WOLF, facing, rolled } from '../wolf-pose.js';

const ORDER = Object.keys(BONES), ONE = V(1, 1, 1);
let kept = []; // sculpting him takes a while, so a dead one's body is used again
export class WolfArt {
  constructor(scene) { this.scene = scene; this.halos = { points: {}, tall() {} }; this.material = { userData: { near: { value: 0 } } }; this.broken = false; this.rank = null; this.melt = 0; // what the view asks of every enemy's look
    this.model = kept.pop() || wolf(); this.model.visible = true; this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; this.group.add(this.model); scene.add(this.group); this.off = {}; for (const k in LIMB) this.model.cut(LIMB[k], false); }
  update(w, alpha = 1, dt = 0) {
    if (this.halves) { this.halves.update(dt); return; } if (!w.local) return; const now = w.local, was = w.prevLocal || now, B = this.model.bones, turn = {}, yaw = w.prevYaw ?? w.yaw, dy = w.yaw - yaw;
    this.group.matrix.compose((w.prevPos || w.pos).clone().lerp(w.pos, alpha), facing(yaw + Math.atan2(Math.sin(dy), Math.cos(dy)) * alpha, w.lean), ONE.clone().multiplyScalar(WOLF.size)).multiply(rolled(w.pose)); this.group.matrixWorldNeedsUpdate = true;
    for (const n of ORDER) { const up = BONES[n][0], q = turn[n] = was.turn[n].clone().slerp(now.turn[n], alpha); B[n].quaternion.copy(up ? turn[up].clone().invert().multiply(q) : q); } B.hips.position.lerpVectors(was.root, now.root, alpha);
    for (const k in LIMB) { const off = !!w.cut?.[k]; if (off !== !!this.off[k]) { this.off[k] = off; this.model.cut(LIMB[k], off); } }
  }
  // A leg ('FL' and so on), the tail or the head as it is right now, as a piece to throw (Slabs.add). Call it before the rules' cut is drawn. From then on it isn't drawn on him.
  cutOff(key) {
    this.group.updateMatrixWorld(true); const piece = loose(this.model.parts[LIMB[key]], key); this.off[key] = true; this.model.cut(LIMB[key], true); return piece;
  }
  // Cut in two where the slash goes through him, along the way it went, in whatever pose he's in. Mike: "The wolf should have the same cut in half anywhere property as the witch." The cut always meets his back or his neck, nearest to where the axe came from (`eye`), never only a paw. Through his neck it leans no more than a giant's would, so it's his head that comes off.
  split(w, { sweep, eye, along, vel, world }) {
    this.group.updateMatrixWorld(true); const j = w.joints, line = [j.rump, j.belly, j.breast, j.neck, j.head], [at, k] = line.slice(1).map((b, i) => [closestOnSegment(eye, line[i], b), i]).reduce((a, b) => (b[0].distanceTo(eye) < a[0].distanceTo(eye) ? b : a)), neck = k === 3, n = across(at, sweep, eye, along); if (neck) at.copy(j.neck).lerp(j.head, 0.5), n.copy(upright(n, dir(j.head.clone().sub(j.neck))));
    this.halves = new Halves(this.scene, Object.values(this.model.parts).flat().filter((m) => m.visible), at, n, vel, world, sweep, j.breast.clone().sub(j.rump)); this.model.visible = false; // not the group: the view shows that again every frame
    return at;
  }
  dispose() { this.halves?.clear(); this.scene.remove(this.group); this.group.remove(this.model); kept.push(this.model); }
}
