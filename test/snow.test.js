// Snow and the big wall: what you can see up there is solid, or falls when you touch it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, run } from './help.js';
import { THREE } from '../src/math.js';
import { RING, joint } from '../src/layout.js';
import { buildTown } from '../src/art/town.js';
import { LooseSnow, Clods, Snow } from '../src/art/snow.js';

const town = buildTown(city), bits = town.userData.loose;
// Every triangle that stays put, in a grid.
const S = 4, grid = new Map(), falls = new Map(); for (const o of bits) if (o.mesh) { const g = o.mesh.geometry; if (!falls.has(g)) falls.set(g, new Uint8Array(g.index.count)); falls.get(g).fill(1, o.from, o.to); }
for (const m of town.children) { const g = m.geometry; if (!falls.has(g)) continue; const no = falls.get(g), at = g.attributes.position; for (let i = 0; i < no.length; i += 3) { if (no[i]) continue; const t = [0, 1, 2].map((k) => V().fromBufferAttribute(at, g.index.getX(i + k))), lo = t[0].clone().min(t[1]).min(t[2]), hi = t[0].clone().max(t[1]).max(t[2]); if (hi.y < 44) continue; for (let x = Math.floor(lo.x / S); x <= hi.x / S; x++) for (let z = Math.floor(lo.z / S); z <= hi.z / S; z++) { const k = x + ',' + z; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(t); } } }
const RAYS = Array.from({ length: 14 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 14, q = Math.sqrt(1 - y * y); return V(Math.cos(i * 2.4) * q, y, Math.sin(i * 2.4) * q); }), ray = new THREE.Ray(), hit = V();
// Inside something, nearly every way you look you see the back of a face.
function inside(o) {
  const near = new Set(); for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) for (const t of grid.get(Math.floor(o.x / S) + x + ',' + (Math.floor(o.z / S) + z)) || []) near.add(t); let backs = 0;
  for (const d of RAYS) { ray.set(o, d); let best = 4, back = 0; for (const t of near) if (ray.intersectTriangle(...t, false, hit) && hit.distanceTo(o) < best) { best = hit.distanceTo(o); back = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).dot(d) > 0 ? 1 : 0; } backs += back; }
  return backs >= 9;
}

test('Anywhere you can stand on the big wall, you’re never inside a stake, a rock or the snow', () => {
  let tried = 0; const bad = [];
  for (let i = 0; i < RING.length; i++) for (let u = 0.02; u < 1; u += 0.04) for (const o of [-4.2, -2, 0, 2.5, 4.6]) {
    const at = joint(i, o).lerp(joint(i + 1, o), u).setY(51.03), v = V(); city.world.bounds(at, v);
    let free = true; for (const y of [-0.7, -0.2, 0.35]) city.world.collideSphere(at.clone().setY(at.y + y), 0.25, () => { free = false; }); if (!free) continue;
    tried++; if (inside(at)) bad.push(at.toArray().map((x) => x.toFixed(1)).join());
  }
  assert.ok(tried > 800, `${tried} spots`); assert.deepEqual(bad, []);
});
test('Snow on a ledge falls when you touch it, once, and nothing else goes with it', () => {
  const loose = new LooseSnow(bits), o = bits.find((b) => b.mesh && b.a.y > 40 && b.a.y < 48 && b.r < 0.3), x = o.mesh.geometry.index.array, was = x.slice(), mid = o.a.clone().lerp(o.b, 0.5), body = (r) => loose.touch(mid.clone().add(V(0, -0.8, 0)), mid.clone().add(V(0, 0.6, 0)), r);
  const off = mid.clone().addScaledVector(V(-mid.x, 0, -mid.z).normalize(), 5); assert.deepEqual(loose.touch(off, off.clone().add(V(0, 1.4, 0)), 0.42), []); // out in the air, 5 m in from the wall
  const fell = body(0.42); assert.ok(fell.includes(o)); assert.equal(body(0.42).length, 0);
  const gone = new Set(fell.filter((b) => b.mesh === o.mesh).flatMap((b) => Array.from({ length: b.to - b.from }, (_, i) => b.from + i))); for (let i = 0; i < x.length; i++) if (!gone.has(i)) assert.equal(x[i], was[i]); assert.equal(new Set(x.slice(o.from, o.to)).size, 1);
  loose.update(200, mid); assert.ok(loose.gone.has(o)); loose.update(1, mid.clone().add(V(80, 0, 0))); assert.ok(!loose.gone.has(o)); assert.deepEqual(x.slice(o.from, o.to), was.slice(o.from, o.to));
  body(0.42); loose.clear(); assert.deepEqual(x, was);
});
test('A pressed eave and the snow on it give way together', () => {
  for (const { fine } of town.userData.snow.roofs) { const f = fine.attributes.fall, p = fine.attributes.position, seen = new Map(); for (let i = 0; i < f.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(), l = Math.hypot(f.getX(i), f.getY(i), f.getZ(i)); if (seen.has(k)) assert.ok(Math.abs(seen.get(k) - l) < 0.02, `a gap opens at ${k}`); else seen.set(k, l); } }
});
test('Snow over the beam along a gable gives way all at once, so half-sunk snow never cuts through the wood', () => {
  let n = 0; for (const { fine } of town.userData.snow.roofs) { const a = fine.attributes.aside, p = fine.attributes.position; assert.equal(a.count, p.count); for (let i = 0; i < a.count; i++) { const l = Math.hypot(a.getX(i), a.getY(i)); assert.ok(l < 0.41); if (l > 0.39) n++; } } assert.ok(n > 1000, `${n} edge points read the track beside them`);
});
test('A crack in the rocks on the wall never holds you: steering always gets you out of it', () => {
  for (const [at, turn] of [[V(43.1, 58.7, -202.6), 0], [V(50.3, 63.1, -202), 0], [V(-56.7, 62.9, -188.8), 0]]) for (let a = 0; a < 8; a++) {
    const g = fresh(at), p = g.player, look = V(Math.sin(a * Math.PI / 4 + turn), 0, Math.cos(a * Math.PI / 4 + turn)); let from = p.pos.clone(), still = 0, most = 0;
    run(g, 150, () => { if (p.pos.distanceTo(from) > 1) { from = p.pos.clone(); still = 0; } else if (!p.grounded && p.wall === 0) most = Math.max(most, ++still); return { y: 1, look }; }); assert.ok(most < 50, `${at.toArray()} facing ${a}: held for ${most / 50} s`);
  }
});
test('The great hall’s tower holds you up on its snow, and the posts on the jetties are solid', () => {
  const down = V(0, -1, 0); for (const c of city.extras.filter((c) => c.kind === 'stave')) { const snow = c.y1 + 0.22 + c.roof * (1.3 + 0.5) / (c.w / 2 + 1.3), hit = city.world.raycast(V(c.x + c.w / 2 - 0.5, c.y1 + c.roof, c.z), down, 60); assert.ok(Math.abs(c.y1 + c.roof - hit.dist - snow) < 0.1, `tier ${c.tier}: ${(c.y1 + c.roof - hit.dist - snow).toFixed(2)} m off`); }
  for (const c of city.extras.filter((c) => c.kind === 'jetty')) { const u = 1 - c.w / 2, v = c.d / 2 + 0.1, at = V(c.x + c.ax.x * u + c.az.x * v, 10, c.z + c.ax.z * u + c.az.z * v); assert.ok(Math.abs(10 - city.world.raycast(at, down, 20).dist - (c.y1 + 1.85)) < 0.05); }
});
// Mike: "make giant footprints look less artificial".
test('A giant’s foot leaves one print each time it comes down, never a smear, and the lumps round it stay out of the hole and sink away', async () => {
  const { View } = await import('../src/render.js'), prints = [], clods = new Clods(new THREE.Scene()), view = { dt: 0.02, wounds: { few: 1 }, clods, snow: { print: (h, t, right) => prints.push([h.clone(), right]), stamp() {} } }, mem = {}, foot = (z, y) => View.prototype.footfall.call(view, mem, 'R', V(0, y, z + 1), V(0, y, z - 1.15), V());
  for (let step = 0; step < 4; step++) { for (let i = 0; i < 40; i++) foot(-step * 5, 0.33); for (let i = 0; i <= 20; i++) foot(-step * 5 - i / 20 * 5, 0.33 + Math.sin(i / 20 * Math.PI) * 1.1); }
  assert.equal(prints.length, 5); assert.ok(prints.every((p) => p[1])); assert.ok(clods.list.length >= 60);
  for (const c of clods.list) assert.ok(Math.abs(c.at.x) > 0.7 || !prints.some(([h]) => c.at.z < h.z + 0.4 && c.at.z > h.z - 2.15), 'a lump over the hole');
  clods.update(0.2); clods.update(80); assert.ok(clods.list.every((c) => c.was === 0));
});

test('a giant’s print goes in with the foot, and not all at once', () => {
  const snow = Object.assign(Object.create(Snow.prototype), { stamps: [], sinking: [], most: 96 }), deep = []; snow.print(V(0, 0, 0), V(0, 0, -2.4), true); assert.equal(snow.stamps.length, 0);
  while (snow.sinking.length) { snow.sink(1 / 60); deep.push(snow.stamps.pop()[5]); }
  assert.ok(deep.length >= 6 && deep.length < 15, `${deep.length} frames`); assert.ok(deep[0] < 0.45); assert.ok(deep.at(-1) >= 0.88); deep.reduce((a, b) => { assert.ok(b > a && b - a < 0.15); return b; });
  snow.print(V(0, 0, 0), V(0, 0, -2.4), true); snow.sink(1); assert.ok(snow.stamps.pop()[5] >= 0.88, 'a slow frame still leaves the whole print');
});

// Mike: "There is snow along the walls of houses and stuff that's like kind of piled up a little bit, which is cool, but it should get grooved just like regular snow."
test('Piled snow is cut up finely near you, with the same shape and every corner lit from its own face', async () => {
  const { piled, litBy, above } = await import('../src/art/snow.js'), { V } = await import('../src/math.js'), tri = [V(0, 0, 0), V(4, 0, 0), V(0, 2, 3)], { near, far } = piled([tri]);
  assert.equal(far.attributes.position.count, 3); let n = 0; for (const { g } of near) { const p = g.attributes.position; n += p.count; litBy(g, [[[0, 0], [4, 0], [0, 3]]]); for (let i = 0; i < p.count; i++) { assert.ok(Math.abs(p.getY(i) - p.getZ(i) * 2 / 3) < 1e-5); assert.ok(Math.abs(g.attributes.lit.getX(i) - p.getX(i)) < 1e-5 && Math.abs(g.attributes.lit.getY(i) - p.getZ(i)) < 1e-5); } } assert.ok(n > 60);
  const cut = above([tri], 1).attributes.position; for (let i = 0; i < cut.count; i++) assert.ok(cut.getY(i) > 0.999); assert.ok(cut.count >= 3);
});
