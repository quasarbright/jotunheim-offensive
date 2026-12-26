// Where the enemies that are only a look so far stand in the real town, what they do and where the camera is. tools/enemy-shot.cjs films it.
import { THREE, V, clamp01, dir, lerp } from '/src/math.js';
import { RING, INWARD } from '/src/layout.js';
import { Starer, StarerArt, Stare, STARE } from '/src/art/starer.js';
import { WitchArt, Spell, WITCH } from '/src/art/witch.js';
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
const still = (o = {}) => ({ yaw: Math.PI, vel: V(), pose: { L: 'call', R: 'call' }, charge: { L: 1, R: 1 }, ...o });
const witch = (view, act = () => still(), home = V(0, 24, 60)) => ({
  open() { this.w = new WitchArt(J.view.scene); this.pos = home.clone(); this.home = home; },
  step(dt, T) { const a = act(T, this, dt); this.yaw = a.yaw; this.pos.addScaledVector(a.vel, dt); this.w.update(dt, { pos: this.pos, ...a }, this.eye || J.view.camera.position); },
  camera(T) { view(this, T, (x, y, z) => this.pos.clone().add(V(x, y, z))); this.w.storm.drawn = false; this.eye = J.view.camera.position.clone(); },
  close() { this.w.dispose(); if (this.spell) this.spell.dispose(); },
});
// She runs down the main street with the spell after her, and turns aside at the last moment.
const FREE = 3.86, LAND = 6.7, prey = (T) => { const t = T - FREE, late = Math.max(0, T - LAND + 0.42); return V(-0.6 + 2.9 * Math.sin(t * 1.9) - 7 * late * Math.min(1, late * 2.5), 1.05, 70 + t * 9 - 3 * late); };
// A whole cast: she drifts in, calls the light, draws one hand back while the spell grows in it, and throws it.
const cast = (T, o, dt) => {
  const fly = 1 - smooth(T / 1.6), up = smooth((T - 1.2) / 1.3), a = { yaw: Math.PI, vel: V(0, 0, 11 * fly), pose: { L: 'drift', R: 'drift' }, charge: { L: 0, R: 0 } }; if (T > 1.1) { a.pose = { L: 'call', R: 'call' }; a.charge = { L: up, R: up }; } if (T > 3.0) { a.pose = { L: 'call', R: 'draw' }; a.yaw -= 0.35 * smooth((T - 3) / 0.5); } if (T > FREE - 0.3) { a.pose = { L: 'drift', R: 'throw' }; a.yaw = Math.PI - 0.35 + 0.65 * smooth((T - FREE + 0.3) / 0.3) - 0.3 * smooth((T - FREE - 0.5) / 0.8); a.charge = { L: up * (1 - smooth((T - 3.5) / 0.3)), R: 0 }; } if (T > 4.3) a.pose = { L: 'drift', R: 'drift' }; if (T > FREE + 0.1) { const go = smooth((T - FREE - 0.1) / 0.7) * (1 - 0.8 * smooth((T - LAND + 0.3) / 0.8)); a.vel = V(-1, -4.6, 10.6).multiplyScalar(go); }
  if (T > 3.1 && dt && o.w.j) { if (!o.spell) o.spell = new Spell(J.view.scene, o.w.storm); if (T < FREE) { o.sp = o.w.palm('R'); o.sv = V(0, -5, 15); o.spell.path.length = 0; o.spell.update(dt, o.sp, 0.42 * smooth((T - 3.1) / 0.45)); } else { const goal = prey(Math.min(T, LAND - 0.4)).setY(T < LAND - 0.6 ? 1.3 : 0.2), left = Math.max(0.05, LAND - T), far = goal.clone().sub(o.sp); o.sv.lerp(dir(far).multiplyScalar(Math.min(30, far.length() / left)), 1 - Math.exp(-dt * (2.2 + 9 * clamp01((T - 5.6) / 1)))); if (T < LAND) o.sp.addScaledVector(o.sv, dt); else if (!o.hit) { o.hit = true; const w = J.view.wounds, p = o.sp.clone().setY(0.1); w.ring(p, 6, 0.5); w.snow(p, 40, 2.4); for (let i = 0; i < 9; i++) { const a = i * 0.7; o.w.storm.bolt(() => p, () => p.clone().add(V(Math.cos(a) * 3.2, 0.3 + (i % 3) * 0.7, Math.sin(a) * 3.2)), { life: 0.28, w: 0.03, bow: 0.4, hot: 1.4, piece: 0.35 }); } } o.spell.update(dt, o.sp, T < LAND ? 0.42 + 0.58 * smooth((T - FREE) / 0.3) : (1 + 4.5 * Math.min(1, (T - LAND) / 0.1)) * Math.max(0, 1 - (T - LAND) / 0.32)); } } return a;
};
// She flies past down the street, her robe and hair streaming.
const past = (T) => ({ yaw: Math.PI / 2 + 0.25, vel: V(-13 * Math.cos(0.25), 0.4 * Math.sin(T * 2), 13 * Math.sin(0.25)), pose: { L: 'drift', R: 'drift' }, charge: { L: 0.45, R: 0.45 } });
const pin = (pos, yaw) => { const p = J.game.player; p.pos.copy(pos); p.prevPos.copy(pos); p.vel.set(0, 0, 0); p.yaw = yaw; };
const keys = {}, key = (code, on) => { if (!!keys[code] !== on) { keys[code] = on; dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true })); } }, run = (yaw) => { key('KeyW', true); J.chase.yaw = J.chase.aimYaw = yaw; };
export const SHOTS = {
  'witch-cast': Object.assign(witch((o, T, at) => { if (T < FREE + 0.05) return look(V(6.4 - T * 0.3, 25.2, 71), V(2, 25.5, 60 + 0.2 * T), 36); const p = prey(T), near = smooth((T - 4.4) / 1.8), far = 13 - 3.5 * near; look(V(1.6, 2.4, p.z + far), V(-0.6, 2.4 + far * (0.34 - 0.13 * near), p.z), 70 - 6 * near); }, cast, V(2.2, 24, 51.5)), { stand(T) { const a = prey(Math.max(T, 3.9)), v = prey(Math.max(T, 3.9) + 0.02).sub(a).divideScalar(0.02), p = J.game.player; pin(a, Math.atan2(-v.x, -v.z)); p.vel.copy(v); run(p.yaw); } }),
  'witch-past': witch((o, T, at) => look(V(-1 - T * 3, 24.5, 74), o.pos.clone().add(V(-1, 1.2, 0)), 38), past, V(20, 25, 57)),
  'witch-far': witch((o, T, at) => look(V(4, 9, 108), V(1, 20, 60), 55)),
  'witch-lead': witch((o, T, at) => look(at(0, 1.5, 8.6), at(0, 0.95, 0), 40), () => still({ yaw: 0 }), V(0, 24, 60)),
  'witch-front': witch((o, T, at) => look(at(0.6, 1.0, 7.5), at(0, 1.25, 0), 40)),
  'witch-back': witch((o, T, at) => look(at(0, 1.0, -8), at(0, 1.2, 0), 40)),
  'witch-side': witch((o, T, at) => look(at(7, 1.6, 2.5), at(0, 1.25, 0), 40)),
  'witch-face': witch((o, T, at) => look(at(0.5, 2.55, 2.2), at(0, 2.5, 0), 34)),
  'witch-crown': witch((o, T, at) => look(at(-0.6, 2.7, -2.6), at(0, 2.3, 0), 36)),
  'witch-hand': witch((o, T, at) => look(at(-0.9, 2.9, 2), at(-0.75, 2.8, 0), 30), () => still({ charge: { L: 0, R: 0 } })),
  // The whole stare, cut like a trailer: his face, from the wall's foot, from the street, and the eye shutting again.
  'starer-stare': Object.assign(starer((o, T, at) => { if (T < 3.2) look(at(21 - T * 0.5, 5, 57), at(5.5, 0, 57.4), 27); else if (T < 4.3) look(at(34, 11, 38), at(4, 1.5, 53), 36); else if (T < 7.3) { const kick = Math.max(0, 1 - (T - SHOT) / 0.6) * (T > SHOT ? 0.35 : 0); look(at(81, 3.5, 3.4 + kick * Math.sin(T * 70)), at(4, 10, 24 + kick * Math.sin(T * 57)), 56); } else look(at(24, 7, 54), at(4.5, 0, 55.6), 34); }), { stand(T, dt) { const a = this.run(T), v = this.run(T + 0.02).sub(a).divideScalar(0.02), p = J.game.player; pin(a, Math.atan2(-v.x, -v.z)); p.vel.copy(v); run(p.yaw); } }),
  'starer-scale': Object.assign(starer((o, T, at) => look(at(26, -5, 53.5), at(3, -2.6, 54.6), 38)), { stand() { const s = this.s; pin(s.at.clone().addScaledVector(s.n, 2.6).addScaledVector(this.right, -6.4).setY(51.2), s.yaw); } }),
  'witch-scale': Object.assign(witch((o, T, at) => look(V(-1, 3.6, 91), V(0.4, 5.2, 70), 42), () => still({ charge: { L: 0.7, R: 0.7 } }), V(-3.6, 1.7, 77)), { giants: true, stand() { if (!J.game.giants.length) { const t = J.game.addGiant(V(8.5, 0, 56), Math.PI, false); t.roam = () => {}; } J.game.giants[0].alert = 0; pin(V(0.6, 1.05, 78), 0); } }),
  'starer-front': starer((o, T, at) => look(at(27, 6, 54), at(4, 0, 55), 42)),
  'starer-side': starer((o, T, at) => look(at(14, 24, 58), at(3, 0, 55), 40)),
  'starer-face': starer((o, T, at) => look(at(19, 5, 57), at(5.5, 0, 57.6), 26)),
  'starer-below': starer((o, T, at) => look(at(34, 10, 38), at(3, 0, 53), 34)),
  'starer-hand': starer((o, T, at) => look(at(17, 12, 56), at(3, 1, 52.5), 28)),
  'starer-street': starer((o, T, at) => look(at(82, 8, 9), at(4, 0, 46), 50)),
};
const rest = (dt) => { const g = J.game; g.giants.length = 0; g.spawning = false; g.player.dropHooks(); if (now.shot.stand) now.shot.stand(now.T, dt); J.step(dt); if (!now.shot.giants) g.giants.length = 0; J.view.player.group.visible = !!now.shot.stand; };
export function open(name, t) { if (now) now.shot.close(); key('KeyW', false); const shot = Object.create(SHOTS[name]); now = { shot, T: 0 }; shot.open(); const n = Math.round(t * 60); for (let i = 0; i < n; i++) { if (n - i < 40) rest(1 / 60); shot.step(1 / 60, now.T); now.T += 1 / 60; if (n - i < 40) shot.camera(now.T); } step(1 / 60); }
export function step(dt) { rest(dt); now.shot.step(dt, now.T); now.T += dt; now.shot.camera(now.T); }
