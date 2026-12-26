import test from 'node:test';
import assert from 'node:assert/strict';
import { city, input, V } from './help.js';
import { Game } from '../src/game.js';
import { LIMIT, BURST } from '../src/config.js';
import { ACTIONS } from '../src/keys.js';
import { Tutorial, STEPS, BUTTONS } from '../src/tutorial.js';

function lesson(id) {
  const g = new Game(city, { seed: 7, giants: false }), t = new Tutorial(g); g.events.length = 0;
  if (id) { t.index = STEPS.findIndex((s) => s.id === id); if (t.step.giant) g.player.reset(V(0, 9, 100)); t.enter(g); }
  const go = (ticks, how = () => ({})) => { for (let i = 0; i < ticks && !t.finished; i++) { const key = input(g.player, how(i, g.player)); g.tick(key); t.tick(g, key, g.events); g.events.length = 0; } return t; };
  return { g, t, go };
}
const air = (g, y = 45) => { g.player.reset(V(0, y, 150)); };
const taps = (...at) => (i) => ({ taps: at.includes(i) ? ['d'] : at.includes(i - 1) ? ['D'] : [] });

test('Hooking a house passes the first lesson, and looking at it does not', () => {
  const at = (on) => () => ({ look: V(0.4, 0.1, -0.85).normalize(), hooks: [on], reel: true });
  const a = lesson(); a.go(150, at(false)); assert.equal(a.t.step.id, 'hook');
  const b = lesson(); b.go(150, at(true)); assert.equal(b.t.step.id, 'air');
});
test('The next burst lesson only starts once another burst is allowed', () => { const { g, t, go } = lesson('burst'); air(g); go(9, taps(2, 8)); const at = g.player.burstAt; while (t.step.id === 'burst') go(1); assert.ok(g.time - at > LIMIT.burstCooldown); });
test('A full gas bar really is three bursts, as the gas lesson says', () => assert.equal(Math.floor(BURST.tank / BURST.cost + 0.01), 3));
test('A single tap to steer is never called too slow', () => { const { g, t, go } = lesson('burst'); air(g, 80); go(40, taps(2)); assert.equal(t.slip, null); assert.ok(t.tried); });
test('A double tap in the air passes the burst lesson', () => { const { g, t, go } = lesson('burst'); air(g); go(12, taps(2, 8)); assert.equal(t.taps, 2); assert.ok(t.ending !== null); });
test('One tap lights the first key, then it goes out', () => { const { g, t, go } = lesson('burst'); air(g); go(4, taps(2)); assert.equal(t.taps, 1); go(20); assert.equal(t.taps, 0); assert.equal(t.slip, null); });
test('Tapping too slowly says so, and the late tap still starts a new pair', () => { const { g, t, go } = lesson('burst'); air(g); go(24, taps(2, 22)); assert.equal(t.slip, 'slow'); assert.equal(t.taps, 1); go(6, taps(4)); assert.equal(t.taps, 2); });
test('A double tap on the ground says to hook something first', () => { const { t, go } = lesson('burst'); go(30); go(8, taps(1, 5)); assert.equal(t.slip, 'ground'); assert.equal(t.ending, null); });
test('A double tap with no gas says so', () => { const { g, t, go } = lesson('burst'); air(g); g.player.tank = 0; go(8, taps(1, 5)); assert.equal(t.slip, 'empty'); });
test('Steering in the air takes two hooks in new places, and every hook that does not count says why', () => {
  const { g, t } = lesson('air'), at = (grounded, ...es) => { g.player.grounded = grounded; t.step.tick(t, g, {}, es.map((e) => ({ type: 'attach', ...e }))); }, z = (n) => ({ point: V(0, 9, n) });
  at(false, z(0)); assert.equal(t.count, 1); at(false, z(2)); assert.equal(t.count, 1); assert.match(t.note, /Too close/); at(false, { ...z(40), giant: {} }); assert.equal(t.count, 1); assert.match(t.note, /giant/);
  at(true); assert.equal(t.count, 0); assert.match(t.note, /landed/); at(false, z(0), z(20)); assert.ok(t.ending !== null);
});
test('Hanging still with the reel stopped says to swing', () => { const { g, t } = lesson('stop'), p = g.player; p.hooks[0].state = 'attached'; p.grounded = false; p.vel.set(0, 0, 0); for (let i = 0; i < 50; i++) t.step.tick(t, g, input(p, { stop: true }), []); assert.match(t.note, /hanging still/); assert.equal(t.ending, null); });
test('Bursting before the hand comes says it was too early', () => { const { g, t } = lesson('dodge'); g.player.reset(V(0, 9, 82)); t.step.tick(t, g, input(g.player), [{ type: 'burst', key: 'd' }]); assert.match(t.note, /Too early/); });
test('A giant lesson never starts with the giant out of sight or across town, when there is a street in view', () => {
  for (const id of ['dodge', 'legs', 'eyes']) for (const at of [V(0, 1.03, 184), V(0, 30, 184), V(-60, 1.03, 20), V(0, 25, 0)]) {
    const g = new Game(city, { seed: 7, giants: false }), t = new Tutorial(g); g.player.reset(at); t.index = STEPS.findIndex((s) => s.id === id); t.enter(g); const d = t.giant.pos.distanceTo(at); assert.ok(d < 46, `${id} ${d}`); assert.ok(t.sees(g, t.giant.pos.x, t.giant.pos.z), id + at.toArray()); assert.equal(g.giants.length, 1);
  }
});
test('Hanging in the wall jump lesson, or bursting instead of jumping, says why it did not count', () => {
  const { g, t } = lesson('walljump'), p = g.player; p.grounded = false; t.step.tick(t, g, input(p), [{ type: 'burst', key: 'up' }]); assert.match(t.note, /burst/); assert.equal(t.ending, null);
  p.hooks[0].state = 'attached'; p.hooks[0].target = V(0, 9, 0); p.vel.set(0, 0, 0); for (let i = 0; i < 60; i++) t.step.tick(t, g, input(p), []); assert.match(t.note, /hanging/);
  p.hooks[0].target = V(0, 0, 0); t.step.tick(t, g, input(p), []); assert.match(t.note, /hooked the ground/);
});
test('A giant you lost turns up on a street near you, facing you when it hunts and away when it does not', () => {
  for (const id of ['dodge', 'hand', 'legs', 'neck']) for (const at of [V(90, 1.03, -60), V(-80, 1.03, 150), V(0, 1.03, 190)]) {
    const { g, t, go } = lesson(id); g.player.reset(at); const was = t.giant; for (let i = 0; i < 250 && t.giant === was; i++) go(1); const G = t.giant, d = G.pos.distanceTo(g.player.pos); assert.notEqual(G, was, id); assert.ok(d > 15 && d < 56, String(d)); assert.equal(g.giants.length, 1);
    assert.ok(id === 'dodge' || id === 'hand' ? Math.abs(G.facing(g.player.pos)) < 0.5 : Math.abs(G.facing(g.player.pos)) > 2.6, id);
  }
});
test('Hooking a house with forward held runs up its wall, and jump leaves it', () => {
  for (const side of [-1, 1]) { const { g, t, go } = lesson('wallrun'); go(80); // she lets go once she has run past her hook, or it would swing her back
     let up = 0, still = 0; const ids = new Set(), start = g.player.pos.clone();
    go(700, (i) => { ids.add(t.step.id); if (g.player.wallRun) up++; still = g.player.speed < 1 ? still + 1 : 0; if (still > 20) { g.player.reset(start.clone()); still = 0; } /* hanging under a roof she drops down and tries again */ return { look: V(side * 0.8, 0.25, -0.5).normalize(), hooks: [(i + 80) % 120 < 100 && !g.player.slack && !g.player.whip], reel: true, y: 1, jumpPressed: t.step.id === 'walljump' && !!g.player.wallRun }; }); assert.ok(up > 10, 'ran ' + up); assert.ok(ids.has('burst'), [...ids].join()); }
});
test('The gas lesson wants a burst up and a burst down, not two of one', () => { const { g, t, go } = lesson('gas'), at = (key) => t.step.tick(t, g, {}, [{ type: 'burst', key }]); at('d'); at('up'); at('up'); assert.equal(t.count, 1); at('down'); assert.ok(t.ending !== null); });
test('Holding off the reel on the ground says what to do first', () => { const { t, go } = lesson('stop'); go(20, () => ({ stop: true, reel: false })); assert.match(t.note, /Hook a house/); });
test('A slash that hits nothing gets an answer, and the neck reasons stay out of the other lessons', () => { const { g, t, go } = lesson('eyes'), e = [{ type: 'slash' }, { type: 'miss', why: 'Come from behind' }]; t.tick(g, input(g.player), e); assert.equal(e.length, 1); go(40); assert.match(t.note, /Too far|Missed/); });
test('Killing it in the legs lesson says to try again', () => { const { g, t } = lesson('legs'); t.tick(g, input(g.player), [{ type: 'kill' }]); assert.match(t.note, /That killed it/); assert.equal(t.ending, null); });
test('Every key a lesson names is a real one', () => { for (const s of STEPS) for (const part of s.line) if (part.key) assert.ok(ACTIONS.some((a) => a.id === part.key), part.key); });
test('A slip goes away once it is no longer true', () => { const { g, t, go } = lesson('burst'); go(30); go(8, taps(1, 5)); assert.equal(t.slip, 'ground'); air(g); go(2); assert.equal(t.slip, null); go(60); go(24, taps(2, 22)); assert.equal(t.slip, 'slow'); air(g, 90); go(110); assert.equal(t.slip, null); });
test('Each weak spot is its own lesson, and only that cut passes it', () => { for (const [id, type] of [['legs', 'knee'], ['eyes', 'eyes'], ['neck', 'kill']]) { const { g, t } = lesson(id), other = id === 'eyes' ? 'knee' : 'eyes'; t.tick(g, input(g.player), [{ type: other }]); assert.equal(t.ending, null); t.tick(g, input(g.player), [{ type }]); assert.ok(t.ending !== null); } });
test('By thumb, no lesson names a key, a mouse button or a hold on the reel', () => {
  const t = new Tutorial(new Game(city, { seed: 7, giants: false }), { touch: true }); assert.equal(t.steps.length, STEPS.length);
  for (const s of t.steps) for (const part of s.line) if (part.key) assert.ok(BUTTONS[part.key], `${s.id}: ${part.key}`);
});
test('By thumb, a hook, then a slice to let go', () => {
  const g = new Game(city, { seed: 7, giants: false }), t = new Tutorial(g, { touch: true }), hook = (on, ev = []) => { g.player.hooks[0].state = on ? 'attached' : 'idle'; for (let i = 0; i < 60 && t.ending === null; i++) t.step.tick(t, g, input(g.player), ev); };
  hook(false); assert.equal(t.ending, null); hook(true); assert.ok(t.ending !== null);
  t.index = STEPS.findIndex((s) => s.id === 'stop'); t.enter(g); hook(false, [{ type: 'slash' }]); assert.match(t.note, /Hook/); hook(true); hook(true, [{ type: 'slash' }]); assert.ok(t.ending !== null);
});
test('No lesson, on keys or by thumb, talks about two hooks', () => { for (const touch of [false, true]) for (const s of new Tutorial(new Game(city, { seed: 7, giants: false }), { touch }).steps) assert.ok(!/both hooks|other hook|your hooks|two hooks|one hand/i.test(s.line.filter((x) => typeof x === 'string').join(' ')), s.id); });
test('Nothing in the tutorial mentions the boss', () => { for (const s of STEPS) assert.ok(!/boss|ymir/i.test(s.line.filter((x) => typeof x === 'string').join())); });
test('Every lesson can be skipped, and skipping them all finishes', () => { const { t, go } = lesson(); for (const s of STEPS) { assert.equal(t.step, s); t.skip(); go(2); } assert.ok(t.finished); });
test('Killing the giant early brings another for the last lesson', () => { const { t, go } = lesson(); t.giant.kill(); while (t.step.id !== 'neck') { t.skip(); go(2); } assert.ok(!t.giant.dead); });
test('The giant never hurts you, even with its eyes and a heel cut', () => {
  for (const hurt of ['none', 'eyes', 'knee']) for (const spot of [V(0, 1.03, 66), V(0, 12, 66)]) {
    const { g, t, go } = lesson('neck'); if (hurt === 'eyes') t.giant.hurtEyes(); if (hurt === 'knee') t.giant.hurtKnee('L');
    for (let i = 0; i < 12; i++) { g.player.reset(spot); go(50); assert.ok(!g.over && !g.player.grabbed, hurt); }
  }
});
const reach = (burstAt, id = 'dodge', y = 9) => { // hangs in front of the giant, and bursts this many steps into its reach
  const x = lesson(id), { g, t, go } = x; let n = -1; t.giant.yaw = Math.PI; g.player.reset(V(0, y, 82)); g.player.vel.set(0, 3, -4);
  for (let i = 0; i < 300 && t.ending === null && !g.player.grabbed; i++) { if (t.giant.state === 'attack') n++; if (n < 0 || burstAt < 0) { g.player.pos.set(0, y, 75.5); g.player.vel.set(0, 0, 0); } go(1, () => ({ taps: n === burstAt || n === burstAt + 4 ? ['d'] : n === burstAt + 1 ? ['D'] : [] })); }
  return x;
};
test('Bursting away as the giant reaches passes the dodge lesson', () => { const { g, t } = reach(10); assert.ok(!g.player.grabbed); assert.ok(t.ending !== null); });
test('Hanging still gets you caught, then let go with both its hands good for another try', () => {
  const { g, t, go } = reach(-9); assert.ok(g.player.grabbed); for (let n = 0; n < 3; n++) { go(120); assert.ok(!g.over && !g.player.dead); }
  assert.equal(t.step.id, 'dodge'); assert.equal(t.ending, null); assert.equal(t.giant.injured.L + t.giant.injured.R, 0);
});
test('Hang too high and it still reaches for you', () => { const { t } = reach(10, 'dodge', 24); assert.ok(t.ending !== null); });
test('Caught on purpose, tapping the slash key cuts you free and passes', () => { const { g, t, go } = reach(-9, 'hand'); assert.ok(g.player.grabbed); let n = 0; while (t.ending === null && n++ < 200) go(1, (i) => ({ slashTap: n % 8 === 0 })); assert.ok(n < 100, String(n)); go(10); assert.ok(!g.player.grabbed); });
test('Breaking free during the dodge lesson means you are not caught again just to practice it', () => {
  const { g, t, go } = reach(-9); for (let n = 0; g.player.grabbed && n < 200; n++) go(1, () => ({ slashTap: n % 8 === 0 })); assert.ok(t.broke); assert.equal(t.step.id, 'dodge'); t.done(0); go(2); assert.equal(t.step.id, 'cuthand'); t.done(0); go(2); assert.equal(t.step.id, 'legs');
});
test('A slash from far away says to get close', () => { const { g, t, go } = lesson('eyes'); t.tick(g, input(g.player), [{ type: 'slash' }]); go(40); assert.match(t.note, /Too far/); });
test('Drifting onto a wall before you can read the lesson does not pass it', () => { const { g, t } = lesson('wallrun'); g.player.wallRun = {}; for (let i = 0; i < 40; i++) t.step.tick(t, g, input(g.player), []); assert.equal(t.ending, null); });
test('Waiting in its hand drops you to try again', () => { const { g, t, go } = reach(-9, 'hand'); go(230); assert.ok(!g.over && t.ending === null); });
test('After the hands, the giant turns its back on you and stays put', () => { const { g, t, go } = lesson('dodge'); g.player.reset(V(0, 1.03, 90)); go(200); while (t.step.id !== 'legs') { t.skip(); go(2); }; const from = g.player.pos.clone(); go(200); assert.ok(Math.abs(t.giant.facing(from)) > 2.4, String(t.giant.facing(from))); const at = t.giant.pos.clone(); go(100); assert.ok(at.distanceTo(t.giant.pos) < 0.1); });
test('A kill finishes the last lesson, once its effects have had time to play', () => { const { g, t, go } = lesson('neck'); t.tick(g, input(g.player), [{ type: 'kill' }]); go(60); assert.ok(!t.finished); go(80); assert.ok(t.finished); });
test('A slash let go just before the hand closes passes the hand lesson, and too early says so', () => {
  const swing = (near) => { const { g, t, go } = lesson('cuthand'); t.giant.yaw = Math.PI; let let_go = false;
    for (let i = 0; i < 400 && t.ending === null && !g.player.grabbed && !t.note?.startsWith('Too early'); i++) { g.player.pos.set(0, 9, 75.5); g.player.vel.set(0, 0, 0); const h = t.giant.activeHand; if (i > 20 && (near ? h && t.giant.hand(h).distanceTo(g.player.pos) < 4.2 : true)) let_go = true; go(1, () => ({ slash: !let_go })); } return t; };
  assert.ok(swing(true).ending !== null); const early = swing(false); assert.equal(early.ending, null); assert.match(early.note, /Too early/);
});
test('In an alley too tight to swing, the swinging lesson sends you to a roof, and on the main street it does not', () => {
  const { g, t } = lesson('stop'); g.player.grounded = true; t.step.tick(t, g, input(g.player, { stop: false }), []); assert.equal(t.note, null);
  let at = null; for (let x = -80; x <= 80 && !at; x += 2) for (let z = -100; z < 180; z += 2) { const p = V(x, 3, z), wall = (a) => g.city.world.raycast(p, V(a, 0, 0), 20, 1)?.dist ?? 20; if (wall(1) + wall(-1) < 6 && wall(1) > 1 && wall(-1) > 1) { at = p; break; } }
  assert.ok(at); g.player.pos.set(at.x, 1.03, at.z); t.looked = -9; t.step.tick(t, g, input(g.player, { stop: false }), []); assert.match(t.note, /tight/);
});
test('Why a swing missed shows in the lesson, never over it', () => { const { g, t } = lesson('neck'), e = [{ type: 'miss', why: 'Too far away' }]; t.tick(g, input(g.player), e); assert.equal(e.length, 0); assert.match(t.note, /Too far away/); });
test('The lessons say that giants bite, and where', () => { for (const touch of [false, true]) assert.ok(new Tutorial(new Game(city, { seed: 7, giants: false }), { touch }).steps.some((s) => /mouth.*bitten/.test(s.line.join(' ')))); });
test('Standing where the giant can’t get to you says to go to it', () => { const { g, t, go } = lesson('cuthand'); t.giant.pos.copy(g.player.pos).add(V(0, 0, -30)); t.quiet = 9; t.step.tick(t, g, input(g.player), []); assert.match(t.note, /can’t get to you/); });
test('With Auto-Hold Hook off, the lessons say to hold Hook, and letting go passes the lesson about it', () => {
  const g = new Game(city, { seed: 7, giants: false }), t = new Tutorial(g, { touch: true, held: true }), words = t.steps.map((s) => s.line.filter((x) => typeof x === 'string').join(' ')).join(' '); assert.ok(!/until you slice/.test(words));
  t.index = STEPS.findIndex((s) => s.id === 'stop'); t.enter(g); g.player.grounded = false; g.player.hooks[0].state = 'attached'; t.step.tick(t, g, input(g.player), []); assert.equal(t.ending, null); g.player.hooks[0].state = 'idle'; t.step.tick(t, g, input(g.player), []); assert.ok(t.ending !== null);
});
test('A hunting giant comes for you again and again while you wait by it, also right by a wall', () => {
  for (const at of [V(66, 1.03, 125), V(-90, 1.03, -7), V(1, 1.03, 170), V(67, 1.03, 13), V(-15, 1.03, 163)]) {
    const { g, t } = lesson('cuthand'); g.player.reset(at); t.enter(g); let last = 0, most = 0; for (let i = 0; i < 1500; i++) { const p = g.player, to = t.giant.pos.clone().sub(p.pos).setY(0), far = to.length(); g.tick(input(p, { look: to.normalize(), y: far > 6 ? 1 : 0 })); if (g.events.some((e) => e.type === 'attack')) { most = Math.max(most, i - last); last = i; } t.tick(g, p.input, g.events.splice(0)); }
    assert.ok(Math.max(most, 1500 - last) < 600, `${at.toArray()} ${most / 50}`);
  }
});
