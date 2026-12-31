// The picture behind the death screen: night has come, and your run is painted on one of the town's runestones, with
// your axes, hook and rope lying in front of it. It cuts straight here. Only light colors change, so nothing in the
// town has to be built again.
import { V, THREE, clamp01 } from './math.js';
import { Game } from './game.js';
import { TICK } from './config.js';
import { NEW } from './art/look.js';
import { openShape } from './art/hook.js';

// Every place is [right, up, toward you] from the foot of the stone, as you face it.
export const SHOT = {
  stone: 0, side: 1,
  eye: [-0.2, 3.1, 11.2], to: [0, 3.35, 0], fov: 46,
  axes: [[-2.45, 1.85, 2.6, -0.6, 0.5, 0.25]], grow: 2.5, // where her left one sticks in the snow, how it leans, and how much bigger than life
  hook: [1.75, 0.72, 4.1, 0.3, 1.15, 0], hookSize: 1.9,
  drift: [0.5, 1.7], // the snow against the stone's foot: how high, and how far it runs toward you
  tall: { // a tall window sees less snow, so there it banks up higher and the hook lies on it, close in, with its rope in a loose coil
    drift: [0.95, 3.6], hook: [1.05, 0.42, 2.0, 0.42, 1.0, 0], hookSize: 1.25, // this hook's height is above the snow
    rope: [[0.35, 1.95], [-0.1, 2.35], [-0.75, 2.45], [-1.3, 2.1], [-1.15, 1.6], [-0.5, 1.45], [0.0, 1.75], [-0.25, 2.2], [-0.85, 2.25], [-1.1, 1.9], [-0.8, 1.6], [-0.35, 1.7]],
  },
  rope: [[0.75, 3.55], [0.2, 3.7], [-0.35, 4.1], [0.1, 4.5], [0.75, 4.25], [0.5, 3.75], [-0.3, 3.5], [-1.2, 3.8], [-1.9, 4.4], [-2.8, 4.35], [-2.7, 3.7], [-1.8, 3.6], [-1.5, 4.1], [-2.2, 4.65], [-3.3, 4.6], [-4.2, 4.1], [-4.6, 3.4], [-3.9, 2.8], [-3.2, 2.6], [-2.6, 2.1]], // from the hook to the foot of an axe
};
const NIGHT = { sun: 0xa9c4ff, power: 1.6, fill: 0.75, sky: 0x5b6f9c, fog: [25, 260] }, SIZE = [3.4, 7.6], DOT = 260, PAINT = NEW === null ? '#ffa06a' : '#86dcff', SNOW = 0.5, TALL = 1.05, WORDS = [1.85, 5.6]; // WORDS: how high on the stone the tally starts and ends

// The front of the stone, in the moonlight and by a fire somewhere near, with the tally on it. With `lit` it's only
// what shines by itself, so it reads at night. Each entry is [label, value, a smaller line under it or ''].
const EDGE = [[-1.5, 0], [1.6, 0], [1.7, 4.4], [1.1, 6.9], [-0.3, 7.6], [-1.4, 5.9], [-1.7, 3]], inset = (x, y) => EDGE.map(([u, v]) => [u * x, 3.7 + (v - 3.7) * y]); // the stone's own outline, from src/art/town.js
function paint(rows, lit) {
  const cv = document.createElement('canvas'); [cv.width, cv.height] = SIZE.map((m) => m * DOT); const g = cv.getContext('2d'), mid = cv.width / 2, at = ([u, v]) => [mid + u * DOT, (SIZE[1] - v) * DOT];
  const fill = (points, color) => { g.fillStyle = color; g.beginPath(); for (const q of points) g.lineTo(...at(q)); g.fill(); };
  const warm = g.createLinearGradient(...at([-1.7, 5]), ...at([1.9, 1])); warm.addColorStop(0, lit ? '#2b2a33' : '#9a96a3'); warm.addColorStop(1, lit ? '#6a4a40' : '#b5a49c');
  fill(EDGE, warm); fill([EDGE[4], EDGE[5], EDGE[6], [-1.25, 3.2], [-1.05, 5.6]], '#ffffff14'); fill([EDGE[1], EDGE[2], [1.35, 4.3], [1.3, 0]], '#00000030'); // two chipped edges
  fill(inset(0.74, 0.76), lit ? '#9c2c17' : '#c8402a'); fill(inset(0.6216, 0.6688), lit ? '#2e2a36' : '#5a5462');
  g.textAlign = 'center';
  // The score, then giants and time side by side, then the best kill, the fastest one and the longest streak if there were any.
  const [score, giants, time, ...best] = rows, few = !best.length; let y = few ? 470 : best.some((b) => b[2].includes('\n')) ? 385 : 425, x = mid; const gold = (l) => l.startsWith('New') ? '#ffd257' : PAINT, line = () => { g.fillStyle = PAINT; g.fillRect(mid - 200, y + 225, 400, 9); };
  const put = ([label, value, note], big, wide = 400) => { const say = (t, size, font) => { g.font = `${font === 'Cut' ? 400 : 700} ${size}px ${font}`; g.fillText(t, x, y + 230, wide); }; g.fillStyle = gold(label); say(label, 62, 'Barlow'); y += big * 0.86; const [n, unit] = value.split(' '); if (unit) { g.font = `400 ${big}px Cut`; const w = g.measureText(n).width; g.font = '700 62px Barlow'; const u = g.measureText(unit).width, at = x; x = at - (u + 14) / 2; say(n, big, 'Cut'); x = at + (w + 14) / 2; say(unit, 62, 'Barlow'); x = at; } else say(value, big, 'Cut'); // the carved letters have no small ones
    if (note) for (const line of note.split('\n')) { y += 62; g.fillStyle = PAINT; say(line, 58, 'Barlow'); } };
  put(score, 160, 370); y += 32; line(); y += 74; const row = y; x = mid - 112; put(giants, 120, 185); y = row; x = mid + 112; put(time, 120, 185); x = mid; if (!few) { y += 34; line(); } 
  const parts = ([label, value]) => { const [n, unit] = value.split(' '); return [[label, '700', 50, 'Barlow'], [n, '400', 78, 'Cut'], ...(unit && unit !== 'kills' ? [[unit, '700', 50, 'Barlow']] : [])]; }, font = ([, bold, px, face], k) => { g.font = `${bold} ${px * k}px ${face}`; }, wide = (b, k = 1) => parts(b).reduce((w, q) => { font(q, k); return w + g.measureText(q[0]).width + 16; }, -16);
  best.forEach((b, i) => { if (best.length < 3 || !i) { y += 72; put(b, 112); return; }
    // All three: the last two are a line each.
    y += i === 1 ? 104 : 88; const k = Math.min(1, ...best.slice(1).map((b) => 475 / wide(b))), bits = parts(b); let at = mid - wide(b, k) / 2; g.fillStyle = gold(b[0]); g.textAlign = 'left'; for (const q of bits) { font(q, k); g.fillText(q[0], at, y + 230); at += g.measureText(q[0]).width + 16; } g.textAlign = 'center'; });
  return cv;
}
const texture = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// How high the drift is at a place: lumpy, highest against the stone, running out under the snow all round.
const bank = (x, z, [high, far]) => { const near = Math.max(0, 1 - Math.max(0, z - 0.5) / far), side = Math.max(0, 1 - (x / 4.2) ** 2); return SNOW - 0.08 + high * near * side * (0.82 + 0.18 * Math.sin(x * 2.1 + 0.6) + 0.1 * Math.sin(x * 3.7 + z * 2.3)); };

export class EndScene {
  constructor(city) { this.stones = city.extras.filter((c) => c.kind === 'stone'); this.city = city; }
  at([u, y, v]) { const c = this.stones[SHOT.stone], s = SHOT.side; return V(c.x, y, c.z).addScaledVector(c.ax, u * s).addScaledVector(c.az, v * s); }
  // `rows` is what the stone says, as [label, value, note].
  enter(view, rows) {
    this.leave(); this.time = 0; const s = SHOT, c = this.stones[s.stone], turn = Math.atan2(c.az.x * s.side, c.az.z * s.side), game = this.game = new Game(this.city, { seed: 3, giants: false }); view.reset();
    game.giants = []; game.events.length = 0; game.player.reset(this.at([0, 2, 30])); game.over = { how: 'eaten', time: 0 };
    const { scene, sun } = view, fill = scene.children.find((o) => o.isHemisphereLight), sky = scene.children.find((o) => o.isGroup && o.renderOrder === -1).children.map((m) => m.material), fog = scene.fog;
    const was = { sun: sun.color.clone(), power: sun.intensity, fill: fill.intensity, fog: fog.color.clone(), near: fog.near, far: fog.far };
    sun.color.set(NIGHT.sun); sun.intensity = NIGHT.power; fill.intensity = NIGHT.fill; for (const m of sky) m.color.set(NIGHT.sky); fog.color.set(NIGHT.sky).multiplyScalar(0.8); [fog.near, fog.far] = NIGHT.fog;
    const things = new THREE.Group(), lit = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x3a2114 }); things.position.copy(this.at([0, 0, 0])); things.rotation.y = turn; scene.add(things);
    const put = (m, [x, y, z, a, b, c], size) => { m.castShadow = true; m.position.set(x, y, z); m.quaternion.setFromEuler(new THREE.Euler(a, b, c, 'YXZ')); m.scale.setScalar(size); things.add(m); return m; };
    const claw = openShape().clone().rotateY(Math.PI).translate(0, 0, -0.4); // her right arm's axe, open, lying where it fell
    s.axes.forEach((a, i) => put(new THREE.Mesh(view.player.blades[i].geometry, lit), a, s.grow));
    const cord = new THREE.MeshLambertMaterial({ color: 0xc8322b, emissive: 0x4a0f0c, flatShading: true }), snow = new THREE.MeshLambertMaterial({ color: 0xf1f5ff, flatShading: true }), shapes = [];
    this.sets = [s, s.tall].map((t, tall) => {
      const set = new THREE.Group(), top = (x, z) => bank(x, z, t.drift), hook = put(new THREE.Mesh(claw, lit), t.hook, t.hookSize); if (tall) hook.position.y += top(t.hook[0], t.hook[2]); hook.updateMatrix();
      const ring = V(0, 0, -0.44).applyMatrix4(hook.matrix), line = new THREE.CatmullRomCurve3([ring, ...t.rope.map(([x, z], i) => V(x, Math.max(SNOW, top(x, z)) + (tall ? 0.03 + i * 0.006 : i % 3 === 1 ? 0.05 : 0), z))]);
      const rope = new THREE.Mesh(new THREE.TubeGeometry(line, 260, 0.034, 5), cord), g = new THREE.PlaneGeometry(9, 5, 14, 9).rotateX(-Math.PI / 2).translate(0, 0, 2.5), p = g.attributes.position; rope.castShadow = true;
      for (let i = 0; i < p.count; i++) p.setY(i, top(p.getX(i), p.getZ(i))); const heap = new THREE.Mesh(g, snow); heap.receiveShadow = true; set.add(hook, rope, heap); shapes.push(rope.geometry, g); things.add(set); return set;
    });
    const tally = texture(paint(rows)), glow = texture(paint(rows, true)), face = new THREE.MeshLambertMaterial({ map: tally, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 0.85, transparent: NEW === null, userData: { tally: true } }), slab = new THREE.Mesh(new THREE.PlaneGeometry(...SIZE), face);
    slab.position.set(0, SIZE[1] / 2, c.d / 2 * (1 - SIZE[1] / 2 * 0.03) + 0.06); slab.rotation.x = -0.0195; slab.receiveShadow = true; things.add(slab);
    this.undo = () => { sun.color.copy(was.sun); sun.intensity = was.power; fill.intensity = was.fill; for (const m of sky) m.color.set(0xffffff); fog.color.copy(was.fog); fog.near = was.near; fog.far = was.far; scene.remove(things); for (const m of [lit, cord, face, tally, glow, slab.geometry, snow, claw, ...shapes]) m.dispose(); view.camera.clearViewOffset(); view.reset(); };
  }
  leave() { if (this.undo) this.undo(); this.undo = null; }
  frame(view, dt, calm = false) { if (!calm) this.time += Math.min(dt, 0.1); view.update(this.game, this, 1, dt); }
  // Stands in for the chase camera, creeping in slowly.
  get position() { return this.at(SHOT.eye); }
  get look() { return this.at(SHOT.to).sub(this.position).normalize(); }
  apply(c) {
    const a = c.aspect, k = 1 - Math.exp(-this.time * 0.12), to = this.at(SHOT.to); let x = 0.5 + Math.min(0.2, a * 0.13), y = 0.47;
    c.position.copy(this.position).addScaledVector(this.look, k * 0.35); c.fov = SHOT.fov;
    if (this.sets) this.sets.forEach((set, i) => { set.visible = !!i === a < TALL; });
    if (a < TALL || innerHeight < 420) { // a tall window: step in until the tally fills the gap between the words and the buttons. A phone on its side: until it fills the height
      const flat = a >= TALL, low = flat ? WORDS[0] : 0.55, top = flat ? 0.02 : document.getElementById('overTitle').getBoundingClientRect().bottom / innerHeight, foot = flat ? 1 : document.getElementById('again').getBoundingClientRect().top / innerHeight, room = Math.max(0.2, foot - top - 0.03), eye = 9;
      to.copy(this.at([0, (low + WORDS[1]) / 2, 0.65])); c.position.copy(this.at([0, 2.9, 0.65 + eye - k * 0.2])); c.fov = 2 * Math.atan(Math.min((WORDS[1] - low) / room, 14) / 2 / eye) * 180 / Math.PI; x = flat ? 0.72 : 0.5; y = (top + foot) / 2;
    }
    c.lookAt(to); c.setViewOffset(a, 1, (0.5 - x) * a, 0.5 - y, a, 1); c.updateMatrixWorld(); // the middle of the stone goes to x, y in the window
  }
}
