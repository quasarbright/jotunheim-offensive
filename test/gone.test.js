// A witch who has left can't be seen. Mike: "you still see her after she leaves but you can't attack her".
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { V, fresh } from './help.js';
import { LOOKS } from '../src/bigwitch.js';
import { BigHexArt } from '../src/art/bighex.js';
import { HexArt } from '../src/art/hex.js';
import { shown } from '../src/art/look.js';
import { TICK } from '../src/config.js';
import { THREE } from '../src/math.js';

const smooth = (k) => k * k * (3 - 2 * k);

const KINDS = ['small', ...LOOKS], AT = V(0, 11, 104), FAR = V(0, 1.03, 175);
const add = (g, kind, at = AT) => { const t = kind === 'small' ? g.addWitch(at.clone()) : g.addBigWitch(at.clone(), kind), art = kind === 'small' ? new HexArt(new THREE.Scene()) : new BigHexArt(new THREE.Scene(), kind); t.here = 1; t.next('wait', 99); return { t, art, kind }; };
const leave = ({ t }) => { if (t.vanish) t.vanish(); else t.next('go', 1); };
const hook = (p, t) => Object.assign(p.hooks[0], { state: 'attached', giant: t });
// What can go on while she leaves, `i` ticks in.
const WAYS = {
  'left alone': () => {},
  hurt: ({ t, art }, i) => { if (i === 5) { if (t.hurtHand) t.hurtHand('R'); art.hurt = 1; } },
  'hurt in both hands': ({ t }, i) => { if (i === 5 && t.hurtHand) { t.hurtHand('L'); t.hurtHand('R'); } },
  stunned: ({ t }, i) => { if (i === 5 && 'dazed' in t) t.dazed = 2; },
  hooked: ({ t }, i, p) => { if (i === 5) hook(p, t); if (i === 60) p.hooks[0].state = 'idle'; },
  interrupted: ({ t }, i) => { if (i === 0 && t.stop) { t.stage = 'raise'; t.stop(); leave({ t }); } },
};
// As the card gets it: a fade of exactly 0 never reaches it, and she's drawn as strongly as the witch before her.
const check = ({ t, art, kind }, how) => {
  const seen = shown(art), k = art.material.blendAlpha, say = `${kind}, ${how}, ${t.stage}, here ${t.here.toFixed(3)}, drawn at ${k}`;
  if (smooth(t.here) <= 0.004) assert.ok(!seen, `still there after she left: ${say}`);
  if (seen) { assert.ok(k > 0, say); if (t.buried) assert.ok(k < 0.11, `plain to see and can't be hit: ${say}`); }
  if (!t.buried) assert.ok(seen, `can be hit and isn't there: ${say}`);
};

for (const kind of KINDS) test(`${kind}: whatever happens while she leaves, she's gone once she's gone`, () => {
  for (const [how, act] of Object.entries(WAYS)) {
    const g = fresh(FAR.clone()), p = g.player, w = add(g, kind); let low = 1; leave(w);
    for (let i = 0; i < 400; i++) { act(w, i, p); w.t.tick(p, g.giants, TICK); w.art.update(w.t, 1, TICK); check(w, how); low = Math.min(low, w.t.here); }
    if (how === 'left alone') assert.equal(low, 0, 'she never left');
  }
});
test('With two witches, the one who stays doesn’t bring back the one who left', () => {
  for (const kind of KINDS) for (const other of KINDS) { const g = fresh(FAR.clone()), a = add(g, kind), b = add(g, other, V(20, 14, 104)); leave(a); for (let i = 0; i < 150; i++) { a.t.tick(g.player, g.giants, TICK); for (const w of [a, b]) { w.art.update(w.t, 1, TICK); check(w, `beside ${other}`); } } assert.ok(shown(b.art)); }
});
test('The game asks the same question before it draws anybody', () => {
  const s = readFileSync(new URL('../src/render.js', import.meta.url), 'utf8'); assert.match(s, /a\.group\.visible = shown\(a\)/); assert.ok(!/a\.group\.visible = !a\.broken/.test(s));
});
