// Where the enemies that are only a look so far stand in the real town, what they do and where the camera is. tools/enemy-shot.cjs films it.
import { THREE, V, clamp01, dir, lerp } from '/src/math.js';
import { RING, INWARD } from '/src/layout.js';
import { Starer, StarerArt, Stare, STARE } from '/src/art/starer.js';
import { WitchArt, Spell, HUNT, hunt, WITCH } from '/src/art/witch.js';
const J = window.jotun, smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
let now = null;
const SIDE = 5, seat = () => { const [ax, az] = RING[SIDE], [bx, bz] = RING[SIDE + 1], n = INWARD[SIDE]; return { at: V(ax + (bx - ax) * 0.27, 0, az + (bz - az) * 0.27), yaw: Math.atan2(-n.x, -n.z), n }; };
// Where a stare is at `t` seconds: how awake, how far the thin light has grown, and how much beam.
const stare = (t) => { const { wake, aim, hold, fire } = STARE, a = t - 1.2, b = a - wake, c = b - aim - hold; return { wake: a < 0 ? 0 : c > fire ? 1 - clamp01((c - fire - 0.3) / 0.8) : clamp01(a / wake), aim: b < 0 || c > 0 ? 0 : clamp01(b / aim), fire: c < 0 ? 0 : clamp01(c / 0.07) * (1 - clamp01((c - fire + 0.25) / 0.25)) }; };
const SHOT = 1.2 + STARE.wake + STARE.aim + STARE.hold;
const look = (from, to, fov = 45) => { const c = J.view.camera; c.fov = fov; c.updateProjectionMatrix(); c.position.copy(from); c.lookAt(to); c.updateMatrixWorld(); };
const starer = (view) => ({
  open() { const s = this.s = seat(); this.t = new Starer(J.game.city, s.at, s.yaw); this.art = new StarerArt(J.view.scene); this.beam = new Stare(J.view.scene); this.right = V(-s.n.z, 0, s.n.x); this.target = V(); },
  step(dt, T) { const s = this.s, st = stare(T), run = this.run(Math.min(T - 0.3 * (1 - smooth((T - 3.3) / 0.8)), SHOT - STARE.hold)); this.target.copy(run).setY(T < SHOT - STARE.hold ? 1.2 : 1.2 - 1.1 * smooth((T - SHOT + STARE.hold) / 0.2)); // the light catches up and stays on her, then stops dead, and that's where he fires
    this.t.step(dt, st.wake > 0 || T > 0.4 ? this.target : null, st); this.art.update(this.t, 1, dt); const from = this.art.pupil, way = dir(this.target.clone().sub(from)), far = from.distanceTo(this.target), hit = J.game.city.world.raycast(from.clone().addScaledVector(way, 9), way, far); this.end = hit ? from.clone().addScaledVector(way, 9 + hit.dist) : this.target.clone(); if (st.fire > 0.5) { const w = J.view.wounds; if (!this.lit) { this.lit = true; w.ring(this.end, 11, 0.6); w.snow(this.end, 40, 4); } if (Math.random() < 0.5) w.snow(this.end, 7, 2.6); if (Math.random() < 0.6) w.chip(this.end.clone(), V((Math.random() - 0.5) * 16, 7 + Math.random() * 9, (Math.random() - 0.5) * 16), 0.3, { life: 1.1 }); } this.beam.update(dt, from, this.end, st.aim, st.fire); },
  run(T) { const t = T - SHOT, late = Math.max(0, t - 0.1); return this.s.at.clone().addScaledVector(this.s.n, 62 + 4.5 * late * Math.min(1, late * 2)).addScaledVector(this.right, 6 - 7 * t + 5.5 * late * Math.min(1, late * 2)).setY(1.05); }, // she runs along the street, across his sight, and away from the blast
  camera(T) { view(this, T, (out, side, y) => this.s.at.clone().addScaledVector(this.s.n, out).addScaledVector(this.right, side).setY(y)); },
  close() { this.art.dispose(); for (const m of [...this.beam.all, ...this.beam.burst]) J.view.scene.remove(m); },
});
// The witch over the rooftops of the main street: she calls the light, throws it, and drifts.
const still = (o = {}) => ({ yaw: Math.PI, vel: V(), pose: { L: 'under', R: 'over' }, charge: 0.32, ...o });
const witch = (view, act = () => still(), home = V(0, 24, 60)) => ({
  open() { this.w = new WitchArt(J.view.scene); this.pos = home.clone(); this.home = home; },
  step(dt, T) { const a = act(T, this, dt); this.yaw = a.yaw; this.pos.addScaledVector(a.vel, dt); this.w.update(dt, { pos: this.pos, ...a }, this.eye || J.view.camera.position); },
  camera(T) { view(this, T, (x, y, z) => this.pos.clone().add(V(x, y, z))); this.w.storm.drawn = false; this.eye = J.view.camera.position.clone(); },
  close() { this.w.dispose(); if (this.spell) this.spell.dispose(); },
});
// The whole story: the witch spins into the sky, gathers her star of ice and throws it. The hero flies down the main street on her hooks, played by the real rules at the speed Mike plays at, with the star gaining on her.
// Then a Supercharged swing, right as it charges, sends it back faster than it came.
const FREE = 3.45, HOME = V(-8, 33, -9), FLY = { at: V(3.847, 13.638, 22), vel: V(0, 8.592, 41.294), hooks: [[0, 23, -0.112, 0.35], [37, 59, 0.237, 0.708]], slash: 71 };
const keysOf = (o, i) => { const n = o.n++, h = FLY.hooks.find((q) => n >= q[0] && n < q[1]), yaw = h ? h[2] : 0, up = h ? h[3] : 0.05, held = n >= FLY.slash && !o.released, back = held && o.near < 1; const look = back ? dir(o.sp.clone().sub(J.game.player.pos)) : V(Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up)); return Object.assign(i, { x: 0, y: o.parried ? 0 : back ? -1 : 1, look, hooks: [!!h, false], reel: !!h, slash: held }); };
const SHARDS = [new THREE.Color(1.9, 2.5, 2.9), new THREE.Color(1.2, 2.0, 2.8), new THREE.Color(2.4, 2.6, 2.8)], hit = (o, p, n) => { const w = J.view.wounds; for (let i = 0; i < n; i++) { const d = V(Math.random() - 0.5, Math.random() - 0.4, Math.random() - 0.5).normalize(); const big = n > 50 && i % 5 === 0, s = 0.14 + Math.random() * 0.24; w.chip(p.clone().addScaledVector(d, Math.random()).add(V(0, n > 50 ? Math.random() * 5 - 4 : 0, 0)), d.multiplyScalar((big ? 2 : 4) + Math.random() * (big ? 5 : 13)), s, { life: 1.7, color: SHARDS[i % 3], ...(big && { spin: 5, size: V(0.32, 1.0 + Math.random() * 0.9, 0.1) }) }); } for (let i = 0; i < 9; i++) { const d = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(3.5); o.w.storm.bolt(() => p, () => p.clone().add(d), { life: 0.3, w: 0.03, bow: 0.4, hot: 1.4, piece: 0.35 }); } };
const cast = (T, o, dt) => {
  const h = clamp01((T - 0.15) / 1.5), a = { yaw: 0 + Math.PI, vel: V(), pose: { L: 'cross', R: 'cross' }, charge: 0, here: smooth(h), look: 0.3, spin: 17 * (1 - h) ** 1.2, turn: -17 * 1.5 * (1 - h) ** 2.2 / 2.2 };
  if (T > 1.55) a.pose = { L: 'under', R: 'over' }; if (T > 1.7) a.charge = 0.5 * smooth((T - 1.7) / 1.0);
  if (T > 2.85) { a.pose = { L: 'aim', R: 'draw' }; a.turn = -0.5 * smooth((T - 2.85) / 0.4); } if (T > FREE - 0.14) { a.pose = { L: 'drift', R: 'throw' }; a.turn = -0.5 + 0.9 * smooth((T - FREE + 0.14) / 0.25); } if (T > FREE + 0.35) { a.pose = { L: 'drift', R: 'thrown' }; a.turn = 0.4 * (1 - smooth((T - FREE - 0.35) / 0.8)); } if (T > FREE + 1) a.pose = { L: 'drift', R: 'drift' }; if (o.parried && o.near < 0.4) a.pose = { L: 'ward', R: 'ward' };
  if (T > 2.85) a.charge = 0; if (o.dead) a.here = 0; if (!dt || !o.w.j) return a;
  if (T > 2.85 && !o.gone) { // the star goes from between her hands to the hand she throws with, and then it hunts
    if (!o.spell) { o.spell = new Spell(J.view.scene, o.w.storm); o.sp = V(); }
    if (T < FREE) { o.sp.copy(o.w.held()).lerp(o.w.tip('R').add(V(-0.25, 0.1, 0.1)), smooth((T - 2.85) / 0.3)); o.sv = V(-9, -9, 30); o.spell.path.length = 0; o.spell.update(dt, o.sp, 0.5); return a; }
    const age = T - FREE, p = J.game.player.pos, goal = o.parried ? o.w.group.position.clone().add(V(0, 2.2, 0)) : p, clear = (from, way, far) => J.game.city.world.raycast(from, way, far); hunt(o.sp, o.sv, goal, age, dt, !!o.parried, clear); const far = o.sp.distanceTo(goal), closing = Math.max(5, o.sv.length() - (o.parried ? 0 : J.game.player.speed)); o.near = far / closing; if (!o.released && J.game.player.super && far - 2.3 < closing * 0.1) o.released = T;
    if (!o.parried && o.released && (far < 2.3 || T > o.released + 0.1)) { o.parried = T; o.sv.copy(dir(o.sp.clone().sub(p)).add(V(0.5, 0.35, 0)).multiplyScalar(HUNT.back.speed)); hit(o, o.sp.clone(), 16); console.log('parried at', T.toFixed(2), 'far', far.toFixed(1), 'released', o.released.toFixed(2), 'z', p.z.toFixed(0), 'tick', o.n, 'super', J.game.player.super, 'spell', (HUNT.start + HUNT.gain * age).toFixed(0), 'her', J.game.player.speed.toFixed(0)); }
    if (o.parried && T > o.parried && far < 2.6) { o.gone = T; o.dead = true; hit(o, goal, 90); console.log('hit at', T.toFixed(2)); }
    o.spell.update(dt, o.sp, 0.5 + (0.7 + (o.parried ? 0.5 : clamp01((far - 8) / 25))) * smooth(age / 0.3)); }
  if (o.gone) o.spell.update(dt, o.sp, (1.3 + 2.2 * Math.min(1, (T - o.gone) / 0.08)) * Math.max(0, 1 - (T - o.gone) / 0.3)); return a;
};
// She flies past down the street, her robe and hair streaming.
const past = (T) => ({ yaw: Math.PI / 2 + 0.25, vel: V(-13 * Math.cos(0.25), 0.4 * Math.sin(T * 2), 13 * Math.sin(0.25)), pose: { L: 'drift', R: 'drift' }, charge: 0 });
const pin = (pos, yaw) => { const p = J.game.player; p.pos.copy(pos); p.prevPos.copy(pos); p.vel.set(0, 0, 0); p.yaw = yaw; };
const keys = {}, key = (code, on) => { if (!!keys[code] !== on) { keys[code] = on; dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true })); } }, run = (yaw) => { key('KeyW', true); J.chase.yaw = J.chase.aimYaw = yaw; };
export const SHOTS = {
  'witch-cast': Object.assign(witch((o, T, at) => { const p = J.game.player.pos.clone().lerp(J.game.player.prevPos, 0.5); o.eyeAt ??= V();
    if (T < FREE + 0.2) return look(at(1.8 - 0.5 * T, -2.6 + 0.35 * T, 10.6 - 0.45 * T), at(0, 0.8 + 0.2 * T, 0), 38); if (o.parried && T > o.parried + 0.5) return look(at(5.5, -2.4, 9.5), at(-0.3, 1.2, 0), 40);
    const c = V(p.x * 0.7 + 3.2, p.y + 0.9, p.z + 5), aim = p.clone().add(V(-1.0, 0.9, 0)).lerp(o.sp || p, 0.12); if (o.parried) { aim.copy(p).lerp(o.sp, 0.1).add(V(0, 1.4, 0)); } look(c, aim, 66); }, cast, HOME), {
    rate(T) { return this.parried && T < this.parried + 0.1 ? 0.25 : 1; },
    stand(T) { const g = J.game; this.n ??= 0; this.near ??= 9; if (T < FREE) { pin(FLY.at, Math.PI); this.n = 0; J.chase.yaw = J.chase.aimYaw = Math.PI; return; } if (!this.tick) { this.tick = g.tick; const o = this; g.tick = function (i) { return o.tick.call(this, keysOf(o, i)); }; g.player.vel.copy(FLY.vel); } }, stop() { if (this.tick) delete J.game.tick; }, free: true }),
  'witch-past': witch((o, T, at) => look(V(-1 - T * 3, 24.5, 74), o.pos.clone().add(V(-1, 1.2, 0)), 38), past, V(20, 25, 57)),
  'witch-far': witch((o, T, at) => look(V(4, 9, 108), V(1, 20, 60), 55)),
  'witch-lead': witch((o, T, at) => look(at(0, 1.5, 8.6), at(0, 0.95, 0), 40), () => still({ yaw: 0 }), V(0, 24, 60)),
  'witch-front': witch((o, T, at) => look(at(0.6, 1.0, 7.5), at(0, 1.25, 0), 40)),
  'witch-back': witch((o, T, at) => look(at(0, 1.0, -8), at(0, 1.2, 0), 40)),
  'witch-side': witch((o, T, at) => look(at(7, 1.6, 2.5), at(0, 1.25, 0), 40)),
  'witch-face': witch((o, T, at) => look(at(0.5, 2.55, 2.2), at(0, 2.5, 0), 34)),
  'witch-crown': witch((o, T, at) => look(at(-0.6, 2.7, -2.6), at(0, 2.3, 0), 36)),
  'witch-hand': witch((o, T, at) => look(at(-0.9, 2.9, 2), at(-0.75, 2.8, 0), 30), () => still({ charge: 0 })),
  'witch-fade': witch((o, T, at) => look(at(0.6, 1.0, 9), at(0, 1.0, 0), 40), (T) => { const h = clamp01((T - 0.2) / 1.4); return still({ pose: { L: 'cross', R: 'cross' }, charge: 0, here: smooth(h), spin: 14 * (1 - h), turn: -14 * 1.4 * (1 - h) ** 2 / 2 }); }),
  // The whole stare, cut like a trailer: his face, from the wall's foot, from the street, and the eye shutting again.
  'starer-stare': Object.assign(starer((o, T, at) => { if (T < 3.2) look(at(21 - T * 0.5, 5, 57), at(5.5, 0, 57.4), 27); else if (T < 4.3) look(at(34, 11, 38), at(4, 1.5, 53), 36); else if (T < 7.3) { const kick = Math.max(0, 1 - (T - SHOT) / 0.6) * (T > SHOT ? 0.35 : 0); look(at(81, 3.5, 3.4 + kick * Math.sin(T * 70)), at(4, 10, 24 + kick * Math.sin(T * 57)), 56); } else look(at(24, 7, 54), at(4.5, 0, 55.6), 34); }), { stand(T, dt) { const a = this.run(T), v = this.run(T + 0.02).sub(a).divideScalar(0.02), p = J.game.player; pin(a, Math.atan2(-v.x, -v.z)); p.vel.copy(v); run(p.yaw); } }),
  'starer-scale': Object.assign(starer((o, T, at) => look(at(26, -5, 53.5), at(3, -2.6, 54.6), 38)), { stand() { const s = this.s; pin(s.at.clone().addScaledVector(s.n, 2.6).addScaledVector(this.right, -6.4).setY(51.2), s.yaw); } }),
  'witch-scale': Object.assign(witch((o, T, at) => look(V(-1, 3.6, 91), V(0.4, 5.2, 70), 42), () => still(), V(-3.6, 1.7, 77)), { giants: true, stand() { if (!J.game.giants.length) { const t = J.game.addGiant(V(8.5, 0, 56), Math.PI, false); t.roam = () => {}; } J.game.giants[0].alert = 0; pin(V(0.6, 1.05, 78), 0); } }),
  'starer-front': starer((o, T, at) => look(at(27, 6, 54), at(4, 0, 55), 42)),
  'starer-side': starer((o, T, at) => look(at(14, 24, 58), at(3, 0, 55), 40)),
  'starer-face': starer((o, T, at) => look(at(19, 5, 57), at(5.5, 0, 57.6), 26)),
  'starer-below': starer((o, T, at) => look(at(34, 10, 38), at(3, 0, 53), 34)),
  'starer-hand': starer((o, T, at) => look(at(17, 12, 56), at(3, 1, 52.5), 28)),
  'starer-street': starer((o, T, at) => look(at(82, 8, 9), at(4, 0, 46), 50)),
};
const rest = (dt) => { const g = J.game; g.giants.length = 0; g.spawning = false; if (!now.shot.free) g.player.dropHooks(); if (now.shot.stand) now.shot.stand(now.T, dt); J.step(dt); if (!now.shot.giants) g.giants.length = 0; J.view.player.group.visible = !!now.shot.stand; };
export function open(name, t) { if (now) { now.shot.close(); if (now.shot.stop) now.shot.stop(); } key('KeyW', false); const shot = Object.create(SHOTS[name]); now = { shot, T: 0 }; shot.open(); const n = Math.round(t * 60); for (let i = 0; i < n; i++) { if (shot.free || n - i < 40) rest(1 / 60); shot.step(1 / 60, now.T); now.T += 1 / 60; if (shot.free || n - i < 40) shot.camera(now.T); } step(1 / 60); }
export function step(dt) { if (now.shot.rate) dt *= now.shot.rate(now.T); rest(dt); now.shot.step(dt, now.T); now.T += dt; now.shot.camera(now.T); }
