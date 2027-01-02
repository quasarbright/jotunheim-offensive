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

// Mike, 2027-01-02: "i feel like we don't have directional stereo sound working right".
test('A sound in the world stays where it is as she turns and as its giant walks, and it’s clear which side it’s on', async () => {
  const { Sound, HEARD } = await import('../src/sound.js'), { V } = await import('../src/math.js'), param = () => ({ value: 0, setTargetAtTime(v) { this.value = v; } }), node = () => ({ gain: param(), pan: param(), frequency: param(), connect(to) { this.to = to; return to; } });
  const s = new Sound(), her = { pos: V(), input: { look: V(0, 0, -1) } }, giant = { pos: V(20, 0, 0) }, line = node(); s.ctx = { currentTime: 1, createGain: node, createStereoPanner: node, createBiquadFilter: node }; s.line = () => line; const side = (g) => g.spot.pan.pan.value, look = (x, z) => { her.input.look = V(x, 0, z); s.follow(her); };
  s.of = giant; const g = s.place(V(20, 10, 0), her), ting = s.spot(V(-20, 0, 0), her); assert.ok(side(g) > 0.7, 'on her right'); assert.ok(side(ting) < -0.7);
  look(0, 1); assert.ok(side(g) < -0.7, 'she turns round, and it’s on her left'); look(1, 0); assert.ok(Math.abs(side(g)) < 0.01, 'in front'); assert.ok(Math.abs(g.spot.top.gain.value) < 0.3); look(-1, 0); assert.ok(Math.abs(side(g)) < 0.01); assert.ok(Math.abs(g.spot.top.gain.value - HEARD.dull) < 1, 'behind her, a little duller'); assert.equal(ting.spot.top, null, 'a warning is as clear from behind');
  look(0, -1); giant.pos.x = -40; s.follow(her); assert.ok(side(g) < -0.7, 'he walked past her'); assert.ok(g.spot.near.gain.value < 1); s.ctx.currentTime += HEARD.lasts; s.follow(her); assert.equal(s.spots.length, 0, 'over, and let go of');
});
// Everything that happens out there is heard from there, whichever line it's written on.
test('A giant’s step, his jaw, a hook biting, a warning ting and what she sends back all come from their own side', async () => {
  const { Sound } = await import('../src/sound.js'), { V } = await import('../src/math.js'), her = { pos: V(), speed: 0 }, at = V(12, 0, 0), giant = { pos: at, point: () => at };
  for (const [type, more] of [['step'], ['gape'], ['attack', { kind: 'bite' }], ['drop', { k: 1 }], ['attach'], ['alerted'], ['parryready'], ['burrow', { dig: 1 }], ['grip'], ['pop'], ['pulverized'], ['kill', { rank: 'iced', sent: true }], ['sever']]) {
    const s = new Sound(), lines = {}; let middle = 0, aside = 0; s.ctx = { currentTime: 100, createGain: () => ({ gain: {}, connect(to) { this.to = to; } }) }; s.voices = []; s.cable = [null, null]; s.line = (n) => (lines[n] ||= { n }); s.place = (p) => { assert.equal(p.x, 12, type); return { aside: true }; }; s.dip = () => {}; const end = (n) => { while (n.to) n = n.to; return n; };
    for (const k of ['clip', 'puff', 'tone']) s[k] = ({ into = s.out } = {}, o) => { into = o?.into || (k === 'clip' ? s.out : into); if (end(into).aside) aside++; else if (end(into).n !== 'room') middle++; }; s.growl = () => {};
    s.play({ type, giant, point: at, ...more }, her); assert.ok(aside, type); if (type !== 'sever') assert.equal(middle, 0, `${type}: part of it is in the middle`);
  }
});
