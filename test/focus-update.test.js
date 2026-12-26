// Wall runs without a limit, vaults over roof edges, the swing while she hangs, runes that come back in the air, and the names in the kill report.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { V, fresh, run, has } from './help.js';
import { World, prism } from '../src/world.js';
import { BURST, RUNWALL as R } from '../src/config.js';
import { gradeKill } from '../src/game.js';
import { bonusLines } from '../src/hud.js';
import { Clock } from '../src/clock.js';
import { Input } from '../src/input.js';

const DEG = Math.PI / 180;
const place = (shapes, at, vel) => { const g = fresh(at), p = g.player; p.world = new World(shapes.map(prism)); p.world.giants = []; g.spawning = false; p.reset(at); p.grounded = false; p.vel.copy(vel); p.lastVel.copy(vel); return g; };
const hook = (p, target, max = target.distanceTo(p.pos)) => Object.assign(p.hooks[0], { state: 'attached', target, normal: V(0, 0, 1), giant: null, drift: V(), max, current: max });
const along = (v, up, tow) => { const g = place([{ x: 0, z: -5, w: 4000, d: 10, y1: 900 }], V(-1900, 300, 0.7), V(v, 1, 0)), p = g.player, look = V(Math.cos(up * DEG), Math.sin(up * DEG), -0.05).normalize(); run(g, 25, () => ({ y: 1, look })); assert.ok(p.wallRun, 'on the wall'); if (tow) hook(p, p.pos.clone().add(V(...tow)).setZ(0)); return { g, p, look }; };

// Mike: "nah just let her keep going up".
test('Looking up, a wall run keeps going up for as long as the wall does, at the same speed', () => {
  for (const v of [30, 60]) { const { g, p, look } = along(v, 70), y = p.pos.y, s = p.speed; run(g, 200, () => ({ y: 1, look })); assert.ok(p.wallRun, 'still on it'); assert.ok(p.pos.y - y > s * 4 * 0.8, `${v}: ${p.pos.y - y} m up in 4 s`); assert.ok(Math.abs(p.speed - s) < s * 0.12, `${s} to ${p.speed}`); }
});
// Mike: "a hook reel should also be able to pull you up on wallrun", "and down".
test('A reeling hook pulls a wall run up or down its way, and one level with her only along', () => {
  const end = (tow) => { const { g, p, look } = along(35, 0, tow), y = p.pos.y; run(g, 30, () => ({ y: 1, look, hooks: [true], reel: true })); assert.ok(p.wallRun); return p.pos.y - y; };
  assert.ok(end([60, 40, 0]) > 4); assert.ok(end([60, -40, 0]) < -4); assert.ok(Math.abs(end([80, 3, 0])) < 3);
});
// Mike: "reel should generally have influence on wallrun".
test('A reeling hook behind a wall run slows her and then runs her back, and one ahead speeds her up', () => {
  const go = (tow, n) => { const { g, p, look } = along(30, 0, tow), v = p.speed, way = Math.sign(p.vel.x); let on = 0; run(g, n, () => { if (p.wallRun) on++; return { y: 1, look, hooks: [true], reel: true }; }); return { v, now: p.vel.x * way, on: on / n }; };
  const slow = go([-60, 0, 0], 75), back = go([-60, 0, 0], 170), fast = go([90, 0, 0], 40); assert.ok(slow.now > 5 && slow.now < slow.v - 8, `${slow.now}`); assert.ok(back.now < -5 && back.on > 0.95, `${back.now} ${back.on}`); assert.ok(fast.now >= fast.v, `${fast.now}`);
});
// Mike: "neutral focus jump should not go with the camera, it should go normal and for a wall, a little up".
test('A Focus Jump with no key held ignores the camera: straight off a wall and a little up, and straight up off the ground', () => {
  for (const look of [V(1, 0, 0), V(0, 0.8, 0.6), V(0, 0, -1)]) {
    const g = place([{ x: 0, z: -5, w: 400, d: 10, y1: 300 }], V(0, 100, 3), V(0, 0, -30)), p = g.player; let done = null; run(g, 40, () => { if (p.flip && !done) done = p.vel.clone().normalize(); return { look: done || p.slammed ? look : V(0, 0, -1), jumpPressed: !!p.slammed && !done }; });
    assert.ok(done && done.z > 0.92 && done.y > 0.25 && done.y < 0.4 && Math.abs(done.x) < 0.02, `${done && done.toArray()}`);
  }
});
// Mike: "I aim right at a guy's neck, and then when I jump off, I end up going way above it".
test('A Focus Jump off a wall with the crosshair on a neck passes within reach of it, with W or with no key', () => {
  for (const y of [0, 1]) for (const v of [30, 50]) for (const high of [8, 14, 25]) for (const far of [15, 30, 60]) {
    const g = place([{ x: 0, z: -5, w: 400, d: 10, y1: 200 }, { x: 0, z: 0, w: 900, d: 900, y0: -1, y1: 0 }], V(0, high, 3), V(0, 1, -v)), p = g.player, t = g.addGiant(V(3, 0, far), 0); g.world.giants = p.world.giants = g.giants; t.tick = () => {}; let slam = false, jumped = false, near = 99;
    run(g, 170, () => { const n = t.point('neckSpot'); slam ||= !!p.slammed; const eye = p.pos.clone().add(V(0.8, 0.9, slam ? -4 : 4)), look = slam ? n.clone().sub(eye).normalize() : V(0, 0, -1), jump = !!p.slammed && !jumped && p.slammed.t > 0.2; jumped ||= jump; if (jumped) near = Math.min(near, n.distanceTo(p.pos)); return { look, eye, y: slam ? y : 1, jumpPressed: jump }; });
    assert.ok(near < (v < 40 && far > 50 ? 3 : 2.4), `${y ? 'W' : 'no key'}, ${v} m/s from ${high} m up, ${far} m away: ${near.toFixed(1)} m`);
  }
});
const over = (dy, v = 30, shapes = [{ x: 0, z: 0, w: 20, d: 20, y1: 10 }]) => { const g = place(shapes, V(-18, 10 + dy, 0), V(v, 2, 0)), p = g.player, log = run(g, 24, () => ({ y: 1, look: V(1, 0, 0) })); return { p, log }; };
test('Clipping a roof’s edge she vaults it with a hand and keeps her speed, and a ledge with more wall behind it stays a wall', () => {
  for (const dy of [0.7, 0.2, -0.2]) for (const v of [16, 30, 60]) { const { p, log } = over(dy, v); assert.equal(log.filter((e) => e.type === 'vault').length, 1, `${dy} at ${v}`); assert.ok(Math.max(p.speedXZ, p.runSpeed) > v * 0.9 && p.pos.x > -11, `${dy}: ${v} to ${p.speedXZ}`); }
  assert.ok(!has(over(3).log, 'vault')); assert.ok(!has(over(-4).log, 'vault')); assert.ok(!has(over(0.2, 30, [{ x: 0, z: 0, w: 20, d: 20, y1: 10 }, { x: 1, z: 0, w: 18, d: 20, y0: 10, y1: 20 }]).log, 'vault'));
});
const beam = () => { const g = place([{ x: 0, z: 0, w: 1, d: 1, y0: 30, y1: 31 }, { x: 0, z: 0, w: 900, d: 900, y0: -1, y1: 0 }], V(0, 26, 0.2), V()), p = g.player; hook(p, V(0, 30, 0), 5).normal = V(0, -1, 0); return { g, p }; };
test('Hanging fully reeled in, D and A swing her, W and S too, it dies down when she stops, and letting go throws her', () => {
  for (const [keys, axis] of [[{ x: 1 }, 'x'], [{ y: 1 }, 'z']]) {
    const { g, p } = beam(), at = () => Math.abs(p.pos[axis] - p.hooks[0].target[axis]); run(g, 100, () => ({ reel: true, hooks: [true] })); assert.ok(p.hang, 'hanging'); let far = 0; run(g, 200, () => { far = Math.max(far, at()); return { reel: true, hooks: [true], ...keys }; }); assert.ok(far > 0.6 && far < 2.5, `${axis}: ${far}`);
    run(g, 400, () => ({ reel: true, hooks: [true] })); let still = 0; run(g, 60, () => { still = Math.max(still, at()); return { reel: true, hooks: [true] }; }); assert.ok(still < 0.35, `settled at ${still}`);
  }
  const { g, p } = beam(); let gone = false; run(g, 400, (i) => { gone ||= i > 200 && p.sway && p.sway.v.x > 2.5; return gone ? {} : { reel: true, hooks: [true], x: i > 100 ? 1 : 0 }; }).length; assert.ok(gone);
});
// Mike: "you shouldn't gain runes when you are charging an attack", and in the air "slower than the ground".
test('Runes come back by themselves, fastest on a wall and slowest in the air, never while a slash is held, and never fast enough to stay up', () => {
  const ground = [{ x: 0, z: 0, w: 900, d: 900, y0: -1, y1: 0 }], back = (y, slash) => { const g = place(ground, V(0, y, 0), V()), p = g.player; run(g, 90, () => ({ slash })); p.tank = 0; run(g, 100, () => ({ slash })); return p.tank / BURST.cost; };
  assert.ok(Math.abs(back(900, false) - 0.5) < 0.03, `${back(900, false)}`); assert.ok(Math.abs(back(1.05, false) - 2 / 1.5) < 0.05, `${back(1.05, false)}`); assert.equal(back(900, true), 0); assert.equal(back(1.05, true), 0); assert.ok(BURST.refill.wall > BURST.refill.ground);
  const g = place(ground, V(0, 120, 0), V()), p = g.player; let i = 0; for (; i < 3000 && !p.grounded; i++) run(g, 1, () => ({ vertical: p.tank >= BURST.cost && p.vel.y < -12 && i % 3 === 0 ? 1 : 0 })); assert.ok(i < 2500, 'she comes down');
});
test('Every bonus a kill can pay has a name in the kill report', () => {
  const g = gradeKill({ speed: 60, kept: 1, knee: false, move: 'dash' }); const all = Object.fromEntries([...Object.keys(g.bonuses), 'jump', 'followup'].map((k) => [k, 500])); for (const [name] of bonusLines(all, 60)) assert.ok(name, JSON.stringify(all));
  const names = bonusLines({ dash: 300, jump: 200, followup: 100, far: 90 }).map(([n]) => n); assert.deepEqual(names, ['Burst', 'Focus Jump', 'Focus Follow-Up']);
  const used = fs.readFileSync(new URL('../src/scenes.js', import.meta.url), 'utf8').match(/bonuses: \{[^}]*\}/g) || []; for (const b of used) for (const [, k] of b.matchAll(/(\w+):\s*[\d(]/g)) assert.ok(bonusLines({ [k]: 500 }, 40)[0][0], k);
});
test('Parked slow motion waits, and comes back for what was left', () => {
  const c = new Clock(); c.slow(1, 0.4, 0.3); c.advance(0.1, 0, () => {}); const left = c.slowed; c.park(); assert.equal(c.pace, 1); for (let i = 0; i < 30; i++) c.advance(0.02, 0, () => {}); c.resume(); assert.equal(c.slowed, left); assert.ok(c.pace < 0.5); c.hurry(); c.resume(); assert.equal(c.pace, 1);
});
// After Esc the browser won't give the mouse till the next press, and the game goes on without it.
test('While the mouse isn’t held yet after Esc, it still turns her', () => {
  const heard = {}; globalThis.document ??= { pointerLockElement: null, addEventListener() {} }; const was = globalThis.addEventListener; globalThis.addEventListener = (t, f) => (heard[t] ||= []).push(f); const input = new Input({}); globalThis.addEventListener = was; input.active = true; const move = () => { heard.mousemove.forEach((f) => f({ movementX: 9, movementY: 0, buttons: 0, timeStamp: 1 })); return input.turn()[0]; };
  assert.equal(move(), 0); input.loose = true; assert.equal(move(), 9);
});
