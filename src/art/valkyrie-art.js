// The ice valkyrie in the game: her look and bones (valkyrie.js) following ../valkyrie-pose.js, on her horse and off it. The rules' valkyrie says where she is and what she's doing.
import { THREE, V, dir } from '../math.js';
import { valkyrie } from './valkyrie.js';
import { across, upright } from './limb.js';
import { Halves } from './halves.js';
import { closestOnSegment } from '../world.js';
import { AFOOT, MOUNTED, VALKYRIE, facing, tilted } from '../valkyrie-pose.js';

const ONE = V(1, 1, 1), kept = { ride: [], foot: [] }, HER = ['her', 'herHead', 'herSpear']; // sculpting her takes a while, so the last one's body is used again
const SPINES = { horse: ['tail1', 'hips', 'belly', 'chest', 'neck1', 'neck2', 'head'], her: ['her_hips', 'her_chest', 'her_neck', 'crown'] };
export class ValkyrieArt {
  constructor(scene) { this.scene = scene; this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; scene.add(this.group); this.ride = kept.ride.pop() || valkyrie(); this.foot = kept.foot.pop() || valkyrie({ foot: true }); for (const m of [this.ride, this.foot]) { this.group.add(m); } this.foot.visible = false; this.foot.children.forEach((m) => { m.castShadow = m.isMesh; }); }
  update(w, alpha = 1) {
    if (this.cut || !w.local) return; const now = w.local, was = w.prevLocal || now, S = w.afoot ? AFOOT : MOUNTED, model = w.afoot ? this.foot : this.ride, B = model.bones, turn = {}, yaw = w.prevYaw ?? w.yaw, dy = w.yaw - yaw; this.ride.visible = !w.afoot; this.foot.visible = !!w.afoot;
    this.group.matrix.compose((w.prevPos || w.pos).clone().lerp(w.pos, alpha), facing({ yaw: yaw + Math.atan2(Math.sin(dy), Math.cos(dy)) * alpha }), ONE.clone().multiplyScalar(VALKYRIE.size)).multiply(tilted(w.pose, w)); this.group.matrixWorldNeedsUpdate = true;
    for (const n in S.bones) { const up = S.bones[n][0], q = turn[n] = was.turn[n].clone().slerp(now.turn[n], alpha); B[n].quaternion.copy(up ? turn[up].clone().invert().multiply(q) : q); } for (const n in now.root) B[n].position.lerpVectors(was.root[n], now.root[n], alpha);
  }
  // Cut in two where the slash goes through, along the way it went, in whatever pose she's in: the horse with her on it (`what` = 'all'), or only the horse ('horse') as she's thrown off it. Mike: "Make her a one-shot slice in half kind of character."
  // It meets the back of the horse, or her from her hips to her crown, whichever is nearest to where the axe came from (`eye`). Through her neck it leans no more than a giant's would, so it's her head that comes off. Gives back the two halves, which fall by themselves.
  split(what, { sweep, eye, along, vel, world }) {
    const m = this.foot.visible ? this.foot : this.ride, ride = m === this.ride, names = ride ? what === 'horse' ? ['horse'] : ['horse', ...HER] : HER; this.group.updateMatrixWorld(true); const bone = (n) => V().setFromMatrixPosition(m.bones[n].matrixWorld), S = ride ? MOUNTED : AFOOT, out = (n) => (n === 'crown' ? S.bones.her_head[2].clone().sub(S.bones.her_head[1]).applyMatrix4(m.bones.her_head.matrixWorld) : n === 'neckCut' ? bone('her_neck').lerp(bone('her_head'), 0.5) : bone(n)); // as she's drawn: the rules may have her on her feet already
    let best = null; for (const s of ride ? what === 'horse' ? ['horse'] : ['horse', 'her'] : ['her']) { const line = SPINES[s].map(out); for (let i = 1; i < line.length; i++) { const at = closestOnSegment(eye, line[i - 1], line[i]), d = at.distanceTo(eye); if (!best || d < best.d - 1e-6) best = { at, d, s, i, line }; } }
    const { at, s, i, line } = best, n = across(at, sweep, eye, along), hips = out(ride ? 'hips' : 'her_hips'), spine = out(ride ? 'chest' : 'her_chest').sub(hips); if (s === 'her' && i === 3) { at.copy(out('neckCut')); n.copy(upright(n, dir(line[3].clone().sub(line[2])))); }
    const two = new Halves(this.scene, names.flatMap((k) => m.parts[k]), at, n, vel, world, sweep, spine, this.limbs(ride, out)); if (what !== 'horse') this.cut = true; if (this.cut) this.ride.visible = this.foot.visible = false; return Object.assign(two, { at });
  }
  // What hangs on what, for `Halves`: a wing's end or a hoof the blade takes off falls by itself, and so does she when it goes through her and not the horse.
  limbs(ride, out) {
    const list = {}, add = (name, root, tip, on, ...bones) => { list[name] = { on, root: out(root), tip: out(tip), has: (b) => bones.some((q) => b.startsWith(q)) }; }, her = ride ? 'her' : null;
    add('spear', 'her_handR', 'her_handR', null, 'her_handR'); list.spear.loose = true; // she drops it. In her hand it's a pole that lifts her off the ground
    for (const k of ['L', 'R']) { add('arm' + k, 'her_arm' + k, 'her_hand' + k, her, 'her_arm' + k, 'her_forearm' + k, 'her_hand' + k); add('leg' + k, 'her_thigh' + k, 'her_foot' + k, her, 'her_thigh' + k, 'her_shin' + k, 'her_foot' + k); if (ride) { add('wing' + k, `wing${k}1`, `wing${k}3`, null, 'wing' + k); add('fore' + k, `fore${k}_upper`, `fore${k}_hoof`, null, 'fore' + k); add('hind' + k, `hind${k}_upper`, `hind${k}_hoof`, null, 'hind' + k); } }
    if (ride) add('her', 'her_hips', 'crown', null, 'her_'); return list; // last, so her arms and legs are found first
  }
  dispose() { this.scene.remove(this.group); this.group.remove(this.ride, this.foot); this.ride.visible = this.foot.visible = true; kept.ride.push(this.ride); kept.foot.push(this.foot); }
}
