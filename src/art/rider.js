// The valkyrie as the game draws her: her body and moves (valkyrie-art.js) following the rules (../valkyrie.js), and how she and her horse are cut in two and go to pieces.
import { THREE, V } from '../math.js';
import { ValkyrieArt } from './valkyrie-art.js';
import { Ready } from './twinkle.js';

const SIZES = [[12, 0.5, 0.8], [22, 0.28, 0.45], [26, 0.12, 0.22]], ICE = [0x7fb6d8, 0x4f86b4, 0xa9e2f8, 0x34608c], LIES = 0.9, LASTS = 3.4; // how long two halves lie where they fell before they break, and at most how long after the cut, for a fall from high up

export class RiderArt {
  constructor(scene) { this.art = new ValkyrieArt(scene); this.ready = new Ready(scene); this.eye = V(); this.group = this.art.group; this.broken = false; this.death = null; this.rank = null; this.melt = 0; this.material = { userData: { near: { value: 0 } } }; this.flying = false; this.halos = { points: {}, tall() {} }; this.storm = { clear() {}, bolt() {} }; this.cuts = []; }
  get held() { return [this.art.ride, this.art.foot].flatMap((m) => m.parts.herSpear); } // a hook whose horse is gone goes over to her, not to the spear she's holding
  // The glint on her spear, as on the witch's ice: a slash now would meet it.
  update(t, alpha, dt) { this.ready.update(dt, !!t.ready && t.charging && !t.dead, t.tip, this.eye); for (const h of this.cuts) h.update(dt); this.group.visible = !this.broken && !this.death; if (this.group.visible) this.art.update(t.body, alpha); }
  // Cut in two by a slash: 'all' of her with whatever she's riding, or only the 'horse'. Gives back where the blade went through.
  split(t, what, { sweep, eye, along, vel }) { const two = this.art.split(what, { sweep, eye, along, vel: t.vel.clone().multiplyScalar(0.55).addScaledVector(vel, 0.35).add(V(0, 2, 0)), world: t.world }); this.cuts.push(two); if (what === 'all') this.death = {}; return two.at; }
  // Killed some other way: all of her goes to pieces at once.
  end(how, sweep, eye, along) { const at = this.model.localToWorld(V(0, 0.4, 0)), pieces = this.pieces(this.model === this.art.foot ? ['her'] : ['horse', 'her'], along.clone().multiplyScalar(0.3)); this.death = {}; this.broken = true; this.group.visible = false; if (this.onBreak) this.onBreak(pieces, at, how); }
  // The halves that have lain there long enough, to be broken up. Each is given once.
  over() { const done = this.cuts.filter((h) => h.age > LASTS || h.list.every((o) => o.landed && h.age > o.landed + LIES)); if (done.length) this.cuts = this.cuts.filter((h) => !done.includes(h)); return done; }
  get model() { return this.art.ride.visible ? this.art.ride : this.art.foot; }
  // Lumps of ice where these parts of her were, going the way she was cut.
  pieces(parts, along, k = 1) {
    const m = this.model; this.group.updateMatrixWorld(true); const all = parts.flatMap((n) => m.parts[n]), mid = m.localToWorld(V(0, 0.9, 0)), out = [], few = (a, b) => a + (b - a) * Math.random(); for (const q of all) q.skeleton.update();
    for (const [i, [many, lo, hi]] of SIZES.entries()) for (let n = 0; n < many * k; n++) { const q = all[n % 3 ? 0 : Math.floor(Math.random() * all.length)], p = q.getVertexPosition(Math.floor(Math.random() * q.geometry.attributes.position.count), V()).applyMatrix4(q.matrixWorld); if (i < 2) p.lerp(mid, 0.15); const way = p.clone().sub(mid).normalize(), color = new THREE.Color(ICE[n % 4]);
      out.push({ p, v: along.clone().multiplyScalar(few(0.6, 1)).addScaledVector(way, few(4, 11)).add(V(few(-5, 5), few(-3, 6), few(-5, 5))), r: few(lo, hi) * (k < 1 ? 0.75 : 1), i, fall: 36, color, core: i === 2 ? null : color, spin: few(3, 10) }); }
    return out;
  }
  roar() {} zap() {} die(rank) { this.rank = rank; } on() { return null; } slabs() { return []; }
  dispose() { for (const h of this.cuts) h.clear(); this.cuts = []; if (this.art) { this.art.dispose(); this.ready.dispose(); } this.art = null; }
}
