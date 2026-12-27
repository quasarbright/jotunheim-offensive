// Solid things: convex shapes made of planes, a ground plane, and giants (moving capsules).
import { V, dir, THREE } from './math.js';

export const OBSTACLE = 1, GROUND = 2, GIANT = 4, DECK = 8; // DECK: what she can stand on, on a giant
export const SOLID = OBSTACLE | GROUND, HOOKABLE = OBSTACLE | GROUND | GIANT;

// A house-like prism: a yawed box of w (x) by d (z), y0 to y1, with an optional gable roof whose
// ridge runs along x. `taper` turns the roof into a pyramid (for towers).
export function prism({ x, z, yaw = 0, w, d, y0 = 0, y1, roof = 0, taper = false, kind = 'house', ...rest }) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const ax = V(c, 0, -s), az = V(s, 0, c), center = V(x, 0, z);
  const planes = [];
  const add = (n, p) => planes.push({ n, d: n.dot(p) });
  const at = (u, y, v) => center.clone().addScaledVector(ax, u).addScaledVector(az, v).setY(y);
  add(ax.clone(), at(w / 2, 0, 0)); add(ax.clone().negate(), at(-w / 2, 0, 0));
  add(az.clone(), at(0, 0, d / 2)); add(az.clone().negate(), at(0, 0, -d / 2));
  add(V(0, -1, 0), at(0, y0, 0));
  if (roof) {
    const slope = (axis, half) => {
      for (const k of [1, -1]) add(dir(axis.clone().multiplyScalar(k * roof).add(V(0, half, 0))), center.clone().addScaledVector(axis, k * half).setY(y1));
    };
    slope(az, d / 2);
    if (taper) slope(ax, w / 2);
  } else add(V(0, 1, 0), at(0, y1, 0));
  const r = Math.abs(c) * w / 2 + Math.abs(s) * d / 2, q = Math.abs(s) * w / 2 + Math.abs(c) * d / 2;
  return { kind, x, z, yaw, w, d, y0, y1, roof, taper, ax, az, planes, min: V(x - r, y0, z - q), max: V(x + r, y1 + roof, z + q), ...rest };
}

// A box from `min` to `max` in a frame of its own, wherever that frame is now.
export function obb(m, min, max, rest = {}) {
  const e = m.elements, o = V(e[12], e[13], e[14]), axes = [V(e[0], e[1], e[2]), V(e[4], e[5], e[6]), V(e[8], e[9], e[10])], planes = [], mid = o.clone(), half = V();
  axes.forEach((n, i) => { const k = 'xyz'[i], at = n.dot(o); planes.push({ n, d: at + max[k] }, { n: n.clone().negate(), d: -at - min[k] }); mid.addScaledVector(n, (min[k] + max[k]) / 2); const h = (max[k] - min[k]) / 2; half.add(V(Math.abs(n.x) * h, Math.abs(n.y) * h, Math.abs(n.z) * h)); });
  return { planes, min: mid.clone().sub(half), max: mid.add(half), ...rest };
}

// A solid that fits tightly round some points.
export function hull(points, rest = {}) {
  const planes = [], min = points[0].clone(), max = min.clone(); for (const p of points) { min.min(p); max.max(p); }
  for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) for (let k = j + 1; k < points.length; k++) {
    const n = points[j].clone().sub(points[i]).cross(points[k].clone().sub(points[i])); if (n.lengthSq() < 1e-6) continue; n.normalize(); if (n.dot(points[i]) < (points.reduce((s, p) => s + n.dot(p), 0) / points.length)) n.negate();
    const d = n.dot(points[i]); if (points.every((p) => n.dot(p) - d < 1e-4) && !planes.some((q) => q.n.dot(n) > 0.99999 && Math.abs(q.d - d) < 1e-3)) planes.push({ n, d });
  }
  return { x: (min.x + max.x) / 2, z: (min.z + max.z) / 2, y0: min.y, y1: max.y, planes, min, max, ...rest };
}

export function rayConvex(o, d, max, c) {
  let t0 = 0, t1 = max;
  for (const k of ['x', 'y', 'z']) {
    if (Math.abs(d[k]) < 1e-9) { if (o[k] < c.min[k] || o[k] > c.max[k]) return null; continue; }
    let a = (c.min[k] - o[k]) / d[k], b = (c.max[k] - o[k]) / d[k];
    if (a > b) [a, b] = [b, a];
    if (a > t0) t0 = a; if (b < t1) t1 = b;
    if (t0 > t1) return null;
  }
  let near = 0, far = max, n = null;
  for (const p of c.planes) {
    const nd = p.n.dot(d), dist = p.d - p.n.dot(o);
    if (Math.abs(nd) < 1e-9) { if (dist < 0) return null; continue; }
    const t = dist / nd;
    if (nd < 0) { if (t > near) { near = t; n = p.n; } } else if (t < far) far = t;
    if (near > far) return null;
  }
  return n ? { dist: near, normal: n } : null; // rays that start inside hit nothing, as in Unity
}

export function rayCapsule(o, d, max, a, b, r) {
  const ba = b.clone().sub(a), oa = o.clone().sub(a);
  const baba = ba.dot(ba), bard = ba.dot(d), baoa = ba.dot(oa), rdoa = d.dot(oa), oaoa = oa.dot(oa);
  const A = baba - bard * bard; let B = baba * rdoa - baoa * bard, C = baba * oaoa - baoa * baoa - r * r * baba;
  let h = B * B - A * C, t = -1;
  if (h >= 0 && A > 1e-9) {
    t = (-B - Math.sqrt(h)) / A;
    const y = baoa + t * bard;
    if (!(y > 0 && y < baba)) {
      const oc = y <= 0 ? oa : o.clone().sub(b);
      B = d.dot(oc); C = oc.dot(oc) - r * r; h = B * B - C;
      t = h > 0 ? -B - Math.sqrt(h) : -1;
    }
  } else if (A <= 1e-9) { B = rdoa; C = oaoa - r * r; h = B * B - C; t = h > 0 ? -B - Math.sqrt(h) : -1; }
  return t > 0 && t <= max ? t : null;
}

export function closestOnSegment(p, a, b) {
  const ab = b.clone().sub(a), l = ab.lengthSq();
  return a.clone().addScaledVector(ab, l ? Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / l)) : 0);
}

// The spot on the segment a to b that comes closest to a ray, and the spot on the ray.
export function nearestToRay(o, d, a, b) {
  const u = b.clone().sub(a), w = a.clone().sub(o), uu = u.lengthSq(), ud = u.dot(d), wd = w.dot(d), wu = w.dot(u), k = uu - ud * ud;
  let s = k > 1e-9 ? Math.min(1, Math.max(0, (ud * wd - wu) / k)) : 0; const t = Math.max(0, wd + s * ud); if (!t && uu) s = Math.min(1, Math.max(0, -wu / uu));
  return { on: a.clone().addScaledVector(u, s), line: o.clone().addScaledVector(d, t) };
}

// Which solids are near a line or a ball, without asking all of them: the town in squares of CELL meters, seen from above. A list of solids is never changed, only replaced, so each list gets its own map the first time it's asked.
// They come out in the list's order, so what a ray hits is the same as when it's tried against every one.
const CELL = 12, SLACK = 0.01, maps = new WeakMap();
class Near {
  constructor(list) {
    this.list = list; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const { min, max } of list) { x0 = Math.min(x0, min.x); z0 = Math.min(z0, min.z); x1 = Math.max(x1, max.x); z1 = Math.max(z1, max.z); }
    this.x0 = x0 - SLACK; this.z0 = z0 - SLACK; this.w = list.length ? Math.floor((x1 + SLACK - this.x0) / CELL) + 1 : 0; this.d = list.length ? Math.floor((z1 + SLACK - this.z0) / CELL) + 1 : 0; this.cells = Array.from({ length: this.w * this.d }, () => []); this.seen = new Uint32Array(list.length); this.turn = 0; this.found = [];
    list.forEach(({ min, max }, i) => { const [a, b] = this.span(min.x - SLACK, max.x + SLACK, this.x0, this.w), [c, d] = this.span(min.z - SLACK, max.z + SLACK, this.z0, this.d); for (let z = c; z <= d; z++) for (let x = a; x <= b; x++) this.cells[z * this.w + x].push(i); });
  }
  span(a, b, from, n) { return [Math.max(0, Math.floor((a - from) / CELL)), Math.min(n - 1, Math.floor((b - from) / CELL))]; }
  start() { this.turn++; this.found.length = 0; }
  row(z, a, b) { for (let x = a; x <= b; x++) for (const i of this.cells[z * this.w + x]) if (this.seen[i] !== this.turn) { this.seen[i] = this.turn; this.found.push(i); } }
  end() { const f = this.found; f.sort((a, b) => a - b); const out = new Array(f.length); for (let i = 0; i < f.length; i++) out[i] = this.list[f[i]]; return out; }
  box(x0, x1, z0, z1) { this.start(); const [a, b] = this.span(x0, x1, this.x0, this.w), [c, d] = this.span(z0, z1, this.z0, this.d); for (let z = c; z <= d; z++) this.row(z, a, b); return this.end(); }
  // Row by row, only the stretch of the line that's in it.
  line(o, d, max) {
    const ex = o.x + d.x * max, ez = o.z + d.z * max, lo = Math.min(o.z, ez), hi = Math.max(o.z, ez); if (!(Math.abs(ex) < 1e7 && Math.abs(ez) < 1e7)) return this.list;
    this.start(); const [c, e] = this.span(lo - SLACK, hi + SLACK, this.z0, this.d);
    for (let z = c; z <= e; z++) { let a = o.x, b = ex; if (Math.abs(d.z) > 1e-6) { const at = (q) => o.x + d.x * Math.max(0, Math.min(max, (q - o.z) / d.z)), top = this.z0 + z * CELL; a = at(top - SLACK); b = at(top + CELL + SLACK); } const [x0, x1] = this.span(Math.min(a, b) - SLACK, Math.max(a, b) + SLACK, this.x0, this.w); this.row(z, x0, x1); }
    return this.end();
  }
}
const near = (list) => { let m = maps.get(list); if (!m) maps.set(list, m = new Near(list)); return m; };

export class World {
  constructor(convexes = [], bounds = null) { this.convexes = convexes; this.bounds = bounds; this.giants = []; this.decks = []; this.trunks = []; }

  // `past` says which solids to look straight past.
  raycast(o, d, max, mask = SOLID, past = null) {
    let best = null;
    const take = (dist, normal, kind, extra) => { if (!best || dist < best.dist) best = { dist, normal, kind, ...extra }; };
    if ((mask & GROUND) && d.y < 0 && o.y > 0) { const t = -o.y / d.y; if (t <= max) take(t, V(0, 1, 0), GROUND); }
    if (mask & OBSTACLE) for (const c of near(this.convexes).line(o, d, max)) {
      if (past && past(c)) continue;
      const h = rayConvex(o, d, best ? best.dist : max, c);
      if (h) take(h.dist, h.normal, OBSTACLE, { convex: c });
    }
    if (mask & DECK) for (const c of this.decks) { const h = rayConvex(o, d, best ? best.dist : max, c); if (h) take(h.dist, h.normal, DECK, { deck: c }); }
    if (mask & GIANT) for (const giant of this.giants) {
      if (giant.dead) continue; // it is falling to pieces: nothing to hook, and the camera flies through
      const to = giant.pos.clone().sub(o); to.y = 0;
      const along = Math.max(0, to.dot(d)); if (along > max + 12) continue;
      for (const s of giant.capsules()) {
        const t = rayCapsule(o, d, best ? best.dist : max, s.a, s.b, s.r);
        if (t !== null) { const p = o.clone().addScaledVector(d, t); take(t, dir(p.clone().sub(closestOnSegment(p, s.a, s.b))), GIANT, { giant, bone: s.bone }); }
      }
    }
    if (best) best.point = o.clone().addScaledVector(d, best.dist);
    return best;
  }

  blocked(a, b, mask = OBSTACLE) { const d = b.clone().sub(a), l = d.length(); return l > 1e-6 && !!this.raycast(a, d.divideScalar(l), l, mask); }

  // Push a sphere out of everything solid. Calls hit(normal, depth) for each contact.
  collideSphere(p, r, hit) {
    if (p.y < r) hit(V(0, 1, 0), r - p.y);
    if (p.y - r < 5) for (const t of this.trunks) { // bare tree trunks, and the stumps they leave
      const x = p.x - t.x, z = p.z - t.z, far = t.r + r; if (x > far || x < -far || z > far || z < -far || p.y > t.top) continue;
      const d = Math.hypot(x, z); if (d < far) hit(d > 1e-4 ? V(x / d, 0, z / d) : V(1, 0, 0), far - d, t);
    }
    for (const c of near(this.convexes).box(p.x - r, p.x + r, p.z - r, p.z + r)) {
      if (p.x < c.min.x - r || p.x > c.max.x + r || p.z < c.min.z - r || p.z > c.max.z + r || p.y < c.min.y - r || p.y > c.max.y + r) continue;
      let best = -Infinity, n = null;
      for (const pl of c.planes) { const s = pl.n.dot(p) - pl.d; if (s > best) { best = s; n = pl.n; } if (s > r) break; }
      if (best < r) hit(n, r - best, c);
    }
  }
}
export { THREE };
