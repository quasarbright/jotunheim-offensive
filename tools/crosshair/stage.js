// Moments for checking the aiming marks in the real game: shoot.cjs takes pictures of them, film.cjs films the clips. Each one puts her somewhere, plays a little of the real game, and stops.
import { V, dir } from '/src/math.js';
const J = () => window.jotun, NORTH = V(0, 0, -1);
const put = (pos, look, vel = V()) => { const g = J().game, p = g.player, yaw = Math.atan2(-look.x, -look.z); g.spawning = false; g.giants.length = 0; p.reset(pos, yaw); p.vel.copy(vel); if (pos.y < 1.1) p.grounded = true; J().chase.reset(p.pos, yaw, Math.asin(look.y)); return p; };
const giant = (x, z, yaw = 0) => { const t = J().game.addGiant(V(x, 0, z), yaw); t.roam = () => {}; t.tryAttack = t.tryBite = () => false; t.feel = () => {}; return t; };
const near = (t, off) => (p) => { p.pos.copy(t.point('neckSpot')).add(off); p.vel.set(0, 0.26, 0); };
const to = (a, b) => dir(b.clone().sub(a));
// In front of a giant, axes charged, aiming this far above its neck.
const front = (up) => { put(V(-0.6, 14, 78), V(0, 0, 1)); const t = giant(0, 85); return (p) => { p.pos.copy(t.point('neckSpot', V(0, 14, 70))).add(V(0.7, 1.2, -3.2)); p.vel.set(0, 0.26, 0); return { look: to(J().chase.eye || p.pos, t.point(up > 0 ? 'eyes' : 'neckSpot', V(0, 14, 70)).add(V(0, up > 0 ? 0 : -0.8, 0))), slash: true }; }; };
export const STATES = {
  // name: [seconds, set up and return what to do each step: look, keys, and where to hold her]
  wood: [0.5, () => { const look = dir(V(0.75, 0.05, -1)); put(V(0, 9, 150), look, V(0, 3, -14)); return () => ({ look }); }],
  snow: [0.5, () => { const look = dir(V(0.1, -0.55, -1)); put(V(0, 16, 160), look, V(0, 3, -14)); return () => ({ look }); }],
  roof: [0.5, () => { const look = dir(V(0.62, 0.17, -1)); put(V(0, 13, 158), look, V(0, 3, -14)); return () => ({ look }); }],
  far: [0.5, () => { const look = dir(V(0, 0.02, -1)); put(V(0, 14, 170), look, V(0, 3, -14)); return () => ({ look }); }],
  sky: [0.5, () => { const look = dir(V(0.2, 0.4, -1)); put(V(0, 14, 170), look, V(0, 3, -14)); return () => ({ look }); }],
  hooked: [0.55, () => { const look = dir(V(0.75, 0.25, -1)); put(V(0, 9, 150), look, V(0, 3, -14)); return () => ({ look, hooks: [true], reel: true }); }],
  giant: [0.4, () => { const look = dir(V(-0.03, 0.02, -1)); put(V(0, 9, 108), look, V(0, 3, -10)); giant(1.2, 85); return () => ({ look }); }],
  neck: [0.4, () => { put(V(0, 15, 108), NORTH, V(0, 3, -10)); const t = giant(0, 90); return (p) => ({ look: to(p.pos, t.point('neckSpot').add(V(0.9, 0.5, 0))) }); }],
  hookneck: [0.4, () => { put(V(0, 15, 108), NORTH, V(0, 3, -10)); const t = giant(0, 90); return (p) => ({ look: to(J().chase.eye || p.pos, t.point('neckSpot').add(V(0.15, 0, 0))) }); }],
  farpress: [0.5, () => { STATES.far[1](); const look = dir(V(0, 0.02, -1)); return () => ({ look, hooks: [J().game.time > 0.45] }); }],
  charging: [0.33, () => { put(V(-1, 14, 95), NORTH); const t = giant(0, 85), h = near(t, V(-1.1, 1.1, 5.5)); return (p) => { h(p); return { look: dir(V(0.12, -0.1, -1)), slash: true }; }; }],
  ready: [0.7, () => { put(V(-1, 14, 95), NORTH); const t = giant(0, 85), h = near(t, V(-1.1, 0.8, 2.6)); return (p) => { h(p); return { look: dir(V(0.12, -0.1, -1)), slash: true }; }; }],
  heel: [0.7, () => { put(V(-1, 1.03, 90), NORTH); const t = giant(0, 85); return (p) => { p.pos.copy(t.point('calfL', p.pos)).add(V(-0.8, 0.3, 2.4)); p.vel.set(0, 0.26, 0); return { look: dir(V(0.15, 0, -1)), slash: true }; }; }],
  eyes: [0.7, () => front(1.7)], frontneck: [0.7, () => front(-0.6)],
  hand: [2, () => { const p = put(V(0, 11, 82), V(0, 0, 1)); J().game.addGiant(V(0, 0, 89), 0); let held = 0; return () => { const h = p.handComing(), d = h ? h.point.distanceTo(p.pos) : 99; if (d < 7.6) window.enough = true; p.pos.set(0, 11, 82); p.vel.set(0, 0, 0); return { look: dir(V(0.55, 0, 1)), slash: ++held > 30 }; }; }],
  // Behind a giant this many meters off, aiming at its neck: just looking, then charging
  ...Object.fromEntries([30, 15, 5].flatMap((d) => [false, true].map((slash) => [`at${d}${slash ? 'charge' : ''}`, [slash ? 0.4 : 0.3, () => { put(V(0, 14, 85 + d), NORTH, V(0, 0, -12)); const t = giant(0, 85); return (p) => { p.pos.copy(t.point('neckSpot')).add(V(-0.9, 0.9, d)); p.vel.set(0, 0.26, -14); return { look: to(J().chase.eye || p.pos, t.point('neckSpot').add(V(d > 9 ? 0.3 : 1.2, 0.2, 0))), slash }; }; }]]))),
  // One charged slash, several targets
  twonecks: [0.7, () => { put(V(0, 14, 95), NORTH); const t = giant(-2.2, 85); giant(2.2, 84.8); return (p) => { p.pos.copy(t.point('neckSpot')).add(V(2.2, 0.8, 1.9)); p.vel.set(0, 0.26, 0); return { look: dir(V(-0.12, -0.05, -1)), slash: true }; }; }],
  bothheels: [0.7, () => { put(V(0, 1.03, 92), NORTH); const t = giant(0, 85); return (p) => { p.pos.copy(t.point('calfL', p.pos)).lerp(t.point('calfR', p.pos), 0.5).add(V(0, 0.3, 1.5 + Math.max(0, 0.7 - J().game.time) * 6)); p.vel.set(0, 0.26, -6); return { look: dir(V(0.02, 0.05, -1)), slash: true }; }; }],
  // The two disagree: a slash lands but the hook is too far, or the hook goes to a wall beside the giant
  slashfar: [0.7, () => { put(V(-1, 14, 95), NORTH); const t = giant(0, 85), h = near(t, V(-1.4, 0.8, 2.2)); return (p) => { h(p); return { look: dir(V(0.55, 0.02, -1)), slash: true, snap: false }; }; }],
  wallside: [0.42, () => { put(V(-1, 14, 95), NORTH); const t = giant(0, 85), h = near(t, V(1.2, 0.8, 3.4)); return (p) => { h(p); return { look: dir(V(1.1, -0.1, -1)), slash: true, snap: false }; }; }],
  nolock: [0.4, () => { const look = dir(V(0.75, 0.05, -1)); put(V(0, 9, 150), look, V(0, 3, -14)); return () => ({ look, slash: true }); }],
  super: [1.6, () => { put(V(-1, 14, 95), NORTH); const t = giant(0, 85), h = near(t, V(-1.1, 0.8, 2.6)); return (p) => { h(p); return { look: dir(V(0.12, -0.1, -1)), slash: true }; }; }],
  eyefar: [0.2, () => { const f = front(1.7); return (p) => { const i = f(p); p.pos.z -= 6; return i; }; }],
  eyelight: [0.22, () => front(1.7)], runpast: [0.4, () => { put(V(-1, 1.03, 90), NORTH); const t = giant(0, 85); return (p) => { p.pos.copy(t.point('calfL', p.pos)).add(V(-0.6, 0.2, 1.4)); p.vel.set(0, 0.26, 0); return { look: dir(V(0.15, 0, -1)) }; }; }],
  focus: [0.4, () => { const look = dir(V(-0.03, 0.02, -1)); put(V(0, 9, 108), look, V(0, 3, -10)); giant(1.2, 85); giant(-22, 50, 0.6); giant(20, 30, -0.4); return () => ({ look, focus: true }); }, true],
  focusready: [0.9, () => { put(V(-1, 14, 95), NORTH); const t = giant(0, 85), h = near(t, V(-1.1, 0.8, 2.6)); giant(-22, 50, 0.6); return (p) => { h(p); return { look: dir(V(0.12, -0.1, -1)), slash: true, focus: true }; }; }, true],
};
// A whole kill, for the clips: far off, past a wall, onto the neck, hook, reel, charge, cut.
let goal, close, on;
const kill = () => { put(V(0, 17, 152), dir(V(0.1, 0, -1)), V(0, 6, -13)); goal = giant(0, 88); close = 99; on = false; return (p) => {
  const t = J().game.time; if (!on) p.vel.y = Math.max(p.vel.y, -1.5); const neck = goal.point('neckSpot').add(V(-1, 0.4, 0)).sub(p.pos), d = neck.length(); close = Math.min(close, d); if (goal.dead || close < 6.5) return { look: NORTH.clone(), y: 1 };
  if (t < 1.1) return { look: dir(V(0.12, 0.02, -1)) }; if (t < 1.9) return { look: dir(V(0.95, 0, -1)) }; const throws = t > 2.7 && d < 28;
  return { look: dir(neck), hooks: [on ||= throws], reel: on, slash: on && d < p.speed * 0.6 + 6 }; }; };
// Straight at its face with the axes charged, aiming at the eyes, then down to the neck.
const face = () => { put(V(-1, 15, 46), V(0, 0, 1), V(0, 3, 17)); goal = giant(0, 88); return (p) => {
  p.vel.y = Math.max(p.vel.y, -0.5); const at = (k) => goal.point(k, V(0, 14, 70)), d = at('neckSpot').distanceTo(p.pos), down = Math.min(1, Math.max(0, (12 - d) / 3)), eye = J().chase.eye || p.pos; if (goal.dead) return { look: V(0, 0, 1) };
  if (d < 14) p.vel.copy(to(p.pos, at('neckSpot').add(V(-1.2, 0.6, 0)))).multiplyScalar(15); return { look: to(eye, at('eyes').lerp(at('neckSpot').add(V(0, -0.8, 0)), down)), slash: d < 26 && d > 4.2 }; }; };
// Full speed down the street: a hook into the wall on the right, a swing, let go, then the neck from behind.
const run = () => { put(V(-2, 15, 168), dir(V(0.1, 0, -1)), V(0, 4, -20)); goal = giant(0, 82); close = 99; let look = NORTH.clone(); return (p) => {
  const t = J().game.time, neck = goal.point('neckSpot').add(V(-1, 0.4, 0)).sub(J().chase.eye || p.pos), d = goal.point('neckSpot').distanceTo(p.pos); close = Math.min(close, d); if (p.vel.y < -3 && t > 1) p.vel.y = -3;
  const want = t < 0.35 ? dir(V(0.1, 0, -1)) : t < 1.35 ? dir(V(0.75, 0.3, -1)) : goal.dead || close < 5 ? NORTH : dir(neck); look = dir(look.lerp(want, 0.2)); const on = t > 0.6 && t < 1.35 || t > 1.75 && d > 13 && d < 30 && !goal.dead;
  return { look: look.clone(), hooks: [on], reel: on, slash: t > 1.5 && d < 24 && close >= 4.6 && !goal.dead }; }; };
// Between two giants standing side by side: one charged slash, both necks.
const two = () => { put(V(-0.4, 17, 128), NORTH, V(0, 4, -24)); goal = giant(-2.3, 85); const b = giant(2.3, 85); let look = NORTH.clone(), on = false, gone = false; return (p) => { const mid = goal.point('neckSpot').lerp(b.point('neckSpot'), 0.5).add(V(0, 0.9, 0)), d = mid.distanceTo(p.pos); if (d < 26 && d > 3 && !goal.dead) p.vel.lerp(to(p.pos, mid).multiplyScalar(26), 0.15); else p.vel.y = Math.max(p.vel.y, -2); look = dir(look.lerp(to(J().chase.eye || p.pos, mid), 0.2)); if (d < 3.2) gone = true; return { look: goal.dead || gone ? NORTH.clone() : look.clone(), slash: d < 24 && !gone }; }; };
export function clip(kind) { STATES.clip = [0, { front: face, run, two }[kind] || kill]; return stage('clip'); }
export const tick = (dt = 1 / 60) => { J().shot++; J().step(dt); return J().game.time; };
export function stage(name) {
  J().shot = (J().shot || 0) + 1;
  const j = J(), [time, set, red] = STATES[name]; j.game.reset(); j.view.reset(); j.hud.reset(); document.getElementById('cross').classList.remove('nothing'); j.hud.last = {}; j.game.gauge.left = 2.4; j.game.run = null; const act = set(); j.game.events.length = 0; j.game.time = 0;
  j.input.read = (look, eye) => { const i = { x: 0, y: 0, stop: false, reel: false, jumpPressed: false, hooks: [false], snap: true, vertical: 0, slash: false, slashTap: false, focus: false, taps: [], look, eye, ...act(j.game.player) }; j.chase.comeTo(i.look); return i; };
  window.enough = false; for (let t = 0; t < time * 3 && (t < time || name === 'hand') && !window.enough; t += 1 / 60) j.step(1 / 60);
 j.view.renderer.shadowMap.needsUpdate = true; j.view.render();
  const p = j.game.player, a = p.aim[0]; return { ok: a.ok, inRange: a.inRange, kind: a.kind, giant: !!a.giant, dist: Math.round(a.dist), primed: p.primed, charged: p.charged, hook: p.hooks[0].state, on: [...document.querySelectorAll('.mark.on, .target.on')].map((e) => e.getAttribute('class') + ' ' + (e.dataset.what || '')) };
}
