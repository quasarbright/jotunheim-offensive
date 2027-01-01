// Beli. Mike, 12-31: "I like the idea of him having to breathe in, take a deep breath in before he does the ice breath, and maybe that could suck you into his mouth too", "Maybe he could turn at similar speed to a warrior".
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { roomy } from '../src/beli.js';
import { clear } from '../src/city.js';
import { BELI, HEARTS, TICK } from '../src/config.js';
import { V, city, input } from './help.js';

const meet = (at = V(0, 20, 110), { calm = false } = {}) => { const g = new Game(city, { giants: false, seed: 1 }), t = g.addBeli(V(0, 0, 160), 0); g.player.reset(at); g.events.length = 0; t.left = 99; if (calm) { t.tryAttack = () => false; t.roam = () => {}; } return { g, t, p: g.player }; };
// Flies at one part of him at `speed`, and slashes as she gets there.
const slash = (o, part, { speed = 35, from = V(5, 24, 110) } = {}) => {
  const { g, t, p } = o; p.reset(from); let tapped = false, past = 0; const log = [];
  for (let i = 0; i < 300 && past < 30; i++) { const to = t.point(part, p.pos).clone().sub(p.pos), far = to.length(), q = to.normalize(); if (!past && !p.stun) p.vel.copy(q).multiplyScalar(speed); const tap = !tapped && far - 2 < speed * 0.3; tapped ||= tap; g.tick(input(p, { look: q, slashTap: tap })); for (const e of g.events) { log.push(e.type); if (['plate', 'kill', 'evade', 'knee'].includes(e.type)) past ||= 1; } g.events.length = 0; if (past) past++; }
  return log;
};
// Round him at `far`, `speed`, from the moment he starts to breathe in until he's done.
const round = (far, speed, height = 18) => {
  const { g, t, p } = meet(V(0, height, 160 - far)), log = []; t.move = () => {}; t.world = Object.assign(Object.create(t.world), { blocked: () => false }); t.left = 0; let th = -Math.PI / 2;
  for (let i = 0; i < 400; i++) { if (!p.stun) { th += speed / far * TICK; p.pos.set(Math.cos(th) * far, height, 160 + Math.sin(th) * far); p.vel.set(-Math.sin(th) * speed, 0.1, Math.cos(th) * speed); } g.tick(input(p, { look: V(0, 0, 1) })); log.push(...g.events.map((e) => e.type)); g.events.length = 0; if (log.includes('breathstop')) break; } return log;
};

test('Armor takes two slashes a piece, throws her back, and never stops him', () => { for (const speed of [15, 30, 45, 60]) for (const part of ['helmF', 'helmB', 'foreL', 'calfR']) for (const z of [110, 210]) { const o = meet(undefined, { calm: true }); assert.ok(slash(o, part, { speed, from: V(5, 24, z) }).includes('plate'), `${part} ${speed} ${z}`); const now = o.t.helmet && o.t.armor.armL && o.t.armor.legR && !o.t.off[part]; assert.ok(now, `${part}: one slash only cracks it`); assert.notEqual(o.t.state, 'stunned'); } });
test('With the helmet on his neck can’t be cut, and once both halves are off any slash there kills him', () => {
  const o = meet(undefined, { calm: true }); assert.ok(!o.t.spots.includes('neckSpot')); for (const part of ['helmF', 'helmF', 'helmB', 'helmB']) { assert.ok(!o.t.dead); assert.ok(slash(o, part, { from: V(5, 26, part === 'helmB' ? 210 : 110) }).includes('plate'), part); } assert.ok(!o.t.helmet && o.t.spots.includes('neckSpot') && !o.t.dead); assert.ok(slash(o, 'neckSpot', { from: V(3, 28, 210) }).includes('kill')); assert.ok(o.t.dead);
});
test('The armor on his arms and legs is only in the way of the limb, and the limb grows back', () => { const o = meet(undefined, { calm: true }); for (const e of ['plate', 'plate', 'evade']) assert.ok(slash(o, 'foreL', { from: V(-12, 20, 110) }).includes(e), e); assert.ok(o.t.injured.L > 0); for (let i = 0; i < (BELI.heals + 1) / TICK; i++) o.t.tick(null, []); assert.ok(o.t.injured.L <= 0 && !o.t.armor.armL); });
test('His breath in pulls her to him, whichever side of him she’s on', () => { for (const z of [125, 195]) { const { g, t, p } = meet(V(0, 32, z)); t.left = 0; for (let i = 0; i < 1.2 / TICK; i++) g.tick(input(p)); const way = t.joints.mouth.z - p.pos.z; assert.ok(p.vel.z * Math.sign(way) > 8, `${z}: ${p.vel.z}`); } });
test('On the ground she can stand against it', () => { const { g, t, p } = meet(V(0, 1.03, 125)); p.grounded = true; t.left = 0; let out = 0; for (let i = 0; i < 2 / TICK; i++) { g.tick(input(p, { look: V(0, 0, -1), forward: 1 })); out = Math.max(out, p.pos.z); } assert.ok(out < 130, out); });
test('In his mouth while he breathes in, she’s eaten', () => { const { g, t, p } = meet(V(0, 29, 148)); t.left = 0; for (let i = 0; i < 2 / TICK && !g.over; i++) { p.vel.y += 0.5; if (t.air) p.vel.copy(t.joints.mouth.clone().sub(p.pos).setLength(20)); g.tick(input(p)); } assert.equal(g.over?.how, 'eaten'); assert.equal(g.over.king, 'eaten'); });
test('Hang still or go slowly and the ice gets her, for one heart; fly across him at speed and it never does', () => { for (const far of [20, 40]) { for (const v of [0, 12]) assert.ok(round(far, v).includes('hurt'), `${far} m, ${v} m/s`); for (const v of far > 30 ? [30, 45] : [30]) /* all the way round him, she’d fly into it from the front */ assert.ok(!round(far, v).includes('hurt'), `${far} m, ${v} m/s`); } assert.equal(HEARTS.breath, 1); });
test('One breath never takes two hearts, and it leaves her alone while she’s stunned', () => { const { g, t, p } = meet(V(0, 20, 130)); t.left = 0; g.hearts = 4; for (let i = 0; i < 400 && t.left < 1 || t.air; i++) { if (t.air?.stage === 'out') { p.pos.copy(t.joints.mouth).addScaledVector(t.air.way, 20); } g.tick(input(p)); if (i > 900) break; } assert.equal(g.hearts, 3); });
test('A house between them stops the ice', () => { const { g, t, p } = meet(V(0, 20, 130)); t.world = Object.assign(Object.create(t.world), { blocked: () => true }); t.air = { stage: 'out', t: 1, way: V(0, 0, -1), hit: false, front: 60 }; assert.ok(!t.inBreath(p.pos)); assert.equal(g.hearts, HEARTS.full); });
test('He only goes where he fits, and that’s nearly all of the streets, in one piece', () => { const map = roomy(city); assert.ok(map.nodes.length > 0.9 * city.nodes.length, map.nodes.length); for (const n of map.nodes) for (const m of n.links) assert.ok(clear(map.world, n.pos, m.pos, BELI.girth)); });
test('Left alone for two minutes, he’s never in a wall or under a beam', () => { const { g, t, p } = meet(V(0, 20, 110)); p.reset(V(0, 80, 160)); let moved = 0; const was = t.pos.clone(); for (let i = 0; i < 120 / TICK; i++) { const a = i * TICK * 0.05; p.pos.set(Math.sin(a) * 60, 80, 100 + Math.cos(a) * 110); t.tick(p, []); moved = Math.max(moved, t.pos.distanceTo(was)); for (const z of [70, 135]) assert.ok(Math.abs(t.pos.x) > 19 || Math.abs(t.pos.z - z) > 4, `${t.pos.toArray()}`); } assert.ok(moved > 30, moved); assert.equal(g.over, null); });
test('He’s only in the game for those who ask for him, until Mike has played him', () => { const g = new Game(city, { seed: 2 }); g.kills = 200; for (let i = 0; i < 20 / TICK; i++) g.loom(); assert.ok(!g.giants.some((t) => t.king)); g.meets = 'beli'; for (let i = 0; i < 4 / TICK; i++) g.loom(); assert.equal(g.giants.filter((t) => t.king).length, 1); });
test('Nobody raises him from the dead', () => { const { g, t } = meet(); g.killGiant(t, 30, 0); assert.equal(g.graves.length, 0); });
