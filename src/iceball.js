// The ice ball. Now and then a warrior who can't reach her bends down, scoops a lump of ice out of the street and throws it at her. Mike, 2027-01-01: "Maybe warriors can just pick up off the ground and throw an ice ball at you, but it should be kind of rare."
// One at a time in the whole game. It goes for where she'll be and never turns after that. A slash sends it back where she aims, and it goes to pieces on the first thing it hits.
// He needs a hand for it: the hand off, and the ball drops and breaks.
import { V, clamp01, dir, flat } from './math.js';
import { PARRY, TICK } from './config.js';
import { closestOnSegment } from './world.js';
import { BALL, ballOf, holding, inHand, throwing } from './throw.js';
import { answers, beamed, byFriend, due, isBehind, paid, parries, struck } from './parry.js';

const STEP = 0.01;

// Who's at it.
export const thrower = (game) => game.giants.find((t) => throwing(t)) || null;

// --- who begins ----------------------------------------------------------------------------------
const able = (game, t) => {
  const p = game.player, B = ballOf(t); if (!t.warrior && !t.balls || t.dead || t.busy || t.down || t.downAs || t.buried || t.holding || !t.aggro || t.calling > 0 || t.hiddenFor > 0 || t.clock.attack > 0 || !['idle', 'turn'].includes(t.state) || !t.freeHand('L')) return false;
  const far = t.point('chest').distanceTo(p.pos); if (far < B.near || far > B.far || Math.abs(t.facing(p.pos)) > 0.9) return false; const soon = p.grounded ? null : t.arrives(p); if (soon !== null && soon < B.throws + 0.4) return false; // she'd be on him first
  if (t.balls) { const from = t.out(V(0, 14.4, -10.5)), vel = aimed(t, from, p, B.throws); if (walled(game, B, from, vel, from.distanceTo(p.pos) / B.speed * 0.95)) return false; } // one that big needs the way clear, or it would break on the first beam
  return !game.world.blocked(t.point('headTop'), p.pos);
};
// Every step, after the turns are dealt out. It stays out of the tokens, and nobody begins while she can't do a thing (`game.ease`) or has something else to send back right now. Somebody with his own kind of ball (`balls`) has his own clock, so his never use up a warrior's turn.
export function dealBall(game) {
  for (const t of game.giants) if (t.balls) deal(game, t, t.balls, t.balls.every, t.balls.first, [t]);
  const meet = game.meets === 'iceball'; if (!BALL.on && !meet || !meet && game.kills < BALL.from) return; deal(game, game, BALL, meet ? BALL.meet : BALL.every, meet ? BALL.meet[0] : BALL.first, game.giants.filter((t) => !t.balls));
}
function deal(game, clock, B, [a, b], first, from) {
  const p = game.player; if (game.over) return; clock.ballIn = (clock.ballIn ?? first) - TICK; if (clock.ballIn > 0) return; clock.ballIn = 0.2; /* not every step: it looks along a line for each of them */
  if (game.ball || thrower(game) || game.ease > 0 || p.dead || p.grabbed || due(game) < Infinity) return; const look = p.input?.look || p.forward, list = from.filter((t) => able(game, t)); if (!list.length) return;
  const seen = (t) => dir(t.pos.clone().sub(p.pos)).dot(look) - t.pos.distanceTo(p.pos) / 200; list.reduce((x, t) => (seen(t) > seen(x) ? t : x)).throwBall(p); clock.threw = (clock.threw || 0) + 1; clock.ballIn = a + (b - a) * (clock.threw * 0.618 % 1); // the gap never touches the game's own dice
}
// --- the ball ------------------------------------------------------------------------------------
// Where he throws it so that it meets her if she goes on as she is, curve and all. `wait`: if he lets go this much later.
function aimed(t, from, p, wait = 0) {
  let at = p.pos.clone(), time = 0; const B = ballOf(t); for (let i = 0; i < 4; i++) { time = Math.max(0.05, from.distanceTo(at) / B.speed); const all = time + wait; at = p.pos.clone().addScaledVector(p.vel, all); if (!p.grounded && t.bend) at.add(t.bend.clone().multiplyScalar(all * all / 2).clampLength(0, B.bends)); at.y = Math.max(at.y, 1.2); }
  return at.sub(from).divideScalar(time).add(V(0, B.drop * time / 2, 0));
}
// Whether it runs into a wall within `time`, along its arc, by the same rays as in flight.
function walled(game, B, pos, vel, time) { const at = (s) => { const q = pos.clone().addScaledVector(vel, s); q.y -= B.drop * s * s / 2; return q; }; for (let i = 0; i < 3; i++) { const a = at(time * i / 3), b = at(time * (i + 1) / 3).sub(a), far = b.length(); if (far > 0.01 && game.world.raycast(a, b.divideScalar(far), far)) return true; } return false; }
// When a slash sends it back (`due`, s, below 0 while it does) and for how long (`lasts`), if both go on as they are, she along the curve she's on. `wait`: it only leaves his hand after this long.
// It's the last moment before it's on her, or as long as it's close behind her, by the same rule as a spell (`spellOpen`).
const NEVER = { due: Infinity, lasts: 0 };
function touches(game, p, t, pos, vel, wait = 0, more = 0.5) {
  const K = ballOf(t), r = V(), b = !p.grounded && t.bend || V(), B = PARRY.behind * (p.attacking ? 1.4 : 1) + K.size; /* from its edge */ let near = Infinity;
  for (let s = 0; s < 1.6; s += STEP) {
    const all = s + wait, at = pos.clone().addScaledVector(vel, s); at.y -= K.drop * s * s / 2; const her = p.pos.clone().addScaledVector(p.vel, all).addScaledVector(b, all * all / 2); her.y = Math.max(her.y, 1); /* she lands */ const d = r.copy(her).sub(at).length(); if (d < B && near === Infinity && isBehind(p, at, her)) near = all; if (d > K.hit + more) continue; /* one that would just miss her can be sent back too, and once it has had its star it keeps it */
    if (walled(game, K, pos, vel, s - STEP)) return NEVER; /* a wall stops it first: no star, since there'd be nothing to send back */ const from = Math.max(Math.min(all - K.window, near), wait > 0 ? wait + 0.02 : -9); /* never while it's still in his hand */ return { due: from, lasts: all - from };
  } return NEVER;
}
// It counts from the swing of his arm already, since from nearby it's on her before a slash from scratch is ready.
export function ballOpen(game) {
  const b = game.ball, p = game.player; if (b) return b.back ? NEVER : touches(game, p, b.by, b.pos, b.vel, 0, b.told ? 1.8 : 0.5); const t = thrower(game); if (!t || !t.attack.has || t.t < ballOf(t).up) return NEVER; const wait = ballOf(t).throws - t.t, from = t.out(V(0, 16.3, -10)); // about where it will leave his hand
  return touches(game, p, t, from, aimed(t, from, p, wait), wait, t.attack.told ? 1.8 : 0.5);
}
export const ballDue = (game) => ballOpen(game).due;
// Where it is while it's a danger to her, for the mark at the edge of the picture: from when he has it in his hand.
export const ballAt = (game) => { const b = game.ball; if (b) return b.back || b.missed ? null : b.pos; const t = thrower(game); return t && t.attack.has ? inHand(t) : null; };
// The star on it: a slash right now sends it back.
export const ballStar = (game) => !!game.ballReady;

// Her axes are on their way to it: it's pulled in to them, so that's where it turns round.
function drawn(b, p) { const to = b.pos.clone().sub(p.pos), d = to.length(), A = ballOf(b.by).meets; b.pull ??= Math.max(2.6, (d - A) / 8); /* m a step: quick, but you still see it come */ b.was.copy(b.pos); const left = Math.max(Math.min(A, d), d - b.pull); b.pos.copy(p.pos).addScaledVector(to, left / d); if (p.grounded) b.pos.y = Math.max(b.pos.y, p.pos.y - 1 + 0.6 * ballOf(b.by).size); /* not sunk into what she stands on */ return left <= A; }
export function sendBall(game, b, more) {
  const p = game.player, B = ballOf(b.by), point = b.pos.clone(), { to } = beamed(game), way = dir(to.clone().sub(p.pos)); game.ballReady = false;
  Object.assign(b, { back: true, age: 0, left: B.range, way, vel: way.clone().multiplyScalar(B.back), pos: p.pos.clone().addScaledVector(way, B.meets) }); b.was = b.pos.clone(); paid(game, b.by, point, way, more);
}
const broken = (game, b, more = {}) => { game.ball = null; game.ballReady = false; game.emit('ballbreak', { giant: b.by, point: b.pos.clone(), way: dir(b.vel), ...more }); };
// Every step: what's in his hand, and what's in the air.
export function flyBall(game, dt = TICK) {
  const p = game.player, h = game.scooped; // the ball falls with whatever stops him
  if (h && !holding(h.t)) { game.scooped = null; game.ballReady = false; if (!h.out) game.emit('ballbreak', { giant: h.t, point: h.at, way: V(0, -1, 0), dropped: true }); }
  const t = thrower(game); if (t && t.attack.has) { game.scooped = { t, at: inHand(t), out: false }; if (t.t >= ballOf(t).throws) { const from = inHand(t); t.attack.has = false; t.attack.hit = true; game.scooped.out = true; game.ball = { by: t, pos: from, was: from.clone(), vel: aimed(t, from, p), age: 0, told: !!t.attack.told, back: false }; game.ballReady = false; } }
  const b = game.ball, { due: left, lasts } = ballOpen(game), can = left < Infinity && !p.grabbed && !p.dead; if (b && !b.back && !p.grabbed && !p.dead && (b.caught || parries(p) && can && left <= 0)) { b.caught = true; /* she flies on while her blades come round, so from here on it can't miss them */ const here = drawn(b, p); if (here && p.slash >= PARRY.strike - 1e-6 || !p.attacking) sendBall(game, b); return; } // it waits for her blades
  game.ballReady = can && answers(p, left, lasts); if (game.ballReady) { const told = b || t.attack; if (!told.told) { told.told = true; game.emit('parryready', { giant: b ? b.by : t, point: (b ? b.pos : inHand(t)).clone() }); } }
  if (b) b.back ? goesBack(game, b, dt) : comes(game, b, dt);
}
function comes(game, b, dt) {
  const p = game.player, B = ballOf(b.by); b.was.copy(b.pos); b.age += dt; b.vel.y -= B.drop * dt; b.pos.addScaledVector(b.vel, dt); const way = dir(b.vel), wall = game.world.raycast(b.was, way, b.was.distanceTo(b.pos) + B.size * 0.6), pass = b.pos.clone().sub(p.pos); b.missed = pass.dot(b.vel.clone().sub(p.vel)) > 0 && pass.length() > B.hit;
  for (const o of game.giants) { if (o === b.by || o.pos.distanceTo(b.pos) > 34) continue; const hit = struck(o, b.was, b.pos, p.pos, B.size * 0.8); if (hit) { broken(game, b); byFriend(game, o, hit, way); return; } } // one of his own in the way takes it
  const end = wall && wall.dist < b.was.distanceTo(b.pos) ? wall.point.clone() : b.pos.clone(), near = closestOnSegment(V(), b.was.clone().sub(p.prevPos), end.sub(p.pos)).length(); /* never through a corner */ if (near < B.hit && !p.dead && !p.grabbed) { if (p.iced || p.shaken || p.stun) return broken(game, b); /* it goes to pieces on her and takes nothing */ if (!p.safe && p.canStun) { b.pos.copy(p.pos); broken(game, b, { hit: true }); game.knock('swat', b.by, flat(way)); return; } }
  if (wall) { b.pos.copy(wall.point); broken(game, b, { snow: wall.normal?.y > 0.7 }); } else if (b.pos.y < 0 || b.age > 4) broken(game, b);
}
// Sent back it kills the first one it touches, wherever it touches them, and goes to pieces there, as it does on a wall or a tree. Mike, 2027-01-02: "ice ball should shatter on first impact, not collat".
function goesBack(game, b, dt) {
  const B = ballOf(b.by); b.was.copy(b.pos); b.age += dt; const step = B.back * dt, wall = game.world.raycast(b.was, b.way, step + B.size * 0.5), go = wall ? Math.max(0, wall.dist - B.size * 0.5) : step; b.pos.addScaledVector(b.way, go); b.left -= go;
  let first = null, near = Infinity; for (const o of game.giants) { if (o.pos.distanceTo(b.pos) > 40 || !struck(o, b.was, b.pos, game.player.pos, B.wide1 + B.size * 0.8)) continue; const far = o.point('chest').sub(b.was).dot(b.way); if (far < near) { near = far; first = o; } }
  if (first) { b.pos.copy(closestOnSegment(first.point('chest'), b.was, b.pos)); const way = b.way.clone(); broken(game, b, { back: true, on: first }); if (first.ballBack) first.ballBack(b.pos.clone(), way, b.by, game); /* somebody with his own rule, such as armor */ else game.sentCut(first, 'neckSpot', way, b.by); } else if (wall) { b.pos.copy(wall.point); broken(game, b, { back: true, snow: wall.normal?.y > 0.7 }); } else if (b.left <= 0) game.ball = null;
}
