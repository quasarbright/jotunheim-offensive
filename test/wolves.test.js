// The wolf's rules (src/wolf.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, run, has, input } from './help.js';
import { plainWall } from '../src/wallrun.js';
import { THREE } from '../src/math.js'; import { WolfArt } from '../src/art/wolf-art.js'; import { wolf as shape } from '../src/art/wolf.js'; import { spotColor } from '../src/art/look.js';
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
// Mike: "They just, like, run around all over the place. They can run on walls a little bit too easily."
test('He never runs on a wall, and waits below in the street for someone too high to reach', () => {
  const g = fresh(), t = wolf(g, V(0, 0, 60)); for (let i = 0; i < 600; i++) { g.player.reset(V(0, 75, 110)); run(g, 1); assert.ok(t.up.y > 0.7, `on a wall at ${i / 50} s`); } assert.equal(t.speed, 0); assert.ok(Math.hypot(t.pos.x, t.pos.z - 110) < 45 && t.pos.y < 2, t.pos.toArray().join());
});
test('He leaps into a wall and stands there dazed', () => {
  const g = fresh(), n = wall.out, t = wolf(g, wall.foot.clone().addScaledVector(n, 26).setY(0), yawTo(n.clone().negate())), p = g.player; p.reset(wall.foot.clone().addScaledVector(n, 5).setY(1.03)); const log = run(g, 90, () => { if (t.act === 'leap') p.reset(wall.foot.clone().addScaledVector(n, 14).add(V(-n.z * 30, 1, n.x * 30))); return {}; }); assert.ok(has(log, 'ram'), t.act); });
test('He runs in lines you can read: where he is going on like this is about where he is a second later', () => {
  const off = []; let turns = 0, n = 0; for (let s = 1; s <= 4; s++) { const g = new Game(city, { giants: false, seed: s }), p = g.player, t = new Wolf(city, V(0, 0, 60), 0, rng(s)); g.giants = [t]; t.hunting = true; p.reset(V(0, 1.03, 120)); const H = [];
    for (let i = 0; i < 1500; i++) { p.safeUntil = Infinity; const a = i / 220 + s; g.tick(input(p, { look: V(Math.sin(a), 0, Math.cos(a)), eye: p.pos.clone(), y: 1 })); g.events.length = 0; H.push({ at: t.pos.clone(), v: t.pos.clone().sub(t.prevPos).multiplyScalar(50), act: t.act, h: t.h.clone() }); }
    for (let i = 0; i < 1450; i++) { if (H.slice(i, i + 50).some((h) => h.act !== 'run')) continue; off.push(H[i].at.clone().add(H[i].v).distanceTo(H[i + 50].at)); turns += H[i].h.angleTo(H[i + 1].h); n++; } }
  off.sort((a, b) => a - b); assert.ok(off[off.length >> 1] < 9, `${off[off.length >> 1].toFixed(1)} m off`); assert.ok(turns / n * 50 < 1.5, `turns ${(turns / n * 50).toFixed(1)} rad/s`);
});
// Mike: "Maybe we should just make the wolf a one-hit kill like the witch."
test('One slash anywhere on him kills him: he’s cut in two there, so no leg and no head of his is marked cut', () => {
  for (const k of ['FL', 'FR', 'HL', 'HR', 'neckSpot']) { const g = street(), t = wolf(g, V(0, 0, 100)); g.swing = { from: 0 }; t.go('stun'); g.cut(t, k, 30, 0); const e = g.events.find((x) => x.type === 'kill'); assert.ok(t.dead && e, k); assert.ok(!has(g.events, 'maim')); assert.ok(Object.values(t.cut).every((c) => !c)); assert.equal(e.part || 'neckSpot', k); assert.ok(e.point.distanceTo(t.point(k)) < 1.5); assert.equal(g.kills, 1); }
  let met = 0; for (const z of [-1.5, 0, 1.5]) { const g = fresh(V(0, 3, 100)), p = g.player, t = wolf(g, V(0, 0, 100), Math.PI, false); t.go('stun'); t.settled(0); const back = t.joints.belly.clone(); p.reset(V(back.x - 9, back.y + 1.4, back.z + z)); p.vel.set(24, 0, 0); for (let i = 0; i < 60 && !t.dead; i++) { t.t = 0; const look = V(1, -0.05, 0).normalize(); p.vel.y = 0; g.tick(input(p, { look, eye: p.pos.clone(), slash: p.pos.x < back.x - 3 })); } met += t.dead; } assert.equal(met, 3, 'flying over his back');
});
// Mike: "I kept hearing the sound of me hitting something, like hitting an enemy, but then the wolf kept not dying. The wolf should be a one-shot anywhere on the body like the witch."
test('From every side, whatever he’s doing, any part of him she reaches kills him', () => {
  const sides = { front: V(0, 0, 1), behind: V(0, 0, -1), left: V(-1, 0, 0), right: V(1, 0, 0), above: V(0, 1, 0) }; let n = 0;
  for (const act of ['run', 'crouch', 'leap', 'bite', 'howl', 'sniff', 'stun', 'skid', 'land', 'side']) for (const side in sides) for (const k of ['FL', 'FR', 'HL', 'HR', 'neckSpot']) {
    const g = street(), t = wolf(g, V(0, 0, 100)); t.act = act; t.t = 0.3; if (act === 'leap') { t.air = true; t.left = 0.2; } g.player.pos.copy(t.joints.mouth).addScaledVector(sides[side], 2.5); g.swing = { from: 0 }; g.cut(t, k, 30, 0); n++;
    assert.ok(t.dead && has(g.events, 'kill'), `${act}, ${side}, ${k}`); assert.ok(!has(g.events, 'dull') && !has(g.events, 'hurt')); }
  assert.equal(n, 250);
});
// Mike: "The wolf should have the same cut in half anywhere property as the witch."
const CUTS = { across: ['stand', V(0, 4, -0.5), V(1, 0, 0)], level: ['stand', V(4, 0.4, 0), V(0, 0, 1)], lengthwise: ['stand', V(0, 1, -6), V(0, 1, 0)], slanting: ['run', V(-4, 2, 1), V(0, 0.6, 0.8)], neck: ['stand', V(3, 2, -5), V(0, 0.6, 0.8), true], leap: ['leap', V(4, 1, -1), V(0, 0.5, 0.86)] };
for (const [name, [act, eye, sweep, neck = false]] of Object.entries(CUTS)) test(`Cut in two, ${name}: two solid halves with flat faces that part where the blade went, fall over and lie on the ground`, () => {
  const g = street(), t = wolf(g, V(0, 0, 100), 0), scene = new THREE.Scene(), a = new WolfArt(scene); if (act !== 'stand') { t.act = act; t.t = 0.2; t.settled(0); } if (act === 'leap') { t.pos.y = 4; t.settled(0); }
  a.update(t, 1, 0); const at = a.split(t, { sweep: sweep.clone().normalize(), eye: t.joints.belly.clone().add(eye), along: V(0, 0, -1), vel: V(0, 3, act === 'stand' ? 0 : -15), world: g.world }), { list, faces } = a.halves; assert.equal(list.length, 2); assert.ok(faces >= 1); a.group.visible = true; assert.ok(!a.model.visible, 'the whole wolf is gone, also when the view shows him');
  assert.ok(at.distanceTo(t.joints[neck ? 'neck' : 'belly']) < 4); const tris = list.map((o) => o.group.children.reduce((n, q) => n + q.geometry.attributes.position.count / 3, 0)); assert.ok(Math.min(...tris) > 1500, `${tris}`); if (neck) assert.ok(tris[0] < tris[1] * 0.75 || tris[1] < tris[0] * 0.75, 'the head end comes off, he isn’t split down the back');
  const near = V(); for (let i = 0; i < 150; i++) { a.update(t, 1, 1 / 50); near.copy(list[0].mid).sub(list[1].mid); } assert.ok(near.length() > 0.8, 'they come apart');
  for (const o of list) { const up = V(0, 1, 0).applyQuaternion(o.group.quaternion).y; assert.ok(up < 0.6, `still on its legs: ${up.toFixed(2)}`); const low = Math.min(...o.feet.map((f) => f.clone().applyQuaternion(o.group.quaternion).add(o.mid).y)); assert.ok(low > -0.45 && low < 0.25, `lowest at ${low.toFixed(2)}`); assert.ok(o.v.length() < 1.5, `still going ${o.v.length().toFixed(1)}`); }
  a.dispose(); assert.equal(scene.children.length, 0, 'nothing left behind');
});
// Mike: "The wolf also shouldn't have any visible weak spots, obviously, since it's now a one-hit kill."
test('Nothing on him glows but his eyes, and the hook goes for all of him alike', () => {
  const hot = spotColor('neckSpot', 1), low = spotColor('neckSpot', 0.75), same = (K, i, c) => Math.abs(K[i] - c.r) + Math.abs(K[i + 1] - c.g) + Math.abs(K[i + 2] - c.b) < 0.02; for (const q of Object.values(shape().parts).flat()) { const K = q.geometry.attributes.color.array; for (let i = 0; i < K.length; i += 9) assert.ok(!same(K, i, hot) && !same(K, i, low), 'a glowing patch'); }
  const g = street(130), t = wolf(g, V(0, 0, 100)), p = g.player; t.go('stun'); t.settled(0); const eye = p.pos.clone(), belly = t.joints.belly.clone(), n = belly.sub(eye); g.tick(input(p, { look: n.normalize(), eye, snap: true })); assert.ok(!p.snappedNeck);
});
test('With the switch off only his neck kills him, and a leg drops him', (c) => { WOLF.oneHit = false; c.after(() => { WOLF.oneHit = true; }); const g = street(), t = wolf(g, V(0, 0, 100)); g.swing = { from: 0 }; t.go('stun'); for (const k of ['FL', 'HR']) { g.maim(t, k); assert.ok(!t.dead && t.cut[k]); } assert.equal(t.act, 'side'); assert.ok(t.floored, 'two legs off and he stays down'); g.cut(t, 'neckSpot', 30, 0); assert.ok(t.dead && t.cut.head); });
test('Every wolf stays in the town, on something solid, however you fly', () => {
  const g = fresh(V(0, 30, 100)), all = [V(0, 0, 60), V(0, 0, 0), V(0, 0, -60)].map((at) => wolf(g, at)); g.hurt = () => {};
  for (let i = 0; i < 1500; i++) { const a = i * 0.012; g.player.reset(V(90 * Math.sin(a), 12 + 25 * (1 + Math.sin(a * 2.7)), 80 + 90 * Math.cos(a * 0.8))); g.player.vel.set(30, 0, 10); g.player.prevPos.copy(g.player.pos); run(g, 1);
    for (const t of all) { assert.ok(Number.isFinite(t.pos.x + t.pos.y + t.pos.z + t.yaw)); assert.ok(t.pos.y > -4 && t.pos.y < 90, `${t.pos.y}`); assert.ok(t.pos.distanceTo(t.prevPos) < 2.2, `${t.act} ${t.pos.distanceTo(t.prevPos)}`); } }
});
// Mike: "The wolf doesn't even attack you", "it should like try to bite you a lot. It should be able to like kind of jump at you too."
test('He keeps coming at someone flying fast through the town: two leaps a minute at least', () => {
  let tries = 0, ticks = 0; for (const seed of [1, 2, 3]) { const g = fresh(V(0, 25, 100)), t = wolf(g, V(0, 0, 60)); g.hurt = () => {}; let was = '';
    for (let i = 0; i < 1500; i++) { const a = (i * 0.0075 + seed) * (seed % 2 ? 1 : -1), p = g.player, at = V(75 * Math.sin(a), 20 + 12 * Math.sin(a * 5), 90 + 75 * Math.cos(a)), v = at.clone().sub(p.pos).multiplyScalar(50); p.reset(at); if (v.length() < 90) p.vel.copy(v); run(g, 1); if (t.act !== was && ['bite', 'leap'].includes(t.act) && !t.bitten) tries++; was = t.act; ticks++; } }
  assert.ok(tries / (ticks / 3000) >= 2, `${(tries / (ticks / 3000)).toFixed(1)} a minute`);
});
test('However she flies past and slashes, no slash gets to him and leaves him alive', () => {
  let kills = 0; for (let s = 1; s <= 120; s++) { const r = rng(s), g = new Game(city, { giants: false, seed: s }), p = g.player, w = new Wolf(city, V(0, 0, 100), r() * 6.28, rng(s)), a = r() * 6.28, v = 10 + r() * 50, miss = V(r() - 0.5, r() - 0.3, r() - 0.5).multiplyScalar(5), early = 0.05 + r() * 0.15; g.giants = [w]; w.hunting = true; p.reset(V(Math.sin(a) * 22, 2 + r() * 10, 100 + Math.cos(a) * 22)); let end = '';
    for (let i = 0; i < 120 && !end; i++) { const to = w.joints.chest.clone().add(miss).sub(p.pos), d = to.length(), look = to.normalize(); if (i < 50 && !p.stun && d > 3) p.vel.copy(look).multiplyScalar(v); g.tick(input(p, { look, eye: p.pos.clone(), slash: d > 3 + v * early && i < 100 })); for (const e of g.events) { assert.notEqual(e.type, 'dull', `flight ${s}`); if (['kill', 'hurt'].includes(e.type)) end ||= e.type; } g.events.length = 0; } kills += end === 'kill'; }
  assert.ok(kills > 60, `${kills}`);
});
test('Flown straight at with a slash, he either gets her first or dies: no slash hits him for nothing', () => {
  const ends = {}; for (const v of [8, 14, 20, 28, 35, 45, 55]) for (const y of [1.03, 6]) for (const early of [0.04, 0.08, 0.14]) {
    const g = fresh(V(0, y, 148)), p = g.player, t = wolf(g, V(0, 0, 120)); let end = ''; for (let i = 0; i < 220 && !end; i++) { const to = t.point('neckSpot', p.pos).sub(p.pos), d = to.length(), look = to.normalize(); if (i < 60 && !p.stun) p.vel.copy(look).multiplyScalar(v); const log = run(g, 1, () => ({ look, eye: p.pos.clone(), y: 1, slash: d >= 4 + v * early })); assert.ok(!has(log, 'dull')); end = has(log, 'kill') ? 'kill' : has(log, 'hurt') ? 'bitten' : ''; if (end) assert.equal(t.dead, end === 'kill'); } ends[end] = (ends[end] || 0) + 1; }
  assert.ok(ends.kill >= 30, JSON.stringify(ends));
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
test('Once he’s down from a leap he stays on his feet a good while before the next', () => {
  const g = new Game(city, { giants: false, seed: 2 }), p = g.player, w = new Wolf(city, V(0, 0, 100), Math.PI, rng(2)); g.giants = [w]; w.hunting = true; p.reset(V(0, 1.03, 130)); const at = []; let was = '';
  for (let i = 0; i < 1500; i++) { p.safeUntil = Infinity; g.over = null; g.tick(input(p, { look: V(0, 0, -1), eye: p.pos.clone(), y: 1 })); if (w.act === 'leap' && was !== 'leap' && w.left > 0) at.push(i / 50); was = w.act; g.events.length = 0; }
  assert.ok(at.length > 2 && at.length < 8, at.join()); for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= WOLF.between, at.join());
});
// Mike: "he growls, and then like rears up for a pounce and then jumps. Because right now it feels like it just comes out of nowhere".
test('He growls and rears up before every pounce, and off an edge he only drops', () => {
  let pounces = 0; for (let seed = 1; seed <= 3; seed++) { const g = new Game(city, { giants: false, seed }), p = g.player, w = new Wolf(city, V(0, 0, 60), 0, rng(seed)); g.giants = [w]; w.hunting = true; let growl = -9, was = '';
    for (let i = 0; i < 3000; i++) { g.hearts = 3; p.pos.set(40 * Math.sin(i / 90), 8 + 6 * Math.sin(i / 40), 60 + 50 * Math.cos(i / 130)); g.tick(input(p, { eye: p.pos.clone() })); for (const e of g.events) if (e.type === 'snarl' && e.k === 2) growl = i; g.events.length = 0;
      if (w.act === 'leap' && was !== 'leap' && !w.bitten) { pounces++; assert.ok(i - growl >= POSE.crouch.time * 50 - 2 && i - growl < 80, `${i - growl} steps after his growl`); } was = w.act; } }
  assert.ok(pounces >= 3, `${pounces}`);
});
test('He never hurts her without growling first, unless she flies into his front', () => {
  for (let seed = 1; seed <= 3; seed++) { const g = new Game(city, { giants: false, seed }), p = g.player, w = new Wolf(city, V(0, 0, 90), 0, rng(seed)); g.giants = [w]; w.hunting = true; p.reset(V(0, 1.03, 120)); let growl = -999, bites = 0;
    for (let i = 0; i < 3000; i++) { g.hearts = 3; g.over = null; g.tick(input(p, { look: V(0, 0, -1), eye: p.pos.clone() })); for (const e of g.events) { if (e.type === 'snarl' && e.k === 2) growl = i; if (e.type === 'wolfbite') { bites++; assert.ok(i - growl < 100, `${(i - growl) / 50} s after a growl`); } } g.events.length = 0; } assert.ok(bites > 3, `${bites}`); }
});
