// Who the queen of the dead raises. Mike: "necromancer should be able to, and generally should prioritize, resurrecting more powerful/difficult enemies like other witches, laser guys, valkyries, etc. and should be able to resurrect up to 3 at once. she should also stick around for a bit longer before and after".
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, input } from './help.js';
import { GRAND, TETHER, TICK } from '../src/config.js';
import { bury, kindOf, wanted } from '../src/graves.js';
import { climbs } from '../src/starer.js';
const RAISES = ['giant', 'hex', 'ride', 'grand'];

const HERO = V(0, 60, 165), AT = V(0, 11, 104);
const ADD = { giant: (g, at) => g.addGiant(at, 0), wolf: (g, at) => g.addWolf(at, 0), hex: (g, at) => g.addWitch(at.clone().setY(25)), ride: (g, at) => g.addValkyrie(at.clone().setY(30)), starer: (g) => g.addStarer(climbs(g.city)[3], true), grand: (g, at) => g.addBigWitch(at.clone().setY(14), 'glacier') };
const game = () => { const g = fresh(HERO.clone()), q = g.addBigWitch(AT.clone(), 'dead'); q.left = 1e9; return { g, q, p: g.player }; };
const dies = (g, kind, at) => { const t = ADD[kind](g, at); g.killGiant(t, 30, 0); g.hearts = 3; return t; };
const run = ({ g, p }, secs, each = () => {}) => { const log = []; for (let i = 0; i < secs / TICK; i++) { p.pos.copy(HERO); p.prevPos.copy(HERO); p.vel.set(0, 0, 0); p.frozen = p.stun = p.grabbed = null; g.hearts = 3; g.over = null; g.grandIn = g.hexIn = g.gazeIn = g.rideIn = g.wolfIn = 1e9; for (const t of g.giants) if (!t.grand) t.heldOff = true; each(i * TICK); g.tick(input(p)); log.push(...g.events.map((e) => ({ ...e, at: i * TICK }))); g.events.length = 0; } return log; };
const SPOTS = [V(0, 0, 100), V(4, 0, 118), V(-4, 0, 86), V(2, 0, 150), V(-3, 0, 115)];

for (const kind of RAISES) test(`She can raise a ${kind}, as what it was, and it falls when her head comes off`, () => {
  const m = game(), { g, q } = m; dies(g, kind, SPOTS[0]); assert.equal(g.graves.length, 1); g.graves[0].left = 1e9; q.waited = 99; q.left = 0;
  const log = run(m, GRAND.fade + GRAND.before + GRAND.raise + 0.5), up = log.filter((e) => e.type === 'raised'); assert.equal(up.length, 1); const o = up[0].giant; assert.equal(kindOf(o), kind); assert.ok(o.raised && o.by === q && !o.dead); assert.equal(g.graves.length, 0);
  run(m, 3); assert.ok(!o.dead && Number.isFinite(o.pos.x + o.pos.y)); if (kind === 'hex' || kind === 'grand') assert.ok(!o.buried, 'she never showed up'); g.killGiant(q, 30, 0); const end = run(m, 6); assert.ok(end.some((e) => e.type === 'crumble' && e.giant === o)); assert.ok(!g.graves.some((x) => x.what === kind && kind !== 'giant'), 'nobody gets up twice');
});
test('Three at once, those who fly first, and only those who died near each other', () => {
  const m = game(), { g, q } = m; for (const [i, k] of ['hex', 'giant', 'ride', 'giant'].entries()) dies(g, k, [V(0, 0, 100), V(4, 0, 112), V(-4, 0, 88), V(3, 0, 96)][i]); q.left = 0;
  const up = run(m, GRAND.fade + GRAND.before + GRAND.raise + 0.5).filter((e) => e.type === 'raised').map((e) => e.what); assert.equal(up.length, 3); assert.ok(up.includes('hex') && up.includes('ride'));
});
test('A laser giant or a wolf is never raised: neither could stay near her', () => { const { g } = game(); dies(g, 'starer', SPOTS[0]); dies(g, 'wolf', SPOTS[1]); assert.equal(g.graves.length, 0); });
test('One big witch at most, two of any other hard kind while there’s somebody else, and nobody who died too far from the rest', () => {
  const list = (...k) => wanted(k.map((what, i) => ({ what, at: V(i * 5, 0, 0) }))).map((x) => x.what); assert.deepEqual(list('grand', 'grand', 'hex', 'giant'), ['grand', 'hex', 'giant']); assert.deepEqual(list('ride', 'ride', 'ride', 'giant'), ['ride', 'ride', 'giant']); assert.deepEqual(list('hex', 'hex', 'hex'), ['hex', 'hex', 'hex']); assert.deepEqual(list('giant'), ['giant']);
  const far = [['ride', 0], ['giant', TETHER.close + 5], ['giant', 30]].map(([what, x]) => ({ what, at: V(x, 0, 0) })); assert.deepEqual(wanted(far).map((g) => g.at.x), [0, 30]); assert.deepEqual(wanted(far, 3, null, V(TETHER.near + 1, 0, 0)).map((g) => g.what), ['giant', 'giant']);
});
test('She waits for three to lie dead, makes do with fewer in the end, and never raises another queen', () => {
  const m = game(), { g, q } = m; dies(g, 'giant', SPOTS[0]); q.left = 0; run(m, 5); assert.equal(q.stage, 'away'); dies(g, 'giant', SPOTS[1]); dies(g, 'giant', SPOTS[2]); run(m, 0.5); assert.equal(q.stage, 'come');
  const n = game(); dies(n.g, 'giant', SPOTS[0]); n.q.left = 0; run(n, GRAND.patience + 0.5); assert.equal(n.q.stage, 'come');
  const o = game(); o.g.killGiant(o.q, 30, 0); assert.equal(o.g.graves.length, 0);
});
test('She hangs there before she begins', () => {
  const m = game(), { g, q } = m; for (let i = 0; i < 3; i++) dies(g, 'giant', SPOTS[i]); q.left = 0; const log = run(m, GRAND.fade + GRAND.before + 1), when = (k) => log.find((e) => e.type === k && e.giant === q).at; assert.ok(when('raise') - when('appear') > GRAND.fade + 2);
});
test('When there are too many dead, the easiest and oldest is forgotten, not the hard ones', () => {
  const m = game(), { g } = m; dies(g, 'ride', SPOTS[0]); for (let i = 0; i < GRAND.keeps + 2; i++) dies(g, 'giant', SPOTS[i % 5]); assert.equal(g.graves.length, GRAND.keeps); assert.ok(g.graves.some((x) => x.what === 'ride'));
});
