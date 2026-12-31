// What's drawn over the game as small solid things: her hearts as red glass, the runes off her belt, and the warning of a witch's spell.
// They're real models, but only while the game loads: each one is drawn once and kept as a picture (`pictures`). After that the page
// only swaps pictures, so they cost nothing while you play.
import { THREE, V } from '../math.js';
import { RUNES } from '../runes.js';
import { stone, sign, glow, LIT } from './runes.js';
import { star } from './witch.js';

const color = (h) => new THREE.Color(h);
// A pile of flat triangles, each with its own color.
class Pile {
  constructor() { this.at = []; this.col = []; }
  tri(a, b, c, col) { for (const p of [a, b, c]) { this.at.push(p.x, p.y, p.z); this.col.push(col.r, col.g, col.b); } return this; }
  // A band between two loops of points.
  band(A, B, col, closed = true) { const n = A.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const k = (i + 1) % n, c = typeof col === 'function' ? col(i) : col; this.tri(A[i], A[k], B[k], c); this.tri(A[i], B[k], B[i], c); } return this; }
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
// Draws everything once. Gives canvases: `heart` (the jewel alone), `empty` (its setting), `runes` [{ dark, lit, part }], where `part` is the sign alone. `warn` is the warning of a witch's spell: { badge, chevron }.
export function pictures(size = 2) {
  const canvas = document.createElement('canvas'), r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), sky = new THREE.HemisphereLight(0xc4d6ff, 0x39425e, 1.7), sun = new THREE.DirectionalLight(0xfff0dc, 2.6); r.setClearColor(0, 0); sun.position.set(-0.6, 0.9, 0.9); scene.add(sky, sun);
  // `half` is how much the picture shows from its middle to its edge, in the thing's own units.
  const take = (things, half, px) => { r.setPixelRatio(1); r.setSize(px, px, false); const far = half * 7; cam.fov = Math.atan(half / far) * 360 / Math.PI; cam.near = far * 0.3; cam.far = far * 2; cam.position.set(0, 0, far); cam.updateProjectionMatrix(); const g = new THREE.Group(); g.add(...things); scene.add(g); r.render(scene, cam); scene.remove(g); const out = document.createElement('canvas'); out.width = out.height = px; out.getContext('2d').drawImage(canvas, 0, 0); return out; };
  const mesh = (g, m) => new THREE.Mesh(g, m), S = Math.round(64 * size), D = Math.round(168 * size), gem = jewel(), set = mesh(setting(), metal(0.5)), order = (m, n) => { m.renderOrder = n; return m; }, heart = take([order(mesh(gem, GLASS(true)), 1), order(mesh(gem, GLASS(false)), 2)], 19, S), empty = take([set], 19, S);
  { const q = heart.getContext('2d'), k = S / 38, at = (x, y) => [(19 + x) * k, (19 - y) * k]; for (const [pts, a] of [[[[-9.6, 5.4], [-8.6, 8], [-5.6, 9.6], [-4.4, 8.9], [-7.2, 7.3], [-8.4, 5]], 0.95], [[[-9.4, 3.6], [-8.3, 3.4], [-8, 2], [-9.1, 2.2]], 0.8]]) { q.beginPath(); pts.forEach((p) => q.lineTo(...at(...p))); q.fillStyle = `rgba(255, 246, 240, ${a})`; q.fill(); } } // one small, crisp glint, so it reads as glass at its real size
  // The belt as it looks in the game: full light on the front of the stone, and on a lit one a soft light over the stone, none outside its ring. Mike: "the runes in the hud don't look exactly like on your belt".
  const day = new THREE.HemisphereLight(0xfff2ea, 0xe8d8e6, 3.7), top = new THREE.DirectionalLight(0xfff0e0, 1.1); top.position.set(-0.3, 1, 0.45); sky.visible = sun.visible = false; scene.add(day, top);
  const runes = RUNES.map((_, i) => { const disc = stone(), mark = sign(i), dark = take([disc, mark], 0.092, S), light = new THREE.Mesh(glow(), new THREE.MeshBasicMaterial({ color: LIT, vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending })); light.position.z = 0.05; light.scale.setScalar(0.13); mark.material.color.copy(LIT); const lit = take([disc, mark, light], 0.092, S), q = lit.getContext('2d'); q.globalCompositeOperation = 'destination-in'; q.drawImage(dark, 0, 0); return { dark, lit, part: take([mark], 0.092, S) }; });
  const all = { heart, empty, runes };
  { const s = star(); s.rotation.set(0.25, 0.35, 0.2); all.warn = warning(take([s], 0.92, D), D); } // a witch's spell is coming
  r.dispose(); r.forceContextLoss(); return all;
}
// The pictures are taken once, while the game loads. `whenDrawn` hands them over, now or as soon as they're there.
let kept = null, waiting = [];
export const whenDrawn = (f) => { if (kept) f(kept); else waiting.push(f); };
export function drawDisplay() { if (kept) return; try { kept = pictures(Math.min(3, Math.max(1.5, (globalThis.devicePixelRatio || 1) * (innerWidth >= 1800 ? 1.5 : 1)))); } catch (e) { return console.error(e); } waiting.forEach((f) => f(kept)); waiting = []; }
