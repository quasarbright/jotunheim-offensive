// The winter sun's magic: a fan of icicles behind her head lights up, one after another and for a long while, and then all of it flies at you. Mike, 2027-01-01: "a bullet hell type thing where she shoots out a wave of big icicle things that can't be parried. Needs its own sound. Maybe bell strums or something. Long buildup. They can't move too fast".
// It comes in bursts: one at where you are, one at where you're going, and one between. Each is a ring with room between its icicles, and none of them turns after you. Then her fan is bare, and till it has grown back she does nothing at all.
import { V, clamp01, dir } from './math.js';
import { closestOnSegment } from './world.js';
import { GRAND } from './config.js';
import { struck } from './parry.js';

// Her fan, in her own measure: where each icicle grows, which way, how long, and whether it's one of the big ones. Left to right.
const MID = V(0, 1.5, 0.13), ROOT = 0.16;
export const FAN = Array.from({ length: 19 }, (_, i) => { const u = (i / 18 - 0.5) * 2, a = u * 1.95, way = V(Math.sin(a), Math.cos(a), 0.12), big = i % 2 === 0; return { way, at: MID.clone().addScaledVector(way, ROOT), big, long: (big ? 0.78 : 0.47) * (1 - 0.32 * u * u) }; });
// Which burst an icicle goes with.
export const burstOf = (i) => i % GRAND.sun.bursts;

export function loose(t, p, n) {
  const G = GRAND.sun, root = (f) => t.out(f.at.clone().addScaledVector(f.way, f.long * 0.6).multiplyScalar(GRAND.size)), mine = FAN.map((f, i) => [f, i]).filter(([, i]) => burstOf(i) === n), from = root(mine.at(-1)[0]), run = p.vel.clone().clampLength(0, G.fastest).multiplyScalar(G.lead[n]), at = p.pos.clone(); for (let k = 0; k < 5; k++) { const time = from.distanceTo(at) / G.speed + 0.07; at.copy(p.pos).addScaledVector(run, time); } at.y = Math.max(at.y, 1.5);
  const way = dir(at.clone().sub(from)), x = dir(V(-way.z, 0, way.x).lengthSq() > 1e-4 ? V(-way.z, 0, way.x) : V(1, 0, 0)), y = x.clone().cross(way);
  // one in the middle of each, so neither standing still nor going straight on is any good: you have to turn
  const ring = mine.length - 1; mine.forEach(([f, i], k) => { const a = (k + (n % 2) * 0.5) / ring * Math.PI * 2, goal = k < ring ? at.clone().addScaledVector(x, Math.cos(a) * G.ring).addScaledVector(y, Math.sin(a) * G.ring) : at.clone(), pos = root(f), go = dir(goal.sub(pos)), wall = t.world.raycast(pos, go, G.range); t.shards.push({ i, pos, was: pos.clone(), way: go, left: wall ? wall.dist : G.range, wall: !!wall, age: 0 }); });
}
// Every step: they fly straight, break on what's solid, and hurt whoever is in the way, her own side too.
export function flyShards(game, t, dt) {
  const G = GRAND.sun, p = game.player; for (const s of t.shards) {
    s.was.copy(s.pos); s.age += dt; const step = G.speed * clamp01(0.25 + s.age / 0.25) * dt; s.pos.addScaledVector(s.way, step); s.left -= step; const tail = s.pos.clone().addScaledVector(s.way, -G.long);
    if (s.left <= 0) { s.over = true; if (s.wall) game.emit('shardbreak', { giant: t, point: s.pos.clone() }); continue; }
    for (const o of game.giants) { if (o === t || s.over || o.grand) continue; const hit = o.pos.distanceTo(s.pos) < 30 && struck(o, s.was, s.pos, p.pos, 0.5); if (hit) { s.over = true; game.emit('shardbreak', { giant: t, point: s.pos.clone() }); game.laserCut(o, hit.part, s.way.clone()); } }
    if (s.over || p.dead || p.grabbed || p.safe || p.iced || !p.canStun) continue; const near = Math.min(closestOnSegment(p.pos, s.pos, tail).distanceTo(p.pos), closestOnSegment(p.prevPos, s.was, tail).distanceTo(p.prevPos)); if (near > G.hit) continue;
    s.over = true; game.emit('shardbreak', { giant: t, point: p.pos.clone(), hit: true }); game.knock('swat', t, dir(V(s.way.x, 0, s.way.z)));
  }
  if (t.shards.some((s) => s.over)) t.shards = t.shards.filter((s) => !s.over);
}
