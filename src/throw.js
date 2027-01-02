// A warrior throws an ice ball: his own part of it, how he bends, scoops and throws. What the ball does is in iceball.js.
import { V, clamp, clamp01, lerp } from './math.js';

// `on`: false keeps it out of ordinary runs (`?meet=iceball` shows it). `from`: kills before the first, after she's had the laser giant and the witch for a while. `first`: how long the first takes then, and `every`: how long between two, never quite the same (s). `meet`: the same for `?meet=iceball`.
// `near`, `far`: how far off she has to be (m). `turns`: how fast he comes round to her while he's at it (radians/s), `wide`: and no further off to the side than this, or he gives up.
// His moves, in seconds from the start: `bent` down, the ice is in his hand from `scoops`, `up` with his arm drawn back (before that he drops it and swipes if she comes in reach), `swings`, `throws`: it leaves his hand, and `ends`.
// `window`: it can be sent back for this long before it's on her (s), so there's time to hear the ting and slash, as for a blast of icicles. `meets`: how far in front of her (m) her axes get to it.
// `speed` (m/s), `drop`: how hard it falls. `bends`: how far he counts on her curving (m). `size`: how big across, half of it, and `hit`: how near her middle gets her. `back`: how fast it goes once she's sent it back, `range` how far, and `wide1`: how much wider than itself it hits then. `skids`: it goes on along the street if it came down less steeply than this (the sine).
export const BALL = { on: false, from: 12, first: 6, every: [28, 45], meet: [3, 5], near: 20, far: 95, turns: 1.6, wide: 1.1, bent: 0.5, scoops: 0.62, up: 1.2, swings: 1.42, throws: 1.58, ends: 2.3, speed: 88, drop: 14, bends: 16, size: 0.95, hit: 2, back: 170, range: 320, wide1: 0.6, window: 0.28, meets: 3.4, skids: 0.7, rest: 1 };
const soft = (v) => { const c = clamp01(v); return c * c * (3 - 2 * c); };

export const throwing = (t) => !t.dead && t.state === 'attack' && t.attack?.kind === 'throw';
export const holding = (t) => throwing(t) && t.attack.has;
// The middle of the ball in his hand.
export const inHand = (t, s = t.attack.side) => t.hand(s).addScaledVector(t.palm(s), BALL.size * 0.85);

// The bare hand if he has one free, since that's the one she can take off.
export function begin(t, p) { const free = ['R', 'L'].filter((s) => t.injured[s] <= 0), side = free.find((s) => !t.armor['arm' + s]) || free[0]; if (!side) return false; t.cover = t.lowering = null; t.uncovered = Math.max(t.uncovered || 0, BALL.ends); t.attack = { kind: 'throw', side, aim: t.in(p.pos), hit: false, has: false }; t.go('attack'); t.emit('attack', { kind: 'throw' }); return true; }

// --- his side of it ------------------------------------------------------------------------------
export function tickThrow(t, p, dt) {
  const a = t.attack, B = BALL, gone = !p || p.dead || p.grabbed, stop = () => { t.clock.attack = 0.4; t.settle(); }; if (!a.hit) { if (gone) return stop(); if (t.t < B.up && !p.grounded && t.strike(p)) return; const off = t.facing(p.pos); if (Math.abs(off) > B.wide && t.t > 0.3) return stop(); t.yaw += clamp(off, -B.turns * dt, B.turns * dt); a.aim.copy(t.in(p.pos)); }
  if (!a.has && !a.hit && t.t >= B.scoops) { a.has = true; t.emit('scoop', { side: a.side, point: t.hand(a.side) }); }
  if (!a.swung && t.t >= B.swings) { a.swung = true; t.emit('hurl', { side: a.side, point: t.hand(a.side) }); }
  if (t.t >= B.ends) { t.clock.attack = B.rest; t.settle(); }
}
// How he moves, in his own measure: down with the bare arm swinging round through the snow, up with the whole body coiled behind it, then over the top with a long step. He lets go with the arm straight out at her, and only then does it swing across him.
export function poseThrow(t, q, handRate, setRate) {
  const a = t.attack, B = BALL, w = t.t, s = a.side, o = s === 'L' ? 'R' : 'L', x = s === 'L' ? -1 : 1, down = soft(w / B.bent) * (1 - soft((w - B.scoops - 0.08) / 0.42)), rise = soft((w - B.scoops - 0.08) / 0.45), go = clamp01((w - B.swings) / (B.throws - B.swings)), thrown = soft(go), home = soft((w - B.throws - 0.28) / 0.42), on = 1 - home, high = clamp(Math.atan2(a.aim.y - 13, Math.hypot(a.aim.x, a.aim.z)), -0.5, 0.9);
  setRate(w < B.scoops ? 0.13 : go > 0 && !home ? 0.34 : 0.15); q.curl = w < B.scoops - 0.08 ? 0 : w < B.throws ? 0.75 : -0.25 * on;
  q.pitch = 0.06 + 1.12 * down + (-0.2 * rise * (1 - thrown) + (0.42 - 0.4 * high) * thrown) * on; q.pelvisY -= 2.9 * down + (0.35 * rise + 0.3 * thrown) * on; q.pelvisZ = -0.2 * down + (0.9 * rise * (1 - thrown) - 1.5 * thrown) * on; q.twist = x * 0.3 * down + x * lerp(-0.62 * rise, 0.55, thrown) * on; q.roll += x * (0.12 * rise * (1 - thrown) - 0.1 * thrown) * on; q.headPitch = -q.pitch * 0.55 - high * 0.5 * rise; q.headYaw = clamp(Math.atan2(-a.aim.x, -a.aim.z) - q.twist, -1, 1);
  q['foot' + s].z += 1.5 * Math.max(down, rise * on); q['foot' + o].z -= (0.9 * down + 2.1 * thrown * on); q['foot' + o].y += 1.1 * Math.sin(Math.PI * clamp01((w - B.up) / (B.throws - B.up)));
  const sweep = soft((w - 0.3) / (B.scoops - 0.2)), low = V(x * lerp(4.2, 0.9, sweep), lerp(2.2, 0.75, soft(w / B.bent)), lerp(-2.2, -4, sweep)), back = V(x * 4.3, 13.6 + 2 * high, 3), over = V(x * 1.6, 15.6 + 2 * high, -2.6), out = V(x * 1.1, 13.2 + 4.5 * high, -7), across = V(-x * 1.6, 8.4 + 3 * high, -4.6), rest = V(x * 2.9, 6.6, -1.4);
  const at = w < B.scoops + 0.08 ? low : go <= 0 ? low.lerp(V(x * 3.6, 7.5, -2.6), soft((w - B.scoops - 0.08) / 0.2)).lerp(back, soft((w - B.scoops - 0.22) / 0.34)) : w < B.throws ? back.lerp(over, soft(go * 1.6)).lerp(out, soft(go * 1.9 - 0.9)) : out.lerp(across, soft((w - B.throws - 0.04) / 0.24)).lerp(rest, home); q['hand' + s] = at; handRate[s] = w < B.scoops ? 0.22 : go <= 0 ? 0.24 : w < B.throws + 0.15 ? 0.8 : 0.14;
  if (t.injured[o] <= 0) { q['hand' + o] = V(-x * lerp(2.6, 3.6, rise), lerp(7.6, lerp(12, 7.2, thrown), rise * on) - 2.2 * down, lerp(-1.6, lerp(-4.8, 1.2, thrown), rise * on) - 1.2 * down); handRate[o] = 0.16; } // the other arm points at her, and pulls in as he throws
}
