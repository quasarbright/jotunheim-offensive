// The last cut on Ymir. Time all but stops, his head comes off, the camera swings round to see it, and everything fades to white. The
// white then opens onto the victory scene (src/victory-scene.js). It starts by itself when the fight calls `game.win()`.
import { THREE, V, UP, dir, clamp01, lerp } from './math.js';
import { YmirArt } from './art/ymir.js';

const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); };
// Real seconds from the cut. stop: a dead stop on the hit. pace: how fast time runs after it. white: when the fade starts and is full.
// open: when the victory scene starts behind it, with the song, once the echo has died down (`ECHO` in src/sound.js). clear: how long the white takes to lift.
export const LAST = { stop: 0.14, pace: 0.13, white: [2.3, 3.7], open: 4.7, clear: 1.3, swing: [0.14, 2.9], color: 0xffffff };
// Reduce Motion: over sooner, the camera stays where it was, and it fades to the soft gray of the snowy sky.
export const GENTLE = { stop: 0, pace: 0.3, white: [0.7, 2.1], open: 2.7, clear: 1.6, swing: null, color: 0xb9c8d4 };
const HEAD = ['head', 'jaw', 'beardA', 'beardB'], PULL = 9, SPIN = 1.5; // the head falls slower than it would, because you only see its first moment

export class Finale {
  constructor(game, view, calm = false) {
    this.k = calm ? GENTLE : LAST; this.time = 0; this.age = 0; this.game = game; this.view = view; this.boss = game.boss; Object.assign(game.boss, { dead: true, t: 0 }); const p = game.player, art = view.ymir && view.ymir.art;
    this.way = dir(V(p.vel.x, 0, p.vel.z).lengthSq() > 1 ? V(p.vel.x, 0, p.vel.z) : p.input && p.input.look ? V(p.input.look.x, 0, p.input.look.z) : V(0, 0, -1));
    this.cover = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color(this.k.color) }, uOn: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform vec3 uColor; uniform float uOn; void main() { gl_FragColor = vec4(uColor, uOn); #include <colorspace_fragment>\n}'.replace('#include', '\n#include') }));
    this.cover.frustumCulled = false; this.cover.renderOrder = 9999; this.cover.visible = false; view.scene.add(this.cover);
    if (art) { this.neck = this.world((view.ymir.y?.local || this.boss.local).neckSpot).lerp(this.world((view.ymir.y?.local || this.boss.local).neck), 0.5); this.behead(art, p); }
    const c = view.camera; this.from = { at: c.position.clone(), turn: c.quaternion.clone(), fov: c.fov };
  }
  world(v) { return v.clone().applyAxisAngle(UP, this.boss.yaw).add(this.boss.pos); }
  // His head, from exactly where it was on his neck, in a model of its own.
  behead(art, p) {
    const w = this.view.wounds, cut = V(-(p.slashSide || 1), 0, 0).applyQuaternion(p.rot).setY(0).normalize(), way = dir(this.way.clone().addScaledVector(cut, 0.7).add(V(0, 0.25, 0)));
    this.head = new YmirArt(this.view.scene); this.start = {}; for (const n of HEAD) this.start[n] = art.body.bones[n].matrix.clone(); this.stump = V().setFromMatrixPosition(art.body.bones.neck.matrix); this.eyes = art.eyes.material.color.clone();
    this.mid = V(0, 2.4, -0.8).applyMatrix4(art.body.bones.head.matrix); const home = (v) => v.applyAxisAngle(UP, -this.boss.yaw); const off = this.neck.clone().sub(p.pos).setY(0); off.addScaledVector(this.way, -off.dot(this.way)); dir(off); this.fly = home(off.clone().multiplyScalar(7).addScaledVector(this.way, -1).add(V(0, 9.5, 0))); this.axis = home(dir(V(off.z, 0.3, -off.x))); // away from her side, so she's in plain view
    w.slice(this.neck, cut, 11); w.cut(this.neck, way, { k: 1.9, chips: 50, chunks: 7, drops: 60, up: 7, speed: 24 }); w.rush(this.neck, p.vel, 44, { size: 0.5, spread: 13, steam: 12 }); w.bloom(this.neck, 26, 2.6);
  }
  get done() { return this.time >= this.k.open; }
  get gone() { return this.time >= this.k.open + this.k.clear; }
  get white() { const [a, b] = this.k.white, t = this.time; return t < this.k.open ? smooth((t - a) / (b - a)) : 1 - smooth((t - this.k.open) / this.k.clear); }
  // How much game time this much real time is worth.
  step(dt) { this.time += dt; this.now = this.time <= this.k.stop ? 0 : dt * this.k.pace; this.age += this.now; return this.now; }
  // After the picture is ready: his head on its way, him without it, and the camera.
  frame() {
    if (this.head && !this.opened) this.fall(); if (this.neck && !this.opened) { if (this.k.swing) this.aim(this.view.camera); else this.stay(this.view.camera); } this.fade();
  }
  fade() { const w = this.white; this.cover.visible = w > 0.001; this.cover.material.uniforms.uOn.value = w; }
  fall() {
    const art = this.view.ymir && this.view.ymir.art; if (!art) return; const h = this.head, t = this.age, own = h.body.bones, at = this.mid.clone().addScaledVector(this.fly, t).add(V(0, -PULL / 2 * t * t, 0));
    const go = new THREE.Matrix4().makeTranslation(at).multiply(new THREE.Matrix4().makeRotationAxis(this.axis, SPIN * t)).multiply(new THREE.Matrix4().makeTranslation(this.mid.clone().negate())), stump = this.stump.clone().applyMatrix4(go);
    for (const n in own) if (this.start[n]) own[n].matrix.copy(this.start[n]).premultiply(go); else own[n].matrix.makeScale(0, 0, 0).setPosition(stump);
    h.group.position.copy(art.group.position); h.group.rotation.copy(art.group.rotation); for (const n in h.plates) for (const k of ['ice', 'light', 'faint', 'white']) if (h.plates[n][k]) h.plates[n][k].visible = false; h.lids.visible = false;
    const lit = clamp01(1 - t * 2.4); h.skin.userData.glow.value = lit; h.eyes.material.color.copy(this.eyes).multiplyScalar(0.15 + 0.85 * lit); art.beheaded();
  }
  // Round from behind you to in front, so you come at the camera with his head in the air behind you.
  aim(c) {
    const [a, b] = this.k.swing, k = smooth((this.time - a) / (b - a)), hero = this.view.player.group.position, side = V(-this.way.z, 0, this.way.x).multiplyScalar(this.side ||= this.clear());
    const to = this.neck.clone().lerp(hero, 0.3 + 0.42 * k).add(V(0, 1.6 - 0.5 * k, 0)), was = this.from.at.clone().sub(to), end = this.way.clone().multiplyScalar(12).addScaledVector(side, 6.5).add(V(0, -0.6, 0));
    const angle = Math.atan2(was.x, was.z); let turn = Math.atan2(end.x, end.z) - angle; const want = Math.sign(side.clone().cross(this.way).y) || 1; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); if (Math.sign(turn) !== want && Math.abs(turn) > 2.6) turn += want * Math.PI * 2;
    const far = lerp(Math.hypot(was.x, was.z), Math.hypot(end.x, end.z), k), y = angle + turn * k, at = to.clone().add(V(Math.sin(y) * far, lerp(was.y, end.y, k), Math.cos(y) * far)), out = at.clone().sub(to), l = out.length(), hit = this.game.world.raycast(to, out.clone().divideScalar(l), l + 0.5); if (hit) at.copy(to).addScaledVector(out, Math.max(0.3, (hit.dist - 0.6) / l));
    c.position.copy(at); const m = new THREE.Matrix4().lookAt(at, to, UP); c.quaternion.copy(this.from.turn).slerp(new THREE.Quaternion().setFromRotationMatrix(m), smooth((this.time - a) / 0.9)); c.fov = lerp(this.from.fov, c.aspect < 1 ? 62 : 46, k); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  stay(c) { c.position.copy(this.from.at); c.quaternion.copy(this.from.turn); c.fov = this.from.fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); }
  // Her side of him, so she isn't hidden behind his head, unless something's in the way there.
  clear() { const hers = Math.sign(this.view.player.group.position.clone().sub(this.neck).dot(V(-this.way.z, 0, this.way.x))) || 1, room = (s) => { const d = dir(this.way.clone().multiplyScalar(20).add(V(-this.way.z, 0, this.way.x).multiplyScalar(11 * s))), h = this.game.world.raycast(this.neck, d, 20); return h ? h.dist : 20; }; return room(hers) > 12 || room(hers) >= room(-hers) ? hers : -hers; }
  // The victory scene takes over behind the white.
  open() { this.opened = true; if (this.head) this.head.dispose(); this.head = null; }
  leave() { this.open(); this.view.scene.remove(this.cover); this.cover.geometry.dispose(); this.cover.material.dispose(); }
}
