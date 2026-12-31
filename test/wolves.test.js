// The wolf's rules (src/wolf.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, run, has, input } from './help.js';
import { plainWall } from '../src/wallrun.js';
import { WOLF, HEARTS } from '../src/config.js'; import { Game } from '../src/game.js'; import { Wolf } from '../src/wolf.js'; import { WOLF as POSE } from '../src/wolf-pose.js'; import { rng } from '../src/math.js';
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
// Mike: "Maybe we should just make the wolf a one-hit kill like the witch."
test('One slash anywhere on him kills him, and what it met comes off', () => {
  for (const k of ['FL', 'FR', 'HL', 'HR', 'neckSpot']) { const g = street(), t = wolf(g, V(0, 0, 100)); g.swing = { from: 0 }; t.go('stun'); g.cut(t, k, 30, 0); const e = g.events.find((x) => x.type === 'kill'); assert.ok(t.dead && e, k); assert.ok(!has(g.events, 'maim')); assert.equal(t.cut[k === 'neckSpot' ? 'head' : k], true); assert.ok(e.point.distanceTo(t.point(k)) < 1.5); assert.equal(g.kills, 1); }
  let met = 0; for (const z of [-1.5, 0, 1.5]) { const g = fresh(V(0, 3, 100)), p = g.player, t = wolf(g, V(0, 0, 100), Math.PI, false); t.go('stun'); t.settled(0); const back = t.joints.belly.clone(); p.reset(V(back.x - 9, back.y + 1.4, back.z + z)); p.vel.set(24, 0, 0); for (let i = 0; i < 60 && !t.dead; i++) { t.t = 0; const look = V(1, -0.05, 0).normalize(); p.vel.y = 0; g.tick(input(p, { look, eye: p.pos.clone(), slash: p.pos.x < back.x - 3 })); } met += t.dead; } assert.equal(met, 3, 'flying over his back');
});
test('A slash he met with his teeth does nothing more to him', () => { const g = street(), t = wolf(g, V(0, 0, 100)); g.player.pos.copy(t.joints.mouth).addScaledVector(t.h, 2); g.swing = { from: 0 }; g.maim(t, 'FL'); assert.ok(has(g.events, 'hurt') && !t.dead); g.player.pos.set(0, 1, 90); g.maim(t, 'HL'); g.cut(t, 'neckSpot', 30, 0); assert.ok(!t.dead); });
test('With the switch off only his neck kills him, and a leg drops him', (c) => { WOLF.oneHit = false; c.after(() => { WOLF.oneHit = true; }); const g = street(), t = wolf(g, V(0, 0, 100)); g.swing = { from: 0 }; t.go('stun'); for (const k of ['FL', 'HR']) { g.maim(t, k); assert.ok(!t.dead && t.cut[k]); } assert.equal(t.act, 'side'); assert.ok(t.floored, 'two legs off and he stays down'); g.cut(t, 'neckSpot', 30, 0); assert.ok(t.dead && t.cut.head); });
test('Every wolf stays in the town, on something solid, however you fly', () => {
  const g = fresh(V(0, 30, 100)), all = [V(0, 0, 60), V(0, 0, 0), V(0, 0, -60)].map((at) => wolf(g, at)); g.hurt = () => {};
  for (let i = 0; i < 1500; i++) { const a = i * 0.012; g.player.reset(V(90 * Math.sin(a), 12 + 25 * (1 + Math.sin(a * 2.7)), 80 + 90 * Math.cos(a * 0.8))); g.player.vel.set(30, 0, 10); g.player.prevPos.copy(g.player.pos); run(g, 1);
    for (const t of all) { assert.ok(Number.isFinite(t.pos.x + t.pos.y + t.pos.z + t.yaw)); assert.ok(t.pos.y > -4 && t.pos.y < 90, `${t.pos.y}`); assert.ok(t.pos.distanceTo(t.prevPos) < 2.2, `${t.act} ${t.pos.distanceTo(t.prevPos)}`); } }
});
// Mike: "The wolf doesn't even attack you", "it should like try to bite you a lot. It should be able to like kind of jump at you too."
test('He keeps coming at someone flying fast through the town: five tries a minute at least, jumps and bites', () => {
  let tries = 0, ticks = 0; for (const seed of [1, 2, 3]) { const g = fresh(V(0, 25, 100)), t = wolf(g, V(0, 0, 60)); g.hurt = () => {}; let was = '';
    for (let i = 0; i < 1500; i++) { const a = (i * 0.0075 + seed) * (seed % 2 ? 1 : -1), p = g.player, at = V(75 * Math.sin(a), 20 + 12 * Math.sin(a * 5), 90 + 75 * Math.cos(a)), v = at.clone().sub(p.pos).multiplyScalar(50); p.reset(at); if (v.length() < 90) p.vel.copy(v); run(g, 1); if (t.act !== was && ['bite', 'leap'].includes(t.act) && !t.bitten) tries++; was = t.act; ticks++; } }
  assert.ok(tries / (ticks / 3000) >= 5, `${(tries / (ticks / 3000)).toFixed(1)} a minute`);
});
// Mike: "it's completely trivial to just go up to him and chop his face off."
test('Straight at his face with a slash and he bites first; dazed or down, his neck is open', () => {
  const at = (set, speed, y) => { const g = fresh(V(0, y, 148)), p = g.player, t = wolf(g, V(0, 0, 120)); set(t); let missed = false; for (let i = 0; i < 220; i++) { const to = t.point('neckSpot', p.pos).sub(p.pos), d = to.length(), look = to.normalize(); if (i < 60 && !p.stun) p.vel.copy(look).multiplyScalar(speed); const log = run(g, 1, () => ({ look, eye: p.pos.clone(), y: 1, slash: d >= 4 + speed * 0.06 })); if (has(log, 'hurt')) return 'bitten'; if (has(log, 'kill')) return missed ? 'when he was open' : 'kill'; missed = ['skid', 'land', 'side'].includes(t.act); } return 'none'; };
  let bitten = 0, all = 0; const ends = {}; for (const v of [8, 14, 20, 28, 35, 45, 55]) for (const y of [1.03, 6]) { all++; const end = at(() => {}, v, y); ends[end] = (ends[end] || 0) + 1; bitten += end === 'bitten'; } assert.ok(!(ends.kill > 1) && bitten / all >= 0.6, JSON.stringify(ends)); // slow, she can still get his flank as his leap goes past her, or his neck once he has missed
  for (const v of [20, 28, 35]) assert.equal(at((t) => t.lose('FL'), v, 6), 'when he was open', `down, ${v} m/s`);
});
test('Slip past beside his jaws as he leaps and slash, and his head comes off', () => {
  let dead = 0, n = 0; for (const speed of [15, 25, 35, 45]) for (const side of [6, 10]) for (const y of [6, 14, 22]) {
    const g = new Game(city, { giants: false, seed: 1 }), p = g.player, w = new Wolf(city, V(0, 0, 100), Math.PI, rng(1)); g.giants = [w]; w.hunting = true; p.reset(V(0, y, 150)); p.vel.set(0, 0, -speed); let slid = false, end = ''; n++;
    for (let i = 0; i < 500 && !end; i++) {
      const leaping = w.act === 'leap' && w.left > 0; if (leaping && !slid) p.vel.add(V(side, 2, 0)); slid = leaping;
      const to = w.point('neckSpot', p.pos).sub(p.pos), near = to.length() < 2.5 + w.vel.clone().sub(p.vel).length() * 0.09; g.tick(input(p, { look: to.normalize(), eye: p.pos.clone(), slash: !near, y: 0 })); if (p.vel.y < 0 && p.pos.y < y) p.vel.y = 1;
      for (const e of g.events) if (e.type === 'hurt' || e.type === 'kill') end ||= e.type; g.events.length = 0;
    } if (end === 'kill') dead++; }
  assert.ok(dead >= n * 0.4, `${dead} of ${n}`);
});
test('Whoever he runs or leaps into is hurt, also without a bite; beside him she isn’t', () => {
  for (const [act, x, hurt] of [['run', 0, true], ['leap', 0, true], ['run', 1.8, false], ['leap', 1.8, false]]) {
    const g = street(150), t = wolf(g, V(0, 0, 120)), p = g.player; t.act = act; t.speed = 25; t.settled(0); t.h = V(0, 0, 1); if (act === 'leap') { t.air = true; t.left = -0.2; t.vel = V(0, 0, 25); } p.pos.copy(t.joints.chest).add(V(x, 0, 1.6)); assert.equal(t.plows(p), hurt, `${act} ${x}`); t.speed = 5; t.vel = V(0, 0, 5); assert.ok(!t.plows(p)); }
});
// Mike: "he jumps and then he lands and he jumps again. It's too much".
test('Once he’s down from a leap he stays on his feet a good while before the next, and still bites', () => {
  const g = new Game(city, { giants: false, seed: 2 }), p = g.player, w = new Wolf(city, V(0, 0, 100), Math.PI, rng(2)); g.giants = [w]; w.hunting = true; p.reset(V(0, 1.03, 130)); const at = []; let was = '', bites = 0;
  for (let i = 0; i < 1500; i++) { p.safeUntil = Infinity; g.over = null; g.tick(input(p, { look: V(0, 0, -1), eye: p.pos.clone(), y: 1 })); if (w.act === 'leap' && was !== 'leap' && w.left > 0) at.push(i / 50); if (w.act === 'bite' && was !== 'bite') bites++; was = w.act; g.events.length = 0; }
  assert.ok(at.length < 8, at.join()); for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= WOLF.between, at.join()); assert.ok(bites > 5, `${bites} bites`);
});
// Mike: "he growls, and then like rears up for a pounce and then jumps. Because right now it feels like it just comes out of nowhere".
test('He growls and rears up before every pounce, and off an edge he only drops', () => {
  let pounces = 0; for (let seed = 1; seed <= 3; seed++) { const g = new Game(city, { giants: false, seed }), p = g.player, w = new Wolf(city, V(0, 0, 60), 0, rng(seed)); g.giants = [w]; w.hunting = true; let growl = -9, was = '';
    for (let i = 0; i < 3000; i++) { g.hearts = 3; p.pos.set(40 * Math.sin(i / 90), 8 + 6 * Math.sin(i / 40), 60 + 50 * Math.cos(i / 130)); g.tick(input(p, { eye: p.pos.clone() })); for (const e of g.events) if (e.type === 'snarl' && e.k === 2) growl = i; g.events.length = 0;
      if (w.act === 'leap' && was !== 'leap' && !w.bitten) { pounces++; assert.ok(i - growl >= POSE.crouch.time * 50 - 2 && i - growl < 80, `${i - growl} steps after his growl`); } was = w.act; } }
  assert.ok(pounces >= 3, `${pounces}`);
});
