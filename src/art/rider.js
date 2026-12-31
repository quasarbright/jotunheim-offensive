// The valkyrie as the game draws her: her body and moves (valkyrie-art.js) following the rules (../valkyrie.js), and how she and her horse go to pieces.
import { THREE, V } from '../math.js';
import { ValkyrieArt } from './valkyrie-art.js';
import { Ready } from './twinkle.js';

const SIZES = [[12, 0.5, 0.8], [22, 0.28, 0.45], [26, 0.12, 0.22]], ICE = [0x7fb6d8, 0x4f86b4, 0xa9e2f8, 0x34608c], FALLS = 1.2; // how long after her neck is cut she breaks: long enough to drop to her knees and over

export class RiderArt {
  constructor(scene) { this.art = new ValkyrieArt(scene); this.ready = new Ready(scene); this.eye = V(); this.group = this.art.group; this.broken = false; this.death = null; this.rank = null; this.melt = 0; this.material = { userData: { near: { value: 0 } } }; this.flying = false; this.halos = { points: {}, tall() {} }; this.storm = { clear() {}, bolt() {} }; }
  // The glint on her spear, as on the witch's ice: a slash now would meet it.
  update(t, alpha, dt) { this.ready.update(dt, !!t.ready && t.charging && !t.dead, t.tip, this.eye); this.group.visible = !this.broken; if (this.broken) return; this.art.update(t.body, alpha); if (this.death && (this.death.age += dt) > FALLS) this.shatter(); }
  // Her head comes off (handed back, to be thrown), and when she's down all of her goes to pieces.
  end(how, sweep, eye, along, t) { const head = this.art.cutOff('head'); t.body.cut.head = true; this.art.update(t.body, 1); this.death = { age: 0, along: along.clone() }; return head; }
  shatter() { const at = this.model.localToWorld(V(0, 0.4, 0)), pieces = this.pieces(this.model === this.art.foot ? ['her'] : ['horse', 'her'], this.death.along.clone().multiplyScalar(0.2), 0.7); this.death = null; this.broken = true; this.group.visible = false; if (this.onBreak) this.onBreak(pieces, at, 'cut'); }
  get model() { return this.art.ride.visible ? this.art.ride : this.art.foot; }
  // Lumps of ice where these parts of her were, going the way she was cut.
  pieces(parts, along, k = 1) {
    const m = this.model; this.group.updateMatrixWorld(true); const all = parts.flatMap((n) => m.parts[n]), mid = m.localToWorld(V(0, 0.9, 0)), out = [], few = (a, b) => a + (b - a) * Math.random(); for (const q of all) q.skeleton.update();
    for (const [i, [many, lo, hi]] of SIZES.entries()) for (let n = 0; n < many * k; n++) { const q = all[n % 3 ? 0 : Math.floor(Math.random() * all.length)], p = q.getVertexPosition(Math.floor(Math.random() * q.geometry.attributes.position.count), V()).applyMatrix4(q.matrixWorld); if (i < 2) p.lerp(mid, 0.15); const way = p.clone().sub(mid).normalize(), color = new THREE.Color(ICE[n % 4]);
      out.push({ p, v: along.clone().multiplyScalar(few(0.6, 1)).addScaledVector(way, few(4, 11)).add(V(few(-5, 5), few(-3, 6), few(-5, 5))), r: few(lo, hi) * (k < 1 ? 0.75 : 1), i, fall: 36, color, core: i === 2 ? null : color, spin: few(3, 10) }); }
    return out;
  }
  roar() {} zap() {} die(rank) { this.rank = rank; } on() { return null; } slabs() { return []; }
  dispose() { if (this.art) { this.art.dispose(); this.ready.dispose(); } this.art = null; }
}
