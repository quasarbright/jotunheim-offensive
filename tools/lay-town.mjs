// Sets out the town, and writes src/town-plan.js. Houses go in blocks along the streets, so that a run along any wall ends in the open or carries on along the next one.
//   node tools/lay-town.mjs 9          writes the town from seed 14
//   node tools/lay-town.mjs 9 --look   only says how good it is
// Afterwards it runs along every wall with the real player, and takes out the trees and pillars that end a run.
import fs from 'node:fs';
import { V, rng } from '../src/math.js';
import { prism } from '../src/world.js';
import { STREETS, SQUARE, WALL_THICK, RINGSTONES, CLEARING, toLine, offStreet, inValley, offWood, offIce, offGraves } from '../src/layout.js';

const foot = (c, grow = 0) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [c.x + c.ax.x * u * (c.w / 2 + grow) + c.az.x * v * (c.d / 2 + grow), c.z + c.ax.z * u * (c.w / 2 + grow) + c.az.z * v * (c.d / 2 + grow)]);
function overlap(a, b, gap) { // do two footprints come closer than `gap`?
  if (Math.hypot(a.x - b.x, a.z - b.z) > Math.hypot(a.w, a.d) / 2 + Math.hypot(b.w, b.d) / 2 + gap) return false;
  const A = foot(a, gap), B = foot(b);
  for (const n of [a.ax, a.az, b.ax, b.az]) { const p = (q) => q.map(([x, z]) => x * n.x + z * n.z), P = p(A), Q = p(B); if (Math.max(...P) < Math.min(...Q) || Math.max(...Q) < Math.min(...P)) return false; }
  return true;
}

const FRONT = 1.3; // how far the houses' fronts stand back from the street's edge. Every row along a street shares this line, so a wall run carries on from house to house.
const AHEAD = 10; // how far past the end of a wall the way is kept open
const SIDE = 8; // between neighbors in a row: room to swing and fly through, and short enough to leap from one wall to the next
const LANE = 10.5; // the back lanes and the alleys between blocks: a giant fits, and a run out of a gap doesn't end on the wall across
const RAMPART = 9; // open ground between the outermost houses and the great wall
function layTown(seed) {
  const rand = rng(seed), pick = (a, b) => a + (b - a) * rand(), houses = [], extras = [], pines = [];
  const free = (c, gap = 1, graves = false, wall = RAMPART) => {
    const e = foot(c), pts = [...e, ...e.flatMap((p, i) => [0.25, 0.5, 0.75].map((k) => [p[0] + (e[(i + 1) % 4][0] - p[0]) * k, p[1] + (e[(i + 1) % 4][1] - p[1]) * k])), [c.x, c.z]];
    return pts.every(([x, z]) => inValley(x, z) > WALL_THICK / 2 + wall && offStreet(x, z) > FRONT - 0.25 && offIce(x, z) > 1.5 && (graves || offGraves(x, z) > 0.5)) && ![...houses, ...extras].some((o) => overlap(c, o, gap)) && !pines.some((o) => overlap(c, o, 0.5));
  };
  const add = (o, list = houses) => { const c = prism({ tint: rand(), ...o }); list.push(c); return c; };

  pines.push(prism({ kind: 'pine', x: -15, z: -54, w: 8.6, d: 8.6, y0: 3, y1: 4.6, roof: 27, taper: true, tint: 0, h: 32 }));
  // The great hall at the head of the main street: a longhouse with a tower of stacked roofs in its middle. A log watchtower with
  // a fire on top stands at each corner of the square, and tall runestones along its edge.
  [[34, 0, 9.5, 9.5], [10.6, 9.5, 21, 8], [7, 21, 29, 6.5], [4, 29, 35.5, 12.5]].forEach(([w, y0, y1, roof], i) => add({ kind: 'stave', tier: i, x: 1, z: -38, w, d: i ? w : 15, y0, y1, roof, taper: i > 0 }, i ? extras : houses));
  for (const [x, z] of [[-35.5, 39.5], [35.5, 39.5], [-41, -20], [45, -18]]) add({ kind: 'beacon', x, z, w: 6.4, d: 6.4, y1: 30 });
  for (const [x, z, yaw] of [[-12.5, -23, 0.25], [13.5, -23.5, -0.2], [-22, 29, -0.5], [22, 29.5, 0.55]]) add({ kind: 'stone', x, z, yaw, w: 3.4, d: 1.3, y1: 7.6 }, extras);
  // Two towers higher than the great wall, one each side of the main street, near enough to swing from one to the other. Mike: "let's add one or two larger towers".
  // Their walls are smooth all the way up. The log one has a flat top with a fire on it, the plank one a ledge halfway and a spire.
  const towers = [add({ kind: 'beacon', big: true, x: 36, z: 62, w: 12, d: 12, y1: 58 }), add({ kind: 'spire', tier: 0, x: -38, z: 62, w: 15, d: 15, y1: 36 })]; add({ kind: 'spire', tier: 1, x: -38, z: 62, w: 9.5, d: 9.5, y0: 36, y1: 52, roof: 13, taper: true }, extras);
  // A tall storehouse with a long flat side to the main street, and the boat shed facing it.
  const stores = [add({ kind: 'store', x: -20.8, z: 94, yaw: Math.PI / 2, w: 36, d: 15, y1: 23, roof: 8 }), add({ kind: 'store', x: 21.3, z: 116, yaw: Math.PI / 2, w: 26, d: 16, y1: 15, roof: 9 })];
  // Two carved gateways stand over the main street, high enough for a giant to walk under. Their posts stand in line with the houses.
  for (const z of [70, 135]) { for (const k of [-1, 1]) add({ kind: 'pillar', x: k * 14.5, z, yaw: k * Math.PI / 2, w: 2.4, d: 2.4, y1: 35 }, extras); add({ kind: 'lintel', x: 0, z, w: 35, d: 1.8, y0: 30.6, y1: 32.6 }, extras); }
  // The harbor: longships locked in the ice with their sails furled, jetties, a tall beacon at the shore and two bergs.
  for (const [x, z, yaw] of [[84, 82, 0.45], [150, 96, 1.25], [137, 134, -0.5], [104, 146, 0.95]]) {
    const c = add({ kind: 'ship', iced: true, x, z, yaw, w: 26, d: 6, y1: 4.4 }, extras); add({ kind: 'mast', x, z, yaw, w: 1.3, d: 1.3, y1: 36 }, extras); add({ kind: 'yard', x, z, yaw: c.yaw + Math.PI / 2, w: 24, d: 1.5, y0: 28.8, y1: 30.6 }, extras);
  }
  for (const [x, z, yaw, w] of [[72, 107, 0, 28], [150, 70, Math.PI / 2, 20], [84, 149, 0.9, 20]]) add({ kind: 'jetty', x, z, yaw, w, d: 4.6, y0: 0.8, y1: 1.5 }, extras);
  add({ kind: 'beacon', x: 60, z: 76, yaw: 0.3, w: 6.4, d: 6.4, y1: 36 }); add({ kind: 'berg', x: 126, z: 118, yaw: 0.5, w: 9, d: 8, y1: 4, roof: 11, taper: true }, extras); add({ kind: 'berg', x: 121, z: 156, yaw: 1.1, w: 9, d: 8, y1: 3, roof: 9, taper: true }, extras);
  // The burial ground: mounds you can run up, and a ring of standing stones round a fire.
  for (const [x, z, yaw, w, h] of [[-90, -92, 0.3, 24, 7.5], [-56, -39, 0.75, 19, 6.5], [-88, -18, -0.15, 19, 5.5]]) add({ kind: 'mound', x, z, yaw, w, d: w * 0.86, y1: 0.4, roof: h, taper: true }, extras);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + 0.3, h = [15, 11, 13, 10, 16, 12, 10, 14, 11][i]; add({ kind: 'menhir', x: RINGSTONES.x + Math.cos(a) * RINGSTONES.r, z: RINGSTONES.z + Math.sin(a) * RINGSTONES.r, yaw: Math.PI / 2 - a, w: 3.6, d: 2, y1: h }, extras); }

  // Every wall is a way to run. Nothing may stand facing her within `AHEAD` meters of where one ends: the way on has to be open, or a wall she's already in line with, or one turned so little that the run flows along it.
  let ahead = AHEAD; const ways4 = [], sides = (c) => [[c.ax, c.az, c.w, c.d], [c.az, c.ax, c.d, c.w]].flatMap(([u, v, l, d]) => [1, -1].flatMap((k) => [1, -1].map((e) => ({ x: c.x + u.x * e * l / 2 + v.x * k * (d / 2 + 0.7), z: c.z + u.z * e * l / 2 + v.z * k * (d / 2 + 0.7), dx: u.x * e, dz: u.z * e }))));
  const faces = (w, c) => { // does this run end at a side of `c` that faces it?
    const px = w.x - c.x, pz = w.z - c.z, a = px * c.ax.x + pz * c.ax.z, b = px * c.az.x + pz * c.az.z, da = w.dx * c.ax.x + w.dz * c.ax.z, db = w.dx * c.az.x + w.dz * c.az.z; let t0 = 0, t1 = ahead, flat = 0;
    for (const [p, d, h] of [[a, da, c.w / 2 + 0.3], [b, db, c.d / 2 + 0.3]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(p) > h) return false; continue; } const n = (-Math.sign(d) * h - p) / d, f = (Math.sign(d) * h - p) / d; if (n > t0) { t0 = n; flat = Math.abs(d); } t1 = Math.min(t1, f); if (t0 > t1) return false; }
    return flat === 0 ? true : flat > 0.45;
  };
  const solids = () => [...houses, ...extras].filter((c) => !c.y0 && !((c.kind === 'stave' || c.kind === 'spire') && c.tier)), flows = (c, own = true) => !ways4.some((w) => faces(w, c)) && !(own && sides(c).some((w) => solids().some((o) => faces(w, o))));
  const wall = (c) => { ways4.push(...sides(c)); };
  // Where a row can stand: a straight front along `line` from `s` meters down it, `l` long, on one side. It touches the houses' line and never crosses it.
  const ways = STREETS.map(([half, p]) => { const far = [0]; for (let i = 1; i < p.length; i++) far.push(far[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); const at = (s) => { let i = 1; while (i < p.length - 1 && far[i] < s) i++; const t = (s - far[i - 1]) / (far[i] - far[i - 1]); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t]; }; return { half, at, long: far.at(-1) }; });
  const front = ({ half, at }, side, s, l) => {
    const a = at(s), b = at(s + l), n = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / n, uz = (b[1] - a[1]) / n, nx = -uz * side, nz = ux * side; let out = 0; for (let k = 0; k <= 8; k++) { const q = at(s + l * k / 8); out = Math.max(out, (q[0] - a[0]) * nx + (q[1] - a[1]) * nz); }
    return { x: a[0] + nx * (half + FRONT + out), z: a[1] + nz * (half + FRONT + out), ux, uz, nx, nz, l: n };
  };
  // One row of a block: houses side by side with their fronts in one line and their backs in another, `back` meters behind the block's front. Roofs, heights and widths are where they differ.
  // Behind each other the gaps line up, so they lead straight through the block: `cuts` is where the first row has its houses.
  const lots = [], row = (f, back, deep, list, cuts = []) => {
    const lot = [...cuts], made = []; let u = 0;
    if (!lot.length) while (u < f.l - 1) {
      let w = rand() < 0.7 ? pick(18, 28) : pick(11, 15); const rest = f.l - u; if (rest < 10) break; if (rest - w - SIDE < 10) { if (rest <= 30) w = rest; else if (rest < 20 + SIDE) w = 28; else w = (rest - SIDE) / 2; }
      lot.push([u, w]); u += w + SIDE;
    }
    for (const [u, w] of lot) {
      const m = u + w / 2, o = back + deep / 2, tall = rand() < 0.3, along = Math.atan2(-f.uz, f.ux), eave = w > Math.max(15, deep);
      made.push({ kind: 'hall', x: f.x + f.ux * m + f.nx * o, z: f.z + f.uz * m + f.nz * o, yaw: eave ? along : along + Math.PI / 2, w: eave ? w : deep, d: eave ? deep : w, y1: tall ? pick(14, 18) : pick(8.5, 12), roof: Math.min(eave ? deep : w, 15) * pick(0.62, 0.8), tint: rand() });
    }
    const all = made.map((c) => prism(c)).filter((c) => free(c, list) && flows(c)); if (!all.length || (!cuts.length && all.length < made.length)) return false;
    houses.push(...all); all.forEach(wall); lots.push({ f, back, deep, l: f.l, cuts: lot }); if (!cuts.length) cuts.push(...lot); return true;
  };
  const depth = () => pick(11.5, 15.5); let last = []; // the rows of the block next door, so back lanes run straight on
  const rows = (f, back, most, was = [], cuts = []) => { for (let n = 0; n < most; n++) { let deep = 0, ok = false; for (const d of [last[n + 1], depth(), 13, 10.5].filter(Boolean)) if (row(f, back, deep = d, SIDE - 0.5, cuts)) { ok = true; break; } if (!ok) break; was.push(deep); back += deep + LANE; } last = was; };

  // Longships hauled up for the winter, their masts and yards reaching over the streets, then more watch fires and carved pillars.
  // Each stands in line with the houses, at the free spot nearest to where it is wanted.
  const beside = (x, z, l, d, make) => {
    let best = null, low = 1e9; for (const w of ways) for (const side of [1, -1]) for (let s = 1; s < w.long - l - 1; s += 2) { { const m = w.at(s + l / 2); if (Math.hypot(m[0] - x, m[1] - z) > Math.min(low, 34) + w.half + 6) continue; } const f = front(w, side, s, l), cx = f.x + f.ux * f.l / 2 + f.nx * d / 2, cz = f.z + f.uz * f.l / 2 + f.nz * d / 2, far = Math.hypot(cx - x, cz - z); if (far >= low || far > 34) continue; const c = prism(make(cx, cz, Math.atan2(-f.uz, f.ux))); if (free(c, 1.2) && flows(c, l > 20)) { low = far; best = c; } }
    return best;
  };
  for (const [x, z] of [[-62, 32], [78, 10], [62, -92]]) {
    const c = beside(x, z, 26, 6, (x, z, yaw) => ({ kind: 'ship', x, z, yaw, w: 26, d: 6, y1: 4.4, tint: rand() })); if (!c) continue; extras.push(c); wall(c);
    add({ kind: 'mast', x: c.x, z: c.z, yaw: c.yaw, w: 1.3, d: 1.3, y1: 36 }, extras); add({ kind: 'yard', x: c.x, z: c.z, yaw: c.yaw + Math.PI / 2, w: 24, d: 1.5, y0: 28.8, y1: 30.6 }, extras);
  }
  for (const [x, z] of [[-84, -82], [148, 0], [-128, 84]]) { const c = beside(x, z, 5.6, 5.6, (x, z, yaw) => ({ kind: 'beacon', x, z, yaw, w: 5.6, d: 5.6, y1: 32, tint: rand() })); if (c) houses.push(c); }
  add({ kind: 'pillar', x: CLEARING.x, z: CLEARING.z, yaw: 0.6, w: 3, d: 3, y1: 25 }, extras);

  // Blocks of houses along both sides of every street: a front row, then more behind it across a back lane, all ending at the same alleys.
  for (const c of [...stores, ...towers, houses[0]]) wall(c);
  for (const c of stores) rows({ x: Math.sign(c.x) * 13.3, z: c.z - c.w / 2, ux: 0, uz: 1, nx: Math.sign(c.x), nz: 0, l: c.w }, c.d + LANE, 1); let cabins = 0;
  const blocks = (lengths) => { for (const w of ways) for (const side of [1, -1]) for (let s = 2; s < w.long - 11;) {
    let done = 0; for (const l of lengths()) {
      if (s + l > w.long) continue; const f = front(w, side, s, l), mid = [f.x + f.ux * f.l / 2 + f.nx * 8, f.z + f.uz * f.l / 2 + f.nz * 8], woods = offWood(...mid); if (woods < 6 && (l > 13 || cabins >= 2 || woods > -8)) continue;
      let deep = 0; const cuts = []; if (![last[0], depth(), 13].some((d) => d && row(f, 0, deep = d, SIDE - 0.5, cuts))) continue; if (woods < 6) cabins++;
      rows(f, deep + LANE, 2, [deep], cuts); done = l; break;
    }
    if (!done) last = []; s += done ? done + (rand() < 0.5 ? LANE : SIDE) : 1.5;
  } };
  blocks(() => [pick(50, 62), 44, 36, 28, 20, 13]);
  // Then more wherever they still fit: beside a row, in line with it, or behind it across a lane.
  ahead = AHEAD * 0.8;
  for (let k = 0; k < lots.length; k++) for (const [du, dn] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const gap of dn ? [LANE] : [SIDE, LANE]) for (const l of dn ? [0] : [28, 20, 15, 12]) {
    const o = lots[k], w = dn ? o.l : l, off = (o.l + w) / 2 + gap, u = o.l / 2 + du * off - w / 2; let ok = false;
    for (const deep of dn ? [o.deep, 13, 10.5] : [o.deep]) { const back = dn > 0 ? o.back + o.deep + gap : dn < 0 ? o.back - gap - deep : o.back, f = { ...o.f, x: o.f.x + o.f.ux * u, z: o.f.z + o.f.uz * u, l: w }; if (offWood(f.x + f.ux * w / 2 + f.nx * (back + deep / 2), f.z + f.uz * w / 2 + f.nz * (back + deep / 2)) > 6 && row(f, back, deep, SIDE - 0.5, dn ? [...o.cuts] : [])) { ok = true; break; } }
    if (ok) break;
  }
  ahead = AHEAD;
  // Carved pillars in the alleys, in line with the fronts.
  for (const [x, z] of [[-20, -128], [92, -84], [112, 22], [-108, 0], [100, 118], [-66, -100], [-60, 150], [-48, -58], [60, -62]]) { const c = beside(x, z, 2.2, 2.2, (x, z, yaw) => ({ kind: 'pillar', x, z, yaw, w: 2.2, d: 2.2, y1: 27, tint: rand() })); if (c) extras.push(c); }

  // Most halls have a little roofed smoke hole on the ridge.
  for (const h of [...houses]) if ((h.kind === 'hall' || h.kind === 'store') && rand() < 0.7) { const u = h.w * pick(-0.25, 0.25), top = h.y1 + h.roof; add({ kind: 'vent', x: h.x + h.ax.x * u, z: h.z + h.ax.z * u, yaw: h.yaw, w: 2.8, d: 2, y0: top - 1.4, y1: top + 1, roof: 1 }, extras); }
  // Pines fill the gaps: tall ones to hook, right up to the street in places.
  const pine = (x, z, h, graves) => { const c = prism({ kind: 'pine', x, z, yaw: rand() * 1.5, w: h * 0.27, d: h * 0.27, y0: h * 0.12, y1: h * 0.16, roof: h * 0.84, taper: true, tint: rand(), h }); if (inValley(x, z) > 9 && !ways4.some((w) => faces(w, c)) && free(c, 1.5, graves, 4)) pines.push(c); };
  for (let i = 0, n = 0; i < 900 && n < 17; i++) { const x = pick(-116, -36), z = pick(-116, -4), d = offGraves(x, z), was = pines.length; if (d < -1 && d > -9 && Math.hypot(x - RINGSTONES.x, z - RINGSTONES.z) > RINGSTONES.r + 7) { pine(x, z, pick(22, 32), true); n += pines.length - was; } }
  for (let i = 0, top = pines.length + 52; i < 3000 && pines.length < top; i++) { const x = pick(-172, -44), z = pick(62, 208); if (offWood(x, z) < -1 && Math.hypot(x - CLEARING.x, z - CLEARING.z) > CLEARING.r && !pines.some((o) => Math.hypot(o.x - x, o.z - z) < 8.5)) pine(x, z, pick(21, 35)); }
  for (let i = 0; i < 5000 && pines.length < 158; i++) pine(pick(-178, 178), pick(-200, 205), i < 1500 ? pick(20, 31) : pick(13, 20));
  // Tall carved pillars inside the square, so you can hook your way in from any street.
  for (const [x, z] of [[-17, 24], [17, 24], [-29, -6], [30, -5]]) add({ kind: 'pillar', x, z, w: 2.4, d: 2.4, y1: 30 }, extras);
  return { houses, extras, pines };
}

const seed = +process.argv[2], town = layTown(seed); if (process.argv.includes('--count')) { const H = town.houses.filter((h) => h.kind === 'hall'); console.log(seed, 'houses', H.length, 'ground', Math.round(H.reduce((a, h) => a + h.w * h.d, 0)), 'trees', town.pines.length); process.exit(); }
const keys = ['kind', 'x', 'z', 'yaw', 'w', 'd', 'y0', 'y1', 'roof', 'taper', 'tint', 'h', 'tier', 'iced', 'big'], round = (v) => (typeof v === 'number' ? +v.toFixed(3) : v), given = (c) => Object.fromEntries(keys.filter((k) => c[k] !== undefined && c[k] !== false && !(c[k] === 0 && /yaw|y0|roof/.test(k))).map((k) => [k, round(c[k])]));
const { buildCity } = await import('../src/city.js'), { runs, count, soon } = await import('./wall-runs.mjs'), house = (l) => l.filter((r) => r.kind !== 'wall');
let list = [], out = 0; for (let n = 0; n < 3; n++) {
  list = runs(buildCity(town), [3, 6]); const bad = new Set(list.filter((r) => soon(r) && r.hit && (r.hit.kind === 'pine' || r.hit.kind === 'pillar' && Math.abs(r.hit.y1 - 27) < 0.1)).map((r) => r.hit)); if (!bad.size) break;
  out += bad.size; for (const k of ['pines', 'extras']) town[k] = town[k].filter((c) => !bad.has(c));
}
const H = town.houses.filter((h) => h.kind === 'hall'); console.log(seed, 'houses', H.length, 'ground', Math.round(H.reduce((a, h) => a + h.w * h.d, 0)), 'trees', town.pines.length, 'taken out', out, 'house walls', JSON.stringify(count(house(list))), 'all', count(list).share);
if (!process.argv.includes('--look')) fs.writeFileSync(new URL('../src/town-plan.js', import.meta.url), `// Where everything in the town stands. Written by tools/lay-town.mjs ${seed}: change that, not this.\nexport const PLAN = {\n${['houses', 'extras', 'pines'].map((k) => `  ${k}: [\n${town[k].map((c) => '    ' + JSON.stringify(given(c)).replace(/"(\w+)":/g, '$1:').replace(/"/g, "'") + ',\n').join('')}  ],\n`).join('')}};\n`);
