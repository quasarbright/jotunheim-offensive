// The war drummer (src/drummer.js): what he does, who his drum protects, and what stops him.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, input, has } from './help.js';
import { DRUM, reach } from '../src/drummer.js';
import { CROWD, SCORE, STONE } from '../src/config.js';
import { WORDS } from '../src/effects.js';
import { killName } from '../src/hud.js';
import { SEATS } from '../src/starer.js';

const AT = V(0, 0, 100), still = (t) => { t.roam = () => {}; t.tryBite = t.tryAttack = () => false; t.feel = t.notice = () => {}; return t; };
// He's beating already, with nobody near him yet.
const beats = (g, at = AT) => { const t = g.addDrummer(at.clone(), 0); t.act = 'drum'; t.front = 1; t.acted = 0.88; t.fists = { L: 1, R: 1 }; return t; };
const away = V(0, 60, 160), hold = (g, n, at = away) => { const log = []; for (let i = 0; i < n; i++) { g.player.pos.copy(at); g.player.vel.set(0, 0, 0); g.player.prevPos.copy(at); g.tick(input(g.player)); log.push(...g.events.map((e) => ({ ...e }))); g.events.length = 0; } return log; };
// One slash at this part of him, from right beside it.
const till = (g, t) => { for (let i = 0; i < 100 && !t.warded; i++) hold(g, 1); };
const slash = (g, t, part, n = 45) => { const log = [], p = g.player; for (let i = 0; i < n; i++) { const mid = t.point(part), out = mid.clone().sub(t.pos).setY(0); if (out.length() < 0.5) out.copy(t.forward).negate(); out.normalize(); const at = t.point(part, mid.clone().addScaledVector(out, 4)).addScaledVector(out, part === 'drum' ? 2.6 : 1); p.pos.copy(at); p.prevPos.copy(at); p.vel.set(0, 0, 0); p.grounded = false; const look = mid.clone().sub(at).normalize(); g.tick(input(p, { slash: i < 4, look, eye: at.clone().addScaledVector(look, -3) })); log.push(...g.events.map((e) => ({ ...e }))); g.events.length = 0; } return log; };

test('He comes, blows his horn, walks on, swings the drum round and beats it, standing still', () => {
  const g = fresh(V(0, 1.03, 130)), t = g.addDrummer(AT.clone(), 0), acts = [], log = []; for (let i = 0; i < 900; i++) { log.push(...hold(g, 1, V(0, 1.03, 130))); if (acts.at(-1) !== t.act) acts.push(t.act); }
  assert.deepEqual(acts, ['come', 'horn', 'walk', 'draw', 'drum']); for (const [e, n] of [['horn', 1], ['drumup', 1]]) assert.equal(log.filter((x) => x.type === e).length, n, e);
  const b = log.filter((e) => e.type === 'beat'); assert.ok(b.length > 3); assert.ok(b.every((e, i) => !i || e.side !== b[i - 1].side)); assert.equal(t.speed, 0); assert.ok(!has(log, 'attack'), 'he never goes for you while he has his drum');
});
test('Everybody near him is protected, flyers too, but not him and not those far off', () => {
  const g = fresh(away), d = beats(g), near = [g.addGiant(V(14, 0, 100), 0), g.addGiant(V(-14, 0, 100), 0, true), g.addWitch(V(0, 20, 118)), g.addValkyrie(V(10, 20, 90)), g.addBigWitch(V(-8, 22, 84), 'glacier')].map((t) => t), far = still(g.addGiant(V(0, 0, 100 + DRUM.far + 12), 0)), got = new Set(); for (let i = 0; i < 80; i++) { hold(g, 1); for (const t of g.giants) if (t.warded) got.add(t); }
  for (const t of near) assert.ok(got.has(t), t.constructor.name); assert.ok(!got.has(d) && !got.has(far));
});
for (const warrior of [false, true]) for (const part of ['neckSpot', 'calfL', 'chest']) test(`A slash on a protected ${warrior ? 'warrior' : 'giant'} (${part}) rings off, stuns him and takes nothing`, () => {
  const g = fresh(away); beats(g); const t = still(g.addGiant(V(14, 0, 100), 0, warrior)); t.helmet = false; hold(g, 60); const log = slash(g, t, part), w = log.filter((e) => e.type === 'ward'); assert.equal(w.length, 1, log.map((e) => e.type).join()); assert.ok(w[0].stuns); assert.equal(t.state, 'stunned');
  assert.ok(!t.dead && t.whole && !t.footless.L && !t.footless.R && !t.severed.L && !t.severed.R); for (const e of ['kill', 'knee', 'evade', 'dull', 'armor', 'armorhit', 'helmet']) assert.ok(!has(log, e), e); assert.equal(g.kills, 0); assert.equal(g.score, 0);
});
test('The same for a witch, a valkyrie and her horse, a big witch and a laser giant, and for what comes back at them', () => {
  for (const make of [(g) => g.addWitch(V(0, 20, 118)), (g) => g.addValkyrie(V(10, 20, 90)), (g) => g.addBigWitch(V(-8, 22, 84), 'glacier'), (g) => g.addStarer(SEATS[0])]) {
    const g = fresh(away), t = make(g); const d = beats(g, V(t.pos.x + 12, 0, t.pos.z)), on = d.tick.bind(d); d.tick = (...a) => { d.pos.set(t.pos.x + 12, Math.max(0, t.pos.y - 15), t.pos.z); on(...a); }; till(g, t); assert.ok(t.warded, t.constructor.name); const log = slash(g, t, 'neckSpot'); assert.ok(has(log, 'ward') && !t.dead, t.constructor.name); g.sentCut(t, 'neckSpot', V(0, 0, 1)); g.laserCut(t, 'neckSpot', V(0, 0, 1), true); g.killGiant(t, 40, 0); assert.ok(!t.dead && !t.returned); assert.equal(g.kills, 0);
  }
});
test('His neck kills him, and it’s off everybody in the same moment', () => {
  const g = fresh(away), d = beats(g), a = still(g.addGiant(V(14, 0, 100), 0)), b = still(g.addGiant(V(-14, 0, 104), 0, true)); hold(g, 60); const log = slash(g, d, 'neckSpot'); assert.ok(d.dead && !a.warded && !b.warded); const off = log.filter((e) => e.type === 'wardbreak'); assert.equal(off.length, 1); assert.equal(off[0].giants.length, 2); assert.ok(off[0].all);
  assert.ok(has(slash(g, a, 'neckSpot'), 'kill'), 'now he can be cut');
});
test('A slash on the drum breaks it: he lives, the black is off everybody, and he’s a warrior like any other', () => {
  const g = fresh(away), d = beats(g), a = still(g.addGiant(V(14, 0, 100), 0)); hold(g, 60); const log = slash(g, d, 'drum'); assert.ok(has(log, 'drumbreak'), log.map((e) => e.type).join()); assert.ok(!d.dead && !d.drum && !a.warded && has(log, 'wardbreak')); assert.equal(g.kills, 0);
  let went = false; for (let i = 0; i < 400 && !went; i++) went = has(hold(g, 1, d.pos.clone().addScaledVector(d.forward, 5).setY(1.03)), 'attack'); assert.ok(went, 'he goes for you now');
});
test('A leg off and he falls on his drum; with one hand he beats on, and with none he stops', () => {
  { const g = fresh(away), d = beats(g); hold(g, 5); d.hurtKnee('L'); assert.ok(has(hold(g, 3), 'drumbreak')); assert.ok(!d.drum); }
  const g = fresh(away), d = beats(g), a = still(g.addGiant(V(14, 0, 100), 0)); d.hurtHand('L'); const b = hold(g, 300).filter((e) => e.type === 'beat'); assert.ok(b.length > 1 && b.every((e) => e.side === 'R')); assert.ok(a.warded); d.hurtHand('R'); hold(g, 3); assert.ok(!a.warded && d.drum);
});
test('A stone giant too: his chest never opens while the drum beats, and it does after', () => {
  const g = fresh(away), d = beats(g), t = still(g.addStone(V(14, 0, 100), 0, 'crag')), at = () => t.point('neckSpot').addScaledVector(t.forward, 1.5), hit = () => { const log = [], p = g.player; for (let i = 0; i < 45; i++) { p.pos.copy(at()); p.prevPos.copy(p.pos); p.vel.copy(t.forward).multiplyScalar(-8); g.tick(input(p, { look: t.forward.clone().negate(), slash: i < 3 })); log.push(...g.events.map((e) => e.type)); g.events.length = 0; } return log; };
  hold(g, 60); assert.ok(t.warded); const log = hit(); assert.ok(log.includes('ward') && !log.includes('chestcrack'), log.join()); assert.ok(!t.opened && !t.dead); g.sentCut(t, 'neckSpot', V(0, 0, 1)); assert.ok(!t.opened);
  d.breakDrum(); hold(g, 120); assert.ok(!t.warded); assert.ok(hit().includes('chestcrack'));
});
test('In the hand of a giant he protects, she still gets free', () => {
  const g = fresh(away), p = g.player; beats(g); const t = still(g.addGiant(V(14, 0, 100), 0)); hold(g, 10); p.grab({ giant: t, side: 'R', taps: 2 }); g.grabTime = g.struggle = 0; t.hold(p, 'R'); let log = []; for (let i = 0; i < 150 && !log.includes('freed'); i++) { g.tick(input(p, { slashTap: i % 6 === 0 })); log.push(...g.events.map((e) => e.type)); g.events.length = 0; } assert.ok(log.includes('escape') && log.includes('ward') && !log.includes('sever')); assert.ok(log.includes('freed') && !p.grabbed && !t.severed.R); assert.equal(t.state, 'stunned');
});
test('Stay too far off and he slings the drum and comes after you', () => { const g = fresh(away), d = beats(g), x = V(0, 30, 100 + DRUM.loses + 10); d.lure = x; hold(g, 300, x); assert.equal(d.act, 'walk'); });
test('With ?meet=drummer there’s one at a time, and some company', () => {
  const g = fresh(V(0, 1.03, 130)); g.spawning = true; g.meets = 'drummer'; for (let i = 0; i < 2000; i++) { g.player.safeUntil = Infinity; hold(g, 1, V(0, 60, 130)); assert.ok(g.giants.filter((t) => t.drummer).length <= 1); } const d = g.giants.find((t) => t.drummer); assert.ok(d && d.beats > 0, d?.act); assert.ok(g.giants.some((t) => t.warded));
});
test('Without it nobody ever drums', () => { const g = fresh(V(0, 1.03, 130)); g.spawning = true; for (let i = 0; i < 500; i++) hold(g, 1); assert.ok(!g.giants.some((t) => t.drummer)); });
test('A wolf’s body used again turns black for the new one only', async () => {
  const { Ward } = await import('../src/art/ward.js'), { THREE } = await import('../src/math.js'), group = new THREE.Group(), m = new THREE.MeshLambertMaterial({ vertexColors: true }); group.add(new THREE.Mesh(new THREE.BoxGeometry(), m));
  const first = new Ward(group), s = { uniforms: {}, vertexShader: '', fragmentShader: '' }; m.onBeforeCompile(s); const him = (warding) => ({ warding, warded: warding >= 1, pos: V(), joints: {} }); first.update(him(1), 9); assert.equal(s.uniforms.uWard.value.x, 1); const next = new Ward(group); assert.equal(s.uniforms.uWard.value.x, 0); next.update(him(1), 9); assert.equal(s.uniforms.uWard.value.x, 1);
});
test('A protected valkyrie’s spear turned aside pays nothing', async () => {
  const g = fresh(away), { parrySpear } = await import('../src/valkyrie.js'); beats(g); const v = g.addValkyrie(V(10, 20, 90)); till(g, v); assert.ok(v.warded); const was = g.score; parrySpear(g, v); assert.equal(g.score, was); assert.ok(!(v.openTill > g.time));
});
test('With his right hand off he can’t blow the horn', () => { const g = fresh(away), d = g.addDrummer(AT.clone(), 0); d.begin('horn'); d.hurtHand('R'); assert.ok(!has(hold(g, 60), 'horn')); });
// Mike, 2027-01-01: "we should have black pulses and the enemies should blacken along those pulses the first time it comes out", "that indicates the range".
test('A wave goes out with every beat, and nobody is protected until it has gone over him and the black covers him', () => {
  const g = fresh(away), d = beats(g), rows = [12, 25, 38].map((x) => still(g.addGiant(V(x, 0, 100), 0))), at = new Map(), full = new Map(); let widest = 0;
  for (let i = 0; i < 120; i++) { hold(g, 1); for (const a of d.pulses) widest = Math.max(widest, reach(a)); for (const t of rows) { if (t.warding && !at.has(t)) { at.set(t, i); assert.ok(!t.warded); assert.ok(d.pulses.some((a) => Math.abs(reach(a) - t.joints.chest.distanceTo(d.joints.drum)) < 7)); } if (t.warded && !full.has(t)) full.set(t, i); } }
  const [a, b, c] = rows.map((t) => at.get(t)); assert.ok(a < b && b < c, `${a} ${b} ${c}`); for (const t of rows) assert.ok(Math.abs((full.get(t) - at.get(t)) * 0.02 - DRUM.covers) < 0.05); assert.ok(widest > DRUM.near - 1 && widest <= DRUM.near);
});
test('It’s a ball: someone right over him is as far off as someone down the street', () => { const g = fresh(away); beats(g); const low = g.addGiant(V(0, 30, 100), 0), high = g.addGiant(V(4, 60, 100), 0); for (const t of [low, high]) t.tick = () => {}; hold(g, 90); assert.ok(low.warded && !high.warding); });
test('Whoever comes in later turns black with the next wave that gets to him, and never flickers at the edge', () => { const g = fresh(away), d = beats(g), t = still(g.addGiant(V(DRUM.far + 6, 0, 100), 0)); hold(g, 120); assert.ok(!t.warding); t.pos.x = 30; t.refresh(); hold(g, 90); assert.ok(t.warded); const log = []; for (let i = 0; i < 200; i++) { t.pos.x = DRUM.near + 1.5 * Math.sin(i / 7); t.refresh(); log.push(...hold(g, 1)); } assert.ok(!has(log, 'wardup') && !has(log, 'wardbreak')); });
// Mike: "could we legally say 'not quite my tempo' as a bonus for destroying the drum?", and for killing him "say BEAT", then "let's have silenced for high score kill on drummer".
test('Breaking his drum is Not Quite My Tempo and pays, and killing him is Beat, or Silenced when it pays what Pulverized needs, until the drum is gone', () => {
  const g = fresh(away), d = beats(g), was = g.score, k = slash(g, d, 'drum').find((e) => e.type === 'drumbreak'); assert.ok(k.points >= SCORE.tempo + SCORE.cut && g.score === was + k.points); assert.equal(WORDS.drumbreak, 'Not Quite My Tempo');
  const kill = (streak, how, drum = true) => { const h = fresh(away), t = beats(h); t.drum = drum; t.returned = how; h.streak = streak; h.streakLeft = 5; h.killGiant(t, 30, 0); const e = h.events.find((x) => x.type === 'kill'); return [killName({ ...e, times: 1 }), killName({ ...h.topKill, times: 1 }), e.rank]; };
  for (const how of [null, 'friend', 'home']) { assert.deepEqual(kill(0, how).slice(0, 2), ['Beat', 'Beat']); assert.deepEqual(kill(40, how).slice(0, 2), ['Silenced', 'Silenced']); } assert.equal(kill(40, null)[2], 'pulverized'); assert.equal(kill(40, null, false)[0], 'Pulverized');
});
// Mike, 2027-01-02: "drummer should only show up when there are lots of enemies for now".
// Mike, 2027-01-01: "We can put the drummer guy in the main thing. He's good.", "one drummer boy at a time, and make him pretty rare".
test('In a run he comes from so many kills on, one at a time and rarely, never just after another you’ve never met, only with a crowd alive, and in the thick of it, even in a full town', () => {
  const crowd = (g, n, at = V(0, 0, 60)) => { for (let i = 0; i < n; i++) g.giants.push({ dead: false, pos: at.clone() }); return g; }, make = (kills, n = DRUM.crowd) => { const g = fresh(V(0, 1.03, 130)); g.kills = kills; g.time = 100; g.newAt = 0; g.events.length = 0; return crowd(g, n); }, go = (g, s, each = () => {}) => { const came = []; for (let i = 0; i < s * 50; i++) { g.time += 1 / 50; each(g, i); const was = g.giants.length; g.rally(); if (g.giants.length > was) { assert.equal(g.giants.length, was + 1, 'he comes alone'); came.push(i / 50); } } return came; }, dead = (g) => g.giants.forEach((t) => { t.dead = true; });
  assert.deepEqual(go(make(DRUM.from - 1), 200), []); const g = make(DRUM.from), first = go(g, 200); assert.equal(first.length, 1); assert.ok(first[0] >= DRUM.soon - 0.1 && first[0] < DRUM.soon + 1); g.giants.at(-1).drum = false; assert.deepEqual(go(g, 200), [], 'not while the last one is alive, drum or no drum'); dead(g); crowd(g, DRUM.crowd); const next = go(g, 200)[0]; assert.ok(next >= DRUM.every - 1 && next < DRUM.every + 2, `${next}`);
  const late = make(DRUM.from); late.newAt = late.time; assert.ok(go(late, 60)[0] >= STONE.apart - 0.1); const few = make(60, DRUM.crowd - 1); assert.deepEqual(go(few, 200), []); crowd(few, 1); assert.ok(go(few, 10)[0] < 0.1, 'as soon as there’s a crowd');
  const apart = crowd(make(60, 0), DRUM.crowd, V(150, 0, -150)); assert.deepEqual(go(apart, 30), [], 'not where there’s nobody to protect'); crowd(apart, DRUM.about); assert.ok(go(apart, 10)[0] < 0.1);
  for (const at of [V(0, 0, 60), V(-70, 0, 145)]) { const full = crowd(make(60, 0), CROWD.full, at); assert.equal(go(full, 30).length, 1); const d = full.giants.at(-1); assert.ok(d.drummer && Math.hypot(d.pos.x - at.x, d.pos.z - at.z) < DRUM.near, 'near those he can protect'); }
  const other = make(60); other.meets = 'stone'; assert.deepEqual(go(other, 60), []);
});
