// The gym's camera: it circles the hero or a giant, from the scene's own angle or one you pick. No drawing here, so a test can check what it sees.
import { V, clamp } from './math.js';

export const ANGLES = { Front: [0, 0.08], Behind: [Math.PI, 0.12], Left: [-Math.PI / 2, 0.05], Right: [Math.PI / 2, 0.05], Above: [Math.PI, 1.35] };
const ROOM = { hero: 4, giant: 12, lineup: 16 }, LOW = 0.7; // how far around the subject nothing in between is cut away, and how close to the snow it goes
const heading = (stage) => { const p = stage.game.player; return p.speedXZ > 3 ? Math.atan2(-p.vel.x, -p.vel.z) : stage.chase.aimYaw; }; // the way the hero sets off, or looks

export class Orbit {
  constructor() { this.focus = V(0, 8, 85); this.face = 0; this.turn = 0; this.tilt = 0.1; this.far = 20; this.room = 12; this.lift = 0; this.free = true; this.position = V(); }
  get yaw() { return this.face + this.turn + Math.PI; } // it looks back at what it's in front of
  get look() { const c = Math.cos(this.tilt); return V(-Math.sin(this.yaw) * c, -Math.sin(this.tilt), -Math.cos(this.yaw) * c); }
  // The snow stops it from going lower, so what you're watching never leaves the picture.
  place() { this.tilt = Math.max(this.tilt, Math.asin(clamp((LOW - this.focus.y) / this.far, -1, 0.5))); this.position.copy(this.focus).addScaledVector(this.look, -this.far); }
  apply(cam) {
    cam.position.copy(this.position); cam.rotation.set(-this.tilt, this.yaw, 0, 'YXZ'); cam.fov = 50;
    // Whatever stands between you and the subject isn't drawn, as long as that leaves the ground whole down to the bottom of the picture.
    const half = Math.atan(Math.tan(25 * Math.PI / 180) * (1 + 2 * this.lift / innerHeight)), down = this.tilt + half, ground = down > 0.02 ? Math.max(0.2, this.position.y - 0.7) / Math.sin(down) * Math.cos(half) * 0.95 : Infinity;
    cam.near = clamp(Math.min(this.far - this.room, ground), 0.2, 200); cam.updateProjectionMatrix();
  }
  // Turns to a side, or to the scene's own angle. `on` is what it follows, `info` is the scene played through once, `aspect` the picture's shape.
  aim(stage, info, { on, angle, aspect = 1.6 }) {
    const { scene } = stage, first = stage.game.giants[0] || info.stage.game.giants[0], small = on === 'hero' || on === 'hook', own = on === scene.on, preset = ANGLES[angle], [turn, tilt, far] = scene.cam;
    this.face = scene.faces && angle === 'Default' && first ? first.yaw : on === 'boss' ? stage.game.boss.yaw : on === 'lineup' ? Math.PI : small || !first ? heading(stage) : stage.game.giants[0] ? first.yaw : 0;
    [this.turn, this.tilt] = preset || (own ? [turn, tilt] : [0.7, 0.1]); this.far = own ? far : small ? 7 : 24; if (aspect < 1) this.far *= on === 'lineup' ? 1.9 : small ? 1.15 : 1.35;
    this.room = on === 'hero' && scene.spot ? ROOM.lineup : on === 'boss' ? 22 : on === 'lineup' ? ROOM.lineup : on === 'hero' && !info.stage.game.giants.length && !info.states.size || on === 'hook' ? ROOM.hero : ROOM.giant; this.jump = true;
  }
  // `spot` keeps the camera on one place, for scenes about something the hero does to the town.
  // Where the thing it follows is, `part` of the way from the last step to the next.
  static at(stage, info, on, part = 1) {
    const p = stage.game.player, t = stage.game.giants[0]; if (on === 'hero' && stage.scene.spot) return V(...stage.scene.spot); if (on === 'hero') return p.prevPos.clone().lerp(p.pos, part); if (on === 'lineup') return V(0, 8.6, 4); if (on === 'boss') return stage.game.boss.pos.clone().setY(17);
    if (on === 'hook') { const e = info.log.find((x) => x.type === 'attach'); return e ? e.point.clone().setY(Math.max(e.point.y, 0.55)) : p.pos; } if (!t) return V(0, 8, 4);
    if (on === 'giant' && t.beast) return t.prevPos.clone().lerp(t.pos, part).addScaledVector(t.up, 1.8);
    if (on === 'giant') { const fall = t.pose.fall || 0; if (t.downAs) return t.point('chest').lerp(t.point('pelvis'), 0.5).setY(4.6); return t.prevPos.clone().lerp(t.pos, part).setY(8.4 - 4 * fall).addScaledVector(t.forward, 6 * fall); }
    const yaw = t.yaw, now = t.point(on); return now || t.pos.clone().setY(8);
  }
  follow(at, on, dt) { if (this.jump || on === 'hero') this.focus.copy(at); else this.focus.lerp(at, 1 - Math.exp(-7 * dt)); this.jump = false; this.place(); }
}
