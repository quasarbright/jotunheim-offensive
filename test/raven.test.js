// The raven on her shoulder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, input } from './help.js';
import { THREE } from '../src/math.js';
import { PlayerArt } from '../src/art/player.js';
import { RAVEN } from '../src/art/raven.js';

assert.equal(RAVEN.on, false, 'Mike took him off her shoulder'); RAVEN.on = true; // the rest keeps him working for when he comes back

test('The raven never flaps: thrown about, falling, turned over or in Berserk, his wings stay folded and make no sound', () => {
  const g = fresh(V(0, 40, 0)), p = g.player, art = new PlayerArt(new THREE.Scene()), bird = art.raven, heard = []; bird.onSound = (e) => heard.push(e.type); let wide = 0;
  for (let i = 0; i < 300; i++) { g.tick(input(p, {})); if (i % 40 === 0) p.vel.set(i % 80 ? 40 : -40, 25, 0); bird.mood.on = i > 150; art.update(p, 1, 0.02); for (const s of ['L', 'R']) wide = Math.max(wide, V().setFromMatrixPosition(bird.bones.body.matrix.clone().invert().multiply(bird.bones['hand' + s].matrix)).setY(0).length()); }
  assert.ok(wide < 0.2, `${wide}`); assert.ok(!heard.includes('flap'), heard.join());
});
test('He stands on her shoulder whatever she does, and his feet stay flat on the pad', () => {
  const g = fresh(V(0, 40, 0)), p = g.player, art = new PlayerArt(new THREE.Scene()), bird = art.raven; let far = 0, tilt = 0;
  for (let i = 0; i < 400; i++) { g.tick(input(p, { y: 1, slash: i % 90 < 40, hooks: [i > 120 && i < 260], pull: i > 160 })); if (i % 70 === 0) p.vel.set(i % 140 ? 30 : -30, 20, -20); art.update(p, 1, 0.02); const at = V().setFromMatrixPosition(bird.root.matrix); far = Math.max(far, at.distanceTo(art.joints.shoulderL)); const up = (m) => V(0, 1, 0).transformDirection(m); tilt = Math.max(tilt, up(bird.root.matrix.clone().multiply(bird.bones.feet.matrix)).angleTo(up(bird.pad.matrix))); }
  assert.ok(far < 0.15, `${far} m off`); assert.ok(tilt < 0.02, `${tilt}`);
});
