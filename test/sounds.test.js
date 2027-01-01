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
