// What the picture did while you played: where the camera hung at every step, and where you really saw it point, several times a step.
// A replay shows this instead of working the camera out again, so it looks the way it did. Mike: "in replays the camera does not look anything like what it actually looks like in game."
import { V } from './math.js';
import { TICK } from './config.js';

const ONES = ['slide', 'dist', 'fov', 'roll', 'low', 'lift', 'held', 'rising', 'down'], SPOTS = ['lag', 'aside', 'over'], THROWN = ['shake', 'kick', 'rush'], BOUNCE = ['v', 'at']; // the camera's own place beside her, then what a hit or a burst is doing to it
export const SIZE = ONES.length + SPOTS.length * 3 + THROWN.length + BOUNCE.length * 3 + 2; // numbers before the views
const FINE = TICK / 2, MOST = 60; // how far apart the views are kept, and the most in one step: a hit that holds the picture makes a step long, and you go on turning

// Follows the picture as it's drawn. Call `frame` before a frame's steps, `step` in each of them, and `drawn` once the picture is up.
export class Shots {
  constructor() { this.reset(); }
  reset() { this.now = 0; this.from = 0; this.seen = null; }
  frame(dt) { this.now += dt; }
  // `left`: how long ago this step was due. `ahead`: where the picture that's coming will point.
  step(chase, left, [yaw, pitch]) {
    const at = this.now - left, all = this.seen || [[this.from, yaw, pitch]], points = at < this.now - 1e-9 || all.at(-1)[0] < this.now - 1e-9 ? [...all, [this.now, yaw, pitch]] : all, n = Math.max(1, Math.min(MOST, Math.round((at - this.from) / FINE))), out = pack(chase);
    for (let i = 1, k = 1; i <= n; i++) { const t = this.from + (at - this.from) * i / n; while (k < points.length - 1 && points[k][0] < t) k++; const a = points[k - 1] || points[0], b = points[k] || a, u = b[0] > a[0] ? Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))) : 1; out.push(a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u); }
    this.from = at; this.seen = [[at, out.at(-2), out.at(-1)]]; return out;
  }
  drawn(chase) { const p = [this.now, chase.yaw, chase.pitch]; if (this.seen && this.seen.length < 400) this.seen.push(p); else this.seen = [p]; }
}

function pack(chase) { const { now, spring: s } = chase, out = ONES.map((k) => now[k] || 0); for (const k of SPOTS) out.push(now[k].x, now[k].y, now[k].z); for (const k of THROWN) out.push(chase[k] || 0); for (const k of BOUNCE) out.push(s[k].x, s[k].y, s[k].z); out.push(s.wide, s.open); return out; }
// Puts the camera where it hung at that step. `fresh`: nothing was shown just before, so whatever was shaking or springing back then still is.
export function put(chase, shot, fresh = false) {
  const now = {}; let i = 0; for (const k of ONES) now[k] = shot[i++]; for (const k of SPOTS) now[k] = V(shot[i++], shot[i++], shot[i++]); if (chase.calm) now.roll = 0; chase.was = fresh ? now : chase.now; chase.now = now;
  if (!fresh || chase.calm) return; for (const k of THROWN) chase[k] = shot[i++]; const s = chase.spring; for (const k of BOUNCE) s[k] = V(shot[i++], shot[i++], shot[i++]); s.wide = shot[i++]; s.open = shot[i++];
}

// Where the picture pointed `u` of the way from step `i` to the next one.
export function viewed(clip, i, u = 0) {
  const all = clip.shots?.length ? clip.shots : clip.looks ||= looks(clip), here = all[i], next = all[i + 1], a = here.slice(-2); if (!next || u <= 0) return { yaw: a[0], pitch: a[1] };
  const n = (next.length - (next.length > 2 ? SIZE : 0)) / 2, k = Math.min(n - 1, Math.floor(u * n)), at = (j) => j < 0 ? a : next.slice(next.length - 2 * (n - j), next.length - 2 * (n - j) + 2), p = at(k - 1), q = at(k), v = Math.min(1, u * n - k); return { yaw: p[0] + (q[0] - p[0]) * v, pitch: p[1] + (q[1] - p[1]) * v };
}
// A clip kept before this has one view a step, which mouse moves reached unevenly, so they're evened out a little. They stand near the end of what each step holds.
function looks(clip) {
  const one = ({ kinds: k, nums: n }) => { let j = k.length - 1, at = n.length; const take = () => (k[j] === 5 ? (j--, 0) : k[j] === 4 ? (j--, n[--at]) : NaN); take(); if (k[j--] !== 1) return null; const pitch = take(), yaw = take(); return yaw === yaw && pitch === pitch ? [yaw, pitch] : null; }; // 4 is a number, 5 a zero, 1 nothing at all (film.js)
  const all = clip.steps.map(one); let last = all.find(Boolean) || [0, 0]; for (let i = 0; i < all.length; i++) { if (!all[i]) { const next = all[i + 1] || last; all[i] = [(last[0] + next[0]) / 2, (last[1] + next[1]) / 2]; } last = all[i]; }
  for (let i = 1; i < all.length; i++) while (Math.abs(all[i][0] - all[i - 1][0]) > Math.PI) all[i][0] += all[i][0] < all[i - 1][0] ? 2 * Math.PI : -2 * Math.PI; // pasted ones say it within one turn
  return all.map((v, i) => { const a = all[i - 1] || v, b = all[i + 1] || v; return [0, 1].map((k) => (a[k] + 2 * v[k] + b[k]) / 4); });
}
