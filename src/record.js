// What she's asked to do in each step, as a few whole numbers, so any stretch of play can be written down and played again exactly.
import { V, clamp } from './math.js';

// Where she looks to a 65,000th of a radian, the camera to 4 mm. The game plays the rounded one, so playing the numbers again goes exactly the same way.
export const TURN = 65536;
const SPOT = 256, TAPS = 'wasdWASD';
export const NUMBERS = 12, ASKS = ['x', 'y', 'vertical', 'stop', 'reel', 'jumpPressed', 'hooks', 'cutDrops', 'slash', 'slashTap', 'snap', 'spear', 'fire', 'spearHeld', 'taps', 'look', 'eye']; // how many numbers a step takes, and everything they say
export function steady(i) {
  const q = (x) => Math.round(x * SPOT), look = i.look, taps = (i.taps || []).slice(0, 12).reduce((n, t) => n * 9 + TAPS.indexOf(t) + 1, 0);
  const n = [Math.round(Math.atan2(-look.x, -look.z) * TURN), Math.round(Math.asin(clamp(look.y, -1, 1)) * TURN), q(i.eye.x), q(i.eye.y), q(i.eye.z), q(i.x), q(i.y), q(i.vertical || 0), [i.stop, i.reel, i.jumpPressed, i.hooks[0], i.hooks[1], i.cutDrops, i.slash, i.slashTap, i.snap, i.spear, i.fire, i.spearHeld].reduce((b, x, k) => b | (x ? 1 << k : 0), 0), taps % 6561, Math.floor(taps / 6561) % 6561, Math.floor(taps / 6561 ** 2)];
  return { numbers: n, input: Object.assign(i, asked(n)) };
}
export function asked(n) {
  const on = (k) => !!(n[8] & (1 << k)), yaw = n[0] / TURN, pitch = n[1] / TURN, c = Math.cos(pitch), taps = []; for (let t = n[9] + n[10] * 6561 + n[11] * 6561 ** 2; t > 0; t = Math.floor(t / 9)) taps.unshift(TAPS[t % 9 - 1]);
  return { x: n[5] / SPOT, y: n[6] / SPOT, vertical: n[7] / SPOT, stop: on(0), reel: on(1), jumpPressed: on(2), hooks: [on(3), on(4)], cutDrops: on(5), slash: on(6), slashTap: on(7), snap: on(8), spear: on(9), fire: on(10), spearHeld: on(11), taps, look: V(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c), eye: V(n[2] / SPOT, n[3] / SPOT, n[4] / SPOT) };
}

const r = (x) => Math.round(x * 1e4) / 1e4;
// Reads a run copied before Clip That too, whose steps are 11 values.
export const unpack = (a) => { if (a.length === NUMBERS) return asked(a); const f = (n) => !!(a[3] & (1 << n)); return { x: a[0], y: a[1], vertical: a[2], stop: f(0), reel: !f(0), jumpPressed: f(1), hooks: [f(2) || f(3)], cutDrops: f(4), slash: f(6), slashTap: f(7), snap: f(8), taps: a[4].split('').filter(Boolean), look: V(a[5], a[6], a[7]), eye: V(a[8], a[9], a[10]) }; };
// How a run stood, to check a replay against.
export const stands = (game) => { const p = game.player; return { time: r(game.time), pos: p.pos.toArray().map(r), speed: r(p.speed), score: game.score, kills: game.kills, over: game.over && game.over.how, giants: game.giants.map((t) => [t.state, r(t.pos.x), r(t.pos.z)]) }; };
// A whole run from its start, for ?dev.
export class Recorder {
  constructor(seed, scene) { this.seed = seed; this.scene = scene || null; this.steps = []; }
  keep(i) { const { numbers, input } = steady(i); this.steps.push(numbers); return input; } // plays the rounded input, so a replay matches
  text(game) { return JSON.stringify({ seed: this.seed, scene: this.scene, end: stands(game), steps: this.steps }); }
}
