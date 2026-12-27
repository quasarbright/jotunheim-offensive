import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, charge, city } from './help.js';
import { World } from '../src/world.js';
import { plainWall } from '../src/wallrun.js';
import { CHAIN, BURST } from '../src/config.js';
import { Hud } from '../src/hud.js';

// Going where you look: wall runs that bend, big flips through the crosshair, and one press of any key after a kill.
const w = plainWall(city), into = w.out.clone().negate(), D = Math.PI / 180;
const tilt = (d, deg, off = 0.05) => d.clone().multiplyScalar(Math.cos(deg * D)).setY(Math.sin(deg * D)).addScaledVector(w.out, -off).normalize();
const at = (out, along, y) => w.foot.clone().addScaledVector(w.out, out).addScaledVector(w.along, along).setY(y);
function wallrun(deg, { v = 30, y = deg < 0 ? 17 : 8, ticks = 45 } = {}) { const g = fresh(at(0.7, 2, y)), p = g.player; g.spawning = false; p.grounded = false; p.vel.copy(w.along).multiplyScalar(v).setY(1); p.lastVel.copy(p.vel); let on = 0, low = 99; run(g, ticks, () => { if (p.wallRun) { on++; low = Math.min(low, p.speed); } return { look: tilt(w.along, deg), y: 1 }; }); return { rise: p.pos.y - y, on, low }; }

test('Running on a wall, looking up bends her up it and looking down bends her down, up at three quarters of her speed at the least, and looking about level changes nothing', () => {
  const level = wallrun(0), up = wallrun(35), steep = wallrun(60), down = wallrun(-35); assert.ok(level.on > 20);
  assert.ok(up.rise > level.rise + 5, `${up.rise} against ${level.rise}`); assert.ok(steep.rise > up.rise + 3, `${steep.rise}`); assert.ok(down.rise < level.rise - 4, `${down.rise}`);
  for (const deg of [-8, 8]) assert.ok(Math.abs(wallrun(deg).rise - level.rise) < 0.2, `${deg}`); assert.ok(down.low > 26, `${down.low}`); for (const r of [up, steep]) assert.ok(r.low > 30 * 0.74, `${r.low}`);
});
test('Climbing a wall and looking along it turns the climb into a run that way, and looking up keeps her climbing', () => {
  const go = (side, deg) => { const g = fresh(at(4, 14, 6)), p = g.player; g.spawning = false; p.grounded = false; p.vel.copy(into).multiplyScalar(18).setY(18); let t = 0, kind = ''; run(g, 60, () => { if (p.wallRun) { t++; kind = p.wallRun.kind; } const l = into.clone().multiplyScalar(Math.cos(side * D)).addScaledVector(w.along, Math.sin(side * D)); return { look: t > 8 ? tilt(l, deg, 0) : into.clone(), y: 1 }; }); return { kind, v: p.vel.dot(w.along) }; };
  for (const side of [80, -80]) { const r = go(side, 0); assert.equal(r.kind, 'side'); assert.ok(r.v * side > 0); } assert.equal(go(0, 70).kind, 'up'); assert.equal(go(20, 30).kind, 'up');
});
test('The big flip off a wall goes through the crosshair, and near a neck it passes beside it, close enough to cut, from below, level and above', () => {
  for (const y of [6, 13, 21]) for (const v of [30, 45, 60]) for (const along of [2, 14, 26]) {
    const g = fresh(at(10, 14, y)), p = g.player; g.spawning = false; p.world = new World(city.world.convexes.filter((c) => c.min.clone().add(c.max).multiplyScalar(0.5).sub(w.foot).dot(w.out) < 4)); const t = g.addGiant(at(36, along, 0), 0); p.world.giants = g.giants; t.roam = () => {}; t.tryBite = t.tryAttack = () => false; p.vel.copy(into).multiplyScalar(v).setY(2); p.lastVel.copy(p.vel);
    let slam = 0, off = 0; const log = run(g, 160, () => { const n = t.point('neckSpot'), to = n.clone().sub(p.pos); if (p.slammed) slam++; if (p.flip) off = 1; return { look: slam ? to.clone().normalize() : into.clone(), y: 1, jumpPressed: slam === 20 && !!p.slammed, slash: !!off && to.length() > Math.max(3, p.speed * 0.09) }; });
    assert.ok(log.some((e) => e.type === 'kill'), `from ${y} m at ${v}, ${along}`);
  }
});
const after = (vel = V(6, -9, -30), y = 45) => { const g = fresh(V(0, y, 120)), t = g.addGiant(V(0, 0, -200), 0), p = g.player; p.grounded = false; p.vel.copy(vel); g.killGiant(t, 30, 1); g.events.length = 0; return { g, p }; };
const WAYS = { w: V(0, 0, -1), s: V(0, 0, 1), a: V(-1, 0, 0), d: V(1, 0, 0), up: V(0, 1, 0) }, press = (key) => (i) => (i ? {} : key === 'up' ? { vertical: 1 } : { taps: [key] });
test('Right after a kill one press of any direction sends her that way with all her speed plus a burst, once', () => {
  for (const [key, d] of Object.entries(WAYS)) {
    const { g, p } = after(), had = p.speed, log = run(g, 3, press(key)); assert.equal(log.filter((e) => e.type === 'burst').length, 1, key); const v = p.vel.clone().setY(p.vel.y + 0.8); assert.ok(v.clone().normalize().dot(d) > 0.99, `${key} ${v.toArray()}`); assert.ok(p.ownSpeed > had + (BURST.out[key] ?? BURST.out.level) - 4, `${key}: ${had} to ${p.ownSpeed}`);
    assert.ok(!run(g, 12, (i) => (i === 10 ? { taps: ['a'] } : {})).some((e) => e.type === 'burst'), 'the next one is a double tap again');
  }
});
test('A direction already held through a kill doesn’t fire by itself, and later a single press only steers', () => {
  const held = after(); assert.ok(!run(held.g, 60, () => ({ x: 1, y: 1 })).some((e) => e.type === 'burst')); assert.ok(!run(held.g, 5, press('d')).some((e) => e.type === 'burst'));
});
test('The press after a kill never sends her into the ground or through a wall', () => {
  for (const y of [2, 5, 12]) { const { g, p } = after(V(0, -4, -45), y); let low = 99; run(g, 60, (i) => { low = Math.min(low, p.pos.y); return i ? {} : { taps: ['w'], look: V(0, -1, -0.001).normalize() }; }); assert.ok(low > 0.5, `${low}`); }
  for (const v of [30, 60, 90]) { const g = fresh(at(3, 14, 6)), p = g.player, t = g.addGiant(V(0, 0, -200), 0); g.spawning = false; p.grounded = false; p.vel.copy(w.along).multiplyScalar(v); g.killGiant(t, 30, 1); const r = into.clone().cross(V(0, 1, 0)); let deep = 9; run(g, 25, (i) => { deep = Math.min(deep, p.pos.clone().sub(w.foot).dot(w.out)); return { look: r, taps: i ? [] : ['a'] }; }); assert.ok(deep > 0.1, `${v}: ${deep}`); }
});
test('A kill keeps its words on screen when a smaller cut lands with it, and the cut only adds its line', () => {
  const saved = globalThis.document, el = () => ({ className: '', classList: { contains: () => false }, style: {} }); globalThis.document = { getElementById: el };
  try { for (const type of ['eyes', 'knee', 'evade', 'sever', 'chip']) for (const up of [true, false]) {
    const said = [], hud = Object.create(Hud.prototype); Object.assign(hud, { report: up ? {} : null, effects: { killUp: up, also: (n, v) => said.push(['also', v]), hit: (k) => said.push(['hit', k]) } }); hud.react({ type, points: 30, both: false }, {}); assert.deepEqual(said, up ? [['also', 30]] : [['hit', type]], type);
  } const said = [], hud = Object.create(Hud.prototype); Object.assign(hud, { report: null, effects: { hit: (k, size, line) => said.push(k, line) } }); for (const downAs of [null, 'sit']) hud.react({ type: 'knee', points: 30, giant: { downAs } }, {}); assert.deepEqual(said, ['knee', 'Having second thoughts about standing  +30', 'knee', 'Sitting this one out  +30']);
  } finally { globalThis.document = saved; }
});
// Mike: "blue jumps should have the same short term charge thing".
test('A big flip off a wall or a hard landing leaves her charged like a kill does, so does running out of its time, and a stronger charge she has stays', () => {
  const jump = (wait, how = () => {}) => { const g = fresh(at(10, 14, 12)), p = g.player; g.spawning = false; p.vel.copy(into).multiplyScalar(40).setY(2); p.lastVel.copy(p.vel); let slam = 0, gone = 0; how(p); run(g, 110, () => { if (p.slammed) slam++; if (p.flip) gone++; if (gone === 10) how(p, true); return { look: slam ? w.out.clone() : into.clone(), jumpPressed: slam === wait && !!p.slammed, slash: gone > 40 && gone < 45 }; }); return { p, gone }; };
  let saved = false; const early = jump(10, (p, now) => { if (now) saved = p.focusSaved; }); assert.ok(early.gone && saved);
  let late = false; jump(48, (p, now) => { if (now) late = p.focusSaved; }); assert.ok(late);
  const g = fresh(at(10, 14, 12)), p = g.player; p.hotBlue = true; p.heat(); assert.ok(p.hotBlue && p.focusSaved); p.primed = true; p.charged = false; p.heat(); assert.ok(p.charged && !p.hot);
  const land = fresh(V(0, 25, 120)), q = land.player; land.spawning = false; q.grounded = false; q.vel.set(0, -38, -14); let down = 0, had = 0; run(land, 80, () => { if (q.landing) down++; if (q.flip) had = Math.max(had, q.focusSaved ? 2 : 0); return { jumpPressed: down === 6 }; }); assert.ok(had > 1, `${had}`);
});
