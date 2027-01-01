// The stone giant. Mike, 2027-01-01: "crack his chest open by hitting it once, and then his heart is vulnerable", "a parry opening his chest. That's actually perfect", "we don't want to make it feel like you have to wait for him to attack", "an unsatisfying sound when you hit his stone".
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { killName } from '../src/hud.js';
import { RANK } from '../src/config.js';
import { V, city, input } from './help.js';

const quiet = (t) => { t.tryAttack = () => false; t.roam = () => {}; return t; };
// Flies at a spot on him and slashes when `when` says so. `calm`: he only stands there.
const fly = (speed, { x = 0, y = 14, z = 0, look = 'crag', when = (t, far) => far <= 0.3, calm = false, open = false, at = (t, p) => t.point('neckSpot', p.pos), from = -1, sides = 1, steps = 300 } = {}) => {
  const g = new Game(city, { giants: false, seed: 1 }), p = g.player, t = g.addStone(V(0, 0, 60), 0, look); if (calm) quiet(t); t.alert = 100; t.angry = true; t.opened = open; p.reset(V(x, y, 60 + from * 50));
  const o = { log: [], ting: null, hurt: false, killed: false, cracked: null, t, g }; let over = 0, tapped = false;
  for (let i = 0; i < steps && over < 40; i++) {
    const to = at(t, p).clone().sub(p.pos), far = to.length(), q = to.normalize(); if (far < 2.2 || p.stun || o.cracked !== null) over++; else if (!over) p.vel.copy(q).multiplyScalar(speed); else over++;
    const tap = !tapped && when(t, (far - 2.5) / speed, o.ting === null ? null : i - o.ting); tapped ||= tap; g.tick(input(p, { look: q, slashTap: tap }));
    for (const e of g.events) { o.log.push(e.type); if (e.type === 'parryready') o.ting ??= i; if (e.type === 'chestcrack') { o.cracked = i; o.parried = e.parried; } if (e.type === 'stun') o.hurt = true; if (e.type === 'kill') o.killed = true; if (['kill', 'chestcrack'].includes(e.type)) o.where = t.in(p.pos).toArray().map((n) => +n.toFixed(1)).join(); } g.events.length = 0;
  } return o;
};
const LOOKS = ['crag', 'slab'], SPEEDS = [15, 30, 45, 60];

test('The first slash on his chest breaks it open and no more, whether or not he ever attacks', () => { for (const look of LOOKS) for (const speed of SPEEDS) { const o = fly(speed, { look, calm: true }); assert.ok(o.cracked !== null && !o.parried && !o.killed && o.t.opened && !o.hurt, `${look} ${speed}: ${o.log}`); } });
test('With his chest open, one slash there kills him', () => { for (const look of LOOKS) for (const speed of SPEEDS) { const o = fly(speed, { look, calm: true, open: true }); assert.ok(o.killed && o.t.dead, `${look} ${speed}: ${o.log}`); } });
test('His chest never closes again', () => { const o = fly(30, { calm: true }); for (let i = 0; i < 3000; i++) o.t.tick(null, []); assert.ok(o.t.opened); });
test('Fly in from the front without a slash and his fist gets her', () => { for (const look of LOOKS) for (const speed of [25, 35, 45, 55]) for (const x of [-5, -2, 0, 1, 2, 5]) for (const y of [10, 16]) { const o = fly(speed, { look, x, y, when: () => false }); assert.ok(o.hurt && o.log.includes('parryready'), `${look} ${speed} ${x}: ${o.log}`); } });
test('A slash on the twinkle meets his fist, and that breaks his chest open and leaves him reeling', () => { for (const look of LOOKS) for (const speed of [25, 35, 45, 55]) for (const x of [-5, 5]) { const o = fly(speed, { look, x, when: (t, far, since) => since === 9 }); assert.ok(!o.hurt && o.parried && o.log.includes('parry') && !o.killed, `${look} ${speed} ${x}: ${o.log}`); } });
test('Nothing else on him can be cut: neck, hands and legs only clank', () => {
  for (const look of LOOKS) for (const [part, y] of [['headTop', 17], ['wristL', 8], ['kneeR', 4], ['neck', 16]]) for (const open of [false, true]) {
    const o = fly(25, { look, calm: true, open, y, from: 1, at: (t) => t.joints[part] }); assert.ok(o.log.includes('clank') && !o.killed && o.cracked === null, `${look} ${part} ${open}: ${o.log} ${o.where}`); const { t } = o; assert.deepEqual([t.injured.L, t.injured.R, t.injured.knee, t.footless.L, t.footless.R], [0, 0, 0, false, false]); assert.ok(!o.log.some((e) => ['knee', 'evade', 'dull', 'armor'].includes(e)));
  }
});
test('From behind, his heart can’t be reached', () => { for (const speed of SPEEDS) { const o = fly(speed, { calm: true, open: true, from: 1, when: (t, far) => far <= 0.1 }); assert.ok(!o.killed || +o.where.split(',')[2] < -1 /* his body turned her round to the front first */, `${speed}: ${o.log} ${o.where}`); } });
test('Her own shot sent back does what a slash on his chest does', () => { const g = new Game(city, { giants: false, seed: 1 }), t = g.addStone(V(0, 0, 60), 0); g.player.reset(V(0, 20, 0)); g.sentCut(t, 'neckSpot', V(0, 0, 1)); assert.ok(t.opened && !t.dead); g.sentCut(t, 'neckSpot', V(0, 0, 1)); assert.ok(t.dead); });
test('Nobody raises him from the dead', () => { const g = new Game(city, { giants: false, seed: 1 }), t = g.addStone(V(0, 0, 60), 0); g.killGiant(t, 30, 0); assert.equal(g.graves.length, 0); });
test('The star on his fist is only there while a slash right now, tapped or let go, would meet it', () => {
  const tries = { star: [0, 0], none: [0, 0] }, run = (look, speed, x, held, at) => { const g = new Game(city, { giants: false, seed: 1 }), p = g.player, t = g.addStone(V(0, 0, 60), 0, look); t.alert = 100; t.angry = true; p.reset(V(x, 14, 10)); let star = null, hurt = false, met = false, far = 99;
    for (let i = 0; i < 150; i++) { const q = t.point('neckSpot', p.pos).clone().sub(p.pos); far = q.length(); q.normalize(); if (!p.stun && !met && far > 2.2) p.vel.copy(q).multiplyScalar(speed); const now = held ? at - i : 0; if (i === at) star = [t.chops, t.strikeDue]; g.tick(input(p, { look: q, slashTap: !held && i === at, slash: held && i < at && i > at - 60 })); for (const e of g.events) { if (e.type === 'stun') hurt = true; if (e.type === 'chestcrack') met = true; } g.events.length = 0; if (hurt || met) break; } return { star, hurt, met }; };
  for (const look of LOOKS) for (const speed of [30, 50]) for (const held of [false, true]) for (let at = 4; at < 110; at += 2) { const o = run(look, speed, 4, held, at); if (!o.star || !(o.star[1] < Infinity)) continue; const k = o.star[0] ? 'star' : 'none'; tries[k][o.met && !o.hurt ? 0 : 1]++; if (process.env.SAY) console.log(look, speed, held, at, o.star[0], o.star[1].toFixed(2), o.met, o.hurt); }
  assert.ok(tries.star[0] > 30 && tries.star[1] === 0, JSON.stringify(tries));
});
test('In a run he comes late, now and then, and never together with another you’ve never met', () => {
  const run = (meets, kills = 0) => { const g = new Game(city, { seed: 3 }); g.meets = meets; g.kills = kills; g.player.reset(city.playerSpawn); const seen = [], met = {}; for (let i = 0; i < 2400; i++) { g.hearts = 3; g.tick(input(g.player, {})); for (const e of g.events) if (e.type === 'spawn') { const k = e.giant.stone ? 'stone' : e.giant.constructor.name; met[k] ??= g.time; if (!e.giant.perched) seen.push(e.giant.look || 'ice'); } g.events.length = 0; } return { seen, met }; };
  assert.ok(!run(null, 17).seen.some((l) => l !== 'ice')); for (const kills of [18, 45, 110]) { const { met, seen } = run(null, kills); if (met.stone) for (const k in met) assert.ok(k === 'stone' || met[k] > met.stone || met.stone - met[k] >= 11.9, `${k} ${JSON.stringify(met)}`); if (process.env.SAY) console.log(kills, seen.join(' '), met); }
  const g = new Game(city, { giants: false, seed: 1 }), deal = (kills, n) => { g.kills = kills; let c = 0; for (let i = 0; i < n; i++) if (g.stoneNext()) c++; return c; }; g.newAt = -99; g.time = 50; assert.equal(deal(17, 100), 0); const few = deal(18, 200); assert.ok(few >= 14 && few <= 19, `${few}`); assert.ok(deal(100, 200) > few);
  for (const [m, look] of [['mountain', 'crag'], ['runestone', 'slab']]) { const l = run(m).seen; assert.equal(l[0], look); assert.ok(l.every((k, i) => i % 2 || k === look), `${l}`); }
});
// Mike, 2027-01-01: "we could do rocked and then heartbroken for like a higher score one or something". Over every other name for him, Friendly Fire too.
test('Killing him is Rocked, or Heartbroken when it pays what Pulverized needs', () => {
  const kill = (streak, how = null) => { const g = new Game(city, { giants: false, seed: 1 }), t = g.addStone(V(0, 0, 60), 0); g.streak = streak; g.streakLeft = 5; t.returned = how; g.killGiant(t, 30, 0); const k = g.events.find((e) => e.type === 'kill'); return { k, name: killName({ ...k, times: 1 }), top: killName({ ...g.topKill, times: 1 }) }; };
  for (const how of [null, 'friend', 'home']) { const low = kill(0, how), high = kill(30, how); assert.ok(low.k.points < RANK.pulverized && high.k.points >= RANK.pulverized); assert.deepEqual([low.name, low.top, high.name, high.top], ['Rocked', 'Rocked', 'Heartbroken', 'Heartbroken'], how); assert.equal(high.k.rank, 'pulverized', 'and he still goes to pieces as Pulverized does'); }
});
