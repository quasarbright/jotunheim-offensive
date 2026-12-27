// Draws less on a machine that can't keep up. It takes one step down at a time and goes back up if that didn't help,
// as on a phone saving its battery, which holds every page to 30 frames a second however little there is to draw.
import { lerp } from './math.js';

// The aim is 60 frames a second. It goes by whole seconds, so a hitch when something breaks never changes the picture, and a screen that draws 120 times a second is held to the same aim.
const AIM = 1 / 55, BLOCK = 1, SLOW = 4, OF = 5, HELPED = 0.93, AGAIN = 60, EASY = 45; // a second is slow if its frames last longer than this on average; steps down when SLOW of the last OF seconds were, or the first two after a step down; what's left of a frame's time if a step helped; seconds until it may try again after nothing helped (doubles each time); easy seconds before it tries a step back up
// Sharpness (pixels drawn per screen pixel), and how many frames each picture of the shadows lasts. With `glow` there's one more step: the glow goes off, once the picture is down to a pixel per screen pixel or so.
// `glass` is off from the first step down, and always on a phone: the ice then has no broken facets inside, and keeps its reflections.
export function levels(ratio, phone, glow = false) { return steps(ratio, phone, glow).map((l, i) => ({ ...l, glass: !phone && i === 0 })); }
function steps(ratio, phone, glow) {
  const list = [{ ratio, shadows: 1 }]; for (let r = ratio * 0.8; r > (phone ? 0.9 : 0.6); r *= 0.8) list.push({ ratio: Math.max(phone ? 1 : 0.7, r), shadows: phone && r < 1.4 ? 2 : 1 }); if (!glow) return list;
  const i = Math.max(1, list.findLastIndex((l) => l.ratio > 0.95)); return [...list.slice(0, i + 1).map((l) => ({ ...l, bloom: true })), ...list.slice(i).map((l) => ({ ...l, bloom: false }))];
}
export class Pace {
  constructor(list) { this.list = list; this.at = 0; this.mean = 1 / 60; this.top = 0; this.easy = 0; this.rest = 0; this.wait = AGAIN; this.from = null; this.up = 0; this.skip = 0; this.need = SLOW; this.again(); }
  get now() { return this.list[this.at]; }
  again() { this.sum = 0; this.count = 0; this.last = []; }
  fresh() { this.top = 0; } // a new run may try again what was too much for the last one
  go(to) { this.need = to > this.at ? 2 : SLOW; this.at = to; this.again(); this.skip = 0.5; this.easy = 0; return true; } // the frames right after a change don't count
  // Takes how long the last frame lasted. True when `now` has changed.
  frame(dt) {
    this.mean = lerp(this.mean, dt, 0.04); this.rest -= dt; if ((this.skip -= dt) > 0) return false;
    this.sum += dt; if (++this.count < 8 || this.sum < BLOCK) return false;
    const block = this.sum / this.count, slow = block > AIM; this.sum = 0; this.count = 0; this.last = [...this.last, { block, slow }].slice(-OF); this.easy = slow ? Math.max(0, this.easy - 5) : this.easy + 1; if (this.up) this.up--; if (this.last.length === OF) this.need = SLOW;
    if (this.last.filter((b) => b.slow).length < this.need) { if (this.from && this.last.length === OF) this.from = null; // it keeps up now
      if (!this.from && this.at > this.top && this.easy >= EASY) { this.up = 10; return this.go(this.at - 1); } return false; }
    if (this.up) { this.up = 0; this.top = this.at + 1; return this.go(this.at + 1); } // it slowed down again: back, and it stays there for this run
    const took = this.last.reduce((a, b) => a + b.block, 0) / this.last.length; if (this.from && took < this.from.took * HELPED) this.from = null; // it helped, though not enough yet
    if (this.at < this.list.length - 1 && (this.from || this.rest <= 0)) { this.from ||= { at: this.at, took }; return this.go(this.at + 1); } // one step may not show, since a screen waits for its next turn, so it looks further down before it gives up
    if (!this.from) return false; const { at } = this.from; this.from = null; this.rest = this.wait; this.wait *= 2; return this.go(at); // drawing less doesn't help here
  }
}
// What ?dev and ?fps show: the frames really drawn, whatever `Pace` does with them. New numbers come twice a second so they can be read, with the slowest frame of the last few seconds, since a stutter hides in an average.
export class Counter {
  constructor(every = 0.5, back = 6) { Object.assign(this, { every, back, sum: 0, count: 0, worst: 0, slow: [], rate: 0, slowest: 0 }); }
  // Takes how long the last frame lasted. True when there are new numbers: `rate` in frames a second, `slowest` in milliseconds.
  frame(dt) {
    if (!(dt > 0) || dt > 2) return false; this.sum += dt; this.count++; this.worst = Math.max(this.worst, dt); if (this.sum < this.every) return false; // longer than that, the page was hidden
    this.rate = Math.round(this.count / this.sum); this.slow = [...this.slow, this.worst].slice(-this.back); this.slowest = Math.round(Math.max(...this.slow) * 1000); this.sum = this.count = this.worst = 0; return true;
  }
}
