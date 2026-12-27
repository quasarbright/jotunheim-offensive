// The Berserk dial, the same on the screen and as the phone's button.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dial, turnDial } from '../src/dial.js';
import { RUSH } from '../src/config.js';

const fake = () => { const on = new Set(), vars = {}, secs = {}; return { on, vars, secs, lastElementChild: secs, classList: { toggle: (n, v) => (v ? on.add(n) : on.delete(n)), remove: (n) => on.delete(n) }, style: { setProperty: (k, v) => { vars[k] = v; } } }; };
// Mike: "the bottom of the dial is black, except for when it's full, that black part of the bottom of the dial says press Q".
test('The dial is ready only when it is full, and in Berserk it counts down the seconds', () => {
  const e = fake(); turnDial(e, { left: 0.999, on: false }); assert.deepEqual([...e.on], []); assert.equal(e.vars['--left'], '0.999'); assert.equal(e.secs.textContent ?? '', '');
  turnDial(e, { left: 1, on: false }); assert.deepEqual([...e.on], ['full']); turnDial(e, { left: 1, on: true }); assert.deepEqual([...e.on], ['raging']); assert.equal(e.secs.textContent, String(RUSH.time));
  turnDial(e, { left: 0.01, on: true }); assert.equal(e.secs.textContent, '1'); turnDial(e, { left: 0, on: false }); assert.deepEqual([...e.on], []); assert.equal(e.secs.textContent, '');
});
test('It says what to press', () => { assert.ok(dial('Tap').includes('<p class="press">Tap</p>')); assert.ok(!/NaN|undefined/.test(dial('Tap'))); });
test('Pressing too soon never takes the glow off a dial that fills right after', () => {
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8'); assert.match(css, /\.dial\.full canvas \{ filter: drop-shadow/); const e = fake(); e.on.add('soon'); turnDial(e, { left: 1, on: false }); assert.deepEqual([...e.on], ['full']);
});
test('Every bonus has a name, and one without is never shown', async () => {
  const { bonusLines } = await import('../src/hud.js'); assert.deepEqual(bonusLines({ perfect: 300, nonsense: 900 }), [['Berserk Attack', 300]]);
});
