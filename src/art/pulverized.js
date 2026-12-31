// The kill above Shattered. He bursts like Shattered does, every piece of him turns white and glows as it flies, and then his head and the biggest two go off one after another in a white star, a shock wave, splinters of light and
// snow smoke that's gone again before the next giant. The rest cool down to ice again.
import { THREE, V, clamp01 } from '../math.js';
import { RANK } from '../config.js';

// How white the pieces are, `t` seconds after he burst.
export const whiten = (t) => { const u = clamp01(t / RANK.fuse), k = 1 - clamp01((t / RANK.fuse - 1.3) / 1); return { frost: 2 * clamp01(u * 4) * k, lit: 1 + 2.4 * u * u * k }; };
// The blue light round a white piece, so it stands out in front of snow. It always faces you, and grows as the piece heats up.
const DISC = new THREE.CircleGeometry(1, 24), LIGHT = new THREE.MeshBasicMaterial({ userData: { shine: true }, color: 0x3a86c4, vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
DISC.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: DISC.attributes.position.count }, (_, i) => Array(3).fill(i ? 0 : 1)).flat(), 3));
export function halo(o, eye) {
  if (!o.halo) { o.halo = new THREE.Mesh(DISC, LIGHT); o.halo.renderOrder = 4; o.g.add(o.halo); }
  const u = clamp01(o.age / o.pop); o.halo.scale.setScalar(Math.max(0.01, (0.9 + o.r * 1.6) * u ** 0.7 * (1 + 0.5 * u ** 6))); o.halo.lookAt(eye); o.g.scale.setScalar(1 + 0.35 * Math.max(0, (u - 0.75) / 0.25) ** 2); /* it swells just before it goes */
}
// What is in the air from the pieces going off. `POP` is how hard they do.
const POP = RANK.pop;
const flashes = [], late = [], sparks = []; let streaks = null, glare = 0;
const ink = (color, additive) => new THREE.MeshBasicMaterial({ userData: { shine: true }, color, vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
// Three shapes of light: a hot white star with blue at its points, a shock wave, and its light on the snow. The star and the wave are painted over what's behind them, not added to it, or they'd be lost in front of snow.
const rgba = (g, f) => { const at = g.attributes.position, c = []; for (let i = 0; i < at.count; i++) c.push(...f(Math.hypot(at.getX(i), at.getY(i)), i)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); return g; };
const STAR = (() => { const pts = [], n = 18; for (let i = 0; i < n; i++) { const a = [0, 1].map((k) => (i + k) / n * Math.PI * 2), r = (k) => ((i + k) % 2 ? 0.5 : i % 4 < 2 ? 1 : 0.78); pts.push(0, 0, 0, Math.cos(a[0]) * r(0), Math.sin(a[0]) * r(0), 0, Math.cos(a[1]) * r(1), Math.sin(a[1]) * r(1), 0); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); return rgba(g, (d) => (d < 0.01 ? [0.95, 1, 1, 1] : d < 0.6 ? [0.3, 0.72, 1, 1] : [0.03, 0.34, 0.95, 0.95])); })();
const WAVE = rgba(new THREE.RingGeometry(0.72, 1, 36, 2), (d) => (d > 0.99 ? [0.55, 0.85, 1, 1] : d > 0.8 ? [0.05, 0.42, 0.95, 0.85] : [0.1, 0.45, 1, 0]));
const POOL = rgba(new THREE.CircleGeometry(1, 24), (d) => [0.12, 0.42, 1, d < 0.5 ? 0.75 : 0]);
const KINDS = { star: { g: STAR, time: 0.12, size: (u) => 0.55 + 0.45 * Math.sqrt(u), fade: (u) => 1 - u ** 4 }, wave: { g: WAVE, time: 0.3, size: (u) => 0.12 + 0.88 * (1 - (1 - u) ** 2.4), fade: (u) => (1 - u) ** 0.8 }, pool: { g: POOL, time: 0.35, size: () => 1, fade: (u) => (1 - u) ** 1.6 } };
function flash(scene, kind, at, size) { const m = new THREE.Mesh(KINDS[kind].g, ink(0xffffff, false)); m.position.copy(at); m.renderOrder = kind === 'star' ? 7 : 5; if (kind === 'pool') { m.position.y = 0.12; m.rotation.x = -Math.PI / 2; } scene.add(m); flashes.push({ m, kind, size, t: 0, turn: Math.random() * 6 }); }
// Splinters of light, thrown well past the smoke.
const MOST = 700, WHITE = new THREE.Color(0xf2fbff), BLUE = new THREE.Color(0x1f8dff);
function throwSparks(scene, at, on, n, fast, big) {
  if (!streaks || streaks.parent !== scene) { streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ userData: { shine: true }, fog: false }), MOST); streaks.frustumCulled = false; streaks.count = 0; scene.add(streaks); }
  for (let i = 0; i < n && sparks.length < MOST; i++) { const v = V(Math.random() - 0.5, Math.random() - 0.4, Math.random() - 0.5).normalize(), k = 0.45 + 0.55 * Math.random(); sparks.push({ p: at.clone().addScaledVector(v, 0.3), v: v.multiplyScalar(fast * k).add(on), t: 0, life: 0.28 + 0.34 * Math.random(), w: (0.06 + 0.08 * Math.random()) * big }); }
}
export const glareNow = () => glare; // how much of the light of it falls on the town, 0 to 1
export function flicker(dt, eye) {
  glare *= Math.exp(-9 * dt); if (glare < 0.01) glare = 0;
  for (let i = late.length - 1; i >= 0; i--) if ((late[i].left -= dt) <= 0) late.splice(i, 1)[0].go();
  for (let i = flashes.length - 1; i >= 0; i--) { const f = flashes[i], K = KINDS[f.kind], u = (f.t += dt) / K.time; if (u >= 1) { f.m.removeFromParent(); f.m.material.dispose(); flashes.splice(i, 1); continue; } f.m.scale.setScalar(f.size * K.size(u)); f.m.material.opacity = K.fade(u); if (f.kind !== 'pool') { f.m.lookAt(eye); f.m.rotateZ(f.turn); } }
  if (!streaks) return; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), Z = V(0, 0, 1); let n = 0;
  for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; if ((s.t += dt) >= s.life) { sparks.splice(i, 1); continue; } const u = s.t / s.life; s.v.multiplyScalar(Math.exp(-2.2 * dt)); s.v.y -= 16 * dt; s.p.addScaledVector(s.v, dt); const fast = s.v.length(); q.setFromUnitVectors(Z, s.v.clone().divideScalar(fast || 1)); const w = s.w * (1 - u) ** 0.8 * Math.min(1, fast / 12, s.p.distanceTo(eye) / 22); m.compose(s.p, q, V(w, w, fast * 0.06 + 0.01)); streaks.setMatrixAt(n, m); streaks.setColorAt(n++, c.copy(WHITE).lerp(BLUE, clamp01(u * 1.6))); }
  streaks.count = n; if (n) { streaks.instanceMatrix.needsUpdate = true; streaks.instanceColor.needsUpdate = true; }
}
// A white piece `r` big blows up: a hard flash, a shock wave, splinters of light and ice thrown well past it, light on the snow, and only then smoke. The small ones only flash and
// throw a few, so a whole giant of them doesn't slow the game down. `w.onPop` hears of each big one.
export function smoke(w, at, v, r) {
  const on = v.clone().multiplyScalar(0.35), jit = () => V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), big = Math.min(2.4, 0.7 + r), whole = r > 0.55, K = POP * (w.few < 1 ? 0.5 : 1), wide = 1 + 0.45 * (POP - 1);
  flash(w.scene, 'star', at, (whole ? 1.9 + big * 1.3 : 1.1) * wide); throwSparks(w.scene, at, on, Math.round((whole ? 36 : 10) * K), (whole ? 46 : 30) * wide, wide * (0.7 + big * 0.3));
  if (whole) { flash(w.scene, 'wave', at, (3.6 + big * 2.2) * wide); if (at.y < 9) flash(w.scene, 'pool', at, (4 + big * 2) * wide); glare = Math.min(1, glare + 0.3 * POP * w.few); if (w.onPop) w.onPop(at, big, POP); }
  for (let i = 0; i < (whole ? 14 : 5) * K; i++) w.chip(at, jit().multiplyScalar((24 + Math.random() * 26) * wide).add(on), (0.14 + Math.random() * 0.24) * wide, { color: i % 3 ? 0x7fd0ff : 0xf4faff, life: 0.7 + Math.random() * 0.5 });
  late.push({ left: 0.07, go: () => { const p = at.clone().addScaledVector(on, 0.07); for (let i = 0; i < 7 * w.few; i++) w.puffs.add(p.clone().addScaledVector(jit(), big * 0.4), jit().multiplyScalar((9 + Math.random() * 14) * big ** 0.5).add(on), { size: 0.35 * big, grow: big * (0.55 + Math.random() * 0.5), life: 0.34 + Math.random() * 0.36, color: i % 3 ? 0xffffff : 0xeaf4fc, alpha: 0.85, puff: true, drag: 6 }); } });
}
