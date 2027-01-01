// Attack tokens. Mike, 2027-01-01, about Doom's demons sharing a limited number of attacks: "Yeah, let's try that. No need to wait."
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run } from './help.js';
import { TICK, TOKENS } from '../src/config.js';
import { allowed, handOut, kindOf } from '../src/tokens.js';

// A crowd that only does what the tokens let it: each takes its `long` seconds over an attack and then rests.
const crowd = (kinds, kills = 0) => {
  const g = fresh(V(0, 1.03, 60)); g.spawning = false; g.kills = kills; g.look = V(0, 0, -1); g.player.input = { look: V(0, 0, -1), eye: g.player.pos.clone() };
  g.giants = kinds.map(([kind, x, z]) => ({ kind, pos: V(x, 20, z), perched: true, rides: kind === 'charge', mounted: true, aloft: kind === 'spell', stage: { laser: 'rest', spell: 'wait', charge: 'ride' }[kind], left: 0, due: 1, seen: 9, casting: false, began: [] })); return g;
};
const play = (g, secs, each = () => {}) => { for (let i = 0; i < secs / TICK; i++) { handOut(g); for (const t of g.giants) { t.left -= TICK; if (t.casting) { if (t.left <= 0) { t.casting = false; t.stage = { laser: 'rest', spell: 'wait', charge: 'ride' }[t.kind]; t.left = 1; } } else if (t.left <= 0) { t.due = 1; if (!t.heldOff && !t.dead) { t.casting = true; t.stage = 'busy'; t.left = 3; t.began.push(i * TICK); } } } each(i * TICK); } };
const many = (kind, n) => Array.from({ length: n }, (_, i) => [kind, Math.sin(i * 2.4) * 70, 60 + Math.cos(i * 2.4) * 70]);

test('Never more at it than there are tokens, of each kind on its own, and more the more you’ve killed', () => {
  for (const kills of [0, 20, 60, 120, 300]) { const g = crowd([...many('laser', 12), ...many('spell', 12), ...many('charge', 6)], kills), most = { laser: 0, spell: 0, charge: 0 }; play(g, 40, () => { for (const k in most) most[k] = Math.max(most[k], g.giants.filter((t) => t.kind === k && t.casting).length); }); for (const k in most) { assert.ok(most[k] <= allowed(k, kills), `${k} ${kills}: ${most[k]}`); assert.ok(most[k] >= Math.min(2, allowed(k, kills)), `${k} ${kills}: ${most[k]}`); } }
  for (const k of ['laser', 'spell', 'charge']) assert.ok(allowed(k, 0) === 1 && allowed(k, 100) > allowed(k, 99));
});
test('Nobody waits forever, behind you or far away, but whoever is in front of you gets more turns', () => {
  const g = crowd([...many('laser', 8)], 20); play(g, 120); for (const t of g.giants) assert.ok(t.began.length >= 3, `${t.pos.z}: ${t.began.length}`); const turns = (front) => { const of = g.giants.filter((t) => (t.pos.z < 40) === front); return of.reduce((n, t) => n + t.began.length, 0) / of.length; }; assert.ok(turns(true) >= turns(false));
});
test('No two begin in the same moment, and those of one kind never fall into a beat', () => {
  const run = (kills) => { const g = crowd([...many('laser', 8), ...many('spell', 8), ...many('charge', 4)], kills); play(g, 60); return g; }, starts = (g) => g.giants.flatMap((t) => t.began).sort((a, b) => a - b), apart = (at, least) => { for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] > least, `${at[i - 1]} ${at[i]}`); return at.length; };
  const g = run(300), few = apart(starts(run(60)), 0.5), many1 = apart(starts(g), 0.2); assert.ok(many1 > 1.3 * few, `deep into a run they come faster: ${few}, ${many1}`);
  const one = g.giants.filter((t) => t.kind === 'laser').flatMap((t) => t.began).sort((a, b) => a - b), gaps = new Set(one.slice(1).map((x, i) => (x - one[i]).toFixed(1))); assert.ok(gaps.size > 4, [...gaps].join());
});
test('A token comes back when he’s dead, and when he doesn’t use it', () => {
  const g = crowd([['laser', 0, 0], ['laser', 10, 0]], 0), [a, b] = g.giants; play(g, 1); const [on, off] = a.casting ? [a, b] : [b, a]; assert.ok(on.casting && !off.casting); on.dead = true; play(g, 1.5); assert.ok(off.casting);
  const h = crowd([['laser', 0, 0], ['laser', 60, 60]], 0), lazy = h.giants[0]; Object.defineProperty(lazy, 'casting', { get: () => false, set() {} }); Object.defineProperty(lazy, 'stage', { get: () => 'rest', set() {} }); play(h, 6); assert.ok(h.giants[1].began.length);
});
test('The queens of the dead need none, and raised ones use the same as everybody', () => {
  const g = fresh(V(0, 1.03, 60)); assert.equal(kindOf(g.addWitch(V(0, 30, 0), 'dead')), null); const t = g.addValkyrie(V(0, 30, 0)); t.raised = true; assert.equal(kindOf(t), 'charge'); assert.ok(TOKENS.keeps > 0);
});
