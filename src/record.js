// Keeps every step's input in a dev run, so a strange moment can be copied, pasted and replayed exactly.
import { V } from './math.js';
const r = (x) => Math.round(x * 1e4) / 1e4, b = (...f) => f.reduce((n, x, i) => n | (x ? 1 << i : 0), 0);
export const pack = (i) => [i.x, i.y, i.vertical || 0, b(i.stop, i.jumpPressed, i.hooks[0], 0, i.cutDrops, 0, i.slash, i.slashTap, i.snap, i.focus), (i.taps || []).join(''), r(i.look.x), r(i.look.y), r(i.look.z), r(i.eye.x), r(i.eye.y), r(i.eye.z)];
export const unpack = (a) => { const f = (n) => !!(a[3] & (1 << n)); return { x: a[0], y: a[1], vertical: a[2], stop: f(0), reel: !f(0), jumpPressed: f(1), hooks: [f(2) || f(3)], cutDrops: f(4), slash: f(6), slashTap: f(7), snap: f(8), focus: f(9), taps: a[4].split('').filter(Boolean), look: V(a[5], a[6], a[7]), eye: V(a[8], a[9], a[10]) }; };
export class Recorder {
  constructor(seed, scene) { this.seed = seed; this.scene = scene || null; this.steps = []; }
  keep(input) { const a = pack(input); this.steps.push(a); return unpack(a); } // plays the rounded input, so a replay matches
  text(game) { const p = game.player; return JSON.stringify({ seed: this.seed, scene: this.scene, end: { time: r(game.time), pos: p.pos.toArray().map(r), speed: r(p.speed), kills: game.kills, over: game.over && game.over.how, giants: game.giants.map((t) => [t.state, r(t.pos.x), r(t.pos.z)]) }, steps: this.steps }); }
}
