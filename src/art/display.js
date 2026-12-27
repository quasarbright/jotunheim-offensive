// What's drawn over the game as small solid things: her hearts as red glass, the runes off her belt, and the Berserk bear.
// They're real models, but only while the game loads: each one is drawn once and kept as a picture (`pictures`). After that the page
// only swaps pictures, so they cost nothing while you play. Light adds up, so the glow each rune throws on the bear is a picture too.
import { THREE, V } from '../math.js';
import { RUNES } from '../runes.js';
import { stone, sign } from './runes.js';
import { star } from './witch.js';

const flip = (p) => V(-p.x, p.y, p.z), color = (h) => new THREE.Color(h);
// A pile of flat triangles, each with its own color. `mirror` puts in the other half as well.
class Pile {
  constructor() { this.at = []; this.col = []; }
  tri(a, b, c, col, mirror = false) { for (const p of [a, b, c]) { this.at.push(p.x, p.y, p.z); this.col.push(col.r, col.g, col.b); } if (mirror) this.tri(flip(a), flip(c), flip(b), col); return this; }
  fan(pts, col, mirror) { for (let i = 2; i < pts.length; i++) this.tri(pts[0], pts[i - 1], pts[i], col, mirror); return this; }
  // A band between two loops of points.
  band(A, B, col, closed = true) { const n = A.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const k = (i + 1) % n, c = typeof col === 'function' ? col(i) : col; this.tri(A[i], A[k], B[k], c); this.tri(A[i], B[k], B[i], c); } return this; }
  spike(base, tip, col, mirror) { for (let i = 0; i < base.length; i++) this.tri(base[i], base[(i + 1) % base.length], tip, col, mirror); return this; }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.computeVertexNormals(); return g; }
}
const metal = (shine = 0.35) => { const m = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, specular: new THREE.Color(shine, shine, shine), shininess: 26 }); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <specularmap_fragment>', 'float specularStrength = min(1.0, 3.0 * dot(vColor, vec3(0.34)));'); }; return m; }; // dark parts don't shine

// --- a heart -------------------------------------------------------------------------------------
const HEART = [[0, -13.4], [5.2, -8.6], [10.4, -3], [13.4, 3], [12.6, 8.6], [8.6, 11.8], [4, 11], [0, 7.2]], RIM = [...HEART, ...HEART.slice(1, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => V(x, y, 0)); // from the point up the right side, round to the point
const grown = (k, z, up = 0) => RIM.map((p) => { const m = V(0, 0.8, 0); return p.clone().sub(m).multiplyScalar(k).add(m).setZ(z).add(V(0, up, 0)); });
function jewel() {
  const s = new Pile(), white = color(0xffffff), table = grown(0.56, 5.4, 0.3), n = RIM.length, half = table.map((p, i) => p.clone().add(table[(i + 1) % n]).multiplyScalar(0.5)), edge = grown(1, 0.6), low = grown(1, -0.6);
  for (let i = 0; i < n; i++) { const k = (i + 1) % n; s.tri(edge[i], edge[k], half[i], white); s.tri(edge[k], table[k], half[i], white); s.tri(edge[i], half[i], table[i], white); s.tri(V(0, 1.6, 5.8), table[i], half[i], white); s.tri(V(0, 1.6, 5.8), half[i], table[k], white); } // the front: a flat top with facets down to the edge
  s.band(low, edge, white); const deep = grown(0.42, -6), tip = V(0, 0, -8.4); for (let i = 0; i < n; i++) { const k = (i + 1) % n; s.tri(low[k], low[i], deep[i], white); s.tri(low[k], deep[i], deep[k], white); s.tri(deep[k], deep[i], tip, white); } // the back comes to a point, and you see its facets through the front
  return s.geometry();
}
const GLASS = (back) => new THREE.ShaderMaterial({ side: back ? THREE.BackSide : THREE.FrontSide, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: 'varying vec3 vP; varying vec3 vV; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; p = viewMatrix * p; vV = p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: `varying vec3 vP; varying vec3 vV;
    void main() { vec3 n = normalize(cross(dFdx(vP), dFdy(vP))), eye = vec3(0.0, 0.0, 1.0), sun = normalize(vec3(-0.55, 0.75, 0.62)); if (n.z < 0.0) n = -n; float r = length(vP.xy - vec2(0.0, 0.6)) / 13.0;
    ${back ? `float k = fract(sin(dot(floor(n * 9.0 + 0.5), vec3(12.99, 78.23, 37.7))) * 4375.5); // every facet at the back sends its own share of light forward
      vec3 c = mix(vec3(0.20, 0.001, 0.010), vec3(0.95, 0.03, 0.03), 0.12 + 0.88 * k * k); c += vec3(1.0, 0.16, 0.05) * exp(-r * r * 3.0) * (0.35 + 0.65 * k); gl_FragColor = vec4(c, 1.0);`
    : `float turn = 1.0 - n.z, up = dot(n, sun); vec3 b = reflect(-eye, n); float a = 0.16 + 0.5 * turn; vec3 c = vec3(0.72, 0.015, 0.035) * a; // clear in the middle, deeper red toward the edges
      c += vec3(1.0, 0.45, 0.38) * 0.75 * smoothstep(0.70, 1.0, up) * smoothstep(0.02, 0.2, turn); c += vec3(1.0, 0.93, 0.9) * pow(max(dot(b, sun), 0.0), 30.0) * 0.9 * smoothstep(0.02, 0.2, turn); // the sky, on the facets that lean toward it c *= mix(1.0, 0.62, smoothstep(0.0, -0.75, n.y)); gl_FragColor = vec4(c, min(a, 1.0));`}
      gl_FragColor.rgb = pow(clamp(gl_FragColor.rgb, 0.0, 1.0), vec3(1.0 / 1.9)); }` });
// Its setting: the same bronze as her belt. Empty, you see the dark inside.
function setting() {
  const s = new Pile(), bronze = color(0xd99a45), dark = color(0x7c4f22), pit = color(0x141b2b), wall = color(0x232d45); s.band(grown(1.27, -3), grown(1.25, 0.8), dark); s.band(grown(1.25, 0.8), grown(1.12, 2.2), bronze); s.band(grown(1.12, 2.2), grown(1.0, 0.4), dark); s.band(grown(1.0, 0.4), grown(0.8, -10), wall); const f = grown(0.8, -10); for (let i = 0; i < f.length; i++) s.tri(V(0, 0.8, -10.6), f[i], f[(i + 1) % f.length], pit); return s.geometry();
}

// --- the bear ------------------------------------------------------------------------------------
// He's a berserker, a "bear shirt". Everything is given for his left half, and mirrored.
function bear(hot, lit = false) {
  const C = hot ? { hi: 0xff5a34, fur: 0xee2c16, mid: 0xc41a0e, low: 0x8a100a, ruff: 0x6a0c0a, dark: 0x2a0608, nose: 0x1a0406, lid: 0x4a1210, tooth: 0xfff3dc, gum: 0x3a0508 } : { hi: 0x959aa3, fur: 0x737882, mid: 0x575c66, low: 0x40454f, ruff: 0x343943, dark: 0x111827, nose: 0x0d131f, lid: 0x2c374b, tooth: 0xe9eef5, gum: 0x161d2e }; for (const k in C) C[k] = color(C[k]);
  const s = new Pile(), M = true, P = { crown: V(0, 38, 0), brow: V(0, 20, 27), f1: V(17, 41, -2), f2: V(15, 24, 24), b1: V(6, 8, 33), b2: V(22, 15, 27), b3: V(37, 23, 10), tmp: V(41, 32, -8), c1: V(47, 6, -2), u1: V(57, -10, -12), u2: V(47, -15, -3), u3: V(49, -30, -12), jaw: V(35, -31, 2), e1: V(9, 2, 27), e2: V(31, 9, 13), cm: V(28, -8, 21), n0: V(0, 9, 37), n1: V(8, 4, 37), t0: V(0, -3, 60), t1: V(12, -5, 57), mz: V(21, -12, 43), l1: V(13, -20, 53), l0: V(0, -17, 57), l2: V(23, -26, 33) };
  const f = (names, col) => s.fan(names.split(' ').map((k) => P[k]), col, M);
  f('crown f2 f1', C.fur); f('crown brow f2', C.hi); f('f1 b3 tmp', C.mid); f('f1 f2 b3', C.fur); f('f2 b2 b3', C.hi); f('f2 b1 b2', C.hi); f('brow b1 f2', C.fur); f('brow n0 b1', C.hi);
  f('b1 e1 b2', C.dark); f('b2 e1 e2', C.dark); f('b2 e2 b3', C.dark); f('tmp b3 c1', C.low); f('b3 e2 c1', C.mid); f('e2 cm c1', C.fur); f('c1 u2 u1', C.low); f('c1 cm u2', C.mid); f('u2 jaw u3', C.low); f('u2 cm jaw', C.mid); f('e1 cm e2', C.fur);
  f('n0 e1 b1', C.mid); f('n0 n1 e1', C.mid); f('n1 mz e1', C.mid); f('e1 mz cm', C.fur); f('cm mz l2', C.mid); f('cm l2 jaw', C.low); f('n0 t0 t1 n1', C.hi); f('n1 t1 mz', C.hi); f('t1 l1 mz', C.hi); f('t0 l0 l1 t1', C.fur); f('mz l1 l2', C.fur);
  s.fan([V(0, 1, 56), V(0, -5, 64), V(8.5, -4, 61), V(9, 1, 55)], C.lid, M); s.fan([V(0, -5, 64), V(0, -14, 62), V(5, -12.5, 61), V(8.5, -4, 61)], C.nose, M); // the nose
  s.fan([V(0, -14, 40), V(0, -52, 20), V(26, -44, 6), V(34, -30, 4), V(20, -20, 32)], C.gum, M); // inside the mouth
  { const top = [V(0, -41, 41), V(11, -40, 38), V(20, -36, 24), V(32, -31, 4)], low = [V(0, -52, 34), V(12, -51, 30), V(25, -45, 14), V(38, -36, -6)]; for (let i = 0; i < 3; i++) s.fan([top[i], low[i], low[i + 1], top[i + 1]], [C.fur, C.mid, C.low][i], M); s.fan([V(0, -52, 34), V(0, -57, 20), V(16, -55, 14), V(12, -51, 30)], C.low, M); }
  const fang = (x, y, z, w, len) => s.spike([V(x - w, y, z), V(x, y, z + w), V(x + w, y, z)], V(x - w * 0.15, y + len, z + 1), C.tooth, M); fang(12.5, -18.5, 50, 4, -17); fang(5.4, -17, 54, 2.6, -6); fang(9.6, -41, 38, 3.4, 13); fang(3, -42, 40, 2.6, 5);
  { const m = V(33, 40, -9), ring = (r, z, dy = 0) => Array.from({ length: 7 }, (_, i) => { const a = -0.75 + i / 6 * 3.5; return V(m.x + Math.cos(a) * r, m.y + dy + Math.sin(a) * r, z); }), out = ring(14, -14), lip = ring(12, -3), pit = ring(6.5, -7, -1); for (const [A, B, c] of [[out, lip, C.mid], [lip, pit, C.fur]]) for (let i = 0; i < 6; i++) { s.tri(A[i], A[i + 1], B[i + 1], c, M); s.tri(A[i], B[i + 1], B[i], c, M); } s.fan(pit, C.dark, M); s.fan([lip[0], pit[0], pit[6], lip[6]], C.fur, M); } // ears
  for (const [a, b, tip] of [[V(44, 30, -16), V(48, 14, -16), V(57, 9, -20)], [V(47, 16, -16), V(52, -2, -16), V(62, -13, -20)], [V(50, 0, -16), V(50, -18, -16), V(60, -31, -20)], [V(48, -16, -16), V(42, -34, -16), V(53, -47, -20)], [V(42, -30, -16), V(28, -46, -14), V(36, -60, -20)], [V(30, -44, -14), V(10, -54, -10), V(15, -66, -18)]]) s.tri(a, b, tip, C.ruff, M); s.fan([V(0, 30, -18), V(44, 30, -17), V(52, 0, -17), V(48, -20, -17), V(28, -46, -16), V(0, -56, -14)], C.ruff, M); // the ruff behind
  const g = new THREE.Group(); g.add(new THREE.Mesh(s.geometry(), metal(hot ? 0.25 : 0.3)));
  const eyes = new Pile().fan([V(11, 4.4, 29.5), V(26, 8.6, 20), V(23, 12.4, 25.5), V(12, 8, 32)], lit ? color(0xfff6cf) : color(0x20242c), true); g.add(new THREE.Mesh(eyes.geometry(), lit ? new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }) : metal(0.6)));
  return g;
}

// --- the warning of a spell ------------------------------------------------------------------------
// Cut from red glass like her hearts: a badge shaped like the runes with the witch's star in it, and a chevron that turns round it to say which way. Drawn 260 units wide. The pale rim outside the dark one keeps red apart from red wood.
export function warning(star, px) {
  const make = (draw) => { const c = document.createElement('canvas'), q = c.getContext('2d'); c.width = c.height = px; q.scale(px / 260, px / 260); q.translate(130, 130); q.lineJoin = 'round'; draw(q); return c; };
  const path = (q, pts) => { q.beginPath(); pts.forEach(([x, y]) => q.lineTo(x, y)); q.closePath(); }, fill = (q, pts, color) => { path(q, pts); q.fillStyle = q.strokeStyle = color; q.fill(); q.lineWidth = 0.6; q.stroke(); };
  const rims = (q, pts) => { for (const [wide, color] of [[21, '#dff4ff'], [13, '#0b1428']]) { path(q, pts); q.lineWidth = wide; q.strokeStyle = color; q.stroke(); } };
  // Every edge slopes up to a flat top. Its color goes by how far it leans toward the light, up and to the left, and each slope is two facets.
  const cut = (q, out, top, flat) => { out.forEach((a, i) => { const k = (i + 1) % out.length, b = out[k], n = [b[1] - a[1], a[0] - b[0]], l = (n[0] * -0.5 + n[1] * -0.86) / Math.hypot(...n), tone = (d) => { const t = Math.max(-1, Math.min(1, l + d)); return t > 0 ? `rgb(255 ${46 + 120 * t} ${58 + 100 * t})` : `rgb(${255 + 105 * t} ${36 + 30 * t} ${52 + 28 * t})`; }; fill(q, [a, b, top[k]], tone(0.12)); fill(q, [a, top[k], top[i]], tone(-0.12)); }); if (flat) fill(q, top, flat); };
  const ring = (r) => Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) * Math.PI / 4; return [Math.cos(a) * r, Math.sin(a) * r]; }), glint = (q, pts) => { path(q, pts); q.fillStyle = '#fff6f2'; q.fill(); };
  const badge = make((q) => { rims(q, ring(56)); cut(q, ring(56), ring(47), '#ff2a3e'); fill(q, ring(43), '#0b1428'); q.drawImage(star, -50, -50, 100, 100); glint(q, [[-40, -31], [-31, -40], [-22, -43.5], [-24, -40], [-30, -37], [-37, -30]]); });
  const chevron = make((q) => { const o = [[0, -121], [64, -73], [64, -37], [0, -78], [-64, -37], [-64, -73]], t = [[0, -110], [56, -68], [56, -51], [0, -87], [-56, -51], [-56, -68]]; rims(q, o); cut(q, o, t); fill(q, [t[0], t[1], t[2], t[3]], '#ff2238'); fill(q, [t[0], t[3], t[4], t[5]], '#ff3f4e'); glint(q, [[-9, -111], [-30, -95], [-28, -92], [-8, -107]]); });
  return { badge, chevron };
}

// --- taking the pictures ---------------------------------------------------------------------------
export const ARC = Array.from({ length: 6 }, (_, i) => -66 + 26.4 * i); // where each rune stands over him, in degrees from the top (style.css)
// Draws everything once. Gives canvases: `heart` (the jewel alone), `empty` (its setting), `runes` [{ dark, lit, part }], where `part` is the sign alone, and for the bear `cold`, `hot`,
// `light` (what each rune throws on him), `eyes` (lit, with their glow), `aura` (the red glow behind him) and `shade` (a dark one, so he stands out from the snow). `warn` is the warning of a witch's spell: { badge, chevron }.
export function pictures(size = 2) {
  const canvas = document.createElement('canvas'), r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), sky = new THREE.HemisphereLight(0xc4d6ff, 0x39425e, 1.7), sun = new THREE.DirectionalLight(0xfff0dc, 2.6); r.setClearColor(0, 0); sun.position.set(-0.6, 0.9, 0.9); scene.add(sky, sun);
  // `half` is how much the picture shows from its middle to its edge, in the thing's own units.
  const take = (things, half, px) => { r.setPixelRatio(1); r.setSize(px, px, false); const far = half * 7; cam.fov = Math.atan(half / far) * 360 / Math.PI; cam.near = far * 0.3; cam.far = far * 2; cam.position.set(0, 0, far); cam.updateProjectionMatrix(); const g = new THREE.Group(); g.add(...things); scene.add(g); r.render(scene, cam); scene.remove(g); const out = document.createElement('canvas'); out.width = out.height = px; out.getContext('2d').drawImage(canvas, 0, 0); return out; };
  const mesh = (g, m) => new THREE.Mesh(g, m), S = Math.round(64 * size), D = Math.round(168 * size), gem = jewel(), set = mesh(setting(), metal(0.5)), order = (m, n) => { m.renderOrder = n; return m; }, heart = take([order(mesh(gem, GLASS(true)), 1), order(mesh(gem, GLASS(false)), 2)], 19, S), empty = take([set], 19, S);
  { const q = heart.getContext('2d'), k = S / 38, at = (x, y) => [(19 + x) * k, (19 - y) * k]; for (const [pts, a] of [[[[-9.6, 5.4], [-8.6, 8], [-5.6, 9.6], [-4.4, 8.9], [-7.2, 7.3], [-8.4, 5]], 0.95], [[[-9.4, 3.6], [-8.3, 3.4], [-8, 2], [-9.1, 2.2]], 0.8]]) { q.beginPath(); pts.forEach((p) => q.lineTo(...at(...p))); q.fillStyle = `rgba(255, 246, 240, ${a})`; q.fill(); } } // one small, crisp glint, so it reads as glass at its real size
  const runes = RUNES.map((_, i) => { const disc = stone(), mark = sign(i), dark = take([disc, mark], 0.1, S); mark.material.color.set(0xd9fbff); const glow = new THREE.PointLight(0x35cfff, 0.03, 0, 2); glow.position.set(0, 0, 0.1); const lit = take([disc, mark, glow], 0.1, S), part = take([mark], 0.1, S), q = lit.getContext('2d'); q.shadowColor = '#2fc8ff'; for (const wide of [0.16, 0.07]) { q.shadowBlur = S * wide; q.drawImage(part, 0, 0); } return { dark, lit, part }; }); // the lit sign glows on its stone
  const head = (hot, lit) => { const g = bear(hot, lit); g.position.set(0, 9, 0); g.rotation.x = 0.1; return g; }, gray = head(false), red = head(true), half = 84, all = { heart, empty, runes, half, cold: take([gray], half, D), hot: take([red], half, D) };
  const glow = (from, layers) => { const out = document.createElement('canvas'), q = out.getContext('2d'); out.width = out.height = D; for (const [color, wide] of layers) { q.shadowColor = color; q.shadowBlur = wide * size; q.drawImage(from, 0, 0); } return out; };
  all.shade = glow(all.cold, [['#0b1424', 5], ['#0b1424', 2.5]]); all.aura = glow(all.hot, [['#ff2a10', 34], ['#ff3b1f', 16], ['#ff5a30', 7]]);
  const awake = head(true, true); awake.children[0].material.colorWrite = false; const lit = take([awake], half, D); all.eyes = glow(lit, [['#ff8a1a', 22], ['#ff9a1e', 12], ['#ffc02e', 7], ['#ffc02e', 7], ['#ffe08a', 3]]);
  { const s = star(); s.rotation.set(0.25, 0.35, 0.2); all.warn = warning(take([s], 0.92, D), D); } // a witch's spell is coming
  sky.visible = sun.visible = false; all.light = ARC.map((a) => { const l = new THREE.PointLight(0x2fc4ff, 1300, 0, 2); l.position.set(96 * Math.sin(a * Math.PI / 180), 96 * Math.cos(a * Math.PI / 180), -4); return take([gray, l], half, D); });
  r.dispose(); r.forceContextLoss(); return all;
}
