// Mike, 2027-01-01: "being stunned or frozen or whatever should reduce the number of tokens available to enemies, because it's kind of bullshit if you get hit by something when you're stunned."
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, has, input } from './help.js';
import { STRUGGLE, STUN, TICK, TOKENS } from '../src/config.js';
import { handOut } from '../src/tokens.js';
import { checkRides } from '../src/valkyrie.js';
import { breathed } from '../src/beli.js';
import { flyBall } from '../src/iceball.js';
import { flyShards } from '../src/icicles.js';

const KINDS = ['kick', 'beam', 'stomp', 'wolf', 'swat', 'spear', 'ice'];
const down = (kind, at = V(0, 60, 60)) => { const g = fresh(at), p = g.player; g.hearts = 3; if (kind === 'ice') p.freeze(STRUGGLE.ice(g.lost)); else p.knock(kind, V(0, 0, 1)); g.events.length = 0; return { g, p }; };
// Somebody rested with her in sight, who begins as soon as he may.
const eager = (kind) => ({ pos: V(0, 62, 20), perched: true, rides: kind === 'charge', mounted: true, aloft: kind === 'spell', stage: { laser: 'rest', spell: 'wait', charge: 'ride' }[kind], left: 0, due: 1, seen: 9, casting: false });

test('Every blow that takes control away is in the list', () => { const timed = Object.keys(STUN).filter((k) => !['out', 'up', 'safe', 'longest', 'wall'].includes(k)); assert.deepEqual([...timed, 'ice'].sort(), [...KINDS].sort()); });
for (const kind of KINDS) {
  test(`${kind}: nobody begins while she can't do a thing, or for half a second after, and then they do`, () => {
    for (const on of [true, false]) { const was = TOKENS.on; TOKENS.on = on; try { for (const attack of ['laser', 'spell', 'charge']) {
      const { g, p } = down(kind), t = eager(attack); g.giants = [t]; for (let i = 0; i < 100; i++) { handOut(g); assert.ok(t.heldOff, `${attack}, tokens ${on}`); }
      p.stun = p.frozen = null; let n = 0; while (n < 200) { handOut(g); if (!t.heldOff) break; n++; } assert.ok(n * TICK >= TOKENS.eases - 2 * TICK && n * TICK < TOKENS.eases + 0.3, `${attack}, tokens ${on}: ${n * TICK}`);
    } } finally { TOKENS.on = was; } }
  });
  test(`${kind}: a beam, a spell and a spear already on their way take no heart`, () => {
    const beam = down(kind), giant = { source: V(0, 80, 0), pos: V(0, 80, 0) }; beam.g.burn(giant); assert.equal(beam.g.hearts, 3); assert.ok(giant.burned); assert.ok(!has(beam.g.events, 'burned') && has(beam.g.events, 'spellbreak'));
    const star = down(kind), w = star.g.addWitch(V(0, 60, 40), 'star'); w.here = 1; const s = { pos: star.p.pos.clone(), was: star.p.pos.clone(), vel: V(0, 0, 40), far: 0, age: 1, left: 5 }; w.spell = s; Object.defineProperty(w, 'coming', { get: () => true }); w.touches = () => true; star.g.events.length = 0; star.g.checkStar(w, s); assert.equal(star.g.hearts, 3); assert.equal(w.spell, null); assert.ok(has(star.g.events, 'spellbreak'));
    const ride = down(kind), v = { rides: true, charging: true, mounted: true, met: false, tip: V(), way: V(0, 0, 1), comes: () => ({ near: 0, due: 9 }), away() {} }; ride.g.giants = [v]; checkRides(ride.g); assert.equal(ride.g.hearts, 3);
  });
}
// Everything that can already be on its way, put on her while she can't do a thing and again 0.4 s after. Each is the real one's own check.
const SHOTS = {
  beam: (g) => { const t = { perched: true, source: V(0, 80, 0), pos: V(0, 80, 0) }; if (!g.player.safe) g.burn(t); }, // as `checkGiantHits` does
  spell: (g) => { const p = g.player, w = g.addWitch(V(0, 60, 40), 'star'); w.here = 1; const s = w.spell = { pos: p.pos.clone(), was: p.pos.clone(), vel: V(0, 0, 40), far: 0, age: 1, left: 5 }; Object.defineProperty(w, 'coming', { get: () => true }); w.touches = () => true; g.checkStar(w, s); },
  spear: (g) => { const all = g.giants; g.giants = [{ rides: true, charging: true, mounted: true, met: false, tip: V(), way: V(0, 0, 1), comes: () => ({ near: 0, due: 9 }), away() {} }]; checkRides(g); g.giants = all; },
  breath: (g) => breathed(g, { king: true, air: { stage: 'out', t: 0.5, hit: false, way: V(0, 0, 1) }, joints: { mouth: g.player.pos.clone().add(V(0, 0, -30)) }, inBreath: () => true }),
  ball: (g) => { const p = g.player; g.ball = { by: {}, pos: p.pos.clone().add(V(0, 0, -1)), was: p.pos.clone().add(V(0, 0, -3)), vel: V(0, 0, 95), age: 1, back: false }; flyBall(g); },
  icicles: (g) => { const t = g.addBigWitch(V(0, 60, 20), 'glacier'); g.giants = []; t.shards = [{ n: 0, pos: g.player.pos.clone(), was: g.player.pos.clone(), way: V(0, 0, 1), speed: 90, age: 1, left: 50, told: true }]; flyShards(g, t, TICK); },
};
test('Every shot hurts her when she could have done something', () => { for (const k in SHOTS) { const g = fresh(V(0, 60, 60)); g.hearts = 3; SHOTS[k](g); assert.ok(g.hearts < 3, k); } });
for (const kind of KINDS) test(`${kind}: no shot already on its way takes a heart, then or 0.4 s after`, () => {
  for (const k in SHOTS) for (const after of [false, true]) { const { g, p } = down(kind, V(0, 200, 60)); if (after) { for (let i = 0; i < 400 && p.helpless; i++) g.tick(input(p)); assert.ok(!p.helpless); for (let i = 0; i < 0.4 / TICK; i++) g.tick(input(p)); } const had = g.hearts; SHOTS[k](g); assert.equal(g.hearts, had, `${k}, ${after ? 'just after' : 'during'}`); assert.ok(had === 3); }
});
test('The very same beam, spell and spear do hurt her when she could have done something', () => {
  const g = fresh(V(0, 60, 60)); g.hearts = 3; g.burn({ source: V(0, 80, 0) }); assert.ok(g.hearts < 3); assert.equal(g.player.stun.kind, 'beam');
  const r = fresh(V(0, 60, 60)); r.hearts = 3; r.giants = [{ rides: true, charging: true, mounted: true, met: false, tip: V(), way: V(0, 0, 1), comes: () => ({ near: 0, due: 9 }), away() {} }]; checkRides(r); assert.ok(r.hearts < 3);
  const w = fresh(V(0, 60, 60)), t = w.addWitch(V(0, 60, 40), 'star'); w.hearts = 3; t.here = 1; t.spell = { pos: w.player.pos.clone(), was: w.player.pos.clone(), vel: V(0, 0, 40), far: 0, age: 1, left: 5 }; Object.defineProperty(t, 'coming', { get: () => true }); t.touches = () => true; w.checkStar(t, t.spell); assert.ok(w.hearts < 3); assert.ok(w.player.iced);
});
