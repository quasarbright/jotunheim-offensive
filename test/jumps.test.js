// Mike: "like everything should be a punchy jump except regular ground run jump".
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sound } from '../src/sound.js';
import { readFileSync } from 'node:fs';
import { V, fresh, run, city } from './help.js';
import { plainWall } from '../src/wallrun.js';
import { PUNCH, RUNWALL as R, SLIDEJUMP, SCORE } from '../src/config.js';
import { gradeKill } from '../src/game.js';
import { openRoofs } from '../src/moves.js';
import { ChaseCamera } from '../src/camera.js';
import { rightOf } from '../src/math.js';

const w = plainWall(city), into = w.out.clone().negate();
const beside = (along, inward, { off = 2, y = 5, rise = 3 } = {}) => { const g = fresh(w.foot.clone().addScaledVector(w.along, -9).addScaledVector(w.out, off).setY(y)); g.player.vel.copy(w.along).multiplyScalar(along).addScaledVector(w.out, -inward).setY(rise); return g; };
// Holds `keys` until `when` is true, presses Space, and gives the jump and how her speed changed on that step.
const jump = (g, keys, when, after = keys, n = 160) => { const p = g.player; let was = null, pressed = false, out = null; for (let i = 0; i < n && !out; i++) { const now = !pressed && when(p, i); if (now) pressed = true; was = p.vel.clone(); const e = run(g, 1, () => ({ ...(pressed ? after : keys), jumpPressed: now })).find((x) => x.type === 'jump' || x.type === 'walljump'); if (e) out = { e, was, now: p.vel.clone(), p, g }; } return out; };
const up = { y: 1, look: into.clone() }, none = { look: into.clone() }, ground = V(0, 0, 0);
const slam = () => beside(0, 28, { off: 8, y: 9, rise: 3 }), slide = (v = 26) => { const g = beside(v, 0, { off: 6, y: 1.6, rise: -4 }); return g; }, along = { y: 1, look: w.along.clone() };
const JUMPS = {
  side: () => jump(beside(20, 4), along, (p) => p.wallRun && p.wallRun.t > 0.15),
  flip: () => jump(beside(0, 15, { off: 3, rise: 8 }), up, (p) => p.wallRun && p.wallRun.t > 0.2, none),
  leap: () => jump(beside(0, 15, { off: 3, rise: 8 }), up, (p) => p.wallRun && p.wallRun.t > 0.2),
  slam: () => jump(slam(), none, (p) => p.slammed && p.slammed.t > 0.2),
  slidedown: () => jump(slam(), none, (p) => p.wallSlide && p.wallSlide.t > 0.1),
  giant: () => { const g = fresh(V(1.1, 3, 70)), t = g.addGiant(V(0, 0, 60), 0); t.roam = () => {}; g.player.vel.set(0, 8, -24); const n = { look: V(0, 0, -1) }; return jump(g, { ...n, y: 1 }, (p) => p.wallRun && p.wallRun.t > 0.2, n); },
  hooked: () => { const g = beside(14, 1, { off: 1.3 }), at = w.foot.clone().addScaledVector(w.along, 14).setY(11), keys = { get look() { return at.clone().sub(g.player.pos).normalize(); }, hooks: [true], reel: true }; return jump(g, keys, (p) => p.skim && p.skim.t > 0.05); },
  rest: () => { const g = beside(0, 10, { off: 5, y: 4, rise: 5 }), at = w.foot.clone().setY(11), keys = { get look() { return g.player.rest ? into.clone() : at.clone().sub(g.player.pos).normalize(); }, hooks: [true], reel: true }; return jump(g, keys, (p, i) => p.perched && p.speed < 1 && i > 60, { ...up, hooks: [true] }); },
  slide: () => jump(slide(), along, (p) => p.sliding),
  slideback: () => jump(slide(), { look: w.along.clone().negate() }, (p) => p.sliding),
  roof: () => { const h = openRoofs(city)[0], g = fresh(V(h.x, h.y1 + h.roof + 3, h.z)); const d = h.az.clone().negate(); g.player.pos.addScaledVector(d, 1); g.player.vel.copy(d).multiplyScalar(24).setY(-9); return jump(g, { look: d }, (p) => p.sliding); },
};
test('Every jump but the plain one off the ground is a punchy jump, with all its speed on the first step', () => {
  for (const [name, go] of Object.entries(JUMPS)) { const j = go(); assert.ok(j, `${name} never jumped`); assert.equal(j.e.punch, PUNCH[j.e.how], name); assert.ok(j.e.punch >= 0.5 && j.e.dir && j.e.n, name); const gain = j.now.clone().sub(j.was).length(); assert.ok(gain > 8, `${name}: only ${gain.toFixed(1)} m/s`); }
  assert.deepEqual(Object.values(JUMPS).map((go) => go().e.how), ['side', 'flip', 'leap', 'slam', 'flip', 'flip', 'side', 'hop', 'slide', 'slide', 'slide']);
  for (const y of [0, 1]) { const g = fresh(V(0, 1.03, 180)), j = jump(g, { y }, (p, i) => i === 40); assert.ok(j); assert.equal(j.e.punch, undefined); }
});
test('The camera takes every punchy jump the same way: left behind and opened up, as hard as the jump is', () => {
  for (const f of ['main', 'gym']) { const s = readFileSync(new URL(`../src/${f}.js`, import.meta.url), 'utf8'); assert.match(s, /if \(e\.punch && !calm(\(\))?\) chase\.leap\(e\.dir, e\.punch\)/); assert.doesNotMatch(s, /=== 'walljump' &&/); }
  const c = new ChaseCamera(city.world); c.reset(V(0, 30, 180)); c.leap(V(0, 0, -1), 0.5); assert.ok(Math.abs(c.spring.v.z - 0.5) < 1e-9 && c.spring.wide === 0.5 && c.shake === 0.5);
});
test('Off a slam the flip is the strongest jump there is, and the leap up a wall stays near it', () => {
  const s = JUMPS.slam(), f = JUMPS.flip(); assert.ok(s.p.flip.slam); const out = (j) => j.now.dot(w.out); assert.ok(out(s) > out(f) + 3); assert.ok(s.now.y > f.now.y);
  const far = (j, keys) => { let m = 0; for (let i = 0; i < 60 && !(i > 3 && (j.p.wallRun || j.p.grounded)); i++) { run(j.g, 1, () => keys); m = Math.max(m, j.p.pos.clone().sub(w.foot).dot(w.out)); } return m; }, l = JUMPS.leap(), m = far(l, up); assert.ok(m > 1.7 && m < 2.8, String(m)); assert.ok(l.p.wallRun && l.p.vel.y > 8, `back on it at ${l.p.vel.y}`); assert.ok(far(f, none) > m * 2);
});
test('She holds on for most of a second after a slam, less after a grazing one, and Space, a slash or a burst gets her out of it at once', () => {
  const hold = (keys = () => none) => { const g = slam(), p = g.player; let n = 0, since = 0; run(g, 100, () => { if (p.slammed) { n++; since++; } return p.slammed ? keys(p, since) : none; }); return n / 50; };
  assert.ok(hold() > 0.6, String(hold())); for (const k of [{ jumpPressed: true }, { slash: true }, { vertical: 1 }]) assert.ok(hold((p, n) => (n >= 10 && n < 14 ? { ...none, ...k } : none)) < (k.slash ? 0.55 : 0.45), /* a slash winds up first */ JSON.stringify(k));
  assert.ok(hold((p, n) => (n >= 10 ? { ...none, slash: true } : none)) > 0.6, 'and a slash still held only charges: the swing is what lets go');
});
test('Sliding and jumping over and over never gets you going faster than the hooks', () => {
  const g = slide(24), p = g.player; let top = 0; const log = run(g, 900, () => { top = Math.max(top, p.speedXZ); return { ...along, look: V(-p.pos.x * 0.02, 0, 0).add(p.vel.clone().setY(0).normalize()).normalize(), jumpPressed: p.sliding }; }); assert.ok(log.filter((e) => e.type === 'jump').length > 2); assert.ok(top < 24 + SLIDEJUMP.speed + 2, String(top));
});
test('For as long as she holds on after a slam a jump is the big flip, and the hint comes once she lets go', () => {
  const go = (at) => { const g = slam(), p = g.player; let t = null; const log = run(g, 90, () => { if (p.slammed && t === null) t = 0; else if (t !== null) t++; return { ...none, jumpPressed: t === at }; }); return { log, how: (log.find((e) => e.type === 'walljump') || {}).how }; };
  for (const at of [0, 5, 16, 34, 41, 48]) assert.equal(go(at).how, 'slam', `${at} steps in`);
  const quiet = go(-1).log, on = quiet.find((e) => e.type === 'wallslam'), off = quiet.find((e) => e.type === 'slamlate'); assert.ok(on && off && !off.used); const n = off.i - on.i; assert.equal(go(n - 1).how, 'slam'); assert.ok(go(5).log.some((e) => e.type === 'slamlate' && e.used));
});
test('Early in a slam Space is the big flip with forward held too', () => { for (const keys of [none, up]) assert.equal(jump(slam(), keys, (p) => p.slammed && p.slammed.t > 0.1).e.how, 'slam'); });
test('Every punchy jump makes its sound', () => {
  for (const [name, go] of Object.entries(JUMPS)) { let heard = 0; const s = Object.assign(Object.create(Sound.prototype), { ctx: {}, shove: () => heard++, puff() {}, tone() {}, clip() {} }), { e, p } = go(); s.play(e, p || { pos: V(), wallNormal: null }); assert.equal(heard, 1, name); }
});
test('After a hard landing on the ground a jump is the big flip too, and a soft one has none', () => {
  const go = (at, fall = 32, keys = none) => { const g = fresh(V(0, 6, 95)), p = g.player; p.vel.set(0, -fall, -4); let t = null, now = null; const log = run(g, 90, () => { if (p.landing && t === null) t = 0; else if (t !== null) t++; const b = { ...keys, look: V(0, 0, -1), jumpPressed: t !== null && t === at }; return b; }, (i) => { if (!now && t !== null && t === at) now = p.vel.clone(); }); return { log, p, now, how: log.find((e) => e.type === 'walljump' || e.type === 'jump') }; };
  for (const at of [1, 8, 16]) for (const fall of [26, 45]) { const r = go(at, fall); assert.equal(r.how?.how, 'slam', `${at} steps in at ${fall}: ${JSON.stringify(r.how)}`); }
  for (const at of [40, 52]) assert.equal(go(at).how?.how, 'slam', `${at} steps in`); assert.ok(!go(5, 12).log.some((e) => e.type === 'slamlate'), 'a soft landing has no Super Jump');
  const quiet = go(-1).log; assert.equal(quiet.find((e) => e.type === 'slamlate').used, false);
});
test('Turned away from the wall the big flip goes where she looks, with as much speed however late it is in the window', () => {
  const go = (at, look) => { const g = slam(), p = g.player; let t = null, hit = 0, v = null; run(g, 90, () => { if (!p.slammed && t === null) hit = p.speed; if (p.slammed && t === null) t = 0; else if (t !== null) t++; if (p.flip && !v) v = p.vel.clone(); return { y: 1, look: t === null ? into.clone() : look.clone(), jumpPressed: t === at }; }); return { v, hit }; };
  const early = go(3, w.out).v.length(); for (const [side, y] of [[0, 0.3], [0.8, 0.5], [-1.2, 0.3]]) for (const at of [3, 10, 18]) { const look = w.out.clone().addScaledVector(w.along, side).setY(y).normalize(), { v } = go(at, look); assert.ok(v.angleTo(look) < 0.16, /* a little over it, as she falls on the way there */ `${side} ${at}: ${(v.angleTo(look) * 57.3).toFixed(0)} degrees off`); assert.ok(Math.abs(v.length() - early) < 1.5, `${at}: ${v.length()} against ${early}`); }
});
test('However fast she slams into a wall she sticks to it, and the big flip gives all that speed back', () => {
  for (const v of [30, 50, 70, 88]) { const g = beside(0, v, { off: 14, y: 14, rise: 2 }), p = g.player; let hit = 0, own = 0; run(g, 70, () => { if (!p.slammed && !p.flip && !own) hit = p.speed; if (p.flip && !own) own = p.ownSpeed; return { look: p.slammed ? w.out.clone() : into.clone(), jumpPressed: !!p.slammed && p.slammed.t > 0.3 }; }); assert.ok(Math.abs(own - hit) < 2.5, `${v}: in at ${hit}, out at ${own}`); }
});
test('Almost straight off the ground the blue jump is a spin, and any other way it is a flip', async () => {
  const { Player } = await import('../src/player.js'), { V } = await import('../src/math.js');
  for (const [look, keys, spin] of [[V(0, 1, 0.2), [0, 0], true], [V(0, 1, 0.2), [0, -1], false], [V(0, 1, 0.2), [1, 0], false], [V(0, 0, 1), [0, 1], false]]) {
    const p = Object.create(Player.prototype); Object.assign(p, { pos: V(), world: { giants: [], raycast: () => null }, input: { look: look.normalize(), x: keys[0], y: keys[1] }, landing: { speed: 25 }, vel: V(), time: 0, after: {}, emit() {}, punchy() {} }); p.groundFlip(); assert.equal(p.flip.spin, spin, `${look.toArray()} ${keys}`); assert.ok(p.flip.time > 0.9);
  }
});
// Mike: "have a bonus for a slide kill where you slide jump and then kill with nothing else", "similar for walljump", "probably want that higher score than dashes", "extra for off a ramp or a rooftop. call it stunt jump".
test('A jump out of a slide or off a wall carries her into a kill for more than a dash, until she does anything else', () => {
  for (const [name, want] of [['slide', 'slide'], ['side', 'wall'], ['flip', 'wall'], ['leap', 'wall'], ['slam', 'jump'], ['giant', null]]) { const { p } = JUMPS[name](); assert.equal(p.after.by, want, name); if (want === 'slide') assert.equal(p.after.stunt, false); }
  const { move, stunt } = SCORE; for (const k of ['dash', 'jump']) for (const mine of ['slide', 'wall']) assert.ok(move[mine] > move[k]);
  const pay = (o) => gradeKill({ speed: 40, ...o }), plain = pay({}).points; assert.equal(pay({ move: 'slide' }).points - plain, move.slide); const S = pay({ move: 'slide', stunt: true }); assert.equal(S.points - plain, move.slide + stunt.points); assert.equal(S.bonuses.stunt, stunt.points); assert.equal(pay({ move: 'wall', stunt: true }).points - plain, move.wall);
});
test('A hook, a dash, the ground or a wall after the jump takes the Slide Jump and the Wall Jump away', () => {
  const go = (o) => { const g = fresh(V(0, 60, 150)), p = g.player; run(g, 1, () => ({})); p.height = 1; p.carry('slide'); assert.equal(p.after.by, 'slide'); assert.equal(p.after.stunt, true, 'high up'); run(g, 4, (i) => o(p, i)); return p.after.by; };
  assert.equal(go(() => ({})), 'slide'); assert.equal(go((p, i) => ({ taps: i === 0 || i === 2 ? ['a'] : i === 1 ? ['A'] : [] })), 'dash'); for (const k of ['grounded', 'wallRun', 'wallSlide', 'slammed']) { const { player: p } = fresh(V(0, 60, 150)); p.carry('wall'); p[k] = true; p.tickMoves(); assert.equal(p.after.by, null, k); } const { player: p } = fresh(V(0, 60, 150)); p.carry('wall'); p.hooks[0].state = 'attached'; p.tickMoves(); assert.equal(p.after.by, null);
});
test('A jump out of a slide on a slope or a roof is a Stunt Jump', () => {
  const g = fresh(V(0, 60, 150)), p = g.player; for (const [height, sloped, y, want] of [[1, false, 1, false], [1, true, 1, true], [1, false, 9, true], [9, false, 10, false]]) { p.pos.y = y; p.height = height; p.sloped = sloped; p.slideJump(); assert.equal(p.after.stunt, want, `${height} ${sloped} ${y}`); }
});
test('A phone can ask what its Up button would do before the first step of a run', () => { const p = fresh(V(0, 30, 60)).player; assert.equal(p.input ?? null, null); assert.equal(typeof !!p.wouldJump, 'boolean'); assert.equal(typeof !!p.dropping, 'boolean'); });
