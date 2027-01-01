// Mike, 2026-12-31: "make it random which armor a warrior has, and each armor piece becomes more likely over time".
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPAWN } from '../src/config.js';
import { Game } from '../src/game.js';
import { V, city, fresh, input, charge, has } from './help.js';

const PIECES = ['armL', 'armR', 'legL', 'legR'], worn = (t) => PIECES.filter((n) => t.armor[n]);
const dressed = (g, kills) => { const t = g.addGiant(V(0, 0, 0), 0, true); g.kills = kills; g.dress(t); g.giants.length = 0; return worn(t); };
test('Each piece of a warrior’s armor is as likely as config says, at the start and late in a run, and he always has one, and a limb that’s bare, and never a helmet', () => {
  for (const kills of [SPAWN.armor.from, SPAWN.armor.to, 99]) {
    const g = fresh(), n = 1500, all = Array.from({ length: n }, () => dressed(g, kills)); assert.ok(all.every((w) => w.length && w.length < 4)); assert.ok(!g.addGiant(V(0, 0, 0), 0, true).helmet); g.giants.length = 0; if (kills === SPAWN.armor.from) assert.equal(new Set(all.map(String)).size, 14, 'every mix turns up');
    for (const p of PIECES) { const [a, b] = SPAWN.armor[p], want = kills > SPAWN.armor.from ? b : a, of = (f) => PIECES.reduce((m, q) => m * f(SPAWN.armor[q][kills > SPAWN.armor.from ? 1 : 0]), 1), none = of((v) => 1 - v), every = of((v) => v), share = all.filter((w) => w.includes(p)).length / n; assert.ok(Math.abs(share - want - none / 4 + every / 4) < 0.05, `${p} at ${kills}: ${share}`); }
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
