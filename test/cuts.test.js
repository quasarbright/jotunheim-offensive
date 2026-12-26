import test from 'node:test';
import assert from 'node:assert/strict';
import { V } from '../src/math.js';
import { Sound } from '../src/sound.js';

// A Sound with nothing behind it that only counts how often the blade is heard going in.
const heard = (e) => { let n = 0; const s = new Proxy(Object.create(Sound.prototype), { get: (o, k) => (k === 'play' ? Sound.prototype.play : k === 'cleave' ? () => { n++; } : k === 'ctx' ? { currentTime: 0, state: 'running' } : k === 'voices' ? [] : k in o && typeof o[k] !== 'function' ? o[k] : () => ({})) });
  s.play({ point: V(), giant: { point: () => V(), pos: V() }, rank: 'iced', ...e }, { pos: V(), speed: 30, vel: V(), prevPos: V(), forward: V(0, 0, -1) }); return n; };

test('Every kind of cut starts with the same sound of the blade going in, once', () => { for (const type of ['eyes', 'knee', 'evade', 'sever', 'chip', 'kill']) assert.equal(heard({ type }), 1, type); assert.equal(heard({ type: 'knee', again: true }), 0); assert.equal(heard({ type: 'miss' }), 0); });
