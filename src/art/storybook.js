// The look: the same town in low light. Shade that goes to blue and violet instead of gray, slow washes of
// color over big faces, soft dark corners where things meet, soft-edged shadows, light pools round the fires, and a wide glow round the few things that shine.
// The light itself is worked out ahead of time for the whole town (tools/light-bake.cpp) and kept in four pictures an hour, in light/: how much reaches every spot of the walls, the ground and the snow on the roofs, and
// what hangs in the air for things that move. Only the sun and its shadows are drawn live. ?light=today works it all out live, as before, and so does a machine that can't load the pictures.
// Every run is late in the day or at dusk (?look=late or ?look=dusk keeps to one). Nothing here changes a shape or a rule.
import { charts, pack, fits, sealed, surfaces, WIDTH } from './bake.js';
import { SEAL } from './light-seal.js';
import { THREE, V, clamp01, dir, flat } from '../math.js';
import { MIRROR, topFirst } from './lake.js';
import { SUN, NEW, RICH } from './look.js';
import { dice, WOOD, SNOW, FINISH_PARS, WORN, corners } from './finish.js';

const HALF = 212, ASK = typeof location === 'undefined' ? null : new URLSearchParams(location.search), PHONE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const WANTED = ASK !== null && ASK.get('light') !== 'today', AIR = [142, 16, 142]; // AIR: how many spots across, up and along the light in the air is known at, 3 m apart and 2 m up
let ahead = false; // whether the light worked out ahead of time is the one in use
// Every color the light can be, for each hour. sun; shade on top, on the side facing the sun and on the side away from it; what sunlit snow throws back up a wall; the darkest shade; corners;
// fire on a wall; the figures' own light in shade; the edge of a shadow; the sun low on a wall; the cuts in the standing stones; the picture's edge; the haze round the sun; powder and puffs; how far washes drift; the giants' inner light.
export const HOURS = {
  late: { at: [-0.78, 0.36, 0.42], sun: [0.92, 0.86, 0.84], up: [0.135, 0.235, 0.490], side: [0.155, 0.220, 0.420], away: [0.105, 0.165, 0.350], warm: [0.10, 0.13, 0.26], lift: [0.012, 0.026, 0.060], deep: [0.56, 0.63, 0.78], fire: [1.05, 0.46, 0.16], skin: [0.19, 0.16, 0.145], blush: [0.96, 0.90, 1.06], low: [0.95, 0.93, 1.0], rune: [0.10, 0.46, 0.80], rim: [0.56, 0.64, 0.84], wash: 0.3, inner: 0.8, beam: [0.10, 0.075, 0.055], puff: [0.60, 0.70, 0.94],
    haze: 0x7f9dcc, cloud: [0.62, 0.72, 1.0], glow: 0xf2ead8, sky: [[-0.1, 0xb9c6de], [0.02, 0xc3cbe0], [0.1, 0x9db3dc], [0.24, 0x7196d2], [0.5, 0x4470b8], [1, 0x24488c]] },
  dusk: { at: [-0.84, 0.25, 0.44], sun: [0.44, 0.36, 0.46], up: [0.090, 0.155, 0.380], side: [0.105, 0.145, 0.320], away: [0.075, 0.110, 0.265], warm: [0.08, 0.08, 0.19], lift: [0.010, 0.019, 0.052], deep: [0.52, 0.57, 0.76], fire: [1.35, 0.60, 0.20], skin: [0.30, 0.24, 0.27], blush: [0.98, 0.84, 1.06], low: [0.98, 0.88, 1.0], rune: [0.10, 0.46, 0.80], rim: [0.50, 0.56, 0.80], wash: 0.3, inner: 1.15, beam: [0.135, 0.055, 0.07], puff: [0.40, 0.46, 0.80],
    haze: 0x52649e, cloud: [0.42, 0.44, 0.78], glow: 0xf0b8a8, sky: [[-0.1, 0xb48aa0], [0.02, 0xc093a4], [0.08, 0x8f82b4], [0.2, 0x4f63a8], [0.45, 0x2b4088], [1, 0x162560]] },
};
// What's different with the light worked out ahead of time. The sun stands higher and along the street, so half of the street lies in it. tools/light-bake.cpp has the same sun.
const AHEAD = { late: { at: [-0.36, 0.50, 0.80], sun: [1.38, 1.08, 0.78], glow: 0xffe2b4, sky: [[-0.1, 0xd2cbd2], [0.02, 0xdccfcd], [0.09, 0xb3bcd8], [0.24, 0x7196d2], [0.5, 0x4470b8], [1, 0x24488c]] }, dusk: {} };
// A test, ?light=haze: a lower sun that comes across the street, so it falls on the snow in patches between long shadows; shade that drifts from blue to violet; and air that glows, more toward the sun, so far things fade into the sky. Giants fade much less than the town does.
// The light worked out ahead of time is the same one, so only the live sun and its shadows have moved.
const HAZY = ASK?.get('light') === 'haze', MIST = { uMist: { value: new THREE.Color() }, uDawn: { value: new THREE.Color() }, uAloft: { value: new THREE.Color() }, uThick: { value: new THREE.Vector2(30, 260) } }; // uThick: where it starts, and how far on it's two thirds there
if (HAZY) {
  AHEAD.late = { at: [-0.40, 0.49, 0.77], sun: [2.05, 1.62, 1.28], beam: [0, 0, 0], rim: [0.72, 0.78, 0.94], mist: 0xccc9ea, glow: 0xf1e7f0, thick: [50, 230], cloud: [0.92, 0.88, 1.0], sky: [[-0.1, 0xc3cbe6], [0.05, 0xcfd3ec], [0.18, 0xb3c3ea], [0.36, 0x84a8e2], [0.62, 0x4f7fca], [1, 0x2c58a0]] };
  AHEAD.dusk = { at: [-0.40, 0.44, 0.80], sun: [2.2, 1.30, 0.94], beam: [0, 0, 0], rim: [0.62, 0.66, 0.90], mist: 0x837fc4, glow: 0xf0a9b4, thick: [45, 220], cloud: [0.70, 0.56, 0.84], sky: [[-0.1, 0x9c84b8], [0.05, 0xbb92be], [0.17, 0x9484c6], [0.33, 0x5f70bc], [0.58, 0x324c9c], [1, 0x192a6c]] };
}
const TINTS = ['sun', 'up', 'side', 'away', 'warm', 'lift', 'deep', 'fire', 'skin', 'blush', 'low', 'rune', 'rim', 'beam', 'puff'], named = (k) => 't' + k[0].toUpperCase() + k.slice(1);
const U = { uFine: RICH, uDice: { value: WOOD ? dice() : null }, uFarSun: { value: null }, uFarAt: { value: new THREE.Matrix4() }, uLow: { value: null }, uWide: { value: null }, uFire: { value: null }, uHigh: { value: null }, uBeside: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uReach: { value: [1, 1, 1, 1] }, uFacing: { value: Array.from({ length: 4 }, () => V()) }, uFeet: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -99, 0, 1)) }, tToSun: { value: V() }, tSunAt: { value: SUN }, uTown: { value: null }, uGround: { value: null }, uRoof: { value: null }, uAir: { value: null }, tWash: { value: 0 }, tInner: { value: 0 }, ...Object.fromEntries(TINTS.map((k) => [named(k), { value: V() }])) };

const PARS = `${SNOW ? '#define SNOW_NEW' : ''}
${WOOD ? FINISH_PARS : ''}
${HAZY ? 'uniform vec3 uMist, uDawn, uAloft; uniform vec2 uThick; float slow(vec2 p) { return 0.5 + 0.25 * sin(p.x * 0.071 + 1.7 * sin(p.y * 0.043)) + 0.25 * sin(p.y * 0.059 + 1.3 * sin(p.x * 0.037) + 2.0); }' : ''}
uniform vec3 tSun, tLift, tFire, tSkin, tBlush, tRune, tToSun, tSunAt, tBeam; uniform float tInner; uniform vec4 uFeet[6]; varying vec3 vSpot;
#ifdef MOVES
uniform vec4 uBeside[4]; uniform float uReach[4]; uniform vec3 uFacing[4];
#endif
float under(vec3 p, vec3 n) { float foot = 0.0; for (int i = 0; i < 6; i++) { vec3 d = p - uFeet[i].xyz; if (dot(d.xz, d.xz) < 36.0) foot = max(foot, exp(-dot(d.xz, d.xz) / (uFeet[i].w * uFeet[i].w)) * exp(-abs(d.y) * 0.8) * max(n.y, 0.0)); } return foot; }
#ifdef MOVES
// Round the hero no map is fine enough to say which side a window is on, so the nearest lights shine on her from where they really are.
float beside(vec3 p, vec3 n) { float beam = 0.0; for (int i = 0; i < 4; i++) { vec3 to = uBeside[i].xyz - p; float far = max(length(to), 0.05), out_ = dot(uFacing[i], uFacing[i]) > 0.5 ? 1.0 : 0.0, front = max(-dot(to, uFacing[i]), 0.0); vec3 from = mix(to, 0.35 * to - 0.65 * front * uFacing[i], out_); // a window shines straight out of its wall, so it reaches her side and hardly her back
  beam += uBeside[i].w * exp(-far * far / (uReach[i] * uReach[i])) * mix(1.0, smoothstep(0.3, 0.8, front / far), out_) * smoothstep(0.0, 0.7, dot(n, normalize(from))); } return min(beam, 1.4); }
#endif
// The air between you and far things warms toward the sun. Close things keep their own colors.
vec3 haze(vec3 p) { float gaze = max(dot(normalize(p - cameraPosition), tSunAt), 0.0); return tBeam * gaze * gaze * smoothstep(12.0, 110.0, distance(p, cameraPosition)); }
float sunny(vec3 albedo, vec3 direct, vec3 sunIn) { return smoothstep(0.3, 1.0, clamp(dot(direct, vec3(1.0)) / max(dot(albedo * sunIn, vec3(1.0)) * 0.3183, 1e-5), 0.0, 1.0)); }
#ifdef BAKED
${WOOD ? 'uniform vec3 tUp;' : ''}
#if BAKED == 0
uniform sampler2D uTown; varying vec2 vLit;${WOOD ? `\nvarying vec4 vRim; varying vec4 vLay;\n${WORN}` : ''}
#elif BAKED == 1
uniform sampler2D uGround;
#elif BAKED == 2
uniform sampler2D uRoof;
#else
uniform highp sampler3D uAir;
#endif
// The light that reaches this spot from the sky, the lamps and everything around it, worked out ahead of time.
vec3 baked(vec3 p, vec3 n) {
  #if BAKED == 0
  vec3 b = texture2D(uTown, vLit).rgb;
  #elif BAKED == 1
  vec3 b = texture2D(uGround, p.xz / ${(HALF * 2).toFixed(1)} + 0.5).rgb;
  #elif BAKED == 2
  vec3 b = texture2D(uRoof, p.xz / ${(HALF * 2).toFixed(1)} + 0.5).rgb;
  #else
  p += n * 0.6; vec3 q = vec3((p.x + ${HALF.toFixed(1)}) / ${(AIR[0] * 3).toFixed(1)}, clamp((p.y + 0.24) / ${(AIR[1] * 2).toFixed(1)}, 0.03, 0.97), clamp((p.z + ${HALF.toFixed(1)}) / 3.0, 0.5, ${(AIR[2] - 0.5).toFixed(1)}) / ${AIR[2].toFixed(1)}), w = n * n; // one picture for each of the six ways a face can look
  vec3 b = w.x * texture(uAir, vec3(q.xy, (q.z + (n.x > 0.0 ? 0.0 : 1.0)) / 6.0)).rgb + w.y * texture(uAir, vec3(q.xy, (q.z + (n.y > 0.0 ? 2.0 : 3.0)) / 6.0)).rgb + w.z * texture(uAir, vec3(q.xy, (q.z + (n.z > 0.0 ? 4.0 : 5.0)) / 6.0)).rgb;
  #endif
  return b * b * 2.0;
}
vec3 storybook(vec3 albedo, vec3 direct, vec3 sunIn, vec3 n) {
  if (!(dot(n, n) > 0.5)) n = vec3(0.0, 1.0, 0.0); // a sliver with no direction of its own
  ${WOOD ? `
  float line = 0.0, fold = 0.0;
  #if BAKED == 0
  albedo = worn(albedo, vSpot, n, dot(albedo, vec3(0.3, 0.5, 0.2)), line, fold);
  #elif BAKED != 3 && defined(SNOW_NEW)
  vec3 tri = fPlane(vSpot.xz, BAKED == 1 ? 7.5 : 5.0); vec3 flat_ = n; n = normalize(n + vec3(tri.x, 0.0, tri.y) * (BAKED == 1 ? 0.085 : 0.075));
  { float far_ = 1.0 - smoothstep(8.0, 50.0, distance(vSpot, cameraPosition)); if (far_ > 0.0) { vec3 small = fPlane(vSpot.xz + 90.0, 3.1); n = normalize(n + vec3(small.x, 0.0, small.y) * 0.05 * far_); } }
  #endif` : ''}
  vec3 p = vSpot, b = baked(p, n), light = b, glowing = vec3(0.0); float vis = sunny(albedo, direct, sunIn), lit = min(vis * 1.45, 1.0), full = dot(albedo, vec3(0.3, 0.5, 0.2)); vec3 body = mix(vec3(full), albedo, 0.955);
  #if BAKED != 3
  { float foot = under(p, n); light *= 1.0 - 0.75 * foot * foot; }
  #endif
  #if BAKED == 1
  light *= clamp(1.0 + 1.5 * dot(n.xz, tToSun.xz) - 0.4 * (1.0 - n.y), 0.45, 1.6); // steps and craters in the snow keep a bright side and a dark side
  #endif
  #if (BAKED == 0 || BAKED == 3) && !defined(USE_SKINNING)
  if (full > 0.3 && albedo.b > albedo.r) light *= vec3(0.68, 0.96, 1.09); // snow stays blue, whatever stands around it
  #endif
  #ifdef USE_SKINNING
  float heat = max(b.r - b.b * 0.8, 0.0); light = mix(light, vec3(dot(light, vec3(0.3, 0.5, 0.2))), 0.35 * (1.0 - min(heat * 3.0, 1.0))) * 1.25 + heat * vec3(1.5, 0.6, 0.18) + tSkin * 0.7 + (light + 0.05) * 1.4 * pow(1.0 - clamp(dot(normalize(vViewPosition), normalize((viewMatrix * vec4(n, 0.0)).xyz)), 0.0, 1.0), 2.5); glowing = heat * vec3(0.30, 0.11, 0.03);
  #ifdef ICE
  light *= 0.62; // pale ice needs less, or its faces run together
  #endif
  { float close = 1.0 - smoothstep(4.0, 7.0, distance(p, uFeet[0].xyz)); if (close > 0.0) light += tFire * 0.55 * beside(p, n) * close * (1.0 - 0.6 * lit); }
  #endif
  bool wood_ = ${SNOW ? 'true' : '!(full > 0.3 && albedo.b > albedo.r)'};
  vec3 warm = tSun * lit; ${WOOD ? `
  #if BAKED == 0
  { float dim = dot(light, vec3(0.33)); if (full > 0.3 && albedo.b > albedo.r) light *= ${SNOW ? 'vec3(0.86, 1.04, 1.10)' : '1.0'}; else light *= mix(vec3(0.92, 0.80, 1.16), vec3(1.32, 1.16, 0.98), smoothstep(0.0, 12.0, p.y)); // walls go from violet at the foot to warm at the top
    if (wood_) light += (vec3(0.19, 0.105, 0.20) + tUp * 0.10) * (1.0 - smoothstep(0.0, 0.30, dim)) * (1.0 - 0.6 * lit); // the darkest places keep the color of what they're made of
    body *= 1.0 - 0.3 * fold * vec3(1.0, 0.9, 0.7); body += (body * 0.8 + 0.035) * line; } // a worn corner is paler
  #elif BAKED != 3 && defined(SNOW_NEW)
  { float turn = dot(n.xz - flat_.xz, tToSun.xz); warm *= 1.0 + 0.9 * turn; light *= 1.0 + 0.5 * turn; light = mix(light, light * vec3(1.16, 1.05, 0.99), smoothstep(0.0, 0.2, turn)); light = mix(light, light * vec3(0.90, 0.95, 1.04), smoothstep(0.0, 0.2, -turn)); float hue = fNoise(p.xz * 0.035); light = mix(light, vec3(dot(light, vec3(0.3, 0.5, 0.2))), 0.24) * mix(vec3(1.02, 1.13, 1.09), vec3(1.30, 1.10, 1.08), hue); } // shade drifts between blue and violet
  #endif` : ''}
${HAZY ? `
  #ifndef MOVES
  { float shade_ = 1.0 - lit, cold = 1.0 - smoothstep(0.0, 0.25, light.r - light.b * 0.55); light *= mix(vec3(1.0), mix(vec3(0.94, 1.12, 1.16), vec3(1.32, 1.0, 1.18), slow(p.xz)), shade_ * cold); // the shade drifts from clear blue to violet, but not where a fire lights it
    light *= 1.0 - 0.12 * lit; }
  #endif` : ''}
  warm = mix(warm, warm * tBlush, 4.0 * vis * (1.0 - vis) * 0.45);                    // the edge of a shadow blushes
  return haze(p) + body * (light + warm) + glowing + tLift * ${WOOD ? '(BAKED == 0 && wood_ ? 0.0 : 1.1)' : '1.1'} * (1.0 - lit) * (1.0 - full) * (1.0 - smoothstep(0.05, 0.75, max(b.r, max(b.g, b.b)))); // deep shade goes violet, never brown
}
#else
uniform vec3 tUp, tSide, tAway, tWarm, tDeep, tLow; uniform float tWash; uniform sampler2D uLow, uWide, uFire, uHigh;
float above(sampler2D t, vec3 p, float bias) { vec3 h = texture2D(t, p.xz / ${(HALF * 2).toFixed(1)} + 0.5).rgb; float m = h.r * 40.0, v = max(h.b * 1600.0 - m * m, 0.25), d = m - p.y - bias; return 0.5 + 0.5 * d / sqrt(v + d * d); }
// The light of the fires around a spot. Every place in the map holds how much light there is, how high it comes from, and which way.
float pool(sampler2D map, vec3 p, vec3 n) {
  vec4 f = texture2D(map, p.xz / ${(HALF * 2).toFixed(1)} + 0.5); float lamp = f.r * exp(-pow((p.y - f.g / max(f.r, 1e-3) * 40.0) / 5.0, 2.0));
  #ifdef MOVES
  vec3 to = vec3(f.b * 10.0, f.g * 40.0 - p.y * f.r, f.a * 10.0) / max(f.r, 1e-3); float far = length(to), near = smoothstep(0.3, 1.2, far), side = dot(n, to) / max(far, 1e-3);
  lamp *= mix(0.6, 2.6 * smoothstep(-0.25, 0.95, side), near); // her near side is lit and her far side is in shade
  #endif
  return lamp;
}
vec3 storybook(vec3 albedo, vec3 direct, vec3 sunIn, vec3 n) {
  if (!(dot(n, n) > 0.5)) n = vec3(0.0, 1.0, 0.0); // a sliver with no direction of its own
  vec3 p = vSpot; float vis = sunny(albedo, direct, sunIn);
  float inside = step(max(abs(p.x), abs(p.z)), 208.0);
  float corner = inside * smoothstep(0.16, 0.95, above(uLow, p + n * 1.1 + vec3(0.0, 0.2, 0.0), 0.8)), street = inside * smoothstep(0.12, 1.0, above(uWide, p + n * 3.0, 1.5));
  float dark = 1.0 - (1.0 - 0.80 * corner) * (1.0 - 0.50 * street) * (1.0 - 0.5 * under(p, n));
  float toSun = dot(n, tToSun), up = max(n.y, 0.0), wall = 1.0 - abs(n.y), high = smoothstep(0.0, 17.0, p.y);
  float wash = sin(p.x * 0.043 + 1.4 * sin(p.z * 0.027)) * sin(p.z * 0.037 + 1.1 * sin(p.x * 0.021));                       // slow drifts of color over the ground and long walls
  vec3 shade = mix(mix(tAway, tSide, 0.5 + 0.5 * toSun), tUp, up);
  shade += tWarm * wall * (0.25 + 0.55 * high) * (1.0 - 0.5 * dark);                                              // tall walls warm toward the top
  shade *= mix(vec3(1.0), tDeep, dark) * (1.0 + 0.16 * tWash * wash * vec3(1.0, 0.2, -0.6));
  #ifdef USE_SKINNING
  shade = mix(shade, vec3(dot(shade, vec3(0.3, 0.5, 0.2))), 0.4) * 1.15 + tSkin * 1.3 + (tUp + 0.12) * 1.6 * pow(1.0 - clamp(dot(normalize(vViewPosition), normalize((viewMatrix * vec4(n, 0.0)).xyz)), 0.0, 1.0), 2.5);                                                                            // the hero and the giants keep their own colors in the shade, with a soft light round their edges. Less blue than the town's shade, or yellow hair turns green
  #endif
  float day = min(vis * 1.45, 1.0) * (1.0 - 0.35 * dark); vec3 key = tSun * day * (1.0 + 0.1 * tWash * wash * vec3(0.2, 0.5, -1.4)) * mix(tLow, vec3(1.0), mix(1.0, high, wall));
  key = mix(key, key * tBlush, 4.0 * vis * (1.0 - vis) * 0.45);                                              // the edge of a shadow blushes
  float lamp = pool(uFire, p, n) + pool(uHigh, p, n); lamp = min(lamp, 0.45 + (lamp - 0.45) * 0.25); // close to a fire it levels off, or the snow turns yellow
  #ifdef MOVES
  { float close = 1.0 - smoothstep(4.0, 7.0, distance(p, uFeet[0].xyz)); if (close > 0.0) lamp = mix(lamp, beside(p, n), close); }
  #endif
  float full = dot(albedo, vec3(0.3, 0.5, 0.2)); vec3 body = mix(vec3(full), albedo, 0.955);
  return haze(p) + body * (shade * (1.0 - 0.92 * day) * (1.0 - vec3(0.0, 0.075, 0.48) * min(lamp, 1.0)) + key + tFire * min(lamp, 1.2) * (1.0 - 0.75 * day)) + tLift * (1.0 - day) * (1.0 - 0.7 * dark) * (1.0 - full);
}
#endif
`;


// Shadows with a soft edge about 40 cm wide, instead of a hard line: a smooth weight over the six by six nearest dots of the shadow picture (four by four on a phone), so the edge never shows steps.
const WIDE = PHONE ? 2 : 3;
const SOFT = `
float softShadow(sampler2D map, vec2 size, float bias, vec4 at) {
  vec3 p = at.xyz / at.w; p.z += bias; if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
  vec2 q = p.xy * size - 0.5, o = floor(q), f = q - o; float lit = 0.0, sum = 0.0;
  for (int i = ${1 - WIDE}; i <= ${WIDE}; i++) for (int k = 0; k < 2; k++) { int j = ${1 - WIDE} + ((i + ${WIDE - 1}) * 2 + (i + ${WIDE - 1}) / ${WIDE} + k * ${WIDE}) % ${WIDE * 2}; lit += step(p.z, unpackRGBAToDepth(textureLod(map, (o + vec2(float(i), float(j)) + 0.5) / size, 0.0))); }
  if (lit < 0.5) return 0.0; if (lit > ${WIDE * 4 - 1}.5) return 1.0; lit = 0.0; // two dots in every row and column. If they all agree this isn't an edge, and the rest needn't be read
  for (int j = ${1 - WIDE}; j <= ${WIDE}; j++) for (int i = ${1 - WIDE}; i <= ${WIDE}; i++) { vec2 d = (vec2(float(i), float(j)) - f) / ${WIDE}.0; float w = 1.0 - dot(d, d); if (w <= 0.0) continue; w *= w; sum += w; lit += w * step(p.z, unpackRGBAToDepth(textureLod(map, (o + vec2(float(i), float(j)) + 0.5) / size, 0.0))); } // the corners weigh nothing, so they aren't read
  return lit / sum; }`;
// The moving picture of the shadows reaches 75 m. Past that every spot used to be in the sun, so roofs and trees switched between sun and shade whenever she turned.
// Now the whole town has a picture of its own, taken once when a run starts, and one runs over into the other near the edge. What moves casts no shadow that far off, as before.
const FAR = { half: 300, back: 420, rim: 0.88 };
const REACH = `
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
uniform sampler2D uFarSun; uniform mat4 uFarAt;
float farShadow(vec3 p, vec2 size) { // four dots are plenty that far off
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) return 1.0; vec2 q = p.xy * size - 0.5, o = floor(q), f = q - o; o = (o + 0.5) / size; vec2 d = vec2(1.0 / size.x, 0.0); p.z -= 0.0006;
  vec4 lit = step(vec4(p.z), vec4(unpackRGBAToDepth(textureLod(uFarSun, o, 0.0)), unpackRGBAToDepth(textureLod(uFarSun, o + d.xy, 0.0)), unpackRGBAToDepth(textureLod(uFarSun, o + d.yx, 0.0)), unpackRGBAToDepth(textureLod(uFarSun, o + d.xx, 0.0)))); return mix(mix(lit.x, lit.y, f.x), mix(lit.z, lit.w, f.x), f.y); }
float sunHere(sampler2D map, vec2 size, float bias, vec4 at, vec3 p, vec3 n) {
  vec2 e = abs(at.xy / at.w - 0.5) * 2.0; float rim = max(e.x, e.y), lit = rim < 1.0 ? softShadow(map, size, bias, at) : 1.0;
  if (rim > ${FAR.rim}) lit = mix(lit, farShadow((uFarAt * vec4(p + n * 0.4, 1.0)).xyz, size), smoothstep(${FAR.rim}, 0.99, rim)); return lit; }
#endif
`;
const SHADOWS = THREE.ShaderChunk.shadowmap_pars_fragment.replace('float getShadow(', SOFT + '\nfloat getShadow('), LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(/getShadow\( directionalShadowMap\[ i \], directionalLightShadow\.shadowMapSize, directionalLightShadow\.shadowIntensity, directionalLightShadow\.shadowBias, directionalLightShadow\.shadowRadius, vDirectionalShadowCoord\[ i \] \)/, '( dot( normal, directLight.direction ) <= 0.0 ) ? 1.0 : sunHere( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, vDirectionalShadowCoord[ i ], vSpot, inverseTransformDirection( normal, viewMatrix ) )');

// The glowing air: thicker the farther you look and lower down, brighter toward the sun. Giants and everything else that moves keep nearly all of themselves.
const MISTY = `{ vec3 way_ = vSpot - cameraPosition; float far_ = length(way_); way_ /= far_; float thick_ = (1.0 - exp(-max(far_ - uThick.x, 0.0) / uThick.y)) * mix(exp(-max(vSpot.y - 16.0, 0.0) / 60.0), 1.0, smoothstep(120.0, 320.0, far_)), gaze_ = max(dot(way_, tSunAt), 0.0);
  #ifdef MOVES
  thick_ *= 0.15;
  #endif
  if (!(dot(gl_FragColor.rgb, vec3(1.0)) >= 0.0)) gl_FragColor.rgb = uMist; // a broken dot would be a black speck in the pale air
  gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(mix(uMist, uAloft, smoothstep(0.02, 0.32, way_.y)), uDawn, 0.85 * gaze_ * gaze_ * gaze_), 0.82 * thick_); } // the color of the sky behind it at that height`;
// Puts the light into a material the game already made. The picture's alpha says what glows: 0 on fires, lit windows and weak spots, 1 on everything else.
const kinds = new WeakMap(); // which light picture each material reads: 0 the town's faces, 1 the ground, 2 snow on roofs, 3 the air around things that move
const done = new WeakSet(), lit = new WeakMap(), still = new WeakSet(); // `still` is what the town and the snow are made of. Everything else moves, and lamps light it from their own side
function change(m, name, f) { const before = m.onBeforeCompile, key = m.customProgramCacheKey.call(m); m.onBeforeCompile = (s, r) => { before.call(m, s, r); f(s); }; m.customProgramCacheKey = () => 'new' + (typeof name === 'function' ? name() : name) + key; m.needsUpdate = true; }
const END = '#include <opaque_fragment>', flame = (m) => m.isMeshBasicMaterial && m.vertexColors && !m.transparent && m.side === THREE.FrontSide && m.fog;
function paint(m) {
  if (done.has(m)) { if (lit.has(m) && lit.get(m) !== ahead) { lit.set(m, ahead); m.needsUpdate = true; } return; } done.add(m); // both kinds of light stay ready in the graphics card, so changing between them costs nothing
  if (m.userData.shine) { // runes: the brighter they are, the more they glow
    if (m.transparent) { const add = m.blending === THREE.AdditiveBlending; Object.assign(m, { blending: THREE.CustomBlending, blendSrc: add ? THREE.OneFactor : THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
      if (add) change(m, 'add', (s) => { s.fragmentShader = s.fragmentShader.replace(END, END + '\n { float most = max(max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)), 1e-4), k = smoothstep(0.0, 0.7, most * gl_FragColor.a); gl_FragColor = vec4(gl_FragColor.rgb / most * k * vec3(0.8, 0.86, 0.8), k * 0.65); }'); }); } // light laid over things glows only as much as it lights them, or a halo that fades to nothing makes what's behind it glow in a disc. It covers what it lights, so orange light on blue snow is orange and not white, but only in part, so the axe's own shape still shows
    else change(m, 'shine', (s) => { s.fragmentShader = s.fragmentShader.replace(END, END + '\n gl_FragColor.a = 1.0 - 0.3 * smoothstep(0.2, 0.9, diffuse.b);'); }); return;
  }
  if (flame(m)) return change(m, 'flame', (s) => { s.fragmentShader = s.fragmentShader.replace(END, END + '\n gl_FragColor.a = 0.0;'); });
  if (m.isShaderMaterial && m.vertexShader.includes('attribute vec2 look')) return change(m, 'powder', (s) => { s.uniforms.tPuff = U.tPuff; s.fragmentShader = 'uniform vec3 tPuff;\n' + s.fragmentShader; // loose powder: tinted like shaded snow, and a little nearer the camera so the ground doesn't cut it in a line
    s.fragmentShader = s.fragmentShader.replace('vec4(1.0, 1.0, 1.0, vA', 'vec4(tPuff, 0.5 * vA'); s.vertexShader = s.vertexShader.replace('min(look.x, far * 0.5)', 'min(look.x * 2.5 + 0.8, far * 0.5)'); });
  if (m.isMeshBasicMaterial && m.vertexColors && m.transparent && m.blending === THREE.NormalBlending) return change(m, 'puff', (s) => { s.uniforms.tPuff = U.tPuff; s.fragmentShader = 'uniform vec3 tPuff;\n' + s.fragmentShader.replace(END, 'outgoingLight *= tPuff;\n' + END); }); // puffs of snow, steam and ice, white as the hour lets them be
  if (!m.isMeshLambertMaterial) return;
  const how = kinds.get(m) ?? 3; lit.set(m, ahead); change(m, () => (ahead ? how : 'live') + (m.userData.weak ? 'ice' : m.userData.tally ? 'tally' : still.has(m) ? 'light' : 'moves'), (s) => { Object.assign(s.uniforms, U, MIST); if (ahead) { s.fragmentShader = `#define BAKED ${how}\n` + s.fragmentShader; if (how === 0) s.vertexShader = `attribute vec2 lit; varying vec2 vLit; ${WOOD ? 'attribute vec4 rim; attribute vec4 lay; varying vec4 vRim; varying vec4 vLay;' : ''}\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vLit = lit; ${WOOD ? 'vRim = rim; vLay = lay;' : ''}`); } if (m.userData.weak) s.fragmentShader = '#define ICE\n' + s.fragmentShader; if (!still.has(m)) s.fragmentShader = '#define MOVES\n' + s.fragmentShader;
    s.vertexShader = 'varying vec3 vSpot;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n { vec4 w = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n w = instanceMatrix * w;\n#endif\n vSpot = (modelMatrix * w).xyz; }');
    s.fragmentShader = s.fragmentShader.replace('void main() {', PARS + REACH + 'void main() {').replace('#include <shadowmap_pars_fragment>', SHADOWS).replace('#include <lights_fragment_begin>', LIGHTS).replace('#include <fog_fragment>', HAZY ? MISTY : '#include <fog_fragment>')
      .replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;', 'vec3 outgoingLight = storybook(diffuseColor.rgb, reflectedLight.directDiffuse, directionalLights[0].color, inverseTransformDirection(normal, viewMatrix)) + totalEmissiveRadiance;'
        + (m.userData.weak ? '\n { float thin = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 1.5); outgoingLight += tInner * vec3(0.006, 0.042, 0.090) * (0.6 + 1.3 * thin); }' : m.vertexColors ? '\n if (vColor.b > 2.0 && vColor.r < 1.0) outgoingLight = tRune;' : ''));
    if (m.userData.tally) s.fragmentShader = s.fragmentShader.replace(END, END + '\n if (texture2D(map, vMapUv).a < 0.5) discard; gl_FragColor.a = 1.0 - 0.45 * smoothstep(0.4, 0.8, totalEmissiveRadiance.b);'); // the words on the death screen's stone
    s.fragmentShader = s.fragmentShader.replace(END, END + '\n { float most = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)); if (most > 1.0) gl_FragColor.rgb = mix(min(gl_FragColor.rgb, 1.0), gl_FragColor.rgb / most, 0.6); }'); // nothing is brighter than the page can show, so the edges of thin bright cracks stay smooth and keep their blue
    if (m.vertexColors) s.fragmentShader = s.fragmentShader.replace(END, END + '\n if (max(vColor.r, max(vColor.g, vColor.b)) > 1.5) gl_FragColor.a = vColor.b > 6.0 ? 1.0 - 0.4 * clamp(outgoingLight.b, 0.0, 1.0) : vColor.b > 2.0 && vColor.r < 1.0 ? 0.45 : 0.0; else if (vColor.g < -0.5) gl_FragColor.a = 0.55;'); // cracks in black armor glow white, less than a weak spot
  });
}

// The town from above: how high everything is, blurred twice, plus where the fires are.
function heights(view) {
  const r = view.renderer, target = (n) => new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, depthBuffer: n === 1024 }), town = view.scene.children.filter((o) => o === view.town || view.snow.roofs.some((q) => q.plain === o)), hidden = view.scene.children.filter((o) => !town.includes(o) && o.visible);
  const top = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `varying float vY; void main() { vec4 w = vec4(position, 1.0);\n#ifdef USE_INSTANCING\n w = instanceMatrix * w;\n#endif\n w = modelMatrix * w; vY = max(w.y, 0.0); gl_Position = vec4(w.xz / ${HALF.toFixed(1)}, 1.0 - vY / 60.0, 1.0); }`, fragmentShader: 'varying float vY; void main() { float h = vY / 40.0; gl_FragColor = vec4(h, h, h * h, 1.0); }' });
  const raw = target(1024), old = r.getRenderTarget(), shadows = r.shadowMap.autoUpdate, need = r.shadowMap.needsUpdate, back = view.scene.background, color = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), culled = [];
  hidden.forEach((o) => { o.visible = false; }); view.scene.traverse((o) => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; culled.push(o); } }); r.shadowMap.autoUpdate = r.shadowMap.needsUpdate = false; view.scene.overrideMaterial = top; view.scene.background = null; r.setClearColor(0, 0); r.setRenderTarget(raw); r.clear(); r.render(view.scene, view.camera); view.scene.overrideMaterial = null; view.scene.background = back; hidden.forEach((o) => { o.visible = true; }); culled.forEach((o) => { o.frustumCulled = true; });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), eye = new THREE.Camera(), blur = (from, n, sigma) => { let src = from; for (const d of [[1, 0], [0, 1]]) { const out = target(n), px = sigma / (HALF * 2) / 4; quad.material = new THREE.ShaderMaterial({ uniforms: { t: { value: src.texture } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `uniform sampler2D t; varying vec2 u; void main() { vec4 a = vec4(0.0); float w = 0.0; for (int i = -10; i <= 10; i++) { float k = exp(-float(i * i) / 32.0); a += k * texture2D(t, u + vec2(${d}) * float(i) * ${px.toFixed(7)}); w += k; } gl_FragColor = a / w; }` }); r.setRenderTarget(out); r.render(quad, eye); src = out; } return src.texture; };
  U.uLow.value = blur(raw, 1024, 1.5); U.uWide.value = blur(raw, 256, 8);
  quad.geometry.dispose(); top.dispose(); r.setRenderTarget(old); r.setClearColor(color, alpha); r.shadowMap.autoUpdate = shadows; r.shadowMap.needsUpdate = need; raw.dispose();
}
// The shadows of the whole town, for `REACH` above. The game's own sun takes the picture, with its area opened up for one small frame, so they match the near ones.
function wholeTown(view) {
  const { renderer: r, scene, sun, town, snow } = view, { shadow } = sun, c = shadow.camera, was = [shadow.map, sun.position.clone(), sun.target.position.clone(), c.left, c.right, c.bottom, c.top, c.near, c.far], old = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, own = new Set([town, sun, sun.target, ...snow.roofs.map((q) => q.plain)]), hidden = scene.children.filter((o) => o.visible && !o.isLight && !own.has(o) && o.name !== 'pines'), tiny = new THREE.WebGLRenderTarget(1, 1);
  hidden.forEach((o) => { o.visible = false; }); shadow.map = wholeTown.map; Object.assign(c, { left: -FAR.half, right: FAR.half, bottom: -FAR.half, top: FAR.half, near: 1, far: FAR.back * 2 }); c.updateProjectionMatrix(); sun.target.position.set(0, 0, 0); sun.position.copy(SUN).multiplyScalar(FAR.back);
  r.shadowMap.needsUpdate = true; r.setRenderTarget(tiny); r.render(scene, view.camera); wholeTown.map = shadow.map; U.uFarSun.value = shadow.map.texture; U.uFarAt.value.copy(shadow.matrix);
  hidden.forEach((o) => { o.visible = true; }); let at, to; [shadow.map, at, to, c.left, c.right, c.bottom, c.top, c.near, c.far] = was; sun.position.copy(at); sun.target.position.copy(to); c.updateProjectionMatrix(); r.setRenderTarget(old); r.shadowMap.autoUpdate = auto; r.shadowMap.needsUpdate = true; tiny.dispose();
}
wholeTown.map = null;
// Every fire, lantern and lit window.
function lamps(view) {
  const N = 256, low = new Float32Array(N * N * 4), high = new Float32Array(N * N * 4), spots = new Map(), lights = [], add = (x, y, z, k, wide, back = [0, 0]) => { const q = [x, y, z].map((c) => Math.round(c / 1.5)).join(); if (!spots.has(q)) spots.set(q, [x, y, z, k, wide, back]); };
  view.town.traverse((o) => { if (!o.isMesh) return; if (o.isInstancedMesh && o.material.isMeshBasicMaterial) { const m = new THREE.Matrix4(), a = V(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); const s = Math.hypot(m.elements[0], m.elements[2]); a.setFromMatrixPosition(m); add(a.x, a.y + 0.5, a.z, 0.55 + 0.2 * s, 4 + 2.2 * s); lights.push({ at: V(a.x, a.y + 0.5, a.z), k: 0.75 + 0.2 * s, size: 3 + 1.6 * s, n: 0, out: V() }); } } else if (o.geometry.attributes.color && !o.isInstancedMesh) { const c = o.geometry.attributes.color, p = o.geometry.attributes.position, n = o.geometry.attributes.normal; for (let i = 0; i < c.count; i++) if (c.getX(i) > 1.5) { const v = V().fromBufferAttribute(p, i); let l = lights.find((q) => q.n && q.at.distanceTo(v) < 1.7); if (!l) lights.push(l = { at: v.clone(), k: 1.7, size: 2.3, n: 0, out: V() }); l.at.lerp(v, 1 / ++l.n); l.out.lerp(V(n.getX(i), 0, n.getZ(i)), 1 / l.n); // the corners of one window or lantern make one light in its middle
    add(p.getX(i) + n.getX(i), p.getY(i), p.getZ(i) + n.getZ(i), 0.09, 2.4, [n.getX(i) * -1.2, n.getZ(i) * -1.2]); } } });
  for (const [x, y, z, k, wide, [bx, bz]] of spots.values()) { const sum = y < 14 ? low : high, s = N / (HALF * 2), R = Math.ceil(wide * 2 * s), cx = (x + HALF) * s, cz = (z + HALF) * s; for (let j = Math.floor(cz) - R; j <= cz + R; j++) for (let i = Math.floor(cx) - R; i <= cx + R; i++) if (i >= 0 && j >= 0 && i < N && j < N) { const w = k * Math.exp(-((i + 0.5 - cx) ** 2 + (j + 0.5 - cz) ** 2) / (wide * s) ** 2), q = (j * N + i) * 4; sum[q] += w; sum[q + 1] += w * y / 40; sum[q + 2] += w * (x + bx - (i + 0.5) / s + HALF) / 10; sum[q + 3] += w * (z + bz - (j + 0.5) / s + HALF) / 10; } }
  for (const [name, sum] of [['uFire', low], ['uHigh', high]]) { const fire = U[name].value = new THREE.DataTexture(Uint16Array.from(sum, (x) => THREE.DataUtils.toHalfFloat(x)), N, N, THREE.RGBAFormat, THREE.HalfFloatType); fire.minFilter = fire.magFilter = THREE.LinearFilter; fire.needsUpdate = true; } // lamps up on the pillars have a map of their own, or they'd pull the light off the ground
  return lights;
}


function dome(mesh, hour) { const stops = hour.sky.map(([y, h]) => [y, new THREE.Color(h)]), p = mesh.geometry.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), glow = new THREE.Color(hour.glow), sun = dir(V(...hour.at).setY(0)); for (let i = 0; i < p.count; i++) { const d = dir(V().fromBufferAttribute(p, i)); let k = 1; while (k < stops.length - 1 && d.y > stops[k][0]) k++; const [y0, a] = stops[k - 1], [y1, b] = stops[k]; c.copy(a).lerp(b, clamp01((d.y - y0) / (y1 - y0))); c.lerp(glow, 0.7 * clamp01(d.dot(sun)) ** 3 * clamp01(1 - d.y * 1.5)); col.set([c.r, c.g, c.b], i * 3); } return new THREE.BufferAttribute(col, 3); }

// The glow. The picture is halved again and again with a wide filter, then added back up from the smallest, so light falls off smoothly over a third of the screen with no edge, no blocks
// and nothing that flickers as you move. This is the method from Call of Duty: Advanced Warfare (Jorge Jimenez, SIGGRAPH 2014).
const GLOW = { all: 0.5, own: 4.5, wide: 0.7, power: 1 }, FEW = 5; // how much very bright snow and sky add, how much lamps and spots do, how far it spreads, and how many halvings
class Glow {
  constructor() {
    this.eye = new THREE.Camera(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
    const mat = (body, u) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { px: { value: new THREE.Vector2() }, t: { value: null }, ...Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }])) }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `varying vec2 u; uniform sampler2D t; uniform vec2 px; ${body}` });
    const half = (first) => mat(`${first ? `vec3 at(vec2 o) { vec4 c = texture2D(t, u + o * px); float l = dot(c.rgb, vec3(0.25, 0.5, 0.25)); if (!(l >= 0.0 && l < 100.0)) return vec3(0.0); return min(c.rgb, vec3(2.0)) * ${GLOW.all.toFixed(3)} * smoothstep(0.35, 1.2, l) + c.rgb / max(max(c.r, max(c.g, c.b)), 0.2) * ${GLOW.own.toFixed(3)} * clamp(1.0 - c.a, 0.0, 1.0); } // a lamp's glow goes by how much of the dot it fills, and by nothing else, so far lamps don't flicker as you move` : 'vec3 at(vec2 o) { return texture2D(t, u + o * px).rgb; }'}
      ${first ? `void main() { vec3 sum = vec3(0.0); for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) sum += at((vec2(float(x), float(y)) - 1.5) * 2.4); gl_FragColor = vec4(sum / 16.0, 1.0); }` /* straight to a quarter of the size, as wide as two halvings. They were the two dearest passes, and nothing this soft needs them */ : `void main() { vec3 a = at(vec2(-2.0, 2.0)), b = at(vec2(0.0, 2.0)), c = at(vec2(2.0, 2.0)), d = at(vec2(-2.0, 0.0)), e = at(vec2(0.0)), f = at(vec2(2.0, 0.0)), g = at(vec2(-2.0)), h = at(vec2(0.0, -2.0)), i = at(vec2(2.0, -2.0)), j = at(vec2(-1.0, 1.0)), k = at(vec2(1.0)), l = at(vec2(-1.0)), m = at(vec2(1.0, -1.0));
        gl_FragColor = vec4((j + k + l + m) * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + e * 0.125, 1.0); }`}`, {});
    this.first = half(true); this.half = half(false);
    const tent = 'vec3 tent(sampler2D s, vec2 p) { return (4.0 * texture2D(s, u).rgb + 2.0 * (texture2D(s, u + vec2(p.x, 0.0)).rgb + texture2D(s, u - vec2(p.x, 0.0)).rgb + texture2D(s, u + vec2(0.0, p.y)).rgb + texture2D(s, u - vec2(0.0, p.y)).rgb) + texture2D(s, u + p).rgb + texture2D(s, u - p).rgb + texture2D(s, u + vec2(p.x, -p.y)).rgb + texture2D(s, u + vec2(-p.x, p.y)).rgb) / 16.0; }';
    this.up = mat(`uniform sampler2D own; uniform float wide; ${tent} void main() { gl_FragColor = vec4(mix(texture2D(own, u).rgb, tent(t, px), wide), 1.0); }`, { own: null, wide: GLOW.wide });
    this.last = mat(`uniform sampler2D g; uniform vec3 rim; uniform float power; uniform vec4 sun; uniform vec3 beam; ${tent}
      void main() { vec3 c = texture2D(t, u).rgb, w = tent(g, px); c += w * power * (1.0 - 0.88 * clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0)); // less where it's bright already, so a flame keeps its own colors
         vec2 far = (u - sun.xy) * vec2(sun.z, 1.0); c += beam * 0.12 * sun.w * exp(-dot(far, far) * 1.1) * (1.0 - 0.6 * clamp(c, 0.0, 1.0)); float e = length((u - 0.5) * vec2(1.0, 0.85)); c *= mix(vec3(1.0), rim, smoothstep(0.35, 0.95, e)); gl_FragColor = sRGBTransferOETF(vec4(c, 1.0)); { vec3 s = clamp(gl_FragColor.rgb, 0.0, 1.0); gl_FragColor.rgb = mix(s, s * s * (3.0 - 2.0 * s), 0.28); } // a little more depth between light and shade
        gl_FragColor.rgb += (fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; }`, { g: null, rim: U.tRim.value, power: GLOW.power, sun: new THREE.Vector4(), beam: U.tBeam.value }); // half a step of even noise, so slow changes of color never show bands
  }
  size(r, w, h) { const smooth = this.samples ?? (r.getPixelRatio() > 1.5 ? 2 : 4); if (this.w === w && this.h === h && this.smooth === smooth) return; this.free(); this.w = w; this.h = h; this.smooth = smooth; const make = (W, H, o = {}) => { const t = new THREE.WebGLRenderTarget(Math.max(1, Math.round(W)), Math.max(1, Math.round(H)), { type: THREE.HalfFloatType, depthBuffer: false, ...o }); return t; };
    this.full = make(w, h, { depthBuffer: true, samples: smooth }); this.down = Array.from({ length: FEW }, (_, i) => make(w / 2 ** (i + 2), h / 2 ** (i + 2))); this.back = this.down.slice(0, -1).map((t) => make(t.width, t.height)); }
  free() { for (const t of [this.full, ...(this.down || []), ...(this.back || [])]) if (t) t.dispose(); }
  // Looking toward the sun, the whole picture warms and lifts softly from that side.
  toSun(camera) { const to = SUN.clone().transformDirection(camera.matrixWorldInverse), z = Math.max(0.35, -to.z), k = 0.5 / Math.tan(camera.fov * Math.PI / 360), a = camera.aspect; this.last.uniforms.sun.value.set(0.5 + to.x / z * k / a, 0.5 + to.y / z * k, a, clamp01(0.35 - to.z * 0.9)); }
  pass(r, m, from, to) { m.uniforms.t.value = from.texture; m.uniforms.px.value.set(1 / from.width, 1 / from.height); this.quad.material = m; r.setRenderTarget(to); r.render(this.quad, this.eye); }
  draw(r, scene, camera, bloom = true) {
    const s = r.getDrawingBufferSize(new THREE.Vector2()); this.size(r, s.x, s.y); const shadows = r.shadowMap.autoUpdate; r.setRenderTarget(this.full); r.render(scene, camera); r.shadowMap.autoUpdate = false;
    const m = this.last, off = !bloom; if (bloom) this.down.forEach((t, i) => this.pass(r, i ? this.half : this.first, i ? this.down[i - 1] : this.full, t));
    let small = this.down.at(-1); if (bloom) for (let i = FEW - 2; i >= 0; i--) { this.up.uniforms.own.value = this.down[i].texture; this.up.uniforms.wide.value = i ? GLOW.wide : GLOW.wide ** 2; /* the first one also stands in for the half size there used to be */ this.pass(r, this.up, small, this.back[i]); small = this.back[i]; }
    m.uniforms.power.value = off ? 0 : GLOW.power; m.uniforms.g.value = small.texture; m.uniforms.t.value = this.full.texture; m.uniforms.px.value.set(1 / small.width, 1 / small.height); this.toSun(camera); this.quad.material = m; r.setRenderTarget(null); r.render(this.quad, this.eye); r.shadowMap.autoUpdate = shadows;
  }
}

// `bloom` off leaves out the glow's passes, for a machine that can't keep up. The colors, the dark edge and everything else stay the same.
export class Storybook {
  constructor(view) { this.view = view; this.bloom = true; this.glow = new Glow(); this.domes = {}; this.sky = view.scene.children.find((o) => o.renderOrder === -1).children; view.scene.fog.near = 35; view.scene.fog.far = 640; for (const o of [view.town, view.snow.patch, ...view.scene.children.filter((c) => c.receiveShadow && c.isMesh && !c.castShadow), ...view.snow.roofs.flatMap((q) => [q.fine, q.plain])]) o.traverse((q) => { for (const m of [].concat(q.material || [])) still.add(m); }); this.lights = lamps(view); this.packs = {}; const said = document.documentElement.dataset.hour, first = !HOURS[NEW] && HOURS[said] ? said : this.pick(); /* the loading picture already shows this one */ if (WANTED && view.renderer.capabilities.maxTextureSize >= WIDTH && this.lay()) { this.ready = this.load(this.first = first).then(() => { if (!PHONE && !HOURS[NEW]) setTimeout(() => this.load(first === 'late' ? 'dusk' : 'late'), 4000); }); } this.start(first); } // the other hour comes along once the game is up. A phone keeps to one hour a visit, to save its memory
  // Gives every face its patch in the light picture. The harbor's ice lies as low as the snow, so it's lit like the ground.
  lay() {
    const { town, snow } = this.view, list = surfaces(town);
    const sets = list.map((o) => charts(o.geometry)), H = pack(sets); if (!fits(sealed(town, sets, H), SEAL)) { console.warn('The town has changed since its light was worked out, so the light is worked out live. Run tools/light.sh to catch up.'); return false; }
    list.forEach((o, i) => { const u = sets[i].uv; for (let k = 0; k < u.length; k += 2) { u[k] /= WIDTH; u[k + 1] /= H; } o.geometry.setAttribute('lit', new THREE.BufferAttribute(u, 2)); if (WOOD) corners(o.geometry, sets[i].list); o.geometry.computeBoundingBox(); if (o.geometry.attributes.lake) topFirst(o.geometry); kinds.set(o.material, o.geometry.boundingBox.max.y < 1 ? 1 : 0); });
    for (const m of [snow.ground, snow.patch]) kinds.set(m.material, 1); for (const q of snow.roofs) { kinds.set(q.fine.material, 2); kinds.set(q.plain.material, 2); } return true;
  }
  // Fetches the four pictures of an hour. If one can't be had, the light stays the live kind.
  async load(name) {
    try {
      const get = async (part) => { const f = await fetch(`light/${name}-${part}.webp`); if (!f.ok) throw new Error(f.status); return createImageBitmap(await f.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }, [town, ground, roof, air] = await Promise.all(['town', 'ground', 'roof', 'air'].map(get));
      const plain = (t) => Object.assign(t, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, flipY: false, needsUpdate: true }), [w, h, d] = AIR;
      const c = new OffscreenCanvas(air.width, air.height).getContext('2d', { willReadFrequently: true }); c.drawImage(air, 0, 0); const px = c.getImageData(0, 0, air.width, air.height).data, box = new Uint8Array(w * h * d * 6 * 4), row = w * 4; // a sheet of floor plans, 12 across: every height for each of the six ways
      for (let f = 0; f < 6; f++) for (let y = 0; y < h; y++) { const n = f * h + y, x0 = n % 12 * w, y0 = Math.floor(n / 12) * d; for (let z = 0; z < d; z++) { const at = ((y0 + z) * air.width + x0) * 4; box.set(px.subarray(at, at + row), ((f * d + z) * h + y) * row); } }
      this.packs[name] = { uTown: plain(new THREE.Texture(town)), uGround: plain(new THREE.Texture(ground)), uRoof: plain(new THREE.Texture(roof)), uAir: plain(Object.assign(new THREE.Data3DTexture(box, w, h, d * 6), { format: THREE.RGBAFormat })) };
    } catch (e) { console.warn('The light pictures didn’t load, so the light is worked out live.', e); }
  }
  // Holds the loading screen for the light, but not for long. It joins at the next run if it's late.
  async wait(ms) { await Promise.race([this.ready, new Promise((ok) => setTimeout(ok, ms))]); if (this.packs[this.first]) this.start(this.first); }
  pick() { return HOURS[NEW] ? NEW : Math.random() < 0.5 ? 'late' : 'dusk'; }
  // A new run: late in the day or dusk, whichever the dice say, unless the address or `name` says which. An hour whose light has loaded goes first.
  start(name = this.pick()) {
    if (!this.packs[name]) name = Object.keys(this.packs)[0] || name; const pack = this.packs[name]; ahead = !!pack; if (pack) for (const k in pack) U[k].value = pack[k];
    const h = { ...HOURS[this.hour = name], ...(ahead && AHEAD[name]) }, { scene } = this.view; for (const k of TINTS) U[named(k)].value.set(...h[k]); U.tWash.value = h.wash; U.tInner.value = h.inner; SUN.set(...h.at).normalize(); U.tToSun.value.copy(dir(flat(SUN)));
    this.sky[0].geometry.setAttribute('color', this.domes[name + ahead] ??= dome(this.sky[0], h)); this.sky[1].material.color.setRGB(...h.cloud); scene.fog.color.set(h.mist ?? h.haze); if (h.mist) { MIST.uMist.value.set(h.mist); MIST.uDawn.value.set(h.glow); MIST.uAloft.value.set(h.sky[3][1]); MIST.uThick.value.set(...h.thick); scene.fog.near = 40; scene.fog.far = 760; } MIRROR.low.value.set(h.sky[2][1]); MIRROR.high.value.set(h.sky[4][1]); scene.background.set(h.haze); this.view.renderer.shadowMap.needsUpdate = true; this.moved = true;
  }
  // Takes the picture of the whole town's shadows again. Call it when part of the town goes, like a gate knocked down.
  townChanged() { this.moved = true; }
  // Lightning lights whatever faces the sky, snow and roofs, for as long as it strikes. `k` is 0 to 1.
  strike(k, red = false) { if (!k && !this.struck) return; this.struck = k; const h = HOURS[this.hour]; if (h) U.tUp.value.set(...h.up).multiplyScalar(1 + 0.8 * k).add((red ? V(0.14, 0.02, 0.01) : V(0.03, 0.05, 0.08)).multiplyScalar(k)); }
  draw() {
    if (!ahead && !U.uLow.value) heights(this.view);
    const { renderer: r, scene, camera } = this.view; scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) paint(m); }); feet(this.view); near(this.view, this.lights); // every frame, because giants and broken pieces come along later
    if (this.moved) { this.moved = false; wholeTown(this.view); }
    this.glow.draw(r, scene, camera, this.bloom);
  }
}
// Soft dark spots where the hero and the nearest giants stand.
function feet(view) { const p = view.player.group.position, all = [[p.x, p.y - 1, p.z, 0.75]]; for (const [t] of view.giants) for (const s of ['L', 'R']) { const h = t.point('heel' + s); all.push([h.x, h.y, h.z, 2.2]); } U.uFeet.value.forEach((f, i) => f.set(...(all[i] || [0, -99, 0, 1]))); }
// The four lights that count most for the hero, each fading out before another takes its place. A window's light comes from a bit inside the wall, because she runs so close that her shoulder is past the opening.
function near(view, lights) {
  const p = view.player.group.position, best = []; for (const l of lights) { const far = l.at.distanceTo(p), reach = l.size * 2.6; if (far < reach) best.push([l, l.k * clamp01((reach - far) / l.size), far / l.size]); }
  best.sort((a, b) => a[2] - b[2]); const next = best[4] ? best[4][2] : Infinity; U.uBeside.value.forEach((q, i) => { const b = best[i]; if (!b) return q.set(0, -99, 0, 0); const { at, out } = b[0]; q.set(at.x - out.x * 0.6, at.y, at.z - out.z * 0.6, b[1] * clamp01((next - b[2]) * 4)); U.uReach.value[i] = b[0].size; U.uFacing.value[i].copy(b[0].out); });
}
