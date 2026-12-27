// The harbor's ice: clear, so you see a little way down into it. Cracks hang below the surface like sheets of glass, broken faces lie between them, and the sky and the wall mirror on top.
// None of it is real geometry. The mesh stays as flat as it was, because the town's light is worked out for that shape (bake.js).
import { THREE, rng } from '../math.js';
import { RING, WALL_HEIGHT } from '../layout.js';
import { SUN, RICH, poly } from './look.js';

export const MIRROR = { low: { value: new THREE.Color(0xc3cbe0) }, high: { value: new THREE.Color(0x4470b8) } }; // the sky it mirrors, near the horizon and higher up. storybook.js sets them for the hour
const TILE = 27, SIZE = 1024, CELLS = 8;
// One repeating picture of broken ice, all long splinters. Red: how bright a crack is. Green: how pale a piece is. Blue: which way it leans. Alpha: the same cracks, wide and soft, for what hangs below them.
let made = null;
function pieces() {
  if (made) return made; const rand = rng(77), n = CELLS, data = new Uint8Array(SIZE * SIZE * 4), knots = Array.from({ length: n * n }, () => [(rand() - 0.5) * 0.85, (rand() - 0.5) * 0.85]), knot = (i, j) => { const [x, y] = knots[(j + n) % n * n + (i + n) % n]; return [(i + x) * SIZE / n, (j + y) * SIZE / n]; };
  const power = new Map(), strong = (a, b) => { const k = [a, b].map(([i, j]) => (j + n) % n * n + (i + n) % n).sort((x, y) => x - y).join(); if (!power.has(k)) power.set(k, rand() < 0.5 ? 0 : 0.35 + 0.65 * rand()); return power.get(k); }, wide = TILE / SIZE;
  const tri = (ids) => {
    const P = ids.map(([i, j]) => knot(i, j)), S = ids.map((q, k) => strong(q, ids[(k + 1) % 3])), shade = rand() * 255, turn = rand() * 255, [x0, x1] = [Math.min(...P.map((q) => q[0])), Math.max(...P.map((q) => q[0]))], [y0, y1] = [Math.min(...P.map((q) => q[1])), Math.max(...P.map((q) => q[1]))];
    for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) {
      let thin = 0, soft = 0, sign = 0, inside = true; for (let k = 0; k < 3; k++) { const [ax, ay] = P[k], [bx, by] = P[(k + 1) % 3], l = Math.hypot(bx - ax, by - ay), d = ((bx - ax) * (y + 0.5 - ay) - (by - ay) * (x + 0.5 - ax)) / l; if (sign && d * sign < 0) { inside = false; break; } sign ||= Math.sign(d); const e = Math.abs(d) * wide; thin = Math.max(thin, S[k] * (1 - e / (0.05 + 0.05 * S[k]))); soft = Math.max(soft, S[k] * (1 - e / 0.3)); }
      if (!inside) continue; const at = ((y + SIZE) % SIZE * SIZE + (x + SIZE) % SIZE) * 4; data[at] = 255 * thin; data[at + 1] = shade; data[at + 2] = turn; data[at + 3] = 255 * soft;
    }
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]; for (const t of rand() < 0.5 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]]) tri(t.map((k) => q[k])); }
  const own = data.slice(), at = (x, y, k) => own[((y + SIZE) % SIZE * SIZE + (x + SIZE) % SIZE) * 4 + k]; for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) for (const k of [1, 2]) { const c = at(x, y, k); if (c !== at(x + 1, y, k) || c !== at(x - 1, y, k) || c !== at(x, y + 1, k) || c !== at(x, y - 1, k) || c !== at(x + 1, y + 1, k) || c !== at(x - 1, y - 1, k)) { let sum = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) sum += at(x + i, y + j, k); data[(y * SIZE + x) * 4 + k] = sum / 9; } } // clean edges up close
  made = new THREE.DataTexture(data, SIZE, SIZE); Object.assign(made, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true }); return made;
}
const f = (x) => x.toFixed(4), WALLS = RING.map(([ax, az], i) => { const [bx, bz] = RING[(i + 1) % RING.length], l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l, nz = (bx - ax) / l, inward = nx * -ax + nz * -az > 0 ? 1 : -1; return `vec3(${f(nx * inward)}, ${f(nz * inward)}, ${f(-(nx * ax + nz * az) * inward)})`; }); // which way each side of the wall faces, and how far it is from the middle

// Last in the list lies on top, so it's drawn first and what's under it is skipped.
export function topFirst(g) { const a = g.index.array, was = a.slice(); for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 3; k++) a[i + k] = was[a.length - 3 - i + k]; g.index.needsUpdate = true; }

// The `lake` attribute. x: 0 for snow lying on it, 1 for ice, 2 for a crack in the top of it. y: across a crack, from -1 to 1, or how far in from the edge of a patch of snow, 0 to 1.
export function lake() {
  const m = poly({ flat: false, rim: 0.12 }), before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r); Object.assign(s.uniforms, { uBroken: { value: pieces() }, uSunAt: { value: SUN }, uSkyLow: MIRROR.low, uSkyHigh: MIRROR.high, uDeep: RICH });
    s.vertexShader = 'attribute vec2 lake; varying vec2 vLake; varying vec3 vOn;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vLake = lake; vOn = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = `varying vec2 vLake; varying vec3 vOn; uniform sampler2D uBroken; uniform vec3 uSunAt, uSkyLow, uSkyHigh; uniform float uDeep;
const mat2 TURN = mat2(0.8, 0.6, -0.6, 0.8);
vec3 mirrored(vec3 at, vec3 way) { // what a look bouncing off the ice meets: the great wall, or the sky over it
  float go = 1e4; vec3 W[${WALLS.length}]; ${WALLS.map((w, i) => `W[${i}] = ${w};`).join(' ')}
  for (int i = 0; i < ${WALLS.length}; i++) { float t = -dot(W[i].xy, way.xz); if (t > 1e-4) { t = (dot(W[i].xy, at.xz) + W[i].z) / t; if (t > 0.0 && t < go) go = t; } }
  vec2 hit = at.xz + way.xz * go; float side = atan(hit.y, hit.x + 1e-4) * 185.0, high = way.y * go, plank = 0.5 + 0.28 * sin(side * 0.43) + 0.22 * sin(side * 0.19 + 1.0); vec3 sky = mix(uSkyLow, uSkyHigh, smoothstep(0.05, 0.6, way.y));
  vec3 wood = mix(vec3(0.055, 0.050, 0.095), vec3(0.17, 0.105, 0.115), plank) * (0.55 + 0.45 * smoothstep(0.0, 40.0, high)); wood = mix(uSkyLow * 0.62, wood, smoothstep(0.5, 3.5, high)); wood = mix(wood, mix(uSkyLow, uSkyHigh, 0.5) * 0.7, 0.65 * smoothstep(60.0, 260.0, go)); // snow lies along its foot
  return mix(wood, sky, smoothstep(${f(WALL_HEIGHT - 3)} - go * 0.05, ${f(WALL_HEIGHT + 2)} + go * 0.05, high)); }
` + s.fragmentShader.replace('#include <opaque_fragment>', `float snow_ = vLake.x > 0.5 ? 0.0 : smoothstep(0.0, 0.11, vLake.y - 0.10 * texture2D(uBroken, vOn.xz / 31.0, 3.0).g - 0.20 * texture2D(uBroken, mat2(0.86, -0.5, 0.5, 0.86) * vOn.xz * vec2(0.012, 0.085), 1.0).g); /* blown snow thins out in tongues */
    if (snow_ < 0.999) { vec3 drift = outgoingLight;
      vec3 look = normalize(vOn - cameraPosition); float day = clamp(dot(outgoingLight, vec3(0.34)) / max(dot(diffuseColor.rgb, vec3(0.34)), 0.01), 0.0, 1.3), down = max(-look.y, 0.0);
      vec3 way = refract(look, vec3(0.0, 1.0, 0.0), 0.76); vec2 run = way.xz / max(-way.y, 0.3); float wide = 0.5 + 0.5 * sin(vOn.x * 0.045 + 1.0) * cos(vOn.z * 0.06);
      vec3 ice_ = mix(vec3(0.034, 0.125, 0.315), vec3(0.075, 0.245, 0.480), wide) * (0.45 + 0.75 * day);
      vec4 A = texture2D(uBroken, (vOn.xz + run * 0.7) / ${f(TILE)}), B = texture2D(uBroken, TURN * (vOn.xz + run * 1.7) / ${f(TILE * 0.83)});
      float away_ = distance(vOn, cameraPosition), calm = mix(1.0, 0.28, smoothstep(9.0, 42.0, away_)); // from high up or far off the pieces run together into one sheet
      ice_ *= mix(1.09, 0.74 + 0.50 * A.g * A.g + 0.33 * B.g, calm);
      if (uDeep > 0.5) { float sheet_ = 0.0, top_ = texture2D(uBroken, vOn.xz / ${f(TILE)}).r; if (away_ < 40.0) { for (int i = 0; i < 5; i++) { float d = 0.06 + float(i) * 0.21; sheet_ = max(sheet_, texture2D(uBroken, (vOn.xz + run * d) / ${f(TILE)}).a * exp(-d * 2.0)); }
        for (int i = 0; i < 2; i++) { float d = 0.55 + float(i) * 0.3; sheet_ = max(sheet_, 0.45 * texture2D(uBroken, TURN * (vOn.xz + run * d) / ${f(TILE * 0.83)}).a * exp(-(d - 0.5) * 1.2)); } } sheet_ = mix(sheet_, 0.8 * top_, smoothstep(25.0, 40.0, away_)); // far off they're too thin to see into
        sheet_ *= sheet_; ice_ += mix(0.45, 1.0, calm) * (vec3(0.13, 0.33, 0.52) * sheet_ + vec3(0.26, 0.36, 0.40) * top_ * top_) * (0.35 + 0.65 * day); }
      else ice_ += vec3(0.24, 0.52, 0.66) * texture2D(uBroken, vOn.xz / ${f(TILE)}).r * 0.7 * (0.35 + 0.65 * day);
      vec3 lean = normalize(vec3((A.b - 0.5) * 0.36, 1.0, (A.g - 0.5) * 0.36)), leanB = normalize(vec3((B.b - 0.5) * 0.56, 1.0, (B.g - 0.5) * 0.56)); // broken faces inside, each catching the sky from its own side as you cross
      ice_ += uSkyLow * (0.52 * smoothstep(0.90, 0.995, dot(reflect(look, lean), uSunAt)) + 0.16 * smoothstep(0.80, 0.98, dot(reflect(look, leanB), uSunAt))) * (0.3 + 0.7 * day) * calm;
      vec3 back = reflect(look, vec3(0.0, 1.0, 0.0)); back.y = max(back.y, 0.004); float shine = 0.05 + 0.80 * pow(1.0 - down, 4.0);
      ice_ = mix(ice_, mirrored(vOn, back), min(shine, 0.72));
      { vec3 hue = outgoingLight / max(diffuseColor.rgb, 0.05); hue /= max(dot(hue, vec3(0.34)), 0.01); ice_ *= mix(vec3(1.0), min(hue, vec3(1.0, 1.0, 1.35)), 0.6); } // blue shade makes it bluer, like the snow round it
      ice_ *= mix(0.46, 1.06, smoothstep(0.18, 0.80, day)); // a shadow falls on the shine as well
      if (vLake.x > 1.5) { float line_ = 1.0 - smoothstep(0.16, 0.16 + max(fwidth(vLake.y), 0.05), abs(vLake.y)); ice_ = mix(ice_, outgoingLight * vec3(0.80, 0.95, 1.0), line_ * 0.8); }
      outgoingLight = mix(ice_, drift, snow_); }
    #include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'lake'; return m;
}
