// A body cut in two: each half is one solid piece in the pose it had, with a flat face of ice where the blade went. They part, fall, land on whatever is under them, tip over and lie still.
import { THREE, V, dir } from '../math.js';
import { halves, standing, through, CLEAN } from './limb.js';
import { poly } from './look.js';
import { SOLID } from '../world.js';

// `part`: how fast they come apart (m/s), `slide`: how fast the upper half slides off the lower, `turn`: how fast each tips away from the other (radians a second), `roll`: and over onto its side, `fall`: how hard they fall, `hop`: how much of a landing they keep, `grip`: how much they rub, `calm`: how fast a tumble dies out, `tip`: how fast legs give way (radians a second).
export const HALVES = { part: 5.5, slide: 7, turn: 2.6, roll: 2.4, fall: 40, hop: 0.12, grip: 0.6, calm: 1.2, tip: 4.2, sink: 0.12 };
export const FACE = poly({ near: true, rim: 0, side: THREE.DoubleSide, emissive: CLEAN.emissive }); FACE.userData.near.value = 3; // the same faces as the witch's, but these are big enough to fill the screen as you fly between them, so they fade at the lens like his fur
const STEP = 1 / 120, UP = V(0, 1, 0), WAYS = []; for (let i = 0; i < 40; i++) { const y = 1 - 2 * (i + 0.5) / 40, a = i * 2.4, r = Math.sqrt(1 - y * y); WAYS.push([Math.cos(a) * r, y, Math.sin(a) * r]); }

// Several faces as one, so a cut through a wing full of feathers is still one thing to draw.
const joined = (list) => { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const all = list.map((q) => q.attributes[k].array), out = new Float32Array(all.reduce((n, a) => n + a.length, 0)); let i = 0; for (const a of all) { out.set(a, i); i += a.length; } g.setAttribute(k, new THREE.BufferAttribute(out, 3)); } return g; };

export class Halves {
  // `meshes`: the whole body as it's drawn now. The cut goes through `at` and faces `n`. `vel`: how it was going. `sweep`: the way the blade went, which drags the upper half off the lower one. `spine`: the way the body runs; a half that comes down on its legs is pushed over sideways round it, because nothing holds them up any more.
  // `limbs`: what hangs on the body, { name: { on: the limb it hangs on or null, root and tip: where, has: which bones, loose: true if it's only held and always falls by itself } }. Whatever the cut takes off a limb falls by itself, or it would float beside the half it's nearest to.
  constructor(scene, meshes, at, n, vel, world, sweep = V(), spine = null, limbs = null) {
    this.scene = scene; this.world = world; this.age = 0; this.left = 0; const w = n.dot(at), piece = limbs && ((bone, k) => { for (let l = Object.keys(limbs).find((q) => limbs[q].has(bone)); l; l = limbs[l].on) if (limbs[l].loose || (limbs[l].root.dot(n) > w ? 0 : 1) !== k && (limbs[l].tip.dot(n) > w ? 0 : 1) === k) return l + k; /* only its end: a bit of shoulder past the blade stays on the body */ return null; }), cut = meshes.map((m) => ({ m, at: standing(m, n, w) })).map((c) => ({ ...c, two: halves(c.m, n, w, piece, c.at) })), faces = through(meshes, n, w, cut.map((c) => c.at)), ends = [...new Set(cut.flatMap((c) => Object.keys(c.two.ends)))]; this.faces = faces.length; if (spine) { this.over = dir(V(spine.x, 0, spine.z)); if (UP.clone().cross(this.over).dot(sweep) > 0) this.over.negate(); }
    this.list = [[1, 0], [-1, 1], ...ends.map((e) => [e.endsWith('0') ? 1 : -1, e])].map(([side, k]) => {
      const own = (c) => (typeof k === 'number' ? c.two[k] : c.two.ends[k]), parts = cut.filter(own).map((c) => [own(c), c.m.material]), flat = faces.filter((f) => ((piece && piece(f.bone, side > 0 ? 0 : 1)) ?? (side > 0 ? 0 : 1)) === k).map((f) => f.face); if (!parts.length) return null; const box = new THREE.Box3(); for (const [g] of parts) box.union(new THREE.Box3().setFromBufferAttribute(g.attributes.position));
      const mid = box.getCenter(V()), far = WAYS.map(() => [-Infinity, 0, 0, 0]); for (const [g] of parts) { const P = g.attributes.position.array, skip = Math.max(36, Math.ceil(P.length / 1500) * 3); for (let i = 0; i < P.length; i += skip) for (let j = 0; j < WAYS.length; j++) { const d = P[i] * WAYS[j][0] + P[i + 1] * WAYS[j][1] + P[i + 2] * WAYS[j][2]; if (d > far[j][0]) far[j] = [d, P[i], P[i + 1], P[i + 2]]; } }
      const group = new THREE.Group(); group.position.copy(mid); for (const [g, m] of [...parts, ...(flat.length ? [[joined(flat), FACE]] : [])]) { const q = new THREE.Mesh(g, m); q.position.copy(mid).negate(); q.castShadow = q.receiveShadow = true; group.add(q); } scene.add(group);
      const feet = far.map(([, x, y, z]) => V(x, y, z).sub(mid)), r = feet.reduce((a, f) => a + f.length(), 0) / feet.length;
      return { group, side, legs: typeof k === 'number', mid: group.position, feet, r, inertia: 0.45 * r * r, v: vel.clone().addScaledVector(n, side * HALVES.part).addScaledVector(V(sweep.x, 0, sweep.z), side > 0 ? HALVES.slide * n.y : 0), w: dir(UP.clone().cross(n).addScaledVector(UP, 0.2)).multiplyScalar(-side * HALVES.turn).addScaledVector(n, side * HALVES.roll * (1 - 0.6 * n.y)), still: 0, floor: null };
    }).filter(Boolean);
  }
  update(dt) { if (this.gone) return; this.age += dt; this.left = Math.min(0.1, this.left + dt); while (this.left >= STEP) { this.left -= STEP; for (const o of this.list) if (o.still < 0.25) this.step(o); } }
  step(o) {
    const { mid, v, w, group } = o; v.y -= HALVES.fall * STEP; const go = V(v.x, 0, v.z), far = go.length();
    if (far > 1) { const wall = this.world.raycast(mid, go.divideScalar(far), far * STEP + o.r * 0.6, SOLID); if (wall && v.dot(wall.normal) < 0) v.addScaledVector(wall.normal, -1.2 * v.dot(wall.normal)); }
    mid.addScaledVector(v, STEP); const turn = w.length(); if (turn > 1e-5) group.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(w.clone().divideScalar(turn), turn * STEP)).normalize(); w.multiplyScalar(Math.exp(-HALVES.calm * STEP));
    if (!o.floor || (o.ticks = (o.ticks || 0) + 1) % 6 === 0) { const down = this.world.raycast(mid.clone().add(V(0, 0.5, 0)), V(0, -1, 0), 80, SOLID); o.floor = down && down.normal.y > 0.3 ? { p: down.point, n: down.normal } : { p: V(), n: UP }; }
    const { p, n } = o.floor; let deep = 0, touching = 0, lever = null; for (const f of o.feet) {
      const r = f.clone().applyQuaternion(group.quaternion), by = -(r.clone().add(mid).sub(p).dot(n) + HALVES.sink); if (by <= 0) continue; touching++; if (by > deep) { deep = by; lever = r.clone().cross(n); } const at = v.clone().add(w.clone().cross(r)), vn = at.dot(n), rn = r.clone().cross(n); if (vn >= 0) continue; const j = -vn * (vn < -3 ? 1 + HALVES.hop : 1) / (1 + rn.lengthSq() / o.inertia);
      v.addScaledVector(n, j); w.addScaledVector(rn, j / o.inertia); const t = at.addScaledVector(n, -vn), s = t.length(); if (s > 1e-4) { t.divideScalar(-s); const rt = r.clone().cross(t), k = Math.min(HALVES.grip * j, s / (1 + rt.lengthSq() / o.inertia)); v.addScaledVector(t, k); w.addScaledVector(rt, k / o.inertia); }
    }
    if (touching && o.legs && this.over && UP.clone().applyQuaternion(group.quaternion).y > 0.3) { const more = HALVES.tip - w.dot(this.over); if (more > 0) w.addScaledVector(this.over, more * Math.min(1, STEP * 25)); o.still = 0; touching = 0; }
    if (deep) { const k = deep * 0.3 / (1 + lever.lengthSq() / o.inertia), turn = lever.length() * k / o.inertia; mid.addScaledVector(n, k); if (turn > 1e-6) group.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(lever.normalize(), turn)); /* out of the ground by tipping as much as by rising, or a long spear would lift her into the air */ if (!o.landed) o.landed = this.age; } o.still = touching > 2 && v.length() < 0.6 && w.length() < 0.35 ? o.still + STEP : 0;
  }
  clear() { if (this.gone) return; this.gone = true; for (const o of this.list) { this.scene.remove(o.group); for (const q of o.group.children) q.geometry.dispose(); } }
}
