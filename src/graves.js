// The dead, and who the queen of the dead gets up again. Mike: "necromancer should be able to, and generally should prioritize, resurrecting more powerful/difficult enemies like other witches, laser guys, valkyries, etc. and should be able to resurrect up to 3 at once".
import { V } from './math.js';
import { GRAND, STARE, TICK } from './config.js';
import { Giant } from './giant.js';
import { Witch } from './witch.js';
import { climbs, footOf } from './starer.js';

// How much trouble each kind is. The most comes first, and of the same kind whoever died last.
const POWER = { grand: 5, starer: 4, ride: 4, hex: 3, warrior: 2, giant: 1, wolf: 1 };
export const kindOf = (t) => (t.grand ? 'grand' : t.rides ? 'ride' : t.aloft ? 'hex' : t.perched ? 'starer' : t.beast ? 'wolf' : t.warrior ? 'warrior' : 'giant');
const what = (g) => g.what || (g.warrior ? 'warrior' : 'giant'), power = (g) => POWER[what(g)];
const order = (graves) => graves.map((g, i) => ({ g, i })).sort((a, b) => power(b.g) - power(a.g) || b.i - a.i).map((o) => o.g);
// The `n` she wants most of those nobody is raising yet: one big witch at most, and no more than `GRAND.alike` of any other hard kind while there's somebody else to fill up with.
// Not those somebody else (than `who`) is getting up already.
export function wanted(graves, n = GRAND.most, who = null) {
  const all = order(graves.filter((g) => !g.up && (!g.held || g.held === who))), out = [], count = (k) => out.filter((g) => what(g) === k).length;
  for (const g of all) if (out.length < n && (power(g) < 3 || count(what(g)) < (what(g) === 'grand' ? 1 : GRAND.alike))) out.push(g);
  for (const g of all) if (out.length < n && !out.includes(g) && what(g) !== 'grand') out.push(g); return out;
}
const flatGap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Nobody gets up twice, and those who raise the dead aren't raised themselves.
export function bury(game, t) {
  if (t.raised || t.magic?.raises) return; const k = kindOf(t), g = { at: t.pos.clone().setY(0), yaw: t.yaw, what: k, kind: t.kind, warrior: t.warrior, guise: t.guise, left: GRAND.lies, up: false };
  if (k === 'starer') { g.seat = climbs(game.city).reduce((a, s) => (flatGap(s.at, t.pos) < flatGap(a.at, t.pos) ? s : a)); g.at = footOf(g.seat); } // at the foot of his wall
  else if (k !== 'giant' && k !== 'warrior') { const open = game.city.nodes.filter((n) => !game.graves.some((o) => flatGap(o.at, n) < 8)), n = (open.length ? open : game.city.nodes).reduce((a, o) => (flatGap(o, t.pos) < flatGap(a, t.pos) ? o : a)); g.at = V(n.x, 0, n.z); } // what fell from the sky or off a roof lies in the nearest open street
  g.high = k === 'hex' ? room([14, 18, 22, 27, 33, 40], g.at, (q) => Witch.fits(game.world, q)) : k === 'grand' ? room([...GRAND.low, 34, 42], g.at, (q) => t.constructor.fits(game.world, q)) : k === 'ride' ? 9 : 0;
  game.graves.push(g); if (game.graves.length > GRAND.keeps) { const free = order(game.graves).filter((q) => !game.giants.some((w) => w.grave === q || w.group?.includes(q))); game.graves.splice(game.graves.indexOf(free.at(-1)), 1); }
}
const room = (list, at, fits) => list.find((y) => fits(V(at.x, y, at.z))) ?? list.at(-1);

function rise(game, g) {
  const at = V(g.at.x, g.high || 0, g.at.z);
  switch (what(g)) {
    case 'hex': return game.addWitch(at, g.guise || 'star');
    case 'grand': return game.addBigWitch(at, g.guise);
    case 'ride': { const t = game.addValkyrie(at); t.left = GRAND.stirs; return t; } // she looks round before her first charge
    case 'wolf': return game.addWolf(at, g.yaw);
    case 'starer': { const taken = game.giants.filter((t) => kindOf(t) === 'starer' && !t.dead), free = climbs(game.city).filter((s) => !taken.some((t) => flatGap(t.pos, s.at) < STARE.apart)), s = free.reduce((a, q) => (flatGap(q.at, g.seat.at) < flatGap(a.at, g.seat.at) ? q : a), free[0] || g.seat); return game.addStarer(s, true).rise(); }
  }
  const o = new Giant(game.city, g.at, g.yaw, game.rand, g.warrior, g.kind); o.helmet = false; for (const k in o.armor) o.armor[k] = false; game.giants.push(o); game.emit('spawn', { giant: o }); return o;
}
// Where the dead are, every step, and what she does with them. Once her head is off, all she raised fall to bits, the nearest first.
export function wake(game) {
  for (const g of game.graves) g.held = game.giants.find((t) => !t.dead && t.group?.includes(g)) || null;
  for (const t of [...game.giants]) if (t.wakes) { const all = t.wakes; t.wakes = null; all.forEach((g, nth) => { const o = rise(game, g); o.raised = true; o.by = t; o.alert = 100; if (!o.perched) o.lure = game.player.pos; game.graves.splice(game.graves.indexOf(g), 1); game.emit('raised', { giant: o, by: t, nth, what: what(g), at: g.at.clone(), point: g.at.clone().setY(Math.max(6, g.high || 0)) }); }); }
  for (const t of game.giants) if (t.raised && !t.dead && t.by?.dead) { t.crumbles ??= (t.by.grand ? GRAND.crumble[0] : 0) + t.pos.distanceTo(t.by.pos) / (GRAND.crumble[1] * (t.by.grand ? 1 : 2)); /* hers goes at once when a small one dies: one slash does it, and you look straight at him */ if ((t.crumbles -= TICK) <= 0) { const point = t.point('chest'); t.kill(); t.rank = 'crumbled'; game.emit('crumble', { giant: t, point }); } }
  for (const g of game.graves) if (!game.giants.some((t) => t.grave === g || t.group?.includes(g))) g.left -= TICK; if (game.graves.some((g) => g.left <= 0)) game.graves = game.graves.filter((g) => g.left > 0); for (const t of game.giants) if (t.magic?.raises) t.graves = game.graves;
}
