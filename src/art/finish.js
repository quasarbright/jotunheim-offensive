// The finish on things: how wood, stone and snow take the light, up close. Nothing here changes a shape, and the light worked out ahead of time still fits.
// Wood and stone: the corners are worn, so each one catches a thin line of light. Color drifts slowly over a face, with a few broad strokes along the grain. Frost climbs the foot of a wall, with a ragged edge.
// Snow: big calm planes that tilt a little, each nearly the color of the next.
import { THREE, V } from '../math.js';

const asked = (k) => (typeof location === 'undefined' ? null : new URLSearchParams(location.search).get(k));
// Wood and stone: on for everyone, ?wood=old turns it off. The snow's planes are only a test: ?snow=new.
export const WOOD = asked('wood') !== 'old', SNOW = asked('snow') === 'new';
// The giants' ice as glass, with the shapes that go with it: on for everyone. ?ice=old brings back the ice before it. ?ice=all also gives it to the laser giant, Ymir and the witch, to look at.
export const GLASS = asked('ice') !== 'old', TRIAL = asked('ice') === 'all', GOWN_ICE = asked('gown') === 'ice', LAKE = GLASS && asked('lake') !== 'old'; // ?lake=old: the harbor's plain ice

const NONE = 1000, INNER = 200; // how a corner is told apart: under 100 is meters to a corner that sticks out, INNER and up is meters to one that folds in, NONE is no corner
// For every face of the town: how far each spot is from up to four of its corners, and where it is along and across the face. `list` is the faces, from bake.js.
export function corners(geo, list) {
  const p = geo.attributes.position.array, n = p.length / 3, rim = new Float32Array(n * 4).fill(NONE), lay = new Float32Array(n * 4), P = (i) => V(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), key = (i) => [0, 1, 2].map((k) => Math.round(p[i * 3 + k] * 200)).join(), shared = new Map();
  list.forEach((c, f) => { c.mid = c.ids.reduce((a, i) => a.add(P(i)), V()).divideScalar(c.ids.length); c.ids.forEach((i, k) => { const e = [key(i), key(c.ids[(k + 1) % c.ids.length])].sort().join('|'); if (!shared.has(e)) shared.set(e, []); shared.get(e).push(f); }); });
  list.forEach((c, f) => {
    const face = V(...c.n), edges = []; c.ids.forEach((i, k) => {
      const m = c.ids[(k + 1) % c.ids.length], a = P(i), along = P(m).sub(a), long = along.length(), next = (shared.get([key(i), key(m)].sort().join('|')) || []).filter((q) => q !== f && Math.abs(face.dot(V(...list[q].n))) < 0.985); if (long < 0.05 || !next.length) return;
      const drop = Math.max(...next.map((q) => face.dot(list[q].mid.clone().sub(a)) / Math.max(0.05, list[q].mid.distanceTo(a)))); if (Math.abs(drop) < 0.02) return;
      edges.push({ a, into: face.clone().cross(along.divideScalar(long)), long, from: drop < 0 ? 0 : INNER });
    });
    edges.sort((a, b) => b.long - a.long); for (const e of edges.slice(0, 4)) if (e.into.dot(c.mid.clone().sub(e.a)) < 0) e.into.negate();
    c.ids.forEach((i, k) => { const q = P(i); edges.slice(0, 4).forEach((e, m) => { rim[i * 4 + m] = e.from + Math.max(0, q.clone().sub(e.a).dot(e.into)); }); lay.set([c.at[k][0] - c.u0, c.at[k][1] - c.v0, (f * 0.618034) % 1 + (Math.max(c.du, c.dv) > 3.2 ? 1 : 0), Math.min(c.du, c.dv)], i * 4); });
  });
  geo.setAttribute('rim', new THREE.BufferAttribute(rim, 4)); geo.setAttribute('lay', new THREE.BufferAttribute(lay, 4));
}

const DICE = 1024;
// A picture of random numbers, the same ones fHash gives. It repeats after 1024, which is farther than any face reaches.
export function dice() {
  const f = Math.fround, part = (x) => f(x - Math.floor(x)), data = new Uint8Array(DICE * DICE), a = Array.from({ length: DICE }, (_, i) => part(f(i * f(0.1031))));
  for (let y = 0; y < DICE; y++) for (let x = 0; x < DICE; x++) { const qx = a[x], qy = a[y], d = f(f(f(qx * f(qy + f(33.33))) + f(qy * f(qx + f(33.33)))) + f(qx * f(qx + f(33.33)))), X = f(qx + d), Y = f(qy + d), Z = f(qx + d); data[y * DICE + x] = Math.round(part(f(f(X + Y) * Z)) * 255); }
  return Object.assign(new THREE.DataTexture(data, DICE, DICE, THREE.RedFormat), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, needsUpdate: true });
}
// What the shaders share.
export const FINISH_PARS = `
float fHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
uniform sampler2D uDice; // fHash of every whole number, from dice() below. One look between four of them costs far less than working all four out
float fJag(float x, float s) { return textureLod(uDice, vec2(x + 0.5, s + 0.5) / ${DICE}.0, 0.0).r; }
float fNoise(vec2 p) { vec2 i = floor(p), f = p - i; return textureLod(uDice, (i + f * f * (3.0 - 2.0 * f) + 0.5) / ${DICE}.0, 0.0).r; }
// The snow as big uneven planes with straight edges. Gives how far this one leans, x and z, and how far off its edge you are.
vec3 fPlane(vec2 p, float size) {
  p /= size; vec2 i = floor(p), f = p - i, near = vec2(0.0); float d1 = 9.0, d2 = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = vec2(float(x), float(y)), o = c + 0.12 + 0.76 * vec2(fHash(i + c), fHash(i + c + 57.0)) - f; float d = dot(o, o); if (d < d1) { d2 = d1; d1 = d; near = i + c; } else d2 = min(d2, d); }
  return vec3(fHash(near + 11.0) - 0.5, fHash(near + 29.0) - 0.5, (sqrt(d2) - sqrt(d1)) * size * 0.5);
}
`;
// On wood and stone. Changes the color, and gives in \`line\` how much of a worn corner is here.
export const WORN = `
uniform float uFine; // 0 on a machine that can't keep up: the corners stay clean, the grain stays
vec3 worn(vec3 albedo, vec3 p, vec3 n, float full, out float line, out float fold) {
  float dot_ = max(length(fwidth(p)), 1e-4); bool snow = full > 0.62 && albedo.b > albedo.r * 0.97; ${SNOW ? '' : 'if (snow) { line = 0.0; fold = 0.0; return albedo; }'}
  float d = NONE_, inner = NONE_; for (int i = 0; i < 4; i++) { float r = vRim[i]; if (r < 100.0) d = min(d, r); else if (r < 900.0) inner = min(inner, r - 200.0); }
  vec2 at = vLay.xy + vLay.z * 61.0; float away = 1.0 - 0.85 * smoothstep(22.0, 48.0, distance(p, cameraPosition)), near = 1.0 - smoothstep(0.05, 0.16, dot_); // dot_: how many meters a dot of the screen covers
  float rag = 0.5, chip = 0.0, some = 0.0, w = 0.03; if (uFine > 0.5 && d < 0.12 + max(dot_ * 1.2, 0.012)) { rag = fNoise(at * vec2(0.9, 2.0) + 7.0); chip = fNoise(at * vec2(4.0, 6.0)); w = 0.018 + 0.05 * rag * rag + 0.05 * smoothstep(0.60, 0.74, chip); some = smoothstep(0.46, 0.60, fNoise(at * vec2(0.35, 1.3) + 3.0)); } // some corners are worn, most are clean. Farther in there's no line to work out
  line = (1.0 - smoothstep(w, w + max(dot_ * 1.2, 0.012), d)) * away * (0.12 + 0.88 * some); fold = exp(-max(inner, 0.0) * 3.0);${SNOW ? ' if (snow) return albedo;' : ''}
  float drift = fNoise(at * vec2(0.16, 0.5)), stroke = smoothstep(0.52, 0.52 + max(0.05, dot_ * 2.0), fNoise(at * vec2(0.3, 2.4)) * 0.75 + fNoise(at * vec2(1.1, 7.0) + 19.0) * 0.25);
  { float g = dot(albedo, vec3(0.3, 0.5, 0.2)), red = clamp((albedo.r - max(albedo.g, albedo.b) * 1.7) * 3.0, 0.0, 1.0); albedo = mix(albedo, vec3(g) * vec3(1.16, 0.98, 0.86), mix(0.34, 0.20, red)) * vec3(1.06, 1.10, 1.12); } // weathered: paler, and closer to each other
  albedo *= 1.0 + 0.20 * exp(-d * 2.6) - 0.07; // rounded a little toward its corners
  albedo *= 0.90 + 0.24 * drift; albedo = mix(albedo, albedo * vec3(0.90, 0.875, 0.93), stroke * (0.35 + 0.65 * near));
  if (vLay.z > 1.0 && abs(n.y) < 0.55 && p.y < 1.5 + dot_) { // frost: up from the snow, with a crisp edge
    float along = dot(p.xz, vec2(-n.z, n.x)), foot = 0.45 + 0.7 * fJag(along * 0.42, 3.0) + 0.35 * fJag(along * 1.35, 9.0) - p.y;
    float k = smoothstep(-dot_, dot_, foot); albedo = mix(albedo, vec3(0.62, 0.72, 0.86) * (0.9 + 0.1 * drift), k * 0.8 * away); line *= 1.0 - 0.5 * k; }
  return albedo;
}
`.replaceAll('NONE_', '1000.0');
