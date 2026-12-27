// Slashes in Focus, a saved Focus, streaks that step down, and letting go at the perfect moment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, has } from './help.js';
import { FOCUS, PERFECT, RUSH, SCORE, SLASH, TICK } from '../src/config.js';

const secs = (s) => Math.round(s / TICK);
const air = () => { const g = fresh(V(0, 300, 0)); g.player.vel.set(0, 0, -20); return g; };
const kills = (g, n = 1) => { for (let i = 0; i < n; i++) { g.swing = { full: true, held: true }; g.killGiant(g.addGiant(V(0, 0, -200), 0), 60, 1); } g.events.length = 0; };
// Mike: "for any kill, you get the dash", and on 12-27: "Let's try putting back any fully charged kill counts" (`FOCUS.again`).
test('Any kill slows time for the dash, and any fully charged one leaves a second Focus for the slash', () => {
  for (const [swing, kept] of [[null, false], [{ full: false }, false], [{ full: true }, true], [{ full: true, blue: true, held: true }, true], [{ full: true, blue: true, auto: true }, true]]) {
    const g = air(), p = g.player; g.swing = swing; g.killGiant(g.addGiant(V(0, 0, -200), 0), 60, 1); assert.ok(p.slowed > 0 && p.focus, 'time slows'); assert.equal(p.saved, kept, JSON.stringify(swing)); run(g, 3); run(g, 1, () => ({ taps: ['w'] })); assert.equal(p.focusSaved, kept);
    assert.equal(has(run(g, 40, (i) => ({ slash: i < 30 })), 'focuscut'), kept);
  }
});
test('A Supercharge she held counts, and one a double kill, a blue streak or Berserk handed her doesn’t', () => {
  const swung = (ready, hold) => { const g = air(), p = g.player; g.world.gravity = 0; ready(p, g); run(g, hold, () => ({ slash: true })); run(g, 1); assert.ok(p.attacking && p.cutBlue); return p.cutHeld; }, long = secs(SLASH.super) + 3;
  assert.equal(swung(() => {}, long), true); assert.equal(swung((p) => { p.hotBlue = true; p.slowed = 1; }, 12), false); assert.equal(swung((p, g) => { g.streak = SCORE.blaze; g.streakLeft = 9; }, long), false); assert.equal(swung((p, g) => { g.rush.on = true; g.rush.left = 1; }, long), false);
});
// Mike: "if you're in focus mode, you should be able to attack at normal speed", "spam attack with your charge attack".
test('In Focus a whole swing takes as long as a normal one on her own clock, and she gets in several charged ones', () => {
  const time = (g) => { const p = g.player; let n = 0, on = 0; run(g, 60, (i) => { if (p.attacking) n++; if (p.attacking && p.slowed) on++; return { slash: i < (p.slowed ? 1 : 28) }; }); return { n, on }; };
  const normal = time(air()).n, g = air(); kills(g); const quick = time(g); assert.ok(Math.abs(quick.n / FOCUS.rate - normal) <= 4, `${quick.n} ticks against ${normal}`); assert.equal(quick.n, quick.on);
  const h = air(); kills(h); let hits = 0; const log = run(h, secs(FOCUS.lasts(2)), (i) => ({ slash: i % 8 < 2 })); hits = log.filter((e) => e.type === 'charged').length; assert.ok(hits >= 3, `${hits}`); assert.ok(log.filter((e) => e.type === 'slash').length >= 3);
});
// Mike: "get rid of the duration, or like the expiry of the focus charge attack", "if you're not in a slow-mo anymore, you don't get the auto charge attack".
test('A Focus whose attack she never used is saved for as long as it takes. A quick tap leaves it, and holding one brings the slow motion back', () => {
  const g = air(), p = g.player; g.world.gravity = 0; kills(g); assert.ok(!p.focusSaved, 'not while it lasts'); const idle = () => { p.pos.y = 300; p.vel.set(0, 0, 0); return {}; };
  run(g, 1500, idle); assert.ok(p.focusSaved, 'half a minute later');
  let log = run(g, 25, (i) => ({ ...idle(), slash: i < 3 })); assert.ok(has(log, 'slash') && has(log, 'focuskept') && !has(log, 'charged') && p.focusSaved && !p.slowed, 'a tap is a light slash');
  log = run(g, 25, () => ({ ...idle(), slash: true })); const back = log.find((e) => e.type === 'focuscut'), full = log.find((e) => e.type === 'charged'); assert.ok(back.i <= 1 && full.i > back.i, 'slow from the press on'); assert.ok(!p.focusSaved && p.slowed > 0);
  run(g, 100, idle); assert.ok(!p.focusSaved, 'used up');
});
// Mike: "after I do my focus dash, there's a period of time where I can't do the charge slow-mo. It should be able to happen immediately", and "Dashing should not take you out of slow-mo. For the charge slow-mo".
test('Right after a Focus dash the charge slow motion starts on the press, or as soon as the push is over with Slash held, and another dash leaves it alone', () => {
  for (const held of [false, true]) { const g = air(), p = g.player; g.world.gravity = 0; kills(g); run(g, 3, () => ({ slash: held })); assert.ok(p.slowed > 0); run(g, 2, (i) => ({ slash: held, taps: i ? [] : ['w'] })); assert.equal(p.slowed, 0, 'the dash uses the first one up');
    let on = -1; run(g, 18, (i) => { if (on < 0 && p.slowed) on = i; return { slash: true }; }); assert.ok(on >= 0 && on <= (held ? 12 : 2), `${held}: slow after ${on}`); const left = p.slowed; assert.ok(p.primed && p.charged && left > 0.1, `${held}: ${left}`);
    p.tank = 100; const log = run(g, 3, (i) => ({ slash: true, taps: [['d'], ['D'], ['d']][i] })); assert.ok(has(log, 'burst'), "dashed"); assert.ok(p.slowed > left - 0.07 && p.charged, 'still slow'); }
});
// Mike: "maybe we solve the charge timing problem by just giving another red flash at the time it would usually be".
test('A slash that was Supercharged sooner than usual goes red once more 1.2 real seconds after the press, slow motion or not', () => {
  for (const how of ['blaze', 'focus', 'plain']) { const g = air(), p = g.player; g.world.gravity = 0; if (how === 'focus') kills(g, 2); if (how === 'blaze') { kills(g, SCORE.blaze); run(g, 60); g.streak = SCORE.blaze; p.saved = false; }
    let real = 0; const reds = []; let was = 0; run(g, 150, () => { g.streakLeft = SCORE.streak; real += TICK * p.own; if (p.perfect > was) reds.push(real); was = p.perfect; return { slash: true }; }); assert.ok(reds.some((t) => Math.abs(t - SLASH.super) < 0.16), `${how}: red at ${reds}`); assert.ok(reds.length <= 2, `${how}: ${reds}`); }
});
test('Nothing saved shows in Berserk or after she dies, and an attack in Focus uses it up', () => {
  const g = air(), p = g.player; kills(g); run(g, 6, (i) => ({ slash: i < 2 })); run(g, 100); assert.ok(!p.focusSaved);
  p.saved = true; assert.ok(p.focusSaved); p.endless = true; assert.ok(!p.focusSaved); p.endless = false; p.dead = true; assert.ok(!p.focusSaved);
});
// Mike: "blue should fade down into yellow, which should fade down into nothing", "Blue streak mode has the lightning charge attack automatic".
test('A blue streak runs out into a yellow one with its own full time, and that into nothing', () => {
  const g = air(); kills(g, SCORE.blaze + 2); assert.ok(g.streak > SCORE.blaze); run(g, secs(SCORE.streak) + 2); assert.equal(g.streak, SCORE.fire); assert.ok(g.streakLeft > SCORE.streak - 0.1); run(g, secs(SCORE.streak) + 2); assert.equal(g.streak, 0);
});
test('While it is blue every slash is Supercharged from the start, hook or no hook, and never red', () => {
  const g = air(), p = g.player; kills(g, SCORE.blaze); run(g, 60); g.streak = SCORE.blaze; g.streakLeft = SCORE.streak; p.saved = false; p.hooks[0].state = 'flying'; const log = run(g, 14, () => ({ slash: true })); assert.ok(p.charged && p.super && p.reach === SLASH.biggest); assert.equal(p.perfect, 0); run(g, 1); assert.ok(p.attacking && p.blue && !p.cutRed, log.map((e) => e.type).join());
  g.streak = SCORE.fire; run(g, 40); assert.ok(!p.super);
});
// Mike: "if you do the perfectly timed supercharge attack ... it does a berserker attack". "You have to get it while it's red".
const letGo = (after, o = {}) => { const g = air(), p = g.player; Object.assign(p.perfectFor, o); let on = -1, shown = null; run(g, 110, (i) => { p.pos.y = 300; if (on < 0 && p.super) on = i; const hold = on < 0 || i < on + after; if (!hold && shown === null) shown = p.perfect; return { slash: hold }; }); return { p, g, shown }; };
test('Letting go while the lightning is red makes the swing a Berserk attack, and a moment later or earlier it’s Supercharged', () => {
  let red = 0; for (let n = 0; n < 14; n++) { const { p, shown } = letGo(n); assert.equal(p.cutRed, shown > 0.13, `${n}: ${shown}`); red += p.cutRed; assert.ok(p.cutBlue); } assert.ok(red * TICK >= PERFECT.window - 0.03 && red * TICK <= PERFECT.window + 0.03, `${red}`);
  assert.ok(!letGo(1, { rage: false }).p.cutRed && letGo(1, { rage: false }).p.perfectCut, 'the timing is still noticed');
});
test('A Berserk attack’s lightning goes on to the giants near the one it kills', () => {
  const g = air(), near = (x) => g.addGiant(V(x, 0, -200), 0), a = near(0), b = near(15); g.swing = { full: true, red: true, blue: true }; g.killGiant(a, 40, 0); run(g, 20); assert.ok(b.dead);
});
test('Berserk lasts long enough to be worth it', () => assert.ok(RUSH.time >= 15));
// Mike: "if I do a supercharged slice and then right afterwards I start charging again, my weapons stay blue and no charge happens."
test('Pressed again before a swing is over, the next one charges from nothing, whatever the last one was', () => {
  for (const [held, hook] of [[1.35, false], [1.9, false], [0.7, false], [0.7, true]]) { const g = air(), p = g.player; if (hook) { p.hooks[0].state = 'flying'; p.solo = false; } run(g, secs(held), () => ({ slash: true })); p.hooks[0].state = 'idle'; run(g, 2); assert.ok(p.attacking); const log = run(g, secs(0.45), () => ({ slash: true })); assert.ok(p.primed, 'not primed'); assert.ok(!p.super && !p.blue, `${held}: still blue`); assert.equal(p.superAt, 0); assert.ok(!has(log, 'supercharged'));
    const on = run(g, secs(1.3), () => ({ slash: true })); assert.ok(has(on, 'charged') || has(log, 'charged')); assert.equal(on.filter((e) => e.type === 'supercharged').length, 1, `${held} ${hook}: ${on.map((e) => e.type)}`); assert.ok(p.super); }
});
