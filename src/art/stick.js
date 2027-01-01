// Where the hook sits on the witches, the wolf and the valkyrie. Their rules know them as a few thick rods, so a hook that only follows those hangs in the air beside a wing or a sleeve. Mike: "when you hook a Valkyrie, usually your hook ends up just floating. It should stick to the actual geometry of the Valkyrie".
// So it's drawn on the nearest spot of the body you see, and stays on that bit of skin however it bends. Only the picture: what pulls her is still the spot the rules have (`h.target`).
import { THREE, V, clamp, dir } from '../math.js';
import { biteTurn } from '../player.js';

const SLIDES = 0.15; // how long (s) it takes to get over to what's left of her when the part it was in goes to pieces
const TURNED = 0.35; // a face turned away from her counts as this much farther (m), so the hook goes in on the side she threw it from
const seats = new WeakMap();
// The hook as it's drawn: itself, or sitting on a body.
export const seated = (h) => seats.get(h)?.shown || h;

// The spot of triangle abc nearest to p, as how much of each corner.
function nearest(p, a, b, c) {
  const t = new THREE.Triangle(a, b, c), at = t.closestPointToPoint(p, V()), k = t.getBarycoord(at, V()); return k && { at, k };
}
// Every corner of a drawn mesh where it is right now.
function corners(m) {
  const P = m.geometry.attributes.position, n = P.count, out = new Float32Array(n * 3); if (!m.isSkinnedMesh) { const v = V(); for (let i = 0; i < n; i++) v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).toArray(out, i * 3); return out; }
  const S = m.geometry.attributes.skinIndex, W = m.geometry.attributes.skinWeight, pre = m.matrixWorld.clone().multiply(m.bindMatrixInverse), M = m.skeleton.bones.map((b, i) => pre.clone().multiply(b.matrixWorld).multiply(m.skeleton.boneInverses[i]).multiply(m.bindMatrix).elements);
  for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); for (let q = 0; q < 4; q++) { const w = W.getComponent(i, q); if (!w) continue; const e = M[S.getComponent(i, q)]; for (let r = 0; r < 3; r++) out[i * 3 + r] += w * (e[r] * x + e[4 + r] * y + e[8 + r] * z + e[12 + r]); } }
  return out;
}
const shown = (m) => { for (let o = m; o; o = o.parent) if (!o.visible) return false; return true; };
const corner = (m, i) => m.getVertexPosition(i, V()).applyMatrix4(m.matrixWorld);
// The bone that moves corner `i` the most, or the mesh itself.
function holds(m, i) { if (!m.isSkinnedMesh) return m; const S = m.geometry.attributes.skinIndex, W = m.geometry.attributes.skinWeight; let q = 0; for (let k = 1; k < 4; k++) if (W.getComponent(i, k) > W.getComponent(i, q)) q = k; return m.skeleton.bones[S.getComponent(i, q)]; }
const turnOf = (o) => o.getWorldQuaternion(new THREE.Quaternion());

// The bit of skin nearest to `at`, for a hook that came from `from`. `not`: meshes it can't go in.
export function bite(root, at, from, not = []) {
  let best = null; const a = V(), b = V(), c = V(), n = V(), way = dir(at.clone().sub(from));
  root.updateMatrixWorld(true); root.traverse((m) => {
    if (!m.isMesh || not.includes(m) || m.isInstancedMesh || !m.geometry.attributes.position || m.material.isShaderMaterial || m.material.isMeshBasicMaterial || !shown(m)) return;
    const X = corners(m), I = m.geometry.index, count = I ? I.count : X.length / 3, id = (i) => (I ? I.getX(i) : i);
    for (let i = 0; i < count; i += 3) {
      const p = id(i) * 3, q = id(i + 1) * 3, r = id(i + 2) * 3; if (best) { const far = best.far; if (Math.min(X[p], X[q], X[r]) > at.x + far || Math.max(X[p], X[q], X[r]) < at.x - far || Math.min(X[p + 1], X[q + 1], X[r + 1]) > at.y + far || Math.max(X[p + 1], X[q + 1], X[r + 1]) < at.y - far || Math.min(X[p + 2], X[q + 2], X[r + 2]) > at.z + far || Math.max(X[p + 2], X[q + 2], X[r + 2]) < at.z - far) continue; }
      a.fromArray(X, p); b.fromArray(X, q); c.fromArray(X, r); const s = nearest(at, a, b, c); if (!s) continue; n.subVectors(b, a).cross(c.clone().sub(a)); if (n.lengthSq() < 1e-12) continue; n.normalize();
      const far = s.at.distanceTo(at) + (n.dot(way) > 0 ? TURNED : 0); if (!best || far < best.far) best = { far, m, ids: [p / 3, q / 3, r / 3], k: s.k.clone(), at: s.at.clone(), n: n.clone() };
    }
  });
  if (!best) return null; const { m, ids, k } = best; best.bone = holds(m, ids[['x', 'y', 'z'].reduce((u, w, i) => (k.getComponent(i) > k.getComponent(u) ? i : u), 0)]);
  if (best.n.dot(way) > 0) best.n.negate(); return best;
}
// Where that bit of skin is now.
export function sits(s) { s.m.updateWorldMatrix(true, false); return V().addScaledVector(corner(s.m, s.ids[0]), s.k.x).addScaledVector(corner(s.m, s.ids[1]), s.k.y).addScaledVector(corner(s.m, s.ids[2]), s.k.z); }

// Once a frame, after the bodies are posed and before she is. `art`: how what she's hooked to is drawn.
// `alpha`: how far she's drawn from her last step to this one. At a valkyrie's speed that's a meter.
export function seat(h, art, from, alpha = 1, dt = 0) {
  let s = seats.get(h); const t = h.giant, out = h.state === 'flying' || h.state === 'attached';
  if (!out || !t) { if (s && h.state === 'returning') { s.shown.state = h.state; return; } seats.delete(h); return; } // on its way back the rope starts from where it sat
  if (!t.aloft && !t.beast && !t.grand || !art?.group) { seats.delete(h); return; }
  art.group.updateMatrixWorld(true); const same = s && s.giant === t && s.local.distanceToSquared(h.local) < 1e-6; // by value: a replay makes the spot anew every step
  if (!same || !shown(s.on.m)) {
    const at = t.toWorld(h.bone, h.local).add(t.prevPos.clone().sub(t.pos).multiplyScalar(1 - alpha)), on = bite(art.group, at, from, same && art.held || []); if (!on) { seats.delete(h); return; }
    const was = same && { at: s.shown.target.clone(), turn: s.shown.turn.clone(), left: SLIDES }; s = { on, giant: t, local: h.local.clone(), way: dir(at.clone().sub(from)), was, shown: { target: on.at, turn: new THREE.Quaternion() } }; seats.set(h, s); s.turn = turnOf(on.bone).invert().multiply(biteTurn(on.n, s.way));
  }
  const o = s.shown; o.target = sits(s.on); o.giant = t; if (h.size) o.size = h.size; if (h.sink !== undefined) o.sink = h.sink; o.turn.copy(turnOf(s.on.bone)).multiply(s.turn); o.state = h.state;
  if (s.was) { const k = (s.was.left -= dt) / SLIDES; if (k > 0) { o.target.lerp(s.was.at, k); o.turn.slerp(s.was.turn, k); } else s.was = null; }
}
