// The words and frost over the picture run on the page's own animations. This makes them follow a scene's clock instead, so they pause, slow and wind back with it.
// Plain fades (transitions) are left alone: they only follow what's showing.
export class Winder {
  constructor(view) { this.view = view; this.started = new WeakMap(); }
  get all() { return [...document.getElementById('hud').getAnimations({ subtree: true }), ...this.view.getAnimations()].filter((x) => !(window.CSSTransition && x instanceof CSSTransition)); }
  wind(time) { for (const a of this.all) { if (!this.started.has(a)) { this.started.set(a, time); a.pause(); } const at = Math.max(0, time - this.started.get(a)) * 1000, end = a.effect.getComputedTiming().endTime; if (at >= end) a.finish(); else a.currentTime = at; } }
  // What goes on for as long as something lasts, like the beat on your last heart, starts over and runs by itself again. Canceled for good it would never come back, since nothing turns it on twice.
  cancel() { for (const a of this.all) { const goes = a.effect.getComputedTiming().endTime === Infinity; a.cancel(); this.started.delete(a); if (goes) a.play(); } }
}
