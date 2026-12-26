// One gym scene, played by itself in the real game: the rules, the keys and the game's own camera. No drawing here, so a test can run it.
import { V } from './math.js';
import { FOCUS } from './config.js';
import { Game } from './game.js';
import { ChaseCamera } from './camera.js';
import { doing } from './moves.js';

const IDLE = () => ({ x: 0, y: 0, reel: false, stop: false, reelPressed: false, jumpPressed: false, hooks: [false], snap: true, vertical: 0, taps: [], slash: false, slashTap: false });
export class Stage {
  constructor(city, scene) { this.city = city; this.scene = scene; this.chase = new ChaseCamera(city.world); this.reset(); }
  // Always the same seed, so a scene plays out the same way every time you watch it.
  reset() {
    const g = this.game = new Game(this.city, { seed: 3 }), p = g.player, add = g.addGiant; let n = 0;
    g.addGiant = (...a) => { const t = add.apply(g, a); t.id = ++n; return t; }; // giants are drawn by number, so each scene's giant looks the same every time
    this.chase.reset(p.pos, 0, -0.16); g.gauge.left = FOCUS.gauge.full; this.scene.set(g, this.chase); g.events.length = 0; this.ticks = 0;
  }
  tick() {
    const g = this.game, c = this.chase, p = g.player, i = { ...IDLE(), look: c.look, eye: c.eye || p.pos.clone() }, was = p.pos.clone();
    if (this.scene.act) Object.assign(i, this.scene.act(g, i));
    if (i.follow) this.chase.comeTo(i.look);
    const at = p.pos.clone(), held = at.distanceTo(was); g.tick(i); if (p.pos.equals(at)) p.prevPos.copy(at); if (held > 0 && held < 1) p.prevPos.copy(was); /* the picture runs from one step to the next, also when a scene holds her in place or it's over */ c.tick(p, i.look); this.ticks++; return g.events.splice(0);
  }
  // Everything that happens in one play through, without drawing any of it.
  static log(city, scene) {
    const s = new Stage(city, scene), log = [], moves = new Set(), states = new Set(), n = Math.round(scene.time * 50); let far = 0;
    for (let k = 0; k < n; k++) { for (const e of s.tick()) log.push({ ...e, tick: k + 1 }); for (const m of doing(s.game.player)) moves.add(m); for (const t of s.game.giants) states.add(t.state); far = Math.max(far, s.game.player.pos.distanceTo(V())); }
    return { log, moves, states, far, stage: s };
  }
}
