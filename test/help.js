// Shared helpers for the tests: a built town, an input with nothing held, and ways to stage a pass.
import { buildCity } from '../src/city.js';
import { Game } from '../src/game.js';
import { V } from '../src/math.js';
import { SLASH } from '../src/config.js';
export { V };
export const city = buildCity();
export const FORWARD = V(0, 0, -1);
// Unlike the game, hooks here only reel when a test says `reel: true`, so each one stages just what it needs.
export const input = (p, o = {}) => ({ x: 0, y: 0, reel: false, stop: !o.reel, jumpPressed: false, hooks: [false, false], vertical: 0, taps: [], slash: false, slashTap: false, look: FORWARD.clone(), eye: p.pos.clone(), ...o });
export function fresh(pos) { const g = new Game(city, { seed: 7, giants: false }); if (pos) g.player.reset(pos); g.events.length = 0; return g; }
// Runs the game and returns everything that happened. `how(i, player)` gives the held keys.
export function run(g, ticks, how = () => ({})) { const log = []; for (let i = 0; i < ticks; i++) { g.tick(input(g.player, how(i, g.player))); log.push(...g.events.map((e) => ({ ...e, i }))); g.events.length = 0; } return log; }
// Both axes ready, as if slash had been held long enough already.
export const charge = (p) => Object.assign(p, { primed: true, winds: [1, 1], holds: SLASH.holds });
export const has = (log, type) => log.some((e) => e.type === type);
// Flies at a giant's neck from behind, letting go of slash `frames` 60ths of a second before contact.
export function pass({ speed = 40, frames = 4, dx = 0, dy = 0, part = 'neckSpot', tap = false, full = !tap }) {
  const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), at = t.point(part), p = g.player;
  const time = 16 / speed;
  p.reset(V(at.x + dx, at.y + dy, at.z + 16)); p.vel.set(0, 6.5 * time, -speed); // thrown so it arrives at that height
  g.events.length = 0; let held = true; if (full) charge(p);
  const reach = part === 'neckSpot' ? 1.9 : 1.7;
  return { g, t, log: run(g, 70, () => { const away = p.pos.distanceTo(t.point(part)) - reach; const before = held; held = held && away > speed * frames / 60; return tap ? { slashTap: before && !held } : { slash: held }; }) };
}
