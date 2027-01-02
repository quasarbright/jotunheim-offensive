// Only so many hands go for her at once (`TOKENS.hands`, src/tokens.js). Mike, 2027-01-01: "when you have too many giants in a group together, it's kind of impossible to do anything other than just deflect projectiles at them, because they're just all grabbing you. So maybe we should also have a token pool for grabs".
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, input } from './help.js';
import { TICK, TOKENS } from '../src/config.js';
import { allowed } from '../src/tokens.js';

// A ring of every kind of ground giant, and she hangs in the air in the middle of them.
function ring(kills, { secs = 12, at = V(0, 11, 100), each = () => {} } = {}) {
  const g = fresh(at.clone()), all = []; g.kills = g.killsSeen = kills; g.hurt = () => {}; g.die = () => {}; g.checkGrab = () => {}; g.checkBite = () => {};
  for (let i = 0; i < 9; i++) { const a = i * 0.698, d = i % 2 ? 9 : 16, s = V(at.x + Math.sin(a) * d, 0, at.z + Math.cos(a) * d); all.push(i % 4 === 3 ? g.addStone(s, a) : g.addGiant(s, a, i % 2 === 0)); }
  let most = 0, last = -1e4, soonest = Infinity, went = 0, still = 0, n = 0; const who = new Set();
  for (let i = 0; i < secs / TICK; i++) {
    for (const t of all) { t.alert = 100; t.angry = true; } const p = g.player; p.pos.copy(at).add(V(Math.sin(i * 0.05) * 3, 0, Math.cos(i * 0.05) * 3)); p.prevPos.copy(p.pos); p.vel.set(Math.cos(i * 0.05) * 7, 0, -Math.sin(i * 0.05) * 7); p.stun = p.grabbed = p.frozen = null;
    const was = all.map((t) => t.attack); g.tick(input(p)); g.events.length = 0; each(g, all);
    all.forEach((t, k) => { if (t.attack && t.attack !== was[k] && t.reachesOut) { went++; who.add(k); soonest = Math.min(soonest, (i - last) * TICK); last = i; } n++; if (t.state === 'idle' && t.speed < 0.3 && t.t > 0.6) still++; }); most = Math.max(most, all.filter((t) => t.reachesOut).length);
  }
  return { most, soonest, went, who, still: still / n };
}
test('Never more hands at once than there are turns, and never two in the same moment', () => {
  for (const kills of [0, 30, 60, 120]) { const r = ring(kills), can = allowed('hands', kills); assert.ok(r.most <= can, `${r.most} at ${kills} kills`); assert.ok(r.went > 6, `only ${r.went} went`); assert.ok(r.soonest >= TOKENS.hands.gap - 1e-6, `${r.soonest} s apart`); }
});
test('More come at once the further a run gets', () => { const n = [0, 50, 100, 200].map((k) => allowed('hands', k)); n.forEach((v, i) => i && assert.ok(v > n[i - 1])); });
test('It’s never the same one or two: they take turns', () => { assert.ok(ring(30, { secs: 20 }).who.size >= 5); });
test('Those with no turn keep walking, past her and back', () => { const r = ring(30); assert.ok(r.still < 0.12, `standing ${(r.still * 100).toFixed(0)}% of the time`); });
test('One whose hand is cut off gives his turn back at once', () => {
  let freed = 0; ring(0, { each(g, all) { const t = all.find((q) => q.reachesOut && !q.stone); if (!t || freed) return; const n = all.filter((q) => q.reachesOut).length; t.hurtHand(t.attack.side); assert.equal(all.filter((q) => q.reachesOut).length, n - 1); freed++; } }); assert.ok(freed);
});
