// Ymir's arrival, and the shocks of his stomps. After enough kills the ground shakes three times, the south gate bursts, and he walks in through the hole, which stays there for the rest of the run.
import { V, flat } from './math.js';
import { KING, TICK } from './config.js';
import { WALL_THICK } from './layout.js';
import { Ymir } from './ymir.js';

// `stage`: 'quiet', 'coming' while the ground shakes, 'here', and 'won' once he's dead. `t`: seconds into it. `hole`: the gate is gone. `shocks`: rings running out along the ground, each `{ at, r }`.
export const freshSiege = () => ({ stage: 'quiet', t: 0, shakes: 0, hole: false, shocks: [] });
export const GATE = V(0, 0, 210 - WALL_THICK / 2);
export const besieged = (g) => ['coming', 'here'].includes(g.siege.stage);
export function runSiege(g) {
  const s = g.siege; for (const t of g.giants) if (t.king && t.shook) { s.shocks.push({ at: t.shook, r: 3, by: t }); t.shook = null; } runShocks(g);
  if (s.stage === 'quiet') { if (g.spawning && !g.over && g.kills >= KING.kills) startSiege(g); return; }
  s.t += TICK; if (s.stage === 'coming') {
    if (s.shakes < KING.quakes.length && s.t >= KING.quakes[s.shakes]) { s.shakes++; g.emit('quake', { n: s.shakes, point: GATE.clone() }); }
    if (s.t >= KING.gate) { s.stage = 'here'; s.t = 0; openGate(g); const t = new Ymir(g.city, V(0, 0, GATE.z + 24), 0, g.rand); t.walkTo = GATE.z - 28; g.giants.push(t); g.emit('spawn', { giant: t }); }
  }
}
export function startSiege(g) { Object.assign(g.siege, { stage: 'coming', t: 0, shakes: 0 }); for (const t of g.giants) if (t.perched && !t.dead) t.leaving = true; }
export function openGate(g, quiet = false) { g.siege.hole = true; g.world.breach(true); if (!quiet) g.emit('gate', { point: GATE.clone().setY(16) }); for (const [k, h] of g.player.hooks.entries()) if (h.convex && !g.world.convexes.includes(h.convex)) g.player.releaseHook(k); }
// Each ring runs out along the ground. It gets you when it passes you, if you're standing on the ground or low on a wall with nothing between you and it.
function runShocks(g) {
  const S = KING.shock, p = g.player, s = g.siege;
  for (const w of s.shocks) {
    const was = w.r; w.r += S.speed * TICK; const d = Math.hypot(p.pos.x - w.at.x, p.pos.z - w.at.z); if (w.hit || g.over || d > w.r || d < was - S.thick || !p.canStun || p.frozen || !w.by.low(p)) continue;
    w.hit = true; const eye = V(w.at.x, 1.4, w.at.z), to = p.pos.clone().setY(Math.max(1.4, p.pos.y)); if (g.world.blocked(eye, to)) continue; g.knock('shock', w.by, flat(p.pos.clone().sub(w.at)));
  }
  s.shocks = s.shocks.filter((w) => w.r < S.far);
}
