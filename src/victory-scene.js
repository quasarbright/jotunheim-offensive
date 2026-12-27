// The picture after Ymir falls: his head stands in the snow of the square, and you stand on top of it with an axe
// planted in front of you. The camera starts on the axe and pulls back until you see what you're standing on.
// Only light colors change, so nothing in the town has to be built again.
import { V, UP, THREE, clamp01, lerp } from './math.js';
import { Game } from './game.js';
import { YmirArt } from './art/ymir.js';
import { YmirShow } from './art/ymirpose.js';

// How long the pull back takes: two bars of the song (audio/kingdom.mp3), which has a beat every 0.484 seconds.
export const BEAT = 0.484, REVEAL = BEAT * 8;
export const SHOT = {
  at: [0, 0, 6], turn: Math.PI * 0.45, // where his head stands and which way it looks, in the middle of the square
  size: 0.88, sunk: 24.6, tilt: 0.05, roll: 0.19, stand: 2.3, // a little smaller than on his shoulders, so you both fit the picture; how much of him is under the snow, how the head leans, and how far forward on it you stand
  body: { at: [-10, 0, -14], turn: 0.5 }, // the rest of him, flat on his back in the snow behind
  near: { eye: [0.55, 0.0, 1.9], to: [0, -0.35, 0], fov: 40 }, // from the middle of your body: right, up, toward the camera
  far: { eye: [-0.9, -2.2, 9.7], to: [0, -1.62, 0], fov: 41 }, tall: { eye: [-1.0, -2.6, 11.5], to: [0, -1.1, 0], fov: 44 }, // tall: a window taller than it's wide
  fit: [1.2, -4.9], // there, what has to show: from the tips of your helmet's horns down to his eyes
};
const DAWN = { sun: 0xffc98a, power: 3.2, fill: 1.55, sky: [1.12, 0.98, 0.9], fog: [60, 700] }, WIND = V(-7, 0.5, 2.5), TALL = 1.05;
const smooth = (x) => { const c = clamp01(x); return c * c * c * (c * (c * 6 - 15) + 10); };

export class VictoryScene {
  constructor(city) { this.city = city; }
  enter(view) {
    this.leave(); this.time = 0; const s = SHOT, game = this.game = new Game(this.city, { seed: 3, giants: false }), p = game.player; view.reset(); game.events.length = 0;
    const { scene, sun } = view, fill = scene.children.find((o) => o.isHemisphereLight), sky = scene.children.find((o) => o.isGroup && o.renderOrder === -1).children.map((m) => m.material), fog = scene.fog;
    const was = { sun: sun.color.clone(), power: sun.intensity, fill: fill.intensity, fog: fog.color.clone(), near: fog.near, far: fog.far };
    sun.color.set(DAWN.sun); sun.intensity = DAWN.power; fill.intensity = DAWN.fill; for (const m of sky) m.color.setRGB(...DAWN.sky); fog.color.multiply(new THREE.Color().setRGB(...DAWN.sky)); [fog.near, fog.far] = DAWN.fog;
    // He is long dead: no light left in his eyes or his armor.
    const lying = (at, turn) => { const y = new YmirShow(V(...at), turn, [[99, { dead: true }]]); for (let i = 0; i < 200; i++) y.tick(0.02); y.pos.copy(y.home); y.prevPos.copy(y.home); y.cold = true; y.blind = 1; return y; };
    this.head = { art: new YmirArt(scene), y: lying(s.at, s.turn) }; this.body = { art: new YmirArt(scene), y: lying(V(...s.at).add(this.out(s.body.at)).toArray(), s.turn - Math.PI + s.body.turn) }; this.head.art.near = this.body.art.near = 0.2; /* no melting away near the lens */ this.head.art.armor.color.setScalar(1.7); // his horns catch the low sun
    this.place = new THREE.Matrix4().makeTranslation(0, -s.sunk, 0).multiply(new THREE.Matrix4().makeTranslation(0, 26, 0)).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(s.tilt, 0, s.roll))).multiply(new THREE.Matrix4().makeScale(s.size, s.size, s.size)).multiply(new THREE.Matrix4().makeTranslation(0, -26, 0));
    this.pose(0); const skull = new THREE.Mesh(this.head.art.model.body, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); skull.matrixAutoUpdate = false; skull.matrixWorld.multiplyMatrices(this.head.art.group.matrixWorld, this.place);
    const foot = V(...s.at).add(this.out([0, 40, s.stand])), hit = new THREE.Raycaster(foot, V(0, -1, 0)).intersectObject(skull)[0];
    p.reset(hit.point.clone().add(V(0, 1, 0)), s.turn); p.rot.setFromEuler(new THREE.Euler(0, s.turn, 0)); p.prevRot.copy(p.rot); p.prevPos.copy(p.pos); Object.assign(p, { grounded: true, victor: true, plant: 0.13 }); p.vel.copy(this.out(WIND.toArray())); this.at = p.pos.clone();
    const axe = view.player.blades[1], steel = axe.material; axe.material = steel.clone(); axe.material.color.setScalar(1.3); // bright steel, so the planted axe reads from afar
    this.stump = this.broken(skull); scene.add(this.stump); this.stump.updateMatrixWorld(true); this.cracks = this.crack(this.stump); scene.add(this.cracks); skull.material.dispose();
    this.undo = () => { scene.remove(this.cracks, this.stump); this.stump.geometry.dispose(); this.stump.material.dispose(); this.cracks.geometry.dispose(); this.cracks.material.dispose(); axe.material.dispose(); axe.material = steel; sun.color.copy(was.sun); sun.intensity = was.power; fill.intensity = was.fill; for (const m of sky) m.color.set(0xffffff); fog.color.copy(was.fog); fog.near = was.near; fog.far = was.far; this.head.art.dispose(); this.body.art.dispose(); view.camera.clearViewOffset(); view.reset(); };
    for (let i = 0; i < 60; i++) view.player.update(p, 1, 1 / 30); // already standing there, not getting into it
  }
  // What's left of the biggest spike of his crown: broken off level, so there's a flat place to stand on the slope of his skull.
  broken(skull) {
    const at = [], color = [], put = (h, k, ...v) => { const c = new THREE.Color(h).multiplyScalar(k); for (const p of v) { at.push(p.x, p.y, p.z); color.push(c.r, c.g, c.b); } }, N = 8, r = [1, 0.92, 1.05, 0.95, 1.06, 0.9, 1.02, 0.96];
    const ring = (y, wide, rough = 0) => r.map((q, i) => { const a = (i + 0.5) / N * Math.PI * 2; return this.spot([Math.cos(a) * 0.66 * wide * q, -1 + y + rough * ((i * 37 % 5) - 2), 0.27 + Math.sin(a) * 0.72 * wide * q]); }), top = ring(0, 0.9), lip = ring(-0.07, 1, 0.012), low = ring(0, 1.3).map((q) => { const h = new THREE.Raycaster(q.clone().add(V(0, 1, 0)), V(0, -1, 0)).intersectObject(skull)[0]; return q.setY(Math.max(q.y - 1.5, Math.min(q.y - 0.12, (h ? h.point.y : q.y - 1.5) - 0.12))); }), mid = this.spot([0, -1, 0.27]);
    for (let i = 0; i < N; i++) { const n = (i + 1) % N, k = 0.94 + (i * 29 % 7) * 0.02; put(0xd5e7f6, k, mid, top[n], top[i]); put(0xf0f8ff, k, top[i], top[n], lip[n], top[i], lip[n], lip[i]); put(0xb4cadd, 0.86 + (i * 13 % 5) * 0.05, lip[i], lip[n], low[n], lip[i], low[n], low[i]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; return m;
  }
  // Where the axe went in: dark cracks running out over his skull, and chips of ice knocked loose.
  crack(skull) {
    const ray = new THREE.Raycaster(), at = [], color = [], dark = new THREE.Color(0x24405e), chip = new THREE.Color(0xe4f1ff), put = (c, ...v) => { for (const p of v) { at.push(p.x, p.y, p.z); color.push(c.r, c.g, c.b); } };
    const on = (x, z, up = 0.012) => { const p = this.spot([x, 1, z]); ray.set(p, V(0, -1, 0)); const h = ray.intersectObject(skull)[0]; return h ? h.point.add(V(0, up, 0)) : p; }, X = -0.16, Z = 0.55, edge = (x, z) => Math.hypot(x / 0.55, (z - 0.27) / 0.6) > 1;
    for (const [turn, long] of [[0.3, 0.6], [1.15, 0.42], [2.1, 0.75], [3.3, 0.5], [4.2, 0.62], [5.3, 0.45]]) { let a = turn, x = X, z = Z, w = 0.04; for (let i = 0; i < 4; i++) { const l = long / 6; if (edge(x + Math.cos(a) * l, z + Math.sin(a) * l)) break; const nx = x + Math.cos(a) * l, nz = z + Math.sin(a) * l, n = w * 0.72, s = Math.sin(a), c = Math.cos(a), A = on(x - s * w, z + c * w), B = on(x + s * w, z - c * w), C = on(nx + s * n, nz - c * n), D = on(nx - s * n, nz + c * n); put(dark, A, B, C, A, C, D); x = nx; z = nz; w = i === 2 ? 0.004 : n; a += i % 2 ? 0.55 : -0.5; } }
    for (const [x, z, r] of [[-0.33, 0.46, 0.04], [0.0, 0.6, 0.05], [0.13, 0.5, 0.03], [-0.2, 0.74, 0.03], [-0.36, 0.3, 0.035], [0.06, 0.72, 0.025]]) { const p = on(x, z, 0), top = p.clone().add(V(r * 0.4, r * 1.3, 0)), k = [0, 1, 2, 3].map((i) => p.clone().add(V(Math.cos(i * 1.6 + x * 9) * r, 0, Math.sin(i * 1.6 + x * 9) * r))); k.forEach((v, i) => put(chip, v, top, k[(i + 1) % 4])); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.computeVertexNormals(); return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }));
  }
  leave() { if (this.undo) this.undo(); this.undo = null; }
  pose(dt) { for (const { art, y } of [this.head, this.body]) art.update(y, 1, dt); this.head.art.loose(this.place); this.body.art.beheaded(); this.head.art.group.updateMatrixWorld(true); }
  frame(view, dt, calm = false) { const step = Math.min(dt, 0.1); this.time += step; this.calm = calm; this.game.player.time += step; this.pose(step); view.update(this.game, this, 1, dt); }
  // From right, up and toward the camera, as you face him, to the town's directions.
  out([x, y, z]) { return V(x, y, z).applyAxisAngle(UP, SHOT.turn - Math.PI); }
  // How far back the camera is, 0 to 1. With `calm` on it's there from the start.
  get back() { return this.calm ? 1 : smooth(this.time / REVEAL); }
  spot(v) { return this.at.clone().add(this.out(v)); }
  get end() { return this.aspect < TALL ? SHOT.tall : SHOT.far; }
  get position() { return this.spot(SHOT.near.eye).lerp(this.spot(this.end.eye), this.back); }
  get look() { return this.spot(SHOT.near.to).lerp(this.spot(this.end.to), this.back).sub(this.position).normalize(); }
  // Stands in for the chase camera.
  apply(c) {
    const a = this.aspect = c.aspect, k = this.back, to = this.spot(SHOT.near.to).lerp(this.spot(this.end.to), k); c.position.copy(this.position); c.fov = lerp(SHOT.near.fov, this.end.fov, k);
    const x = 0.5 + (a < TALL ? 0 : Math.min(0.215, a * 0.14)) * k; let y = 0.5;
    if (a < TALL) { // a tall window: back off until you and his eyes both fit between the words and the buttons
      const edge = (q, side) => document.querySelector(q).getBoundingClientRect()[side] / innerHeight, top = edge('.for-won dl', 'bottom') + 0.02, foot = edge('#keepGoing', 'top') - 0.01, room = Math.max(0.25, foot - top), [high, low] = SHOT.fit, far = c.position.distanceTo(to);
      c.fov = lerp(c.fov, 2 * Math.atan((high - low) / room / 2 / far) * 180 / Math.PI, k); to.y = lerp(to.y, this.at.y + (high + low) / 2, k); y = lerp(0.5, (top + foot) / 2, k);
    }
    c.lookAt(to); c.setViewOffset(a, 1, (0.5 - x) * a, 0.5 - y, a, 1); c.updateMatrixWorld();
  }
}
