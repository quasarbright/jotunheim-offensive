// The hook on a witch, the wolf or the valkyrie is drawn on the body you see, all the time she's on it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { V, city } from './help.js';
import { THREE } from '../src/math.js';
import { TICK } from '../src/config.js';
import { MOVES } from '../src/moves.js';
import { bite, seat, seated } from '../src/art/stick.js';
import { HexArt } from '../src/art/hex.js';
import { SisterArt } from '../src/art/smallhex.js';
import { BigHexArt } from '../src/art/bighex.js';
import { RiderArt } from '../src/art/rider.js';
import { WolfArt } from '../src/art/wolf-art.js';
import { LOOKS } from '../src/bigwitch.js';

const AT = V(0, 34, 104), scene = () => new THREE.Scene(), eye = { eye: V(0, 40, 150) }, KINDS = {
  valkyrie: [(g) => g.addValkyrie(AT.clone()), () => new RiderArt(scene())], 'valkyrie on foot': [(g) => Object.assign(g.addValkyrie(V(0, 0, 104)), { mounted: false }), () => new RiderArt(scene())], wolf: [(g) => g.addWolf(V(0, 0, 104)), () => new WolfArt(scene())],
  ...Object.fromEntries(['star', 'sun', 'dead'].map((k) => ['small ' + k, [(g) => g.addWitch(AT.clone(), k), () => (k === 'star' ? new HexArt(scene()) : new SisterArt(scene(), k))]])), ...Object.fromEntries(LOOKS.map((k) => ['big ' + k, [(g) => g.addBigWitch(AT.clone(), k), () => new BigHexArt(scene(), k)]])) };
const on = (art, at) => { const b = bite(art.group, at, at.clone().add(V(0, 0, 30))), c = bite(art.group, at, at.clone().add(V(0, 0, -30))); return Math.min(b.at.distanceTo(at), c.at.distanceTo(at)); };
for (const [name, [add, draw]] of Object.entries(KINDS)) test(`The hook sits on the ${name} and not in the air beside it`, () => {
  const g = new Game(city, { seed: 7, giants: false }); g.player.reset(V(0, 35, 140)); const t = add(g), art = Object.assign(draw(), eye), from = V(8, 38, 130); t.here = 1; for (let i = 0; i < 20; i++) { t.tick(g.player, g.giants, TICK); t.here = 1; art.update(t, 1, TICK); }
  for (const c of t.capsules()) {
    const h = { state: 'flying', giant: t, bone: c.bone, target: c.a.clone().lerp(c.b, 0.5).add(V(0, c.r, 0)), turn: new THREE.Quaternion() }; h.local = t.toLocal(h.bone, h.target); let turned = null;
    for (let i = 0; i < 40; i++) { t.tick(g.player, g.giants, TICK); t.here = 1; const alpha = (i * 0.37) % 1; art.update(t, alpha, TICK); if (i === 5) h.state = 'attached'; seat(h, art, from, alpha); const s = seated(h); assert.notEqual(s, h); if (i % 19 === 0) assert.ok(on(art, s.target) < 0.01, `${c.bone} ${i}: ${on(art, s.target)} m off`); if (turned) assert.ok(s.turn.angleTo(turned) < 0.6, `it jerks round: ${s.turn.angleTo(turned)}`); turned = s.turn.clone(); }
    h.state = 'returning'; h.giant = null; const last = seated(h).target.clone(); seat(h, null, from); assert.ok(seated(h).target.equals(last)); h.state = 'idle'; seat(h, null, from); assert.equal(seated(h), h);
  }
});
test('A replay, which makes the spot anew every step, leaves the hook where it is', () => {
  const g = new Game(city, { seed: 7, giants: false }); g.player.reset(V(0, 35, 140)); const t = g.addValkyrie(AT.clone()), art = Object.assign(new RiderArt(scene()), eye), c = (t.tick(g.player, g.giants, TICK), art.update(t, 1, TICK), t.capsules().at(-1)), h = { state: 'attached', giant: t, bone: c.bone, target: c.b.clone(), turn: new THREE.Quaternion() }; h.local = t.toLocal(h.bone, h.target); seat(h, art, V(8, 38, 130), 1, TICK); const s = seated(h);
  for (let i = 0; i < 20; i++) { t.tick(g.player, g.giants, TICK); art.update(t, 1, TICK); h.local = h.local.clone(); seat(h, art, V(8, 38, 130), 1, TICK); assert.equal(seated(h), s); }
});
test('When the horse it was in breaks, the hook slides over to her and never jumps, and not onto her spear', () => {
  const g = new Game(city, { seed: 7, giants: false }); g.player.reset(V(0, 35, 140)); const t = g.addValkyrie(AT.clone()), art = Object.assign(new RiderArt(scene()), eye), step = () => { t.tick(g.player, g.giants, TICK); art.update(t, 1, TICK); }; step(); const c = t.capsules().at(-1), h = { state: 'attached', giant: t, bone: c.bone, target: c.b.clone(), turn: new THREE.Quaternion() }; h.local = t.toLocal(h.bone, h.target); seat(h, art, V(8, 38, 130), 1, TICK);
  t.unseat(V()); let was = seated(h).target.clone(), far = 0, most = 0; for (let i = 0; i < 20; i++) { step(); seat(h, art, V(8, 38, 130), 1, TICK); const at = seated(h).target; most = Math.max(most, at.distanceTo(was)); far += at.distanceTo(was); was = at.clone(); } assert.ok(far > 1, 'it went over to her'); assert.ok(most < 0.45 * far, `${most} m of ${far} m in one step`); assert.ok(on(art, was) < 0.01);
});
test('What pulls her is still the spot the rules have', () => {
  const m = MOVES.find((q) => q.id === 'hook-rider'); assert.ok(m); const h = { state: 'attached', giant: null, target: V(1, 2, 3) }; seat(h, null, V()); assert.equal(seated(h), h); assert.ok(h.target.equals(V(1, 2, 3)));
});
