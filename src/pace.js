// Draws less on a machine that can't keep up. It takes one step down at a time and goes back up if that didn't help,
// as on a phone saving its battery, which holds every page to 30 frames a second however little there is to draw.
import { lerp } from './math.js';

// It aims for the frame rate picked in the settings, 60 unless you change it. It goes by whole seconds, so a hitch when something breaks never changes the picture, and a screen that draws 120 times a second is held to the same aim.
const NEAR = 55 / 60, BLOCK = 1, SLOW = 3, OF = 5, FAR = 1.35, HELPED = 0.93, AGAIN = 60, EASY = 45; // a second is slow if it had less than this much of the frames asked for; steps down when SLOW of the last OF seconds were, or the first two after a step down, and two steps at once when frames take FAR times too long; what's left of a frame's time if a step helped; seconds until it may try again after nothing helped (doubles each time); easy seconds before it tries a step back up
// Sharpness (pixels drawn per screen pixel), and how many frames each picture of the shadows lasts. With `glow` there's one more step: the glow goes off, once the picture is down to a pixel per screen pixel or so.
// `glass` is off from the first step down, and always on a phone: the ice then has no broken facets inside, and keeps its reflections.
// `quality` is the best it may look: High is everything. Medium draws fewer pixels, with less smoothing of edges and no facets inside the ice. Low draws fewer still, leaves the glow out, and takes the shadows' picture every other frame.
export const QUALITY = ['Low', 'Medium', 'High'], TARGETS = [30, 60, 75, 90, 100, 120, 144, 165, 240];
export function levels(ratio, phone, glow = false, quality = 'High') {
  const all = steps(ratio, phone, glow).map((l, i) => ({ ...l, glass: !phone && i === 0 })); if (quality === 'High') return all; const least = phone ? 1 : 0.7, low = quality === 'Low';
  const first = { ratio: Math.max(least, ratio * (low ? 0.6 : 0.8)), shadows: low ? 2 : 1, glass: false, samples: 2, ...(glow && { bloom: !low }) };
  const rest = all.filter((l) => l.ratio < first.ratio - 0.01 || !low && l.bloom === false && l.ratio <= first.ratio).map((l) => ({ ...first, ratio: l.ratio, shadows: Math.max(l.shadows, first.shadows), ...(glow && { bloom: first.bloom && l.bloom }) }));
  if (low) rest.push({ ...first, ratio: (rest.at(-1) || first).ratio * 0.75 }); // so Auto-Optimize has somewhere to go on an ordinary screen too
  return [first, ...rest].filter((l, i, list) => !i || ['ratio', 'shadows', 'bloom'].some((k) => l[k] !== list[i - 1][k]));
}
function steps(ratio, phone, glow) {
  const list = [{ ratio, shadows: 1 }]; for (let r = ratio * 0.8; r > (phone ? 0.9 : 0.6); r *= 0.8) list.push({ ratio: Math.max(phone ? 1 : 0.7, r), shadows: phone && r < 1.4 ? 2 : 1 }); const last = phone ? [0.85, 0.7].map((k) => ({ ratio: k, shadows: k > 0.8 ? 2 : 3 })) : []; /* a phone that still can't keep up gets a softer picture, last of all */ if (!glow) return [...list, ...last];
  const i = Math.max(1, list.findLastIndex((l) => l.ratio > 0.95)); return [...list.slice(0, i + 1).map((l) => ({ ...l, bloom: true })), ...[...list.slice(i), ...last].map((l) => ({ ...l, bloom: false }))];
}
export class Pace {
  constructor(list, { auto = true, target = 60 } = {}) { this.auto = auto; this.target = target; this.quick = Infinity; this.half = [0, 0]; this.list = list; this.at = 0; this.mean = 1 / 60; this.top = 0; this.easy = 0; this.rest = 0; this.wait = AGAIN; this.from = null; this.up = 0; this.skip = 0; this.need = SLOW; this.again(); }
  get now() { return this.list[this.at]; }
  again() { this.sum = 0; this.count = 0; this.shown = 0; this.last = []; }
  fresh() { this.top = 0; } // a new run may try again what was too much for the last one
  go(to) { this.need = to > this.at ? 2 : SLOW; this.at = to; this.again(); this.skip = 0.5; this.easy = 0; return true; } // the frames right after a change don't count
  // From the settings. It starts from the best the list has.
  set({ list = this.list, auto = this.auto, target = this.target }) { Object.assign(this, { list, auto, target, at: 0, top: 0, easy: 0, rest: 0, wait: AGAIN, from: null, up: 0, skip: 0.5, need: SLOW }); this.again(); }
  // A target above 60 stops at what the screen can show, going by the quickest half second it has seen, menus too: drawing less can't make a 60 screen show 120. Up to 60 it never doubts the screen, because a machine that slow looks just like a slow screen.
  get aim() { return Math.min(this.target, Math.max(60, 1 / this.quick)) * NEAR; }
  see(dt) { this.half[0] += dt; if (++this.half[1] < 30) return; this.quick = Math.min(this.quick, this.half[0] / 30); this.half = [0, 0]; }
  // Takes how long the last frame lasted, and how many pictures the graphics card finished in it: a phone can go on asking for 60 a second while its card finishes 40. True when `now` has changed.
  frame(dt, done = 1) {
    this.see(dt); if (!this.auto) return false;
    this.mean = lerp(this.mean, dt, 0.04); this.rest -= dt; if ((this.skip -= dt) > 0) return false;
    this.sum += dt; this.shown += done; if (++this.count < 8 || this.sum < BLOCK) return false;
    const block = this.sum / Math.max(1, Math.min(this.shown, this.count)), slow = block > 1 / this.aim; this.sum = 0; this.count = 0; this.shown = 0; this.last = [...this.last, { block, slow }].slice(-OF); this.easy = slow ? Math.max(0, this.easy - 5) : this.easy + 1; if (this.up) this.up--; if (this.last.length === OF) this.need = SLOW;
    if (this.last.filter((b) => b.slow).length < this.need) { if (this.from && this.last.length === OF) this.from = null; // it keeps up now
      if (!this.from && this.at > this.top && this.easy >= EASY) { this.up = 10; return this.go(this.at - 1); } return false; }
    if (this.up) { this.up = 0; this.top = this.at + 1; return this.go(this.at + 1); } // it slowed down again: back, and it stays there for this run
    const took = this.last.reduce((a, b) => a + b.block, 0) / this.last.length; if (this.from && took < this.from.took * HELPED) this.from = null; // it helped, though not enough yet
    if (this.at < this.list.length - 1 && (this.from || this.rest <= 0)) { this.from ||= { at: this.at, took }; return this.go(Math.min(this.list.length - 1, this.at + (took * this.aim > FAR ? 2 : 1))); } // one step may not show, since a screen waits for its next turn, so it looks further down before it gives up
    if (!this.from) return false; const { at } = this.from; this.from = null; this.rest = this.wait; this.wait *= 2; return this.go(at); // drawing less doesn't help here
  }
}
// What ?dev and ?fps show: the pictures the graphics card really finished, whatever `Pace` does with them. A frame the page asked for but the card is still busy with doesn't count, and the wait for it does. New numbers come twice a second so they can be read, with the slowest frame of the last few seconds, since a stutter hides in an average.
export class Counter {
  constructor(every = 0.5, back = 6) { Object.assign(this, { every, back, sum: 0, count: 0, worst: 0, slow: [], rate: 0, slowest: 0, gap: 0 }); }
  // Takes how long the last frame lasted, and how many pictures were finished in it. True when there are new numbers: `rate` in pictures a second, `slowest` in milliseconds.
  frame(dt, done = 1) {
    if (!(dt > 0) || dt > 2) return false; this.sum += dt; this.gap += dt; this.worst = Math.max(this.worst, this.gap); if (done > 0) { this.count += done; this.gap = 0; } if (this.sum < this.every) return false; // longer than that, the page was hidden
    this.rate = Math.round(this.count / this.sum); this.slow = [...this.slow, this.worst].slice(-this.back); this.slowest = Math.round(Math.max(...this.slow) * 1000); this.sum = this.count = this.worst = 0; return true;
  }
}
// Asks the graphics card about its own work: which pictures it has finished and, with `timed`, while the numbers are on screen, how long each one took it.
export class Card {
  constructor(gl, timed = false) { this.gl = gl; this.waiting = []; this.asked = []; this.blind = false; this.timer = timed && gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.took = []; this.ms = null; this.most = null; }
  start() { if (!this.timer || this.asked.length > 8) return; const q = this.q = this.gl.createQuery(); this.gl.beginQuery(this.timer.TIME_ELAPSED_EXT, q); }
  end() { const { gl } = this; if (this.q) { gl.endQuery(this.timer.TIME_ELAPSED_EXT); this.asked.push(this.q); this.q = null; } if (this.waiting.length > 11) return; const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); this.blind = !f; if (f) this.waiting.push(f); gl.flush(); }
  // How many pictures were finished since the last time it was asked. One, if the browser won't say: then no fence is made, or a dozen of them never finish.
  done() {
    const { gl } = this; let n = 0; while (this.waiting.length && gl.getSyncParameter(this.waiting[0], gl.SYNC_STATUS) === gl.SIGNALED) { gl.deleteSync(this.waiting.shift()); n++; }
    while (this.asked.length && gl.getQueryParameter(this.asked[0], gl.QUERY_RESULT_AVAILABLE)) { const q = this.asked.shift(), ns = gl.getQueryParameter(q, gl.QUERY_RESULT); gl.deleteQuery(q); if (!gl.getParameter(this.timer.GPU_DISJOINT_EXT) && ns > 0) this.took.push(ns / 1e6); }
    return !n && (this.blind || this.waiting.length > 11) ? 1 : n;
  }
  // The middle and the longest time since the last reading.
  read() { if (!this.took.length) return; const t = this.took.sort((a, b) => a - b); this.ms = t[t.length >> 1]; this.most = t[t.length - 1]; this.took = []; }
}
