// Mike: "you want a slash generally to be going towards the direction that you're traveling in. Right now, you have the slashes hit on the way back."
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run } from './help.js';
import { THREE } from '../src/math.js';
import { PlayerArt } from '../src/art/player.js';

// Flies her past a spot that's `off` to the side of her path (right, up), and gives the way the nearest axe moves about her as it passes that spot, along the way she flies.
function pass(off, way = V(0, 0, -1), hooked = false) {
  const g = fresh(V(0, 60, 0)), p = g.player, art = new PlayerArt(new THREE.Scene()), spot = V(0, 60, 0).add(off), speed = 22, start = spot.clone().sub(off).addScaledVector(way, -14); p.reset(start); p.vel.copy(way).multiplyScalar(speed);
  p.nearestGiant = () => ({ giant: { point: () => spot, id: 1, warrior: false }, part: 'wristL', point: spot, dist: spot.distanceTo(p.pos) }); if (hooked) p.free = (i) => i === 0;
  let best = 9, along = 0, was = null; for (let i = 0; i < 60; i++) {
    const pos = start.clone().addScaledVector(way, speed * 0.02 * i), to = spot.clone().sub(pos).dot(way); p.pos.copy(pos); p.vel.copy(way).multiplyScalar(speed); run(g, 1, () => ({ slash: to > 1.9, look: V(way.x, way.y * 0.5, way.z).normalize() }));
    for (let k = 1; k <= 3; k++) { art.update(p, k / 3, 0.02 / 3); const at = art.group.position.clone(), now = art.tips.map((t) => t.clone().sub(at)); if (was && p.attacking) now.forEach((t, a) => { if (!p.cutHands[a]) return; const d = spot.clone().sub(at), angle = t.angleTo(d); if (angle < best && t.distanceTo(was[a]) > 0.02) { best = angle; along = t.clone().sub(was[a]).normalize().dot(way); } }); was = now; }
  }
  return { best, along, tilt: p.slice.tilt };
}
const PATHS = { above: V(0, 1.6, 0), below: V(0, -1.6, 0), right: V(1.6, 0, 0), left: V(-1.6, 0, 0), 'above right': V(1.2, 1.2, 0), 'below left': V(-1.2, -1.2, 0), 'above left': V(-1.2, 1.2, 0), 'below right': V(1.2, -1.2, 0) };
for (const [name, off] of Object.entries(PATHS)) for (const hooked of [false, true]) test(`Passing something ${name}, ${hooked ? 'the free axe' : 'an axe'} meets it while it moves the way she flies`, () => {
  const { best, along, tilt } = pass(off, undefined, hooked); if (process.env.SHOW) console.log(name, hooked, best.toFixed(2), along.toFixed(2), tilt.toFixed(2)); assert.ok(along > 0.2, `${along.toFixed(2)} along her way, ${best.toFixed(2)} rad off it, tilt ${tilt.toFixed(2)}`);
});
