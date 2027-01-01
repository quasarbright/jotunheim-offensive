// The dark round everybody a queen of the dead raised, alive or lying there till they get up again. Mike: "like a dark aura around them, just as additional visual clarity that they're going to get resurrected again".
// Dark smoke that licks upward behind them, with the same soft blue edge as her threads. It's always behind: nothing of it covers them or their weak spots.
import { THREE } from '../math.js';
import { TETHER } from '../config.js';
import { kindOf } from '../graves.js';
import { able } from '../tether.js';

// How wide and tall it is round each kind (m), and how high up its middle is. `down`: round what's lying there.
const ROUND = { giant: [15, 21, 8], warrior: [15, 21, 8], ride: [12, 10.5, 2.4], hex: [7, 9, 1.8], grand: [26, 34, 8], down: [13, 8, 2] };
const SHADE = `uniform float uTime; varying vec2 vP; varying float vOn, vSeed; varying vec2 vGo;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float go = length(vGo), back = go > 0.01 ? dot(vP, -vGo / go) : 0.0; // whoever flies leaves it behind him, in wisps
  float lick = n(vP * vec2(3.2, 2.0) + vec2(vSeed * 9.0, vSeed - uTime * 1.5) + vGo * uTime * 2.5) * 0.55 + n(vP * vec2(9.0, 5.0) - vec2(vSeed, uTime * 2.6) + vGo * uTime * 4.0) * 0.45, r = length(vP * vec2(1.0, vP.y > 0.0 ? 0.92 : 1.05)) - go * (0.3 * back - 0.2) + (lick - 0.5) * (0.85 + 0.5 * go) * (0.6 + 0.4 * vP.y);
  float dark = smoothstep(0.86, 0.42, r), edge = smoothstep(0.98, 0.86, r) * (1.0 - smoothstep(0.86, 0.72, r));
  gl_FragColor = vec4(mix(vec3(0.05, 0.2, 0.62), vec3(0.01, 0.014, 0.06), smoothstep(0.0, 0.5, dark)), (dark * mix(0.4, 0.72, smoothstep(0.1, 0.5, r)) + edge * 0.28 /* thinner in the middle, where a dark horse would be lost in it */) * vOn * smoothstep(1.0, 0.85, length(vP)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export class Auras {
  constructor(scene, most = 3) {
    this.scene = scene; this.most = most; this.time = { value: 0 }; this.seen = new Map(); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [k, n] of [['at', 3], ['size', 2], ['how', 2], ['moves', 3]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(most * n), n)); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uTime: this.time }, transparent: true, depthWrite: false, vertexShader: 'attribute vec3 at, moves; attribute vec2 size, how; varying vec2 vP, vGo; varying float vOn, vSeed; void main() { vP = position.xy; vOn = how.x; vSeed = how.y; vec3 f = at - cameraPosition; f.y *= 0.25; f = normalize(f); vec3 r = normalize(cross(f, vec3(0.0, 1.0, 0.0))), u = cross(r, f); vGo = vec2(dot(moves, r), dot(moves, u)); gl_Position = projectionMatrix * viewMatrix * vec4(at + f * 2.2 + r * position.x * size.x * 0.5 + u * position.y * size.y * 0.5, 1.0); }', fragmentShader: SHADE })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; scene.add(this.mesh);
  }
  // `own`: who walks. `down`: who lies there, and how far along they are getting up, 0 to 1. It comes up round somebody new over half a second.
  // `bond`: 1, and down to 0 once she can't get anybody up any more.
  update(dt, own, down, bond = 1) {
    this.time.value += dt; const { at, size, how, moves } = this.mesh.geometry.attributes, all = [...own.map((o) => ({ key: o, pos: o.pos, vel: o.rides || o.aloft ? o.vel : null, r: ROUND[kindOf(o)] || ROUND.giant, here: o.here ?? 1 })), ...down.map(({ g, k }) => ({ key: g, pos: g.at, r: ROUND.down.map((x, i) => x + ((ROUND[g.what] || ROUND.giant)[i] + (i === 2 ? g.high || 0 : 0) - x) * k * k), here: 1 }))].slice(0, this.most);
    for (const k of [...this.seen.keys()]) if (!all.some((o) => o.key === k)) this.seen.delete(k);
    all.forEach((o, i) => { const on = Math.min(1, (this.seen.get(o.key) || 0) + dt * 2); this.seen.set(o.key, on); at.setXYZ(i, o.pos.x, o.pos.y + o.r[2], o.pos.z); size.setXY(i, o.r[0] * (0.8 + 0.2 * on), o.r[1] * (0.8 + 0.2 * on)); how.setXY(i, on * o.here * bond, i * 0.37 + 0.1); const v = o.vel ? Math.min(1, o.vel.length() / 30) / Math.max(1e-3, o.vel.length()) : 0; moves.setXYZ(i, v && o.vel.x * v, v && o.vel.y * v, v && o.vel.z * v); });
    this.mesh.geometry.instanceCount = all.length; this.mesh.visible = all.length > 0 && bond > 0; at.needsUpdate = size.needsUpdate = how.needsUpdate = moves.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
// Everything a queen draws between her and hers, big or small: `hand`, where it comes from while she raises somebody, and `heart` the rest of the time.
export const lying = (t) => (t.down || []).map((g) => ({ g, k: 1 - Math.max(0, g.again) / TETHER.again }));
// How much of it there still is. Once both the big one's hands are off nobody gets up again, so the auras and threads fade away.
export const bond = (art, t, dt) => (art.bond = Math.max(0, Math.min(1, (art.bond ?? 1) + (able(t) ? dt : -dt) / 0.8)));
export function pulls(t, hands, heart, bond = 1) {
  const k = t.raising || 0, on = Math.min(1, 0.4 + 2 * k), low = (g, u) => g.at.clone().setY(g.at.y + 1 + (6 + 0.6 * (g.high || 0)) * u);
  return [...(k > 0 ? t.group.map((g, i) => ({ a: hands[i % hands.length], b: low(g, k), on, loose: t.group.length > 1 })) : []), ...lying(t).map(({ g, k }) => ({ a: heart, b: low(g, k), on: (0.75 + 0.25 * k) * bond })), ...(t.own || []).filter((o) => !o.dead).map((o) => { const b = o.point('chest').clone(), far = heart.distanceTo(b); return { a: heart.clone().lerp(b, Math.min(0.4, (t.grand ? 4 : 1.2) / Math.max(1, far))), b, on: 0.7 * (o.here ?? 1) * bond, thin: true }; })];
}
