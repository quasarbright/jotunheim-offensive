// The ice ball. Now and then a warrior who can't reach her bends down, scoops a lump of ice out of the street and throws it at her. Mike, 2027-01-01: "Maybe warriors can just pick up off the ground and throw an ice ball at you, but it should be kind of rare."
// One at a time in the whole game. It goes for where she'll be and never turns after that. A slash sends it back where she aims, straight on through everybody and every pine in its way, till a wall stops it.
// He needs a hand for it: the hand off, and the ball drops and breaks.
import { V, clamp01, dir, flat } from './math.js';
import { PARRY, TICK } from './config.js';
import { closestOnSegment } from './world.js';
import { BALL, holding, inHand, throwing } from './throw.js';
import { answers, beamed, byFriend, due, isBehind, paid, parries, struck } from './parry.js';

const PINE = (c) => c.kind === 'pine', STEP = 0.01;

// Who's at it.
export const thrower = (game) => game.giants.find((t) => throwing(t)) || null;

// --- who begins ----------------------------------------------------------------------------------
const able = (game, t) => {
  const p = game.player; if (!t.warrior || t.dead || t.busy || t.down || t.downAs || t.buried || t.holding || !t.aggro || t.calling > 0 || t.hiddenFor > 0 || t.clock.attack > 0 || !['idle', 'turn'].includes(t.state) || !t.freeHand('L')) return false;
  const far = t.point('chest').distanceTo(p.pos); if (far < BALL.near || far > BALL.far || Math.abs(t.facing(p.pos)) > 0.9) return false; const soon = p.grounded ? null : t.arrives(p); if (soon !== null && soon < BALL.throws + 0.4) return false; // she'd be on him first
  return !game.world.blocked(t.point('headTop'), p.pos);
};
// Every step, after the turns are dealt out. It stays out of the tokens, and nobody begins while she can't do a thing (`game.ease`) or has something else to send back right now.
export function dealBall(game) {
  const meet = game.meets === 'iceball', p = game.player; if (!BALL.on && !meet || game.over || !meet && game.kills < BALL.from) return; const [a, b] = meet ? BALL.meet : BALL.every;
  game.ballIn = (game.ballIn ?? (meet ? a : BALL.first)) - TICK; if (game.ballIn > 0) return; game.ballIn = 0.2; /* not every step: it looks along a line for each of them */
  if (game.ball || thrower(game) || game.ease > 0 || p.dead || p.grabbed || due(game) < Infinity) return; const look = p.input?.look || p.forward, list = game.giants.filter((t) => able(game, t)); if (!list.length) return;
  const seen = (t) => dir(t.pos.clone().sub(p.pos)).dot(look) - t.pos.distanceTo(p.pos) / 200; list.reduce((x, t) => (seen(t) > seen(x) ? t : x)).throwBall(p); game.balls = (game.balls || 0) + 1; game.ballIn = a + (b - a) * (game.balls * 0.618 % 1); // the gap never touches the game's own dice
}
// --- the ball ------------------------------------------------------------------------------------
// Where he throws it so that it meets her if she goes on as she is, curve and all. `wait`: if he lets go this much later.
function aimed(t, from, p, wait = 0) {
  let at = p.pos.clone(), time = 0; for (let i = 0; i < 4; i++) { time = Math.max(0.05, from.distanceTo(at) / BALL.speed); const all = time + wait; at = p.pos.clone().addScaledVector(p.vel, all); if (!p.grounded && t.bend) at.add(t.bend.clone().multiplyScalar(all * all / 2).clampLength(0, BALL.bends)); at.y = Math.max(at.y, 1.2); }
  return at.sub(from).divideScalar(time).add(V(0, BALL.drop * time / 2, 0));
}
// Whether it runs into a wall within `time`, along its arc, by the same rays as in flight.
function walled(game, pos, vel, time) { const at = (s) => { const q = pos.clone().addScaledVector(vel, s); q.y -= BALL.drop * s * s / 2; return q; }; for (let i = 0; i < 3; i++) { const a = at(time * i / 3), b = at(time * (i + 1) / 3).sub(a), far = b.length(); if (far > 0.01 && game.world.raycast(a, b.divideScalar(far), far)) return true; } return false; }
// When a slash sends it back (`due`, s, below 0 while it does) and for how long (`lasts`), if both go on as they are, she along the curve she's on. `wait`: it only leaves his hand after this long.
// It's the last moment before it's on her, or as long as it's close behind her, by the same rule as a spell (`spellOpen`).
const NEVER = { due: Infinity, lasts: 0 };
function touches(game, p, t, pos, vel, wait = 0) {
  const r = V(), b = !p.grounded && t.bend || V(), B = PARRY.behind * (p.attacking ? 1.4 : 1); let near = Infinity;
  for (let s = 0; s < 1.6; s += STEP) {
    const all = s + wait, at = pos.clone().addScaledVector(vel, s); at.y -= BALL.drop * s * s / 2; const her = p.pos.clone().addScaledVector(p.vel, all).addScaledVector(b, all * all / 2); her.y = Math.max(her.y, 1); /* she lands */ const d = r.copy(her).sub(at).length(); if (d < B && near === Infinity && isBehind(p, at, her)) near = all; if (d > BALL.hit) continue;
    if (walled(game, pos, vel, s - STEP)) return NEVER; /* a wall stops it first: no star, since there'd be nothing to send back */ const from = Math.max(Math.min(all - BALL.window, near), wait > 0 ? wait + 0.02 : -9); /* never while it's still in his hand */ return { due: from, lasts: all - from };
  } return NEVER;
}
// It counts from the swing of his arm already, since from nearby it's on her before a slash from scratch is ready.
export function ballOpen(game) {
  const b = game.ball, p = game.player; if (b) return b.back ? NEVER : touches(game, p, b.by, b.pos, b.vel); const t = thrower(game); if (!t || !t.attack.has || t.t < BALL.up) return NEVER; const wait = BALL.throws - t.t, from = t.out(V(0, 14.6, -8)); // about where it will leave his hand
  return touches(game, p, t, from, aimed(t, from, p, wait), wait);
}
export const ballDue = (game) => ballOpen(game).due;
// Where it is while it's a danger to her, for the mark at the edge of the picture: from when he has it in his hand.
export const ballAt = (game) => { const b = game.ball; if (b) return b.back || b.missed ? null : b.pos; const t = thrower(game); return t && t.attack.has ? inHand(t) : null; };
// The star on it: a slash right now sends it back.
export const ballStar = (game) => !!game.ballReady;

// Her axes are on their way to it: it's pulled in to them, so that's where it turns round.
function drawn(b, p) { const to = b.pos.clone().sub(p.pos), d = to.length(), A = BALL.meets; b.was.copy(b.pos); if (d > A) b.pos.copy(p.pos).addScaledVector(to, A / d + (1 - A / d) * clamp01(1 - TICK / (PARRY.strike - p.slash + TICK))); }
export function sendBall(game, b, more) {
  const p = game.player, point = b.pos.clone(), { to } = beamed(game), way = dir(to.clone().sub(p.pos)); game.ballReady = false;
  Object.assign(b, { back: true, age: 0, left: BALL.range, toll: 0, met: [], way, vel: way.clone().multiplyScalar(BALL.back), pos: p.pos.clone().addScaledVector(way, BALL.meets) }); b.was = b.pos.clone(); paid(game, b.by, point, way, more);
}
const broken = (game, b, more = {}) => { game.ball = null; game.ballReady = false; game.emit('ballbreak', { giant: b.by, point: b.pos.clone(), way: dir(b.vel), ...more }); };
// Every step: what's in his hand, and what's in the air.
export function flyBall(game, dt = TICK) {
  const p = game.player, h = game.scooped; // the ball falls with whatever stops him
  if (h && !holding(h.t)) { game.scooped = null; game.ballReady = false; if (!h.out) game.emit('ballbreak', { giant: h.t, point: h.at, way: V(0, -1, 0), dropped: true }); }
  const t = thrower(game); if (t && t.attack.has) { game.scooped = { t, at: inHand(t), out: false }; if (t.t >= BALL.throws) { const from = inHand(t); t.attack.has = false; t.attack.hit = true; game.scooped.out = true; game.ball = { by: t, pos: from, was: from.clone(), vel: aimed(t, from, p), age: 0, told: !!t.attack.told, back: false }; game.ballReady = false; } }
  const b = game.ball, { due: left, lasts } = ballOpen(game), can = left < Infinity && !p.grabbed && !p.dead; if (b && !b.back && !p.grabbed && !p.dead && parries(p) && (b.caught || can && left <= 0)) { b.caught = true; /* she flies on while her blades come round, so from here on it can't miss them */ if (p.slash >= PARRY.strike - 1e-6) sendBall(game, b); else drawn(b, p); return; } // it waits for her blades
  game.ballReady = can && answers(p, left, lasts); if (game.ballReady) { const told = b || t.attack; if (!told.told) { told.told = true; game.emit('parryready', { giant: b ? b.by : t, point: (b ? b.pos : inHand(t)).clone() }); } }
  if (b) b.back ? plows(game, b, dt) : comes(game, b, dt);
}
function comes(game, b, dt) {
  const p = game.player; b.was.copy(b.pos); b.age += dt; b.vel.y -= BALL.drop * dt; b.pos.addScaledVector(b.vel, dt); const way = dir(b.vel), wall = game.world.raycast(b.was, way, b.was.distanceTo(b.pos) + BALL.size * 0.6), pass = b.pos.clone().sub(p.pos); b.missed = pass.dot(b.vel.clone().sub(p.vel)) > 0 && pass.length() > BALL.hit;
  for (const o of game.giants) { if (o === b.by || o.pos.distanceTo(b.pos) > 34) continue; const hit = struck(o, b.was, b.pos, p.pos, BALL.size * 0.5); if (hit) { broken(game, b); byFriend(game, o, hit, way); return; } } // one of his own in the way takes it
  const end = wall && wall.dist < b.was.distanceTo(b.pos) ? wall.point.clone() : b.pos.clone(), near = closestOnSegment(V(), b.was.clone().sub(p.prevPos), end.sub(p.pos)).length(); /* never through a corner */ if (near < BALL.hit && !p.dead && !p.grabbed) { if (p.iced || p.shaken || p.stun) return broken(game, b); /* it goes to pieces on her and takes nothing */ if (!p.safe && p.canStun) { b.pos.copy(p.pos); broken(game, b, { hit: true }); game.knock('swat', b.by, flat(way)); return; } }
  if (wall) { b.pos.copy(wall.point); broken(game, b, { snow: wall.normal?.y > 0.7 }); } else if (b.pos.y < 0 || b.age > 4) broken(game, b);
}
// Sent back it's a cannonball: everybody it touches dies, wherever it touches them, and it goes on.
function plows(game, b, dt) {
  b.was.copy(b.pos); b.age += dt; const step = BALL.back * dt, wall = game.world.raycast(b.was, b.way, step + BALL.size, undefined, PINE), go = wall ? Math.max(0, wall.dist) : step; b.pos.addScaledVector(b.way, go); b.left -= go; game.trees.through(game, b.was, b.pos, BALL.size, { by: b.by });
  for (const o of game.giants) { if (b.met.includes(o) || o.pos.distanceTo(b.pos) > 40 || !struck(o, b.was, b.pos, game.player.pos, BALL.wide1 + BALL.size * 0.5)) continue; b.met.push(o); if (!o.warded) b.toll++; game.emit('plowed', { giant: o, point: closestOnSegment(o.point('chest'), b.was, b.pos).clone(), way: b.way.clone() }); game.sentCut(o, 'neckSpot', b.way.clone(), b.by, Math.max(1, b.toll)); }
  // Sent down into the street it goes on along it, unless it came down steeply: she's nearly always above them.
  if (wall && wall.normal.y > 0.9 && b.way.y > -BALL.skids && !b.low) { b.low = true; b.pos.copy(wall.point).y += BALL.size; b.way = dir(flat(b.way)); b.vel = b.way.clone().multiplyScalar(BALL.back); game.emit('skid', { giant: b.by, point: wall.point.clone(), way: b.way.clone() }); return; }
  if (wall) { b.pos.copy(wall.point); broken(game, b, { back: true }); } else if (b.left <= 0) { game.ball = null; }
}
