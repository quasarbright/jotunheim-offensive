// A warrior throws an ice ball: his own part of it, how he bends, scoops and throws. What the ball does is in iceball.js.
import { V, clamp, clamp01, lerp } from './math.js';

// `on`: false keeps it out of ordinary runs. Mike, 2027-01-02: "ice balls can go in runs". `?meet=iceball` shows it at once. `from`: kills before the first, after she's had the laser giant and the witch for a while. `first`: how long the first takes then, and `every`: how long between two, never quite the same (s). `meet`: the same for `?meet=iceball`.
// `near`, `far`: how far off she has to be (m). `turns`: how fast he comes round to her while he's at it (radians/s), `wide`: and no further off to the side than this, or he gives up.
// His moves, in seconds from the start: he `shouts` (Mike, 2027-01-02: "we need a specific kind of shout before the throw"), is `bent` down, the ice is in his hand from `scoops`, `up` with his arm drawn back (before that he drops it and swipes if she comes in reach), `swings`, `throws`: it leaves his hand, and `ends`.
// `window`: it can be sent back for this long before it's on her (s), so there's time to hear the ting and slash, as for a blast of icicles. `meets`: how far in front of her (m) her axes get to it.
// `speed` (m/s), `drop`: how hard it falls. `bends`: how far he counts on her curving (m). `size`: how big across, half of it (Mike: "the ice balls should be much bigger", it was 0.95), and `hit`: how near its middle gets to hers as its edge hits her. `back`: how fast it goes once she's sent it back, `range` how far, and `wide1`: how much wider than itself it hits then.
export const BALL = { on: true, from: 12, first: 6, every: [28, 45], meet: [3, 5], near: 28, far: 95, turns: 1.6, wide: 1.1, shouts: 0.35, bent: 0.55, scoops: 0.75, up: 1.4, swings: 1.66, throws: 1.84, ends: 2.6, speed: 76, drop: 14, bends: 16, size: 2.8, hit: 3.8, back: 170, range: 320, wide1: 0.6, window: 0.28, meets: 5.2, rest: 1 };
// Somebody who throws his own kind of ball has it as `balls`, made by this: how big (`size`, half of it, in m), how fast (`speed`), how long between two (`every`, s), and anything else above that's different. Where it hits her and where her axes meet it go by its edge. His throws have their own clock, and need no `BALL.on`. The others throw a warrior's.
export const ballsOf = (how) => { const size = how.size ?? BALL.size; return { ...BALL, hit: size + 1, meets: size + 2.4, ...how, size }; };
export const ballOf = (t) => t?.balls || BALL;
const soft = (v) => { const c = clamp01(v); return c * c * (3 - 2 * c); };

export const throwing = (t) => !t.dead && t.state === 'attack' && t.attack?.kind === 'throw';
export const holding = (t) => throwing(t) && t.attack.has;
// He heaves it with a hand under each side, and it's this far from the hand that throws it to its middle, in his own measure (x: toward his other side).
const held = (t) => V(0.72, 0.55, -0.25).multiplyScalar(ballOf(t).size / (t.size || 1));
// The middle of the ball in his hands.
export const inHand = (t, s = t.attack.side) => { const h = held(t); return t.hand(s).add(t.out(V(s === 'L' ? h.x : -h.x, h.y, h.z))).sub(t.out(V())); };

// The bare hand if he has one free, since that's the one she can take off.
export function begin(t, p) { const free = ['R', 'L'].filter((s) => t.injured[s] <= 0), side = free.find((s) => !t.armor['arm' + s]) || free[0]; if (!side) return false; t.cover = t.lowering = null; t.uncovered = Math.max(t.uncovered || 0, ballOf(t).ends); t.attack = { kind: 'throw', side, aim: t.in(p.pos), hit: false, has: false }; t.go('attack'); t.emit('attack', { kind: 'throw' }); return true; }

// --- his side of it ------------------------------------------------------------------------------
export function tickThrow(t, p, dt) {
  const a = t.attack, B = ballOf(t), gone = !p || p.dead || p.grabbed, stop = () => { t.clock.attack = 0.4; t.settle(); }; if (!a.hit) { if (gone) return stop(); if (t.t < B.up && !p.grounded && t.strike(p)) return; const off = t.facing(p.pos); if (Math.abs(off) > B.wide && t.t > 0.3) return stop(); t.yaw += clamp(off, -B.turns * dt, B.turns * dt); a.aim.copy(t.in(p.pos)); }
  if (!a.called && t.t >= B.shouts) { a.called = true; t.emit('heave', { point: t.point('mouth').clone() }); }
  if (!a.has && !a.hit && t.t >= B.scoops) { a.has = true; t.emit('scoop', { side: a.side, point: t.hand(a.side) }); }
  if (!a.swung && t.t >= B.swings) { a.swung = true; t.emit('hurl', { side: a.side, point: t.hand(a.side) }); }
  if (t.t >= B.ends) { t.clock.attack = B.rest; t.settle(); }
}
// How he moves, in his own measure: down with both hands into the snow, up with it over his head, his body bent back under it, then out at her with a long step. Only after that does his arm swing across him.
export function poseThrow(t, q, handRate, setRate) {
  const a = t.attack, B = ballOf(t), H = held(t), w = t.t, s = a.side, o = s === 'L' ? 'R' : 'L', x = s === 'L' ? -1 : 1, down = soft(w / B.bent) * (1 - soft((w - B.scoops - 0.08) / 0.42)), rise = soft((w - B.scoops - 0.08) / 0.45), go = clamp01((w - B.swings) / (B.throws - B.swings)), thrown = soft(go), home = soft((w - B.throws - 0.28) / 0.42), on = 1 - home, high = clamp(Math.atan2(a.aim.y - 13, Math.hypot(a.aim.x, a.aim.z)), -0.5, 0.9);
  setRate(w < B.scoops ? 0.13 : go > 0 && !home ? 0.34 : 0.15); q.curl = w < B.scoops - 0.08 ? 0 : w < B.throws ? 0.75 : -0.25 * on;
  q.pitch = 0.06 + 1.12 * down + (-0.2 * rise * (1 - thrown) + (0.42 - 0.4 * high) * thrown) * on; q.pelvisY -= 2.9 * down + (0.35 * rise + 0.3 * thrown) * on; q.pelvisZ = -0.2 * down + (0.9 * rise * (1 - thrown) - 1.5 * thrown) * on; q.twist = x * 0.3 * down + x * lerp(-0.62 * rise, 0.55, thrown) * on; q.roll += x * (0.12 * rise * (1 - thrown) - 0.1 * thrown) * on; q.headPitch = -q.pitch * 0.55 - high * 0.5 * rise; q.headYaw = clamp(Math.atan2(-a.aim.x, -a.aim.z) - q.twist, -1, 1);
  q.jaw = 0.85 * clamp01((w - B.shouts) / 0.1) * (1 - soft((w - B.shouts - 1) / 0.35)); // his war shout
  q['foot' + s].z += 1.5 * Math.max(down, rise * on); q['foot' + o].z -= (0.9 * down + 2.1 * thrown * on); q['foot' + o].y += 1.1 * Math.sin(Math.PI * clamp01((w - B.up) / (B.throws - B.up)));
  // Where the ball goes, and his hands with it: up out of the snow in front of him, over his head, and out at her. His hands come in from the sides for it, and the one that threw swings on across him.
  const wide = 1 - soft((w - 0.25) / (B.scoops - 0.25)), ground = V(x * 0.3, 2.7, -5.4), chest = V(x * 0.3, 9, -6), [top, back] = B.over || [18, 0.8], over = V(x * 0.5, top + high, back), out = V(x * 0.9, 15.4 + 4.5 * high, -7.4), rest = V(x * 2.9, 6.6, -1.4), lift = clamp01((w - B.scoops - 0.1) / (B.up - B.scoops - 0.1));
  const ball = go > 0 ? over.lerp(out, soft(go)) : lift < 0.5 ? ground.lerp(chest, soft(lift * 2)) : chest.lerp(over, soft(lift * 2 - 1)), hold = (k) => ball.clone().add(V(k * (H.x + 2.6 * wide), -H.y + 1.6 * wide, -H.z));
  q['hand' + s] = w < B.throws ? hold(x) : hold(x).lerp(V(-x * 1.6, 8.4 + 3 * high, -4.6), soft((w - B.throws - 0.04) / 0.24)).lerp(rest, home); handRate[s] = w < B.scoops ? 0.22 : go <= 0 ? 0.3 : w < B.throws + 0.15 ? 0.8 : 0.14;
  if (t.injured[o] <= 0) { q['hand' + o] = go <= 0 ? hold(-x) : hold(-x).lerp(V(-x * 3.6, 7.2, 1.2), soft(go * 1.3)); handRate[o] = go <= 0 && lift > 0 && B.over ? 0.6 : 0.3; } // the other one lets go as he throws
}
