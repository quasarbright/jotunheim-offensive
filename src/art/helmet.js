// A warrior's helmet: all of it black ice split by white cracks, from the dome and the mask to the bell that hangs over the back and the sides of his neck. One cut breaks all of it.
// Black with white cracks always means it can be broken, and glowing ice always means a weak point. The cracks are where it comes apart, so each piece is built on its own.
// It's built like the head: small, round the neck joint. `look.head` is the head's half width and depth.
import { THREE, V, dir, lerp, rng } from '../math.js';
import { Skin } from './body.js';
import { BLACK, RIM, EDGE, UNDER, LIT, CRACKS, smith, walk } from './cracks.js';

const C = (h) => new THREE.Color(h), STEEL = C(0x7f97ab), W = { a: 1 };
// The mask round his eyes. `hole` and `edge` are half of it, going round: the hole, then the outer edge. The holes are round, with a straight side at the nose, and the lower edge climbs from a point at the nose up to the ears.
export const GUARD = {
  hole: [[0.17, 0.79], [0.32, 0.775], [0.48, 0.795], [0.6, 0.845], [0.68, 0.925], [0.685, 1.015], [0.54, 1.055], [0.34, 1.025], [0.19, 0.945]],
  edge: [[0, 0.5], [0.3, 0.61], [0.62, 0.7], [0.86, 0.82], [0.98, 1.04], [0.88, 1.27], [0.5, 1.32], [0.2, 1.24], [0, 1.1]],
  z: (x) => -(1.23 - 0.74 * Math.max(0, Math.abs(x) - 0.19) ** 2 + 0.1 * Math.max(0, 1 - Math.abs(x) / 0.13)), // a ridge down the nose
};
const DOME = [[1.34, 1.05], [1.55, 1.02], [1.75, 0.9], [1.93, 0.66], [2.04, 0.35], [2.09, 0.05]];

// `plain` leaves every crack out.
export function helmet(look, seed = 1, top = 'bare', plain = false) {
  const cracks = (n) => (!plain ? CRACKS[n][own] : ['mask', 'brow'].includes(n) ? [[], []] : []), [fw, fd] = look.head, rand = rng(seed * 7 + 3), pieces = [], all = new Skin(['a']), h = (x, y, z) => V(x * fw, y, z * fd), ring = (a, y, k) => { const x = Math.cos(a), z = Math.sin(a); return h(x * 1.05 * k, y, (z < 0 ? z * 1.13 : z * 1.09) * k); };
  const { piece, plate } = smith(rand, pieces, all), own = { horns: 0, spike: 1, bare: 2 }[top];
  // The bell over his neck: from the brow band down to a jagged hem, wider at the bottom.
  plate((u, r, up) => { const v = r / 4, wide = lerp(0.12, 0.5, v), a = lerp(-wide, Math.PI + wide, u / 7), hem = v > 0.9 ? 0.13 * Math.abs(Math.sin(u * Math.PI)) : 0; return ring(a, 1.14 - 1.76 * v + hem, 1.05 + 0.03 * v + 0.27 * v ** 2.2 + up); }, 7, 4, cracks('bell'), { bits: 9 });
  // The dome, from the top down to under the brow band.
  plate((u, r, up) => { const q = Math.max(0, Math.min(5, 5 - r)), i = Math.min(4, Math.floor(q)), [y, k] = [0, 1].map((n) => lerp(DOME[i][n], DOME[i + 1][n], q - i)); return ring(u / 7 * 6.283, y + up * (1.1 - Math.min(1, k)), k + up * Math.min(1, k)); }, 7, 5, cracks('dome'), { closed: true, bits: 9 });
  // The band round the brow, in arcs, with rivets.
  const middle = h(0, 1.1, 0), rivet = (s, p, size = 0.075) => { const o = dir(p.clone().sub(middle)), u = dir(o.clone().cross(V(0.1, 1, 0.05))), v = o.clone().cross(u), r = size * 0.56, loop = (k, up) => ({ w: W, pts: Array.from({ length: 6 }, (_, i) => p.clone().addScaledVector(u, Math.cos(i * 1.047) * r * k).addScaledVector(v, Math.sin(i * 1.047) * r * k).addScaledVector(o, up)) }); s.loft([loop(1, -0.03), loop(0.85, 0.022), loop(0.35, 0.036)], () => STEEL, { capStart: false }); };
  for (let i = 0; i < 6; i++) piece((s) => { const n = 4, a = (m) => (i + m / n) * 1.0472, low = (q) => 1.1 - 0.12 * Math.max(0, Math.sin(q)); for (let m = 0; m < n; m++) { const [q, t] = [a(m), a(m + 1)]; s.patch([ring(q, low(q), 1.1), ring(t, low(t), 1.1), ring(t, 1.38, 1.1), ring(q, 1.38, 1.1)], W, RIM, middle); s.patch([ring(q, 1.38, 1.1), ring(t, 1.38, 1.1), ring(t, 1.4, 1.02), ring(q, 1.4, 1.02)], W, RIM, middle); s.patch([ring(q, low(q), 1.1), ring(t, low(t), 1.1), ring(t, low(t), 1.02), ring(q, low(q), 1.02)], W, UNDER, h(0, 1.4, 0)); } for (const c of cracks('band')) if (Math.floor(c[1][0] * 6) === i) walk(c, rand, (g, o, w0, w1) => { const at = ([u, v], d) => { const q = u * 6.283 + d; return ring(q, lerp(1.385, low(q) - 0.005, v), 1.112); }; s.patch([at(g, w0 / 2), at(g, -w0 / 2), at(o, -w1 / 2 - 0.012), at(o, w1 / 2 + 0.012)], W, LIT(), middle); }, 0.3); for (const m of [1, 3]) rivet(s, ring(a(m), 1.28, 1.105), 0.07); });
  // The mask: thick, with sloped edges inside the holes, and cracks out of the corners of the eyes.
  const { hole, edge, z } = GUARD, m = hole.length, between = ([x, y], [u, v], t) => [x + (u - x) * t, y + (v - y) * t]; for (const k of [-1, 1]) {
    const p = ([x, y], back = 0) => h(k * x, y, z(x) + back), inside = h(k * 0.45, 0.95, 0), line = (s, all, on) => { for (const c of all) walk(c, rand, (a, b, w0, w1) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], at = (q, o) => on([q[0] + n[0] * o, q[1] + n[1] * o]); s.patch([at(a, w0 / 2), at(b, w1 / 2), at(b, -w1 / 2), at(a, -w0 / 2)], W, LIT(), inside); }, 0.8); };
    piece((s) => { for (let i = 0; i < m; i++) { const j = (i + 1) % m, H = [hole[i], hole[j]], E = [edge[i], edge[j]], B = [between(H[0], E[0], 0.16), between(H[1], E[1], 0.16)], R = i < m - 1 ? [between(H[0], E[0], 0.84), between(H[1], E[1], 0.84)] : E;
      s.patch([p(B[0], -0.02), p(B[1], -0.02), p(R[1], -0.02), p(R[0], -0.02)], W, BLACK[2], inside); if (i < m - 1) s.patch([p(R[0], -0.02), p(R[1], -0.02), p(E[1], 0.05), p(E[0], 0.05)], W, RIM, inside);
      s.patch([p(H[0], 0.1), p(H[1], 0.1), p(B[1], -0.02), p(B[0], -0.02)], W, RIM, h(k * 0.48, 0.93, z(0.48)).multiplyScalar(2).sub(h(k * 0.48, 0.93, z(0.48) - 1.2)));
      if (i < m - 1) s.patch([p(E[0], 0.05), p(E[1], 0.05), p(E[1], 0.24), p(E[0], 0.24)], W, UNDER, h(k * 0.45, 0.95, z(0.45) + 0.08)); }
      line(s, cracks('mask')[k > 0 ? 1 : 0], (q) => p(q, -0.034)); });
    // The brow lies over the top of the mask and sweeps down to a point between the eyes.
    const under = [[0, 0.86], [0.2, 1.1], [0.5, 1.2], [0.82, 1.2], [1.0, 1.1]], over = [[0, 1.42], [0.2, 1.4], [0.5, 1.42], [0.85, 1.43], [1.04, 1.4]], q = ([x, y], out) => h(k * x, y, z(x) * (x > 0.9 ? 0.94 : 1) - out);
    piece((s) => { for (let i = 0; i < 4; i++) { const u = [under[i], under[i + 1]], o = [over[i], over[i + 1]], v = u.map((c, n) => between(c, o[n], 0.16)); s.patch([q(v[0], 0.08), q(v[1], 0.08), q(o[1], 0.05), q(o[0], 0.05)], W, BLACK[1], inside); s.patch([q(u[0], 0.05), q(u[1], 0.05), q(v[1], 0.08), q(v[0], 0.08)], W, RIM, inside);
      s.patch([q(u[0], 0.05), q(u[1], 0.05), q(u[1], -0.06), q(u[0], -0.06)], W, UNDER, h(k * 0.5, 1.6, z(0.5))); s.patch([q(o[0], 0.05), q(o[1], 0.05), q(o[1], -0.12), q(o[0], -0.12)], W, UNDER, h(k * 0.5, 1.0, z(0.5))); }
      line(s, cracks('brow')[k > 0 ? 1 : 0], (c) => q(c, 0.096));
      for (const c of [[0.2, 1.27], [0.84, 1.31]]) rivet(s, q(c, 0.075), 0.055); });
  }
  // The cap, with a spike on one of them, and horns on another.
  const disk = (r, y, n = 8) => ({ w: W, pts: Array.from({ length: n }, (_, i) => h(Math.cos((i + 0.5) / n * 6.283) * r, y, Math.sin((i + 0.5) / n * 6.283) * r)) });
  piece((s) => { s.loft([disk(0.3, 2.05), disk(0.28, 2.13), disk(0.12, 2.15)], () => RIM); if (top === 'spike') s.loft([disk(0.085, 2.12, 6), disk(0.06, 2.28, 6), disk(0.008, 2.54, 6)], (i) => (i ? EDGE : RIM)); });
  if (top === 'horns') for (const k of [-1, 1]) piece((s) => { const at = [[1.0, 1.5, 0.0, 0.25], [1.46, 1.56, -0.04, 0.22], [1.52, 1.58, -0.05, 0.21], [1.8, 1.8, -0.1, 0.16], [1.92, 2.14, -0.16, 0.02]], mid = at.map(([x, y, z]) => V(k * x, y, z)), n = at.length - 1; // short, thick horns out of the sides, with a crack round each
    s.loft(at.map(([, , , r], i) => { const al = dir(mid[Math.min(i + 1, n)].clone().sub(mid[Math.max(0, i - 1)])), f = V(0, 0, 1), e = dir(al.clone().cross(f)); return { w: W, pts: Array.from({ length: 6 }, (_, q) => { const a = q / 6 * 6.283, c = mid[i].clone().addScaledVector(e, Math.cos(a) * r * 0.85).addScaledVector(f, Math.sin(a) * r).add(V(i === 1 || i === 2 ? (q % 2 ? 0.05 : -0.04) * k : 0, 0, 0)); return h(c.x, c.y, c.z); }) }; }), (i) => [RIM, RIM, BLACK[2], RIM][i]);
    const on = ([a, t], up = 1.05) => { const i = Math.min(n - 1, Math.floor(t)), q = t - i, al = dir(mid[i + 1].clone().sub(mid[i])), e = dir(al.clone().cross(V(0, 0, 1))), r = lerp(at[i][3], at[i + 1][3], q) * up, w = a * 6.283, c = mid[i].clone().lerp(mid[i + 1], q).addScaledVector(e, Math.cos(w) * r * 0.85).addScaledVector(V(0, 0, 1), Math.sin(w) * r); return h(c.x, c.y, c.z); };
    for (const c of CRACKS.horn[k > 0 ? 1 : 0]) walk(c, rand, (a, b, w0, w1) => { const p = on(a), o = on(b), inside = on(a, 0), side = dir(o.clone().sub(p).cross(p.clone().sub(inside))); s.patch([p.clone().addScaledVector(side, w0 / 2), o.clone().addScaledVector(side, w1 / 2), o.clone().addScaledVector(side, -w1 / 2), p.clone().addScaledVector(side, -w0 / 2)], W, LIT(), inside); }, 0.8); });
  return { geometry: all.geometry(), pieces };
}
