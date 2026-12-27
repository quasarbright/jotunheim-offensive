// The witch's ice as glass, each piece its own kind so you can tell them apart: a clear, sharp tiara; a deep blue stone at her collar; a harbor blue belt; milky wristbands with a light inside. A test, seen with ?ice=all.
// ?gown=ice also lets her gown turn to clear ice toward the hem.
import { THREE } from '../math.js';
import { INSIDE, RICH, SUN } from './look.js';

export const KINDS = { tiara: 1, stone: 2, belt: 3, wrist: 4, gown: 5 };
const SKY = `vec3 sky_(vec3 d) { return mix(vec3(0.07, 0.13, 0.32), mix(vec3(0.66, 0.84, 1.0), vec3(0.14, 0.34, 0.80), smoothstep(0.1, 0.9, d.y)), smoothstep(-0.02, 0.06, d.y)); }
// How the broken faces inside catch the light, for planes set that far apart. Below 0 is dark, above 1 is a flash.
float faces(vec3 at, vec3 way, float every) { vec2 A = broken(at, way, vec3(0.36, 0.48, 0.80), vec3(0.80, -0.60, 0.0), every, 0.3), B = broken(at, way, vec3(-0.64, 0.48, 0.60), vec3(0.60, 0.80, 0.0), every * 1.3, 0.7); return A.x * exp(-A.y * 0.6 / every) + 0.8 * B.x * exp(-B.y * 0.6 / every); }
`;
const NEED = (s) => { Object.assign(s.uniforms, { uRich: RICH, uSunny: { value: SUN } }); s.fragmentShader = 'varying vec3 vRest; uniform float uRich; uniform vec3 uSunny;\n' + INSIDE + SKY + s.fragmentShader; };

// `ranges`: [first corner, last corner, kind] of each piece in her geometry.
export function mark(geometry, ranges) { const a = new Float32Array(geometry.attributes.position.count); for (const [from, to, kind] of ranges) a.fill(kind, from, to); geometry.setAttribute('jewel', new THREE.BufferAttribute(a, 1)); }
export function jewels(m) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + 'jewels'; m.onBeforeCompile = (s, r) => {
    was.call(m, s, r); NEED(s); s.vertexShader = 'attribute float jewel; varying float vJewel; varying vec3 vRest;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vJewel = jewel; vRest = position;');
    s.fragmentShader = 'varying float vJewel;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `if (vJewel > 0.5) {
      vec3 toEye = normalize(vViewPosition), n_ = normal; vec3 sunV = normalize((viewMatrix * vec4(uSunny, 0.0)).xyz); float turn = 1.0 - clamp(dot(toEye, n_), 0.0, 1.0), full = clamp(dot(outgoingLight, vec3(0.34)) * 1.3, 0.0, 1.0);
      vec3 back = inverseTransformDirection(reflect(-toEye, n_), viewMatrix), way = inward(refract(-toEye, n_, 0.70), n_, vViewPosition); float flash = smoothstep(0.86, 0.90, dot(reflect(-sunV, n_), toEye)), shine = 0.06 + 0.94 * pow(turn, 4.0);
      vec3 low, high, sheen = vec3(1.0); float every = 0.02, give = 0.0;
      if (vJewel < 1.5) { low = vec3(0.12, 0.27, 0.64); high = vec3(0.90, 1.0, 1.24); every = 0.055; give = 0.12; }           // clear: dark and white by turns, like cut crystal
      else if (vJewel < 2.5) { low = vec3(0.004, 0.030, 0.24); high = vec3(0.05, 0.40, 1.05); every = 0.045; give = 0.04; }    // a deep blue stone
      else if (vJewel < 3.5) { low = vec3(0.012, 0.11, 0.33); high = vec3(0.12, 0.54, 1.02); every = 0.10; give = 0.03; }      // harbor blue
      else if (vJewel < 4.5) { low = vec3(0.34, 0.60, 0.80); high = vec3(0.72, 0.95, 1.08); every = 0.05; give = 0.16; }       // milky, lit from inside
      else { low = vec3(0.05, 0.24, 0.58); high = vec3(0.46, 0.86, 1.10); every = 0.26; give = 0.02; }
      float in_ = uRich > 0.5 ? faces(vJewel > 4.5 ? vRest * vec3(1.0, 0.38, 1.0) : vRest, way, every) : 0.5 + 0.4 * n_.y; vec3 glass = mix(low, high, clamp(0.16 + 0.55 * in_, 0.0, 1.0)) * (0.50 + 0.62 * full) + high * give;
      if (vJewel > 3.5 && vJewel < 4.5) glass += vec3(0.05, 0.30, 0.42) * pow(1.0 - turn, 2.0);
      if (vJewel > 4.5) glass = mix(glass, outgoingLight * vec3(0.95, 1.05, 1.08), 0.35); glass = mix(glass, sky_(back) * (0.5 + 0.6 * full), min(shine, 0.8)) + vec3(0.85, 0.97, 1.0) * flash * (vJewel > 2.5 && vJewel < 3.5 ? 0.18 : 0.35 + 0.5 * full); vec3 lit_ = totalEmissiveRadiance; float crack_ = smoothstep(0.05, 0.45, lit_.r - lit_.b);
      outgoingLight = mix(outgoingLight, glass, (1.0 - crack_) * (vJewel < 4.5 ? 1.0 : 0.94 * smoothstep(0.80, 0.22, vRest.y))); }
    #include <opaque_fragment>`); };
}
// Her spell: broken glassy ice with a cold light in the middle of it. The nearer the middle, the more light comes through.
export function spellIce(opacity = 1) {
  const m = new THREE.MeshBasicMaterial({ color: 0xe4faff, fog: false, side: THREE.DoubleSide, opacity, transparent: opacity < 1 }); m.userData.shine = true; m.customProgramCacheKey = () => 'spellIce';
  m.onBeforeCompile = (s) => { NEED(s); s.vertexShader = 'varying vec3 vRest; varying vec3 vSeen;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vRest = position; vSeen = -mvPosition.xyz;');
    s.fragmentShader = 'varying vec3 vSeen;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 n_ = normalize(cross(dFdx(vSeen), dFdy(vSeen))), toEye = normalize(vSeen); if (dot(n_, toEye) < 0.0) n_ = -n_; float turn = 1.0 - clamp(dot(toEye, n_), 0.0, 1.0);
      vec3 way = inward(refract(-toEye, n_, 0.72), n_, vSeen), back = inverseTransformDirection(reflect(-toEye, n_), viewMatrix); float in_ = uRich > 0.5 ? faces(vRest, way, 0.16) : 0.5 + 0.4 * n_.y;
      float along = max(-dot(vRest, way), 0.0); vec3 near_ = vRest + way * along; float heart = exp(-dot(near_, near_) * 9.0);
      outgoingLight = mix(vec3(0.02, 0.20, 0.66), vec3(0.42, 0.90, 1.14), clamp(0.08 + 0.62 * in_, 0.0, 1.0)) + vec3(0.34, 0.62, 0.74) * heart; outgoingLight = mix(outgoingLight, vec3(0.82, 1.0, 1.08), 0.75 * pow(turn, 3.0)) + sky_(back) * 0.12;
    #include <opaque_fragment>`); };
  return m;
}
// Six thick splinters round a rough heart, in one piece, so the light runs through all of it.
export function spellShape() {
  const pos = [], put = (g) => { const q = g.index ? g.toNonIndexed() : g; pos.push(...q.attributes.position.array); }, TAU = Math.PI * 2;
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + (i % 2) * 0.12, long = [1.05, 0.7, 0.92, 0.78, 1.0, 0.62][i], g = new THREE.CylinderGeometry(0.012, 0.19, long * 0.72, 5, 1).translate(0, long * 0.64, 0), base = new THREE.CylinderGeometry(0.19, 0.09, long * 0.28, 5, 1).translate(0, long * 0.14, 0); for (const q of [g, base]) put(q.rotateY(i * 1.3).scale(1, 1, 0.8).rotateX((i % 2 ? 0.28 : -0.22)).rotateZ(-a)); }
  for (const k of [-1, 1]) put(new THREE.CylinderGeometry(0.01, 0.2, 0.55, 5, 1).translate(0, 0.32, 0).rotateX(k * Math.PI / 2)); put(new THREE.IcosahedronGeometry(0.27, 0));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
}
// The light around it: strongest in the middle and gone at the edge, so it's a glow and not a ball.
export function spellGlow() {
  const m = new THREE.MeshBasicMaterial({ color: 0x4fc4ff, transparent: true, opacity: 0.36, depthWrite: false, fog: false }); m.userData.shine = true; m.customProgramCacheKey = () => 'spellGlow';
  m.onBeforeCompile = (s) => { s.vertexShader = 'varying vec3 vOut; varying vec3 vSeen;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vOut = normalMatrix * position; vSeen = -mvPosition.xyz;'); s.fragmentShader = 'varying vec3 vOut; varying vec3 vSeen;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'float face_ = clamp(dot(normalize(vOut), normalize(vSeen)), 0.0, 1.0); diffuseColor.a *= face_ * face_ * face_;\n#include <opaque_fragment>'); };
  return m;
}
