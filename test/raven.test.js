// The raven on her shoulder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, input } from './help.js';
import { THREE } from '../src/math.js';
import { PlayerArt } from '../src/art/player.js';

test('The raven never flaps: thrown about, falling, turned over or in Berserk, his wings stay folded and make no sound', () => {
  const g = fresh(V(0, 40, 0)), p = g.player, art = new PlayerArt(new THREE.Scene()), bird = art.raven, heard = []; bird.onSound = (e) => heard.push(e.type); let wide = 0;
  for (let i = 0; i < 300; i++) { g.tick(input(p, {})); if (i % 40 === 0) p.vel.set(i % 80 ? 40 : -40, 25, 0); bird.mood.on = i > 150; art.update(p, 1, 0.02); for (const s of ['L', 'R']) wide = Math.max(wide, V().setFromMatrixPosition(bird.bones.body.matrix.clone().invert().multiply(bird.bones['hand' + s].matrix)).setY(0).length()); }
  assert.ok(wide < 0.2, `${wide}`); assert.ok(!heard.includes('flap'), heard.join());
});
