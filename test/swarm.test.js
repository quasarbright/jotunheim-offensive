// Several ice trackers after her at once (src/swarm.js). Mike, 2027-01-01: "staggered such that the time between them is more than the time between slashes".
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, input } from './help.js';
import { dir } from '../src/math.js';
import { TICK } from '../src/config.js';

// Four witches throw almost together, from different distances. `slash`: taps on every ting. Gives back when each got to her, or was sent back.
function barrage(k, speed, { slash = false, glacier = false } = {}) {
  const g = fresh(V(0, 150, 0)), p = g.player, hit = [], sent = [], apart = [], files = []; g.hurt = () => {}; Object.defineProperty(p, 'safe', { value: 0 }); g.world = Object.create(g.world, { raycast: { value: () => null }, blocked: { value: () => false } });
  const all = [0, 1, 2, 3].map((i) => { const a = k + i * 0.5, d = 45 + (i * 17 + k * 7) % 35, at = V(Math.sin(a) * d, 150 + i * 3, Math.cos(a) * d), t = glacier && !i ? g.addBigWitch(at, 'glacier') : g.addWitch(at, 'star'); t.here = 1; t.world = g.world; t.next('gather', 0.1 + i * (k % 3) * 0.3); return t; }); let tap = false;
  for (let i = 0; i < 450; i++) {
    g.grandIn = g.hexIn = g.gazeIn = g.rideIn = g.spawnIn = 1e9; p.pos.y = 150; p.vel.set(Math.cos(i * 0.01 + k) * speed, 0, Math.sin(i * 0.01 + k) * speed); p.frozen = p.stun = null; for (const t of all) if (t.stage === 'wait') t.left = 9;
    g.tick(input(p, { slashTap: tap, look: V(0, 1, 0) })); tap = false; const s = all.flatMap((t) => t.dead ? [] : t.stars).filter((o) => o && !o.back && o.met === undefined && o.age > 0.8);
    for (let a = 0; a < s.length; a++) for (let b = 0; b < a; b++) { apart.push(s[a].pos.distanceTo(s[b].pos)); const u = s[a].pos.clone().sub(p.pos); if (u.length() > 30) files.push(dir(u).angleTo(dir(s[a].vel).negate())); }
    for (const e of g.events) { if (e.type === 'spellhit' || e.type === 'spellbreak' && !e.sent && p.pos.distanceTo(e.point) < 4) hit.push(i * TICK); if (e.type === 'parry') sent.push(i * TICK); if (slash && e.type === 'parryready') tap = true; } g.events.length = 0;
  }
  return { hit, sent, apart, files };
}
const gaps = (at) => at.slice(1).map((v, i) => v - at[i]);
test('Thrown together, they get to her one after another, with time for a slash between them', () => {
  for (const speed of [0, 15, 30]) { const all = []; for (let k = 0; k < 10; k++) all.push(...gaps(barrage(k, speed).hit)); assert.ok(all.length > 15); const quick = all.filter((v) => v < 0.66).length; assert.ok(quick <= all.length * 0.1, `${quick} of ${all.length} at ${speed} m/s`); assert.ok(Math.min(...all) > 0.5, `${Math.min(...all)} s`); }
});
test('Slash on every ting and the whole barrage goes back', () => { let hit = 0, sent = 0; for (const speed of [0, 15]) for (let k = 0; k < 10; k++) { const r = barrage(k, speed, { slash: true }); hit += r.hit.length; sent += r.sent.length; } assert.ok(sent > 40 && hit <= sent * 0.08, `${sent} sent, ${hit} hit`); });
test('They never bunch up on the way, and don’t come in a straight line', () => { for (let k = 0; k < 6; k++) { const { apart, files } = barrage(k, 15); assert.ok(Math.min(...apart) > 3, `${Math.min(...apart)} m`); if (files.length) assert.ok(Math.max(...files) > 0.15, `${Math.max(...files)}`); } });
test('One on its own comes straight at her at full speed', () => {
  const g = fresh(V(0, 150, 0)), p = g.player, t = g.addWitch(V(0, 150, 60), 'star'); t.here = 1; t.next('gather', 0.05); let n = 0; for (let i = 0; i < 80; i++) { g.grandIn = g.hexIn = g.gazeIn = g.rideIn = 1e9; p.pos.set(0, 150, 0); p.vel.set(0, 0, 0); g.tick(input(p)); const s = t.spell; if (s && s.far > 5 && s.age > 0.1) { n++; assert.ok(Math.abs(s.vel.length() - 40) < 0.1); assert.ok(dir(s.vel).angleTo(dir(p.pos.clone().sub(s.pos))) < 0.1); } } assert.ok(n > 20);
});
