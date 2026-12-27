// The safe moment at the start of a dash, and how a stun runs out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, run } from './help.js';
import { BURST, LIMIT, STUN, TICK, HEARTS } from '../src/config.js';
import { SEATS } from '../src/starer.js';
import { redness, solidity, STRUCK } from '../src/art/thin.js';
import { around } from '../src/hud.js';

const dash = (p, key = 'w') => { p.tank = BURST.tank; p.input ||= { look: V(0, 0, -1), eye: p.pos.clone() }; p.startBurst(key); };
// Mike: "Let's get some iframes on the dash. Pretty brief."
test('Nothing can hurt or grab her in the first moment of a dash, in any direction, and right after it can', () => {
  for (const key of ['w', 'a', 's', 'd', 'up']) { const g = fresh(V(0, 60, 60)), p = g.player; run(g, 1); assert.ok(!p.safe); dash(p, key); let n = 0; while (p.safe) { run(g, 1); n++; } assert.ok(Math.abs(n * TICK - BURST.safe) < TICK * 1.5, `${key}: ${n * TICK} s`); }
});
test('A hand, a kick, a bite and a beam all go through her while she is safe', () => {
  const blow = {
    grab: (t) => { t.liveHands = ['L']; t.hand = () => t.p.pos.clone(); }, swipe: (t) => { t.swipe = { side: 'L' }; t.liveHands = ['L']; t.hand = () => t.p.pos.clone(); },
    kick: (t) => { t.kicking = 'L'; t.joints.heelL = t.p.pos.clone(); t.joints.toeL = t.p.pos.clone(); }, bite: (t) => { t.biting = true; t.attack = {}; t.joints.mouth = t.p.pos.clone(); },
  };
  for (const [name, set] of Object.entries(blow)) for (const safe of [true, false]) {
    const g = fresh(V(0, 40, 60)), p = g.player; run(g, 1); const real = g.addGiant(V(0, 0, 200), 0), t = Object.create(real); t.p = p; t.joints = { ...real.joints }; for (const k of ['liveHands', 'hand', 'swipe', 'kicking', 'biting', 'attack', 'reaching', 'stomping', 'gulping', 'hauling']) Object.defineProperty(t, k, { value: k === 'liveHands' ? [] : k === 'hand' ? () => V(0, -99, 0) : null, writable: true });
    t.capsules = () => []; t.hold = () => {}; t.bumped = () => {}; set(t); g.giants = [t]; if (safe) dash(p); g.bumpInto = () => {}; g.checkGiantHits(); assert.equal(!!(g.over || p.grabbed || p.stun), !safe, `${name}, ${safe ? 'safe' : 'not safe'}`);
  }
});
test('Dashing over and over never makes her untouchable for long: there is a gap after each, and the runes run out', () => {
  assert.ok(BURST.safe < LIMIT.burstCooldown); assert.ok(BURST.safe * BURST.runes <= 1.5);
  const g = fresh(V(11, 1.03, 130)), p = g.player, t = g.addStarer(SEATS.reduce((a, s) => (Math.hypot(s.at.x - 11, s.at.z - 210) < Math.hypot(a.at.x - 11, a.at.z - 210) ? s : a))); let burned = false; // his beam lasts longer than any one dash
  t.left = 0; for (let i = 0; i < 420 && !burned; i++) { if (t.stage === 'fire' && g.time >= p.burstAt + LIMIT.burstCooldown && p.tank >= BURST.cost) p.startBurst('w'); p.pos.set(11, 1.03, 130); p.vel.set(0, 0, 0); run(g, 1).forEach((e) => { if (e.type === 'burned') burned = true; }); } assert.ok(burned);
});
test('She is drawn see-through for just as long as she is safe', () => { assert.equal(solidity(0), 1); assert.equal(solidity(-3), 1); for (const s of [BURST.safe, BURST.safe / 2, 0.02, 0.005]) assert.ok(solidity(s) < 1); assert.ok(solidity(BURST.safe) < 0.5); });

// Mike: "I think there should just be like a concept of total stun time, and you're in stun time whether you're in the air or the ground."
const stun = (g, kind, out) => { g.knock(kind, null, out); let n = 0; const log = []; while (g.player.stun && n < 600) { log.push(...run(g, 1)); n++; } return { time: n * TICK, log }; };
test('A stun lasts the same in the air and on the ground, and high up she has control again before she lands', () => {
  for (const kind of ['kick', 'beam', 'arm']) for (const y of [1.03, 30, 90]) { const g = fresh(V(0, y, 60)); run(g, 1); const { time } = stun(g, kind, V(0, 0, 1)); assert.ok(Math.abs(time - STUN[kind]) < TICK * 2, `${kind} from ${y}: ${time}`); if (y === 90) assert.ok(!g.player.grounded && g.player.pos.y > 10); }
});
test('The blow that takes the last heart still ends the run on the ground', () => { const g = fresh(V(0, 90, 60)), p = g.player; run(g, 1); g.hearts = HEARTS.beam; g.knock('kick', g.addGiant(V(0, 0, 200), 0), V(0, 0, 1)); for (let i = 0; i < 600 && !g.over; i++) run(g, 1); assert.ok(g.over && p.pos.y < 20, `${p.pos.y}`); assert.equal(g.over.how, 'beaten'); });
// Mike: "When you're stunned, you should bounce off of walls. That shouldn't make your stun last longer".
test('Stunned, she bounces off a wall, for no longer a stun', () => {
  const hit = city.world.raycast(V(-8, 14, 80), V(-1, 0, 0), 30), g = fresh(V(-8, 14, 80)), p = g.player; run(g, 1); assert.ok(hit && hit.dist < 8); g.knock('arm', null, V(-1, 0, 0)); let back = false, n = 0; const log = []; while (p.stun && n < 200) { log.push(...run(g, 1)); n++; if (log.some((e) => e.type === 'bounce') && p.stun && p.vel.x > 3) back = true; }
  assert.equal(log.filter((e) => e.type === 'bounce').length, 1); assert.ok(back); assert.ok(Math.abs(n * TICK - STUN.arm) < TICK * 2, `${n * TICK}`);
});

// The mark for a spell on its way. `v` is where the camera sees it: x right, y up, minus z ahead.
test('The mark for a spell sits on the side it comes from, and at the bottom when it is behind you', () => {
  const near = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.35, H = Math.PI / 2; assert.ok(near(around(V(9, 0, -1), null), H)); assert.ok(near(around(V(-9, 0, -1), null), -H)); assert.ok(near(around(V(0, 9, -1), null), 0)); assert.ok(near(around(V(0, 0, 9), null), Math.PI)); let a = around(V(9, 0, 0), null); for (let i = 0; i < 40; i++) { const b = around(V(0, 0, 9), a); assert.ok(Math.abs(b - a) < 1); a = b; } assert.ok(near(a, Math.PI));
});
// Mike: "for the damage effect, just make your character pulse red rather than the screen".
test('A blow turns her red twice and then it is gone', () => { assert.equal(redness(-1), 0); assert.equal(redness(STRUCK.time), 0); assert.equal(redness(9), 0); let peaks = 0; for (let t = 0.01; t < STRUCK.time; t += 0.01) if (redness(t) > redness(t - 0.01) && redness(t) >= redness(t + 0.01)) peaks++; assert.equal(peaks, STRUCK.beats); assert.ok(redness(0.1) > 0.7); });
