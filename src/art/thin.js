import * as THREE from '../../vendor/three.module.min.js';
import { clamp01, lerp } from '../math.js';

// She turns see-through for exactly as long as nothing can hurt her (`p.safe`), so what you see is the truth. The runes on her belt and in her axes keep their light.
// Blending is all that changes, never a shader, so nothing has to be compiled in the middle of a dash. First only her depth is laid down, or you'd see her far arm through her chest.
export const THIN = { left: 0.42, back: 0.05 }; // how solid she is, and over how many seconds she comes back, still safe
const LAY = { depth: 1, body: 2 }, SEE = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
export const solidity = (left) => (left <= 0 ? 1 : lerp(1, THIN.left, clamp01(left / THIN.back)));
export class Thin {
  constructor(group) {
    this.on = false; const list = []; group.traverse((o) => { if (o.isMesh && o.material.isMeshLambertMaterial) list.push(o); });
    this.parts = list.map((o) => {
      const m = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2, side: o.material.side }), twin = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, m) : new THREE.Mesh(o.geometry, m);
      if (o.isSkinnedMesh) twin.bind(o.skeleton, o.bindMatrix); twin.frustumCulled = false; twin.visible = false; twin.renderOrder = LAY.depth; o.add(twin); return { o, twin, was: null };
    });
  }
  // `left`: seconds until something can hurt her again.
  update(left) {
    const k = solidity(left), on = k < 1;
    for (const p of this.parts) {
      const { o, twin } = p, m = o.material;
      if (on && !p.was) { p.was = { order: o.renderOrder }; for (const n in SEE) p.was[n] = m[n]; Object.assign(m, SEE); o.renderOrder = LAY.body; }
      if (!on && p.was) { const { order, ...rest } = p.was; Object.assign(m, rest); o.renderOrder = order; p.was = null; }
      twin.visible = on; if (on) { twin.geometry = o.geometry; m.blendAlpha = k; }
    }
    this.on = on; this.k = k;
  }
}

// A blow turns her red twice, quickly, and lets go. Mike: "just make your character pulse red rather than the screen". Light and paint only, so again no shader changes.
export const STRUCK = { time: 0.75, beats: 2 };
export const redness = (t) => { const u = t / STRUCK.time; return u < 0 || u >= 1 ? 0 : (1 - u * 0.6) * Math.sin(((u * STRUCK.beats) % 1) ** 0.6 * Math.PI); };
export class Struck {
  constructor(parts) { this.t = 9; this.mats = [...new Set(parts.map((p) => p.o.material))].map((m) => ({ m, color: m.color.clone(), glow: m.emissive.clone() })); }
  start() { this.t = 0; }
  update(dt) {
    const was = this.k || 0, k = this.k = redness(this.t); this.t += dt; if (!k && !was) return;
    for (const { m, color, glow } of this.mats) { m.color.copy(color).lerp(RED.paint, 0.75 * k); m.emissive.copy(glow).lerp(RED.light, k); }
  }
}
const RED = { paint: new THREE.Color(1, 0.12, 0.14), light: new THREE.Color(0.62, 0.015, 0.03) };
