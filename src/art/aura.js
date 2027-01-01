// The dark round everybody a queen of the dead raised, alive or lying there till they get up again. Mike: "like a dark aura around them, just as additional visual clarity that they're going to get resurrected again".
// Dark smoke that licks upward behind them, with the same soft blue edge as her threads. It's always behind: nothing of it covers them or their weak spots.
import { THREE } from '../math.js';
import { TETHER } from '../config.js';
import { kindOf } from '../graves.js';

// How wide and tall it is round each kind (m), and how high up its middle is. `down`: round what's lying there.
const ROUND = { giant: [15, 21, 8], warrior: [15, 21, 8], ride: [15, 14, 4.5], hex: [9, 13, 2.2], grand: [26, 34, 8], down: [13, 8, 2] };
const SHADE = `uniform float uTime; varying vec2 vP; varying float vOn, vSeed;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float lick = n(vP * vec2(3.2, 2.0) + vec2(vSeed * 9.0, vSeed - uTime * 1.5)) * 0.55 + n(vP * vec2(9.0, 5.0) - vec2(vSeed, uTime * 2.6)) * 0.45, r = length(vP * vec2(1.0, vP.y > 0.0 ? 0.92 : 1.05)) + (lick - 0.5) * 0.75 * (0.6 + 0.4 * vP.y);
  float dark = smoothstep(0.84, 0.62, r), edge = smoothstep(1.0, 0.82, r) * (1.0 - dark);
  gl_FragColor = vec4(mix(vec3(0.05, 0.24, 0.85), vec3(0.008, 0.01, 0.045), dark), (dark * mix(0.45, 0.88, smoothstep(0.1, 0.6, r)) + edge * 0.5 /* thinner in the middle, where a dark horse would be lost in it */) * vOn * smoothstep(1.0, 0.9, length(vP)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export class Auras {
  constructor(scene, most = 3) {
    this.scene = scene; this.most = most; this.time = { value: 0 }; this.seen = new Map(); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [k, n] of [['at', 3], ['size', 2], ['how', 2]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(most * n), n)); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTime: this.time }, transparent: true, depthWrite: false, vertexShader: 'attribute vec3 at; attribute vec2 size, how; varying vec2 vP; varying float vOn, vSeed; void main() { vP = position.xy; vOn = how.x; vSeed = how.y; vec3 f = at - cameraPosition; f.y *= 0.25; f = normalize(f); vec3 r = normalize(cross(f, vec3(0.0, 1.0, 0.0))), u = cross(r, f); gl_Position = projectionMatrix * viewMatrix * vec4(at + f * 2.2 + r * position.x * size.x * 0.5 + u * position.y * size.y * 0.5, 1.0); }', fragmentShader: SHADE })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; scene.add(this.mesh);
  }
  // `own`: who walks. `down`: who lies there, and how far along they are getting up, 0 to 1. It comes up round somebody new over half a second.
  update(dt, own, down) {
    this.time.value += dt; const { at, size, how } = this.mesh.geometry.attributes, all = [...own.map((o) => ({ key: o, pos: o.pos, r: ROUND[kindOf(o)] || ROUND.giant, here: o.here ?? 1 })), ...down.map(({ g, k }) => ({ key: g, pos: g.at, r: ROUND.down.map((x, i) => x + ((ROUND[g.what] || ROUND.giant)[i] + (i === 2 ? g.high || 0 : 0) - x) * k * k), here: 1 }))].slice(0, this.most);
    for (const k of [...this.seen.keys()]) if (!all.some((o) => o.key === k)) this.seen.delete(k);
    all.forEach((o, i) => { const on = Math.min(1, (this.seen.get(o.key) || 0) + dt * 2); this.seen.set(o.key, on); at.setXYZ(i, o.pos.x, o.pos.y + o.r[2], o.pos.z); size.setXY(i, o.r[0] * (0.8 + 0.2 * on), o.r[1] * (0.8 + 0.2 * on)); how.setXY(i, on * o.here, i * 0.37 + 0.1); });
    this.mesh.geometry.instanceCount = all.length; this.mesh.visible = all.length > 0; at.needsUpdate = size.needsUpdate = how.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
// Everything a queen draws between her and hers, big or small: `hand`, where it comes from while she raises somebody, and `heart` the rest of the time.
export const lying = (t) => (t.down || []).map((g) => ({ g, k: 1 - Math.max(0, g.again) / TETHER.again }));
export function pulls(t, hands, heart) {
  const k = t.raising || 0, on = Math.min(1, 0.4 + 2 * k), low = (g, u) => g.at.clone().setY(g.at.y + 1 + (6 + 0.6 * (g.high || 0)) * u);
  return [...(k > 0 ? t.group.map((g, i) => ({ a: hands[i % hands.length], b: low(g, k), on })) : []), ...lying(t).map(({ g, k }) => ({ a: heart, b: low(g, k), on: 0.75 + 0.25 * k })), ...(t.own || []).filter((o) => !o.dead).map((o) => { const b = o.point('chest').clone(), far = heart.distanceTo(b); return { a: heart.clone().lerp(b, Math.min(0.4, (t.grand ? 4 : 1.2) / Math.max(1, far))), b, on: 0.7 * (o.here ?? 1), thin: true }; })];
}
