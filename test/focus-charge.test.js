// Charging inside a Focus Jump's slow motion, the charge she's owed when it runs out, and a Focus Jump that leaves at the crosshair.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, has } from './help.js';
import { World, prism } from '../src/world.js';

const place = (shapes, at, vel) => { const g = fresh(at), p = g.player; p.world = new World(shapes.map(prism)); p.world.giants = []; g.spawning = false; p.reset(at); p.grounded = false; p.vel.copy(vel); p.lastVel.copy(vel); return g; };
const START = { wall: () => place([{ x: 0, z: -5, w: 400, d: 10, y1: 300 }], V(0, 100, 3), V(0, 0, -40)), ground: () => place([{ x: 0, z: 0, w: 900, d: 900, y0: -1, y1: 0 }], V(0, 3, 0), V(0, -40, -5)) };
const slow = (kind) => { const g = START[kind](), p = g.player; for (let i = 0; i < 20 && !p.slowed; i++) run(g, 1); assert.ok(p.slowed > 0 && p.focusing('jump'), kind); return g; };
const look = V(0, 0.1, 1).normalize();

// Mike: "During the slow-mo of a focus jump, like while you're still on the ground or the wall, you should be able to charge."
test('Holding Slash in a Focus Jump’s slow motion charges while she’s still on the wall or the ground, and the charge comes along on the jump', () => {
  for (const kind of ['wall', 'ground']) {
    const g = slow(kind), p = g.player; run(g, 8, () => ({ look, slash: true })); assert.ok(p.primed && p.charged && p.slowed > 0, `${kind}: charged`); assert.ok(p.slammed || p.landing, `${kind}: still holding on`);
    const log = run(g, 2, (i) => ({ look, slash: true, y: 1, jumpPressed: i === 0 })); assert.ok(log.some((e) => e.type === 'walljump' && e.how === 'slam'), `${kind}: the big jump`); assert.ok(p.primed && p.charged && p.speed > 40, kind);
    const cut = run(g, 12, (i) => ({ look, slash: i < 8 })); assert.ok(has(cut, 'slash') && has(cut, 'focuscut') && p.heavy, `${kind}: and time slows for the swing`);
  }
});
// Mike: "You should also get your focus charge even if you run out of slow-mo on the dash part."
test('A Focus that runs out before she dashes or jumps still leaves the one for her charge attack', () => {
  for (const kind of ['wall', 'ground']) { const g = slow(kind), p = g.player; run(g, 60, () => ({ look })); assert.ok(!p.slowed && p.focusSaved, kind); assert.ok(has(run(g, 20, () => ({ look, slash: true })), 'focuscut'), kind); }
  for (const held of [false, true]) { const g = fresh(V(0, 300, 0)), p = g.player; g.world.gravity = 0; p.grounded = false; g.swing = { full: true }; g.killGiant(g.addGiant(V(0, 0, -200), 0), 60, 1); const log = run(g, 60, () => ({ slash: held })); assert.equal(has(log, 'focuscut'), held); assert.equal(p.focusSaved, !held); }
  const g = fresh(V(0, 300, 0)); g.swing = null; g.killGiant(g.addGiant(V(0, 0, -200), 0), 60, 1); run(g, 80); assert.ok(!g.player.focusSaved, 'a light kill owes her none');
});
// From a clip of Mike's (18:15): aimed 12 degrees up at a wall far across the street, she left at 29.
test('A Focus Jump at a wall far off leaves right at the crosshair, not over it', () => {
  for (const far of [30, 60, 85]) for (const up of [0, 12, 25]) {
    const g = place([{ x: 0, z: -5, w: 400, d: 10, y1: 300 }, { x: 0, z: far + 5, w: 400, d: 10, y1: 300 }], V(0, 100, 3), V(0, 0, -38)), p = g.player, aim = V(0, Math.sin(up / 57.3), Math.cos(up / 57.3)); for (let i = 0; i < 20 && !p.slowed; i++) run(g, 1);
    run(g, 5, () => ({ look: aim })); run(g, 1, () => ({ look: aim, y: 1, jumpPressed: true })); const went = Math.asin(p.vel.y / p.speed) * 57.3; assert.ok(Math.abs(went - up) < 2.5, `${far} m off, ${up} up: went ${went.toFixed(1)}`);
  }
});
