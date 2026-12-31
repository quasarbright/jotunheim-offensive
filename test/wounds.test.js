import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, run, charge, has, pass } from './help.js';
import { GIANT, HEAD, TICK, WATCH } from '../src/config.js';
import { cutsNow } from '../src/game.js';
import { trunk } from '../src/giant.js';

// Holds you still at a spot beside or in front of a giant's mouth, wherever the mouth goes at first.
const hang = (dx, dy, dz, alert = 0) => { const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), p = g.player; t.alert = alert; const m = t.point('mouth').clone(); p.reset(m.add(V(dx, dy, dz))); const at = p.pos.clone(), log = []; for (let i = 0; i < 120 && !g.over && !p.grabbed; i++) { p.pos.copy(at); p.vel.set(0, 0, 0); log.push(...run(g, 1).map((e) => ({ ...e, time: i / 50 }))); } return { g, t, log }; };
test('Hanging near a giant’s mouth gets you bitten, even before it has noticed you', () => { for (const [x, y, z] of [[0, 0, -1.5], [0, 0, -2.5], [1.2, 0, -1.8], [-1.2, 0.5, -1.8], [0, -1.2, -1.6], [0, 1, -1.6]]) { const { g, log } = hang(x, y, z); assert.equal(log.find((e) => e.type === 'attack')?.kind, 'bite', `${x},${y},${z}`); assert.equal(g.over?.how, 'eaten', `not bitten at ${x},${y},${z}`); } });
test('A bite gives half a second of warning', () => { const { log } = hang(0, 0, -1.8); assert.ok(log.find((e) => e.type === 'dead') && g0(log) >= 0.5, String(g0(log))); });
const g0 = (log) => { let n = 0, a = -1; for (const e of log) if (e.type === 'attack') a = e.time; for (const e of log) if (e.type === 'dead') n = e.time; return n - a; };
test('Coming at the neck from behind never sets off a bite', () => { for (const speed of [22, 30, 40, 55]) for (const dx of [-1.4, 0, 1.4]) { const { log } = pass({ speed, dx }); const kill = log.findIndex((e) => e.type === 'kill'); assert.ok(kill >= 0, `${speed}`); assert.ok(!log.slice(0, kill).some((e) => e.type === 'attack' && e.kind === 'bite'), `bitten at ${speed}`); } });

// Flies at a part of the face from the front, or the leg from behind, and lets go of slash just before.
const cut = (part, { speed = 28, frames = 4, prep = () => {} } = {}) => { const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), p = g.player, s = part === 'eyes' ? -1 : 1; prep(t); t.alert = 0; const at = t.point(part).clone(), time = 14 / speed; p.reset(at.clone().add(V(0, 0, s * 14))); p.vel.set(0, 6.5 * time, -s * speed); g.events.length = 0; let held = true; const log = run(g, 60, () => { held = held && p.pos.distanceTo(t.point(part)) - 1.5 > speed * frames / 60; return { slash: held, look: V(0, 0, -s) }; }); return { g, t, log }; };
test('Cutting the eyes blinds a giant, and it sees again later', () => {
  const { g, t, log } = cut('eyes'); assert.ok(has(log, 'eyes')); assert.ok(t.blind > 0 && !t.dead); g.player.reset(V(0, 60, 200)); const seen = new Set(); let swings = 0;
  for (let i = 0; i < 50 * 12; i++) { g.player.pos.set(0, 60, 200); seen.add(t.state); for (const e of run(g, 1)) if (e.kind === 'swipe') swings++; if (t.blind > GIANT.flail) assert.equal(t.activeHand, null); }
  for (const s of ['clutch', 'flail', 'idle']) assert.ok(seen.has(s), s); assert.ok(swings >= 2, `${swings} swings`); assert.equal(t.blind, 0); assert.ok(!t.aggro);
});
test('A second eye cut doesn’t start the wait again', () => { const g = fresh(), t = g.addGiant(V(0, 0, 85), 0); assert.ok(t.hurtEyes()); run(g, 50); const left = t.blind; assert.equal(t.hurtEyes(), false); assert.equal(t.blind, left); });
test('An eye cut stops a bite', () => { const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), p = g.player; p.reset(t.point('mouth').clone().add(V(0, 0, -1.8))); run(g, 5); assert.equal(t.attack?.kind, 'bite'); t.hurtEyes(); for (let i = 0; i < 40; i++) { p.pos.copy(t.point('mouth')).add(V(0, 0, -1)); run(g, 1); } assert.ok(!g.over); });
test('Cutting the back of the heel or low calf brings it down on its knee', () => { for (const part of ['calfL', 'calfR', 'kneeR']) { const { t, log, g } = cut(part, { speed: 25 }); assert.ok(has(log, 'knee'), part); assert.ok(t.down); run(g, 60); assert.equal(['kneel', 'attack', 'eat'].includes(t.state), true, t.state); } });
test('A downed giant stays down while blind, and a blind one falls without getting its sight back', () => {
  for (const first of ['Knee', 'Eyes']) { const g = fresh(V(0, 60, 200)), t = g.addGiant(V(0, 0, 85), 0); if (first === 'Knee') { t.hurtKnee('L'); run(g, 80); t.hurtEyes(); } else { t.hurtEyes(); run(g, 80); t.hurtKnee('L'); } const at = t.pos.clone(); run(g, 75); assert.equal(t.state, 'flail', first); assert.ok(t.down); run(g, 100); assert.ok(t.pos.distanceTo(at) < 1.5); for (let i = 0; i < 50 * 40; i++) { g.player.pos.set(0, 60, 200); run(g, 1); } assert.ok(!t.down && t.blind === 0 && t.injured.knee === 0); }
});
test('With both hands cut it can’t grab, blind or not', () => { for (const blind of [false, true]) { const g = fresh(V(0, 1.03, 79)), t = g.addGiant(V(0, 0, 85), 0); t.alert = 100; t.hurtHand('L'); t.hurtHand('R'); if (blind) t.hurtEyes(); for (let i = 0; i < 400; i++) { assert.equal(t.activeHand, null); run(g, 1); if (g.over) break; } assert.ok(!g.player.grabbed); } });
test('Hurting the giant that holds you makes it drop you', () => { for (const how of ['hurtEyes', 'hurtKnee', 'hurtHand']) { const g = fresh(V(0, 1.03, 78)), t = g.addGiant(V(0, 0, 85), 0), p = g.player; for (let i = 0; i < 600 && !p.grabbed; i++) run(g, 1); assert.ok(p.grabbed); t[how](p.grabbed.side); run(g, 2); assert.ok(!p.grabbed, how); assert.ok(!g.over); } });
test('Slashing just as the hand arrives cuts it, but mashing slash doesn’t', () => {
  const stand = (how) => { let cuts = 0, grabs = 0; for (let k = 0; k < 8; k++) { const g = fresh(V(0, 9 + k * 0.4, 78)), t = g.addGiant(V(0, 0, 85), 0), p = g.player; t.alert = 100; for (let i = 0; i < 200; i++) { p.pos.y = 9 + k * 0.4; p.pos.x = 0; p.pos.z = 78; p.vel.set(0, 0, 0); const h = t.activeHand, near = h && p.pos.distanceTo(t.hand(h)) < 3; const log = run(g, 1, () => ({ slashTap: how(i, near), look: V(0, 0, 1) })); if (has(log, 'evade')) { cuts++; assert.ok(t.injured.L > 0 || t.injured.R > 0); break; } if (p.grabbed || g.over) { grabs++; break; } } } return { cuts, grabs }; };
  let done = false; const timed = stand((i, near) => near && !done), mashed = stand((i) => i % 5 === 0); assert.ok(timed.cuts >= 5, JSON.stringify(timed)); assert.ok(mashed.cuts <= 1, JSON.stringify(mashed));
});
test('A blind giant’s swings are dangerous but not aimed, and only a swinging hand catches', () => {
  let caught = 0, n = 0; for (const y of [4, 7, 13]) for (let s = 0; s < 16; s++) { n++; const g = fresh(V((s % 5) - 2, y, 79)), t = g.addGiant(V(0, 0, 85), 0), p = g.player, at = p.pos.clone(); for (let k = 0; k < s * 3; k++) t.rand(); t.hurtEyes(); for (let i = 0; i < 400; i++) { p.pos.copy(at); p.vel.set(0, 0, 0); const w = t.swipe; run(g, 1); if (t.blind <= 0) break; assert.ok(!p.grabbed); if (p.stun) { caught++; assert.ok(w && w.t > GIANT.swipeBack - 0.03, 'no swing'); break; } } }
  assert.ok(caught > n * 0.35 && caught < n, `${caught} of ${n}`);
});

test('A giant bites you when you fly straight at its face, and waits to do it', () => {
  for (const speed of [15, 25, 35]) for (const x of [-0.8, 0, 0.8]) { const g = fresh(), t = g.addGiant(V(0, 0, 85), Math.PI), p = g.player; t.alert = 100; t.roam = ((was) => function (pl, o, dt) { if (!this.tryBite(pl)) { this.notice(pl, dt); this.tryAttack(pl); } })(); const m = t.point('mouth').clone(); p.reset(V(m.x + x, m.y, m.z + speed * 1.5)); const kinds = []; for (let i = 0; i < 100 && !g.over; i++) { p.vel.set(0, 0.26, -speed); for (const e of run(g, 1)) if (e.type === 'attack') kinds.push(e.kind); } assert.equal(g.over?.how, 'eaten', `${speed} m/s, ${x}`); assert.deepEqual(kinds, ['bite']); }
});
// The other arm gets carried along when the body turns into a swing, so it isn't still, only much slower.
test('A blind giant’s hand moves fast only when the swing can catch you, and never swings behind its back', () => {
  let idle = 0, live = 0, n = 0, hands = 0, behind = 0; for (let s = 0; s < 12; s++) { const g = fresh(V(0, 60, 200)), t = g.addGiant(V(0, 0, 85), 0); for (let k = 0; k < s * 3; k++) t.rand(); t.hurtEyes(); const was = {}; for (let i = 0; i < 400; i++) { g.player.pos.set(0, 60, 200); run(g, 1); if (t.state !== 'flail') continue; for (const k of ['L', 'R']) { const h = t.in(t.hand(k)), v = was[k] ? h.distanceTo(was[k]) * 50 : 0; was[k] = h; if (t.liveHands.includes(k)) live = Math.max(live, v); else if (!t.swipe || !t.swipe.both && t.swipe.side !== k) { n++; if (v > 26) idle++; } hands++; if (trunk(t.pose).in(t.pose['hand' + k]).z > 0.8 || t.pose['hand' + k].z - t.local['shoulder' + k].z > 1.2) behind++; } } }
  assert.ok(live > 25, `${live}`); assert.ok(idle / n < 0.06, `${idle} of ${n}`); assert.ok(behind / hands < 0.02, `behind its back ${behind} of ${hands}`); // it was a third of the time once, up to 7.5 m behind
});
// Flies at 34 m/s past a giant's `part`, `turn` degrees round from straight behind (180 is into its face), at several offsets and moments of letting go.
const passes = (part, turn, ups = [-0.8, 0, 1.2], sides = [-1.8, -0.9, 0, 0.9, 1.8], light = false) => { const got = []; for (const dx of sides) for (const dy of ups) for (const lead of [0.18, 0.08, 0, -0.1]) {
  const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), p = g.player, a = turn * Math.PI / 180, d = V(-Math.sin(a), 0, -Math.cos(a)), at = t.point(part).clone().addScaledVector(V(-d.z, 0, d.x), dx), time = 14 / 34; let d2 = d; t.roam = () => {}; t.alert = 0; at.y += dy;
  p.reset(at.clone().addScaledVector(d, -14)); p.vel.copy(d).multiplyScalar(34).setY(6.5 * time); g.events.length = 0; if (!light) charge(p); got.push((run(g, 60, (i) => ({ slash: (i + 1) * 0.02 < time - lead && (!light || (i + 1) * 0.02 > time - lead - 0.34), look: p.pos.distanceTo(t.point(part, p.pos)) > 3 ? (d2 = t.point(part, p.pos).sub(p.pos).normalize()) : d2 })).find((e) => ['kill', 'eyes', 'miss'].includes(e.type)) || {}).type); } return got; };
const share = (got, type) => got.filter((x) => x === type).length / got.length;
test('Aimed at the eyes, a light slice only ever takes the eyes', () => { for (const turn of [120, 150, 180]) { const got = passes('eyes', turn, [0, 0.4], [-0.3, 0, 0.3], true); assert.equal(share(got, 'kill'), 0, `from ${turn}`); assert.ok(share(got, 'eyes') > 0.6, `${turn}: ${share(got, 'eyes')}`); } });
test('Aimed at the neck, a slice kills from any side', () => { for (const turn of [0, 30, 60, 90, 120, 150, 180]) { const got = passes('neckSpot', turn, [-0.8, 0], [-0.4, 0, 0.4]); assert.ok(share(got, 'kill') > 0.95, `from ${turn}: ${got}`); } });
// Flies at the front of the neck at a steady speed, and lets go when the ring is red. `dodge` bursts sideways once it opens its mouth.
const throat = (speed, { h = 0, alert = 100, prep = () => {}, aim = 'neckSpot', dodge = false, model = 0, light = false, full = false } = {}) => {
  const g = fresh(V(0, 60, -150)), t = g.addGiant(V(0, 0, 85), 0), p = g.player, at = () => t.point(aim, p.pos); for (let i = 0; i < model; i++) t.rand(); t.alert = alert; if (!alert) t.roam = () => {}; prep(t); p.reset(at().add(V(0, h, -30))); if (full) charge(p); g.events.length = 0; let go = false, ring = null, bit = -1;
  for (let i = 0; i < 200; i++) { const away = dodge && bit >= 0 && i > bit + 8, look = at().sub(p.pos).normalize(); if (!away) p.vel.copy(look).multiplyScalar(speed); if (!away && !go && i > 5 && p.slashTarget && cutsNow(p.slashTarget, p)) { go = true; ring = p.slashTarget.part; }
    const log = run(g, 1, () => ({ look, slash: !go && !away && (!light || at().distanceTo(p.pos) < speed * 0.42 + 1.5), taps: away && i === bit + 9 ? ['d'] : away && i === bit + 10 ? ['D'] : away && i === bit + 11 ? ['d'] : [] })); if (bit < 0 && log.some((e) => e.kind === 'bite')) bit = i; const e = log.find((x) => ['kill', 'eyes', 'dead'].includes(x.type)); if (e) return { end: e.type, how: g.over?.how, ring }; }
  return { end: 'none' };
};
test('In front of the face the ring says which one you’ll cut, at any height and speed, on any giant', () => { for (const model of [0, 1, 2, 3, 4, 5]) for (const speed of [12, 24, 36, 50]) for (const h of [-8, -3, 0, 4, 10]) for (const [aim, light, ring, end] of [['neckSpot', false, 'neckSpot', 'kill'], ['eyes', false, 'neckSpot', 'kill'], ['eyes', true, 'eyes', 'eyes']]) { const r = throat(speed, { h, aim, alert: 0, model, light, full: !light }); assert.equal(r.end, end, `${aim} ${speed} ${h} ${light}`); assert.equal(r.ring, ring); } });
// Mike: "full charge going for the neck sounds reasonable", "unless you wouldn't hit the neck, you would only hit the eyes. Like, if the neck was not hittable from where you are".
test('A full charge from the front takes the neck wherever the crosshair is, the eyes when only they can be hit, and never the eyes from under a skull', () => {
  let eyes = 0; for (const v of [20, 40, 70]) for (const look of ['eyes', 'neckSpot']) for (const up of [-1, 0, 1, 2, 3, 4]) for (const early of [0.05, 0.16, 0.28]) {
    const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), p = g.player, T = 0.5, at = t.point('eyes').add(V(0, up, 0)); t.roam = () => {}; t.alert = 0; p.reset(at.add(V(0, 0, -v * T))); p.vel.set(0, 6.5 * T, v); g.events.length = 0; charge(p); let mark = null, l = null, end = null;
    for (let i = 0; i < 60 && !end; i++) { const e = t.point(look, p.pos); if (!l || e.distanceTo(p.pos) > 2) l = e.sub(p.pos).normalize(); const go = i * 0.02 >= T - early; if (go) mark ??= p.slashTarget?.part; end = run(g, 1, () => ({ slash: !go, look: l })).find((x) => ['kill', 'eyes'].includes(x.type))?.type; }
    const say = `${v} m/s at the ${look}, ${up} up, ${early} early: ${mark} then ${end}`; if (up <= 1) assert.equal(end, 'kill', say); if (end === 'eyes') { eyes++; assert.equal(mark, 'eyes', say); }
  }
  assert.ok(eyes > 3, `${eyes}`);
});
test('A giant that has noticed you bites when you go for the front of its neck, unless you’re very fast', () => { for (const speed of [12, 20, 28, 36]) assert.equal(throat(speed).how, 'eaten', `${speed}`); assert.equal(throat(48).end, 'kill'); });
test('A giant that hasn’t noticed you feels you right in front of its throat too, if you’re slow', () => { for (const speed of [12, 16]) assert.equal(throat(speed, { prep: (t) => { t.notice = () => {}; t.alert = 0; } }).how, 'eaten', `${speed}`); assert.equal(throat(36, { prep: (t) => { t.notice = () => {}; t.alert = 0; } }).end, 'kill'); });
test('A giant that can’t see doesn’t bite you there', () => { for (const speed of [12, 28, 36]) assert.equal(throat(speed, { prep: (t) => t.hurtEyes() }).end, 'kill', `blind ${speed}`); });
test('A burst to the side gets you out of that bite', () => { for (const speed of [16, 24, 32]) assert.notEqual(throat(speed, { dodge: true }).how, 'eaten', `${speed}`); });

// Mike's friend cut everything off a giant, and the game stopped when the eyes went.
test('Cutting a giant in any order never breaks the game, in the middle of a bite, a grab or a strike too', () => {
  const orders = (a) => (a.length < 2 ? [a] : a.flatMap((x, i) => orders([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r]))), all = [...orders(['L', 'R', 'both', 'eyes']), ...orders(['L', 'heelL', 'heelR', 'eyes']), ...orders(['chip', 'both', 'eyes'])];
  const cut = { L: (t) => t.hurtHand('L'), R: (t) => t.hurtHand('R'), both: (t) => t.hurtKnee('both'), heelL: (t) => t.hurtKnee('L'), heelR: (t) => t.hurtKnee('R'), eyes: (t) => t.hurtEyes(), chip: (t, p) => t.chip(p.pos) };
  for (const during of ['nothing', 'bite', 'grab', 'back', 'eat']) for (const order of all) {
    const g = fresh(V(0, 40, 90)), t = g.addGiant(V(0, 0, 0), 0), p = g.player;
    order.forEach((c, k) => { if (k) run(g, 12); if (during === 'eat') { if (!t.injured.L && !t.down) { p.grab({ giant: t, side: 'L' }); t.hold(p, 'L'); } } else if (during !== 'nothing') { t.attack = { kind: during, side: 'L', aim: V(0, 10, -3), hit: false, kneeling: t.down }; t.go('attack'); } cut[c](t, p); run(g, 3); assert.ok(t.attack || t.state !== 'attack', `${during}: ${order}`); });
  }
});
test('It eats you if you do nothing, however often you got out of its hand before', () => {
  const g = fresh(V(0, 40, 0)), t = g.addGiant(V(0, 0, 0), 0), p = g.player, grab = () => { t.injured.L = 0; t.severed.L = false; p.grab({ giant: t, side: 'L' }); g.grabTime = g.struggle = 0; t.hold(p, 'L'); };
  for (let n = 0; n < 4; n++) { grab(); for (let i = 0; i < 400 && p.grabbed; i++) run(g, 1, () => ({ slashTap: i % 2 === 0 })); assert.ok(!p.grabbed && !g.over, `out ${n}`); p.reset(V(0, 300, 200)); run(g, 20); }
  grab(); const log = run(g, 260); assert.ok(!has(log, 'freed')); assert.equal(g.over && g.over.how, 'eaten');
});
// Mike: "when you're in his line of sight and heading towards him".
test('It opens its mouth when you fly at its face, not when you fly past, and its head only turns so fast', () => {
  const go = (x, vel) => { const g = fresh(V(x, 14.2, 30)), t = g.addGiant(V(0, 0, 70), 0), p = g.player; t.alert = 100; t.roam = () => {}; let open = 0, turn = 0; for (let i = 0; i < 60; i++) { p.vel.copy(vel); const was = t.pose.headYaw; run(g, 1, () => ({ look: V(0, 0, 1) })); open = Math.max(open, t.pose.jaw); turn = Math.max(turn, Math.abs(t.pose.headYaw - was) / TICK); } return { open, turn }; };
  assert.ok(go(0, V(0, 0.3, 22)).open > 0.85); const past = go(12, V(0, 0.3, 30)); assert.ok(past.open < 0.1, `${past.open}`); assert.ok(past.turn <= HEAD.turn + 0.01); assert.ok(go(0, V(0, 0.3, -22)).open < 0.1);
});
// Mike: a giant ate them with its head facing forward, "it would be better if he was facing me".
test('A giant bites only who its face is turned to', () => {
  const near = (deg, turned = 0) => { const g = fresh(V(0, 14, -60)), t = g.addGiant(V(0, 0, 0), 0), p = g.player; g.giants.splice(0, g.giants.length, t); t.alert = 100; t.clock.bite = 0; t.pose.twist = 0; t.pose.headYaw = turned; const a = deg * Math.PI / 180, top = t.joints.headTop; p.pos.set(top.x - Math.sin(a) * 2.6, t.point('mouth').y, top.z - Math.cos(a) * 2.6); p.vel.set(0, 0, 0); return t.tryBite(p); };
  assert.ok(near(0)); assert.ok(near(35)); assert.ok(!near(58), 'with its face forward it got her at its cheek'); assert.ok(near(58, 0.9), 'turned to her it can');
});
