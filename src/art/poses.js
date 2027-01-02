// How a hurt giant holds itself: down on one knee, an arm that won't work.
// This only moves pose targets. The rules decide when each one happens.
import { V, clamp, clamp01, lerp } from '../math.js';
import { GIANT } from '../config.js';
import { cutOn } from '../cuts.js';
import { regrown } from './limb.js';

// With his knee gone too he sinks lower, until the end of the stump is on the snow. How much lower, a bit more each moment while there's air under it.
// Once it grows he comes up with it, so the new shin never grows under the snow.
const sunk = (t, s) => {
  const c = cutOn(t, 'foot', s), a = t.local['hip' + s], b = t.local['knee' + s]; let low = -9; if (c && a && b) { const u = c.u + (2 - c.u) * regrown(t.injured.knee - GIANT.footGrows - GIANT.buds); if (u <= 1.1) { const way = b.clone().sub(a).normalize(), r = t.shape?.find((q) => q.bone === 'thigh' + s)?.r / (t.size || 1) || 0.8; low = lerp(a.y, b.y, Math.min(1, u)) - r * Math.hypot(way.x, way.z) - 0.05; } }
  const was = t.sunk || 0; return t.sunk = low > -9 ? clamp(was + low * 0.08, 0, 2.4) : was < 0.01 ? 0 : was * 0.9;
};
const SIDES = [['L', -1], ['R', 1]];
// A target no further from here than `reach`, so a slow arm stays slow even when it has a long way to go.
export const eased = (from, to, reach) => { const d = to.clone().sub(from), l = d.length(); return l > reach ? from.clone().addScaledVector(d, reach / l) : to; };

// q: this frame's target pose. rate: how fast each part gets there, per 60th of a second.
export function injuryPose(giant, q, rate) {
  if (giant.dead) return;
  const { state, t, local, injured, sway } = giant, k = (s) => (s === 'L' ? -1 : 1);

  if (giant.down) { // the cut leg folds under it, the other foot is planted in front
    const cut = giant.kneeSide === 'R' ? 'R' : 'L', good = cut === 'L' ? 'R' : 'L', x = k(good);
    q['foot' + cut].set(-x * 1.35, 0, 3.1); q['foot' + good].set(x * 1.6, 0, -2.5); q.pelvisX = -x * 0.25; rate.foot = 0.14; const low = sunk(giant, cut); q.pelvisY -= low; q['foot' + cut].y -= low; /* what isn't there anymore would be under the snow, so the thigh stays upright */
    if (state === 'fall' || state === 'kneel') { // one hand on the good knee, the other holding the hurt leg
      const drop = state === 'fall' ? clamp01(t / 0.75) : 1, jolt = state === 'fall' ? Math.sin(drop * Math.PI) : 0;
      q.pitch = 0.32 + jolt * 0.35; q.roll = -x * (0.1 + jolt * 0.12); q.twist = x * 0.12; q.headPitch += 0.12 * (1 - jolt); q.jaw = Math.max(q.jaw, jolt * 0.7);
      q['hand' + good] = local['knee' + good].clone().add(V(x * 0.05, 0.4, 0.5)); q['hand' + cut] = V(-x * 2.5, 3.2, -0.4); rate.hand[good] = rate.hand[cut] = 0.1;
    }
  }

  // Up off his knee: the knee's foot steps forward under him, then the other one steps back to it, each lifted clear of the snow.
  if (state !== 'rise' || giant.downAs) giant.steps = null;
  else {
    const cut = giant.kneeSide === 'R' ? 'R' : 'L', good = cut === 'L' ? 'R' : 'L', from = giant.steps ||= { L: giant.pose.footL.clone(), R: giant.pose.footR.clone() };
    for (const [s, at, lift] of [[cut, 0.1, 0.9], [good, 0.9, 0.5]]) { const u = clamp01((t - at) / 0.75), k = u * u * (3 - 2 * u); q['foot' + s] = from[s].clone().lerp(q['foot' + s], k).add(V(0, Math.sin(Math.PI * u) * lift, 0)); }
    rate.foot = 0.45;
  }

  for (const [s, x] of SIDES) if (injured[s] > 0) { // a dead weight hanging off the shoulder, half a beat behind the body
    const lag = Math.sin(giant.phase * 6.283 - 1.1) * clamp01(giant.speed / 7), down = giant.down ? 0.55 : 2.0;
    q['hand' + s] = V(x * 2.05 + q.roll * 3, Math.max(1.2, q.pelvisY - down), 0.35 - q.pitch * 2.4 + lag * 0.9); q.roll -= x * 0.07; rate.hand[s] = 0.07;
  }
}
