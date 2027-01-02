// Draws a game: town, giants, player, cables, runes, blade trails and dust.
import { Boards } from './art/boards.js';
import { Gust } from './art/gust.js';
import { THREE, V, UP, clamp01, dir, flat, lerp, rng } from './math.js';
const smooth = (u) => { const t = clamp01(u); return t * t * (3 - 2 * t); };
import { Hook, HUB, Sparks } from './art/hook.js';
import { seat, seated } from './art/stick.js';
import { buildTown } from './art/town.js';
import { GiantArt } from './art/giant.js';
import { ROCK, StoneArt } from './art/stone.js';
import { BeliArt } from './art/beli.js';
import { StarerArt, Stare, Blast, Flare } from './art/starer.js';
import { DrummerArt } from './art/drummer.js';
import { BallArt } from './art/iceball.js';
import { PowersArt } from './art/powers.js';
import { ballOf, throwing } from './throw.js';
import { Ward, Wave } from './art/ward.js';
import { DRUM, reach } from './drummer.js';
import { HexArt, IceBlock } from './art/hex.js';
import { WolfArt } from './art/wolf-art.js';
import { RiderArt } from './art/rider.js';
import { BigHexArt } from './art/bighex.js';
import { SisterArt } from './art/smallhex.js';
import { Remains } from './art/remains.js';
import { Rubble, HER } from './art/rubble.js';
import { PlayerArt } from './art/player.js';
import { YmirArt } from './art/ymir.js';
import { Timber } from './art/timber.js';
import { onFoot } from './player.js';
import { Wounds, Snowfall } from './art/effects.js';
import { Burrow } from './art/burrow.js';
import { EAT } from './giant.js';
import { BELI, CHOP, GIANT, TICK, HANDS, HOOK, RANK, STARE, SWINGS, WOLF } from './config.js';
import { ARMOR } from './art/armor.js';
import { closestOnSegment } from './world.js';
import { Snow, LooseSnow, Clods, stoodIn, DEEP, ROOF_DEEP } from './art/snow.js';
import { inTurn } from './art/witch.js';
import { setBeat, SUN, LIGHT, addLights, NEW, shown } from './art/look.js';
import { follow, WIDE } from './art/sunlit.js';
import { Storybook } from './art/storybook.js';
import { Kicks } from './art/runes.js';
import { Fire, BURN } from './art/fire.js';
import { Storm } from './art/storm.js';
import { glareNow } from './art/pulverized.js';

const SKY = LIGHT.haze;

// Shades each face by how far up it points, so a puff reads as a solid little shape.
function facets(g) {
  const n = g.attributes.position.count, c = new Float32Array(n * 3), p = g.attributes.position;
  for (let i = 0; i < n; i += 3) { const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3; for (let k = 0; k < 3; k++) c.set([0.9 + y * 0.12, 0.92 + y * 0.1, 0.95 + y * 0.06], (i + k) * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}

// Low poly puffs: steam, frost, dust and blood all come from one pool.
class Puffs {
  constructor(scene, n = 420) {
    this.n = n; this.i = 0; this.list = Array.from({ length: n }, () => ({ life: 0 }));
    this.mesh = new THREE.InstancedMesh(facets(new THREE.IcosahedronGeometry(1, 0)), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), n);
    this.fade = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); this.mesh.geometry.setAttribute('fade', this.fade);
    this.mesh.material.onBeforeCompile = (s) => { s.vertexShader = 'attribute float fade; varying float vFade;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFade = fade;'); s.fragmentShader = 'varying float vFade;\n' + s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a *= vFade;'); };
    this.mesh.frustumCulled = false; this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); scene.add(this.mesh); this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.c = new THREE.Color();
  }
  add(p, v, { size = 0.3, grow = 1, life = 0.6, color = 0xffffff, alpha = 0.8, drop = 0, drag = 2, puff = false }) { const o = this.list[this.i = (this.i + 1) % this.n]; Object.assign(o, { p: p.clone(), v: v.clone(), size, grow, life, max: life, color, alpha, drop, drag, puff, spin: Math.random() * 6 }); }
  update(dt, eye) {
    this.list.forEach((o, i) => {
      if (o.life > 0) { o.life -= dt; o.v.multiplyScalar(Math.exp(-o.drag * dt)); o.v.y -= o.drop * dt; o.p.addScaledVector(o.v, dt); if (o.p.y < 0.05) { o.p.y = 0.05; o.v.set(0, 0, 0); } }
      const t = o.life > 0 ? 1 - o.life / o.max : 1, near = o.life > 0 ? clamp01((o.p.distanceTo(eye) - 1.5) / 6) : 1, s = o.life <= 0 ? 0 : Math.min(o.p.distanceTo(eye) * 0.075, near * (o.puff ? (o.size + o.grow * Math.min(1, t * 4)) * (1 - t) ** 0.7 : o.size + o.grow * t)); // small enough on screen never to hide the view
      this.q.setFromAxisAngle(V(0.6, 0.8, 0), (o.spin || 0) + t); this.m.compose(o.p || V(), this.q, V(s, s, s)); this.mesh.setMatrixAt(i, this.m); this.fade.array[i] = o.life > 0 ? (o.puff ? o.alpha : o.alpha * (1 - t)) : 0; if (o.color !== undefined) this.mesh.setColorAt(i, this.c.set(o.color));
    });
    this.mesh.instanceMatrix.needsUpdate = this.fade.needsUpdate = this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { this.list.forEach((o) => { o.life = 0; }); }
}

// Loose powder snow: soft, see-through and white, with no edges. It hangs low, thins and is gone, so the pressed snow under it is what you notice.
class Wisps {
  constructor(scene, n = 160) {
    this.n = n; this.i = 0; this.list = Array.from({ length: n }, () => ({ life: 0, p: V() })); const g = new THREE.BufferGeometry(); this.at = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.look = new THREE.BufferAttribute(new Float32Array(n * 2), 2); g.setAttribute('position', this.at); g.setAttribute('look', this.look);
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
      vertexShader: 'attribute vec2 look; varying float vA; void main() { vA = look.y; vec4 m = modelViewMatrix * vec4(position, 1.0); float far = max(-m.z, 0.1); gl_Position = projectionMatrix * m; vec4 near = projectionMatrix * vec4(m.xy, m.z + min(look.x, far * 0.5), 1.0); gl_Position.z = near.z / near.w * gl_Position.w; float s = look.x * projectionMatrix[1][1] / far * 700.0; gl_PointSize = min(s, 260.0); vA *= smoothstep(1.5, 4.0, far); }', // drawn as if a little nearer, so the ground never cuts it in a line
      fragmentShader: 'varying float vA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0, a = max(0.0, 1.0 - r); gl_FragColor = vec4(1.0, 1.0, 1.0, vA * a * a * (3.0 - 2.0 * a)); }' })); this.points.frustumCulled = false; scene.add(this.points);
  }
  add(p, v, { size = 0.4, grow = 0.6, life = 0.7, alpha = 0.2 } = {}) { Object.assign(this.list[this.i = (this.i + 1) % this.n], { p: p.clone(), v: v.clone(), size, grow, life, max: life, alpha }); }
  // A low breath of powder round a spot, `r` meters wide.
  round(at, n, r, alpha = 0.16) { for (let i = 0; i < n; i++) { const a = (i + Math.random()) / n * 6.28, c = Math.cos(a), s = Math.sin(a); this.add(V(at.x + c * r * 0.4, at.y + 0.15, at.z + s * r * 0.4), V(c * r * 1.6, 0.25, s * r * 1.6), { size: 0.3 * r, grow: 0.7 * r, life: 0.5 + Math.random() * 0.4, alpha }); } }
  update(dt) {
    this.list.forEach((o, i) => { if (o.life > 0) { o.life -= dt; o.v.multiplyScalar(Math.exp(-2.5 * dt)); o.p.addScaledVector(o.v, dt); } const t = o.life > 0 ? 1 - o.life / o.max : 1; this.at.setXYZ(i, o.p.x, o.p.y, o.p.z); this.look.setXY(i, o.life > 0 ? o.size + o.grow * t : 0, o.life > 0 ? o.alpha * Math.min(1, t * 6) * (1 - t) ** 1.3 : 0); });
    this.at.needsUpdate = this.look.needsUpdate = true;
  }
  clear() { this.list.forEach((o) => { o.life = 0; }); }
}

// The slash: a solid crescent swept by the blade, smooth along its edge and thinning to nothing at the tail.
const TRAIL = SWINGS.gold ? { axe: [0xff7a1f, 0xffb52e], air: [0xffd21f, 0xffe95c] } : { axe: [0xffffff, 0xffffff], air: [0xffffff, 0xffffff] }; // what the axes leave behind, and the wider sweep that shows how far a slash reaches
class Ribbon {
  constructor(scene, n, color, life, moon = false, smooth = 4) {
    this.n = n * smooth; this.smooth = smooth; this.life = life; this.moon = moon; this.points = []; this.geo = new THREE.BufferGeometry(); this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 6), 3));
    const idx = []; for (let i = 0; i < this.n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })); this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  // A `moon` comes to a point at both ends, for a wide one that would look like a wedge while it's young.
  // `carry` is how far you moved since the last frame: the crescent travels with you, so it keeps its shape at any speed.
  update(dt, a, b, carry) {
    for (const p of this.points) { p.age += dt; p.a.add(carry); p.b.add(carry); } this.points = this.points.filter((p) => p.age < this.life);
    if (a) this.points.unshift({ a: a.clone(), b: b.clone(), age: 0 });
    const q = this.points, last = q.length - 1, P = this.geo.attributes.position; this.mesh.visible = last > 0; if (last < 1) return;
    const at = (k, u, key) => { const g = (i) => q[Math.min(last, Math.max(0, i))][key], [p0, p1, p2, p3] = [g(k - 1), g(k), g(k + 1), g(k + 2)], v = V(); for (const c of ['x', 'y', 'z']) v[c] = 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u * u + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * u ** 3); return v; };
    for (let i = 0; i < this.n; i++) { const x = Math.min(last, i / this.smooth), k = Math.min(last - 1, Math.floor(x)), u = x - k, old = clamp01(lerp(q[k].age, q[k + 1].age, u) / this.life), out = at(k, u, 'b'), inn = at(k, u, 'a').lerp(out, this.moon ? Math.max(old ** 0.8, Math.abs(2 * x / last - 1) ** 1.8) : Math.max(old, x / last) ** 0.8); P.setXYZ(i * 2, inn.x, inn.y, inn.z); P.setXYZ(i * 2 + 1, out.x, out.y, out.z); }
    P.needsUpdate = true;
  }
}

// Two directions square to this one, and to each other.
const WOOD = [0xe8bd84, 0xc98d56, 0x8a5a36], BRIGHT = [new THREE.Color(1.3, 1.34, 1.4), new THREE.Color(1, 1.1, 1.25)];
// Whether the browser draws without the graphics card, which makes any 3D game crawl.
export const drawsInSoftware = (gl) => { const more = gl.getExtension('WEBGL_debug_renderer_info'); return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(`${gl.getParameter(gl.RENDERER)} ${more ? gl.getParameter(more.UNMASKED_RENDERER_WEBGL) : ''}`); };
const BEAST = { lies: 1.6 }; // how long a dead wolf lies there before he goes to pieces
// Out of sight: `r` and `up` are a ball round a giant and how high its middle is, `big` one round somebody who flies, `slack` how near the edge of the picture counts as in it (m), and `every` how often a giant still moves (s). Those who fly always move: their spells can be in the picture when they aren't.
const HID = { r: 12, up: 8, big: 16, slack: 8, every: 0.07 };
export class View {
  constructor(canvas, city, { quality = 1 } = {}) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: NEW === null, powerPreference: 'high-performance' }); this.software = drawsInSoftware(this.renderer.getContext());
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; this.quality = quality;
    this.scene = new THREE.Scene(); this.scene.updateMatrixWorld = function (force) { for (const o of this.children) if ((o.visible || o.isGroup && !o.asleep) && o.matrixWorldAutoUpdate) o.updateMatrixWorld(force); }; /* not the thousand spare chips, drops and rings that wait unseen: each works out its place on the frame it's shown */ this.camera = new THREE.PerspectiveCamera(60, 1, 0.2, 1100); this.scene.fog = new THREE.Fog(SKY, 60, 900); this.scene.background = new THREE.Color(SKY);
    this.sun = addLights(this.scene).sun; this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.12;
    const c = this.sun.shadow.camera; c.left = c.bottom = -WIDE / 2; c.right = c.top = WIDE / 2; c.near = 1; c.far = 330; 
    const town = this.town = buildTown(city), boards = this.boards = new Boards(town); this.scene.add(sky(), town); this.snow = new Snow(this.renderer, this.scene, town.userData.snow); this.loose = new LooseSnow(town.userData.loose); this.player = Object.assign(new PlayerArt(this.scene), { boards }); this.burrows = []; this.giants = new Map(); this.lump = new BallArt(this.scene); this.puffs = new Puffs(this.scene); this.wisps = new Wisps(this.scene); this.wounds = new Wounds(this.scene, this.puffs, this.wisps); this.timber = new Timber(this.scene, town.getObjectByName('pines'), city.pines, this.wounds, this.puffs, this.snow); this.trails = TRAIL.axe.map((c) => new Ribbon(this.scene, 26, c, 0.15)); this.air = TRAIL.air.map((c) => new Ribbon(this.scene, 30, c, 0.24, true)); for (const a of this.air) a.mesh.material.opacity = 0.85;
    this.powers = new PowersArt(this.scene, Ribbon, this.puffs); this.gust = new Gust(this.scene); this.sparks = new Sparks(this.scene); this.cables = [0].map(() => { const g = new THREE.CylinderGeometry(1, 1, 1, 5, 14, true).translate(0, 0.5, 0); g.userData = { base: g.attributes.position.array.slice() }; const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xc8321e })); m.frustumCulled = false; this.scene.add(m); return { m, hook: new Hook(this.scene) }; });
    const knocks = { roll: (a, b, r) => this.snow.stamp(a, b, r * 0.6, 0.35), tap: (at, hard, r) => { if (r > 0.15 && at.y < 1.4) this.wounds.snow(at.clone().setY(Math.max(0.3, at.y - r)), 2, 0.25 + r); if (this.player.raven.onSound) this.player.raven.onSound({ type: 'icetap', point: at.clone(), hard, big: r }); } }; this.rubble = new Rubble(this.scene, knocks); this.heap = new Rubble(this.scene, knocks, 170); // what's left of her, and of the witches
    this.kicks = new Kicks(this.scene, this.puffs, this.wounds); this.fire = new Fire(this.scene); this.clods = new Clods(this.scene); this.storm = new Storm(this.scene); this.scratch = [null, null]; this.snowfall = new Snowfall(this.scene); if (NEW !== null) { this.look = new Storybook(this); this.fire.glow = true; } stoodIn(town.userData.stand);
  }
  resize(w, h, ratio) { this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  // Fewer pieces and no flash, for people who want it calmer.
  set calm(on) { this.still = this.player.still = on; this.wounds.few = on ? 0.3 : 1; }
  reset() { this.player.raven.reset(); this.sweep(); this.snow.clear(); this.loose.clear(); this.timber.clear(); for (const a of this.giants.values()) a.dispose(); this.giants.clear(); for (const b of this.burrows) b.dispose(); this.burrows = []; }
  // Everything that's only in the air for a moment.
  sweep() { for (const s of this.lights ? this.lights.values() : []) s.dispose(); this.lights = null; for (const b of this.blasts || []) b.dispose(); this.blasts = null; this.lump.hide(); this.powers.hide(); this.storm.clear(); this.sparks.clear(); this.kicks.clear(); this.clods.clear(); this.fire.clear(); this.puffs.clear(); this.wisps.clear(); this.wounds.clear(); this.rubble.clear(); this.heap?.clear(); [...this.trails, ...this.air].forEach((t) => { t.points = []; }); this.eater = this.bitten = this.scene3 = this.fallen = this.trod = this.spot = null; }
  // Jumps to another moment of a run, for a replay: what's lying about is worked out from how the giants stand. Tracks in the snow stay. `holes` are the ones giants climbed out of, as [giant, seconds since].
  moment(game, holes = []) {
    this.sweep(); for (const [t, a] of this.giants) if (!game.giants.includes(t) || a.rank || a.bitten && !t.chipped) { a.dispose(); this.giants.delete(t); }
    for (const t of game.giants) { if (!this.giants.has(t)) this.giants.set(t, this.drawn(t)); const a = this.giants.get(t); a.ward.on = t.warding || 0; a.halos.dim = 1 - a.ward.on; a.update(t, 1, 0); a.ward.update(t, 0); if (t.beast) { a.broken = t.dead && (WOLF.oneHit || t.deadFor > BEAST.lies); continue; } if (t.dead) { a.die(t.rank || 'iced', t, this.camera.position); a.broken = t.king ? t.deadFor > BELI.stands : t.perched || t.rank === 'shattered' || t.rank === 'pulverized' ? t.deadFor > 0.22 : t.rank !== 'melted' && !!t.thud; } }
    for (const b of this.burrows) b.dispose(); this.burrows = holes.map(([t, age]) => Object.assign(new Burrow(this.scene, t), { giant: game.giants.find((q) => q.id === t.id) || t, age })).filter((b) => b.stays || b.dispose());
  }
  drawn(t) { const a = this.modeled(t); a.ward = new Ward(a.group, t.aloft || t.beast ? 3 : t.rides ? 5 : 6.5 * (t.size || 1)); return a; }
  modeled(t) { return t.king ? new BeliArt(this.scene, t) : t.drummer ? new DrummerArt(this.scene, t.id) : t.grand ? Object.assign(new BigHexArt(this.scene, t.guise), { eye: this.camera.position }) : t.rides ? Object.assign(new RiderArt(this.scene), { eye: this.camera.position }) : t.beast ? new WolfArt(this.scene) : t.aloft ? Object.assign(t.magic ? new SisterArt(this.scene, t.guise) : new HexArt(this.scene), { eye: this.camera.position }) : t.perched ? new StarerArt(this.scene, t.id) : t.stone ? new StoneArt(this.scene, t.id, t.look) : new GiantArt(this.scene, t.kind ?? t.id, t.warrior); }
  // Every laser giant's light. Where the beam lands, the snow and ice fly.
  stares(game, alpha, dt) {
    const all = this.lights ||= new Map(); for (const [t, s] of all) if (!game.giants.includes(t)) { s.dispose(); all.delete(t); this.sentBack?.get(t)?.dispose(); this.sentBack?.delete(t); }
    for (const t of game.giants) { if (!t.perched || t.aloft || t.grand) continue; let s = all.get(t); if (!s) all.set(t, s = new Stare(this.scene)); const art = this.giants.get(t), on = !t.dead && !!art && !!t.end, eye = on && art.pupil, her = this.player.group.position; const at = t.endAt(alpha); let struck = null; if (on && !t.back && !game.player.dead) { const way = at.clone().sub(eye), long = way.length(), far = her.clone().sub(eye).dot(way.normalize()); if (far > 1 && far < long && eye.clone().addScaledVector(way, far).distanceTo(her) < 0.6) struck = eye.clone().addScaledVector(way, far - 0.4); } /* on her, sparks fly off her and it goes on through. Mike: "Lasers should also go through you too" */ s.update(dt, on ? art.pupil : t.pos, on ? at : t.pos, on ? t.aim * (1 - 0.75 * (t.slip || 0)) : 0, on ? t.fire : 0, t.back || t.caught && t.caught.met ? 0.16 : struck ? 0.4 : 1, t.back ? 0.45 : 1, on ? t.brew : 0, on ? eye.distanceTo(this.camera.position) : 60);
      if (t.back) { const b = this.sentBack ||= new Map(); let q = b.get(t); if (!q) b.set(t, q = new Stare(this.scene)); const from = t.back.from.clone(); q.update(dt, from.addScaledVector(dir(t.back.to.clone().sub(from)), 1.7), t.back.to, 0, clamp01(t.back.left / 0.2), 1, 0.36); } else if (this.sentBack?.has(t)) { this.sentBack.get(t).dispose(); this.sentBack.delete(t); }
      if (on && !t.back && t.fire > 0.5 && Math.random() < dt * 40 * (this.wounds.few ?? 1)) { const up = V(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5); if (struck) this.wounds.chip(struck, up.clone().multiplyScalar(20), 0.1 + Math.random() * 0.12); this.wounds.chip(at.clone(), up.multiplyScalar(26), 0.25 + Math.random() * 0.3); this.puffs.add(at.clone(), up.clone().multiplyScalar(0.35), { size: 0.6, grow: 2.2, life: 0.9, color: 0xeaf6ff, alpha: 0.6, puff: true, drag: 1.5 }); } }
  }
  // The ice ball goes to pieces: big chunks of it that fly apart, drop, hop and lie there a while.
  chunks(at, v, fast, game, k = 1) {
    const few = this.wounds.few ?? 1, rnd = (a, b) => a + (b - a) * Math.random(), lumps = []; for (const [i, [n, lo, hi]] of [[7, 0.8, 1.3], [12, 0.4, 0.75], [16, 0.16, 0.35]].entries()) for (let j = 0; j < n * few; j++) { const d = V(rnd(-1, 1), rnd(-0.5, 1), rnd(-1, 1)); lumps.push({ p: at.clone().addScaledVector(d, 1.9), v: v.clone().multiplyScalar(rnd(0.6, 1.2)).addScaledVector(d, fast), r: rnd(lo, hi) * k, i, fall: 30, color: [0x4c9bcd, 0x2f74b2, 0xa6dbec, 0x3b86bf][j % 4], last: rnd(2.5, 4) }); } this.heap.add(game.world, lumps);
  }
  // A cut-off hand or foot breaks up in the air: heavy lumps of him that go on the way it flew, drop and scatter, like the witch's.
  limbBreak(at, v, r, game) {
    const w = this.wounds, few = w.few ?? 1, rnd = (a, b) => a + (b - a) * Math.random(), jit = () => V(rnd(-1, 1), rnd(-0.8, 1), rnd(-1, 1)), lumps = []; for (const [i, [n, lo, hi]] of [[7, 0.32, 0.5], [12, 0.18, 0.3], [14, 0.08, 0.16]].entries()) for (let k = 0; k < n * few; k++) lumps.push({ p: at.clone().addScaledVector(jit(), r * 0.7), v: v.clone().multiplyScalar(rnd(0.8, 1.2)).addScaledVector(jit(), 6.5), r: rnd(lo, hi) * Math.min(1.5, 0.45 + r * 0.5), i, fall: 30, color: [0xa9e2f8, 0x8fd0ee, 0xc9effc, 0x7cc3e6][k % 4], last: rnd(2, 3.5) });
    this.heap.add(game.world, lumps); for (let i = 0; i < 16 * few; i++) w.chip(at.clone().addScaledVector(jit(), r * 0.5), jit().multiplyScalar(12).add(v), rnd(0.1, 0.3), { life: 0.7 }); for (let i = 0; i < 6 * few; i++) w.puffs.add(at.clone().addScaledVector(jit(), r * 0.6), jit().multiplyScalar(5).addScaledVector(v, 0.4), { size: 0.3, grow: 1, life: 0.45, color: i % 2 ? 0xffffff : 0xd3e8f4, alpha: 0.6, puff: true, drag: 4 });
    if (this.player.raven.onSound) this.player.raven.onSound({ type: 'limbbreak', point: at.clone() });
  }
  // She comes apart: heavy lumps that fall, hop and roll, and a cloud of small stuff that's gone at once.
  hexBreak(pieces, at, how, e, game) {
    const w = this.wounds, p = game.player, few = w.few ?? 1, big = how === 'bolt' || ['shattered', 'pulverized', 'returned'].includes(e.rank), near = clamp01(1 - at.distanceTo(p.pos) / 90); this.heap.add(game.world, pieces.filter((_, i) => few >= 1 || i % 2));
    if (how !== 'crumble') { const along = how === 'sent' ? V() : p.vel.clone().multiplyScalar(0.6); for (let i = 0; i < 26 * few; i++) { const v = V(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.5).normalize().multiplyScalar(6 + 14 * Math.random()), s = 0.08 + 0.16 * Math.random(); w.ice.add(at.clone().addScaledVector(v, 0.05), v.add(along), { size: V(s, s * (1 + 1.6 * Math.random()), s * 0.7), life: 0.5 + 0.5 * Math.random(), color: [0xeefcff, 0x86dcff, 0xc4eefb][i % 3], spin: 9 }); } w.bloom(at, big ? 14 : 9, big ? 1.6 : 1.1); w.ring(at, big ? 14 : 9, 0.5); }
    if (how === 'sent') w.ring(at, 22, 0.6); if (!this.still) { this.nudge = { punch: { crumble: 0, cut: 3, bolt: 7, sent: 5 }[how] * near + (big ? 1 : 0), jolt: { crumble: 0.15, cut: 0.5, bolt: 0.9, sent: 1.1 }[how] * near }; }
    if (this.player.raven.onSound) this.player.raven.onSound({ type: 'hexbreak', how, big, point: at.clone() });
  }
  // How far apart two axes cut, across the way they swing, so both cuts show on what they hit. Mike: "kills with both weapons should have both cuts happen on the enemy". Swings that cross already make two.
  pair(p, sweep, cross) { return cross || !(p.cutHands[0] && p.cutHands[1]) ? null : V(0, 1, 0).addScaledVector(sweep, -sweep.y).normalize().multiplyScalar(0.55); }
  // Her magic: a burst of splinters where it breaks, the flash as it's sent back, and what's left of her.
  spellwork(e, game, sweep, cross, way) {
    const w = this.wounds, p = game.player, few = w.few ?? 1, art = e.giant && this.giants.get(e.giant), pair = this.pair(p, sweep, cross), burst = (at, n, speed, along = V(), size = 0.18, tones = [0xeefcff, 0x86dcff, 0xc4eefb]) => { for (let i = 0; i < n * few; i++) { const v = V(Math.random() - 0.5, Math.random() - 0.4, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random())), s = size * (0.5 + Math.random()); w.ice.add(at.clone().addScaledVector(v, 0.02), v.add(along), { size: V(s, s * (1 + 1.6 * Math.random()), s), life: 0.9 + Math.random() * 0.8, color: tones[i % tones.length], spin: 12 }); } };
    if (this.drumwork(e, game, sweep, cross, way, pair, art)) return true;
    if (e.type === 'spellbreak') { burst(e.point, 26, 11); w.bloom(e.point, 5, 0.7); w.ring(e.point, 4, 0.3); return true; }
    if (e.type === 'spellhit') { burst(e.point, 34, 12, p.vel.clone().multiplyScalar(0.8)); w.bloom(e.point, 6, 0.8); w.ring(e.point, 5, 0.35); return true; }
    if (e.type === 'scorched') { w.bloom(e.point, 6, 1); w.ring(e.point, 6, 0.3); burst(e.point, 14, 10); return true; }
    if (e.type === 'beam' && art) { const eye = art.pupil; this.muzzle(() => (e.giant.dead ? eye : art.pupil), dir((e.giant.end || p.pos).clone().sub(eye)), Math.max(1.5, Math.min(4.5, eye.distanceTo(this.camera.position) / 22)), STARE.fire); return true; } // from far off it's still plain where the light comes from
    if (e.type === 'beamback') { const way = dir(e.to.clone().sub(e.from)); this.muzzle(() => (game.player.dead ? e.from : game.player.pos).clone().addScaledVector(way, 1.7), way, 0.27, e.giant.back ? e.giant.back.left : 0.4); for (const at of e.hit ? [e.at, e.to] : [e.to]) { w.bloom(at, 9, 1.2); w.ring(at, 12, 0.4); burst(at, 20, 14); } return true; }
    if (e.type === 'parry') { burst(e.point, 24, 16, p.vel.clone().multiplyScalar(0.6)); if (!e.beam && !game.ball?.back) /* a pale ring would hide the block */ this.muzzle(() => e.point.clone(), e.way ? e.way.clone() : dir(e.point.clone().sub(p.pos)), 0.4); if (!e.beam) w.slice(e.point, sweep, 1.5, cross, pair); w.ring(e.point, 2.6, 0.3); if (!game.ball?.back) w.bloom(e.point, 2, 0.8); if (art) this.storm.bolt(() => this.player.tips[1], () => e.point.clone(), { life: 0.14, w: 0.03, bow: 0.4 }); return true; }
    // The valkyrie: a slash cuts her in two, and whatever she's riding, or only the horse from under her. The snow flies where she lands.
    const cleft = (what) => { if (!art || art.death || art.broken) return e.point; const at = art.split(e.giant, what, { sweep, eye: p.pos.clone().add(V(0, 0.3, 0)), along: p.vel.length() > 1 ? p.vel : V(0, 0, -1), vel: p.vel }); burst(at, 30, 16, p.vel.clone().multiplyScalar(0.8)); w.cut(at, way, { k: 0.9, chips: 22, chunks: 2, drops: 0, up: 2, speed: 18 }); w.slice(at, sweep, 7, cross, pair); w.ring(at, 8, 0.35); if (!this.still) this.nudge = { punch: 3, jolt: 0.5 }; return at; };
    if (e.type === 'unhorse') { cleft('horse'); return true; }
    if (e.type === 'battlecry') { const at = () => e.giant.point('eyes').clone(); w.bloom(at(), e.foot ? 6 : 12, e.foot ? 0.9 : 1.5); return true; } // her breath goes with it, all the way through
    if (e.type === 'thrown') { w.snow(e.point, 22, 1.8); return true; }
    if (e.type === 'speared') { burst(e.point, 26, 12, p.vel.clone().multiplyScalar(0.4)); w.bloom(e.point, 5, 0.8); w.ring(e.point, 4, 0.3); return true; }
    if (e.type === 'charge') { w.ring(e.giant.hand, e.foot ? 4 : 8, 0.4); if (e.foot) w.snow(e.giant.pos.clone(), 10, 1.2); return true; }
    // One of the dead gets up: he was in pieces a moment ago, and the last of the light goes off him.
    if (e.type === 'raise') { w.ring(e.point, 12, 0.6); w.snow(e.point.clone(), 14, 2); return true; }
    if (e.type === 'stirs') { w.ring(e.point, 11, 0.5); w.snow(e.point.clone().setY(0.5), 26, 3); for (let i = 0; i < 5; i++) w.cut(e.point.clone().add(V(Math.cos(i * 1.26) * 2.6, 0.8, Math.sin(i * 1.26) * 2.6)), UP, { k: 0.8, chips: 5, drops: 0, up: 3, speed: 9 }); return true; }
    if (e.type === 'raisestop' || e.type === 'shine') return true;
    if (e.type === 'volley') { w.bloom(e.point, 9, 0.9); w.ring(e.point, 14, 0.35); return true; }
    if (e.type === 'shinestop') { burst(e.point, 18, 9); return true; }
    if (e.type === 'shardbreak') { burst(e.point, e.hit ? 26 : 9, e.hit ? 12 : 9, V(), 0.26); if (e.hit) w.ring(e.point, 4, 0.3); return true; }
    if (e.type === 'clawready') { burst(e.point, 14, 7); return true; }
    if (e.type === 'claw') return true;
    if (e.type === 'graze') { w.snow(p.pos.clone().addScaledVector(dir(e.point.clone().sub(p.pos)), 0.9), 5, 0.4); return true; }
    if (e.type === 'dazzled') { const at = e.giant.point('neckSpot'); burst(at, 22, 13); w.bloom(at, 9, 1.1); w.ring(at, 9, 0.4); art?.roar(); return true; }
    // Her head comes off whole, like a giant's, and what's left of her drops into the street and breaks there.
    if (e.type === 'kill' && e.giant.grand) { const rank = e.rank === 'returned' ? 'shattered' : e.rank || 'iced', along = p.vel.clone().multiplyScalar(0.12); if (art && !art.death && !art.broken) { art.rank = e.rank; art.onBreak = (pieces, mid, kind) => this.hexBreak(pieces, mid, kind, e, game); w.behead(art.behead(sweep, along, e.giant), rank, way, p.vel); } w.slice(e.point, sweep, { melted: 3, iced: 6, shattered: 8, pulverized: 9 }[rank] || 3, cross, pair); w.cut(e.point, way, { k: 0.9, chips: 24, chunks: 2, drops: 0, up: 3, speed: 18 }); burst(e.point, 18, 12, p.vel.clone().multiplyScalar(0.5)); return true; }
    if (e.type === 'unraise') { const at = e.point.clone().setY(0.3); w.ring(at, 46, 0.55); w.ring(at, 26, 0.45); w.bloom(e.point, 16, 2); return true; }
    if (e.type === 'crumble') { const t = e.giant; if (art && !art.broken && !art.death) { art.rank = 'crumbled'; if (t.aloft || t.grand) { art.onBreak = (pieces, mid, kind) => this.hexBreak(pieces, mid, kind, e, game); const head = art.end('crumble', V(1, 0.2, 0), t.pos.clone().add(V(0, 2, 6)), V(0, -1, 0), t); if (t.grand) w.behead(head, 'killed', V(0, -1, 0), V()); } else if (t.beast) art.split(t, { sweep: V(1, 0.1, 0), eye: t.pos.clone().add(V(0, 3, 4)), along: V(0, 0, -1), vel: V(0, 2, 0), world: game.world }); else { art.broken = t.shattered = true; w.shatter(art.slabs(), t.pos, { out: 1.6, lift: 0.5, spin: 1.2 }); } } w.bloom(e.point, 8, 1); w.snow(t.pos, 30, 3.4); w.ring(t.pos, 12, 0.5); return true; } // straight down, like a heap let go of
    if (e.type === 'raised') { const at = e.at.clone(); w.bloom(e.point, 14, 1.4); w.ring(at, 16, 0.5); w.snow(at, 34, 3.4); if (!e.giant.perched && !e.giant.beast) for (const k of ['chest', 'pelvis', 'kneeL', 'kneeR', 'headTop']) { const q = e.giant.joints[k].clone(); w.cut(q, UP, { k: 1, chips: 7, drops: 0, up: 3, speed: 12 }); w.bloom(q, 8, 1.3); } /* a burst all over him hides the moment the heap turns into him */ for (const c of e.giant.capsules()) w.cut(c.a, UP, { k: 0.8, chips: 3, drops: 0, up: 5, speed: 9 }); return true; }
    if (e.type === 'kill' && e.giant.rides && !e.sent && !e.light) { if (art) art.rank = e.rank; cleft('all'); return true; }
    if (e.type === 'kill' && e.giant.aloft) {
      const at = e.giant.point('chest'), how = e.sent ? 'sent' : e.light ? 'crumble' : 'cut', fast = p.vel.length(), along = e.sent ? dir(at.clone().sub(p.pos)).multiplyScalar(13) : p.vel.clone().multiplyScalar({ crumble: 0.45, cut: 0.85 }[how]);
      if (art && !art.death && !art.broken) { art.rank = e.rank; art.onBreak = (pieces, mid, kind) => this.hexBreak(pieces, mid, kind, e, game); const head = art.end(how, sweep, p.pos.clone().add(V(0, 0.3, 0)), fast > 1 ? along : V(0, 0, -1), e.giant); if (head) w.slabs.add(head, along.clone().multiplyScalar(0.35).add(V(0, 8, 0)), 5, 5, { whole: true }); }
      if (how === 'sent') { burst(e.point, 34, 14); w.bloom(at, 12, 1.4); w.ring(at, 9, 0.4); return true; }
      if (how === 'crumble') { burst(e.point, 26, 9, along); w.slice(e.point, sweep, 3, cross, pair); return true; }
      burst(e.point, 26, 15, p.vel.clone().multiplyScalar(0.7)); w.slice(e.point, sweep, 7, cross, pair); w.ring(at, 8, 0.35);
      return true;
    }
    if (e.type === 'dead' && e.how === 'frozen') { const v = p.frozen && p.frozen.hit || p.vel, along = v.clone().multiplyScalar(0.7).setY(0), foot = e.point.clone().setY(e.point.y - 0.9); this.rubble.shatter(game.world, e.point, v, p.rot); burst(e.point, 16, 3.5, along, 0.12); w.snow(foot, 12, 1); w.bloom(e.point, 4, 0.5); return true; } // she comes apart and falls, nothing blows up
    // Out of the ice: it cracks off her in lumps and splinters, all of it going along with her.
    if (e.type === 'icebreak') { const along = p.vel.clone().multiplyScalar(0.75), k = e.how === 'out' ? 1 : 1.4; for (let i = 0; i < 16 * k; i++) { const a = i * 2.4, v = V(Math.cos(a), Math.random() * 1.1 - 0.2, Math.sin(a)), s = 0.16 + Math.random() * 0.2; w.ice.add(e.point.clone().addScaledVector(v, 0.5).setY(e.point.y + (i / 16 / k - 0.5) * 1.9), v.multiplyScalar(4.5 * k + Math.random() * 3).add(along), { size: V(s, s * (0.8 + Math.random()), s * 0.8), life: 1.1 + Math.random() * 0.8, color: [0x9fdcf6, 0xd9f6ff, 0x6fbfe6][i % 3], spin: 7 }); } burst(e.point, 26 * k, 8, along, 0.1); w.bloom(e.point, 3.4 * k, 0.6); return true; }
    if (e.type === 'tug' && e.ice) { burst(p.pos.clone().add(V((Math.random() - 0.5) * 0.7, Math.random() * 1.2 - 0.4, (Math.random() - 0.5) * 0.7)), 6, 4, p.vel.clone().multiplyScalar(0.9), 0.09); return true; }
    // The ice ball a warrior throws (iceball.js).
    if (e.type === 'scoop') { const at = e.point.clone().setY(0.4); at.copy(e.giant.out(V(0, 0, -5))).setY(0.4); w.snow(at, 50, 4); w.spray(at, 3.4); w.ring(at, 9, 0.5); burst(at, 30, 13, V(0, 7, 0), 0.4); this.snow.stamp(at, at.clone().addScaledVector(e.giant.forward, -1), 3); return true; }
    if (e.type === 'hurl') { art?.roar(true); return true; }
    if (e.type === 'firehit') { const c = [0xff5a12, 0xff8a1f, 0xffc23a]; for (let i = 0; i < 26 * (w.few ?? 1); i++) this.puffs.add(e.point.clone(), V(Math.random() - 0.5, Math.random() * 0.8 - 0.1, Math.random() - 0.5).multiplyScalar(26), { size: 0.1, grow: 0.08, life: 0.3 + Math.random() * 0.35, color: c[i % 3], alpha: 0.95, drag: 3, puff: true }); return true; }
    if (e.type === 'spearthrow' && p.grounded) { const f = e.way.clone().setY(0).normalize(), at = (k) => p.pos.clone().addScaledVector(f, k); this.snow.stamp(at(-1), at(0.7), 1.5, 1, p.pos.y > 2.2); w.snow(at(0.7).setY(p.pos.y - 0.7), 10, 0.9); return true; } // the lunge kicks the snow away round her feet
    if (e.type === 'spearhit') { const far = Math.min(3.5, Math.max(1, e.point.distanceTo(p.pos) / 28)); /* she sees it from a long way off */ w.bloom(e.point, 7 * far, 1.1); w.ring(e.point, 6 * far, 0.45); burst(e.point, 34, 14 + 5 * far, e.way.clone().multiplyScalar(14), 0.25 * far); return true; } if (e.type === 'spearstick') { const far = Math.min(3.5, Math.max(1, e.point.distanceTo(p.pos) / 28)); w.bloom(e.point, 3 * far, 0.8); w.ring(e.point, 3 * far, 0.4); burst(e.point, 12, 6 * far, e.way.clone().multiplyScalar(-4), 0.2 * far); if (e.snow) w.snow(e.point, 16, 1.2); return true; }
    if (e.type === 'ballbreak') { const on = e.hit ? p.vel.clone().multiplyScalar(0.5) : e.on ? e.way.clone().multiplyScalar(9) : e.way.clone().multiplyScalar(-3); burst(e.point, e.back ? 70 : 45, e.dropped ? 6 : 17, on, 0.45); this.chunks(e.point, on, e.dropped ? 4 : e.on ? 13 : 9, game, (e.hit || e.dropped ? 0.6 : 1) * ballOf(e.giant).size / 2.8); w.ring(e.point, e.back ? 12 : 8, 0.4); if (e.on) w.bloom(e.point, 8, 0.8); if (e.snow) { w.snow(e.point, 50, 4); w.spray(e.point, 3); } return true; }
    return e.type === 'frozen';
  }
  // The war drummer: his horn, his beat, whoever is protected by it, and the drum in pieces.
  // The black waves on their way out from the drum. The first one is the strongest, and the ones after it are softer.
  waves(game, alpha) {
    const d = game.giants.find((t) => t.beating && t.pulses.length), all = d ? d.pulses : []; if (!d && !this.rolling) return; this.rolling ||= [new Wave(this.scene), new Wave(this.scene)];
    this.rolling.forEach((w, i) => { if (!(i < all.length)) return w.hide(); const age = all[i] + alpha * TICK; w.show(d.joints.drum, reach(age), age / DRUM.out, d.beats - (all.length - 1 - i) === 1); });
  }
  drumwork(e, game, sweep, cross, way, pair, art) {
    const w = this.wounds, p = game.player;
    if (e.type === 'horn') { w.ring(e.giant.pos.clone(), 14, 0.6); return true; }
    if (e.type === 'drumup' || e.type === 'wardup') return true;
    if (e.type === 'beat') { w.snow(e.giant.pos.clone(), 8, 2); return true; } // the wave itself is in `waves`
    if (e.type === 'ward') { const back = dir(p.pos.clone().sub(e.point)); w.soot(e.point, 26, 8, e.sent ? V() : back.multiplyScalar(5)); w.slice(e.point, sweep, 1.5, cross, pair); if (art) { art.ward.chip(e.giant, e.point); } return true; }
    if (e.type === 'wardbreak') { const each = Math.max(5, Math.round(150 / e.giants.length)); for (const t of e.giants) { const on = t.capsules(); for (let i = 0; i < each; i++) { const c = on[(i * 7) % on.length], at = c.a.clone().lerp(c.b, Math.random()); w.soot(at, 1, 7, dir(at.clone().sub(t.pos).setY(0)).multiplyScalar(7), 0.5, c.r); } } return true; }
    if (e.type === 'drumbreak' || e.type === 'kill' && e.drum) { if (art?.breakDrum) { const at = e.type === 'kill' ? e.drum : e.point; w.burst(art.breakDrum(), at, way); w.soot(at, 20, 11, V(), 0.3, 1.2); w.ring(e.giant.pos.clone(), 16, 0.45); if (e.type === 'drumbreak') { w.slice(at, sweep, 4, cross, pair); art.roar(); } } return e.type === 'drumbreak'; }
    return false;
  }
  // Something goes up in a blue blast: a white flash, a ball of his own light, ice in a star.
  // The burst where a beam leaves his eye, or leaves her axes. The witch's spell gets it too when she sends it on.
  muzzle(at, way, k, hold = 0) { if (!this.still) (this.blasts ||= []).push(new Flare(this.scene, at, way, k, hold)); this.wounds.bloom(at(), 6 * k, 0.8); }
  flare(at, k) { const w = this.wounds; this.blasts ||= []; if (!this.still) { const s = new Blast(this.scene, at, k); this.blasts.push(s); } w.bloom(at, 14, 0.9 * k); w.ring(at, 5 * k, 0.4); w.ring(at, 9 * k, 0.6); }
  // The same moment in another copy of the game, so its picture carries on: `same` finds a giant's or a tree's twin there.
  adopt(same) { this.giants = new Map([...this.giants].map(([t, a]) => [same(t), a])); for (const b of this.burrows) b.giant = same(b.giant); if (this.scene3) this.scene3.t = same(this.scene3.t); this.timber.shown = new Map([...this.timber.shown].map(([t, s]) => [same(t), s])); }

  // The wolf: what comes off him flies the way the axes went, his body goes down and then to pieces, and a wall he runs into shakes the snow off.
  beastly(e, game, sweep, cross, way, pair) {
    const w = this.wounds, p = game.player, art = e.giant && this.giants.get(e.giant), out = e.point ? dir(e.point.clone().sub(e.giant.point('pelvis'))) : UP;
    if (e.type === 'kill') { const rank = e.rank === 'returned' ? 'shattered' : e.rank; let at = e.point; if (art) { art.rank = rank; if (!WOLF.oneHit) w.behead(art.cutOff('head'), rank === 'melted' ? 'iced' : rank, way, p.vel); else if (!art.halves && !art.broken) at = art.split(e.giant, { sweep, eye: p.pos.clone().add(V(0, 0.3, 0)), along: p.vel.length() > 1 ? p.vel : V(0, 0, -1), vel: e.giant.vel.clone().multiplyScalar(0.55).addScaledVector(p.vel, 0.3).add(V(0, 2, 0)), world: game.world }); } w.slice(at, sweep, { melted: 3, iced: 5, shattered: 7, pulverized: 8 }[rank] || 3, cross, pair); w.cut(at, way, { k: 0.9, chips: 22, chunks: 2, drops: 12, up: 2, speed: 18 }); return true; }
    if (e.type === 'maim') { if (art && !art.off[e.part]) w.cutOff({ ...art.cutOff(e.part), out }, way, 6, sweep); w.cut(e.point, way, { k: 0.8, chips: 20, chunks: 3, drops: 18, up: 4, speed: 12 }); w.slice(e.point, sweep, 3, cross, pair); return true; }
    if (e.type === 'ram') { w.cut(e.point, e.dir, { k: 0.9, chips: 24, chunks: 2, drops: 0, up: 4, speed: 12 }); w.snow(e.point, 30, 3); w.ring(e.giant.pos, 10, 0.5); return true; }
    if (e.type === 'pawland') { w.snow(e.point, 16, 2); w.ring(e.point, 7, 0.35); return true; }
    return e.type === 'wolfbite';
  }
  // Two halves of something break up into lumps where they lie.
  crumble(halves) { for (const o of halves.list) { this.limbBreak(o.mid.clone(), o.v.clone().multiplyScalar(0.5).add(V(0, 4, 0)), Math.min(2, o.r), this.game); this.wounds.snow(o.mid.clone(), 14, 2); } halves.clear(); }
  falls(t, a) { if (a.broken || !t.dead || t.deadFor < (!a.halves && ['shattered', 'pulverized'].includes(a.rank) ? 0.22 : BEAST.lies)) return; a.broken = true; if (a.halves) return this.crumble(a.halves); const v = t.vel.clone().multiplyScalar(0.5).add(V(0, 5, 0)); for (const k of ['breast', 'belly', 'rump']) this.limbBreak(t.joints[k].clone(), v, 1.6, this.game); this.wounds.snow(t.pos, 24, 3); }

  // Rock: gray chips and dust, and sparks off the steel. No ice and no water anywhere in him.
  grit(at, way, { k = 1, chips = 12, dust = 5, sparks = 0, speed = 10 } = {}) {
    const w = this.wounds, few = w.few ?? 1, r = () => V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), any = (l) => l[Math.floor(Math.random() * l.length)];
    for (let i = 0; i < chips * few; i++) w.chip(at.clone().addScaledVector(r(), 0.6 * k), way.clone().multiplyScalar(speed * Math.random()).addScaledVector(r(), 11 * k).add(V(0, 3 * Math.random(), 0)), (0.1 + 0.3 * Math.random() ** 2) * k, { color: any(ROCK), chunky: true, drop: 30 });
    for (let i = 0; i < sparks * few; i++) w.chip(at, way.clone().multiplyScalar(5 + 12 * Math.random()).addScaledVector(r(), 16), 0.1 + 0.12 * Math.random(), { color: any([0xffe2a0, 0xffb45a, 0xfff4d8]), life: 0.3 + 0.3 * Math.random(), drop: 14 });
    for (let i = 0; i < dust * few; i++) this.puffs.add(at.clone().addScaledVector(r(), k), way.clone().multiplyScalar(2).addScaledVector(r(), 5 * k), { size: 0.14 * k, grow: 0.5 * k, life: 0.5 + 0.4 * Math.random(), color: any([0xb9bab8, 0x93969a]), alpha: 0.6, puff: true, drag: 3 });
  }
  // Beli: his armor breaks in slabs as big as she is, his head comes off whole, and the air and the ice of his breath.
  kingly(e, game, sweep, cross, way, pair) {
    const w = this.wounds, t = e.giant, p = game.player, art = this.giants.get(t); if (!art) return false; const open = (n, over = 1) => art.art.crackOpen(n, (bits, at) => { w.shatter(bits, at, { out: 9 * over, lift: 8, spin: 3 * over }); w.snow(at, 24, 2.4); w.ring(at, 9, 0.5); });
    if (e.type === 'plate') { w.slice(e.point, sweep, e.broken ? 3 : 2, cross, pair); const helm = e.part === 'helm', bits = helm ? ['helmF', 'helmB', 'neck'] : [e.part]; if (!e.broken) { for (const n of bits) art.art.weaken(n); if (helm) { const q = art.art.plates.helm; q.many = true; q.flash = 1; q.hit = 0; } /* all of it lights up, down over his neck too: that's what stopped the blade */ w.cut(e.point, way, { k: 0.8, chips: 26, chunks: 2, drops: 0, up: 3, speed: 12 }); w.bloom(e.point, 5, 1); return true; } for (const n of bits) open(n); if (helm) open('helm', 1.3); art.roar(); return true; }
    if (e.type === 'armor') { open(e.part); art.roar(); return true; }
    if (e.type === 'inhale' || e.type === 'breathstop') return true; if (e.type === 'exhale') { w.bloom(e.point, 14, 1.4); w.ring(e.point, 12, 0.3); return true; }
    if (e.type === 'frozen') { for (let i = 0; i < 30; i++) this.puffs.add(p.pos.clone(), V(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(16).addScaledVector(p.vel, 0.6), { size: 0.1 + 0.08 * Math.random(), grow: 0, life: 0.6, color: i % 2 ? 0xffffff : 0xbfeeff, alpha: 0.95, puff: true, drag: 0.5 }); w.ring(p.pos.clone(), 6, 0.35); w.bloom(p.pos.clone(), 5, 0.8); return false; }
    if (e.type === 'kill') { art.rank = e.rank; if (!art.headless) w.slabs.add(art.behead(), way.clone().multiplyScalar(13).addScaledVector(p.vel, 0.12).add(V(0, 11, 0)), 2.2, 6, { whole: true }); w.slice(e.point, sweep, 9, cross, pair); w.cut(e.point, way, { k: 1.5, chips: 44, chunks: 4, drops: 60, up: 5, speed: 24 }); w.bloom(e.point, 16, 2); w.ring(e.point, 22, 0.5); if (!this.still) this.nudge = { punch: 5, jolt: 0.9 }; return true; }
    return false;
  }
  // He stands there without his head for a moment, and then all of him comes down.
  topples(t, a) { if (a.broken || t.deadFor < BELI.stands) return; a.broken = true; const w = this.wounds, mid = t.point('chest'); w.shatter(a.slabs(), mid, { out: 8, lift: 4, spin: 2 }); for (const c of t.capsules()) { w.cut(c.a, UP, { k: 1.4, chips: 5, chunks: 1, drops: 3, up: 6, speed: 9 }); w.snow(c.a.clone().setY(0.5), 8, 3); } w.snow(t.pos, 50, 5); w.ring(t.pos, 40, 0.8); w.ring(t.pos, 22, 0.6); }
  // The air going in, from all over and faster the nearer it gets, and the ice coming out.
  blows(t, dt) {
    const air = t.air, few = this.wounds.few ?? 1, B = BELI.breath; if (!air || !dt) return; const m = t.joints.mouth, rnd = () => Math.random() - 0.5, jit = () => V(rnd(), rnd(), rnd()), her = this.player.group.position;
    if (air.stage === 'in') { const k = clamp01(air.t / 0.4), lines = (at, n) => { for (let i = 0; i < n; i++) { const q = at().addScaledVector(jit(), 1), d = q.distanceTo(m); if (d < 2 || q.y < 0.4) continue; const v = lerp(62, 30, clamp01(d / B.range)); this.puffs.add(q, m.clone().sub(q).divideScalar(d).multiplyScalar(v), { size: 0.1 + 0.16 * Math.random(), grow: -0.02, life: Math.min(d / v, 0.85), color: Math.random() < 0.6 ? 0xffffff : 0xcfefff, alpha: 0.75 * k, puff: true, drag: 0 }); } };
      lines(() => m.clone().addScaledVector(dir(air.way.clone().addScaledVector(jit(), 1.1)), 4 + Math.random() * 60), 260 * dt * few + Math.random()); if (her.distanceTo(m) < B.range) lines(() => her.clone().addScaledVector(jit(), 12), 130 * dt * few + Math.random()); 
      if (Math.random() < 40 * dt * few) { const at = m.clone().addScaledVector(dir(air.way.clone().addScaledVector(jit(), 0.9)), 14 + Math.random() * 34); at.y = Math.max(0.5, at.y); const v = m.clone().sub(at); this.puffs.add(at, v.clone().multiplyScalar(1.3).add(V(0, 7, 0)), { size: 0.14 + 0.14 * Math.random(), grow: 0, life: 0.7, color: 0xffffff, alpha: 0.95, puff: true, drag: 0 }); } /* snow off the street goes in with it */ return; }
    for (let i = 0; i < 430 * dt * few; i++) { const v = air.way.clone().addScaledVector(jit(), B.wide[1] * 1.9).multiplyScalar(B.speed * (0.75 + 0.3 * Math.random())); const toCam = this.camera.position.clone().sub(m), off = toCam.length(), near = dir(v).dot(toCam) / off > 0.93 ? Math.max(0.05, (off - 9) / v.length()) : 9; /* gone before it gets to the camera, where one puff would fill the picture */ this.puffs.add(m.clone().addScaledVector(air.way, 2 * Math.random()).addScaledVector(jit(), 1.6), v, { size: 0.3, grow: 1.6 + 2 * Math.random(), life: Math.min(near, 0.35 + 0.4 * Math.random()), color: i % 3 ? 0xf4fcff : 0xaee4fb, alpha: 0.5, puff: true, drag: 0.5 }); if (i % 2 === 0) this.puffs.add(m.clone().addScaledVector(jit(), 1.5), v.clone().multiplyScalar(0.95), { size: 0.1 + 0.1 * Math.random(), grow: 0.05, life: Math.min(near, 0.7), color: i % 8 ? 0xffffff : 0xbfeeff, alpha: 0.95, puff: true, drag: 0 }); } /* splinters, white whatever the light. Solid ones turned dark in the shade. Mike, 2027-01-02: "looks like there is dirt in his ice breath" */
    const hit = this.game.world.raycast(m, air.way, Math.max(1, air.front)); if (hit && !hit.giant) for (let i = 0; i < 90 * dt * few + Math.random(); i++) this.puffs.add(hit.point.clone().addScaledVector(jit(), 7), jit().multiplyScalar(16).add(V(0, 5, 0)), { size: 0.4, grow: 2.6, life: 0.7, color: 0xffffff, alpha: 0.6, puff: true, drag: 2 }); // it splashes off whatever it meets
  }
  stony(e, game, sweep, cross, way, pair) {
    const w = this.wounds, p = game.player, t = e.giant, art = this.giants.get(t);
    if (e.type === 'clank') { const at = p.pos.clone().addScaledVector(dir(e.point.clone().sub(p.pos)), Math.min(1.1, e.point.distanceTo(p.pos))); this.grit(at, dir(p.pos.clone().sub(e.point).add(V(0, 0.4, 0))), { k: 0.5, chips: 8, dust: 4, sparks: 26 }); return true; } // back at her, off the rock
    if (e.type === 'stun' && e.kind === 'swat') { this.grit(p.pos.clone(), dir(p.vel.clone().add(V(0, 2, 0))), { k: 0.8, chips: 18, dust: 6 }); return true; }
    if (e.type === 'chestcrack') { if (art) { const bits = art.breakOpen(); for (const b of bits) w.slabs.add(b, b.way.clone().multiplyScalar(9 + 6 * Math.random()).add(V(0, 5, 0)), 3 + 3 * Math.random(), 3.2, { tones: ROCK }); art.roar(); } this.grit(e.point, t.forward, { k: 1.3, chips: 26, dust: 12 }); if (!e.parried) w.slice(e.point, sweep, 2.4, cross, pair); w.bloom(e.point, 3, 0.9); return true; }
    if (e.type === 'kill') { if (art) { art.rank = e.rank === 'pulverized' ? 'pulverized' : 'shattered'; art.goOut(); } w.slice(e.point, sweep, 7, cross, pair); w.bloom(e.point, 6, 1.1); this.grit(e.point, way, { k: 1.6, chips: 34, dust: 10, speed: 20 }); return true; }
    return false;
  }
  // He goes to pieces where he stands, like a wall coming down.
  tumble(t, a, p) { a.broken = true; const mid = t.point('chest'); this.wounds.shatter(a.slabs(), mid, { out: 7, lift: 2, push: p.vel.clone().multiplyScalar(0.35), spin: 2 }); this.wounds.snow(t.pos, 34, 3.4); this.wounds.ring(t.pos, 24, 0.6); for (const c of t.capsules()) this.grit(c.a, UP, { k: 1.5, chips: 3, dust: 3, speed: 5 }); }

  // What just happened, as things to see.
  react(e, game) {
    const rand = () => V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), p = game.player;
    const art = e.giant && this.giants.get(e.giant), w = this.wounds, right = V(1, 0, 0).applyQuaternion(p.rot).setY(0).normalize(), streak = (a) => right.clone().multiplyScalar(-(p.slashSide || 1) * Math.cos(a)).add(V(0, Math.sin(a), 0)), tilt = p.slice.tilt, steep = Math.abs(tilt) > 1.2, sweep = streak(steep ? Math.sign(tilt) * 0.95 : tilt), cross = steep ? streak(Math.sign(tilt) * (Math.PI - 0.95)) : null, way = e.dir ? dir(e.dir.clone().multiplyScalar(0.45).addScaledVector(sweep, 0.9).add(V(0, 0.2, 0))) : UP; // forward, and the way the blades went
    const pair = this.pair(p, sweep, cross);
    if (e.type === 'hurt') this.player.struck.start(); if (this.spellwork(e, game, sweep, cross, way)) return;
    if (e.giant?.king && this.kingly(e, game, sweep, cross, way, pair)) return;
    if (e.giant?.stone && this.stony(e, game, sweep, cross, way, pair)) return;
    if (e.giant?.beast && this.beastly(e, game, sweep, cross, way, pair)) return; if (e.punch > 0) this.shove(e, p);
    if (e.type === 'kill') { // the head comes off, water springs from the neck, a crack runs through the body and the light goes out
      if (e.rank === 'unfocused') { this.flare(e.point, 1.6); w.cut(e.point, dir(way.clone().add(UP)), { k: 1, chips: 26, chunks: 3, drops: 0, up: 5, speed: 16 }); w.slice(e.point, sweep, 5, cross, pair); if (art) { art.rank = 'unfocused'; art.crack(1, 'eyes', 24, 0.2); } return; }
      if (e.rank === 'tortured') { w.cut(e.point, dir(way.clone().add(UP)), { k: 0.8, chips: 16, chunks: 3, drops: 40, up: 5, speed: 14 }); w.slice(e.point, sweep, 3, cross, pair); if (art) { for (const n of ARMOR) if (art.wears(n)) w.burst(art.breakArmor(n), e.giant.point('chest'), way); art.torture(e.giant); } return; }
      const t = e.giant, rank = e.rank === 'returned' ? 'shattered' : e.rank || 'iced', spurt = (time) => w.jet(() => (t.gone || !art || art.broken || art.melt > 0.6 ? null : art.cut), time); if (art) { if (art.guard?.visible) w.helmet(art.breakHelmet(), t.point('neck'), way, this.camera.position); art.die(rank, t, this.camera.position); w.behead(art.off, rank, way, p.vel); }
      if (rank === 'killed') w.cut(e.point, way, { k: 0.55, chips: 14, chunks: 3, drops: 8, up: 2, speed: 5 }); // the lamest one: no light, no burst, nothing flies along
      else w.slice(e.point, sweep, { melted: 2.5, iced: 6, shattered: 8, pulverized: 9 }[rank], cross, pair);
      if (rank === 'melted') { w.cut(e.point, way, { k: 0.7, chips: 0, drops: 16, up: 1, speed: 11 }); w.rush(e.point, p.vel, 34, { size: 0.2, spread: 5, wet: true, steam: 2 }); const at = t.pos.clone().addScaledVector(t.forward, 0.7); w.puddle(at, 5.4); this.snow.stamp(at, at, 8.4); }
      else if (rank === 'killed') spurt(0.35);
      else if (rank === 'iced') { w.cut(e.point, way, { k: 0.8, chips: 12, drops: 8, up: 1, speed: 24 }); w.rush(e.point, p.vel, 30, { size: 0.3, spread: 9, steam: 8 }); } // nothing hangs round the neck, so you see it's cut clean: what's thrown goes along with you
      else { w.cut(e.point, way, { k: 1.3, chips: 36, drops: 80, up: 4, speed: 22 }); w.rush(e.point, p.vel, 50, { size: 0.4, spread: 12, steam: 10 }); w.bloom(e.point, 10, 1.8); }
    } else if (e.type === 'call') { if (art) art.roar();
    } else if (e.type === 'ropegrab') { w.cut(e.point, UP, { k: 0.4, chips: 8, chunks: 0, drops: 0, up: 2, speed: 5 });
    } else if (e.type === 'roar') { if (art) art.roar(e.mood === 'idle');
    } else if (e.type === 'helmet') { if (art) w.helmet(art.breakHelmet(), e.giant.point('neck'), way, this.camera.position); w.cut(e.point, way, { k: 0.7, chips: 20, chunks: 0, drops: 0, up: 4, speed: 12 }); w.slice(e.point, sweep, 2.2, cross, pair); if (art && !e.quiet) art.roar(true);
    } else if (e.type === 'armorhit') { w.cut(e.point, way, { k: 0.5, chips: 14, chunks: 1, drops: 0, up: 4, speed: 10 }); w.slice(e.point, sweep, 1.6, cross, pair); if (art) art.roar(true); // it holds, for now
    } else if (e.type === 'armor') { if (art) { const bits = art.breakArmor(e.part), mid = V(); for (const b of bits) mid.addScaledVector(b.center, 1 / bits.length); w.burst(bits, mid, way); } w.cut(e.point, way, { k: 0.6, chips: 16, chunks: 0, drops: 0, up: 4, speed: 11 }); w.slice(e.point, sweep, 2, cross, pair); if (art && !e.quiet) art.roar(true);
    } else if (e.type === 'dull') { const at = p.pos.clone().addScaledVector(dir(e.point.clone().sub(p.pos)), Math.min(1.1, e.point.distanceTo(p.pos))); w.cut(at, way, { k: 0.45, chips: 14, chunks: 0, drops: 0, up: 3, speed: 9 }); // where the blades were, not inside him
    } else if (e.type === 'knee') { w.cut(e.point, way, { k: 1.25, chips: 30, chunks: 4, drops: 26, up: 6, speed: 9 }); w.slice(e.point, sweep, 3, cross, pair); if (art) { for (const s of ['L', 'R']) if (e.giant.footless[s] && art.whole('foot', s)) w.cutOff(art.cutOff('foot', s, e.giant.cuts['foot' + s]), way.clone().setY(0).addScaledVector(e.giant.forward, -0.4), 7.5, sweep); art.crack(2, 'ankle' + (e.side || e.giant.kneeSide), 3.2, 0.3); art.roar(); }
    } else if (e.type === 'evade' && e.giant.grand) { for (const s of ['L', 'R']) if (art && e.giant.severed[s] && art.whole('hand', s)) w.cutOff(art.cutOff('hand', s, e.giant.cuts['hand' + s]), e.point.clone().sub(e.giant.point('chest')), 6, sweep); w.slice(e.point, sweep, 3, cross, pair); w.cut(e.point, way, { k: 0.9, chips: 22, chunks: 3, drops: 0, speed: 12 }); art?.roar();
    } else if (e.type === 'evade') { w.cut(e.point, way, { k: 0.9, chips: 22, chunks: 4, drops: 34, speed: 12 }); w.slice(e.point, sweep, 3, cross, pair); if (art) { for (const [i, s] of [[3, 'L'], [4, 'R']]) if (e.giant.injured[s] > 0) { if (art.whole('hand', s)) w.cutOff(art.cutOff('hand', s, e.giant.cuts['hand' + s]), e.point.clone().sub(e.giant.point('chest')), 6, sweep); art.crack(i, 'wrist' + s, 2, 0.25); } art.roar(); }
    } else if (e.type === 'sever') { w.cut(e.point, way, { k: 1, chips: 26, chunks: 1, drops: 34, speed: 12 }); if (art) { w.cutOff(art.cutOff('hand', e.side, e.giant.cuts['hand' + e.side]), e.point.clone().sub(e.giant.point('chest')), 6, sweep); art.crack(e.side === 'L' ? 3 : 4, 'wrist' + e.side, 2, 0.2); art.roar(true); }
    } else if (e.type === 'escape') { w.cut(e.point, e.dir, { k: 0.8, chips: 18, drops: 20 }); if (art) art.letGo(e.side || (e.giant.hand('L').distanceTo(e.point) < e.giant.hand('R').distanceTo(e.point) ? 'L' : 'R')); }
    else if (e.type === 'dead' && e.how === 'blasted') { this.flare(e.point, 0.6); for (let i = 0; i < 34; i++) { const s = 0.09 + Math.random() * 0.16, v = V(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).normalize().multiplyScalar(5 + Math.random() * 9).addScaledVector(p.vel, 0.25); w.ice.add(e.point.clone().addScaledVector(v, 0.03), v, { size: V(s * (1 + Math.random()), s, s * 1.2), life: 2.4 + Math.random(), color: HER[i % HER.length], spin: 12 }); } }
    else if (e.type === 'dead') { const by = game.over && game.over.by === 'eaten' && this.eater; const near = (a, b) => (a[0].joints.mouth.distanceTo(e.point) < b[0].joints.mouth.distanceTo(e.point) ? a : b); if (by) by.swallow(); else if (game.over && ['bitten', 'roped'].includes(game.over.by)) { const mouths = [...this.giants].filter(([, a]) => a.swallow); /* a witch or a wolf can't */ if (mouths.length) this.bitten = { art: mouths.reduce(near)[1], t: 0 }; } else if (e.how === 'stomped') { const t = [...this.giants.keys()].find((x) => x.attack && x.attack.killed), at = e.point.clone().setY(0.2); if (t) this.stamped = { giant: t, side: t.attack.side, t: 0 }; w.snow(at, 60, 3); w.ring(at, 12, 0.7); w.ring(at, 7, 0.4); w.spray(at, 3.2); this.snow.stamp(at, at, 3.4); } else this.wounds.snow(e.point, 10, 1); }
    else if (e.type === 'gust') this.gale = e.dir.clone().negate();
    else if (e.type === 'bounce') { this.wisps.round(e.point, 6, 0.7, 0.14); w.snow(e.point, 8, 0.8); }
    else if (e.type === 'stun' && e.kind === 'swat') w.cut(p.pos.clone(), dir(p.vel.clone().add(V(0, 2, 0))), { k: 0.8, chips: 22, chunks: 0, drops: 0, up: 3, speed: 11 }); // chips where his hand met her, not snow on the street below
    else if (e.type === 'stun') { const at = p.pos.clone().setY(0.4); w.snow(at, e.kind === 'stomp' ? 26 : 12, e.kind === 'stomp' ? 2 : 1.2); if (e.kind === 'stomp') { w.ring(at, 7, 0.45); this.snow.stamp(at, at, 2.6); } }
    else if (e.type === 'tug') { if (art) art.tug(); w.chip(p.pos.clone().add(V(0, 0.3, 0)), V((Math.random() - 0.5) * 4, 3, (Math.random() - 0.5) * 4), 0.1, { life: 0.6 }); }
    else if (e.type === 'step') { const t = e.giant; if (t.dead && art && (art.broken || art.rank === 'melted')) {} else if (e.heavy && t.dead && art) this.smash(art, t); else if (e.heavy) this.wisps.round(t.pos.clone().add(t.forward.multiplyScalar(3)), 9, 3, 0.22); else this.wisps.round(t.pos, 3, 1.4, 0.12); } else if (e.type === 'land' && e.hard) { // her whole weight comes down: a ring of snow rolls out, a spray goes up, and she leaves a crater
      const at = p.pos.clone().add(V(0, -1, 0)), k = Math.min(1.4, e.fall / 26); this.snow.stamp(p.pos, p.pos, 1.6 + k * 0.4, 1, p.pos.y > 2.2); this.wisps.round(at, 8, 1.1, 0.2); if (p.pos.y < 2.2) w.ring(at, 5 * k, 0.4); w.spray(at, k);
    } else if (e.type === 'land' && e.fall > 6) { this.wisps.round(p.pos.clone().add(V(0, -1, 0)), 5, 0.8, 0.16); this.snow.stamp(p.pos, p.pos, Math.min(2.6, 1.1 + e.fall * 0.04), 1, p.pos.y > 2.2); }
    else if (e.type === 'attach') { // the picks bite: ice out of a giant, splinters out of timber, and snow off anything flat
      { const h = p.hooks[e.side], on = h && seated(h); if (on && on !== h) e = { ...e, point: on.target }; } /* where you see it */ const n = e.normal || UP, tones = e.giant || (n.y > 0.9 && e.point.y < 0.5) ? [0x8fd0ea, 0xdff2fb, 0x4c9bcd] : [0xd9a56b, 0xb67c4a, 0x8a5a36];
      for (let i = 0; i < 11 * w.few; i++) w.chip(e.point.clone().addScaledVector(n, 0.1), n.clone().multiplyScalar(3 + Math.random() * 5).addScaledVector(rand(), 7).add(V(0, 2, 0)), 0.07 + Math.random() * 0.13, { color: tones[i % tones.length], life: 0.7 + Math.random() * 0.6 });
      for (let i = 0; i < (n.y > 0.4 ? 9 : 4); i++) this.puffs.add(e.point, n.clone().multiplyScalar(2 + Math.random() * 2).addScaledVector(rand(), 4), { size: 0.08, grow: 0.3, life: 0.45, color: n.y > 0.4 || e.giant ? 0xffffff : 0xe2d3c0, alpha: 0.8, puff: true });
    }
    else if (e.type === 'wallstep' || e.type === 'wallrun') { // a boot against timber
      const n = p.wallNormal || UP, hard = e.type === 'wallstep' ? 1 : 3, at = p.pos.clone().addScaledVector(n, -0.42).add(V(0, -0.85, 0));
      for (let i = 0; i < 3 * hard * w.few; i++) w.chip(at, n.clone().multiplyScalar(1.5 + Math.random() * 3).addScaledVector(rand(), 4), 0.04 + Math.random() * 0.06, { color: WOOD[i % 3], life: 0.6 }); for (let i = 0; i < hard; i++) this.puffs.add(at, n.clone().multiplyScalar(1.2).addScaledVector(rand(), 2), { size: 0.03, grow: 0.09, life: 0.4, color: 0xffffff, alpha: 0.8, puff: true });
    }
    else if (e.type === 'burrow') { const k = [0, 0.6, 0.6, 1.3][e.dig]; if (!e.dig) this.burrows.push(new Burrow(this.scene, e.giant)); else { w.snow(e.point, 14 * k, 1.9 * k); w.ring(e.point, 5 * k, 0.55); w.spray(e.point, 1.6 * k); if (e.dig === 3) this.snow.stamp(e.giant.pos, e.giant.pos, 4.6); } }
    else if (e.type === 'drop') for (const at of e.points) { const s = e.giant && e.giant.downAs === 'snow' ? 0.5 : 1; w.snow(at, 26 * e.k * s, 2.4 * e.k); w.ring(at, 7 * e.k * s, 0.5); w.spray(at, 2.2 * e.k * s); this.snow.stamp(at, at, 2.1 * e.k); }
    else if (e.type === 'vault') { // snow knocked off the edge by her hand, some of it going with her
      const n = e.n || V(0, 0, 1); for (let i = 0; i < 16 * w.few; i++) this.puffs.add(e.point.clone().addScaledVector(rand(), 0.3), n.clone().multiplyScalar(2 + Math.random() * 2.5).addScaledVector(rand(), 3).addScaledVector(p.vel, i % 2 ? 0.45 : 0).add(V(0, 1.2 + Math.random() * 1.5, 0)), { size: 0.09, grow: 0.3, life: 0.45 + Math.random() * 0.3, color: i % 2 ? 0xffffff : 0xdbe8f4, alpha: 0.85, puff: true, drag: 3 });
      for (let i = 0; i < 6 * w.few; i++) w.chip(e.point.clone().addScaledVector(rand(), 0.25), n.clone().multiplyScalar(2 + Math.random() * 3).addScaledVector(rand(), 3).add(V(0, 2, 0)), 0.06 + Math.random() * 0.07, { color: 0xf2f7fc, life: 0.8 });
    }
    else if (e.type === 'walljump' && !(e.punch > 0)) this.shove(e, p);
    else if (e.type === 'wallslam') { // her whole weight into a wall: a ring of dust and snow runs out along it, and splinters fly
      const n = e.n, k = 0.7 + 0.5 * clamp01((e.speed - 15) / 25), at = e.point.clone().addScaledVector(n, 0.08), side = V(0, 1, 0).cross(n).normalize(), tones = e.giant ? [0x8fd0ea, 0xdff2fb, 0x4c9bcd] : WOOD, few = w.few ?? 1;
      for (let i = 0, N = 30 * few; i < N; i++) { const a = (i + Math.random() * 0.7) / N * Math.PI * 2, out = side.clone().multiplyScalar(Math.cos(a)).setY(Math.sin(a)); this.puffs.add(at.clone().addScaledVector(out, 0.45), out.multiplyScalar((6 + Math.random() * 5) * k).addScaledVector(n, 0.8 + Math.random()), { size: 0.07, grow: 0.14 + Math.random() * 0.22, life: 0.3 + Math.random() * 0.28, color: i % 3 ? 0xffffff : e.giant ? 0xbfeaff : 0xe2d3c0, alpha: 0.7, puff: true, drag: 5 }); }
      for (let i = 0; i < 24 * few; i++) { const a = Math.random() * 6.28, out = side.clone().multiplyScalar(Math.cos(a)).setY(Math.sin(a)); w.chip(at.clone().addScaledVector(out, 0.35), out.multiplyScalar(3 + Math.random() * 6).addScaledVector(n, 3 + Math.random() * 6).add(V(0, 1.5, 0)), 0.06 + Math.random() * 0.13, { color: tones[i % tones.length], life: 0.8 + Math.random() * 0.6 }); }
    }
    else if (e.type === 'treehit') this.timber.hit(e); else if (e.type === 'treeshakes') this.timber.shakes(e); else if (e.type === 'treegoes') this.timber.goes(e); else if (e.type === 'treelands') this.timber.lands(e); else if (e.type === 'treebreaks') this.timber.breaks(e);
    if (e.type === 'kill' && e.streak >= BURN.orange) this.fire.flash(this.still, e.streak);
    if (e.type === 'burst') this.kicks.burst(p, e.dir, this.still); else if (e.type === 'walljump' && e.how === 'slam') this.kicks.burst(p, e.dir, this.still, false); // the big flip off a slam goes off like a burst, but no rune is spent
  }

  // Ymir, so far only in the gym. `y` is a YmirShow (art/ymirpose.js) or anything with the same fields.
  king(y, alpha, dt) {
    if (this.ymir && this.ymir.of !== y) { this.ymir.art.dispose(); this.ymir = null; } if (!y) return; const k = this.ymir || (this.ymir = { of: y, art: new YmirArt(this.scene), fresh: y.fresh, seen: 0, down: {} });
    if (k.fresh !== y.fresh) { k.fresh = y.fresh; k.seen = 0; k.art.restore(); }
    if (y.bare) { for (const n in k.art.plates) if (n !== 'chest') k.art.plates[n].on = false; k.seen = y.broken.length; } // his armor was gone before you came
    while (k.seen < y.broken.length) k.art.crackOpen(y.broken[k.seen++], (parts, at) => { this.wounds.shatter(parts, at, { out: 7, lift: 6 }); this.wounds.snow(at, 24, 2.4); this.wounds.ring(at, 9, 0.5); });
    k.art.update(y, alpha, dt); const out = (v) => v.clone().applyAxisAngle(UP, y.yaw).add(y.pos);
    for (const s of ['L', 'R']) { const heel = out(y.local['heel' + s]), toe = out(y.local['toe' + s]), on = this.footfall(k.prints ||= {}, s, heel, toe, this.camera.position, 1); if (on && k.down[s] === false) { this.wounds.snow(toe, 14, 2.4); } k.down[s] = on; }
  }

  // The dark round shadow of a foot about to come down on you, closing in and getting darker until it lands.
  shades(game) {
    const list = this.shade ||= []; let n = 0;
    for (const t of game.giants) {
      const a = t.attack; if (t.state !== 'attack' || !a || a.kind !== 'stomp' && !(t.king && a.kind === 'kick') || t.dead || t.swingTime > (t.king ? 0.6 : 0.44)) continue; const wide = t.king ? 1.35 : 1; const u = clamp01((t.t + 0.05) / Math.max(0.1, t.t + 0.62 - t.swingTime)), at = a.spot || t.out(a.aim);
      const m = list[n] ||= this.scene.add(new THREE.Mesh(new THREE.CircleGeometry(1, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0c1a3c, transparent: true, depthWrite: false }))).children.at(-1); n++;
      m.visible = true; m.position.set(at.x, DEEP + 0.06, at.z); m.scale.set((2.6 + 1.1 * u) * wide, 1, (3.2 + 1.3 * u) * wide); m.rotation.y = t.yaw; m.material.opacity = 0.12 + 0.68 * u * u; // it grows and darkens till it's the size of the foot
    }
    for (; n < list.length; n++) list[n].visible = false;
  }

  // Will the camera be at this body within the next few frames?
  // Any dash goes right through a dead giant and blows him apart: what she touches goes to splinters, and all the rest of him is flung hard along her path. Pieces of one already in bits go the same way.
  plow(game, p) {
    const was = this.plowed || p.pos.clone(); this.plowed = p.through > 0 ? p.pos.clone() : null; if (!this.plowed) return; const w = this.wounds, broke = w.plow(was, p.pos, p.vel, 1); let whole = null;
    for (const [t, a] of this.giants) { if (!t.dead || t.beast || t.aloft || a.broken || a.rank === 'melted' && a.melt > 0.6 || !this.reaches(t, was, p.pos.clone().sub(was).divideScalar(0.07), 1.1)) continue;
      a.broken = t.shattered = true; const parts = a.slabs(), hit = parts.filter((s) => s.bone === 'neck' || Math.min(s.center.distanceTo(was), s.center.distanceTo(p.pos)) < s.r + 3.4); if (!hit.some((s) => s.bone !== 'neck')) hit.push(parts.filter((s) => s.bone !== 'neck').sort((x, y) => x.center.distanceTo(p.pos) - y.center.distanceTo(p.pos))[0]);
      for (const s of hit) { w.crush(s, p.vel); broke.push({ at: s.center, r: s.r }); } w.shatter(parts.filter((s) => !hit.includes(s)), p.pos, { out: 15, lift: 9, push: p.vel.clone().multiplyScalar(0.95), spin: 7, fuse: a.rank === 'pulverized' ? RANK.fuse : 0 }); if (a.rank === 'pulverized') this.boom = { left: RANK.fuse * 0.85, at: t.point('chest').clone() }; for (const o of w.slabs.list) if (o.age === 0) o.blown = true;
      whole = hit[0].center.clone(); w.plow(was, p.pos, p.vel, 0, 16); /* his head, wherever it is by now, goes along */ const f = dir(p.vel); w.rush(whole, p.vel, 34, { size: 0.55, spread: 17, steam: 3 }); w.snow(t.pos, 30, 3.4); for (const s of parts) w.cut(s.center, f, { k: 1, chips: 3, drops: 0, up: 5, speed: 12 }); }
    if (broke.length && this.onSmash) this.onSmash({ type: 'smash', point: broke[0].at.clone(), n: broke.length, size: Math.max(...broke.map((b) => b.r)), whole: !!whole });
  }
  reaches(t, eye, vel, gap = 2.4) { const soon = eye.clone().addScaledVector(vel, 0.07); return t.capsules().some((c) => { const d = c.b.clone().sub(c.a), k = clamp01(eye.clone().lerp(soon, 0.5).sub(c.a).dot(d) / Math.max(d.lengthSq(), 1e-6)), at = c.a.clone().addScaledVector(d, k); return Math.min(at.distanceTo(eye), at.distanceTo(soon)) < c.r + gap; }); }

  // The frozen body hits something and goes to pieces.
  // A punchy jump, off anything: her boots drive off it, and a blast of what it's made of bursts out round them. `k` is how hard.
  shove(e, p) {
    const rand = () => V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), w = this.wounds, n = e.n || p.wallNormal || UP, k = e.punch ?? (e.kind === 'hop' ? 0.5 : 1), on = e.on || (e.giant ? 'ice' : n.y > 0.6 ? 'snow' : 'wood'), few = w.few ?? 1, away = dir(p.vel).addScaledVector(n, -dir(p.vel).dot(n)), back = away.multiplyScalar(-1), feet = p.pos.clone().addScaledVector(n, n.y > 0.6 ? -0.95 : -0.45); if (n.y <= 0.6) feet.y -= 0.8;
    const side = (Math.abs(n.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).cross(n).normalize(), up = n.clone().cross(side), dust = { wood: 0xe2d3c0, snow: 0xdbe8f4, ice: 0xbfeaff }[on], bits = { wood: WOOD, snow: [0xf2f7fc, 0xffffff, 0xd3e2f4], ice: [0x4c9bcd, 0x8fd0ea, 0xdff2fb] }[on], big = 0.55 + 0.45 * k + 0.6 * Math.max(0, k - 1);
    this.player.spring(k, e.kind); this.kicks.shove(feet.clone().addScaledVector(n, 0.04), n, big * k ** 0.4, this.still);
    for (let i = 0, N = Math.round(30 * k * few); i < N; i++) { const a = (i + Math.random() * 0.7) / N * Math.PI * 2, out = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)); this.puffs.add(feet.clone().addScaledVector(out, 0.2), out.multiplyScalar((4.5 + Math.random() * 4.5) * big).addScaledVector(back, 3).addScaledVector(n, 0.8 + Math.random() * 1.5), { size: 0.06, grow: (0.12 + Math.random() * 0.2) * big * (on === 'snow' ? 1.3 : 1), life: 0.28 + Math.random() * 0.26, color: i % 3 ? 0xffffff : dust, alpha: 0.75, puff: true, drag: 5 }); }
    for (let i = 0; i < 20 * k * few; i++) w.chip(feet, back.clone().multiplyScalar((4 + Math.random() * 9) * big).addScaledVector(n, 2 + Math.random() * 5).addScaledVector(rand(), 4).add(V(0, 1.5, 0)), (on === 'ice' ? 0.07 : 0.05) + Math.random() * 0.12, { color: bits[i % 3], life: 0.6 + Math.random() * 0.5 });
    if (on === 'snow') w.ring(feet, 3.2 * big, 0.35);
  }
  smash(art, t) { art.broken = true; const weak = art.rank === 'killed'; this.wounds.shatter(art.slabs(), t.pos.clone().addScaledVector(t.forward, 6 * t.pose.fall), weak ? { out: 2, lift: 1.2 } : { out: 5, lift: 4 }); this.wounds.ring(t.pos.clone().addScaledVector(t.forward, 7), 9, 0.5); }

  // A horse's wings are heard each time they come down: her pose has them there just as `beat` passes a whole number (valkyrie-pose.js), and the whoosh starts a little before.
  flaps(game) { const up = game.giants.filter((t) => t.body && t.body.beat !== undefined && !t.body.afoot && !t.dead).map((t) => t.body); for (const b of up) { const n = Math.floor(b.beat + 0.1); if (b.flapped !== undefined && n !== b.flapped && b.act !== 'reel' && this.player.raven.onSound) this.player.raven.onSound({ type: 'flap', point: b.pos.clone(), hard: b.act === 'charge' ? 2 : 1, flock: up.length }); b.flapped = n; } }
  // Is this one out of sight, with his shadow too? Then he isn't drawn and only moves now and then. Anyone who's doing something to you, or had something done to him, always moves.
  hides(t, a, game) {
    if (this.all || t.dead || t.drummer || t.king || t.holding || t.state === 'attack' || t.state === 'eat' || a.broken || a.rank || a.bitten || game.player.grabbed?.giant === t || game.player.hooks.some((h) => h.giant === t) || this.scene3?.t === t || this.eater === a) return false;
    const big = t.aloft || t.grand || t.rides, r = big ? HID.big : HID.r, ball = this.ball ||= new THREE.Sphere(), at = ball.center.copy(t.pos); if (!big) at.y += HID.up; ball.radius = r + this.slack;
    for (;;) { if (this.seen.intersectsSphere(ball)) return false; if (at.y <= 0) return true; at.addScaledVector(SUN, -r); } // down along his shadow to the snow
  }
  sight(slack) { const c = this.camera; c.updateMatrixWorld(); this.slack = slack; (this.seen ||= new THREE.Frustum()).setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); }
  update(game, chase, alpha, dt) {
    this.game = game;
    const p = game.player, dead = !!game.over; this.dt = dt; this.alpha = alpha; setBeat(this.beat = (this.beat || 0) + dt, this.still);
    this.wounds.onLimb = (at, v, r) => this.limbBreak(at, v, r, game);
    this.wounds.onPop = (at, big, hard) => { if (!this.still) { chase.punch(2.5 * hard); chase.jolt(0.35 * hard); } if (this.player.raven.onSound && this.popped !== this.beat) { this.popped = this.beat; this.player.raven.onSound({ type: 'pop', point: at, big, hard }); } }; // each white piece going off
    if (this.boom && (this.boom.left -= dt) <= 0) { const { at } = this.boom; this.boom = null; if (!this.still) chase.punch(8); this.wounds.snow(at.clone().setY(0), 50, 6); this.wounds.ring(at.clone().setY(0), 34, 0.6); if (this.player.raven.onSound) this.player.raven.onSound({ type: 'pulverized', point: at }); } // his pieces start to go off
    const bit = this.bitten; if (bit) { bit.t += dt; if (!dead || bit.t > 0.6) this.bitten = null; else if (bit.t > 0.12 && !bit.in) { bit.in = true; bit.art.swallow(); } } const flatIn = this.stamped && dead ? this.stamped.t : -1; this.player.setVisible(!dead || game.over.how === 'beaten' || !!this.bitten && bit.t < 0.14 || flatIn >= 0 && flatIn < 0.05); const g = p.grabbed, eater = g && this.giants.get(g.giant); if (g) { this.eater = eater; const left = g.giant.eatAt - g.giant.t + (1 - alpha) * TICK; this.player.dropTo = eater && g.giant.state === 'eat' && left < EAT.drop ? { at: eater.throat.add(V(0, 0.2, 0)), k: clamp01(1 - (left - 0.04) / (EAT.drop - 0.04)) } : null; } else this.player.dropTo = this.bitten ? { at: bit.art.throat, k: clamp01(bit.t / 0.13), bite: true } : null; for (const [t, a] of this.giants) a.force = t.holding && !p.frozen ? game.struggle || 0 : 0; this.player.eye = this.camera.quaternion; { let near = Infinity, way = null; for (const t of game.giants) { const d = t.dead ? Infinity : t.pos.distanceTo(p.pos); if (d < near) { near = d; way = t.pos.clone().sub(p.pos); } } if (way) { way.applyQuaternion(p.rot.clone().invert()); way = Math.atan2(-way.x, -way.z) - 0.42; } Object.assign(this.player.raven.mood, { near, way }); } if (p.frozen) { const g = this.player.group; g.position.lerpVectors(p.prevPos, p.pos, alpha); if (p.grabbed) g.quaternion.slerp(p.rot, 1 - Math.exp(-10 * dt)); (this.ice ||= new IceBlock(this.scene)).show(!dead, g.position, g.quaternion, p.frozen.t, p.frozen.k, this.still ? 9 : game.time - p.frozen.tapped); this.player.chill(dt); } else { if (this.ice) this.ice.show(false); this.player.update(p, alpha, dt); }
    this.flaps(game);
    this.sight(HID.slack); for (const t of game.giants) { let a = this.giants.get(t); if (!a) { this.giants.set(t, a = this.drawn(t)); if (game.time > 1 && t.downAs !== 'snow' && !t.perched && !t.beast) this.wounds.snow(t.pos.clone().addScaledVector(t.forward, 4), 26, 2.8); } a.halos.dim = 1 - a.ward.on; a.hid = this.hides(t, a, game); if (!a.hid || t.aloft || t.grand || t.rides || t.beast || t.stage && t.stage !== 'rest' || !(a.owed + dt < HID.every)) { a.update(t, alpha, (a.owed || 0) + dt); a.owed = 0; } else a.owed += dt; a.ward.update(t, dt); if ((t.warrior || t.stone || t.king) && a.twinkle) a.twinkle(t, alpha, dt, this.camera.position);
      if (t.king) { if (t.dead) { this.topples(t, a); continue; } this.blows(t, dt); }
      if (t.beast) { this.falls(t, a); continue; } if (t.stone && t.dead) { if (!a.broken && (t.deadFor > 0.22 || t.deadFor > 0.05 && this.reaches(t, chase.position, p.vel, 4))) this.tumble(t, a, p); continue; }
      if (t.rides) { for (const h of a.over()) this.crumble(h); for (const s of t.body.prints || []) this.snow.stamp(s.a, s.b, s.r); if (t.stage === 'cry' && !t.dead && dt) this.wounds.breath(t.point('eyes').addScaledVector(t.way, 1.5), t.way.clone().multiplyScalar(2.2).add(t.vel.clone().multiplyScalar(0.1)), 0.8); if (t.charging && dt) for (let i = 0; i < 2; i++) this.wounds.breath(t.hand.addScaledVector(t.way, -2 * i), t.way.clone().negate()); } /* the line she takes hangs in the air behind her */
      if ((t.aloft || t.grand) && t.dead) { if (!a.death) a.broken = true; continue; } // she sees to her own end (HexArt.fall)
      if ((t.perched && t.dead || a.rank === 'shattered' || a.rank === 'pulverized') && !a.broken && (t.deadFor > 0.22 || t.deadFor > 0.05 && this.reaches(t, chase.position, p.vel))) // before the camera gets to it, so the body never fades out and comes back as pieces
        { a.broken = true; const w = this.wounds, mid = t.point('chest'); const fuse = a.rank === 'pulverized' ? RANK.fuse : 0; if (fuse) this.boom = { left: fuse * 0.85, at: mid.clone() }; w.shatter(a.slabs().filter((s) => s.bone !== 'neck'), mid, { out: fuse ? 13 : 12, lift: fuse ? 7 : 9, push: p.vel, spin: fuse ? 9 : 5, fuse }); w.cut(t.point('chest').add(V(0, 2, 0)), UP, { k: 1.2, chips: 16, chunks: 3, drops: 8, up: 4, speed: 8 }); /* the neck goes to splinters: whole, it looks like a second head */ if (t.perched) this.flare(mid, 3); else { w.snow(t.pos, 30, 3.4); w.ring(t.pos, 24, 0.6); } for (const c of t.capsules()) w.cut(c.a, UP, { k: 1, chips: 2, drops: 6, up: 9, speed: 6 }); }
      if (a.rank === 'tortured' && !a.broken && t.deadFor >= RANK.torture) { a.broken = true; const w = this.wounds, mid = t.point('chest').setY(0.2); w.shatter(a.slabs(), mid, { out: 9, lift: 13, spin: 6 }); for (const c of t.capsules()) { w.cut(c.a, UP, { k: 1.1, chips: 5, chunks: 1, drops: 4, up: 12, speed: 8 }); w.bloom(c.a, 3, 1.4); } w.snow(mid, 60, 4.5); w.ring(mid, 22, 0.6); w.ring(mid, 13, 0.4); } // face down in the snow: it all goes up
      if (a.rank === 'iced' && !a.broken && t.pose.fall > 0.12 && game.world.raycast(t.point('chest'), dir(t.point('headTop').sub(t.point('chest'))), 2.6)) this.smash(a, t); // toppled into a house
      if (a.rank === 'melted' && !a.broken && a.melt < 0.97) { const c = t.capsules(), at = c[Math.floor(Math.random() * c.length)].a.clone(); at.y = Math.max(0.2, at.y - a.sunk); if (Math.random() < dt * 46) this.wounds.water.add(at.addScaledVector(V(Math.random() - 0.5, 0, Math.random() - 0.5), 2.2), V(0, -1, 0), { size: V(0.2, 0.3, 0.2), life: 2, color: Math.random() < 0.5 ? 0x19c8f2 : 0x7ff3ff, drop: 14 }); if (Math.random() < dt * 14) this.puffs.add(at, V(0, 3, 0), { size: 0.2, grow: 0.6, life: 1.1, color: 0xf4faff, alpha: 0.4, puff: true, drag: 0.4 }); }
      if (!t.dead) for (const k of ['L', 'R']) for (const [part, off, left] of [['wrist' + k, t.severed[k], t.injured[k]], ['heel' + k, t.footless[k], t.injured.knee - GIANT.footGrows]]) if (off && left < GIANT.buds && Math.random() < dt * 60) { // frost drawn in to a limb that's growing back
        const at = t.point(part), v = V(Math.random() - 0.5, Math.random() * 0.7 + 0.1, Math.random() - 0.5).normalize(); this.puffs.add(at.clone().addScaledVector(v, 2.2), v.multiplyScalar(-4.6), { size: 0.12, grow: -0.05, life: 0.46, color: 0xd8f8ff, alpha: 1, drag: 0 }); }
      if (t.drummer && !t.dead && t.act === 'horn' && t.acted > DRUM.blow && t.acted < DRUM.horn - 0.4 && Math.random() < dt * 30) this.wounds.breath(a.bell, a.blows.clone(), 2.2);
      if (a.roaring > 0.4 && !throwing(t) /* or his breath hides the ice in his hand */ && Math.random() < dt * (a.hush ? 7 : 40)) this.wounds.breath(t.point('mouth'), a.face.clone()); if (!t.downAs && a.kneeling === false && (t.state === 'kneel' || (t.state === 'fall' && t.t > 0.55))) { a.kneeling = true; this.wounds.snow(t.point('knee' + t.kneeSide), 16, 1.6); } else if (t.state !== 'kneel' && t.state !== 'fall') a.kneeling = false; if (t.dead && !a.broken && a.rank !== 'melted' && t.deadFor > 0.8 && Math.random() < dt * 10) { const c = t.capsules()[Math.floor(Math.random() * t.capsules().length)]; this.puffs.add(c.a.clone().lerp(c.b, Math.random()), V(0, 3 + Math.random() * 2, 0), { size: 0.2, grow: 1, life: 1.4, color: 0xf4faff, alpha: 0.6, drag: 0.3, puff: true }); }
      if (t.downAs === 'snow' && t.t > 1.8 && t.t < 3.8 && Math.random() < dt * 60 * this.wounds.few) { const n = ['shoulderL', 'shoulderR', 'headTop', 'chest', 'elbowL', 'elbowR'][Math.floor(Math.random() * 6)], at = t.point(n); if (at.y > 0.5) this.puffs.add(at.add(V(Math.random() - 0.5, 0.6, Math.random() - 0.5).multiplyScalar(1.8)), V((Math.random() - 0.5) * 2, -1 - Math.random() * 3, (Math.random() - 0.5) * 2), { size: 0.12, grow: 0.3, life: 0.8, color: 0xffffff, alpha: 0.75, puff: true, drag: 0.6 }); } // snow slides off it
      if (!t.dead) this.weep(t, a, dt); }
    for (const h of p.hooks) seat(h, h.giant && this.giants.get(h.giant), p.pos, alpha, dt);
    for (const b of this.burrows) b.update(dt); if (this.burrows.some((b) => !b.stays)) this.burrows = this.burrows.filter((b) => b.stays || b.dispose());
    for (const [t, a] of this.giants) if (!game.giants.includes(t)) { a.dispose(); this.giants.delete(t); }
    if (game.graves?.length || this.remains) (this.remains ||= new Remains(this.scene)).update(game, dt);
    this.lump.update(game, alpha, dt, this.camera.position, (at, b) => { if (b.age > 0.06 && !b.back && Math.random() < dt * 45) /* none behind one she sent back: she'd be looking at it through them */ this.puffs.add(at.clone().addScaledVector(dir(b.vel), -3), dir(b.vel).multiplyScalar(6).add(V(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(3)), { size: 0.3, grow: 1.4, life: 0.55, color: 0xeaf5fd, alpha: 0.5, puff: true, drag: 2 }); });
    this.waves(game, alpha); this.stares(game, alpha, dt); if (this.blasts) this.blasts = this.blasts.filter((b) => b.update(dt) || b.dispose());
    if (!dead) this.plow(game, p); this.king(game.boss, alpha, dt);
    this.shades(game); this.timber.update(game, alpha, dt);
    this.kicks.update(p, dead, dt, this.camera.position, this.player.hands[HANDS.hook]);
    this.fire.update(game, this.player, dt, this.wounds.few ?? 1, this.camera.position); if (this.fire.out) { this.fire.out = false; if (!dead) for (let i = 0; i < 7 * (this.wounds.few ?? 1); i++) this.puffs.add(this.player.hands[i % 2].clone().lerp(p.pos, Math.random()), p.vel.clone().multiplyScalar(0.7).add(V(Math.random() - 0.5, 1.5, Math.random() - 0.5)), { size: 0.07, grow: 0.2, life: 0.6, color: 0x8d93a3, alpha: 0.4, puff: true, drag: 1 }); } // a last bit of smoke
    if (!dead) this.scuff(p, dt); if (!dead && (p.wallSlide || p.wallRun && p.wallRun.braking)) this.carve(p, dt);
    this.tread(game, p, dead);
    const spot = this.player.group.position, carry = spot.clone().sub(this.spot || spot); this.spot = spot.clone(); if (carry.length() > 5) carry.set(0, 0, 0);
    const chop = p.chop || p.grabbed && p.grabbed.chop; this.trails.forEach((t, i) => { const on = !dead && !p.fire && !this.player.ropes[i].out && (this.player.cutting && p.attacking && p.cutHands[i] && p.slash <= 0.2 || p.evade || chop && i === (chop.arm > 0 ? 1 : 0) && chop.t > CHOP.hit - 0.1 && chop.t < CHOP.hit + 0.03); const hand = this.player.hands[i], tip = this.player.tips[i], wide = on && !p.evade && !chop; t.update(dt, on && SWINGS.gold ? hand.clone().lerp(tip, 0.25) : null, tip, carry);
      // Every slash sweeps a blade of air past the axes along the same path, one for each axe that's cutting. Its edge is as far out as the cut really reaches.
      const out = tip.clone().sub(spot), far = out.length(), { tilt, pitch, side } = p.slice, ahead = V(0, Math.sin(pitch), -Math.cos(pitch)).applyQuaternion(p.rot), over = V(-side * Math.cos(tilt), Math.sin(tilt), 0).applyQuaternion(p.rot);
      const off = ahead.cross(over).normalize(); out.addScaledVector(off, -out.dot(off) * 0.55 * (1 - this.player.steeped)).normalize(); // a level or slanted one stays in the plane of the slice, wherever the axe was held
      const edge = Math.max(far + 0.12, game.cutReach), from = wide && far > 0.5 && out.dot(ahead) > 0; this.air[i].update(dt, from ? spot.clone().addScaledVector(out, Math.max(far + 0.06, edge * (SWINGS.gold ? 0.7 : 0.9))) : null, spot.clone().addScaledVector(out, edge), carry); });
    this.cables.forEach((c, i) => this.cable(c, p.hooks[i], this.player.reelPoint[i], p, dead, dt)); this.powers.update(game, this.player, alpha, dt, carry, this.wounds.few ?? 1);
    chase.apply(this.camera); if (!chase.free) { this.stage(game, chase, dt); this.under(game, dt); this.floor(game, chase, dt); } /* the gym's own camera stays where you put it */ this.camera.position.y = Math.max(this.camera.position.y, DEEP + 0.3); // never under the snow
    this.camera.updateMatrixWorld();
    this.sight(1); for (const [t, a] of this.giants) if (a.hid) { a.hid = this.hides(t, a, game); if (!a.hid && a.owed) { a.update(t, alpha, a.owed); a.owed = 0; } } // she turned round this very frame
    inTurn([...this.giants.values()], this.camera.position); if (this.ymir) this.ymir.art.halos.tall(this.renderer.domElement.height / 2); for (const [t, a] of this.giants) { a.halos.points.visible = a.group.visible = shown(a) && !a.hid; a.group.asleep = a.hid && a.owed > 0; a.halos.tall(this.renderer.domElement.height / 2); a.material.userData.near.value = chase.still ? 0.3 : t.dead && !chase.free && !['shattered', 'tortured', 'pulverized'].includes(a.rank) ? 8.7 * clamp01((t.deadFor - (a.rank !== 'killed' ? 0.2 : 0)) / 0.1) : 0; } // only a dying one, which the camera flies through, dissolves at the lens
    this.heap.update(dt, this.camera.position); if (this.nudge) { chase.punch?.(this.nudge.punch); chase.jolt?.(this.nudge.jolt); /* a Gallery angle has no kick */ this.nudge = null; } this.rubble.update(dt, this.camera.position); if (dead && p.frozen) p.frozen.bits = this.rubble.middle(); this.wounds.update(dt, this.camera.position, game.world); this.storm.update(dt, this.camera.position); if (this.look) { const light = this.still ? 0 : glareNow(); this.look.strike(light); }; this.sparks.update(dt); this.puffs.update(dt, this.camera.position); this.wisps.update(dt); const windy = p.outside > 0 && !dead && this.gale || null; this.gust.update(dt, windy, this.player.group.position, this.camera.position); this.snowfall.update(this.camera.position, dt, p.outside > 0 && !dead && this.gale ? this.gale.clone().multiplyScalar(55) : null);
    const f = this.camera.position; follow(this.sun, SUN, f.x + chase.look.x * 32, f.z + chase.look.z * 32);
  }
  // Sliding on a wall: her arm and her boots rub off a little dust and snow, and now and then a splinter. Braking there, a lot more.
  carve(p, dt) {
    const run = p.wallSlide ? null : p.wallRun, { n, speed = run ? p.speedXZ : 0, along = 0, on } = run || p.wallSlide, w = this.wounds, art = this.player, fast = clamp01(Math.hypot(speed, along) / 10), few = (w.few ?? 1) * (run ? 1.5 : 1), hand = (run ? run.side : art.near) > 0 ? 'wristR' : 'wristL', rand = () => V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), from = (k) => art.group.localToWorld(art.joints[k].clone());
    if (Math.random() < dt * few * (4 + 14 * fast)) w.chip(from(hand), n.clone().multiplyScalar(1 + 2 * Math.random()).addScaledVector(rand(), 2).add(V(0, 1 + 1.5 * Math.random(), 0)), 0.03 + Math.random() * 0.05, { color: on ? (Math.random() < 0.5 ? 0xbfe6f5 : 0x8fd0ea) : WOOD[Math.floor(Math.random() * 3)], life: 0.5 });
    for (const k of ['toeL', 'toeR', hand]) if (Math.random() < dt * few * (6 + 20 * fast)) this.puffs.add(from(k).addScaledVector(rand(), run ? 0.35 : 0), n.clone().multiplyScalar(0.5 + Math.random()).add(V(0, 0.8, 0)).addScaledVector(rand(), run ? 2.5 : 0), { size: run ? 0.015 + 0.04 * Math.random() : 0.03, grow: 0.12, life: 0.35 + Math.random() * 0.2, color: Math.random() < 0.6 ? 0xffffff : 0xe2d3c0, alpha: 0.6, puff: true });
  }
  // Out of hearts, the picture looks down at you from behind, from wherever the giant isn't in the way. A blow you get up from leaves the camera alone. Mike: "Just don't fuck with the camera on stuns".
  floor(game, chase, dt) {
    const p = game.player, st = !p.grabbed && game.over?.how === 'beaten' && p.stun, on = !!st; let s = this.fallen; if (!s) { if (!on) return; s = this.fallen = { k: 0, turn: null }; }
    s.k = clamp01(s.k + (on ? dt / 0.22 : -dt / 0.3));
    if (!s.k && !on) { this.fallen = null; return; }
    const look = this.player.group.position.clone().setY(this.player.group.position.y * 0.5 + 0.7), far = Math.max(1, 1.25 / this.camera.aspect) ** 0.8, spot = (turn, up) => look.clone().add(V(0, 0, 4.3 * far).applyAxisAngle(UP, chase.yaw + turn)).add(V(0, up, 0));
    if (s.turn === null) { let best = -9; for (const up of [2, 3.4]) for (const turn of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) { // how far round to stand
      const at = spot(turn, up), w = at.clone().sub(look), l = w.length(), hit = game.world.raycast(look, w.divideScalar(l), l + 0.4); let room = 1.2; for (const t of game.giants) if (!t.dead) for (const c of t.capsules()) for (const u of [0.35, 0.55, 0.75, 1]) { const q = look.clone().lerp(at, u); room = Math.min(room, q.distanceTo(closestOnSegment(q, c.a, c.b)) - c.r); }
      const score = room - Math.abs(turn) * 0.5 - (up > 3 ? 0.3 : 0) - (hit ? 2 : 0); if (score > best) { best = score; s.turn = turn; s.up = up; } } }
    const at = spot(s.turn, s.up), w = at.clone().sub(look), l = w.length(), hit = game.world.raycast(look, w.divideScalar(l), l + 0.4); if (hit) at.lerpVectors(look, at, Math.max(0.35, (hit.dist - 0.4) / l));
    const k = s.k * s.k * (3 - 2 * s.k), c = this.camera, from = c.quaternion.clone(); c.position.lerp(at, k); c.quaternion.copy(from).slerp(c.quaternion.clone().setFromRotationMatrix(new THREE.Matrix4().lookAt(at, look, UP)), k);
  }
  // In a giant's fist the camera comes round to its face, close enough to see you in there and to see you go in. The mouse still swings it round.
  // Stamped on: the view stays, backs off low and looks at the foot that's standing on you.
  under(game, dt) {
    const s = this.stamped; if (!s) return; if (!game.over) { this.stamped = null; return; }
    s.t += dt; const j = s.giant.joints, foot = j['heel' + s.side].clone().lerp(j['toe' + s.side], 0.5).setY(0.9), c = this.camera;
    if (!s.at) { // out from the leg, on the side she was looking from if nothing's in the way
      const from = Math.atan2(c.position.x - foot.x, c.position.z - foot.z), body = flat(s.giant.pos.clone().sub(foot)); let best = null;
      for (const a of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1]) { const d = V(Math.sin(from + a), 0.2, Math.cos(from + a)).normalize(), hit = game.world.raycast(foot, d, 9), room = Math.min(hit ? hit.dist - 0.6 : 8.4, 8.4) - 5 * Math.max(0, dir(d.clone().setY(0)).dot(dir(body)) - 0.1); if (!best || room > best.room + 0.8) best = { room, at: foot.clone().addScaledVector(d, Math.max(3.5, Math.min(hit ? hit.dist - 0.6 : 8.4, 8.4))) }; }
      s.at = best.at; s.look = foot.clone().add(V(0, 0.9, 0));
    }
    const k = smooth(s.t / 0.5), q = c.quaternion.clone(), near = s.at.clone().lerp(s.look, 0.12 * smooth(s.t / 3)), jolt = 0.16 * Math.exp(-7 * s.t) * Math.sin(s.t * 60); c.position.lerp(near, k); c.position.y += jolt; const to = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(c.position, s.look, UP)); c.quaternion.copy(q).slerp(to, k);
  }
  stage(game, chase, dt) {
    const p = game.player, g = p.grabbed, eaten = game.over && game.over.by === 'eaten' && this.eater, t = g ? g.giant : eaten && this.scene3 ? this.scene3.t : null;
    if (t && (!this.scene3 || this.scene3.t !== t)) this.scene3 = { t, side: g.side === 'L' ? 1 : -1, yaw: chase.yaw, at: null };
    const s = this.scene3; if (!s) return; if (eaten) s.over = true; else if (s.over) { this.scene3 = null; return; } s.k = clamp01((s.k || 0) + (t ? dt / 0.45 : -dt / 0.3)); if (!s.k && !t) { this.scene3 = null; return; }
    if (t) {
      const left = g ? t.eatAt - t.t + (1 - this.alpha) * TICK : 0, up = clamp01((EAT.raise - left) / 0.45), drop = g ? clamp01((EAT.drop - left) / EAT.drop) : 1, now = (n) => { const v = t.prevLocal[n].clone().lerp(t.local[n], this.alpha); return v.applyAxisAngle(UP, t.yaw).add(t.pos); }, face = now('mouth'), f = t.forward, hand = g ? now('wrist' + g.side).lerp(now('fingers' + g.side), 0.6) : face, apart = clamp01((face.distanceTo(hand) - 2.5) / 5), look = face.clone().lerp(hand, g ? (0.5 + 0.4 * apart) * (1 - 0.6 * drop) : 0).add(V(0, g ? -0.25 * up : -0.9, 0));
      const tall = Math.max(1, 1.25 / this.camera.aspect) ** 0.9, far = (1 - 0.14 * drop * (g ? 1 : 0)) * (1 + 0.3 * Math.abs(Math.sin(chase.yaw - s.yaw)) * up) * tall; // further back on a narrow screen, and closer as you fall in
      const swing = chase.yaw - s.yaw, turn = Math.max(-0.85, Math.min(0.85, Math.atan2(Math.sin(swing), Math.cos(swing))));
      const spot = (side, lift = 0) => { const w = f.clone().multiplyScalar(3.8).addScaledVector(V(-f.z, 0, f.x), side * 1.9).add(V(0, 0.4 + lift + 1.7 * up * (g ? 1 : 0.3), 0)).multiplyScalar(far).applyAxisAngle(UP, turn), at = look.clone().add(w); for (const c of t.capsules()) { const q = closestOnSegment(at, c.a, c.b), n = at.clone().sub(q), l = n.length(); if (l < c.r + 0.9 && l > 0.01) at.addScaledVector(n, (c.r + 0.9 - l) / l); } return at; };
      const open = (at, from = look) => { const w = at.clone().sub(from), l = w.length(), hit = game.world.raycast(from, w.divideScalar(l), l + 0.5); return hit ? hit.dist / l : 1; }, clear = (at) => Math.min(open(at), g ? open(at, hand) : 1);
      if (clear(spot(s.side, s.lift || 0)) < 1 && !(s.keep > 0)) { let best = [clear(spot(s.side, s.lift || 0)), s.side, s.lift || 0]; for (const [side, lift] of [[s.side, 0], [-s.side, 0], [0, 0.4], [s.side, 2], [-s.side, 2], [0, 3]]) { const c = clear(spot(side, lift)); if (c > best[0] + 0.02) best = [c, side, lift]; } [, s.side, s.lift] = best; s.keep = 0.6; } s.keep = (s.keep || 0) - dt; // something in the way: the best other place to stand
      const at = spot(s.side, s.lift || 0), ease = s.at ? 1 - Math.exp(-7 * dt) : 1; (s.at || (s.at = at.clone())).lerp(at, ease); (s.look || (s.look = look.clone())).lerp(look, ease);
      const free = open(s.at, s.look); s.shown = s.at.clone(); if (free < 1) s.shown.lerpVectors(s.look, s.at, Math.max(0.3, free - 0.08));
    }
    const k = s.k * s.k * (3 - 2 * s.k), c = this.camera, from = c.quaternion.clone(); c.position.lerp(s.shown, k); const to = c.quaternion.clone().setFromRotationMatrix(new THREE.Matrix4().lookAt(s.shown, s.look, UP)); c.quaternion.copy(from).slerp(to, k);
  }
  // Cut ice bleeds water: a cut leg or wrist gushes, then drips. The snow gets wet where it lands.
  weep(t, a, dt) {
    const wet = a.wet || (a.wet = {}), since = (k, hurt) => (wet[k] = hurt ? (wet[k] || 0) + dt : 0), ease = (at, k, low) => (low + (1 - low) * clamp01((at - k) / -0.6)) * (1 - 0.8 * clamp01((at - 8) / 6)) /* a cut is for good, so after a while it only drips */, beat = 0.88 + 0.12 * Math.sin(this.beat * 9);
    const run = (name, at, way, speed, k, wide = 1) => { const spot = this.wounds.gush(t.id + name, at, way, speed, k * beat, dt, wide); if (Math.random() < dt * 20) this.snow.stamp(spot, spot, 0.7 + 0.5 * k, 0.75); };
    for (const s of ['L', 'R']) if (since('knee' + s, t.injured.knee > 0 && t.cutLegs[s])) { 
      const k = ease(wet['knee' + s], 2.2, 0.7), { at, way } = a.stubAt('foot', s); run('knee' + s, at, dir(way.setY(Math.max(way.y, 0) + 0.75)), 9.5 * (0.35 + 0.65 * k), k, 1.6);
    }
    for (const s of ['L', 'R']) if (since(s, t.injured[s] > 0)) { const k = ease(wet[s], 2.2, 0.6), off = t.severed[s] && a.stubAt('hand', s), at = off ? off.at : a.spotNow('hand' + s); run('hand' + s, at, off ? off.way : dir(at.clone().sub(t.point('chest')).setY(1.4 * k)), 7 * (0.25 + 0.75 * k), k, off ? 1.5 : 1); } // off at the wrist, it pours straight out of the stump
  }
  // Whatever touches the snow plows it aside: you, giants' feet, and bodies that have come down.
  tread(game, her, dead) {
    const p = onFoot(her);
    const s = this.snow, up = p.pos.y > 2.2, at = p.pos.clone(), from = this.trod && this.trod.distanceTo(at) < 3 ? this.trod : at;
    if (!dead && p.grounded) { s.stamp(from, at, p.sliding ? 1.25 : 0.56, 1, up); this.trod = at; if (p.runSpeed > 5 && !up !== p.sliding && Math.random() < p.runSpeed * 0.022 * this.wounds.few) this.wounds.shards.add(at.clone().add(V(Math.random() - 0.5, -0.6, Math.random() - 0.5)), p.vel.clone().multiplyScalar(0.35).add(V((Math.random() - 0.5) * 2, 1 + Math.random(), (Math.random() - 0.5) * 2)), { size: V(0.04, 0.05, 0.03), life: 0.5, color: BRIGHT[1], drop: 15, bounce: 0 }); } else if (!dead && p.wallRun && p.pos.y < 1.65) { const foot = at.addScaledVector(p.wallRun.n, -0.35), k = Math.min(1, 1.05 - (p.pos.y - 1) * 1.6); if (k > 0.05) s.stamp(this.trod && this.trod.distanceTo(foot) < 3 ? this.trod : foot, foot, 0.5, k); this.trod = foot; } else this.trod = null; // a wall run that starts low still plows what's piled against the wall
    // An axe head hanging in the snow only scratches it (the blade reaches a bit below the tip): a thin, shallow line beside your own track.
    this.player.tips.forEach((tip, i) => { const low = !dead && p.grounded && tip.y < p.pos.y - 1.025 + (up ? ROOF_DEEP : DEEP) + 0.1, was = this.scratch[i]; if (low) s.scratch(was && was.distanceTo(tip) < 3 ? was : tip, tip, up); this.scratch[i] = low ? tip.clone() : null; });
    if (!dead) this.shed(p); this.loose.update(this.dt, p.pos);
    for (const t of game.giants) { if (t.beast) { if (!t.dead) for (const o of t.prints || []) s.stamp(o.a, o.b, o.r); continue; } const a = this.giants.get(t); if (a && (a.broken || a.melt > 0) || t.downAs === 'snow' && t.t < 3) continue;
      for (const k of ['L', 'R']) { this.footfall(a.prints ||= {}, k, t.point('heel' + k), t.point('toe' + k), p.pos, t.king ? 1 : undefined, t.size || 1); if (t.down) { const n = t.point('knee' + k); if (n.y < 1.6) s.stamp(n, n, 1.7, 1, false, 1.3); } }
      if (t.dead && t.pose.fall > 0.6) for (const c of t.capsules()) if (Math.min(c.a.y, c.b.y) < c.r + 0.8) s.stamp(c.a, c.b, c.r * 1.7);
    }
    s.update(this.dt, p.pos); this.clods.update(this.dt);
  }
  // One foot of something big. It leaves a print where it comes down, a new one only when it has moved, and its claws drag a little as it lifts. `low`: how low it is when it's down.
  footfall(prints, k, heel, toe, eye, low = 0.42, size = 1) {
    const y = Math.min(heel.y, toe.y), was = prints[k] ||= { down: false, at: V(1e6, 0, 0), toe, age: 0 }, on = y < low, s = this.snow; was.age += this.dt;
    if (on && (Math.hypot(heel.x - was.at.x, heel.z - was.at.z) > 1.5 || was.age > 25)) {
      if (Math.abs(heel.y - toe.y) > 0.5 * size) s.stamp(toe, toe, 1.1 * size, 1, false, 1 + Math.random() * 0.99); // up on its claws
      else { s.print(heel, toe, k === 'R'); if (!was.down && Math.hypot(heel.x - eye.x, heel.z - eye.z) < 80) this.clods.round(heel, toe, Math.round(16 * this.wounds.few), eye); }
      was.at.copy(heel); was.age = 0;
    } else if (!on && y < low + 0.14 && was.down && was.toe.distanceTo(toe) < 1) { s.stamp(was.toe, toe, 0.42, 0.42, false, 1 + Math.random() * 0.99); }
    if (on) was.down = true; else if (y >= low + 0.4) was.down = false; was.toe = toe.clone(); return on;
  }
  // Snow on ledges, beams and eaves breaks off where you touch it, in chunks that fall past you.
  shed(p) {
    const from = p.prevPos, far = from.distanceTo(p.pos), n = Math.min(4, 1 + Math.floor(far / 0.6)), w = this.wounds, r = () => Math.random() - 0.5;
    for (let i = 1; i <= n; i++) { const at = from.clone().lerp(p.pos, i / n);
      for (const o of this.loose.touch(at.clone().add(V(0, -0.8, 0)), at.clone().add(V(0, 0.6, 0)), 0.42)) {
        if (o.press) this.snow.stamp(o.a, o.b, 1.3, 1, true); const big = Math.min(0.6, 0.16 + o.r * 0.7), many = 5 + Math.min(14, o.a.distanceTo(o.b) * (1 + o.r * 4) * 1.6);
        for (let k = 0; k < many * w.few; k++) { const s = big * (0.5 + Math.random() * 0.8); w.shards.add(o.a.clone().lerp(o.b, Math.random()).add(V(r() * o.r, r() * o.r, r() * o.r)), p.vel.clone().multiplyScalar(0.18 + 0.2 * Math.random()).add(V(r() * 3, 0.5 + Math.random() * 1.5, r() * 3)), { size: V(s, s * 0.8, s), life: 1.6 + Math.random(), color: k % 3 ? 0xffffff : 0xdfe9f7, drop: 20, spin: 4, bounce: 0 }); }
        if (this.onShed) this.onShed(o);
      } }
  }
  // What your feet, hands and knees throw up: chips and snow off a wall, and a wisp of snow from a knee slide.
  scuff(her, dt) {
    const p = onFoot(her);
    const w = this.wounds, few = w.few, rand = (k) => V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(k), r = p.wallRun || p.skim, often = (rate) => Math.random() < rate * few * dt;
    if (r && r.kind === 'side') {
      const hand = this.player.hands[r.side > 0 ? 1 : 0].clone(); hand.addScaledVector(r.n, -hand.clone().sub(p.pos).dot(r.n) - 0.46);
      for (let n = 75 * few * dt + Math.random(); n > 1; n--) w.chip(hand, r.n.clone().multiplyScalar(1 + Math.random() * 3).addScaledVector(p.vel, 0.25 + Math.random() * 0.3).add(rand(3)).add(V(0, 1.5, 0)), 0.035 + Math.random() * 0.05, { color: WOOD[Math.floor(Math.random() * 3)], life: 0.4 + Math.random() * 0.4 });
    }
    if (p.grounded && p.sliding) {
      // One faint wisp of powder trailing just behind her, and a few flecks on the ground. Never more than this: the pressed snow is the point.
      const d = dir(flat(p.vel)), k = clamp01(p.runSpeed / 18), at = p.pos.clone().add(V(0, -0.8, 0)).addScaledVector(d, -0.5);
      if (often(26 * k)) this.wisps.add(at.clone().add(rand(0.4)), d.clone().multiplyScalar(p.runSpeed * 0.3).add(V(0, 0.35, 0)), { size: 0.55, grow: 1.1, life: 0.6, alpha: 0.2 * k });
      if (often(14 * k)) w.shards.add(at.clone().add(rand(0.5).setY(-0.1)), d.clone().multiplyScalar(p.runSpeed * 0.4).add(rand(2)).add(V(0, 1, 0)), { size: V(0.05, 0.06, 0.03), life: 0.5, color: BRIGHT[0], drop: 15, bounce: 0 });
    }
  }
  render() { if (this.look) this.look.draw(); else this.renderer.render(this.scene, this.camera); }
  // A red rope with a slight sag that goes straight under load, with her axe at its end, open as a hook. Its own smooth length `c.long`
  // follows the hook's, which moves 5 m a step. It leaves once her arm is up, slowly at first so you see it open, then catches up. The blades open in 0.07 s on the way out, while you can still see them, and close in 0.16 s, the last bit on her arm.
  cable(c, h, from, p, dead, dt) {
    h = seated(h);
    const { m, hook } = c, to = h.target.clone().sub(from), L = to.length() || 1, out = h.state === 'flying' || h.state === 'attached', step = HOOK.speed * dt;
    if (dead || !out && this.player.cutting && p.cutHands && p.cutHands[HANDS.hook]) c.long = 0; else if (out) { c.t = c.was === 'out' ? c.t + (this.player.ropes[HANDS.hook].on > 0.6 ? dt : 0) : 0; c.long = !c.was && h.state === 'attached' ? L : Math.min(L, (c.was === 'out' ? c.long : 0) + (c.t ? step * (c.t < 0.045 ? 0.3 : 2) : 0)); } else if (c.long > 0) c.long = Math.max(0, Math.min(c.long, L) - step);
    c.was = out ? 'out' : 'in'; const on = c.long > 0, stuck = h.state === 'attached' && c.long >= L - 1e-6; hook.u ??= p.form === 'hook' ? 1 : 0; const to1 = p.form === 'hook' || h.size ? 1 : 0, busy = to1 !== hook.u; // it stays in the form she last used (`p.form`)
    hook.lead = busy && !to1 && !this.player.cutting ? (hook.lead || 0) + dt : 0; // winding up, her arm goes first and the blades snap shut near the top, where you see it
    if (h.size || busy && to1 && out && !dt) hook.u = 1; else if (busy && !(to1 && out && !on) && !(hook.lead && hook.lead < 0.09)) { if (hook.u === 1 - to1 && !dead) hook.spark = to1 ? 9 : 3; hook.u = clamp01(hook.u + (to1 ? dt / 0.07 : -dt / (this.player.cutting ? 0.06 : 0.12))); if (hook.u === 0 && !dead) hook.spark = 8; }
    this.player.fold(on, hook.u); m.visible = on; if (!on) { if (hook.spark) { this.sparks.burst(this.player.headPoint, p.vel, hook.spark); hook.spark = 0; } return hook.hide(); }
    const d = dir(to), end = hook.place(from, from.clone().addScaledVector(to, c.long / L), d, h, this.camera.position, stuck), k = c.long / L, sag = (!out ? 0.05 : p.input && p.input.reel ? 0 : 0.012) * L * k, a = m.geometry.attributes.position, b = m.geometry.userData.base;
    if (hook.spark) { this.sparks.burst(hook.mesh.localToWorld(V(0, 0, HUB)), p.vel, hook.spark); hook.spark = 0; }
    const x = d.clone().cross(V(0, 1, 0.001)).normalize(), y = x.clone().cross(d);
    for (let i = 0; i < a.count; i++) { const t = b[i * 3 + 1], r = 0.02 + 0.0011 * L * k * t, q = from.clone().lerp(end, t).addScaledVector(x, b[i * 3] * r).addScaledVector(y, b[i * 3 + 2] * r); q.y -= Math.sin(t * Math.PI) * sag; a.setXYZ(i, q.x, q.y, q.z); }
    a.needsUpdate = true;
  }
}

// Late afternoon: deep blue overhead, melting into peach at the horizon, brighter on the sun's side.
function sky() {
  const g = new THREE.Group(), geo = new THREE.SphereGeometry(900, 40, 24).toNonIndexed(), p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  const stops = [[-0.1, 0xe9c7ad], [0.03, 0xf0ceb0], [0.12, 0xdcc3c4], [0.28, 0xa3b0d2], [0.55, 0x6a8cc4], [1, 0x4468a8]].map(([y, h]) => [y, new THREE.Color(h)]), glow = new THREE.Color(0xffdfa8), flatSun = dir(flat(SUN));
  for (let i = 0; i < p.count; i++) { const d = dir(V().fromBufferAttribute(p, i)); let k = 1; while (k < stops.length - 1 && d.y > stops[k][0]) k++; const [y0, a] = stops[k - 1], [y1, b] = stops[k]; c.copy(a).lerp(b, clamp01((d.y - y0) / (y1 - y0))); c.lerp(glow, 0.6 * clamp01(d.dot(flatSun)) ** 4 * clamp01(1 - d.y * 1.6)); col.set([c.r, c.g, c.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));
  // Clouds are heaps of chunky boulders with flat bottoms, warm where the sun hits and violet below.
  const r = rng(5), pos = [], tint = [], warm = new THREE.Color(0xfff0dc), mid = new THREE.Color(0xe9c9c6), cool = new THREE.Color(0xa9a6cc), base = new THREE.IcosahedronGeometry(1, 1).attributes.position;
  for (let i = 0; i < 15; i++) {
    const a = i / 15 * 6.283 + r() * 0.3, d = 560 + r() * 160, y = 150 + r() * 170, s = 0.75 + r() * 0.8, n = 4 + Math.floor(r() * 3), along = V(Math.cos(a), 0, Math.sin(a));
    for (let k = 0; k < n; k++) { const u = (k + 0.5) / n * 2 - 1, R = (30 * (1 - u * u * 0.7) + r() * 8) * s, o = V(-Math.sin(a) * d, y, Math.cos(a) * d).addScaledVector(along, u * 62 * s).add(V(0, R * 0.12, (r() - 0.5) * 16)), wob = r() * 9, f = [];
      for (let q = 0; q < base.count; q += 3) { for (let m = 0; m < 3; m++) { const b = V().fromBufferAttribute(base, q + m), w = 1 + 0.13 * Math.sin(b.x * 9 + wob) * Math.cos(b.z * 7 + wob); b.multiplyScalar(w); b.y = Math.max(-0.22, b.y * 0.72); f[m] = b.multiply(V(R * 1.25, R, R)).add(o); } const nrm = dir(f[1].clone().sub(f[0]).cross(f[2].clone().sub(f[0]))), l = nrm.dot(SUN) * 0.75 + nrm.y * 0.35; c.copy(cool).lerp(mid, clamp01(l * 1.6 + 0.65)).lerp(warm, clamp01(l * 1.5)); for (const v of f) { pos.push(v.x, v.y, v.z); tint.push(c.r, c.g, c.b); } }
    }
  }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3)); g.add(new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
  g.renderOrder = -1; return g;
}
