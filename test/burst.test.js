// What a burst does to your speed, how it's asked for, and how it looks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, has } from './help.js';
import { THREE, dir } from '../src/math.js';
import { BURST, CHOP, LIMIT, TICK } from '../src/config.js';
import { PlayerArt, armFaults } from '../src/art/player.js';
import { human } from './poses.js';

const WAY = { w: V(0, 0, -1), s: V(0, 0, 1), a: V(-1, 0, 0), d: V(1, 0, 0), up: V(0, 1, 0) }, KEYS = Object.keys(WAY), out = (k) => BURST.out[k] ?? BURST.out.level;
const press = (k, at = 0) => (i) => (k === 'up' ? { vertical: i === at ? 1 : 0 } : { taps: i === at || i === at + 4 ? [k] : i === at + 2 ? [k.toUpperCase()] : [] });
const start = (vel) => { const g = fresh(V(0, 45, 180)); g.player.vel.copy(vel); return g; };
// Your speed before and after, with the fall taken out.
const burst = (k, vel) => { const g = start(vel), p = g.player; let before = null, n = 0; run(g, 40, (i) => { if (!has([...p.events], 'x') && p.burstAt < 0) before = p.vel.clone(); if (p.burstAt > 0 && !p.burst && !n) n = p.vel.clone(); return press(k)(i); }); return { before, after: n, p }; };
const near = (a, b, why) => assert.ok(Math.abs(a - b) < 0.8, `${why}: ${a.toFixed(2)}, not ${b.toFixed(2)}`);

test('A burst from a standstill leaves you at its own speed, that way', () => { for (const k of KEYS) { const { before, after } = burst(k, V()); near(after.dot(WAY[k]), Math.max(0, before.dot(WAY[k])) + out(k), k); } });
test('Speed you already had that way is added to', () => { for (const k of KEYS) { const { before, after } = burst(k, WAY[k].clone().multiplyScalar(20)); near(after.dot(WAY[k]), before.dot(WAY[k]) + out(k), k); } });
test('Left, right and up: speed the other way is gone', () => { for (const k of KEYS) if (!'ws'.includes(k)) { const { after } = burst(k, WAY[k].clone().multiplyScalar(-30)); near(after.dot(WAY[k]), out(k), k); } });
test('Left, right and up: speed across a burst is left alone, up and down included', () => { for (const k of KEYS) if (!'ws'.includes(k)) { const across = V(17, 13, -21), d = WAY[k]; across.addScaledVector(d, -across.dot(d)); const { before, after } = burst(k, across); const a = before.addScaledVector(d, -before.dot(d)), b = after.addScaledVector(d, -after.dot(d)); assert.ok(a.distanceTo(b) < 0.8, `${k}: ${a.toArray()} became ${b.toArray()}`); } });
test('Forward (and back, see back-dash.test.js) turns her to where you look and keeps the share of her speed that already pointed there: all of it ahead, half sideways, none straight back', () => {
  const D = WAY.w, ends = (vel) => { const { before, after } = burst('w', vel), kept = before.length() * (1 + dir(before).dot(D)) / 2, push = 16 * Math.min(1, Math.max(0, (40 - kept) / 20)); near(after.length(), kept + push, `${vel.toArray()}`); assert.ok(after.angleTo(D) < 0.05, `${vel.toArray()} doesn't go where she looks`); return after.length(); };
  for (const v of [V(40, 0, 0), V(25, -12, -20), V(0, -25, -20), V(18, 10, 10), V(0, 0, 30)]) ends(v); // Mike: "bc back right momentum and then a w dash should not give you all that momentum forward"
  near(ends(V(0, 0, 50)), 16, 'flying backward at 50'); near(ends(V(0, 0, -50)), 50, 'at 50 ahead there is no more to gain'); near(ends(V(0, 0, -30)), 38, 'and half of the push at 30');
  const share = (deg) => BURST.carry(Math.cos(deg * Math.PI / 180)); assert.deepEqual([0, 45, 90, 135, 180].map((d) => Math.round(share(d) * 100)), [100, 85, 50, 15, 0]);
});
test('It hits at once: the very next step already has all of it and more', () => { for (const k of KEYS) { const g = start(V()), p = g.player; let first = null; run(g, 12, (i) => { if (p.burstAt > 0 && first === null) first = p.vel.dot(WAY[k]); return press(k)(i); }); assert.ok(first > out(k) + BURST.surge * 0.6, `${k}: ${first}`); } });
test('Only the surge goes over the speed limit', () => { for (const k of KEYS) { const g = start(WAY[k].clone().multiplyScalar(48)), p = g.player; run(g, 40, (i) => { const over = p.burst ? BURST.surge : 0; assert.ok(p.speedXZ <= LIMIT.horizontal + over + 0.01 && Math.abs(p.vel.y) <= LIMIT.vertical + over + 0.01, `${k} ${i}`); return press(k)(i); }); } });
test('Up takes one press, holding on does nothing more, and nothing bursts straight down', () => { for (const [v, n] of [[1, 1], [-1, 0]]) assert.equal(run(start(V()), 60, () => ({ vertical: v })).filter((e) => e.type === 'burst').length, n); });
test('One burst can cancel another, after a very short gap', () => {
  const second = (gap) => run(start(V()), 40, (i) => ({ look: V(0, -1, -0.001).normalize(), vertical: i === 2 ? 1 : 0, taps: i === gap - 2 || i === gap + 2 ? ['w'] : i === gap ? ['W'] : [] })).filter((e) => e.type === 'burst').length; assert.equal(second(Math.round(LIMIT.burstCooldown / TICK) - 2), 1); assert.equal(second(Math.round(LIMIT.burstCooldown / TICK)), 2);
  const g = start(V()); run(g, 40, (i) => ({ look: V(0, -1, -0.001).normalize(), vertical: i === 2 ? 1 : 0, taps: i === 15 || i === 19 ? ['w'] : i === 17 ? ['W'] : [] })); assert.ok(g.player.vel.y < -out('w') + 1, String(g.player.vel.y));
});
test('With less than one rune there is no burst, and it says so', () => { const g = start(V()); g.player.tank = BURST.cost - 1; const log = run(g, 12, press('up')); assert.ok(!has(log, 'burst') && has(log, 'noburst')); });
test('A hook can be thrown in the middle of a burst', () => { const g = fresh(V(0, 14, 120)), log = run(g, 12, (i) => ({ look: V(-0.8, 0, -0.6), vertical: i === 2 ? 1 : 0, hooks: [i > 3] })); assert.ok(log.some((e) => e.type === 'fire' && e.i <= 6)); });
test('A burst away from a hook is not stopped by the cable', () => { const g = fresh(V(0, 14, 120)), p = g.player, look = V(-0.8, 0, -0.6), held = { look, hooks: [true] }; run(g, 30, () => held); assert.ok(p.hooked); const away = p.pos.clone().sub(p.hooks[0].target).normalize(), from = p.pos.clone(); run(g, 14, (i) => ({ ...held, ...press('s')(i) })); assert.ok(p.pos.clone().sub(from).dot(away) > 2, String(p.pos.clone().sub(from).dot(away))); });
const caught = (side, face = 1) => { const g = fresh(V(0, 11, 78)), t = g.addGiant(V(0, 0, 85), 0), p = g.player; if (face < 0) p.rot.setFromAxisAngle(V(0, 1, 0), Math.PI * 0.5); p.grab({ giant: t, side }); g.grabTime = 0; t.hold(p, side); run(g, 60); g.struggle = 0.999; g.events.length = 0; return { g, t, p }; };
test('Breaking out of a hand takes it off at the wrist, then throws you clear', () => { for (const side of ['L', 'R']) {
  const { g, t, p } = caught(side); let log = run(g, 1, () => ({ slashTap: true })); assert.ok(has(log, 'escape') && !has(log, 'sever') && p.grabbed && !t.severed[side]);
  log = run(g, Math.round(CHOP.hit / TICK) + 1); const cut = log.find((e) => e.type === 'sever'); assert.ok(cut && t.severed[side] && t.injured[side] > 10 && !t.severed[side === 'L' ? 'R' : 'L']); assert.ok(cut.dir.y < -0.8 && cut.point.distanceTo(t.point('wrist' + side)) < 0.5);
  const from = p.pos.clone(); log = run(g, 40); assert.ok(!p.grabbed && p.pos.distanceTo(from) > 6 && !has(log, 'grabbed')); for (let i = 0; i < 50 * 40; i++) t.tick(p, [t]); assert.ok(t.severed[side], 'it stays off'); } });
test('Nothing can eat you once the hand is open', () => { const { g, t, p } = caught('R'); g.grabTime = t.eatAt - 0.03; run(g, 1, () => ({ slashTap: true })); const log = run(g, 60); assert.ok(has(log, 'sever') && !p.dead); });
test('In the fist you look into the palm or out at the world, whichever way you were caught', () => { const ways = [1, -1].map((f) => { const { p } = caught('R', f); return p.forward.clone(); }); assert.ok(Math.abs(ways[0].y) < 0.1); });

const inner = (art, v) => { const o = art.pose, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-o.pitch, o.twist, o.roll, 'YXZ')); return v.clone().sub(art.joints.pelvis).applyQuaternion(q.invert()); };
const sound = (art, name) => { const skull = art.joints.neck.clone().lerp(art.joints.headTop, 0.53); ['L', 'R'].forEach((s, k) => {
  const [a, b, c] = ['shoulder', 'elbow', 'wrist'].map((n) => inner(art, art.joints[n + s])), f = armFaults(a, b, c, art.joints.skull); assert.ok(f.head < 0.02 && f.chest < 0.03 && f.limit < 0.1, `${name}, ${s} arm: ${JSON.stringify(f)}`);
  const d = art.pose['blade' + s].clone().normalize(); for (let u = 0.1; u < 1; u += 0.05) assert.ok(art.blades[k].position.clone().addScaledVector(d, u).distanceTo(skull) > 0.13, `${name}: axe ${s} in the head`); }); };
const flying = () => ({ prevPos: V(), pos: V(), prevRot: new THREE.Quaternion(), rot: new THREE.Quaternion(), time: 0, runSpeed: 0, grounded: false, vel: V(0, -4, -24), speed: 24, wall: 0, hooks: [], winds: [1, 1], cutHands: [true, true], slashSide: 1 });
test('Every burst pose, the chop, and a slash held through them keep the arms and axes sound', () => {
  for (const extra of [{}, { hooked: true }, { primed: true }]) for (const k of [...KEYS, 'chop']) { const art = new PlayerArt(new THREE.Scene()), p = Object.assign(flying(), extra); for (let i = 0; i < 40; i++) art.update(p, 1, 1 / 60);
    if (k === 'chop') p.chop = { t: 0, arm: 1 }; else p.dash = { key: k, t: 0 }; for (let i = 0; i < 70; i++) { p.time += 1 / 60; for (const [n, end] of [['chop', CHOP.hit + CHOP.after], ['dash', BURST.show]]) if (p[n] && (p[n].t += 1 / 60) >= end) p[n] = null; art.update(p, 1, 1 / 60); sound(art, `${k} ${Object.keys(extra)} frame ${i}`); } }
});
// Mike: the character is "still kind of in control, but also is affected by the burst".
const riding = (k, frames) => { const art = new PlayerArt(new THREE.Scene()), p = flying(); p.dash = { key: k, t: 0 }; for (let i = 0; i < frames; i++) { p.dash.t += 1 / 60; art.update(p, 1, 1 / 60); } return { art, p }; };
test('The shove throws the feet and axes behind the body, whichever way it goes', () => { for (const k of KEYS) { const { art } = riding(k, 8), at = (v) => v.dot(WAY[k]), mid = (at(art.world(art.joints.chest)) + at(art.world(art.joints.pelvis))) / 2; for (const n of ['ankleL', 'ankleR']) assert.ok(at(art.world(art.joints[n])) < mid - 0.05, `${k}: ${n} leads`); assert.ok(at(art.tips[0]) + at(art.tips[1]) < 2 * mid - 0.5, `${k}: the axes lead`); } });
// Mike: "Make it so your arms aren't wobbly when you burst."
test('Her arms go straight to where they stay, with no wobble', () => { for (const k of KEYS) { const art = new PlayerArt(new THREE.Scene()), p = flying(), path = []; for (let i = 0; i < 30; i++) art.update(p, 1, 1 / 60); p.dash = { key: k, t: 0 }; while ((p.dash.t += 1 / 60) < BURST.hold) { p.time += 1 / 60; art.update(p, 1, 1 / 60); path.push(['L', 'R'].map((s) => art.joints['wrist' + s].clone().sub(art.joints['shoulder' + s]))); }
  for (const n of [0, 1]) { const left = path.map((f) => f[n].distanceTo(path.at(-1)[n])); left.forEach((d, i) => assert.ok(!i || d < left[i - 1] + 0.004, `${k}: hand ${n} goes back out at frame ${i}, by ${(d - left[i - 1]).toFixed(3)}`)); } } });
test('Then you hold still, braced: no flapping', () => { for (const k of KEYS) { const { art, p } = riding(k, 20); let was = null; for (let i = 0; i < 6; i++) { p.dash.t += 1 / 60; art.update(p, 1, 1 / 60); const now = ['wristL', 'wristR', 'ankleL', 'ankleR'].map((n) => art.joints[n].clone()); if (was) now.forEach((v, n) => assert.ok(v.distanceTo(was[n]) < 0.012, `${k}: limb ${n} moved ${v.distanceTo(was[n]).toFixed(3)} in a frame`)); was = now; } } });
test('Up bursts alone can\u2019t keep you flying: at most one more every 6 s, and you come down', () => { const g = start(V()), p = g.player; let t = 0, n = 0; while (!p.grounded && t++ < 6000) { const was = p.burstAt; run(g, 1, () => ({ vertical: t % 12 ? 0 : 1 })); if (p.burstAt !== was) n++; } assert.ok(n >= BURST.runes && n <= BURST.runes + 1 + t * TICK / 6, `${n} in ${t * TICK} s`); assert.ok(p.grounded); });
test('A hook brings runes back no faster than the air', () => { const g = start(V()), p = g.player; run(g, 1); p.tank = 0; Object.defineProperty(p, 'hooked', { get: () => true }); for (let i = 0; i < 3.5 / TICK; i++) p.fillTank(); near(p.tank, 3.5 * BURST.back, 'air'); });
test('A cut brings back one rune, never more than she has', () => { const g = start(V()), p = g.player; p.tank = 0; p.earnRunes(); near(p.tank, BURST.cost, 'one'); p.earnRunes(9); near(p.tank, BURST.tank, 'full'); });
test('The kick\u2019s extra shove doesn\u2019t count for the score', () => { const g = start(V()), p = g.player; run(g, 1); p.vel.set(0, 0, 0); p.startBurst('w'); assert.ok(p.speed > BURST.out.level + 10); near(p.ownSpeed, BURST.out.level, 'own speed'); });
