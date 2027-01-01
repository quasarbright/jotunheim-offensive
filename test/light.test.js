// The light pictures fit the town as it's built now.
import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';

test('The town is the one its light was worked out for', async () => {
  globalThis.location = { search: '?look' }; // the simple houses, which is what the pictures are of
  const { buildCity } = await import('../src/city.js'), { buildTown } = await import('../src/art/town.js'), { charts, pack, fits, sealed, surfaces } = await import('../src/art/bake.js'), { SEAL } = await import('../src/art/light-seal.js');
  const town = buildTown(buildCity()), group = town.group || town, sets = surfaces(group).map((o) => charts(o.geometry));
  assert.ok(fits(sealed(group, sets, pack(sets)), SEAL), 'a building, tree or lamp has moved, so run tools/light.sh');
});
test('Every hour has its four pictures', () => { for (const hour of ['late', 'dusk']) for (const part of ['town', 'ground', 'roof', 'air']) assert.ok(statSync(new URL(`../light/${hour}-${part}.webp`, import.meta.url)).size > 10000); });
// Mike, 2027-01-01: "looks like there are holes on the edges of this roof's pyramid". Each face's snow was lifted its own way, so a slit ran up every corner.
test('The snow on the pointed roofs has no gaps at its corners', async () => {
  globalThis.location = { search: '?look' }; const { buildCity } = await import('../src/city.js'), { buildTown } = await import('../src/art/town.js');
  const city = buildCity(), TOWN = city.boxes || city.solids || Object.values(city).find((l) => Array.isArray(l) && l.some((c) => c?.taper)), town = buildTown(city), group = town.group || town, tris = []; group.traverse((m) => { const g = m.geometry, i = g?.index, q = g?.attributes.position; if (i && q && !m.isInstancedMesh) for (let k = 0; k < i.count; k += 3) tris.push([0, 1, 2].map((d) => [q.getX(i.getX(k + d)), q.getY(i.getX(k + d)), q.getZ(i.getX(k + d))])); });
  const key = (p) => p.map((v) => v.toFixed(2)).join(); const roofs = TOWN.filter((c) => c.taper && (c.kind === 'stave' || c.kind === 'spire')); assert.ok(roofs.length >= 4);
  for (const c of roofs) {
    const top = c.y1 + c.roof, faces = tris.filter((t) => t.some((p) => Math.abs(p[0] - c.x) + Math.abs(p[2] - c.z) < 0.01 && p[1] > top + 0.2 && p[1] < top + 1) && t.some((p) => p[1] < top - c.roof * 0.5)), edges = {};
    assert.equal(faces.length, 8, `${c.kind} ${c.tier}: eight pieces of snow meet at one peak`);
    for (const t of faces) for (const p of t) edges[key(p)] = (edges[key(p)] || 0) + 1; const counts = Object.values(edges).sort((a, b) => a - b); assert.deepEqual(counts, [2, 2, 2, 2, 2, 2, 2, 2, 8], `${c.kind} ${c.tier}: each corner is shared`);
  }
});
