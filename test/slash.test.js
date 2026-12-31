// The one slash: its startup, one axe or two, swinging by itself, and what the blades take. Mike, 2026-12-31: "there's a bit of a startup time on all slashes", "swing by itself after 2s", "slowmo after kill gone".
import test from 'node:test';
import assert from 'node:assert/strict';
import { LAND, PARRY, SLASH, TICK } from '../src/config.js';
import { focusTime } from '../src/focus.js';
import { Clock } from '../src/clock.js';
import { World, prism } from '../src/world.js';
import { V, fresh, run, has, charge, FORWARD } from './help.js';

const air = () => { const g = fresh(V(0, 300, 200)); g.world.gravity = 0; return g; }, only = (log, ...types) => log.filter((e) => types.includes(e.type)).map((e) => [e.type, e.i]);
const hook = (p, on = true) => Object.assign(p.hooks[0], on ? { state: 'attached', target: p.pos.clone().add(V(0, 25, -6)), giant: null, max: 60, length: 26, normal: V(0, 1, 0), drift: V() } : { state: 'idle' });
const swing = (keys, n = 60) => only(run(air(), n, keys), 'ready', 'slash');

test('A tap always swings, after the whole startup and never before', () => {
  for (const keys of [(i) => ({ slashTap: i === 5 }), (i) => ({ slash: i === 5 }), (i) => ({ slash: i >= 5 && i < 9 })]) { const log = swing(keys); assert.deepEqual(log.map((e) => e[0]), ['ready', 'slash']); const took = (log[1][1] - log[0][1]) * TICK; assert.ok(took >= SLASH.windup - TICK - 1e-6 && took < SLASH.windup + 0.03, `${took}`); }
});
test('Once an axe is ready, the swing starts the moment you let go', () => { assert.equal(swing((i) => ({ slash: i >= 5 && i < 30 })).find((e) => e[0] === 'slash')[1], 30); });
test('Tapping over and over swings again and again, each with its own startup', () => { const log = only(run(air(), 170, () => ({ slashTap: true })), 'slash').map((e) => e[1]); assert.ok(log.length >= 4, log.join()); for (let i = 1; i < log.length; i++) assert.ok((log[i] - log[i - 1]) * TICK >= SLASH.windup + SLASH.releaseTime - 2 * TICK); });
test('Held for 2 seconds she swings by herself, once, until Slash is pressed again', () => {
  const g = air(), log = only(run(g, 300, () => ({ slash: true })), 'selfswing', 'slash'); assert.deepEqual(log.map((e) => e[0]), ['selfswing', 'slash']); assert.ok(Math.abs(log[0][1] * TICK - SLASH.holds) < 0.03, `${log[0][1] * TICK}`); run(g, 1); assert.ok(has(run(g, 40, (i) => ({ slash: i < 20 })), 'slash'));
});
test('Being knocked down loses the startup', () => { const g = air(), p = g.player, t = g.addGiant(V(0, 0, 85), 0); run(g, 40, () => ({ slash: true })); assert.ok(p.ready); g.knock('kick', t, V(1, 0, 1)); run(g, 2, () => ({ slash: true })); assert.ok(!p.ready && !p.primed); });
// Mike: "when you release your other hand has to do the same charge time to get the two-handed".
test('With the hook out one axe is ready, and once it’s let go the other does its own full startup before the slash has both', () => {
  const go = (wait) => { const g = air(), p = g.player; hook(p); run(g, 30, () => ({ slash: true, hooks: [true] })); assert.equal(p.hits, 1); hook(p, false); p.hooks[0].state = 'idle'; run(g, wait, () => ({ slash: true })); const e = run(g, 1).find((x) => x.type === 'slash'); return [e.hands.filter(Boolean).length, p.reach]; };
  const full = Math.round(SLASH.windup / TICK); assert.deepEqual(go(3), [1, SLASH.one]); assert.deepEqual(go(full - 2), [1, SLASH.one]); assert.deepEqual(go(full + 1), [2, SLASH.wide]);
});
// Mike: "if an attack is one handed and i release my grapple hook during the slice it shouldn't become a two handed attack".
test('Letting go of the hook during a slash leaves it with one axe, and throwing it takes that axe out of the next', () => {
  const g = air(), p = g.player; hook(p); run(g, 25, () => ({ slash: true, hooks: [true] })); run(g, 1, () => ({ hooks: [true] })); assert.ok(p.attacking); for (let i = 0; i < 10; i++) { run(g, 1); assert.ok(p.hits === 1 && !p.twoHanded && p.reach === SLASH.one, `${i}`); }
});
test('Only landing hard or slamming into a wall slows time: no slash, kill, broken helmet or parry does', () => {
  const c = new Clock(); for (const type of ['ready', 'windready', 'selfswing', 'slash', 'kill', 'helmet', 'armor', 'parry', 'strike']) { focusTime({ type }, c); assert.equal(c.pace, 1, type); }
  const g = air(); run(g, 1); g.swing = { hits: 2 }; g.killGiant(g.addGiant(V(0, 0, -200), 0), 60, 1); const log = run(g, 60, (i) => ({ slash: i < 50 })); assert.ok(!has(log, 'focus') && !g.player.focus && !g.player.slowed);
});
test('Two necks in one swing both count as a Double Kill, and one swing cuts every giant in reach', () => {
  const g = fresh(V(0, 40, 0)), a = g.addGiant(V(0, 0, 0), 0), b = g.addGiant(V(20, 0, 0), 0); g.swing = { hits: 2 }; g.events.length = 0; g.killGiant(a, 40, 0); g.killGiant(b, 40, 0, false, true); const [x, y] = g.events.filter((e) => e.type === 'kill'); assert.equal(y.times, 2); assert.equal(y.points, x.points * 3); assert.equal(g.score, x.points * 4);
  const h = fresh(V(0, 15.5, 115)), p = h.player, T = [-2.4, 2.4].map((x) => { const t = h.addGiant(V(x, 0, 85), 0); t.roam = () => {}; t.tryAttack = t.tryBite = () => false; return t; }); p.vel.set(0, 2, -30); const log = run(h, 60, () => ({ slash: p.pos.z > 86 })); assert.ok(T.every((t) => t.dead)); assert.equal(log.filter((e) => e.type === 'slash').length, 1);
});
// Mike: "attacks being purely hitbox-based", "there are often attacks that should hit the hand but dont".
test('A leg or a hand the blades go through is cut wherever she aims, and not one behind her or out of reach', () => {
  const by = (part, off, look) => { const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), p = g.player; t.roam = t.turnTo = t.feel = () => {}; t.tryAttack = t.tryBite = () => false; const at = t.point(part).clone().add(off); p.reset(at); charge(p); g.events.length = 0; return run(g, 24, (i) => { p.pos.copy(at); p.vel.set(0, 0, 0); return { slash: i < 2, look }; }); };
  for (const look of [FORWARD, V(0.6, 0.5, -0.6).normalize(), V(-0.5, 0.6, -0.6).normalize()]) assert.ok(has(by('wristR', V(0, 0, 1.4), look), 'evade'), `hand, ${look.toArray()}`);
  assert.ok(has(by('calfR', V(0.2, 0.3, 1.5), V(0.3, 0.7, -0.6).normalize()), 'knee')); assert.ok(!has(by('wristR', V(0, 0, 6), FORWARD), 'evade'));
});
// Mike: "hold the grapple button, what should happen is the next thing that is grappleable gets grappled ... if you're moving in front of something that is very thin or narrow, it just completely misses it".
test('A held hook catches a thin post she flies past, however fast', () => {
  for (const v of [20, 45, 60, 85]) for (const phase of [0, 0.3, 0.6]) {
    const post = { x: 0, z: -25, w: 0.3, d: 0.3, y1: 60 }, g = fresh(V(-20 - phase, 30, 0)), p = g.player; p.world = new World([post].map(prism)); p.world.giants = []; g.spawning = false; p.reset(V(-20 - phase, 30, 0)); p.grounded = false; p.vel.set(v, 0, 0); p.lastVel.copy(p.vel);
    const log = run(g, Math.ceil(40 / v / TICK), () => ({ hooks: [true], look: FORWARD.clone(), eye: p.pos.clone() })), hit = log.find((e) => e.type === 'attach' || e.type === 'fire'); assert.ok(hit, `${v} m/s, ${phase}`);
  }
});
// Mike: "jump boost from focus sends you way too high".
test('The big jump off a hard landing, looking straight up, goes no higher than about 30 m, however fast she came down', () => {
  for (const fall of [30, 80]) { const g = fresh(V(0, 60, 120)), p = g.player; g.spawning = false; p.grounded = false; p.vel.set(0, -fall, -10); let top = 0, down = 0; run(g, 300, () => { if (p.landing) down++; if (p.flip || top) top = Math.max(top, p.pos.y); return { look: V(0, 1, -0.05).normalize(), jumpPressed: down === 4 && !!p.landing }; }); assert.ok(top > 20 && top < 36, `${fall}: ${top}`); }
});
// Mike: "the parry freeze frame should be at the moment of contact with the projectile ... not the moment that it hits them".
test('A parry stops the picture as the axes get there, before what she sent back hits anyone, and that hit stops nothing', () => {
  const at = V(0, 60, 60), g = fresh(at.clone()), t = g.addWitch(V(0, 60, 10)), p = g.player; t.here = 1; t.next('wait', 99); t.away = 999; t.spell = { pos: V(0, 60, 54), was: V(0, 60, 54), vel: V(0, 0, 40), age: 1, back: false, far: 4 }; charge(p);
  const log = run(g, 60, (i) => { p.pos.copy(at); p.vel.set(0, 0, 0); const o = { slash: i < 1 }; return o; }), when = (k) => log.find((e) => e.type === k)?.i, slash = when('slash'), parry = when('parry'), kill = when('kill'); assert.ok(parry - slash >= Math.floor(PARRY.strike / TICK) && (parry - slash) * TICK < 0.2, `${slash} ${parry}`); assert.ok(kill > parry + 2, `${parry} ${kill}`); assert.ok(log.find((e) => e.type === 'kill').afar || log.find((e) => e.type === 'kill').sent);
});

test('Still held after they swing by themselves, the axes are done: letting go does nothing, and the runes come back meanwhile', () => {
  const g = air(); g.player.tank = 0; const log = run(g, 260, (i) => ({ slash: i < 240 }));
  assert.equal(only(log, 'slash').length, 1); assert.ok(g.player.tank > 0, 'runes come back');
  const h = air(); run(h, 200, () => ({ slash: true })); assert.equal(h.player.heldSlash, false, 'or she stands there with her axes up, and swings at nothing when you let go');
});
