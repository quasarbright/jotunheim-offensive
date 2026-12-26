import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { THREE, V } from '../src/math.js';
import { Game } from '../src/game.js';
import { PlayerArt, PLANTED } from '../src/art/player.js';
import { LAST, GENTLE } from '../src/finale.js';
import { Stage } from '../src/stage.js';
import { SCENES } from '../src/scenes.js';
import { city, run } from './help.js';

test('Winning is announced once, and the run can go on from where it was', () => {
  const g = new Game(city, { seed: 3 }); run(g, 20); g.score = 900; g.kills = 26; const at = g.time; g.win(); g.win();
  assert.equal(g.events.filter((e) => e.type === 'won').length, 1); assert.deepEqual(g.won, { time: at }); run(g, 50); assert.ok(g.time > at && !g.over && g.score >= 900 && g.kills === 26);
  const dead = new Game(city, { seed: 3 }); dead.over = { how: 'eaten', time: 0 }; dead.win(); assert.equal(dead.won, null, 'you can’t win after you die');
});
test('The song goes round on the beat, with its end still ringing under the next start', async () => {
  const { goRound, ROUND } = await import('../src/sound.js'); assert.ok(Math.abs(ROUND.time / (60 / 125) - 16) < 1e-9 && ROUND.under > 0.2 && ROUND.under < 0.5);
  assert.deepEqual([...goRound([1, 2, 3, 4, 5], 3)], [1, 2, 3, 5, 7, 3]); assert.deepEqual([...goRound([1], 2)], [1, 0, 1, 0]);
});

test('The song is in the game, small, and credited as Mike’s own', () => {
  const credits = readFileSync(new URL('../audio/CREDITS.md', import.meta.url), 'utf8').split('# Music'), name = 'you-saved-the-kingdom.mp3', file = readFileSync(new URL('../audio/' + name, import.meta.url));
  assert.ok(file.length < 400_000); assert.ok(credits[1].includes(name) && credits[1].includes('Mike') && !credits[0].includes(name)); assert.deepEqual(readdirSync(new URL('../audio/', import.meta.url)).filter((f) => !/\.wav$|CREDITS/.test(f)), [name]);
});
test('After the win you stand with feet apart, leaning on the axe of your right arm, your left hand resting on it', () => {
  const art = new PlayerArt(new THREE.Scene()), p = { prevPos: V(), pos: V(), prevRot: new THREE.Quaternion(), rot: new THREE.Quaternion(), time: 0, runSpeed: 0, grounded: true, speed: 0, vel: V(), wall: 0, hooks: [], victor: true }; for (let i = 0; i < 90; i++) { p.time += 1 / 60; art.update(p, 1, 1 / 60); }
  const j = art.joints, axe = art.blades[1], down = V(0, 0, -1).applyQuaternion(axe.quaternion), low = new THREE.Box3(), v = V(); axe.updateMatrix(); for (let at = axe.geometry.attributes.position, i = 0; i < at.count; i++) low.expandByPoint(v.fromBufferAttribute(at, i).applyMatrix4(axe.matrix));
  assert.ok(down.y < -0.99, 'the axe stands straight, its head down'); assert.ok(low.min.y < -0.95 && low.min.y > -1.2, `its head is stuck in the ground, not at ${low.min.y.toFixed(2)}`);
  const rest = j.wristL.distanceTo(j.wristR); assert.ok(rest < 0.16 && j.wristL.y > j.wristR.y, `her left hand lies on top of it, not ${rest.toFixed(2)} away`);
  assert.ok(j.ankleR.x - j.ankleL.x > 0.4, 'feet apart'); assert.ok(PLANTED.at.z < -0.15, 'the axe is in front');
});
test('The last cut stops, slows right down and is fully white before the victory scene opens, once the echo is gone', () => {
  const echo = +readFileSync(new URL('../src/sound.js', import.meta.url), 'utf8').match(/ECHO = { time: ([\d.]+)/)[1];
  assert.ok(LAST.pace < 0.2 && LAST.white[1] < LAST.open && LAST.open >= echo, 'the song waits for the echo'); assert.ok(GENTLE.open < LAST.open && !GENTLE.stop && !GENTLE.swing && GENTLE.white[1] - GENTLE.white[0] >= 1.2 && GENTLE.color !== 0xffffff, 'calm: shorter, no swinging camera, no hard white');
});
test('In the gym she flies past his neck and that wins, once', () => {
  const s = new Stage(city, SCENES.find((x) => x.id === 'lastcut')), g = s.game; let won = 0; for (let i = 0; i < 100; i++) for (const e of s.tick()) if (e.type === 'won') { won++; assert.ok(e.last); assert.ok(g.player.pos.distanceTo(g.boss.local.neckSpot.clone().add(g.boss.pos)) < 5); } assert.equal(won, 1);
});
