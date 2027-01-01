// How soon a warrior notices her. Mike, 2027-01-01: "Warriors are way too slow to notice you".
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { V, city, input } from './help.js';

// Flies at his neck from 95 m in the open, with him turned `off` degrees away and knowing nothing yet. He stands still till he notices.
const come = (speed, off, { warrior = true, slash = false, seed = 1 } = {}) => {
  const g = new Game(city, { giants: false, seed }), p = g.player, yaw = off * Math.PI / 180, t = g.addGiant(V(0, 0, 60), yaw, warrior), o = { at: 0, arm: 0, hurt: false, killed: false, t }; p.reset(V(seed - 2, 18, -35)); let over = 0;
  for (let i = 0; i < 95 / speed * 50 + 60 && over < 25 && !o.hurt && !o.killed; i++) {
    if (!t.aggro) { t.yaw = yaw; t.clock.turn = 9; } else if (t.clock.turn > 3) t.clock.turn = 0;
    const to = t.point('neckSpot', p.pos).sub(p.pos), d = to.length(), q = to.normalize(); if (d < 2.6 || over) over++; else if (!p.stun && !p.grabbed) p.vel.copy(q).multiplyScalar(speed);
    g.tick(input(p, { look: q, slashTap: slash && !over && d / speed < 0.42 && !p.attacking && !p.primed })); if (t.aggro) o.at ||= d; if (t.attack?.strike) o.arm ||= d / speed;
    for (const e of g.events) { if (e.type === 'kill') o.killed = true; if (['grabbed', 'stun', 'dead'].includes(e.type)) o.hurt = true; } g.events.length = 0;
  } return o;
};
test('From the front a warrior sees her in time at any speed: his arm is out well before she’s there, and flying straight in no longer kills him', () => {
  for (const speed of [25, 45, 60, 80]) for (const off of [0, 60]) { const o = come(speed, off); assert.ok(o.arm > 0.8 && o.hurt, `${speed} ${off}: noticed at ${o.at} m, arm out ${o.arm} s before`); assert.ok(!come(speed, off, { slash: true }).killed, `${speed} ${off}: killed`); }
});
test('From behind he hears her late: he turns in time up to about 45 m/s, and a faster one still gets his neck', () => {
  for (const seed of [1, 2, 3]) { assert.ok(come(45, 180, { seed }).hurt, 'at 45'); assert.ok(come(80, 180, { slash: true, seed }).killed, 'at 80'); }
});
test('Somebody hidden from him he doesn’t notice, and an ordinary giant is as slow as he was', () => {
  const g = new Game(city, { giants: false, seed: 1 }), t = g.addGiant(V(0, 0, 60), 0, true), p = g.player; p.reset(V(0, 18, 20)); t.world = { ...t.world, blocked: () => true }; for (let i = 0; i < 50; i++) { p.vel.set(0, 0, 0); g.tick(input(p)); } assert.ok(!t.aggro);
  assert.equal(come(45, 0, { warrior: false }).at, 0);
});
