// What Focus does to time, the same in the game and in the Gallery. The rules say what happens to her, and this slows the clock.
import { CHAIN, FOCUS } from './config.js';

// `clock.aim` is what it's slow for: 'strike' while the blades are on their way into a neck, 'focus' for Focus itself, 'attack' when a charged attack brought it back.
export function focusTime(e, clock) {
  const slow = (seconds, aim, cost) => { clock.slow(seconds, FOCUS.rate, FOCUS.ease, cost); clock.aim = aim; };
  if (e.type === 'strike') slow(CHAIN.slow, 'strike', 0);
  else if (e.type === 'focus') { if (e.how === 'jump') clock.hurry(); slow(e.time, 'focus', FOCUS.gauge.free); }
  else if (e.type === 'focushold') clock.holding(e.on);
  else if (FOCUS.park.includes(e.type)) clock.park();
  else if (e.type === 'focuscut') { if (clock.kept) { clock.resume(); clock.aim = 'attack'; } }
  else if (e.type === 'slashed') { if (clock.aim === 'attack') clock.hurry(); }
  else if (FOCUS.over.includes(e.type)) clock.hurry();
}
