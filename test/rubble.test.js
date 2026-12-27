// What's left of her after the frozen death: heavy lumps that keep her speed, scatter a little, and come to rest.
import test from 'node:test';
import assert from 'node:assert/strict';
import { THREE, V, rng } from '../src/math.js';
import { World } from '../src/world.js';
import { Rubble } from '../src/art/rubble.js';

const fall = (vel, world = new World([]), at = V(0, 1, 0)) => { let taps = 0; const r = new Rubble(new THREE.Scene(), { tap() { taps++; } }), rand = rng(3); r.shatter(world, at, vel, new THREE.Quaternion(), rand); let t = 0; while (r.list.some((o) => !o.still) && t < 8) { r.step(1 / 60, rand); t += 1 / 60; } const mid = r.list.reduce((a, o) => a.add(o.p), V()).divideScalar(r.list.length), wide = Math.max(...r.list.map((o) => Math.abs(o.p.x))); return { t, taps, mid, wide, list: r.list }; };

test('Broken at speed, the pieces roll on well past where she broke, and then lie still', () => { const s = fall(V(0, 0, -20)); assert.ok(-s.mid.z > 8 && -s.mid.z < 30, String(s.mid.z)); assert.ok(s.t < 3, String(s.t)); assert.ok(s.taps > 10); });
test('Falling straight down they scatter a few meters and nothing blows up', () => { const s = fall(V(0, -26, 0)); assert.ok(s.wide > 2 && s.wide < 10, String(s.wide)); assert.ok(s.mid.length() < 1.5); });
test('Broken standing still, they drop in a heap', () => assert.ok(fall(V(0, 0, 0)).wide < 3));
