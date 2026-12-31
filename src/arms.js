// How a giant's arm can move. Each arm is four angles: where the upper arm points (up, back), how far it is rolled about its own
// length, and how far the elbow is bent. Those angles have a person's limits, and only they move, each at a speed a giant could
// manage. So an arm can't jump, bend the wrong way or cut a corner: to get from over the shoulder to under it, it has to come
// round the side. Bodies, heads, legs and the other arm push it away.
// Everything here is in the space of the torso, for a right arm (x outward). A left arm is the mirror image.
import { V, clamp, clamp01, lerp } from './math.js';

const D = Math.PI / 180, N = 4;
// What an arm is made of and what it can't go through. `solid`: ellipsoids [center, radii]. `flare`: how much a low hand's elbow goes back and out.
export const rig = (o) => ({ fat: 0.45, rise: 0.35, flare: 0, ...o });

// The limits of a shoulder and an elbow. Changes `c`.
export function limit(c) {
  c[0] = clamp(c[0], -103 * D, 78 * D);
  const up = clamp01((c[0] + 45 * D) / (105 * D)); c[1] = clamp(c[1], -118 * D, lerp(52, 34, up) * D);
  const r = Math.hypot(c[0], c[1]), most = 112 * D; if (r > most) { c[0] *= most / r; c[1] *= most / r; }
  c[2] = clamp(c[2], -115 * D, lerp(92, 155, clamp01((c[0] + 25 * D) / (55 * D))) * D); c[3] = clamp(c[3], 6 * D, 146 * D); return c;
}
// How far past its limits an arm is.
export function strain(c) { const l = limit([...c]); return l.reduce((s, v, i) => s + Math.abs(v - c[i]), 0); }

// Joints from angles, as plain numbers: shoulder, elbow, wrist and fingertips, then the way the palm faces, the upper arm points and the elbow bends.
// The shoulder itself rides up and back with the arm. Every giant works this out many times a step, so nothing here makes objects.
const J = new Float64Array(24), T = new Float64Array(24);
function joints(R, c, curl, o) {
  const a = c[0], b = c[1], r = Math.sqrt(a * a + b * b), s = r > 1e-6 ? Math.sin(r) / r : 1, ux = Math.cos(r), uy = a * s, uz = b * s, m = 1 / (1 + ux);
  // -z and y, carried along as x swings to the upper arm
  const fx = uz * m * (1 + ux), fy = uz * m * uy, fz = -1 + uz * m * uz, gx = -uy * m * (1 + ux), gy = 1 - uy * m * uy, gz = -uy * m * uz, ct = Math.cos(c[2]), st = Math.sin(c[2]);
  const nx = fx * ct + gx * st, ny = fy * ct + gy * st, nz = fz * ct + gz * st, ce = Math.cos(c[3]), se = Math.sin(c[3]);
  const lift = clamp01(a / (70 * D) + 0.35), k = 0.75 * curl, ax = ux * ce + nx * se, ay = uy * ce + ny * se, az = uz * ce + nz * se, px = nx * ce - ux * se, py = ny * ce - uy * se, pz = nz * ce - uz * se;
  o[0] = R.shoulder.x - 0.3 * R.rise * lift; o[1] = R.shoulder.y + R.rise * lift; o[2] = R.shoulder.z + 0.35 * R.rise * clamp(b / (50 * D), -1.4, 1);
  o[3] = o[0] + ux * R.upper; o[4] = o[1] + uy * R.upper; o[5] = o[2] + uz * R.upper; o[6] = o[3] + ax * R.fore; o[7] = o[4] + ay * R.fore; o[8] = o[5] + az * R.fore;
  const hx = ax + px * k, hy = ay + py * k, hz = az + pz * k, h = R.hand / Math.sqrt(hx * hx + hy * hy + hz * hz); o[9] = o[6] + hx * h; o[10] = o[7] + hy * h; o[11] = o[8] + hz * h;
  o[12] = px; o[13] = py; o[14] = pz; o[15] = ux; o[16] = uy; o[17] = uz; o[18] = nx; o[19] = ny; o[20] = nz; o[21] = ax; o[22] = ay; o[23] = az; return o;
}
export function place(R, c, curl = 0) { const o = joints(R, c, curl, new Float64Array(24)), v = (i) => V(o[i], o[i + 1], o[i + 2]); return { shoulder: v(0), elbow: v(3), wrist: v(6), fingers: v(9), palm: v(12), upper: v(15), bend: v(18), along: v(21) }; }

// Points along an arm, with how thick it is there: [from joint, to joint, how far between, thickness, 2 for the hand].
const BEADS = [[0, 3, 0.68, 0.55, 0], [0, 3, 0.86, 0.8, 0], [3, 3, 0, 1, 1], [3, 6, 0.33, 1, 1], [3, 6, 0.67, 1, 1], [6, 6, 0, 1, 1], [6, 9, 0.5, 1, 2], [9, 9, 0, 0.6, 2]];
// How deep the arm is in anything: the deepest, and all of it together. `rods`: [a, b, radius, allowed], round things in its way such as the head, legs and the other arm.
const found = { worst: 0, sum: 0 };
function deep(R, c, rods, curl, o = joints(R, c, curl, T)) {
  let worst = 0, sum = 0;
  for (let n = 0; n < 8; n++) {
    const B = BEADS[n], i = B[0], e = B[1], t = B[2], r = R.fat * B[3], x = o[i] + (o[e] - o[i]) * t, y = o[i + 1] + (o[e + 1] - o[i + 1]) * t, z = o[i + 2] + (o[e + 2] - o[i + 2]) * t;
    for (let m = 0; m < R.solid.length; m++) {
      const at = R.solid[m][0], q = R.solid[m][1], dx = x - at.x, dy = y - at.y, dz = z - at.z; if (dx > q.x + r + 0.3 || dy > q.y + r + 0.3 || dy < -q.y - r - 0.3 || dz > q.z + r + 0.3 || dz < -q.z - r - 0.3) continue;
      const ex = dx / q.x, ey = dy / q.y, ez = dz / q.z, k = Math.sqrt(ex * ex + ey * ey + ez * ez), gx = ex / q.x, gy = ey / q.y, gz = ez / q.z, g = Math.sqrt(gx * gx + gy * gy + gz * gz), d = r - (g > 1e-6 ? k * (k - 1) / g : -Math.min(q.x, q.y, q.z)); if (d > 0) { sum += d; if (d > worst) worst = d; }
    }
    for (let m = 0; m < rods.length; m++) {
      const rod = rods[m]; if (rod[3] && B[4] === 2) continue; const a = rod[0], b = rod[1], w = r + rod[2], qx = x - a.x, qy = y - a.y, qz = z - a.z, bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, l = bx * bx + by * by + bz * bz;
      let u = l > 1e-9 ? (qx * bx + qy * by + qz * bz) / l : 0; u = u < 0 ? 0 : u > 1 ? 1 : u; const dx = qx - bx * u, dy = qy - by * u, dz = qz - bz * u, dd = dx * dx + dy * dy + dz * dz; if (dd < w * w) { const d = w - Math.sqrt(dd); sum += d; if (d > worst) worst = d; }
    }
  }
  found.worst = worst; found.sum = sum; return found;
}
export const depth = (R, c, rods, curl = 0) => ({ ...deep(R, c, rods, curl) });

// How far an arm is from the kind of reach that was asked for, and one of each kind to start from.
const wrong = (g, zone) => (zone > 0 ? 4 * Math.max(0, 0.75 - g[0]) + 4 * Math.max(0, 1.1 - g[2]) : zone < 0 ? 3 * Math.max(0, g[0] + 0.1) : 0), SEED = { 1: [55 * D, 30 * D, 145 * D, 125 * D], '-1': [-50 * D, 45 * D, -95 * D, 90 * D] };
// The most natural way to put the wrist at `to`, starting from the angles `was`.
// `zone`: 1 to come over the shoulder, -1 to come under it, 0 for whichever is easier. `at`: which way round its elbow was last time, to look near there first.
export function solve(R, to, was, rods = [], curl = 0, zone = 0, at = null) {
  let best = null; const sh = V(...joints(R, was, 0, J).subarray(0, 3)), d = V(), s = V(), q = V(), u = V(), f = V(), c = [0, 0, 0, 0], g = [0, 0, 0, 0];
  for (let round = 0; round < 2; round++) {
    d.set(to.x - sh.x, to.y - sh.y, to.z - sh.z); const l0 = d.length() || 1e-3, l = clamp(l0, Math.sqrt(R.upper ** 2 + R.fore ** 2 + 2 * R.upper * R.fore * Math.cos(146 * D)), (R.upper + R.fore) * 0.998), x = (R.upper ** 2 - R.fore ** 2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, R.upper ** 2 - x * x));
    d.divideScalar(l0); s.set(0, -1, 0.02).addScaledVector(d, d.y - 0.02 * d.z); if (s.length() < 0.05) s.set(1, 0, 0).addScaledVector(d, -d.x); s.normalize(); q.copy(d).cross(s); // s: elbow down
    const w0 = best ? best.w : at; best = null;
    const tryAt = (w) => {
      const k = Math.cos(w), n = Math.sin(w), ex = d.x * x + (s.x * k + q.x * n) * h, ey = d.y * x + (s.y * k + q.y * n) * h, ez = d.z * x + (s.z * k + q.z * n) * h;
      if (!angles(c, u.set(ex / R.upper, ey / R.upper, ez / R.upper), f.set((d.x * l - ex) / R.fore, (d.y * l - ey) / R.fore, (d.z * l - ez) / R.fore))) return;
      for (let i = 0; i < N; i++) g[i] = c[i]; limit(g); let over = 0; for (let i = 0; i < N; i++) over += Math.abs(g[i] - c[i]);
      const o = joints(R, g, curl, J), hit = deep(R, g, rods, curl, o), dx = o[6] - to.x, dy = o[7] - to.y, dz = o[8] - to.z;
      const cost = 0.7 * Math.sqrt(dx * dx + dy * dy + dz * dz) + 1.5 * over + 5 * hit.sum + 0.22 * ey / R.upper - (R.flare && zone === 0 ? R.flare * (clamp01((1.5 - to.y) / 3) * (0.5 * ex + 0.85 * ez) + 0.5 * clamp01((to.y - 2.5) / 2) * (ex - 0.6 * ey)) / R.upper : 0) + 0.1 * Math.abs(g[2]) + 0.12 * turnTo(was, g) + wrong(g, zone); if (!best || cost < best.cost) best = { cost, c: [...g], w };
    };
    if (w0 !== null && w0 !== undefined) tryAt(w0); if (!best) for (let i = 0; i < 20; i++) tryAt(i * Math.PI / 10); if (!best) return { c: [...was], miss: 9, w: null };
    for (let step = Math.PI / 20; step > 0.02; step /= 2) { const w = best.w; tryAt(w - step); tryAt(w + step); }
    const o = joints(R, best.c, 0, J); sh.set(o[0], o[1], o[2]);
  }
  if (zone) for (const from of [was, SEED[zone]]) { // a spot it can't quite touch has no elbow that fits, so also start from a natural reach and lean toward it as far as the joints go
    for (let i = 0; i < N; i++) g[i] = from[i]; stay(R, g, to, 9, 8); free(R, g, rods, curl, 4); const o = joints(R, g, curl, J), hit = deep(R, g, rods, curl, o), dx = o[6] - to.x, dy = o[7] - to.y, dz = o[8] - to.z;
    const cost = 0.7 * Math.sqrt(dx * dx + dy * dy + dz * dz) + 5 * hit.sum + 0.22 * (o[4] - o[1]) / R.upper + 0.1 * Math.abs(g[2]) + 0.12 * turnTo(was, g) + wrong(g, zone); if (cost < best.cost) best = { cost, c: [...g], w: null };
  }
  free(R, best.c, rods, curl, 6); const o = joints(R, best.c, 0, J); return { c: best.c, w: best.w, cost: best.cost, miss: Math.sqrt((o[6] - to.x) ** 2 + (o[7] - to.y) ** 2 + (o[8] - to.z) ** 2) };
}
// Angles from the way the two bones point.
function angles(c, u, f) {
  const ux = clamp(u.x, -1, 1); if (ux < -0.97) return false; const r = Math.acos(ux), s = Math.sin(r), k = s > 1e-5 ? r / s : 1, m = 1 / (1 + ux), ce = clamp(u.dot(f), -1, 1);
  const nx = f.x - u.x * ce, ny = f.y - u.y * ce, nz = f.z - u.z * ce, zm = u.z * m, ym = u.y * m;
  c[0] = u.y * k; c[1] = u.z * k; c[2] = nx * nx + ny * ny + nz * nz > 4e-4 ? Math.atan2(-nx * u.y + ny * (1 - ym * u.y) - nz * ym * u.z, nx * u.z + ny * zm * u.y + nz * (zm * u.z - 1)) : 0; c[3] = Math.acos(ce); return true;
}
// Puts an arm at the angles of a swing, eased off whatever it touches. It keeps its speed, so when the swing is over the arm carries on from there.
export function fling(R, A, c, dt, rods = [], curl = 0, most = 16) { const was = A.c; A.c = limit([...c]); free(R, A.c, rods, curl, 3); A.c = A.c.map((v, i) => clamp(v, was[i] - most * dt, was[i] + most * dt)); A.v = A.c.map((v, i) => clamp((v - was[i]) / dt, -9, 9)); A.goal = [...A.c]; A.last = null; A.via = null; }
const turnTo = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + 0.36 * ((a[2] - b[2]) ** 2 + (a[3] - b[3]) ** 2));
// Eases an arm out of whatever it is touching, by the smallest turn that does it. Changes `c`.
export function free(R, c, rods, curl = 0, tries = 4) {
  const g = [0, 0, 0, 0], o = [0, 0, 0, 0];
  for (let i = 0; i < tries; i++) {
    const { worst, sum } = deep(R, c, rods, curl); if (worst < 0.02) return worst; let gg = 0;
    for (let k = 0; k < N; k++) { for (let n = 0; n < N; n++) o[n] = c[n]; o[k] += 0.02; g[k] = (deep(R, o, rods, curl).sum - sum) / 0.02; gg += g[k] * g[k]; }
    if (gg < 1e-6) return worst; const s = Math.min(sum / gg, 0.12 / Math.sqrt(gg)); for (let k = 0; k < N; k++) c[k] -= g[k] * s; limit(c);
  }
  return deep(R, c, rods, curl).worst;
}

// Turns an arm just enough to leave its wrist where it was when the body moved under it. Changes `c`.
export function stay(R, c, to, most = 0.5, tries = 4) {
  const was = [...c], o = [0, 0, 0, 0], M = [];
  for (let i = 0; i < tries; i++) {
    joints(R, c, 0, J); const x = J[6], y = J[7], z = J[8], ex = to.x - x, ey = to.y - y, ez = to.z - z; if (ex * ex + ey * ey + ez * ez < 1e-4) break;
    for (let k = 0; k < N; k++) { for (let n = 0; n < N; n++) o[n] = c[n]; o[k] += 0.01; joints(R, o, 0, J); M[k] = [(J[6] - x) * 100, (J[7] - y) * 100, (J[8] - z) * 100]; }
    const A = (i, j) => M.reduce((s, m) => s + m[i] * m[j], i === j ? 0.6 : 0), a = A(0, 0), b = A(0, 1), d = A(0, 2), e = A(1, 1), f = A(1, 2), g = A(2, 2), p = e * g - f * f, q = d * f - b * g, r = b * f - d * e, det = a * p + b * q + d * r;
    const u = (p * ex + q * ey + r * ez) / det, v = (q * ex + (a * g - d * d) * ey + (b * d - a * f) * ez) / det, w = (r * ex + (b * d - a * f) * ey + (a * e - b * b) * ez) / det;
    for (let k = 0; k < N; k++) c[k] = clamp(c[k] + M[k][0] * u + M[k][1] * v + M[k][2] * w, was[k] - most, was[k] + most); limit(c);
  }
}

// Places an arm can always pass through on its way round: hanging out to the side, straight out, raised, low in front, high in front.
const WAYS = [[-38, 12, -10, 35], [0, -5, 25, 45], [42, -8, 85, 75], [-55, -48, 0, 55], [8, -65, 30, 50]].map((w) => w.map((v) => v * D));
const blocked = (R, a, b, rods, slack) => { let worst = 0; for (let i = 1; i < 8; i++) { const u = i / 8, d = deep(R, a.map((v, k) => lerp(v, b[k], u)), rods, 0).worst; if (d > slack) worst = Math.max(worst, d - slack); } return worst; };

export const arm = (c = [-81.7 * D, 8.5 * D, 0.5 * D, 32.3 * D]) => ({ c: [...c], v: [0, 0, 0, 0], via: null, goal: [...c] });
// One step toward putting the wrist at `to`. `quick`: how eager the arm is, in 1/seconds.
export function move(R, A, to, quick, dt, rods = [], curl = 0, top = 8, zone = 0, straight = false) { // `straight`: never by a roundabout way, only sliding along what it touches
  // Looking all the way round for the best elbow is slow, so that's done five times a second, or when the arm is told to go somewhere else. In between it follows the one it has.
  A.look = (A.look ?? 0) - dt; const again = A.look <= 0 || !A.last || A.last.distanceTo(to) > 0.6 || A.zone !== zone || !(A.cost < 1.5); if (again) A.look = 0.2; A.last = to.clone(); A.zone = zone;
  const want = solve(R, to, A.goal, rods, curl, zone, again ? null : A.w); A.goal = want.c; A.w = want.w; A.cost = want.cost; let aim = want.c;
  const slack = 0.1 + Math.max(deep(R, A.c, rods, curl).worst, deep(R, aim, rods, curl).worst), stuck = !straight && turnTo(A.c, aim) > 0.35 ? blocked(R, A.c, aim, rods, slack) : 0;
  if (stuck) { // the short way is through its own body: go round
    let best = [stuck * 6 + turnTo(A.c, aim), null]; WAYS.forEach((w, i) => { if (turnTo(A.c, w) < 0.3) return; /* been there: from here it goes straight on, sliding along whatever it touches */ const cost = 6 * (blocked(R, A.c, w, rods, slack) + blocked(R, w, aim, rods, slack)) + turnTo(A.c, w) + turnTo(w, aim) - (A.via === i ? 0.4 : 0); if (cost < best[0]) best = [cost, i]; });
    A.via = best[1]; if (A.via !== null) aim = WAYS[A.via];
  } else A.via = null;
  const w = Math.min(quick, 0.7 / dt), was = [...A.c];
  for (let i = 0; i < N; i++) { A.v[i] = clamp((A.v[i] + w * w * (aim[i] - A.c[i]) * dt) / (1 + 2 * w * dt + w * w * dt * dt), -top, top); A.c[i] += A.v[i] * dt; }
  limit(A.c); A.touch = free(R, A.c, rods, curl); for (let i = 0; i < N; i++) A.v[i] = clamp((A.c[i] - was[i]) / dt, -top, top);
  return A;
}
// How eager an arm must be to keep up with something that closes `rate` of the gap every 60th of a second.
export const eager = (rate, pace = 1) => -Math.log(1 - Math.min(rate, 0.9)) * 60 * pace * 2.1;
