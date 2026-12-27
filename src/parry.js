// Sending things back: any slash meets the laser giant's beam or the witch's spell, and it goes where she aims.
// The beam goes there in a straight line and hits like a Supercharged slash. The spell locks onto whoever is nearest to her aim and chases them. Mike: "the beam should go wherever you're aiming when you parry it", "it should auto track to the nearest thing that you hit it at".
import { V, dir } from './math.js';
import { TICK, PARRY, HEX, FOCUS, SLASH } from './config.js';
import { closestOnSegment, OBSTACLE } from './world.js';
import { Witch } from './witch.js';

const RAD = Math.PI / 180, SIDES = ['L', 'R'];
// Whether the slash she's making sends things back. Mike: "Let's just make it so every attack parries."
export const parries = (p) => p.attacking;
// Whether a slash let go now, or tapped now, is going when something `due` seconds away gets here.
export const inTime = (p, due) => { const wind = p.primed ? Math.max(0, SLASH.windup - p.wound) : SLASH.windup; return due >= wind * 0.9 && due < wind + SLASH.releaseTime * 0.85; };
// What can be cut off him from afar. His head goes for his neck.
const partsOf = (t) => (t.dead || t.buried ? [] : t.aloft ? ['neckSpot'] : ['neckSpot', ...(t.perched && t.eyeOpen ? ['eyes'] : []), ...SIDES.filter((s) => !(t.injured[s] > 0)).map((s) => 'wrist' + s), ...(t.perched ? [] : SIDES.filter((s) => !t.footless[s] && !t.cutLegs[s]).map((s) => 'calf' + s))]);
const eyeOf = (p) => ({ eye: p.input?.eye || p.pos, look: p.input?.look || p.forward });
// Every part of every giant, by how far off her aim it is. The neck counts for the whole head, and as a little nearer than it is.
function spots(game, far) {
  const p = game.player, { eye, look } = eyeOf(p), out = []; for (const t of game.giants) for (const part of partsOf(t)) {
    const point = t.point(part, p.pos), head = part === 'neckSpot' && !t.aloft ? [point, t.point('mouth'), t.point('eyes')] : [point]; if (point.distanceTo(p.pos) > far) continue;
    const by = head.map((at) => { const to = at.clone().sub(eye), along = to.dot(look); return { angle: to.angleTo(look) / RAD, off: along > 0 ? to.addScaledVector(look, -along).length() : Infinity }; }).reduce((a, b) => (b.angle < a.angle ? b : a)); out.push({ giant: t, part, point, ...by, angle: by.angle * (part === 'neckSpot' ? PARRY.neck : 1) });
  } return out.sort((a, b) => a.angle - b.angle);
}
// Who the spell goes after: whoever is nearest to her aim, one in plain sight first.
export function chased(game) { const p = game.player, near = spots(game, PARRY.spell.far).filter((s) => s.angle < PARRY.spell.off); return near.find((s) => !game.world.blocked(p.pos, s.point)) || near[0] || null; }
// The beam goes through pines, and takes them down (trees.js).
const pine = (c) => c.kind === 'pine', inTheWay = (game, a, b) => { const to = b.clone().sub(a), d = to.length(); return d > 1e-6 && !!game.world.raycast(a, to.divideScalar(d), d, OBSTACLE, pine); };
// Where the beam goes, and whose part it meets there, with a little help for her aim.
export function beamed(game) {
  const p = game.player, { eye, look } = eyeOf(p), hit = spots(game, PARRY.beam.far).find((s) => (s.off < PARRY.beam.near || s.angle < PARRY.beam.off) && !inTheWay(game, p.pos, s.point)); if (hit) return { to: hit.point, hit };
  const wall = game.world.raycast(eye, look, PARRY.beam.far, undefined, pine), at = wall ? wall.point : eye.clone().addScaledVector(look, PARRY.beam.far), way = dir(at.clone().sub(p.pos)), stop = game.world.raycast(p.pos, way, PARRY.beam.far, undefined, pine); return { to: stop ? stop.point : at, hit: null };
}

// Whether his beam is on her blades. Going fast it burns just behind her, and that's near enough to reach.
const meets = (t, p) => t.stage === 'fire' && !t.burned && !!t.end && closestOnSegment(p.pos, t.source, t.end).distanceTo(p.pos) < PARRY.reach && t.clear(p.pos, true);
// How long (s) till something can be sent back, or Infinity.
export const beamDue = (t) => (t.dead || t.back || t.burned ? Infinity : t.stage === 'fire' ? 0 : t.stage === 'hold' ? Math.max(0, t.left) : Infinity);
export function due(game) { const p = game.player; let soon = Infinity; for (const t of game.giants) if (t.aloft ? t.coming : t.perched && t.clear(p.pos, true)) soon = Math.min(soon, t.aloft ? (t.spell.far < HEX.parry ? 0 : Witch.due(t.spell, p)) : beamDue(t)); return soon < SLASH.releaseTime * 0.85 ? soon : Infinity; }

function paid(game, t, point, way, more) { const p = game.player; if (game.swing) game.swing.hit = true; p.aimSlice(point); p.earnRunes(); game.emit('parry', { giant: t, point, way, ...more }); p.startFocus('followup', Math.max(p.speed, FOCUS.to)); }
// The beams, every step: one she meets goes on from her blades for as long as he keeps burning.
export function checkBeams(game) {
  const p = game.player; if (parries(p)) game.parriedAt = game.time;
  for (const t of game.giants) {
    if (t.perched && !t.aloft && !t.dead) burnsOthers(game, t); if (t.back) { t.back.from = p.pos.clone(); if ((t.back.left -= TICK) <= 0) t.back = null; }
    if (!t.perched || t.aloft || t.dead || t.back || p.grabbed || p.frozen || !(game.time - (game.parriedAt ?? -9) < PARRY.late) || !meets(t, p)) continue;
    const { to, hit } = beamed(game), from = p.pos.clone(), way = dir(to.clone().sub(from)); t.burned = true; t.left = Math.max(t.left, PARRY.lasts); t.back = { from, to, left: t.left };
    paid(game, t, from.clone().addScaledVector(dir(t.source.sub(from)), 1), way, { beam: true }); game.emit('beamback', { giant: t, from, to: to.clone(), hit: hit && hit.giant }); if (hit) game.sentCut(hit.giant, hit.part, way);
  }
}
// His beam burns whoever else stands in it too, each of them once a beam: the neck if it goes over that or his head, else the nearest limb. Mike: "his laser actually hurts other enemies".
function burnsOthers(game, t) {
  if (t.stage !== 'fire' || t.fire < 1 || !t.end) { if (t.stage !== 'fire') t.scorched = null; return; } const seen = t.scorched ||= new Set(), a = t.source, b = t.end, way = dir(b.clone().sub(a)), off = (at) => closestOnSegment(at, a, b).distanceTo(at);
  for (const o of game.giants) { if (o === t || seen.has(o)) continue; let best = null;
    for (const part of partsOf(o)) { const neck = part === 'neckSpot', by = Math.min(...(neck && !o.aloft ? [o.point(part, game.player.pos), o.point('mouth'), o.point('eyes')] : [o.point(part, game.player.pos)]).map(off)); if (part !== 'eyes' && by < (neck ? PARRY.others.neck : PARRY.others.limb) && (!best || neck || best.part !== 'neckSpot' && by < best.by)) best = { part, by }; }
    if (best) { seen.add(o); game.emit('scorched', { giant: o, by: t, point: o.point(best.part, game.player.pos).clone() }); game.laserCut(o, best.part, way); } }
}
// Her spell, met at any moment of the slash.
export function sendSpell(game, t) { const p = game.player, point = t.spell.pos.clone(), to = chased(game), way = to ? dir(to.point.clone().sub(point)) : eyeOf(p).look.clone(); t.parry(way, to && { giant: to.giant, part: to.part }); paid(game, t, point, way); }
// On its way out: it lands on who it's after, or on anybody it passes through. With nobody left to chase it flies straight on.
export function flySpell(game, t) {
  const s = t.spell, g = s.goal; if (g && g.giant.dead) s.goal = null; const near = (o, part) => { const at = o.point(part, s.pos); return closestOnSegment(at, s.was, s.pos).distanceTo(at); };
  const land = (o, part) => { const way = dir(s.vel); t.spell = null; if (o !== t) game.emit('spellbreak', { giant: t, point: s.pos.clone(), sent: true }); game.sentCut(o, part, way); };
  if (s.goal) { if (near(g.giant, g.part) < PARRY.hits) land(g.giant, g.part); return; }
  let best = null; for (const o of game.giants) for (const part of partsOf(o)) { const d = near(o, part); if (d < PARRY.hits && (!best || d < best.d)) best = { o, part, d }; } if (best) land(best.o, best.part);
}
