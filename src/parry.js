// Sending things back: any slash meets the laser giant's beam or the witch's spell, and it goes where she aims.
// The beam goes there in a straight line, on through everyone and every pine in its way till a wall stops it, and kills whoever it touches, anywhere on the body, armor or not, the same as when he fires it. Mike: "If a laser hits an enemy anywhere, they die. That includes parries too." (not the boss) The spell locks onto whoever is nearest to her aim and chases them. Mike: "the beam should go wherever you're aiming when you parry it", "it should auto track to the nearest thing that you hit it at".
import { V, dir } from './math.js';
import { GIANT, GRAND, TICK, PARRY, SLASH } from './config.js';
import { closestOnSegment, OBSTACLE } from './world.js';
import { Witch } from './witch.js';
import { shardDue } from './icicles.js';
import { ballDue } from './iceball.js';

const RAD = Math.PI / 180, SIDES = ['L', 'R'];
// Whether the slash she's making sends things back. Mike: "Let's just make it so every attack parries." Only while the blades sweep, never in the follow-through. Mike: "you can parry like at the end of the swipe. Like after the swipe is really done".
export const parries = (p) => p.attacking && p.slash <= PARRY.sweep;
// Whether a slash let go now, or tapped now, is going at some moment of a window that opens in `due` seconds (it's open already below 0) and `lasts` so long.
export const inTime = (p, due, lasts = PARRY.window) => { const wind = p.primed ? p.windsUp : SLASH.windup; return due + lasts - 0.06 >= wind && due < wind + PARRY.sweep * 0.85; };
// Whether a slash right now would do it: one let go, one tapped, or the one she's in the middle of. What's dark blue with a star on it goes by this at every moment, so it never promises more than her axes can do as she holds them.
// Mike, 2027-01-01: "I slash at an ice tracker that turned dark blue for parry, and then it didn't actually parry." Her axes were drawn back, so they swung at once, and the blue had counted on a wind-up.
export const answers = (p, due, lasts) => !p.frozen && (p.attacking ? due <= PARRY.sweep * 0.85 - p.slash : p.canSlash !== false && inTime(p, due, lasts));
// The same for a hand, a claw or a fist that gets to her in `due` seconds: whether a slash right now, as she holds her axes, would be there when it is. Mike, 2027-01-01, about the blue that only shows when her next slash would really do it: "We should do the same thing for all the types of twinkles."
// EVERY twinkle goes by one of these two, at every moment, and its ting comes with the first of it.
export const meetsHand = (p, due) => {
  const { chop, meets: T } = GIANT.strike; if (p.frozen || due > T.soonest) return false; if (p.attacking) return due > -p.slash + T.early && due < chop - p.slash - T.late;
  const wind = p.primed ? p.windsUp : SLASH.windup; return p.canSlash !== false && due > wind + T.early && due < wind + chop - T.late;
};
// What can be cut off him from afar. His head goes for his neck.
const partsOf = (t) => (t.dead || t.buried ? [] : t.aloft || t.beast ? ['neckSpot'] : ['neckSpot', ...(t.perched && t.eyeOpen ? ['eyes'] : []), ...SIDES.filter((s) => !(t.injured[s] > 0)).map((s) => 'wrist' + s), ...(t.perched ? [] : SIDES.filter((s) => !t.footless[s] && !t.cutLegs[s]).map((s) => 'calf' + s))]);
export const eyeOf = (p) => ({ eye: p.input?.eye || p.pos, look: p.input?.look || p.forward });
// Every part of every giant, by how far off her aim it is. The neck counts for the whole head, and as a little nearer than it is.
export function spots(game, far) {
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
  const p = game.player, { eye, look } = eyeOf(p), hit = spots(game, PARRY.beam.far).find((s) => (s.off < PARRY.beam.near || s.angle < PARRY.beam.off) && !inTheWay(game, p.pos, s.point)); if (hit) { const way = dir(hit.point.clone().sub(p.pos)), on = game.world.raycast(p.pos, way, PARRY.beam.far, undefined, pine); return { to: on ? on.point : p.pos.clone().addScaledVector(way, PARRY.beam.far), hit }; }
  const wall = game.world.raycast(eye, look, PARRY.beam.far, undefined, pine), at = wall ? wall.point : eye.clone().addScaledVector(look, PARRY.beam.far), way = dir(at.clone().sub(p.pos)), stop = game.world.raycast(p.pos, way, PARRY.beam.far, undefined, pine); return { to: stop ? stop.point : at, hit: null };
}

// Whether his beam is on her blades. Going fast it burns just behind her, and that's near enough to reach.
const meets = (t, p) => t.stage === 'fire' && t.lit < PARRY.window && !t.burned && !!t.end && closestOnSegment(p.pos, t.source, t.end).distanceTo(p.pos) < PARRY.reach && t.clear(p.pos, true);
// How long (s) till something can be sent back, below 0 while it can, or Infinity.
// For the spell: how long till a slash sends it back, and for how long it then does (`lasts`).
// Close behind her a slash sends it back though her axes don't get there, for as long as it's within `PARRY.behind`. In front it's only the last moment before it gets to her, as ever. Running from one, it can hang a few meters behind her and never come to that.
// Mike, 2027-01-01: "if you're running away from an ice tracker, it's like impossible to parry it because your swipes only go in front of you", "just make an exception for when it's behind you, and otherwise we just do the normal thing. Like how it works now".
export function spellOpen(t, p) {
  const s = t.spell, hit = Witch.reaches(s, p), due = hit - PARRY.window; if (s.far > PARRY.behind + 45) return { due, lasts: PARRY.window }; const B = PARRY.behind * (p.attacking ? 1.4 : 1); /* the slash carries her on a little, and that mustn't take her away from it */
  let from = Infinity, till = 0; Witch.ahead(s, p, 0.7, (time, d, pos, at) => { if (time > hit) return true; const in_ = d < B && isBehind(p, pos, at); if (in_) { if (from === Infinity) from = time; till = time; } else if (from < Infinity) return true; return false; });
  return from < due ? { due: from <= TICK * 1.5 ? 0 : from, lasts: Math.max(till, hit < Infinity ? hit : 0) - (from <= TICK * 1.5 ? 0 : from) } : { due, lasts: PARRY.window };
}
export const isBehind = (p, pos, at = p.pos) => { const f = eyeOf(p).look, x = pos.x - at.x, z = pos.z - at.z, n = Math.hypot(f.x, f.z), d = Math.hypot(x, z); return n > 0.05 && d > 0.5 && (x * f.x + z * f.z) / (n * d) < PARRY.back; };
export const spellDue = (t, p) => spellOpen(t, p).due;
export const beamDue = (t) => (t.dead || t.back || t.burned || t.stage === 'fire' && t.lit >= PARRY.window ? Infinity : t.stage === 'fire' ? -t.lit : t.stage === 'hold' ? Math.max(0, t.left) : Infinity);
export function due(game) { const p = game.player; let soon = Math.max(0, ballDue(game)); for (const t of game.giants) if (t.shards?.length || t.tinged) soon = Math.min(soon, Math.max(0, shardDue(t, p))); else if (t.aloft || t.grand ? t.coming : t.perched && t.clear(p.pos, true)) soon = Math.min(soon, Math.max(0, t.aloft || t.grand ? spellDue(t, p) : beamDue(t))); return soon < PARRY.sweep * 0.85 ? soon : Infinity; }

export function paid(game, t, point, way, more) { const p = game.player; if (game.swing) game.swing.hit = true; if (!more) p.aimSlice(point); p.earnRunes(); p.sentFrom = !!p.grounded; game.emit('parry', { giant: t, point, way, ...more }); }
// The beams, every step: one she meets goes on from her blades for as long as he keeps burning.
export function checkBeams(game) {
  const p = game.player;
  for (const t of game.giants) {
    if (t.grand) continue; if (t.perched && !t.aloft && !t.dead) burnsOthers(game, t); if (t.back) burnsOn(game, t); if (t.back && (t.back.left -= TICK) <= 0) t.back = null; // it goes on from where she met it. Mike: "the start should be fixed in space"
    if (!t.perched || t.aloft || t.dead || t.back || p.grabbed || p.frozen) { t.caught = null; continue; }
    // First her axes get to it, and that's when the picture stops. Then it goes back out, and only then does it hit anything. Mike: "the parry freeze frame should be at the moment of contact ... the moment your axe hits the projectile, not the moment that it hits them".
    if (!t.caught) { if (!parries(p) || !meets(t, p)) continue; t.caught = { in: Math.max(0, PARRY.strike - p.slash), met: false }; p.aimSlice(p.pos.clone().addScaledVector(dir(t.source.sub(p.pos)), 1)); }
    const c = t.caught; if (c.in > 1e-6) { c.in -= TICK; continue; }
    if (!c.met) { c.met = true; c.in = PARRY.after; t.burned = true; t.end = p.pos.clone().addScaledVector(dir(t.source.sub(p.pos)), 1.7); t.was = t.end.clone(); /* it stops at her blades at once, so the frozen picture never shows it going through her */ paid(game, t, p.pos.clone().addScaledVector(dir(t.source.sub(p.pos)), 1), dir(t.source.sub(p.pos)), { beam: true }); continue; }
    const { to, hit } = beamed(game), from = p.pos.clone(), way = dir(to.clone().sub(from)); t.caught = null; t.left = Math.max(t.left, PARRY.lasts); t.back = { from, to, left: t.left };
    game.emit('beamback', { giant: t, from, to: to.clone(), at: hit && hit.point.clone(), hit: hit && hit.giant }); if (hit) game.sentCut(hit.giant, 'neckSpot', way, t, toll(t, hit.giant)); burnsOn(game, t);
  }
}
// The beam she sent back, for as long as it's there: whoever is in it dies too.
function burnsOn(game, t) { const { from, to } = t.back; for (const o of game.giants) if (struck(o, from, to, from)) game.sentCut(o, 'neckSpot', dir(to.clone().sub(from)), t, toll(t, o)); }
// How many this beam has killed, counting the next one. Sent back it's still the same beam.
const toll = (t, o) => (o.warded ? t.toll || 0 : (t.toll = (t.toll || 0) + 1)); // whoever the drum protects isn't killed, so he doesn't count
// What of him a line from `a` to `b` cuts, going through any part of his body: the neck if it's over that or his head, else what can be cut nearest to it. `wide`: how thick the line is.
export function struck(o, a, b, from, wide = 0) {
  if (o.dead || o.buried) return null; const off = (at) => closestOnSegment(at, a, b).distanceTo(at), parts = partsOf(o).filter((k) => k !== 'eyes').map((part) => ({ part, by: Math.min(...(part === 'neckSpot' && !o.aloft ? [o.point(part, from), o.point('mouth'), o.point('eyes')] : o.grand ? [o.point(part), o.point(part.replace('wrist', 'fingers'))] : [o.point(part, from)]).map(off)) })).sort((x, y) => x.by - y.by);
  const neck = parts.find((k) => k.part === 'neckSpot'); if (neck && neck.by < (o.grand ? PARRY.others.grand : PARRY.others.neck) + wide) return neck; if (!parts.length) return null; if (parts[0].by < PARRY.others.limb) return parts[0]; if (!o.skirted?.(a, b, wide) && !o.capsules().some((c) => { let near = Infinity; for (let i = 0; i <= 8; i++) near = Math.min(near, off(c.a.clone().lerp(c.b, i / 8))); return near < c.r + PARRY.others.body + wide; })) return null; return { ...parts[0], body: true };
}
// His beam burns whoever else stands in it too, and kills them, wherever it touches them. Mike: "his laser actually hurts other enemies".
function burnsOthers(game, t) {
  if (t.stage !== 'fire' || t.fire < 1 || !t.end) { if (t.stage !== 'fire') { t.scorched = null; if (!t.back) t.toll = 0; } return; } const seen = t.scorched ||= new Set(), a = t.source, b = t.end, way = dir(b.clone().sub(a));
  for (const o of game.giants) { if (o === t || seen.has(o)) continue;
    const best = struck(o, a, b, game.player.pos);
    if (best) { seen.add(o); game.emit('scorched', { giant: o, by: t, point: o.point(best.part, game.player.pos).clone() }); game.laserCut(o, 'neckSpot', way, true, toll(t, o)); } }
}
// Whether her spell is near enough in time to be sent back. A slash then draws it onto the blades, and that's where it turns round.
export const spellMet = (t, p) => spellDue(t, p) <= 0 || t.touches(p);
// On its way in, it hits whoever is standing in it, and breaks. Mike: "you should also be able to make it hit an enemy and it should count like a supercharge attack".
// Her own star counts too, once it has been clear of her and comes back: it used to fly right through the one who threw it.
export function strayed(game, t) {
  const s = t.spell; for (const o of game.giants) {
    if (o.pos.distanceTo(s.pos) > 30) { if (o === t) s.out = true; continue; } if (o === t && !s.out) { s.out = !struck(o, s.was, s.pos, game.player.pos, 2.5); continue; }
    const hit = struck(o, s.was, s.pos, game.player.pos, 0.5); if (!hit) continue; const way = dir(s.vel), point = s.pos.clone(); t.spell = null; game.emit('spellbreak', { giant: t, point }); byFriend(game, o, hit, way); return true;
  } return false;
}
// Somebody else's star or icicle gets to him: the same as a slash there, so on a big witch's neck it kills her and on a hand it takes that off. On the rest of her, where a slash does nothing, it stuns her, and a whole blast stuns her once. Whoever the drum protects rings instead.
// Mike, 2027-01-01: "shotgun blasts and ice trackers weren't properly doing friendly fire. They were just going right through the enemies, particularly big witches."
export function byFriend(game, o, hit, way) { if (!o.grand || !hit.body || o.warded) game.laserCut(o, hit.part, way); else if (!(o.dazed > GRAND.daze - 0.5)) o.daze(way); }
export function sendSpell(game, t, more) { delete t.spell.met; const p = game.player, point = t.spell.pos.clone(), to = chased(game), way = to ? dir(to.point.clone().sub(point)) : eyeOf(p).look.clone(); t.parry(way, to && { giant: to.giant, part: to.part }); paid(game, t, point, way, more); }
// On its way out: it lands on who it's after, or on anybody it passes through. With nobody left to chase it flies straight on.
export function flySpell(game, t) {
  const s = t.spell, g = s.goal; if (g && g.giant.dead) s.goal = null; const near = (o, part) => { const at = o.point(part, s.pos); return closestOnSegment(at, s.was, s.pos).distanceTo(at); };
  const land = (o, part) => { const way = dir(s.vel); t.spell = null; if (o !== t) game.emit('spellbreak', { giant: t, point: s.pos.clone(), sent: true }); if (o.grand) part = 'neckSpot'; /* wherever it lands on her, that's her head. Mike: "the giant witch should die in one hit if you deflect a projectile at her" */ if (o === t && s.close) game.killGiant(t, game.player.speed, 0); else game.sentCut(o, part, way, t); };
  if (s.goal) { if (near(g.giant, g.part) < PARRY.hits) land(g.giant, g.part); return; }
  let best = null; for (const o of game.giants) for (const part of partsOf(o)) { const d = near(o, part); if (d < PARRY.hits && (!best || d < best.d)) best = { o, part, d }; } if (best) land(best.o, best.part);
}
