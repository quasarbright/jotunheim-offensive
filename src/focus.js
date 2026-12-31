// What Focus does to time, the same in the game and in the Gallery. The rules say what happens to her, and this slows the clock.
import { FOCUS } from './config.js';

export function focusTime(e, clock) {
  if (e.type === 'focus') { clock.hurry(); clock.slow(e.time, FOCUS.rate, FOCUS.ease); } else if (FOCUS.over.includes(e.type)) clock.hurry();
}
