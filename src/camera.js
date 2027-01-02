// The chase camera: over the right shoulder, further back and wider the faster you go.
import { V, UP, clamp, clamp01, lerp, lerpPerFrame, ratio, rightOf, dir, flat, THREE } from './math.js';
import { TICK, CAMERA, SPEED, LIMIT } from './config.js';
import { wallLean, steepRun } from './wallrun.js';
import { SOLID, HOOKABLE, OBSTACLE, GIANT, closestOnSegment, rayCapsule, rayConvex } from './world.js';

// The camera is a small ball on an arm behind her, like a spring arm in other games. It is never inside anything solid. Big things that stand still
// shorten the arm once they've hidden her for a moment, so flying past a corner changes nothing. So does a giant, after a little longer. Thin things may pass in between.
// Where only its edge touches something, it moves over a little instead. Nothing ever turns see-through. How big something is goes by the middle one of its three sides: a post is thin, a wall or a house isn't. Boughs taper.
const ARM = { king: 27, ball: 0.3, least: 0.35, big: 3.6, wait: 0.25, thin: 0.5, giant: 0.45, body: 0.5, ahead: [0.1, 0.2, 0.3], in: 0.28, out: 0.045, aside: 1.4, over: 0.35, lift: 0.3, short: 2, nudge: 0.35, open: [1.3, 0.6, 0.3], head: 0.62, wide: 17, climb: 4.8, see: [0.7, 0.1, -0.4] };
const ROUND = { own: 0.35, time: 0.6, in: 0.15, pull: 0.16 }; // turning it more than `own` radians yourself stops it, and it goes on `time` seconds after she lets go
const across = (c) => { const k = c.taper ? 0.33 : 1; return c.across ??= [(c.w ?? c.max.x - c.min.x) * k, (c.d ?? c.max.z - c.min.z) * k, c.max.y - c.min.y].sort((a, b) => a - b)[1]; };
const slim = (c) => across(c) < ARM.big;

const NONE = [];
export class ChaseCamera {
  constructor(world) { this.solid = world; this.world = Object.create(world); this.yaw = 0; this.pitch = 0; this.reset(V()); }
  reset(pos, yaw = 0, pitch = -0.2) { this.yaw = this.aimYaw = yaw; this.pitch = this.aimPitch = pitch; this.trail = pos.clone(); this.past = []; this.now = { lag: V(), slide: 0, dist: CAMERA.near, fov: CAMERA.fov, roll: 0, low: 0, aside: V(), lift: 0, held: 1, over: V() }; this.hid = 0; this.was = this.now; this.dist = CAMERA.near; this.fov = CAMERA.fov; this.shake = 0; this.kick = 0; this.spring = { v: V(), at: V(), wide: 0, open: 0 }; this.eye = this.lastLook = null; this.position = pos.clone(); this.target = pos.clone(); }
  // The mouse turns the aim one physics step at a time. The picture adds whatever moved since, so it never waits.
  turn(dx, dy) { [this.aimYaw, this.aimPitch] = this.turned(dx, dy); this.peek(0, 0); return this.look; }
  // In a staged scene it comes round to where the scene looks, about as fast as a hand on the mouse.
  comeTo(look) { const yaw = Math.atan2(-look.x, -look.z) - this.aimYaw; this.aimYaw += Math.atan2(Math.sin(yaw), Math.cos(yaw)) * 0.2; this.aimPitch += (Math.asin(clamp(look.y, -1, 1)) - this.aimPitch) * 0.2; this.peek(0, 0); }
  peek(dx, dy) { [this.yaw, this.pitch] = this.turned(dx, dy); }
  turned(dx, dy) { const m = THREE.MathUtils.degToRad(CAMERA.pitchMax); return [this.aimYaw - dx, clamp(this.aimPitch - dy, -m, m)]; }
  get look() { return this.pointing(this.yaw, this.pitch); }
  pointing(yaw, pitch) { const c = Math.cos(pitch); return V(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c); }
  // Swung round on her hook along a wall, she'd come running back at the camera. So it comes round with her, by way of facing the wall, and stops as soon as you turn it yourself.
  round(p) {
    const w = p.wallRun, r = this.turnsBack; if (w && (w.swing || w.turned) && !this.calm) { if (!r || r.w !== w) this.turnsBack = { w, on: true, by: 0, was: this.aimYaw }; else { r.on = true; r.left = undefined; } } else if (r) r.on = false; const o = this.turnsBack; if (!o) return;
    const own = this.aimYaw - o.was; o.by += Math.abs(own); if (!w || w !== o.w || !w.way || !o.on && (o.left = (o.left ?? ROUND.time) - TICK) < 0) { this.turnsBack = null; return; } o.was = this.aimYaw; if (o.by > ROUND.own) return;
    const at = flat(w.way).addScaledVector(w.n, -ROUND.in - Math.abs(w.way.y)), off = Math.atan2(-at.x, -at.z) - this.aimYaw, by = Math.atan2(Math.sin(off), Math.cos(off)) * ROUND.pull; this.aimYaw += by; this.yaw += by; o.was = this.aimYaw;
  }
  // Frozen, she falls and shatters whatever you were looking at, so the view comes down to where you can watch it.
  watch(p) { if (!p.frozen || p.iced) return; const by = (-0.3 - this.aimPitch) * 0.07; this.aimPitch += by; this.pitch += by; }
  punch(k) { this.kick = Math.max(this.kick, k); } // a touch of zoom on a hit
  // Her axes go through a neck: the picture is dragged the way they went, tips with it, and shakes.
  hit(p, { zoom, yank, shake }) { this.punch(zoom); if (this.calm) return; const a = p.slice.tilt, right = V(1, 0, 0).applyQuaternion(p.rot).setY(0).normalize(); this.spring.v.copy(right.multiplyScalar(-(p.slashSide || 1) * Math.cos(a)).add(V(0, Math.sin(a), 0))).multiplyScalar(yank); this.spring.at.addScaledVector(this.spring.v, 0.15); /* already moving on the first picture */ this.jolt(shake); }
  // A burst throws you out ahead of the camera. It springs back within a third of a second, only in the picture, so your aim never moves.
  burst(d) { if (this.calm) return; this.spring.v.copy(d).multiplyScalar(-1); this.spring.wide = 1; }
  // A punchy jump is a burst too, as hard as it says: left behind and wide, never zooming in, which would swallow the speed.
  leap(d, k = 1) { if (this.calm) return; this.burst(d); this.spring.v.multiplyScalar(k); this.spring.wide = k; this.jolt(k); }
  slam(k) { if (this.calm) return; this.spring.v.set(0, -k, 0); this.jolt(1.1 * k); } // a heavy landing drops the picture with you, and it comes back up
  jolt(k) { if (this.calm) return; this.shake = Math.max(this.shake, k); }
  base(pos, look) { const right = rightOf(dir(flat(look))), up = right.clone().cross(look); return { right, base: pos.clone().addScaledVector(up, CAMERA.offsetY).addScaledVector(right, CAMERA.offsetX) }; }
  // Hangs where it would by now if she had been going the way she is for a second, for a clip that starts in the middle of a flight.
  settle(player) {
    const { yaw, pitch } = this, n = 50; for (let i = n; i >= 0; i--) { const back = i * TICK, was = Object.create(player, { pos: { value: player.pos.clone().addScaledVector(player.vel, -back) }, frozen: { value: null }, wallRun: { value: player.grounded ? null : player.wallRun } }); this.tick(was, this.pointing(yaw, pitch)); } this.yaw = this.aimYaw = yaw; this.pitch = this.aimPitch = pitch; this.was = this.now;
  }
  // Moves the camera along with one physics step. Aiming goes by where it is here, never by when the screen draws.
  tick(player, look = this.look) {
    const { convexes = NONE, eaves = NONE } = this.solid; if (this.from !== convexes || this.eaves !== eaves) { this.from = convexes; this.eaves = eaves; this.world.convexes = [...convexes, ...eaves]; } // the roofs' edges are only in its way, not in hers
    this.round(player); this.watch(player); const turning = this.lastLook ? look.clone().sub(this.lastLook) : V(); this.lastLook = look.clone();
    const pos = player.pos, dt = TICK, { right, base } = this.base(pos, look), was = this.was = this.now, now = this.now = { ...was };
    // In the air the camera hangs a little toward where you were over half a second ago, so gassing hard
    // carries you out ahead of it. On the ground it catches up.
    const past = this.past, last = past[past.length - 1], n = Math.round(CAMERA.trail / dt);
    if (last && last.distanceTo(base) > 6.8) { past.length = 0; this.trail.copy(base); } // moved without flying
    past.push(base.clone()); while (past.length > n + 1) past.shift();
    this.trail.lerp(player.grounded ? base : past[0], lerpPerFrame(0.1, dt, 50));
    now.lag = this.trail.clone().sub(base).multiplyScalar(0.1);
    const mask = this.mask = player.grabbed || player.dead ? SOLID : HOOKABLE;
    // Slide in from the shoulder when a wall is close on that side.
    const side = this.world.raycast(V(pos.x, base.y, pos.z), right, 1.1, mask), want = side ? Math.max(0, 1.1 - side.dist) : 0;
    now.slide = lerp(was.slide, want, lerpPerFrame(want > was.slide ? 0.3 : 0.05, dt)); base.addScaledVector(right, -Math.min(now.slide, 0.75));
    // On a wall run it moves to the open side and up a bit, so she isn't where you aim the jump. 
    const w = player.wallRun && steepRun(player.wallRun) < 1 ? player.wallRun : player.skim && player.skim.kind === 'side' ? player.skim : null;
    now.over = was.over.clone().lerp(w ? V(w.side * (w.heading.dot(look) < 0 ? -1 : 1) > 0 ? -ARM.open[0] - 0.55 + Math.min(now.slide, 0.55) : ARM.open[1], ARM.open[2], 0).multiplyScalar(w === player.wallRun ? 1 - steepRun(w) : 1) : V(), lerpPerFrame(0.1, dt)); base.addScaledVector(right, now.over.x).addScaledVector(UP, now.over.y);
    const climbs = steepRun(player.wallRun), running = !!player.wallRun && !player.grabbed; now.rising = lerp(was.rising || 0, climbs, lerpPerFrame(0.12, dt)); // running up a wall it keeps up with her and stays back
    if (running) { now.lag.y *= 1 - 0.85 * now.rising; const by = now.lag.dot(look); if (by > 0) now.lag.addScaledVector(look, -by); }
    const l = now.lag.length(), wall = l > 0.3 && this.world.raycast(base, dir(now.lag), l + 0.2, mask, slim); // never through a wall
    now.held = lerp(was.held, wall ? Math.max(0, wall.dist - 0.2) / l : 1, lerpPerFrame(wall ? 0.3 : 0.06, dt)); now.lag.multiplyScalar(now.held);
    const target = base.clone().add(now.lag);
    const s = player.speedXZ + Math.abs(player.vel.y) * 0.5, run = SPEED.run, max = LIMIT.reel, far = CAMERA.far, near = CAMERA.near;
    let d = s < run ? near : s < max / 3 ? near + (0.75 * far - near) * (s - run) / (max / 3 - run) : 0.75 * far + 0.75 * far / max * (s - max / 3);
    const gone = player.dead && player.eater; if (gone) d = ARM.king; /* down Beli's throat: all of his head in the picture, not the inside of it */ else if (player.grabbed) d = 6.5; else if (player.wallRun || player.flip || player.vault || player.grounded && player.sliding) d *= 0.72; /* close enough to see it */ if (running) d = lerp(d, Math.max(d, ARM.climb), now.rising);
    now.fov = lerp(was.fov, CAMERA.fov + CAMERA.fovExtra * clamp01((player.speed - run) / (max / 2 + run)), lerpPerFrame(0.08, dt));
    // It tips away from a wall you run along, sinks as you slide on your knees, and opens up a little for both.
    const lean = this.calm ? 0 : wallLean(player); now.roll = lerp(was.roll, lean * 0.12, lerpPerFrame(0.09, dt)); now.low = lerp(was.low, player.grounded && player.sliding && was.aside.y < 0.2 ? 0.45 : 0, lerpPerFrame(0.12, dt)); target.y -= now.low; if (!this.calm && (lean || player.sliding && player.grounded)) now.fov = Math.min(CAMERA.fov + CAMERA.fovExtra + 4, now.fov + 0.35);
    // Pulls in quickly and drifts back out, so it doesn't pump along a row of houses.
    const back = look.clone().negate(), wall2 = this.behind(target, back, d), graze = wall2 ? -back.dot(wall2.normal) : 1; // a wall she runs along: out from it instead of closer
    const aside = V(), up2 = wall2 && wall2.normal.y > 0.3, below = up2 && player.sliding && player.vel.y < -3; // over a roof it goes up instead. Sliding down the far side, with the roof right behind her, the picture opens up as well, or she'd be under its bottom edge
    now.down = lerp(was.down || 0, below ? 1 : 0, lerpPerFrame(below ? 0.2 : 0.05, dt)); if (wall2 && graze < 0.8 && wall2.normal.y > -0.3) { const n = up2 ? UP : wall2.normal, need = Math.min(up2 ? ARM.over : ARM.aside, (d - wall2.dist) * graze / (up2 ? n.dot(wall2.normal) : 1) + 0.4), hit = this.world.raycast(target, n, need + 0.4, mask); aside.copy(n).multiplyScalar(hit ? Math.max(0, hit.dist - 0.4) : need); }
    now.aside = was.aside.clone().lerp(aside, lerpPerFrame(aside.lengthSq() > was.aside.lengthSq() ? (below ? 0.45 : 0.16) : 0.05, dt)); target.add(now.aside);
    const hidden = this.behind(target, back, d); this.hid = hidden ? Math.min(ARM.wait + 0.1, this.hid + dt) : Math.max(0, this.hid - 2 * dt);
    let room = this.openTo(target, back, d); if (this.hid >= ARM.wait && hidden) room = Math.min(room, Math.max(ARM.least, hidden.dist - ARM.ball));
    this.front = false; const thin = this.thinBehind(player.pos, target, back, this.openTo(target, back, d)); this.veiled = thin === null ? Math.max(0, (this.veiled || 0) - 2 * dt) : Math.min(ARM.thin + 0.1, (this.veiled || 0) + dt); this.front = this.veiled >= ARM.thin && thin !== null; if (this.front) room = Math.min(room, Math.max(ARM.least, thin - ARM.ball)); // even a post, once she has stayed behind it
    const giant = gone ? null : this.giantBehind(player.pos, target, back, d); this.big = giant === null ? Math.max(0, (this.big || 0) - 2 * dt) : Math.min(ARM.giant + 0.1, (this.big || 0) + dt); if (this.big >= ARM.giant && giant !== null) room = Math.min(room, Math.max(ARM.least, giant - ARM.ball));
    let soon = room; if (!player.grabbed) for (const t of ARM.ahead) soon = Math.min(soon, lerp(this.openTo(target.clone().addScaledVector(player.vel, t), dir(back.clone().addScaledVector(turning, -t / TICK * 0.5)), d, false), d, t)); // starts in before it has to
    const eased = lerp(was.dist, soon, lerpPerFrame(soon < was.dist ? ARM.in : gone ? 0.16 : player.dash ? 0.035 : was.aside.y > 0.2 ? 0.14 : ARM.out, dt)); now.dist = this.openTo(target, back, eased);
    // Very close, it rises a little, so she stays low in the picture and off the crosshair.
    const up = clamp01((ARM.short - now.dist) / (ARM.short - ARM.least)) * Math.max(0, ARM.lift - now.aside.y), roof = up > 0.01 && this.world.raycast(target.clone().addScaledVector(back, now.dist), UP, up + ARM.ball, mask);
    now.lift = lerp(was.lift, roof ? Math.max(0, roof.dist - ARM.ball) : up, lerpPerFrame(0.12, dt)); if (roof) now.lift = Math.min(now.lift, Math.max(0, roof.dist - ARM.ball));
    this.eye = this.place(player, target, look, now.dist, now.lift);
  }
  // The first big, still thing between her and the end of the arm.
  // The wolf never pushes the camera in: he's too quick, and he turns see-through right in front of it.
  behind(target, back, dist) { return this.world.raycast(target, back, dist + ARM.ball, OBSTACLE, slim); }
  // How far along the arm something thin hides all of her, head to hips, or null.
  thinBehind(at, target, back, dist) {
    const end = target.clone().addScaledVector(back, dist); let near = null; for (const y of ARM.see) { const from = at.clone().setY(at.y + y), way = end.clone().sub(from), l = way.length(), h = this.world.raycast(from, way.divideScalar(l), l, OBSTACLE); if (!h) return null; near = Math.min(near ?? dist, h.dist * dist / l); } return near;
  }
  // How far along the arm a giant stands between it and her, or null. The arm starts over her shoulder, so he's looked for from there and from her chest.
  giantBehind(at, target, back, dist) {
    const chest = at.clone().setY(at.y + 0.3), way = target.clone().addScaledVector(back, dist).sub(chest), l = way.length(); way.divideScalar(l); let near = null; if (this.mask & GIANT) for (const g of this.world.giants) if (!g.dead && !g.beast && Math.hypot(g.pos.x - target.x, g.pos.z - target.z) < 14 * (g.size || 1)) for (const s of g.capsules()) { if (s.r < ARM.body) continue; const t = rayCapsule(target, back, dist, s.a, s.b, s.r), u = rayCapsule(chest, way, l, s.a, s.b, s.r); if (t !== null && t > 0) near = Math.min(near ?? dist, t); if (u !== null && u > 0) near = Math.min(near ?? dist, u * dist / l); }
    if (this.mask & GIANT) for (const b of this.world.decks || NONE) { const t = rayConvex(target, back, dist, b), u = rayConvex(chest, way, l, b); if (t) near = Math.min(near ?? dist, t.dist); if (u) near = Math.min(near ?? dist, u.dist * dist / l); } // his helmet and shoulders stand out from that
    return near;
  }
  // The boxes round a giant's head, shoulders and chest that a ball touches, how deep, and which way out.
  boxes(at, r, hit) { if (this.mask & GIANT) for (const b of this.world.decks || NONE) { let best = -Infinity, n = null; for (const q of b.planes) { const s = q.n.dot(at) - q.d; if (s > best) { best = s; n = q.n; } if (s > r) break; } if (best < r) hit(n, r - best, b); } }
  // The furthest the ball can sit, no further than `dist`, without being in anything. A thin thing it ends up in may leave it just behind instead.
  openTo(target, back, dist, nudge = true) {
    const r = ARM.ball - 0.01, touching = (d) => { const at = target.clone().addScaledVector(back, d), all = [];
      this.world.collideSphere(at, r, (n, deep, c) => { if (c && c.planes) all.push(c); }); this.boxes(at, r, (n, deep, b) => all.push(b));
      if (this.mask & GIANT) for (const g of this.world.giants) if (!g.dead && !g.beast && Math.hypot(g.pos.x - at.x, g.pos.z - at.z) < 14 * (g.size || 1)) for (const s of g.capsules()) if (at.distanceTo(closestOnSegment(at, s.a, s.b)) < s.r + r) all.push(s);
      return all; };
    for (let n = 0; n < 6 && dist > ARM.least; n++) {
      const all = touching(dist); if (!all.length || nudge && this.nudged(target.clone().addScaledVector(back, dist))) break; let to = dist;
      if (!this.front && all.length === 1 && all[0].planes && !all[0].giant && slim(all[0])) { const from = dist + 2.2, h = rayConvex(target.clone().addScaledVector(back, from), back.clone().negate(), 2.2, all[0]), past = h ? from - h.dist + ARM.ball / Math.max(0.3, back.dot(h.normal)) : dist + 0.3; if (past - dist < 2 && !touching(past).length) return past; }
      for (const c of all) if (c.planes) { const h = rayConvex(target, back, dist + ARM.ball, c); to = Math.min(to, h ? h.dist - ARM.ball / Math.max(0.3, -back.dot(h.normal)) : dist - 0.3); } else { const t = rayCapsule(target, back, dist + 1, c.a, c.b, c.r + ARM.ball); to = Math.min(to, t === null ? dist - 0.3 : t - 0.02); }
      dist = Math.max(ARM.least, Math.min(to, dist - 0.02));
    }
    return Math.max(ARM.least, dist);
  }
  // That spot, moved out of whatever its edge is in, or null if it would have to go too far.
  nudged(at) {
    const p = at.clone(), r = ARM.ball - 0.01, out = () => { let n = 0; const off = (v, deep) => { if (deep > 1e-4) { p.addScaledVector(v, deep + 0.002); n++; } }; this.world.collideSphere(p, r, off); this.boxes(p, r, off);
      if (this.mask & GIANT) for (const g of this.world.giants) if (!g.dead && !g.beast && Math.hypot(g.pos.x - p.x, g.pos.z - p.z) < 14 * (g.size || 1)) for (const s of g.capsules()) { const v = p.clone().sub(closestOnSegment(p, s.a, s.b)), l = v.length(); if (l < s.r + r - 1e-4 && l > 1e-4) { p.addScaledVector(v, (s.r + r - l + 0.002) / l); n++; } } return n; };
    for (let i = 0; i < 4; i++) if (!out()) return p.distanceTo(at) <= ARM.nudge ? p : null; return null;
  }
  place(player, target, look, dist, lift = 0, pos = player.pos) {
    const back = look.clone().negate(), at = target.clone().addScaledVector(back, dist); at.y = Math.max(0.3, at.y + lift);
    if (player.grabbed) for (const c of player.grabbed.giant.capsules()) { // stay outside the body that is holding you
      const q = closestOnSegment(at, c.a, c.b), n = at.clone().sub(q), l = n.length(); if (l < c.r + 0.7) at.addScaledVector(l > 0.01 ? n.divideScalar(l) : back, c.r + 0.7 - l);
    }
    const face = pos.clone().add(V(0, 0.6, 0)), d = at.distanceTo(face); if (d < ARM.head && d > 0.01) { const q = this.nudged(at.clone().sub(face).setLength(ARM.head).add(face)); if (q) return q; } // nor inside her head
    const p = this.nudged(at); return p || (lift > 0 ? this.place(player, target, look, dist, 0, pos) : this.beside(at, face));
  }
  // Her back flat against something, with no room behind her: up past her head instead, never into it.
  beside(at, face) {
    const p = at.clone(), r = ARM.ball - 0.01, n = V(); for (let i = 0; i < 12; i++) { let deep = 0; const out = (v, by) => { if (by > 1e-4) { p.addScaledVector(v, by + 0.002); n.copy(v); deep = by; } }; this.world.collideSphere(p, r, out); this.boxes(p, r, out); const off = p.clone().sub(face), l = off.length(); if (!deep && l >= ARM.head - 0.02) break; if (l < ARM.head) { off.addScaledVector(n, -off.dot(n)); off.y = Math.abs(off.y) + 0.2; p.add(off.setLength(ARM.head - l + 0.02)); } } return p;
  }
  // The picture: between the last two steps, `part` of the way, looking where the mouse points right now.
  draw(player, pos, part, dt) {
    const bits = player.frozen && player.frozen.bits, t = this.tail = bits ? this.tail || { by: V(), k: 0 } : null; if (t) { const go = 1 - Math.exp(-5 * dt); t.by.lerp(bits.clone().sub(pos), go); t.k += (1 - t.k) * go; pos = pos.clone().add(t.by); } // it goes after what's left of her as that rolls away, and closer
    const look = this.look, { right, base } = this.base(pos, look), { was, now } = this, mix = (k) => lerp(was[k], now[k], part); base.y -= mix('low'); this.roll = mix('roll');
    this.target.copy(base).addScaledVector(was.lag.clone().lerp(now.lag, part), 1).addScaledVector(right, -Math.min(mix('slide'), 0.75)).add(was.aside.clone().lerp(now.aside, part)).addScaledVector(right, lerp(was.over.x, now.over.x, part)).addScaledVector(UP, lerp(was.over.y, now.over.y, part));
    this.fov = mix('fov') + ARM.wide * lerp(was.down || 0, now.down || 0, part); this.dist = this.openTo(this.target, look.clone().negate(), t ? lerp(mix('dist'), 5.6, t.k) : mix('dist')); this.position.copy(this.place(player, this.target, look, this.dist, mix('lift'), pos));
    this.kick *= Math.exp(-7 * dt); this.fov -= this.kick;
    const s = this.spring; if (s.wide > 0.001 || s.open > 0.001 || s.at.lengthSq() > 1e-6) { // each eases toward an impulse that is itself dying away
      const die = Math.exp(-9 * dt), go = 1 - Math.exp(-26 * dt); s.v.multiplyScalar(die); s.wide *= die; s.at.lerp(s.v, go); s.open = lerp(s.open, s.wide, go); this.fov += CAMERA.burst.fov * s.open; this.roll += CAMERA.burst.roll * s.at.dot(right);
      const off = right.clone().multiplyScalar(-0.45 * s.at.dot(right)).add(s.at).multiplyScalar(CAMERA.burst.back), l = off.length(), hit = l > 0.01 && this.world.raycast(this.position, dir(off), l + 0.3, this.mask ?? HOOKABLE, slim); if (hit) off.setLength(Math.max(0, hit.dist - 0.3)); const was = this.position.distanceTo(pos), to = this.position.clone().add(off), near = to.distanceTo(pos), least = Math.min(was, 2.7); this.position.copy(near < least ? to.sub(pos).setLength(least).add(pos) : to); // never pushed into you
    }
    this.shake = Math.max(0, this.shake - dt * 2.5);
    // Really fast, the picture rumbles a little. It only moves the picture, so your aim stays where it was, and a hit shakes over it.
    this.rush = lerp(this.rush || 0, this.calm || player.grabbed ? 0 : ratio(player.speed, ...CAMERA.rumble.from), 1 - Math.exp(-6 * dt));
    const shake = Math.max(this.shake, this.rush * CAMERA.rumble.most);
    if (shake > 0.001) { const t = performance.now() / 1000, a = shake * 0.12; this.position.addScaledVector(right, Math.sin(t * 71) * a).addScaledVector(UP, Math.sin(t * 83 + 1) * a); }
  }
  // A window taller than it's wide sees more up and down, so you still see enough to the sides.
  widen(fov, aspect) { const half = Math.tan(THREE.MathUtils.degToRad(CAMERA.sideways / 2)) / aspect; return Math.max(fov, Math.min(CAMERA.tallest, THREE.MathUtils.radToDeg(2 * Math.atan(half)) + fov - CAMERA.fov)); }
  apply(cam) { cam.position.copy(this.position); cam.rotation.set(this.pitch, this.yaw, this.roll || 0, 'YXZ'); const fov = this.widen(this.fov, cam.aspect); if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); } }
}
