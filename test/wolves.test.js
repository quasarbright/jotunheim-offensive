// The wolf's rules (src/wolf.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, run, has } from './help.js';
import { plainWall } from '../src/wallrun.js';
import { WOLF, HEARTS } from '../src/config.js';
const wall = plainWall(city), wolf = (g, at, yaw = Math.PI, hunting = true) => { const t = g.addWolf(at, yaw); t.hunting = hunting; g.events.length = 0; return t; };
const street = (z = 150) => { const g = fresh(V(0, 1.03, z)); g.player.grounded = true; return g; };
const yawTo = (d) => Math.atan2(-d.x, -d.z);

test('Near enough he smells you, sniffs, howls and comes, also when you’re behind him', () => { const g = street(), t = wolf(g, V(0, 0, 122), 0, false), log = run(g, 260); for (const e of ['sniff', 'howl']) assert.ok(has(log, e), e); assert.ok(t.hunting); });
test('Get away while he sniffs and he goes on his way', () => { const g = street(), t = wolf(g, V(0, 0, 122), 0, false); run(g, 30); assert.equal(t.act, 'sniff'); g.player.pos.set(0, 1.03, 190); g.player.prevPos.copy(g.player.pos); const log = run(g, 100); assert.ok(!has(log, 'howl')); assert.equal(t.act, 'run'); });
test('High above him there’s nothing to smell', () => { const g = street(), t = wolf(g, V(0, 0, 122), 0, false); g.player.pos.y = WOLF.high + 6; assert.ok(!t.smells(g.player)); });
test('His howl wakes a giant nearby', () => { const g = street(), t = wolf(g, V(0, 0, 100), Math.PI, false), o = g.addGiant(V(30, 0, 100), 0); o.roam = () => {}; run(g, 120, () => ({})); assert.ok(t.hunting || t.act === 'howl'); assert.ok(o.aggro); });
test('Stand still and his leap costs one heart', () => { const g = street(); wolf(g, V(0, 0, 122)); const log = run(g, 160); assert.ok(has(log, 'wolfbite')); assert.equal(log.filter((e) => e.type === 'hurt')[0].left, HEARTS.full - HEARTS.wolf); });
test('Out of hearts, a bite is the end', () => { const g = street(); g.hearts = 1; wolf(g, V(0, 0, 122)); run(g, 400); assert.equal(g.over?.by, 'wolf'); });
test('He runs up a wall and onto the roof after you', () => {
  const g = fresh(), n = wall.out, t = wolf(g, wall.foot.clone().addScaledVector(n, 16).setY(0), yawTo(n.clone().negate())); t.cool = 99; const at = wall.foot.clone().addScaledVector(n, -8).setY(60); let climbed = false, top = 0;
  for (let i = 0; i < 200; i++) { g.player.reset(at); run(g, 1); climbed ||= t.up.y < 0.3; top = Math.max(top, t.pos.y); } assert.ok(climbed); assert.ok(top > 10, `${top}`); });
test('Turn away in front of a wall and he runs into it, is thrown back, and stands there dazed', () => {
  const g = fresh(), n = wall.out, r = V(-n.z, 0, n.x), t = wolf(g, wall.foot.clone().addScaledVector(n, 12).setY(0), yawTo(n.clone().negate())); t.speed = 38; t.cool = 99; g.player.reset(wall.foot.clone().addScaledVector(n, 14).addScaledVector(r, 30).setY(1.03)); const log = run(g, 60); assert.ok(has(log, 'ram')); assert.equal(t.act, 'stun'); assert.equal(t.speed, 0); });
test('Any slash at his neck kills him, and nothing else does', () => { const g = street(), t = wolf(g, V(0, 0, 100)); g.swing = { from: 0 }; for (const k of ['FL', 'tail', 'HR']) { g.maim(t, k); assert.ok(!t.dead && t.cut[k]); } assert.equal(t.act, 'tumble'); g.cut(t, 'neckSpot', 30, 0); assert.ok(t.dead && t.cut.head); });
test('Without his tail he turns wider, and with a leg off he’s slower', () => { const g = street(), t = wolf(g, V(0, 0, 100)), was = t.agile; t.lose('tail'); assert.ok(t.agile < 0.5 * was); t.lose('FL'); assert.equal(t.lame, 1); });
test('Every wolf stays in the town, on something solid, however you fly', () => {
  const g = fresh(V(0, 30, 100)), all = [V(0, 0, 60), V(0, 0, 0), V(0, 0, -60)].map((at) => wolf(g, at)); g.hurt = () => {};
  for (let i = 0; i < 1500; i++) { const a = i * 0.012; g.player.reset(V(90 * Math.sin(a), 12 + 25 * (1 + Math.sin(a * 2.7)), 80 + 90 * Math.cos(a * 0.8))); g.player.vel.set(30, 0, 10); g.player.prevPos.copy(g.player.pos); run(g, 1);
    for (const t of all) { assert.ok(Number.isFinite(t.pos.x + t.pos.y + t.pos.z + t.yaw)); assert.ok(t.pos.y > -4 && t.pos.y < 90, `${t.pos.y}`); assert.ok(t.pos.distanceTo(t.prevPos) < 2, `${t.act} ${t.pos.distanceTo(t.prevPos)}`); } }
});
