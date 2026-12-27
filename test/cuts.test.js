import test from 'node:test';
import assert from 'node:assert/strict';
import { V } from '../src/math.js';
import { Sound } from '../src/sound.js';

// A Sound with nothing behind it that only counts how often the blade is heard going in.
const heard = (e) => { let n = 0; const s = new Proxy(Object.create(Sound.prototype), { get: (o, k) => (k === 'play' ? Sound.prototype.play : k === 'cleave' ? () => { n++; } : k === 'ctx' ? { currentTime: 0, state: 'running' } : k === 'voices' ? [] : k in o && typeof o[k] !== 'function' ? o[k] : () => ({})) });
  s.play({ point: V(), giant: { point: () => V(), pos: V() }, rank: 'iced', ...e }, { pos: V(), speed: 30, vel: V(), prevPos: V(), forward: V(0, 0, -1) }); return n; };

test('Every kind of cut starts with the same sound of the blade going in, once', () => { for (const type of ['eyes', 'knee', 'evade', 'sever', 'chip', 'kill']) assert.equal(heard({ type }), 1, type); assert.equal(heard({ type: 'knee', again: true }), 0); assert.equal(heard({ type: 'miss' }), 0); });

// Mike: "a lot of weird little sparkly noises after a witch dies that make it sound like another witch is shooting you". Ringing glass is how she gathers and sends a spell, so nothing after her death may ring.
test('Nothing rings after a witch dies, and notes she still had to play stop', () => {
  const run = (list) => { const rung = [], cut = [], s = new Proxy(Object.assign(Object.create(Sound.prototype), { casting: [] }), { get: (o, k) => (['play', 'silence', 'casts', 'hexbreak', 'icetap'].includes(k) ? Sound.prototype[k] : k === 'glass' ? (f) => rung.push(f) : k === 'place' ? () => ({ gain: { setTargetAtTime: (v) => cut.push(v) } }) : k === 'ctx' ? { currentTime: s.now, state: 'running' } : k === 'voices' ? [] : k in o && typeof o[k] !== 'function' ? o[k] : () => {}) }); s.now = 0;
    for (const e of list) { s.now += 0.1; s.play({ point: V(), ...e }, { pos: V(), speed: 30, vel: V(), prevPos: V(), forward: V(0, 0, -1) }); } return { rung: rung.length, cut }; };
  for (const how of ['crumble', 'cut', 'bolt', 'sent']) for (const big of [false, true]) assert.equal(run([{ type: 'hexbreak', how, big }]).rung, 0, how); for (const big of [0.1, 0.2, 0.5, 0.7]) assert.equal(run([{ type: 'icetap', big, hard: 9 }]).rung, 0, `a piece of ${big}`);
  const a = { point: () => V(), pos: V() }, b = { point: () => V(), pos: V() }, on = (type, giant) => ({ type, giant, rank: 'iced' }); assert.deepEqual(run([on('gather', a), on('gather', b), on('kill', a)]).cut, [0], 'only hers'); assert.deepEqual(run([on('fade', a), on('chip', a)]).cut, [0]);
});
