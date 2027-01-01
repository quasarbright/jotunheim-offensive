import test from 'node:test';
import assert from 'node:assert/strict';
import { V } from '../src/math.js';
import { Sound } from '../src/sound.js';
import { fresh, input } from './help.js';

// A Sound with nothing behind it that only counts how often the blade is heard going in.
const heard = (e) => { let n = 0; const s = new Proxy(Object.create(Sound.prototype), { get: (o, k) => (['play', 'sounds', 'inTurn'].includes(k) ? Sound.prototype[k] : k === 'cleave' || k === 'sever' ? () => { n++; } : k === 'hits' ? {} : k === 'ctx' ? { currentTime: 0, state: 'running' } : k === 'voices' ? [] : k in o && typeof o[k] !== 'function' ? o[k] : () => ({})) });
  s.play({ point: V(), giant: { point: () => V(), pos: V() }, rank: 'iced', ...e }, { pos: V(), speed: 30, vel: V(), prevPos: V(), forward: V(0, 0, -1) }); return n; };

test('Every kind of cut starts with the same sound of the blade going in, once', () => { for (const type of ['knee', 'evade', 'sever', 'dull', 'kill']) assert.equal(heard({ type }), 1, type); assert.equal(heard({ type: 'knee', again: true }), 1); assert.equal(heard({ type: 'miss' }), 0); });

test('A slash into a part of him that can’t be cut is heard and seen, once, and changes nothing else', () => {
  const g = fresh(V(-0.4, 8, 10)), t = g.addGiant(V(0, 0, 4), 0), chest = t.point('chest').add(V(-0.4, -3.2, 2.4)), score = g.score; let n = 0; t.tryBite = t.tryAttack = () => false; t.feel = t.turnTo = () => {};
  for (let i = 0; i < 80; i++) { g.player.pos.copy(chest); g.player.vel.set(0, 0, 0); g.tick(input(g.player, { slash: i < 20 })); n += g.events.filter((e) => e.type === 'dull').length; g.events.length = 0; } assert.equal(n, 1); assert.equal(g.score, score); assert.ok(!t.dead && !t.chipped);
});

// Mike: "a lot of weird little sparkly noises after a witch dies that make it sound like another witch is shooting you". Ringing glass is how she gathers and sends a spell, so nothing after her death may ring.
test('Nothing rings after a witch dies, and notes she still had to play stop', () => {
  const run = (list) => { const rung = [], cut = [], s = new Proxy(Object.assign(Object.create(Sound.prototype), { casting: [] }), { get: (o, k) => (['play', 'sounds', 'inTurn', 'silence', 'casts', 'hexbreak', 'icetap'].includes(k) ? Sound.prototype[k] : k === 'fits' ? () => true : k === 'glass' ? (f) => rung.push(f) : k === 'place' ? () => ({ gain: { setTargetAtTime: (v) => cut.push(v) } }) : k === 'ctx' ? { currentTime: s.now, state: 'running' } : k === 'voices' ? [] : k in o && typeof o[k] !== 'function' ? o[k] : () => {}) }); s.now = 0;
    for (const e of list) { s.now += 0.1; s.play({ point: V(), ...e }, { pos: V(), speed: 30, vel: V(), prevPos: V(), forward: V(0, 0, -1) }); } return { rung: rung.length, cut }; };
  for (const how of ['crumble', 'cut', 'bolt', 'sent']) for (const big of [false, true]) assert.equal(run([{ type: 'hexbreak', how, big }]).rung, 0, how); for (const big of [0.1, 0.2, 0.5, 0.7]) assert.equal(run([{ type: 'icetap', big, hard: 9 }]).rung, 0, `a piece of ${big}`);
  const a = { point: () => V(), pos: V() }, b = { point: () => V(), pos: V() }, on = (type, giant) => ({ type, giant, rank: 'iced' }); assert.deepEqual(run([on('gather', a), on('gather', b), on('kill', a)]).cut, [0], 'only hers'); assert.deepEqual(run([on('fade', a), on('kill', a)]).cut, [0]);
});
// Mike: "When you slice two things at once on a target ... it only plays one sound ... We should have like a minimum amount of staggering of the sounds".
test('Everything one swing cuts is heard, one after another and never together, and a whole crowd doesn’t drag on', () => {
  const at = [], s = Object.assign(Object.create(Sound.prototype), { ctx: { currentTime: 5 }, chain() {}, silence() {}, sounds(e) { at.push([e.type, +(5 + this.late).toFixed(3)]); } }), cut = (type, x, more) => s.play({ type, point: V(x, 0, 0), ...more }, { pos: V() }); cut('knee', 0); cut('knee', 2.4, { again: true }); cut('kill', 12); cut('dull', 0); assert.equal(s.late, 0);
  assert.deepEqual(at, [['knee', 5], ['knee', 5.08], ['kill', 5.22], ['dull', 5]]); at.length = 0; for (let i = 0; i < 20; i++) cut('kill', 20 * i); assert.ok(at.length >= 1 && at.length < 6 && at.every(([, t]) => t <= 5.45)); s.ctx.currentTime = 9; at.length = 0; cut('armor', 0); cut('armor', 0, { clash: true }); assert.deepEqual(at, [['armor', 5], ['armor', 5]]);
});
test('A leg or a hand coming off is the kill’s own sound', () => {
  const said = [], s = Object.assign(Object.create(Sound.prototype), { ctx: { currentTime: 5, createGain: () => ({ gain: {}, connect() {} }) }, cleave: () => said.push('edge'), slice: (kind, size) => said.push(size) }); Object.defineProperty(s, 'hits', { value: {} });
  s.sever(1); assert.deepEqual(said, ['edge', 'iced']);
});
// Mike: "there's like a weird bass sound on every cut. Like even if you cut the air."
test('A slash through empty air is only a whoosh, with one axe or two: nothing low in it', async () => {
  const { Sound } = await import('../src/sound.js'); for (const twoHanded of [false, true]) { const s = Object.create(Sound.prototype), low = []; let n = 0; s.ctx = { state: 'running', currentTime: 0 }; s.dip = () => {}; s.tone = (o) => low.push(o); s.clip = (name) => low.push(name); s.puff = (o) => { n++; if (Math.min(o.from, o.to ?? o.from) < 700) low.push(o); }; s.play({ type: 'slash' }, { twoHanded, speed: 20, pos: V(), vel: V() }); assert.ok(n > 0, 'no sound at all'); assert.deepEqual(low, []); }
});
