// The small witch's sisters (../coven.js): her body and her ways of dying, with a fan of icicles or antlers on it (witch.js). Their magic is drawn like their big sisters' (bighex.js).
import { THREE, V, clamp01, dir } from '../math.js';
import { HexArt } from './hex.js';
import { sister } from './witch.js';
import { Icicles, fanned, glows, unlit } from './bighex.js';
import { FEW } from '../icicles.js';
import { Halos, beatNow } from './look.js';
import { Threads } from './threads.js';
import { Auras, bond, lying, pulls } from './aura.js';

export class SisterArt extends HexArt {
  constructor(scene, guise) { super(scene, undefined, sister(guise)); if (guise === 'dead') { this.threads = new Threads(scene, 2); this.auras = new Auras(scene, 1); this.lit = unlit(); glows(this.material, this.lit); } this.halos = this.flare = new Halos(); this.flare.points.renderOrder = 3; scene.add(this.flare.points); if (guise === 'sun') { this.lit = unlit(); glows(this.material, this.lit); this.flares = 1.5; /* in the last half second her fan swells, as plain as the other one's star */ this.sharp = new Icicles(scene, FEW); } }
  update(t, alpha, dt) {
    super.update(t, alpha, dt); if (this.sharp) this.sharp.update(t, alpha, dt, this.eye); if (this.flare) { const k = this.death || this.broken ? 0 : t.shining; if (this.sharp) this.flare.set('fan', this.out(V(0, 1.75, 0.2)), null, 6 + 15 * k ** 3, k > 0 ? 0.4 + 0.6 * k * k : 0); else { this.lights(t, dt); this.ribs(t); } } /* it grows till they fly */ this.own = t.own; if (this.death || this.broken) { this.threads?.update(dt, null, this.eye); this.auras?.update(dt, [], []); return; }
    if (this.sharp) { fanned(this, t); this.group.updateMatrixWorld(true); }
    // Strands wave from her to the one she's raising, and to hers for as long as she lives, and there's a dark aura round hers.
    if (this.threads) { const on = bond(this, t, dt); this.threads.update(dt, t.here > 0.9 ? pulls(t, [this.tip('L'), this.tip('R')], on) : [], this.eye); this.auras.update(dt, t.own || [], lying(t), on); }
  }
  // Her hands and face shine while she raises somebody, and a little all the time, or she's lost against the pines.
  lights(t, dt = 0) { const gone = this.death || this.broken, k = this.lifts = gone ? 0 : Math.max(clamp01((t.raising || 0) * 6), (this.lifts || 0) - 2.5 * dt), on = gone ? 0 : t.here; this.flare.set('eyes', this.out(V(0, 1.68, -0.1)), null, 2.4 + 2.2 * k, on * (0.35 + 0.5 * k)); for (const s of ['L', 'R']) this.flare.set('hand' + s, gone ? this.group.position : this.tip(s), null, 2 + 3.4 * k, on * (0.3 + 0.7 * k)); }
  // Her ribs glow like a neck, on the same beat, and the light of it comes round her from behind too, only less. Any slash kills her, so it may well say where to hit.
  ribs(t) {
    const on = this.death || this.broken ? 0 : t.here, at = this.out(V(0, 1.3, -0.06)), to = this.eye.clone().sub(at), far = to.length(), away = clamp01((far - 9) / 13), front = this.out(V(0, 1.3, -1)).sub(at).normalize().dot(to.divideScalar(far || 1));
    this.lit.uBeat.value = beatNow(); this.lit.uSpots.value.set(on, on * (0.06 + 0.89 * away), 0); this.flare.set('neckSpot', at.addScaledVector(to, Math.min(1.4, 0.3 * far)), null, 1.7 + 0.9 * away, on * (0.24 + 0.66 * away) * (0.7 + 0.3 * front) /* up close it's only her ribs that are lit, or her face and the dark between them drown in it */);
  }
  // What held him up snaps into him as she goes.
  end(...a) { const d = super.end(...a), at = this.group.position.clone().add(V(0, 2.4, 0)); for (const o of (this.own || []).filter((q) => !q.dead)) for (const w of [0.12, 0.06]) this.storm.bolt(() => at, () => o.point('chest'), { life: 0.5, w, bow: 0.25, hot: 1.3, piece: 1.2 }); return d; }
  dispose() { super.dispose(); this.sharp?.dispose(); this.threads?.dispose(); this.auras?.dispose(); if (this.flare) { this.scene.remove(this.flare.points); this.flare.dispose(); } }
}
