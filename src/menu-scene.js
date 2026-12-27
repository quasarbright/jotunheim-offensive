// The picture behind the main menu: a kill from one of Mike's own runs, an eye blink after the cut. The head tips off a giant with its neck cut clean through,
// and you fly out from behind it with both axes still swinging. It's the real town, hero and giant, stopped like a photograph: nothing moves, not even the snow in the air.
import { V, THREE, clamp01 } from './math.js';
import { Game } from './game.js';
import { TICK } from './config.js';
import { fire } from './art/town.js';

export const SHOT = {
  // The last of her way through the neck, a step at a time: where she is, which way she faces, and how far up the slice is angled. She lets go on step `cut`.
  path: [[115.942, 12.507, 45.08, -0.384, 0.13], [116.384, 12.571, 44.117, -0.362, 0.15], [116.809, 12.647, 43.149, -0.332, 0.18], [117.234, 12.717, 42.176, -0.279, 0.18], [117.83, 12.87, 41.36, -0.218, 0.23], [118.47, 13.031, 40.568, -0.160, 0.27], [119.14, 13.198, 39.712, -0.110, 0.3], [119.809, 13.36, 38.857, -0.066, 0.32]], cut: 3, vel: [33.5, 8.1, -42.8], side: -1,
  giant: [116.71, 40.88, 0.243], head: [117.7, 16.75, 41.75], tip: [0.7, -0.1, 0], // where the head has got to, and how far it has rolled, nodded and turned
  eye: [120.134, 14.86, 35.683], to: [118.766, 14.44, 39.946], fov: 75, aside: 0.225, beat: 1,
};
const at = (a) => V(...a);

export class MenuScene {
  constructor(city, shot = SHOT) {
    this.shot = shot; const game = this.game = new Game(city, { seed: 3, giants: false }), p = game.player;
    let t; do { t = game.addGiant(V(shot.giant[0], 0, shot.giant[1]), shot.giant[2]); } while (t.id % 3 !== 1); // the one with the flat brow
    game.giants = [t]; this.giant = t; t.roam = () => {};
    // Ready the axes for real, out over open ground, then hold that pose here.
    p.reset(V(0, 40, 100)); for (let i = 0; i < 16; i++) p.tick({ x: 0, y: 0, reel: false, reelPressed: false, hooks: [false], vertical: 0, taps: [], slash: i > 2, look: V(0, 0, -1), eye: p.pos.clone() });
    for (let i = 0; i < 40; i++) t.tick(null, []);
    p.events.length = 0; game.events.length = 0; t.events.length = 0; this.hold(0);
  }
  hold(i) {
    const p = this.game.player, s = this.shot, [x, y, z, turn, pitch] = s.path[i], cut = i >= s.cut;
    p.slashSide = p.slice.side = s.side; p.slice.tilt = p.slice.yaw = p.slice.cross = 0; p.slice.pitch = pitch; p.slice.was = { ...p.slice, was: null }; p.slashTarget = null; p.pos.set(x, y, z); p.prevPos.copy(p.pos); p.rot.setFromAxisAngle(V(0, 1, 0), turn); p.prevRot.copy(p.rot); p.vel.copy(at(s.vel)); p.grounded = false;
    p.primed = p.heldSlash = !cut; p.heavy = true; p.slash = cut ? (i - s.cut) * TICK : -1; p.cutHands = [cut, cut];
  }
  // The models are run until they settle into the pose, through the cut itself, and after that only the camera is set, so it fits a window that changes size.
  frame(view) {
    if (!view.giants.has(this.giant)) {
      const s = this.shot, t = this.giant, run = (dt) => { view.beat = s.beat; view.update(this.game, this, 1, dt); }; t.dead = false; t.state = 'idle'; t.deadFor = 0; this.hold(0); for (let i = 0; i < 40; i++) run(TICK); for (let i = 1; i < s.path.length; i++) { this.hold(i); run(TICK); }
      const art = view.giants.get(t); t.dead = true; t.state = 'dead'; t.deadFor = 0.04; art.die('killed', t, at(s.eye)); view.wounds.slabs.add(art.off, V(), 0); run(0); // cut clean: no cracks
      const g = view.wounds.slabs.list.at(-1).g, f = at(s.vel).setY(0).normalize(); g.position.copy(at(s.head)); g.rotateOnWorldAxis(f, s.tip[0]); g.rotateOnWorldAxis(V(-f.z, 0, f.x), s.tip[1]); g.rotateOnWorldAxis(V(0, 1, 0), s.tip[2]); g.visible = true;
      for (const a of [view.trails[1], ...view.air]) a.mesh.visible = false; // the second axe's trail would cross her face
    }
    fire.at = 0.4; this.apply(view.camera);
  }
  // Stands in for the chase camera. `still`: nothing melts away at the lens, because his shoulder comes close to it.
  still = true;
  get position() { return at(this.shot.eye); }
  get look() { return at(this.shot.to).sub(at(this.shot.eye)).normalize(); }
  apply(c) {
    const s = this.shot, a = c.aspect; c.position.copy(at(s.eye)); c.lookAt(at(s.to)); c.fov = s.fov;
    const slide = (a < 1.6 ? 1.6 - a : 0.69 * (1.6 - a)) - 0.19 - 2 * s.aside; // half heights to slide the frame by, so you and the giant stay right of the buttons in any window
    const tall = clamp01((1.25 - a) / 0.35); c.fov += tall * 32; // a tall window puts you both under the buttons
    c.setViewOffset(a, 1, slide / 2 * (1 - tall) + 0.03 * tall, -0.235 * tall, a, 1); c.updateMatrixWorld();
  }
  leave(c) { fire.at = null; c.clearViewOffset(); }
}
