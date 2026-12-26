// Turns uneven screen frames into even physics steps, so a run goes the same at every refresh rate.
import { FOCUS, TICK } from './config.js';

export const LONGEST = 0.1; // a frame longer than this slows the game down instead of jumping ahead

export class Clock {
  constructor() { this.fuel = null; this.reset(); } // `fuel`: how much slow motion there is to use, as { left } in real seconds, or null for as much as you like. The clock also says there when it's slow by itself (`busy`)
  reset() { this.left = 0; this.held = 0; this.still = 0; this.slowed = 0; this.rate = 1; this.ease = 0; this.kept = 0; this.began = 0; this.aim = null; this.all = false; this.cost = 1; this.own = false; }
  // Stops time for a moment on a hit. It comes out of the same clock, so it lasts as long at any refresh rate.
  hold(seconds, all = false) { this.held = Math.max(this.held, seconds); if (all) this.all = true; } // `all`: everything thrown into the air stops too (`still`)
  // Runs the game at `rate` of its speed for this many real seconds, while the mouse still turns the view as fast as ever. `hurry` ends it at once.
  // The last `ease` seconds of it climb back to full speed.
  // `began` counts the times it started, for the sound.
  // `cost`: how much of the fuel each second of it uses.
  slow(seconds, rate, ease = 0, cost = 1) { this.cost = cost; seconds = this.enough(seconds); if (!seconds) { this.hurry(); return; } if (!this.remains) this.began++; this.slowed = seconds; this.rate = rate; this.ease = ease; this.kept = 0; }
  enough(seconds) { return !this.fuel || !this.cost ? seconds : this.fuel.left < FOCUS.gauge.last ? 0 : Math.min(seconds, this.fuel.left / this.cost); }
  // Slow for as long as she holds it and there's fuel, whatever else starts or ends meanwhile.
  holding(on) { if (on === this.own) return; if (on) { if (!this.remains) this.began++; this.rate = FOCUS.rate; this.ease = FOCUS.ease; } this.own = on; }
  // The real seconds until time is back at full speed, if nothing changes.
  get remains() { return Math.max(this.slowed, this.own ? this.fuel ? this.fuel.left : 9 : 0); }
  // Full speed at once, with what's left of the slow motion kept for `resume`.
  park() { if (this.slowed > 0) { this.kept = this.slowed; this.slowed = 0; } }
  resume() { const s = this.enough(this.kept); this.kept = 0; if (s > 0) { if (!this.remains) this.began++; this.slowed = s; } }
  get pace() { const s = this.remains; return s <= 0 ? 1 : s >= this.ease ? this.rate : 1 + (this.rate - 1) * s / this.ease; }
  hurry() { this.slowed = this.kept = 0; }
  // How long the next step takes to come due, in real seconds.
  get step() { const s = this.remains, r = this.pace; return s <= 0 ? TICK : s * r >= TICK ? TICK / r : s + TICK - s * r; }
  // Runs `step(at)` once for each step that has come due. `at` is that step's own moment, in seconds on the
  // same clock as `now`, so a key press counts from when it happened and not from when the screen drew.
  advance(dt, now, step) {
    dt = Math.min(LONGEST, dt); this.left += dt; this.still = Math.min(dt, this.remains) * (1 - this.pace);
    for (;;) {
      const wait = Math.min(this.held, this.left); this.held -= wait; this.left -= wait; if (this.all) this.still += wait; if (this.held <= 1e-9) this.all = false;
      const due = this.step; if (this.held > 1e-9 || this.left < due - 1e-9) break;
      this.left -= due; if (this.fuel) { const own = Math.min(due, this.slowed); this.fuel.left = Math.max(0, this.fuel.left - own * this.cost - (this.own ? due - own : 0)); } this.slowed = Math.max(0, this.slowed - due); if (this.fuel) this.fuel.busy = this.slowed > 0; step(now - this.left);
    }
    this.left = Math.max(0, this.left);
  }
  // How much of `dt` the pieces in the air should move by: none of it while a kill holds everything still, so they stay with her, and less in slow motion.
  moved(dt) { return Math.max(0, dt - this.still); }
  get part() { return Math.min(1, this.left / this.step); } // how far the picture is from the last step to the next
}
