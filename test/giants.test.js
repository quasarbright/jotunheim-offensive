import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, has, pass, city, charge } from './help.js';
import { Game } from '../src/game.js';
import { STRUGGLE } from '../src/config.js';
import { input } from './help.js';

const facing = (t, p) => t.forward.angleTo(p.pos.clone().sub(t.pos).setY(0)) * 180 / Math.PI;
test('Cutting the neck kills, from a quick release to a slightly early one', () => { for (const speed of [25, 40, 60]) for (const frames of [1, 4, 8, 12]) { const r = pass({ speed, frames }); assert.ok(has(r.log, 'kill'), `${speed} m/s, ${frames} frames early`); assert.equal(r.g.kills, 1); } });
test('Passing a little beside the neck still counts', () => { for (const [dx, dy] of [[1.4, 0], [-1.4, 0], [0, 1.4], [1, 1]]) assert.ok(has(pass({ dx, dy }).log, 'kill'), `${dx},${dy}`); });
test('A release far too early misses, and so does never letting go', () => { assert.ok(!has(pass({ speed: 20, frames: 36 }).log, 'kill')); assert.ok(!has(pass({ frames: -60 }).log, 'kill')); });
test('A quick tap, or anything less than a full charge, only chips a neck', () => { for (const r of [pass({ tap: true }), pass({ full: false })]) { assert.ok(!has(r.log, 'kill')); assert.equal(r.log.filter((e) => e.type === 'chip').length, 1); assert.ok(!r.t.dead && r.t.chipped); assert.equal(r.g.score, 0); } });
test('A slow pass kills too', () => assert.ok(has(pass({ speed: 14, frames: 3 }).log, 'kill')));
test('One cut never kills the same giant twice', () => assert.equal(pass({}).log.filter((e) => e.type === 'kill').length, 1));
test('Cutting a knee drops the giant without killing it', () => { const { log, t } = pass({ part: 'kneeL', speed: 35 }); assert.ok(has(log, 'knee')); assert.ok(!t.dead); assert.ok(t.injured.knee > 0); });
test('A giant that has noticed you turns to face you wherever you stand near it', () => {
  for (const [x, z] of [[9, 0], [-9, 0], [0, 10], [6, 7]]) { const g = fresh(V(x, 1.03, 85 + z)), t = g.addGiant(V(0, 0, 85), 0); t.alert = 100; let best = 180; for (let i = 0; i < 400 && !g.player.grabbed && !g.over; i++) { run(g, 1); if (!g.player.grabbed) best = Math.min(best, facing(t, g.player)); } assert.ok(best < 45, `standing at ${x},${z}: ${best.toFixed(0)} degrees off`); }
});
// Taps slash `rate` times a second once grabbed.
const tapping = (g, rate) => (i, p) => ({ slash: !!p.grabbed && rate > 0 && Math.floor(i * rate / 25) % 2 === 1 });
test('A giant that has noticed you gets you when you stand in front of it: a grab, or a kick or stomp first', () => { let grabs = 0; for (const z of [81, 79, 77, 72, 65]) { const g = fresh(V(0, 1.03, z)); g.addGiant(V(0, 0, 85), 0); const log = run(g, 900); assert.ok(has(log, 'grabbed') || has(log, 'stun'), `standing ${85 - z} m in front`); if (has(log, 'grabbed')) grabs++; } assert.ok(grabs >= 3, `${grabs}`); });
const held = (gone, rate) => { const g = fresh(V(0, 11, 78)), t = g.addGiant(V(0, 0, 85), 0), p = g.player; p.grab({ giant: t, side: 'R', taps: STRUGGLE.taps(gone) }); g.grabTime = 0; t.hold(p, 'R'); g.events.length = 0; const log = run(g, 260, tapping(g, rate)); return { g, log, out: has(log, 'escape') }; };
test('Tapping slash breaks a grip: easy with every heart, hard with one gone, close to impossible on the last', () => {
  assert.ok(held(0, 2.5).out); assert.ok(!held(0, 0).out); assert.ok(held(1, 4.5).out && !held(1, 3).out); assert.ok(!held(2, 4.5).out && held(2, 9).out); assert.equal(held(0, 0).g.over?.how, 'eaten');
});
test('Holding slash is not tapping, and the last tap out doesn’t ready a cut', () => { const g = fresh(V(0, 11, 78)), t = g.addGiant(V(0, 0, 85), 0), p = g.player; p.grab({ giant: t, side: 'R' }); t.hold(p, 'R'); assert.ok(!has(run(g, 220, () => ({ slash: true })), 'escape')); const h = held(0, 4), at = h.log.find((e) => e.type === 'escape').i; assert.ok(!h.log.some((e) => e.type === 'slash' && e.i < at + 8)); });
test('A grab is as hard as the hearts you had when it got you', () => { for (const [hearts, taps] of [[3, 8], [2, 16], [1, 24]]) { const g = fresh(V(0, 1.03, 79)), t = g.addGiant(V(0, 0, 85), 0); t.only = null; g.hearts = hearts; for (let i = 0; i < 900 && !g.player.grabbed && !g.over; i++) { g.player.stunSafe = 1e9; run(g, 1); } assert.ok(g.player.grabbed, 'he never got her'); assert.equal(Math.round(g.player.grabbed.taps), taps); } });
// Stands still at a spot by an alert giant until something happens.
const by = (x, z, rand = 7) => { const g = fresh(V(x, 1.03, 85 + z)), t = g.addGiant(V(0, 0, 85), 0); for (let i = 0; i < rand; i++) t.rand(); t.alert = 100; t.clock.turn = 9; const log = []; for (let i = 0; i < 400 && !has(log, 'stun') && !g.over && !g.player.grabbed; i++) log.push(...run(g, 1)); return { g, t, log, stun: log.some((e) => e.type === 'dead' && e.how === 'stomped') ? 'stomp' : log.find((e) => e.type === 'stun')?.kind }; };
test('It kicks you when you’re a bit in front, stomps you beside or right under it, and sometimes grabs instead', () => {
  const count = (x, z) => { const n = { kick: 0, stomp: 0, grab: 0 }; for (let r = 0; r < 24; r++) { const b = by(x, z, r); n[b.stun || 'grab']++; } return n; }, front = count(0.8, -4.2), beside = count(2.6, 0.3);
  assert.ok(front.kick >= 10 && front.stomp <= 2 && front.grab >= 3, JSON.stringify(front)); assert.ok(beside.stomp >= 14, JSON.stringify(beside));
});
test('A kick throws you and leaves you stunned, and the run goes on; a stomp ends it', () => {
  let done = new Set(); for (let r = 0; r < 24; r++) for (const [x, z] of [[0.8, -4.2], [2.6, 0.3]]) { const { g, t, stun } = by(x, z, r); if (!stun) continue; if (stun === 'stomp') { done.add(stun); assert.ok(g.over); continue; } const p = g.player, from = p.pos.clone(); done.add(stun); t.kill(); g.over = null; let down = 0, far = 0; for (let i = 0; i < 200 && p.stun; i++) { run(g, 1, () => ({ y: 1, slash: true, jumpPressed: true, hooks: [true, true] })); down++; far = Math.max(far, Math.hypot(p.pos.x - from.x, p.pos.z - from.z)); if (p.stun) assert.ok(!p.primed && !p.hooked); } assert.ok(down * 0.02 > 1 && down * 0.02 < 3.8, `${stun} ${down * 0.02} s`); if (stun === 'kick') assert.ok(far > 5, `${far}`); assert.ok(!g.over); }
  assert.equal(done.size, 2);
});
test('While you’re down, a giant can only pick you up', () => { for (let r = 0; r < 12; r++) { const { g, stun } = by(0.8, -4.2, r); if (stun !== 'kick') continue; const p = g.player; p.stun.time = 6; const log = run(g, 280); assert.ok(!has(log, 'stun')); assert.ok(!log.some((e) => e.type === 'attack' && ['kick', 'stomp'].includes(e.kind))); } });
test('Hanging right by its body for a good while makes it reach back for you, and a normal pass never does', () => {
  let caught = 0, n = 0; for (const [x, y, z] of [[0, 13.5, 2.2], [0, 11, 2.4], [1.6, 13.6, 1.8], [-1.6, 12, 2], [2.8, 11, 1], [-2.4, 14.6, 1.4], [0, 9, 2.4], [1, 15.6, 1.6], [0, 7.5, 2.2], [-1.4, 6.5, 2.2]]) { n++; const g = fresh(V(x, y, 85 + z)), t = g.addGiant(V(0, 0, 85), 0), p = g.player; t.notice = () => {}; t.wander = () => t.pos.clone().add(V(0, 0, -20)); t.move = () => {}; let when = 0; for (let i = 0; i < 400 && !p.grabbed; i++) { p.pos.set(x, y, 85 + z); p.vel.set(0, 0, 0); const log = run(g, 1); if (!when && log.some((e) => e.kind === 'back')) when = i * 0.02; } assert.ok(when > 3, `${x},${y},${z}: ${when}`); if (p.grabbed) caught++; }
  assert.ok(caught / n >= 0.9, `${caught} of ${n}`); for (const speed of [15, 25, 40]) assert.ok(!pass({ speed, frames: -60 }).log.some((e) => e.kind === 'back'));
});
test('A giant reaches for you in the air in front of its face', () => { let grabs = 0; for (let k = 0; k < 6; k++) { const g = fresh(V(0, 10, 78)); g.addGiant(V(0, 0, 85), 0); for (let i = 0; i < 300 && !g.player.grabbed && !g.over; i++) { g.player.vel.set(0, 0, 0); g.player.pos.y = 9 + k * 0.6; run(g, 1); } if (g.player.grabbed || g.over) grabs++; } assert.ok(grabs >= 5, `${grabs} of 6`); });
test('Standing still is not a way to win', () => { const g = new Game(city, { seed: 5 }); g.player.reset(V(0, 1.03, 60)); for (let i = 0; i < 50 * 300 && !g.over; i++) { g.tick(input(g.player, { slash: i % 20 < 10 })); g.events.length = 0; } assert.ok(g.over, 'survived five minutes'); assert.equal(g.kills, 0); });
test('A giant takes a while to notice you in front, and hardly notices you behind it', () => {
  const notice = (z) => { const g = fresh(V(0, 1.03, 85 + z)), t = g.addGiant(V(0, 0, 85), 0); t.roam = (p, o, dt) => t.notice(p, dt); for (let i = 0; i < 500; i++) { run(g, 1); if (t.aggro) return i / 50; } return Infinity; };
  const front = notice(-35); assert.ok(front > 1.5 && front < 5, String(front)); assert.equal(notice(35), Infinity);
});
test('Aiming at the throat cuts the neck from the front', () => {
  const g = fresh(), t = g.addGiant(V(0, 0, 85), Math.PI), at = t.point('neckSpot'), p = g.player; t.roam = () => {}; p.reset(V(at.x, at.y, at.z + 16)); p.vel.set(0, 2.6, -40); g.events.length = 0; charge(p);
  const log = run(g, 40, () => ({ slash: p.pos.distanceTo(at) > 4.5, look: V(0, -0.02, -1).normalize() })); assert.ok(has(log, 'kill')); assert.ok(!has(log, 'eyes'));
});
// Flies straight at an alert giant's side of the face, bursting (or not) 0.2 seconds after it starts to reach.
const approach = (speed, burst) => { const g = fresh(V(3, 12, 40)), t = g.addGiant(V(0, 0, 85), 0), p = g.player; t.alert = 100; p.vel.set(0, 0, speed); let at = -1; for (let i = 0; i < 170 && !p.grabbed && !g.over; i++) { if (at < 0 && t.state === 'attack') at = i; const k = at < 0 ? -1 : i - at - 10; if (k < 0 || !burst) p.vel.y = 0.26; run(g, 1, () => ({ look: V(0, 0, 1), vertical: burst && k >= 0 && k < 20 ? 1 : 0 })); } return !!p.grabbed || !!g.over; };
test('Flying straight at a giant gets you caught, and an early burst saves you', () => { for (const v of [15, 25, 35, 50]) { assert.ok(approach(v, false), `not caught at ${v} m/s`); assert.ok(!approach(v, true), `caught in a burst at ${v} m/s`); } });
test('Giants walk and turn like giants, slower than the reference', () => { const g = fresh(V(0, 1.03, 30)), t = g.addGiant(V(0, 0, 100), 0); t.alert = 100; let top = 0, late = 0; for (let i = 0; i < 200; i++) { run(g, 1); if (t.speed > top) top = t.speed; if (!late && t.speed > 4) late = i / 50; } assert.ok(top > 5 && top <= 6.01, `${top}`); assert.ok(late > 1.2, `reached walking speed in ${late} s`); });
test('The first giant is close by with its back to you', () => { for (let seed = 1; seed < 9; seed++) { const g = new Game(city, { seed }); run(g, 2); const t = g.giants[0], d = t.pos.clone().sub(g.player.pos).setY(0); assert.ok(d.length() > 110 && d.length() < 200, String(d.length())); assert.ok(d.normalize().dot(t.forward) > 0.9); } });
// A clumsy player: lets go of slash anywhere from much too early to a bit late, off to one side, at any frame.
test('A sloppy player with the right idea still gets most kills', () => { let kills = 0, n = 0; for (const speed of [24, 32, 42, 52]) for (const off of [-1.1, 0, 1.1]) for (const early of [1, 3, 5, 8, 11]) { n++; if (has(pass({ speed, dx: off, dy: off / 2, frames: early }).log, 'kill')) kills++; } assert.ok(kills / n > 0.85, `${kills} of ${n}`); });

// Mike: "they should do it occasionally randomly, and also when they're angry at you or something".
test('A giant roars once when it notices you, groans now and then by itself, and none of it changes what it does', async () => {
  const { Giant } = await import('../src/giant.js'), { GIANT } = await import('../src/config.js'), roars = (g, n, keys = () => ({})) => run(g, n, keys).filter((e) => e.type === 'roar');
  const g = fresh(V(0, 60, 0)), t = g.addGiant(V(0, 0, 120), 0); t.notice = () => {}; const calm = roars(g, 6000); assert.ok(calm.length >= 3 && calm.length <= 9, `${calm.length} groans in 2 minutes`); assert.ok(calm.every((e) => e.mood === 'idle'));
  t.alert = 100; const mad = roars(g, 200); assert.equal(mad.filter((e) => e.mood === 'angry').length, 1); t.alert = 0; roars(g, 2); t.alert = 100; assert.equal(roars(g, 20).length, 0); // not twice in a row
  const where = (quiet) => { const h = fresh(V(0, 20, 60)), q = h.addGiant(V(0, 0, 85), 0); if (quiet) q.speakUp = () => {}; run(h, 400); return q.pos.toArray().concat(q.yaw, q.alert).join(); }; assert.equal(where(true), where(false)); assert.ok(GIANT.roarGap > 3 && Giant);
});
