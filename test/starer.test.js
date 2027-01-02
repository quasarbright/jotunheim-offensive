// The laser giant on the wall: who his beam hits, what cutting his third eye does, and when he comes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, run, input, charge } from './help.js';
import { SEATS, Starer, roofSeats } from '../src/starer.js';
import { capOf, STARE, SCORE, HEARTS, CAMERA, GIANT, SLASH, STUN } from '../src/config.js';
import { diedAs } from '../src/effects.js';
import { WALL_HEIGHT } from '../src/layout.js';

const seat = SEATS.reduce((a, s) => (Math.hypot(s.at.x, s.at.z - 210) < Math.hypot(a.at.x, a.at.z - 210) ? s : a));
const met = (pos) => { const g = fresh(pos), t = g.addStarer(seat); t.left = 0; return { g, t, p: g.player }; };
const LONG = Math.ceil((STARE.wake + STARE.aim + STARE.hold + STARE.fire + 0.6) * 50);
// Carries her along a path, holding her there each step, till he has fired once.
const flown = (from, vel, hearts = HEARTS.full) => { const { g, t, p } = met(from.clone()); g.hearts = hearts; let hit = false, fired = false; const log = []; for (let i = 0; i < LONG && !g.over; i++) { if (!p.stun) { const s = i / 50, turn = Math.sin(s * 0.9); p.pos.copy(from).addScaledVector(vel, vel.length() ? turn / 0.9 : 0); p.vel.copy(vel).multiplyScalar(vel.length() ? Math.sign(Math.cos(s * 0.9)) || 1 : 1); } g.tick(input(p)); log.push(...g.events); g.events.length = 0; } hit = log.some((e) => e.type === 'burned'); fired = log.some((e) => e.type === 'beam'); return { g, t, p, log, hit, fired }; };
const eyeUp = (t) => { t.stage = 'aim'; t.left = 99; t.wake = 1; t.aim = 0.5; t.stare = () => {}; for (let i = 0; i < 60; i++) t.sit(0.02); return t; };

test('He sits on top of the wall, with his neck clear of it', () => { for (const s of SEATS) { const t = new Starer(city, s.at, s.yaw, () => 0.5); assert.ok(Math.abs(t.point('pelvis').y - WALL_HEIGHT) < 3, String(t.point('pelvis').y)); assert.ok(t.point('neckSpot').y > WALL_HEIGHT + 4); } });
test('Standing in the open, she loses two hearts and is thrown', () => { const { g, hit, fired, log } = flown(V(11, 1.03, 130), V()); assert.ok(fired); assert.ok(hit); assert.equal(g.hearts, HEARTS.full - HEARTS.beam); assert.ok(log.some((e) => e.type === 'stun' && e.kind === 'beam')); });
test('Flying at swinging speed, she is still hit', () => { assert.ok(flown(V(11, 25, 130), V(30, 0, 0)).hit); });
test('He misses her when she goes fast, from a little under where the picture shakes, across him or right at him', () => {
  assert.ok(STARE.dodge < CAMERA.rumble.from[0] && STARE.dodge > 34); for (const v of [V(STARE.dodge + 2, 0, 0), V(0, 0, STARE.dodge + 2), V(35, 5, 40)]) { const r = flown(V(11, 25, 130), v); assert.ok(r.fired); assert.ok(!r.hit, v.toArray().join()); }
});
test('Behind something solid he can’t reach her, and he gives up', () => {
  const { g, t, p } = met(V(11, 1.03, 130)); let spot = null; for (let z = 60; z < 190 && !spot; z += 2) for (let x = -20; x < 40 && !spot; x += 2) { const at = V(x, 1.03, z); if (!t.clear(at)) spot = at; } assert.ok(spot);
  const log = []; for (let i = 0; i < LONG + 200; i++) { p.pos.copy(i < 80 ? V(11, 1.03, 130) : spot); p.vel.set(0, 0, 0); g.tick(input(p)); log.push(...g.events.map((e) => ({ ...e, i }))); g.events.length = 0; } assert.ok(log.some((e) => e.type === 'lock')); assert.ok(!log.some((e) => e.type === 'burned' || e.type === 'beam'));
});
test('Reaching cover late, or hugging something thin, still saves her: the beam never hits what he can’t see', () => {
  const spots = []; const { t: eye } = met(V(11, 1.03, 130)); for (let z = 100; z < 170; z += 1.5) for (let x = -15; x < 40; x += 1.5) { const at = V(x, 1.03, z); if (!eye.clear(at)) spots.push(at); } assert.ok(spots.length > 60);
  let near = 0; for (const at of spots) { const { t, p } = met(at); p.vel.set(0, 0, 0); t.stage = 'fire'; t.fire = 1; for (const off of [V(), V(1, 0, 0), V(-1, 0, 0), V(0, 1, 0)]) { t.target = at.clone().add(off); t.end = t.reachOf(t.target); if (t.clear(t.target)) near++; assert.ok(!t.burns(p), at.toArray().join()); } } assert.ok(near > 5, `${near} passed close by`);
});
test('The drum and beep come faster and faster, and stop just before he fires', () => { const { log } = (() => { const { g, p } = met(V(11, 1.03, 130)), log = []; for (let i = 0; i < LONG; i++) { g.tick(input(p)); log.push(...g.events.map((e) => ({ ...e, i }))); g.events.length = 0; } return { log }; })(), beats = log.filter((e) => e.type === 'lock').map((e) => e.i), beam = log.find((e) => e.type === 'beam').i; assert.ok(beats.length > 7); assert.ok(beats[1] - beats[0] > 2 * (beats.at(-1) - beats.at(-2))); assert.ok(beam - beats.at(-1) >= STARE.hold * 50 * 0.9); });
// Mike, 2027-01-01: "tweak the visual and sound of the laser buildup so that it's more obvious when the laser's about to fire". Hearing it, she has time to wind up a slash that meets the beam, and not one second more.
test('Just before he fires his light runs back into his eye, once, and that’s time enough to see it, think and slash', () => {
  const { g, t, p } = met(V(11, 1.03, 130)), log = []; let last = 0; for (let i = 0; i < LONG; i++) { g.tick(input(p)); if (t.stage === 'hold') { assert.ok(t.brew >= last); last = t.brew; } else assert.equal(t.brew, 0); log.push(...g.events.map((e) => ({ type: e.type, time: e.time, i }))); g.events.length = 0; }
  const brew = log.filter((e) => e.type === 'brew'), beam = log.find((e) => e.type === 'beam'); assert.equal(brew.length, 1); const gap = (beam.i - brew[0].i) * 0.02; assert.ok(Math.abs(gap - brew[0].time) < 0.05); assert.ok(last > 0.9); assert.ok(gap - SLASH.windup > 0.3 && gap - SLASH.windup < 0.5, `${gap}`);
});
test('A hit from the beam doesn’t keep her down for long', () => assert.ok(STUN.beam <= 1.5));
test('Running out of hearts to the beam blows her to pieces', () => { const { g } = flown(V(11, 1.03, 130), V(), 2); assert.equal(g.over?.how, 'blasted'); assert.ok(diedAs('blasted')); });
test('Cutting the open third eye finishes him, even with a light slash, and pays more than his head', () => {
  const kill = (part, full) => { const { g, t } = met(V(0, 40, 0)); eyeUp(t); g.swing = { full }; g.passes = []; g.cut(t, part, 0, 30); return g.events.find((e) => e.type === 'kill'); };
  const eye = kill('eyes', false), head = kill('neckSpot', true); assert.equal(eye.rank, 'unfocused'); assert.equal(eye.bonuses.unfocused, SCORE.unfocused); assert.ok(eye.points > head.points, `${eye.points} ${head.points}`); assert.equal(head.bonuses.gaze, SCORE.gaze);
});
test('A shut third eye can’t be cut, and an open one is what a swing near both his eye and his neck takes', () => {
  const { g, t, p } = met(V(0, 40, 0)); p.pos.copy(t.point('eyes')); assert.ok(!t.eyeOpen); const parts = () => g.partsInReach(t).map((q) => q.part); assert.ok(!parts().includes('eyes'), parts().join()); eyeUp(t); p.pos.copy(t.point('eyes').lerp(t.point('neckSpot'), 0.5)); assert.equal(parts()[0], 'eyes');
});
test('A cut hand makes him shut the eye and start over', () => { const { t } = met(V(0, 40, 0)); t.stage = 'aim'; t.hurtHand('L'); assert.equal(t.stage, 'rest'); assert.equal(t.left, STARE.hurt); });
test('He comes only after some kills, up out of the snow at the foot of a wall, one more at a time, and never with two side by side', () => {
  const g = fresh(V(0, 1.03, 60)); g.spawning = true; const up = () => g.giants.filter((t) => t.perched); g.kills = 0; for (let i = 0; i < 400; i++) g.seat(); assert.equal(up().length, 0); g.kills = STARE.come.at(-1)[0];
  for (let i = 0; i < 8000; i++) { const n = up().length; g.seat(); if (up().length > n) { const t = up().at(-1); assert.equal(t.wall?.stage, 'rise'); assert.equal(t.downAs, 'snow'); assert.ok(t.pos.y < 1); } g.player.input && (g.player.input.look = V(Math.sin(i / 90), 0, Math.cos(i / 90))); } assert.ok(up().length >= 1 && up().length <= capOf(STARE, g.kills), String(up().length)); for (const a of up()) for (const b of up()) if (a !== b) assert.ok(a.pos.distanceTo(b.pos) >= STARE.apart[1] - 24);
});
test('A laser giant doesn’t count as one of the giants in the streets', () => { const many = (extra) => { const g = fresh(V(0, 1.03, 60)); if (extra) for (const s of SEATS.slice(0, 6)) g.addStarer(s).stare = () => {}; g.spawning = true; g.seat = () => {}; g.kills = 20; let n = 0; for (let i = 0; i < 1500; i++) { g.time = 60 + i / 50; g.spawn(); } return g.giants.filter((t) => !t.perched).length; }; assert.ok(many(true) > 0); assert.equal(many(true), many(false)); });

test('He sits on roofs too: on the ridge, with his feet on the slope, his head clear of everything and the street in his sight', () => {
  const seats = roofSeats(city); assert.ok(seats.length >= 20, `${seats.length} roofs`);
  for (const s of seats) {
    const t = new Starer(city, s.at, s.yaw, () => 0.5, s.slope), f = V(-Math.sin(s.yaw), 0, -Math.cos(s.yaw)), over = (n) => { const q = t.point(n), d = q.clone().sub(s.at); return q.y - (s.at.y - s.slope * Math.abs(d.dot(f))); };
    for (const n of ['pelvis', 'neckSpot', 'ankleL', 'ankleR', 'wristL', 'wristR']) assert.ok(over(n) > 0, `${n} is in the roof at ${s.at.x | 0}, ${s.at.z | 0}`); for (const n of ['ankleL', 'ankleR', 'wristL', 'wristR']) assert.ok(over(n) < 1.8, `${n} hangs over the roof by ${over(n)}`);
    let hit = false; city.world.collideSphere(t.point('eyes'), 1.5, () => { hit = true; }); assert.ok(!hit, 'his head is in something');
  }
});
test('He comes to a roof about as often as to the wall', () => { let roof = 0, all = 0; for (let k = 0; k < 40; k++) { const g = fresh(V(0, 1.03, 60)); g.kills = 6; g.gazeIn = 0; g.rand = (() => { let i = k * 7919 + 13; return () => { i = (i * 16807) % 2147483647; return i / 2147483647; }; })(); for (let i = 0; i < 80 && !g.giants.some((t) => t.perched); i++) { g.gazeIn = 0; g.seat(); } const t = g.giants.find((o) => o.perched); if (t) { all++; if (t.wall.seat.slope) roof++; } } assert.ok(all > 30 && roof > all * 0.25 && roof < all * 0.75, `${roof} of ${all}`); });

// Mike: "The way that the laser moves is a little bit jittery".
test('The beam turns smoothly from one picture to the next, at any speed she flies', () => {
  for (const speed of [25, 38, 44, 55]) {
    const { g, t, p } = met(V(11, 30, 120)); t.clear = () => true; let last = null, was = null, rough = 0, n = 0, left = 0;
    for (let f = 0; f < 60 * 14; f++) {
      left += 1 / 60; while (left >= 0.02) { left -= 0.02; const a = (g.time += 0.02) * 0.6 * speed / 35, v = speed + (speed > 35 && speed < 50 ? 4 * Math.sin(g.time * 5) : 0); p.pos.set(11 + 35 * Math.sin(a), 30 + 8 * Math.sin(a * 1.7), 120 + 35 * Math.cos(a * 0.9)); p.prevPos.copy(p.pos); p.vel.set(Math.cos(a), 0.3 * Math.cos(a * 1.7), -Math.sin(a * 0.9)).setLength(v); t.tick(p, []); t.events.length = 0; }
      if (t.stage !== 'fire' || !t.end) { last = was = null; continue; } const d = t.endAt(left / 0.02).sub(t.source).normalize(); if (last) { const v = d.clone().sub(last).multiplyScalar(60); if (was) { n++; if (v.distanceTo(was) > 0.15) rough++; } was = v; } last = d;
    }
    assert.ok(n > 60, `${n}`); assert.ok(rough / n < 0.03, `at ${speed} m/s, ${rough} of ${n} pictures jump`);
  }
});
test('Losing one hand tips him over onto that side, he can’t fire till it’s back, and then he sits up again', () => {
  for (const side of ['L', 'R']) for (const slope of [0, 0.6]) {
    const g = fresh(V(0, 60, 90)), t = g.addStarer({ at: V(0, 45, 0), yaw: Math.PI, slope }), k = side === 'L' ? -1 : 1; t.clear = () => true; const log = [], go = (s) => { for (let i = 0; i < s * 50; i++) { g.player.pos.set(0, 60, 90); g.player.vel.set(0, 0, 0); g.tick(input(g.player)); log.push(...g.events); g.events.length = 0; } }; go(0.2); const up = t.local.headTop.y; t.hurtHand(side); go(3);
    go(GIANT.handHeals - 4); assert.ok(!log.some((e) => e.type === 'stare') || log.findIndex((e) => e.type === 'stare') < log.findIndex((e) => e.type === 'drop')); go(4); assert.ok(!t.tip && Math.abs(t.local.headTop.y - up) < 1.2); go(4); assert.ok(log.some((e) => e.type === 'stare'), 'he never looks again');
  }
});
// Mike: "the laser guy's laser should take trees down and go through them. but not for visual detection".
test('A pine hides her from him, but his beam goes through it, takes it down and still gets to her', () => {
  const at = V(-113.6, 1.03, 116), g = fresh(at.clone()), p = g.player, t = g.addStarer(SEATS[0]); t.sit(0.02); g.trees.tick(g); assert.ok(!t.sees(p) && !t.clear(p.pos) && t.clear(p.pos, true)); t.left = 0; for (let i = 0; i < 200; i++) { g.tick(input(p)); } assert.equal(t.alert, 0, 'he saw her through a tree');
  t.stage = 'hold'; t.wake = t.aim = 1; t.left = 0.1; t.target = p.pos.clone(); const log = []; for (let i = 0; i < 150; i++) { g.tick(input(p)); log.push(...g.events); g.events.length = 0; }
  const has = (k) => log.some((e) => e.type === k); assert.ok(has('beam') && has('treehit') && has('treelands') && has('burned'), log.map((e) => e.type).join()); assert.ok(g.trees.cut.length >= 1);
});
// Mike: "There should be a maximum angle that the eye can rotate along his head, and his head should try to keep track of you. I just had an instance where the laser went like horizontal with his head looking forward when I was like right next to his head."
test('His beam never leaves further than 30 degrees from where his head points, and beside his head you’re safe till it comes round', () => {
  for (const [r, speed] of [[6, 8], [20, 20], [60, 35]]) { const g = fresh(V(0, 60, 0)), t = g.addStarer(SEATS[3]), p = g.player; g.world.gravity = 0; t.left = 0; t.clear = () => true; let a = -1.2, way = 1, burned = 0;
    for (let i = 0; i < 500; i++) { a += way * speed / r * 0.02; if (Math.abs(a) > 1.5) way = -Math.sign(a); const y = t.yaw + a, e = t.source; p.pos.set(e.x - Math.sin(y) * r, e.y - r * 0.3, e.z - Math.cos(y) * r); p.vel.set(-Math.cos(y), 0, Math.sin(y)).multiplyScalar(way * speed); g.tick(input(p)); if (t.end) assert.ok(t.turned(t.end) < STARE.eye + 0.03, `${r} m: ${t.turned(t.end)}`); burned += g.events.filter((e) => e.type === 'burned').length; g.events.length = 0; if (burned) break; } if (r === 6) assert.equal(burned, 0); }
  const g = fresh(V(0, 60, 0)), t = g.addStarer(SEATS[3]), y = t.yaw + 1.1, e = t.source, at = V(e.x - Math.sin(y) * 7, e.y, e.z - Math.cos(y) * 7), p = g.player; t.clear = () => true; t.wake = 1; t.next('aim'); t.target = at.clone(); let turned = 0; for (let i = 0; i < 100; i++) { p.pos.copy(at); p.vel.set(0, 0, 0); const was = t.head[0]; g.tick(input(p)); turned = Math.max(turned, Math.abs(t.head[0] - was) / 0.02); if (i < 10) assert.equal(t.aim, 0); } assert.ok(t.aim > 0.3 && t.turned(at) < 0.3, 'his head never came round'); assert.ok(turned <= STARE.turn + 1e-6);
});
// Mike: "it could look like you're going to dodge it, like it's not able to catch up with you. But then once he actually starts firing it, it starts turning at you way faster, and then you get hit."
test('While he charges the light keeps up with her until he fires, so it is on her whenever the beam will be, and the beam never turns faster than it did', () => {
  for (const v of [0, 20, 38, 45, 52]) {
    const g = fresh(V(0, 60, 90)), p = g.player, t = g.addStarer({ at: V(0, 45, 0), yaw: Math.PI, slope: 0.6 }), off = {}, turn = {}; g.world.gravity = 0; t.clear = () => true; let was = null, hit = false;
    for (let i = 0, a = -1.5; i < 420 && !hit && a < 1.5; i++) { if (t.stage === 'rest' || t.stage === 'wake') a = -1.1; else a += v / 90 / 50; const at = V(Math.sin(a) * 90, 62, Math.cos(a) * 90); p.pos.copy(at); p.prevPos.copy(at); p.vel.set(Math.cos(a) * v, 0, -Math.sin(a) * v); g.tick(input(p, { eye: at.clone() })); hit = g.events.some((e) => e.type === 'burned'); g.events.length = 0; p.pos.copy(at);
      const way = t.end && t.end.clone().sub(t.source).normalize(); if (way && ['aim', 'hold', 'fire'].includes(t.stage)) { off[t.stage] = way.angleTo(at.clone().sub(t.source).normalize()) * 90; if (was && t.aim > 0.3) turn[t.stage] = Math.max(turn[t.stage] || 0, way.angleTo(was) * 50); } was = way; }
    if (v < STARE.dodge) assert.ok(hit && off.hold < 1, `${v} m/s: ${off.hold} m off as he fires, hit ${hit}`); else assert.ok(!hit && off.hold > STARE.width, `${v} m/s: ${off.hold} m off, hit ${hit}`);
    if (turn.fire) assert.ok(turn.fire <= turn.hold + 0.02, `${v} m/s: turns ${turn.fire} firing, ${turn.hold} before it`);
  }
});
