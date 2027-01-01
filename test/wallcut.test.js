// A slash while she runs on a wall, at something under her or over her.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh } from './help.js';
import { MOVES } from '../src/moves.js';

const film = (id) => { const s = MOVES.find((m) => m.id === id), g = fresh(V(0, 1, 0)); s.set(g, null); const o = { hit: 0, over: 0, off: false, slow: 99, before: 0 }; for (let i = 0; i < 60; i++) { const u = s.act(g), p = g.player; g.tick({ ...u, eye: p.pos.clone().add(V(0.6, 0.9, 0)).addScaledVector(u.look, -6) }); for (const e of g.events) { if (e.type === 'evade' || e.type === 'knee') { if (o.hit++) continue; o.over = p.slice.over; o.before = p.speed; o.at = i; } } g.events.length = 0; if (o.hit && i - o.at < 8) { o.off ||= !p.wallRun; o.slow = Math.min(o.slow, p.speed); } } return o; };
for (const [id, way] of [['wallcut-below', -1], ['wallcut-above', 1], ['wallcut-up', 1]]) test(`${id}: the cut lands, goes the right way, and she runs on as fast as before`, () => {
  const o = film(id); assert.ok(o.hit, 'nothing cut'); assert.ok(o.over * way > 0.35, `goes ${o.over.toFixed(2)}`); assert.ok(!o.off, 'she came off the wall'); assert.ok(o.slow > o.before - 1.5, `${o.before.toFixed(1)} to ${o.slow.toFixed(1)}`);
});
test('wall-kill: she kills the witch without leaving the wall, and it says On the Wall', () => {
  const s = MOVES.find((m) => m.id === 'wall-kill'), g = fresh(V(0, 1, 0)); s.set(g, null); let k = null; for (let i = 0; i < 130 && !k; i++) { const u = s.act(g), p = g.player; g.tick({ ...u, eye: p.pos.clone().add(V(0.6, 0.9, 0)).addScaledVector(u.look, -6) }); k = g.events.find((e) => e.type === 'kill'); g.events.length = 0; }
  assert.ok(k, 'nothing killed'); assert.ok(k.bonuses.offwall, JSON.stringify(k.bonuses)); assert.ok(g.player.wallRun, 'she came off');
});
