// Running on walls, the way parkour games do it: along a wall, straight up one, and jumping off either.
import { V, UP, clamp, clamp01, lerp, ratio, dir, flat, rightOf, perFrame, lerpPerFrame } from './math.js';
import { TICK, GRAVITY, LIMIT, BURST, SUPER, SWING, RUNWALL as R } from './config.js';
import { OBSTACLE, GIANT, closestOnSegment } from './world.js';
const smooth = (x) => { const u = clamp01(x); return u * u * (3 - 2 * u); };

// A giant's body is a wall too, on whatever part of it is upright. Its hands aren't: they're what grabs you.
const WALLS = OBSTACLE | GIANT, HANDS = /hand|fingers/i, HEAD = /neck|head|jaw/i;
const steep = (hit) => hit && (hit.giant ? Math.abs(hit.normal.y) < R.body.steep && !HANDS.test(hit.bone) : Math.abs(hit.normal.y) < 0.3);
// Where the movement keys point, or null with none held.
// Steering this far off a wall that faces along `n` takes her off it.
const steersOff = (want, n, body) => want.dot(n) > (body ? R.body.away : R.hold);
function wish(p) { const l = dir(flat(p.input.look)), d = l.clone().multiplyScalar(p.input.y).addScaledVector(rightOf(l), p.input.x); return d.lengthSq() ? dir(d) : null; }
// Reeling in on a cable that ends at this wall or beyond it.
const towed = (p) => p.hooked && p.input.reel;
// The rope pulls her clear of a wall that faces this way.
const pulledOff = (p, n) => towed(p) && p.hookDirection().dot(n) > R.peel.away;
// Something she started with a hook out is only cut short by the next hook, not by that one.
const rope = (p) => ['attached', 'flying'].includes(p.hooks[0].state);
const hookedAnew = (p, move) => { if (!rope(p)) move.roped = false; return rope(p) && !move.roped; };
const above = (p) => towed(p) && p.hookDirection().y > R.above; // by a hook well above her: the cable's way is up the wall
const free = (p) => !p.grounded && !p.perched && (!p.burst || p.burst.key === 'up') && (p.height > R.minHeight || towed(p));

// The part of this giant's body nearest your chest. Parts are round and meet at joints, so this follows them where a straight line would slip past.
function nearest(giant, o, reach) {
  let best = null; if (giant.dead) return best;
  for (const c of giant.capsules()) { if (HANDS.test(c.bone)) continue; const q = closestOnSegment(o, c.a, c.b), normal = o.clone().sub(q), dist = normal.length() - c.r; if (dist > reach || best && dist >= best.dist || normal.lengthSq() < 1e-6) continue; normal.normalize(); best = { giant, bone: c.bone, dist, normal, point: q.addScaledVector(normal, c.r) }; }
  return best;
}
// How fast you're really going up, without the moment's extra shove of a burst.
const rising = (p) => p.vel.y - (p.burst && p.burst.key === 'up' ? p.surge : 0);

// The wall you're flying into or skimming, if you're holding a key that way, or flying up into it with no key held.
function touch(p) {
  const want = wish(p), v = flat(p.vel), s = v.length(); if (want ? s < R.start && rising(p) < R.climbs : s < R.start && (rising(p) < R.hop || s < 2)) return null;
  const go = s > 1 ? dir(v) : want, o = V(p.pos.x, p.pos.y - 0.4, p.pos.z);
  for (const d of [go, rightOf(go), rightOf(go).negate(), dir(go.clone().add(rightOf(go))), dir(go.clone().sub(rightOf(go)))]) {
    const hit = p.world.raycast(o, d, R.reach + Math.max(0, d.dot(v)) * TICK * 2, WALLS); if (!steep(hit)) continue;
    const n = dir(flat(hit.normal)); if (p.faced && p.time - p.faced.at < R.kick.faced.off && p.faced.n.dot(n) > 0.9 && !(want && want.dot(n) < -0.1)) continue; if (pulledOff(p, n) && (p.wallUsed && p.wallUsed.n.dot(n) > 0.9 || v.dot(n) > -R.start)) continue; const near = p.world.raycast(o, n.clone().negate(), R.reach + 2, WALLS); if (!steep(near)) continue;
    if (near.giant && (p.primed || p.attacking || HEAD.test(near.bone) || p.wallUsed && p.wallUsed.giant === near.giant && p.time - p.wallUsed.at < R.body.again)) continue; // going for a cut, you fly on past
    if ((towed(p) || near.giant) && near.dist > R.touch + Math.max(0, -v.dot(n)) * TICK + (near.giant ? Math.abs(near.normal.y) : 0)) continue; // on a cable you have to really touch it, so flying close past a wall never grabs you. A leg that leans meets your head or feet first, before your middle is near it
    const slides = !near.giant && !towed(p) && near.dist < R.slide.touch && v.dot(n) < 1; // right against it, no key is needed
    if (want ? want.dot(n) < R.away && v.dot(n) < 1 : slides || v.dot(n) < -2 && v.dot(n) < -0.5 * s) return { hit: near, n };
  }
  return null;
}
// Close to a wall you're flying along or toward, with a key held that way, it draws you in a little. Never on a cable, never on your way off, and a giant's body doesn't.
function drawIn(p) {
  const want = wish(p), v = flat(p.vel); if (!want || p.hooked || p.primed || p.attacking || p.burst || v.length() < R.start) return;
  const go = dir(v), r = rightOf(go), o = V(p.pos.x, p.pos.y - 0.4, p.pos.z); let near = null;
  for (const d of [r, r.clone().negate(), dir(go.clone().add(r)), dir(go.clone().sub(r))]) { const h = p.world.raycast(o, d, R.draw.reach * 1.5, OBSTACLE); if (!steep(h)) continue; const n = dir(flat(h.normal)), dist = h.dist * -d.dot(n); if (dist < R.draw.reach && (!near || dist < near.dist)) near = { n, dist }; }
  if (!near || want.dot(near.n) > R.away || p.wallUsed && p.wallUsed.n.dot(near.n) > 0.9) return;
  const into = -v.dot(near.n); if (into < -0.01 || into >= R.draw.most) return;
  p.vel.addScaledVector(near.n, -Math.min(R.draw.pull * TICK, R.draw.most - into));
}
// How far she could go this way, `o` m to the side of where she is.
function ahead(p, go, side, o, far) { let first = Infinity; for (const k of [-0.36, 0, 0.36]) for (const y of [0.35, -0.72]) { const h = p.world.raycast(p.pos.clone().addScaledVector(side, o + k).setY(p.pos.y + y), go, far, OBSTACLE); if (h) first = Math.min(first, h.dist); } return first; }
// Off a run that was hardly one: once her way is clear she's going where she was before it, at the speed she has.
function goOn(p) {
  const r = p.goOn; if (!r) return false; r.t += TICK; const want = wish(p); if (r.t > 0.08 || p.grounded || p.hooked || p.burst || p.input.jumpPressed || !want || want.dot(r.way) < R.graze.held || p.speedXZ < R.start) { p.goOn = null; return false; }
  if (ahead(p, r.way, rightOf(r.way), 0, 2.5) < Infinity) return true; const s = p.speedXZ; p.vel.set(r.way.x * s, p.vel.y, r.way.z * s); p.goOn = null; return true;
}
// A trunk, a post or the last bit of a wall, only just in her way: she goes past it with all her speed, the way she was going. True while it's beside her.
function graze(p, { hit, n }) {
  const G = R.graze, v = flat(p.vel), s = v.length(); if (hit.giant || p.hooked || s < R.start) return false;
  const go = v.divideScalar(s), want = wish(p), into = -go.dot(n), up = into > G.straight; if (up || want && (want.dot(go) < G.held || rising(p) >= R.climbs && into > 0.8)) return false;
  const along = dir(go.clone().addScaledVector(n, into)), far = Math.max(G.ends, s * G.soon), at = (o, y = -0.4) => p.pos.clone().add(o).setY(p.pos.y + y), back = n.clone().negate();
  for (const l of [far, far + 1.5]) if (steep(p.world.raycast(at(along.clone().multiplyScalar(l).addScaledVector(n, 0.4)), back, R.reach + 2, OBSTACLE))) return false; // it goes on
  const side = n.clone().addScaledVector(go, into); if (side.lengthSq() < 1e-4) return true; side.normalize(); let near = Infinity;
  for (let o = 0; o <= G.most; o += 0.1) { const d = ahead(p, go, side, o, far + 1); if (d < Infinity) { near = Math.min(near, d); continue; } if (o && p.world.raycast(at(V()), side, o + 0.4, OBSTACLE)) return false; p.pos.addScaledVector(side, o * Math.min(1, TICK / Math.max(TICK, (near - 0.6) / s))); return true; }
  return false;
}
// Which way along a wall she's steering, or null: the key and where she looks, taken together.
function steering(p, n) { const want = wish(p); if (!want) return null; const to = want.clone().addScaledVector(n, -want.dot(n)); return to.length() > R.slam.steer ? dir(to) : null; }
// Flying nearly straight into a wall, fast and not on a cable, you slam into it and hold on for a moment. Rising fast enough you run up it instead, and up a giant's body you always do.
function slam(p) {
  const s = Math.hypot(p.vel.x, p.vel.z), own = rising(p); if (p.vault || p.hooked || p.primed || p.attacking || s < R.slam.speed || p.height < R.minHeight || own >= R.climbs && wish(p) || own < -s * R.slam.fall) return false;
  const go = dir(flat(p.vel)), hit = p.world.raycast(V(p.pos.x, p.pos.y - 0.4, p.pos.z), go, R.reach + s * TICK * 2, OBSTACLE); if (!steep(hit)) return false;
  const n = dir(flat(hit.normal)), into = -p.vel.dot(n); if (into < R.slam.speed || into < s * R.slam.straight || steering(p, n)) return false; if (popOver(p, hit.dist + 0.1)) return false; // its edge is low enough to go over
  p.slammed = { n, t: 0, speed: Math.hypot(s, own), time: Math.max(SUPER.lasts(Math.hypot(s, own)) + 0.05, R.slam.time * (1 - 0.8 * ratio(-own, 0, s * R.slam.fall))), k: ratio(into, R.slam.speed, R.slam.hardest) }; p.vel.set(0, 0, 0); p.burst = p.dash = p.flip = p.kick = null; p.wallNormal = n;
  p.emit('wallslam', { point: hit.point.clone(), n: n.clone(), speed: into }); if (p.input.jumpPressed) { p.early = p.time; p.jumpUsed = true; } return true;
}
// Holding on after a slam. Space gets you off it like off a climb: up it with a key held that way, or else a backflip. That's the Super Jump, for as long as she holds on.
export function tickSlam(p) {
  const w = p.slammed; if (!w) return slam(p);
  if (p.input.jumpPressed || p.early !== null && p.time - p.early <= R.early + TICK) { p.slammed = p.early = null; p.wallUsed = { at: p.time, n: w.n, t: 0, up: false }; jumpOff(p, { kind: 'up', n: w.n, slam: true, slammed: w.speed }); return false; }
  if ((w.t += TICK) >= w.time) p.emit('slamlate', { used: false });
  if (w.t >= w.time || p.hooked || p.grounded || p.burst || (p.releasedAt > p.time - w.t || !p.primed && !p.canSuper && (p.input.slash || p.input.slashTap))) { p.slammed = null; p.leftWall = { kind: 'up', n: w.n, slam: true, at: p.time }; if (!p.burst) p.vel.y = -2; return false; } // and slides on down. Till then she can ready a slash while she holds on (Mike), and only the swing itself lets go
  const hit = p.world.raycast(V(p.pos.x, p.pos.y - 0.4, p.pos.z), w.n.clone().negate(), R.reach + 0.5 + w.speed * TICK * 2, OBSTACLE); if (!hit) { p.slammed = null; /* as far off as slam caught it, which is further the faster she came */ return false; }
  const k = lerpPerFrame(0.35, TICK), off = (hit.dist - R.slam.gap) * k; p.pos.addScaledVector(w.n, -off); p.vel.set(0, 0, 0); p.face(w.n.clone().negate(), 14); return true;
}
// Clipping the edge of a roof in the air: a hand on it and her legs swing over, and she loses none of her speed. Mike: "ledge pop".
function popOver(p, far = 0) {
  const P = R.clip, v = flat(p.vel), s = v.length(); if (p.vault || p.hooked || p.grounded || p.wallRun || p.slammed || p.flip || s < P.speed || p.height < R.minHeight) return false;
  const go = dir(v), at = (y) => V(p.pos.x, p.pos.y + y, p.pos.z), reach = Math.max(far, 0.9 + s * P.ahead), hit = P.feel.map((y) => p.world.raycast(at(y), go, reach, OBSTACLE)).filter((h) => steep(h) && h.normal.dot(go) < -P.on).sort((a, b) => a.dist - b.dist)[0]; if (!hit || p.world.raycast(at(P.top + 0.3), go, reach + 1.2, OBSTACLE)) return false;
  const o = at(P.top + 0.3).addScaledVector(go, hit.dist + 0.2), top = p.world.raycast(o, UP.clone().negate(), P.top + 1.6, OBSTACLE); if (!top || top.normal.y < 0.5) return false;
  const side = rightOf(go), high = Math.max(...[-0.4, 0, 0.4].flatMap((x) => [0, 0.5].map((z) => { const h = p.world.raycast(o.clone().addScaledVector(side, x).addScaledVector(go, z), UP.clone().negate(), P.top + 1.6, OBSTACLE); return h ? h.point.y : -Infinity; }))), /* a gable is higher on one side of her */ time = Math.max(TICK, (hit.dist - 0.5) / s), lift = high + 1.08 - p.pos.y; if (lift <= 0.05 || p.vel.y * time > lift || p.world.raycast(at(0.6), UP, lift + 0.3, OBSTACLE)) return false; if ([0.45, 1.4].some((y) => steep(p.world.raycast(at(top.point.y - p.pos.y + y), go, hit.dist + 2.5, OBSTACLE)))) return false; // she clears it by herself, or it's only a ledge with more wall behind it
  const n = dir(flat(hit.normal)), into = n.clone().negate(), point = hit.point.clone().setY(top.point.y + 0.02); p.vault = { t: 0, time: P.time, n, side: 1, at: point.clone().addScaledVector(rightOf(into), 0.36), lift, over: Math.max(1, Math.round(time / TICK)) }; p.emit('vault', { point: p.vault.at.clone(), n: n.clone(), side: 1, speed: p.speed }); return true;
}
// A steep roof behind the edge turns her up it, at the speed she came with.
function upRoof(p) { const s = p.speed, go = dir(p.vel), o = p.pos.clone().addScaledVector(dir(flat(p.vel)), 0.6 + s * TICK), h = p.world.raycast(o.setY(o.y + 1.5), UP.clone().negate(), 3.2, OBSTACLE), into = h ? -go.dot(h.normal) : 0; if (into > 0) p.vel.copy(go.addScaledVector(h.normal, into).normalize().multiplyScalar(s)); }
function tickPop(p) {
  const m = p.vault; if (m.over > 0) { const up = m.lift / m.over; p.pos.y += up; m.lift -= up; m.over--; p.vel.y = Math.max(p.vel.y, R.clip.up); p.launched = p.time; if (!m.over) upRoof(p); } if ((m.t += TICK) >= m.time || p.hooked || p.grounded || p.burst && p.time === p.burstAt) p.vault = null;
}
// Reeling low over a roof, your feet clear a ridge or a chimney top instead of catching on it.
function stepOver(p) {
  const v = flat(p.vel), s = v.length(), want = wish(p); if (!towed(p) || !want || s < R.start || want.dot(v) <= 0) return;
  const go = dir(v), reach = 0.4 + s * TICK, at = (y) => V(p.pos.x, p.pos.y + y, p.pos.z), foot = [-0.95, -0.7].map((y) => p.world.raycast(at(y), go, reach, OBSTACLE)).find(steep); if (!foot || p.world.raycast(at(-0.3), go, reach + 0.3, OBSTACLE)) return;
  // The highest thing under the width of your body, since a roof's ridge can peak beside you.
  const over = at(-0.05).addScaledVector(go, foot.dist + 0.1), tops = [-0.35, 0, 0.35].map((x) => { const o = over.clone().addScaledVector(rightOf(go), x), h = p.world.raycast(o, UP.clone().negate(), 1.1, OBSTACLE); return h ? o.y - h.dist : -Infinity; }), lift = Math.max(...tops) + 1.08 - p.pos.y;
  if (lift > 0 && lift < 0.9 && !p.world.raycast(at(0.6), UP, lift, OBSTACLE)) { p.pos.y += lift; p.vel.y = Math.max(p.vel.y, 1); }
}
// The wall a jump would throw you off now, or null: the one you're on, or for a moment the one you just ran out of.
export function wallToJump(p) { const left = !p.grounded && p.leftWall && p.time - p.leftWall.at <= R.grace ? p.leftWall : null, w = p.wallRun || p.skim || left || (p.wallSlide ? { ...p.wallSlide, kind: 'up', slam: true } : null); return w && !(w.again && !awayFrom(p, w)) ? w : null; }
// The edge above her, and where she'd come down on the roof behind it. Null when there's no roof there, or no room over it.
function edgeOver(p, w) {
  const into = w.n.clone().negate(), down = UP.clone().negate(), from = V(p.pos.x, p.pos.y - 0.4, p.pos.z), below = p.world.raycast(from.clone().setY(p.pos.y - 1.1), into, R.reach + 1, OBSTACLE), wall = below ? below.dist : R.gap, probe = (far) => { const o = p.pos.clone().addScaledVector(into, wall + far).setY(p.pos.y + R.edge.up + 1), h = p.world.raycast(o, down, R.edge.up + 2.6, OBSTACLE); return h && h.dist > 0.05 && h.normal.y > 0.5 ? h : null; };
  const edge = probe(0.12), land = probe(R.edge.in); if (!edge || !land || Math.abs(land.point.y - edge.point.y) > 2.2 || p.world.raycast(land.point.clone().addScaledVector(UP, 0.2), UP, 1.9, OBSTACLE)) return null;
  return { at: edge.point.clone(), to: land.point.clone().addScaledVector(UP, 1.03), roof: land.normal.clone() };
}
// Out over the top of a climb, with all the speed she came up with. Nothing pulls her in over the roof but her own keys. Mike: "if you run up a wall, it should just be a front flip. And then if you want to go onto the roof, you could just do your own thing with the grapple hook."
function overTop(p, w) {
  const n = w.n.clone(); p.vel.y = Math.max(p.vel.y, R.vault); p.vel.addScaledVector(n, -p.vel.dot(n) - R.clear);
  leave(p, true); if (p.vel.y < R.over || rope(p) || p.primed || p.attacking) return; p.kick = null; p.launched = p.time; p.flip = { t: 0, time: R.flipTime, n: n.clone().negate(), front: true, roped: null }; p.punchy('wallflip', 'over', { point: p.pos.clone().addScaledVector(n, -R.gap).add(V(0, -0.9, 0)), n, speed: p.speed });
}
// One tick of it. Returns true while you're on the wall.
export function tickWallRun(p) {
  if (popOver(p) || p.vault) { tickPop(p); return false; }
  const { input } = p; if (p.slack) p.slack = p.grounded || !rope(p) || p.slack - TICK < 1e-6 ? 0 : p.slack - TICK;
  if (p.whip && !p.slack && (p.grounded || p.wallRun || p.burst || !towed(p) || p.vel.dot(p.hookDirection()) > -0.2 * p.speed || p.whipped > 3 * R.whips)) p.whip = null; // it always ends. Mike: "I was going to the right, but it kept pushing me to the left"
  if (p.grounded) { p.wallUsed = null; p.leftWall = null; } // a new hook landing also gives you the wall back, see moveHooks
  // A backflip is over at once when you do something else: slash, hook or burst.
  if (p.flip && ((p.flip.t += TICK) > p.flip.time || p.grounded || p.primed || p.attacking || p.burst && p.burst.key !== 'flip' || hookedAnew(p, p.flip))) p.flip = null;
  if (p.kick && (p.kick.t += TICK) > p.kick.time || p.kick && (p.grounded || hookedAnew(p, p.kick))) p.kick = null;
  if (p.wallRun && p.wallRun.loose && p.wallRun.kind === 'side' && towed(p)) p.wallRun = null; // with no key held, a new hook takes over and pulls you along (see skim)
  let w = p.wallRun; p.grazing = false;
  // A jump off the wall, which still counts for a moment after it runs out.
  if (!w && p.leftWall && !p.grounded && p.time - p.leftWall.at > R.grace) p.leftWall = null;
  const early = p.early !== null && p.time - p.early <= R.early + TICK && !p.grounded, off = (input.jumpPressed || early) && wallToJump(p); if (off) { p.early = null; jumpOff(p, off); return false; }
  // Space first and back a moment later is a backflip too.
  if (p.leapt && (p.time - p.leapt.at > R.grace + 2 * TICK || p.grounded || hookedAnew(p, p.leapt) || p.burst || p.flip)) p.leapt = null;
  if (p.leapt && wish(p) && wish(p).dot(p.leapt.n) > 0.5) { jumpOff(p, { kind: 'up', n: p.leapt.n, slam: true, slammed: p.leapt.slammed }); p.leapt = null; return false; }
  if (input.jumpPressed && !w && nearly(p)) { p.early = p.time; p.jumpUsed = true; }
  if (!free(p) || p.kick && p.kick.t < 0.2 || p.flip) { if (w) leave(p); return false; }
  if (p.lip) { // down to the edge, out under it, then up
    const l = p.lip, gone = across(p, l.n) >= l.out; if ((l.t -= TICK) > 0 && towed(p) && !gone) { const deep = l.down && p.pos.y > l.y + 0.05; p.vel.copy(l.n).multiplyScalar(deep ? 0 : l.speed).setY(deep ? -R.lip.dive : l.down ? 0 : Math.max(p.vel.y, l.up)); return false; }
    p.lip = null; p.vel.copy(l.n).multiplyScalar(-2).setY(Math.max(p.vel.y, l.up)); }
  if (!w && above(p) && p.vel.y < 2 && !p.hooks[0].giant && Math.abs(p.hooks[0].normal.y) < 0.3 && p.world.raycast(p.pos, UP, 1.3, OBSTACLE) && roundLip(p, dir(flat(p.hooks[0].normal)))) return false; // or just hauled up against it
  if (!w) {
    if (goOn(p)) { p.grazing = true; return false; } stepOver(p); const t = touch(p); if (!t) { drawIn(p); return false; }
    p.grazing = graze(p, t); if (p.grazing) return false;
    const from = p.speedXZ > R.start ? dir(flat(p.vel)) : null, v = flat(p.vel), into = Math.max(0, -v.dot(t.n)), own = rising(p), want = wish(p), to = !towed(p) && !t.hit.giant && own < R.hop && v.length() >= R.start ? steering(p, t.n) : null, along = to && to.dot(v) > -R.stop ? to.multiplyScalar(v.length()) : v.clone().addScaledVector(t.n, -v.dot(t.n)), a = along.length();
    // She sets off the way she was really going over the wall: what goes along it and what goes up. Hitting it head-on turns what went into it upward, more the squarer she hits it, so there's no point where a run becomes a climb.
    const lifted = above(p) && !t.hit.giant, square = ratio(into / Math.max(a, 0.01), ...(towed(p) || t.hit.giant || a < R.start ? R.square.soon : R.square.late)), faces = want ? ratio(-want.dot(t.n), ...R.square.key) : own >= R.hop || lifted ? 1 : 0;
    const turned = own > -Math.max(2, into * R.slide.tilt) ? faces * smooth(square) : 0, same = p.wallUsed && p.wallUsed.n.dot(t.n) > 0.9 ? p.wallUsed : null, rise = Math.max(own, 0) + turned * into, tilt = Math.atan2(rise, t.hit.giant ? a * (1 - turned) : a), up = Math.sin(tilt) > R.face.climb;
    if (!(faces && (turned > 0.5 || own >= R.climbs && own > a)) && a < (towed(p) ? R.start : R.along)) return false;
    if (towed(p) && want && tilt < 0.5 && want.dot(along) < -0.5 * a) return false; // hauled back past where you're steering, your legs only run along (see skim)
    // The hit itself throws you up once, until you land, hook on or use another wall. After that you only climb with the speed you bring, so climbing again is never a free way up.
    const again = !!(up && same && same.up); if (again && own < R.climbs) return false;
    const all = Math.hypot(v.length(), own), level = Math.min(Math.hypot(v.length(), own > 0 ? own : own * R.fall) * R.keep, LIMIT.horizontal); // along it she keeps nearly all her speed
    // Up it the hit gives some and takes some. Reeling in keeps more: the cable turns it up the wall instead of stopping you dead.
    const hit = again ? 0 : towed(p) ? clamp(Math.max(own, 0) * 0.8 + into * R.towLift + 3, R.hop, R.towClimb) : clamp(Math.max(own, 0) * 0.6 + into * R.lift + R.hop, R.hop, R.climb), climb = Math.max(own, hit, again || own < R.climbs ? 0 : Math.min(all * R.carry, R.most));
    const s0 = lerp(level, climb, turned || own >= R.climbs ? smooth(ratio(Math.sin(tilt), 0.5, 1)) : 0), vy = own <= 0 && !turned ? own : s0 * Math.sin(tilt), shove = p.vel.y - own;
    p.vel.copy(a > 0.01 ? dir(along) : V()).multiplyScalar(s0 * Math.cos(tilt)).setY((vy > -2 ? Math.max(vy, R.pop) : vy) + shove); // a level start gets a little hop
    const heading = up ? t.n.clone().negate() : dir(along);
    const had = p.speedXZ, more = up ? 0 : Math.max(R.least, had + R.boost * (1 - ratio(had, ...R.fades)));
    w = p.wallRun = { gone: up && same && p.time - same.at < R.gone && !towed(p) ? same.gone : 0, from: towed(p) || t.hit.giant ? null : from, more, kind: up ? 'up' : 'side', again, loose: !want, n: t.n, into, t: 0, steps: 0.5, heading, side: Math.sign(rightOf(heading).dot(t.n)) * -1 || 1 }; if (p.wallSlide && !up) w.steps = w.side > 0 ? 0 : 1; /* out of a slide the first step starts from the legs' place in it */ // side 1: the wall is on your right
    p.emit('wallrun', { kind: w.kind, giant: t.hit.giant || null }); ride(p, w, t.hit);
  }
  // A hook pulling away from the wall takes you off it, and the wall doesn't get you back while it does.
  w.peel = pulledOff(p, w.n) ? (w.peel || 0) + TICK : 0; if (w.peel > R.peel.time) { leave(p); return false; }
  carry(p, w);
  if (w.kind === 'up' && above(p) && !w.on && roundLip(p, w.n)) return false;
  const tow = towed(p) ? p.hookDirection() : null, ahead = tow ? tow.dot(w.kind === 'up' ? UP : w.heading) : 0; w.past = ahead < 0 ? (w.past || 0) + TICK : 0; w.taut = ahead < 0 ? ratio(w.past, ...SWING.winds) : 1; const pull = ahead * R.tow * w.taut; // the cable pulls you its way along the wall: on while it's ahead, and back once it's behind and has wound in, like in the air
  if (pull <= 0 || w.kind === 'up') w.t += TICK;
  // Still there, still wanted?
  const chest = V(p.pos.x, p.pos.y - 0.4, p.pos.z), reach = R.reach + (w.t < 0.2 ? 2 : 0.5), body = w.on && nearest(w.on.giant, chest, reach), hit = body || p.world.raycast(chest, w.n.clone().negate(), reach, OBSTACLE), want = wish(p);
  if (w.kind === 'side' && !w.on && !(w.corner > 0) && !(want && (want.dot(w.n) > R.hold || !steep(hit) && want.dot(w.n) < -R.corner.lean))) { if (!w.next || w.next.n.dot(w.n) < 0.999) w.next = nextWall(p, w); if (w.next && carryOver(p, w, hit)) return true; } else w.next = null; // once round a corner, the wall she was lined up with is behind her: it once threw her 90 m, out of the town
  if (!steep(hit) && w.corner > 0) { w.corner -= TICK; p.vel.copy(w.heading).multiplyScalar(w.speed).addScaledVector(w.n, -2).setY(p.vel.y); w.t += TICK; p.face(w.heading, 14); return true; } // on the way round it
  if (!steep(hit)) {
    if (w.kind === 'side' && !w.on && !brief(p, w) && turnCorner(p, w, want)) return true;
    const over = p.vel.y > 0 && (w.kind === 'up' || w.way && w.way.y > 0.35 && edgeOver(p, w));
    if (over && w.on) { p.vel.y = Math.max(p.vel.y, R.vault); p.vel.addScaledVector(w.n, -Math.max(R.vault * 0.8, w.into * (0.85 - w.t))); leave(p, true); } // past a knee or a belly, on up the rest of him
    else if (over) overTop(p, w); else leave(p); return false;
  }
  if (w.kind === 'side' && !w.on) meetCorner(p, w);
  // Going up, letting go of the key or pulling back doesn't drop you at once, so there's time to press Space for a backflip.
  const n = dir(flat(hit.normal)), slip = lerp(R.hold, R.away, smooth(ratio(w.way ? w.way.y : +(w.kind === 'up'), 0.6, 0.95))), going = w.kind === 'up' && (want ? want.dot(n) > slip : !w.loose); w.let = going ? (w.let || 0) + TICK : 0; // the steeper she runs, the less she may steer off it
  if (w.free > 0) w.free -= TICK; else if (going ? w.let > R.stick : want ? (w.kind === 'side' ? steersOff(want, n, body) : want.dot(n) > slip) : !w.loose) { leave(p); return false; }
  if (!want && passed(p, w).length) { used(p, w); p.wallRun = null; p.emit('wallend'); return false; } // no key held, you stop at your hook
  w.n = n; const go = runOn(p, w, want, tow, ahead, n); if (go !== null) return go;
  if (hit.normal.y < 0 && !w.on && p.vel.y > 0) p.vel.addScaledVector(n, -hit.normal.y / Math.sqrt(1 - hit.normal.y ** 2) * p.vel.y); // a wall that leans out over her doesn't wear her down
  const at = hit.point.clone().addScaledVector(n, R.gap), k = lerpPerFrame(0.25, TICK); p.pos.x = lerp(p.pos.x, at.x, k); p.pos.z = lerp(p.pos.z, at.z, k); ride(p, w, hit);
  const was = Math.floor(w.steps); if (!w.braking) w.steps += pace(w, p.speed) * TICK; if (Math.floor(w.steps) > was) p.emit('wallstep'); // art/player.js moves the legs by the same count
  { const e = Math.max(0, w.way ? w.way.y : 0), to = flat(w.way || w.heading).addScaledVector(n, -e * smooth(e / 0.5)); p.face(to.lengthSq() > 1e-4 ? dir(to) : w.heading, 12); } p.wallNormal = n; // from along the wall round to the wall itself, as smoothly as she bends
  return true;
}
// One run, any way over the wall. `turn` is her way as an angle on it: 0 along `r`, a quarter turn straight up. She steers by turning it, and keeps her speed all the way round.
// `kind` only says which it is more like now: 'up' above about 60 degrees, or 'side'. `heading` is the way along it, or into it going up.
const slope = (p) => { const a = Math.asin(clamp(p.input.look.y, -1, 1)), B = R.bend, k = Math.max(0, Math.abs(a) - B.none) * B.more; return Math.sign(a) * Math.min(B.most, k); };
const between = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Where the keys and her look send her over the wall, as an angle on it, or null when they say nothing. Forward goes along the wall when she looks along it and straight up when she faces it, and bends from one to the other as she turns. Looking up or down bends it too. The side keys add their own way, so facing the wall they run her along it, and with forward between.
// Mike: "we should be more fluid and basically just allow 360-degree wall run".
function steer(p, w, n, r) {
  const { x, y } = p.input, l = dir(flat(p.input.look)), s = l.dot(r), into = clamp01(-l.dot(n)), pitch = w.on ? 0 : slope(p), sure = w.kind === 'up' ? 1 : ratio(w.t, ...R.bend.sure), high = y > 0 ? pitch + (Math.PI / 2 - pitch) * sure * into ** (w.on ? 2 : R.bend.into) : 0; // a giant's body is round, so there a little off still counts as facing it
  const along = (y > 0 ? Math.sign(s) * Math.cos(high) : y * s) + x * rightOf(l).dot(r), up = y > 0 ? Math.sin(high) : 0; return Math.hypot(along, up) > R.bend.says ? Math.atan2(up, along) : null;
}
// Hooked and reeling, the rope does to her on a wall exactly what it does in the air (player.js: `roped`), and what's left of that along the wall is her way. Her legs only add to it: up to the speed of a run, the way she steers, and never against the rope.
// Mike: "hook should have the same physics during wallrun. it's just that wallrun adds velocity". On a giant's body she still runs by `R.tow`.
export const onRope = (p) => !!p.wallRun && !p.wallRun.on && towed(p);
function runRoped(p, w, want, r, n, tow) {
  p.vel.addScaledVector(n, -p.vel.dot(n)); const v = Math.hypot(p.vel.dot(r), p.vel.y), turn = Math.atan2(p.vel.y, p.vel.dot(r)), side = want ? want.dot(r) : 0, before = w.turn ?? turn;
  const to = want && (want.dot(n) <= R.away || p.input.y >= 0) ? steer(p, w, n, r) : null;
  if (to !== null && !w.swung) { const d = r.clone().multiplyScalar(Math.cos(to)).setY(Math.sin(to)), most = Math.max(R.least, w.more), more = clamp((most - p.vel.dot(d)) / 4, 0, 1) * clamp01(1 + 4 * d.dot(tow)); p.vel.addScaledVector(d, R.gain * more * TICK); }
  // Turned round by the rope, not by her feet: the camera comes round with her, and she leans into it.
  const by = between(turn - before), quick = v > R.start && Math.abs(by) > R.round.turns * TICK; w.turn = turn; if (quick) { if (!w.swing) { w.swing = { side: Math.sign(by), done: 0 }; p.emit('wallswing'); } w.swing.done += Math.abs(by); w.swing.calm = 0; } else if (w.swing && (w.swing.calm += TICK) > 0.15) w.swing = null;
  const along = p.vel.dot(r); if (Math.abs(along) > R.start) { w.first ??= Math.sign(along); w.turned = Math.sign(along) !== w.first; } // run back the other way by the rope: the camera comes round
  const h = p.hooks[0], way = flat(p.vel), s = way.length(); if (s > R.round.slow) { way.divideScalar(s); if (h.way && way.dot(h.way) < -0.5) h.rounds++; h.way = way; } w.swung = h.rounds > 1; // the hook keeps count, so letting go of the wall for a moment doesn't start it over
  if (w.swung) p.vel.multiplyScalar(Math.exp(-R.round.tires * TICK)); // round and back again once is a swing. After that her feet stop her, or she'd go left and right with the camera following each time
  if (along * side < 0) w.hauled = true; // the rope's doing, so keys still held the old way don't brake her once it's let go
  Object.assign(w, { bent: true, k: 1, back: 0, braking: false, gone: 0, keys: '', free: w.swing ? R.round.free : w.free || 0 }); if (v >= w.more) w.more = 0;
}
// One tick of it, with all her speed kept where the wall bends: null to go on, or what tickWallRun should return.
function runOn(p, w, want, tow, ahead, n) {
  const r = rightOf(n).negate(), flatly = p.vel.dot(r), along = Math.abs(flatly) > 0.9 * p.speedXZ ? Math.sign(flatly) * p.speedXZ : flatly, v = Math.hypot(along, p.vel.y), turn = Math.atan2(p.vel.y, along), keys = `${p.input.x},${p.input.y}`, pull = ahead * R.tow * w.taut; 
  const set = (a, s) => p.vel.copy(r).multiplyScalar(s * Math.cos(a)).setY(s * Math.sin(a));
  if (onRope(p)) runRoped(p, w, want, r, n, tow);
  else {
    w.swing = null; w.turned = false; w.swung = false; w.turn = w.first = undefined;
    // She never turns round on the spot: pressing back brakes her, and only from a near stop can she go the other way.
    // `to`: the way she steers, `back`: how high that is when it's back the way she came.
    const way = Math.sign(along) || 1, to = want && (want.dot(n) <= R.away || p.input.y >= 0) ? steer(p, w, n, r) : null; if (Math.abs(along) > 0.3 * v) w.gone = way;
    const back = w.kind === 'side' && to !== null && Math.cos(to) * way < -0.5 && Math.abs(Math.sin(to)) < R.bend.back[0] && (!tow || w.on || Math.abs(want.dot(r)) > 0.5); if (!(w.free > 0) && !(to !== null && Math.cos(to) * way < -0.1)) w.hauled = false; if (!back) { w.keys = keys; w.back = 0; } else { w.back += TICK; if (w.keys !== keys) w.back = Math.max(w.back, R.brake.look); }
    w.braking = back && !w.hauled && w.back >= R.brake.look; if (w.braking) w.more = 0; if (v >= w.more) w.more = 0; if (back && tow && !w.hauled) { leave(p); return false; }
    // Where she steers: `aim` as an angle, or null when she just runs on in an arc.
    let aim = null; const up = w.kind === 'up', now = Math.asin(clamp(p.vel.y / Math.max(1, v), -1, 1));
    if (to !== null && !w.braking && !w.hauled) aim = to; else if (up && want && !w.on && w.hauled) aim = turn;
    // Without a rope the keys never take her back the way she came (Mike: "without using a grapple"). Steering back and steeply up turns her up, the steeper the more. Steering back and nearly level never does: she runs on as she was going, and then it brakes her.
    if (aim !== null && !w.on && to !== null && Math.cos(aim) * (w.gone || 0) < -0.01) {
      const high = Math.asin(Math.sin(aim)), [least, most] = R.bend.back.map(Math.asin), up_ = lerp(high, Math.PI / 2, smooth(ratio(high, least, most)));
      if (high < least) aim = null; else { const e = Math.max(up_, now); aim = w.gone > 0 ? e : Math.PI - e; }
    }
    if (aim !== null && Math.abs(between(aim - turn)) > 2) aim = Math.sin(aim) > 0.5 && p.vel.y > 0 ? Math.PI / 2 : null; // not round on the spot
    if (aim !== null && !w.bent && !up) { const asks = Math.asin(Math.sin(aim)); if (Math.abs(asks) < R.bend.still || (asks > 0 ? now > asks : now < asks)) aim = null; } // already steeper than she asks for, and the arc brings her down to it
    if (aim !== null && (!up || want || tow)) {
      const off = between(aim - turn), a = turn + clamp(off, -1, 1) * Math.min(1, R.bend.turn * TICK / Math.max(Math.min(1, Math.abs(off)), 0.25)), level = Math.abs(Math.sin(aim)) < 0.02 && Math.abs(off) < 0.05; w.bent = !level;
      // Up is slower than along, by `slow`, and she has it all back when she levels out. A hook takes that away.
      const k0 = w.k ?? 1, k = k0 + clamp((tow ? 1 : 1 - R.face.slow * Math.max(0, Math.sin(a))) - k0, -R.face.ease * TICK, R.face.ease * TICK); let s = v / k0; w.k = k;
      s = s < Math.max(w.more, R.least) && !(tow && ahead < 0) ? Math.min(Math.max(w.more, R.least), s + R.gain * TICK) : s > R.least ? s * perFrame(R.drag, TICK) : s; if (s * k < R.towTop || pull < 0) s += pull * TICK / k; set(a, Math.max(0, s * k));
    } else if (up) { w.bent = false; p.vel.setY(p.vel.y + (p.vel.y < R.towClimb ? pull * TICK : 0) - GRAVITY * R.climbGravity * TICK); }
    else {
      const h = Math.abs(along), s = w.braking ? h - R.brake.slow * TICK : w.more ? Math.min(w.more, h + R.gain * TICK) : h * perFrame(h > R.least ? R.drag : 1, TICK) + (h < R.towTop || pull < 0 ? pull * TICK : 0), y = p.vel.y, behind = tow && ahead < 0;
      if (s < R.stop) { leave(p); return false; }
      p.vel.copy(r).multiplyScalar(way * s).setY(behind ? y + tow.y * R.tow * w.taut * TICK : y > 0 ? y - GRAVITY * R.rise * TICK : y * Math.exp(-R.even * TICK) - GRAVITY * R.sink * TICK); w.bent = false; w.k = 1;
    }
  }
  seat(p, w, r, n);
  if (w.kind === 'up' && p.vel.y < 0.5 && !onRope(p)) { leave(p); return false; }
  return null;
}
// Which way she's going now, for everything that draws it, sounds it or jumps off it.
function seat(p, w, r, n) {
  const a = p.vel.dot(r), v = Math.hypot(a, p.vel.y); if (v > 0.5) w.way = r.clone().multiplyScalar(a / v).setY(p.vel.y / v); const steepness = w.way ? w.way.y : 0; w.kind = steepness > (w.kind === 'up' ? R.face.level : R.face.climb) ? 'up' : 'side';
  if (w.kind === 'up') w.heading = n.clone().negate(); else { w.heading = r.clone().multiplyScalar(Math.sign(a) || 1); w.side = Math.sign(rightOf(w.heading).dot(n)) * -1 || 1; }
}
// Pulled up under something that sticks out of the wall, like an eave: out round it and on up.
function roundLip(p, n) {
  const L = R.lip, up = Math.max(p.vel.y, 6), far = 1 + up * L.ahead, from = V(p.pos.x, p.pos.y + 0.3, p.pos.z), hit = p.world.raycast(from, UP, far, OBSTACLE); if (!hit || p.hooks[0].target.y < from.y + hit.dist - 0.5) return false;
  for (const down of [0, 0.6, 1.2, 1.8, 2.4, 3]) for (let out = 0.4; out <= L.most; out += 0.4) { // under its edge first, when that hangs lower
    const at = from.clone().setY(from.y + Math.min(0.45, hit.dist - 0.05) - down); if (p.world.raycast(at, n, out + 0.5, OBSTACLE)) break; if (p.world.raycast(at.addScaledVector(n, out + 0.35), UP, far + 3 + down, OBSTACLE)) continue;
    p.lip = { n: n.clone(), up, y: p.pos.y - down, out: across(p, n) + out + 0.6, speed: down ? L.speed : Math.min(L.speed, out / Math.max(0.08, (hit.dist - 0.9) / up)), t: 0.2 + down / L.dive + out / 8, down: down > 0 }; if (p.wallRun) used(p, p.wallRun); p.wallRun = null; return true;
  }
  return false;
}
// The next wall along: one that faces the same way, a small step in or out from this one, with nothing between. `out` is how far out she'll be on it, measured from the middle of the world along `n`.
const across = (p, n) => p.pos.x * n.x + p.pos.z * n.z;
function nextWall(p, w) {
  const N = R.next, s = p.speedXZ, o = V(p.pos.x, p.pos.y - 0.4, p.pos.z), back = w.n.clone().negate(), near = Math.max(1.5, s * N.ahead), wall = (d) => p.world.raycast(o.clone().addScaledVector(w.heading, d).addScaledVector(w.n, N.step), back, N.step * 2 + R.gap, OBSTACLE);
  const ahead = p.world.raycast(o, w.heading, near, OBSTACLE), here = p.world.raycast(o, back, R.reach + 0.5, OBSTACLE); if (!ahead && steep(here)) return null; // plain wall, or its end is still to come
  if (steep(ahead) && steep(here) && dir(flat(ahead.normal)).dot(w.n) > 0.85) return null; // the same wall, bending gently toward her: she just follows it
  for (let d = ahead ? ahead.dist + 0.3 : 0.5; d < near + Math.min(N.gap, s * N.time); d += 0.5) {
    const h = wall(d); if (!steep(h) || dir(flat(h.normal)).dot(w.n) < 0.96) continue;
    const by = N.step - h.dist + R.gap; if (Math.abs(by) > N.step || h.dist < 0.05) continue;
    if (p.world.raycast(o.clone().addScaledVector(w.n, by), w.heading, d + 1, OBSTACLE)) return null;
    return { out: across(p, w.n) + by, n: w.n.clone(), left: Math.max(d + 1, s * 0.25), time: by < 0 ? Math.max(0.2, (d - 1) / s) : Math.max(0.3, d - 1) / s };
  }
  return null;
}
function carryOver(p, w, hit) {
  const x = w.next, off = x.out - across(p, x.n); x.left -= p.speedXZ * TICK; x.time = Math.max(TICK, x.time - TICK);
  if (x.left <= 0 || steep(hit) && Math.abs(off) < 0.12 && Math.abs(hit.dist - R.gap) < 0.2 || p.speedXZ < R.stop) { w.next = null; return false; }
  const go = Math.sign(off) * Math.min(Math.abs(off), Math.abs(off) * TICK / x.time); p.pos.addScaledVector(x.n, go);
  p.vel.set(w.heading.x * p.speedXZ, w.bent ? p.vel.y : p.vel.y > 0 ? p.vel.y - GRAVITY * R.rise * TICK : p.vel.y * Math.exp(-R.even * TICK) - GRAVITY * R.sink * TICK, w.heading.z * p.speedXZ);
  w.steps += pace(w, p.speed) * TICK; w.t += TICK; p.face(w.heading, 12); p.wallNormal = w.n; return true;
}
// Off the end of a wall while leaning round its corner: on along the next one, at the same speed.
// Steering that would take her off that wall if she were on it takes her straight on past the corner instead.
function turnCorner(p, w, want) {
  if (!want || want.dot(w.n) > -R.corner.lean || dir(flat(p.input.look)).dot(w.n) > -R.corner.look) return false;
  const from = V(p.pos.x, p.pos.y - 0.4, p.pos.z).addScaledVector(w.heading, R.corner.ahead).addScaledVector(w.n, -1.4), hit = p.world.raycast(from, w.heading.clone().negate(), 2.4, OBSTACLE); if (!steep(hit)) return false;
  const n = dir(flat(hit.normal)), on = w.n.clone().negate(); if (n.dot(w.heading) < 0.3 || steersOff(want, n)) return false;
  w.speed = p.speedXZ; w.heading = dir(on.addScaledVector(n, -on.dot(n))); w.n = n; w.corner = 0.2; w.free = R.corner.free; p.wallNormal = n; p.vel.copy(w.heading).multiplyScalar(w.speed).setY(p.vel.y); return true;
}
// Into a wall that stands across the one you're on: your speed turns along that one.
function meetCorner(p, w) {
  const hit = p.world.raycast(V(p.pos.x, p.pos.y - 0.4, p.pos.z), w.heading, 0.6 + p.speedXZ * TICK * 2, OBSTACLE); if (!steep(hit)) return;
  const n = dir(flat(hit.normal)); if (n.dot(w.heading) > -0.3 || n.dot(w.n) > 0.95) return; const along = w.heading.clone().addScaledVector(n, -w.heading.dot(n)).addScaledVector(w.n, 0.3); along.addScaledVector(n, -along.dot(n)); if (along.lengthSq() < 1e-4) return;
  const s = p.speedXZ, y = p.vel.y; w.heading = dir(along); w.n = n; w.free = R.corner.free; w.side = Math.sign(rightOf(w.heading).dot(n)) * -1 || 1; p.vel.copy(w.heading).multiplyScalar(s).setY(y);
}
// How sideways she's sliding along a wall: 0 straight down it, 1 to her right as she faces it, -1 to her left. She turns from facing the wall to facing along it by this much.
export const sideways = (w) => { const k = clamp((Math.atan2(Math.abs(w.along), w.speed + 1.5) - 0.26) / 0.52, 0, 1); return Math.sign(w.along) * k * k * (3 - 2 * k); };
// Up against a wall in the air in any other way, you slide down it: never just air. The keys push you along it, and fast enough that's a run.
export function tickSlide(p) { const had = p.wallSlide, on = slideOn(p, had); if (had && !on && !p.grounded && !p.hooked) p.leftWall = { kind: 'up', n: had.n, slam: true, at: p.time }; return on; }
function slideOn(p, had) {
  if (p.grazing) { p.wallSlide = null; return false; }
  let want = wish(p), held = 0; p.wallSlide = null; if (had && want && want.dot(had.n) > R.away && (had.let || 0) < R.stick) { held = (had.let || 0) + TICK; want = null; } // pulling back takes a moment to get you off it, see `stick`
  if (p.grounded || p.hooked || p.perched || p.burst || p.flip || p.evade || p.stun || p.kick && p.kick.t < 0.2 || p.height < R.minHeight) return false;
  const o = V(p.pos.x, p.pos.y - 0.4, p.pos.z), v = flat(p.vel), go = v.lengthSq() > 1 ? dir(v) : dir(flat(p.forward)), r = rightOf(go); let best = null;
  for (const d of had ? [had.n.clone().negate()] : [go, go.clone().negate(), r, r.clone().negate(), dir(go.clone().add(r)), dir(go.clone().sub(r)), dir(r.clone().sub(go)), dir(r.clone().add(go).negate())]) { const h = p.world.raycast(o, d, 1.4, WALLS); if (!steep(h) || h.giant && (p.primed || p.attacking || HEAD.test(h.bone))) continue; const n = dir(flat(h.normal)), dist = h.dist * -d.dot(n); if (dist < R.slide.touch + (had ? 0.25 : 0) && (!best || dist < best.dist)) best = { n, dist, hit: h }; }
  if (best && !had && !steep(p.world.raycast(o, best.n.clone().negate(), 1.4, WALLS))) best = null; // past its edge there's nothing to slide down
  if (!best || v.dot(best.n) > 1.5 || want && want.dot(best.n) > R.away) return false;
  const n = best.n, w = p.wallSlide = { n, t: had ? had.t + TICK : 0, speed: 0, along: 0, let: held, on: had ? had.on : null };
  if (!had) { p.dash = null; p.emit('wallslide', { point: best.hit.point.clone(), n: n.clone() }); } else carry(p, w);
  const along = v.addScaledVector(n, -v.dot(n)).multiplyScalar(Math.exp(-(want ? 0 : R.slide.drag) * TICK)); if (want) along.addScaledVector(want.clone().addScaledVector(n, -want.dot(n)), R.slide.steer * TICK);
  const last = p.wallUsed, side = last && last.gone && last.n.dot(n) > 0.9 && p.time - last.at < R.gone ? rightOf(n).negate().multiplyScalar(-last.gone) : null; if (side && along.dot(side) > 0) along.addScaledVector(side, -along.dot(side)); // braked to a stop, she doesn't set off the other way at once
  const y = p.vel.y, down = -R.slide.down, runs = !best.hit.giant && w.t > R.slide.wait && want && want.dot(n) < -0.7 && p.input.y > 0; // held toward it, she gets her feet on it and runs up
  p.vel.copy(along).setY(runs ? Math.min(R.climbs + 1, y + R.slide.climb * TICK) : y > down ? Math.max(down, y - GRAVITY * (y > 0 ? 1.6 : R.slide.fall) * TICK) : down + (y - down) * Math.exp(-R.slide.ease * TICK)); w.speed = Math.max(0, -p.vel.y); w.along = p.vel.dot(rightOf(n.clone().negate()));
  p.pos.addScaledVector(n, (R.slam.gap - best.dist) * lerpPerFrame(0.25, TICK)); ride(p, w, best.hit); p.wallNormal = n; const k = sideways(w); p.face(dir(n.clone().multiplyScalar(-(1 - Math.abs(k))).addScaledVector(rightOf(n.clone().negate()), k)), 12); return true;
}
// About to touch a wall you're flying at, so Space waits for it instead of bursting.
export function nearly(p) {
  const v = flat(p.vel), s = v.length(); if (p.hooked || p.grounded || s < R.start) return false; const d = dir(v), hit = p.world.raycast(V(p.pos.x, p.pos.y - 0.4, p.pos.z), d, s * R.early + R.reach * 4, OBSTACLE); if (!steep(hit)) return false;
  const square = -d.dot(dir(flat(hit.normal))); return square > 0.05 && hit.dist * square - R.reach < s * square * R.early;
}
// Hooked and up against a wall without running on it: the cable moves you exactly as ever, your legs run along the wall, and you can jump off it.
export function skim(p) {
  const was = p.skim; if (p.wallRun || !p.hooked || p.grounded || p.perched || p.rest || p.burst || p.flip || p.evade || p.stun || p.kick && p.kick.t < 0.2 || p.speed < R.skim.slow) return null;
  const o = V(p.pos.x, p.pos.y - 0.4, p.pos.z), v = flat(p.vel), go = v.lengthSq() > 1 ? dir(v) : dir(flat(p.hookDirection())), r = rightOf(go), reach = was ? R.skim.keep : R.skim.reach; let best = null;
  for (const d of [was && was.n.clone().negate(), go, r, r.clone().negate(), dir(go.clone().add(r)), dir(go.clone().sub(r))]) { if (!d || !d.lengthSq()) continue; const h = p.world.raycast(o, d, reach + 0.5, WALLS); if (!steep(h) || h.giant && (p.primed || p.attacking || HEAD.test(h.bone))) continue; const n = dir(flat(h.normal)), dist = h.dist * -d.dot(n); if (dist < reach && (!best || dist < best.dist - 0.05)) best = { n, dist, giant: h.giant || null }; }
  if (!best || p.vel.dot(best.n) > 3) return null; // on your way off it
  const n = best.n, along = v.clone().addScaledVector(n, -v.dot(n)), a = along.length(), up = p.vel.y, kind = up > a * (was && was.kind === 'up' ? 0.8 : 1.25) ? 'up' : 'side'; if (kind === 'side' && a < R.skim.slow) return null; // dropping down a wall isn't running
  const heading = kind === 'up' ? n.clone().negate() : dir(along), w = { kind, n, dist: best.dist, giant: best.giant, heading, side: Math.sign(rightOf(heading).dot(n)) * -1 || 1, t: was ? was.t + TICK : 0, steps: was ? was.steps : 0.5 };
  const n0 = Math.floor(w.steps); w.steps += pace(w, p.speed) * TICK; if (!was) p.emit('wallrun', { kind, giant: best.giant, hooked: true }); else if (Math.floor(w.steps) > n0) p.emit('wallstep');
  p.wallNormal = n; return w;
}
// Steps a second on a wall: long bounds, not a patter.
export const pace = (w, speed) => { const k = w.way ? clamp01((w.way.y - 0.3) / 0.62) : +(w.kind === 'up'), [long, least, most] = R.pace.side.map((x, i) => lerp(x, R.pace.up[i], k)); return clamp(speed / long, least, most); };
// The cables you've already run past.
const passed = (p, w) => p.hooks.map((_, i) => i).filter((i) => p.hooks[i].state === 'attached' && p.hooks[i].target.clone().sub(p.pos).dot(w.kind === 'up' ? UP : w.heading) < 0);
const used = (p, w) => { p.wallUsed = { giant: w.on && w.on.giant, at: p.time, n: w.n, gone: w.gone || 0, up: w.kind === 'up' || !!(p.wallUsed && p.wallUsed.up && p.wallUsed.n.dot(w.n) > 0.9) }; };
// The rope hangs loose for a moment, and then swings her round toward `to`.
function slacken(p, to) { p.slack = R.slack; p.whipped = 0; p.whip = to.clone(); }
// Hardly a run: it's over almost at once, and the keys still point the way she came.
function brief(p, w) { const want = wish(p); return w.kind === 'side' && !!w.from && !p.hooked && w.t < R.graze.short && !!want && want.dot(w.from) > R.graze.held; }
function leave(p, over = false) {
  const w = p.wallRun; used(p, w); if (brief(p, w)) p.goOn = { way: w.from, t: 0 };
  fling(p, w); // a hook stays in as long as its button is held, also one she has run past: its rope swings her round
  if (rope(p) && !(w.peel > 0) && !onRope(p)) slacken(p, over ? w.n.clone().negate() : w.n);
  p.wallRun = null; if (!over) p.leftWall = { ...w, at: p.time }; p.emit('wallend'); }
// Hanging still at the end of a cable, a jump goes off the wall the same way.
export function pushOff(p) { const hit = p.world.raycast(V(p.pos.x, p.pos.y - 0.4, p.pos.z), dir(flat(p.forward)), 1.5, WALLS); if (steep(hit)) jumpOff(p, { kind: 'up', n: dir(flat(hit.normal)), still: true }); }
const awayFrom = (p, w) => { const want = wish(p); return w.kind === 'up' && (want ? want.dot(w.n) > -0.2 : flat(p.input.look).dot(w.n) > -0.2); };
// The speed a big flip gives her again: all she came in with. Mike: "focus jumps/bursts should retain all velocity now".
export const givenBack = (v) => Math.min(v, R.slam.most);
// The big flip off a slam throws her out with most of the speed she came in with, and a burst's surge on top. With no key held it goes straight off the wall and a little up, wherever the camera is, unless the crosshair is on a giant. With one, it goes where you look once you've turned away from the wall, and straight out and up while still facing it.
function bigFlip(p, w) { p.tookLeap();
  const A = R.slam.aimed, plain = !p.input.x && !p.input.y && !p.onGiant, d = plain ? dir(w.n.clone().setY(Math.tan(A.plain))) : dir(w.n.clone().multiplyScalar(R.slamOut).setY(R.slamUp)); if (!plain && p.input.look.dot(w.n) > A.from) { d.copy(p.aimAt(givenBack(w.slammed))); if (p.height < 2) d.y = Math.max(0, d.y); d.addScaledVector(w.n, Math.max(0, A.out - d.dot(w.n))).normalize(); w.way = dir(flat(d)); } w.spin = d.dot(w.n) > R.slam.spin; p.leap(d, givenBack(w.slammed));
}
// Off a side run: a strong kick along and away, nearly a burst. Off a climb, still holding a key into the wall, it's a big leap further up it and a little way out, and she drifts back in with enough speed to run up it again. With no key held it's a backflip, and aiming or steering away makes that a long one. From hanging still it's only a hop unless you steer away.
// With W held the jump goes where she faces, up to `most` away from the wall, with the speed it has anyway, and the key away from the wall takes it `more` further out. Never flatter to the wall than the plain one, so she always clears it. Facing back the way she came it fades to the plain one.
// Mike: "it just jumps in the direction that you're facing. If you're only holding W", and with the other key "maybe it also jumps you to the right a little bit more".
function faceJump(p, w) {
  const F = R.kick.faced, look = dir(flat(p.input.look)), turn = Math.atan2(look.dot(w.n), look.dot(w.heading)), was = Math.atan2(p.vel.dot(w.n), p.vel.dot(w.heading)), v = Math.hypot(p.vel.x, p.vel.z); if (!(p.input.y > 0) || turn < -Math.PI / 2) return;
  const out = p.input.x * rightOf(w.heading).dot(w.n) > 0.1 ? F.more : 0, to = Math.max(was, Math.min(turn, F.most)) + out, a = lerp(to, was, clamp((turn - F.back[0]) / (F.back[1] - F.back[0]), 0, 1));
  p.vel.copy(w.heading).multiplyScalar(v * Math.cos(a)).addScaledVector(w.n, v * Math.sin(a)); p.faced = { n: w.n.clone(), at: p.time };
}
// And up or down it goes where the crosshair is, with the speed it has anyway, but never rising faster than `leapTop`. Looking back against the way she's jumping, that fades out. A backflip off a climb or a slide goes there sideways too.
// Mike: "When I jump off the wall, sometimes it sends me above where I'm looking instead of where I'm looking." Then: "Wall jump go where you look should only apply within that 45° cone". Looking further off the wall than that, it's the plain jump.
function aimJump(p, w, free = false) {
  if (!(p.input.y > 0)) return; const F = R.kick.faced, look = dir(flat(p.input.look)), off = free ? Math.asin(clamp(look.dot(w.n), -1, 1)) : Math.atan2(look.dot(w.n), look.dot(w.heading)), in45 = clamp01(1 + off / F.ends[0]) * clamp01(1 + (F.most - off) / F.ends[1]); if (!in45) return; const v = p.vel, s = Math.min(v.length(), Math.max(p.speedXZ, R.topJump)), d = p.aimAt(s), way = flat(v).normalize(); if (p.height < 2) d.y = Math.max(0, d.y);
  if (free) { d.addScaledVector(w.n, Math.max(0, R.kick.clear - d.dot(w.n))).normalize(); v.copy(v.clone().normalize().lerp(d, in45).normalize().multiplyScalar(s)); w.way = dir(flat(v)); }
  else { const much = clamp01((dir(flat(d)).dot(way) + 0.3) / 0.3) * in45, a = lerp(Math.asin(clamp(v.y / s, -1, 1)), Math.asin(clamp(d.y, -1, 1)), much); v.copy(way).multiplyScalar(s * Math.cos(a)).setY(s * Math.sin(a)); }
  if (v.y > R.leapTop) v.multiplyScalar(R.leapTop / v.y);
}
function jumpOff(p, w) { p.jumpUsed = true; // early in a slam it's always the big flip, whatever key is held
  const away = w.slam || awayFrom(p, w), flips = w.slam ? w.slammed || awayFrom(p, w) || !wish(p) : away || !w.still && !wish(p); if (p.wallRun) used(p, w); if (rope(p)) slacken(p, w.n); p.wallRun = p.leftWall = p.wallSlide = null;
  if (w.kind === 'side') { // a shove most of the way along it and partly off it, more off it the further you look that way
    const rise = Math.max(p.vel.y, 0), s = Math.max(p.speedXZ, R.start), look = dir(flat(p.input.look)), out = clamp(look.dot(w.n), R.kick.out[0], R.kick.out[1]), most = Math.max(s, R.topJump);
    p.vel.copy(w.heading).multiplyScalar(s + R.kick.speed * Math.sqrt(1 - out * out)).addScaledVector(w.n, R.kick.speed * out); if (p.speedXZ > most && s < most) { const off = p.vel.dot(w.n); p.vel.copy(w.heading).multiplyScalar(Math.sqrt(most ** 2 - off ** 2)).addScaledVector(w.n, off); } faceJump(p, w); p.vel.setY(rise + R.up); aimJump(p, w);
    p.kick = { t: 0, time: 0.45, side: w.side }; } else if (flips) { p.vel.copy(w.n).multiplyScalar(away ? R.flipOut : R.flipNear).setY(away ? R.flipUp : Math.max(p.vel.y, Math.max(rising(p) * 0.5, 0) + R.flipUp)); if (w.slammed) bigFlip(p, w); else if (away && flat(p.input.look).dot(w.n) > -0.2) aimJump(p, w, true); p.flip = { t: 0, time: w.slammed ? 0.75 : R.flipTime, n: w.way || w.n.clone(), slam: !!w.slammed, spin: !!w.spin }; } else if (!w.still) { p.vel.copy(w.n).multiplyScalar(R.leapOut).setY(Math.max(p.vel.y, Math.min(p.vel.y + R.leapMore, R.leapTop), R.leap)); if (p.wallUsed) p.wallUsed.up = false; p.kick = { t: 0, time: 0.45, side: 0 }; } else { p.vel.copy(w.n).multiplyScalar(R.hopOut).setY(Math.max(p.vel.y, Math.max(rising(p) * 0.5, 0) + R.hopUp)); p.kick = { t: 0, time: 0.45, side: 0 }; }
  p.leapt = w.kind === 'side' || flips ? null : { n: w.n.clone(), at: p.time, slammed: w.slammed }; for (const move of [p.flip, p.kick, p.leapt]) if (move) move.roped = rope(p); fling(p, w); const kind = w.kind === 'side' ? 'side' : flips ? 'flip' : 'hop';
  p.punchy('walljump', kind === 'flip' && w.slammed ? 'slam' : kind === 'hop' && !w.still ? 'leap' : kind, { kind, n: w.n.clone() }); if (p.after.by !== 'jump' && !w.giant && !w.on?.giant) p.carry('wall');
}
// Hanging at the end of a cable: the way out from the wall (n), the hook you hang from, and where each foot can stand on the wall, or null where there's nothing in front of it. Null when you aren't hanging, and n is null under a beam or on a pole too thin for either foot.
export function hanging(p) {
  if (!p.hooked || p.grounded || p.wallRun || p.vel.distanceTo(p.hooks[0].drift) > (p.sway ? 9 : R.hang.speed)) return null;
  let hook = null, d = R.hang.reach; for (const h of p.hooks) if (h.state === 'attached' && h.target.distanceTo(p.pos) < d) { hook = h; d = h.target.distanceTo(p.pos); }
  if (!hook) return null;
  const none = { hook: hook.target, n: null, feet: [null, null] }, faces = [dir(flat(p.forward)), dir(flat(hook.target.clone().sub(p.pos)))].map((d) => d.lengthSq() && p.world.raycast(V(p.pos.x, p.pos.y - 0.3, p.pos.z), d, 1.6, WALLS)).filter(steep).map((h) => h.normal);
  if (hook.normal && Math.abs(hook.normal.y) < 0.3) faces.unshift(hook.normal);
  for (const face of faces) {
    const n = dir(flat(face)), into = n.clone().negate(), side = rightOf(into);
    const feet = [-1, 1].map((k) => { for (const y of R.hang.feet) { const f = p.world.raycast(V(p.pos.x, p.pos.y + y, p.pos.z).addScaledVector(side, k * 0.18), into, R.hang.leg, WALLS); if (steep(f)) return f.point; } return null; });
    if (feet[0] || feet[1]) return { hook: hook.target, n, feet };
  }
  return none;
}
// A long, tall, flat wall in this town, for the gym and the tests (not the gate, which has beams across it): a point at its foot, the way out from it, and the way along it.
export function plainWall(city, half = 9, tall = 13, ways = [V(1, 0, 0), V(-1, 0, 0), V(0, 0, 1), V(0, 0, -1)]) {
  for (const n of city.nodes.filter((n) => Math.abs(n.z) < 170)) for (const out of ways) {
    const along = rightOf(out), into = out.clone().negate(), far = (s, y) => { const h = city.world.raycast(V(n.x, y, n.z).addScaledVector(along, s), into, 22, OBSTACLE); return h && Math.abs(h.normal.dot(out)) > 0.99 ? h.dist : -1; }, d = far(0, 3); if (d < 6) continue;
    if ([-1, -0.5, 0.5, 1].every((s) => [1.2, tall / 2, tall].every((y) => Math.abs(far(s * half, y) - d) < 0.15))) return { foot: V(n.x, 0, n.z).addScaledVector(into, d), out, along };
  }
  return null;
}
// On a giant you go where the part under your feet goes.
function ride(p, w, { giant, bone }) { w.on = giant ? { giant, bone, spot: giant.toLocal(bone, p.pos), from: p.pos.clone() } : null; }
const fling = (p, w) => { if (w.drift) p.vel.add(w.drift.clone().clampLength(0, R.body.fling)); }; // you leave with the speed it had
function carry(p, w) {
  const o = w.on; w.drift = null; if (!o || o.giant.dead) return;
  const by = o.giant.toWorld(o.bone, o.spot).sub(o.from); if (by.length() > R.body.throw * TICK) { w.on = null; return; } // it moved too fast to hold on to
  p.pos.add(by); w.drift = by.divideScalar(TICK);
}
// How much of a climb a run is, for the camera: 0 along the wall, 1 nearly straight up it.
export const steepRun = (w) => (w ? (w.way ? smooth(ratio(w.way.y, 0.4, 0.95)) : +(w.kind === 'up')) : 0);
// How much the picture should tip: toward 1 with the wall on your right, -1 on your left.
export const wallLean = (p) => { const w = p.wallRun; return w ? w.side * clamp01(w.t / 0.15) * (1 - steepRun(w)) : 0; };
