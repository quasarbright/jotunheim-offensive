// Deep snow that you and the giants plow through. A map of the town, seen from above, remembers where it has been
// pressed: red for the ground, green for the roofs. Nothing's ever under a roof and on it, so each uses the other's color for thin scratches. The snow near you is a fine mesh that sinks by that map.
// Far away the map only tints it. Fresh snow slowly fills everything in again.
import { THREE, V, UP, clamp } from '../math.js';
import { SUN } from './look.js';
import { SNOW } from './finish.js';

export const DEEP = 0.46, ROOF_DEEP = 0.56, THIN = 0.12; // how thick it lies, in meters, and what's left of it on a roof under your feet
const HALF = 212, SIZE = 3072, CELL = 0.26, TILE = 50, TILES = 6, NEAR = CELL * TILE * TILES / 2, HEAL = 0.6; // half the town, pixels across the map, how wide the fine mesh's squares are, how many to a tile, how many tiles across, how far it reaches (39 m), seconds per step of filling in
const FULL = 12, FLAT = NEAR - 2, SINK = 0.14; // tracks are as deep as they are up to here, and get flatter till here. How long a giant's foot takes to press its print
const flatQuad = () => new THREE.PlaneGeometry(2, 2);

const MAP = `uniform vec3 uSun; uniform sampler2D uPress; varying vec2 vAt; varying vec3 vLay; // vLay: which way the snow faced before anyone stepped in it, to keep the broken facets soft
vec4 pressed(vec2 p) { return texture2D(uPress, p / ${(HALF * 2).toFixed(1)} + 0.5); }
float sunk(float k) { return smoothstep(0.18, 0.92, k); } float lip(float k) { return smoothstep(0.02, 0.2, k) * (1.0 - smoothstep(0.2, 0.5, k)); }
vec2 hash(vec2 p) { return fract(sin(vec2(dot(p, vec2(12.71, 31.17)), dot(p, vec2(26.95, 18.33)))) * 4375.85); }
float nick(float s, float k) { return smoothstep(0.12, 0.6, s) * (1.0 - sunk(k)); } // a scratch, which shows only where nothing deeper went
float lumps(vec2 p) { return 0.55 + 0.45 * sin(p.x * 2.3 + 1.7 * sin(p.y * 1.1)) * sin(p.y * 2.9 + 1.3 * sin(p.x * 1.7)); } // rims rise and dip
// Which way the snow leans here, so a track reads as a dent from far off and in the shade: over 0 faces the sun.
float lean(vec2 p, vec4 which) { vec2 e = normalize(uSun.xz) * 0.3; return sunk(dot(pressed(p + e), which)) - sunk(dot(pressed(p - e), which)); }
`;

// How deep a giant's foot goes in at each spot: deepest under the heel and the ball, less along the arch, three broad claws in front, and a low uneven bank of pushed-up snow all round.
const FOOT = `float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.71, 31.17))) * 4375.85); }
vec2 wob(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); vec4 h = vec4(rnd(i), rnd(i + vec2(1, 0)), rnd(i + vec2(0, 1)), rnd(i + 1.0)), g = fract(h * 7.3); return vec2(mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y), mix(mix(g.x, g.y, f.x), mix(g.z, g.w, f.x), f.y)); }
float foot(vec2 a, vec2 d, float seed, float side) {
  float l = length(d); d /= l; vec2 q = vec2(dot(a, d), (a.x * -d.y + a.y * d.x) * side) / l; vec2 n = wob(q * 3.0 + seed); q += (n - 0.5) * 0.08;
  float k = 0.0, out1 = 9.0;
  #define PART(X, Y, R, K) { float g = length(q - vec2(X, Y)); k = max(k, K * (1.0 - smoothstep(R * 0.72, R * 1.08, g))); out1 = min(out1, g - R); }
  PART(0.06, 0.0, 0.33, 1.0) PART(0.24, 0.02, 0.34, 0.75) PART(0.44, 0.03, 0.36, 0.7) PART(0.68, 0.0, 0.43, 1.0) PART(1.12, -0.34, 0.16, 0.8) PART(1.24, 0.0, 0.17, 0.9) PART(1.1, 0.34, 0.16, 0.75) PART(1.0, -0.26, 0.15, 0.7) PART(1.06, 0.0, 0.16, 0.8) PART(0.98, 0.26, 0.15, 0.65)
  return max(k, 0.2 * (1.0 - smoothstep(0.08, 0.2 + 0.24 * n.y, out1))); }`;

// Lumps of snow a giant's step throws up, lying round the print. They sink back in after a while.
export class Clods {
  constructor(scene, most = 360) {
    const m = new THREE.MeshLambertMaterial({ color: 0xe9f0fb, flatShading: true }); m.onBeforeCompile = (o) => { o.fragmentShader = o.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, 0.55));'); }; m.customProgramCacheKey = () => 'clods'; // as soft as the snow they lie on
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), m, most); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.list = []; this.next = 0; this.most = most; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.clear(); scene.add(this.mesh);
  }
  clear() { this.list.length = 0; this.next = 0; this.mesh.count = 0; }
  // Round a print from heel to toe, most of them where the foot pushed forward.
  // Once there are as many as there can be, the farthest from `eye` of the oldest few makes room, so none goes while you look at it.
  round(heel, toe, n, eye = heel) {
    const d = toe.clone().sub(heel).setY(0), l = d.length(), f = d.clone().normalize(), s = V(-f.z, 0, f.x), mid = heel.clone().addScaledVector(d, 0.62);
    for (let i = 0; i < n; i++) {
      const a = (Math.random() + Math.random() - 1) * Math.PI, far = 1 + Math.random() ** 2 * 0.45, big = Math.random() < 0.55, w = l * (big ? 0.1 + Math.random() * 0.09 : 0.03 + Math.random() * 0.04), at = mid.clone().addScaledVector(f, Math.cos(a) * l * 0.96 * far).addScaledVector(s, Math.sin(a) * l * 0.63 * far).setY(DEEP - 0.02);
      let into = this.next; if (this.list.length === this.most) for (let j = 1; j < 24; j++) { const o = (this.next + j * 7) % this.most; if (this.list[o].at.distanceToSquared(eye) > this.list[into].at.distanceToSquared(eye)) into = o; }
      this.list[into] = { at, size: V(w * (1 + Math.random() * 0.7), w * (big ? 0.45 : 0.8), w), turn: Math.random() * 6.283, age: 0, was: -1 }; this.next = (this.next + 1) % this.most;
    }
    this.mesh.count = this.list.length;
  }
  update(dt) {
    let any = false; this.list.forEach((c, i) => { c.age += dt; const k = clamp(c.age / 0.12, 0, 1) * (1 - clamp((c.age - 45) / 25, 0, 1)); if (k === c.was) return; c.was = k; any = true; this.mesh.setMatrixAt(i, this.m.compose(c.at, this.q.setFromAxisAngle(UP, c.turn), c.size.clone().multiplyScalar(Math.max(k, 1e-4)))); });
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class Snow {
  // field: the ground inside the walls. bare: where it's ice instead. roofs: the snow on the houses and along the top of the wall.
  constructor(renderer, scene, { field, bare, roofs, piles = [] }) {
    this.renderer = renderer; this.stamps = []; this.heal = 0; const target = (o) => new THREE.WebGLRenderTarget(o.format ? SIZE : 2048, o.format ? SIZE : 2048, { depthBuffer: false, ...o }); this.map = target({ format: THREE.RGFormat }); this.color = target({ generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }); this.eye = new THREE.Camera();
    this.uniforms = { uSun: { value: SUN }, uPress: { value: this.map.texture }, uColor: { value: this.color.texture }, uWin: { value: new THREE.Vector3(0, 0, NEAR) }, uEye: { value: new THREE.Vector2() } }; this.sinking = [];
    this.paint(field, bare, above(piles.filter((t) => t.from !== undefined), DEEP + 0.05));

    // Ground: a plain sheet with a window cut out around you, and the fine mesh that fills the window, in tiles so that only the ones in sight are drawn.
    // Tracks rise out of the flat over 25 meters, measured from you and not from the window, which moves in steps. Any shorter and they pop up as you fly at them.
    const top = `diffuseColor.rgb = texture2D(uColor, vAt / ${(HALF * 2).toFixed(1)} + 0.5).rgb; if (texture2D(uColor, vAt / ${(HALF * 2).toFixed(1)} + 0.5).a < 0.5) discard; vec4 laid = pressed(vAt); float press = laid.r; diffuseColor.rgb *= mix(vec3(1.0), vec3(0.76, 0.83, 0.95), nick(laid.g, press)) * (mix(vec3(1.0), vec3(0.68, 0.77, 0.94), sunk(press)) + 0.06 * lip(press)) * (1.0 - vec3(0.34, 0.28, 0.17) * lean(vAt, vec4(1.0, 0.0, 0.0, 0.0)));`;
    const sheet = this.ground = new THREE.Mesh(field, this.material('sheet', `transformed.y += ${DEEP.toFixed(3)};`, `if (max(abs(vAt.x - uWin.x), abs(vAt.y - uWin.y)) < uWin.z - 0.25) discard; ${top}`));
    const wide = CELL * TILE, g = new THREE.PlaneGeometry(wide, wide, TILE, TILE).rotateX(-Math.PI / 2), patch = this.patch = new THREE.Group(), fine = patch.material = this.material('patch', `vec2 wander = hash(floor(vAt / ${CELL.toFixed(2)} + 0.5)) - 0.5; transformed.xz += wander * ${(CELL * 0.75).toFixed(3)}; vAt += wander * ${(CELL * 0.75).toFixed(3)}; float here = 1.0 - smoothstep(${FULL.toFixed(1)}, ${FLAT.toFixed(1)}, distance(vAt, uEye)), k = pressed(vAt).r * here; transformed.y += ${DEEP.toFixed(3)} * (1.0 - 0.9 * sunk(k)) + 0.1 * lip(k) * lumps(vAt) - 0.07 * here * nick(pressed(vAt).g, k);`, top, true);
    g.computeBoundingSphere(); g.boundingSphere.radius += 1; for (let i = 0; i < TILES * TILES; i++) { const t = new THREE.Mesh(g, fine); t.position.set((i % TILES + 0.5) * wide - NEAR, 0, (Math.floor(i / TILES) + 0.5) * wide - NEAR); t.receiveShadow = true; patch.add(t); }
    sheet.frustumCulled = false; sheet.receiveShadow = true; scene.add(sheet, patch);
    const snowy = this.material('roof', `float k = pressed(vAt + aside).g; if (aside != vec2(0.0)) k = smoothstep(0.2, 0.3, k); transformed += fall * (0.1 * lip(k) * lumps(vAt) - sunk(k));`, 'vec4 laid = pressed(vAt); float press = laid.g; diffuseColor.rgb *= mix(vec3(1.0), vec3(0.78, 0.85, 0.96), nick(laid.r, press)) * mix(vec3(1.0), vec3(0.72, 0.8, 0.95), sunk(press)) * (1.0 - vec3(0.32, 0.26, 0.15) * lean(vAt, vec4(0.0, 1.0, 0.0, 0.0)));', true, true);
    this.roofs = roofs.map(({ fine, plain, at }) => { const [f, p] = [fine, plain].map((q) => { const m = new THREE.Mesh(q, snowy); m.receiveShadow = true; m.castShadow = q === plain; scene.add(m); return m; }); return { fine: f, plain: p, at }; });

    // Piled snow, by walls and along the harbor: it sinks by the same marks as the ground, down to the same floor. Near you it's finely cut up, and from FLAT on it's plain.
    const marks = 'vec4 laid = pressed(vAt); float press = laid.r; diffuseColor.rgb *= mix(vec3(1.0), vec3(0.76, 0.83, 0.95), nick(laid.g, press)) * (mix(vec3(1.0), vec3(0.68, 0.77, 0.94), sunk(press)) + 0.06 * lip(press)) * (1.0 - vec3(0.34, 0.28, 0.17) * lean(vAt, vec4(1.0, 0.0, 0.0, 0.0)));';
    const fine2 = (name) => this.material('pile' + name, `float here = 1.0 - smoothstep(${FULL.toFixed(1)}, ${FLAT.toFixed(1)}, distance(vAt, uEye)), k = pressed(vAt).r * here, floor_ = ${DEEP.toFixed(3)} * (1.0 - 0.9 * sunk(k)) + ${name === 'wall' ? '0.04' : '0.012'}, was = transformed.y, sink = sunk(k)${name === 'wall' ? ' * (1.0 - 0.8 * smoothstep(0.6, 1.0, was))' /* what sticks to the wall stays, so the dark foot of the wall never shows */ : ''}; transformed.y = mix(was, min(was, ${(DEEP * 0.1 + 0.03).toFixed(3)}), sink); if (was > ${DEEP.toFixed(3)}) transformed.y = max(transformed.y, min(was, floor_));${name === 'wall' ? ' else transformed.y = min(transformed.y, floor_ - 0.12);' /* its buried foot stays under the ground, however deep that's trodden */ : ''} transformed.y += (hash(floor(vAt * 64.0 + 0.5)).x - 0.5) * 1.5 * sink * (1.0 - sink) * smoothstep(0.0, 0.3, was); /* broken sides, like the ground's */ transformed.y += 0.1 * lip(k) * lumps(vAt) - 0.07 * here * nick(pressed(vAt).g, k);`, `if (distance(vAt, uEye) > ${FLAT.toFixed(1)}) discard; ${marks}`, true), plain2 = (name) => this.material('pilefar' + name, '', `if (distance(vAt, uEye) <= ${FLAT.toFixed(1)}) discard; ${marks}`);
    // The bank by the harbor is lit like the ground it runs out of, and what's piled on walls and trunks by its own patch of the town's light, which `lightPiles` finds.
    this.piles = []; this.heaps = []; this.held = piles.filter((t) => t.from !== undefined); for (const [set, name] of [[this.held, 'wall'], [piles.filter((t) => t.from === undefined), 'shore']]) {
      if (!set.length) continue; const { near, far } = piled(set), [f, p] = [fine2, plain2].map((m) => { const c = m(name); c.color.set(0xe9f0fb); return c; }), add = (g, m) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.userData.held = name === 'wall'; scene.add(o); return o; };
      for (const { at, r, g } of near) this.piles.push({ mesh: add(g, f), at, r }); const o = add(far, p); o.frustumCulled = false; this.heaps.push(o);
    }

    // Presses: capsule shapes drawn into the map, keeping the deepest.
    const quad = flatQuad(), G = new THREE.InstancedBufferGeometry(); G.index = quad.index; G.setAttribute('position', quad.attributes.position); this.most = 96;
    this.line = new THREE.InstancedBufferAttribute(new Float32Array(this.most * 4), 4); this.how = new THREE.InstancedBufferAttribute(new Float32Array(this.most * 4), 4); G.setAttribute('line', this.line); G.setAttribute('how', this.how);
    const over = { depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
    this.press = new THREE.Mesh(G, new THREE.ShaderMaterial({ ...over, blendEquation: THREE.MaxEquation, vertexShader: `attribute vec4 line; attribute vec4 how; varying vec2 vP; varying vec4 vLine; varying vec4 vHow;
      void main() { vec2 d = line.zw - line.xy; float l = length(d); d = l > 0.001 ? d / l : vec2(1.0, 0.0); vec2 p = (line.xy + line.zw) * 0.5 + d * position.x * (l * 0.5 + how.x) + vec2(-d.y, d.x) * position.y * how.x; vP = p; vLine = line; vHow = how; gl_Position = vec4(p / ${HALF.toFixed(1)}, 0.0, 1.0); }`,
      fragmentShader: `varying vec2 vP; varying vec4 vLine; varying vec4 vHow; ${FOOT}
      void main() { vec2 d = vLine.zw - vLine.xy, a = vP - vLine.xy; float t = clamp(dot(a, d) / max(dot(d, d), 0.0001), 0.0, 1.0), seed = fract(vHow.w) * 40.0, k;
        if (vHow.w >= 2.0) k = vHow.y * foot(a, d, seed, vHow.w >= 3.0 ? 1.0 : -1.0); else { if (vHow.w >= 1.0) a += (wob(vP * 1.6 + seed) - 0.5) * vHow.x * 0.6; k = vHow.y * (1.0 - smoothstep(0.3, 1.0, length(a - d * t) / vHow.x)); }
        gl_FragColor = vHow.z > 0.5 ? vec4(0.0, k, 0.0, 0.0) : vec4(k, 0.0, 0.0, 0.0); }`, side: THREE.DoubleSide })); this.press.frustumCulled = false;
    this.fill = new THREE.Mesh(flatQuad(), new THREE.ShaderMaterial({ ...over, blendEquation: THREE.ReverseSubtractEquation, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.0 / 255.0); }' })); this.fill.frustumCulled = false; this.clear();
  }
  // town: the mesh with the plain faces that hold these piles' places in the light picture.
  lightPiles(town) {
    const p = town.geometry.attributes.position, lit = town.geometry.attributes.lit, uvs = this.held.map((t) => t.map((v) => { let best = t.from, far = Infinity; for (let i = t.from; i < t.from + 3; i++) { const d = Math.hypot(p.getX(i) - v.x, p.getY(i) - v.y, p.getZ(i) - v.z); if (d < far) { far = d; best = i; } } return [lit.getX(best), lit.getY(best)]; }));
    for (const o of [...this.heaps, ...this.piles.map((h) => h.mesh)]) if (o.userData.held) litBy(o.geometry, uvs);
  }
  material(name, vertex, fragment, flat = false, colored = false) {
    const m = new THREE.MeshLambertMaterial({ flatShading: flat, vertexColors: colored });
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.uniforms); s.vertexShader = MAP + `uniform vec3 uWin; uniform vec2 uEye; ${colored ? 'attribute vec3 fall; attribute vec2 aside;' : ''}\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vAt = (modelMatrix * vec4(position, 1.0)).xz; vLay = normalMatrix * normal; ${vertex}`); s.fragmentShader = MAP + 'uniform sampler2D uColor; uniform vec3 uWin; uniform vec2 uEye;\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n ${flat ? 'normal = normalize(mix(normal, vLay, 0.5));' : ''}`).replace('#include <color_fragment>', `#include <color_fragment>\n ${fragment}`); };
    m.customProgramCacheKey = () => 'snow' + name; return m;
  }
  into(target, mesh) { const r = this.renderer, was = r.getRenderTarget(), auto = r.autoClear; r.autoClear = false; r.setRenderTarget(target); r.render(mesh, this.eye); r.setRenderTarget(was); r.autoClear = auto; }
  // Its color, drawn once from above: the same everywhere, streets included.
  paint(field, bare, covered) { // bare: where there's no snow at all. covered: where a pile lies over it, so the dark ground under that never pokes through a track
    const shader = (body, a = '1.0') => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, vertexShader: `void main() { gl_Position = vec4(position.xz / ${HALF.toFixed(1)}, 0.0, 1.0); }`, fragmentShader: `void main() { gl_FragColor = vec4(${body}, ${a}); }` }), c = new THREE.Color(0xe9f0fb);
    for (const m of [new THREE.Mesh(field, shader(`vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`)), new THREE.Mesh(bare, shader('vec3(0.8, 0.88, 0.95)', '0.0')), new THREE.Mesh(covered, shader(`vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`, '0.0'))]) { m.frustumCulled = false; this.into(this.color, m); m.material.dispose(); }
  }
  // Something r wide went from a to b. k: how deep, 0 to 1. `roof` when it's up on a house.
  // kind: 0 is a clean round edge, 1 and up a ragged one, 2 a giant's left foot, 3 its right. What's after the point makes each one a little different.
  stamp(a, b, r, k = 1, roof = false, kind = 0) { if (this.stamps.length < this.most) this.stamps.push([a.x, a.z, b.x, b.z, r, k, roof ? 1 : 0, kind]); }
  // A giant's foot comes down, heel to toe: a print of its own shape, turned and worn a bit differently every time.
  print(heel, toe, right) {
    const d = toe.clone().sub(heel).setY(0).applyAxisAngle(UP, (Math.random() - 0.5) * 0.24).multiplyScalar(0.95 + Math.random() * 0.12), a = heel.clone().add(V(Math.random() - 0.5, 0, Math.random() - 0.5).multiplyScalar(0.12 * d.length()));
    this.sinking.push({ a, b: a.clone().add(d), r: d.length(), k: 0.88 + Math.random() * 0.12, kind: (right ? 3 : 2) + Math.random() * 0.99, age: 0 });
  }
  // The map keeps the deepest, so each print goes in with the foot that makes it, and not all at once.
  sink(dt) { for (const s of this.sinking) { s.age += dt; this.stamp(s.a, s.b, s.r, s.k * (0.25 + 0.75 * Math.min(1, s.age / SINK)), false, s.kind); } this.sinking = this.sinking.filter((s) => s.age < SINK); }
  // A thin, shallow line, such as an axe leaves.
  scratch(a, b, roof = false) { this.stamp(a, b, 0.14, 0.6, !roof); }
  clear() { const r = this.renderer, was = r.getRenderTarget(), c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); r.setRenderTarget(this.map); r.setClearColor(0, 0); r.clear(true, false, false); r.setClearColor(c, a); r.setRenderTarget(was); this.stamps.length = this.sinking.length = 0; }
  update(dt, at) {
    this.sink(dt);
    const step = CELL * 4, x = clamp(Math.round(at.x / step) * step, -HALF, HALF), z = clamp(Math.round(at.z / step) * step, -HALF, HALF); this.patch.position.set(x, 0, z); this.uniforms.uWin.value.set(x, z, NEAR); this.uniforms.uEye.value.set(at.x, at.z);
    for (const r of this.roofs) { r.fine.visible = Math.hypot(r.at.x - at.x, r.at.z - at.z) < 46; r.plain.visible = !r.fine.visible; } // only the roofs round you are worth the detail
    for (const h of this.piles) h.mesh.visible = Math.hypot(h.at.x - at.x, h.at.z - at.z) < FLAT + h.r;
    if ((this.heal += dt) > HEAL) { this.heal %= HEAL; this.into(this.map, this.fill); }
    if (!this.stamps.length) return; this.stamps.forEach((s, i) => { this.line.setXYZW(i, s[0], s[1], s[2], s[3]); this.how.setXYZW(i, s[4], s[5], s[6], s[7]); }); this.line.needsUpdate = this.how.needsUpdate = true; this.press.geometry.instanceCount = this.stamps.length; this.into(this.map, this.press); this.stamps.length = 0;
  }
}

// Folds away the plain faces that only held the piled snow's place in the light picture.
export function stoodIn(list) { for (const { mesh, from, to } of list) { const p = mesh.geometry.attributes.position; for (let i = from + 1; i < to; i++) p.setXYZ(i, p.getX(from), p.getY(from), p.getZ(from)); p.needsUpdate = true; } }
// The part of each triangle that's higher than y.
export function above(tris, y) {
  const pos = []; for (const t of tris) { const q = []; t.forEach((a, i) => { const b = t[(i + 1) % 3]; if (a.y > y) q.push(a); if ((a.y > y) !== (b.y > y)) q.push(a.clone().lerp(b, (y - a.y) / (b.y - a.y))); }); for (let i = 2; i < q.length; i++) for (const p of [q[0], q[i - 1], q[i]]) pos.push(p.x, p.y, p.z); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
}
// Where corner i, j of a triangle cut N times lies, as shares of its three corners. Inside they're a bit out of line, so a track breaks into facets like the ground's.
function cutAt(k, N, i, j) { let u = (N - i) / N, w = j / N; if (i > 0 && i < N && j > 0 && j < i) { const r = (q) => { const x = Math.sin(k * 12.71 + i * 31.17 + j * 26.95 + q * 18.33) * 4375.85; return (x - Math.floor(x) - 0.5) * 0.7 / N; }; u += r(0); w += r(1); if (u < 0 || w < 0 || u + w > 1) { u = (N - i) / N; w = j / N; } } return [u, 1 - u - w, w]; }
// How many times each side is cut: the same for everything that hangs together, so no crack opens between two faces when they sink.
function evenly(tris, FINE) {
  const first = new Map(), up = tris.map((_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, most = [];
  tris.forEach((t, k) => { for (const v of t) { const key = [v.x, v.y, v.z].map((n) => Math.round(n * 500)).join(); if (first.has(key)) up[top(k)] = top(first.get(key)); else first.set(key, k); } });
  tris.forEach(([a, b, c], k) => { const i = top(k); most[i] = Math.max(most[i] || 1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / FINE)); }); return tris.map((_, k) => most[top(k)]);
}
// Triangles of piled snow: all of them as they are, and cut up finely by the block of town they're in.
export function piled(tris, B = 24, FINE = 0.4) {
  const mesh = (pos, nrm) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); return g; }, all = { pos: [], nrm: [], cut: [] }, blocks = new Map(), cuts = evenly(tris, FINE);
  for (const [k, t] of tris.entries()) {
    let [a, b, c] = t, order = [0, 1, 2], n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); if (n.y < 0) { [b, c] = [c, b]; order = [0, 2, 1]; n.negate(); } for (const p of [a, b, c]) { all.pos.push(p.x, p.y, p.z); all.nrm.push(n.x, n.y, n.z); } all.cut.push({ k, order, N: 1 });
    const X = Math.round((a.x + b.x + c.x) / 3 / B), Z = Math.round((a.z + b.z + c.z) / 3 / B), key = X + ',' + Z; if (!blocks.has(key)) blocks.set(key, { at: V(X * B, 0, Z * B), pos: [], nrm: [], idx: [], cut: [] }); const o = blocks.get(key), N = cuts[k], row = (i) => i * (i + 1) / 2, from = o.pos.length / 3; o.cut.push({ k, order, N });
    for (let i = 0; i <= N; i++) for (let j = 0; j <= i; j++) { const [u, v, w] = cutAt(k, N, i, j); o.pos.push(a.x * u + b.x * v + c.x * w, a.y * u + b.y * v + c.y * w, a.z * u + b.z * v + c.z * w); o.nrm.push(n.x, n.y, n.z); }
    for (let i = 0; i < N; i++) for (let j = 0; j <= i; j++) { const q = from + row(i) + j, d = from + row(i + 1) + j; o.idx.push(q, d, d + 1); if (j < i) o.idx.push(q, d + 1, q + 1); }
  }
  return { far: Object.assign(mesh(all.pos, all.nrm), { userData: { cut: all.cut } }), near: [...blocks.values()].map(({ at, pos, nrm, idx, cut }) => { const g = mesh(pos, nrm); g.userData.cut = cut; g.setIndex(idx); g.computeBoundingSphere(); g.boundingSphere.radius += 1; return { at, g, r: g.boundingSphere.radius + g.boundingSphere.center.distanceTo(at) }; }) };
}

// Each corner's place in the town's light picture, spread over the same cuts. uvs: three places for each triangle.
export function litBy(g, uvs) { const out = []; for (const { k, order, N } of g.userData.cut) { const [a, b, c] = order.map((i) => uvs[k][i]); if (N === 1) out.push(...a, ...b, ...c); else for (let i = 0; i <= N; i++) for (let j = 0; j <= i; j++) { const [u, v, w] = cutAt(k, N, i, j); out.push(a[0] * u + b[0] * v + c[0] * w, a[1] * u + b[1] * v + c[1] * w); } } g.setAttribute('lit', new THREE.Float32BufferAttribute(out, 2)); }

// Collects the snow on roofs and walls as sheets, by the block of town they're in: fine ones that feet can sink into, and plain ones for far away.
const GABLE = 0.75, TRACK = 0.4; // meters in from a gable's edge: how far the beam under the snow reaches, and where the track is read
export class RoofSnow {
  constructor() { this.blocks = new Map(); }
  // A four-cornered sheet lying on a, b, c, d: a and b along the bottom, c above b, d above a. n: which way it's thick. deep: how thick, one for all or one per corner.
  // rows: the same for strips side by side, so their edges meet. ends: which open edges get a side face ('low', 'left', 'right', 'top'). fast: the top edge never sinks, for a ridge.
  sheet(a, b, c, d, n, color, k, { rows = 0, deep = ROOF_DEEP, ends = [], side = color, fast = false } = {}) {
    const B = 40, X = Math.round((a.x + c.x) / 2 / B), Z = Math.round((a.z + c.z) / 2 / B), key = X + ',' + Z, empty = () => ({ pos: [], nrm: [], col: [], idx: [], fall: [], aside: [] }); if (!this.blocks.has(key)) this.blocks.set(key, { at: V(X * B, 0, Z * B), fine: empty(), plain: empty() });
    const thick = Array.isArray(deep) ? deep : [deep, deep, deep, deep], ground = (x, y) => a.clone().lerp(b, x).lerp(d.clone().lerp(c, x), y), depth = (x, y) => (thick[0] * (1 - x) + thick[1] * x) * (1 - y) + (thick[3] * (1 - x) + thick[2] * x) * y;
    const wide = a.distanceTo(b), across = b.clone().sub(a).normalize();
    // Over the beam along a gable it gives way across its whole width at once, by how deep the track beside the edge is. Half sunk, the snow and the beam lay at the same height and cut each other into slivers.
    const aside = (x) => { const [near, way] = ends.includes('left') && x * wide < GABLE ? [x * wide, 1] : ends.includes('right') && (1 - x) * wide < GABLE ? [(1 - x) * wide, -1] : [TRACK, 0], k = way * (TRACK - near || 1e-4); return [across.x * k, across.z * k]; };
    const put = (o, p, m, tint, t, sink, x) => { o.aside.push(...aside(x)); o.pos.push(p.x, p.y, p.z); o.nrm.push(m.x, m.y, m.z); o.col.push(tint.r * t, tint.g * t, tint.b * t); o.fall.push(n.x * sink, n.y * sink, n.z * sink); };
    const add = (o, u, v) => {
      const soft = SNOW && o === this.blocks.get(key).fine, side_ = b.clone().sub(a).normalize(), up_ = d.clone().sub(a).normalize(); // its open edges are rounded, like snow that has settled
      const lip = (x, y) => (!soft ? 0 : ends.includes('low') && y === 0 ? 1 : ends.includes('left') && x === 0 || ends.includes('right') && x === 1 ? 0.8 : 0), bend = (x, y) => { if (!lip(x, y)) return n; const m = n.clone(); if (ends.includes('low') && y === 0) m.addScaledVector(up_, -1); if (ends.includes('left') && x === 0) m.addScaledVector(side_, -0.8); if (ends.includes('right') && x === 1) m.addScaledVector(side_, 0.8); return m.normalize(); }, tall = (x, y) => depth(x, y) * (1 - 0.42 * lip(x, y));
      const from = o.pos.length / 3, w = u + 1, sink = (x, y) => (fast && y === 1 ? 0 : Math.max(0, tall(x, y) - THIN));
      for (let j = 0; j <= v; j++) for (let i = 0; i <= u; i++) { const r = i && i < u && j && j < v ? 0.7 : 0, x = (i + (Math.random() - 0.5) * r) / u, y = (j + (Math.random() - 0.5) * r) / v; put(o, ground(x, y).addScaledVector(n, tall(x, y)), bend(x, y), color, k, sink(x, y), x); }
      for (let j = 0; j < v; j++) for (let i = 0; i < u; i++) { const q = from + j * w + i; o.idx.push(q, q + 1, q + w + 1, q, q + w + 1, q + w); }
      for (const e of ends) { // its cut side, in the same steps as the edge above it so the two sink together
        const m = e === 'low' || e === 'top' ? u : v, at = { low: (t) => [t, 0], right: (t) => [1, t], top: (t) => [1 - t, 1], left: (t) => [0, 1 - t] }[e], p = [0, 1].map((t) => ground(...at(t))), out = p[1].clone().sub(p[0]).cross(n).normalize(), start = o.pos.length / 3;
        for (let i = 0; i <= m; i++) { const q = at(i / m), g = ground(...q); put(o, g, out, side, 0.88, 0, q[0]); put(o, g.clone().addScaledVector(n, tall(...q)), out, side, 0.94, sink(...q), q[0]); }
        for (let i = 0; i < m; i++) { const q = start + i * 2; o.idx.push(q, q + 2, q + 3, q, q + 3, q + 1); }
      } };
    const o = this.blocks.get(key), cells = (l) => Math.max(1, Math.ceil(l / 0.36)); add(o.fine, cells(a.distanceTo(b)), rows || cells(Math.max(a.distanceTo(d), b.distanceTo(c)))); add(o.plain, 1, 1);
  }
  geometry() { return [...this.blocks.values()].map(({ at, fine, plain }) => { const [f, p] = [fine, plain].map((o) => { const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', o.pos], ['normal', o.nrm], ['color', o.col], ['fall', o.fall], ['aside', o.aside]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, k === 'aside' ? 2 : 3)); g.setIndex(o.idx); return g; }); return { at, fine: f, plain: p }; }); }
}

// Snow that lies on ledges, beams, eaves and against walls. It's never solid: the bit you touch breaks off and falls, and new snow settles there long after you've gone.
// bits: { a, b, r } is a rounded bar of snow. One with `mesh`, `from` and `to` is those triangles of the mesh. One with `press` is the edge of a sheet, which sinks there.
const REACH = 6, SETTLE = 90, AWAY = 45; // meters per square of the lookup, seconds until new snow, and how far off you have to be
export class LooseSnow {
  constructor(bits) {
    this.bits = bits; this.gone = new Map(); this.grid = new Map(); this.time = 0;
    for (const o of bits) { const [lo, hi] = [o.a.clone().min(o.b).subScalar(o.r + 0.6), o.a.clone().max(o.b).addScalar(o.r + 0.6)]; for (let x = Math.floor(lo.x / REACH); x <= hi.x / REACH; x++) for (let z = Math.floor(lo.z / REACH); z <= hi.z / REACH; z++) { const k = x + ',' + z; if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(o); } }
  }
  // Everything still lying there that a body standing from `low` to `high`, r wide, touches. It's gone from then on.
  touch(low, high, r) {
    const out = [], list = this.grid.get(Math.floor(low.x / REACH) + ',' + Math.floor(low.z / REACH)); if (!list) return out;
    for (const o of list) if (!this.gone.has(o) && apart(low, high, o.a, o.b) < r + o.r) { this.gone.set(o, this.time); this.show(o, false); out.push(o); }
    return out;
  }
  show(o, on) { if (!o.mesh) return; const x = o.mesh.geometry.index, all = o.was ||= x.array.slice(o.from, o.to); if (on) x.array.set(all, o.from); else x.array.fill(all[0], o.from, o.to); x.addUpdateRange(o.from, o.to - o.from); x.needsUpdate = true; }
  update(dt, at) { this.time += dt; for (const [o, t] of this.gone) if (this.time - t > SETTLE && Math.hypot(o.a.x - at.x, o.a.z - at.z) > AWAY) { this.show(o, true); this.gone.delete(o); } }
  clear() { for (const o of this.gone.keys()) this.show(o, true); this.gone.clear(); }
}
// How close two line pieces come to each other.
export function apart(p, q, a, b) {
  const u = q.clone().sub(p), v = b.clone().sub(a), w = p.clone().sub(a), uu = u.dot(u), vv = v.dot(v), uv = u.dot(v), uw = u.dot(w), vw = v.dot(w), k = uu * vv - uv * uv;
  let s = k > 1e-9 ? clamp((uv * vw - vv * uw) / k, 0, 1) : 0, t = vv > 1e-9 ? clamp((uv * s + vw) / vv, 0, 1) : 0; if (uu > 1e-9) s = clamp((uv * t - uw) / uu, 0, 1);
  return p.clone().addScaledVector(u, s).distanceTo(a.clone().addScaledVector(v, t));
}
