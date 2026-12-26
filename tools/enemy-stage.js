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
const look = (from, to, fov = 45) => { const c = J.view.camera; c.fov = fov; c.updateProjectionMatrix(); c.position.copy(from); c.lookAt(to); c.updateMatrixWorld(); };
const starer = (view) => ({
  open() { const s = this.s = seat(); this.t = new Starer(J.game.city, s.at, s.yaw); this.art = new StarerArt(J.view.scene); this.beam = new Stare(J.view.scene); this.right = V(-s.n.z, 0, s.n.x); this.target = V(); },
  step(dt, T) { const s = this.s, st = stare(T), walk = Math.min(T, 1.2 + STARE.wake + STARE.aim); this.target.copy(s.at).addScaledVector(s.n, 62).addScaledVector(this.right, 26 - walk * 5.5).setY(0.6); this.t.step(dt, st.wake > 0 || T > 0.4 ? this.target : null, st); this.art.update(this.t, 1, dt); const from = this.art.pupil, way = dir(this.target.clone().sub(from)), far = from.distanceTo(this.target), hit = J.game.city.world.raycast(from.clone().addScaledVector(way, 9), way, far); this.end = hit ? from.clone().addScaledVector(way, 9 + hit.dist) : this.target.clone(); if (st.fire > 0.5) { const w = J.view.wounds; if (!this.lit) { this.lit = true; w.ring(this.end, 11, 0.6); w.snow(this.end, 40, 4); } if (Math.random() < 0.5) w.snow(this.end, 7, 2.6); if (Math.random() < 0.6) w.chip(this.end.clone(), V((Math.random() - 0.5) * 16, 7 + Math.random() * 9, (Math.random() - 0.5) * 16), 0.3, { life: 1.1 }); } this.beam.update(dt, from, this.end, st.aim, st.fire); },
  camera(T) { view(this, T, (out, side, y) => this.s.at.clone().addScaledVector(this.s.n, out).addScaledVector(this.right, side).setY(y)); },
  close() { this.art.dispose(); for (const m of [...this.beam.all, ...this.beam.burst]) J.view.scene.remove(m); },
});
// The witch over the rooftops of the main street: she calls the light, throws it, and drifts.
const still = (o = {}) => ({ yaw: Math.PI, vel: V(), pose: { L: 'call', R: 'call' }, charge: { L: 1, R: 1 }, ...o });
const witch = (view, act = () => still(), home = V(0, 24, 60)) => ({
  open() { this.w = new WitchArt(J.view.scene); this.pos = home.clone(); this.home = home; },
  step(dt, T) { const a = act(T, this, dt); this.yaw = a.yaw; this.pos.addScaledVector(a.vel, dt); this.w.update(dt, { pos: this.pos, ...a }, J.view.camera.position); },
  camera(T) { view(this, T, (x, y, z) => this.pos.clone().add(V(x, y, z))); this.w.storm.drawn = false; },
  close() { this.w.dispose(); if (this.spell) this.spell.dispose(); },
});
// What the spell is after: something swinging down the street, side to side. The camera is on it once the spell is thrown.
const prey = (T) => { const t = T - 3.72; return V(-3 + 6.5 * Math.sin(t * 1.9 - 0.4), 21 - 3.5 * Math.sin(t * 1.5), 74 + t * 12); };
// A whole cast, from the front: she drifts in, calls the light, draws back and throws it past you.
const cast = (T, o, dt) => {
  const fly = 1 - smooth(T / 1.6), up = smooth((T - 1.3) / 1.3), a = { yaw: Math.PI, vel: V(0, 0, 11 * fly), pose: { L: 'drift', R: 'drift' }, charge: { L: 0, R: 0 } }; if (T > 1.2) { a.pose = { L: 'call', R: 'call' }; a.charge = { L: up, R: up }; } if (T > 3.1) { a.pose = { L: 'call', R: 'draw' }; } if (T > 3.6) { a.pose = { L: 'drift', R: 'throw' }; a.charge = { L: up * (1 - smooth((T - 3.5) / 0.3)), R: T < 3.72 ? 1 : 0 }; } if (T > 4.8) { a.pose = { L: 'drift', R: 'drift' }; }
  if (T > 3.72 && dt) { if (!o.spell) { o.spell = new Spell(J.view.scene, o.w.storm); o.sp = o.w.palm('R'); o.sv = V(-5, 2, 13); } const goal = o.goal = prey(T), to = dir(goal.clone().sub(o.sp)).multiplyScalar(15); o.sv.lerp(to, 1 - Math.exp(-dt * 2.6)); o.sp.addScaledVector(o.sv, dt); o.spell.update(dt, o.sp, clamp01(3 - (T - 3.72) * 1.0)); } return a;
};
// She flies past down the street, her robe and hair streaming.
const past = (T) => ({ yaw: Math.PI / 2 + 0.25, vel: V(-13 * Math.cos(0.25), 0.4 * Math.sin(T * 2), 13 * Math.sin(0.25)), pose: { L: 'drift', R: 'drift' }, charge: { L: 0.45, R: 0.45 } });
const pin = (pos, yaw) => { const p = J.game.player; p.pos.copy(pos); p.prevPos.copy(pos); p.vel.set(0, 0, 0); p.yaw = yaw; };
export const SHOTS = {
  'witch-cast': witch((o, T, at) => (T < 4.15 ? look(V(2.6, 25.6, 71.5), V(-0.6, 25.6, 60), 42) : look(prey(T).add(V(0, 0.8, 0)), o.sp.clone().lerp(o.pos, 0.25), 58)), cast, V(0, 24, 51.5)),
  'witch-past': witch((o, T, at) => look(V(-1 - T * 3, 24.5, 74), o.pos.clone().add(V(-1, 1.2, 0)), 38), past, V(20, 25, 57)),
  'witch-far': witch((o, T, at) => look(V(4, 9, 108), V(1, 20, 60), 55)),
  'witch-front': witch((o, T, at) => look(at(0.6, 1.0, 7.5), at(0, 1.25, 0), 40)),
  'witch-back': witch((o, T, at) => look(at(0, 1.0, -8), at(0, 1.2, 0), 40)),
  'witch-side': witch((o, T, at) => look(at(7, 1.6, 2.5), at(0, 1.25, 0), 40)),
  'witch-face': witch((o, T, at) => look(at(0.5, 2.55, 2.2), at(0, 2.5, 0), 34)),
  'witch-crown': witch((o, T, at) => look(at(-0.6, 2.7, -2.6), at(0, 2.3, 0), 36)),
  'witch-hand': witch((o, T, at) => look(at(-0.9, 2.9, 2), at(-0.75, 2.8, 0), 30), () => still({ charge: { L: 0, R: 0 } })),
  // The whole stare, cut like a trailer: his face, from the wall's foot, from the street, and the eye shutting again.
  'starer-stare': starer((o, T, at) => { if (T < 2.7) look(at(21 - T * 0.5, 5, 57), at(5.5, 0, 57.4), 27); else if (T < 4.5) look(at(34, 11, 38), at(4, 1.5, 53), 36); else if (T < 6.75) look(at(92, 9, 11), at(20, 2, 31), 52); else look(at(24, 7, 54), at(4.5, 0, 55.6), 34); }),
  'starer-scale': Object.assign(starer((o, T, at) => look(at(27, -4, 54), at(3, -2.2, 54.8), 40)), { stand() { const s = this.s; pin(s.at.clone().addScaledVector(s.n, 1.5).addScaledVector(this.right, -6.2).setY(51.2), s.yaw); } }),
  'witch-scale': Object.assign(witch((o, T, at) => look(V(-1, 3.6, 91), V(0.4, 5.2, 70), 42), () => still({ charge: { L: 0.7, R: 0.7 } }), V(-3.6, 1.7, 77)), { giants: true, stand() { if (!J.game.giants.length) { const t = J.game.addGiant(V(8.5, 0, 56), Math.PI, false); t.roam = () => {}; } J.game.giants[0].alert = 0; pin(V(0.6, 1.05, 78), 0); } }),
  'starer-front': starer((o, T, at) => look(at(27, 6, 54), at(4, 0, 55), 42)),
  'starer-side': starer((o, T, at) => look(at(14, 24, 58), at(3, 0, 55), 40)),
  'starer-face': starer((o, T, at) => look(at(19, 5, 57), at(5.5, 0, 57.6), 26)),
  'starer-below': starer((o, T, at) => look(at(34, 10, 38), at(3, 0, 53), 34)),
  'starer-hand': starer((o, T, at) => look(at(17, 12, 56), at(3, 1, 52.5), 28)),
  'starer-street': starer((o, T, at) => look(at(82, 8, 9), at(4, 0, 46), 50)),
};
const rest = (dt) => { const g = J.game; g.giants.length = 0; g.spawning = false; g.player.dropHooks(); if (now.shot.stand) now.shot.stand(); J.step(dt); if (!now.shot.giants) g.giants.length = 0; J.view.player.group.visible = !!now.shot.stand; };
export function open(name, t) { if (now) now.shot.close(); const shot = Object.create(SHOTS[name]); now = { shot, T: 0 }; shot.open(); const n = Math.round(t * 60); for (let i = 0; i < n; i++) { shot.step(1 / 60, now.T); now.T += 1 / 60; } step(1 / 60); }
export function step(dt) { rest(dt); now.shot.step(dt, now.T); now.T += dt; now.shot.camera(now.T); }
