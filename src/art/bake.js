// Light worked out ahead of time. Every flat face of the town has its own patch in one picture, holding how much light reaches each spot of it.
// This lays the patches out. The tool that works out the light and the game both call it, so they agree.
export const PER = 2.5, WIDTH = 4096; // dots per meter, and how wide the picture is
// The meshes that get a light picture: the town's own solid faces, not its trees, flames or puddles of light.
export const surfaces = (town) => { const list = []; town.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.geometry.index && o.material.vertexColors && o.geometry.attributes.normal && o.receiveShadow && !(o.castShadow === false && o.geometry.index.count === 2898)) list.push(o); }); return list; };
// What the town was like when its light was worked out: sums over every face, tree and lamp. If this changes, the pictures no longer fit it. The first two must match exactly, and the rest nearly,
// because browsers round differently.
export function sealed(town, sets, tall) { const sums = [tall, 0, 0, 0, 0]; let n = 0; const add = (k, x) => { sums[k] += x * (n++ % 97 + 1); }; for (const s of sets) for (const c of s.list) { add(1, c.w * 3 + c.h); add(2, c.u0); add(3, c.v0); } town.traverse((o) => { if (o.isInstancedMesh) for (let k = 0; k < o.count; k++) for (const i of [12, 13, 14]) add(4, o.instanceMatrix.array[k * 16 + i]); }); return sums.map((x) => Math.round(x)); }
export const fits = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= (i < 2 ? 0 : 4));
export function charts(geo, from = 0) {
  const p = geo.attributes.position.array, ix = geo.index.array, uv = new Float32Array(p.length / 3 * 2).fill(-1), list = [];
  for (let i = 0; i < ix.length;) { // triangles that fan out from one corner are one face
    const o = ix[i]; let j = i + 3; while (j < ix.length && ix[j] === o && ix[j + 1] === ix[j - 1]) j += 3;
    const ids = [o, ix[i + 1]]; for (let k = i; k < j; k += 3) ids.push(ix[k + 2]);
    let best = 0, ux = 1, uy = 0, uz = 0; for (let k = 0; k < ids.length; k++) { const a = ids[k] * 3, b = ids[(k + 1) % ids.length] * 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], l = Math.sqrt(x * x + y * y + z * z); if (l > best * 1.0001) { best = l; ux = x / l; uy = y / l; uz = z / l; } }
    const n = geo.attributes.normal.array, nx = n[o * 3], ny = n[o * 3 + 1], nz = n[o * 3 + 2], vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity; const at = ids.map((q) => { const x = p[q * 3], y = p[q * 3 + 1], z = p[q * 3 + 2], u = x * ux + y * uy + z * uz, v = x * vx + y * vy + z * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); return [u, v]; });
    const size = (l) => (l < 0.45 ? 1 : Math.ceil(l * PER - 1e-3) + 1), w = Math.min(WIDTH, size(u1 - u0)), h = size(v1 - v0); list.push({ ids, at, u0, v0, du: u1 - u0 || 1, dv: v1 - v0 || 1, w, h, axis: [ux, uy, uz, vx, vy, vz], n: [nx, ny, nz] }); i = j;
  }
  return { uv, list };
}
// Rows of patches, tallest first.
export function pack(sets) {
  const all = sets.flatMap((s) => s.list.map((c) => ({ c, uv: s.uv }))); all.sort((a, b) => b.c.h - a.c.h || b.c.w - a.c.w); let x = 0, y = 0, row = 0;
  for (const { c, uv } of all) { if (x + c.w > WIDTH) { x = 0; y += row; row = 0; } c.x = x; c.y = y; x += c.w; row = Math.max(row, c.h); c.ids.forEach((q, k) => { uv[q * 2] = c.x + 0.5 + (c.at[k][0] - c.u0) / c.du * (c.w - 1); uv[q * 2 + 1] = c.y + 0.5 + (c.at[k][1] - c.v0) / c.dv * (c.h - 1); }); }
  return y + row;
}
