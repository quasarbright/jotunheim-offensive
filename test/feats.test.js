import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FEATS, LEFT_OUT, GROUPS, nameOf, earned, load } from '../src/feats.js';
import { BONUS } from '../src/hud.js';
import { WORDS, MULTI } from '../src/effects.js';
import { percent } from '../ui/feats-screen.js';

test('Every kill name, cut and bonus is on the Feats screen, or has a reason not to be', () => {
  const all = [...Object.keys(WORDS), ...Object.keys(BONUS), ...MULTI.map((m, i) => m && `multi${i}`).filter(Boolean)];
  for (const id of all) assert.ok(FEATS.includes(id) || LEFT_OUT[id], `${id} isn’t on the Feats screen: put it in GROUPS in src/feats.js, or say why not in LEFT_OUT`);
  for (const id of [...FEATS, ...Object.keys(LEFT_OUT)]) assert.ok(all.includes(id), `${id} doesn’t exist any more`);
});
test('No name is on the screen twice, and each has words', () => { const names = FEATS.map(nameOf); assert.ok(names.every(Boolean)); assert.equal(new Set(names).size, names.length); assert.equal(new Set(FEATS).size, FEATS.length); assert.ok(GROUPS.every(([enemy, ...l]) => enemy && l.every((x) => x.length))); });
test('A kill does the names its report showed, and nothing it didn’t', () => {
  assert.deepEqual(earned({ type: 'kill', rank: 'iced', streak: 1, bonuses: { dash: 300, speed: 60, front: 150, warrior: 300 } }), ['iced', 'dash']);
  assert.deepEqual(earned({ type: 'kill', rank: 'shattered', called: 'rocked', streak: 9, bonuses: {} }), ['rocked', 'multi7']);
  assert.ok(!earned({ type: 'kill', rank: 'melted', streak: 1, bonuses: { friendly: 600 } }).includes('melted'));
});
test('A cut does its own name', () => { assert.deepEqual(['knee', 'evade', 'sever', 'unhorse', 'drumbreak', 'step'].map((type) => earned({ type })), [['knee'], ['evade'], ['evade'], ['unhorse'], ['drumbreak'], []]); assert.deepEqual(earned({ type: 'evade', named: 'belayed' }), ['belayed']); });
test('Old saves go on working: none at all, broken ones, and a longest streak from before', () => { assert.equal(load(null).size, 0); assert.equal(load('{oops').size, 0); assert.equal(load('5').size, 0); assert.deepEqual([...load(null, 4)], ['multi2', 'multi3', 'multi4']); assert.ok(load('["gone","dash"]').has('gone')); });
test('It says 100% only when every one is done', () => { assert.equal(percent(FEATS.length), 100); assert.equal(percent(FEATS.length - 1) < 100, true); assert.equal(percent(0), 0); });
test('Every letter and sign the percentage needs is drawn', () => { const s = readFileSync(new URL('../ui/carve.js', import.meta.url), 'utf8'); for (const c of '0123456789%') assert.ok(s.includes(`"${c}": [`), c); });
