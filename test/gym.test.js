import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { city } from './help.js';
import { SCENES } from '../src/scenes.js';
import { GROUPS, ABOUT, listed } from '../src/moves.js';
import { Stage } from '../src/stage.js';
import { Orbit } from '../src/orbit.js';
import { OBSTACLE } from '../src/world.js';
import { V } from '../src/math.js';
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const scenes = listed(SCENES).flatMap((g) => g.scenes), played = scenes.filter((s) => !s.play), runs = new Map(played.map((s) => [s, Stage.log(city, s)]));
const seen = (pick) => new Set(played.flatMap((s) => [...pick(runs.get(s))]));

test('Every gym scene has its own id and says how to show it', () => {
  assert.equal(new Set(SCENES.map((s) => s.id)).size, SCENES.length, 'two scenes share an id');
  for (const s of scenes) { assert.ok(GROUPS.includes(s.group), s.id); assert.ok(s.name && s.time > 0 && s.cam.length === 3, s.id); }
  for (const id of Object.keys(ABOUT)) assert.ok(SCENES.some((s) => s.id === id), `ABOUT has ${id}, which isn't a scene`);
});
test('Every scene is on the list, under a group that exists', () => { const on = new Set(scenes.map((s) => s.id)); for (const s of SCENES.filter((x) => !x.hide && !(ABOUT[x.id] || {}).hide)) assert.ok(on.has(s.id), `${s.id} is under "${s.group}", which isn’t a group`); });
test('Every gym scene shows what it promises before it starts over', () => {
  for (const s of played) { const r = runs.get(s); for (const m of s.shows || []) assert.ok(r.moves.has(m), `${s.id} never shows ${m}`); for (const m of s.states || []) assert.ok(r.states.has(m), `${s.id} never reaches ${m}`); for (const m of s.events || []) assert.ok(r.log.some((e) => e.type === m), `${s.id} never has ${m}`); }
});
test('Every move the hero has is in the gym', () => {
  const have = seen((r) => r.moves);
  for (const m of ['stand', 'run', 'jump-stand', 'jump-run', 'rise', 'fall', 'land-soft', 'land-hard', 'land-fall', 'land-rise', 'slide-front', 'slide-back', 'slide-left', 'slide-right', 'hook', 'burst-w', 'burst-a', 'burst-s', 'burst-d', 'burst-up', 'chop', 'wall-left', 'wall-right', 'wall-brake', 'climb', 'kick-off', 'flip', 'slam', 'perch', 'ready-left', 'ready-right', 'cut-left', 'cut-right', 'grabbed', 'stunned', 'dead']) assert.ok(have.has(m), `no scene shows ${m}`);
});
test('Every attack a giant has is in the gym', () => {
  const kinds = new Set([...src('giant.js').matchAll(/kind(?::| ===) '(\w+)'/g)].map((m) => m[1])), have = seen((r) => r.log.filter((e) => e.type === 'attack').map((e) => e.kind)); assert.ok(kinds.size >= 6, [...kinds].join());
  for (const k of kinds) if (k !== 'rope') /* off, its scenes hidden */ assert.ok(have.has(k), `no scene shows a ${k}`);
});
test('Everything that happens on screen is in the gym', () => {
  const all = new Set([...(src('render.js') + src('hud.js')).matchAll(/e\.type === '(\w+)'/g)].map((m) => m[1])), have = seen((r) => r.log.map((e) => e.type)); assert.ok(all.size >= 15, [...all].join());
  for (const e of all) if (!['armorhit', 'helmet', 'maim', 'ropegrab'].includes(e)) /* only Beli's kind wears a helmet, and has armor that holds, and a wolf's leg only comes off with WOLF.oneHit off: those scenes are hidden */ assert.ok(have.has(e), `no scene has ${e}`);
});

test('The town never hides what a scene is about, from the angle it opens on', () => {
  globalThis.innerHeight = 900; const cam = { position: V(), rotation: { set() {} }, updateProjectionMatrix() {} };
  for (const scene of played.filter((s) => s.view !== 'game')) for (const aspect of scene.on === 'lineup' ? [1.6, 0.6] : [1.6]) {
    const info = runs.get(scene), stage = new Stage(city, scene), orbit = new Orbit(); orbit.aim(stage, info, { on: scene.on, angle: 'Default', aspect }); let looks = 0, hidden = 0;
    for (let i = 0; i < scene.time * 50; i++) {
      stage.tick(); if (i % 5) continue; orbit.follow(Orbit.at(stage, info, scene.on), scene.on, 0.1); orbit.apply(cam); looks++;
      const to = orbit.focus.clone().sub(orbit.position), far = to.length() - (scene.on === 'hero' ? 0.6 : 3), from = orbit.position.clone().addScaledVector(to.normalize(), Math.min(cam.near, far - 0.1)); if (stage.game.world.raycast(from, to, far - Math.min(cam.near, far - 0.1), OBSTACLE)) hidden++;
    }
    assert.ok(hidden <= looks * 0.05, `${scene.id} is behind something for ${Math.round(hidden / looks * 100)}% of the scene`);
  }
});
