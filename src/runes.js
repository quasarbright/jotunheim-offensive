// How her three runes look and sound as they're spent and come back. The tank in player.js is what counts. This only follows it, a moment ahead:
// a rune goes out with a tiny blast, and comes back as that blast run backward, which ends right as it lights.
import { TICK, BURST } from './config.js';
import { clamp01 } from './math.js';

export const RUNE = { back: 0.24, apart: 0.09, out: 0.44 }; // seconds the light takes to be pulled in, seconds between one rune and the next when they all come back at once, and seconds the blast lasts
export function followRunes(p) {
  const left = p.tank / BURST.cost, rate = p.runes ? (p.tank - p.runes.tank) / BURST.cost / TICK : 0, full = (i) => left >= i + 0.99;
  const R = p.runes ||= Object.assign([0, 1, 2].map((i) => ({ lit: full(i), from: -9, spent: -9 })), { last: -9 }), rising = rate > 0 && rate < 5 ? rate : 0; R.tank = p.tank; // more than that at once is a cut or a kill
  R.forEach((r, i) => {
    if (!full(i) && (r.lit || r.from > 0 && !rising && p.time - r.from < RUNE.back && R.was > left)) { r.spent = p.time; r.lit = false; r.from = -9; }
    if (!r.lit && r.from < 0 && (full(i) || rising && (i + 1 - left) / rising <= RUNE.back)) { r.from = Math.max(p.time, R.last + RUNE.apart); R.last = r.from; r.told = false; r.quick = !rising; }
    if (r.from >= 0 && !r.told && p.time >= r.from) { r.told = true; p.emit('rune', { n: i, last: i === 2, quick: r.quick }); }
    if (r.from >= 0 && p.time >= r.from + RUNE.back) { if (full(i)) { r.lit = true; r.from = -9; r.since = p.time; } else if (p.time > r.from + RUNE.back + 0.1) r.from = -9; }
  }); R.was = left;
}
// For drawing one: `out` runs 0 to 1 while it blows, `back` 0 to 1 while it's pulled in, and either is null when it isn't. `fresh` falls from 1 to 0 right after it lights.
export function runeLook(p, i) { const r = p.runes && p.runes[i]; if (!r) return { lit: p.tank >= (i + 0.99) * BURST.cost, fresh: 0, out: null, back: null }; const o = (p.time - r.spent) / RUNE.out, b = r.from >= 0 ? (p.time - r.from) / RUNE.back : -1; return { lit: r.lit, fresh: r.lit && r.since > 0 ? clamp01(1 - (p.time - r.since) / 0.2) : 0, out: o >= 0 && o < 1 && !r.lit ? o : null, back: b >= 0 ? clamp01(b) : null }; }
