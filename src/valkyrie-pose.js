// How the ice valkyrie moves: her, her flying horse and her spear, every joint from what she's doing. The rules (valkyrie.js) say what that is, art/valkyrie-art.js puts her look on it.
// The rules keep, on her: pos (where the horse's hooves would stand, or her own feet), yaw, speed, act, t (seconds in it), afoot, cut { head, spear }, look (the point her spear goes for, or null), and may add pitch (nose up) and bank (left side down). Then `moveValkyrie(w, dt)` once a tick, after she has moved. When her horse is gone: `unseat(w)`.
// Inside, the horse is one unit tall at the shoulder and faces -z, like the model.
import { THREE, V, clamp, clamp01, dir, lerp } from './math.js';
import { body, horseBones } from './art/valkyrie.js';
import { prints } from './prints.js';

// Seconds each act takes, and the moments in it that count. 'fly', 'charge', 'fall', 'stand' and 'run' go on as long as they like.
export const VALKYRIE = {
  size: 3.4, // meters at the horse's shoulder
  aim: { time: 1.2, cry: 0.15, level: 0.95 }, // the battle cry with her spear up, then it comes down level
  pass: { time: 0.9 }, // she missed: up and away
  reel: { time: 1.5, back: 0.22, up: 1.2 }, // a parry, riding or on foot: thrown back by `back`, hanging there open, and pulling herself together from `up` on. Mike: "she just like reels back a little bit and then you can go in for the kill"
  land: { time: 0.5 }, thrust: { time: 0.75, hit: 0.32 }, dead: { time: 1.1 },
};
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), TAU = Math.PI * 2, SIDES = ['L', 'R'], k_ = (n) => (n === 'L' ? -1 : 1);
const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); }, bump = (x, a, b, c, d) => smooth((x - a) / (b - a)) * (1 - smooth((x - c) / (d - c))), rx = (a) => new THREE.Quaternion().setFromAxisAngle(X, a), about = (v, a) => new THREE.Quaternion().setFromAxisAngle(v, a), swing = (a, b) => new THREE.Quaternion().setFromUnitVectors(a, dir(b));
const build = (bones) => ({ bones, way: Object.fromEntries(Object.entries(bones).map(([n, [, a, b]]) => [n, dir(b.clone().sub(a))])), long: Object.fromEntries(Object.entries(bones).map(([n, [, a, b]]) => [n, a.distanceTo(b)])) });
export const MOUNTED = build({ ...horseBones(), ...body(false).bones }), AFOOT = build(body(true).bones);
const SEAT = MOUNTED.bones.her_hips[1], FEET = AFOOT.bones.her_hips[1], SPEAR = dir(V(0.035, -0.035, -1)), TIP = 2.62 * 0.84, BUTT = 1.35 * 0.84, STAND = 0.74, ANKLE = [0.75, 2.05]; // her spear as modeled, and how high her hips are standing

// --- The horse. Each leg goes round three shapes, as angles forward from straight down: pushing back, folded on its way forward, and reaching.
const GAIT = { fore: [[-0.38, -0.34, -0.42, -0.62], [0.1, 0.96, -0.68, -0.85], [0.42, 1.25, 0.8, 0.86]], hind: [[-0.16, -1.2, -0.81, -0.98], [0.43, -0.74, 0.6, 0.6], [0.62, -0.35, 0.12, 0.2]] }, ORDER = ['upper', 'lower', 'shank', 'hoof'];
const round = (keys, u) => { const n = keys.length, x = ((u % 1) + 1) % 1 * n, i = Math.floor(x), t = smooth(x - i); return keys[i].map((a, k) => lerp(a, keys[(i + 1) % n][k], t)); };
const BEATS = { foreL: 0, foreR: 0.16, hindL: 0.5, hindR: 0.62 };

const rest = () => ({ pitch: 0, bank: 0, lift: 0, arch: 0, neck: 0, head: 0, tail: 0, flap: -0.3, fan: 0, gather: 0, legs: 0, // the horse: `gather` holds its legs still, tucked (1), and `legs` turns the fore ones up
  hip: [0, 0, 0], lean: 0, twist: 0, chest: 0, look: 0, turn: 0, grip: [0.3, 0.12, -0.32], tip: 0, aside: 0, left: [-0.36, 0.02, -0.12], cape: 0.2, sway: 0, feet: { L: [-0.12, 0, 0.05, 0], R: [0.12, 0, 0.05, 0] } });
const strideOf = (v) => clamp(2.6 + v * 0.28, 2.6, 7.5);
// One of her feet at a run: planted, going straight back, or swinging through. [x, y, z, heel up]
export const step = (n, phase, v) => { const L = strideOf(v) / VALKYRIE.size, down = Math.min(0.62, 0.56 / L), u = (((phase + (n === 'L' ? 0 : 0.5)) % 1) + 1) % 1, half = down * L / 2, x = k_(n) * 0.075, c = 0.06; if (u < down) return { at: [x, 0, c - half + u * L, 0], down: true }; const s = (u - down) / (1 - down), e = s * s * (3 - 2 * s), up = Math.sin(Math.PI * s ** 0.75); return { at: [x, lerp(0.08, 0.24, clamp01(v / 12)) * up, lerp(c + half, c - half, e), 0.95 * Math.sin(Math.PI * clamp01(s * 1.35)) * clamp01(v / 6)], down: false }; };

// Knocked open: `on` while she hangs there, `hit` the jolt it starts with, `sag` once that has gone out of her.
const reeling = (t) => { const R = VALKYRIE.reel; return { on: bump(t, -0.04, R.back * 0.7, R.up, R.time), hit: bump(t, -0.04, R.back * 0.6, R.back, 0.6), sag: bump(t, R.back, 0.6, R.up, R.time) }; };
function pose(w) {
  const q = rest(), t = w.t || 0, now = w.clock, act = w.act || (w.afoot ? 'stand' : 'fly'), v = w.speed || 0; q.rate = 10; q.act = act;
  if (!w.afoot) {
    const beat = w.beat * TAU, lift = Math.sin(beat); q.grip = [0.34, 0.28, -0.24]; q.tip = 0.22; q.cape = 0.06 * Math.sin(now * 7); q.sway = 0.08 * Math.sin(now * 5); q.lean = 0.2; q.chest = 0.06 * lift; q.neck = 0.12 + 0.05 * Math.sin(beat + 0.6); q.head = -0.06; q.tail = 0.12 * Math.sin(now * 6); q.arch = 0.05 * Math.sin(w.beat * TAU); q.flap = -0.33 - 0.55 * lift; q.fan = -0.3 * Math.cos(beat); q.lift = 0.05 * Math.cos(beat); q.hip = [0, 0, 0];
    if (act === 'aim') { const A = VALKYRIE.aim, up = bump(t, 0, 0.18, 0.62, A.level), low = smooth((t - 0.6) / (A.level - 0.6)); q.grip = [lerp(0.34, 0.28, low), lerp(0.28, 0.13, low) + 0.32 * up, lerp(-0.24, -0.29, low) + 0.1 * up]; q.tip = lerp(0.22, 0, low) + 0.32 * up; q.lean = 0.2 + 0.3 * up - 0.2 * low; q.look = 0.3 * up; q.pitch = 0.32 * up; q.gather = up; q.neck = 0.12 + 0.2 * up; q.flap = lerp(q.flap, 0.05, up); q.rate = 14; }
    if (act === 'charge') { q.grip = [0.28, 0.13 + 0.012 * lift, -0.29]; q.tip = 0; q.lean = 0; q.chest = 0.03 * lift; q.neck = -0.22; q.head = 0.12; q.flap = -0.12 - 0.22 * lift; q.fan = -0.12 * Math.cos(beat); q.cape = -0.04 + 0.05 * Math.sin(now * 13); q.rate = 16; }
    if (act === 'pass') { const up = bump(t, 0, 0.2, 0.55, VALKYRIE.pass.time); q.pitch = 0.4 * up; q.gather = 0.6 * up; q.flap = lerp(q.flap, -0.75, up); q.turn = 0.7 * up; }
    if (act === 'reel') { const { on, hit, sag } = reeling(t); q.pitch = 0.62 * on + 0.16 * hit + 0.05 * on * Math.sin(t * 5); q.gather = on; q.legs = 0.3 * on * (1 + 0.45 * Math.sin(t * 13)); q.arch = -0.08 * on; q.neck = 0.12 + 0.3 * on + 0.12 * hit; q.head = 0.3 * on; q.tail = 0.3 * on * Math.sin(t * 7); q.flap = lerp(q.flap, 0.2 * Math.sin(t * 15), on); q.fan = lerp(q.fan, 0.12, on); q.lean = 0.2 + 0.6 * on + 0.3 * hit; q.twist = -0.6 * on - 0.2 * hit; q.look = 0.5 * hit + 0.3 * on; q.turn = 0.3 * sag * Math.sin(t * 4.5); q.grip = [lerp(0.34, 0.56, on), lerp(0.28, 0.4, on) + 0.12 * hit, lerp(-0.24, 0.08, on)]; q.tip = 0.22 + 0.5 * on + 0.3 * hit - 0.25 * sag; q.aside = -0.9 * on - 0.2 * hit; q.cape = 0.5 * on; q.rate = 15; }
    return q;
  }
  const breath = Math.sin(now * 2.4); q.hip = [0, -0.02, 0];
  if (act === 'stand') { q.lean = -0.14 + 0.02 * breath; q.feet = { L: [-0.13, 0, -0.14, 0], R: [0.13, 0, 0.18, 0.1] }; q.hip[1] = -0.05; q.cape = 1.2 + 0.05 * breath; q.grip = [0.3, 0.12 + 0.01 * breath, -0.26]; q.rate = 8; }
  if (act === 'run') { const p = w.phase * TAU, go = clamp01(v / 6); for (const n of SIDES) q.feet[n] = step(n, w.phase, v).at; q.hip = [0, -0.075 - 0.02 * Math.cos(2 * p + 0.6), 0]; q.lean = -0.12 - 0.36 * clamp01(v / 14); q.twist = 0.14 * go * Math.sin(p + 0.7); q.left = [-0.3, 0.06 + 0.1 * go * Math.max(0, Math.sin(p)), -0.1 - 0.24 * go * Math.sin(p)]; q.grip = [0.3, 0.13 + 0.02 * Math.cos(2 * p), -0.27 + 0.04 * go * Math.sin(p)]; q.cape = lerp(1.15, 0.12, clamp01(v / 11)) + 0.06 * Math.sin(now * 11); q.sway = 0.1 * Math.sin(p); q.rate = 20; q.exact = smooth(t / 0.25); }
  if (act === 'fall') { const o = smooth(t / 0.3), k = Math.sin(now * 9); q.hip[1] = 0.05; q.lean = -0.05 + 0.03 * k; q.look = -0.3 * o; q.feet = { L: [-0.15, 0.36, -0.26, 0.5], R: [0.15, 0.22, 0.2, 0.9] }; q.left = [-0.46, 0.42 + 0.05 * k, -0.12]; q.grip = [0.4, 0.36 - 0.04 * k, -0.16]; q.tip = 0.35; q.cape = lerp(0.2, -0.9, o) + 0.08 * k; q.rate = 14; }
  if (act === 'land') { const d = bump(t, -0.04, 0.08, 0.2, VALKYRIE.land.time); q.hip[1] = -0.05 - 0.27 * d; q.lean = -0.14 - 0.5 * d; q.look = 0.35 * d; q.feet = { L: [-0.16, 0, -0.2, 0], R: [0.16, 0, 0.22, 0.7 * d] }; q.left = [-0.34, 0.02 - 0.05 * d, -0.26]; q.grip = [0.36, 0.16, -0.18]; q.tip = 0.1 * d; q.cape = lerp(1.1, 0.1, d); q.rate = 30; }
  if (act === 'thrust') { const T = VALKYRIE.thrust, back = bump(t, 0, 0.16, 0.2, T.hit), out = bump(t, 0.2, T.hit, T.hit + 0.12, T.time); q.hip = [0, -0.07 - 0.1 * out, 0.1 * back - 0.16 * out]; q.lean = -0.2 + 0.1 * back - 0.3 * out; q.twist = -0.45 * back + 0.35 * out; q.feet = { L: [-0.11, 0, -0.14 - 0.2 * out, 0], R: [0.12, 0, 0.24, 0.35 * out] }; q.grip = [0.28, 0.2, lerp(-0.26, 0, back) - 0.26 * out]; q.left = [-0.36, 0.16, -0.1 + 0.12 * out]; q.cape = 0.9 - 0.4 * out; q.rate = 32; }
  if (act === 'reel') { const { on, hit, sag } = reeling(t), k = clamp01(v / 4), sway = Math.sin(t * 4.5); for (const n of SIDES) { const a = step(n, -w.phase, Math.max(v, 1)).at, b = [k_(n) * 0.17, 0, n === 'L' ? -0.2 : 0.3, n === 'L' ? 0 : 0.25]; q.feet[n] = a.map((x, i) => lerp(b[i], i ? x : x * 1.6, k)); } q.hip = [0.03 * sag * sway, -0.05 - 0.09 * on - 0.05 * sag, 0.14 * on]; q.lean = -0.14 + 0.62 * on + 0.25 * hit - 0.12 * sag * sway; q.twist = -0.45 * on - 0.15 * hit; q.look = 0.4 * hit + 0.45 * on; q.turn = 0.3 * sag * sway; q.left = [lerp(-0.36, -0.56, on), lerp(0.02, 0.42, on) + 0.1 * hit - 0.1 * sag, lerp(-0.12, 0.02, on)]; q.grip = [lerp(0.3, 0.6, on), lerp(0.12, 0.4, on) + 0.1 * hit - 0.08 * sag, lerp(-0.26, 0.06, on)]; q.tip = 0.35 * on + 0.35 * hit - 0.2 * sag; q.aside = -0.9 * on - 0.2 * hit; q.cape = 1.15 - 0.5 * on; q.rate = 15; }
  if (act === 'dead') { const k = smooth(t / 0.4), f = smooth((t - 0.35) / 0.55) ** 1.4; q.hip = [0, -0.05 - 0.3 * k - 0.245 * f, -0.08 * k - 0.1 * f]; q.lean = -0.14 - 0.1 * k - 1.2 * f; q.look = -0.2 * k + 0.2 * f; q.feet = { L: [-0.13, 0.02 * k, lerp(-0.06, 0.34, k) + 0.2 * f, 1.3 * k], R: [0.13, 0.02 * k, lerp(0.14, 0.36, k) + 0.22 * f, 1.3 * k] }; q.left = [-0.36, lerp(0.02, -0.06, k) + 0.08 * f, -0.12 - 0.3 * f]; q.grip = [0.34, lerp(0.12, 0.05, k) + 0.02 * f, -0.2 - 0.2 * f]; q.tip = -0.06 * k * (1 - f); q.cape = lerp(1.2, 0.05, f); q.rate = 18; }
  return q;
}
const NUM = ['hip', 'grip', 'left'];
function ease(p, q, k) { for (const n in q) if (NUM.includes(n)) p[n] = p[n].map((a, i) => lerp(a, q[n][i], k)); else if (n === 'feet') for (const s of SIDES) p.feet[s] = p.feet[s].map((a, i) => lerp(a, q.feet[s][i], k)); else if (typeof q[n] === 'number') p[n] = lerp(p[n] ?? 0, q[n], k); p.act = q.act; return p; }

// Two bones from `a` toward `b`, bent toward `pole`. Never past straight, never folded flat.
function reach(a, b, l1, l2, pole) { const u = b.clone().sub(a), near = Math.sqrt(l1 * l1 + l2 * l2 - 2 * l1 * l2 * Math.cos(0.7)), l = clamp(u.length(), near, (l1 + l2) * 0.995); dir(u.length() < 1e-6 ? u.set(0, -1, 0) : u); u.normalize(); const c = clamp((l1 * l1 + l * l - l2 * l2) / (2 * l1 * l), -1, 1), n = pole.clone().addScaledVector(u, -pole.dot(u)).normalize(); return [a.clone().addScaledVector(u, l1 * c).addScaledVector(n, l1 * Math.sqrt(1 - c * c)), a.clone().addScaledVector(u, l)]; }

// Every joint in her own frame, and in `turn` how far each bone is turned from how it's modeled.
export function solveValkyrie(p, w) {
  const S = w.afoot ? AFOOT : MOUNTED, B = S.bones, j = {}, turn = {}, root = {}, spot = (n) => { const [up, at] = B[n]; return up ? at.clone().sub(B[up][1]).applyQuaternion(turn[up]).add(j[up]) : at.clone(); }, set = (n, q, at) => { j[n] = at || spot(n); turn[n] = q; return j[n]; }, end = (n) => B[n][2].clone().sub(B[n][1]).applyQuaternion(turn[n]).add(j[n]), on = (n, v) => v.clone().sub(B[n][1]).applyQuaternion(turn[n]).add(j[n]);
  let hip = new THREE.Quaternion();
  if (!w.afoot) {
    set('hips', rx(-p.arch), B.hips[1].clone().add(V(0, p.lift, 0))); set('belly', rx(0)); set('chest', rx(p.arch)); set('neck1', rx(p.neck * 0.5)); set('neck2', rx(p.neck)); set('head', rx(p.neck + p.head)); set('tail1', about(Y, p.tail).multiply(rx(-0.1 * p.flap))); set('tail2', about(Y, p.tail * 2)); root.hips = j.hips.clone();
    for (const n in BEATS) { const f = n.startsWith('fore'), a = round(GAIT[n.slice(0, 4)], w.beat * 0.5 + BEATS[n]), hold = GAIT[n.slice(0, 4)][1]; ORDER.forEach((o, i) => { const b = `${n}_${o}`, flat = V(0, S.way[b].y, S.way[b].z), was = Math.atan2(-flat.z, -flat.y); set(b, rx(lerp(a[i], hold[i] + (f ? p.legs : 0) + (n.endsWith('L') ? 0.12 : 0), p.gather) - was)); }); }
    for (const n of SIDES) { const k = k_(n); let a = p.flap; for (let i = 1; i < 4; i++) { set(`wing${n}${i}`, about(Z, k * a)); a += p.fan * 0.5; } }
    hip = rx(p.lean * 0.35); set('her_hips', hip, on('belly', B.her_hips[1])); 
  } else { hip = about(Y, p.twist * 0.4).multiply(rx(p.lean * 0.5 + 0.5)); set('her_hips', hip, V(p.hip[0], STAND + p.hip[1], p.hip[2])); }
  root.her_hips = j.her_hips.clone(); const bend = w.afoot ? rx(p.lean + 0.5) : rx(p.lean + p.chest), chest = about(Y, p.twist).multiply(bend); set('her_chest', chest); set('her_neck', about(Y, p.twist * 0.5 + p.turn * 0.4).multiply(rx((w.afoot ? p.lean + 0.5 : p.lean) * 0.5 + p.look * 0.5))); set('her_head', about(Y, p.turn).multiply(rx(p.look)));
  if (w.afoot) { set('her_cape1', about(Y, p.sway).multiply(rx(p.cape))); set('her_cape2', about(Y, p.sway * 2).multiply(rx(p.cape * 0.92))); } else { set('her_cape1', about(Y, p.sway).multiply(rx(p.cape))); set('her_cape2', about(Y, p.sway * 2).multiply(rx(p.cape * 1.5))); }
  // Her spear: the hand goes where the grip is, and the shaft points where it should.
  const aim = SPEAR.clone().applyQuaternion(about(Y, p.aside).multiply(rx(p.tip))), at = w.afoot ? j.her_hips.clone().add(V(...p.grip)) : j.her_hips.clone().add(V(...p.grip)); if (p.point && !p.aside) aim.lerp(p.point, p.home || 0).normalize();
  const arm = (n, to, pole, hand) => { const a = `her_arm${n}`, f = `her_forearm${n}`, h = `her_hand${n}`, top = spot(a), [el, wr] = reach(top, to, S.long[a], S.long[f], pole); set(a, swing(S.way[a], el.clone().sub(top)), top); set(f, swing(S.way[f], wr.clone().sub(el)), el); set(h, hand || turn[f].clone(), wr); };
  arm('R', at, V(0.55, -0.6, 0.6), swing(SPEAR, aim)); if (w.afoot) arm('L', j.her_hips.clone().add(V(...p.left)), V(-0.6, -0.5, 0.6)); else arm('L', on('neck1', B.her_handL[1]), V(-0.7, -0.5, 0.3));
  j.grip = j.her_handR.clone().addScaledVector(aim, 0.02); j.spearTip = j.her_handR.clone().addScaledVector(aim, TIP); j.spearButt = j.her_handR.clone().addScaledVector(aim, -BUTT);
  for (const n of SIDES) { const a = `her_thigh${n}`, b = `her_shin${n}`, f = `her_foot${n}`; if (!w.afoot) { for (const q of [a, b, f]) set(q, hip); } else { const [x, y, z, tip] = p.feet[n], top = spot(a), toes = V(0, -0.22, -1).applyQuaternion(rx(-tip)), F = V(x, y + 0.075 + 0.11 * Math.sin(Math.min(tip, 1.5)), z), [kn, an] = reach(top, F, S.long[a], S.long[b], V(k_(n) * 0.12, 0.15, -1).applyQuaternion(rx(Math.min(0, p.lean + 0.7) * 1.4))); set(a, swing(S.way[a], kn.clone().sub(top)), top); set(b, swing(S.way[b], an.clone().sub(kn)), kn); const sh = an.clone().sub(kn), off = Math.atan2(sh.y * toes.z - sh.z * toes.y, sh.y * toes.y + sh.z * toes.z), ok = clamp(off, ...ANKLE); if (ok !== off) toes.applyAxisAngle(X, ok - off); /* toes up only as far as an ankle goes: then the heel lifts */ set(f, swing(S.way[f], toes), an); } j['toe' + n] = end(f); }
  j.neckCut = j.her_neck.clone().lerp(j.her_head, 0.5); j.crown = end('her_head'); j.cutspear = j.her_forearmR.clone(); return { j, turn, root };
}

export const facing = (w) => new THREE.Quaternion().setFromAxisAngle(Y, w.yaw);
// Rearing, diving and leaning turn the horse about its middle.
const MIDDLE = V(0, 0.95, 0);
export function tilted(p, w) { const m = new THREE.Matrix4(); if (w.afoot) return m; return m.makeTranslation(MIDDLE.x, MIDDLE.y, MIDDLE.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(about(Z, p.bank).multiply(rx(p.pitch)))).multiply(new THREE.Matrix4().makeTranslation(-MIDDLE.x, -MIDDLE.y, -MIDDLE.z)); }
const frame = (w, p) => new THREE.Matrix4().compose(w.pos, facing(w), V(1, 1, 1).multiplyScalar(VALKYRIE.size)).multiply(tilted(p, w));

export function moveValkyrie(w, dt) {
  const act = w.act || 'fly', v = w.speed || 0; w.clock = (w.clock || 0) + dt; w.beat = (w.beat || 0) + dt * (act === 'charge' ? 3.4 : act === 'pass' || act === 'aim' ? 2.4 : 1.7); w.phase = (w.phase || 0) + v * dt / strideOf(v);
  const q = pose(w); if (!w.afoot) { q.pitch += w.pitch || 0; q.bank += w.bank || 0; } const swap = w.pose && w.shown !== !!w.afoot; w.pose = w.pose && !swap ? ease(w.pose, q, Math.max(1 - Math.exp(-dt * q.rate), q.exact || 0)) : q; w.shown = !!w.afoot;
  const aims = ['charge', 'run', 'thrust', 'aim'].includes(act) && !w.dead; w.pose.home = lerp(w.pose.home || 0, aims && w.look && (act !== 'aim' || w.t > 0.6) ? 1 : 0, 1 - Math.exp(-dt * 9)); if (w.look) { const to = dir(w.look.clone().applyMatrix4(frame(w, w.pose).invert()).sub((w.local?.j.her_handR || SEAT))), yaw = clamp(Math.atan2(-to.x, -to.z), -0.35, 0.35), up = clamp(Math.asin(clamp(to.y, -1, 1)), -0.4, 0.4); w.pose.point = V(-Math.sin(yaw) * Math.cos(up), Math.sin(up), -Math.cos(yaw) * Math.cos(up)); if (!w.dead && act !== 'pass' && act !== 'reel') { w.pose.turn = lerp(w.pose.turn, yaw * 1.5, 0.3); } }
  w.prevLocal = swap ? null : w.local || null; w.local = solveValkyrie(w.pose, w); w.joints = valkyrieJoints(w); w.prints = w.afoot ? prints(w, act === 'dead' ? ['her_hips', 'her_chest', 'her_shinL', 'her_shinR', 'her_handL', 'toeL', 'toeR'] : ['her_footL', 'her_footR', 'toeL', 'toeR'], act === 'dead' ? 1.1 : 0.95, act === 'dead' ? 1.2 : 0.55) : []; return w;
}
// Her horse is gone: from here `pos` is her own feet, with her hips where the saddle was.
export function unseat(w, act = 'fall') { const hips = SEAT.clone().applyMatrix4(frame(w, w.pose || rest())); w.pos.copy(hips).add(V(0, -(STAND - 0.02) * VALKYRIE.size, 0)); w.prevPos?.copy(w.pos); w.afoot = true; w.act = act; w.t = 0; w.pitch = w.bank = 0; return w; }
// Every joint out in the world. The ones the rules want: spearTip, spearButt, neckCut (where her head comes off), cutspear (her elbow), head (the horse's), her_head.
export function valkyrieJoints(w) { const M = frame(w, w.pose), out = {}; for (const n in w.local.j) out[n] = w.local.j[n].clone().applyMatrix4(M); return out; }
// What of them can be hit: { bone, a, b, r }. Whatever starts with `horse` shatters it.
export function valkyrieShape(w) {
  const j = w.joints, S = VALKYRIE.size, c = w.cut || {}, out = [{ bone: 'body', a: j.her_hips, b: j.her_neck, r: 0.14 * S }]; if (!c.head) out.push({ bone: 'neck', a: j.her_neck, b: j.her_head, r: 0.08 * S }, { bone: 'head', a: j.her_head, b: j.crown, r: 0.11 * S }); if (!c.spear) out.push({ bone: 'spear', a: j.her_forearmR, b: j.her_handR, r: 0.07 * S }); for (const n of SIDES) out.push({ bone: 'leg' + n, a: j['her_thigh' + n], b: j['her_foot' + n], r: 0.07 * S });
  if (!w.afoot) { out.push({ bone: 'horse', a: j.hips, b: j.chest, r: 0.2 * S }, { bone: 'horseNeck', a: j.neck1, b: j.head, r: 0.12 * S }, { bone: 'horseHead', a: j.head, b: j.head.clone().lerp(j.neck2, -0.9), r: 0.1 * S }); for (const n in BEATS) out.push({ bone: 'horseLeg', a: j[n + '_upper'], b: j[n + '_shank'], r: 0.07 * S }); for (const n of SIDES) out.push({ bone: 'horseWing', a: j[`wing${n}1`], b: j[`wing${n}3`], r: 0.12 * S }); } return out;
}
