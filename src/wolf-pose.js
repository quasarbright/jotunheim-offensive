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
  crouch: { time: 0.8, rear: 0.45 }, // the warning before a leap: he growls with his head low, and from `rear` he stands up on his hind legs. Mike: "he growls, and then like rears up for a pounce and then jumps"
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
    // Waiting for you he stands on all four, breathing hard, and lifts his feet in pairs as he turns to follow you.
    const still = smooth(w.still || 0); if (still > 0) { for (const n of LEGS) { const f = L[n], lift = 0.11 * (w.turns || 0) * Math.max(0, Math.sin(now * 13 + (WALK[n] > 0.3 && WALK[n] < 0.8 ? Math.PI : 0))); L[n] = { ...f, x: lerp(f.x, HOME[n].x, still), y: lerp(f.y, lift, still), z: lerp(f.z, HOME[n].z, still), fold: f.fold * (1 - still), tip: f.tip * (1 - still) }; } const deep = Math.sin(now * 5); q.chest = lerp(q.chest, -0.03 + 0.014 * deep, still); q.hips = lerp(q.hips, -0.01, still); q.neck = lerp(q.neck, 0.1 + 0.025 * deep, still); q.jaw = lerp(q.jaw, 0.16 + 0.05 * deep, still); q.tailYaw = lerp(q.tailYaw, 0.16 * Math.sin(now * 1.6), still); }
  }
  if (act === 'sniff') { const low = bump(t, 0, 0.35, 0.85, WOLF.sniff.up + 0.15), high = bump(t, 0.9, 1.3, WOLF.sniff.time - 0.2, WOLF.sniff.time + 0.2), snuff = Math.sin(t * 21); q.chest = -0.2 * low; q.neck = 0.12 - 1.02 * low + 0.5 * high; q.head = -0.28 - 0.45 * low + 0.05 * low * snuff + 0.55 * high + 0.07 * high * snuff; q.headYaw = 0.35 * low * Math.sin(t * 5) + 0.3 * high * Math.sin(t * 3.4); q.tail = 0.35 * high; q.rate = 14; }
  if (act === 'howl') { const H = WOLF.howl, up = bump(t, 0, H.from, H.to, H.time), open = bump(t, H.from - 0.12, H.from + 0.1, H.to - 0.15, H.to + 0.1); q.chest = 0.04 * up - 0.06 * bump(t, 0, 0.06, 0.08, 0.2); q.hips = -0.12 * up; q.neck = lerp(0.12, 0.95, up); q.head = lerp(-0.28, 0.95 + 0.03 * Math.sin(t * 19), up); q.jaw = lerp(0.04, 0.42, open); q.tail = -0.1 * up; q.rate = 26; }
  if (act === 'crouch') { const C = WOLF.crouch, up = smooth((t - C.rear) / 0.24), d = smooth(t / 0.14) * (1 - up), shake = Math.sin(t * 55) * 0.012 * (d + up * 0.5), claw = Math.sin(t * 24) * 0.05 * up; // low over his front legs with his teeth bared, then up on his hind ones, paws high and jaws wide
    q.hips = -0.12 * d - 0.1 * up + shake; q.chest = -0.32 * d + 0.62 * up - shake; q.arch = 0.07 * d - 0.03 * up; q.ahead = -0.18 * d - 0.12 * up; q.neck = 0.02 + 0.08 * d + 0.45 * up; q.head = -0.1 + 0.05 * up; q.headRoll = 0.06 * Math.sin(t * 47) * d; q.jaw = 0.45 * d + 0.8 * up; q.tail = 0.4 * d + 0.1 * up; q.rate = 26;
    for (const n of LEGS) { const o = L[n], s = side(n); if (front(n)) { o.x = lerp(o.x, s * 0.3, up); o.y = lerp(0, 0.95, up) + claw * s; o.z = lerp(o.z, -0.72, up); o.tip = -0.5 * up; } else { o.x = lerp(o.x, s * 0.2, up); o.z = lerp(o.z, 0.42, up); } } }
  if (act === 'leap') { const o = smooth(t / 0.12), left = w.left ?? 1, shut = left < WOLF.leap.shut, gone = smooth((0.02 - left) / 0.14); // `o` shoots out to his full length, `gone` gets his feet under him once he has missed
    q.hips = 0.05; q.chest = 0.04 + 0.5 * (w.reared || 0); // he goes over from standing up to flat out
    q.arch = -0.07 * o * (1 - gone); q.ahead = 0.12 * o; q.neck = 0.1; q.head = shut ? -0.12 : 0.12; q.jaw = shut ? 0 : 0.75 * o; q.tail = 0.15; q.tailCurl = -0.05 * o;
    for (const n of LEGS) { const f = front(n), s = side(n), kick = 0.05 * s * Math.sin(t * 17); Object.assign(L[n], f ? { x: s * 0.24, y: lerp(lerp(0.15, 0.36, o), 0.12, gone), z: lerp(lerp(-0.6, -1, o), -0.72, gone) + kick, fold: 0.1, tip: lerp(-0.9 * o, 0.1, gone) } : { x: s * 0.17, y: lerp(lerp(0, 0.4, o), 0.14, gone), z: lerp(lerp(0.7, 1.3, o), 0.45, gone) + kick, fold: 0, tip: lerp(1.3 * o, 0.2, gone) }); } q.rate = shut ? 40 : 30; }
  if (act === 'land') { q.hips = -0.06; q.neck = 0; q.head = -0.1; q.jaw = 0.25; q.tail = 0.4; for (const n of LEGS) if (front(n)) { L[n].x *= 1.25; L[n].z -= 0.12; } q.rate = 34; }
  if (act === 'skid') { const T = WOLF.skid.time, d = bump(t, -0.04, 0.12, T - 0.35, T), slip = d * clamp01(v / 18), s = Math.sin(t * 7); q.hips = -0.2 * d; q.chest = -0.15 * d; q.ahead = -0.1 * d; const dive = bump(t, -0.06, 0.03, 0.14, 0.32); q.chest -= 0.06 * dive; q.neck = lerp(0.1, -0.12, d) + 0.04 * d * s - 0.4 * dive; q.head = -0.2 + 0.1 * d - 0.15 * dive; q.headYaw = 0.25 * d * (1 - clamp01(v / 18)) * s; q.headRoll = 0.12 * slip * Math.sin(t * 23); q.jaw = 0.3 * d; q.tail = 0.45 * d; q.tailYaw = 0.35 * slip * Math.sin(t * 11); for (const n of LEGS) { L[n].x *= 1 + 0.35 * d; L[n].z += (front(n) ? -0.2 : -0.12) * d; } q.rate = 26 + 14 * dive; }
  if (act === 'bite') { const B = WOLF.bite, back = bump(t, 0, 0.09, 0.11, B.shut), out = bump(t, 0.07, B.shut, B.shut + 0.07, B.time), worry = bump(t, B.shut, B.shut + 0.04, B.shut + 0.08, B.time) * Math.sin((t - B.shut) * 45); for (const n of LEGS) L[n] = foot(n, w.phase, v); // his legs keep running under it
    q.ahead = -0.12 * back + 0.3 * out; q.chest = -0.05 + 0.06 * back - 0.16 * out; q.hips = -0.06 * out; q.neck = 0.1 + 0.4 * back - 0.14 * out; q.head = -0.2 + 0.4 * back + 0.05 * out; q.headRoll = 0.3 * worry; q.headYaw = 0.12 * worry; q.jaw = t < B.shut - 0.035 ? 0.75 * smooth(t / 0.09) : 0; q.tail = 0.3; q.rate = t < B.shut - 0.035 ? 34 : 40; }
  if (act === 'stun') { const S = WOLF.stun, off = bump(t, -0.06, 0.02, 0.14, S.back), daze = smooth((t - S.back) / 0.25) * (1 - smooth((t - S.time + 0.3) / 0.3)); q.ahead = -0.1 * off; q.chest = 0.02 * off - 0.27 * daze + 0.02 * Math.sin(t * 5) * daze; q.hips = -0.2 * off - 0.12 * daze; q.neck = 0.12 + 0.55 * off - 0.55 * daze + 0.12 * daze * Math.sin(t * 5); q.head = -0.25 + 0.5 * off - 0.25 * daze; q.headRoll = 0.6 * daze * Math.sin(t * 9); q.headYaw = 0.35 * daze * Math.sin(t * 9 + 1); q.jaw = 0.3 * off + 0.16 * daze; q.roll = 0.15 * daze * Math.sin(t * 4.2); q.lie = 0; q.tail = -0.15 * daze;
    for (const n of LEGS) { L[n].x *= 1 + 0.45 * daze; if (front(n)) L[n].z -= 0.1 * daze; } q.rate = 24; }
  if (act === 'side') { const T = WOLF.side, f = smooth(t / T.over) * (w.floored ? 1 : 1 - smooth((t - T.time + T.up) / T.up)), s = w.fell === 'R' ? -1 : 1, wild = f * (0.65 + 0.35 * Math.sin(t * 3.1)), every = w.floored ? 1.1 : 0.55, u = (t % every) - every + 1.1, snap = t < T.over ? 0 : bump(u, 0.72, 0.88, 0.95, 1.08) * f, open = t < T.over ? 0.5 : bump(u, 0.62, 0.8, 0.86, 0.93); // on his side he fights to get up: he kicks, twists and snaps
    q.roll = s * (1.42 * f + 0.1 * bump(t, T.over - 0.1, T.over, T.over + 0.02, T.over + 0.18) + 0.07 * wild * Math.sin(t * 9)); q.lift = -0.13 * f; q.arch = 0.05 * wild * Math.sin(t * 7); q.neck = lerp(0.1, 0.1 + 0.1 * Math.sin(t * 7), f); q.head = -0.25 + 0.2 * snap; q.headRoll = 0.2 * wild * Math.sin(t * 11); q.jaw = lerp(0.2, 0.16, f) + 0.6 * open; q.ahead = 0.1 * snap; q.tail = 0.25 * f + 0.35 * wild * Math.sin(t * 10);
    for (const n of LEGS) { const o = L[n], fr = front(n), k = wild * Math.sin(t * 15 + (fr ? 0 : 2.2) + (side(n) > 0 ? Math.PI : 0)); o.y = (0.16 + 0.11 * k) * f; o.z += (fr ? -0.12 : 0.12) * f + 0.26 * k; o.x = lerp(o.x, side(n) * 0.15, f); o.fold = (fr ? 0.5 : 0) * f + 0.35 * Math.max(0, k); o.tip = 0.5 * f; } q.rate = 34; }
  if (act === 'dead') { const f = smooth(t / 0.7) ** 1.5, s = w.fell === 'R' ? -1 : 1; q.roll = s * 1.42 * f; q.lie = lerp(0.42, 0.42, f); q.lift = -0.13 * f; q.chest = -0.2 * bump(t, 0, 0.2, 0.3, 0.8); q.hips = -0.12 * bump(t, 0, 0.3, 0.3, 0.8); q.neck = lerp(0.1, -0.1, f); q.head = -0.3; q.jaw = 0.2; q.tail = 0.25 * f; for (const n of LEGS) { const o = L[n], fr = front(n); o.y = 0.1 * f; o.z += (fr ? -0.14 : 0.14) * f; o.x = lerp(o.x, side(n) * 0.15, f); o.fold = (fr ? 0.5 : 0) * f; o.tip = 0.5 * f; } q.rate = 20; }
  // A leg that's off is held up, and he dips over it.
  if (w.cut && !['dead', 'leap'].includes(act) && act !== 'side') for (const n of LEGS) if (w.cut[n]) { const swing = act === 'run' ? 0.1 * Math.sin(w.phase * TAU) : 0; Object.assign(L[n], { x: HOME[n].x, y: 0.12, z: (front(n) ? -0.42 : 0.5) + swing, fold: front(n) ? 0.35 : -0.1, tip: 0.4 }); if (front(n)) q.chest -= 0.05; else q.hips -= 0.05; }
  if (['run', 'bite', 'skid', 'land'].includes(act)) q.chest -= 0.17 * (w.heavy || 0), q.hips -= 0.08 * (w.heavy || 0); // he comes down heavy, and runs on out of it
  if (w.look && !w.dead && !['howl', 'sniff', 'stun', 'skid'].includes(act)) { const v = local(w, w.look), side = act === 'side'; if (side && w.pose) v.applyMatrix4(rolled(w.pose).invert()); const yaw = Math.atan2(-v.x, -v.z), far = Math.hypot(v.x, v.z), high = Math.atan2(v.y - 0.9, far), bite = act === 'bite';
    if (side) { const k = clamp01(t / WOLF.side.over); q.neck += clamp(high, -0.7, 0.8) * 0.6 * k; q.head += clamp(high, -0.7, 0.9) * 0.9 * k; if (Math.abs(yaw) < 2) q.headYaw += clamp(yaw, -0.7, 0.7) * k; }
    else if (Math.abs(yaw) < 2) { q.neckYaw = clamp(yaw, -1.2, 1.2) * (bite ? 0.5 : act === 'leap' ? 0.3 : 0.45); q.headYaw += clamp(yaw, -1.2, 1.2) * (act === 'leap' ? 0.3 : 0.5); if (bite) q.headRoll -= 0.35 * clamp(yaw, -1, 1); q.head += clamp(high, -0.6, 0.7) * (bite ? 0.9 : 0.7); } }
  return q;
}
// `p` moves toward `q`, everything at the same rate, so one act runs into the next without a jump.
function ease(p, q, k, legs = k) { for (const n in q) if (n === 'legs') for (const l of LEGS) for (const m of ['x', 'y', 'z', 'fold', 'tip']) p.legs[l][m] = lerp(p.legs[l][m], q.legs[l][m], legs); else if (typeof q[n] === 'number' && !(n === 'roll' && q.whole)) p[n] = lerp(p[n] ?? 0, q[n], k); if (q.whole) p.roll = q.roll; return p; }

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
  // A bite in the middle of a run doesn't break his stride: `gait` says how far his feet are tied to the ground he covers.
  w.still = clamp01((w.still || 0) + (w.speed < 2 ? 4 : -7) * dt); w.turns = lerp(w.turns || 0, clamp01(Math.abs(w.yaw - (w.prevYaw ?? w.yaw)) / (dt || 1) / 1.2), 1 - Math.exp(-dt * 10));
  w.reared = w.act === 'crouch' ? smooth((w.t - WOLF.crouch.rear) / 0.24) : (w.reared || 0) * Math.exp(-dt * 12);
  const act = w.dead ? 'dead' : w.act, gait = act === 'run' || act === 'bite'; w.heavy = w.was === 'leap' && act !== 'leap' && !w.dead ? 1 : (w.heavy || 0) * Math.exp(-dt * 6); w.was = act; w.gait = gait ? Math.min(1, (w.gait || 0) + dt / 0.25) : 0;
  const q = pose(w), k = Math.max(1 - Math.exp(-dt * q.rate), q.exact || 0); w.pose = w.pose ? ease(w.pose, q, k, gait ? Math.max(k, smooth(w.gait)) : k) : q; if (Math.abs(w.pose.roll) > 5.5 && !q.whole) w.pose.roll -= Math.sign(w.pose.roll) * TAU; w.prevLocal = w.local || null; w.local = solveWolf(w.pose); w.joints = wolfJoints(w); w.prints = prints(w, LEGS.filter((n) => !w.cut?.[n]).map((n) => 'toe' + n), 1.1, 0.4); return w;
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
