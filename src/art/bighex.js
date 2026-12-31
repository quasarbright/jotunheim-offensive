// The big witch, rough: today's witch at a giant's size, with her hands where the rules (../bigwitch.js) have them. No new art till Mike has played her.
import { THREE, V, clamp01, dir } from '../math.js';
import { HexArt } from './hex.js';
import { WitchArt } from './witch.js';
import { GRAND } from '../config.js';

const smooth = (x) => { const c = clamp01(x); return c * c * (3 - 2 * c); }, SPIN = 9, SIDES = ['L', 'R'], NONE = new THREE.Matrix4().makeScale(1e-4, 1e-4, 1e-4);

export class BigHexArt extends HexArt {
  constructor(scene) { super(scene, GRAND.size); this.neck = true; /* cut there, not wherever the axe came by */ this.next = 0; }
  update(t, alpha, dt) {
    if (this.death || this.broken) return super.update(t, alpha, dt);
    const h = smooth(t.here), gone = 1 - h, k = t.raising, pos = t.prevPos.clone().lerp(t.pos, alpha); this.hurt = Math.max(0, this.hurt - dt * 2.5); this.off = SIDES.map((s) => t.injured[s] > 0);
    WitchArt.prototype.update.call(this, dt, { pos: pos.add(V(0, 0.5 * this.hurt * Math.sin(this.hurt * 20), 0)), yaw: t.yaw, vel: t.vel, pose: t.hands, charge: 0.9 * smooth(k * 3), look: -0.3, spin: SPIN * gone ** 1.2, turn: -SPIN * GRAND.fade * gone ** 2.2 / 2.2, here: h }, this.eye);
    SIDES.forEach((s, i) => { if (this.off[i]) this.body.bones['hand' + s].matrix.multiply(NONE); }); this.group.updateMatrixWorld(true);
    // Light runs from her raised hand down to the one she's raising.
    if (k > 0 && t.grave && dt > 0 && (this.next -= dt) <= 0) { this.next = 0.12 - 0.07 * k; const at = t.grave.at.clone().add(V((Math.random() - 0.5) * 5, 1 + 10 * k * Math.random(), (Math.random() - 0.5) * 5)); this.storm.bolt(() => this.tip('L'), () => at, { life: 0.14, w: 0.02 + 0.03 * k, bow: 0.5, hot: 1.1, piece: 0.8 }); }
    this.spell.update(dt, pos, 0, 1); this.ready.update(dt, false, pos, this.eye);
  }
  // Where her arm ends once the hand is off, for the water out of it.
  stubAt(_, s) { const at = this.out(this.j['wrist' + s]); return { at, way: dir(at.clone().sub(this.out(this.j['elbow' + s]))) }; }
  held() { return this.tip('L').add(V(0, 0.9, 0)); } // the star is over the hand that raises
}
