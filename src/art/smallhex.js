// The small witch's sisters (../coven.js): her body and her ways of dying, with a fan of icicles or antlers on it (witch.js). Their magic is drawn like their big sisters' (bighex.js).
import { THREE, V, clamp01 } from '../math.js';
import { HexArt } from './hex.js';
import { sister } from './witch.js';
import { Icicles, fanned, glows, unlit } from './bighex.js';
import { FEW } from '../icicles.js';
import { Halos } from './look.js';
import { Threads } from './threads.js';

export class SisterArt extends HexArt {
  constructor(scene, guise) { super(scene, undefined, sister(guise)); if (guise === 'dead') this.threads = new Threads(scene, 2); this.halos = this.flare = new Halos(); this.flare.points.renderOrder = 3; scene.add(this.flare.points); if (guise === 'sun') { this.lit = unlit(); glows(this.material, this.lit); this.flares = 1.5; /* in the last half second her fan swells, as plain as the other one's star */ this.sharp = new Icicles(scene, FEW); } }
  update(t, alpha, dt) {
    super.update(t, alpha, dt); if (this.sharp) this.sharp.update(t, alpha, dt, this.eye); if (this.flare) { const k = this.death || this.broken ? 0 : t.shining; if (this.sharp) this.flare.set('fan', this.out(V(0, 1.75, 0.2)), null, 6 + 15 * k ** 3, k > 0 ? 0.4 + 0.6 * k * k : 0); else this.lights(t); } /* it grows till they fly */ this.own = t.own; if (this.death || this.broken) { this.threads?.update(dt, [], this.eye); return; }
    if (this.sharp) { fanned(this, t); this.group.updateMatrixWorld(true); }
    // Strands wave from her hands to the one she's raising, and fainter ones to the one who walks, so you see he's hers.
    if (this.threads) { const k = t.raising || 0, own = (t.own || []).find((o) => !o.dead); this.threads.update(dt, k > 0 && t.grave ? ['L', 'R'].map((s) => ({ a: this.tip(s), b: t.grave.at.clone().setY(t.grave.at.y + 1 + 6 * k), on: Math.min(1, 0.4 + 2 * k) })) : own && t.here > 0.9 ? [{ a: this.out(V(0, 1.15, 0)), b: own.point('chest'), on: 0.6 }] : [], this.eye); }
  }
  // Her hands and face shine while she raises somebody, and a little all the time, or she's lost against the pines.
  lights(t) { const gone = this.death || this.broken, k = gone ? 0 : clamp01((t.raising || 0) * 6), on = gone ? 0 : t.here; this.flare.set('eyes', this.out(V(0, 1.68, -0.1)), null, 2.4 + 2.2 * k, on * (0.35 + 0.5 * k)); for (const s of ['L', 'R']) this.flare.set('hand' + s, gone ? this.group.position : this.tip(s), null, 2 + 3.4 * k, on * (0.3 + 0.7 * k)); }
  // What held him up snaps into him as she goes.
  end(...a) { const d = super.end(...a), at = this.group.position.clone().add(V(0, 2.4, 0)); for (const o of (this.own || []).filter((q) => !q.dead)) for (const w of [0.12, 0.06]) this.storm.bolt(() => at, () => o.point('chest'), { life: 0.5, w, bow: 0.25, hot: 1.3, piece: 1.2 }); return d; }
  dispose() { super.dispose(); this.sharp?.dispose(); this.threads?.dispose(); if (this.flare) { this.scene.remove(this.flare.points); this.flare.dispose(); } }
}
