// Wall runs, wall jumps and the knee slide, on a long flat wall somewhere in the town.
import { RING, INWARD } from '../src/layout.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, has, city, input as inputFor } from './help.js';
import { plainWall } from '../src/wallrun.js';
import { THREE, dir } from '../src/math.js';
import { PlayerArt } from '../src/art/player.js';
import { SCENES } from '../src/scenes.js';
import { Stage } from '../src/stage.js';
import { ChaseCamera } from '../src/camera.js';
import { World, prism, hull } from '../src/world.js';
import { BURST, RUNWALL, RUNWALL as R, SUPER, SPEED } from '../src/config.js';

const w = plainWall(city), into = w.out.clone().negate(), flat = (v) => Math.hypot(v.x, v.z);
// Beside the wall, `off` meters out, with speed along it and into it.
function beside(along, toward, { off = 1.6, y = 5, rise = 2 } = {}) { const g = fresh(w.foot.clone().addScaledVector(w.out, off).addScaledVector(w.along, along ? -8 : 0).setY(y)); g.player.vel.copy(w.along).multiplyScalar(along).addScaledVector(into, toward).setY(rise); return g; }
const alongKeys = { y: 1, look: w.along.clone().addScaledVector(into, 0.15).normalize() }, upKeys = { y: 1, look: into.clone() };
const space = (at, keys) => (i) => ({ ...keys, jumpPressed: i === at, reel: i >= at && i < at + 3 });

test('Skimming a wall with a key held runs you along it, keeping most of your speed', () => {
  const g = beside(20, 4), p = g.player, log = run(g, 25, () => alongKeys); assert.ok(p.wallRun && p.wallRun.kind === 'side'); assert.equal(log.find((e) => e.type === 'wallrun').kind, 'side'); assert.ok(p.speedXZ > 17); assert.ok(p.pos.y > 4.9, 'gravity should be light at first');
});
// Mike: "i don't ever want us to just be rubbing against a wall in the regular air state".
test('Touching a wall with no key held runs you along it too, but steering away never does', () => {
  assert.ok(has(run(beside(20, 4), 40, () => ({ look: w.along.clone() })), 'wallrun')); assert.ok(!has(run(beside(20, 4), 40, () => ({ y: -1, look: into.clone() })), 'wallrun'));
});
test('Reeling in close past a wall without touching it never starts a wall run', () => {
  const g = beside(20, 0, { off: 2.5 }), log = run(g, 60, () => ({ ...alongKeys, look: w.along.clone().addScaledVector(into, 0.07).add(V(0, 0.2, 0)).normalize(), hooks: [true], reel: true })), at = log.find((e) => e.type === 'attach'); assert.ok(at); assert.ok(!log.some((e) => e.type === 'wallrun' && e.i > at.i));
});
// Mike: "let's also make sure our wallrun carries vertical upward velocity and loses it in a reasonable way and arc down bc gravity but less, but we can dampen downward vertical a bit".
test('A side run keeps the speed you came up with, arcs over and sinks slowly, and a falling start evens out', () => {
  const g = beside(18, 2, { y: 7, rise: 9 }), p = g.player; let top = 0, low = 0; run(g, 45, () => { top = Math.max(top, p.pos.y); if (p.wallRun) low = Math.min(low, p.vel.y); return alongKeys; }); assert.ok(top > 10.5, `rose to ${top}`);
  const f = beside(18, 4, { y: 12, rise: -16 }); run(f, 40, () => alongKeys); assert.ok(f.player.wallRun && f.player.vel.y > -3 && f.player.vel.y < 0 && f.player.speedXZ > 16, `${f.player.vel.y}`);
});
test('Running or jumping into a wall head-on with forward held runs you up it for as long as there is wall, at three quarters of the speed along one, and with the key let go it runs out', () => {
  const g = beside(0, 15, { off: 3 }), p = g.player; let last = 0; const log = run(g, 60, () => { if (p.wallRun) last = p.vel.y; return upKeys; }); assert.equal(log.filter((e) => e.type === 'wallrun').length, 1); assert.equal(log.find((e) => e.type === 'wallrun').kind, 'up'); assert.ok(Math.abs(last - R.least * (1 - R.face.slow)) < 1, `up at ${last}`); assert.ok(p.pos.y > 9 || has(log, 'vault'));
  const f = beside(0, 9, { off: 1, y: 3, rise: 12 }), q = f.player; let ran = 0, fell = 0; run(f, 140, () => { if (q.wallRun) ran++; fell = Math.min(fell, q.vel.y); return { look: into.clone() }; }); assert.ok(ran > 10 && !q.wallRun && fell < -2, `${ran}, ${fell}`);
});
test('Space on a side run kicks you off the wall, faster than you came', () => {
  const g = beside(20, 4), p = g.player; const log = run(g, 22, space(20, alongKeys)); assert.equal(log.find((e) => e.type === 'walljump').kind, 'side'); assert.ok(p.vel.dot(w.out) > R.kick.speed * 0.6 && p.speedXZ > 27, String(p.speedXZ));
});
test('A wall jump adds speed only up to 34, and above that you keep what you had', () => {
  for (const v of [15, 25, 29, 40]) { const g = beside(v, 4), p = g.player; let was = 0; run(g, 21, (i) => { if (i === 20) was = p.speedXZ; return space(20, alongKeys)(i); }); const now = flat(p.vel); assert.ok(p.vel.dot(w.out) > R.kick.speed * 0.6); assert.ok(now >= was - 0.3 && now <= Math.max(R.topJump, was) + 0.1, `${was} became ${now}`); }
});
// Mike: "if you're holding forward on an up wall run just do a little jump up no flip", then "should be bigger and also jump just a tiny bit away from the wall".
test('Space on the way up leaps up the wall while you hold W, and backflips when you let go of it or pull back', () => {
  const hop = beside(0, 15, { off: 3 }); assert.equal(run(hop, 27, space(25, upKeys)).find((e) => e.type === 'walljump').kind, 'hop'); assert.ok(!hop.player.flip && hop.player.vel.y > 16 && hop.player.vel.dot(w.out) > 6 && hop.player.vel.dot(w.out) < 10);
  const near = beside(0, 15, { off: 3 }); assert.equal(run(near, 27, (i) => ({ ...space(25, upKeys)(i), y: i < 24 ? 1 : 0 })).find((e) => e.type === 'walljump').kind, 'flip'); assert.ok(near.player.flip && near.player.vel.y > 7 && near.player.vel.dot(w.out) < 12);
  const flip = beside(0, 15, { off: 3 }); const log = run(flip, 27, (i) => ({ ...space(25, upKeys)(i), y: i < 25 ? 1 : -1 })); assert.equal(log.find((e) => e.type === 'walljump').kind, 'flip'); assert.ok(flip.player.flip && flip.player.vel.dot(w.out) > 8);
});
test('A jump just after the wall lets you go still counts', () => {
  const g = beside(0, 12, { off: 2 }), p = g.player; let ended = 0; const log = run(g, 90, (i) => { if (!ended && i > 5 && !p.wallRun && p.leftWall) ended = i; return { ...upKeys, y: +(i < 20), jumpPressed: ended && i === ended + 4, reel: false }; }); assert.ok(ended); assert.ok(has(log, 'walljump'));
});
test('Bursts, hooks and slashes all work from a wall run', () => {
  assert.ok(has(run(beside(20, 4), 30, (i) => ({ ...alongKeys, vertical: i > 15 ? 1 : 0 })), 'burst')); assert.ok(has(run(beside(20, 4), 40, (i) => ({ ...alongKeys, slash: i > 8 && i < 20 })), 'slash')); assert.ok(has(run(beside(20, 4), 40, (i) => ({ ...alongKeys, look: w.along.clone().add(V(0, 0.4, 0)).addScaledVector(into, 0.2).normalize(), hooks: [i > 10] })), 'fire'));
});
test('Landing fast slides you on your knees, easing down to a run, and you can jump out of it', () => {
  const land = (v) => { const g = beside(v, 0, { off: 5, y: 1.6, rise: -4 }); return g; }, keys = { y: 1, look: w.along.clone() };
  const g = land(30), p = g.player; let slid = 0; const log = run(g, 330, () => { if (p.sliding) slid++; return keys; }); assert.equal(log.filter((e) => e.type === 'slide').length, 1); assert.ok(slid > 30 && slid < 300, `slid for ${slid} ticks`); assert.ok(!p.sliding && flat(p.vel) <= SPEED.run + 0.5);
  assert.ok(!has(run(land(12), 60, () => keys), 'slide'), 'a normal landing should not slide');
  const out = land(30); assert.ok(has(run(out, 60, space(20, keys)), 'jump')); 
});
const games = new Map(), g2 = (p) => games.get(p);
// Reels into the wall at 30 m/s with W and Space held, `turn` degrees off head-on, hooked where you'd hit plus `up` meters. Returns the slowest second of the flight after contact.
function reelInto(turn, up, keys = { y: 1 }, n = 45) {
  const a = turn * Math.PI / 180, d = into.clone().multiplyScalar(Math.cos(a)).addScaledVector(w.along, Math.sin(a)), at = w.foot.clone().setY(5).addScaledVector(w.along, turn > 50 ? -6 : 0), g = fresh(at.clone().addScaledVector(d, -14)), p = g.player; p.vel.copy(d).multiplyScalar(30);
  const speeds = [], log = run(g, n, (i) => { speeds.push(p.speed); return { ...keys, reel: i > 4, hooks: [true], look: i > 22 ? d.clone() : at.clone().setY(5 + up).sub(p.pos).normalize() }; });
  games.set(p, g); return { slowest: Math.min(...speeds), log, p };
}
test('Reeling into a wall with forward held carries you along or up it, at every angle, hooked level or higher', () => {
  for (const turn of [0, 20, 45, 65, 80]) for (const up of [0, 8]) { if (!up && turn < 40) continue; /* right at her hook she stops, as in the air */ const r = reelInto(turn, up, { y: 1 }, turn < 40 ? 32 : 45), what = `${turn} degrees, ${up} m up: ${r.slowest.toFixed(1)} m/s`; assert.ok(has(r.log, 'wallrun'), what); assert.ok(r.slowest > (turn < 40 ? 9 : 14), what); }
});
test('Reeling into a wall with no key held still brings you to rest at your hook', () => { const r = reelInto(0, 0, {}); assert.ok(!has(r.log, 'wallrun')); assert.ok(r.p.speed < 3); });
// Mike: "sometimes wallrun stuff unhooks". Nothing on a wall ever lets go of a hook: only the button does.
const onWall = (n) => { const g = beside(30, 4, { off: 0.6 }), p = g.player; run(g, 4, () => alongKeys); assert.ok(p.wallRun); Object.assign(p.hooks[0], { state: 'attached', giant: null, moving: false, kind: 'wall', normal: w.out.clone(), target: n.clone(), max: 200, length: 1 }); p.hooks[0].drift.set(0, 0, 0); p.heldHooks = [true]; return g; };
const spot = (along, y, off = 0) => w.foot.clone().addScaledVector(w.along, along).addScaledVector(w.out, off).setY(y), roped = { ...alongKeys, hooks: [true], reel: true };
// Mike: "hook should have the same physics during wallrun. it's just that wallrun adds velocity".
test('A hook on a wall run pulls and swings her just as it does in the air, until she is past it', () => { const all = [];
  for (const v of [15, 30, 60]) for (const [far, high] of [[14, 6], [24, 2], [18, 12], [10, 3], [20, 0]]) { const go = (air) => { const g = beside(v, 4, { off: 0.6 }), p = g.player, out = air ? 60 : 0; run(g, 4, () => alongKeys); assert.ok(p.wallRun); p.wallRun.more = 0;
      if (air) { p.wallRun = p.leftWall = null; p.pos.setY(p.pos.y + out); } const h = p.hooks[0], from = p.pos.clone(), to = from.clone().addScaledVector(w.along, far).setY(from.y + high); if (!air) to.addScaledVector(w.out, -0.5); Object.assign(h, { state: 'attached', giant: null, moving: false, kind: 'wall', normal: w.out.clone(), target: to, max: 200, length: 1 }); h.drift.set(0, 0, 0); p.heldHooks = [true]; p.vel.copy(w.along).multiplyScalar(v); p.reeled = 0;
      const path = [], log = run(g, 30, () => { path.push([p.pos.clone().sub(from).dot(w.along), p.pos.y - from.y, p.vel.dot(w.along), p.vel.y]); return { hooks: [true], reel: true, y: 0, x: 0, ...(air ? {} : { y: 0.001 }), look: w.along.clone() }; }); assert.ok(!has(log, 'release') && p.hooked); return path; };
    const on = go(false), off = go(true); let most = 0; for (let i = 0; i < 30 && Math.max(on[i][0], off[i][0]) < far - 1; i++) most = Math.max(most, Math.hypot(on[i][0] - off[i][0], on[i][1] - off[i][1])); assert.ok(most < 5, `${v}, ${far} along and ${high} up: ${most.toFixed(1)} m apart`); all.push(most); }
  all.sort((a, b) => a - b); assert.ok(all[all.length >> 1] < 2, `${all.map((x) => x.toFixed(1))}`); // her legs add a little
});
// Mike: "do a 180 while wall running by hooking in front of you and above you ... swing around with the hook, and then let go, and then now you're going the other way".
test('Hook ahead and above on a wall run, swing round, let go, and she runs on back the other way, from both sides and at any speed', () => {
  const m = RING[0].map((x, i) => (x + RING[1][i]) / 2), n = INWARD[0], hit = city.world.raycast(V(m[0], 8, m[1]).addScaledVector(n, 9), n.clone().negate(), 20, 1), foot = hit.point.clone().setY(0), a0 = V(-n.z, 0, n.x);
  for (const side of [1, -1]) for (const v of [20, 30, 60]) for (const up of [6, 12]) { const a = a0.clone().multiplyScalar(side), look = a.clone().addScaledVector(n, -0.15).normalize(), g = fresh(foot.clone().addScaledVector(n, 1).addScaledVector(a, -14).setY(5)), p = g.player, say = `${side} ${v} ${up}`; p.vel.copy(a).multiplyScalar(v).addScaledVector(n, -2); let to = null, off = 0, low = 99, on = 0, was = null, turn = 0;
    run(g, 200, (i) => { if (i < 14 || off) { if (off && i <= off + 30) { on += +!!p.wallRun; low = Math.min(low, p.speed); } return { y: 1, look }; } to ||= p.pos.clone().addScaledVector(a, 14).addScaledVector(n, -3).setY(p.pos.y + up); if (p.wallRun) { if (was && p.speed > 8) turn = Math.max(turn, was.angleTo(p.wallRun.way)); was = p.wallRun.way.clone(); } if (p.wallRun?.turned && p.vel.dot(a) < Math.min(-10, -0.8 * p.speed)) off = i; return { y: 1, look: to.clone().sub(p.pos).normalize(), hooks: [!off], reel: !off }; });
    assert.ok(off, `${say}: never came round`); assert.ok(on > 24, `${say}: fell off the wall`); assert.ok(low > 9, `${say}: slowed to ${low}`); assert.ok(turn < 0.9, `${say}: jerked by ${turn}`); }
});
// Playtest, 12-31: hook and W held on a wall swung her left and right every 0.7 s, and the camera turned round each time.
test('Hook and forward held on a wall swing her round and back once, and then she hangs by the hook', () => {
  const { n, foot, a } = bigWall();
  for (const v of [15, 30]) for (const up of [6, 14]) { const look = a.clone().addScaledVector(n, -0.15).normalize(), g = fresh(foot.clone().addScaledVector(n, 1).addScaledVector(a, -14).setY(5)), p = g.player; p.vel.copy(a).multiplyScalar(v).addScaledVector(n, -2); let to = null, was = 0, turns = 0;
    run(g, 250, (i) => { const s = p.vel.dot(a), way = Math.abs(s) > 3 ? Math.sign(s) : was; turns += +(was !== 0 && way !== was); was = way; if (i < 14) return { y: 1, look }; to ||= p.pos.clone().addScaledVector(a, 14).addScaledVector(n, -3).setY(p.pos.y + up); return { y: 1, look: i < 40 ? to.clone().sub(p.pos).normalize() : look, hooks: [true], reel: true }; });
    assert.ok(turns >= 1 && turns <= 2, `${v} ${up}: turned ${turns} times`); assert.ok(p.hooked && p.speed < 2, `${v} ${up}: still going at ${p.speed}`); }
});
// Mike, 12-31: "I held my grapple hook that whole time, and I was going to the right, but it kept pushing me to the left". Hooks all over the town, from any side.
test('Hook and forward held anywhere in the town, she soon hangs by the hook instead of swinging left and right', () => {
  let seed = 11, swings = 0, n = 0; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  while (n < 60) { const h = city.houses[Math.floor(rnd() * city.houses.length)], a = rnd() * 6.28, r = 8 + rnd() * 14, pos = V(h.x + Math.cos(a) * r, 3 + rnd() * 14, h.z + Math.sin(a) * r); if (city.world.raycast(V(pos.x, 60, pos.z), V(0, -1, 0), 61.5 - pos.y, 1)) continue; const hit = city.world.raycast(pos, V(h.x + (rnd() - 0.5) * 12, 2 + rnd() * 16, h.z + (rnd() - 0.5) * 12).sub(pos).normalize(), 60, 1); if (!hit || hit.dist < 6 || Math.abs(hit.normal.y) > 0.95) continue;
    const g = fresh(pos), p = g.player, b = rnd() * 6.28, v = 10 + rnd() * 45; n++; p.vel.set(Math.cos(b) * v, rnd() * 10 - 3, Math.sin(b) * v); let was = null, turns = 0; run(g, 350, (i) => { const f = V(p.vel.x, 0, p.vel.z), l = f.length(); if (l > 4) { f.divideScalar(l); if (was && f.dot(was) < -0.5 && i > 150) turns++; was = f; } return { y: 1, reel: true, hooks: [true], look: hit.point.clone().sub(p.pos).normalize() }; }); swings += +(turns > 1); }
  assert.ok(swings <= 5, `${swings} of ${n} still swinging after 3 s`);
});
test('Facing a wall, the keys run her any way over it but back: up, along and between, turning without letting go', () => {
  const m = RING[0].map((x, i) => (x + RING[1][i]) / 2), n = INWARD[0], hit = city.world.raycast(V(m[0], 8, m[1]).addScaledVector(n, 9), n.clone().negate(), 20, 1), foot = hit.point.clone().setY(0), right = V(n.z, 0, -n.x);
  const g = fresh(foot.clone().addScaledVector(n, 1).setY(3)), p = g.player; p.vel.copy(n).multiplyScalar(-10).setY(12); let off = 0; const go = [[0, 1, 0, 1], [1, 1, 1, 1], [1, 0, 1, 0], [1, 1, 1, 1], [0, 1, 0, 1], [1, 0, 1, 0], [1, 1, 1, 1]];
  for (const [x, y, wx, wy] of go) { run(g, 45, () => { off += +!p.wallRun; return { x, y, look: (p.wallRun?.n || n).clone().negate() }; }); const { way, n: at } = p.wallRun, l = Math.hypot(wx, wy); right.set(at.z, 0, -at.x); /* the wall bends */ assert.ok(way.dot(right) * wx / l + way.y * wy / l > 0.97, `${x},${y}: went ${way.dot(right).toFixed(2)}, ${way.y.toFixed(2)}`); assert.ok(p.speed > 17 && p.speed < 27, `${x},${y}: ${p.speed}`); if (p.pos.y > 30) { p.pos.y = 5; } }
  assert.ok(off < 6, `off it for ${off}`);
});
const bigWall = () => { const m = RING[0].map((x, i) => (x + RING[1][i]) / 2), n = INWARD[0], hit = city.world.raycast(V(m[0], 8, m[1]).addScaledVector(n, 9), n.clone().negate(), 20, 1); return { n, foot: hit.point.clone().setY(0), a: V(-n.z, 0, n.x), side: V(-n.z, 0, n.x).dot(V(n.z, 0, -n.x)) }; };
// Mike, 12-27: "change to the opposite direction with a wall run without using a grapple" is what she can't do: "The grapple is tough, which makes this balanced".
test('Without a hook no keys turn a wall run back the way it came: not pressing back, not over the top, not by looking round, not by a hop up the wall', () => {
  const { n, foot, a, side } = bigWall(), at = n.clone().negate(); for (const v of [15, 30, 60]) for (const s of [1, -1]) {
    const back = -s * side, ways = { back: () => ({ x: back, y: 0, look: at }), slant: () => ({ x: back, y: 1, look: at }), over: (i) => (i < 40 ? { x: 0, y: 1, look: at } : { x: back, y: 0, look: at }), overSlant: (i) => (i < 40 ? { x: 0, y: 1, look: at } : { x: back, y: 1, look: at }), round: (i) => (i < 40 ? { x: 0, y: 1, look: at } : { y: 1, look: a.clone().multiplyScalar(-s) }), hop: (i) => (i < 30 ? { x: 0, y: 1, look: at } : i < 33 ? { y: 1, look: at, jump: true } : i < 60 ? { y: 1, look: at } : { x: back, y: 0, look: at }) };
    for (const k in ways) { const g = fresh(foot.clone().addScaledVector(n, 1).setY(8)), p = g.player; p.vel.copy(a).multiplyScalar(v * s).addScaledVector(n, -3); let most = 0, ran = 0; run(g, 110, (i) => { if (p.wallRun) { ran++; if (p.speed > 8) most = Math.max(most, -p.vel.dot(a) * s); } if (p.pos.y > 32) p.pos.y = 6; return i < 25 ? { x: s * side, y: 0, look: at } : ways[k](i - 25); }); assert.ok(ran > 40, `${v} ${s} ${k}: ran ${ran}`); assert.ok(most < 6, `${v} ${s} ${k}: back at ${most.toFixed(1)}`); }
  }
});
test('Sliding down a wall, holding forward toward it runs her back up it', () => {
  const { n, foot } = bigWall(), g = fresh(foot.clone().addScaledVector(n, 0.7).setY(14)), p = g.player; p.vel.setY(-8); run(g, 15, () => ({ look: n.clone().negate() })); assert.ok(p.wallSlide); run(g, 40, () => ({ y: 1, look: n.clone().negate() })); assert.equal(p.wallRun?.kind, 'up'); assert.ok(p.vel.y > 14, `${p.vel.y}`);
});
test('Running up a wall, and swinging round on it, the camera stays back from her with her in the picture', () => {
  const { n, foot, a } = bigWall(), into = n.clone().negate(), ahead = (c, p) => p.pos.clone().sub(c.eye).dot(c.look), yaw = (d) => Math.atan2(-d.x, -d.z);
  const g = fresh(foot.clone().addScaledVector(n, 3).setY(2)), p = g.player, c = new ChaseCamera(city.world); p.vel.copy(into).multiplyScalar(12).setY(8); c.reset(p.pos, yaw(into), 0.1); let near = 99; run(g, 90, (i) => { c.tick(p, c.look); if (i > 45) near = Math.min(near, ahead(c, p)); return { y: 1, look: c.look }; }); assert.ok(near > 4, `climbing: ${near}`);
  const h = fresh(foot.clone().addScaledVector(n, 1).addScaledVector(a, -14).setY(5)), q = h.player, look = dir(a.clone().addScaledVector(n, -0.15)); for (const calm of [false, true]) { h.player.pos.copy(foot.clone().addScaledVector(n, 1).addScaledVector(a, -14).setY(5)); q.vel.copy(a).multiplyScalar(30).addScaledVector(n, -2); q.wallRun = q.wallUsed = q.leftWall = null; const e = new ChaseCamera(city.world); e.calm = calm; e.reset(q.pos, yaw(look), -0.05); let to = null, off = 0; near = 99; run(h, 190, (i) => { e.tick(q, e.look); if (i > 14) near = Math.min(near, q.pos.distanceTo(e.eye)); if (i < 14 || off) return { y: 1, look: e.look }; to ||= q.pos.clone().addScaledVector(a, 14).addScaledVector(n, -3).setY(q.pos.y + 7); if (q.wallRun?.swing && q.vel.dot(a) < Math.min(-10, -0.8 * q.speed)) off = i; return { y: 1, look: dir(to.clone().sub(q.pos)), hooks: [!off], reel: !off }; }); assert.ok(off, 'never came round'); assert.ok(near > 2.3, `calm ${calm}: ${near}`); assert.ok((e.look.dot(a) < -0.9) === !calm, `calm ${calm}: looks ${e.look.dot(a)}`); }
});
test('Every jump off a wall keeps the hook in and keeps its kick', () => {
  for (const keys of [{}, { look: w.along.clone().add(w.out).normalize() }]) { const g = onWall(spot(20, 8)), p = g.player, was = p.speedXZ, log = run(g, 14, (i) => ({ ...roped, ...keys, jumpPressed: i === 2 })); assert.ok(has(log, 'walljump')); assert.ok(p.hooked && !has(log, 'release')); assert.ok(p.vel.dot(w.out) > 6 && p.speedXZ > was + 5, `${was} to ${p.speedXZ}`); }
  for (const y of [0, 1]) { const { p } = reelInto(0, 8, { y: 1 }, 28); assert.ok(p.wallRun); const log = run(g2(p), 12, (i) => ({ y: i < 2 ? 1 : y, look: into.clone(), hooks: [true], reel: true, jumpPressed: i === 2 })); assert.ok(has(log, 'walljump')); assert.ok(p.hooked && !has(log, 'release')); assert.ok(p.vel.dot(w.out) > 5); if (!y) assert.ok(p.flip, 'the flip was cut short'); }
});
// Mike: "if you get pulled off the wall enough by the hook you should come off".
test('A hook pulling away from the wall takes you off it, still hooked and at speed, and one on the same wall never does', () => {
  const g = onWall(spot(30, 9, 30)), p = g.player, log = run(g, 40, () => roped), end = log.find((e) => e.type === 'wallend'); assert.ok(end && end.i < 10, 'still on the wall'); assert.ok(!log.some((e) => e.type === 'wallrun' && e.i > end.i), 'the wall got her back'); assert.ok(p.hooked && p.speed > 25); assert.ok(p.pos.clone().sub(w.foot).dot(w.out) > 1, `${p.pos.clone().sub(w.foot).dot(w.out)} out, ends ${end.i}, ${p.speed}`);
  const h = onWall(spot(12, 9)); run(h, 15, () => roped); assert.ok(h.player.wallRun && h.player.hooked);
  const { p: q } = reelInto(0, 8, { y: 1 }, 28); assert.ok(q.wallRun.kind === 'up'); q.hooks[0].target.copy(spot(0, 20, 30)); const up = run(g2(q), 12, () => ({ ...upKeys, hooks: [true], reel: true })); assert.ok(has(up, 'wallend')); assert.ok(!q.wallRun && q.hooked && q.vel.dot(w.out) > 0);
});
test('Hooked and holding W and Space for five seconds, she runs, swings and climbs, and never hangs in the air', () => {
  for (const turn of [0, 45]) { const { p } = reelInto(turn, 0); let slow = 0, most = 0; run(g2(p), 205, () => { slow = p.speed < 3 && !p.grounded && !p.hooked ? slow + 1 : 0; /* at a hook she may hang */ most = Math.max(most, slow); return { y: 1, reel: true, hooks: [true], look: into.clone().multiplyScalar(Math.cos(turn * Math.PI / 180)).addScaledVector(w.along, Math.sin(turn * Math.PI / 180)) }; }); assert.ok(most < R.slam.time * 50 + 8, `${turn}: hung for ${most} ticks`); }
});
test('You can reel along a wall, let go of the rope and cut a neck beside it', () => {
  const g = beside(30, 4, { y: 5, off: 1.2 }), p = g.player, t = g.addGiant(V(0, 0, 0), 0); t.roam = () => {}; t.alert = 0; const neckSpot = t.point('neckSpot'), spot = w.foot.clone().addScaledVector(w.along, 14).addScaledVector(w.out, 1.6); t.yaw = Math.atan2(-w.along.x, -w.along.z); g.tick(inputFor(p)); t.pos.add(spot.sub(t.point('neckSpot')).setY(0)); p.pos.y = neckSpot.y; p.vel.copy(w.along).multiplyScalar(30).addScaledVector(into, 4);
  let held = true; const log = run(g, 60, () => { const d = p.pos.distanceTo(t.point('neckSpot')); held = held && d > 4; return { y: 1, reel: true, hooks: [held], slash: held, look: w.along.clone().addScaledVector(into, 0.1).normalize() }; });
  assert.ok(has(log, 'kill'), log.map((e) => e.type + (e.why || '')).join(' '));
});
test('Reeling into the foot of a wall carries you up it too', () => {
  const g = fresh(w.foot.clone().addScaledVector(w.out, 14).setY(1.8)), p = g.player, at = w.foot.clone().setY(12); p.vel.copy(into).multiplyScalar(30); let slowest = 99, top = 0;
  const log = run(g, 60, (i) => { if (p.pos.y < at.y - 3) slowest = Math.min(slowest, p.speed); top = Math.max(top, p.pos.y); return { y: 1, look: at.clone().sub(p.pos).normalize(), hooks: [true], reel: i > 2 }; });
  assert.ok(has(log, 'wallrun')); assert.ok(slowest > 6, `${slowest.toFixed(1)} m/s`); assert.ok(top > 8, `${top.toFixed(1)} m`);
});
test('Steps on a wall are long bounds: about four a second at most, at any speed', () => {
  for (const speed of [12, 20, 30]) { const log = run(beside(speed, 4), 90, () => alongKeys), steps = log.filter((e) => e.type === 'wallstep').map((e) => e.i); assert.ok(steps.length > 1, `${speed} m/s: ${steps.length} steps`); steps.slice(1).forEach((i, k) => assert.ok(i - steps[k] >= 12, `${speed} m/s: ${i - steps[k]} ticks between steps`)); }
});
test('Side keys curve a slide up to 85 degrees a second, and holding back brakes it without turning', () => {
  const slide = (keys) => { const g = beside(30, 0, { off: 9, y: 1.6, rise: -4 }), p = g.player; let from = null, n = 0, turned = 0, last = null; run(g, 330, () => { if (p.sliding) { n++; const v = V(p.vel.x, 0, p.vel.z).normalize(); if (last) turned = Math.max(turned, v.angleTo(last) * 180 / Math.PI * 50); if (n === 25) from = v.angleTo(w.along) * 180 / Math.PI; last = v; } return { look: w.along.clone(), ...keys }; }); return { n, from, turned }; };
  const on = slide({ y: 1 }), side = slide({ x: into.clone().dot(V(-w.along.z, 0, w.along.x)) > 0 ? -1 : 1 }), back = slide({ y: -1 }), none = slide({});
  assert.ok(side.from > 25 && side.from < 50, `turned ${side.from} degrees in half a second`); assert.ok(side.turned < 90); assert.ok(back.n < none.n * 0.6, `${back.n} and ${none.n}`); assert.ok(on.n > none.n && on.n < 300, `${on.n} and ${none.n}`);
});
test('Space jumps out of a knee slide at once, keeping your speed', () => {
  const g = beside(34, 0, { off: 5, y: 1.6, rise: -4 }), p = g.player; let at = -1, before = 0; const log = run(g, 60, (i) => { if (at < 0 && p.sliding) { at = i; before = p.speedXZ; } return { y: 1, look: w.along.clone(), jumpPressed: i === at, reel: i === at }; });
  const jump = log.find((e) => e.type === 'jump'); assert.ok(jump && jump.i - at <= 1, `slid from ${at}, jumped at ${jump?.i}`); assert.ok(!log.some((e) => e.type === 'slide' && e.i > at && e.i < at + 15)); assert.ok(before > 25);
  const h = beside(34, 0, { off: 5, y: 1.6, rise: -4 }), q = h.player; let t0 = -1; run(h, 20, (i) => { if (t0 < 0 && q.sliding) t0 = i; return { y: 1, look: w.along.clone(), jumpPressed: i === t0, reel: i === t0 }; }); assert.ok(!q.grounded && q.speedXZ > 24, `${q.speedXZ}`);
});
test('Space on a wall or out of a slide throws you off it and never bursts up as well', () => {
  for (const g of [beside(20, 4), beside(0, 12, { off: 2 })]) { const p = g.player, log = run(g, 60, (i) => ({ ...(p.vel.y > 6 ? upKeys : alongKeys), jumpPressed: !!p.wallRun && i % 10 === 9 })); if (has(log, 'walljump')) assert.ok(!log.some((e) => e.type === 'burst' && e.i <= log.find((k) => k.type === 'walljump').i)); }
  const s = beside(34, 0, { off: 5, y: 1.6, rise: -4 }); let at = -1; const log = run(s, 40, (i) => { if (at < 0 && s.player.sliding) at = i; return { y: 1, look: w.along.clone(), jumpPressed: i === at }; }); assert.ok(has(log, 'jump') && !has(log, 'burst'));
});
test('A fast landing slides you whichever way you face, facing the same way, just as far, and you can steer, slice and jump out', () => {
  const land = (deg, each = () => ({})) => { // comes down in the open street going north, turned this far from it
    const g = fresh(V(0, 1.6, 170)), p = g.player, a = deg * Math.PI / 180, look = V(-Math.sin(a), 0, -Math.cos(a)); p.reset(V(0, 2.4, 170), a); p.vel.set(0, -4, -28); const o = { p, look, slid: 0, off: 0, log: [] };
    for (let i = 0; i < 90; i++) { o.log.push(...run(g, 1, () => ({ look, ...each(o.slid, look) }))); if (p.sliding) { o.slid++; o.far = -p.pos.z; const f = V(p.forward.x, 0, p.forward.z).normalize(); if (!o.first) o.first = f; o.off = Math.max(o.off, f.angleTo(o.first)); } } return o; };
  const ahead = land(0); assert.ok(ahead.slid > 25, `${ahead.slid}`);
  for (let deg = 0; deg < 360; deg += 30) for (const y of [0, 1]) {
    const o = land(deg, () => ({ y })); assert.equal(o.log.filter((e) => e.type === 'slide').length, 1, `${deg}`); assert.ok(y && Math.cos(deg * Math.PI / 180) > -0.5 || Math.abs(o.slid - ahead.slid) < 14, `${deg}, ${y}: ${o.slid} and ${ahead.slid}`); if (!y) assert.ok(o.off < 0.05, `${deg} turned ${o.off}`); assert.ok(o.first.angleTo(o.look) < 0.35, `${deg} faced ${o.first.angleTo(o.look)}`);
    assert.ok(has(land(deg, (n) => ({ jumpPressed: n === 10 })).log, 'jump'), `jump ${deg}`); assert.ok(has(land(deg, (n) => ({ slash: n > 2 && n < 14 })).log, 'slash'), `slice ${deg}`);
    const right = land(deg, (n, look) => { const east = V(1, 0, 0), side = V(-look.z, 0, look.x); return n > 3 ? { x: east.dot(side), y: east.dot(look) } : {}; }); assert.ok(right.p.pos.x > 3, `steered ${deg}: ${right.p.pos.x}`);
  }
});

// --- up a wall whenever you're moving up and toward it
const straight = { y: 1, look: into.clone() };
test('Running into a wall, jumping and bursting up runs you up it', () => {
  const g = fresh(w.foot.clone().addScaledVector(w.out, 11).setY(1)), p = g.player; let top = 0, climbed = 0; const log = run(g, 160, (i) => { if (p.wallRun) climbed++; top = Math.max(top, p.pos.y); return { ...straight, jumpPressed: i === 20 || i === 34 }; }); // off the ground, then the burst
  assert.ok(has(log, 'burst')); assert.equal(log.find((e) => e.type === 'wallrun').kind, 'up'); assert.ok(climbed > 15, `${climbed}`); assert.ok(top > 9, `${top}`);
});
test('Pressed against a wall in the air, a burst up runs you up it with that speed, keeping all of it', () => {
  const g = beside(0, 1, { off: 0.6, y: 6, rise: 0 }), p = g.player; let most = 0, ticks = 0; run(g, 60, (i) => { if (p.wallRun && !p.burst) { most = Math.max(most, p.vel.y); ticks++; } return { ...straight, jumpPressed: i === 3 }; }); assert.ok(ticks > 15, `${ticks}`); assert.ok(most > 13, `${most}`);
});
test('Rising into a wall runs you up it at any speed, faster the faster you came, never past what you came with, or what a climb brings you up to', () => {
  let last = 0; for (const rise of [6, 10, 20, 30]) { const g = beside(0, 5, { off: 1, y: 5, rise }), p = g.player; let first = 0, most = 0; run(g, 40, () => { if (p.wallRun) { first ||= p.vel.y; most = Math.max(most, p.vel.y); } return straight; }); assert.ok(most < Math.max(first, R.least) + 0.5, `${first}, then ${most}`); assert.ok(first >= rise - 2, `${rise}: ${first}`); assert.ok(first >= last - 0.01); last = first; }
});
test('Flying up into a wall with no key held runs you up it, but drifting into one does not', () => {
  assert.equal(run(beside(0, 8, { off: 2, y: 5, rise: 14 }), 30, () => ({ look: into.clone() })).find((e) => e.type === 'wallrun')?.kind, 'up'); assert.ok(!has(run(beside(0, 5, { off: 2, y: 5, rise: 2 }), 30, () => ({ look: into.clone() })), 'wallrun'));
});
test('Reeling up into a wall runs you up it with a key held, and brings you to rest at the hook without one', () => {
  for (const keys of [straight, { look: into.clone() }]) { const g = beside(0, 10, { off: 5, y: 4, rise: 12 }), hook = w.foot.clone().setY(11), log = run(g, 75, (i) => ({ ...keys, look: i < 8 ? hook.clone().sub(g.player.pos).normalize() : into.clone(), hooks: [true], reel: true })); if (keys.y) assert.equal(log.find((e) => e.type === 'wallrun')?.kind, 'up'); else assert.ok(g.player.rest && g.player.speed < 1); }
});
test('Skimming a wall at a shallow angle runs you along it, even while you rise', () => {
  for (const rise of [2, 8, 14, 20]) for (const deg of [5, 15, 25]) { const a = deg * Math.PI / 180, g = beside(20 * Math.cos(a), 20 * Math.sin(a), { rise }); const log = run(g, 25, () => ({ y: 1, look: w.along.clone().multiplyScalar(Math.cos(a)).addScaledVector(into, Math.sin(a)) })); assert.equal(log.find((e) => e.type === 'wallrun')?.kind, 'side', `${rise} up, ${deg} degrees`); }
});
// One smooth wall, far taller than anything in town.
function tower() { const g = fresh(V(0, 1, 4)); g.player.world = new World([prism({ x: 0, z: -5, w: 60, d: 10, y1: 400 })]); g.player.world.giants = []; return g; }
// Mike: "You should have enough upward momentum to wall run up again". So with W held, run, leap, run carries you up any wall without a hook.
test('Leaping up a wall lands you in another run up it, as often as you like, and never faster than a good climb', () => {
  for (const wait of [5, 15, 25]) {
    const g = tower(), p = g.player; p.vel.set(0, 0, -15); let on = 0, far = 0, fast = 0, leaps = 0; const start = p.pos.y;
    const log = run(g, 500, (i) => { on = p.wallRun ? on + 1 : 0; if (i > 60) { far = Math.max(far, p.pos.z); fast = Math.max(fast, p.vel.y); } if (on === wait) leaps++; return { look: V(0, 0, -1), y: 1, jumpPressed: i === 4 || on === wait }; });
    assert.ok(leaps > 8 && log.filter((e) => e.type === 'wallrun' && e.kind === 'up').length >= leaps, `${wait}: ${leaps} leaps`); assert.ok(!log.some((e) => e.kind === 'flip')); assert.ok(far > 1.6 && far < 2.4, `${wait}: ${far.toFixed(2)} out`); assert.ok(fast < 27, `${wait}: ${fast.toFixed(1)} m/s up`); assert.ok(p.pos.y - start > 60, `${p.pos.y}`);
  }
});
test('Backflips off a wall get her up it hardly faster than just running does', () => {
  const tops = [true, false].map((flips) => { const g = tower(), p = g.player; p.vel.set(0, 0, -15); let top = 0; run(g, 600, (i) => { top = Math.max(top, p.pos.y); const off = flips && !!p.wallRun && p.wallRun.t > 0.2; return { look: V(0, 0, -1), y: off ? 0 : 1, jumpPressed: off || i === 4 }; }); return top; }); assert.ok(tops[0] < tops[1] * 1.5, `${tops}`);
});
test('Climbing again on the same wall gives runes back no faster than the air', () => {
  const g = tower(), p = g.player; p.reset(V(0, 5, 0.5)); p.vel.set(0, 28, -6); p.tank = 20; p.wallUsed = { n: V(0, 0, 1), t: 0, up: true }; let climbed = 0; run(g, 100, () => { if (p.wallRun) climbed++; return { y: 1, look: V(0, 0, -1) }; }); assert.ok(climbed > 60, `${climbed}`); assert.ok(p.tank < 20 + 2.1 * BURST.back, `${p.tank}`);
});
test('Hanging at a hook, you know which way the wall is and where each foot can stand', () => {
  const hang = (hook, from, world) => { const g = fresh(from), p = g.player; if (world) p.world = world; run(g, 150, () => ({ look: hook.clone().sub(p.pos).lengthSq() > 0.3 ? hook.clone().sub(p.pos).normalize() : V(0, 0, -1), hooks: [true], reel: true })); return p; };
  const wall = new World([prism({ x: 0, z: -5, w: 60, d: 10, y1: 40 })]); let p = hang(V(0, 12, 0), V(0, 8, 9), wall); assert.ok(p.hang && p.hang.n, JSON.stringify([p.pos, p.speed, !!p.hang])); assert.ok(p.hang.n.z > 0.99); assert.ok(p.hang.feet[0] && p.hang.feet[1]); assert.ok(p.hang.feet[0].x < p.hang.feet[1].x, 'left foot on the left'); assert.ok(-p.forward.z > 0.95, 'facing the wall');
  p = hang(V(0.25, 12, 0), V(0.25, 8, 9), new World([prism({ x: 30, z: -5, w: 60, d: 10, y1: 40 })])); assert.ok(p.hang && p.hang.feet[1] && !p.hang.feet[0], 'at a corner one leg hangs');
  p = hang(V(0, 12, 0), V(0, 8, 9), new World([prism({ x: 0, z: -0.5, w: 8, d: 1, y0: 11.6, y1: 12.6 })])); assert.ok(p.hang && !p.hang.n && !p.hang.feet[0] && !p.hang.feet[1], 'under a beam both legs hang'); assert.ok(p.hang.hook.distanceTo(V(0, 12, 0)) < 0.5);
});
test('Running into the big wall, she pulls up in front of it instead of putting her head in', async () => {
  const { PlayerArt } = await import('../src/art/player.js'), { THREE, dir } = await import('../src/math.js'), { joint, INWARD, WALL_THICK } = await import('../src/layout.js');
  for (const u of [3, 30, 60]) for (const turn of [0, 0.8]) {
    const n = INWARD[1], a = joint(1, WALL_THICK / 2), g = fresh(a.clone().addScaledVector(dir(joint(2, WALL_THICK / 2).sub(a)), u).addScaledVector(n, 2.5).setY(1.03)), art = new PlayerArt(new THREE.Scene()), look = n.clone().negate().applyAxisAngle(V(0, 1, 0), turn);
    for (let i = 0; i < 70; i++) { g.tick(inputFor(g.player, { y: 1, look: look.clone() })); art.update(g.player, 1, 0.02); art.group.updateMatrixWorld(true); const head = art.group.localToWorld(art.joints.skullAt.clone()); let deep = -9; g.city.world.collideSphere(head, 0.2, (m, d) => { deep = Math.max(deep, d); }); assert.ok(deep < 0.13, `${u} m along, turned ${turn}, step ${i}: ${deep.toFixed(2)}`); }
  }
});
// Mike: "make backflip snappier".
test('The big flip off a slam holds its line, then whips over within three quarters of a second, ends upright, and a slash cuts it short', () => {
  const go = (slashAt) => { const s = new Stage(city, SCENES.find((x) => x.id === 'wallslam')), p = s.game.player, art = new PlayerArt(new THREE.Scene()), act = s.scene.act; let on = 0, worst = 0;
    s.scene = { ...s.scene, act: (g, i) => ({ ...act(g, i), slash: slashAt !== undefined && on >= slashAt }) };
    for (let n = 0; n < 120; n++) { s.tick(); art.update(p, 1, 1 / 50); if (p.flip) on++; else if (on) { for (let j = 0; j < (slashAt === undefined ? 0 : 12); j++) { s.tick(); art.update(p, 1, 1 / 50); } worst = V(0, 1, 0).applyQuaternion(art.group.quaternion).y; break; } } return { on, up: worst }; };
  const whole = go(), cut = go(8); assert.equal(RUNWALL.flipTime, 0.5); assert.ok(whole.on >= 34 && whole.on <= 38, `took ${whole.on} ticks`); assert.ok(whole.up > 0.9, `ends leaning, ${whole.up.toFixed(2)}`); assert.ok(cut.on <= 10, `the slash waited ${cut.on} ticks`); assert.ok(cut.up > 0.6, `still turning after the slash, ${cut.up.toFixed(2)}`);
});
// Mike's most repeated complaint: limbs and axes going through things.
test('Climbing, flipping off and dropping beside a wall, neither she nor her axes go into it', () => {
  const V0 = V(), inside = (at) => Math.max(0, ...city.world.convexes.filter((c) => at.x > c.min.x && at.x < c.max.x && at.z > c.min.z && at.z < c.max.z && at.y < c.max.y).map((c) => Math.min(...c.planes.map((f) => f.d - f.n.dot(at)))));
  for (const id of ['wallup', 'wallflip', 'wallside']) { const s = new Stage(city, SCENES.find((x) => x.id === id)), art = new PlayerArt(new THREE.Scene()); for (let n = 0; n < 118; n++) { s.tick(); art.update(s.game.player, 1, 1 / 50); art.group.updateMatrixWorld(true); if (id === 'wallup' && s.game.player.grounded) break; // over the top and running on the roof
    for (const b of art.blades) for (const q of [[0, 0, -0.3], [0, 0, -1], [0, -0.235, -0.98], [0, -0.235, -0.585]]) { const d = inside(b.localToWorld(V0.set(...q))); assert.ok(d < 0.1, `${id}, step ${n}: an axe is ${d.toFixed(2)} into the wall`); }
    for (const k of ['headTop', 'wristL', 'wristR', 'kneeL', 'kneeR', 'ankleL', 'ankleR']) { const d = inside(art.group.localToWorld(V0.copy(art.joints[k]))); assert.ok(d < 0.1, `${id}, step ${n}: ${k} is ${d.toFixed(2)} into the wall`); } } }
});
// Mike: "When you are hooked and go against a wall, you should wall run but still get pulled by the hook. Purely visual except for the fact that it lets you do a wall jump off".
const pulled = (n, { blind = false, jump = -1 } = {}) => { const g = beside(14, 1, { off: 1.3 }), p = g.player, at = w.foot.clone().addScaledVector(w.along, 14).setY(11), path = []; if (blind) Object.defineProperty(p, 'skim', { get: () => null, set() {} }); let ran = 0;
  const log = run(g, n, (i) => { if (p.skim) ran++; path.push(p.pos.clone()); return { look: at.clone().sub(p.pos).normalize(), hooks: [true], reel: true, jumpPressed: i === jump }; }); return { g, p, log, path, ran }; };
test('Hooked against a wall, your legs run on it and the pull stays exactly the same', () => {
  const a = pulled(60), b = pulled(60, { blind: true }); assert.ok(a.ran > 15, `ran ${a.ran} ticks`); assert.ok(has(a.log, 'wallstep')); assert.equal(b.ran, 0); a.path.forEach((v, i) => assert.ok(v.distanceTo(b.path[i]) < 1e-9, `tick ${i}`));
});
test('Running on a wall while hooked, Space throws you off it with the hook still in', () => { let n = 0; const { p: q, path } = pulled(60); assert.ok(path.length && q); for (let i = 5; i < 50 && !n; i++) if (pulled(i).p.skim) n = i + 3; const { p, log } = pulled(n + 2, { jump: n }); assert.ok(has(log, 'walljump')); assert.ok(p.hooked && p.vel.dot(w.out) > 4, `${p.hooks[0].state} ${p.vel.dot(w.out)}`); });
test('Hooked away from any wall, nobody runs on air', () => { const g = fresh(V(0, 45, 170)), p = g.player; p.skim = null; Object.defineProperty(p, 'hooked', { get: () => true }); p.vel.set(0, 0, -20); run(g, 1); assert.equal(p.skim, null); });
test('The smoke holes on the roofs are not solid, so a slide over the ridge never stops at one', () => { assert.ok(city.extras.some((c) => c.kind === 'vent')); assert.ok(!city.world.convexes.some((c) => c.kind === 'vent')); });
// Mike: "When you slide up a roof with high speed you should continue off the roof instead of sliding down the other side. Low speed can slide down".
import { upRoof, openRoofs } from '../src/moves.js';
test('A fast slide up a roof flies on off the ridge, and a slow one goes down the other side', () => {
  for (const [n, h] of openRoofs(city).slice(0, 6).entries()) { const ridge = h.y1 + h.roof, over = (v) => { const g = fresh(), p = g.player; upRoof(g, null, h, v); let top = 0, low = 99; const log = run(g, 90, (i) => { top = Math.max(top, p.pos.y); return { look: g.facing.clone() }; }); return { top: top - ridge, log, far: p.pos.clone().sub(V(h.x, 0, h.z)).dot(g.facing) }; };
    const fast = over(32), slow = over(20); assert.ok(has(fast.log, 'launch') && fast.top > 6, `${n}: ${fast.top}`); assert.ok(!has(slow.log, 'launch') || slow.top < 9, `${n}: ${slow.top}`); assert.ok(fast.far > h.d / 2, `${n}: only got ${fast.far}`); }
  const g = fresh(), p = g.player; upRoof(g, null, openRoofs(city)[0], 22); const log = run(g, 140, () => ({ look: g.facing.clone() })); assert.ok(has(log, 'slide') && !has(log, 'launch')); assert.ok(p.pos.clone().sub(V(openRoofs(city)[0].x, 0, openRoofs(city)[0].z)).dot(g.facing) > 1, 'over and down the far side');
});
// Mike: "Jumping out of a slide should go just as high as the regular jump does."
test('A jump out of a slide rises a bit higher than one from a run, by the same on the flat, near the end of it and down a roof', () => {
  const rise = (from, at, keys = { y: 1 }) => { const g = fresh(), p = g.player; from(g, p); let y = null, top = 0; run(g, 200, (i) => { const j = y === null && at(p, i); if (j) y = p.pos.y; if (y !== null) top = Math.max(top, p.pos.y); return { look: g.facing || V(0, 0, -1), ...keys, jumpPressed: !!j }; }); return top - y; };
  const ran = rise((g, p) => { p.reset(V(0, 1.03, 170)); p.grounded = true; }, (p, i) => i === 50), slid = (v) => (g, p) => { p.reset(V(0, 3, 178)); p.vel.set(0, -6, -v); }, after = (n) => { let k = 0; return (p) => p.sliding && ++k === n; };
  for (const [v, n] of [[20, 3], [34, 12], [50, 30]]) { const up = rise(slid(v), after(n)); assert.ok(up > ran * 1.25 && up < ran * 1.6, `${v}: ${up}, not ${ran}`); }
  let k = 0; const down = rise((g) => upRoof(g, null, openRoofs(city)[0], 21), (p) => p.sliding && p.vel.y < -3 && ++k === 4, {}); assert.ok(down > ran * 1.25 && down < ran * 1.6, `down a roof ${down}`);
});

// Mike, 2026-12-26: "there should be like a reasonably quick minimum wall run speed", "generous amount of leeway", "a boost. Not quite as strong as a burst", "stop into the wall a little bit".
const at = (deg) => into.clone().multiplyScalar(Math.cos(deg * Math.PI / 180)).addScaledVector(w.along, Math.sin(deg * Math.PI / 180)), meet = (deg, v, vy = 0) => { const g = fresh(w.foot.clone().addScaledVector(w.out, 4).addScaledVector(w.along, -8).setY(12)); g.player.vel.copy(at(deg)).multiplyScalar(v).setY(vy); return g; };
test('A slow wall run is brought up to speed smoothly, a fast one gets less, and a very fast one nothing', () => {
  for (const v of [8.5, 10, 14, 22, 30]) { const g = beside(v, 3, { off: 1.2 }), p = g.player; let top = 0, jump = 0, last = null; run(g, 40, () => { if (p.wallRun) { if (last !== null) jump = Math.max(jump, p.speedXZ - last); last = p.speedXZ; top = Math.max(top, last); } return alongKeys; }); assert.ok(top >= R.least - 0.1 && top <= Math.max(R.least, v + R.boost) + 0.6, `${v} became ${top}`); if (v === 30) assert.ok(top < 31.5, String(top)); assert.ok(jump < 1, `jumped by ${jump}`); }
});
test('Coming in at an angle keeps your speed and turns it along the wall', () => { for (const a of [45, 60, 75]) { const g = meet(a, 22), p = g.player; let got = 0; run(g, 40, () => { if (p.wallRun && !got) got = p.speedXZ; return { y: 1, look: at(a) }; }); assert.ok(got > 20, `${a}: ${got}`); } });
test('Close to a wall with a key held along it, it draws you in, but never on your way off, far away or with no key', () => {
  const pass = (off, out, y) => { const g = beside(18, -out, { off, y: 9, rise: 3 }); return has(run(g, 50, () => ({ y, look: w.along })), 'wallrun'); };
  assert.ok(pass(1.7, 0, 1)); assert.ok(!pass(3, 0, 1)); assert.ok(!pass(1.7, 4, 1)); assert.ok(!pass(1.7, 0, 0));
});
test('Looking up to 45 degrees away from the wall keeps you running and still lets you jump, and further lets go', () => {
  const look = (deg) => { const g = beside(18, 3, { off: 1.2 }), p = g.player; run(g, 30, (i) => ({ y: 1, look: at(i < 15 ? 80 : 90 + deg) })); return g; };
  const near = look(45); assert.ok(near.player.wallRun); assert.ok(has(run(near, 2, () => ({ y: 1, look: at(135), jumpPressed: true })), 'walljump')); assert.ok(!look(65).player.wallRun);
});
// Mike, 2026-12-27: "get rid of the vertical mantle things and then just do like a front flip ... if you want to go onto the roof, you could just do your own thing with the grapple hook".
test('Off the top of a climb she flies on up in a front flip with all her speed, nothing pulls her onto the roof, and a slash, a hook or a dash ends the flip', () => {
  const up = (rise, y = 9, then = () => ({})) => { const g = fresh(w.foot.clone().addScaledVector(w.out, 4).setY(y)), p = g.player; p.vel.copy(into).multiplyScalar(14).setY(rise); let last = 0, came = 0, jump = 0, was = p.pos.clone(), flipped = 0, off = null; const log = run(g, 110, (i) => { if (p.wallRun) came = p.vel.y; if (p.flip) { flipped++; off ||= { y: p.vel.y, z: p.vel.dot(into), front: p.flip.front }; } jump = Math.max(jump, p.pos.distanceTo(was)); was = p.pos.clone(); return { y: p.flip || off ? 0 : 1, look: into, ...(p.flip ? then(p) : {}) }; }); return { log, came, flipped, off, jump }; };
  for (const [rise, y] of [[9, 9], [12, 9], [14, 14], [32, 12]]) { const { log, came, flipped, off, jump } = up(rise, y); assert.ok(has(log, 'wallflip') && !has(log, 'vault') && !has(log, 'slide'), `${rise}`); assert.ok(off.front && off.y > came - 2 && off.z < 3, JSON.stringify([came, off])); assert.ok(flipped >= 22 && jump < 0.8, `${flipped} ${jump}`); }
  for (const then of [() => ({ slash: true }), () => ({ hooks: [true] }), () => ({ jumpPressed: true })]) { const { flipped } = up(12, 9, then); assert.ok(flipped < 8, `${flipped}`); }
});
test('Flying straight into a wall you slam and hold on a moment, then drop, and Space gets you off it', () => {
  const slam = (keys, y = 0) => { const g = meet(0, 30), p = g.player; let held = 0; const log = run(g, 60, (i) => { if (p.slammed) held++; return { y, look: into, ...keys(p, i) }; }); return { p, log, held }; };
  for (const y of [0, 1]) { const { held, log, p } = slam(() => ({}), y); assert.ok(Math.abs(held / 50 - R.slam.time) < 0.1, String(held)); assert.equal(log.filter((e) => e.type === 'wallslam').length, 1); assert.ok(!p.slammed && p.vel.y < 0); }
  const flip = (after) => { let q = null; slam((p) => { if (p.flip && !q) q = { slam: p.flip.slam, v: p.speed }; return { jumpPressed: !!p.slammed && p.slammed.t > after }; }); return q; }, early = flip(0.2), late = flip(R.slam.time - 0.1); assert.ok(early.slam && late.slam && Math.abs(early.v - late.v) < 2, JSON.stringify([early, late])); // the big flip for as long as she holds on
  const off = (y) => slam((p) => ({ jumpPressed: !!p.slammed && p.slammed.t > 0.2 }), y).log.find((e) => e.type === 'walljump').kind; assert.equal(off(0), 'flip'); assert.equal(off(1), 'flip'); assert.equal(off(-1), 'flip');
});
test('The big flip gives back all the speed she came in with, and a burst’s surge that is soon gone', () => {
  for (const v of [18, 30, 60]) { const g = meet(0, v), p = g.player; let hit = p.speed, own = 0; for (let i = 0; i < 60 && !p.flip; i++) { if (!p.slammed) hit = p.speed; run(g, 1, () => ({ y: 0, look: into, jumpPressed: !!p.slammed })); } assert.ok(p.flip.slam); own = p.ownSpeed; assert.ok(Math.abs(own - Math.min(hit, 90)) < 1, `${v}: in at ${hit}, out at ${own}`); assert.ok(p.speed > own + 10); run(g, 12, () => ({ y: 0, look: into })); assert.ok(p.speed < own + 1 && p.flip, 'the surge is over, the flip goes on'); }
});
test('Drifting along a wall or steering along it, you run on along it instead of slamming', () => {
  const kind = (turn, keys, look = into) => { const g = meet(turn, 30), p = g.player, log = run(g, 40, () => ({ look, ...keys })); return has(log, 'wallslam') ? 'slam' : log.find((e) => e.type === 'wallrun')?.kind; };
  assert.equal(kind(0, { y: 1 }), 'slam'); assert.equal(kind(28, { y: 1 }), 'side'); assert.equal(kind(0, { y: 1, x: 1 }), 'side'); assert.equal(kind(0, { y: 1 }, at(45)), 'side');
});
test('Slow hits, hits at an angle, rising ones and ones on a cable never slam', () => {
  const slams = (g, keys) => has(run(g, 40, () => keys), 'wallslam'); assert.ok(!slams(meet(0, 12), upKeys)); assert.ok(!slams(meet(50, 30), { y: 1, look: at(50) })); assert.ok(!slams(meet(0, 22, 9), upKeys)); const { log } = reelInto(0, 0, {}); assert.ok(!has(log, 'wallslam'));
});
// Mike: "when you're into a wall head on bit a little down you should do that wall slide thing and be able to translate that into a wallrun", "wall sliding sideways builds speed with air movement".
test('Coming down into a wall you slide down it, a key along it builds up to a run, and Space flips you off or up', () => {
  const start = () => { const g = meet(0, 14, -9); return g; }, a = start(), p = a.player; let slid = 0, most = 0; run(a, 24, () => { if (p.wallSlide) { slid++; most = Math.max(most, p.wallSlide.speed); } return { look: into }; }); assert.ok(slid > 8 && most > 7 && p.wallSlide.speed < most - 1, `${slid} ${most}`);
  const log = run(a, 45, () => ({ x: 1, look: into })); assert.equal(log.find((e) => e.type === 'wallrun')?.kind, 'side'); assert.ok(p.speedXZ > 15, String(p.speedXZ));
  for (const [y, kind] of [[0, 'flip'], [1, 'hop']]) { const g = start(); run(g, 25, () => ({ look: into })); assert.ok(g.player.wallSlide); assert.equal(run(g, 2, () => ({ look: into, y, jumpPressed: true })).find((e) => e.type === 'walljump')?.kind, kind); }
  const off = start(); run(off, 25, () => ({ look: into })); run(off, 25, () => ({ look: into, y: -1 })); assert.ok(!off.player.wallSlide && off.player.pos.clone().sub(w.foot).dot(w.out) > 1);
});
test('A slam turns into a slide by itself', () => { const g = meet(0, 30); run(g, 65, () => ({ look: into })); assert.ok(g.player.wallSlide); });
test('Space just before you touch a wall jumps off it instead of bursting', () => {
  const g = meet(60, 24), p = g.player; let hit = null; const probe = meet(60, 24); run(probe, 40, (i) => { if (probe.player.wallRun && hit === null) hit = i; return { y: 1, look: at(60) }; });
  const log = run(g, 40, (i) => ({ y: 1, look: at(60), jumpPressed: i === hit - 4 })); assert.ok(has(log, 'walljump'), 'jumped'); assert.ok(!has(log, 'burst')); assert.ok(p.speedXZ > 22);
});
test('Leaning round the outside corner of a house, a run carries on along the next wall, and looking straight on you fly off', () => {
  const h = city.houses.filter((c) => c.kind === 'store').find((c) => c.w > 20 && c.y1 > 14), go = (lean) => { const n = h.az, d = h.ax, g = fresh(V(h.x, 0, h.z).addScaledVector(n, h.d / 2 + 0.7).addScaledVector(d, h.w / 2 - 12).setY(11)), p = g.player, look = dir(d.clone().addScaledVector(n, -lean)); p.vel.copy(d).multiplyScalar(22); let round = 0, slow = 99; run(g, 60, () => { if (p.wallRun && p.wallRun.n.dot(d) > 0.9) { round++; slow = Math.min(slow, p.speedXZ); } return { y: 1, look }; }); return { round, slow }; };
  for (const lean of [0.3, 0.6]) assert.equal(go(lean).round, 0, 'steering that would take her off that wall takes her straight on'); const r = go(1.4); assert.ok(r.round > 8, `round for ${r.round}`); assert.ok(r.slow > 15); assert.equal(go(-0.05).round, 0);
});
// Mike, 2026-12-31: "I remember we fixed the whole wall running around a wall thing, but it seems like the issue is back again." Holding a key toward the wall, or looking 40 degrees into it, was enough to take her round the end of it.
test('A wall run never goes round a corner by itself: not with a key held toward the wall, and not looking half into it', () => {
  const stores = city.houses.filter((c) => c.w > 12 && c.y1 > 12).slice(0, 5); let runs = 0, round = 0;
  for (const h of stores) for (const s of [1, -1]) for (const v of [26, 45]) for (const [y, x] of [[1, 0], [1, 1], [0, 1]]) for (const turn of [0, 20, 40]) {
    const along = h.ax.clone().multiplyScalar(s), n = h.az, g = fresh(V(h.x, 0, h.z).addScaledVector(n, h.d / 2 + 0.7).addScaledVector(along, h.w / 2 - 10).setY(Math.min(11, h.y1 - 4))), p = g.player, a = turn * Math.PI / 180, look = dir(along.clone().multiplyScalar(Math.cos(a)).addScaledVector(n, -Math.sin(a))), into = V(-look.z, 0, look.x).dot(n) < 0 ? 1 : -1; g.spawning = false; p.vel.copy(along).multiplyScalar(v); let was = 0, next = 0;
    run(g, 45, () => { if (p.wallRun) { if (p.wallRun.n.dot(n) > 0.9) was++; else if (was && p.wallRun.n.dot(along) > 0.7) next++; } return { y, x: x * into, look }; }); if (was > 2) { runs++; if (next > 2) round++; }
  } assert.ok(runs > 100, `${runs} runs`); assert.ok(round <= runs * 0.02, `${round} of ${runs} went round`);
});
test('Thrown at every kind of thing in town, you never rub against a wall in plain air', () => {
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647, kinds = {}; for (const c of city.world.convexes) (kinds[c.kind] ??= []).push(c);
  for (const [kind, list] of Object.entries(kinds)) if (!['yard', 'jetty'].includes(kind)) for (let n = 0; n < 6; n++) {
    const c = list[Math.floor(rand() * list.length)], a = rand() * 6.283, mid = c.min.clone().add(c.max).multiplyScalar(0.5), y = Math.max(2, c.min.y + (c.max.y - c.min.y) * rand() * 0.9), from = V(mid.x + Math.sin(a) * (Math.hypot(c.max.x - c.min.x, c.max.z - c.min.z) / 2 + 6), y, 0); from.z = mid.z + Math.cos(a) * (Math.hypot(c.max.x - c.min.x, c.max.z - c.min.z) / 2 + 6);
    let bad = RING.some(([x, z], i) => (from.x - x) * INWARD[i].x + (from.z - z) * INWARD[i].z < 0); /* outside the town */ city.world.collideSphere(from, 0.8, () => { bad = true; }); if (bad) continue;
    const g = fresh(from), p = g.player, aim = dir(mid.clone().sub(from).setY(0)); p.vel.copy(aim).multiplyScalar([10, 20, 32][n % 3]).setY(n % 2 ? -8 : 2); let rub = 0, most = 0;
    run(g, 60, () => { let on = false; if (!p.grounded && !p.wall && p.height > 1.7) for (const q of [-0.2, 0.35]) city.world.collideSphere(p.pos.clone().add(V(0, q, 0)), 0.35, (v) => { on ||= Math.abs(v.y) < 0.3; }); rub = on ? rub + 1 : 0; most = Math.max(most, rub); return { y: n % 3 ? 1 : 0, look: aim }; }); assert.ok(most < 9, `${kind}: ${most} steps`);
  }
});
// Mike: "when i try to backflip i end up just getting off the wall. need a bit more generosity there".
test('Space and pulling back flip her off the wall in either order, a moment apart, and never burst', () => {
  const into = w.out.clone().negate(), starts = { climb: [{ off: 3, y: 8 }, 15, 8, 22], slam: [{ off: 9, y: 9 }, 30, 5, 26], slide: [{ off: 4, y: 20 }, 8, -12, 30] };
  for (const [name, [{ off, y }, v, up, n]] of Object.entries(starts)) for (const gap of [-14, -8, -3, 0, 3, 8, 14]) {
    const g = fresh(w.foot.clone().addScaledVector(w.along, 14).addScaledVector(w.out, off).setY(y)), p = g.player; g.spawning = false; p.grounded = false; p.vel.copy(into).multiplyScalar(v).setY(up); p.lastVel.copy(p.vel);
    const log = run(g, n + 40, (i) => ({ look: into, y: i < n + Math.max(0, -gap) ? 1 : -1, jumpPressed: i === n + Math.max(0, gap) }));
    assert.ok(log.some((e) => e.type === 'walljump' && e.kind === 'flip'), `${name}, ${gap}`); assert.ok(!has(log, 'burst'), `${name}, ${gap} burst`);
  }
});

test('A run carries on along the next wall when that one stands a small step in or out, over a gap too', () => {
  const wall = (x, z0, z1) => prism({ kind: 'hall', x: x - 5, z: (z0 + z1) / 2, w: 10, d: Math.abs(z1 - z0), y1: 14, roof: 0.1, yaw: 0 });
  for (const step of [-1, -0.5, 0, 0.5, 1]) for (const gap of [0, 3]) {
    const g = fresh(V(0.8, 6, 30)), p = g.player; p.world.convexes = [wall(0, 34, 10), wall(step, 10 - gap, -20)]; p.vel.set(-2, 3, -26); p.lastVel.copy(p.vel); let off = 0, least = 99, ran = 0;
    for (let i = 0; i < 80; i++) { run(g, 1, () => ({ y: 1 })); least = Math.min(least, p.speedXZ); if (p.wallRun) ran++; off = p.pos.x; if (p.pos.z < 0) break; }
    assert.ok(p.pos.z < 0 && least > 18, `step ${step}, gap ${gap}: slowest ${least.toFixed(1)}`); assert.ok(p.wallRun && Math.abs(off - step - 0.5) < 0.2, `step ${step}, gap ${gap}: ends ${(off - step).toFixed(2)} from the wall`);
  }
});
test('A house corner she would only just clip never stops her, flying past or running, and straight into a wall still does', () => {
  const box = prism({ kind: 'hall', x: -5, z: 0, w: 10, d: 10, y1: 14, roof: 0.1 });
  for (const x of [-0.25, 0, 0.2, 0.3]) { const g = fresh(V(x, 6, 14)), p = g.player; p.world = new World([box]); p.vel.set(0, 3, -26); let least = 99; for (let i = 0; i < 40 && p.pos.z > -4; i++) { run(g, 1); least = Math.min(least, p.speedXZ); } assert.ok(least > 24, `${x} m past the corner: slowest ${least.toFixed(1)}`); }
  const g = fresh(V(-3, 6, 14)), p = g.player; p.world = new World([box]); p.vel.set(0, 3, -26); run(g, 40); assert.ok(p.pos.z > 5 && p.speedXZ < 5);
});
test('Hooked high up a wall she is flying at, she runs up it with most of her speed, key held or not, and never slams', () => {
  const wall = prism({ kind: 'hall', x: 0, z: -10, w: 100, d: 20, y1: 60, roof: 0.1 });
  for (const y of [0, 1]) for (const d of [10, 30, 45]) for (const v of [15, 30, 45]) for (const up of [10, 30]) {
    const g = fresh(V(0, 8, d + 0.5)), p = g.player, hook = V(0, 8 + up, 0); p.world = new World([wall]); p.vel.set(0, 2, -v); let least = 99, there = false;
    const log = run(g, 160, () => { if (p.pos.y > hook.y - 3) there = true; else if (!there) least = Math.min(least, p.speed); return { y, look: dir(hook.clone().sub(p.pos)), reel: true, stop: false, hooks: [true, false] }; });
    assert.ok(there && least > Math.min(v, 36) - 3, `from ${d} m at ${v}, hooked ${up} up, key ${y}: slowest ${least.toFixed(1)}`); assert.ok(!has(log, 'wallslam'));
  }
});
test('Hooked above something that sticks out of a wall, from under it, she gets out round its edge and on up', () => {
  const g = fresh(V(0, 6, 14)), p = g.player, hook = V(0, 34, 0); p.world = new World([prism({ kind: 'wall', x: 0, z: -10, w: 100, d: 20, y1: 60 }), prism({ kind: 'wall', x: 0, z: 1.4, w: 14, d: 2.8, y0: 17, y1: 21 })]); p.vel.set(0, 2, -15); let high = 0;
  run(g, 260, () => { high = Math.max(high, p.pos.y); return { look: dir(hook.clone().sub(p.pos)), reel: true, stop: false, hooks: [true, false] }; }); assert.ok(high > 30, `only ${high.toFixed(1)} m up`);
});
// Mike: "sometimes you wallrun around a tree or a corner or something accidentally for a moment and it sends you flying in a weird direction".
test('Clipping a trunk, a post or the corner of a house, she goes on the way she was, at the speed she had', () => {
  const trunk = (r, sides) => hull(Array.from({ length: sides }, (_, k) => [0, 14].map((y) => V(Math.cos(k / sides * 6.283) * r, y, Math.sin(k / sides * 6.283) * r))).flat(), { kind: 'pine' }), post = prism({ kind: 'pillar', x: 0, z: 0, yaw: 0.4, w: 1, d: 1, y1: 14 }), house = prism({ kind: 'hall', x: 0, z: 0, yaw: Math.PI / 4, w: 10, d: 10, y1: 14, roof: 0.1 });
  for (const [name, solid, offs] of [['a trunk', trunk(0.5, 7), [-0.85, -0.6, -0.45, 0.45, 0.6, 0.85]], ['a post', post, [-1, -0.7, -0.5, 0.5, 0.7, 1]], ['a house corner', house, [-7.2, -6.8, -6.2, 6.2, 6.8, 7.2]]]) for (const x of offs) for (const speed of [24, 34, 46]) {
    const g = fresh(V(x, 6, 16)), p = g.player; p.world = new World([solid]); p.vel.set(0, 4, -speed); for (let i = 0; i < 60 && p.pos.z > -12; i++) run(g, 1, () => ({ look: V(0, 0, -1), y: 1 }));
    const off = Math.abs(Math.atan2(p.vel.x, -p.vel.z)) * 180 / Math.PI; assert.ok(p.pos.z < -8 && off < 10, `${name}, ${x} m off its middle at ${speed} m/s: ${off.toFixed(0)} degrees off`); assert.ok(p.speedXZ > speed * 0.88, `${name}, ${x} m: ${speed} became ${p.speedXZ.toFixed(1)}`);
  }
});
test('A wall that goes on is still caught at every angle', () => {
  for (const a of [35, 50, 65, 75]) for (const speed of [20, 32, 45]) { const g = meet(a, speed); let on = 0; run(g, 45, () => { on += g.player.wallRun ? 1 : 0; return { look: at(a), y: 1 }; }); assert.ok(on > 12, `${a} degrees at ${speed}: ${on}`); }
});
test('Pressing back on a wall run brakes her along it, longer the faster she goes, and never turns her on the spot', () => {
  const side = w.along.clone(), go = (v, keys) => { const g = fresh(spot(-4, 14)), p = g.player; p.vel.copy(side).multiplyScalar(v).addScaledVector(into, 4).setY(4); let on = null, from = 0, far = 0, turn = 0, was = null, back = 0; run(g, 140, (i) => { if (p.wallRun && on === null && i > 10) { on = i; from = p.pos.clone(); } if (on !== null) { const s = p.vel.dot(side); if (s > 6) far = p.pos.clone().sub(from).dot(side); if (s < -6) back ||= i - on; if (was && !p.grounded && p.speed > 8 && was.length() > 8) turn = Math.max(turn, p.vel.angleTo(was) * 57.3); } was = p.vel.clone(); return on === null ? { look: side.clone(), y: 1 } : keys(i - on, side); }); return { far, turn, back, on }; };
  for (const v of [25, 60]) { const { far, turn, back, on } = go(v, () => ({ look: side.clone(), y: -1 })); assert.ok(on !== null && turn < 12, `${v}: ${turn.toFixed(0)} degrees in one step`); assert.ok(far > v * v / 100 && (!back || back > v), `${v}: ${far.toFixed(0)} m, back after ${back}`); }
  const glance = go(30, (i) => ({ look: i < 20 ? side.clone().negate() : side.clone(), y: 1 })); assert.ok(glance.far > 40 && !glance.back, 'a look back changes nothing');
});
