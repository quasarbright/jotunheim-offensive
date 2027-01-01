// The small witch's sisters (../coven.js): her body and her ways of dying, with a fan of icicles or antlers on it (witch.js). Their magic is drawn like their big sisters' (bighex.js).
import { THREE, V, clamp01 } from '../math.js';
import { HexArt } from './hex.js';
import { sister } from './witch.js';
import { Icicles, fanned, glows, unlit } from './bighex.js';
import { FEW } from '../icicles.js';
import { Halos } from './look.js';

export class SisterArt extends HexArt {
  constructor(scene, guise) { super(scene, undefined, sister(guise)); this.next = 0; this.halos = this.flare = new Halos(); this.flare.points.renderOrder = 3; scene.add(this.flare.points); if (guise === 'sun') { this.lit = unlit(); glows(this.material, this.lit); this.flares = 1.5; /* in the last half second her fan swells, as plain as the other one's star */ this.sharp = new Icicles(scene, FEW); } }
  update(t, alpha, dt) {
    super.update(t, alpha, dt); if (this.sharp) this.sharp.update(t, alpha); if (this.flare) { const k = this.death || this.broken ? 0 : t.shining; if (this.sharp) this.flare.set('fan', this.out(V(0, 1.75, 0.2)), null, 6 + 15 * k ** 3, k > 0 ? 0.4 + 0.6 * k * k : 0); else this.lights(t); } /* it grows till they fly */ this.own = t.own; if (this.death || this.broken) return;
    if (this.sharp) { fanned(this, t); this.group.updateMatrixWorld(true); }
    // Light runs from her hands to the one she's raising, and now and then to the one who walks, so you see he's hers.
    if (dt > 0 && (this.next -= dt) <= 0) {
      const k = t.raising || 0, own = (t.own || []).find((o) => !o.dead); if (k > 0 && t.grave) { this.next = 0.12 - 0.06 * k; const s = Math.random() < 0.5 ? 'L' : 'R', at = t.grave.at.clone().add(V((Math.random() - 0.5) * 4, 1 + 8 * k * Math.random(), (Math.random() - 0.5) * 4)); this.storm.bolt(() => this.tip(s), () => at, { life: 0.14, w: 0.02 + 0.02 * k, bow: 0.5, hot: 1.1, piece: 0.8 }); }
      else if (own && t.here > 0.9) { this.next = 0.25; this.storm.bolt(() => this.out(V(0, 1.15, 0)), () => own.point('chest'), { life: 0.32, w: 0.035, bow: 0.3, hot: 1, piece: 1.4 }); } else this.next = 0.1;
    }
  }
  // Her hands and face shine while she raises somebody, and a little all the time, or she's lost against the pines.
  lights(t) { const gone = this.death || this.broken, k = gone ? 0 : clamp01((t.raising || 0) * 6), on = gone ? 0 : t.here; this.flare.set('eyes', this.out(V(0, 1.68, -0.1)), null, 2.4 + 2.2 * k, on * (0.35 + 0.5 * k)); for (const s of ['L', 'R']) this.flare.set('hand' + s, gone ? this.group.position : this.tip(s), null, 2 + 3.4 * k, on * (0.3 + 0.7 * k)); }
  // What held him up snaps into him as she goes.
  end(...a) { const d = super.end(...a), at = this.group.position.clone().add(V(0, 2.4, 0)); for (const o of (this.own || []).filter((q) => !q.dead)) for (const w of [0.12, 0.06]) this.storm.bolt(() => at, () => o.point('chest'), { life: 0.5, w, bow: 0.25, hot: 1.3, piece: 1.2 }); return d; }
  dispose() { super.dispose(); this.sharp?.dispose(); if (this.flare) { this.scene.remove(this.flare.points); this.flare.dispose(); } }
}
