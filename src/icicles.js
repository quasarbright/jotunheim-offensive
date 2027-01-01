// The winter sun's magic: a fan of icicles behind her head lights up, one after another, and then all of it flies at you. Mike, 2027-01-01: "a bullet hell type thing where she shoots out a wave of big icicle things that can't be parried. Needs its own sound. Maybe bell strums or something. Long buildup. They can't move too fast".
// Then, after playing it: "feeling more like a kind of shotgun blast type thing ... 10 or 20% faster, and we could have them be parryable. But send out like a few waves, maybe like 3 waves of them." So a slash sends back the whole wave that's on you, and each wave takes its own.
// Then: "shotgun giant needs a bigger wider blast. it's currenly a joke". Flying past at 25 m/s, nothing ever hit. So now every icicle in her fan bursts into a handful, and a wave is a wall of them, wide enough that going sideways doesn't get you round it.
// It comes in waves, aimed at where you'll be. Each is rings within rings with room between its icicles, and none of them turns after you. Then her fan is bare, and till it has grown back she does nothing at all.
import { V, clamp01, dir } from './math.js';
import { closestOnSegment } from './world.js';
import { GRAND, HEX, PARRY, SLASH, TICK } from './config.js';
import { struck, byFriend, answers, parries, chased, paid, eyeOf } from './parry.js';

// Her fan, in her own measure: where each icicle grows, which way, how long, and whether it's one of the big ones. Left to right.
const MID = V(0, 1.5, 0.13), ROOT = 0.16;
export const FAN = Array.from({ length: 19 }, (_, i) => { const u = (i / 18 - 0.5) * 2, a = u * 1.95, way = V(Math.sin(a), Math.cos(a), 0.12), big = i % 2 === 0; return { way, at: MID.clone().addScaledVector(way, ROOT), big, long: (big ? 0.78 : 0.47) * (1 - 0.32 * u * u) }; });
// The small one's has five (coven.js).
const SMALL = Array.from({ length: 5 }, (_, i) => { const u = (i - 2) / 2, a = u * 1.25, way = V(Math.sin(a), Math.cos(a), 0.15); return { way, at: V(0, 1.56, 0.12).addScaledVector(way, 0.12), big: true, long: 0.62 - 0.12 * Math.abs(u) }; });
// What a witch's icicles go by: `t.blast`.
export const MANY = { ...GRAND.sun, fan: FAN, size: GRAND.size }, FEW = { ...HEX.sun, fan: SMALL, size: HEX.size };
// How many are in a wave, and in the air at most.
export const waveOf = (G) => 1 + G.rings.reduce((n, [many]) => n + many, 0);
// Which wave an icicle goes with.
export const burstOf = (i, { bursts } = MANY) => i % bursts;

// A shotgun: they leave all at once, so fast that you hear the ting before they're even out, and go for where you'll be if you keep on, turning as you turn now. Mike: "the shotgun blast is no threat, even with the big witch". They used to take two seconds to get to you, and any turn in that time was enough.
const AWAY = 8, SEEN = 8, WAKES = 0.08, SLOW = 0.03; // how soon they're at full speed, and what that costs them (s)
const root = (t, f) => t.out(f.at.clone().addScaledVector(f.way, f.long * 0.6).multiplyScalar(t.blast.size)), flight = (t, from, at) => from.distanceTo(at) / t.blast.speed + SLOW;
const ahead = (t, p, time) => { const at = p.pos.clone(); if (!p.grounded && t.turning) at.add(t.turning.clone().multiplyScalar(time * time / 2).clampLength(0, t.blast.bends)); return at.addScaledVector(p.vel, time); };
// Every step: how she's turning.
export function follows(t, p, dt) { const v = p && p.vel.clone(), was = t.wasVel; t.wasVel = v; if (!v || !was) { t.turning = null; return; } const now = v.clone().sub(was).divideScalar(dt); if (now.length() < 120) (t.turning ||= V()).lerp(now, 0.25); /* more than that is a dash or a knock */ }
// How long till the wave that isn't out yet gets to her, counting how fast she's coming or going.
function arrives(t, p) { const to = t.point('headTop').sub(p.pos), d = to.length(), near = p.vel.dot(to) / Math.max(d, 1e-3), left = Math.max(0, t.left); return left + Math.max(0, d - near * left - t.blast.hit) / Math.max(20, t.blast.speed + near) + SLOW; }
// When the one that isn't out yet can be sent back: `G.window` before it gets to her, but never before it's out, and for how long.
function leaving(t, p) { const at = arrives(t, p), due = Math.max(at - t.blast.window, Math.max(0, t.left) + 0.02); return { due, lasts: at - due }; }
// The next wave leaves in `t.left` s. The ting comes `tells` s before it gets to you, whether it's out yet or not.
export function warns(t, p) { if (t.tinged) return; /* with her axes drawn back already they're there at once, so it waits for them */ const { due, lasts } = leaving(t, p); if (arrives(t, p) > t.blast.tells - (p.primed ? SLASH.windup - p.windsUp : 0) || !answers(p, due, lasts) || t.world.blocked(t.point('headTop'), p.pos)) return; t.tinged = true; t.emit('parryready', { point: t.point('headTop') }); }
export function loose(t, p, n) {
  const G = t.blast, mine = G.fan.map((f, i) => [f, i]).filter(([, i]) => burstOf(i, G) === n), from = root(t, mine.at(-1)[0]); let at = p.pos.clone(); for (let i = 0; i < 4; i++) at = ahead(t, p, flight(t, from, at)); at.y = Math.max(at.y, 1.5); const told = !!t.tinged; t.tinged = false;
  const way = dir(at.clone().sub(from)), x = dir(V(-way.z, 0, way.x).lengthSq() > 1e-4 ? V(-way.z, 0, way.x) : V(1, 0, 0)), y = x.clone().cross(way);
  const goals = [at.clone()]; G.rings.forEach(([many, wide], r) => { for (let k = 0; k < many; k++) { const a = (k + ((n + r) % 2) * 0.5) / many * Math.PI * 2; goals.push(at.clone().addScaledVector(x, Math.cos(a) * wide).addScaledVector(y, Math.sin(a) * wide)); } });
  goals.forEach((goal, k) => { const [f, i] = mine.at(k - 1 - mine.length * Math.floor((k - 1) / mine.length)), pos = root(t, f), go = dir(goal.sub(pos)), wall = t.world.raycast(pos, go, G.range); t.shards.push({ i, n, told, from: dir(t.out(f.way.clone()).sub(t.out(V()))), pos, was: pos.clone(), way: go, left: wall ? wall.dist : G.range, wall: !!wall, age: 0, speed: G.speed }); });
}
// When an icicle is nearest to her if both go on as they are (s), and how far off it is then.
function pass(s, p) { const to = p.pos.clone().sub(s.pos), v = s.way.clone().multiplyScalar(s.speed).sub(p.vel), time = to.dot(v) / Math.max(v.lengthSq(), 1e-3); return { time, off: to.addScaledVector(v, -time).length() }; }
// The one to warn of: the nearest that will pass close to her and hasn't yet.
export function comes(t, p) { let best = null; for (const s of t.shards) { if (s.back) continue; const { time, off } = pass(s, p); if (time > 0 && off < t.blast.hit + 4 && (!best || time < best.time)) best = { time, s }; } return best && best.s; }
// The next one that's going to hit her, and how long till it can be sent back: below 0 while it can, or Infinity.
export function nextShard(t, p) { let next = null; for (const s of t.shards || []) { if (s.back || t.dead) continue; const { time, off } = pass(s, p); if (off >= t.blast.hit + (p.attacking && s.told ? 9 : 0.5) /* the slash itself carries her a little way, and that mustn't take her off a wave she was told to meet */ || time <= -0.05 || next && time >= next.time) continue; const touch = time - Math.sqrt(Math.max(0, t.blast.hit ** 2 - off ** 2)) / s.way.clone().multiplyScalar(s.speed).sub(p.vel).length(); if (s.left > touch * s.speed - 0.5) next = { s, time, touch }; /* not one that a wall stops first: there'd be a star on it, and nothing to send back */ } return next; }
const landDue = (t, p) => { const next = nextShard(t, p); return next ? next.touch - t.blast.window : Infinity; };
// The same, but it also counts the wave that has tinged and isn't out yet. And where that is.
export const shardDue = (t, p) => Math.min(landDue(t, p), t.tinged && !t.dead ? leaving(t, p).due : Infinity);
// The one the star is on, while a slash would send it back: the nearest of a wave that has tinged. Before the wave is out it's on her head (`glints`).
export const starred = (t, p) => { const next = p && nextShard(t, p); return next && next.s.told && answers(p, next.touch - t.blast.window, t.blast.window) ? next.s : null; };
export const glints = (t, p) => { if (!p || !t.tinged) return false; const { due, lasts } = leaving(t, p); return answers(p, due, lasts) && !t.world.blocked(t.point('headTop'), p.pos); };
export const shardAt = (t, p) => { const next = nextShard(t, p); return next ? next.s.pos.clone() : t.point('headTop'); };
// One slash sends back the whole wave. Mike: "if your parry hits multiple icicles, at least one of them should go right where you're aiming, but the others can spread a little bit". So the first goes right where she aims, the next at whoever is nearest to that, and the rest spread round it (`G.spread`, degrees).
// `more`: it only goes back along with something else, so only what's that near.
export function sendWave(game, t, n, more = false) {
  const G = t.blast, p = game.player, to = chased(game), { eye, look } = eyeOf(p), mine = t.shards.filter((s) => s.n === n && !s.back && s.pos.distanceTo(p.pos) < (more ? PARRY.sphere : G.reach)), point = (more ? mine[0] : nextShard(t, p).s).pos.clone();
  const met = game.world.raycast(eye, look, G.range * 2), mark = eye.clone().addScaledVector(look, met ? Math.max(met.dist, 15) : G.range * 2), aim = dir(mark.clone().sub(p.pos)), x = Math.abs(aim.y) > 0.98 ? V(1, 0, 0) : dir(V(-aim.z, 0, aim.x)), y = x.clone().cross(aim), each = Math.max(1, Math.ceil(mine.length / SEEN));
  // They turn round at her blades, in a bunch in front of her that opens as it flies, so none of them hangs over the picture while it stops.
  for (const [i, s] of mine.entries()) {
    const a = i * 2.4, r = Math.sqrt(i / mine.length), out = x.clone().multiplyScalar(Math.cos(a) * r).addScaledVector(y, Math.sin(a) * r), from = p.pos.clone().addScaledVector(out, 1.5), wall = game.world.raycast(from, aim, AWAY); s.unseen = i % each > 0 && i !== 1; /* only a few are drawn, loosely spread, or together they look like a wall she put up */
    s.pos = from.addScaledVector(aim, wall ? wall.dist : AWAY); s.was = s.pos.clone(); s.way = dir((i === 1 && to ? to.point : i ? p.pos.clone().addScaledVector(dir(aim.clone().addScaledVector(out, Math.tan(G.spread * Math.PI / 180))), 1000) : mark).clone().sub(s.pos));
    const end = game.world.raycast(s.pos, s.way, G.range * 2); s.back = true; s.age = 0; s.left = end ? end.dist : G.range * 2; s.wall = !!end;
  }
  paid(game, t, point, to ? dir(to.point.clone().sub(point)) : look, more ? { more } : undefined);
}
// Every step: they fly straight, break on what's solid, and hurt whoever is in the way, her own side too. Sent back they kill her in one. Mike: "the giant witch should die in one hit if you deflect a projectile at her. Just like anything else."
export function flyShards(game, t, dt) {
  const G = t.blast, p = game.player, due = p.grabbed || p.dead ? Infinity : landDue(t, p), met = due <= 0 && parries(p);
  if (met && p.slash >= PARRY.strike - 1e-6) sendWave(game, t, nextShard(t, p).s.n); else if (!met && due < Infinity && answers(p, due, G.window)) { const { s } = nextShard(t, p); if (!s.told) { for (const o of t.shards) if (o.n === s.n) o.told = true; game.emit('parryready', { giant: t, point: s.pos.clone() }); } }
  const drawn = met && p.slash < PARRY.strike - 1e-6 ? nextShard(t, p)?.s.n : null; // her axes are on their way to it: the wave is pulled in to them, so that's where it turns round
  for (const s of t.shards) {
    if (!s.back && s.n === drawn) { const to = s.pos.clone().sub(p.pos), d = to.length(); if (d > AWAY && d < G.reach) { s.was.copy(s.pos); s.pos.copy(p.pos).addScaledVector(to, AWAY / d + (1 - AWAY / d) * clamp01(1 - TICK / (PARRY.strike - p.slash + TICK))); s.way = to.multiplyScalar(-1 / d); s.age += dt; continue; } }
    if (t.dead && !s.back) continue; s.was.copy(s.pos); s.age += dt; const step = (s.back ? G.back : s.speed * clamp01(0.25 + s.age / WAKES)) * dt; s.pos.addScaledVector(s.way, step); s.left -= step; const tail = s.pos.clone().addScaledVector(s.way, -G.long);
    if (s.left <= 0) { s.over = true; if (s.wall) game.emit('shardbreak', { giant: t, point: s.pos.clone() }); continue; }
    for (const o of game.giants) { if (s.over || !s.back && o === t) continue; const hit = o.pos.distanceTo(s.pos) < 30 && struck(o, s.was, s.pos, p.pos, 0.5); if (hit) { s.over = true; game.emit('shardbreak', { giant: t, point: s.pos.clone() }); if (s.back) game.sentCut(o, o.grand ? 'neckSpot' : hit.part, s.way.clone(), t); else byFriend(game, o, hit, s.way.clone()); } }
    if (s.over || s.back || met || p.dead || p.grabbed || p.safe || p.iced || !p.canStun) continue; const near = Math.min(closestOnSegment(p.pos, s.pos, tail).distanceTo(p.pos), closestOnSegment(p.prevPos, s.was, tail).distanceTo(p.prevPos)); if (near > G.hit) continue;
    s.over = true; game.emit('shardbreak', { giant: t, point: p.pos.clone(), hit: true }); game.knock('swat', t, dir(V(s.way.x, 0, s.way.z)));
  }
  if (t.shards.some((s) => s.over)) t.shards = t.shards.filter((s) => !s.over);
}
