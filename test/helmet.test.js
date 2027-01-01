// Armor, and how a warrior uses his hands. Nobody wears a helmet now but Beli's kind (Mike, 2027-01-01: "getting rid of helmet entirely"): it covers his neck, the first slash only breaks it, and then the neck can be cut like any other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GIANT, HEARTS } from '../src/config.js'; import { Game } from '../src/game.js';
import { V, city, input, fresh, run, charge, has } from './help.js';

const above = (warrior) => { const g = fresh(V(0, 20, 30)), t = g.addGiant(V(0, 0, 0), 0, warrior); t.helmet = warrior; t.roam = () => {}; t.tryAttack = t.tryBite = () => false; t.feel = () => {}; return [g, t]; };
// Each one is a slash of its own.
const cut = (g, t) => { charge(g.player); g.swing = { near: 9 }; t.contact = 0; g.events.length = 0; g.cut(t, 'neckSpot', 30); return g.events.slice(); };

test('The first slash at a neck under a helmet breaks the helmet, and the second kills him', () => {
  const [g, t] = above(true); assert.ok(t.helmet && !t.worn?.helmet, 'it starts whole'); let log = cut(g, t); assert.ok(has(log, 'helmet') && !has(log, 'kill') && !t.dead && !t.helmet); assert.ok(t.contact > 0, 'one swing can’t do both'); log = cut(g, t); assert.ok(has(log, 'kill') && t.dead);
});
test('A giant with no helmet dies from the first', () => {
  { const [g, t] = above(false); assert.ok(!t.helmet && has(cut(g, t), 'kill')); }
});
test('One whose limbs grow back: with both feet and both hands gone he drops onto his back, one hand back props him up, and he only stands with all four', () => {
  const g = fresh(V(0, 1.03, 40)), t = g.addGiant(V(0, 0, 0)); t.heals = true; t.roam = () => {}; t.tryBite = () => false; t.tryAttack = () => false; t.hurtKnee('both'); run(g, 100); assert.equal(t.downAs, 'sit');
  g.cutHand(t, 'L'); assert.equal(t.downAs, 'sit'); run(g, 160); g.cutHand(t, 'R'); assert.equal(t.downAs, 'back'); run(g, 120);
  assert.ok(t.local.neckSpot.y < 2.5 && t.local.pelvis.y < 2, 'flat on the ground'); assert.ok(t.local.eyes.y > t.local.neck.y + 0.5, 'face up');
  while (t.injured.L > 0) { assert.equal(t.downAs, 'back'); run(g, 1); } run(g, 100); assert.equal(t.downAs, 'sit', 'propped on the hand that came back'); assert.ok(t.injured.R > 0 && t.state === 'kneel' && t.local.neck.y > 4);
  assert.ok(t.hurtKnee('L') && t.footless.L, 'a foot that grew back comes off again'); run(g, 420); assert.equal(t.downAs, null); assert.ok(t.state !== 'rise' && !t.severed.L && !t.severed.R && !t.footless.L && !t.footless.R);
});
test('On his back his head follows her from side to side, unless his neck is chipped', () => {
  for (const chipped of [false, true]) { const g = fresh(V(20, 1.03, 0)), t = g.addGiant(V(0, 0, 0)); t.roam = () => {}; t.tryBite = () => false; t.tryAttack = () => false; t.hurtKnee('both'); run(g, 100); g.cutHand(t, 'L'); g.cutHand(t, 'R'); t.chipped = chipped; t.alert = 99; run(g, 150); assert.equal(Math.abs(t.pose.headTurn) > 0.3, !chipped, `turned ${t.pose.headTurn}`); }
});
const hit = (g, t, part) => { charge(g.player); g.swing = { near: 9 }; t.contact = 0; g.events.length = 0; g.cut(t, part, 30); return g.events.slice(); };
test('Leg armor breaks first: his stomp goes on, and the next cut takes the foot', () => {
  const [g, t] = above(true); t.attack = { kind: 'stomp', side: 'L', aim: V(0, 0, -3), spot: V(0, 0, -3), hit: false }; t.go('attack'); let log = hit(g, t, 'calfL');
  assert.ok(has(log, 'armor') && !has(log, 'knee')); assert.ok(!t.down && t.state === 'attack' && t.attack.kind === 'stomp' && !t.armor.legL && t.armor.legR);
  log = hit(g, t, 'calfL'); assert.ok(has(log, 'knee') && t.down && t.footless.L);
});
test('Arm armor breaks first: the hand is still there and works again right away, and it never gets its armor back', () => {
  const [g, t] = above(true); const slash = () => { t.contact = 0; g.swing = { near: 9 }; g.cutHand(t, 'L'); }; slash(); assert.ok(!t.armor.armL && t.injured.L <= 0 && !t.severed.L); assert.ok(t.clock.attack < 1); slash(); assert.ok(t.injured.L > 0 && t.severed.L); t.injured.L = 0.01; run(g, 60); assert.ok(!t.severed.L && !t.armor.armL);
});
test('A helmet takes the hit meant for his neck, and a giant that isn’t a warrior wears no armor', () => {
  let [g, t] = above(true), log = hit(g, t, 'neckSpot'); assert.ok(has(log, 'helmet') && !has(log, 'kill') && !t.dead); assert.ok(has(hit(g, t, 'neckSpot'), 'kill'));
  [g, t] = above(false); assert.ok(Object.values(t.armor).every((x) => !x)); assert.ok(has(hit(g, t, 'calfL'), 'knee'));
});
// Mike: "if his hand is in between you and the neck, the attack should hit the hand instead of the neck", from the front too.
const guarded = (from) => { const g = fresh(), t = g.addGiant(V(0, 0, 85), 0, true), p = g.player; t.helmet = false; t.often = 1; t.alert = 100; t.tryAttack = t.tryBite = () => false; t.roam = () => {}; const n = t.point('neckSpot'), at = n.clone().add(from); run(g, 45, () => { p.pos.copy(at); p.vel.set(0, 0, 0); return { look: n.clone().sub(at).normalize() }; }); return { g, t, p, n, at }; };
const flyIn = (c, full) => { const { g, t, p } = c, to = t.point('neckSpot', p.pos).sub(p.pos).normalize(); p.vel.copy(to).multiplyScalar(24); if (full) charge(p); let shown = null, go = false; return { log: run(g, 45, (i) => { const m = g.slashTargets()[0]; if (!go) { shown = m && m.part; go = i > 6 && !!(m && m.now); } return { look: to, slash: !go }; }), shown }; };
test('A bare neck is guarded on the side she’s on, back or front, and the hand takes the cut there, as the mark shows', () => {
  for (const [x, z] of [[0.3, 9], [6, 6], [-6, 6], [0, -9]]) for (const full of [true, false]) { const c = guarded(V(x, 0, z)); assert.ok(c.t.guards(c.p.pos), `${x},${z}: open`); assert.equal(c.t.cover.front, z < 0); const { log, shown } = flyIn(c, full); assert.match(shown, /^hand/, `${x},${z}: ${shown}`); assert.ok(log.some((e) => ['armorhit', 'armor', 'evade'].includes(e.type)), `${x},${z} ${full}: ${log.map((e) => e.type).join()}`); assert.ok(!c.t.dead); }
});
test('From the side his hand isn’t on, a full charge takes the head', () => {
  const c = guarded(V(0, 0, 9)); c.p.pos.copy(c.n).add(V(0, 0, -9)); assert.ok(!c.t.guards(c.p.pos)); const { log, shown } = flyIn(c, true); assert.equal(shown, 'neckSpot'); assert.ok(c.t.dead, log.map((e) => e.type).join());
});
test('Armor with `plates`, for Beli, takes that many slashes: the first cracks it and says it held', () => {
  { const [g, t] = above(true); t.plates = 2; let log = cut(g, t); assert.ok(has(log, 'armorhit') && !has(log, 'helmet') && t.helmet); log = cut(g, t); assert.ok(has(log, 'helmet') && !t.helmet && !t.dead); assert.ok(has(cut(g, t), 'kill')); }
});
// Mike: "I went through a warrior's legs and then did a charged double slice, and somehow his leg ended up getting sliced off ... That shouldn't be possible."
const past = (g, t, speed, side, slash) => { const p = g.player, z = 14; p.pos.copy(t.point('calfL')).setY(3).add(V(side, 0, z)); p.vel.set(0, 0, -speed); g.events.length = 0; const log = run(g, 60, (i) => { p.vel.set(0, 0, -speed); return { look: V(0, 0, -1), slash: slash(p.pos.z - t.pos.z, i) }; }); return log; };
const SHIELD = ['armorhit', 'armor', 'knee'];
test('One slash hits a leg once, however fast she goes and whenever she lets go: his armor breaks, and only the next takes the foot', () => {
  const of = (log) => log.filter((e) => SHIELD.includes(e.type)); let hits = 0; for (const speed of [15, 30, 50]) for (const side of [-1.6, 0, 1.6]) for (const go of [6, 3, 0, -2]) {
    const [g, t] = above(true); t.turnTo = () => {}; const log = of(past(g, t, speed, side, (z) => z > go)), at = `${speed} ${side} ${go}: ${log.map((e) => e.type + e.part)}`; hits += log.length;
    assert.ok(log.every((e) => e.type === 'armor') && new Set(log.map((e) => e.part)).size === log.length, at); assert.ok(!t.footless.L && !t.footless.R && !t.down, at);
  } assert.ok(hits > 12, `only ${hits} hits`);
});
test('Flying through his legs without a slash does nothing to them', () => {
  const [g, t] = above(true); t.turnTo = () => {}; past(g, t, 30, 1.6, () => false); assert.deepEqual(t.worn || {}, {});
});
// Mike: "it kind of feels like the hand guarding the neck doesn't do anything ... you usually just end up hitting the neck anyway."
test('The hand in front of his neck takes the whole slash, at any speed, armored or bare', () => {
  for (const speed of [24, 41, 60, 88]) for (const bare of [false, true]) for (const from of [V(0.3, 0, 1), V(0, 0, -1)]) {
    const c = guarded(from.clone().multiplyScalar(9)), { g, t, p } = c; t.feel = () => {}; if (bare) t.armor.armL = t.armor.armR = false; const s = t.coverSide, to = t.point('neckSpot', p.pos).sub(p.pos).normalize();
    const log = run(g, 40, (i) => { p.vel.copy(to).multiplyScalar(speed); return { look: to, slash: i < 1 }; }).map((e) => e.type); if (speed === 24) assert.ok(log.includes(bare ? 'evade' : 'armor'), `${speed} ${bare}: ${log}`); assert.ok(!t.dead, `${speed} ${bare} ${from.z} ${s}: ${log}`);
  }
});
// Mike: "if it's guarding the front of the neck and I'm in the back of the neck, and it somehow hits the hand through the neck ... I don't want it to hit the hand".
test('Only a hand that’s in between takes the slash: from its own side it always does, and from behind it the neck does, all the way round and at several heights', () => {
  const hands = new Set(), odd = []; let open = 0, shut = 0;
  for (let deg = 15; deg < 360; deg += 30) for (const round of [0, 150, 180, 210]) for (const up of [-1.5, 1, 4]) for (const speed of [25, 60]) {
    const g = fresh(), t = g.addGiant(V(0, 0, 85), 0, true), p = g.player, off = (d) => V(Math.sin(d * Math.PI / 180), 0, Math.cos(d * Math.PI / 180)); t.helmet = false; t.armor.armL = t.armor.armR = false; t.often = 1; t.alert = 100; t.tryAttack = t.tryBite = () => false; t.roam = t.feel = t.turnTo = () => {};
    const stay = (d, n) => { const at = t.throat.addScaledVector(off(d), 9).add(V(0, up, 0)); run(g, n, () => { p.pos.copy(at); p.vel.set(0, 0, 0); return { look: off(d).negate() }; }); }; stay(deg, 45); if (!round && !t.guards(p.pos)) continue; hands.add(t.coverSide + t.cover.front); t.coverNeck = () => {}; if (round) { stay(deg + round, 2); if (t.guards(p.pos)) continue; }
    let go = false; let between = false; const log = run(g, 60, () => { if (!go) between ||= t.guards(p.pos); const to = t.point('neckSpot', p.pos).sub(p.pos); if (!go) { p.vel.copy(to).normalize().multiplyScalar(speed); go = to.length() / speed <= 0.08; } return { look: p.vel.clone().normalize(), slash: !go }; }).map((e) => e.type), name = `${deg}+${round} up ${up} at ${speed}: ${log}`;
    assert.ok(!(log.includes('evade') && t.dead), `both, ${name}`); if (!round) { shut++; if (t.dead) odd.push(name); } else if (!between) { open++; if (log.includes('evade')) odd.push(name); }
  } assert.ok(shut > 50, `only ${shut} covered`); assert.equal(hands.size, 4, 'each hand, in front and behind'); assert.deepEqual(odd, [], `${odd.length} of ${shut} and ${open}`);
});
// Mike: "when you break armor, it should not stop whatever they're doing".
test('Breaking a piece of armor, a helmet too, never stops an attack, and he can still take her with that hand', () => {
  for (const kind of ['stomp', 'grab', 'kick', 'rope']) for (const part of ['neckSpot', 'calfL', 'handR']) { const [g, t] = above(true), a = t.attack = { kind, side: 'R', aim: V(0, 0, -3), spot: V(0, 0, -3), hit: false }; t.go('attack'); const clock = t.clock.attack; g.swing = { near: 9 }; t.contact = 0; charge(g.player); g.events.length = 0; if (part === 'handR') g.cutHand(t, 'R'); else g.cut(t, part, 30); assert.ok(has(g.events, part === 'neckSpot' ? 'helmet' : 'armor'), `${kind} ${part}`); assert.ok(t.attack === a && t.state === 'attack' && !t.ouch && t.clock.attack === clock && t.canGrab, `${kind} ${part}`); }
  const [g, t] = above(true); t.cover = { side: 'R', front: false, left: 3, look: 0 }; g.swing = { near: 9 }; g.cutHand(t, 'R'); assert.ok(t.cover, 'the hand at his neck stays there without its armor'); g.swing = { near: 9 }; g.cutHand(t, 'R'); assert.ok(!t.cover && t.severed.R);
});
// Mike: "When a warrior is guarding his neck, he should be able to move his other hand freely to try to grab you or something." She's too low here for his swipe (test/swipe.test.js), which takes the hand off his neck.
test('With one hand on his neck he goes for her with the other, the guard stays up, and cutting either hand only takes that one away', () => {
  for (const x of [-2.5, 0, 2.5]) for (const cut of [null, 'free', 'guard']) {
    const g = fresh(), t = g.addGiant(V(0, 0, 85), 0, true), p = g.player; t.helmet = false; t.armor.armL = t.armor.armR = false; t.often = 1; t.alert = 100; t.tryBite = () => false; t.feel = () => {}; const hold = () => { p.pos.set(x, 5, 78.5); p.vel.set(0, 0, 0); return { look: V(0, 0, 1) }; };
    p.pos.set(x, 5, 78.5); t.coverNeck(9, p); const s = t.cover.side, free = s === 'L' ? 'R' : 'L'; let tried = false; for (let i = 0; i < 90 && !tried; i++) { run(g, 1, hold); tried = t.state === 'attack' && !['kick', 'stomp'].includes(t.attack.kind); }
    assert.ok(tried, `${x}: he never goes for her`); assert.equal(t.attack.side, free); assert.equal(t.cover?.side, s);
    if (!cut) { run(g, 25, hold); assert.ok(t.cover?.side === s && t.covered, `${x}: his guard drops`); continue; }
    g.swing = { from: g.time }; g.cutHand(t, cut === 'free' ? free : s); if (cut === 'free') assert.ok(t.state !== 'attack' && t.cover?.side === s, `${x}: ${t.state}`); else assert.ok(!t.cover);
  }
});
// Mike: "if he's aware of you and then you hook him and the hook is on for like half a second, then he should reach for it."
test('A warrior who has seen her reaches for a rope that has been in him for half a second, has it within about a second, and one who hasn’t seen her doesn’t', (c) => { GIANT.rope.on = true; c.after(() => { GIANT.rope.on = false; });
  for (const seen of [true, false]) for (const guard of [false, true]) {
    const g = fresh(), t = g.addGiant(V(0, 0, 85), 0, true), p = g.player, h = p.hooks[0]; t.tryAttack = t.tryBite = () => false; t.feel = () => {}; t.notice = () => {}; t.roam = () => {}; t.alert = seen ? 100 : 0; t.angry = seen; if (guard) { t.often = 1; t.helmet = false; t.coverNeck(9, p); }
    let reach = 0, got = 0; for (let i = 1; i < 90 && !got; i++) { run(g, 1, () => { p.pos.set(0, 13, 66); p.vel.set(0, 0, 0); return { look: t.point('chest').sub(p.pos).normalize(), hooks: [true] }; }).forEach((e) => { if (e.type === 'attack') reach = i; if (e.type === 'ropegrab') got = i; }); }
    if (!seen) { assert.ok(!reach); continue; } assert.ok(reach / 50 > GIANT.rope.after && reach / 50 < GIANT.rope.after + 0.5, `reaches at ${reach / 50}`); assert.ok(got && (got - reach) / 50 < GIANT.rope.close + GIANT.rope.late, `has it ${(got - reach) / 50} s later`); if (guard && seen) assert.notEqual(t.attack.side, t.cover?.side);
  }
});
// Mike: "The grab the hook thing usually doesn't actually do anything. I think we could disable that for now. And the warriors should more just like try to grab you", "I think grab might be the best thing for Warrior".
test('A warrior leaves the rope alone and goes for her as she flies by: caught when slow, knocked away for a heart when too fast to hold', () => {
  const pass = (v, seed) => { const g = new Game(city, { giants: false, seed }), t = g.addGiant(V(0, 0, 100), 0, true), p = g.player, x = (seed % 2 ? 1 : -1) * (2.5 + seed % 3), way = V(0, 0, 1); t.often = 0; t.alert = 100; t.tryBite = () => false; p.reset(V(x, 12, 98 - v * 1.6)); let end = ''; for (let i = 0; i < 130 && !end; i++) { if (!p.stun && !p.grabbed) p.vel.set(0, 0.13, v); g.tick(input(p, { look: way, eye: p.pos.clone() })); for (const e of g.events) if (e.type === 'grabbed' || e.type === 'stun') { end = e.kind || e.type; }  g.events.length = 0; } if (end) { const more = run(g, 40); assert.ok(g.hearts === HEARTS.full - 1 && !(end === 'swat' && has(more, 'grabbed')), 'one heart, once'); } return end; };
  const count = (v) => { const n = {}; for (let s = 1; s <= 12; s++) { const e = pass(v, s); n[e] = (n[e] || 0) + 1; } return n; };
  const slow = count(28), fast = count(48); assert.ok(slow.grabbed >= 6 && !slow.swat, JSON.stringify(slow)); assert.ok(fast.swat >= 5 && !fast.grabbed, JSON.stringify(fast));
  const g = fresh(), t = g.addGiant(V(0, 0, 85), 0, true), p = g.player; t.tryAttack = t.tryBite = () => false; t.feel = () => {}; t.roam = () => {}; t.alert = 100; const log = run(g, 90, () => { p.pos.set(0, 13, 66); p.vel.set(0, 0, 0); return { look: t.point('chest').sub(p.pos).normalize(), hooks: [true] }; }); assert.ok(!log.some((e) => e.type === 'attack'));
});
test('His hand never knocks her away without 0.54 s of his arm coming first, and then it goes on round past his other shoulder', () => {
  let n = 0; for (const v of [42, 50, 60]) for (const side of [-1, 1]) for (const off of [2.5, 3.5, 4.5]) {
    const g = new Game(city, { giants: false, seed: n + 1 }), t = g.addGiant(V(0, 0, 100), 0, true), p = g.player; t.often = 0; t.alert = 100; t.angry = true; t.tryBite = () => false; p.reset(V(side * off, 12, 98 - v * 1.6)); let from = null, hit = null;
    for (let i = 0; i < 130 && hit === null; i++) { p.vel.set(0, 0.13, v); g.tick(input(p, { look: V(0, 0, 1), eye: p.pos.clone() })); for (const e of g.events) { if (e.type === 'attack') from = i; if (e.type === 'stun' && e.kind === 'swat') hit = i; } g.events.length = 0; } if (hit === null) continue;
    n++; assert.ok(hit - from >= 27, `${(hit - from) / 50} s at ${v}`); const s = t.attack.side; run(g, 14); const now = t.in(t.hand(s)); assert.ok(now.x * (s === 'L' ? -1 : 1) < -1.5 && now.z < -2, `hand at ${now.x.toFixed(1)}, ${now.z.toFixed(1)}`);
  } assert.ok(n >= 6, `${n} knocks`);
});
