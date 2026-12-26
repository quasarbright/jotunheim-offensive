// The soft blue ghost around her in Focus, after a slam, a hard landing or a kill: while it's there she has one strong move, a Focus Jump or a Focus Follow-Up. It swells as
// Focus starts, drains toward her and is gone exactly when the chance is. Use it and it bursts off with her. A smooth outline in the
// runes' blue, so it never reads as the fire.
import { THREE, clamp01, lerp } from '../math.js';

const NOWHERE = { value: new THREE.Vector4() }, SHELLS = [[1, 0.13], [0.84, 0.15], [0.69, 0.17], [0.55, 0.2], [0.42, 0.24], [0.3, 0.3], [0.18, 0.5]]; // how far out each one is, and how strong
export const BIRD = { value: new THREE.Vector4() }; // where the raven on her shoulder is, in the world, and how much room he gets: the light stays clear of him, so you see his feathers drain
// One see-through skin round a body or an axe, `wide.value` meters out. Its geometry needs `round`, normals averaged at shared corners.
export function outline(clear = true) { // `clear`: it stays off the raven
  const m = new THREE.MeshBasicMaterial({ color: 0x35cfff, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), wide = { value: 0 };
  m.onBeforeCompile = (s) => { s.uniforms.uWide = wide; s.uniforms.uBird = clear ? BIRD : NOWHERE; s.vertexShader = 'attribute vec3 round; uniform float uWide; uniform vec4 uBird; varying vec3 vEye, vBird;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + round * uWide;').replace('#include <project_vertex>', '#include <project_vertex>\n vec4 back = projectionMatrix * (mvPosition + vec4(normalize(mvPosition.xyz) * 0.3, 0.0)); gl_Position.z = back.z / back.w * gl_Position.w; // sorted a little behind her, so it only shows round her\n vEye = mvPosition.xyz; vBird = (viewMatrix * vec4(uBird.xyz, 1.0)).xyz;'); s.fragmentShader = 'uniform vec4 uBird; varying vec3 vEye, vBird;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'if (uBird.w > 0.0) diffuseColor.a *= smoothstep(0.7, 1.35, length(cross(normalize(vEye), vBird)) / uBird.w);\n #include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'ghost';
  return { m, wide };
}
export class Ghost {
  constructor(body) {
    this.shells = SHELLS.map(([out, a]) => {
      const { m, wide } = outline();
      const mesh = new THREE.SkinnedMesh(body.mesh.geometry, m); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2; mesh.bind(body.mesh.skeleton, body.mesh.bindMatrix); body.group.add(mesh); return { mesh, m, wide, out, a };
    }); this.paint(false); this.t = 9; this.k = 0; this.soft = 1;
  }
  set glow(on) { this.soft = on ? 0.6 : 1; for (const [i, { m }] of this.shells.entries()) { m.blendDstAlpha = on && i < 2 ? /* only the faint outer ones glow, or the light spills over her and hides her */ THREE.OneMinusSrcAlphaFactor : THREE.OneFactor; m.needsUpdate = true; } }
  // Blue in Focus, red in Berserk.
  paint(red) { this.red = red; for (const s of this.shells) s.m.color.set(s === this.shells.at(-1) ? red ? 0xffb49a : 0xa8ecff : red ? 0xff3418 : 0x35cfff); }
  // `focus` is the rules' own clock: `left` of `of` seconds. `big` is true through the move that used it.
  update({ focus, big, dead, red = false }, dt, calm) {
    if (focus && red !== this.red) this.paint(red);
    const left = focus && !dead ? clamp01(focus.left / focus.of) : 0; let wide = 0, a = 0;
    if (left) { const swell = Math.min(1, focus.t / 0.05 + 0.35); wide = lerp(0.05, calm ? 0.1 : 0.22, left) * swell; a = 0.35 + 0.65 * Math.min(1, left * 1.6); this.t = 9; }
    else { if (big && this.was) this.t = 0; this.t += dt; const u = clamp01(this.t / 0.3); if (u < 1 && !dead) { wide = lerp(0.1, calm ? 0.12 : 0.42, 1 - (1 - u) ** 2); a = (1 - u) ** 1.4; } }
    this.was = !!left; this.k = left ? a : 0; for (const s of this.shells) { s.mesh.visible = a > 0.01; s.wide.value = wide * s.out; s.m.opacity = a * s.a * this.soft; }
  }
}
