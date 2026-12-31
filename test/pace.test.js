// Drawing less when a machine can't keep up.
import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { Pace, levels, Counter } from '../src/pace.js';

// Plays frames that take `cost(level)` seconds, and says which levels it went through.
const play = (p, seconds, cost) => { const seen = [p.at]; for (let t = 0; t < seconds;) { const dt = cost(p.now); t += dt; if (p.frame(dt)) seen.push(p.at); } return seen; };
for (const [name, phone] of [['computer', false], ['phone', true]]) {
  test(`${name}: a machine that keeps up is left alone`, () => { assert.deepEqual(play(new Pace(levels(2, phone)), 30, () => 1 / 60), [0]); });
  test(`${name}: drawing goes down until it keeps up, then stays`, () => { const p = new Pace(levels(2, phone)); play(p, 60, (l) => Math.max(1 / 60, 0.03 * (l.ratio / 2) ** 2)); assert.ok(p.at > 0 && p.now.ratio < 1.7); });
  test(`${name}: held to 30 frames a second, it stays sharp`, () => { const p = new Pace(levels(2, phone)); play(p, 50, () => 1 / 30); assert.equal(p.at, 0); });
}
test('a phone gives up shadow updates first, and only goes below one pixel per screen pixel in its last two steps, with the glow off', () => { const l = levels(2, true, true); assert.ok(l.slice(0, -2).every((x) => x.ratio >= 1)); assert.deepEqual(l.slice(-3).map((x) => [x.ratio.toFixed(2), x.bloom]), [['1.02', false], ['0.85', false], ['0.70', false]]); assert.equal(l.find((x) => x.ratio < 1.4).shadows, 2); assert.equal(levels(2, false).at(-1).ratio, 0.7); });

// The new look has a glow that can go off, and steps come back after a long easy spell.
const glowing = (ratio, phone) => new Pace(levels(ratio, phone, true)), changes = (seen) => seen.length - 1;
test('The glow goes off only after the picture is down to about a pixel per screen pixel, and there is something after it', () => {
  for (const [ratio, phone] of [[2, true], [3, true], [2, false], [1, false]]) { const l = levels(ratio, phone, true), i = l.findIndex((x) => !x.bloom); assert.ok(i > 0 && l[i - 1].ratio < 1.35 && l.slice(i).every((x) => !x.bloom), JSON.stringify(l)); assert.equal(l[i].ratio, l[i - 1].ratio); }
});
test('A short hitch never changes the picture', () => { const p = glowing(2, false); let t = 0; assert.deepEqual(play(p, 60, () => { const dt = t % 10 < 0.8 ? 1 / 30 : 1 / 60; t += dt; return dt; }), [0]); });
test('After a slow spell ends, the picture comes back, but only after a long easy one', () => {
  const p = glowing(2, false); play(p, 8, () => 1 / 40 * p.now.ratio / 2 + 0.004); assert.ok(p.at > 0); const low = p.at; play(p, 30, () => 1 / 60); assert.equal(p.at, low); play(p, 60 * low + 30, () => 1 / 60); assert.equal(p.at, 0);
});
test('A machine that is only just too slow settles: a step that slows it down again is not tried twice in a run', () => {
  const p = glowing(2, false), cost = (l) => (l.ratio > 1.7 ? 1 / 40 : 1 / 60), seen = play(p, 600, cost); assert.ok(changes(seen) <= 4, seen.join()); assert.equal(p.at, 1); p.fresh(); play(p, 60, cost); assert.equal(p.at, 1);
});
test('Held to 30 frames a second with the glow on, it stays sharp and glowing', () => { const p = glowing(2, true); play(p, 50, () => 1 / 30); assert.equal(p.at, 0); });

// Sixty frames a second is the aim, whatever the screen can show.
test('Held at 50 frames a second it draws less until it reaches 60, on a 60 and on a 120 screen', () => {
  for (const screen of [60, 120]) { const p = glowing(2, false), cost = (l) => Math.max(1 / screen, 0.004 + 0.016 * (l.ratio / 2) ** 2 + (l.bloom ? 0 : -0.002)); play(p, 40, cost); assert.ok(p.at > 0 && cost(p.now) < 1 / 55, `${screen}: ${p.at}`); const seen = play(p, 600, cost); assert.ok(changes(seen) <= 3, seen.join()); }
});
test('A screen that waits for its next turn hides the first step, so it looks further down', () => {
  const p = glowing(2, false), cost = (l) => Math.ceil(Math.round((0.005 + 0.025 * (l.ratio / 2) ** 2) * 6e4) / 1e3) / 60; assert.equal(cost(p.now), 2 / 60); play(p, 60, cost); assert.equal(cost(p.now), 1 / 60);
});
test('A 120 screen that runs at 70 is left alone', () => { const p = glowing(2, false); assert.deepEqual(play(p, 60, () => 1 / 70), [0]); });
test('Held to 30 by the browser saving battery, it looks once, comes back sharp, and hardly ever looks again', () => { const p = glowing(2, false), seen = play(p, 900, () => 1 / 30); assert.equal(p.at, 0); assert.ok(seen.filter((a, i) => !a && i).length <= 5, seen.join()); });
test('Plugged in again, the picture comes all the way back', () => { const p = glowing(2, false); play(p, 60, (l) => (l.ratio > 1.1 ? 1 / 40 : 1 / 60)); assert.ok(p.at >= 3); p.fresh(); play(p, 60 * p.at + 60, () => 1 / 60); assert.equal(p.at, 0); });
// Mike: "It feels like the frame counter just always says 60 FPS, by the way, even though sometimes it looks smoother or not smooth."
test('The frame count is the real one, and one slow frame shows for three seconds', () => {
  for (const real of [30, 60, 120, 144]) { const c = new Counter(); for (let i = 0; i < real; i++) c.frame(1 / real); assert.ok(Math.abs(c.rate - real) <= 1, `${c.rate} for ${real}`); assert.equal(c.slowest, Math.round(1000 / real)); }
  const c = new Counter(), run = (s) => { for (let t = 0; t < s; t += 1 / 120) c.frame(1 / 120); }; run(1); c.frame(0.05); run(2); assert.equal(c.slowest, 50); assert.equal(c.rate, 120); run(2); assert.equal(c.slowest, 8);
});
test('?dev counts frames, and draws less on a slow machine like the real game', () => { const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'); assert.match(main, /counter\.frame\(raw, done\)/); assert.match(main, /!scene && pace\.frame\(raw, done\)/); assert.doesNotMatch(main, /pace\.mean/); });
// The page can ask for 120 frames a second while the graphics card finishes only 40 of them.
test('Only what the graphics card finished counts as a frame, and the wait for it shows', () => { const c = new Counter(); for (let i = 0; i < 240; i++) c.frame(1 / 120, i % 3 ? 0 : 1); assert.ok(Math.abs(c.rate - 40) <= 1, `${c.rate}`); assert.equal(c.slowest, 25);
  const two = new Counter(); for (let i = 0; i < 240; i++) two.frame(1 / 120, i % 2 ? 0 : 2); assert.ok(Math.abs(two.rate - 120) <= 1, `two pictures finished between two looks both count, not ${two.rate}`); });

// Graphics settings. Mike: "Have presets like low, medium, high for quality, and make it so you could set a target frame rate, default to 60 for the auto, but the target frame rate thing is disabled when auto is disabled".
test('High is the whole picture, and each preset below it draws less, with nothing better further down its list', () => {
  for (const [ratio, phone] of [[1, false], [2, false], [2, true]]) { const [low, mid, high] = ['Low', 'Medium', 'High'].map((q) => levels(ratio, phone, true, q)); assert.deepEqual(high, levels(ratio, phone, true));
    assert.ok(low[0].ratio < mid[0].ratio || phone && ratio === 1, `${ratio}`); assert.ok(mid[0].ratio < high[0].ratio); assert.ok(high[0].bloom && mid[0].bloom && !low[0].bloom); assert.ok(!mid[0].glass && !low[0].glass);
    for (const l of [low, mid]) for (const x of l) { assert.ok(x.ratio <= l[0].ratio && !x.glass && x.samples === l[0].samples); if (!l[0].bloom) assert.ok(!x.bloom); assert.ok(x.shadows >= l[0].shadows); } }
});
test('With Auto-Optimize off it stays exactly on the preset, however slow', () => { const p = glowing(1, false); p.set({ list: levels(1, false, true, 'Medium'), auto: false }); assert.deepEqual(play(p, 60, () => 1 / 20), [0]); });
test('It holds the target you pick, above 60 too, and lets 60 be at 60', () => {
  const cost = (l) => Math.max(1 / 144, 0.002 + 0.010 * l.ratio ** 2 - (l.bloom ? 0 : 0.001)); // 83 a second at its best
  const at = (target) => { const p = glowing(1, false); p.set({ target }); for (let i = 0; i < 30; i++) p.see(1 / 144); play(p, 90, cost); return p; }; assert.equal(at(60).at, 0); const fast = at(120); assert.ok(fast.at > 0 && cost(fast.now) < 1 / 110, `${fast.at}`);
});
test('A 60 screen asked for 120 keeps its best picture', () => { const p = glowing(1, false); p.set({ target: 120 }); assert.deepEqual(play(p, 120, () => 1 / 60), [0]); });

// Mike: "target fps doesn't seem to work on mobile. i was dipping and quality wasn't scaling down. maybe it was at minimum?"
test('A phone that goes on asking for 60 while its card finishes 40 draws less, and quickly', () => {
  const p = new Pace(levels(2, true, true)), card = (l) => Math.max(1, 1.5 * (l.ratio / 2) ** 2 + 0.25); let owed = 0, t = 0, first = 0; for (; t < 40; t += 1 / 60) { owed += 1 / card(p.now); const done = Math.floor(owed + 1e-9); owed -= done; if (p.frame(1 / 60, done) && !first) first = t; } assert.ok(p.at > 0 && card(p.now) < 1.09, `${p.at}`); assert.ok(first < 6, `${first}`);
});
test('Dips count too: three slow seconds out of five', () => { const p = glowing(2, true); let t = 0; play(p, 12, (l) => { const d = l.ratio > 1.7 && t % 5 < 3.2 ? 1 / 42 : 1 / 60; t += d; return d; }); assert.ok(p.at > 0); });
test('A browser that never says a picture is finished counts them all', async () => { const { Card } = await import('../src/pace.js'); const gl = { getExtension: () => null, fenceSync: () => ({}), getSyncParameter: () => 0, flush() {} }, c = new Card(gl); let n = 0; for (let i = 0; i < 60; i++) { c.start(); c.end(); n += c.done(); } assert.ok(n > 40); const none = new Card({ ...gl, fenceSync: () => null }); none.end(); assert.equal(none.done(), 1); });
