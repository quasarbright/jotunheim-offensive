// The look every model shares: flat faces lit softly, cool shadows, and a cool edge of sky light
// that lifts shapes off whatever is behind them. No outlines.
import { THREE, V } from '../math.js';
import { GLASS, TRIAL } from './finish.js';

// Which look the page asks for: ?look=late or ?look=dusk keeps to one time of day, ?look=old brings back the look from before storybook.js. The tests have no page, so they get the old one.
export const ASKED = typeof location === 'undefined' ? 'old' : new URLSearchParams(location.search).get('look') ?? '';
export const NEW = ASKED === 'old' ? null : ASKED;
export const SUN = V(-0.72, 0.62, 0.3).normalize();
export const LIGHT = { sun: 0xffdcb4, sunPower: 2.7, sky: 0xb9caf2, bounce: 0x8193bd, fill: 1.7, haze: 0xd6dcee };

export function addLights(scene) {
  const fill = new THREE.HemisphereLight(LIGHT.sky, LIGHT.bounce, LIGHT.fill), sun = new THREE.DirectionalLight(LIGHT.sun, LIGHT.sunPower);
  scene.add(fill, sun, sun.target); return { fill, sun };
}

// `rim` is how strongly faces turning away from you catch the sky.
// `near` ones melt away right at the lens, for pieces that fly past it and a giant falling apart (set by userData.near). Nothing else is ever see-through.
export function poly({ rim = 0.35, flat = true, near = false, clean = false, lit = false, ...o } = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: flat, ...o }), lens = { value: 1.6 }; m.userData.near = lens;
  m.onBeforeCompile = (s) => { if (near) { s.uniforms.uNear = lens; s.fragmentShader = 'uniform float uNear;\n' + s.fragmentShader; }
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `${near ? 'if (length(vViewPosition) < uNear * (0.8 + 0.4 * fract(sin(dot(floor(gl_FragCoord.xy / 1.5), vec2(12.9, 78.2))) * 43758.5))) discard;' : ''}
    float edge = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.5);
    outgoingLight += edge * ${rim.toFixed(3)} * vec3(0.62, 0.72, 1.0) * (0.25 + diffuseColor.rgb); if (vColor.r > 1.5) outgoingLight = min(vColor.rgb * 0.36, vec3(1.0)); // lamplight
    ${clean ? 'else outgoingLight *= 0.2 + 0.8 * smoothstep(0.0, 0.16, abs(dot(normalize(vViewPosition), normal)));' : '' /* a side seen edge on is a sliver less than a pixel wide, and bright ones make dotted lines along big dark plates */}
    ${lit ? 'outgoingLight = diffuseColor.rgb * (0.7 + 0.3 * smoothstep(0.05, 0.6, dot(outgoingLight, vec3(0.3, 0.6, 0.1))));' : '' /* keeps its own color: clear ice with light in it, never black in the shade or brown by a torch */}
    #include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'poly' + rim + near + clean + lit; return m;
}

export const FLASH = { full: 0.1, fade: 0.25 }; // seconds a piece of armor stays white after the hit that broke it, and takes to go black again
// Plain white over a piece of armor, whatever the light. Like the piece itself it melts away right at the lens.
export const white = () => {
  const m = poly({ near: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), build = m.onBeforeCompile;
  m.onBeforeCompile = (s) => { build(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = vec3(1.0); diffuseColor.a *= mix(0.15, 1.0, smoothstep(2.5, 9.0, length(vViewPosition)));\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'white'; return m;
};
// Cracks spread out from up to five wounds, along jagged lines fixed in the ice. Each is a center (as the
// body stands at rest) and how far it has run.
const MELTS = `if (uMelt.w > 0.0) { // melting: where it stands, and how far along it is. The ice runs down in tongues, and spreads where it meets the puddle.
      vec4 at = modelMatrix * vec4(transformed, 1.0); vec3 off = at.xyz - uMelt.xyz; float up = max(off.y, 0.0), run = sin(off.x * 1.7 + off.y * 0.25) * sin(off.z * 1.6 - off.y * 0.2 + 1.0), skirt = exp(-up * 0.9) * uMelt.w * (1.0 - smoothstep(3.0, 5.0, length(off.xz))); // not the head that rolled off
      at.y -= uMelt.w * (0.35 + 0.75 * run * run) * min(up * 0.45, 1.1); at.xz = uMelt.xz + off.xz * (1.0 + 0.55 * skirt);
      mvPosition = viewMatrix * at; gl_Position = projectionMatrix * mvPosition; }`;
const NEARS = `if (length(vViewPosition) < uNear * (0.8 + 0.4 * fract(sin(dot(floor(gl_FragCoord.xy / 1.5), vec2(12.9, 78.2))) * 43758.5))) discard; // melts away right at the lens`;
// An arm or leg past a clean cut (limb.js): a point on the cut and whether there is one, and which way is off and how far it has grown out again.
const PAST = ['varying float vLimb; uniform vec4 uLimb[4]; uniform vec4 uLimbAt[4];', 'if (vLimb > 0.5) for (int i = 0; i < 4; i++) if (abs(vLimb - 1.0 - float(i)) < 0.5 && uLimbAt[i].w > 0.0 && dot(vRest - uLimbAt[i].xyz, uLimb[i].xyz) > uLimb[i].w) discard;'];
const CRACKS = `varying vec3 vRest; uniform vec4 uCracks[5]; uniform vec4 uRime; uniform vec4 uBite; uniform vec2 uBiteWay;
float zig(float x) { return abs(fract(x) - 0.5) * 2.0 - 0.5; }
float vein(vec3 p, vec3 n, float k) { float d = dot(p, n) * k + 0.34 * zig(dot(p, n.zxy) * 0.62) + 0.13 * zig(dot(p, n.yzx) * 1.9); return abs(fract(d) - 0.5) / k; }
float cracked(vec3 p) { float on = 0.0; for (int i = 0; i < 5; i++) { float r = uCracks[i].w; if (r <= 0.0) continue; if (i == 2 && p.x * uCracks[i].x < 0.0) continue; /* a cut leg never cracks the other one */ float d = distance(p, uCracks[i].xyz) / r; if (d < 1.0) on = max(on, 1.0 - d * d); } if (on <= 0.0) return 0.0;
  float v = min(vein(p, vec3(0.80, 0.52, 0.30), 0.62), min(vein(p, vec3(-0.48, 0.80, 0.36), 0.55), vein(p, vec3(0.22, -0.35, 0.91), 0.7))); return 1.0 - smoothstep(0.035, 0.05, v / (0.3 + on)); }
`;

// Weak spots: thin clear ice with the light close behind it. All of them beat together, slowly, and nothing else
// on a giant shines as bright. A face's blue says which spot it belongs to (8 and up), its green how strong it is.
export const SPOTS = ['neckSpot', 'eyes', 'calfL', 'calfR', 'handL', 'handR']; const SHINES = [...SPOTS, 'fan']; // and the winter sun's fan of icicles
export const spotColor = (name, strength = 1) => new THREE.Color(0, strength, 8 + SPOTS.indexOf(name));
export const BEAT = { every: 2.5, low: [0.1, 0.67, 0.92], high: [0.6, 0.97, 1] }; // seconds a beat, and the two colors it goes between
export const HURT = { low: [0.52, 0.1, 0.14], high: [1.1, 0.33, 0.33] }; // the same for a chipped neck: hurt ice, lit red from inside
const beat = { value: 0.5 };
export const beatNow = () => beat.value;
let held = false; export const beatHeld = () => held; // Reduce Motion: nothing pulses
export function setBeat(time, calm) { held = !!calm; const s = 0.5 - 0.5 * Math.cos(time / BEAT.every * 2 * Math.PI); beat.value = calm ? 0.6 : s * s * (3 - 2 * s); }

const glsl = ({ low, high }) => `mix(vec3(${low.map((v) => v.toFixed(3)).join()}), vec3(${high.map((v) => v.toFixed(3)).join()}), uBeat)`;
// The soft light round each weak spot, so you can find them from across the street. It only shows from the side the spot is on.
// The same ice with its own distance for fading at the lens: a head that's been cut off flies along beside you, so it only fades when it's right on top of the camera.
export function loose(body, near) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: body.flatShading, side: THREE.DoubleSide }); m.userData = { ...body.userData, near: { value: near } }; m.customProgramCacheKey = () => body.userData.kind; m.onBeforeCompile = (s) => { body.userData.plain(s); s.uniforms.uNear = m.userData.near; }; return m;
}
// His shadow without what's been cut off. Only for somebody who has lost something: the plain one is cheaper.
export function shadeOf(body) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), { limb, limbAt } = body.userData; m.customProgramCacheKey = () => 'cut shade';
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uLimb: limb, uLimbAt: limbAt }); s.vertexShader = 'varying vec3 vRest; varying float vLimb; attribute float limb;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest = position; vLimb = limb;'); s.fragmentShader = 'varying vec3 vRest; ' + PAST[0] + '\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n${PAST[1]}`); };
  return m;
}
// Any other body with a `limb` (limbs in limb.js) and a `stem` (queens.js) on every corner loses what's past a cut too, like the big witch's. `cuts`: { limb, limbAt }, one pair for everything drawn of her.
export function lops(m, { limb, limbAt }) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + 'lops';
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); Object.assign(s.uniforms, { uLimb: limb, uLimbAt: limbAt }); s.vertexShader = 'varying vec3 vRest; varying float vLimb; attribute float limb; attribute vec3 stem;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest = stem; vLimb = limb;'); s.fragmentShader = 'varying vec3 vRest; ' + PAST[0] + '\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${PAST[1]}`); };
}
export const uncut = () => ({ limb: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) }, limbAt: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) } });
// The face of a clean cut. It melts and fades at the lens along with `body`, the ice it's part of.
export function cutIce(body) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, emissive: 0x3a9cc0, emissiveIntensity: 0.42 }), { near, melt } = body.userData;
  m.onBeforeCompile = (s) => { s.uniforms.uNear = near; s.uniforms.uMelt = melt; s.vertexShader = 'uniform vec4 uMelt;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n    ${MELTS}`); s.fragmentShader = 'uniform float uNear;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `${NEARS}\n#include <opaque_fragment>`); };
  return m;
}
// Whether there's anything of an enemy to draw. `faded`: a witch who has gone out of sight. She has to be left out, not drawn at 0: three.js never passes a fade of exactly 0 on to the card, so she'd come out as solid as the witch drawn before her.
export const shown = (a) => !a.broken && !a.faded && !(a.melt > 0.995);
export class Halos {
  constructor() {
    const n = SHINES.length, g = this.geometry = new THREE.BufferGeometry(); for (const k of ['position', 'side']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('how', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('hurt', new THREE.BufferAttribute(new Float32Array(n), 1));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uBeat: beat, uTall: { value: 720 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 side; attribute vec2 how; attribute float hurt; varying float vHurt; uniform float uBeat; uniform float uTall; varying float vA; void main() { vHurt = hurt; vec4 p = viewMatrix * vec4(position, 1.0); float facing = dot(side, side) < 0.01 ? 1.0 : smoothstep(0.05, 0.55, dot(normalize(side), normalize(cameraPosition - position))); float far = length(p.xyz); if (dot(side, side) < 0.01) p.xyz *= 1.0 - min(1.5 / far, 0.4); /* in front of the limb it goes round */ vA = how.y * facing * (0.3 + 0.7 * uBeat) * smoothstep(2.0, 9.0, far); gl_Position = projectionMatrix * p; gl_PointSize = vA > 0.004 ? min(400.0, max(how.x * projectionMatrix[1][1] * uTall / far, 7.0)) : 0.0; }`,
      fragmentShader: `varying float vA; varying float vHurt; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = max(0.0, 1.0 - d); gl_FragColor = vec4(mix(vec3(0.16, 0.8, 1.0), vec3(1.15, 0.2, 0.13), vHurt) * a * a * vA, 1.0); }` })); this.points.frustumCulled = false;
  }
  // r: how wide, in meters. on: 0 to 1. out: which way the spot faces, or none if it shows from everywhere. hurt: 0 to 1, how red.
  set(name, at, out, r, on, hurt = 0) { const i = SHINES.indexOf(name), g = this.geometry.attributes; g.position.setXYZ(i, at.x, at.y, at.z); g.side.setXYZ(i, out ? out.x : 0, out ? out.y : 0, out ? out.z : 0); g.how.setXY(i, r, on * (this.dim ?? 1)); g.hurt.setX(i, hurt); for (const k in g) g[k].needsUpdate = true; }
  tall(px) { this.points.material.uniforms.uTall.value = px; }
  dispose() { this.geometry.dispose(); this.points.material.dispose(); }
}

const plain = (glass) => glass ? 'vec3(0.07, 0.235, 0.42)' : 'vec3(0.074, 0.327, 0.61)'; // a weak spot with its light out
// Glass ice. Each flat facet mirrors the sky once, bends your look inward, and a little way in there are other broken facets, seen through the first, over a cold light at the heart.
// The way inside is worked out in the giant's own rest pose, so what's in there stays put as he moves.
const INSIDE = `
vec3 inward(vec3 seen, vec3 n, vec3 from) { vec3 vx = dFdx(-from), vy = dFdy(-from), rx = dFdx(vRest), ry = dFdy(vRest), rn = normalize(cross(rx, ry)); vec3 flat_ = seen - n * dot(seen, n); float a = dot(vx, vx), b = dot(vx, vy), c = dot(vy, vy), d = dot(flat_, vx), e = dot(flat_, vy), k = max(a * c - b * b, 1e-14); return normalize((rx * (d * c - e * b) + ry * (e * a - d * b)) / k + rn * dot(seen, n)); }
float speck(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
// The nearest break of one set of planes, every so many meters along d: how bright it is where you hit it, and how deep that is.
vec2 broken(vec3 p, vec3 way, vec3 d, vec3 u, float every, float seed) { float x = dot(p, d) / every + seed, go = dot(way, d) / every, cell = floor(x) + step(0.0, go), t = clamp((cell - x) / (abs(go) < 1e-3 ? 1e-3 : go), 0.0, 20.0); vec3 q = p + way * t, v = cross(d, u); vec2 g = vec2(dot(q, u), dot(q, v)) / (every * 0.92) + cell * vec2(0.37, 0.71), i = floor(g), f = g - i; float half_ = step(1.0, f.x + f.y), h = speck(vec3(i + half_ * 0.5, cell + seed * 7.0)); return vec2(h > 0.5 ? 0.3 + (h - 0.5) * 2.2 : -0.35 * step(h, 0.22), t); }
`;
const CLEAR = `vec3 bounce = inverseTransformDirection(reflect(-toEye, normal), viewMatrix); float turn = 1.0 - clamp(dot(toEye, normal), 0.0, 1.0), shine = 0.07 + 0.93 * turn * turn * turn * turn;
      float hill = 0.05 + 0.10 * abs(fract(atan(bounce.x, bounce.z) * 1.7) - 0.5); vec3 around = mix(vec3(0.10, 0.17, 0.40), mix(vec3(0.62, 0.80, 1.0), vec3(0.16, 0.36, 0.80), smoothstep(0.1, 0.9, bounce.y)), smoothstep(hill, hill + 0.03, bounce.y)); // sky above, dark town below, with a sharp line between
      vec3 box_ = vec3(dot(bounce, vec3(-0.51, 0.34, 0.79)), dot(bounce, vec3(0.78, 0.18, -0.60)), dot(bounce, vec3(0.30, -0.20, 0.93))); float glare = max(max(smoothstep(0.82, 0.97, box_.x), 0.75 * smoothstep(0.86, 0.98, box_.y)), 0.55 * smoothstep(0.88, 0.99, box_.z)); // bright patches of sky that a few facets catch whole, coming and going softly as he moves
      glare *= mix(0.3, 1.0, smoothstep(0.985, 0.999, abs(dot(normal, normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))))))); // where the skin is rounded it would break into scraps
      float flash_ = smoothstep(0.90, 0.93, dot(reflect(-sunV, normal), toEye));
      if (diffuseColor.b > diffuseColor.r * 1.3) {
        vec3 way = inward(refract(-toEye, normal, 0.76), normal, vViewPosition); float full = dot(outgoingLight, vec3(0.34));
        vec3 deep_ = diffuseColor.rgb * vec3(0.55, 0.80, 1.0) * (0.02 + 0.52 * full); float heart = 1.0 - turn; deep_ += vec3(0.004, 0.055, 0.17) * heart * heart;
        if (vBody > 0.5) { vec3 m_ = vRest - vec3(0.0, clamp(vRest.y, 9.6, 10.6), 0.0); float along = max(-dot(m_, way), 0.0); vec3 near_ = m_ + way * along; deep_ += vec3(0.004, 0.17, 0.60) * exp(-dot(near_, near_) * 0.7) * (0.65 + 0.35 * uBeat) * mix(0.42, 1.0, smoothstep(-0.3, 0.3, way.z)); } // a cold light deep in the chest, that you see through the ice
        if (uRich > 0.5) { vec2 A = broken(vRest, way, vec3(0.36, 0.48, 0.80), vec3(0.80, -0.60, 0.0), 2.3, 0.3), B = broken(vRest, way, vec3(-0.64, 0.48, 0.60), vec3(0.60, 0.80, 0.0), 2.9, 0.7), D = broken(vRest, way, vec3(0.28, -0.96, 0.0), vec3(0.0, 0.0, 1.0), 2.6, 0.1);
          deep_ += vec3(0.20, 0.52, 0.74) * (A.x * exp(-A.y * 0.75) + 0.8 * B.x * exp(-B.y * 0.75) + 0.7 * D.x * exp(-D.y * 0.75)) * (0.18 + 0.62 * full); } else deep_ += diffuseColor.rgb * 0.12 * full;
        outgoingLight = mix(outgoingLight * vec3(0.62, 0.92, 1.12), deep_, 0.80); outgoingLight = mix(outgoingLight, around * (0.5 + 0.55 * full), shine * 0.75) + vec3(0.50, 0.86, 1.0) * flash_ * (0.10 + 0.52 * full) + vec3(0.26, 0.60, 0.80) * glare * (vBody > 0.5 ? 1.0 - 0.75 * smoothstep(11.6, 12.4, vRest.y) : 1.0) * (0.35 + 0.75 * full) + diffuseColor.rgb * through * 0.4; outgoingLight = max(outgoingLight, vec3(0.0)); }
      else outgoingLight += diffuseColor.rgb * edge * 0.4;`;
// Black ice, like polished black glass: every facet takes its own share of the sky, and a hard flash of sun.
const BLACK = `{ vec3 bounce = inverseTransformDirection(reflect(-toEye, normal), viewMatrix), wn = inverseTransformDirection(normal, viewMatrix); float turn = 1.0 - clamp(dot(toEye, normal), 0.0, 1.0), up_ = smoothstep(0.0, 0.05, bounce.y - 0.04 - 0.12 * abs(fract(atan(bounce.x, bounce.z) * 1.7) - 0.5));
      outgoingLight = vec3(0.006, 0.010, 0.016) * (-vColor.r) + mix(vec3(0.006, 0.012, 0.026), mix(vec3(0.17, 0.33, 0.44), vec3(0.015, 0.05, 0.11), smoothstep(0.0, 0.55, bounce.y)), up_) * (0.16 + 0.84 * turn * turn * turn) + vec3(0.012, 0.024, 0.032) * max(wn.y, 0.0) + vec3(0.62, 0.72, 0.76) * smoothstep(0.80, 0.86, dot(reflect(-sunV, normal), toEye)) * 0.4; }`;
export const BITE = 0.78; // how steep the sides of the notch are
// Ice: light comes through from behind, and any face colored brighter than white shines on its own.
// `glass` false keeps the ice from before, for shapes that weren't made for it.
export const RICH = { value: 1 }; // 0 leaves out the broken facets inside, for a machine that can't keep up (../pace.js)
export function ice(glass = GLASS) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !glass, side: THREE.DoubleSide }), glow = { value: 1 }, frost = { value: 0 }, near = { value: 1.6 }, cracks = { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 0, 0)) }, rime = { value: new THREE.Vector4(0, 0, 0, 0) }; const weak = { value: SPOTS.map(() => 1) }, hurt = { value: 0 }, melt = { value: new THREE.Vector4(0, 0, 0, 0) }, bite = { value: new THREE.Vector4(0, 0, 0, 0) }, biteWay = { value: new THREE.Vector2(0, 1) }; const cut = { value: new THREE.Vector4(0, 0, 0, 0) }, cutAt = { value: new THREE.Vector3() }, limb = { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) }, limbAt = { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)) }; m.userData = { limb, limbAt, cut, cutAt, bite, biteWay, melt, glow, frost, cracks, rime, near, weak, hurt };
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uGlow: glow, uFrost: frost, uNear: near, uCracks: cracks, uRime: rime, uCut: cut, uCutAt: cutAt, uLimb: limb, uLimbAt: limbAt, uBite: bite, uBiteWay: biteWay, uWeak: weak, uHurt: hurt, uMelt: melt, uBeat: beat, uRich: RICH, uSun: { value: SUN } }); s.vertexShader = 'varying vec3 vRest; varying float vBody; varying float vLimb;\n#ifdef USE_SKINNING\n attribute float limb;\n#endif\nuniform vec4 uMelt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest = position; vBody = 0.0; vLimb = 0.0;\n#ifdef USE_SKINNING\n vBody = 1.0; vLimb = limb;\n#endif').replace('#include <project_vertex>', `#include <project_vertex>
${MELTS}`); s.fragmentShader = CRACKS + (glass ? INSIDE : '') + 'varying float vBody; uniform vec4 uCut; uniform vec3 uCutAt;' + PAST[0] + ' uniform float uWeak[6]; uniform float uHurt; uniform float uBeat; uniform float uRich; uniform float uGlow; uniform float uFrost; uniform float uNear; uniform vec3 uSun;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
    ${NEARS}
    ${PAST[1]}
    if (vBody > 0.5 && uCut.w > 0.0 && dot(vRest - uCutAt, uCut.xyz) > 0.0 && distance(vRest.xz, uCutAt.xz) < uCut.w) discard; // the neck above a clean cut: a point on it, which way is up out of it, and how wide
    if (uBite.w > 0.0) { // a wedge knocked out of the neck: its middle, how wide the neck is, and the side it's on
      vec3 q = vRest - uBite.xyz; float d = dot(q.xz, uBiteWay), side = dot(q.xz, vec2(-uBiteWay.y, uBiteWay.x)), deep = d + uBite.w * 0.12 + 0.08 * zig(side * 2.7 + q.y); if (d < uBite.w * 1.6 && deep > 0.0 && abs(q.y + 0.07 * zig(side * 2.9 + 0.4)) < deep * ${BITE.toFixed(2)}) discard; }
    vec3 toEye = normalize(vViewPosition), sunV = normalize((viewMatrix * vec4(uSun, 0.0)).xyz);
    float edge = pow(1.0 - clamp(dot(toEye, normal), 0.0, 1.0), 2.0), through = pow(clamp(dot(-toEye, sunV), 0.0, 1.0), 2.0);
    float glint = pow(clamp(dot(reflect(-sunV, normal), toEye), 0.0, 1.0), 24.0);
    if (vColor.b > 6.0) { float on = 0.0, red = vColor.b < 8.5 ? uHurt * mix(1.0, 0.5, smoothstep(0.75, 1.7, distance(vRest, uBite.xyz) / max(uBite.w, 0.1))) : 0.0; /* reddest at the chip */ for (int i = 0; i < 6; i++) if (abs(vColor.b - 8.0 - float(i)) < 0.5) on = uWeak[i]; outgoingLight = mix(${glass ? `${plain(glass)} * (0.42 + 0.6 * max(0.0, dot(normal, sunV)))` : NEW === null ? 'vec3(0.012, 0.028, 0.07)' : 'vec3(0.035, 0.105, 0.27) * (0.7 + 0.5 * abs(normal.y))'}, mix(vec3(${BEAT.low.map((v) => v.toFixed(3)).join()}), vec3(${BEAT.high.map((v) => v.toFixed(3)).join()}), uBeat) * mix(1.0, vColor.g, 0.7) * (1.0 - red) + ${glsl(HURT)} * red * mix(1.0, vColor.g, 0.7) * (0.72 + 0.42 * max(0.0, dot(normal, sunV))), max(on, 0.0) * min(uGlow, 1.0)); if (on < 0.0) outgoingLight = ${plain(glass)} * (0.42 + 0.6 * max(0.0, dot(normal, sunV))) * (1.0 + edge * 0.5); /* a neck that's been cut through is ice like the rest of it */ }
    else if (max(vColor.r, max(vColor.g, vColor.b)) > 1.5) outgoingLight = mix(vec3(0.16, 0.28, 0.42), min(vColor.rgb * 0.3, vec3(1.0)) * vec3(0.5, 0.52, 0.62), min(uGlow, 1.0)); // the light in the other gaps stays low
    else { ${glass ? CLEAR : 'outgoingLight += diffuseColor.rgb * (edge * 0.55 + through * 0.9) * vec3(0.7, 1.0, 1.1) + glint * 0.35;'} outgoingLight = mix(outgoingLight, vec3(0.80, 0.86, 0.93) * (0.55 + 0.45 * dot(outgoingLight, vec3(0.33))), uFrost); }
    if (uHurt > 0.0 && vColor.b <= 6.0) { float by = 1.0 - smoothstep(0.35, 1.5, distance(vRest, uBite.xyz) / uBite.w); outgoingLight = mix(outgoingLight, outgoingLight * vec3(1.5, 0.6, 0.65) + vec3(0.62, 0.1, 0.1), uHurt * by * 0.8); } // the ice round it catches the light
    if (uRime.w > 0.0) { float q = distance(vRest, uRime.xyz) + 0.9 * zig(dot(vRest, vec3(0.7, 0.4, 0.5))) + 0.5 * zig(dot(vRest, vec3(-0.9, 1.3, 0.6))); outgoingLight = mix(outgoingLight, outgoingLight * 0.72 + vec3(0.13, 0.22, 0.36), 0.8 * (1.0 - smoothstep(uRime.w - 0.5, uRime.w, q))); }
    float split = cracked(vRest), lit = min(uGlow, 1.0), flare = max(uGlow - 1.0, 0.0); outgoingLight *= mix(${glass ? 'vec3(0.74, 0.80, 0.90)' : 'vec3(0.5, 0.56, 0.68)'}, vec3(1.0), lit); outgoingLight = mix(outgoingLight, mix(vec3(0.24, 0.4, 0.6), vec3(0.62, 0.98, 1.0), lit) * mix(vec3(1.0), vec3(1.55, 0.56, 0.52), uHurt * (1.0 - smoothstep(2.0, 3.2, distance(vRest, uBite.xyz)))) + flare * vec3(0.16, 0.02, 0.02), split);
    if (vColor.b > 11.5) { float on = max(vColor.b < 12.5 ? uWeak[4] : uWeak[5], 0.0), lit = max(0.0, dot(normal, sunV)); outgoingLight = mix(${plain(glass)} * (0.42 + 0.6 * lit) * (1.0 + edge * 0.5), outgoingLight * (0.6 + 0.3 * lit + 0.22 * abs(normal.y)), min(on, 1.0) * min(uGlow, 1.0)); } // a whole hand keeps its shape as it glows, and a cut one is plain ice
    bool black = false; if (vColor.b > 6.0) for (int i = 0; i < 6; i++) if (abs(vColor.b - 8.0 - float(i)) < 0.5 && uWeak[i] > 1.5) black = true;
    if (black) { outgoingLight = vec3(0.016, 0.02, 0.031) + vec3(0.05, 0.065, 0.09) * edge + vec3(0.02, 0.025, 0.035) * clamp(dot(normal, sunV), 0.0, 1.0) + glint * 0.06; outgoingLight = mix(outgoingLight, vec3(0.86, 0.93, 1.0), 1.0 - smoothstep(0.008, 0.018, vein(vRest, vec3(0.75, 0.4, 0.5), 0.8))); } // fingers in armor
    if (vColor.r < -0.5) ${glass ? BLACK : 'outgoingLight = vec3(0.012, 0.015, 0.024) * (-vColor.r) + vec3(0.05, 0.065, 0.09) * edge + vec3(0.02, 0.025, 0.035) * clamp(dot(normal, sunV), 0.0, 1.0) + glint * 0.06;'} // black ice: it can be broken
    if (vColor.g < -0.5) outgoingLight = vec3(0.86, 0.93, 1.0) * mix(0.35, 1.0, min(uGlow, 1.0)) * min(-vColor.g, 1.0); // a crack in it, lit white from inside
    #include <opaque_fragment>`); };
  m.userData.plain = m.onBeforeCompile; m.userData.kind = glass ? 'glass' : 'ice'; m.customProgramCacheKey = () => m.userData.kind; return m; // plain: before the new look adds to it, for copies that get it themselves
}
