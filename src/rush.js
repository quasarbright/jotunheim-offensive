// Infinite runes for a while. Scoring fills a gauge, and once it's full one key spends it all.
// Mike: "there could be a gauge that fills up. And once that fills up, you could press Q. And then you get infinite runes for a while".
import { RUSH, TICK } from './config.js';

// `game.rush`: `left` is how full it is, 0 to 1. While the infinite runes run `on` is true, and `left` runs down to 0 as their timer. The player hears of it as `endless`.
export const freshRush = () => ({ left: 0, on: false });
export function fillRush(g, points) { const r = g.rush; if (r.on || r.left >= 1 || points <= 0) return; r.left = Math.min(1, r.left + points / RUSH.full); if (r.left >= 1) g.emit('rushready'); }
export function runRush(g, input) {
  const r = g.rush, p = g.player;
  if (input.rush && !r.on && !g.over && !p.grabbed) { if (r.left >= 1) { r.on = true; g.emit('rush'); } else g.emit('norush'); }
  else if (r.on && (r.left = Math.max(0, r.left - TICK / RUSH.time)) <= 0) { r.on = false; g.emit('rushover'); }
  p.endless = r.on && !g.over;
}
