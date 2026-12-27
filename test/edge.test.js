// Past the big wall there's no invisible wall: a wind brings her back over it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, input } from './help.js';
import { WALL_HEIGHT } from '../src/city.js';

const fly = (vel, more = {}, at = V(8, 54, 206)) => { const g = fresh(at), p = g.player; p.vel.copy(vel); p.next.copy(p.pos); const r = { far: 0, low: 99, jump: 0, gusts: 0, steps: 0 }; for (let i = 0; i < 400; i++) { const was = p.vel.clone(); g.tick(input(p, { look: V(0, 0, 1), ...more })); if (p.outside > 0) { r.far = Math.max(r.far, p.outside); r.low = Math.min(r.low, p.pos.y); r.jump = Math.max(r.jump, was.distanceTo(p.vel)); r.steps++; } r.gusts += g.events.filter((e) => e.type === 'gust').length; g.events.length = 0; } return { ...r, p }; };
test('Flying out over the big wall she goes on out, turns smoothly, and comes back over it with speed left', () => {
  for (const v of [V(0, 0, 20), V(0, 5, 40), V(0, -10, 60), V(30, 0, 60), V(0, 0, 90)]) { const r = fly(v); assert.ok(r.far > 5 && r.far < 45, `${r.far} m out`); assert.ok(r.jump < 7, `a jolt of ${r.jump}`); assert.ok(r.low > WALL_HEIGHT, 'she fell down the outside'); assert.ok(r.steps < 110 && r.gusts === 1); assert.ok(!(r.p.outside > 0) && r.p.pos.z < 212); }
});
test('Dashing on and on against the wind doesn’t get her away', () => { const r = fly(V(0, 0, 60), { y: 1, vertical: 0, taps: ['W'] }); assert.ok(r.far < 90, String(r.far)); assert.ok(!(r.p.outside > 10)); // (off the top of the wall her flip can carry her a few meters out again, and the wind has her back)
});
test('Walking on the wall, its edge still stops her', () => { const g = fresh(V(8, WALL_HEIGHT + 1.03, 206)), p = g.player; for (let i = 0; i < 200; i++) g.tick(input(p, { look: V(0, 0, 1), y: 1 })); assert.ok(!(p.outside > 0)); assert.ok(p.pos.y > WALL_HEIGHT); const at = p.pos.clone(); city.world.bounds(at, V()); assert.ok(at.distanceTo(p.pos) < 0.01); });
