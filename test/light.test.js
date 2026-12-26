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
