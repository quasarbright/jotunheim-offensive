// Turns uneven screen frames into even physics steps, so a run goes the same at every refresh rate.
import { TICK } from './config.js';

export const LONGEST = 0.1; // a frame longer than this slows the game down instead of jumping ahead

export class Clock {
  constructor() { this.reset(); }
  reset() { this.left = 0; this.held = 0; this.still = 0; this.all = false; }
  // Stops time for a moment on a hit. It comes out of the same clock, so it lasts as long at any refresh rate.
  hold(seconds, all = false) { this.held = Math.max(this.held, seconds); if (all) this.all = true; } // `all`: everything thrown into the air stops too (`still`)
  // Runs `step(at)` once for each step that has come due. `at` is that step's own moment, in seconds on the
  // same clock as `now`, so a key press counts from when it happened and not from when the screen drew.
  advance(dt, now, step) {
    dt = Math.min(LONGEST, dt); this.left += dt; this.still = 0;
    for (;;) {
      const wait = Math.min(this.held, this.left); this.held -= wait; this.left -= wait; if (this.all) this.still += wait; if (this.held <= 1e-9) this.all = false;
      if (this.held > 1e-9 || this.left < TICK - 1e-9) break;
      this.left -= TICK; step(now - this.left);
    }
    this.left = Math.max(0, this.left);
  }
  // How much of `dt` the pieces in the air should move by: none of it while a kill holds everything still, so they stay with her.
  moved(dt) { return Math.max(0, dt - this.still); }
  get part() { return Math.min(1, this.left / TICK); } // how far the picture is from the last step to the next
}
