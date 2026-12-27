// Berserk: infinite runes and Supercharged slashes for a while. Scoring fills a gauge, and once it's full one key spends it all.
// Mike: "there could be a gauge that fills up. And once that fills up, you could press Q. And then you get infinite runes for a while".
import { RUSH, TICK } from './config.js';

// `game.rush`: `left` is how full it is, 0 to 1. While the infinite runes run `on` is true, and `left` runs down to 0 as their timer. The player hears of it as `endless`.
export const freshRush = () => ({ left: 0, on: false });
export function fillRush(g, points) { const r = g.rush; if (r.on || r.left >= 1 || points <= 0) return; r.left = Math.min(1, r.left + points / RUSH.full); if (r.left >= 1) g.emit('rushready'); }
export function runRush(g, input) {
  const r = g.rush, p = g.player;
  if (input.rush && !r.on && !g.over && !p.grabbed) { if (r.left >= 1) { r.on = true; g.emit('berserk'); } else g.emit('norush'); }
  else if (r.on && (r.left = Math.max(0, r.left - TICK / RUSH.time)) <= 0) { r.on = false; g.emit('berserkend'); }
  p.endless = r.on && !g.over;
}

// The lightning of a kill in Berserk goes on to the giants closest by, one after the other. One it kills doesn't pass it on.
const neck = (t) => t.point('neckSpot', t.pos);
export function leap(g, t, from = neck(t)) { // never to Ymir: his armor is thicker than that
  const at = from.clone(), open = g.giants.filter((o) => o !== t && !o.king && !o.dead && !o.buried && !g.leaps.some((l) => l.to === o) && neck(o).distanceTo(at) <= RUSH.leap.reach && !g.city.world.blocked(at, neck(o)));
  open.sort((a, b) => neck(a).distanceTo(at) - neck(b).distanceTo(at)).slice(0, RUSH.leap.most).forEach((to, i) => g.leaps.push({ to, from: at, at: g.time + RUSH.leap.gap * (i + 1) }));
}
export function runLeaps(g) {
  const due = g.leaps.filter((l) => l.at <= g.time); if (!due.length) return; g.leaps = g.leaps.filter((l) => l.at > g.time);
  for (const { to, from } of due) if (!to.dead) g.killGiant(to, 0, 0, false, false, from);
}
