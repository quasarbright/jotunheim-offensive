// Whatever a kill throws up never hides the next giant, and in Focus walls don't either: its shape shows through in flat red, with the ice blue of its neck where it is. What's in plain sight looks as it always does.
// Mike: "when you're in focus, you should see enemies as red things through walls".
import { THREE, V, clamp01 } from '../math.js';
import { OBSTACLE } from '../world.js';
import { EFFECT, covers } from './effects.js';

const COLOR = { body: 0xff2424, far: 0xc01020, neck: 0x9ff0ff }, FADE = [0.1, 0.22], HOLD = 0.35, STANDS = 2, ORDER = { shape: 1, rest: 2 }; // FADE: seconds in and out. HOLD: how long it stays after Focus. STANDS: how long a dead giant counts as a kill effect
// The town goes down first, and with it what a kill leaves in the air and the dead who still stand, which hide a giant just as well (Mike: "treat shit like that as walls"). Then the red where something nearer already is, then everybody over it.
export class Seen {
  constructor(town) { this.town = new Set(town); this.shapes = new Map(); this.rest = 0; }
  add(art) {
    const m = new THREE.MeshBasicMaterial({ color: COLOR.body, fog: false, depthFunc: THREE.GreaterDepth, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ConstantAlphaFactor, blendAlpha: 0.6 }), neck = { value: V() }; // not marked see-through, or it would be drawn after her. It glows a little, or it's lost on the red houses
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uNeck: neck, uFar: { value: new THREE.Color(COLOR.far) }, uBlue: { value: new THREE.Color(COLOR.neck) } });
      s.vertexShader = 'varying vec3 vAt; varying float vAway;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vAt = (modelMatrix * vec4(transformed, 1.0)).xyz; vAway = -mvPosition.z;');
      s.fragmentShader = 'uniform vec3 uNeck, uFar, uBlue; varying vec3 vAt; varying float vAway;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'if (vAt.y < 0.9) discard; // the snow it stands in hides nothing\n outgoingLight = mix(mix(outgoingLight, uFar, 0.75 * smoothstep(30.0, 170.0, vAway)), uBlue, 1.0 - smoothstep(1.15, 1.3, distance(vAt, uNeck)));\n#include <opaque_fragment>');
    }; m.customProgramCacheKey = () => 'seen';
    const B = art.body, skin = new THREE.SkinnedMesh(B.mesh.geometry, m); skin.bind(B.mesh.skeleton, B.mesh.bindMatrix); art.group.add(skin);
    const parts = [skin, ...[art.low, art.up].map((o) => { const q = new THREE.Mesh(o.geometry, m); o.add(q); return q; })]; for (const q of parts) { q.frustumCulled = false; q.renderOrder = ORDER.shape; q.visible = false; q.userData.seen = true; }
    const s = { parts, m, neck, k: 0 }; this.shapes.set(art, s); return s;
  }
  // Only a giant that's hidden in earnest: with its middle in plain sight, a lamp in front of its foot would show as a red patch. `eye` is the camera, `world` the town's solid shapes, or null when walls don't count.
  // `pieces` are the big ones a kill leaves (Slabs), `dead` places in the bodies of those who just died.
  hidden(t, eye, world, pieces, dead) { return ['headTop', 'neckSpot', 'chest', 'pelvis'].some((k) => { const to = t.point(k); return !!world?.blocked(eye, to, OBSTACLE) || !!pieces?.hides(eye, to) || dead.some((d) => covers(d, 2.2, eye, to)); }); }
  // Through walls it needs Focus (`on`). Through what a kill leaves it doesn't.
  update(scene, giants, on, dt, eye, world, pieces = null) {
    this.rest = on ? HOLD : Math.max(0, (this.rest || 0) - dt); const walls = this.rest > 0 ? world : null, all = new Set(giants.values()); // it holds on a little, so it doesn't blink from one kill to the next
    for (const [art, s] of this.shapes) if (!all.has(art)) { s.m.dispose(); this.shapes.delete(art); }
    const dead = []; if (pieces) for (const [t, art] of giants) if (t.dead && !art.broken && !(art.melt > 0.6) && t.deadFor < STANDS) { dead.push(t.point('chest'), t.point('pelvis')); if (!art.laid) { art.laid = true; art.group.traverse((q) => { if (q.material && !q.material.transparent && (!q.renderOrder || q.renderOrder === ORDER.rest)) q.renderOrder = EFFECT; }); } }
    const show = !!walls || dead.length > 0 || !!pieces?.list.length; let any = false; for (const [t, art] of giants) {
      let s = this.shapes.get(art); const up = show && !t.dead && this.hidden(t, eye, walls, pieces, dead); if (!s) { if (!up) continue; s = this.add(art); } s.k = clamp01(s.k + (up ? dt / FADE[0] : -dt / FADE[1]));
      const seen = s.k > 0 && !t.dead && !art.broken; for (const q of s.parts) q.visible = seen; if (seen) { any = true; s.m.opacity = s.k; s.neck.value.copy(art.spotNow('neckSpot')); }
    }
    if (any) for (const o of scene.children) if (!this.town.has(o) && !(o.isGroup && o.renderOrder)) o.traverse((q) => { if (q.material && !q.renderOrder && ![].concat(q.material).some((m) => m.transparent)) q.renderOrder = ORDER.rest; });
  }
}
