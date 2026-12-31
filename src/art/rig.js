// Turns a sculpted animal into one that moves: bones that hang on each other, and a mesh for each part that can come off.
import { THREE, V } from '../math.js';

// While sculpting, call `part(name, ...bones)` before each piece: what's drawn after it belongs to that part, and follows whichever of those bones is nearest.
// `bones`: { name: [parent or null, where it turns, where it ends] }. A lock of fur, a shard or a feather follows its root as one stiff piece (`skin.roots`).
export class Rig {
  constructor(skins, bones) { this.skins = skins; this.spec = bones; this.names = Object.keys(bones); this.runs = []; for (const s of skins) s.roots = []; }
  part(name, ...bones) { this.end(); this.now = { name, bones, from: this.skins.map((s) => s.pos.length / 3) }; }
  end() { if (this.now) this.runs.push({ ...this.now, to: this.skins.map((s) => s.pos.length / 3) }); this.now = null; }
  // The finished animal: `bones` to turn, and `parts` to hide when they're cut off.
  build(materials) {
    this.end(); const group = new THREE.Group(), bones = {}, parts = {};
    for (const n of this.names) { const [up, at] = this.spec[n], b = bones[n] = new THREE.Bone(); b.name = n; b.position.copy(at); if (up) { b.position.sub(this.spec[up][1]); bones[up].add(b); } else group.add(b); }
    group.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(this.names.map((n) => bones[n])), off = (p, [, a, b]) => { const d = b.clone().sub(a), t = Math.min(1, Math.max(0, p.clone().sub(a).dot(d) / Math.max(1e-9, d.lengthSq()))); return p.distanceTo(d.multiplyScalar(t).add(a)); };
    this.skins.forEach((s, m) => { if (!s.pos.length) return;
      const whole = s.geometry(), at = whole.attributes.position, root = []; for (const [a, b, o] of s.roots) for (let i = a; i < b; i++) root[i] = o;
      for (const name of new Set(this.runs.map((r) => r.name))) { const runs = this.runs.filter((r) => r.name === name && r.to[m] > r.from[m]); if (!runs.length) continue; const pick = [], si = [], sw = [];
        for (const r of runs) for (let i = r.from[m]; i < r.to[m]; i++) { pick.push(i); const p = root[i] || V().fromBufferAttribute(at, i), near = r.bones.map((b) => [this.names.indexOf(b), (off(p, this.spec[b]) + 1e-3) ** -6]).sort((a, b) => b[1] - a[1]).slice(0, 2), sum = near.reduce((a, q) => a + q[1], 0); for (let k = 0; k < 4; k++) { si.push(near[k]?.[0] || 0); sw.push(near[k] ? near[k][1] / sum : 0); } }
        const g = new THREE.BufferGeometry(); for (const [key, q] of Object.entries(whole.attributes)) if (!/^skin/.test(key)) { const n = q.itemSize, out = new Float32Array(pick.length * n); pick.forEach((i, j) => { for (let k = 0; k < n; k++) out[j * n + k] = q.array[i * n + k]; }); g.setAttribute(key, new THREE.BufferAttribute(out, n)); }
        g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
        const mesh = new THREE.SkinnedMesh(g, materials[m]); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh); mesh.bind(skeleton, new THREE.Matrix4()); (parts[name] ||= []).push(mesh); } });
    return Object.assign(group, { bones, parts, cut: (name, off = true) => { for (const q of parts[name]) q.visible = !off; } });
  }
}
