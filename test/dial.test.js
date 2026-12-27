// The Berserk bear, the same on the screen and as the phone's button.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dial, turnDial, redness } from '../src/dial.js';
import { RUSH } from '../src/config.js';

const fake = () => { const on = new Set(), vars = {}, secs = {}; return { on, vars, secs, lastElementChild: secs, classList: { toggle: (n, v) => (v ? on.add(n) : on.delete(n)), remove: (n) => on.delete(n) }, style: { setProperty: (k, v) => { vars[k] = v; } } }; };
// Mike: "instead of having a dial that fills up, we could just have the bear get more and more red. And then once the bear is full, its eyes can glow."
test('The bear gets redder all the way, and the last step to full is a big one', () => {
  let was = -1; for (let i = 0; i < 100; i++) { const r = redness(i / 100); assert.ok(r > was && r <= 0.85); was = r; } assert.equal(redness(1), 1); assert.equal(redness(0.5, true), 0.5);
});
test('His eyes glow only when he is full', () => {
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8'); assert.match(css, /\.dial \.aura, \.dial \.eyes \{ opacity: 0; \}/); assert.match(css, /\.dial\.full :is\(\.aura, \.eyes\) \{ opacity: 1; \}/); assert.doesNotMatch(css, /\.dial\.raging \.eyes/);
});
test('He is ready only when he is full, and in Berserk it counts down the seconds', () => {
  const e = fake(); turnDial(e, { left: 0.999, on: false }); assert.deepEqual([...e.on], []); assert.equal(e.vars['--left'], '0.999'); assert.equal(e.secs.textContent ?? '', '');
  turnDial(e, { left: 1, on: false }); assert.deepEqual([...e.on], ['full']); turnDial(e, { left: 1, on: true }); assert.deepEqual([...e.on], ['raging']); assert.equal(e.secs.textContent, String(RUSH.time));
  turnDial(e, { left: 0.01, on: true }); assert.equal(e.secs.textContent, '1'); turnDial(e, { left: 0, on: false }); assert.deepEqual([...e.on], []); assert.equal(e.secs.textContent, '');
});
test('It says what to press', () => { assert.ok(dial('Tap').includes('<p class="press">Tap</p>')); assert.ok(!/NaN|undefined/.test(dial('Tap'))); });
test('Pressing too soon never takes the glow off a bear that fills right after', () => {
  const e = fake(); e.on.add('soon'); turnDial(e, { left: 1, on: false }); assert.deepEqual([...e.on], ['full']);
});
test('Every bonus has a name, and one without is never shown', async () => {
  const { bonusLines } = await import('../src/hud.js'); assert.deepEqual(bonusLines({ perfect: 300, nonsense: 900 }), [['Berserk Attack', 300]]);
});
