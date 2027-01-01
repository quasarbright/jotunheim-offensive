// What an enemy looks like while the war drummer's drum protects it: its whole body is armor-black, with white eyes and nothing glowing. Mike: "black like armor", "black... is the color of defense".
// It climbs up him from the ground. A hit chips it: a hole that shows the blue ice under it, with a bright broken edge, and then closes again. When the drum stops, all of it is gone at once (render.js throws the pieces).
import { THREE, V, clamp01 } from '../math.js';

const HEAD = `varying vec3 vWardAt; uniform vec4 uWard; uniform vec4 uChip[3];
float wardZig(float x) { return abs(fract(x) - 0.5) * 2.0 - 0.5; }
`;
// Like BLACK in look.js, but brighter along its edges and with no cracks, so the two don't read as one thing: that can be broken, this can't.
const COAT = `if (uWard.x > 0.0) { vec3 W_ = vWardAt; float rough_ = wardZig(dot(W_, vec3(0.31, 0.22, 0.27))) + 0.5 * wardZig(dot(W_, vec3(-0.43, 0.61, 0.52))), front_ = uWard.y + uWard.z * uWard.x * 1.08 + 0.5 * rough_ - W_.y, on_ = uWard.z > 0.0 ? step(0.0, front_) : uWard.x, edge_ = uWard.z > 0.0 && uWard.x < 1.0 ? on_ * (1.0 - smoothstep(0.0, 0.5, front_)) : 0.0;
      for (int i = 0; i < 3; i++) { float r = uChip[i].w; if (r <= 0.0) continue; float d = distance(W_, uChip[i].xyz) + 0.34 * min(r, 1.0) * (wardZig(dot(W_, vec3(1.1, 0.7, 0.9))) + 0.7 * wardZig(dot(W_, vec3(-0.9, 1.7, -1.3)))); if (d < r) on_ = 0.0; else edge_ = max(edge_, 1.0 - smoothstep(0.0, 0.13, d - r)); }
      if (on_ > 0.0) { vec3 E_ = normalize(vViewPosition), R_ = inverseTransformDirection(reflect(-E_, normal), viewMatrix), N_ = inverseTransformDirection(normal, viewMatrix), S_ = normalize(vec3(-0.72, 0.62, 0.3)); float tone_ = clamp(dot(diffuseColor.rgb, vec3(0.33)), 0.0, 1.0), sky_ = smoothstep(-0.15, 0.75, R_.y), rim_ = pow(1.0 - clamp(dot(E_, normal), 0.0, 1.0), 3.0), sun_ = max(dot(R_, S_), 0.0), streak_ = smoothstep(0.25, 0.5, abs(fract(dot(R_, vec3(1.1, 2.3, 0.7)) * 1.15) - 0.5) * 1.05);
        float v_ = clamp(0.17 + 0.38 * sky_ + 0.42 * max(dot(N_, S_), 0.0) + 0.14 * streak_ - 0.25 * smoothstep(0.0, -0.45, R_.y), 0.0, 1.0); vec3 k_ = mix(vec3(0.006, 0.007, 0.010), vec3(0.07, 0.075, 0.09), v_ * v_ * (3.0 - 2.0 * v_)) * (0.75 + 0.4 * tone_); k_ += vec3(0.60, 0.68, 0.80) * ((vColor.b > 11.5 ? 0.15 : 0.7) * pow(sun_, 30.0) + 0.16 * pow(sun_, 5.0) + 0.4 * rim_ + 0.05 * streak_ * sky_);
        if (vColor.b > 8.5 && vColor.b < 9.5) k_ = vec3(0.56, 0.64, 0.75); outgoingLight = mix(outgoingLight, k_, on_); }
      outgoingLight = mix(outgoingLight, vec3(0.86, 0.93, 1.0), edge_ * 0.9); }
    `;
const mine = new WeakMap(); // a wolf's and a valkyrie's body is used again for the next one, so the switches stay with the material and the next one takes them over
function coat(m, u) {
  if (!m.vertexColors || !m.isMeshLambertMaterial) return; const had = mine.get(m), own = had || { uWard: {}, uChip: {} }; own.uWard.value = u.uWard.value; own.uChip.value = u.uChip.value; if (had) return; mine.set(m, own); const was = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); Object.assign(s.uniforms, own); s.vertexShader = 'varying vec3 vWardAt;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWardAt = (modelMatrix * vec4(transformed, 1.0)).xyz;'); s.fragmentShader = HEAD + s.fragmentShader.replace('#include <opaque_fragment>', COAT + '#include <opaque_fragment>'); }; m.customProgramCacheKey = () => key + 'ward';
}
const CHIP = { wide: 1.35, holds: 0.28, time: 1.05 }; // a chip: meters, seconds until it starts to close, and until it's gone
export class Ward {
  // tall: how high it climbs, in meters. 0 for an enemy it comes over all at once.
  constructor(group, tall = 0) { this.on = 0; this.tall = tall; this.chips = []; this.u = { uWard: { value: new THREE.Vector4(0, 0, tall, 0) }, uChip: { value: Array.from({ length: 3 }, () => new THREE.Vector4()) } }; group.traverse((o) => { for (const m of [].concat(o.material || [])) coat(m, this.u); }); }
  chip(t, at, size = 1) { const js = t.joints && Object.entries(t.joints).filter(([, v]) => v?.isVector3), near = js?.length ? js.reduce((a, b) => (b[1].distanceToSquared(at) < a[1].distanceToSquared(at) ? b : a))[0] : null, from = near ? t.joints[near] : t.pos; this.chips.unshift({ near, off: at.clone().sub(from), yaw: t.yaw || 0, age: 0, size }); this.chips.length = Math.min(3, this.chips.length); }
  update(t, dt) {
    this.on = t.warded ? Math.min(1, this.on + dt / (this.tall ? 0.4 : 0.25)) : 0; if (!t.warded) this.chips.length = 0; const k = this.u.uWard.value; k.x = this.on; k.y = t.pos.y;
    for (let i = 0; i < 3; i++) { const c = this.chips[i], q = this.u.uChip.value[i]; if (!c || (c.age += dt) > CHIP.time) { q.w = 0; continue; } const from = (c.near && t.joints[c.near]) || t.pos, at = c.off.clone().applyAxisAngle(UP, (t.yaw || 0) - c.yaw).add(from), left = 1 - clamp01((c.age - CHIP.holds) / (CHIP.time - CHIP.holds)); q.set(at.x, at.y, at.z, CHIP.wide * c.size * Math.min(1, c.age / 0.04) * left ** 0.7); }
  }
}
const UP = V(0, 1, 0);
