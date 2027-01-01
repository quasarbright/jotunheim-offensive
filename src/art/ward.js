// What an enemy looks like while the war drummer's drum protects it: its whole body is armor-black, with white eyes and nothing glowing. Mike: "black like armor", "black... is the color of defense".
// It comes over them from the drummer's side as the wave off his drum goes by (`warding` and `wardWay`, see `shield` in game.js). A hit chips it: a hole that shows the blue ice under it, with a bright broken edge, and then closes again. When the drum stops, all of it is gone at once (render.js throws the pieces).
import { THREE, V, clamp01 } from '../math.js';

const HEAD = `varying vec3 vWardAt; uniform vec4 uWard; uniform vec3 uWay, uMid; uniform vec4 uChip[3];
float wardZig(float x) { return abs(fract(x) - 0.5) * 2.0 - 0.5; }
`;
// Like BLACK in look.js, but brighter along its edges and with no cracks, so the two don't read as one thing: that can be broken, this can't.
const COAT = `if (uWard.x > 0.0) { vec3 W_ = vWardAt; float rough_ = wardZig(dot(W_, vec3(0.31, 0.22, 0.27))) + 0.5 * wardZig(dot(W_, vec3(-0.43, 0.61, 0.52))), front_ = uWard.y * (2.0 * uWard.x - 1.0) * 1.1 + 0.5 * rough_ - dot(W_ - uMid, uWay), on_ = uWard.x < 1.0 ? step(0.0, front_) : 1.0, edge_ = uWard.x < 1.0 ? on_ * (1.0 - smoothstep(0.0, 0.5, front_)) : 0.0;
      for (int i = 0; i < 3; i++) { float r = uChip[i].w; if (r <= 0.0) continue; float d = distance(W_, uChip[i].xyz) + 0.34 * min(r, 1.0) * (wardZig(dot(W_, vec3(1.1, 0.7, 0.9))) + 0.7 * wardZig(dot(W_, vec3(-0.9, 1.7, -1.3)))); if (d < r) on_ = 0.0; else edge_ = max(edge_, 1.0 - smoothstep(0.0, 0.13, d - r)); }
      if (on_ > 0.0) { vec3 E_ = normalize(vViewPosition), R_ = inverseTransformDirection(reflect(-E_, normal), viewMatrix), N_ = inverseTransformDirection(normal, viewMatrix), S_ = normalize(vec3(-0.72, 0.62, 0.3)); float tone_ = clamp(dot(diffuseColor.rgb, vec3(0.33)), 0.0, 1.0), sky_ = smoothstep(-0.15, 0.75, R_.y), rim_ = pow(1.0 - clamp(dot(E_, normal), 0.0, 1.0), 3.0), sun_ = max(dot(R_, S_), 0.0), streak_ = smoothstep(0.25, 0.5, abs(fract(dot(R_, vec3(1.1, 2.3, 0.7)) * 1.15) - 0.5) * 1.05);
        float v_ = clamp(0.17 + 0.38 * sky_ + 0.42 * max(dot(N_, S_), 0.0) + 0.14 * streak_ - 0.25 * smoothstep(0.0, -0.45, R_.y), 0.0, 1.0); vec3 k_ = mix(vec3(0.006, 0.007, 0.010), vec3(0.07, 0.075, 0.09), v_ * v_ * (3.0 - 2.0 * v_)) * (0.75 + 0.4 * tone_); k_ += vec3(0.60, 0.68, 0.80) * ((vColor.b > 11.5 ? 0.15 : 0.7) * pow(sun_, 30.0) + 0.16 * pow(sun_, 5.0) + 0.4 * rim_ + 0.05 * streak_ * sky_);
        if (vColor.b > 8.5 && vColor.b < 9.5) k_ = vec3(0.56, 0.64, 0.75); outgoingLight = mix(outgoingLight, k_, on_); }
      outgoingLight = mix(outgoingLight, vec3(0.86, 0.93, 1.0), edge_ * 0.9); }
    `;
const mine = new WeakMap(); // a wolf's and a valkyrie's body is used again for the next one, so the switches stay with the material and the next one takes them over
function coat(m, u) {
  if (!m.vertexColors || !m.isMeshLambertMaterial) return; const had = mine.get(m), own = had || { uWard: {}, uWay: {}, uMid: {}, uChip: {} }; for (const k in own) own[k].value = u[k].value; if (had) return; mine.set(m, own); const was = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); Object.assign(s.uniforms, own); s.vertexShader = 'varying vec3 vWardAt;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWardAt = (modelMatrix * vec4(transformed, 1.0)).xyz;'); s.fragmentShader = HEAD + s.fragmentShader.replace('#include <opaque_fragment>', COAT + '#include <opaque_fragment>'); }; m.customProgramCacheKey = () => key + 'ward';
}
const CHIP = { wide: 1.35, holds: 0.28, time: 1.05 }; // a chip: meters, seconds until it starts to close, and until it's gone
export class Ward {
  // wide: how far its body goes out from its middle, in meters.
  constructor(group, wide = 3) { this.on = 0; this.chips = []; this.u = { uWard: { value: new THREE.Vector4(0, wide, 0, 0) }, uWay: { value: V(0, 0, 1) }, uMid: { value: V() }, uChip: { value: Array.from({ length: 3 }, () => new THREE.Vector4()) } }; group.traverse((o) => { for (const m of [].concat(o.material || [])) coat(m, this.u); }); }
  chip(t, at, size = 1) { const js = t.joints && Object.entries(t.joints).filter(([, v]) => v?.isVector3), near = js?.length ? js.reduce((a, b) => (b[1].distanceToSquared(at) < a[1].distanceToSquared(at) ? b : a))[0] : null, from = near ? t.joints[near] : t.pos; this.chips.unshift({ near, off: at.clone().sub(from), yaw: t.yaw || 0, age: 0, size }); this.chips.length = Math.min(3, this.chips.length); }
  update(t, dt) {
    this.on = t.warding || 0; if (!t.warded) this.chips.length = 0; this.u.uWard.value.x = this.on; if (t.wardWay) this.u.uWay.value.copy(t.wardWay); this.u.uMid.value.copy(t.joints?.chest || t.pos);
    for (let i = 0; i < 3; i++) { const c = this.chips[i], q = this.u.uChip.value[i]; if (!c || (c.age += dt) > CHIP.time) { q.w = 0; continue; } const from = (c.near && t.joints[c.near]) || t.pos, at = c.off.clone().applyAxisAngle(UP, (t.yaw || 0) - c.yaw).add(from), left = 1 - clamp01((c.age - CHIP.holds) / (CHIP.time - CHIP.holds)); q.set(at.x, at.y, at.z, CHIP.wide * c.size * Math.min(1, c.age / 0.04) * left ** 0.7); }
  }
}
const UP = V(0, 1, 0);

// The black wave off a beat: a ball of thin shards of black ice, opening out from the drum and stopping where he stops protecting them. Most of it is nearly clear, so nothing behind it is hidden. It's darkest where it's seen edge on and along the ground, where it rolls out over the snow, and a few shards catch the light so it reads on dark wood and at dusk too.
const WAVE = { first: 1, later: 0.45, tall: 4.5 };
let shards = null;
function ball() {
  if (shards) return shards; const g = new THREE.IcosahedronGeometry(1, 7), n = g.attributes.position.count, a = new Float32Array(n), q = new Float32Array(n * 3), p = g.attributes.position; for (let i = 0; i < n; i += 3) { const r = (Math.sin(i * 12.9898) * 43758.5453) % 1, m = V(); for (let k = 0; k < 3; k++) m.add(V(p.getX(i + k), p.getY(i + k), p.getZ(i + k))); m.normalize(); for (let k = 0; k < 3; k++) { a[i + k] = Math.abs(r); m.toArray(q, (i + k) * 3); } }
  g.setAttribute('shard', new THREE.BufferAttribute(a, 1)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); return (shards = g);
}
export class Wave {
  constructor(scene) {
    this.scene = scene; this.u = { uK: { value: 0 }, uLeft: { value: 1 }, uFoot: { value: 0 }, uTall: { value: WAVE.tall } };
    this.mesh = new THREE.Mesh(ball(), new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'attribute float shard; varying float vS; varying vec3 vN, vP; void main() { vS = shard; vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uK, uLeft, uFoot, uTall; varying float vS; varying vec3 vN, vP;
        void main() { if (vS > uLeft) discard; vec3 e = cameraPosition - vP; float d = length(e), edge = 1.0 - abs(dot(e / d, normalize(vN))), foot = 1.0 - clamp((vP.y - uFoot) / (uTall * (0.55 + 0.9 * vS)), 0.0, 1.0), lit = step(0.9, fract(vS * 7.31)) * smoothstep(0.25, 0.7, edge);
          float a = 0.1 + 0.13 * vS + 0.7 * edge * edge + 0.85 * smoothstep(0.0, 0.6, foot); a = min(a, 0.93) * uK * (0.25 + 0.75 * smoothstep(1.0, 9.0, d));
          gl_FragColor = vec4(mix(vec3(0.008, 0.010, 0.016), vec3(0.42, 0.50, 0.62), lit * 0.75), a); 
          #include <colorspace_fragment>
        }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1; this.mesh.visible = false; scene.add(this.mesh);
  }
  // u: 0 when it leaves the drum, 1 when it stops. It breaks up into fewer and fewer shards at the very end.
  show(at, r, u, first) { this.mesh.visible = true; this.mesh.position.copy(at); this.mesh.scale.setScalar(Math.max(0.01, r)); this.u.uK.value = (first ? WAVE.first : WAVE.later) * clamp01(u / 0.06); this.u.uLeft.value = 1 - clamp01((u - 0.72) / 0.28) ** 1.5; }
  hide() { this.mesh.visible = false; }
}
