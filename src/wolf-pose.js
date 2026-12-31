// How the frost wolf moves: every joint of him from what he's doing. The rules (wolf.js) say what that is, art/wolf-art.js stretches his skin over it.
// The rules keep, on the wolf: pos (on the surface under him), yaw, up (what he stands on faces that way), speed, act, t (seconds in it), cut { FL, FR, HL, HR, tail, head }, look (a point, or null). Then `moveWolf(w, dt)` once a tick, after he has moved.
// Inside, he's one unit tall at the shoulder and faces -z, like the model.
import { THREE, V, clamp, clamp01, dir, lerp } from './math.js';
import { REST, joints } from './art/wolf.js';
import { prints } from './prints.js';

// Seconds each act takes, and the moments in it that count.
export const WOLF = {
  size: 4.5, // meters at the shoulder
  sniff: { time: 2, up: 1.1 }, // nose to the ground, then up in the air from `up` on
  howl: { time: 0.8, from: 0.12, to: 0.65 }, // his nose is up and his mouth open between those
  crouch: { time: 0.26 }, // the warning before a leap
  leap: { shut: 0.12 }, // his jaws shut that long before `left` runs out, if the rules keep `left`
  bite: { time: 0.42, shut: 0.2 }, land: { time: 0.12 },
  skid: { time: 0.4 }, // a leap that got nobody: he slides on with his front legs braced and his neck stretched out low, then gathers himself
  stun: { time: 1, back: 0.3 }, // thrown back off the wall for `back`, then he stands there dazed
  side: { time: 2.4, over: 0.35, up: 0.5 }, // a leg off: down on that side within `over`, and up again in the last `up`, or never with two off
  dead: { time: 1 },
};
export const LEGS = ['FL', 'FR', 'HL', 'HR'];
const at = ([x, y, z], k = 1) => V(x * k, y, z), mid = (a, b, t) => a.clone().lerp(b, t), smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); }, bump = (x, a, b, c, d) => smooth((x - a) / (b - a)) * (1 - smooth((x - c) / (d - c))), TAU = Math.PI * 2, X = V(1, 0, 0), Y = V(0, 1, 0);
// His bones as modeled: { name: [parent, where it turns, where it ends] }, and which way each one points.
export const BONES = joints(REST); const WAY = Object.fromEntries(Object.entries(BONES).map(([n, [, a, b]]) => [n, dir(b.clone().sub(a))])), LONG = Object.fromEntries(Object.entries(BONES).map(([n, [, a, b]]) => [n, a.distanceTo(b)]));
export const LIMB = { FL: 'foreL', FR: 'foreR', HL: 'hindL', HR: 'hindR', tail: 'tail', head: 'head' }; // what the look calls each part that comes off
const CUT = { leg: 0.56, neck: 0.62, tail: 0.55 }, NECK_UP = Math.atan2(WAY.neck.y, -WAY.neck.z); // where along the shank, the neck and the root of the tail a cut goes
const front = (n) => n[0] === 'F', side = (n) => (n[1] === 'L' ? -1 : 1), HOME = Object.fromEntries(LEGS.map((n) => [n, V(side(n) * (front(n) ? 0.18 : 0.15), 0, front(n) ? -0.5 : 0.5)])); // where each foot stands

// --- Running. His feet go by how far he has come, so they never slide.
export const strideOf = (speed) => clamp(5 + speed * 0.3, 5, 22); // meters from one landing of a foot to its next
const SWEEP = 0.72, WALK = { HL: 0, FL: 0.25, HR: 0.5, FR: 0.75 }, GALLOP = { HL: 0, HR: 0.12, FL: 0.46, FR: 0.6 };
const gallop = (speed) => smooth((speed - 7) / 9);
export const foot = (n, phase, speed) => { // where one foot is: on the ground going straight back, or swinging forward
  const g = gallop(speed), L = strideOf(speed) / WOLF.size, down = Math.min(0.64, SWEEP / L), u = (((phase - lerp(WALK[n], GALLOP[n], g)) % 1) + 1) % 1, home = HOME[n], c = home.z + (front(n) ? -0.02 : -0.06) * g, half = down * L / 2, f = front(n);
  if (u < down) return { x: home.x, y: 0, z: c - half + u * L, fold: 0, tip: 0, down: true };
  const s = (u - down) / (1 - down), e = s * s * (3 - 2 * s), up = Math.sin(Math.PI * s ** 0.8); return { x: home.x * (1 - 0.15 * up), y: lerp(0.1, f ? 0.17 : 0.15, g) * up, z: lerp(c + half, c - half, e) - 0.05 * Math.sin(TAU * s) * g, fold: (f ? 0.8 : -0.3) * up * lerp(0.6, 1, g), tip: 0.9 * Math.sin(Math.PI * clamp01(s * 1.6)) - 0.25 * Math.sin(Math.PI * clamp01(s * 2 - 1)), down: false };
};
// The pose, as numbers: heights of hips and shoulders over how he's modeled, `arch` of his back, `ahead` (forward is positive), and angles up from level for neck and head, all in his own frame. `roll`, `lie`: over his long side, and round what height.
const rest = () => ({ hips: 0, chest: 0, arch: 0, ahead: 0, roll: 0, lie: 0.45, lift: 0, pitch: 0, neck: 0.2, neckYaw: 0, head: -0.3, headYaw: 0, headRoll: 0, jaw: 0.04, tail: 0, tailCurl: 0, tailYaw: 0, legs: Object.fromEntries(LEGS.map((n) => [n, { x: HOME[n].x, y: 0, z: HOME[n].z, fold: 0, tip: 0 }])) });

function pose(w) {
  const q = rest(), t = w.t || 0, now = w.clock, breath = Math.sin(now * 2.2), v = w.speed || 0, L = q.legs, act = w.dead ? 'dead' : w.act || 'stand'; q.rate = 12;
  if (act === 'stand') { q.chest = -0.02 + 0.012 * breath; q.neck = 0.12 + 0.03 * breath; q.tailYaw = 0.18 * Math.sin(now * 1.3); q.rate = 7; }
  if (act === 'run') {
    const g = gallop(v), p = w.phase * TAU, go = smooth(v / 2); for (const n of LEGS) L[n] = foot(n, w.phase, v);
    q.chest = lerp(-0.06 + 0.015 * Math.sin(2 * p), -0.1 + 0.07 * Math.cos(p - 5.3), g) * go; q.hips = lerp(-0.03 - 0.015 * Math.sin(2 * p), -0.12 + 0.075 * Math.cos(p - 2.2), g) * go; // his front goes up as the hind feet push, and his hips as the front ones land
    q.arch = g * (0.01 + 0.055 * Math.cos(p - 5.6)); q.neck = lerp(0.1, 0.02 - 0.12 * Math.cos(p - 5.3), g); q.head = lerp(-0.28, -0.14 + 0.05 * Math.cos(p - 5.3), g); q.jaw = lerp(0.05, 0.3 + 0.08 * Math.cos(p), g); q.tail = lerp(0, 0.4 + 0.12 * Math.cos(p - 1), g); q.tailCurl = 0.06 * g; q.tailYaw = 0.12 * Math.sin(p); q.rate = 22; q.exact = smooth(t / 0.25); // once he's in it nothing lags, or his feet would slide
  }
  if (act === 'sniff') { const low = bump(t, 0, 0.35, 0.85, WOLF.sniff.up + 0.15), high = bump(t, 0.9, 1.3, WOLF.sniff.time - 0.2, WOLF.sniff.time + 0.2), snuff = Math.sin(t * 21); q.chest = -0.2 * low; q.neck = 0.12 - 1.02 * low + 0.5 * high; q.head = -0.28 - 0.45 * low + 0.05 * low * snuff + 0.55 * high + 0.07 * high * snuff; q.headYaw = 0.35 * low * Math.sin(t * 5) + 0.3 * high * Math.sin(t * 3.4); q.tail = 0.35 * high; q.rate = 14; }
  if (act === 'howl') { const H = WOLF.howl, up = bump(t, 0, H.from, H.to, H.time), open = bump(t, H.from - 0.12, H.from + 0.1, H.to - 0.15, H.to + 0.1); q.chest = 0.04 * up - 0.06 * bump(t, 0, 0.06, 0.08, 0.2); q.hips = -0.12 * up; q.neck = lerp(0.12, 0.95, up); q.head = lerp(-0.28, 0.95 + 0.03 * Math.sin(t * 19), up); q.jaw = lerp(0.04, 0.42, open); q.tail = -0.1 * up; q.rate = 26; }
  if (act === 'crouch') { const d = smooth(t / 0.22), shake = Math.sin(t * 40) * 0.008 * d; q.hips = -0.02 * d + shake; q.chest = -0.34 * d - shake; q.ahead = -0.1 * d; q.neck = 0.05 + 0.2 * d; q.head = -0.12; q.jaw = 0.45 * d; q.tail = 0.55 * d; q.rate = 24; }
  if (act === 'leap') { const o = smooth(t / 0.16), shut = w.left !== undefined && w.left < WOLF.leap.shut; q.hips = 0.05; q.chest = 0.02; q.arch = -0.04 * o; q.neck = 0.12; q.head = 0.05; q.jaw = shut ? 0 : 0.62 * o; q.tail = 0.4;
    for (const n of LEGS) Object.assign(L[n], front(n) ? { x: side(n) * 0.2, y: lerp(0.1, 0.42, o), z: lerp(-0.5, -0.94 - 0.05 * side(n), o), fold: 0.25, tip: -0.5 * o } : { x: side(n) * 0.16, y: lerp(0, 0.34, o), z: lerp(0.62, 1.05 + 0.04 * side(n), o), fold: 0, tip: 0.9 * o }); q.rate = shut ? 40 : 26; }
  if (act === 'land') { const d = bump(t, -0.05, 0.08, 0.14, WOLF.land.time); q.chest = -0.2 * d; q.hips = -0.04 - 0.08 * d; q.neck = -0.05; q.head = -0.05; q.jaw = 0.1; q.tail = 0.3 * d; q.rate = 30; }
  if (act === 'skid') { const T = WOLF.skid.time, d = bump(t, -0.04, 0.12, T - 0.35, T), slip = d * clamp01(v / 18), s = Math.sin(t * 7); q.hips = -0.2 * d; q.chest = -0.15 * d; q.ahead = -0.1 * d; const dive = bump(t, -0.06, 0.03, 0.14, 0.32); q.chest -= 0.06 * dive; q.neck = lerp(0.1, -0.12, d) + 0.04 * d * s - 0.4 * dive; q.head = -0.2 + 0.1 * d - 0.15 * dive; q.headYaw = 0.25 * d * (1 - clamp01(v / 18)) * s; q.headRoll = 0.12 * slip * Math.sin(t * 23); q.jaw = 0.3 * d; q.tail = 0.45 * d; q.tailYaw = 0.35 * slip * Math.sin(t * 11); for (const n of LEGS) { L[n].x *= 1 + 0.35 * d; L[n].z += (front(n) ? -0.2 : -0.12) * d; } q.rate = 26 + 14 * dive; }
  if (act === 'bite') { const B = WOLF.bite, back = bump(t, 0, 0.1, 0.16, B.shut), out = bump(t, 0.16, B.shut, B.shut + 0.06, B.time); q.ahead = -0.12 * back + 0.24 * out; q.chest = -0.12 * out - 0.06 * back; q.hips = -0.08 * out; q.neck = 0.12 + 0.35 * back - 0.1 * out; q.head = -0.2 + 0.25 * back; q.jaw = t < B.shut ? 0.62 * smooth(t / 0.12) : 0; q.rate = t < B.shut ? 30 : 36; }
  if (act === 'stun') { const S = WOLF.stun, off = bump(t, -0.06, 0.02, 0.14, S.back), daze = smooth((t - S.back) / 0.25) * (1 - smooth((t - S.time + 0.3) / 0.3)); q.ahead = -0.1 * off; q.chest = 0.02 * off - 0.27 * daze + 0.02 * Math.sin(t * 5) * daze; q.hips = -0.2 * off - 0.12 * daze; q.neck = 0.12 + 0.55 * off - 0.55 * daze + 0.12 * daze * Math.sin(t * 5); q.head = -0.25 + 0.5 * off - 0.25 * daze; q.headRoll = 0.6 * daze * Math.sin(t * 9); q.headYaw = 0.35 * daze * Math.sin(t * 9 + 1); q.jaw = 0.3 * off + 0.16 * daze; q.roll = 0.15 * daze * Math.sin(t * 4.2); q.lie = 0; q.tail = -0.15 * daze;
    for (const n of LEGS) { L[n].x *= 1 + 0.45 * daze; if (front(n)) L[n].z -= 0.1 * daze; } q.rate = 24; }
  if (act === 'side') { const T = WOLF.side, f = smooth(t / T.over) * (w.floored ? 1 : 1 - smooth((t - T.time + T.up) / T.up)), s = w.fell === 'R' ? 1 : -1, kick = Math.sin(t * 13) * f, snap = w.floored ? bump(t % 1.1, 0.75, 0.9, 0.95, 1.02) : 0; q.roll = s * 1.42 * f; q.lift = -0.13 * f; q.neck = lerp(0.1, 0.05 + 0.12 * Math.sin(t * 5), f); q.head = -0.3 + 0.2 * snap; q.headYaw = 0.3 * f * Math.sin(t * 4); q.jaw = lerp(0.2, 0.35, f) + 0.3 * snap; q.tail = 0.25 * f; for (const n of LEGS) { const o = L[n], fr = front(n), k = kick * (fr ? 1 : -1) * side(n); o.y = (0.12 + 0.05 * k) * f; o.z += ((fr ? -0.14 : 0.14) + 0.16 * k) * f; o.x = lerp(o.x, side(n) * 0.15, f); o.fold = ((fr ? 0.5 : 0) + 0.3 * k) * f; o.tip = 0.5 * f; } q.rate = 26; }
  if (act === 'dead') { const f = smooth(t / 0.7) ** 1.5, s = w.fell === 'R' ? 1 : -1; q.roll = s * 1.42 * f; q.lie = lerp(0.42, 0.42, f); q.lift = -0.13 * f; q.chest = -0.2 * bump(t, 0, 0.2, 0.3, 0.8); q.hips = -0.12 * bump(t, 0, 0.3, 0.3, 0.8); q.neck = lerp(0.1, -0.1, f); q.head = -0.3; q.jaw = 0.2; q.tail = 0.25 * f; for (const n of LEGS) { const o = L[n], fr = front(n); o.y = 0.1 * f; o.z += (fr ? -0.14 : 0.14) * f; o.x = lerp(o.x, side(n) * 0.15, f); o.fold = (fr ? 0.5 : 0) * f; o.tip = 0.5 * f; } q.rate = 20; }
  // A leg that's off is held up, and he dips over it.
  if (w.cut && !['dead', 'leap'].includes(act) && act !== 'side') for (const n of LEGS) if (w.cut[n]) { const swing = act === 'run' ? 0.1 * Math.sin(w.phase * TAU) : 0; Object.assign(L[n], { x: HOME[n].x, y: 0.12, z: (front(n) ? -0.42 : 0.5) + swing, fold: front(n) ? 0.35 : -0.1, tip: 0.4 }); if (front(n)) q.chest -= 0.05; else q.hips -= 0.05; }
  if (w.look && !w.dead && !['howl', 'sniff', 'stun', 'side', 'skid'].includes(act)) { const v = local(w, w.look), yaw = Math.atan2(-v.x, -v.z), far = Math.hypot(v.x, v.z); if (Math.abs(yaw) < 2) { q.neckYaw = clamp(yaw, -0.75, 0.75) * 0.6; q.headYaw += clamp(yaw, -1.1, 1.1) * 0.5; q.head += clamp(Math.atan2(v.y - 0.9, far), -0.5, 0.5) * 0.7; } }
  return q;
}
// `p` moves toward `q`, everything at the same rate, so one act runs into the next without a jump.
function ease(p, q, k) { for (const n in q) if (n === 'legs') for (const l of LEGS) for (const m of ['x', 'y', 'z', 'fold', 'tip']) p.legs[l][m] = lerp(p.legs[l][m], q.legs[l][m], k); else if (typeof q[n] === 'number' && !(n === 'roll' && q.whole)) p[n] = lerp(p[n] ?? 0, q[n], k); if (q.whole) p.roll = q.roll; return p; }

// Every joint in his own frame, one unit tall, and in `turn` how far each bone is turned from how he's modeled.
export function solveWolf(p) {
  const j = {}, turn = {}, rx = (a) => new THREE.Quaternion().setFromAxisAngle(X, a), under = (n, q) => { const [up, at] = BONES[n]; j[n] = up ? at.clone().sub(BONES[up][1]).applyQuaternion(turn[up]).add(j[up]) : at.clone(); turn[n] = q; return j[n]; }, end = (n) => BONES[n][2].clone().sub(BONES[n][1]).applyQuaternion(turn[n]).add(j[n]);
  const tip = Math.atan2(p.chest - p.hips, 0.52), A = p.arch * 4; under('hips', rx(tip + A)).add(V(0, p.hips, -p.ahead)); under('belly', rx(tip)); under('chest', rx(tip - A)); j.breast = end('chest'); j.rump = end('hips');
  const spin = (a) => new THREE.Quaternion().setFromAxisAngle(Y, a); under('neck', spin(p.neckYaw).multiply(rx(p.neck - NECK_UP))); under('head', spin(p.neckYaw + p.headYaw).multiply(rx(p.head - REST.aim)).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), p.headRoll))); under('jaw', turn.head.clone().multiply(rx((REST.jaw - p.jaw) * 1.6)));
  j.neckCut = j.neck.clone().lerp(j.head, CUT.neck); const on = (y, f) => V(0, y, -f).applyQuaternion(rx(REST.aim)).applyQuaternion(turn.head).add(j.head); j.snout = on(0, 0.36); j.mouth = on(-0.09, 0.28);
  for (let i = 1, a = -p.tail, y = 0; i < 5; i++) { y += p.tailYaw * 0.4; under('tail' + i, turn.hips.clone().multiply(spin(y)).multiply(rx(a))); a -= p.tailCurl; } j.tailCut = j.tail1.clone().lerp(j.tail2, CUT.tail); j.tailEnd = end('tail4');
  for (const n of LEGS) leg(j, turn, n, p.legs[n]); return { j, turn, root: j.hips.clone() };
}
// One leg down to its foot. The elbow and the hock only ever bend back, and the knee and the wrist the other way, each within what a wolf's can.
const down = (v) => Math.atan2(v.z, -v.y), BEND = { F: [-0.35, 1.9], H: [0.3, 2.1], tight: 0.62 };
function leg(j, turn, n, o) {
  const f = front(n), name = LIMB[n], bone = (k) => `${name}_${k}`, [up, at] = BONES[bone('upper')], top = at.clone().sub(BONES[up][1]).applyQuaternion(turn[up]).add(j[up]), A = LONG[bone('upper')], C = LONG[bone('lower')], P = LONG[bone('shank')], toes = WAY[bone('paw')].clone().multiplyScalar(LONG[bone('paw')]).applyAxisAngle(X, -o.tip), F = V(o.x, o.y, o.z).sub(toes), reach = (A + C) * 0.99, near = Math.sqrt(A * A + C * C - 2 * A * C * Math.cos(BEND.tight));
  // The shank leans toward the shoulder or hip as far as it must for the rest of the leg to get there.
  const lean = Math.atan2(top.z - F.z, top.y - F.y), own = f ? 0.12 : 0.3, side = (top.x - F.x) * 0.25, hock = (a) => F.clone().add(V(side, Math.cos(a), Math.sin(a)).setLength(P)); let th = clamp(lerp(own, lean, 0.45), -0.75, 0.95) - o.fold, H = hock(th); for (let i = 0; i < 14 && H.distanceTo(top) > reach; i++) { th = lerp(th, lean, 0.25); H = hock(th); }
  const u = dir(H.clone().sub(top)), l = clamp(H.distanceTo(top), near, reach), cos = clamp((A * A + l * l - C * C) / (2 * A * l), -1, 1), way = f ? 1 : -1, bend = V(0, 0, way).addScaledVector(u, -u.z * way).normalize(), K = top.clone().addScaledVector(u, A * cos).addScaledVector(bend, A * Math.sqrt(1 - cos * cos)); H = K.clone().addScaledVector(dir(top.clone().addScaledVector(u, l).sub(K)), C);
  const e = dir(F.sub(H)); let off = Math.atan2(Math.sin(down(e) - down(H.clone().sub(K))), Math.cos(down(e) - down(H.clone().sub(K)))) * way; if (off < -2.3) off += TAU; const ok = clamp(off, ...BEND[n[0]]); if (ok !== off) e.applyAxisAngle(X, (off - ok) * way); // turned back to where the joint stops
  const foot = H.clone().addScaledVector(e, P); j['top' + n] = top; j['knee' + n] = K; j['hock' + n] = H; j['foot' + n] = foot; j['cut' + n] = H.clone().lerp(foot, CUT.leg); j['toe' + n] = foot.clone().add(toes); for (const [k, a, b] of [['upper', top, K], ['lower', K, H], ['shank', H, foot], ['paw', foot, j['toe' + n]]]) turn[bone(k)] = new THREE.Quaternion().setFromUnitVectors(WAY[bone(k)], dir(b.clone().sub(a)));
}

// From his own frame to the world. `up`: on a wall he stands out from it, and a yaw into it takes him up.
export const facing = (yaw, up = Y) => new THREE.Quaternion().setFromUnitVectors(Y, up).multiply(new THREE.Quaternion().setFromAxisAngle(Y, yaw));
const local = (w, p) => p.clone().sub(w.pos).applyQuaternion(facing(w.yaw, w.lean || w.up).invert()).divideScalar(WOLF.size);
// What's turned as a whole: rolling over, round a line along him.
export function rolled(p) { return new THREE.Matrix4().makeTranslation(0, p.lie + p.lift, 0).multiply(new THREE.Matrix4().makeRotationZ(p.roll)).multiply(new THREE.Matrix4().makeTranslation(0, -p.lie, 0)); }

export function moveWolf(w, dt) {
  w.clock = (w.clock || 0) + dt; w.phase = (w.phase || 0) + (w.speed || 0) * dt / strideOf(w.speed || 0); w.lean ||= (w.up || Y).clone(); w.lean.lerp(w.up || Y, 1 - Math.exp(-dt * 14)).normalize(); if (w.lean.lengthSq() < 0.5) w.lean.copy(w.up || Y);
  const q = pose(w); w.pose = w.pose ? ease(w.pose, q, Math.max(1 - Math.exp(-dt * q.rate), q.exact || 0)) : q; if (Math.abs(w.pose.roll) > 5.5 && !q.whole) w.pose.roll -= Math.sign(w.pose.roll) * TAU; w.prevLocal = w.local || null; w.local = solveWolf(w.pose); w.joints = wolfJoints(w); w.prints = prints(w, LEGS.filter((n) => !w.cut?.[n]).map((n) => 'toe' + n), 1.1, 0.4); return w;
}
// Every joint out in the world. The ones the rules want: neckCut (where his head comes off), mouth, tailCut, cutFL and so on.
export function wolfJoints(w) {
  const M = new THREE.Matrix4().compose(w.pos, facing(w.yaw, w.lean), V(1, 1, 1).multiplyScalar(WOLF.size)).multiply(rolled(w.pose)), out = {}; for (const n in w.local.j) out[n] = w.local.j[n].clone().applyMatrix4(M); return out;
}
// What of him can be hit or stood in the way of: { bone, a, b, r }.
export function wolfShape(w) {
  const j = w.joints, S = WOLF.size, c = w.cut || {}, out = [{ bone: 'chest', a: j.belly, b: j.breast, r: 0.26 * S }, { bone: 'rump', a: j.belly, b: j.rump, r: 0.17 * S }]; if (!c.head) out.push({ bone: 'neck', a: j.neck, b: j.head, r: 0.15 * S }, { bone: 'head', a: j.head, b: j.snout, r: 0.13 * S }); if (!c.tail) out.push({ bone: 'tail', a: j.tailCut, b: j.tailEnd, r: 0.12 * S });
  for (const n of LEGS) { out.push({ bone: 'thigh' + n, a: j['top' + n], b: j['knee' + n], r: 0.12 * S }, { bone: 'shin' + n, a: j['knee' + n], b: j['hock' + n], r: 0.09 * S }); if (!c[n]) out.push({ bone: 'paw' + n, a: j['hock' + n], b: j['foot' + n], r: 0.09 * S }); } return out;
}
