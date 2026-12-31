// What flying ice runs into: the town's solids sorted into squares, so a few hundred pieces cost next to nothing to check every frame.
import { V } from '../math.js';
import { rayConvex } from '../world.js';

const SIDE = 8, key = (x, z) => Math.floor(x / SIDE) * 4096 + Math.floor(z / SIDE);
const holds = (c, p) => p.x > c.min.x && p.x < c.max.x && p.y > c.min.y && p.y < c.max.y && p.z > c.min.z && p.z < c.max.z && c.planes.every((q) => q.n.dot(p) < q.d);

export class Bump {
  constructor() { this.of = null; this.squares = new Map(); this.way = V(); }
  // Trees that fall swap the list for a new one, and that's the only time it's sorted again.
  use(world) {
    if (world.convexes === this.of) return this; this.of = world.convexes; this.squares.clear();
    for (const c of this.of) for (let x = Math.floor(c.min.x / SIDE); x <= Math.floor(c.max.x / SIDE); x++) for (let z = Math.floor(c.min.z / SIDE); z <= Math.floor(c.max.z / SIDE); z++) { const k = x * 4096 + z, s = this.squares.get(k); if (s) { s.list.push(c); s.top = Math.max(s.top, c.max.y); } else this.squares.set(k, { list: [c], top: c.max.y }); }
    return this;
  }
  // Something going from `a` to `b`: the wall or roof it meets first, { point, normal }, or null.
  hit(a, b) {
    const one = this.squares.get(key(b.x, b.z)), two = this.squares.get(key(a.x, a.z)), low = Math.min(a.y, b.y); let best = null, long = -1;
    for (const s of one === two ? [one] : [one, two]) if (s && low < s.top) for (const c of s.list) {
      if (low > c.max.y) continue; if (holds(c, a)) return { point: a.clone(), normal: null }; if (long < 0) { this.way.subVectors(b, a); long = this.way.length(); if (long < 1e-6) return null; this.way.divideScalar(long); }
      const h = rayConvex(a, this.way, best ? best.dist : long, c); if (h) best = h;
    }
    return best && { point: a.clone().addScaledVector(this.way, best.dist), normal: best.normal };
  }
}
