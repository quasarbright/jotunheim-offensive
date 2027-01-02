// What's drawn over the game as small solid things: her hearts as red glass, the runes off her belt, and the warning of a witch's spell.
// They're real models, but only while the game loads: each one is drawn once and kept as a picture (`pictures`). After that the page
// only swaps pictures, so they cost nothing while you play.
import { THREE, V } from '../math.js';
import { RUNES } from '../runes.js';
import { stone, sign, LIT } from './runes.js';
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
const GLASS = () => new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: 'varying vec3 vP; varying vec3 vV; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; p = viewMatrix * p; vV = p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: `varying vec3 vP; varying vec3 vV;
    void main() { vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); if (n.z < 0.0) n = -n; float r = length(vP.xy - vec2(0.0, 0.6)) / 13.0;
    float k = fract(sin(dot(floor(n * 9.0 + 0.5), vec3(12.99, 78.23, 37.7))) * 4375.5); // you look through the front, and every facet at the back sends its own share of light forward
      vec3 c = mix(vec3(0.20, 0.001, 0.010), vec3(0.95, 0.03, 0.03), 0.12 + 0.88 * k * k); c += vec3(1.0, 0.16, 0.05) * exp(-r * r * 3.0) * (0.35 + 0.65 * k); gl_FragColor = vec4(c, 1.0);
      gl_FragColor.rgb = pow(clamp(gl_FragColor.rgb, 0.0, 1.0), vec3(1.0 / 1.9)); }` });
// Its setting: the same bronze as her belt. Empty, you see the dark inside.
function setting() {
  const s = new Pile(), bronze = color(0xd99a45), dark = color(0x7c4f22), pit = color(0x141b2b), wall = color(0x232d45); s.band(grown(1.27, -3), grown(1.25, 0.8), dark); s.band(grown(1.25, 0.8), grown(1.12, 2.2), bronze); s.band(grown(1.12, 2.2), grown(1.0, 0.4), dark); s.band(grown(1.0, 0.4), grown(0.8, -10), wall); const f = grown(0.8, -10); for (let i = 0; i < f.length; i++) s.tri(V(0, 0.8, -10.6), f[i], f[(i + 1) % f.length], pit); return s.geometry();
}

// --- the warning of a spell ------------------------------------------------------------------------
// The witch's star of ice, and a chevron cut from red glass like her hearts that turns round it to say which way. Drawn 260 units wide. The pale rim outside the dark one keeps red apart from red wood.
export function warning(star, px) {
  const make = (draw) => { const c = document.createElement('canvas'), q = c.getContext('2d'); c.width = c.height = px; q.scale(px / 260, px / 260); q.translate(130, 130); q.lineJoin = 'round'; draw(q); return c; };
  const path = (q, pts) => { q.beginPath(); pts.forEach(([x, y]) => q.lineTo(x, y)); q.closePath(); }, fill = (q, pts, color) => { path(q, pts); q.fillStyle = q.strokeStyle = color; q.fill(); q.lineWidth = 0.6; q.stroke(); };
  const rims = (q, pts) => { for (const [wide, color] of [[17, '#dff4ff'], [11, '#0b1428']]) { path(q, pts); q.lineWidth = wide; q.strokeStyle = color; q.stroke(); } };
  // Every edge slopes up to a flat top. Its color goes by how far it leans toward the light, up and to the left, and each slope is two facets.
  const cut = (q, out, top, flat) => { out.forEach((a, i) => { const k = (i + 1) % out.length, b = out[k], n = [b[1] - a[1], a[0] - b[0]], l = (n[0] * -0.5 + n[1] * -0.86) / Math.hypot(...n), tone = (d) => { const t = Math.max(-1, Math.min(1, l + d)); return t > 0 ? `rgb(255 ${46 + 120 * t} ${58 + 100 * t})` : `rgb(${255 + 105 * t} ${36 + 30 * t} ${52 + 28 * t})`; }; fill(q, [a, b, top[k]], tone(0.12)); fill(q, [a, top[k], top[i]], tone(-0.12)); }); if (flat) fill(q, top, flat); };
  const ice = make((q) => { const dark = document.createElement('canvas'), d = dark.getContext('2d'); dark.width = dark.height = star.width; d.drawImage(star, 0, 0); d.globalCompositeOperation = 'source-in'; d.fillStyle = '#0b1428'; d.fillRect(0, 0, dark.width, dark.height); for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; q.drawImage(dark, -52 + Math.cos(a) * 6, -52 + Math.sin(a) * 6, 104, 104); } q.drawImage(star, -52, -52, 104, 104); }); // a dark edge all round, so it shows on snow
  const chevron = make((q) => { const o = [[0, -100], [44, -67], [44, -43], [0, -72], [-44, -43], [-44, -67]], t = [[0, -91], [38, -62.5], [38, -53], [0, -79], [-38, -53], [-38, -62.5]], glint = [[-6, -92], [-21, -81], [-19, -78.5], [-5, -89]]; rims(q, o); cut(q, o, t); fill(q, [t[0], t[1], t[2], t[3]], '#ff2238'); fill(q, [t[0], t[3], t[4], t[5]], '#ff3f4e'); path(q, glint); q.fillStyle = '#fff6f2'; q.fill(); });
  // The point of the valkyrie's spear, on the slant: two long facets a side.
  const spear = make((q) => { q.rotate(Math.PI / 4); const o = [[0, -58], [17, -16], [8, 2], [5, 56], [-5, 56], [-8, 2], [-17, -16]]; rims(q, o); fill(q, [o[2], o[3], o[4], o[5]], '#4f86b4'); fill(q, [o[0], o[1], o[2], [0, 2]], '#7fc4ee'); fill(q, [o[0], [0, 2], o[5], o[6]], '#e2f6ff'); });
  // The winter sun's icicles: three in a fan, points out. Their own sign, since it's a whole wave and not one star.
  const shards = make((q) => { for (const [turn, k] of [[-0.62, 0.84], [0.62, 0.84], [0, 1]]) { q.save(); q.translate(0, 46); q.rotate(turn); q.scale(k, k); const o = [[0, -104], [14, -30], [9, 0], [-9, 0], [-14, -30]]; rims(q, o); fill(q, [o[0], o[1], o[2], [0, 0]], '#5f9fd0'); fill(q, [o[0], [0, 0], o[3], o[4]], '#d3effc'); q.restore(); } });
  // The lump of ice a warrior throws: no star and no point, a rough block with snow on top.
  const ball = make((q) => { q.scale(0.88, 0.88); const o = [[-30, -24], [2, -40], [34, -22], [40, 8], [17, 33], [-22, 36], [-41, 6]], c = [-9, -6], d = [15, -1]; rims(q, o); fill(q, [o[1], o[2], d, c], '#a9def5'); fill(q, [o[2], o[3], d], '#5fb4e6'); fill(q, [o[3], o[4], d], '#3f86bd'); fill(q, [o[4], o[5], c, d], '#4a9ad4'); fill(q, [o[5], o[6], c], '#86cbee'); fill(q, [o[6], o[0], c], '#b9e6f8'); fill(q, [o[0], o[1], c], '#ffffff'); fill(q, [o[0], o[1], o[2], [20, -19], [3, -22], [-14, -12]], '#ffffff'); });
  return { star: ice, chevron, spear, shards, ball };
}

// --- taking the pictures ---------------------------------------------------------------------------
// Draws everything once. Gives canvases: `heart` (the jewel alone), `empty` (its setting), `runes` [{ dark, lit, part }], where `part` is the sign alone. `warn` is the warning of a witch's spell: { star, chevron }.
export function pictures(size = 2) {
  const canvas = document.createElement('canvas'), r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), sky = new THREE.HemisphereLight(0xc4d6ff, 0x39425e, 1.7), sun = new THREE.DirectionalLight(0xfff0dc, 2.6); r.setClearColor(0, 0); sun.position.set(-0.6, 0.9, 0.9); scene.add(sky, sun);
  // `half` is how much the picture shows from its middle to its edge, in the thing's own units.
  const take = (things, half, px) => { r.setPixelRatio(1); r.setSize(px, px, false); const far = half * 7; cam.fov = Math.atan(half / far) * 360 / Math.PI; cam.near = far * 0.3; cam.far = far * 2; cam.position.set(0, 0, far); cam.updateProjectionMatrix(); const g = new THREE.Group(); g.add(...things); scene.add(g); r.render(scene, cam); scene.remove(g); const out = document.createElement('canvas'); out.width = out.height = px; out.getContext('2d').drawImage(canvas, 0, 0); return out; };
  const mesh = (g, m) => new THREE.Mesh(g, m), S = Math.round(64 * size), D = Math.round(252 * size), gem = jewel(), set = mesh(setting(), metal(0.5)), heart = take([mesh(gem, GLASS())], 19, S), empty = take([set], 19, S);
  { const q = heart.getContext('2d'), k = S / 38, at = (x, y) => [(19 + x) * k, (19 - y) * k]; for (const [pts, a] of [[[[-9.6, 5.4], [-8.6, 8], [-5.6, 9.6], [-4.4, 8.9], [-7.2, 7.3], [-8.4, 5]], 0.95], [[[-9.4, 3.6], [-8.3, 3.4], [-8, 2], [-9.1, 2.2]], 0.8]]) { q.beginPath(); pts.forEach((p) => q.lineTo(...at(...p))); q.fillStyle = `rgba(255, 246, 240, ${a})`; q.fill(); } } // one small, crisp glint, so it reads as glass at its real size
  // The belt as it looks in the game: a dark stone in an orange ring you see a little from below, and on a lit one only the sign shines, with its light close round it. Mike: "the runes in the hud don't look exactly like on your belt".
  const day = new THREE.HemisphereLight(0xe6e8ff, 0x7f86b4, 2.7), top = new THREE.DirectionalLight(0xffead2, 1.5); top.position.set(-0.45, 0.8, 0.6); sky.visible = sun.visible = false; scene.add(day, top);
  const runes = RUNES.map((_, i) => { const disc = stone(), mark = sign(i); disc.rotation.x = mark.rotation.x = -0.3; mark.position.applyAxisAngle(V(1, 0, 0), -0.3); const dark = take([disc, mark], 0.092, S); mark.material.color.copy(LIT); const part = take([mark], 0.092, S), lit = take([disc], 0.092, S), q = lit.getContext('2d'); q.globalCompositeOperation = 'source-atop'; q.shadowColor = '#22c8ff'; for (const wide of [0.2, 0.08]) { q.shadowBlur = S * wide; q.drawImage(part, 0, 0); } q.shadowBlur = 0; q.drawImage(part, 0, 0); return { dark, lit, part }; });
  const all = { heart, empty, runes };
  { const s = star(); s.rotation.set(0.25, 0.35, 0.2); all.warn = warning(take([s], 0.92, D), D); } // a witch's spell is coming
  r.dispose(); r.forceContextLoss(); return all;
}
// The pictures are taken once, while the game loads. `whenDrawn` hands them over, now or as soon as they're there.
let kept = null, waiting = [];
export const whenDrawn = (f) => { if (kept) f(kept); else waiting.push(f); };
export function drawDisplay() { if (kept) return; try { kept = pictures(Math.min(3, Math.max(1.5, (globalThis.devicePixelRatio || 1) * (innerWidth >= 1800 ? 1.5 : 1)))); } catch (e) { return console.error(e); } waiting.forEach((f) => f(kept)); waiting = []; }
