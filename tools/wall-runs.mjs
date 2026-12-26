// Runs along every wall in the town, both ways and at a few heights, and says where each run goes when the wall ends:
//   on       she's still running, on the next house along
//   open     the way ahead is clear for a second, so she can jump, hook or round the corner
//   crash    something faces her: she's stopped, or thrown off to the side
//   [ONLY=wall] node tools/wall-runs.mjs [out.json]      ONLY=wall is the big wall alone
// It drives the real player, holding W and looking along the wall. A wall counts if it's at least 7 m long and has 4 m of room beside it.
import fs from 'node:fs';
import { buildCity } from '../src/city.js';
import { Game } from '../src/game.js';
import { V } from '../src/math.js';
import { OBSTACLE } from '../src/world.js';
import { RUNWALL } from '../src/config.js';
import { RING, INWARD, joint, WALL_THICK } from '../src/layout.js';

if (process.env.GAP) RUNWALL.gap = +process.env.GAP; // run this far off the wall instead, to leave out clipping corners
export const SPEED = 26, AFTER = 1; // m/s, and how many seconds past the wall's end still count
export function faces(city) {
  const list = [];
  for (const c of city.houses) if ((/hall|store|stave|spire/.test(c.kind) || c.big)) for (const [u, v, l, off] of [[c.ax, c.az, c.w, c.d / 2], [c.az, c.ax, c.d, c.w / 2]]) for (const s of [1, -1]) list.push({ kind: c.kind, top: c.y1, l, n: V(v.x * s, 0, v.z * s), along: V(u.x, 0, u.z), at: V(c.x + v.x * s * off, 0, c.z + v.z * s * off) });
  RING.forEach((_, i) => { const a = joint(i, WALL_THICK / 2), b = joint(i + 1, WALL_THICK / 2), l = a.distanceTo(b); for (let k = 0, m = Math.round(l / 30); k < m; k++) list.push({ kind: 'wall', top: 50, l: l / m, n: INWARD[i].clone(), along: b.clone().sub(a).normalize(), at: a.clone().lerp(b, (k + 0.5) / m) }); });
  return list.filter((f) => f.l >= 7);
}
const room = (city, p, n) => { const h = city.world.raycast(p.clone().addScaledVector(n, 0.3), n, 4, OBSTACLE); return !h; };
// Is she beside the plain wall here, and not at a gate?
export function runs(city, heights = [3, 6, 10]) {
  const flush = (p, n) => { const h = city.world.raycast(p.clone().addScaledVector(n, 1.5), n.clone().negate(), 3, OBSTACLE); return h && Math.abs(h.dist - 2.05) < 0.12 && h.normal.dot(n) > 0.98; };
  const out = [], g = new Game(city, { seed: 7, giants: false }), p = g.player;
  for (const f of faces(city).filter((q) => !process.env.ONLY || q.kind === process.env.ONLY)) for (const way of [1, -1]) for (const y of heights) {
    if (y > f.top - 1) continue; const h = f.along.clone().multiplyScalar(way), look = h.clone().normalize(), at = (s) => f.at.clone().addScaledVector(h, s).addScaledVector(f.n, 0.55).setY(y);
    let from = null; for (let s = -f.l / 2 + 0.6; s < f.l / 2 - 5; s += 1) if (room(city, at(s), f.n) && room(city, at(s + 4), f.n) && flush(at(s), f.n) && flush(at(s + 4), f.n)) { from = s; break; } // from the first spot with room
    if (from === null) continue; from = Math.max(from, f.l / 2 - 22);
    p.reset(at(from)); p.vel.copy(h).multiplyScalar(SPEED).addScaledVector(f.n, -1).setY(3); g.events.length = 0;
    const path = [[p.pos.x, p.pos.z]]; let how = null, into = null, hit = null, past = 0, on = 0, off = 0, best = 0, where = null, caught = false;
    for (let i = 0; i < 240 && !how; i++) {
      g.tick({ x: 0, y: 1, reel: false, stop: true, jumpPressed: false, hooks: [false, false], vertical: 0, taps: [], slash: false, slashTap: false, look: look.clone(), eye: p.pos.clone() }); g.events.length = 0;
      const s = p.pos.clone().sub(f.at).dot(h), v = p.vel.dot(h); if (p.wallRun) caught = true; best = Math.max(best, v); if (i % 3 === 0) path.push([p.pos.x, p.pos.z]);
      if (v < best * 0.6 && !(p.wallRun && p.speedXZ > best * 0.75 && v > best * 0.3)) { // a bend she runs on round, with her speed, isn't a crash
        how = 'crash'; where = [p.pos.x, p.pos.y, p.pos.z]; const e = [0, -0.6, 0.6].map((d) => g.world.raycast(p.pos.clone().addScaledVector(h, -1.5).addScaledVector(f.n, d), h, 6, OBSTACLE)).find(Boolean); into = e && e.convex ? e.convex.kind : '?'; hit = e && e.convex; } else if (p.grounded) how = on > off ? 'on' : 'open';
      if (s > f.l / 2) { past += 1 / 60; p.wallRun ? on++ : off++; if (past > AFTER) how = on > off * 0.7 ? 'on' : 'open'; }
    }
    if (!caught && how !== 'crash') continue; path.push([p.pos.x, p.pos.z]);
    out.push({ how: how || 'open', kind: f.kind, y, l: f.l, past: +past.toFixed(2), into, where, hit, path: path.map((q) => q.map((x) => +x.toFixed(1))) });
  }
  return out;
}
// A crash counts against the layout when it comes within half a second of the wall's end. Later than that there was time to jump, turn or hook.
export const soon = (r) => r.how === 'crash' && r.past < 0.5;
export function count(list) { const n = (h) => list.filter((r) => r.how === h).length, s = list.filter(soon).length; return { runs: list.length, on: n('on'), open: n('open'), later: n('crash') - s, crash: s, share: +(s / list.length).toFixed(3) }; }
if (process.argv[1].endsWith('wall-runs.mjs')) {
  const city = buildCity(), list = runs(city); console.log('all', count(list)); for (const k of ['hall', 'store', 'stave', 'wall']) console.log(k, count(list.filter((r) => r.kind === k))); for (const y of [3, 6, 10]) console.log(y + ' m up', count(list.filter((r) => r.y === y)));
  console.log('crashes before the wall even ends', list.filter((r) => r.how === 'crash' && !r.past).length, ' in the first 0.4 s', list.filter((r) => r.how === 'crash' && r.past < 0.4).length); const by = {}; for (const r of list) if (soon(r)) by[r.into] = (by[r.into] || 0) + 1; console.log('into', by);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(list, (k, v) => (k === 'hit' ? undefined : v)));
}
