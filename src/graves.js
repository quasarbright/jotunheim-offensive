// The dead, and who the queen of the dead gets up again. Mike: "necromancer should be able to, and generally should prioritize, resurrecting more powerful/difficult enemies like other witches, laser guys, valkyries, etc. and should be able to resurrect up to 3 at once".
import { V } from './math.js';
import { GIANT, GRAND, TETHER, TICK } from './config.js';
import { Giant } from './giant.js';
import { Witch } from './witch.js';
import { able, flatGap } from './tether.js';

// Who she wants: those who fly first, as Mike said ("she should prioritize flyers anyway"), then the hardest, and of the same kind whoever died last.
// Laser giants and wolves aren't hers to raise: he never leaves his wall and the wolf outruns everybody, so neither could stay near her.
const POWER = { grand: 7, ride: 6, hex: 5, warrior: 2, giant: 1.5 };
export const kindOf = (t) => (t.grand ? 'grand' : t.rides ? 'ride' : t.aloft ? 'hex' : t.perched ? 'starer' : t.beast ? 'wolf' : t.king ? 'beli' /* too big for any of them */ : t.stone ? 'stone' /* rock never was alive, so nobody gets him up again */ : t.warrior ? 'warrior' : 'giant');
const what = (g) => g.what || (g.warrior ? 'warrior' : 'giant'), power = (g) => POWER[what(g)];
const order = (graves) => graves.map((g, i) => ({ g, i })).sort((a, b) => power(b.g) - power(a.g) || b.i - a.i).map((o) => o.g);
// The `n` she wants most of those nobody is raising yet, who all lie near each other (and near `at`, if it's given). Mike: "she should only raise enemies that died near each other and her".
// One big witch at most, and no more than `GRAND.alike` of any other hard kind while there's somebody else to fill up with. Not those somebody else (than `who`) is getting up already.
export function wanted(graves, n = GRAND.most, who = null, at = null) {
  const all = order(graves.filter((g) => !g.up && (!g.held || g.held === who) && (!at || flatGap(g.at, at) < TETHER.near) && !(who && !who.grand && what(g) === 'grand'))); let best = [], most = 0;
  for (const seed of all) {
    const out = [seed], count = (k) => out.filter((g) => what(g) === k).length, fits = (g) => out.length < n && !out.includes(g) && out.every((o) => flatGap(o.at, g.at) < TETHER.close);
    for (const g of all) if (fits(g) && (power(g) < 3 || count(what(g)) < (what(g) === 'grand' ? 1 : GRAND.alike))) out.push(g);
    for (const g of all) if (fits(g) && what(g) !== 'grand') out.push(g); const sum = out.reduce((a, g) => a + power(g), 0); if (sum > most) { most = sum; best = out; }
  } return order(best);
}
// Where somebody died. One she raised lies there till it gets up again, as long as she lives.
export function bury(game, t) {
  const k = kindOf(t); if (!POWER[k] || t.magic?.raises || t.raised && !(t.by && able(t.by))) return; const g = { at: t.pos.clone().setY(0), yaw: t.yaw, what: k, kind: t.kind, warrior: t.warrior, guise: t.guise, left: GRAND.lies, up: false, by: null, again: 0, body: t };
  if (t.raised) { g.by = t.by; g.up = true; g.again = TETHER.again; }
  if (k !== 'giant' && k !== 'warrior') { const open = game.city.nodes.filter((n) => !game.graves.some((o) => flatGap(o.at, n) < 8)), n = (open.length ? open : game.city.nodes).reduce((a, o) => (flatGap(o, t.pos) < flatGap(a, t.pos) ? o : a)); g.at = V(n.x, 0, n.z); } // what fell from the sky lies in the nearest open street
  g.high = k === 'hex' ? room([14, 18, 22, 27, 33, 40], g.at, (q) => Witch.fits(game.world, q)) : k === 'grand' ? room([...GRAND.low, 34, 42], g.at, (q) => t.constructor.fits(game.world, q)) : k === 'ride' ? 9 : 0;
  game.graves.push(g); if (game.graves.length > GRAND.keeps) { const free = order(game.graves).filter((q) => !q.by && !game.giants.some((w) => w.grave === q || w.group?.includes(q))); if (free.length) game.graves.splice(game.graves.indexOf(free.at(-1)), 1); }
}
const room = (list, at, fits) => list.find((y) => fits(V(at.x, y, at.z))) ?? list.at(-1);

function rise(game, g) {
  const at = V(g.at.x, g.high || 0, g.at.z);
  switch (what(g)) {
    case 'hex': return game.addWitch(at, g.guise || 'star');
    case 'grand': return game.addBigWitch(at, g.guise);
    case 'ride': { const t = game.addValkyrie(at); t.left = GRAND.stirs; return t; } // she looks round before her first charge
  }
  const o = new Giant(game.city, g.at, g.yaw, game.rand, g.warrior, g.kind); o.helmet = false; for (const k in o.armor) o.armor[k] = false; /* he finds his feet first, so nobody who stands in the heap is grabbed as he gets up */ o.clock.attack = TETHER.dizzy * (o.warrior ? GIANT.eager : 1); o.clock.bite = TETHER.dizzy; game.giants.push(o); game.emit('spawn', { giant: o }); return o;
}
function stand(game, g, by, nth) {
  const o = rise(game, g); o.raised = true; o.by = by; o.alert = 100; o.lure = game.player.pos; if (g.body) g.body.gone = true; /* he gets up out of what was lying there */ game.graves.splice(game.graves.indexOf(g), 1);
  game.emit('raised', { giant: o, by, nth, what: what(g), again: !!g.by, at: g.at.clone(), point: g.at.clone().setY(Math.max(6, g.high || 0)) });
}
// Where the dead are, every step, and what she does with them. Once she's dead, all of hers fall to bits with her, in the same moment.
export function wake(game) {
  for (const g of game.graves) g.held = game.giants.find((t) => !t.dead && t.group?.includes(g)) || null;
  for (const t of [...game.giants]) if (t.wakes) { const all = t.wakes; t.wakes = null; all.forEach((g, nth) => stand(game, g, t, nth)); }
  for (const g of [...game.graves]) if (g.by) { if (!able(g.by)) { g.by = null; g.left = Math.min(g.left, 1); } else if ((g.again -= TICK) <= 0) stand(game, g, g.by, 0); else if (g.again <= TETHER.stirs && g.again + TICK > TETHER.stirs) game.emit('stirs', { point: g.at.clone(), what: what(g) }); } // the last second is a warning: get off the heap
  let nth = 0; for (const t of game.giants) if (t.raised && !t.dead && t.by?.dead) { const point = t.point('chest'); t.kill(); t.rank = 'crumbled'; game.emit('crumble', { giant: t, point, nth: nth++ }); }
  for (const g of game.graves) if (!g.by && !game.giants.some((t) => t.grave === g || t.group?.includes(g))) g.left -= TICK; if (game.graves.some((g) => g.left <= 0)) game.graves = game.graves.filter((g) => g.left > 0); for (const t of game.giants) if (t.magic?.raises) t.graves = game.graves;
}
