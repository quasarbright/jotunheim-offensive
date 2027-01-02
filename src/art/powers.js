// How the spear and the burning sword look (src/powers.js). Rough on purpose: Mike plays them first, and more art comes after that.
import { THREE, V, UP, clamp01, dir, lerp } from '../math.js';
import { POWERS } from '../powers.js';

const FLAME = [0xff5a12, 0xff8a1f, 0xffc23a, 0xfff0a8], LONG = 2.9, smooth = (u) => { const t = clamp01(u); return t * t * (3 - 2 * t); };
const bright = (color, more = {}) => { const m = new THREE.MeshBasicMaterial({ color, fog: false, ...more }); m.userData.shine = true; return m; };
// A flat blade with an edge on both sides and a point, along -Z like her axes.
function blade(long, wide, thick, from = 0) {
  const s = new THREE.Shape(); s.moveTo(-wide * 0.55, 0); s.lineTo(-wide * 0.42, long * 0.3); s.lineTo(-wide * 0.5, long * 0.84); s.lineTo(0, long); s.lineTo(wide * 0.5, long * 0.84); s.lineTo(wide * 0.42, long * 0.3); s.lineTo(wide * 0.55, 0); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }).translate(0, from, -thick / 2).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2); // its edges up and down, the way an axe's is
}
const rod = (r, long, from) => new THREE.CylinderGeometry(r, r, long, 6).rotateX(Math.PI / 2).translate(0, 0, -from - long / 2);
function sword() {
  const g = new THREE.Group(), dark = new THREE.MeshLambertMaterial({ color: 0x2b1d18 }), iron = new THREE.MeshLambertMaterial({ color: 0x5a3a2a }); g.add(new THREE.Mesh(rod(0.035, 0.5, -0.3), dark), new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.5, 0.1).translate(0, 0, -0.24), iron));
  const outer = new THREE.Mesh(blade(LONG, 0.34, 0.06, 0.28), bright(FLAME[1])), inner = new THREE.Mesh(blade(LONG * 0.9, 0.16, 0.09, 0.3), bright(FLAME[3])); g.add(outer, inner);
  const tongue = new THREE.ConeGeometry(0.13, 0.75, 4).translate(0, 0.3, 0), tongues = Array.from({ length: 16 }, (_, i) => { const m = new THREE.Mesh(tongue, bright(FLAME[i % 3], { transparent: true, opacity: 0.85, depthWrite: false })); m.userData.u = (i + 0.5) / 16; m.userData.side = i % 2 ? 1 : -1; g.add(m); return m; }); return Object.assign(g, { tongues });
}
function spear() {
  const g = new THREE.Group(), gold = bright(0xffd777), pale = bright(0xfff6d8), wood = new THREE.MeshLambertMaterial({ color: 0x8a5c34 }); g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.035, 2.3, 6).rotateX(Math.PI / 2), wood), new THREE.Mesh(blade(0.62, 0.24, 0.05, 1.05), pale));
  for (const [z, r] of [[0.98, 0.055], [0.2, 0.045], [-0.2, 0.04], [-1.1, 0.024]]) g.add(new THREE.Mesh(rod(r, 0.09, z), gold)); /* thin at the back, which is right in front of the camera while she holds it */ return g;
}
const along = (way) => { return new THREE.Quaternion().setFromUnitVectors(V(0, 0, -1), dir(way.clone())); };

export class PowersArt {
  constructor(scene, Ribbon, puffs) {
    this.sword = sword(); this.spear = spear(); this.ready = spear(); this.stuck = spear(); this.puffs = puffs; this.t = 0; for (const g of [this.sword, this.spear, this.ready, this.stuck]) { g.visible = false; scene.add(g); g.traverse((o) => { o.frustumCulled = false; }); }
    this.waves = [[FLAME[0], 0.3, 0.8], [FLAME[1], 0.24, 0.85], [FLAME[3], 0.16, 0.95]].map(([color, life, opacity]) => { const r = new Ribbon(scene, 26, color, life, true); r.mesh.material.opacity = opacity; r.mesh.material.fog = false; r.mesh.material.userData.shine = true; r.mesh.visible = false; return r; });
    // and the flames that stand up along it, since from behind her the sweep itself is seen edge on
    this.curtain = [[FLAME[0], 0.25, 0.85, 1], [FLAME[1], 0.245, 0.9, 0.72], [FLAME[3], 0.24, 0.95, 0.42]].map(([color, life, opacity, high]) => { const r = new Ribbon(scene, 30, color, life, true, 3); r.mesh.material.opacity = opacity; r.mesh.material.fog = false; r.mesh.material.userData.shine = true; r.mesh.visible = false; return Object.assign(r, { high }); });
    this.line = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 1, 1, 6, 1, true).translate(0, 0.5, 0), bright(0xffe29a, { transparent: true, opacity: 0.7, depthWrite: false })); this.line.visible = false; this.line.frustumCulled = false; scene.add(this.line);
    // Rings it leaves in the air: flying straight away from her, a spear is only a dot, and these face her.
    this.rings = Array.from({ length: 9 }, () => { const m = new THREE.Mesh(this.hoop ||= new THREE.TorusGeometry(1, 0.045, 3, 24), bright(0xffe29a, { transparent: true, depthWrite: false })); m.visible = false; m.frustumCulled = false; m.userData.left = 0; scene.add(m); return m; }); this.next = 0; this.trace = null; this.k = 0;
  }
  // After her and both of her axes are in their places (`art`: art/player.js).
  update(game, art, alpha, dt, carry, few = 1) {
    const p = game.player, f = p.fire, c = p.cast, rnd = (k) => (Math.random() - 0.5) * k; this.t += dt; this.k = f ? Math.min(1, this.k + dt / 0.12) : 0;
    const left = art.blades[0], right = art.blades[1]; left.visible = !f && !c && !(art.threw > 0.12 && (art.since < 0.08 || !p.primed && !p.attacking)); /* empty till her throw is through */ if (f) { right.visible = false; art.fan.visible = false; }
    this.sword.visible = !!f && this.k > 0; let tip = null; if (f && art.grip) { // it catches fire from the hilt up as she draws it
      const at = art.grip, g = this.sword; g.position.copy(at.at); g.quaternion.copy(at.turn); const grown = smooth(this.k); g.scale.set(1, 1, lerp(0.25, 1, grown)); tip = V(0, 0, -LONG - 0.3).applyQuaternion(g.quaternion).add(g.position);
      for (const m of g.tongues) { const { u, side } = m.userData, beat = Math.sin(this.t * 34 + u * 40) * 0.5 + 0.5; m.position.set(0, side * 0.15, -0.4 - u * LONG * 0.92); m.rotation.set(0.95, 0, side > 0 ? 0 : Math.PI); m.scale.setScalar(0.5 + 0.75 * beat); }
      if (dt && Math.random() < 50 * dt * few) { const u = Math.random(); this.puffs.add(at.at.clone().lerp(tip, u), V(rnd(2), 2 + Math.random() * 2, rnd(2)).addScaledVector(p.vel, 0.8), { size: 0.05, grow: 0.04, life: 0.35, color: FLAME[Math.floor(Math.random() * 3)], alpha: 0.9, drag: 1, puff: true }); }
    }
    // The sweep of it: a wide crescent of fire, out to as far as it really burns.
    const on = !!tip && p.attacking && p.slash <= POWERS.fire.burns + 0.04, mid = art.group.position, way = on ? dir(tip.clone().sub(mid)) : null, F = POWERS.fire.long;
    // Her arms cross in front of her in a few frames, so what's between two of them is filled in, or the fire would have corners.
    const was = on && this.was ? this.was : way, steps = on ? Math.max(1, Math.ceil(was.angleTo(way) / 0.22)) : 1; this.was = way;
    for (let k = 1; k <= steps; k++) { const d = on ? dir(was.clone().lerp(way, k / steps)) : null, step = k === 1 ? dt : 0, go = k === 1 ? carry : V(), at = (f) => mid.clone().addScaledVector(d, f * F);
      this.waves.forEach((r, i) => r.update(step, on ? at([0.34, 0.45, 0.72][i]) : null, on ? at([1, 0.93, 0.86][i]) : V(), go));
      this.curtain.forEach((r, i) => { const top = (0.9 + 1.5 * Math.random()) * r.high; for (const q of r.points) q.a.y += step * 2.5; r.update(step, on ? at([0.87, 0.85, 0.83][i]).add(V(0, top, 0)) : null, on ? at([0.8, 0.78, 0.76][i]).add(V(0, -0.5 * r.high, 0)) : V(), go); }); }
    if (on && dt) for (let i = 0; i < 4 * few; i++) this.puffs.add(mid.clone().addScaledVector(way, F * (0.5 + Math.random() * 0.5)).add(V(rnd(0.8), rnd(0.8), rnd(0.8))), way.clone().multiplyScalar(5).add(V(rnd(4), 2.5 + Math.random() * 3, rnd(4))).addScaledVector(p.vel, 0.6), { size: 0.07, grow: 0.06, life: 0.3 + Math.random() * 0.3, color: FLAME[Math.floor(Math.random() * 4)], alpha: 0.9, drag: 2, puff: true });
    // The spear: in her hand, in the air, or in a wall.
    const s = game.spear, held = c && art.spearAt; this.spear.visible = !!s; this.ready.visible = !!held; if (held) { this.ready.position.copy(held.at).addScaledVector(held.way, -0.36); this.held = this.ready.position.clone().sub(p.prevPos.clone().lerp(p.pos, alpha)); /* she holds it well forward, most of it behind her */ this.ready.quaternion.copy(along(held.way)); this.ready.scale.setScalar(lerp(0.3, 1, smooth(c.t / 0.08))); }
    if (s) { const gone = s.age - (1 - alpha) * 0.02; if (this.flies !== s) { this.flies = s; this.slip = this.held ? this.held.clone().addScaledVector(s.way, POWERS.spear.leaves * Math.max(0, dt - gone)).sub(s.start) : V(); this.drift = p.vel.clone().addScaledVector(s.way, -p.vel.dot(s.way)); } const at = s.was.clone().lerp(s.pos, alpha).addScaledVector(this.slip.clone().addScaledVector(this.drift, gone), 1 - smooth(gone / 0.3)); /* from right where it was in her hand */ this.spear.position.copy(at); this.spear.quaternion.copy(along(s.way)); this.spear.scale.setScalar(lerp(1, 3.4, clamp01(s.age / 0.25))); this.spear.rotateZ(s.age * 9); this.trace = { from: this.trace?.of === s ? this.trace.from : (art.spearAt?.at.clone() || s.from.clone()).addScaledVector(s.way, 2), to: at, left: 1, of: s }; }
    if (s) { if (this.of !== s) { this.of = s; this.rung = 0; } const gone = this.spear.position.distanceTo(s.from); while (this.rung < 6 && gone > 5 + this.rung * (11 + this.rung * 3)) { const m = this.rings[this.next = (this.next + 1) % this.rings.length]; m.userData.left = 1; m.userData.big = 0.5 + 0.28 * this.rung; m.position.copy(s.from).addScaledVector(dir(this.spear.position.clone().sub(s.from)), 5 + this.rung * (11 + this.rung * 3)); m.quaternion.copy(this.spear.quaternion); this.rung++; } }
    for (const m of this.rings) { const u = m.userData; u.left = Math.max(0, u.left - dt / 0.45); m.visible = u.left > 0; m.scale.setScalar(u.big * (1 + 1.6 * (1 - u.left)) || 1); m.material.opacity = 0.85 * u.left; }
    const l = this.trace; this.line.visible = !!l; if (l) { if (!s) { l.left -= dt / 0.28; if (l.left <= 0) { this.trace = null; this.line.visible = false; } } const to = l.to.clone().sub(l.from), d = Math.max(0.01, to.length()), long = Math.min(d, 46), r = 0.2 * Math.max(0, l.left) * smooth((d - 4) / 10) /* only once it's well clear of her hand */; this.line.position.copy(l.to); this.line.quaternion.setFromUnitVectors(UP, to.divideScalar(-d)); this.line.scale.set(r, long, r); this.line.material.opacity = 0.75 * Math.max(0, l.left); }
    const k = game.stuck; this.stuck.visible = !!k; if (k) { const shake = Math.max(0, 1 - (POWERS.spear.stays - k.left) / 0.35); const far = Math.min(4.5, Math.max(Math.min(2.2, 1 + k.pos.distanceTo(p.pos) / 10), k.pos.distanceTo(p.pos) / 14)), up = smooth(k.left / 0.3); const thick = far * lerp(1, 1.8, clamp01((far - 1) / 0.8)); this.stuck.scale.set(thick * up, thick * up, far * up); /* big enough to find from where she threw it */ this.stuck.quaternion.copy(along(k.way)); this.stuck.rotateX(Math.sin(k.left * 70) * 0.07 * shake); this.stuck.position.copy(k.pos).addScaledVector(k.way, -0.86 * far); if (this.stood !== k) { this.stood = k; const q = this.spear; this.came = { pos: q.position.clone(), turn: q.quaternion.clone(), big: q.scale.x }; } const u = smooth((POWERS.spear.stays - k.left + alpha * 0.02) / 0.12); if (u < 1 && k.pos.distanceTo(p.pos) < 6) { const c = this.came; this.stuck.position.lerpVectors(c.pos, this.stuck.position.clone(), u); this.stuck.quaternion.copy(c.turn.clone().slerp(this.stuck.quaternion, u)); this.stuck.scale.lerpVectors(V(c.big, c.big, c.big), this.stuck.scale.clone(), u); } /* one that lands at her feet was still in her hand a moment ago */ }
  }
  hide() { for (const g of [this.sword, this.spear, this.stuck, this.line, ...this.rings]) g.visible = false; for (const m of this.rings) m.userData.left = 0; this.trace = null; this.k = 0; for (const r of [...this.waves, ...this.curtain]) { r.points.length = 0; r.mesh.visible = false; } }
}
