// The laser giant going up the side of a house: how his body is at every moment of it. No rules in here: who climbs, when he stops to shoot and what a cut does is in starer.js.
// Mike: "they try to climb onto roofs", "while they are climbing, they should be able to look at you and shoot you from the wall", "if you slice a hand off while he's climbing, he can't climb", a dangle that's "similar to the one-handed dangle that the main character has", "but like he should still look heavy", and with both hands off "he should like fall away from the wall a little bit too and like turn onto his back as he falls".
// Everything is in his own frame: the wall is straight ahead of him (-z), y = 0 is the snow at its foot.
import { V, clamp, clamp01, dir } from './math.js';
import { restPose, solvePose, reach, rotY } from './giant.js';
import { RISE, between, caught, plan } from './art/falls.js';

const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); }, mix = (a, b, k) => a + (b - a) * k, SIDES = [['L', -1], ['R', 1]];
const spin = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return V(v.x * c - v.y * s, v.x * s + v.y * c, v.z); }, back = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return V(v.x, v.y * c - v.z * s, v.y * s + v.z * c); };
// How he goes up is from a photo Mike sent, "this is more what climbing looks like": one arm nearly straight, holding far over his head, the other hand at shoulder height with the elbow out and down, the knee under the high arm up at his hip and turned out,
// and the other leg long and straight under him. Then the same from the other side, nearly a third of his height further up: "Each stride of climbing should be much bigger".
// `off`: how far the middle of him is from the wall. `wide`, `apart`: how far out his hands and feet hold. `up`: how far over his hips the high hand holds, with that arm nearly straight. `low`: how far under them the foot of the straight leg is.
// `step`, `beat`: meters and seconds for a stride with each side. `limp`: the same with no feet, on his arms alone. `shift`: how far his hips go over toward the high hand, or with a minus over the straight leg. `sway`, `calm`: how long one swing on one hand takes, and how long till it's nearly gone. `gee`, `away`: how he falls, m/s² and m/s off the wall, and never further than `out`. `from`: how far out he comes up through the snow. `stride`, `pace`: his steps to the wall, meters and seconds.
export const CLIMB = { turns: { from: 0.8, stand: 1.6, kneel: 0.75, sit: 0.75, time: { stand: 2, kneel: 0.8, sit: 0.8 } }, /* on the ground for good: how far round you get before he turns (rad), how far he comes round at once, and how long (s) that takes */ off: 2.75, wide: 2.95, apart: 1.95, up: 8.95, low: -8.05, step: 9.4, beat: 4.4, shift: -0.6, limp: { step: 5.2, beat: 4 }, grab: 1.1, sway: 4.2, calm: 5.5, gee: 17, away: 3.4, out: 5, from: 4.2, stride: 2.2, pace: 0.72, slip: 0.4, over: 5.8, turn: 2.6, look: { side: 1.8, trunk: 0.66, down: 1.05, up: 0.9 } };
const HOLD = -(CLIMB.off - 0.5), TOE = -(CLIMB.off - 1.75);

// Where his hands, feet and hips are after `n` strides (a whole one is both sides), from the height `from` his hips had. At 0 his left hand is the high one and his left foot the high one, at a half it's the right ones.
// He stands up on the high foot and pulls on the high hand, both of them still, and as his weight comes up the other hand goes past it to the next hold, and the leg that was straight comes up last. `S`: how long this climb's strides are.
export function gait(from, n, limp = false, S = limp ? CLIMB.limp.step : CLIMB.step) {
  const whole = Math.floor(n), u = n - whole, H = S / 2, base = from + whole * S, second = u >= 0.5, v = second ? u * 2 - 1 : u * 2, on = (a, b) => smooth((v - a) / (b - a)), h = base + (second ? H : 0) + H * on(0.06, 0.8), up = CLIMB.up;
  const go = (a, b, out) => { const g = on(a, b); return [g, Math.sin(g * Math.PI) * out]; }, [hand, off] = go(0.16, 0.76, 1.3), [foot, clear] = go(0.22, 0.95, 0.9), still = (y) => ({ y, out: 0, go: 0 }), b2 = base + (second ? H : 0), high = still(b2 + up), low = { y: b2 + up - H + S * hand, out: off, go: hand };
  const stay = still(b2 + CLIMB.low + H), step = { y: b2 + CLIMB.low + S * foot, out: clear, go: foot }, lean = (second ? 1 : -1) * (1 - 2 * on(0.1, 0.8)); // toward the hand that's high
  return { h, R: second ? high : low, L: second ? low : high, r: second ? stay : step, l: second ? step : stay, lean, work: 4 * on(0.06, 0.8) * (1 - on(0.06, 0.8)) };
}
// His legs, knees out to the sides so they never go into the wall. `flat`: 1 when a foot's toes dig in, 0 when it dangles.
function leg(j, s, k, foot, B, dug, turn = null) {
  const high = clamp01((foot.y - j['hip' + s].y + 7.6) / 3), pole = turn ? turn(V(k * 0.35, 0, -1)) : V(k, 0.75 * high, mix(-1, -0.45, high)), l = reach(j['hip' + s], foot, B.thigh, B.shin, pole, 0.12), end = l.end, way = turn ? turn : (v) => v; j['knee' + s] = l.mid; j['ankle' + s] = end; j['calf' + s] = l.mid.clone().lerp(end, 0.7).add(way(V(0, 0, 0.45)));
  j['heel' + s] = end.clone().add(way(V(0, mix(0.35, -0.25, dug), mix(0.35, 0.5, dug)))); j['toe' + s] = end.clone().add(way(turn ? V(k * 0.35, mix(-1.35, 0.1, dug), mix(-0.75, -1.35, dug)) : V(k * mix(0.35, mix(0.6, 0.95, high), dug), mix(-1.35, 0.1, dug), mix(-0.75, mix(-1.2, -0.95, high), dug)))); // the toes turn out with the knee
}
// A hand lies up the wall with its fingers dug in. `off`: 1 while it's on its way.
const hold = (j, s, B, off = 0) => { j['fingers' + s] = j['wrist' + s].clone().addScaledVector(dir(V(0, 1, mix(-0.55, 0.1, clamp01(off)))), B.hand); j['palm' + s] = V(0, 0, -1); };
const start = (build) => ({ ...restPose(build), arms: { L: null, R: null }, brow: 2.62, pelvisX: 0, pelvisZ: 0, roll: 0, twist: 0, headYaw: 0, headPitch: 0, headRoll: 0, curl: 0.25 });
// `look`: { yaw, up, roll } of his face, from straight at the wall. His trunk comes round a little with it.
function face(p, look) { p.twist = clamp(look.yaw * 0.36, -CLIMB.look.trunk, CLIMB.look.trunk); p.headYaw = look.yaw - p.twist; p.headPitch = -look.up - p.pitch * 0.55; p.headRoll = look.roll - p.roll * 0.5; }

// On the wall with both hands: `g` is what gait() says. `legs` false: his feet are gone, and what's left of his legs hangs.
export function onWall(build, g, look, { legs = { L: true, R: true }, time = 0, effort = 0, sag = 0 } = {}) {
  const p = start(build), B = build.BODY, breath = Math.sin(time * 1.5), feet = legs.L || legs.R; p.pelvisY = g.h - sag + 0.06 * breath; p.pelvisX = g.lean * CLIMB.shift; p.pelvisZ = feet ? -0.55 : -0.25; p.pitch = feet ? -0.05 + 0.13 * effort : 0.04 + 0.05 * effort; p.roll = -g.lean * 0.1; face(p, look); if (feet) { p.twist += g.lean * 0.1; p.headYaw -= g.lean * 0.1; } // hips in, back a little arched
  for (const [s, k] of SIDES) p['hand' + s].set(k * CLIMB.wide, g[s].y, HOLD + g[s].out);
  let j = solvePose(p); const far = B.upperArm + B.foreArm - 0.12; for (let i = 0; i < 4; i++) { const pull = V(); for (const [s] of SIDES) { const d = p['hand' + s].clone().sub(j['shoulder' + s]), over = d.length() - far; if (over > 0) pull.add(d.setLength(over)); } if (pull.length() < 0.01) break; p.pelvisX += pull.x; p.pelvisY += pull.y; p.pelvisZ += pull.z; j = solvePose(p); } // with his chest turned away he hangs a little closer to a hand that's far off, so it never leaves the wall
  for (const [s, k] of SIDES) { bend(j, s, k, B); hold(j, s, B, g[s].out / 1.3); }
  for (const [s, k] of SIDES) { const f = g[s.toLowerCase()], hang = Math.sin(time * 1.5 + k) * 0.18; leg(j, s, k, legs[s] ? V(k * CLIMB.apart, f.y, TOE + f.out) : j['hip' + s].clone().add(V(k * 0.25 + hang * 0.6, -7.6, -0.2 + hang)), B, legs[s] ? 1 : 0); } return j;
}
// The elbow of a hand that holds at shoulder height or under it points out and down. One that holds far up goes out to the side, only a little bent.
function bend(j, s, k, B) { const sh = j['shoulder' + s], at = j['wrist' + s], lift = clamp01((at.y - sh.y - 0.5) / 4), press = smooth((sh.y - at.y - 0.3) / 2.5), a = reach(sh, at, B.upperArm, B.foreArm, V(k * mix(0.75, 1, lift), mix(-1.6, -0.25, lift), mix(0.5, 0.35, lift)).lerp(V(k * 0.9, 0.3, 0.9), press), 0.05); j['elbow' + s] = a.mid; j['wrist' + s] = a.end; j['hinge' + s] = dir(a.mid.clone().sub(sh).cross(a.end.clone().sub(a.mid))); }
// Hanging from one hand (`s`, held at `at`), `t` seconds after the other one went. He drops onto that arm, his weight swings under it, slowly, and comes to rest.
export function dangle(build, s, at, t, look, { legs = true, from = 0 } = {}) {
  const p = start(build), B = build.BODY, k = s === 'R' ? 1 : -1, o = k > 0 ? 'L' : 'R', w = (Math.PI * 2) / CLIMB.sway, fade = Math.exp(-t / CLIMB.calm * 1.6), first = -k * 0.3, a = first * fade * Math.cos(w * t) + 0.022 * Math.sin(w * t) * (1 - fade), late = first * fade * Math.cos(w * (t - 0.35)) + 0.022 * Math.sin(w * (t - 0.35)) * (1 - fade);
  const drop = 0.35 * Math.exp(-t * 2.2) * Math.sin(t * 9), arm = B.upperArm + B.foreArm - 0.1, up = V(-Math.sin(a), Math.cos(a), 0); p.roll = k * 0.4 + a; p.pitch = 0.05; const sh = spin(V(k * B.shoulder, B.spine - B.shoulderDrop, 0), p.roll), hip = at.clone().addScaledVector(up, -arm).sub(sh); p.pelvisX = hip.x; p.pelvisY = hip.y - 0.15 + drop; p.pelvisZ = 0.15; face(p, look);
  p['hand' + s].copy(at); p['hand' + o].copy(V(p.pelvisX, p.pelvisY, 0.5)).add(spin(V(-k * (B.shoulder + 1.3), -0.9, 0), p.roll * 0.5 + late * 1.6)); const j = solvePose(p); hold(j, s, B);
  for (const [q, i] of SIDES) { const sw = late * 1.25 + i * 0.03; leg(j, q, i, j['hip' + q].clone().add(V(Math.sin(sw) * 7.7 + i * 0.2, -Math.cos(sw) * (i === k ? 7.75 : 7.1), i === k ? 0.1 : -0.7)), B, 0); } void legs; void from; return j;
}
// How long he falls from hips at `h`, and what he looks like `t` seconds into it. He slips, tips away from the wall, turns over and comes down flat on his back with his arms and legs flung up, and then they drop.
export const fallTime = (h) => CLIMB.slip + Math.max(0.55, Math.sqrt(Math.max(0, h - 1.4) * 2 / CLIMB.gee));
export function falling(build, h, t, k = 1) {
  const p = start(build), B = build.BODY, land = fallTime(h), u = Math.max(0, t - CLIMB.slip), down = land - CLIMB.slip, air = clamp01(u / down), slip = smooth(t / CLIMB.slip), hit = Math.max(0, t - land), a = (Math.PI / 2) * (0.16 * slip + 0.84 * air ** 1.25), bounce = hit > 0 ? 0.75 * Math.exp(-hit * 5) * Math.abs(Math.sin(hit * 9)) : 0;
  p.pelvisY = 0; p.pitch = -0.2 * air * (1 - smooth(hit * 5)); p.headPitch = hit > 0 ? mix(0.55, 0.25, smooth(hit * 5)) : -0.35 * slip * (1 - air) + 0.55 * air; const fling = smooth(air * 1.5) * (1 - smooth((hit - 0.04) * 4.5)), rest = smooth((hit - 0.02) * 4), wave = Math.sin(t * 11) * (1 - rest);
  for (const [s, i] of SIDES) { const reachUp = V(i * 2.7, 7.4 + 0.3 * wave * i, -2.2), flung = V(i * 3.4, 4.6 + 0.8 * wave * i, -4.6), flat = V(i * 6.4, 2.6 + i * 0.5, 0.2); p['hand' + s].copy(reachUp).lerp(flung, fling).lerp(flat, rest); }
  const j = solvePose(p); for (const [s, i] of SIDES) { const hung = V(i * 1.3, -7.8, 0.2), kick = V(i * 1.7, -5.4 + 0.6 * wave * i, -4.2 - 0.6 * wave * i), out = V(i * 1.9, -8, -0.1); leg(j, s, i, hung.lerp(kick, fling).lerp(out, rest), B, 0, (v) => v); }
  const turn = k * 0.4 * Math.sin(air * Math.PI) , yaw = k * 0.22 * smooth(air), y = Math.max(1.45, h - 0.4 * slip - 0.5 * CLIMB.gee * u * u) + bounce, z = 0.5 * slip + Math.min(CLIMB.away, CLIMB.out / down) * Math.min(u, down) + 0.7 * smooth(hit * 3);
  for (const n in j) { const v = back(spin(j[n], turn * 0.35), a); if (/^(hinge|palm)/.test(n)) { j[n].copy(rotY(v, yaw)); continue; } const q = rotY(v, yaw); j[n].set(q.x, Math.max(0.35, q.y + y), q.z + z); } return j;
}
// Over the edge and up the roof, `t` from 0 to 1. `top`: the edge's height. `slope`: how steep the roof is. `ridge`: how far in it is. He gets both hands over, pushes himself up on straight arms, brings a knee over and goes up the roof on hands and feet.
export const EAVE = { out: 0.9 }; // how far the eaves stand out from the wall
export function over(build, h, top, slope, ridge, t, time = 0, held = null) {
  const p = start(build), B = build.BODY, m = Math.atan(slope), roof = (z, up = 0) => V(0, top + slope * z + up * Math.cos(m), -CLIMB.off - z + up * Math.sin(m)), on = (a, b) => smooth((t - a) / (b - a)), pull = on(0.05, 0.46), go = on(0.52, 1), along = go * (ridge - 1.2), lie = on(0.3, 0.6);
  const press = V(0, mix(h, top + 1.9, pull), mix(0, slope ? 0.25 : -0.9, pull) + 1.3 * Math.sin(pull * Math.PI)), crawl = roof(along - 0.2, 3); const at = press.lerp(crawl, on(0.4, 0.66)); p.pelvisX = 0.35 * Math.sin(t * 17) * go * (1 - go) * 4; p.pelvisY = at.y; p.pelvisZ = at.z; p.pitch = mix(mix(0.04, 0.55, pull), Math.PI / 2 - m + 0.05, lie); p.roll = 0.1 * Math.sin(on(0.38, 0.6) * Math.PI); p.headPitch = (slope ? -0.45 : 0.22) * lie - p.pitch * 0.2;
  const step = (n, off) => { const u = go * 2 + off, w = Math.floor(u); return ((w + smooth((u - w) / 0.75) - off) / 2) * n; }; // hands and feet go up it in two moves each, never sliding
  for (const [s, i] of SIDES) { const a = i > 0 ? 0.46 : 0.56, k = on(a, a + 0.16), edge = slope ? roof(-0.7, 0.3).setX(i * CLIMB.wide) : V(i * CLIMB.wide, top + 0.3, -CLIMB.off - 0.35); if (held) { const b = (held[s].y > h + CLIMB.up - 1) ? 0.15 : 0, k = on(b, b + 0.21), was = V(i * CLIMB.wide, held[s].y, HOLD); const to = edge.clone(), up2 = smooth((k - 0.18) / 0.55), way = smooth((k - 0.45) / 0.55); edge.lerpVectors(was, to, way); edge.y = mix(was.y, to.y + 0.5 * Math.sin(up2 * Math.PI), up2); edge.z = mix(mix(was.z, -CLIMB.off + EAVE.out + 1.1, smooth(k / 0.4)), to.z, way); } const up = roof(4.4 + step(ridge - 4.2, i > 0 ? 0 : 0.5), 0.45).setX(i * 2.4); p['hand' + s].copy(edge).lerp(up, k); p['hand' + s].y += 0.9 * Math.sin(k * Math.PI); }
  const j = solvePose(p); for (const [s, k] of SIDES) { bend(j, s, k, B); const free = j['fingers' + s].clone(); hold(j, s, B, 0.9); const w = j['wrist' + s]; j['palm' + s] = dir(V(0, 0, -1).lerp(V(0, -1, -slope), on(slope ? 0.06 : 0.12, 0.26))); j['fingers' + s] = w.clone().addScaledVector(dir(j['fingers' + s].clone().sub(w).lerp(slope ? dir(V(0, slope + 0.12, -1)).lerp(V(-k, 0.1, -0.1), smooth((j['shoulder' + s].y - w.y - 0.2) / 2.2) * (1 - on(k > 0 ? 0.46 : 0.56, (k > 0 ? 0.46 : 0.56) + 0.16))).multiplyScalar(B.hand) : free.sub(w), slope ? on(held && held[s].y > h + CLIMB.up - 1 ? 0.26 : 0.1, held && held[s].y > h + CLIMB.up - 1 ? 0.38 : 0.22) : on(0.3, 0.52))), B.hand); } // his feet walk up the wall under him, then one leg after the other comes over the edge
  for (const [s, i] of SIDES) { const a = i > 0 ? 0.04 : 0.14, c = i > 0 ? 0.4 : 0.5, rise = 0.5 * on(a, a + 0.16) + 0.5 * on(a + 0.18, a + 0.34), k = on(c, c + 0.2), wall = V(i * CLIMB.apart, mix(h + CLIMB.low, top - 2.4, rise), TOE + 0.7 * Math.sin(rise * Math.PI * 2) ** 2), up = roof(0.3 + step(ridge - 4.5, i > 0 ? 0.5 : 0) , 0.6).setX(i * 2.2), f = wall.lerp(up, k); f.z += 1.5 * Math.sin(k * Math.PI); f.y += 1.1 * Math.sin(k * Math.PI); leg(j, s, i, f, B, 1); } void time; return j;
}
// One set of joints turning into another.
export function blend(a, b, k) { const j = {}; for (const n in b) if (a[n] || k > 0.6 || !/^palm/.test(n)) j[n] = a[n] ? a[n].clone().lerp(b[n], k) : b[n].clone(); for (const n of ['hingeL', 'hingeR']) if (j[n]) j[n] = dir(j[n]);
  // Halfway between two poses the arms and legs would be too short, so elbows and knees are put where their bones reach.
  for (const [s, i] of SIDES) for (const [r, m, e, ends, way] of [['hip', 'knee', 'ankle', ['heel', 'toe'], V(i * 0.5, 0.9, -0.8)], ['shoulder', 'elbow', 'wrist', ['fingers'], V(i, -0.5, 0.5)]]) {
    const at = j[r + s], to = j[e + s], bulge = m === 'knee' && j['calf' + s] ? j['calf' + s].clone().sub(j[m + s].clone().lerp(to, 0.7)) : null, line = dir(to.clone().sub(at)), mid = j[m + s].clone().sub(at), out = mid.addScaledVector(line, -mid.dot(line)), l = reach(at, to, b[r + s].distanceTo(b[m + s]), b[m + s].distanceTo(b[e + s]), out.addScaledVector(way, 4.8 * k * (1 - k)), 0.02), by = l.end.clone().sub(to); j[m + s] = l.mid; j[e + s] = l.end; for (const n of ends) if (j[n + s]) j[n + s].add(by); if (bulge) j['calf' + s] = l.mid.clone().lerp(l.end, 0.7).add(bulge.clampLength(0, 0.5)); if (m === 'elbow') j['hinge' + s] = dir(l.mid.clone().sub(at).cross(l.end.clone().sub(l.mid)));
  }
  return j; }

// He turns round on his feet, not on a turntable: three steps with each, one foot planted while the other is in the air. `u` is how far he is through the turn, `body` how far his trunk has come (radians) and `all` where it ends.
const STEPS = 6, HIGH = 0.5;
export function round(j, u, body, all) {
  for (const [s, i] of SIDES) {
    let at = 0, up = 0; for (let n = i < 0 ? 0 : 1; n < STEPS; n += 2) { const k = clamp01(u * STEPS - n); at = mix(at, n + 2 >= STEPS ? 1 : smooth((n + 1.5) / STEPS), smooth(k)); up += Math.sin(Math.PI * k) * HIGH; }
    const by = at * all - body, hip = j['hip' + s], knee = j['knee' + s], long = [hip.distanceTo(knee), knee.distanceTo(j['ankle' + s])], was = j['ankle' + s].clone(), to = rotY(was, by).add(V(0, up, 0)), pole = knee.clone().sub(hip.clone().add(was).multiplyScalar(0.5)), l = reach(hip, to, long[0], long[1], rotY(pole, by * 0.4).add(V(i * 0.8, 2.2, -1.2).multiplyScalar(Math.min(1, 6 * u * (1 - u)))), 0.02);
    for (const n of ['heel', 'toe']) if (j[n + s]) j[n + s] = l.end.clone().add(rotY(j[n + s].clone().sub(was), by));
    if (j['calf' + s]) { const bulge = rotY(j['calf' + s].clone().sub(knee.clone().lerp(was, 0.7)), by * 0.6); j['calf' + s] = l.mid.clone().lerp(l.end, 0.7).add(bulge); }
    j['knee' + s] = l.mid; j['ankle' + s] = l.end;
  }
  return j; }

// --- on the ground: the same ways up as the other giants', stood back from the wall ------------------------------
const RISES = plan('snow').rise, BACK = plan('back', 1, 0, true, 0), GETS = [...BACK.up('R'), ...plan('sit', 1, 0, true).rise.map((f) => ({ ...f, t: f.t + BACK.up('R').at(-1).t }))], FLAT = { ...caught(BACK.fall.at(-1)), t: 0 };
// `rise`: up out of the snow. `up`: off his back again, `HIPS` m behind where he'll stand. Each is a list of poses in time, and `hit` and `dig` in it say what lands and what breaks through.
const PROP = { L: BACK.up('L'), R: BACK.up('R') };
export const WAYS = { prop: { frames: PROP.R, from: FLAT, time: PROP.R.at(-1).t }, rise: { frames: RISES, from: caught(RISES[0]), time: RISE.time }, up: { frames: GETS, from: FLAT, time: GETS.at(-1).t } }, HIPS = 2.6, BURIED = RISE.out;
export const onWay = (build, way, t, hand = 'R') => {
  const p = { ...start(build), ...between(way === 'prop' ? PROP[hand] : WAYS[way].frames, WAYS[way].from, t) }, j = solvePose(p), most = 0.45; // on his back his hips lie down with him, so his back never arches further than this (rad)
  if (p.pitch * 0.5 < -most) { const q = { ...p, pitch: 2 * (p.pitch + most) }; j.waist = solvePose(q).waist; } return j; };
export const stands = (build, time = 0) => { const p = start(build); p.pelvisY -= 0.1 + 0.05 * Math.sin(time * 0.9); p.pitch += 0.05; return solvePose(p); };
// Where he ends up when he can't climb anymore: on his feet, on the knee of the leg that's `cut`, or sat in the snow leaning on `hand`. `head`: his face's turn, down and roll. `heave`: he shoves himself round.
export const lowly = (build, how, { hand, cut, head: [turn, down, roll], time, heave = 0 }) => {
  const p = how === 'sit' ? { ...start(build), ...between(PROP[hand], FLAT, 99) } : start(build), breath = Math.sin(time * 0.8), x = cut === 'L' ? 1 : -1; if (how === 'stand') { p.pelvisY -= 0.1 + 0.05 * breath; p.pitch += 0.05; }
  if (how === 'kneel') { const good = cut === 'L' ? 'R' : 'L'; p.pelvisY = 4.7; p.pelvisX = -x * 0.25; p['foot' + cut] = V(-x * 1.35, 0, 3.1); p['foot' + good] = V(x * 1.6, 0, -2.5); p.pitch = 0.3 + 0.02 * breath; p.roll = -x * 0.08; p['hand' + good] = V(x * 1.9, 5.3, -2.3); p['hand' + cut] = V(-x * 2.6, 3.4, -0.4); }
  p.pelvisY += 0.35 * heave; p.pitch += 0.14 * heave; p.twist = (p.twist || 0) + turn * 0.35; p.headYaw = turn * 0.65; p.headPitch = down - p.pitch * 0.55; p.headRoll = roll - (p.roll || 0) * 0.5; if (how === 'sit') { const z = p.pelvisZ; p.pelvisZ = 0; for (const n of ['footL', 'footR', 'handL', 'handR']) p[n] = p[n].clone().setZ(p[n].z - z); } return solvePose(p);
};
// Walking up to the wall from `off` meters out: how far out his hips are after `t` seconds, and him. Each foot stays where it was put.
export const stepsIn = (off) => Math.max(1, Math.round(off / CLIMB.stride)) + 1;
export const walkTime = (off) => stepsIn(off) * CLIMB.pace;
export const walkedTo = (off, t) => off * (1 - smooth(t / walkTime(off)));
export function walking(build, off, t) {
  const p = start(build), n = stepsIn(off), u = clamp(t / CLIMB.pace, 0, n - 1e-6), at = walkedTo(off, t), sway = Math.sin(u * Math.PI);
  SIDES.forEach(([s, k], own) => { let z = off, high = 0; for (let i = own; i <= u; i += 2) { const to = off * Math.max(0, 1 - (i + 1) / (n - 1)), v = smooth((u - i) / 0.85); high = Math.sin(v * Math.PI) * 0.8; z = mix(z, to, v); } p['foot' + s].set(k * 1.15, high, z - at); p['hand' + s].z += -k * 0.9 * sway * (1 - u / n); });
  p.pelvisY -= 0.16 * Math.abs(Math.cos(u * Math.PI)); p.pelvisX = -0.22 * sway; p.pitch += 0.08; p.roll = 0.04 * sway; return solvePose(p);
}
