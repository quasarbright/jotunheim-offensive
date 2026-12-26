// One low poly pine: a trunk and four tiers of boughs, each with snow lying on it. It is one unit tall,
// so any number of them can be drawn at once at any size.
import { THREE, V, clamp01, rng } from '../math.js';
import { poly } from './look.js';
import { SIMPLE, simpleBoughs } from './simple.js';

const TRUNK = new THREE.Color(0x5a4038), GREEN = [0x23564a, 0x2b6553, 0x1d4a42].map((c) => new THREE.Color(c)), SNOW = new THREE.Color(0xf1f6fd);
const PALE = new THREE.Color(0xf0cf98), HEART = new THREE.Color(0xc48b52);
// How wide the boughs are at this share of the tree's height.
export const boughs = (u) => 0.15 * clamp01((1 - u) / 0.86) * +(u > 0.13);
// Where something pressed through the snow, in the world: a center and how wide. The snow faces of a tree show them once its aSnow.y is on. aSnow.x is
// how far down the snow has been knocked off. See pinesnow.js.
export const MARKS = { value: Array.from({ length: 40 }, () => new THREE.Vector4(0, -99, 0, 0)) };
export function pineSkin() {
  const m = poly({ rim: 0.25 }), was = m.onBeforeCompile;
  m.onBeforeCompile = (s) => { was(s); s.uniforms.uMarks = MARKS;
    s.vertexShader = 'attribute vec2 aSnow; varying vec2 vSnow; varying vec4 vAt;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vSnow = aSnow; vAt = vec4(transformed, position.y);
      #ifdef USE_INSTANCING
        vAt.xyz = (instanceMatrix * vec4(transformed, 1.0)).xyz;
      #endif
      vAt.xyz = (modelMatrix * vec4(vAt.xyz, 1.0)).xyz;`);
    s.fragmentShader = 'varying vec2 vSnow; varying vec4 vAt; uniform vec4 uMarks[40];\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      if (vColor.b > 0.7 && vColor.r > 0.7 && (vSnow.x > 0.0 || vSnow.y > 0.0)) { // snow, and something has been at it
        vec3 q = vAt.xyz; float rough = 0.2 * (abs(fract(dot(q, vec3(0.31, 0.42, 0.2))) - 0.5) + abs(fract(dot(q, vec3(-0.24, 0.35, 0.47))) - 0.5) - 0.5), deep = 0.0;
        if (vSnow.x * 1.25 > 1.0 - vAt.w + rough) deep = 2.0;
        else if (vSnow.y > 0.0) for (int i = 0; i < 40; i++) { float w = uMarks[i].w; if (w > 0.0) deep = max(deep, 1.0 - distance(q, uMarks[i].xyz) / w + rough); }
        vec3 bough = vec3(0.024, 0.13, 0.087); if (deep > 1.5) diffuseColor.rgb = bough; else if (deep > 0.17) diffuseColor.rgb = bough * 1.15; else if (deep > 0.0) diffuseColor.rgb *= vec3(0.7, 0.78, 0.92); }`); };
  m.customProgramCacheKey = () => 'pine'; return m;
}
// `cut` parts it: { at, lean, stump, broken } gives the stump or everything above it, with bare wood where the axe went through. `at` is how high, and
// `lean` tips the cut, as [x, z] slopes. A `broken` one is splinters.
export function pineGeometry(cut = null) {
  const pos = [], col = [], r = rng(5), tri = (a, b, c, k, s = 1) => { for (const p of [a, b, c]) { pos.push(p.x, p.y, p.z); col.push(k.r * s, k.g * s, k.b * s); } };
  const ring = (n, rad, y, turn, wave = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + turn, q = rad * (1 + (i % 2 ? -wave : wave)); return V(Math.cos(a) * q, y - (i % 2 ? 0 : wave * 0.05), -Math.sin(a) * q); });
  const A = ring(5, 0.022, 0, 0), B = ring(5, 0.016, 0.2, 0), M = cut && A.map((a, i) => { const p = a.clone().lerp(B[i], cut.at / 0.2); p.y += p.x * cut.lean[0] + p.z * cut.lean[1]; return p; }), low = cut && !cut.stump ? M : A, high = cut && cut.stump ? M : B;
  for (let i = 0; i < 5; i++) { const j = (i + 1) % 5; tri(low[i], low[j], high[j], TRUNK, 0.9 + 0.1 * (i % 2)); tri(low[i], high[j], high[i], TRUNK, 0.9 + 0.1 * (i % 2)); }
  if (cut) { const mid = V(0, cut.at, 0), jag = [0.028, 0.006, 0.02, 0.003, 0.034]; for (let i = 0; i < 5; i++) { const j = (i + 1) % 5, [p, q] = cut.stump ? [M[i], M[j]] : [M[j], M[i]], u = p.clone().lerp(mid, 0.45), v = q.clone().lerp(mid, 0.45); if (cut.broken) { const k = cut.stump ? 1 : -1, n = cut.stump ? [i, j] : [j, i]; u.y += k * jag[n[0]]; v.y += k * jag[n[1]]; } tri(p, q, v, PALE, 1); tri(p, v, u, PALE, 1); tri(u, v, mid, HEART, 1); } } // pale wood round a darker heart
  if (SIMPLE && !(cut && cut.stump)) simpleBoughs(tri); else if (!cut || !cut.stump)
  for (const [y0, y1, rad] of [[0.12, 0.46, 0.138], [0.31, 0.64, 0.112], [0.5, 0.81, 0.083], [0.68, 1, 0.054]]) {
    const turn = r() * 3, low = ring(10, rad, y0, turn, 0.16), tip = V((r() - 0.5) * 0.01, y1, (r() - 0.5) * 0.01), base = V(0, y0 + 0.035, 0);
    for (let i = 0; i < 10; i++) {
      const a = low[i], b = low[(i + 1) % 10], g = GREEN[i % 3], m = 0.26 + r() * 0.2, p = a.clone().lerp(tip, m), q = b.clone().lerp(tip, m * (0.85 + r() * 0.3));
      tri(b, a, base, g, 0.55); tri(a, b, q, g); tri(a, q, p, g, 1.08); tri(p, q, tip, SNOW, 0.95 + 0.07 * (i % 2)); // the boughs, then the snow on them
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
// spots: { x, y, z, h, turn }
export function pineTrees(spots, shadow = true) {
  const m = new THREE.InstancedMesh(pineGeometry(), pineSkin(), spots.length), M = new THREE.Matrix4(), q = new THREE.Quaternion();
  spots.forEach((s, i) => { q.setFromAxisAngle(V(0, 1, 0), s.turn || 0); const w = s.h * (s.wide || 1); m.setMatrixAt(i, M.compose(V(s.x, s.y || 0, s.z), q, V(w, s.h, w))); });
  m.geometry.setAttribute('aSnow', new THREE.InstancedBufferAttribute(new Float32Array(spots.length * 2), 2)); m.name = 'pines'; m.castShadow = m.receiveShadow = shadow; m.frustumCulled = false; return m;
}
