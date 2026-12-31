import test from 'node:test';
import assert from 'node:assert/strict';
import { THREE, V } from '../src/math.js';
import { PlayerArt } from '../src/art/player.js';
import { Boards } from '../src/art/boards.js';
import { buildTown } from '../src/art/town.js';
import { MOVES } from '../src/moves.js';
import { fresh, input } from './help.js';

// Mike: "your hand is inside the wall on wall run now. Stop making these types of mistakes." The older test measured against the flat wall she's solid with. What's drawn stands out from that by up to a third of a meter.
const boards = new Boards(buildTown(fresh(V(0, 1, 0)).city));
const deepest = (id) => {
  const s = MOVES.find((m) => m.id === id), g = fresh(V(0, 1, 0)), art = new PlayerArt(new THREE.Scene()), bad = {}; s.set(g, null); art.boards = boards;
  for (let i = 0; i < s.time * 50; i++) { const p = g.player; g.tick({ eye: p.pos.clone().add(V(0, 1, 6)), ...(s.act ? s.act(g, {}) : {}) }); g.events.length = 0; art.update(p, 1, 0.02); if (i < 15) continue; art.group.updateMatrixWorld(true);
    const j = art.joints, at = (v) => art.group.localToWorld(v.clone()), along = (name, ...way) => { for (let k = 1; k < way.length; k++) { const d = way[k].clone().sub(way[k - 1]), l = d.length(); if (l < 0.01) continue; const hit = boards.hit(way[k - 1], d.divideScalar(l), l), by = hit === null ? 0 : -(l - hit) * d.dot(boards.n); if (by > 0.05) { bad[name] = (bad[name] || 0) + 1; return; } } }, chest = at(j.chest);
    for (const S of ['L', 'R']) { along('arm ' + S, chest, at(j['shoulder' + S]), at(j['elbow' + S]), at(j['wrist' + S]), at(j['knuckle' + S])); along('leg ' + S, at(j.pelvis), at(j['knee' + S]), at(j['ankle' + S]), at(j['toe' + S])); }
    art.blades.forEach((b, k) => { if (k && (art.ropes[1].out || !b.visible && !art.fan.visible)) return; const q = (y, z) => b.localToWorld(V(0, y, z)); along('axe ' + 'LR'[k], q(0, 0), q(0, -0.95)); }); }
  return bad;
};
// A frame or two as she shoots past a post is allowed, anything you could see isn't.
for (const id of ['wallright', 'wallleft', 'wallslide', 'wallslideleft', 'beside-wall', 'wallcut-below', 'wallcut-above', 'wallslam', 'wallslamout', 'slide-ice', 'late-hand', 'perch', 'hang-swing']) test(`Nothing of hers is inside the town as it's drawn: ${id}`, () => {
  assert.ok(MOVES.some((m) => m.id === id)); for (const [part, frames] of Object.entries(deepest(id))) assert.ok(frames <= 3, `${part} for ${frames} frames`);
});
// The eaves stick out over the walls and she isn't solid with them. Running up a house she used to go right through them, head first, nearly every time.
test('Shooting up a wall and past the roof’s edge, she’s drawn going round it, and lands back where she really is', () => {
  const world = fresh(V(0, 1, 0)).city, halls = world.houses.filter((h) => h.kind === 'hall').slice(0, 4); let through = 0, swung = 0;
  for (const h of halls) for (const [n, half] of [[h.az, h.d / 2], [h.ax, h.w / 2]]) {
    const g = fresh(V(h.x, 0, h.z).addScaledVector(n, half + 1.2).setY(Math.max(4, h.y1 - 9))), p = g.player, look = n.clone().negate().setY(0.6).normalize(), art = new PlayerArt(new THREE.Scene()); art.boards = boards; p.vel.copy(n).multiplyScalar(-6).setY(20); let inside = 0;
    for (let i = 0; i < 90; i++) { const at = p.pos.clone(); g.tick(input(p, { y: 1, look, eye: at })); g.events.length = 0; const was = p.pos.clone(); art.update(p, 1, 0.02); assert.ok(p.pos.equals(was), 'only drawn, she isn’t moved'); art.group.updateMatrixWorld(true); const c = art.group.localToWorld(art.joints.chest.clone()), d = art.group.localToWorld(art.joints.headTop.clone()).sub(c), l = d.length(); if (boards.hit(c, d.divideScalar(l), l) !== null) inside++; swung = Math.max(swung, art.eave.off); }
    if (inside > 1) through++; assert.equal(art.eave.off, 0);
  }
  assert.ok(swung > 0.5); assert.equal(through, 0);
});
