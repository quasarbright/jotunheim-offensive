// The witch's rules. She spins into the sky over the town, gathers a star of ice between her hands and throws it, and it hunts you at one speed till it breaks on something solid or dies out.
// Mike: "just have constant projectile speed", "something is going for you, and then you make it hit a wall". Any slash sends it back at her: "straight at the witch, super seeking, super fast".
// She's no giant, but she's kept with them so a hook, a slash and the marks work on her the same way. All of her can be cut, and any slash kills her. Mike: "Witches should die in one hit." How she looks is in art/witch.js.
import { V, clamp01, dir } from './math.js';
import { Giant } from './giant.js';
import { closestOnSegment } from './world.js';
import { BEHIND, GRAVITY, HEX, HUNT, PARRY, TETHER, TICK } from './config.js';
import { follows } from './tether.js';
import { toward } from './swarm.js';

const S = HEX.size, LOW = 0.27 * S, TALL = 1.62 * S, THICK = 0.32 * S; // her body, from the hem of her gown to her eyes
// One step of the hunt: turns `vel` toward `goal` and moves `pos`. `clear(pos, way, far)` says what's in the way ({ dist, normal }), and it goes round that.
export function hunt(pos, vel, goal, age, dt, back = false, clear = null, pace = 1) {
  const speed = back ? HUNT.back.speed : HUNT.speed * pace, rate = (back ? HUNT.back.turn : HUNT.turn + HUNT.quick * Math.max(0, 1 - age / HUNT.fresh)) * dt; let want = dir(goal.clone().sub(pos)); const far = goal.distanceTo(pos), hit = clear && clear(pos, want, Math.min(far, speed * 0.35)); if (hit) want = dir(want.addScaledVector(hit.normal, 1.2).add(V(0, 0.8, 0)));
  const way = dir(vel), angle = way.angleTo(want); if (angle > 1e-4) way.lerp(want, Math.min(1, rate / angle)).normalize(); vel.copy(way.multiplyScalar(speed)); pos.addScaledVector(vel, dt); return pos;
}

// How wide her gown is at each height, in her own measure (she's 1.8 tall), from the hem up, as measured on what's drawn. test/friendly.test.js checks it.
export const GOWNS = { small: [[-0.95, 0.95], [-0.6, 0.78], [-0.2, 0.5], [0.4, 0.28], [0.8, 0.18], [1.3, 0.2], [1.8, 0.14]], glacier: [[-1.4, 0.87], [-0.6, 0.78], [0.2, 0.62], [0.6, 0.47], [0.9, 0.28], [1.2, 0.4], [1.45, 0.2], [1.8, 0.14]], sun: [[-0.65, 0.82], [-0.4, 0.63], [0, 0.47], [0.4, 0.27], [0.8, 0.16], [1.2, 0.2], [1.8, 0.17]], dead: [[-0.9, 0.56], [-0.2, 0.47], [0.4, 0.42], [0.8, 0.16], [1.8, 0.16]] };
export function inGown(t, rows, size, a, b, wide) {
  if (t.dead || t.buried) return false; const mid = t.out(V(0, 0.2 * size, 0)), far = 1.9 * size; if (closestOnSegment(mid, a, b).distanceTo(mid) > far) return false; const way = b.clone().sub(a), long = way.length(), on = long > 1e-6 ? mid.clone().sub(a).dot(way) / long : 0, from = Math.max(0, on - far), to = Math.min(long, on + far), n = Math.max(1, Math.ceil((to - from) / 0.7));
  for (let i = 0; i <= n; i++) { const q = t.in(a.clone().addScaledVector(way, long > 1e-6 ? (from + (to - from) * i / n) / long : 0)), y = q.y / size, k = rows.findIndex(([h]) => h >= y); if (k < 1) continue; const [[y0, r0], [y1, r1]] = [rows[k - 1], rows[k]]; if (Math.hypot(q.x, q.z) < (r0 + (r1 - r0) * (y - y0) / (y1 - y0)) * size + wide) return true; } return false;
}

export class Witch extends Giant {
  constructor(city, at, yaw = 0, rand = Math.random) {
    super(city, at, yaw, rand, false); this.perched = this.aloft = true; // up where no giant walks, so she never counts as one of those in the streets
    this.here = 0; this.time = 0; this.vel = V(); this.alert = 100; this.goal = null; this.away = HEX.hop; this.spell = null; this.returned = false; this.unseen = this.due = 0; this.heldOff = false; this.gather = 0; this.act = 'drift'; this.beat = 0; this.next('come', HEX.fade); this.shift();
  }
  refresh() { if (this.joints) this.shift(); else super.refresh(); }
  // Every joint a rule could ask for is somewhere on her.
  shift() {
    this.cos = Math.cos(this.yaw); this.sin = Math.sin(this.yaw); const at = (y, z = 0) => this.out(V(0, y, z)), J = this.joints; for (const k in J) J[k] = at(k.startsWith('eyes') || /^(mouth|jaw)/.test(k) ? 1.6 * S : /^(head)/.test(k) ? 1.8 * S : /^(neck)/.test(k) ? 1.42 * S : /^(knee|calf|heel|toe|ankle)/.test(k) ? 0.24 * S : /^pelvis/.test(k) ? 0.94 * S : 1.24 * S);
    this.shape = [{ bone: 'chest', a: at(LOW), b: at(TALL), r: THICK }];
  }
  // The spot on her nearest to you.
  point(part, from) { if (part !== 'neckSpot' && part !== 'body') return super.point(part); const { a, b } = this.shape[0]; if (!from) return a.clone().lerp(b, 0.5); const q = closestOnSegment(from, a, b), out = from.clone().sub(q), d = out.length(); return d > 0.4 ? q.addScaledVector(out, 0.4 / d) : from.clone(); }
  // Whether a line from `a` to `b` goes through her gown as it's drawn, which is far wider than what's solid. Only what flies at her counts there.
  skirted(a, b, wide = 0) { return inGown(this, GOWNS.small, S, a, b, wide); }
  capsules() { return this.buried || this.dead ? [] : this.shape; } // dead she's in pieces at once, so you fly on through them
  get buried() { return this.here < 0.2; } // not there yet, or gone: nothing to hit or hook
  get eyeOpen() { return false; }
  get whole() { return true; }
  get casting() { return !this.dead && (this.stage === 'gather' || this.stage === 'throw' || this.coming); }
  get coming() { return !this.dead && !!this.spell && !this.spell.back; }
  get stars() { return this.spell ? [this.spell] : []; } // the big glacier has several out at once (bigwitch.js)
  // The arrow on screen goes to the spell that's closest to her.
  // Where the star leaves her for `to`: from between her hands, or from her side when that's behind, under or over her, so it never flies out through her.
  leaves(to) { const from = this.held, { a, b, r } = this.shape[0], c = closestOnSegment(to, a, b), way = dir(to.clone().sub(c)), d = to.distanceTo(from), clear = [0.3, 0.6, 1, 1.6, 2.4, 3.5].filter((k) => k < d).every((k) => { const q = from.clone().lerp(to, k / d); return q.distanceTo(closestOnSegment(q, a, b)) > r; }); return clear ? from : c.addScaledVector(way, r + 0.5); }
  get held() { return this.out(V(0, 1.2 * S, -0.44 * S)); } // the star between her hands

  next(stage, time) { this.stage = stage; this.left = time; }
  tick(player, others, dt = TICK) {
    this.prevPos.copy(this.pos); this.prevYaw = this.yaw; this.t += dt; this.time += dt; this.contact = Math.max(0, this.contact - dt); this.bump = Math.max(0, this.bump - dt);
    if (this.dead) { this.deadFor += dt; if (this.deadFor > 4) this.gone = true; return; }
    const p = player && !player.dead ? player : null, hooked = !!p && p.hooks.some((h) => h.state === 'attached' && h.giant === this); this.prey = p;
    if (this.spell) this.fly(p, dt); this.float(p, dt); this.cast(p, hooked, dt); this.shift();
  }
  // She drifts, never fast, and turns to face you. A hook in her changes nothing for her: it only takes you to her. Mike: "the witch doesn't go towards you when you pull".
  float(p, dt) {
    if (p) { const v = p.pos.clone().sub(this.pos), off = Math.atan2(-v.x, -v.z) - this.yaw; this.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-dt * 4)); }
    if (this.by) return this.trails(dt); const want = V(); if (!this.goal || this.goal.distanceTo(this.pos) < 1) this.goal = this.pos.clone().add(V(this.rand() - 0.5, (this.rand() - 0.5) * 0.3, this.rand() - 0.5).multiplyScalar(18)); want.copy(dir(this.goal.clone().sub(this.pos))).multiplyScalar(HEX.drift);
    this.vel.lerp(want, 1 - Math.exp(-dt * 2.2)); this.pos.addScaledVector(this.vel, dt);
    Witch.fits(this.world, this.pos.clone(), (n, deep) => { this.vel.addScaledVector(n, Math.max(0, -this.vel.dot(n))); this.pos.addScaledVector(n, Math.min(deep, HEX.drift * dt)); this.goal = this.pos.clone().addScaledVector(n, 6); });
  }
  // One who was raised floats along with the queen who did it, and never turns up anywhere else. Mike: "That's also going to get weird if she's tethered to someone and they teleport".
  get stays() { return !!this.by; }
  trails(dt) { follows(this, TETHER.beside, dt); Witch.fits(this.world, this.pos.clone(), (n, deep) => { this.vel.addScaledVector(n, Math.max(0, -this.vel.dot(n))); this.pos.addScaledVector(n, Math.min(deep, 6 * dt)); }); }
  // Comes, waits, gathers, throws, and now and then goes slowly out of sight and turns up somewhere else.
  cast(p, hooked, dt) {
    this.left -= dt; this.away -= dt; this.gather = this.stage === 'gather' ? clamp01(1 - this.left / HEX.gather) : this.stage === 'throw' ? 1 : 0;
    if (this.stage === 'come') { this.here = clamp01(this.here + dt / HEX.fade); this.act = 'cross'; if (this.here >= 1) this.next('wait', HEX.first); }
    else if (this.stage === 'go') { this.here = clamp01(this.here - dt / HEX.fade); this.act = 'cross'; if (hooked) this.next('come', HEX.fade); /* held on to, she can't get away */ else if (this.here <= 0) this.hop(p); }
    else if (this.stage === 'wait') { this.act = this.spell?.back ? 'ward' : 'drift';
      if (!p || this.spell) this.left = Math.max(this.left, this.spell ? HEX.rest : 0.2); else if (!hooked && !this.stays && (this.away <= 0 || this.pos.distanceTo(p.pos) > HEX.far)) this.leave();
      else if (this.left <= 0) this.begins(p, hooked, dt);
    } else if (this.stage === 'gather') { this.act = this.left < HEX.throw ? 'draw' : 'hold'; if (!p) this.next('wait', HEX.rest); else if (this.left <= 0) { this.next('throw', HEX.throw); const at = this.leaves(p.pos); this.spell = { pos: at, was: at.clone(), vel: dir(p.pos.clone().sub(at)).multiplyScalar(HUNT.speed), age: 0, back: false, far: p.pos.distanceTo(at) }; this.beat = 0; this.emit('throw', { point: at.clone() }); } }
    else if (this.stage === 'throw') { this.act = this.left > HEX.throw - 0.2 ? 'throw' : 'thrown'; this.gather = 0; if (this.left <= 0) this.next('wait', HEX.rest); }
    else this.works(p);
  }
  // Her rest is over: she starts on her spell if you could see her do it, and goes elsewhere if you don't look her way for long.
  begins(p, hooked, dt) {
    const seen = BEHIND.on || !p.input?.look || dir(this.pos.clone().sub(p.pos)).dot(p.input.look) > HEX.view; this.unseen = seen ? 0 : (this.unseen || 0) + dt; this.due = seen ? (this.due || 0) + dt : 0;
    if (this.unseen > HEX.lost && !hooked && !this.stays) { this.unseen = 0; this.leave(); } else if (!seen || this.heldOff) {} else if (this.clear(p.pos)) { this.due = 0; this.starts(); } else this.left = 0.3;
  }
  starts() { this.next('gather', HEX.gather); this.emit('gather', { point: this.held }); }
  works() {} // what her sisters do instead (coven.js)
  leave() { this.next('go', HEX.fade); this.emit('fade', { point: this.point('chest') }); }
  clear(at) { return !this.world.blocked(this.held, at); }
  // Somewhere else in the sky: near enough to see, in the open, off the roofs, and with you in plain sight. `look`: rather where you're looking.
  static spot(world, rand, from, look = null) {
    let best = null, most = -Infinity; for (let i = 0; i < 24 || !best && i < 300; i++) {
      const a = rand() * 6.283, d = HEX.at[0] + rand() * (HEX.at[1] - HEX.at[0]), at = V(from.x + Math.sin(a) * d, HEX.up[0] + rand() * (HEX.up[1] - HEX.up[0]), from.z + Math.cos(a) * d), inside = at.clone(); if (world.bounds) world.bounds(inside, V()); if (!Witch.fits(world, inside)) continue; const under = world.raycast(inside, V(0, -1, 0), 60);
      let score = -inside.distanceTo(at) * 3; if (under && under.dist < 7) score -= 30; if (world.blocked(inside.clone().setY(inside.y + 2), from)) score -= 40; if (look) score += 12 * dir(inside.clone().sub(from)).dot(look); if (score > most) { most = score; best = inside; } }
    if (!best) { best = from.clone().setY(HEX.up[1]); while (!Witch.fits(world, best)) best.y += 4; } return best; // nowhere around: over your head, above everything
  }
  // Whether all of her, arms and gown too, fits there with room to spare. `touch` hears about everything too close: which way is out, and how far. Mike: "It's possible for the witch to teleport into the wall."
  static fits(world, at, touch = null) { let ok = true; for (const y of HEX.middles) world.collideSphere(at.clone().setY(at.y + y), HEX.room, (n, deep) => { ok = false; if (touch) touch(n, deep); }); return ok; }
  place(p) { return p ? Witch.spot(this.world, this.rand, p.pos, p.input?.look) : this.pos; }
  hop(p) { this.pos.copy(this.place(p)); this.prevPos.copy(this.pos); this.goal = null; this.vel.set(0, 0, 0); this.away = HEX.hop * (0.8 + 0.4 * this.rand()); this.next('come', HEX.fade); this.emit('appear', { point: this.point('chest') }); }

  // --- the spell -------------------------------------------------------------------------------
  fly(p, dt) {
    const s = this.spell; s.was.copy(s.pos); s.age += dt; if (!s.back && (!p || s.age > HUNT.life)) return this.fizzle();
    if (s.back && !s.goal) return this.straight(s, dt); const goal = s.back ? s.goal.giant.point(s.goal.part, s.pos) : p.pos, solid = (at, way, far) => this.world.raycast(at, way, far); if (s.met !== undefined) s.pos.lerp(p.pos.clone().addScaledVector(dir(s.was.clone().sub(p.pos)), PARRY.blade), Math.min(1, dt / Math.max(dt, s.met))); else hunt(s.pos, s.vel, s.back ? goal : toward(s, s.pos, goal, s.age), s.age, dt, s.back, s.back ? solid : null, s.pace);
    const step = s.pos.clone().sub(s.was), long = step.length(), hit = !s.back && s.met === undefined && long > 1e-6 && this.world.raycast(s.was, step.divideScalar(long), long + 0.2); if (hit) { s.pos.copy(hit.point); return this.fizzle(); } // it goes round nothing, so any wall or house between you is cover. Mike: "if ice tracker collides with a wall, it should break", "or any geo really". Sent back, it stops for nothing
    s.far = s.pos.distanceTo(goal); if (s.back) { if (s.age > PARRY.tires) s.pos.copy(goal); return; }
    if (this.stars.some((o) => o.rang && !o.back)) return; /* from here on only the "ting" counts, so nothing chimes over it */ this.beat -= dt; if (this.beat <= 0) { const k = clamp01(1 - s.far / Math.max(20, s.vel.length() * 1.6)); this.beat = 0.5 * (1 - k) ** 1.2 + 0.08; this.emit('seek', { k, point: s.pos.clone() }); }
  }
  // Sent back at nobody: it flies on till it meets something.
  straight(s, dt) { const way = dir(s.vel), hit = this.world.raycast(s.pos, way, HUNT.back.speed * dt); s.pos.addScaledVector(way, HUNT.back.speed * dt); if (hit || s.age > PARRY.gone) { if (hit) s.pos.copy(hit.point); this.fizzle(); } }
  fizzle() { const { pos } = this.spell; this.spell = null; this.emit('spellbreak', { point: pos.clone() }); }
  // How long till the spell gets to you, in seconds.
  static due(s, p) { const to = p.pos.clone().sub(s.pos), d = to.length(), closing = s.vel.clone().sub(p.vel).dot(to) / Math.max(d, 1e-3); return closing > 1 ? Math.max(0, d - HEX.hit) / closing : Infinity; }
  // How long till it gets to you if you go on as you are, or till it's nearest to you when it only comes within reach of your blades. Infinity if it does neither within `most` seconds. It turns after you, so this flies it on ahead to see.
  static reaches(s, p, most = 0.6) {
    if (s.far > PARRY.reach + (HUNT.speed + p.speed) * most) return Infinity; const pos = s.pos.clone(), vel = s.vel.clone(), at = p.pos.clone(), go = p.vel.clone(), falls = !p.grounded && !p.hooked && !p.wallRun; let near = s.far, when = 0;
    for (let t = TICK; t <= most; t += TICK) { if (falls) go.y -= GRAVITY * TICK; at.addScaledVector(go, TICK); hunt(pos, vel, toward(s, pos, at, s.age + t), s.age + t, TICK, false, null, s.pace); const d = pos.distanceTo(at); if (d < HEX.hit) return t; if (d < near) { near = d; when = t; } else if (near < PARRY.reach && d > near + 0.5) break; } return near < PARRY.reach && when < most - TICK ? when : Infinity;
  }
  // Flies it on for up to `most` seconds with her going on as she is, and tells `each` (time, how far off, where it is, where she is) till that says stop.
  static ahead(s, p, most, each) {
    const pos = s.pos.clone(), vel = s.vel.clone(), at = p.pos.clone(), go = p.vel.clone(), falls = !p.grounded && !p.hooked && !p.wallRun; for (let t = 0; t <= most; t += TICK) { if (t) { if (falls) go.y -= GRAVITY * TICK; at.addScaledVector(go, TICK); hunt(pos, vel, toward(s, pos, at, s.age + t), s.age + t, TICK, false, null, s.pace); } if (each(t, pos.distanceTo(at), pos, at)) return; }
  }
  // Whether it passed through her this step, counting how she moved too.
  touches(p) { const s = this.spell, a = s.was.clone().sub(p.prevPos), b = s.pos.clone().sub(p.pos); return this.coming && closestOnSegment(V(), a, b).length() < HEX.hit; }
  // Hit back: off along `way`, and after `goal` ({ giant, part }) if there is one.
  parry(way = dir(this.point('neckSpot').sub(this.spell.pos)), goal = null) { const s = this.spell; s.close = this.point('neckSpot').distanceTo(s.pos) < PARRY.close; s.back = true; s.age = 0; s.goal = goal; s.vel.copy(way).multiplyScalar(HUNT.back.speed); }

  // --- being cut -------------------------------------------------------------------------------
  settle() {}
  stop() {}
  clang() { if (this.dead || ['come', 'go', 'wait'].includes(this.stage)) return false; this.stop(); this.gather = 0; this.next('wait', HEX.rest); return true; } // rung while the drum protects her: her spell is off
  hurtHand() {} hurtKnee() { return false; }
  kill() { this.dead = true; this.spell = null; this.gather = 0; this.go('dead'); this.emit('death'); }
}
