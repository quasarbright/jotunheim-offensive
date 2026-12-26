// The fire she catches on a run of kills: orange from the third, bigger and blue from the fifth. It's soft light with no hard shapes: a glow hugging
// her whole outline, faint streaks of it rising off her and from round her feet, a few thin curling lines, and small sparks. When she flies they stream back
// along her path. It keeps clear of her axes, which only ever glow yellow for a charge. It flares up on every kill and sinks as the time for the
// next one runs out, so it is the timer. `glow` marks it for the bloom of a light that has one.
import { THREE, V, clamp01, lerp } from '../math.js';

export const BURN = { orange: 3, blue: 5, fade: 2.4 }; // which kill lights it and which turns it blue, and the seconds over which it dies down
const smooth = (x) => x * x * (3 - 2 * x), MOST = 220, UP = V(0, 1, 0);
// How it burns right now: `level` 0 to 2, and `k`, 1 while there's plenty of time and 0 when it's out.
export function burning(game) {
  const n = game.over ? 0 : game.streak || 0, level = n >= BURN.blue ? 2 : n >= BURN.orange ? 1 : 0;
  return { level, k: level ? clamp01((game.streakLeft || 0) / BURN.fade) : 0 };
}
const STREAK = 0, CURL = 1, DOT = 2, HAZE = 3; // the kinds of light, all drawn on one little sheet each
export class Fire {
  constructor(scene) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const add = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.root = add('root', 3); this.way = add('way', 3); this.look = add('look', 4); this.kind = add('kind', 2); // look: width, alpha, how blue, a number of its own. kind: which light, and whether it's in front of her
    this.uniforms = { uTime: { value: 0 } };
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      // A sheet standing on its root, turned to face the camera. It thins right at the lens and round the crosshair, so it never covers what she's aiming at.
      vertexShader: `attribute vec3 root, way; attribute vec4 look; attribute vec2 kind; varying vec2 vP, vN; varying float vA, vBlue, vSeed, vKind;
        void main() { vP = position.xy; vBlue = look.z; vSeed = look.w; vKind = kind.x; vec3 a = (viewMatrix * vec4(root, 1.0)).xyz, w = (viewMatrix * vec4(way, 0.0)).xyz; float len = length(way); vec2 flat2 = w.xy; float seen = max(length(flat2), len * 0.4); vec2 d = length(flat2) > 0.001 ? normalize(flat2) : vec2(0.0, 1.0);
          vec3 p = a + vec3(d * seen, w.z * 0.6) * position.y + vec3(-d.y, d.x, 0.0) * position.x * look.x; gl_Position = projectionMatrix * vec4(p, 1.0); vN = gl_Position.xy / gl_Position.w * vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.0); { vec4 b = projectionMatrix * vec4(p * (1.0 + (1.0 - kind.y) * 0.2 / max(0.5, -p.z)), 1.0); gl_Position.z = b.z / b.w * gl_Position.w; } // most of it sorts a little behind her
          vA = look.y * smoothstep(0.8, 2.4, -a.z); }`,
      fragmentShader: `uniform float uTime; varying vec2 vP, vN; varying float vA, vBlue, vSeed, vKind;
        void main() { float x = vP.x, y = vP.y, l; // l: how strong the light is here, always fading to nothing before the edge of the sheet
          if (vKind < 0.5) { x -= 0.35 * sin(y * 3.0 + vSeed * 40.0 + uTime * 2.5) * y; l = (0.4 * exp(-x * x * 9.0) + 0.6 * exp(-x * x * 70.0)) * smoothstep(0.0, 0.5, y) * (1.0 - smoothstep(0.4, 1.0, y)) * (1.0 - smoothstep(0.7, 1.0, abs(vP.x))); }
          else if (vKind < 1.5) { x -= 0.62 * sin(y * 7.0 + vSeed * 40.0 + uTime * 1.5) * (0.35 + 0.65 * y); l = (0.8 * exp(-x * x * 700.0) + 0.2 * exp(-x * x * 40.0)) * smoothstep(0.0, 0.3, y) * (1.0 - smoothstep(0.55, 1.0, y)) * (1.0 - smoothstep(0.8, 1.0, abs(vP.x))); }
          else { float r = length(vec2(x, y * 2.0 - 1.0)); l = vKind < 2.5 ? 0.6 * smoothstep(0.45, 0.2, r) + 0.5 * exp(-r * r * 7.0) * (1.0 - smoothstep(0.8, 1.0, r)) : exp(-r * r * 3.2) * (1.0 - smoothstep(0.7, 1.0, r)); }
          l *= vA * (vKind > 1.5 && vKind < 2.5 ? 1.0 : mix(0.5, 1.0, smoothstep(0.03, 0.16, length(vN)))); if (l < 0.004) discard;
          vec3 deep = mix(vec3(1.0, 0.24, 0.01), vec3(0.02, 0.26, 1.0), vBlue), hot = mix(vec3(1.0, 0.66, 0.24), vec3(0.62, 0.92, 1.0), vBlue); // deeper than the yellow of a full charge
          gl_FragColor = vec4(mix(deep, hot, smoothstep(0.25, 0.85, l)), 1.0); #include <colorspace_fragment>
          float a = min(1.0, l); gl_FragColor = vec4(gl_FragColor.rgb * a, a * 0.8); }`.replace('#include', '\n#include') }); // it adds a little to what's behind it, as light does
    this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 3; g.instanceCount = 0; scene.add(this.mesh);
    this.shed = Array.from({ length: MOST - 4 }, () => ({ t: 1, life: 0 })); this.i = 0; this.clear();
  }
  // The glow round her: two hulls of her own body, a little bigger than she is. The near one is bright. The far ones fade from there out to nothing. They're sorted well behind her, so the light only ever shows past her edge.
  outline(art) {
    const { mesh, group } = art.body; this.rims = [[0.02, 0.95, 0], [0.1, 0.9, 1], [0.24, 0.65, 1]].map(([out, a, soft]) => {
      const m = new THREE.MeshBasicMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: this.shine && !soft ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor }), wide = { value: 0 };
      m.onBeforeCompile = (s) => { s.uniforms.uWide = wide; s.vertexShader = 'attribute vec3 round; uniform float uWide; varying vec3 vRound, vEye;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + round * uWide;').replace('#include <project_vertex>', `#include <project_vertex>
          vec4 out4 = vec4(round, 0.0);\n#ifdef USE_SKINNING\n out4 = bindMatrixInverse * (skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW) * bindMatrix * out4;\n#endif\n vRound = (modelViewMatrix * vec4(out4.xyz, 0.0)).xyz; vEye = mvPosition.xyz; { vec4 b = projectionMatrix * vec4(vEye * (1.0 + 0.6 / max(0.5, -vEye.z)), 1.0); gl_Position.z = b.z / b.w * gl_Position.w; }`);
        s.fragmentShader = 'varying vec3 vRound, vEye;\n' + s.fragmentShader.replace('#include <opaque_fragment>', soft ? 'diffuseColor.a *= pow(clamp(abs(dot(normalize(vRound), normalize(vEye))), 0.0, 1.0), 1.8);\n#include <opaque_fragment>' : '#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'rim' + soft;
      const hull = new THREE.SkinnedMesh(mesh.geometry, m); hull.frustumCulled = false; hull.visible = false; hull.renderOrder = 2; hull.bind(mesh.skeleton, mesh.bindMatrix); group.add(hull); return { hull, m, wide, out, a, soft };
    });
  }
  // With a light that has bloom, the streaks and the line right round her count as things that shine, and all of it is fainter, or it would swallow her and the charge on her axes. Without one the marks would darken the page behind the picture.
  set glow(on) { this.shine = on; for (const { m, soft } of this.rims || []) { m.blendDstAlpha = on && !soft ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor; m.needsUpdate = true; } this.material.blendDstAlpha = on ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor; this.material.needsUpdate = true; }
  clear() { this.k = 0; this.blue = 0; this.flare = 0; this.owed = [0, 0, 0]; this.throw = 0; this.time = 0; for (const s of this.shed) s.life = 0; this.mesh.visible = false; for (const { hull } of this.rims || []) hull.visible = false; }
  // A new kill while she's burning, or the one that lights it.
  flash(calm, n = 0) { if (n >= BURN.blue) this.blue = 1; else if (n === BURN.orange) this.blue = 0; this.flare = calm ? 0.25 : 1; this.throw = calm ? 6 : 26; }
  // `off` is where it starts, from her middle, and `v` how it moves against her. She leaves it behind a little: `lag` of her own speed.
  drop(kind, off, v, w, len, life, a, near) { Object.assign(this.shed[this.i = (this.i + 1) % this.shed.length], { kind, off, v, w, len, life, a, near: near ? 1 : 0, t: 0, blue: this.blue, seed: Math.random() }); }
  // `art` is her figure. `few` is 1, or less for a calmer picture.
  update(game, art, dt, few = 1, eye = null) {
    const p = game.player, { level, k } = burning(game), calm = few < 1, want = k * k * (3 - 2 * k), rnd = (a, b) => a + (b - a) * Math.random(), was = this.k; this.time += dt; this.uniforms.uTime.value = this.time * (calm ? 0.45 : 1);
    this.k = game.over ? 0 : level ? lerp(this.k, 0.28 * (k > 0) + 0.72 * want, 1 - Math.exp(-dt * 14)) : this.k * Math.exp(-dt * 11); if (this.k < 0.01) this.k = 0; if (level) this.blue += clamp01(dt * 9) * ((level === 2 ? 1 : 0) - this.blue); this.flare *= Math.exp(-dt * 5.5); p.burning = { level: this.k ? Math.max(1, Math.round(1 + this.blue)) : 0, k: this.k, flare: this.flare };
    let n = 0; const put = (at, way, w, a, blue, seed, kind, near) => { if (n >= MOST || a < 0.01) return; this.root.setXYZ(n, at.x, at.y, at.z); this.way.setXYZ(n, way.x, way.y, way.z); this.look.setXYZW(n, w, a, blue, seed); this.kind.setXY(n, kind, near); n++; };
    const at = art.group.position, on = this.k && art.joints && art.group.visible, slow = p.vel.length() > 45 ? 45 / p.vel.length() : 1;
    if (on && dt > 0) {
      const flash = 1 + 0.3 * this.flare, body = UP.clone().applyQuaternion(art.group.quaternion), far = eye ? clamp01((eye.distanceTo(at) - 4) / 6) : 0, toEye = eye ? eye.clone().sub(at).normalize() : V(0, 0, 1);
      const big = lerp(1, 1.25, this.blue) * flash * (1 + 0.45 * far); // seen from further off it has to be bigger to show
      // Somewhere on her or just round her, more of it low down. `front` of them start on the side toward the camera and pass before her.
      const spot = (low, wide) => { const a = rnd(0, 6.28), r = rnd(0.12, wide), h = low ? rnd(-1, -0.45) : rnd(-0.8, 0.75); return body.clone().multiplyScalar(h).add(V(Math.cos(a) * r, 0, Math.sin(a) * r)); };
      const streak = () => { const low = Math.random() < 0.45, off = spot(low, low ? 0.62 : 0.42), near = off.dot(toEye) > 0.12; this.drop(STREAK, off, V(rnd(-0.15, 0.15), rnd(1.1, 2.6), rnd(-0.15, 0.15)), rnd(0.08, 0.2) * big, rnd(0.8, 2) * big, rnd(0.45, 0.85), near ? rnd(0.25, 0.45) : rnd(0.7, 1.2), near); };
      const curl = () => { const off = spot(Math.random() < 0.5, 0.6); this.drop(CURL, off, V(rnd(-0.2, 0.2), rnd(0.5, 1.1), rnd(-0.2, 0.2)), rnd(0.22, 0.42) * big, rnd(0.9, 1.6) * big, rnd(0.9, 1.4), 0.8, off.dot(toEye) > 0.1); };
      const spark = (wild = 0) => { const s = rnd(0.018, 0.042) * big; this.drop(DOT, spot(Math.random() < 0.4, 0.8), V(rnd(-0.5, 0.5) * (1 + wild), rnd(0.8, 2.4) + wild, rnd(-0.5, 0.5) * (1 + wild)), s, s * 2, rnd(0.5, 1.2), 1, true); };
      const owe = (i, rate, make) => { for (this.owed[i] += dt * few * this.k * rate; this.owed[i] >= 1; this.owed[i]--) make(); }; owe(0, lerp(62, 90, this.blue), streak); owe(1, lerp(3, 5, this.blue), curl); owe(2, lerp(16, 30, this.blue), spark);
      for (; this.throw > 0; this.throw--) if (this.throw % 2) streak(); else spark(2);
      const haze = V(0, 2.9 * big, 0); put(at.clone().addScaledVector(haze, -0.44), haze, 1.05 * big, (0.4 + 0.2 * this.flare) * this.k * (this.shine ? 0.3 : 1), this.blue, 0, HAZE, 0); // the air round her takes the color too
    } else this.throw = 0;
    if (!this.rims && art.body && this.k) this.outline(art);
    for (const { hull, m, wide, out, a, soft } of this.rims || []) { hull.visible = this.k > 0 && art.group.visible; if (hull.visible) { wide.value = out * (1 + 0.5 * this.flare) * (soft ? lerp(1, 1.2, this.blue) * (1 + 0.08 * Math.sin(this.time * 9)) : 1); m.opacity = a * clamp01(this.k * 1.6) * (this.shine ? soft ? 0.6 : 0.4 : 1); m.color.setRGB(lerp(1, soft ? 0.04 : 0.45, this.blue), lerp(soft ? 0.24 : 0.5, soft ? 0.36 : 0.85, this.blue), lerp(soft ? 0.01 : 0.12, 1, this.blue)); } }
    if (was && !this.k) this.out = true; // it has just gone out
    const axes = on ? (art.blades || []).map((b) => b.getWorldPosition(V())) : [], lag = V().addScaledVector(p.vel, -0.11 * slow);
    for (const s of this.shed) {
      if (s.life <= 0) continue; s.t += dt; const u = s.t / s.life; if (u >= 1 || game.over) { s.life = 0; continue; } const drift = s.v.clone().add(lag); s.off.addScaledVector(drift, dt);
      const from = at.clone().add(s.off), way = s.kind === DOT ? V(0, s.len, 0) : drift.normalize().multiplyScalar(s.len * (0.5 + 0.5 * Math.min(1, u * 2.5))); let a = s.a * smooth(clamp01(u / 0.22)) * (1 - smooth(clamp01((u - 0.45) / 0.55))); if (this.k) a *= 0.5 + 0.5 * this.k; if (this.shine) a *= 0.55;
      if (s.kind !== DOT) for (const b of axes) { const mid = from.clone().addScaledVector(way, clamp01(b.clone().sub(from).dot(way) / way.lengthSq())); a *= lerp(0.12, 1, smooth(clamp01((mid.distanceTo(b) - 0.2) / 0.4))); } // never over an axe
      put(from, way, s.w, a, s.blue, s.seed, s.kind, s.near);
    }
    this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; if (n) for (const a of [this.root, this.way, this.look, this.kind]) a.needsUpdate = true;
  }
}
