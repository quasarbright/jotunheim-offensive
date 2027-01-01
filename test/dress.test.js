// Mike, 2026-12-31: "make it random which armor a warrior has, and each armor piece becomes more likely over time".
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPAWN } from '../src/config.js';
import { Game } from '../src/game.js';
import { V, city, fresh, input, charge, has } from './help.js';

const PIECES = ['armL', 'armR', 'legL', 'legR'], worn = (t) => PIECES.filter((n) => t.armor[n]);
const dressed = (g, kills) => { const t = g.addGiant(V(0, 0, 0), 0, true); g.kills = kills; g.dress(t); g.giants.length = 0; return worn(t); };
test('A warrior mostly has one armored arm and one bare one, either side; the rest, and armor on his legs, go by config and how late it is in the run. One leg at least is always bare, and never a helmet', () => {
  const A = SPAWN.armor, mid = ([a, b]) => (a + b) / 2; for (const [kills, now] of [[A.from, ([a]) => a], [(A.from + A.to) / 2, mid], [A.to, ([, b]) => b], [99, ([, b]) => b]]) {
    const g = fresh(), n = 1500, all = Array.from({ length: n }, () => dressed(g, kills)), share = (f) => all.filter(f).length / n, near = (got, want, what) => assert.ok(Math.abs(got - want) < 0.05, `${what} at ${kills}: ${got}, not ${want}`), L = (w) => w.includes('armL'), R = (w) => w.includes('armR');
    assert.ok(all.every((w) => w.length < 4 && !(w.includes('legL') && w.includes('legR')))); assert.ok(!g.addGiant(V(0, 0, 0), 0, true).helmet); g.giants.length = 0;
    near(share((w) => !L(w) && !R(w)), now(A.bare), 'both bare'); near(share((w) => L(w) && R(w)), now(A.both), 'both armored'); const one = 1 - now(A.bare) - now(A.both); assert.ok(one > 0.5); near(share((w) => L(w) && !R(w)), one / 2, 'left'); near(share((w) => R(w) && !L(w)), one / 2, 'right');
    const legs = now(A.legs); for (const p of ['legL', 'legR']) near(share((w) => w.includes(p)), legs * (1 - legs / 2), p);
  }
});
test('The same run deals the same armor', () => {
  const deal = () => { const g = new Game(city, { seed: 11 }); g.kills = g.killsSeen = 12; const out = []; for (let i = 0; i < 1500; i++) { g.tick(input(g.player)); for (const e of g.events) if (e.type === 'spawn' && e.giant.warrior) out.push(worn(e.giant).join()); g.events.length = 0; } return out; };
  const a = deal(); assert.ok(a.length > 0); assert.deepEqual(a, deal());
});
test('What a warrior doesn’t wear can be cut at once, and what he does wear breaks first', () => {
  for (const [part, piece, cut] of [['neckSpot', 'helmet', 'kill'], ['calfL', 'legL', 'knee'], ['wristR', 'armR', 'evade']]) for (const on of [false, true]) {
    const g = fresh(V(0, 20, 30)), t = g.addGiant(V(0, 0, 0), 0, true); t.helmet = piece === 'helmet' && on; for (const n in t.armor) t.armor[n] = n === piece && on;
    charge(g.player); g.swing = { near: 9 }; g.events.length = 0; g.cut(t, part, 30); assert.equal(has(g.events, cut), !on, `${part} ${on}: ${g.events.map((e) => e.type)}`); assert.equal(has(g.events, 'helmet') || has(g.events, 'armor'), on);
  }
});
