// The one slash: its startup, one axe or two, and what the blades take. Mike, 2026-12-31: "there's a bit of a startup time on all slashes", "slowmo after kill gone".
import test from 'node:test';
import assert from 'node:assert/strict';
import { LAND, PARRY, SLASH, TICK } from '../src/config.js';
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
// Mike, 12-31, on the swing by itself after 2 seconds: "we should just take it out".
test('A ready slash waits as long as it is held, and then swings the moment you let go', () => {
  const log = only(run(air(), 560, (i) => ({ slash: i < 500 })), 'ready', 'slash'); assert.deepEqual(log.map((e) => e[0]), ['ready', 'slash']); assert.equal(log[1][1], 500);
});
test('Being knocked down loses the startup', () => { const g = air(), p = g.player, t = g.addGiant(V(0, 0, 85), 0); run(g, 40, () => ({ slash: true })); assert.ok(p.ready); g.knock('kick', t, V(1, 0, 1)); run(g, 2, () => ({ slash: true })); assert.ok(!p.ready && !p.primed); });
// Mike: "making 1 and 2 handed the same makes sense".
test('One axe or two, a slash is the same: one startup, one reach, and letting go of the hook meanwhile only lets the other axe join in', () => {
  const go = (held, wait) => { const g = air(), p = g.player; hook(p); let first = 0; run(g, held, (i) => { if (!first && p.ready) first = i; return { slash: true, hooks: [true] }; }); hook(p, false); p.hooks[0].state = 'idle'; run(g, wait, () => { return { slash: true }; }); const ready = p.ready, reach = p.reach, e = run(g, 1).find((x) => x.type === 'slash'); return { ready, reach, hands: e && e.hands.filter(Boolean).length }; };
  assert.deepEqual(go(30, 3), { ready: true, reach: SLASH.reach, hands: 2 }); assert.ok(go(8, Math.round(SLASH.windup / TICK) - 7).ready, 'letting go starts nothing over');
  const g = air(), p = g.player; hook(p); run(g, 30, () => ({ slash: true, hooks: [true] })); assert.ok(p.ready && p.reach === SLASH.reach); assert.equal(run(g, 1, () => ({ hooks: [true] })).find((x) => x.type === 'slash').hands.filter(Boolean).length, 1);
});
// Mike: "if an attack is one handed and i release my grapple hook during the slice it shouldn't become a two handed attack".
test('Letting go of the hook during a slash leaves it with one axe, and throwing it takes that axe out of the next', () => {
  const g = air(), p = g.player; hook(p); run(g, 25, () => ({ slash: true, hooks: [true] })); run(g, 1, () => ({ hooks: [true] })); assert.ok(p.attacking); for (let i = 0; i < 10; i++) { run(g, 1); assert.ok(p.cutHands.filter(Boolean).length === 1 && !p.twoHanded, `${i}`); }
});
// Mike: "Let's keep super jump, but no slow-mo."
test('Nothing slows the game down: the clock knows how to stop for a hit, and has no slower speed', () => {
  const c = new Clock(); assert.ok(!('slow' in c) && !('pace' in c)); let n = 0; for (let i = 0; i < 60; i++) c.advance(1 / 60, i / 60, () => n++); assert.equal(n, 50);
});
test('Two necks in one swing both count as a Double Kill, and one swing cuts every giant in reach', () => {
  const g = fresh(V(0, 40, 0)), a = g.addGiant(V(0, 0, 0), 0), b = g.addGiant(V(20, 0, 0), 0); g.swing = { hits: 2 }; g.events.length = 0; g.killGiant(a, 40, 0); g.killGiant(b, 40, 0, false, true); const [x, y] = g.events.filter((e) => e.type === 'kill'); assert.equal(y.times, 2); assert.equal(y.points, x.points * 3); assert.equal(g.score, x.points * 4);
  const h = fresh(V(0, 15.5, 115)), p = h.player, T = [-2, 2].map((x) => { const t = h.addGiant(V(x, 0, 85), 0); t.roam = () => {}; t.tryAttack = t.tryBite = () => false; return t; }); p.vel.set(0, 2, -30); const log = run(h, 60, () => ({ slash: p.pos.z > 86 })); assert.ok(T.every((t) => t.dead)); assert.equal(log.filter((e) => e.type === 'slash').length, 1);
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

// Mike: "i chopped through armor and a hand in one swipe". The blades broke the armor, and a moment later the same slash chopped the bare hand as it closed on her.
test('A slash that broke the armor on a hand never takes that hand too, however it closes on her, and the next slash does', () => {
  for (const s of ['L', 'R']) for (const bare of [false, true]) {
    const g = fresh(), t = g.addGiant(V(0, 0, 85), 0, true), p = g.player; t.roam = t.feel = t.turnTo = t.coverNeck = () => {}; t.tryAttack = t.tryBite = () => false; t.alert = 100; if (bare) t.armor['arm' + s] = false;
    Object.defineProperty(t, 'canGrab', { get: () => p.slashFrames > 0 }); Object.defineProperty(t, 'liveHands', { get: () => (t.injured[s] > 0 ? [] : [s]) });
    const go = () => { const log = run(g, 40, (i) => { if (i < 24 || p.slash >= 0) p.pos.copy(t.hand(s)).add(V(0, 0.4, 1)); if (!p.evade) p.vel.set(0, 0, -20); return { look: FORWARD, slash: i < 20 }; }); return log.filter((e) => ['armor', 'evade', 'grab'].includes(e.type)).map((e) => e.type).join(); };
    assert.equal(go(), bare ? 'evade' : 'armor', `${s} ${bare}`); if (bare) continue; assert.ok(!(t.injured[s] > 0)); assert.equal(go(), 'evade', `${s}, the next one`);
  }
});
