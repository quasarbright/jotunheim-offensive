import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { city, run, input, V } from './help.js';
import { Game } from '../src/game.js';
import { SCENES } from '../src/scenes.js';
import { WORDS, MULTI, multi } from '../src/effects.js';
import { burning } from '../src/art/fire.js';
import { LETTERS } from '../src/letters.js';
import { BOARD } from '../src/sound.js';
import { Recorder } from '../src/record.js';
import { replay } from '../tools/replay.mjs';
const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');

test('Every gym scene reaches the giant states it promises', () => { for (const s of SCENES) { const g = new Game(city, { seed: 3 }); s.set(g); const seen = new Set(g.giants.map((t) => t.state)); const log = []; for (let i = 0; i < 420 || (i < (s.time || 0) * 50 && (s.events || []).some((w) => !log.some((e) => e.type === w))); i++) { log.push(...run(g, 1, () => (s.act ? s.act(g, {}) : {}))); g.giants.forEach((t) => seen.add(t.state)); } for (const w of s.states || []) assert.ok(seen.has(w), `${s.id} never reaches ${w}`); for (const w of s.events || []) assert.ok(log.some((e) => e.type === w), `${s.id} never has ${w}`); if (/bite/.test(s.id)) assert.ok(log.some((e) => e.kind === 'bite') && log.some((e) => e.type === 'dead'), s.id); for (const e of log) if (['kill', 'eyes', 'knee', 'evade', 'escape'].includes(e.type)) assert.ok(e.point && e.dir, `${s.id}: ${e.type} has no place`); if (!s.id.startsWith('fx-') && !['limbs', 'onback', 'climb-hand', 'climb-fall', 'climb-again', 'grand-hands', 'chop-giant', 'chop-warrior'].includes(s.id)) assert.ok(log.filter((e) => e.type === 'evade').length <= 1); } });
test('Every giant state has a gym scene', () => { const all = new Set([...src('giant.js').matchAll(/this\.go\((?:[^()]*\? )?'(\w+)'(?: : '(\w+)')?/g)].flatMap((m) => [m[1], m[2]]).filter(Boolean)), have = new Set(SCENES.flatMap((s) => s.states || [])); assert.ok(all.size >= 8, [...all].join()); for (const s of all) assert.ok(have.has(s), `no scene for ${s}`); });
test('Every sound is on the sound board', () => { assert.ok(Object.keys(BOARD).length === BOARD.length, 'a hole in the list, and the page stops there'); const all = [...src('sound.js').split('// The steady sounds')[0].matchAll(/case '(\w+)'/g)].map((m) => m[1]), have = new Set(BOARD.map(([, e]) => e.type)); for (const s of all) if (s !== 'croak') assert.ok(have.has(s), `no button for ${s}`) /* the raven is off her shoulder for now (RAVEN.on) */; });
test('Every recording is there and credited', () => { const names = src('sound.js').match(/const CLIPS = \[(.*?)\]/)[1].match(/\w+/g), credits = readFileSync(new URL('../audio/CREDITS.md', import.meta.url), 'utf8'), files = readdirSync(new URL('../audio/', import.meta.url)).filter((f) => f.endsWith('.wav')); assert.deepEqual(files.sort(), names.map((n) => n + '.wav').sort()); for (const n of names) assert.match(credits, new RegExp(`\\| ${n}\\.wav \\|.*(freesound\\.org/s/\\d+|archive\\.org/details/|opengameart\\.org/node/\\d+|nps\\.gov/|Seed Audio 1\\.5)`)); });
test('A copied run replays to the same end', () => {
  const g = new Game(city, { seed: 11 }), tape = new Recorder(11); g.player.reset(city.playerSpawn);
  for (let i = 0; i < 700; i++) { g.tick(tape.keep(input(g.player, { y: 1, reel: i % 90 > 30, jumpPressed: i % 90 === 31, hooks: [i % 90 < 60 && i > 150], look: V(Math.sin(i / 40) * 0.5, 0.2, -1).normalize(), slash: i % 70 > 40 }))); g.events.length = 0; }
  const text = JSON.parse(tape.text(g)), h = replay(text); assert.ok(h.player.pos.distanceTo(g.player.pos) < 1e-6); assert.equal(h.giants.length, g.giants.length);
});
test('A double tap on an empty burst tank says so', () => { const g = new Game(city, { giants: false }); g.player.reset(V(0, 45, 170)); g.player.tank = 0; const log = run(g, 12, (i) => ({ taps: i === 4 || i === 8 ? ['a'] : i === 6 ? ['A'] : [] })); assert.equal(log.filter((e) => e.type === 'noburst').length, 1); assert.ok(!log.some((e) => e.type === 'burst')); });
test('Every cut has its settled line, and every letter it needs is drawn', () => { assert.deepEqual(WORDS, { melted: 'Melted', iced: 'Sliced and Iced', shattered: 'Shattered', pulverized: 'Pulverized', knee: 'Cold Feet', unhorse: 'Grounded', evade: 'Frostbite', sever: 'Frostbite', killed: 'Killed', returned: 'Returned to Sender', friendly: 'Friendly Fire', oop: 'Alley-Oop', tortured: 'Tortured', unfocused: 'Unfocused', maim: 'Cold Paws', hanging: 'Left Him Hanging', belayed: 'Belayed', rocked: 'Rocked', heartbroken: 'Heartbroken', beat: 'Beat', silenced: 'Silenced', drumbreak: 'Not Quite My Tempo' }); for (const w of [...Object.values(WORDS), ...MULTI.filter(Boolean)]) for (const c of w.toUpperCase().replace(/ /g, '')) assert.ok(LETTERS.includes(c), c); });
test('A run of kills is named from the second on, burns orange from the third and blue from the fifth, and dies down with its time', () => {
  assert.deepEqual([1, 2, 3, 5, 7, 30].map(multi), [null, 'Double Kill', 'Triple Kill', 'Penta Kill', 'Mega Kill', 'Mega Kill']);
  const at = (streak, streakLeft, over = null) => burning({ streak, streakLeft, over }); assert.deepEqual([1, 2, 3, 4, 5, 9].map((n) => at(n, 5).level), [0, 0, 1, 1, 2, 2]);
  assert.equal(at(3, 5).k, 1); assert.ok(at(3, 1).k < at(3, 2).k && at(3, 1).k > 0); assert.equal(at(5, 0).k, 0); assert.equal(at(5, 5, { time: 9 }).k, 0);
});
test('Every script can be read by the browser', () => { for (const dir of ['../src/', '../src/art/', '../ui/']) for (const f of readdirSync(new URL(dir, import.meta.url)).filter((n) => n.endsWith('.js'))) execFileSync(process.execPath, ['--check', fileURLToPath(new URL(dir + f, import.meta.url))], { stdio: 'pipe' }); });
// Mike: "let's have footstep sounds for the character".
test('A boot sounds each time it comes down: every step on snow and on a roof, none standing still, and never the same recording twice in a row', async () => {
  const { Sound } = await import('../src/sound.js'), { PlayerArt } = await import('../src/art/player.js'), { THREE } = await import('../src/math.js'), { V, fresh, run } = await import('./help.js');
  const steps = (at, keys) => { const g = fresh(at), p = g.player, art = new PlayerArt(new THREE.Scene()), heard = []; let was = null; run(g, 160, () => { art.update(p, 1, 1 / 50, false); if (p.footfall && p.footfall !== was) { was = p.footfall; heard.push(p.footfall.on); } return keys; }); return heard; };
  const snow = steps(V(0, 1.1, 150), { y: 1, look: V(0, 0, -1) }); assert.ok(snow.length >= 10 && snow.length <= 17, `${snow.length} steps in 3.2 s`); assert.ok(snow.every((on) => on === 'snow'));
  const roof = steps(V(-25.5, 27.2, 80), { y: 1, look: V(0, 0, 1) }); assert.ok(roof.length >= 8 && roof.every((on) => on === 'roof'), roof.join(' ')); assert.equal(steps(V(0, 1.1, 150), {}).length, 0);
  const s = new Sound(), cuts = []; s.clip = (n, o) => cuts.push([n, o.from]); for (let i = 0; i < 60; i++) s.footstep('snow'); cuts.slice(1).forEach(([, from], i) => assert.notEqual(from, cuts[i][1])); assert.equal(new Set(cuts.map((c) => c[1])).size, 6);
});
test('Two giants never roar over each other, and a killed one falls silent', async () => {
  const { Sound } = await import('../src/sound.js'), { V } = await import('../src/math.js'), s = new Sound(), node = () => ({ connect: (n) => n, start() {}, stop() {}, frequency: {}, gain: { value: 1, cancelScheduledValues() {}, setTargetAtTime() {} } }); let said = 0;
  s.ctx = { currentTime: 1, createGain: node, createOscillator: node }; s.voices = []; s.place = node; s.tone = () => {}; s.clip = (n) => { said += n === 'beast'; }; const her = { pos: V() }, t = () => ({ pitch: 1 }), a = t(), b = t(), at = V(0, 14, -30);
  s.growl('beast', 'angry', 1, a, at, her); s.growl('beast', 'angry', 1, b, at, her); s.growl('beast', 'idle', 1, b, at, her); assert.equal(said, 1); s.ctx.currentTime = 9; s.growl('beast', 'idle', 1, b, at, her); assert.equal(said, 2); s.ctx.currentTime = 11; s.growl('beast', 'idle', 1, a, at, her); assert.equal(said, 2); s.growl('beast', 'knee', 1, a, at, her); assert.equal(said, 3);
});
