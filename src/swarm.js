// Ice trackers that are after you at the same time keep apart, so you can send a whole barrage back one by one: each gets to you at least `SWARM.gap` s after the one before, which is longer than from one slash to the next (0.66 s). The one behind slows down till there's room, and the first never does.
// And they don't come in single file. Two or more wind round each other on the way, and only the last stretch is straight at you, so the star and the ting are as good as ever.
// Mike, 2027-01-01: "staggered such that the time between them is more than the time between slashes", "if a bunch of them get shot and they're all chasing you for a while, they could end up grouped up. So maybe we want some kind of thing to keep them a little bit far apart", and "if they're all just traveling in a straight line, that would end up being pretty boring, so we don't want that".
import { HUNT, SWARM, TICK } from './config.js';
import { clamp, clamp01, dir, V } from './math.js';

export function spread(game) {
  const p = game.player, all = []; for (const t of game.giants) for (const s of t.stars || []) if (!s.back && s.met === undefined) all.push(s);
  for (const s of all) { s.slot ??= (game.slots = (game.slots || 0) + 1) * 2.4; const to = s.pos.clone().sub(p.pos), d = to.length(); s.eta = d / Math.max(12, HUNT.speed + p.vel.dot(to) / Math.max(d, 1e-3)); /* counting how fast she's coming at it or getting away */ } all.sort((a, b) => a.eta - b.eta); let last = -Infinity;
  for (const s of all) {
    const short = last + SWARM.gap - s.eta, want = short > 0 ? Math.max(SWARM.slow, 1 - short * SWARM.eager) : 1; last = Math.max(s.eta, last + SWARM.gap);
    if (s.eta > SWARM.sure) s.pace = clamp(want, (s.pace ?? 1) - SWARM.eases * TICK, (s.pace ?? 1) + SWARM.eases * TICK); /* close to you it changes nothing any more, so what the star promises is so */
    s.wind = clamp01((s.wind || 0) + (all.length > 1 ? 1 : -1) * TICK / 0.5);
  }
}
// Where it heads for right now: you, or while there are others a place to one side of you that goes round and round and closes in on you as it gets near.
export function toward(s, pos, goal, age) {
  const far = goal.distanceTo(pos), k = (s.wind || 0) * clamp01((far - SWARM.near) / SWARM.over); if (k <= 0) return goal; const way = dir(goal.clone().sub(pos)), x = dir(Math.abs(way.y) > 0.95 ? V(1, 0, 0) : V(-way.z, 0, way.x)), y = x.clone().cross(way), a = s.slot + age * SWARM.turns;
  return goal.clone().addScaledVector(x, Math.cos(a) * SWARM.wide * k).addScaledVector(y, Math.sin(a) * SWARM.wide * k);
}
