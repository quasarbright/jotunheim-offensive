// Where a blade goes through an arm or a leg, so it comes off right there. Mike: "his limbs should chop where you chop them. same with everyone".
// This only decides the place and the slant. What counts as a hit, and which limb is out, is for game.js.
import { V, clamp, dir, lerp } from './math.js';
import { closestOnSegment } from './world.js';

// How far down an arm or leg a cut can be: 0 to 1 from shoulder to elbow or hip to knee, 1 to 2 from there to the wrist or ankle. `from` keeps clear of the body, and `to` of the hand or foot: that always goes as one. `plain`: where it goes when no blade did it, like a beam. `ahead`: how long her way on still counts (s), since a hit is settled just before the blades are there. `solid`: how long the piece that's coming off still stops her (s), so a slash that goes on to his neck gets there as before. `off`: where the blades cross only counts when it's no more than this much further from her than the nearest spot (m).
export const CHOP = { from: { hand: 0.36, foot: 0.36 }, to: { hand: 1.94, foot: 1.93 }, plain: { hand: 1.74, foot: 1.76 }, ahead: 0.08, solid: 0.3, off: 0.5 };
export const CHAIN = { hand: ['shoulder', 'elbow', 'wrist'], foot: ['hip', 'knee', 'ankle'] };
const BONES = { hand: ['upperArm', 'foreArm', 'hand'], foot: ['thigh', 'shin', 'foot'] };
// A part as the rules name it (`calfL`, `wristR`, `handR`, `foreL`) as the limb it's on and its side.
export const limbOf = (part) => { const s = part.slice(-1); return /^(calf|leg|foot)/.test(part) ? ['foot', s] : /^(wrist|hand|arm|fore)/.test(part) ? ['hand', s] : null; };
const joints = (t, limb, s) => CHAIN[limb].map((n) => t.joints[n + s]);
const along = ([a, b, c], u) => (u <= 1 ? a.clone().lerp(b, u) : b.clone().lerp(c, u - 1));
// The two ways the axes go as she swings (one of them without a cross), and the plane each lies in.
export function swings({ tilt, pitch, yaw, side, cross }) {
  const ahead = V(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), right = V(Math.cos(yaw), 0, -Math.sin(yaw)), over = right.clone().cross(ahead);
  const way = (k) => right.clone().multiplyScalar(-side * Math.cos(tilt) * k).addScaledVector(over, Math.sin(tilt)); return { ahead, ways: cross > 0.5 ? [way(1), way(-1)] : [way(1)] };
}
// Where she's going through it: as near to her as it gets on her way past. `blade`: instead, where the blades cross it as they're swinging now, for what she wasn't aiming at, if they do.
export function spot(t, limb, s, p, blade = false) {
  const J = joints(t, limb, s), to = p.pos.clone().addScaledVector(p.vel, CHOP.ahead), low = CHOP.from[limb], high = CHOP.to[limb], N = 40; let u = CHOP.plain[limb], least = Infinity; if (!J[0] || !J[2]) return null;
  const gap = (x) => { const q = along(J, x); return closestOnSegment(q, p.pos, to).distanceTo(q); }, flat = blade && p.slice ? swings(p.slice).ways.map((w) => dir(w.clone().cross(swings(p.slice).ahead))) : [];
  if (!blade) { const r = V(-p.vel.z, 0, p.vel.x); if (r.length() > 0.45 * p.vel.length() && p.vel.lengthSq() > 9) flat.push(dir(r.cross(p.vel))); } /* level with her on her way past, rather than higher up an arm that leans her way */
  const near = () => { for (let i = 0; i <= N; i++) { const x = lerp(low, high, i / N), d = gap(x); if (d < least - 1e-6) { least = d; u = x; } } };
  for (const n of flat) { const over = (x) => along(J, x).sub(p.pos).dot(n); for (let i = 0, a = over(low); i < N; i++) { const x = lerp(low, high, i / N), y = lerp(low, high, (i + 1) / N), b = over(y); if (a > 0 !== b > 0) { const at = lerp(x, y, a / (a - b)), d = gap(at); if (d < least) { least = d; u = at; } } a = b; } }
  if (flat.length) { const way = least, on = u; least = Infinity; near(); if (way < least + CHOP.off) u = on; } /* a slash straight up or down lies along a leg, and would cross it anywhere */ else near(); return { u: clamp(u, low, high), at: along(J, u) };
}
// Marks the cut on him, and gives the spot. `p`: her, or null when it wasn't her axes. `n`: which way the piece that comes off is, in his own space, and `axis` the way the limb ran there.
export function chop(t, limb, s, p, blade = false) {
  const J = joints(t, limb, s); if (!J[0] || !J[2]) return null; const own = (v) => V(v.x * t.cos - v.z * t.sin, v.y, v.x * t.sin + v.z * t.cos);
  const on = p && spot(t, limb, s, p, blade), u = on ? on.u : CHOP.plain[limb], at = along(J, u), i = u <= 1 ? 0 : 1, axis = dir(J[i + 1].clone().sub(J[i])); let n = null;
  if (p && p.slice) { const to = at.clone().sub(p.pos), { ways, ahead } = swings(p.slice), list = ways.map((w) => w.clone().cross(to.lengthSq() > 0.04 ? dir(to) : ahead)).filter((c) => c.lengthSq() > 0.02).map((c) => { c.normalize(); return c.dot(axis) < 0 ? c.negate() : c; }); n = list.sort((a, b) => b.dot(axis) - a.dot(axis))[0]; }
  t.cuts[limb + s] = { u, n: own(n || axis), axis: own(axis), solid: CHOP.solid }; return at;
}
// The same for his neck: which way up is out of the cut, in his own space.
export function chopNeck(t, p) {
  if (!p.slice || t.cos === undefined) return; const { ways, ahead } = swings(p.slice), to = t.point('neckSpot', p.pos).sub(p.pos), n = ways.map((w) => w.clone().cross(to.lengthSq() > 0.04 ? dir(to) : ahead)).filter((c) => c.lengthSq() > 0.02).map((c) => (c.y < 0 ? c.negate() : c).normalize()).sort((a, b) => b.y - a.y)[0]; if (n) t.cuts.neck = V(n.x * t.cos - n.z * t.sin, n.y, n.x * t.sin + n.z * t.cos);
}
// Whether that arm or leg is off now, and where.
export const cutOn = (t, limb, s) => ((limb === 'hand' ? t.severed[s] : t.footless[s]) && t.cuts && t.cuts[limb + s]) || null;
export const stumpAt = (t, limb, s) => { const c = cutOn(t, limb, s); return c ? along(joints(t, limb, s), c.u) : null; };
// His body without what's gone, for everything that touches it. The same pieces in the same order: one that's off is only a speck at the end of the stump.
export function left(t, shape) {
  let out = shape; for (const limb of ['hand', 'foot']) for (const s of ['L', 'R']) {
    const c = cutOn(t, limb, s); if (!c || c.solid > 0) continue; const at = stumpAt(t, limb, s), i = c.u <= 1 ? 0 : 1, J = joints(t, limb, s), up = at.clone().addScaledVector(dir(J[i].clone().sub(at)), 0.05), names = BONES[limb].map((n) => n + s);
    out = out.map((q) => { const k = names.indexOf(q.bone); return k < i || k < 0 ? q : k === i ? { ...q, b: at } : { ...q, a: up, b: at, r: 0.05 }; });
  }
  return out;
}
// A hook in the part that's gone slides up to the end of what's left, and holds. False when there's nothing there to hold on to.
export function rehook(t, limb, s, h) {
  const c = cutOn(t, limb, s); if (!c || h.giant !== t || !h.bone || !h.local) return; const i = c.u <= 1 ? 0 : 1, k = BONES[limb].indexOf(h.bone.slice(0, -1)); if (k < i || h.bone.slice(-1) !== s) return;
  const J = joints(t, limb, s), long = J[i].distanceTo(J[i + 1]), end = (c.u - i) * long - 0.25, out = h.localOut.clone().sub(h.local); if (k === i && h.local.y <= end) return;
  const from = t.toWorld(h.bone, h.local), bone = BONES[limb][i] + s, q = t.shape.find((x) => x.bone === bone); if (!q) return false; const at = t.toWorld(bone, V(0, end, 0)), side = from.sub(at), y = dir(J[i + 1].clone().sub(J[i])); side.addScaledVector(y, -side.dot(y)); if (side.lengthSq() < 0.01) side.copy(t.forward); at.addScaledVector(dir(side), q.r * 0.9);
  const way = k === i ? t.toWorld(bone, h.local.clone().add(out)).sub(t.toWorld(bone, h.local)) : dir(side); h.bone = bone; h.local = t.toLocal(bone, at); h.localOut = t.toLocal(bone, at.clone().add(way));
}
