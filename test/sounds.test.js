// Every sound on the board is really in the game's sound code, so a change can't drop one without anybody noticing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const code = readFileSync(new URL('../src/sound.js', import.meta.url), 'utf8');
test('Every sound on the sound board is still there to be played', () => {
  const board = new Set([...code.matchAll(/\{ type: '(\w+)'/g)].map((m) => m[1])); assert.ok(board.size > 40); for (const t of board) assert.ok(code.includes(`case '${t}'`) || code.includes(`type === '${t}'`) || new RegExp(`\\[[^\\]]*'${t}'[^\\]]*\\]\\.includes\\(e\\.type`).test(code), `${t} has no sound`);
});

// Mike: "we should have like a big wing flap sound for the horse".
test('Her horse’s wings sound once each time they come down, and not once she is on foot', async () => {
  const { View } = await import('../src/render.js'), { V } = await import('../src/math.js'), heard = [], view = { player: { raven: { onSound: (e) => heard.push(e) } } }, body = { pos: V(0, 30, 0), beat: 0.5, act: 'fly', afoot: false }, game = { giants: [{ body, dead: false }, { dead: false }] };
  const fly = (beats) => { for (let i = 0; i < beats * 40; i++) { body.beat += 1 / 40; View.prototype.flaps.call(view, game); } };
  View.prototype.flaps.call(view, game); fly(5); assert.equal(heard.length, 5); assert.ok(heard.every((e) => e.type === 'flap' && e.hard === 1 && e.flock === 1));
  body.act = 'reel'; fly(3); assert.equal(heard.length, 5, 'she reels, and the wings only shake'); body.act = 'charge'; fly(2); assert.equal(heard.at(-1).hard, 2); const n = heard.length; body.afoot = true; fly(3); assert.equal(heard.length, n);
});
// Mike: "there's just like some weird bamboo echo thing".
test('An axe in a tree is an axe in wood with no echo after it', async () => { const { Sound } = await import('../src/sound.js'), { V } = await import('../src/math.js'); const s = new Sound(), clips = []; let dry = null; Object.defineProperty(s, 'out', { value: {} }); s.place = (...a) => { dry = a[5]; return {}; }; s.clip = (n) => clips.push(n); s.tone = () => {}; s.puff = () => assert.fail('air after the chop'); s.wake = () => {}; for (const big of [false, true]) s.sounds({ type: 'treehit', point: V(), big }, { pos: V() }, 1, () => 1); assert.equal(dry, true); assert.ok(clips.length && clips.every((n) => /^axe[12]$/.test(n))); });

// Mike, of a run of 219 kills: "the sound completely cut out at some times. Then I had to pause and unpause to get the sound back. I think just too many sounds playing at once".
test('In a great crowd the small noises make way, and a warning or a hit on you is always heard', async () => {
  const { Sound, ROOM } = await import('../src/sound.js'), { V } = await import('../src/math.js'), s = new Sound(), her = { pos: V() }, at = (z) => V(0, 0, z), ctx = { currentTime: 10 }; s.ctx = ctx;
  const fits = (type, z = 20, more = {}) => s.fits({ type, point: at(z), ...more }, her), fill = (n) => { s.ends = Array.from({ length: n }, () => [9, 12]); };
  fill(0); for (const t of ['step', 'shed', 'gather', 'kill']) assert.ok(fits(t, 100), t);
  fill(ROOM.some / 2); assert.ok(fits('step')); assert.ok(!fits('step', ROOM.far + 1)); fill(ROOM.some); assert.ok(!fits('step')); assert.ok(fits('gather', 300));
  fill(ROOM.most + 100); for (const t of ['parryready', 'parry', 'hurt', 'kill', 'beam', 'grabbed']) assert.ok(fits(t, 300), t); assert.ok(fits('gather')); assert.ok(!fits('gather', ROOM.near + 1)); assert.ok(s.fits({ type: 'slash', who: 'player' }, her));
  ctx.currentTime = 13; assert.equal(s.sounding(), 0); let n = 0; for (let i = 0; i < 20; i++) n += fits(i % 2 ? 'appear' : 'fade'); assert.equal(n, ROOM.rings); ctx.currentTime += ROOM.ring; assert.ok(fits('appear'));
});
test('Sound that dies in a run comes back by itself, and a pause is left alone', async () => {
  const { Sound, ALIVE } = await import('../src/sound.js'), s = new Sound(), did = []; let now = 100, made = 0;
  const ctx = () => ({ state: 'running', currentTime: 5, suspend() { did.push('suspend'); return Promise.resolve(); }, resume() { did.push('resume'); }, close() { did.push('close'); } }); s.ctx = ctx(); s.start = () => { made++; s.ctx = ctx(); s.look = null; };
  const go = (n, pace) => { for (let i = 0; i < n; i++) { now += 1.01; s.ctx.currentTime += 1.01 * pace; s.watch(now); } };
  go(10, 1); assert.deepEqual(did, []); go(ALIVE.nudge, 0); await null; assert.deepEqual(did, ['suspend', 'resume']); go(5, 1); assert.equal(made, 0);
  go(ALIVE.anew, 0); assert.equal(made, 1, 'still dead: made anew'); assert.ok(did.includes('close')); go(3, 1);
  s.ear = { fftSize: 8, getFloatTimeDomainData: (d) => d.fill(NaN) }; go(1, 1); assert.equal(made, 2, 'a broken number never heals, so it is made anew at once'); s.ear = null;
  did.length = 0; s.paused = true; go(20, 0); assert.deepEqual(did, []); assert.equal(made, 2);
});
