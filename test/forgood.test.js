// What she cuts off stays off. Mike: "I actually think limbs maybe shouldn't grow back" (2026-12-31).
import test from 'node:test';
import assert from 'node:assert/strict';
import { V } from '../src/math.js';
import { GIANT, SPAWN, STARE } from '../src/config.js';
import { Starer } from '../src/starer.js';
import { fresh, run, city } from './help.js';
const far = V(0, 60, 200), wait = (g, s, look = () => {}) => { for (let i = 0; i < s * 50; i++) { g.player.pos.copy(far); g.player.vel.set(0, 0, 0); g.hearts = 3; look(run(g, 1)); } };
const one = (warrior = false) => { const g = fresh(far.clone()), t = g.addGiant(V(0, 0, 85), 0, warrior); return { g, t }; };

test('A cut hand, foot or eye never comes back, on any giant', () => { for (const warrior of [false, true]) {
  { const { g, t } = one(warrior); t.hurtHand('L'); wait(g, 40); assert.ok(t.severed.L && t.injured.L > 0 && !t.severed.R); }
  { const { g, t } = one(warrior); t.hurtKnee('R'); wait(g, 40); assert.ok(t.footless.R && !t.footless.L && t.down && t.state === 'kneel', t.state); }
  { const { g, t } = one(warrior); t.hurtKnee('both'); wait(g, 40); assert.ok(t.footless.L && t.footless.R && t.downAs === 'sit' && t.state === 'kneel', t.state); }
  { const { g, t } = one(warrior); t.hurtKnee('both'); wait(g, 3); t.hurtHand('L'); t.hurtHand('R'); wait(g, 40); assert.equal(t.downAs, 'back'); }
} });
test('Blind for good he holds his face for a moment, then keeps swinging wildly', () => { const { g, t } = one(); t.hurtEyes(); let late = 0, i = 0; assert.equal(t.state, 'clutch'); wait(g, 40, (log) => { if (++i > 1500) late += log.filter((e) => e.kind === 'swipe').length; }); assert.equal(t.state, 'flail'); assert.ok(late >= 4, `${late} swings in the last ten seconds`); });
test('Down on one knee for good, he still grabs her with the hand he has', () => { let grabbed = 0; for (const x of [-2, 0, 2]) { const g = fresh(V(x, 1.03, 80)), t = g.addGiant(V(0, 0, 85), 0), p = g.player; t.alert = 100; t.hurtKnee('L'); t.hurtHand('R'); wait(g, 20); for (let i = 0; i < 400 && !p.grabbed; i++) { p.pos.set(x, 5, 80); p.vel.set(0, 0, 0); run(g, 1); } if (p.grabbed) { grabbed++; assert.equal(p.grabbed.side, 'L'); } } assert.ok(grabbed >= 2, `${grabbed} of 3`); });
test('Beli’s kind gets it all back, and so does each part whose switch is off', () => {
  { const { g, t } = one(); t.plates = 2; t.hurtHand('L'); t.hurtEyes(); wait(g, 16); assert.ok(!t.severed.L && t.blind === 0); }
  GIANT.forGood.legs = false; try { const { g, t } = one(); t.hurtKnee('both'); t.hurtHand('L'); assert.ok(t.injured.knee < 9 && t.injured.L === Infinity); void g; } finally { GIANT.forGood.legs = true; }
});
test('Giants she leaves crippled don’t keep new ones away, and only so many are let off', () => {
  const town = (hurt, n) => { const g = fresh(far.clone()); g.spawning = true; g.spawned = 9; g.time = 400; g.kills = g.killsSeen = 12; for (let i = 0; i < n; i++) { const t = g.addGiant(V(-20 + 12 * i, 0, 85), 0); if (hurt) t.hurtKnee('both'); } const had = g.giants.length; g.gazeIn = g.hexIn = g.wolfIn = g.rideIn = Infinity; wait(g, 12); return g.giants.length - had; };
  assert.equal(town(false, 10), 0, 'a full town stays as it is'); assert.ok(town(true, 10) > 0, 'cut down, others come'); assert.ok(town(true, SPAWN.cripples + 10) === 0, 'but never without end');
});
test('The laser giant sits up again on the hand he has left, and with none he stays down', () => {
  const s = city.stares?.[0] || { at: V(0, 25, 0), yaw: 0 }; for (const both of [false, true]) { const t = new Starer(city, s.at, s.yaw, () => 0.5, s.slope); t.hurtHand('L'); if (both) t.hurtHand('R'); for (let i = 0; i < 50 * 5; i++) t.tick(null, []); assert.ok(t.tip && t.tip.a > 1.2, 'over on his side'); for (let i = 0; i < 50 * (STARE.tip.lies + 1); i++) t.tick(null, []); assert.equal(!!t.tip, both); assert.ok(t.severed.L); assert.equal(t.crippled, both); }
});
