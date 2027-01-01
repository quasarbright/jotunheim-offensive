// Mike, 2026-12-31: "make it random which armor a warrior has, and each armor piece becomes more likely over time".
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPAWN } from '../src/config.js';
import { Game } from '../src/game.js';
import { V, city, fresh, input, charge, has } from './help.js';

const PIECES = ['armL', 'armR', 'legL', 'legR'], worn = (t) => PIECES.filter((n) => t.armor[n]);
const dressed = (g, kills) => { const t = g.addGiant(V(0, 0, 0), 0, true); g.kills = kills; g.dress(t); g.giants.length = 0; return worn(t); };
test('Every warrior starts with both arms armored, his legs are as likely armored as config says, more so late in a run, and one leg at least is always bare, and never a helmet', () => {
  for (const [kills, want] of [[SPAWN.armor.from, SPAWN.armor.legs[0]], [(SPAWN.armor.from + SPAWN.armor.to) / 2, (SPAWN.armor.legs[0] + SPAWN.armor.legs[1]) / 2], [SPAWN.armor.to, SPAWN.armor.legs[1]], [99, SPAWN.armor.legs[1]]]) {
    const g = fresh(), n = 1000, all = Array.from({ length: n }, () => dressed(g, kills)); assert.ok(all.every((w) => w.includes('armL') && w.includes('armR') && w.length < 4)); assert.ok(!g.addGiant(V(0, 0, 0), 0, true).helmet); g.giants.length = 0;
    for (const p of ['legL', 'legR']) { const share = all.filter((w) => w.includes(p)).length / n; assert.ok(Math.abs(share - want * (1 - want / 2)) < 0.05, `${p} at ${kills}: ${share}`); }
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
