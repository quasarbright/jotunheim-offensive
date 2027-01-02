import test from 'node:test';
import assert from 'node:assert/strict';
import { city, fresh, input, V } from './help.js';
import { Game } from '../src/game.js';
import { readFileSync, readdirSync } from 'node:fs';
import { Input } from '../src/input.js';
import { Clock } from '../src/clock.js';
import { TICK } from '../src/config.js';
import { CAST, Film, Projector, acted, goOn, playOn, towards, STEPS, KEEP, LONGEST } from '../src/film.js';
import { ASKS, TURN, asked, steady, stands, unpack } from '../src/record.js';
import { checks, mend, open, press, read, write } from '../src/squeeze.js';
import { SIZE, Shots, put, viewed } from '../src/shots.js';
import { ChaseCamera } from '../src/camera.js';
import { Clips, kindOf, newest, star } from '../src/clips.js';
import { buildCity } from '../src/city.js';
import { rng } from '../src/math.js';
import { SEATS, climbs } from '../src/starer.js';
import { replayClip } from '../tools/replay.mjs';

// A rough player: hooks and swings at whatever is nearest, giants or pines, never the same twice.
function play(seed, steps, { trees = false, laser = false, witch = false } = {}) {
  const town = buildCity(), g = new Game(town, { seed }), film = new Film(town), r = rng(seed), clock = new Clock(); let look = V(0, 0, -1), hold = 0, charge = 0, hook = false, log = [];
  if (trees) { const c = town.pines[4]; g.player.reset(V(c.x + 1.6, 1.1, c.z + 1.6)); }
  if (witch) { g.player.reset(V(11, 1.03, 150)); const t = g.addWitch(V(5, 26, 95)); t.here = 1; t.next('gather', 0.4); }
  if (laser) { g.addStarer(SEATS[16]); g.player.reset(V(11, 1.03, 150)); }
  for (let i = 0; i < steps && !g.over; i++) {
    const p = g.player, near = g.giants.filter((t) => !t.dead).map((t) => t.point('neckSpot', p.pos)).sort((a, b) => a.distanceTo(p.pos) - b.distanceTo(p.pos))[0], pine = trees && i < 420 && town.pines[4], to = pine ? V(pine.x, p.pos.y, pine.z) : near; if (to) look.lerp(to.clone().sub(p.pos).normalize(), pine ? 1 : 0.15).normalize();
    if (--hold < 0) { hook = !pine && r() < 0.7; hold = 10 + r() * 50; } const slash = !(charge > 28 && (pine || near && near.distanceTo(p.pos) < 5.5)); charge = slash ? charge + 1 : 0;
    const { numbers, input: said } = steady(input(p, { x: r() < 0.1 ? 1 : 0, y: pine ? 0 : 1, reel: true, jumpPressed: !pine && r() < 0.03, hooks: [hook], taps: !pine && r() < 0.02 ? ['w', 'W', 'w'] : [], slash, look: look.clone() }));
    clock.advance(TICK, 0, () => { g.tick(said); const events = g.events.splice(0); log.push(...events.map((e) => e.type)); film.keep(g, { events, yaw: 0, pitch: 0 }, numbers); });
  }
  return { g, film, log };
}
const sure = (g) => JSON.stringify([stands(g), g.player.pos, g.player.vel, g.trees.cut.map((t) => [t.i, t.state, t.th]), g.giants.map((t) => t.pose.headYaw)]);

test('What she is asked to do comes back from its numbers the same, and nothing that is asked is left out', () => {
  const said = steady({ x: -1, y: 1, vertical: 1, stop: false, reel: true, jumpPressed: true, hooks: [true], cutDrops: false, slash: true, slashTap: true, snap: false, taps: ['w', 'W', 'w', 'd'], look: V(0.3, -0.4, 0.5).normalize(), eye: V(3.14159, 20.5, -7) }), again = steady({ ...said.input });
  assert.deepEqual(again.numbers, said.numbers); assert.deepEqual(asked(said.numbers), asked(again.numbers)); assert.deepEqual(said.input.taps, ['w', 'W', 'w', 'd']); assert.ok(said.input.look.distanceTo(V(0.3, -0.4, 0.5).normalize()) < 3e-5);
  const had = globalThis.addEventListener, doc = globalThis.document; globalThis.addEventListener = () => {}; globalThis.document = {}; try { const i = new Input({ addEventListener() {} }).read(V(0, 0, -1), V()); for (const k of Object.keys(i)) assert.ok(ASKS.includes(k), `a copied clip would lose "${k}": add it to steady and asked in src/record.js`); } finally { globalThis.addEventListener = had; globalThis.document = doc; }
});
test('A run copied before Clip That can still be read', () => { const i = unpack([0, 1, 0, 0b1000101, 'wW', 0, 0, -1, 1, 2, 3]); assert.equal(i.stop, true); assert.equal(i.reel, false); assert.deepEqual(i.hooks, [true]); assert.equal(i.slash, true); assert.deepEqual(i.taps, ['w', 'W']); });
for (const [name, seed, steps, how] of [['a fight', 6, 2600, {}], ['a tree she cut down', 3, 1500, { trees: true }], ['a laser giant', 8, 700, { laser: true }], ['a witch', 8, 700, { witch: true }]]) test(`A pasted clip of ${name} plays on to the very same end`, async () => {
  const { g, film, log } = play(seed, steps, how); if (how.trees) assert.ok(g.trees.cut.length && log.includes('treelands'), 'no tree came down'); else if (how.witch) assert.ok(log.includes('throw'), 'she never threw'); else if (how.laser) assert.ok(log.includes('lock'), 'he never looked at her'); else assert.ok(log.includes('kill'), 'nothing happened');
  const clip = film.cut(film.steps - 30 * STEPS, film.steps), text = await write(clip, { about: { version: 'now' }, end: stands(g) }, 'A clip'); assert.ok(text.length < 25000, `${text.length} characters`);
  const back = await replayClip(`look at this:\n> ${text.replace(/(.{70})/g, '$1\n')}\n thanks`); assert.equal(sure(back.game), sure(g)); assert.deepEqual(back.end, JSON.parse(JSON.stringify(stands(g)))); assert.equal(back.about.version, 'now');
  if (!how.trees && !how.laser && !how.witch) { const c = acted(buildCity(), await read(text)), [a, b] = [clip, c].map((x) => { const p = new Projector(film.city, x); const at = []; for (let i = 0; i < x.length; i++) { p.show(i); at.push(p.game.player.pos.toArray().map((v) => +v.toFixed(3)).join()); } return { at, n: x.length }; }); assert.equal(a.n, b.n); assert.deepEqual(a, b); }
  if (how.trees) { const mid = Math.ceil(film.steps / 2 / STEPS) * STEPS, c = film.cut(mid, film.steps), h = playOn(buildCity(), c, 0); goOn(h, c.keys); assert.equal(sure(h), sure(g), 'from a moment when it was already down'); }
});
test('A paste with a few wrong letters is put right, and a worse one says where it broke', async () => {
  const { g, film } = play(5, 1500), text = await write(film.cut(0, film.steps), { about: {}, end: stands(g) }, 'x'), [s, check] = text.slice(text.indexOf('MO1:') + 4).replace('=', '').replace('=', '').split('.'), other = (c) => c === 'A' ? 'B' : 'A', put = (i, how) => s.slice(0, i) + how(s[i]) + s.slice(i + 1);
  assert.deepEqual(mend(s, check), { text: s, mended: 0 }); assert.equal((await read(text)).checked, true);
  for (let i = 0; i < s.length; i += 137) { assert.equal(mend(put(i, other), check).text, s, `one wrong at ${i}`); assert.equal(mend(put(i, () => ''), check).text, s, `one missing at ${i}`); assert.equal(mend(put(i, (c) => c + other(c)), check).text, s, `one too many at ${i}`); if (s[i + 1] && i % 64 < 63) assert.equal(mend(s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2), check).text, s, `two swapped at ${i}`); }
  let bad = s; for (const i of [70, 200, 900]) bad = bad.slice(0, i) + other(bad[i]) + bad.slice(i + 1); const c = await read(`x\nMO1:${bad}.${check}`); assert.equal(c.mended, 3); assert.deepEqual(c.end, JSON.parse(JSON.stringify(stands(g))));
  assert.equal(mend(s, check.slice(0, 12) + other(check[12]) + check.slice(13)).text, s, 'a wrong letter in the check itself');
  const cut = s.slice(0, 260) + s.slice(300); try { mend(cut, check); assert.fail('it passed'); } catch (e) { assert.equal(e.wrong.length, 1, e.message); assert.ok(e.wrong[0].from <= 261 && e.wrong[0].to >= 260 && e.wrong[0].to <= 300, e.message); assert.match(e.message, /This paste is broken/); }
  await assert.rejects(read(`x\nMO1:${s.slice(0, 500)}.${check}`), /broken/); assert.equal((await read(text.split('.')[0])).checked, false, 'one copied before the check still reads');
  assert.equal(checks(s), check);
});
test('A kept clip shows every step as it was, to under a millimeter, and stays small', async () => {
  const { g, film } = play(5, 1700), clip = film.cut(0, film.steps), bytes = await press(clip, { value: 7 }), back = await open(bytes); assert.ok(bytes.length < 1.6e6, `${bytes.length} bytes`); /* a step takes 0.7 to 1.35 KB, by how many enemies are about, and any change to how she moves makes this another run */ assert.equal(back.about.value, 7); assert.equal(back.length, clip.length); assert.deepEqual(back.marks, clip.marks);
  const a = new Projector(film.city, clip), b = new Projector(film.city, back); for (let i = 0; i < clip.length; i++) { a.show(i); b.show(i); if (i % 97) continue; const [p, q] = [a.game, b.game]; assert.ok(p.player.pos.distanceTo(q.player.pos) < 1e-3); p.giants.forEach((t, k) => { assert.equal(t.state, q.giants[k].state); assert.ok(t.local.headTop.distanceTo(q.giants[k].local.headTop) < 5e-3); }); }
  assert.ok(b.game.player.pos.distanceTo(g.player.pos) < 1e-3); assert.equal(b.game.score, g.score);
});
test('A laser giant on his way up a wall, or crippled under it, is where he was in a replay, so a run plays on the same from there', () => {
  for (const hurt of [null, 'heelL', 'heels', 'wristR']) {
    const town = buildCity(), g = new Game(town, { seed: 4, giants: false }), film = new Film(town), seats = climbs(town), t = g.addStarer(seats.filter((s) => !s.slope)[3], true).rise(), down = g.addStarer(seats.filter((s) => s.slope)[2], true).rise(), was = []; g.player.reset(t.pos.clone().add(V(0, 1.03, 30)));
    for (let i = 0; i < 1300; i++) { if (i === 260 && hurt) for (const o of [t, down]) for (const k of hurt === 'heels' ? ['L', 'R'] : [hurt.at(-1)]) if (hurt.startsWith('heel')) { o.injured.knee = 99; o.footless[k] = true; } else { o.injured[k] = 99; o.severed[k] = true; } const { numbers, input: said } = steady(input(g.player, {})); g.tick(said); film.keep(g, { events: g.events.splice(0), yaw: 0, pitch: 0 }, numbers); was.push(g.giants.map((o) => o.joints.neckSpot.clone())); }
    const p = new Projector(town, film.cut(0, film.steps)); for (let i = 0; i < was.length; i += 7) { p.show(i); p.game.giants.forEach((o, k) => assert.ok(o.joints.neckSpot.distanceTo(was[i][k]) < 0.02, `${hurt} ${o.wall?.stage} ${i}: ${o.joints.neckSpot.distanceTo(was[i][k])} m off`)); }
  }
});
test('A clip from before a release that added something to the game still shows and plays on', async () => {
  const { film } = play(5, 700), clip = film.cut(0, film.steps), old = await open(await press(clip, {})), at = old.shapes.findIndex((s) => s.kind === 'Game'), k = old.shapes[at].keys.indexOf('streakLeft'); assert.ok(k >= 0); old.shapes[at].keys[k] = 'wasCalledThis';
  const p = new Projector(film.city, old); for (let i = 0; i < 60; i++) p.show(i); assert.equal(typeof p.game.streakLeft, 'number'); const text = await write(clip, { about: {}, end: {} }, 'x'), c = await read(text); Object.values(c.clip.shapes).find((s) => s.kind === 'Game').keys[k] = 'wasCalledThis'; assert.equal(acted(buildCity(), c).length, clip.length);
});
test('Every kind of enemy comes back from a clip as himself, and can still be drawn and asked where he is', () => {
  const g = fresh(V(0, 1.03, 130)), film = new Film(g.city); for (const t of [g.addGiant(V(0, 0, 90)), g.addGiant(V(12, 0, 90), 0, true), g.addStone(V(-12, 0, 90), 0, 'slab'), g.addDrummer(V(0, 0, 70)), g.addBeli(V(0, 0, 160)), g.addStarer(SEATS[0]), g.addWolf(V(20, 0, 110)), g.addValkyrie(V(0, 30, 90)), g.addWitch(V(9, 30, 90)), g.addWitch(V(9, 30, 99), 'sun'), g.addWitch(V(9, 30, 80), 'dead'), g.addBigWitch(V(-9, 30, 90), 'glacier')]) assert.ok(t);
  for (let i = 0; i < 60; i++) { g.tick(input(g.player)); film.keep(g, { events: g.events.splice(0), yaw: 0, pitch: 0 }, steady(input(g.player)).numbers); }
  const shown = new Projector(g.city, film.cut(0, film.steps)); shown.show(40); const kinds = (q) => q.giants.map((t) => t.constructor.name).sort(); assert.deepEqual(kinds(shown.game), kinds(g)); for (const t of shown.game.giants) { assert.ok(t.point('neckSpot').isVector3, t.constructor.name); assert.ok(t.capsules().length, t.constructor.name); if (!t.aloft && !t.rides) t.decks(); }
});
test('The film keeps the last half minute, and longer only while a clip needs it', () => {
  const g = new Game(city, { seed: 2, giants: false }), film = new Film(city), go = (n) => { for (let i = 0; i < n; i++) film.keep(g, { events: [] }, null); };
  go(40 * STEPS); assert.ok(film.length >= KEEP * STEPS && film.length <= (KEEP + 1) * STEPS); film.hold = film.steps - 5 * STEPS; const from = film.hold; go(50 * STEPS); assert.ok(film.gone <= from && film.gone > from - 32 * STEPS); go(80 * STEPS); assert.ok(film.length <= LONGEST * STEPS); film.hold = Infinity; go(1); assert.ok(film.length <= (KEEP + 1) * STEPS);
});
test('The best kill, the fastest and the longest streak each keep their clip, and only a better one replaces it', async () => {
  const kept = new Map(), store = { get: async (k) => kept.get(k), put: async (k, v) => { kept.set(k, v); } }, puts = []; store.both = async (put, gone = []) => { for (const k of gone) kept.delete(k); for (const [k, v] of put) kept.set(k, v); }; const g = new Game(city, { seed: 2, giants: false }), film = new Film(city), make = () => new Clips(film, { store, press: async (job) => { puts.push([job.about.kind, job.about.value, job.clip.steps.length]); return { bytes: await press(film.cut(film.steps - 60, film.steps), job.about), text: job.line }; } });
  let clips = make(); await clips.ready; const go = (n, kill) => { for (let i = 0; i < n; i++) { const events = i || !kill ? [] : [{ type: 'kill', rank: 'iced', giant: null, ...kill }]; for (const e of events) clips.kill(e, 'Sliced and Iced'); film.keep(g, { events }, null); clips.tick(() => ({})); } };
  go(1000); go(600, { points: 500, speed: 30, streak: 1 }); await clips.saving; assert.deepEqual(puts, [['best', 500, 500], ['fast', 30, 500]]); puts.length = 0;
  go(600, { points: 400, speed: 40, streak: 1 }); await clips.saving; assert.deepEqual(puts.map((p) => p.slice(0, 2)), [['fast', 40]]); puts.length = 0; // slower or cheaper ones change nothing
  go(200, { points: 100, speed: 10, streak: 1 }); go(200, { points: 100, speed: 10, streak: 2 }); go(200, { points: 100, speed: 10, streak: 3 }); assert.deepEqual(puts, []); go(200); await clips.saving; assert.deepEqual(puts, [['streak', 3, 750]]); puts.length = 0; // four seconds before the first of the three, to three after the last
  assert.equal(film.hold, Infinity); clips = make(); await clips.ready; assert.deepEqual([clips.kept.best.value, clips.kept.fast.value, clips.kept.streak.value], [500, 40, 3]); // the next visit
  go(10, { points: 900, speed: 1, streak: 1 }); clips.tick(() => ({}), true, true); go(400); await clips.saving; assert.deepEqual(puts.map((p) => p.slice(0, 2)), [['best', 900], ['best', 900]]); assert.ok(puts[1][2] > puts[0][2]); // paused right after it: kept at once, and again when it has played out
  const c = await clips.get('best'); assert.equal(c.about.value, 900); assert.match(c.text, /best kill, 900 points/); assert.ok(c.clip.length > 50);
});
test('A clip you save stays till you delete it, comes back with Undo, and says so when there is no room', async () => {
  const kept = new Map(); let full = false; const store = { get: async (k) => kept.get(k), put: async (k, v) => kept.set(k, v), both: async (put, gone = []) => { if (full) throw Object.assign(new Error('x'), { name: 'QuotaExceededError' }); for (const k of gone) kept.delete(k); for (const [k, v] of put) kept.set(k, v); } };
  const { film } = play(5, 400), clip = film.cut(0, film.steps), make = () => new Clips(film, { store, press: async ({ clip: c, about, text }) => { const { Clip } = await import('../src/clip.js'), bytes = await press(new Clip(c), about); for (const s of c.steps) structuredClone(s.kinds, { transfer: [s.kinds.buffer] }); return { bytes, text }; } }); let clips = make();
  const a = await clips.save(clip, { name: 'Double Kill', value: 900, says: 'Shattered', of: 'x-1' }, 'the text'); assert.ok(clip.steps[5].kinds.length, 'the one that is playing was taken'); await new Promise((r) => setTimeout(r, 3)); const b = await clips.save(clip, { name: 'Eaten', value: '', says: '' }, 't'); clips = make(); await clips.ready; assert.deepEqual(clips.saved.map((x) => x.name), ['Eaten', 'Double Kill']);
  const c = await clips.get(a.id); assert.equal(c.text, 'the text'); assert.equal(c.clip.length, clip.length); assert.equal(new Projector(film.city, c.clip).same, true);
  const back = await clips.drop(a.id); assert.deepEqual(clips.saved.map((x) => x.id), [b.id]); assert.ok(!kept.has(a.id)); await back(); assert.deepEqual(clips.saved.map((x) => x.id), [b.id, a.id]); assert.ok(kept.has(a.id));
  full = true; await assert.rejects(clips.save(clip, { name: 'x' }, 't'), /full/); assert.equal(clips.saved.length, 2); full = false; assert.ok(clips.has('x-1') && !clips.has('x-2')); assert.ok(clips.has('text-the text') && !clips.has('text-another'), 'the same clip, copied and pasted'); assert.equal(clips.oldest.id, a.id); await clips.save(clip, { name: 'y' }, 't', true); assert.deepEqual(clips.saved.map((x) => x.name), ['y', 'Eaten']); assert.ok(!kept.has(a.id));
});

test('A copy of a record marks the same kill as the record, and copies from one kill keep their order', () => {
  const kill = (step, points, speed) => ({ what: 'kill', step, points, speed }), marks = [kill(10, 900, 40), kill(20, 500, 62), { what: 'dead', step: 30 }], clip = { marks };
  for (const [k, value, step] of [['best', 900, 10], ['fast', 62, 20], ['streak', 2, null]]) { const of = `${k}-123`; assert.equal(kindOf({ of }), k); assert.equal(star(k, clip, value)?.step ?? null, step, k); }
  assert.deepEqual(['12-900', 'text-abc', undefined].map((of) => kindOf({ of })), ['best', 'best', 'best']); const at = (on) => ({ played: 5, on }); assert.deepEqual([at(1), at(3), at(2)].sort(newest).map((a) => a.on), [3, 2, 1]);
});
test('Which of the three a warrior is goes by the game’s own count, so one that comes during a clip is the same one in the replay', () => {
  const kinds = () => { const g = fresh(V(0, 40, 0)); return [1, 2, 3, 4].map(() => g.addGiant(V(0, 0, -200), 0, true)).map((t) => [t.kind, t.build]); }, a = kinds(); kinds(); assert.deepEqual(kinds(), a); assert.equal(new Set(a.map(([k]) => k)).size, 3);
});
// Mouse moves reach the page once a frame, so a step alone never says where the picture really pointed.
const mouse = (t) => 1.4 * Math.sin(2.1 * t) + 0.5 * Math.sin(7 * t), happens = (clock, i) => { if (i === 20) clock.hold(0.12); if (i === 60) clock.hold(0.2, true); };
function turning(fps = 60, seconds = 3) {
  const live = new Clock(), shots = new Shots(), chase = new ChaseCamera(city.world), all = [], seen = []; let i = 0, told = 0;
  for (let t = 1 / fps; t < seconds; t += 1 / fps) { const now = mouse(t); shots.frame(1 / fps); live.advance(1 / fps, t, (at) => { chase.aimYaw = chase.yaw = told; all.push(shots.step(chase, live.left, [now, now / 9])); happens(live, i++); }); told = now; chase.yaw = now; chase.pitch = now / 9; shots.drawn(chase); seen.push([i - 1, now]); }
  return { all, seen };
}
test('A replay turns the view just as it turned when you played, at any frame rate, while a hit holds the picture too', () => {
  for (const fps of [30, 60, 144]) {
    const clip = { shots: turning(fps).all }, clock = new Clock(); let j = -1, since = 0, worst = 0, late = 0;
    for (let t = 1 / 60; t < 2.6; t += 1 / 60) { since += 1 / 60; clock.advance(1 / 60, t, () => { j++; since = clock.left; happens(clock, j); }); if (j < 1) continue; const v = viewed(clip, j, towards(clock, since)), off = Math.abs(v.yaw - mouse(t)); worst = Math.max(worst, off); assert.ok(Math.abs(v.pitch - v.yaw / 9) < 1e-6); late = Math.max(late, Math.abs(clip.shots[j].at(-2) - mouse(t))); }
    assert.ok(worst < (fps < 60 ? 0.01 : 0.004), `${fps} a second: ${worst} radians off`); assert.ok(late > 0.3, 'this would have passed before');
  }
});
test('The camera and every view come back from a kept clip, and one from before there were any still plays', async () => {
  const { film } = play(5, 120), clip = film.cut(0, film.steps), { all } = turning(); assert.deepEqual(clip.shots, [], 'a film without a camera has none'); clip.shots = all.slice(0, clip.length); assert.ok(new Set(clip.shots.map((s) => s.length)).size > 1, 'no long step');
  const back = await open(await press(clip)); assert.equal(back.shots.length, clip.length); back.shots.forEach((s, i) => { assert.equal(s.length, clip.shots[i].length); s.forEach((x, k) => assert.ok(Math.abs(x - clip.shots[i][k]) < 1e-5, `step ${i}, number ${k}`)); });
  clip.shots = []; const old = await open(await press(clip)); assert.deepEqual(old.shots, []); assert.deepEqual(viewed(old, 3, 0.5), { yaw: 0, pitch: 0 });
});
test('The camera hangs in a replay exactly where it hung', () => {
  const c = new ChaseCamera(city.world), d = new ChaseCamera(city.world); c.now = { ...c.now, lag: V(1, 2, 3), slide: 0.3, dist: 5, fov: 81, roll: 0.1, low: 0.2, aside: V(0, 1, 0), lift: 0.1, held: 0.9, over: V(-1, 0.3, 0), rising: 0.4, down: 0.2 }; c.jolt(1); c.burst(V(0, 0, -1)); c.punch(3);
  const s = new Shots(); s.frame(TICK); const shot = s.step(c, 0, [1, 0.1]); assert.equal(shot.length, SIZE + 4); put(d, shot, true); assert.deepEqual(d.now, c.now); assert.equal(d.was, d.now); assert.deepEqual([d.shake, d.kick, d.spring.wide, d.spring.v], [c.shake, c.kick, c.spring.wide, c.spring.v]);
  const keys = new Set(Object.keys(c.now)); const g = fresh(V(0, 40, 0)); c.tick(g.player); for (const k of Object.keys(c.now)) assert.ok(keys.has(k), `the camera's "${k}" is not written down: add it to src/shots.js`);
});

// Mike, 2027-01-01, after 219 kills: "I'm hearing the sounds in the replay, but the video isn't moving at all." The stone giant was new and missing here, so the film wrote him down as nobody and nothing could draw him.
test('Every kind of enemy there is can be filmed', () => {
  const src = new URL('../src/', import.meta.url), all = readdirSync(src).filter((f) => f.endsWith('.js')).flatMap((f) => [...readFileSync(new URL(f, src), 'utf8').matchAll(/class (\w+) extends (\w+)/g)].map((m) => m.slice(1))), kin = new Set(['Giant']);
  for (let was = 0; was < kin.size;) { was = kin.size; for (const [k, of] of all) if (kin.has(of)) kin.add(k); } assert.ok(kin.size > 8); for (const k of kin) assert.ok(CAST[k], `${k} is missing from CAST in src/film.js`);
});
test('One of everybody in a crowd stands in a replay where they stood, and a run plays on from there', () => {
  const town = buildCity(), g = new Game(town, { seed: 5, giants: false }), film = new Film(town), was = []; g.player.reset(V(0, 25, 60));
  g.addGiant(V(0, 0, 20)); g.addGiant(V(12, 0, 0), 0, true); g.addBeli(V(0, 0, 105)); g.addStone(V(-8, 0, 10), 0, 'crag'); g.addStone(V(0, 0, -25), 0, 'slab'); g.addStarer(SEATS[16]); for (const k of ['star', 'sun', 'dead']) g.addWitch(V(5, 26, 30), k); g.addBigWitch(V(0, 20, -40), 'glacier'); g.addValkyrie(V(20, 30, -60)); g.addWolf(V(0, 0, 90));
  for (let i = 0; i < 220; i++) { g.hearts = 3; const { numbers, input: said } = steady(input(g.player, {})); g.tick(said); film.keep(g, { events: g.events.splice(0), yaw: 0, pitch: 0 }, numbers); was.push(g.giants.map((o) => o.joints.headTop.clone())); }
  const clip = film.cut(0, film.steps), p = new Projector(town, clip); for (let i = 0; i < was.length; i += 9) { p.show(i); p.game.giants.forEach((o, k) => assert.ok(o.joints.headTop.distanceTo(was[i][k]) < 0.02, `${o.constructor.name} ${i}`)); }
  const on = playOn(town, clip, 0); goOn(on, clip.keys); assert.equal(sure(on), sure(g));
});
