// The keys and which ones can be used, and what holding them asks for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V } from './help.js';
const kept = {}, heard = {}; globalThis.localStorage = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = String(v); }, removeItem: (k) => { delete kept[k]; } };
globalThis.addEventListener = (type, f) => (heard[type] ||= []).push(f); globalThis.document ??= {};
const { ACTIONS, codeOf, bind, resetKeys, label, isDefault, onKeys, MAC } = await import('../src/keys.js'), { Input, controls } = await import('../src/input.js');
const input = new Input({}); input.active = true;
let t = 0, stopped = 0; const send = (type, o) => { t += 1; for (const f of heard[type]) f({ timeStamp: t, preventDefault() { stopped++; }, ...o }); }, ask = () => input.read(V(0, 0, -1), V()), code = (id) => ({ Shift: 'ShiftLeft', Control: 'ControlLeft' }[codeOf(id)] || codeOf(id));
test('Every action has its own key and a name for it', () => { assert.equal(new Set(ACTIONS.map((a) => a.code)).size, ACTIONS.length); for (const a of ACTIONS) assert.ok(a.name && label(a.code)); assert.equal(label('Mouse0'), 'Left Mouse'); assert.equal(label('ShiftRight'), 'Shift'); assert.equal(label('KeyQ'), 'Q'); });
test('Hooks reel by themselves until you hold the stop key', () => { assert.ok(ask().reel); send('keydown', { code: code('stop') }); assert.ok(ask().stop && !ask().reel); send('keyup', { code: code('stop') }); assert.ok(ask().reel); });
test('Every held action reaches the game, and a jump press counts once', () => {
  for (const [id, read] of [['forward', (i) => i.y === 1], ['back', (i) => i.y === -1], ['left', (i) => i.x === -1], ['right', (i) => i.x === 1], ['slash2', (i) => i.slash], ['rush', (i) => i.rush]]) { send('keydown', { code: code(id) }); assert.ok(read(ask()), id); send('keyup', { code: code(id) }); assert.ok(!read(ask()), id); }
  send('keydown', { code: 'Space' }); assert.ok(ask().jumpPressed); assert.ok(!ask().jumpPressed); send('keyup', { code: 'Space' });
});
test('A click with Ctrl held slashes, even where the browser calls it the right button', () => {
  for (const button of [0, 2]) { const now = () => { const i = ask(); return [i.slash, i.hooks[0]]; }; send('mousedown', { button, buttons: 1, ctrlKey: true }); assert.deepEqual(now(), [true, false]); send('mousedown', { button: 2, buttons: 3, ctrlKey: true }); assert.deepEqual(now(), [true, true]); send('mouseup', { button, buttons: 2, ctrlKey: true }); assert.deepEqual(now(), [false, true]); send('mouseup', { button: 2, buttons: 0 }); assert.deepEqual(now(), [false, false]); }
});
test('A changed key is saved, a taken one swaps, and Reset brings them all back', () => {
  let told = 0; const quiet = onKeys(() => told++); assert.equal(bind('slash2', 'KeyC'), null); assert.equal(codeOf('slash2'), 'KeyC'); assert.equal(codeOf('stop'), 'KeyF'); assert.ok(told === 1 && !isDefault() && JSON.parse(kept['jotunheim.keys']).slash2 === 'KeyC');
  assert.equal(bind('rush', 'AltRight'), null); assert.equal(codeOf('rush'), 'Alt'); send('keydown', { code: 'KeyC' }); assert.ok(ask().slash); send('keyup', { code: 'KeyC' }); assert.ok(controls().some((c) => c.keys.includes('C') && /slash/.test(c.does)));
  resetKeys(); assert.ok(isDefault() && !kept['jotunheim.keys']); quiet();
});
test('The key for infinite runes is newer than some people’s own keys, so it takes a free one and leaves theirs alone', async () => {
  kept['jotunheim.keys'] = JSON.stringify({ forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', focus: 'Shift', hook: 'KeyQ', slash: 'Mouse0', slash2: 'KeyF', stop: 'KeyC' }); const k = await import('../src/keys.js?newer');
  assert.deepEqual(['hook', 'rush', 'stop'].map(k.codeOf), ['KeyQ', 'KeyE', 'KeyC']); delete kept['jotunheim.keys'];
});
test('Keys the browser or computer needs are refused with a reason', () => { for (const c of ['Escape', 'MetaLeft', 'F5', '', ...(MAC ? [] : ['ControlLeft'])]) assert.match(bind('slash', c), /\.$/); assert.ok(isDefault()); });
test('Right click hooks, left click and F both slash, and holding either keeps the axes back', () => {
  assert.deepEqual(['hook', 'slash', 'slash2'].map(codeOf), ['Mouse2', 'Mouse0', 'KeyF']); send('keydown', { code: 'KeyF' }); send('mousedown', { button: 0, buttons: 1 }); send('keyup', { code: 'KeyF' }); assert.ok(ask().slash); send('mouseup', { button: 0, buttons: 0 }); assert.ok(!ask().slash);
});
test('Keys saved when there were two hooks carry over', async () => {
  kept['jotunheim.keys'] = JSON.stringify({ forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', hookL: 'Mouse0', hookR: 'Mouse2', jump: 'Space', slash: 'KeyV', stop: 'KeyC', burstDown: 'KeyX' }); const k = await import('../src/keys.js?old');
  assert.deepEqual(['hook', 'slash', 'slash2', 'rush'].map(k.codeOf), ['Mouse2', 'Mouse0', 'KeyV', 'KeyQ']); delete kept['jotunheim.keys'];
});

// Mike: "if you leave tutorial holding w and then play it glitches out and auto walks forward". She walked off the tower the run starts on.
test('Keys still held from the last run do nothing in a new one until they are pressed again, whatever the key', () => {
  const read = { forward: (i) => i.y, back: (i) => i.y, left: (i) => i.x, right: (i) => i.x, stop: (i) => +i.stop, rush: (i) => +i.rush, slash2: (i) => +i.slash, jump: (i) => +i.jumpPressed };
  for (const id in read) {
    send('keydown', { code: code(id) }); assert.ok(read[id](ask()), id); input.active = false; input.clear(); input.forget(); input.clear(); input.active = true; input.resume(); // out of the lesson, and Play
    assert.equal(read[id](ask()) || 0, 0, id); send('keydown', { code: code(id), repeat: true }); assert.equal(read[id](ask()) || 0, 0, `${id} repeating`);
    send('keyup', { code: code(id) }); assert.equal(read[id](ask()) || 0, 0); send('keydown', { code: code(id) }); assert.ok(read[id](ask()), `${id} again`); send('keyup', { code: code(id) }); ask();
  }
  send('keydown', { code: 'KeyW' }); input.clear(); input.resume(); assert.equal(ask().y, 1, 'back from a pause it still counts'); send('keydown', { code: 'MetaLeft' }); send('keyup', { code: 'MetaLeft' }); assert.equal(ask().y, 0, 'let go under Command'); input.held.clear();
});

// Mike: "when i grapple into a slide and charge, sometimes the charge doesn't go through".
test('A slash press is never lost beside the hook button, even when the browser leaves it out of its list of buttons', () => {
  const now = () => { const i = ask(); return [i.slash, i.hooks[0]]; }; send('mousedown', { button: 2, buttons: 2 }); assert.deepEqual(now(), [false, true]);
  send('mousedown', { button: 0, buttons: 2 }); assert.deepEqual(now(), [true, true], 'its own press is missing from the list'); send('mouseup', { button: 2, buttons: 1 }); assert.deepEqual(now(), [true, false]);
  send('mouseup', { button: 0, buttons: 1 }); assert.deepEqual(now(), [false, false], 'let go and already down again'); send('mousedown', { button: 0, buttons: 1 }); assert.deepEqual(now(), [true, false]); send('mouseup', { button: 0, buttons: 0 }); assert.deepEqual(now(), [false, false]);
});
