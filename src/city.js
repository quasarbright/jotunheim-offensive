// The town as solid shapes: longhouses, watch fires, ships, pines and the great wall, plus the streets giants walk.
// Where things stand is in layout.js. What they look like is up to art/town.js.
import { V, dir } from './math.js';
import { EDGE, TICK } from './config.js';
import { World, prism, hull } from './world.js';
import { RING, ENTRIES, CRAGS, SEAGATE, WALL_HEIGHT, WALL_THICK, POST, STAKES, INWARD, joint, bends, face, crags, layTown, streetNodes } from './layout.js';

export { WALL_HEIGHT, WALL_THICK };

export function buildCity(town = layTown()) {
  const { houses, extras, pines } = town;
  // The wall, one straight side at a time.
  const wall = [], spawns = [];
  RING.forEach(([ax, az], i) => {
    const [bx, bz] = RING[(i + 1) % RING.length], l = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / l, dz = (bz - az) / l, T = WALL_THICK / 2;
    const part = (from, to, o = {}, out = 0, d = WALL_THICK) => { const u = (from + to) / 2; wall.push(prism({ kind: 'wall', x: ax + dx * u + dz * out, z: az + dz * u - dx * out, yaw: Math.atan2(-dz, dx), w: to - from, d, y1: WALL_HEIGHT, tint: 0.5, ...o })); };
    part(-3, l + 3);
    for (const [x, z] of ENTRIES) { const u = (x - ax) * dx + (z - az) * dz, off = (z - az) * dx - (x - ax) * dz; if (u >= 12 && u <= l && Math.abs(off) <= 24) spawns.push(Object.assign(V(ax + dx * u - dz * (T + 4), 0, az + dz * u + dx * (T + 4)), { yaw: Math.atan2(dz, -dx) })); } // clear of the wall, facing into town
    for (const [side, u] of CRAGS) if (side === i && i === SEAGATE) { for (const k of [-1, 1]) part(u + k * 15.6 - 4.6, u + k * 15.6 + 4.6, { kind: 'crag', y1: WALL_HEIGHT + 9 }); part(u - 11, u + 11, { kind: 'crag', y1: WALL_HEIGHT + 1.6 }); }
  });
  // Rock that broke through, slice by slice, never past the wall's face on the town's side. The curve round the inside of each corner, and the thick round post outside it.
  const flush = (v) => { const { d, n } = face(v.x, v.z); return d > 0 ? v.clone().addScaledVector(n, -d) : v; };
  for (const { rows } of crags()) for (let i = 1; i < rows.length; i++) wall.push(hull([...rows[i - 1], ...rows[i]].map(flush), { kind: 'crag' }));
  bends.forEach(({ points }, i) => { const back = joint(i, 0); for (let k = 1; k < points.length; k++) wall.push(hull([points[k - 1], points[k], back].flatMap((v) => [v.clone().setY(0), v.clone().setY(WALL_HEIGHT)]), { kind: 'wall' })); });
  RING.forEach((_, i) => { const [o, r] = POST, c = joint(i, o), at = (k, y) => V(c.x + Math.cos(k / 9 * 6.283) * r, y, c.z - Math.sin(k / 9 * 6.283) * r), rim = Array.from({ length: 9 }, (_, k) => k); wall.push(hull([...rim.flatMap((k) => [at(k, 0), at(k, WALL_HEIGHT - 0.5)]), c.clone().setY(WALL_HEIGHT + 6)], { kind: 'wall' })); });
  // The roofs of the great hall's tower reach out past its walls, so they're higher over the walls than the plain solid is. And the posts along the jetties.
  const more = [], corners = (c, y) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => V(c.x + c.ax.x * u * c.w / 2 + c.az.x * v * c.d / 2, y, c.z + c.ax.z * u * c.w / 2 + c.az.z * v * c.d / 2));
  for (const c of extras) {
    if (c.kind === 'stave') more.push(hull([...corners(c, c.y1), ...corners(c, c.y1 + 0.22 + c.roof * 1.3 / (c.w / 2 + 1.3)), V(c.x, c.y1 + c.roof + 0.22, c.z)], { kind: 'stave' }));
    if (c.kind === 'jetty') for (const s of [-1, 1]) for (let u = -c.w / 2 + 1; u <= c.w / 2; u += 5) { const v = s * (c.d / 2 + 0.1); more.push(prism({ kind: 'jetty', x: c.x + c.ax.x * u + c.az.x * v, z: c.z + c.ax.z * u + c.az.z * v, yaw: c.yaw, w: 0.7, d: 0.7, y1: c.y1 + 1.85 })); }
  }

  // The world ends just past the wall’s edge. There is no ceiling.
  const edges = RING.map(([ax, az], i) => { const [bx, bz] = RING[(i + 1) % RING.length], l = Math.hypot(bx - ax, bz - az); return { ax, az, nx: -(bz - az) / l, nz: (bx - ax) / l }; });
  const limit = -WALL_THICK / 2 + STAKES; // along the stakes on the wall's outer edge
  // `wind`: she's in the air, so she can fly out past it, and a wind off the plain turns her round and brings her back over the wall. Mike: "you dash through him and then you hit the invisible wall".
  // It pushes harder the farther out she is, like a spring, and holds her above the top of the wall meanwhile. Gives back how far out she is.
  const bounds = (pos, vel, wind = false) => {
    let out = 0; for (const { ax, az, nx, nz } of edges) {
      const d = nx * (pos.x - ax) + nz * (pos.z - az) - limit;
      if (d < 0 && wind && (d < -EDGE.slip || vel.x * nx + vel.z * nz < -EDGE.from)) { out = Math.max(out, -d); const v = vel.x * nx + vel.z * nz, by = Math.min(EDGE.most, -d * EDGE.pull + EDGE.least) * (v > EDGE.home ? 0 : 1) * TICK; vel.x += nx * by; vel.z += nz * by; continue; }
      if (d < 0) { pos.x -= nx * d; pos.z -= nz * d; const v = vel.x * nx + vel.z * nz; if (v < 0) { vel.x -= nx * v; vel.z -= nz * v; } }
    }
    if (out > 0) { const low = WALL_HEIGHT + EDGE.over - pos.y; if (low > 0) { const up = Math.min(9, low * 3); if (vel.y < up) vel.y = low > EDGE.over - 1 ? up : Math.min(up, vel.y + EDGE.lift * TICK); } }
    return out;
  };
  // The little smoke holes on the roofs aren't solid, or they'd stop a slide over the ridge.
  const world = new World([...houses, ...extras.filter((c) => c.kind !== 'vent'), ...pines, ...wall, ...more], bounds);
  world.eaves = [...houses, ...extras].filter((c) => c.kind === 'hall' || c.kind === 'store').map((c) => { const over = 0.9, u = c.w / 2 + 0.75, v = c.d / 2, y = c.y1 - c.roof / v * over, at = (x, y, z) => V(c.x + c.ax.x * x + c.az.x * z, y, c.z + c.ax.z * x + c.az.z * z); return hull([-u, u].flatMap((x) => [at(x, y, v + over), at(x, y, -v - over), at(x, c.y1 + c.roof, 0)]), { kind: 'eaves', w: c.w, d: c.d }); }); // each roof with its overhang, for the camera
  return { world, houses, extras, pines, wall, nodes: streetNodes(), playerSpawn: V(0, WALL_HEIGHT + 1.03, 209), giantSpawns: spawns };
}

// Can something this wide walk straight from a to b?
export function clear(world, a, b, radius) {
  const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(d / 3)), p = V();
  for (let i = 0; i <= n; i++) {
    p.set(a.x + (b.x - a.x) * i / n, 6, a.z + (b.z - a.z) * i / n);
    let hit = false; world.collideSphere(p, radius, (nrm) => { if (Math.abs(nrm.y) < 0.9) hit = true; });
    if (hit) return false;
  }
  return true;
}
