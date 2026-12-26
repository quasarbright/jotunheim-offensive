import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, has, input, city, FORWARD } from './help.js';
import { UP, lookRotation, dir } from '../src/math.js';
import { Player, reelAcceleration } from '../src/player.js';
import { ChaseCamera } from '../src/camera.js';
import { LIMIT, FEEL, FEELS, OLD, BURST } from '../src/config.js';

const street = () => fresh(V(0, 1.03, 120));
const up = V(-0.45, 0.45, -1).normalize();
const swing = (reel) => (i) => ({ look: up, hooks: [i > 5], reel: reel && i > 25 });

test('Running reaches 10 m/s and stays there', () => { const g = street(); run(g, 100, () => ({ y: 1 })); assert.ok(Math.abs(g.player.speedXZ - 10) < 0.05, String(g.player.speedXZ)); });
test('A standing jump leaves the ground and comes back', () => { const g = street(), log = run(g, 120, (i) => ({ jumpPressed: i === 0 })); assert.ok(has(log, 'jump')); assert.ok(g.player.grounded); });
test('Gravity is 13 m/s each second in free fall', () => { const g = fresh(V(0, 45, 120)); run(g, 50); assert.ok(Math.abs(g.player.vel.y + 13) < 0.3, String(g.player.vel.y)); });
test('Holding a hook without reeling does not pull you in', () => {
  const g = street(); run(g, 25, swing(false)); const p = g.player, d = p.pos.distanceTo(p.hooks[0].target); run(g, 60, () => ({ look: up, hooks: [true] })); assert.ok(p.hooked); assert.ok(d - p.pos.distanceTo(p.hooks[0].target) < 1);
});
test('Reeling lifts you off the street toward the hook', () => { const g = street(); run(g, 90, swing(true)); assert.ok(g.player.pos.y > 8, String(g.player.pos.y)); assert.ok(g.player.speed > 15); });
test('Letting go of a hook keeps your speed', () => { const g = street(); run(g, 50, swing(true)); const v = g.player.vel.clone(); run(g, 1); assert.ok(g.player.vel.distanceTo(v) < 0.5, `${g.player.vel.distanceTo(v)}`); });
test('The hook fires while you hold it and lets go when you do', () => {
  const g = fresh(V(0, 1.03, 180)), a = (on) => () => ({ look: V(-1, 0.12, -0.2).normalize(), hooks: [on] }); run(g, 45, a(true)); const p = g.player; assert.equal(p.hooks.length, 1); assert.ok(p.hooked); run(g, 2, a(false)); assert.ok(!p.hooked);
});
test('Pushing yourself through the air is free, tops out near 48 m/s, and a burst goes past it', () => { const g = fresh(V(0, 48, 180)); run(g, 60, () => ({ y: 1, reel: true })); const s = g.player.speedXZ; assert.ok(s > 12 && s < 48, String(s)); assert.equal(g.player.tank, BURST.tank); run(g, 15, (i) => ({ y: 1, reel: true, taps: i === 0 || i === 6 ? ['w'] : i === 3 ? ['W'] : [] })); assert.ok(g.player.speedXZ > s + 10); });
test('A double tap needs a quick first tap, so steering never bursts', () => { for (const [up, again, want] of [[4, 8, true], [9, 13, true], [15, 18, false], [4, 20, false]]) { const g = fresh(V(0, 48, 180)); assert.equal(has(run(g, 30, (i) => ({ x: 1, taps: i === 0 || i === again ? ['d'] : i === up ? ['D'] : [] })), 'burst'), want, `${up} ${again}`); } });
test('A burst takes a third of the bar at once, and it refills once you land', () => { const g = fresh(V(0, 48, 180)); run(g, 20, () => ({ vertical: 1 })); assert.ok(Math.abs(g.player.tank - BURST.tank * 2 / 3) < 0.01, String(g.player.tank)); while (!g.player.grounded) { assert.ok(g.player.tank < 67, 'not in free air'); run(g, 1); } run(g, 60); assert.equal(g.player.tank, BURST.tank); });
test('Speed never passes the limits', () => {
  const g = fresh(V(0, 45, 180)); let xz = 0, y = 0; run(g, 900, (i, p) => { xz = Math.max(xz, p.speedXZ); y = Math.max(y, Math.abs(p.vel.y)); return { y: 1, look: V(0, 0.1, -1).normalize(), reel: true, hooks: [i % 50 < 44], taps: i % 60 < 5 && i % 4 === 0 ? ['w'] : [] }; }); assert.ok(xz <= LIMIT.horizontal + 0.01 && y <= LIMIT.vertical + 0.01, `${xz} ${y}`);
});
test('Hooks reach farther the faster you go', () => { const g = street(), p = g.player; assert.equal(p.hookRange(FORWARD), 70); p.vel.set(0, 0, -40); assert.equal(p.hookRange(FORWARD), 90); });
test('Reeling pulls hardest from a standstill', () => { assert.equal(reelAcceleration(0, 0), 45); assert.ok(reelAcceleration(30, 0) < 40); assert.ok(reelAcceleration(59, 0) < 13); });
test('Slashing never blocks or slows hooks, reeling or bursts, short of a full charge', () => {
  const go = (slash) => { const g = street(); run(g, 90, (i) => ({ ...swing(true)(i), slash: slash && i % 26 > 10 })); return g.player.pos; }; assert.ok(go(true).distanceTo(go(false)) < 1e-9);
});
test('Nobody falls through the street or gets inside a wall at full speed', () => {
  for (const d of [V(-1, 0, 0), V(1, -0.2, 0), V(0.5, -1, -0.5), V(-0.7, 0.1, -0.7)]) { const g = fresh(V(0, 14, 120)), p = g.player; p.vel.copy(d.normalize().multiplyScalar(58)); run(g, 200); assert.ok(p.pos.y > 0.3, `y ${p.pos.y}`); assert.ok(!city.world.blocked || !city.world.raycast(p.pos.clone(), V(0, 1, 0), 0.01), 'inside'); }
});
test('Letting go of slash during a wall run still swings', () => {
  const g = fresh(V(-3, 9, 120)), p = g.player; p.vel.set(-22, 6, -34); let on = 0;
  const log = run(g, 120, () => { if (p.wall === 1) on++; return { slash: on === 0, y: 1, look: dir(V(-22, 0, -34)) }; }); assert.ok(on > 0, 'never reached the wall'); assert.ok(has(log, 'slash'));
});
test('Letting go of slash in the middle of a burst still cuts', () => { for (const r of [31, 36, 45, 52]) { const g = fresh(V(0, 45, 180)); g.player.vel.set(0, 0, -30); assert.ok(has(run(g, 90, (i) => ({ taps: i === 26 || i === 30 ? ['w'] : [], slash: i > 5 && i < r })), 'slash'), `released at ${r}`); } });
test('A target too far away is seen but marked out of reach, and a press on it says so', () => { const g = fresh(city.playerSpawn), log = run(g, 60, (i) => ({ look: V(0, -0.1, -1).normalize(), hooks: [i > 40] })); assert.ok(g.player.aim[0].ok && !g.player.aim[0].inRange); assert.equal(log.filter((e) => e.type === 'nohook').length, 1); assert.ok(!has(log, 'fire')); });
// Set in open air with the hook already caught, so only the rules of the pull matter. The numbers are what two hooks in one spot did, which one now does alone.
const pull = (pos, vel, hooks, held) => { const world = { raycast: (o, d) => d.y < -0.99 ? { dist: o.y, point: V(o.x, 0, o.z), normal: UP } : null, collideSphere() {}, giants: [] }, p = new Player(world, pos), out = []; p.vel.copy(vel); p.lastVel.copy(vel); if (vel.length()) p.rot.copy(lookRotation(vel)); hooks.forEach((t, i) => { const d = t.distanceTo(pos); Object.assign(p.hooks[i], { state: 'attached', target: t, length: d, max: d }); }); for (let i = 1; i <= 81; i++) { p.tick(input(p, { ...held, hooks: [true] })); out[i - 1] = p.speed; } return [15, 30, 50, 80].map((i) => +out[i].toFixed(1)); };
test('With the old feel, one hook pulls you as hard as two used to', () => {
  Object.assign(FEEL, OLD, { reel: 1, control: 0, all: true });
  assert.deepEqual(pull(V(0, 45, 69), V(), [V(0, 60, 0)], { reel: true }), [21.8, 28.5, 35.8, 44.1]);
  assert.deepEqual(pull(V(0, 45, 50), V(35, 0, 0), [V(0, 60, 0)], { reel: true }), [18.3, 25, 33, 41.9]);
  assert.deepEqual(pull(V(0, 45, 60), V(0, 0, -20), [V(0, 60, 0)], { reel: true, x: 1 }), [26.9, 33.3, 40.9, 48.8]);
  Object.assign(FEEL, FEELS[1], { reel: 0.75, control: 1 });
});
test('The reel starts gently, and W and S speed it up and slow it down', () => {
  const go = (held) => pull(V(0, 45, 60), V(), [V(0, 60, 0)], { reel: true, ...held }), [none, w, s] = [go({}), go({ y: 1 }), go({ y: -1 })];
  assert.ok(none[0] > 12 && none[0] < 18, String(none)); assert.ok(w[2] > none[2] + 3 && w[2] < none[2] + 9, `${w}`); assert.ok(s[2] < none[2] - 6 && s[2] > 12, `${s}`);
});
test('On a hook, A and D push you to that side, with W, with S or alone', () => {
  for (const reel of [true, false]) {
    const end = (x, y) => { const world = { raycast: () => null, collideSphere() {}, giants: [] }, p = new Player(world, V(0, 45, 60)), t = V(0, 60, 0); Object.assign(p.hooks[0], { state: 'attached', target: t, length: 62, max: 62 }); for (let i = 0; i < 20; i++) p.tick(input(p, { reel, x, y, hooks: [true] })); return p.vel; };
    for (const y of [1, 0, -1]) for (const x of [1, -1]) { const push = end(x, y).x - end(0, y).x; assert.ok(push * x > 0.5, `reel ${reel}, x ${x}, y ${y}: ${push.toFixed(2)}`); }
  }
});
test('The camera hangs back when you gas hard, and catches up on the ground', () => {
  const gap = (speed, grounded) => { const c = new ChaseCamera({ raycast: () => null, collideSphere() {}, giants: [] }), v = V(0, 0, -speed), pos = V(0, 40, 0); c.reset(pos.clone(), 0, 0); for (let i = 0; i < 180; i++) { pos.addScaledVector(v, 1 / 50); c.tick({ pos, speed, speedXZ: speed, vel: v, grounded, grabbed: null }); } c.draw({ grabbed: null }, pos, 1, 0); return pos.distanceTo(c.position); };
  assert.ok(gap(45) > 11.4 && gap(45) < 12.4, String(gap(45))); assert.ok(gap(15) < 6); assert.ok(gap(45, true) < gap(45) - 1.5);
});
test('Space in the air bursts up once, and a press that jumps or leaves the ground does not', () => {
  const g = fresh(V(0, 40, 180)), log = run(g, 30, (i) => ({ jumpPressed: i === 3 })); const b = log.filter((e) => e.type === 'burst'); assert.equal(b.length, 1); assert.equal(b[0].key, 'up'); assert.ok(g.player.pos.y > 38);
  assert.ok(!has(run(street(), 60, (i) => ({ jumpPressed: i === 0 })), 'burst'));
  // Mike: "We need more of a cooldown on bursts", then "you should be able to burst immediately after jumping".
  const bursts = (...at) => { const l = run(street(), 120, (i) => ({ jumpPressed: i === 0 || at.includes(i) })), jump = l.find((e) => e.type === 'jump').i; return [l.filter((e) => e.type === 'burst').map((e) => e.i), jump]; }, [, up] = bursts(); assert.equal(up, 0, 'off the ground at once'); for (const soon of [2, 4, 8]) assert.deepEqual(bursts(soon)[0], [soon]); assert.deepEqual(bursts(up + 4, up + 10, up + 15)[0], [up + 4], 'a quarter second between two bursts, and no press is saved for later');
  for (const second of [35, 40]) { const l = run(street(), 90, (i) => ({ jumpPressed: i === 0 || i === second })), jump = l.find((e) => e.type === 'jump'), burst = l.filter((e) => e.type === 'burst'); assert.ok(jump && burst.length === 1 && burst[0].i >= jump.i, `second press at ${second}`); }
});
test('Holding forward and jumping on every landing never outruns the hooks', () => {
  const g = street(); let top = 0, jumped = -99, over = false; run(g, 1500, (i, p) => { over ||= !!p.vault; if (!over) top = Math.max(top, p.speedXZ); /* until the street ends at a wall: the flip over its edge is a boost of its own */ const j = p.grounded && i - jumped > 12; if (j) jumped = i; return { y: 1, jumpPressed: j }; }); assert.ok(top < 18, `${top}`);
  const a = fresh(V(0, 45, 180)), p = a.player; p.vel.set(0, 0, -30); run(a, 25, () => ({ y: 1 })); assert.ok(p.speedXZ > 29, `speed you already have stays: ${p.speedXZ}`);
});
// Mike: "I feel like the reeling strength is a little bit too strong where you can't really swing", then "the single hook should pull just as much as the single hook before. Maybe just a tiny bit stronger".
test('A hook ahead of you swings you: you keep most of your line, bow twice as far out as when it pulled as a giant does, and still get there', () => {
  const bow = (feel) => { Object.assign(FEEL, feel); const world = { raycast: () => null, collideSphere() {}, giants: [] }, p = new Player(world, V(0, 20, 0)), t = V(22, 40, -30), a = p.pos.clone(), l = t.clone().sub(a).normalize(); p.vel.set(0, 0, -25); p.lastVel.copy(p.vel); Object.assign(p.hooks[0], { state: 'attached', target: t, length: t.distanceTo(a), max: t.distanceTo(a) }); let off = 0, near = 99; for (let i = 0; i < 120; i++) { p.tick(input(p, { hooks: [true], reel: true, look: t.clone().sub(p.pos).normalize() })); const r = p.pos.clone().sub(a); off = Math.max(off, r.addScaledVector(l, -r.dot(l)).length()); near = Math.min(near, p.pos.distanceTo(t)); } Object.assign(FEEL, FEELS[1]); return { off, near }; };
  const was = bow({ ...OLD, all: true }), now = bow(FEELS[1]); assert.ok(now.off > was.off * 1.9, `${now.off} against ${was.off}`); assert.ok(now.near < 4, `${now.near}`); assert.deepEqual([FEEL.reel, FEEL.control], [0.75, 1]);
});
// Mike: "when hooking with lots of forward momentum and the hook is to your side, rather than a nice swing around the corner we end up losing speed", and "we also want corner rounding to not lose momentum and feel like a swing".
const roundHook = (deg, feel = FEELS[1], v0 = 32) => { Object.assign(FEEL, feel); const world = { raycast: () => null, collideSphere() {}, giants: [] }, p = new Player(world, V(0, 30, 0)), r = deg * Math.PI / 180, t = V(30 * Math.sin(r), 36, -30 * Math.cos(r)); p.vel.set(0, 0, -v0); p.lastVel.copy(p.vel); Object.assign(p.hooks[0], { state: 'attached', target: t, length: t.distanceTo(p.pos), max: t.distanceTo(p.pos) }); let low = 99, far = 0, i = 0; for (; i < 200 && p.pos.distanceTo(t) > 5; i++) { p.tick(input(p, { hooks: [true], reel: true, look: V(0, 0, -1) })); low = Math.min(low, p.speed); far = Math.max(far, p.pos.distanceTo(t)); } Object.assign(FEEL, FEELS[1]); return { low, far, time: i * 0.02, end: p.speed }; };
test('A hook beside you swings you round it with all your speed, and you still get there', () => { for (const v of [20, 32, 45]) for (const d of [20, 45, 70, 90]) { const s = roundHook(d, FEELS[1], v); assert.ok(s.low > v * 0.93, `${v} at ${d}: ${s.low}`); assert.ok(s.time < 2, `${v} at ${d}: ${s.time}`); } });
// Mike: "we might want some more spring in the hook on terrain and/or weaken the reel. feels too strong, hard to round corners".
test('Hooked right by an outside corner, you sweep round it wide instead of into the wall, and the rope still brings you in after', () => {
  // The wall is x < 0 for z > 0, its corner at the origin and the hook just inside it. She flies along it, `off` meters away, and has to come round onto -x.
  const corner = (feel, off, v) => { Object.assign(FEEL, feel); const world = { raycast: () => null, collideSphere() {}, giants: [] }, p = new Player(world, V(off, 9, 15)), t = V(0, 10, 0.8); p.vel.set(0, 0, -v); p.lastVel.copy(p.vel); Object.assign(p.hooks[0], { state: 'attached', target: t, length: 16, max: 16 }); let round = false, hit = false, low = 99; for (let i = 0; i < 90 && !round && !hit; i++) { p.tick(input(p, { hooks: [true], reel: true, look: V(0, 0, -1) })); low = Math.min(low, p.speed); hit = p.pos.z > -0.5 && p.pos.x < 0.5; round = !hit && p.vel.x < -0.9 * p.speedXZ; } Object.assign(FEEL, FEELS[1]); return { round, low }; };
  for (const v of [24, 32, 40]) for (const off of [3, 6]) { const s = corner(FEELS[1], off, v); assert.ok(s.round, `${v} m/s, ${off} m off`); assert.ok(s.low > v * 0.9, String(s.low)); }
});
test('Hooking while you fly away still stretches the rope and springs you back as it always did, if a little slower to the hook', () => { for (const d of [150, 180]) { const was = roundHook(d, OLD), now = roundHook(d); assert.ok(Math.abs(was.far - now.far) < 0.5, `${was.far} ${now.far}`); assert.ok(Math.abs(was.time - now.time) < 0.6, `${was.time} ${now.time}`); } });
