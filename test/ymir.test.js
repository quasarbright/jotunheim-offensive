// Ymir's fight: what each kind of slash does to him, how he arrives, and what his stomp does.
import test from 'node:test'; import assert from 'node:assert/strict';
import { buildCity } from '../src/city.js'; import { Game } from '../src/game.js'; import { V } from '../src/math.js'; import { KING, TICK, HEARTS } from '../src/config.js'; import { Ymir } from '../src/ymir.js'; import { GATE } from '../src/siege.js';
const city = buildCity(), idle = (over = {}) => ({ x: 0, y: 0, hooks: [false, false], jump: false, slash: false, burst: null, look: V(0, 0, -1), eye: V(0, 8, 0), ...over });
function fight(at = V(0, 0, 60)) { const g = new Game(city, { seed: 5, giants: false }); const t = new Ymir(city, at, 0, g.rand); g.giants.push(t); t.refresh(); g.player.input = idle(); g.player.pos.set(0, 20, at.z + 6); return { g, t }; }
// One hit on a part, with the kind of slash named.
function hit(g, t, part, kind = 'charged') { const p = g.player; p.heavy = kind !== 'light'; p.cutBlue = kind === 'super' || kind === 'red'; p.cutRed = kind === 'red'; p.slash = 0.1; t.contact = 0; g.swing = { full: p.heavy, blue: p.cutBlue, red: p.cutRed, frames: 6 }; g.events.length = 0; g.cut(t, part, 30, 1); p.slash = -1; g.swing = null; return g.events.map((e) => e.type); }

test('a piece of his armor takes two charged hits or one Supercharged one, and the limb under it is still whole', () => {
  const { g, t } = fight(); assert.deepEqual(hit(g, t, 'foreL'), ['plate']); assert.ok(t.armor.armL); hit(g, t, 'foreL'); assert.ok(!t.armor.armL && t.injured.L <= 0);
  hit(g, t, 'foreR', 'super'); assert.ok(!t.armor.armR && t.injured.R <= 0); assert.ok(hit(g, t, 'foreR', 'light').includes('evade')); assert.ok(t.injured.R > 0);
  hit(g, t, 'calfL', 'super'); assert.ok(!t.armor.legL && t.injured.knee <= 0); hit(g, t, 'calfL', 'light'); assert.ok(t.injured.knee > 0 && t.down);
});
test('red takes the armor and the limb in one hit', () => { const { g, t } = fight(); hit(g, t, 'foreL', 'red'); assert.ok(!t.armor.armL && t.injured.L > 0); hit(g, t, 'calfR', 'red'); assert.ok(!t.armor.legR && t.injured.knee > 0); });
test('two pieces on his helmet: the second one takes it off, and only then can his neck be cut', () => {
  const { g, t } = fight(); assert.deepEqual(t.spots.filter((n) => /helm|neck|eyes/.test(n)), ['helmF', 'helmB']); hit(g, t, 'helmF', 'super'); assert.ok(t.helmet); assert.ok(!t.spots.includes('helmF')); hit(g, t, 'helmB'); assert.ok(t.helmet); hit(g, t, 'helmB'); assert.ok(!t.helmet && t.spots.includes('neckSpot'));
  assert.ok(hit(g, t, 'neckSpot').includes('won')); assert.ok(t.dead && g.won && g.siege.stage === 'won');
});
test('red breaks one piece of the helmet and cracks the other', () => { const { g, t } = fight(); hit(g, t, 'helmB', 'red'); assert.equal(t.left.helmB, 0); assert.equal(t.left.helmF, 1); assert.ok(t.helmet); });
test('cut limbs grow back in about 20 seconds and the armor stays off', () => { const { g, t } = fight(); hit(g, t, 'foreL', 'red'); g.player.pos.set(0, 51, 209); let s = 0; while (t.injured.L > 0 && s < 40) { t.tick(null, [t]); s += TICK; } assert.ok(s > 17 && s < 23, `${s}`); assert.ok(!t.armor.armL); });
test('a stomp shakes the ground: it costs a heart on the ground or low on a wall, and not in the air', () => {
  for (const [air, hurt] of [[false, true], [true, false]]) { const { g, t } = fight(); g.world.giants = g.giants; t.tick = () => {}; const p = g.player; p.pos.set(0, air ? 6 : 1.03, 78); p.prevPos.copy(p.pos); p.vel.set(0, 0, 0); p.grounded = !air; t.shook = V(0, 0, 60); for (let i = 0; i < 45; i++) { g.tick(idle()); if (air) { p.pos.y = 6; p.vel.set(0, 0, 0); } } assert.equal(g.hearts, hurt ? HEARTS.full - HEARTS.shock : HEARTS.full, `air ${air}`); }
});
test('he comes after enough kills: three quakes, then the gate goes and he walks in through the hole', () => {
  const g = new Game(city, { seed: 3 }); g.player.pos.set(60, 60, 0); g.tick(idle()); g.kills = KING.kills; const seen = []; g.giants.length = 0; const wall = () => g.world.blocked(V(0, 10, 225), V(0, 10, 190)); assert.ok(wall());
  for (let i = 0; i < 17 / TICK; i++) { g.player.dead = false; g.player.pos.set(60, 70, -40); g.player.vel.set(0, 0, 0); g.over = null; g.hearts = 3; g.tick(idle()); for (const e of g.events) if (['quake', 'gate'].includes(e.type)) seen.push(e.type); g.events.length = 0; }
  assert.deepEqual(seen, ['quake', 'quake', 'quake', 'gate']); assert.ok(!wall()); const t = g.giants.find((o) => o.king); assert.ok(t && t.walkTo === null && t.pos.z < GATE.z - 20, `${t?.pos.z}`); assert.ok(g.giants.every((o) => o.king || !o.warrior && !o.perched)); assert.ok(g.giants.filter((o) => !o.king && !o.dead).length <= KING.helpers);
  g.reset(); assert.ok(wall()); assert.equal(g.siege.stage, 'quiet');
});
test('his hand knocks her away for a heart and never holds her', () => { const { g, t } = fight(); const p = g.player; for (let i = 0; i < 60 * 25 && g.hearts === 3 && !g.over; i++) { p.pos.set(0, 9, t.pos.z - 9); p.prevPos.copy(p.pos); p.vel.set(0, 0, 0); g.tick(idle()); assert.ok(!p.grabbed); } assert.ok(g.hearts === 2 || g.over, 'he does something about her'); });
