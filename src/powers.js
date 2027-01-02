// Two things she can spend runes on: a spear she throws, and one slash with a burning sword. So far only with `?try=powers`, never in an ordinary run.
// Mike, 2027-01-02: "the spear just damages or kills. And the sword is just a single two handed fire slash or something", "Maybe it should be 3 and 4" (runes), "The fire sword can just kill whatever it touches honestly. Big slash. Except for beli ig".
// They keep what they know in plain objects on her (`fire`, `cast`) and on the game (`spear`, `stuck`), so replays have them too.
import { V, dir } from './math.js';
import { BELI, BURST, SLASH, TICK } from './config.js';
import { HOOKABLE, closestOnSegment } from './world.js';
import { cutBeli, hitPlate } from './beli.js';
import { eyeOf, spots, struck } from './parry.js';

// `early`: pressed this long (s) before she can, it still counts.
// fire: `long`: how far from her it reaches (m), `thick`: how far off the plane of the swing, `burns`: for how much of the slash (s).
// spear: `winds`: how long a tap takes from the key to the spear leaving her hand (s): she draws it back, and then she holds it till the key is let go, `swings`: how long her arm takes to throw it, with the spear still in her hand (s), `speed` (m/s), which it reaches `gains` s after it leaves her hand at `leaves`, `far` (m), `off`: how far from the crosshair (degrees) it still finds somebody, `stays`: how long it stands in a wall (s).
export const POWERS = { early: 0.35, fire: { cost: 3, long: 9, thick: 3.5, burns: 0.2 }, spear: { cost: 4, winds: 0.3, swings: 0.06, leaves: 42, gains: 0.1, speed: 190, far: 260, off: 4, stays: 3 } };
const costOf = (kind) => POWERS[kind].cost * BURST.cost;
const held = (p) => p.dead || p.grabbed || p.stun || p.frozen || p.evade || p.chop; // she can't do a thing right now

// Before she moves: what she asked for. Returns the keys as the rest of her should see them.
export function askPowers(game, input) {
  const p = game.player; if (!game.powers) return input;
  if (p.cast && p.cast.let === undefined && input.spearHeld && (input.fire || (input.slash || input.slashTap) && !p.waitSlash)) callOff(game); // something else while she holds it: she puts it away and has her runes back
  for (const kind of ['fire', 'spear']) if (input[kind]) { if (p.tank < costOf(kind) - 0.01) game.emit('noburst', { need: POWERS[kind].cost }); else p.asked = { kind, at: game.time }; }
  if (p.asked && (p.fire || p.cast)) p.asked.at = game.time; // one she asks for during another comes right after it
  if (held(p)) { callOff(game); p.asked = null; return input; }
  const a = p.asked; if (a && game.time - a.at > POWERS.early) p.asked = null; else if (a && !p.fire && !p.cast && !p.attacking && (a.kind === 'spear' || p.canSlash)) { p.asked = null; if (p.tank >= costOf(a.kind) - 0.01) { p.tank -= costOf(a.kind); if (a.kind === 'fire') draw(game); else { p.cast = { t: 0 }; p.primed = false; p.waitSlash = !!input.slash; game.emit('spearup'); } } else game.emit('noburst', { need: POWERS[a.kind].cost }); }
  // The sword goes through the same wind-up and swing as her axes, so everything that looks at a slash sees one: what it sends back, how she stands, where it's aimed. It never waits for a key.
  if (p.cast) p.cast.held = !!input.spearHeld; // once her arm is swinging (`let`) it goes
  return p.fire && !p.attacking ? { ...input, slash: false, slashTap: true } : input;
}
function draw(game) { const p = game.player; p.fire = { on: new Set(), done: new Set() }; p.primed = false; p.waitSlash = false; game.emit('firedraw'); }
// Knocked out of it before it came to anything, she gets her runes back.
export function callOff(game) { const p = game.player; if (p.fire) { if (!p.fire.lit) p.tank = Math.min(BURST.tank, p.tank + costOf('fire')); p.fire = null; } if (p.cast) { p.cast = null; p.tank = Math.min(BURST.tank, p.tank + costOf('spear')); } }

// The run is over: nothing of them stays behind in the air.
export function endPowers(game) { const p = game.player; p.fire = p.cast = p.asked = null; game.spear = null; }

// Right after she moved.
export function tickPowers(game) {
  const p = game.player; if (!game.powers) return; if (held(p)) callOff(game);
  if (p.fire) { if (p.attacking && !p.fire.lit) { p.fire.lit = true; p.cutHands = [true, true]; game.emit('fireslash'); } else if (p.fire.lit && !p.attacking) p.fire = null; else if (!p.primed && !p.attacking) callOff(game); }
  // Mike: "spear should have a startup/charge like this", with a picture of a javelin thrower. It goes like her axes: a tap draws it all the way back and throws, and held it waits for as long as she likes.
  // Mike: "the spear moves faster than your hand which looks weird. make the hand move just as fast". So it stays in her hand till her arm is straight, and leaves it at the speed the hand has by then.
  const c = p.cast; if (c) { c.t += TICK; if (c.let !== undefined) { c.let += TICK; if (c.let > POWERS.spear.swings + 1e-6) { p.cast = null; cast(game); } } else if (c.t >= POWERS.spear.winds - POWERS.spear.swings - 1e-6 && !c.held) c.let = TICK; }
  flySpear(game);
}

// --- the burning sword -------------------------------------------------------------------------------
// Where on him the fire gets to, and on what, or null: within its length of the way she just went, near the plane she swings in, and never through a wall.
function burnt(game, t) {
  const p = game.player, F = POWERS.fire, { tilt, pitch, yaw, side } = p.slice, ahead = V(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)), right = V(Math.cos(yaw), 0, -Math.sin(yaw)), over = right.clone().cross(ahead), flatOf = right.clone().multiplyScalar(-side * Math.cos(tilt)).addScaledVector(over, Math.sin(tilt)).cross(ahead).normalize(), out = [];
  for (const c of t.capsules()) for (let i = 0; i <= 4; i++) { const q = c.a.clone().lerp(c.b, i / 4), from = closestOnSegment(q, p.prevPos, p.pos), to = q.clone().sub(from), d = to.length(); if (d <= F.long + c.r && (d < c.r + 1 || to.dot(ahead) > -0.35 * d) && Math.abs(to.dot(flatOf)) < F.thick + c.r && !game.world.blocked(from, q)) out.push({ bone: c.bone, d: d - c.r, point: q.lerp(from, Math.min(1, c.r / Math.max(c.r, d))) }); }
  return out.length ? out.sort((a, b) => a.d - b.d) : null;
}
// Everybody it touches dies, armor or not, drum or not. It's settled at once and breaks when the blade gets there, like every cut.
export function burn(game, speed) {
  const p = game.player, f = p.fire, s = game.swing; s.hit = true;
  if (p.slash <= POWERS.fire.burns) for (const t of game.giants) if (!t.dead && !t.buried && (t.king || !f.on.has(t)) && Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z) < 45) { const at = burnt(game, t); if (!at) continue; f.on.add(t); t.scorch = at; }
  if (p.slash < SLASH.lands - 1e-6) return;
  for (const t of f.on) { const at = t.scorch; if (!at || t.dead) continue; t.scorch = null; if (t.king) burnKing(game, t, at); else { const more = f.done.size > 0; f.done.add(t); if (!more) p.aimSlice(at[0].point); game.emit('firehit', { giant: t, point: at[0].point.clone() }); t.warded = false; t.returned = null; if (t.beast) t.slain = game.met(t); game.killGiant(t, speed, 0, false, more); } }
}
// Beli is the one it doesn't kill outright: every piece of armor it touches breaks, however whole it was. Under it he's cut like anybody.
const pieceOf = (bone) => (/^(neck|head)/.test(bone) ? 'helmF' : /^(foreArm|upperArm|hand)/.test(bone) ? 'fore' + bone.slice(-1) : /^(thigh|shin|foot)/.test(bone) ? 'calf' + bone.slice(-1) : null);
function burnKing(game, t, at) {
  const f = game.player.fire; for (const { bone, point } of at) { const part = pieceOf(bone); if (!part || t.dead || f.done.has(part)) continue; const more = f.done.size > 0; f.done.add(part); if (!more) { game.player.aimSlice(point); game.emit('firehit', { giant: t, point: point.clone() }); } breakPiece(game, t, part, point, more); }
}
function breakPiece(game, t, part, point, more) {
  const helm = part === 'helmF', s = part.slice(-1), piece = helm ? 'helm' : (/^fore/.test(part) ? 'arm' : 'leg') + s;
  if (helm ? t.helmet : t.armor[piece]) { for (const k of helm ? ['helmF', 'helmB'] : [piece]) t.worn[k] = BELI.hits - 1; hitPlate(game, t, piece, point, more); } else if (helm) { if (game.swing.sent) { t.returned = 'spear'; t.sentWay = game.swing.way; } game.killGiant(t, game.player.speed, 0, false, more); } else cutBeli(game, t, part, true);
}

// --- the spear ---------------------------------------------------------------------------------------
// Whoever the crosshair is on, where it's on him, or else whoever is nearest to it. It follows them from there, so it never misses who it was thrown at.
function marked(game) {
  const p = game.player, { eye, look } = eyeOf(p), on = game.world.raycast(eye, look, POWERS.spear.far, HOOKABLE); if (on?.giant && !on.giant.buried && !game.world.blocked(p.pos, on.point)) return { giant: on.giant, bone: on.bone, local: on.giant.toLocal(on.bone, on.point) };
  const s = spots(game, POWERS.spear.far).find((x) => x.angle < POWERS.spear.off && !game.world.blocked(p.pos, x.point)); return s ? { giant: s.giant, part: s.part } : null;
}
const spotOf = (goal, from) => (goal.part ? goal.giant.point(goal.part, from) : goal.giant.toWorld(goal.bone, goal.local));
function cast(game) {
  const p = game.player, { eye, look } = eyeOf(p), goal = marked(game), hit = goal ? null : game.world.raycast(eye, look, POWERS.spear.far, HOOKABLE), to = goal ? spotOf(goal, p.pos) : hit ? hit.point : eye.clone().addScaledVector(look, POWERS.spear.far), d = to.clone().sub(p.pos), way = d.length() > 3 && dir(d.clone()).dot(look) > 0.5 ? dir(d) : look.clone();
  game.spear = { pos: p.pos.clone().add(V(0, 0.3, 0)).addScaledVector(way, 0.6), was: p.pos.clone(), from: p.pos.clone(), way, goal, left: POWERS.spear.far, age: 0, first: POWERS.spear.leaves + Math.max(0, p.vel.dot(way)) }; game.spear.start = game.spear.pos.clone().sub(p.prevPos); /* from her middle as drawn right then */ game.spear.was.copy(game.spear.pos); if (game.stuck) game.stuck.left = Math.min(game.stuck.left, 0.3); game.emit('spearthrow', { point: p.pos.clone(), way: way.clone() });
}
// It kills the first one it meets, wherever it meets them, or stays in the wall.
function flySpear(game) {
  if (game.stuck && (game.stuck.left -= TICK) <= 0) game.stuck = null; const s = game.spear; if (!s) return; s.age += TICK;
  if (s.goal && s.goal.giant.dead) s.goal = null; const S = POWERS.spear, step = Math.max(s.first, s.first + (S.speed - s.first) * Math.min(1, (s.age - TICK) / S.gains) ** 2) * TICK, to = s.goal && spotOf(s.goal, s.pos).sub(s.pos); if (to && to.length() > 0.5 && dir(to.clone()).dot(s.way) > 0) s.way = dir(to);
  s.was.copy(s.pos); const wall = game.world.raycast(s.was, s.way, step), go = wall ? wall.dist : step; s.pos.addScaledVector(s.way, go); s.left -= go; let first = null;
  for (const o of game.giants) { if (o.dead || o.pos.distanceTo(s.pos) > 45) continue; const hit = struck(o, s.was, s.pos, s.was, 0.3); if (!hit) continue; const d = o.point(hit.part, s.was).sub(s.was).dot(s.way); if (!first || d < first.d) first = { o, d, part: hit.part }; }
  if (first) { const o = first.o, near = closestOnSegment(o.point(first.part, s.was), s.was, s.pos), on = game.world.raycast(s.was, s.way, step + 2, HOOKABLE), point = on?.giant === o ? on.point : near; game.spear = null; pierce(game, o, first.part, point, s.way.clone()); } else if (wall) { game.spear = null; game.stuck = { pos: wall.point.clone(), way: wall.normal ? dir(s.way.clone().addScaledVector(wall.normal, -0.7)) : s.way.clone(), /* never lying flat on what it hit */ left: POWERS.spear.stays }; game.emit('spearstick', { point: wall.point.clone(), way: s.way.clone(), snow: wall.normal?.y > 0.7 }); } else if (s.left <= 0) game.spear = null;
}
function pierce(game, t, part, point, way) {
  game.emit('spearhit', { giant: t, point: point.clone(), way }); const { swing } = game; game.swing = { sent: true, from: game.time, way };
  if (t.king) breakPiece(game, t, part === 'neckSpot' ? 'helmF' : /^wrist/.test(part) ? 'fore' + part.slice(-1) : part, point, false); else { t.warded = false; t.returned = 'spear'; t.sentWay = way; if (t.beast) t.slain = game.met(t); game.killGiant(t, 0, 0); }
  game.swing = swing;
}
