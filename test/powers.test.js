// The spear and the burning sword, which are only there with ?try=powers (src/powers.js).
// Mike, 2027-01-02: "the spear just damages or kills. And the sword is just a single two handed fire slash or something", "Maybe it should be 3 and 4", "The fire sword can just kill whatever it touches honestly. Big slash. Except for beli ig".
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, has, input } from './help.js';
import { dir } from '../src/math.js';
import { BURST, TICK } from '../src/config.js';
import { POWERS } from '../src/powers.js';
import { TRYING, ACTIONS } from '../src/keys.js';

const SKY = V(0, 9, 60), runes = (p) => p.tank / BURST.cost, times = (log, type) => log.filter((e) => e.type === type).length;
// Her in the air and some of them in front of her, standing still.
function staged({ at = SKY, z = 54, kind = 'warrior', x = 0, powers = true } = {}) {
  const g = fresh(at); g.powers = powers; g.spawning = false; const t = add(g, kind, V(x, 0, z)); g.events.length = 0; return { g, p: g.player, t };
}
function add(g, kind, at) { const t = kind === 'beli' ? g.addBeli(at, Math.PI) : kind === 'drummer' ? g.addDrummer(at, Math.PI) : kind === 'witch' ? g.addWitch(at) : g.addGiant(at, Math.PI, kind === 'warrior'); if (kind === 'warrior') g.dress?.(t); t.alert = 100; t.tryAttack = () => false; if (t.roam) t.roam = () => {}; return t; }
function go({ g, p, t }, s, how = () => ({}), each = () => {}) { const log = []; for (let i = 0; i < Math.round(s / TICK); i++) { if (!p.stun && !p.dead && !p.grounded) p.vel.set(0, 0.26, 0); g.tick(input(p, { look: dir(t.point('chest').clone().sub(p.pos)), ...how(i, log) })); log.push(...g.events.splice(0).map((e) => ({ ...e, i }))); each(i, log); } return log; }
const press = (k, at = 0) => (i) => ({ [k]: i === at });

test('An ordinary run has neither', () => {
  assert.equal(TRYING, false); assert.ok(!ACTIONS.some((a) => ['spear', 'fire'].includes(a.id)));
  for (const k of ['spear', 'fire']) { const m = staged({ powers: false }), log = go(m, 1.5, press(k)); assert.ok(!m.t.dead && !has(log, 'noburst')); assert.equal(m.p.tank, BURST.tank); }
});
test('The fire sword costs three runes and the spear four, and a kill gives one back', () => {
  for (const [k, n] of [['fire', 3], ['spear', 4]]) { const m = staged({ z: -40 }); let least = 9; go(m, 0.1, press(k), () => { least = Math.min(least, runes(m.p)); }); assert.ok(Math.abs(least - (6 - n)) < 0.05, `${k} ${least}`); }
});
test('Without enough runes nothing happens, and the runes on screen say so', () => { for (const [k, n] of [['fire', 2.9], ['spear', 3.9]]) { const m = staged(); m.p.tank = n * BURST.cost; const log = go(m, 0.3, press(k)); assert.equal(times(log, 'noburst'), 1); assert.ok(!m.p.fire && !m.p.cast && !m.t.dead); } });
test('The fire sword swings once by itself, as soon as an axe would, and then it is gone', () => {
  const m = staged(), log = go(m, 1.2, press('fire')); assert.equal(times(log, 'fireslash'), 1); assert.equal(times(log, 'slash'), 1); const at = log.find((e) => e.type === 'fireslash').i * TICK; assert.ok(at > 0.25 && at < 0.36, `${at}`); assert.equal(m.p.fire, null); assert.ok(m.t.dead);
});
test('It kills whatever it touches, armor, drum and all', () => {
  for (const kind of ['warrior', 'giant', 'drummer']) { const m = staged({ kind }); const log = go(m, 0.8, press('fire')); assert.ok(m.t.dead, kind); assert.equal(times(log, 'kill'), 1); }
  const m = staged(); m.g.shield = () => { m.t.warded = true; }; go(m, 0.8, press('fire')); assert.ok(m.t.dead, 'under the drum');
});
test('It kills several at once, and nobody it does not reach', () => { const m = staged({ x: -3.5 }), b = add(m.g, 'giant', V(4, 0, 53)), c = add(m.g, 'giant', V(0, 0, 30)); const log = go(m, 0.8, (i) => ({ fire: i === 0, look: V(0, 0, -1) })); assert.ok(m.t.dead && b.dead); assert.ok(!c.dead); assert.deepEqual(log.filter((e) => e.type === 'kill').map((e) => !!e.more), [false, true]); });
test('She keeps her hook and her speed through it', () => { const m = staged({ z: -40 }); m.p.hooks[0].state = 'attached'; m.p.hooks[0].target.set(0, 40, 50); let held = true; go(m, 0.7, (i) => ({ fire: i === 0, hooks: [true] }), () => { held &&= m.p.hooks[0].state === 'attached'; }); assert.ok(held); });
test('Beli loses every piece it touches in one go, and lives', () => {
  const m = staged({ kind: 'beli', at: V(0, 22, 60), z: 52 }); m.p.pos.copy(m.t.point('neckSpot')).add(V(0, 0, 6)); m.p.next.copy(m.p.pos); const log = go(m, 0.8, (i) => ({ fire: i === 0, look: dir(m.t.point('neckSpot').clone().sub(m.p.pos)) })); assert.ok(log.some((e) => e.type === 'plate' && e.broken && e.part === 'helm')); assert.ok(!m.t.dead && !m.t.helmet);
  m.p.tank = BURST.tank; m.p.reset(m.t.point('neckSpot').clone().add(V(0, 0, 6))); m.p.tank = BURST.tank; go(m, 0.8, (i) => ({ fire: i === 0, look: dir(m.t.point('neckSpot').clone().sub(m.p.pos)) })); assert.ok(m.t.dead, 'and his bare neck is as weak as ever');
});
test('Knocked out of it before the swing she gets her runes back', () => { for (const k of ['fire', 'spear']) { const m = staged({ z: -40 }); go(m, 0.1, press(k)); m.p.knock('kick', V(0, 0, 1)); go(m, 0.1); assert.ok(runes(m.p) > 5.9); assert.ok(!m.p.fire && !m.p.cast); } });
test('Pressed during a slash, it comes right after', () => { const m = staged({ z: -40 }); const log = go(m, 1.6, (i) => ({ slashTap: i === 0, fire: i === 25 })); assert.equal(times(log, 'fireslash'), 1); });

test('The spear kills who she aims at from far off, wherever it hits them, and it is quick', () => {
  for (const kind of ['warrior', 'giant', 'drummer']) { const m = staged({ at: V(0, 20, 150), z: 60, kind }), log = go(m, 1.2, press('spear')); assert.ok(m.t.dead, kind); assert.equal(times(log, 'spearhit'), 1); assert.ok(log.find((e) => e.type === 'kill').i * TICK < 0.9); assert.equal(m.g.spear, null); }
});
test('It finds somebody a little off the crosshair, and follows him', () => { const m = staged({ at: V(0, 20, 150), z: 60 }); m.t.roam = () => { m.t.pos.x += 8 * TICK; }; go(m, 1.2, (i) => ({ spear: i === 0, look: dir(m.t.point('neckSpot').clone().add(V(5, 2, 0)).sub(m.p.pos)) })); assert.ok(m.t.dead); });
test('It kills one, and the one behind him lives', () => { const m = staged({ at: V(0, 9, 110), z: 60 }), b = add(m.g, 'giant', V(0, 0, 45)); go(m, 1.5, press('spear')); assert.ok(m.t.dead && !b.dead); });
test('It works while she hangs on her hook and never lets go of it', () => { const m = staged({ at: V(0, 20, 120) }); m.p.hooks[0].state = 'attached'; m.p.hooks[0].target.set(0, 40, 110); let held = true; go(m, 0.9, (i) => ({ spear: i === 0, hooks: [true] }), () => { held &&= m.p.hooks[0].state === 'attached'; }); assert.ok(held && m.t.dead); });
test('It stays in the ground where it lands, and then it is gone', () => { const m = staged({ z: -80 }), log = go(m, 0.9, (i) => ({ spear: i === 0, look: dir(V(0.1, -0.8, 0.5)) })); assert.equal(times(log, 'spearstick'), 1); assert.ok(m.g.stuck); go(m, POWERS.spear.stays); assert.equal(m.g.stuck, null); });
test('It breaks the piece of Beli’s armor it hits', () => { const m = staged({ kind: 'beli', at: V(0, 24, 130), z: 60 }), log = go(m, 1.2, (i) => ({ spear: i === 0, look: dir(m.t.point('neckSpot').clone().sub(m.p.pos)) })); assert.ok(log.some((e) => e.type === 'plate' && e.broken), log.map((e) => e.type).join()); assert.ok(!m.t.dead); });
test('Dying takes both out of the air', () => { const a = staged({ z: -40 }); go(a, 0.45, press('fire')); assert.ok(a.p.fire); a.g.die('eaten'); assert.equal(a.p.fire, null); const b = staged({ at: V(0, 20, 150), z: -40 }); go(b, 0.3, press('spear')); assert.ok(b.g.spear); b.g.die('eaten'); assert.equal(b.g.spear, null); });
test('Asked for during the other one, or during itself, it comes right after, and never goes missing without a sign', () => {
  const two = (a, b) => { const m = staged({ z: -40 }); return go(m, 2, (i) => { if (i === 11) m.p.tank = BURST.tank; return { ...(i === 0 && { [a]: true }), ...(i === 12 && { [b]: true }) }; }); };
  for (const [a, b] of [['fire', 'fire'], ['fire', 'spear'], ['spear', 'fire'], ['spear', 'spear']]) { const log = two(a, b), n = (k) => +(a === k) + +(b === k); assert.equal(times(log, 'fireslash'), n('fire'), a + b); assert.equal(times(log, 'spearthrow'), n('spear'), a + b); }
  const m = staged({ z: -40 }); assert.equal(times(go(m, 1, (i) => ({ spear: i === 0, fire: i === 8 })), 'noburst'), 1); // two left: it says so
});
test('Held, the spear stays drawn back for as long as she likes, and letting go throws it', () => {
  const m = staged({ at: V(0, 20, 130) }), log = go(m, 3.6, (i) => ({ spear: i === 0, spearHeld: i < 125 })), thrown = log.find((e) => e.type === 'spearthrow'); assert.ok(Math.abs((thrown.i - 125) * TICK - POWERS.spear.swings) < 0.03, thrown.i); assert.ok(m.t.dead);
  const tap = go(staged({ at: V(0, 20, 130) }), 1, (i) => ({ spear: i === 0, spearHeld: i < 3 })).find((e) => e.type === 'spearthrow').i; assert.ok(Math.abs(tap * TICK - POWERS.spear.winds) < 0.05, tap); // a tap draws it all the way first
});
test('The spear leaves her hand no faster than her arm swings, and then picks up speed', () => {
  const { leaves, speed, gains } = POWERS.spear, m = staged({ at: V(0, 20, 150), z: -40 }), far = []; let was = null; for (let i = 0; i < 60; i++) { go(m, TICK, i ? () => ({}) : press('spear')); const s = m.g.spear; if (s) { far.push((was ? s.pos.distanceTo(was) : s.pos.distanceTo(s.from.clone().add(V(0, 0.3, 0)).addScaledVector(s.way, 0.6))) / TICK); was = s.pos.clone(); } }
  assert.ok(Math.abs(far[0] - leaves) < 5, far[0]); for (let i = 1; i < far.length; i++) assert.ok(far[i] >= far[i - 1] - 0.5); assert.ok(Math.abs(far[Math.ceil(gains / TICK) + 1] - speed) < 5);
});
test('A slash or the fire sword while she holds it puts it away and gives the runes back', () => {
  for (const k of ['slash', 'fire']) { const m = staged({ z: -40 }), log = go(m, 1.6, (i) => ({ spear: i === 0, spearHeld: true, [k]: k === 'fire' ? i === 40 : i >= 40 && i < 60 })); assert.equal(times(log, 'spearthrow'), 0); assert.equal(times(log, k === 'fire' ? 'fireslash' : 'slash'), 1, k); assert.ok(runes(m.p) > (k === 'fire' ? 2.9 : 5.9)); assert.ok(!m.p.cast); }
});
