// What fingers mean, apart from the screen they're on: a hook that stays out by itself, arrows, taps and aiming.
import { clamp01 } from './math.js';
import { BURST } from './config.js';

export const TOUCH = {
  label: 0.1,             // the jump button's word changes once it has been true this long (s)
  twice: 0.3,             // a second tap this soon (s) counts as the same one
  grace: 0.25,            // a tap keeps trying this long, so one that came a moment early still catches
  tapTime: 0.4, tapMove: 16, slop: 4, // a finger down no longer, and moved no further (px), is a tap. Under `slop` it hasn't begun to aim
  burstTap: 0.36, burstHold: 0.26,     // two taps of an arrow: how far apart, and how long the first may last. A little kinder than on keys
  dead: 14,               // this close (px) to the middle of the arrows is none of them
  pure: 28,               // within this many degrees of an arrow it's that arrow alone, between two it's both
  gain: [3, 7], pace: [0.25, 1.4], // aiming, in mouse pixels per screen pixel, for a slow finger and a fast one (px per ms)
};

// The hook on a touch screen stays out until you cut, or until you shoot it somewhere new. With `auto` off it stays only while a finger is on Hook, just like the mouse button.
export class Tether {
  constructor() { this.auto = true; this.reset(); }
  reset() { this.down = false; this.holds = []; this.want = null; this.taps = []; this.last = -9; this.hand = 0; this.slash = false; }
  // The hook you have stays through a pause. Everything else a finger had begun is dropped.
  pause() { this.down = false; this.holds.length = 0; this.taps.length = 0; this.slash = false; this.last = -9; }
  tap(t) { this.taps.push(t); }
  hold(on, t) { this.holds.push([on, t]); }
  // Call before each step, up to that step's moment. Fills in input.hooks.
  step(p, input, at, dt) {
    if (!this.auto) { this.missed = false; let pressed = false; while (this.holds.length && this.holds[0][1] <= at) { this.down = this.holds.shift()[0]; pressed ||= this.down; } input.cutDrops = false; input.hooks = p.hooks.map((_, i) => i === 0 && (this.down || pressed)); return; } // a quick tap still counts for a step
    this.missed = false; const state = (i) => p.hooks[i]?.state, busy = (i) => state(i) === 'flying' || state(i) === 'attached', reach = () => { const ok = (i) => p.aim[i]?.ok && p.aim[i].inRange; return ok(this.hand) ? this.hand : p.aim.findIndex((_, i) => ok(i)); };
    const cut = input.slashTap || this.slash && !input.slash; this.slash = input.slash;
    if (cut || p.grabbed || p.frozen || p.stun || p.dead) { this.want = null; if (!cut) this.taps.length = 0; }
    const w = this.want; if (w) {
      if (busy(w.hand)) w.out = true;
      else if (w.out) this.want = null; // it came loose
      else if (state(w.hand) === 'idle' && (w.left -= dt) < 0) { this.want = null; this.missed = true; } // there was nothing to catch
      else if (state(w.hand) === 'idle' && reach() >= 0) w.hand = this.hand = reach();
    }
    let gap = false; while (this.taps.length && this.taps[0] <= at) {
      const t = this.taps.shift(), had = this.want && busy(this.want.hand), i = reach(), quick = t - this.last < TOUCH.twice; this.last = t;
      if (had && quick) continue; // a second tap by habit doesn't take back the first
      if (had && i < 0) { this.missed = true; continue; } // nothing to catch, so hold on to what you have
      if (i >= 0) this.hand = i; gap = !!had; this.want = { hand: this.hand, out: false, left: TOUCH.grace };
    }
    input.cutDrops = true; input.hooks = p.hooks.map((_, i) => !gap && this.want?.hand === i); // let go for a step before it's shot again
  }
}

// The arrows, from where the thumb is around the middle of the pad. Empty in the middle.
export function arrows(x, y, dead) {
  if (Math.hypot(x, y) < dead) return []; const a = Math.atan2(x, -y) * 180 / Math.PI, near = (to) => Math.abs(((a - to + 540) % 360) - 180) < 90 - TOUCH.pure, off = (to) => Math.abs(((a - to + 540) % 360) - 180);
  return [['forward', 0], ['right', 90], ['back', 180], ['left', -90]].filter(([, to]) => near(to)).sort((p, q) => off(p[1]) - off(q[1])).map(([id]) => id);
}

// Whether this press of an arrow is the second of a pair. `quick` pairs already count by the game's own rule for keys.
export class Pairs {
  constructor() { this.first = null; }
  down(id, t) { const f = this.first, pair = !!f && f.id === id && t - f.at <= TOUCH.burstTap && f.held <= TOUCH.burstHold; this.first = pair ? null : { id, at: t, held: 9 }; return pair ? (t - f.at <= BURST.doubleTap && f.held <= BURST.quickTap ? 'quick' : 'slow') : null; }
  up(t) { if (this.first && this.first.held === 9) this.first.held = t - this.first.at; }
}

// A slow finger aims finely, a fast one turns you round.
export function aimGain(speed) { const [a, b] = TOUCH.gain, [from, to] = TOUCH.pace; return a + (b - a) * clamp01((speed - from) / (to - from)); }

// What the jump button says: Jump when it would, Up when it would burst. It only changes once that has been true for a moment, so touching down for an instant doesn't make it flicker.
export class Label {
  constructor() { this.on = true; this.since = null; }
  step(jumps, at) { if (jumps === this.on) { this.since = null; return false; } this.since ??= at; if (at - this.since < TOUCH.label) return false; this.on = jumps; this.since = null; return true; }
}
