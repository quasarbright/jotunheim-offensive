// How a giant goes down when both its heels are cut, and how it gets back up. It ends up sitting (`sit`), legs straight out, propped on its hands behind it, its neck open to anyone behind.
// Cut one after the other, it topples over from its knee toward the second leg. Cut both at once, both feet shoot out from under it and it drops straight down on its backside.
// Each is a list of poses in time. Hands, feet and knees are put exactly where they land, so nothing slides once it's down.
import { V, clamp01, lerp } from '../math.js';

// How a new giant comes up out of the snow: how long it takes, and when there's something of it to hit.
export const RISE = { time: 4.02, out: 0.7 };
export const DOWN = { fall: { sit: 1.6, back: 1.5 }, up: 1.55, rise: { sit: 3.2, snow: RISE.time } };
const spun = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return V(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); };
const EASE = { drop: (u) => u ** 1.9, settle: (u) => 1 - (1 - u) ** 2.2, smooth: (u) => u * u * (3 - 2 * u) };
const NUMBERS = ['pelvisX', 'pelvisY', 'pelvisZ', 'pitch', 'roll', 'twist', 'turn', 'headPitch', 'headRoll', 'jaw', 'curl', 'toesL', 'toesR', 'gripL', 'gripR', 'flatL', 'flatR'], SPOTS = ['handL', 'handR', 'footL', 'footR'];
// grip: how much an arm goes exactly to its spot instead of finding its own way. flat: the palm pressed on the ground. toes: 1 with the foot pointing up.
const still = { pelvisX: 0, pelvisY: 4.7, pelvisZ: 0, pitch: 0, roll: 0, twist: 0, turn: 0, headPitch: 0, headRoll: 0, jaw: 0, curl: 0.2, toesL: 0, toesR: 0, gripL: 1, gripR: 1, flatL: 0, flatR: 0 };

const both = (x, y, z) => ({ L: V(-x, y, z), R: V(x, y, z) });
const frame = (t, ease, o, hands, feet, extra) => ({ t, ease, ...still, ...o, handL: hands.L, handR: hands.R, footL: feet.L, footR: feet.R, ...extra });
// `snow`: up out of the ground. The snow swells, a fist comes through and slaps down, then the other, the head and shoulders break out between them,
// and it hauls itself up on its arms, gets a knee under it and stands. `dig` marks what breaks the snow: 1 and 2 the hands, 3 the head.
const SNOW = () => {
  const deep = (y) => both(1.2, y, 0.3), R = V(2.95, 0.42, -4.1), L = V(-2.95, 0.42, -4.1), flat = { flatL: 1, flatR: 1 }, knees = { L: V(-1.35, 0, 2.1), R: V(1.5, 0, -1.4) };
  return [
    frame(0, 'smooth', { pelvisY: -10.6, pitch: 0.6, headPitch: 0.8, curl: 0.9 }, both(1.5, -4.1, -3.4), deep(-18)),
    frame(0.55, 'smooth', { pelvisY: -9.0, pitch: 0.65, headPitch: 0.9, curl: 0.9 }, both(1.55, -2.7, -3.4), deep(-17)),
    frame(0.68, 'drop', { pelvisY: -7.6, pitch: 0.65, roll: -0.15, headPitch: 0.9, curl: 0.7 }, { L: V(-1.6, -2.6, -3.3), R: V(1.8, -0.8, -3.4) }, deep(-16), { dig: 1 }),
    frame(0.84, 'settle', { pelvisY: -6.3, pitch: 0.62, roll: -0.3, twist: 0.15, headPitch: 0.9, curl: -0.15 }, { L: V(-1.6, -2.2, -3.3), R: V(2.05, 3.0, -3.1) }, deep(-15)), // it stands there, fingers spread
    frame(1.12, 'smooth', { pelvisY: -6.4, pitch: 0.62, roll: -0.3, twist: 0.12, headPitch: 0.9, curl: 0.15 }, { L: V(-1.6, -1.8, -3.3), R: V(2.2, 2.9, -3.35) }, deep(-15)),
    frame(1.28, 'drop', { pelvisY: -6.4, pitch: 0.66, roll: -0.12, headPitch: 0.9, flatR: 1 }, { L: V(-1.7, -0.8, -3.4), R }, deep(-15), { hit: ['wristR'], k: 0.7, dig: 2 }),
    frame(1.44, 'settle', { pelvisY: -6.2, pitch: 0.62, roll: 0.2, headPitch: 0.9, flatR: 1, curl: -0.15 }, { L: V(-2.1, 2.7, -3.2), R }, deep(-15)),
    frame(1.7, 'drop', { pelvisY: -5.9, pitch: 0.62, headPitch: 0.8, ...flat }, { L, R }, deep(-14), { hit: ['wristL'], k: 0.7 }),
    frame(1.84, 'drop', { pelvisY: -5.2, pitch: 0.55, headPitch: 0.6, ...flat }, { L, R }, deep(-14), { dig: 3 }),
    frame(2.17, 'settle', { pelvisY: -3.0, pitch: 0.52, headPitch: -0.45, jaw: 1, ...flat }, { L, R }, deep(-11)), // head back, roaring
    frame(2.42, 'smooth', { pelvisY: -3.3, pitch: 0.6, headPitch: -0.1, jaw: 0.6, ...flat }, { L, R }, deep(-11)), // the weight of it
    frame(2.84, 'smooth', { pelvisY: 1.6, pelvisZ: -0.5, pitch: 1.0, headPitch: -0.45, jaw: 0.5, ...flat }, { L, R }, { L: V(-1.3, -5.6, 0.8), R: V(1.4, -4.6, 0.2) }),
    frame(3.20, 'smooth', { pelvisY: 4.5, pelvisZ: -0.2, pitch: 0.95, headPitch: -0.5, jaw: 0.35, ...flat }, { L: L.clone(), R }, knees, { hit: ['kneeL', 'ankleR'], k: 0.7 }),
    frame(3.42, 'smooth', { pelvisY: 5.0, pelvisZ: 0.2, pitch: 0.55, headPitch: -0.2, gripL: 0.5 }, { L: V(-2.6, 3.2, -2.6), R: V(1.8, 5.1, -2.3) }, knees),
    frame(3.77, 'smooth', { pelvisY: 7.6, pitch: 0.32, headPitch: -0.1, gripL: 0, gripR: 0.3 }, { L: V(-2.6, 6.2, -1.2), R: V(2.3, 6.2, -2) }, { L: V(-1.2, 0, 0.4), R: V(1.5, 0, -1.2) }, { step: 'L', high: 0.8 }),
    frame(4.02, 'smooth', { pelvisY: 8.6, pitch: 0.06, gripL: 0, gripR: 0 }, both(2.5, 7.2, -0.8), both(1.15, 0, 0), { step: 'R', high: 0.35 }),
  ];
};
// k: which way it falls, 1 for its right. a: how far round it ends up facing. both: cut at once, from standing.
const SIT = (k, a, both_) => {
  const s = k > 0 ? 'R' : 'L', o = k > 0 ? 'L' : 'R', at = both_ ? V(k * 0.5, 0, 2.6) : V(k * 2.9, 0, 1.9), put = (x, y, z) => spun(V(x, y, z), a).add(at), sides = (n, o_) => ({ L: n(-1), R: n(1), ...o_ });
  const near = { [s]: put(k * 3.0, 0.42, 2.6) }, palms = { ...near, [o]: put(-k * 2.7, 0.42, 2.9) }, legs = sides((x) => put(x * 1.5, 0.08, -7.95)), tucked = sides((x) => put(x * 1.55, 0, -3.9)), feet = both(1.15, 0, 0);
  const ends = { pelvisX: at.x, pelvisZ: at.z, twist: a, turn: a }, up = { toesL: 1, toesR: 1 }, flat = { flatL: 1, flatR: 1 }, knee = { [s]: V(k * 1.6, 0, -2.3), [o]: V(-k * 1.35, 0, 3.1) };
  const arms = (x, y, z) => sides((n) => put(n * x, y, z)), down = frame(1.6, 'smooth', { ...ends, pelvisY: 1.3, roll: -k * 0.05, pitch: -0.54, headPitch: 0.34, ...flat, ...up }, palms, legs);
  return {
    fall: both_ ? [
      frame(0.4, 'drop', { pelvisX: at.x * 0.3, pelvisY: 6.2, pelvisZ: 1.0, pitch: 0.18, headPitch: -0.3, twist: a * 0.2, turn: a * 0.2, jaw: 1, curl: -0.1, toesL: 0.5, toesR: 0.5 }, both(3.7, 8.3, -1.9), both(1.35, 0.25, -2.9)), // both feet go, arms fly up
      frame(0.74, 'drop', { ...ends, pelvisY: 1.42, pitch: 0.02, headPitch: -0.2, twist: a * 0.9, turn: a * 0.9, jaw: 0.9, ...up }, arms(3.7, 4.4, 0.9), sides((x) => put(x * 1.6, 1.5, -7.0)), { hit: ['pelvis'], k: 1.5 }),
      frame(0.96, 'drop', { ...ends, pelvisY: 1.32, pitch: -0.55, headPitch: 0.35, jaw: 0.5, ...flat, ...up }, palms, legs, { hit: ['heelL', 'heelR', 'wristL', 'wristR'], k: 0.9 }),
      frame(1.16, 'settle', { ...ends, pelvisY: 1.26, pitch: -0.7, headPitch: 0.6, jaw: 0.3, ...flat, ...up }, palms, legs),
      down,
    ] : [
      frame(0.36, 'drop', { pelvisX: k * 1.1, pelvisY: 4.0, pelvisZ: 0.5, roll: -k * 0.34, pitch: 0.15, twist: a * 0.1, turn: a * 0.1, headRoll: k * 0.2, jaw: 0.9 }, { [s]: V(k * 3.6, 3.4, 0.9), [o]: V(-k * 3.0, 6.6, -2.6) }, { ...knee, [s]: V(k * 1.2, 0.15, -3) }), // the leg shoots out from under it
      frame(0.68, 'drop', { ...ends, pelvisY: 1.42, roll: -k * 0.3, pitch: 0.12, twist: a * 0.75, turn: a * 0.7, headRoll: k * 0.25, jaw: 0.9, ['flat' + s]: 1, ['toes' + s]: 0.7, ['toes' + o]: 0.3 }, { ...near, [o]: put(-k * 3.6, 4.9, -2.2) }, { [s]: put(k * 1.9, 1.4, -6.9), [o]: put(-k * 2.1, 1.5, -5.6) }, { hit: ['pelvis', 'wrist' + s], k: 1.3 }),
      frame(0.98, 'drop', { ...ends, pelvisY: 1.3, roll: -k * 0.12, pitch: -0.58, headPitch: 0.35, jaw: 0.5, ...flat, ...up }, palms, legs, { hit: ['heelL', 'heelR', 'wrist' + o], k: 0.8 }),
      frame(1.16, 'settle', { ...ends, pelvisY: 1.26, roll: -k * 0.04, pitch: -0.7, headPitch: 0.6, jaw: 0.3, ...flat, ...up }, palms, legs),
      down,
    ],
    rise: [
      frame(0.75, 'smooth', { ...ends, pelvisY: 1.35, pitch: -0.28, headPitch: 0.25, jaw: 0.4, ...flat, toesR: 0, toesL: 0.6 }, palms, { L: put(-1.5, 0.05, -7), R: tucked.R }, { step: 'R', high: 0.5, hit: ['ankleR'], k: 0.45 }), // one leg pulled in, then the other
      frame(1.3, 'smooth', { ...ends, pelvisY: 1.4, pitch: 0.05, headPitch: 0.1, jaw: 0.5, ...flat }, palms, tucked, { step: 'L', high: 0.5, hit: ['ankleL'], k: 0.45 }),
      frame(1.75, 'smooth', { ...ends, pelvisX: lerp(at.x, 0, 0.35), pelvisZ: lerp(at.z, 0, 0.35), pelvisY: 2.9, pitch: 0.75, headPitch: -0.35, jaw: 0.7, flatL: 0.4, flatR: 0.4, gripL: 0.9, gripR: 0.9 }, sides((x) => put(x * 3.3, 1.9, -0.6)), tucked), // rocks forward over its feet, arms swinging through
      frame(2.28, 'smooth', { ...ends, pelvisX: lerp(at.x, 0, 0.85), pelvisZ: lerp(at.z, 0, 0.85), pelvisY: 5.6, pitch: 0.72, headPitch: -0.35, twist: a * 0.85, turn: a * 0.8, gripL: 0.4, gripR: 0.4 }, sides((x) => put(x * 2.7, 4.8, -5.6)), tucked),
      frame(2.76, 'smooth', { pelvisY: 8.0, pitch: 0.24, twist: a * 0.35, turn: a * 0.3, gripL: 0, gripR: 0 }, both(2.6, 6.7, -1.4), { [s]: feet[s], [o]: tucked[o] }, { step: s, high: 0.6, hit: ['ankle' + s], k: 0.6 }),
      frame(3.2, 'smooth', { pelvisY: 8.6, pitch: 0.06, gripL: 0, gripR: 0 }, both(2.5, 7.2, -0.8), feet, { step: o, high: 0.6, hit: ['ankle' + o], k: 0.6 }),
    ],
  };
};

// Both hands gone as well: nothing holds it up any more. It looks at its stumps, goes over backward and lies on its back, arms out, until something grows back (`up`: one new hand, and it props itself up on that one).
// Same place and way round as when it sat, so nothing has to move. `s`: the hand it has again.
const BACK = (k, a, both_, off = 0) => { // `off`: turned this much further, away from a wall behind it
  const end = SIT(k, a, both_).fall.at(-1); a += off; const put = (x, y, z) => spun(V(x, y, z), a).add(V(end.pelvisX, 0, end.pelvisZ)), arms = (x, y, z) => ({ L: put(-x, y, z), R: put(x, y, z) }), legs = arms(1.5, 0.08, -7.95), on = { pelvisX: end.pelvisX, pelvisZ: end.pelvisZ, twist: a, turn: a, toesL: 1, toesR: 1 };
  const flat = arms(6.1, 0.45, 4.4), apart = { L: put(-1.9, 0.08, -7.8), R: put(1.9, 0.08, -7.8) };
  return {
    fall: [
      frame(0.36, 'smooth', { ...on, pelvisY: 1.3, pitch: -0.36, headPitch: 0.62, jaw: 0.9, gripL: 0.8, gripR: 0.8 }, arms(2.1, 5.6, -2.6), legs), // both stumps come up: it looks at what's left of them
      frame(0.7, 'drop', { ...on, pelvisY: 1.3, pitch: -0.95, headPitch: 0.5, jaw: 1, gripL: 0.7, gripR: 0.7 }, arms(4.6, 7.0, 0.4), { L: put(-1.6, 0.9, -7.7), R: put(1.6, 0.6, -7.8) }), // and over it goes, arms and feet up
      frame(0.96, 'drop', { ...on, pelvisY: 1.2, pitch: -1.5, headPitch: -0.2, jaw: 0.9 }, arms(5.8, 2.2, 3.2), { L: put(-1.75, 1.3, -7.6), R: put(1.75, 1.0, -7.7) }, { hit: ['chest', 'shoulderL', 'shoulderR'], k: 1.9 }), // the whole weight of it
      frame(1.12, 'drop', { ...on, pelvisY: 1.32, pitch: -1.44, headPitch: -0.72, jaw: 0.6 }, flat, apart, { hit: ['headTop', 'wristL', 'wristR', 'heelL', 'heelR'], k: 0.9 }), // it bounces, barely, and its head, arms and heels come down last
      frame(1.5, 'smooth', { ...on, pelvisY: 1.18, pitch: -1.5, headPitch: -0.66, jaw: 0.2 }, flat, apart),
    ],
    up: (s) => { const x = s === 'R' ? 1 : -1, o = s === 'R' ? 'L' : 'R', hand = { [s]: put(x * 3.0, 0.42, 2.9) }, held = put(-x * 2.1, 4.4, -1.6), arm = { ['flat' + s]: 1 };
      return [
        frame(0.45, 'smooth', { ...on, pelvisY: 1.2, pitch: -1.42, headPitch: -0.1, headRoll: 0, jaw: 0.5 }, { [s]: put(x * 5.2, 0.42, 3.8), [o]: put(-x * 5.6, 0.9, 3.4) }, legs), // chin on its chest
        frame(1.0, 'smooth', { ...on, pelvisY: 1.3, pitch: -0.98, roll: -x * 0.16, headPitch: 0.3, jaw: 0.8, ...arm }, { [s]: put(x * 3.9, 0.42, 3.9), [o]: put(-x * 3.4, 3.4, 0.6) }, legs, { hit: ['wrist' + s], k: 0.45 }), // hauls itself round onto that elbow
        frame(1.55, 'smooth', { ...on, pelvisY: 1.3, pitch: -0.54, roll: -x * 0.05, headPitch: 0.34, jaw: 0.3, ...arm }, { ...hand, [o]: held }, legs),
      ]; },
  };
};
// A foot cut off again as it gets up: straight back down onto its seat.
export const again = (k, a, both) => SIT(k, a, both).fall.slice(-3).map((f) => ({ ...f, t: f.t - (both ? 0.5 : 0.53) }));
export const plan = (as, k, a, both, off) => (as === 'back' ? BACK(k, a, both, off) : as === 'snow' ? { fall: [], rise: SNOW() } : SIT(k, a, both));
// What it was doing when it got cut, to fall from.
export const caught = (p) => { const f = { t: 0 }; for (const n of NUMBERS) f[n] = p[n] || 0; for (const n of SPOTS) f[n] = p[n].clone(); return f; };
export function between(frames, from, t) {
  let a = from, b = frames[0]; for (const f of frames) { b = f; if (t <= f.t) break; a = f; }
  const u = a === b ? 1 : clamp01((t - a.t) / (b.t - a.t)), e = EASE[b.ease](u), out = {};
  for (const n of NUMBERS) out[n] = lerp(a[n], b[n], e);
  for (const n of SPOTS) out[n] = a[n].clone().lerp(b[n], e);
  if (b.step) out['foot' + b.step].y += Math.sin(u * Math.PI) * b.high;
  return out;
}
// Where the parts that need room end up: [from, to] along the ground, in the giant's own space.
export const needs = (as, k, a, both) => { const f = plan(as, k, a, both).fall.at(-1), hips = V(f.pelvisX, 0, f.pelvisZ); return [[V(), hips], ...['footL', 'footR', 'handL', 'handR'].map((n) => [hips, f[n]])]; };
// Which way round to sit: as far round toward the uncut side as looks best, or nearly straight when both go at once, unless a house is there.
export const TURNS = { sit: [0.95, 0.6, 1.35, 0.25, 1.8, -0.2, -0.7, 2.4, -1.2], both: [0.15, 0.6, 0.95, 1.35, 1.8, 2.4] };
