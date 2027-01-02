// Pines you can chop down: which one a slice reaches, how it falls, and what's left standing. No drawing here.
// A tree is only ever cut by a swing that isn't cutting a giant. It leans the way she cut, picks up speed, and comes down on the
// snow or against whatever is in its way. Against a house it leans there, and on a slope it slides, slowly, until it rests or drops off
// the edge. A giant it touches is not hurt: the tree goes to pieces on it. A giant's hand, foot or body going fast knocks one over too.
import { V, UP, THREE, clamp, clamp01, dir, flat, rightOf } from './math.js';
import { SLASH, TICK, TREE } from './config.js';
import { prism, closestOnSegment } from './world.js';
import { offStreet } from './layout.js';

export const trunkRadius = (h) => 0.021 * h, trunkTop = (h) => 0.13 * h; // under the lowest boughs
const FLAT = Math.PI / 2, deg = THREE.MathUtils.degToRad;
// The solid shape of planes and corners, for things that aren't upright.
const solid = (planes, corners) => ({ kind: 'pine', planes, min: corners.reduce((a, c) => a.min(c), V(1e9, 1e9, 1e9)), max: corners.reduce((a, c) => a.max(c), V(-1e9, -1e9, -1e9)) });
// Where the line from a to b goes into this shape, grown by r, as a share of the way. Null if it never does.
const enters = (c, a, b, r) => { let from = 0, to = 1; for (const { n, d } of c.planes) { const s = n.dot(a) - d - r, e = n.dot(b) - d - r; if (s > 0 && e > 0) return null; if (s > 0) from = Math.max(from, s / (s - e)); else if (e > 0) to = Math.min(to, s / (s - e)); if (from > to) return null; } return from; };
const turned = (way, by) => way.clone().applyAxisAngle(UP, by);
const inside = (c, p, r = 0) => c.planes.every((q) => q.n.dot(p) - q.d < r);

// Everything about a fallen tree's place follows from how far it has tipped.
export function lying(t, th = t.th) {
  const down = t.stop < FLAT ? 0 : clamp01((th - 0.9) / (FLAT - 0.9)) ** 2, foot = V(t.c.x, t.cut + (t.rest - t.cut) * down, t.c.z).addScaledVector(t.way, 1.3 * down); // the butt slides off its stump as it comes down
  return { foot, along: t.way.clone().multiplyScalar(Math.sin(th)).add(V(0, Math.cos(th), 0)), long: t.c.h - t.cut };
}
const spine = (t, th) => { const { foot, along, long } = lying(t, th); return (s) => foot.clone().addScaledVector(along, long * s); };

export class Trees {
  constructor(city) { this.city = city; this.world = city.world; this.reset(); }
  reset() {
    const w = this.world, pines = this.city.pines; w.whole ??= w.convexes; w.convexes = w.whole; w.trees = this;
    w.trunks = pines.map((c) => ({ x: c.x, z: c.z, r: trunkRadius(c.h), top: trunkTop(c.h) })); this.cut = []; this.passed = null; this.were = new Map(); this.shook = new Map(); this.careless = false; // cut: every tree a blade has touched. careless: it doesn't look out for giants, for the gym
  }
  of(i) { return this.cut.find((t) => t.i === i); }
  standing(i) { return !this.of(i); }

  // The nearest trunk a swing would reach along this step, out ahead of you and with your arms low enough to get under the boughs.
  near(p, reach = TREE.reach * p.reach) {
    let best = null, low = 1e9; const look = p.input ? dir(flat(p.input.look)) : dir(flat(p.forward));
    this.city.pines.forEach((c, i) => {
      if (Math.abs(c.x - p.pos.x) > 14 || Math.abs(c.z - p.pos.z) > 14 || !this.standing(i)) return;
      const q = closestOnSegment(V(c.x, 0, c.z), flat(p.prevPos), flat(p.pos)), d = Math.hypot(c.x - q.x, c.z - q.z) - trunkRadius(c.h), to = dir(V(c.x - p.prevPos.x, 0, c.z - p.prevPos.z));
      if (d < Math.min(low, reach) && Math.min(p.pos.y, p.prevPos.y) - TREE.under < trunkTop(c.h) && to.dot(look) > -0.25) { low = d; best = { i, c, dist: d, point: V(c.x, this.height(c, p), c.z) }; }
    });
    return best;
  }
  height(c, p) { return clamp(p.pos.y + 0.25, TREE.low, Math.max(TREE.low, 0.115 * c.h)); }

  // After the giants have had their pick of this swing. What it reaches is settled at once and breaks when the blades get there, like every cut.
  swing(game) {
    const p = game.player, s = game.swing; if (p.grabbed || p.dead) return;
    const near = this.near(p); if (near) this.passed = { near, at: game.time };
    if (!p.attacking || !s) return;
    if (!s.wood) { if (s.hit || s.sure) return; const late = this.passed && game.time - this.passed.at <= SLASH.late + p.waited + 0.025 && this.standing(this.passed.near.i) && p.slash < 0.03 && this.passed.near; s.wood = near || late || null; if (!s.wood) return; p.aimSlice(s.wood.point); }
    if (p.slash < SLASH.lands - 1e-6 || s.chopped) return; s.chopped = true; this.hit(game, s.wood);
  }
  hit(game, { i, c, point }, big = false) {
    const p = game.player; if (!this.standing(i)) return;
    const away = dir(flat(point).sub(flat(p.pos))), out = away.lengthSq() ? away : dir(flat(p.forward)), across = rightOf(dir(flat(p.input ? p.input.look : p.forward))).multiplyScalar(-(p.slashSide || 1) * Math.cos(p.slice.tilt));
    const way = dir(out.clone().multiplyScalar(0.8).addScaledVector(across, 0.6)); // on past her, and the way the blades went
    const t = { i, c, cut: point.y, way }; this.cut.push(t);
    const at = point.clone().addScaledVector(out, -trunkRadius(c.h));
    game.emit('treehit', { tree: t, point: at, dir: way.clone(), big }); this.fell(game, t, way);
  }
  // A giant striking or falling takes a tree with it, the way that part of it was going. One walking by only brushes the boughs.
  knocks(game) {
    for (const g of game.giants) {
      const now = g.capsules().map((c) => [c.a.clone(), c.b.clone().lerp(c.a, 0.5), c.b.clone()]), was = this.were.get(g); this.were.set(g, now);
      if (!was || !(g.attack || g.dead || g.king || g.state === 'fall')) continue; const least = g.king && !g.dead ? TREE.knock.shake : g.dead ? TREE.knock.fall : TREE.knock.hit; // Beli walks right through them
      this.city.pines.forEach((c, i) => {
        if (Math.abs(c.x - g.pos.x) > 18 * (g.size || 1) || Math.abs(c.z - g.pos.z) > 18 * (g.size || 1) || !this.standing(i)) return;
        for (const [k, part] of now.entries()) for (const [j, p] of part.entries()) {
          if (p.y > c.h * 0.8) continue; const v = flat(p.clone().sub(was[k][j])).divideScalar(TICK), to = V(c.x - p.x, 0, c.z - p.z);
          if (v.length() < TREE.knock.shake || to.length() > g.capsules()[k].r + trunkRadius(c.h) * (1 - p.y / c.h) + 0.35 || v.dot(to) < 0) continue;
          if (v.length() < least) { this.shake(game, i, dir(v)); return; } // too slow to break it
          const way = dir(v), t = { i, c, cut: TREE.low, way, by: g }; this.cut.push(t);
          game.emit('treehit', { tree: t, point: V(c.x, Math.max(TREE.low, Math.min(p.y, 0.12 * c.h)), c.z).addScaledVector(way, -trunkRadius(c.h)), dir: way.clone(), big: true, by: g }); this.fell(game, t, way); t.w = TREE.knock.push; return;
        }
      });
    }
    for (const g of this.were.keys()) if (!game.giants.includes(g)) this.were.delete(g);
  }

  // The laser goes through whatever pines stand in it, and takes them down the way it's going. They still hide you from him until then. Mike: "the laser guy's laser should take trees down and go through them. but not for visual detection".
  burns(game) {
    for (const g of game.giants) { const lines = g.perched && !g.aloft && g.end && g.fire >= TREE.burn.from ? [[g.source, g.end], ...(g.back ? [[g.back.from, g.back.to]] : [])] : [];
      for (const [a, b] of lines) this.through(game, a, b, TREE.burn.wide, { by: g, burnt: true }); }
  }
  // Whatever goes along this line takes every pine on it down the way it's going: his beam, or an ice ball she sent back.
  through(game, a, b, wide, { by, burnt = false }) {
      this.city.pines.forEach((c, i) => {
        if (!this.standing(i)) return; const at = enters(c, a, b, wide); if (at === null) return;
        const p = a.clone().lerp(b, at), away = dir(flat(b.clone().sub(a))), t = { i, c, cut: clamp(p.y, TREE.low, 0.115 * c.h), way: away.lengthSq() ? away : V(1, 0, 0), by }; this.cut.push(t);
        game.emit('treehit', { tree: t, point: p, dir: t.way.clone(), big: true, by, ...(burnt ? { burnt } : {}) }); this.fell(game, t, t.way); t.w = TREE.knock.push;
      });
  }

  // Struck, but still standing: it trembles, and its snow comes down.
  shake(game, i, way) { if (game.time - (this.shook.get(i) ?? -9) < 1) return; this.shook.set(i, game.time); const c = this.city.pines[i]; game.emit('treeshakes', { i, c, point: V(c.x, 0.4 * c.h, c.z), dir: way }); }
  // The ones it hits on its way down.
  sweeps(game, t) {
    const at = spine(t), pts = [0.35, 0.6, 0.85, 1].map(at);
    this.city.pines.forEach((c, i) => { if (Math.abs(c.x - t.c.x) > t.c.h + 4 || Math.abs(c.z - t.c.z) > t.c.h + 4 || !this.standing(i) || (t.swept ||= new Set()).has(i)) return;
      if (pts.some((p) => p.y < c.h * 0.95 && Math.hypot(p.x - c.x, p.z - c.z) < 0.16 * (c.h - p.y) + 0.5)) { t.swept.add(i); this.shake(game, i, t.way.clone()); } });
  }

  // --- coming down ---------------------------------------------------------------------------------
  fell(game, t, way) {
    const w = this.world, own = t.c; Object.assign(t, this.pick(t, way, this.careless ? [] : game.giants.filter((g) => g !== t.by))); t.state = 'falling'; t.t = 0; t.th = t.was = 0; t.w = TREE.push; t.pull = TREE.pull / own.h;
    w.convexes = w.convexes.filter((c) => c !== own); w.trunks[t.i].top = t.cut; for (const [k, h] of game.player.hooks.entries()) if (h.convex === own) game.player.releaseHook(k);
    game.emit('treegoes', { tree: t, point: V(own.x, t.cut, own.z), dir: t.way.clone() });
  }
  // The way it was cut or struck, give or take a little: enough to miss a corner, and further to keep clear of a giant.
  pick(t, want, giants) {
    const { c } = t, rest = trunkRadius(c.h) + 0.35, high = c.h, close = this.world.convexes.filter((o) => o.kind !== 'pine' && o.min.x < c.x + high && o.max.x > c.x - high && o.min.z < c.z + high && o.max.z > c.z - high); let best = null, top = -1e9;
    for (const off of [0, 12, -12, 24, -24, 36, -36, 48, -48, 60, -60]) {
      const way = want.clone().applyAxisAngle(UP, deg(off)), q = { c, cut: t.cut, rest, way, stop: FLAT }; q.stop = this.room(q, close);
      const giant = giants.some((g) => { if (g.dead) return false; const to = flat(g.pos).sub(V(c.x, 0, c.z)), a = to.dot(way); return a > 0 && a < high + 3 && to.addScaledVector(way, -a).length() < 4; });
      const score = Math.min(1, q.stop / FLAT) * 0.2 - Math.abs(off) / 100 - (giant ? 0.7 : 0); if (score > top + 1e-9) { top = score; best = q; }
    }
    return { way: best.way, stop: best.stop, rest, close };
  }
  // How far over it gets before its trunk meets something solid.
  room(q, close) {
    const hits = (a) => { const at = spine({ ...q, stop: 0 }, a), from = at(0.15), to = at(0.96); return close.some((o) => enters(o, from, to, 0.1) !== null); };
    for (let a = 0.06; a < FLAT; a += 0.06) if (hits(a)) { let lo = a - 0.06, hi = a; for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (hits(m)) hi = m; else lo = m; } return Math.max(0.05, lo); }
    return FLAT;
  }
  // Leaning on something, its weight takes it sideways down any slope it lies across. Snow is slick, but not on the flat.
  slip(game, t) {
    const S = TREE.slide, room = (by) => this.room({ ...t, way: turned(t.way, by) }, t.close), e = 0.03, slope = (room(e) - room(-e)) / (2 * e), pull = clamp(slope, -3, 3);
    if (t.caught || t.t < S.wait) return; if (t.sliding && pull * t.turn < 0) return this.settle(t); // the bottom of a dip
    if (Math.abs(pull) > S.grip) t.turn = clamp(t.turn + Math.sign(pull) * (Math.abs(pull) - S.grip) * S.pull * TICK, -S.top, S.top); else if (Math.abs(t.turn *= 0.9) < 0.004) return this.settle(t);
    if (!t.sliding) { t.sliding = true; this.unsolid(game, t); game.emit('treeslides', { tree: t, point: this.touch(t) }); }
    const way = turned(t.way, t.turn * TICK), stop = this.room({ ...t, way }, t.close); if (stop < t.th - 1e-3) return this.settle(t); // it never climbs
    t.way = way; if (stop - t.th > 0.1 || stop >= FLAT) { t.state = 'falling'; t.stop = stop; t.landed = t.sliding = false; t.w = 0.05; t.t = 0; } else t.th = t.stop = stop; // off the edge, or still on it
  }
  settle(t) { if (t.sliding) t.t = 0; t.turn = 0; t.sliding = false; t.caught = true; }
  // Where it rests against the house.
  touch(t) { const at = spine({ ...t, stop: 0 }, t.th + 0.03), from = at(0.15), to = at(0.96), s = t.close.map((o) => enters(o, from, to, 0.1)).filter((k) => k !== null); return from.lerp(to, s.length ? Math.min(...s) : 0.6); }
  tick(game) {
    this.knocks(game); this.burns(game);
    for (const t of this.cut) {
      t.was = t.th; t.wasWay = t.way; if (!t.stump) this.stump(t, game.player); if (t.state === 'gone') continue; t.t += TICK;
      if (t.state !== 'sinking' && this.meets(t, t.state === 'falling' ? game.giants.filter((g) => g !== t.by) : game.giants)) { this.smash(game, t); continue; }
      if (t.state === 'falling') {
        t.w += t.pull * Math.sin(t.th + 0.02) * TICK; t.th += t.w * TICK; if (!t.landed) this.sweeps(game, t);
        if (t.th < t.stop) continue; t.th = t.stop; const hard = !t.landed;
        if (hard) { t.landed = true; const at = spine(t); game.emit('treelands', { tree: t, point: at(0.5), from: at(0.1), to: at(1), dir: t.way.clone(), flat: t.stop >= FLAT }); }
        if (hard && t.w > 0.6) t.w *= -0.13; else { t.state = 'down'; t.t = 0; t.w = 0; t.turn = 0; t.caught = false; } // one small bounce
      } else if (t.state === 'down') {
        if (t.stop < FLAT) { this.slip(game, t); if (t.sliding || t.state !== 'down' || t.t < TREE.slide.wait + 0.2) continue; }
        if (!t.shape) { const s = this.shape(t); if (!s.some((c) => inside(c, game.player.pos, 1.1))) { t.shape = s; this.world.convexes = [...this.world.convexes, ...s]; } } // it turns solid once you're clear of it
        if (t.stop >= FLAT && t.t > TREE.lies && this.onStreet(t)) { this.unsolid(game, t); t.state = 'sinking'; t.t = 0; } // the streets stay open
      } else if (t.t > TREE.sinks) t.state = 'gone';
    }
  }
  // Something to stand on, once she's clear of it. Until then it only keeps her out sideways.
  stump(t, p) { const r = trunkRadius(t.c.h), s = prism({ kind: 'pine', x: t.c.x, z: t.c.z, yaw: 0, w: r * 1.8, d: r * 1.8, y1: t.cut }); if (inside(s, p.pos, 1.1)) return; t.stump = s; this.world.convexes = [...this.world.convexes, s]; this.world.trunks[t.i].top = 0; }
  onStreet(t) { const at = spine(t); return [0, 0.2, 0.4, 0.6, 0.8, 1].some((s) => { const p = at(s); return offStreet(p.x, p.z) < 0; }); }
  meets(t, giants) { const at = spine(t), pts = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map(at); return giants.some((g) => !g.dead && Math.hypot(g.pos.x - t.c.x, g.pos.z - t.c.z) < t.c.h + 8 && g.capsules().some((c) => pts.some((p, i) => p.distanceTo(closestOnSegment(p, c.a, c.b)) < c.r + (0.9 - i * 0.12)))); }
  smash(game, t) { const at = spine(t); this.unsolid(game, t); t.state = 'gone'; game.emit('treebreaks', { tree: t, point: at(0.5), from: at(0), to: at(1), dir: t.way.clone() }); }
  unsolid(game, t) { if (!t.shape) return; this.world.convexes = this.world.convexes.filter((c) => !t.shape.includes(c)); game.player.hooks.forEach((h, k) => { if (t.shape.includes(h.convex)) game.player.releaseHook(k); }); t.shape = null; }
  // Flat on the ground: a low ridge you can run up and over, and the bare trunk at its foot. Leaning on something: the tree's own shape, tipped over.
  shape(t) {
    const { c } = t;
    if (t.stop < FLAT) {
      const turn = new THREE.Quaternion().setFromUnitVectors(UP, lying(t).along), at = V(c.x, t.cut, c.z), to = (p) => p.clone().sub(at).applyQuaternion(turn).add(at);
      const planes = c.planes.map(({ n, d }) => { const m = n.clone().applyQuaternion(turn); return { n: m, d: d - n.dot(at) + m.dot(at) }; }), corners = [V(c.x, c.max.y, c.z)]; for (const x of [c.min.x, c.max.x]) for (const z of [c.min.z, c.max.z]) for (const y of [c.y0, c.y1]) corners.push(V(x, y, z));
      return [solid(planes, corners.map(to))];
    }
    const { foot, long } = lying(t), side = rightOf(t.way), wide = 0.12 * c.h, tall = 0.072 * c.h + t.rest, start = flat(foot).addScaledVector(t.way, 0.1 * c.h), end = flat(foot).addScaledVector(t.way, long), tip = 0.15;
    const A = [start.clone().addScaledVector(side, wide), start.clone().addScaledVector(side, -wide), start.clone().setY(tall)], B = [end.clone().addScaledVector(side, wide * tip), end.clone().addScaledVector(side, -wide * tip), end.clone().setY(tall * tip)], mid = start.clone().lerp(end, 0.4).setY(tall * 0.2);
    const plane = (a, b, d) => { const n = dir(b.clone().sub(a).cross(d.clone().sub(a))); if (n.dot(mid) > n.dot(a)) n.negate(); return { n, d: n.dot(a) }; };
    const m = foot.clone().addScaledVector(t.way, 0.05 * c.h), r = trunkRadius(c.h);
    return [solid([plane(A[0], A[2], B[0]), plane(A[1], A[2], B[1]), plane(A[0], A[1], A[2]), plane(B[0], B[1], B[2]), { n: V(0, -1, 0), d: 0 }], [...A, ...B]), prism({ kind: 'pine', x: m.x, z: m.z, yaw: Math.atan2(-t.way.z, t.way.x), w: 0.1 * c.h, d: r * 2, y1: foot.y + r * 0.9 })];
  }
}
