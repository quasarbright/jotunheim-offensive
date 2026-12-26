// In Focus she knows where every giant is: whatever hides one, its shape shows through in flat red, with the ice blue of its neck where it is. What's in plain sight looks as it always does.
// Mike: "when you're in focus, you should see enemies as red things through walls".
import { THREE, V, clamp01 } from '../math.js';

const COLOR = { body: 0xff2424, far: 0xc01020, neck: 0x9ff0ff }, FADE = [0.1, 0.22], ORDER = { shape: 1, rest: 2 }; // FADE: seconds in and out
// The town goes down first, then the red where something nearer already is, then everybody over it.
export class Seen {
  constructor(town) { this.town = new Set(town); this.shapes = new Map(); this.k = 0; }
  add(art) {
    const m = new THREE.MeshBasicMaterial({ color: COLOR.body, fog: false, depthFunc: THREE.GreaterDepth, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ConstantAlphaFactor, blendAlpha: 0.6 }), neck = { value: V() }; // not marked see-through, or it would be drawn after her. It glows a little, or it's lost on the red houses
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uNeck: neck, uFar: { value: new THREE.Color(COLOR.far) }, uBlue: { value: new THREE.Color(COLOR.neck) } });
      s.vertexShader = 'varying vec3 vAt; varying float vAway;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vAt = (modelMatrix * vec4(transformed, 1.0)).xyz; vAway = -mvPosition.z;');
      s.fragmentShader = 'uniform vec3 uNeck, uFar, uBlue; varying vec3 vAt; varying float vAway;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'if (vAt.y < 0.9) discard; // the snow it stands in hides nothing\n outgoingLight = mix(mix(outgoingLight, uFar, 0.75 * smoothstep(30.0, 170.0, vAway)), uBlue, 1.0 - smoothstep(1.15, 1.3, distance(vAt, uNeck)));\n#include <opaque_fragment>');
    }; m.customProgramCacheKey = () => 'seen';
    const B = art.body, skin = new THREE.SkinnedMesh(B.mesh.geometry, m); skin.bind(B.mesh.skeleton, B.mesh.bindMatrix); art.group.add(skin);
    const parts = [skin, ...[art.low, art.up].map((o) => { const q = new THREE.Mesh(o.geometry, m); o.add(q); return q; })]; for (const q of parts) { q.frustumCulled = false; q.renderOrder = ORDER.shape; q.visible = false; q.userData.seen = true; }
    const s = { parts, m, neck }; this.shapes.set(art, s); return s;
  }
  update(scene, giants, on, dt, now = false) {
    this.k = clamp01(this.k + (on ? dt / FADE[0] : -dt / FADE[1])); if (now) this.k = on ? 1 : 0;
    for (const [art, s] of this.shapes) if (![...giants.values()].includes(art)) { s.m.dispose(); this.shapes.delete(art); }
    for (const [t, art] of giants) { const show = this.k > 0 && !t.dead && !art.broken; let s = this.shapes.get(art); if (!s) { if (!show) continue; s = this.add(art); } for (const q of s.parts) q.visible = show; if (show) { s.m.opacity = this.k; s.neck.value.copy(art.spotNow('neckSpot')); } }
    if (this.k > 0) for (const o of scene.children) if (!this.town.has(o) && !(o.isGroup && o.renderOrder)) o.traverse((q) => { if (q.material && !q.renderOrder && ![].concat(q.material).some((m) => m.transparent)) q.renderOrder = ORDER.rest; });
  }
}
