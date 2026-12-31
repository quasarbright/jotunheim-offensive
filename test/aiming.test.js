import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, charge, city } from './help.js';
import { World } from '../src/world.js';
import { plainWall } from '../src/wallrun.js';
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
test('A kill keeps its words on screen when a smaller cut lands with it, and the cut only adds its line', () => {
  const saved = globalThis.document, el = () => ({ className: '', classList: { contains: () => false }, style: {} }); globalThis.document = { getElementById: el };
  try { for (const type of ['eyes', 'knee', 'evade', 'sever', 'chip']) for (const up of [true, false]) {
    const said = [], hud = Object.create(Hud.prototype); Object.assign(hud, { report: up ? {} : null, effects: { killUp: up, also: (n, v) => said.push(['also', v]), hit: (k) => said.push(['hit', k]) } }); hud.react({ type, points: 30, both: false }, {}); assert.deepEqual(said, up ? [['also', 30]] : [['hit', type]], type);
  } const said = [], hud = Object.create(Hud.prototype); Object.assign(hud, { report: null, effects: { hit: (k, size, line) => said.push(k, line) } }); for (const downAs of [null, 'sit']) hud.react({ type: 'knee', points: 30, giant: { downAs } }, {}); assert.deepEqual(said, ['knee', 'Having second thoughts about standing  +30', 'knee', 'Sitting this one out  +30']);
  } finally { globalThis.document = saved; }
});
