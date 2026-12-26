// Focus she asks for herself, with a key, paid for by the bar. It's the one a kill gives, without the charge: one press of any direction is a dash that turns all her speed.
// Mike: "tapping shift should put you into focus mode until you next do something", "if you hold it, it should like keep focusing while you're held".
import { FOCUS, BURST, CHAIN, TICK } from './config.js';

// `game.shift`: `tapped` once she let go of the key early, `t` the real seconds since she pressed it, `away` when she made the move that brought time back to full speed.
const end = (g) => { g.shift = null; };
export function askFocus(g, input) {
  const F = FOCUS.gauge, G = g.gauge, held = !!input.focus && !g.over, fresh = held && !g.asked, s = g.shift; if (!held) g.asked = false;
  if (s) {
    s.t += TICK / FOCUS.rate; if (held) g.asked = true;
    if (G.left <= 0 || g.over || fresh && s.t >= F.tap) end(g); else if (!held && !s.tapped) { if (s.t <= F.tap) s.tapped = true; else end(g); }
  } else if (fresh && !(G.busy && G.left <= F.last)) { g.asked = true; if (G.left <= F.last) g.emit('nofocus'); else g.shift = { tapped: false, t: 0, away: null }; }
}
// What her moves do to it, right after them. A dash or a jump is always at full speed. Then time slows again: for a charged attack, or anyway while she holds the key. Tapped, it's over with that attack, or a hook, or if none comes.
export function keepFocus(g) {
  const s = g.shift, p = g.player; if (s) {
    for (const { type } of p.events) if (FOCUS.park.includes(type)) s.away = g.time; else if (s.tapped && (type === 'slashed' || type === 'fire')) end(g);
    if (s.away !== null) { const gone = g.time - s.away; if (p.primed && gone >= BURST.time || !s.tapped && gone >= BURST.hold) s.away = null; else if (s.tapped && gone > CHAIN.hot) end(g); }
  }
  const slow = !!g.shift && g.shift.away === null, f = p.focus; if (slow !== g.slowing) { g.slowing = slow; g.emit('focushold', { on: slow }); }
  if (!slow || p.grabbed) { if (f?.how === 'held') f.left = 0; return; }
  if (!f || f.how === 'followup' && f.left <= 0) p.focus = { how: 'held', speed: 0, t: 0, of: 1 }; if (p.focus.how === 'held') Object.assign(p.focus, { left: Math.min(1, g.gauge.left), until: p.time + FOCUS.grace });
}
