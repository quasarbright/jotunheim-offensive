// The star and the dark blue on something she can send back: as long as they're there, a slash right now does it, with her axes drawn back already or not.
// Mike, 2027-01-01: "I slash at an ice tracker that turned dark blue for parry, and then it didn't actually parry."
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, input } from './help.js';
import { SCENES } from '../src/scenes.js';
import { Stage } from '../src/stage.js';
import { dir } from '../src/math.js';
import { TICK } from '../src/config.js';
import { answers } from '../src/parry.js';
import { FEW, MANY, burstOf, glints, nextShard, starred } from '../src/icicles.js';
import { ballStar } from '../src/iceball.js';
import { Icicles } from '../src/art/bighex.js';
import { THREE } from '../src/math.js';

const AT = () => V(0, 150, 0), sun = (t) => { t.here = 1; t.next('shine', 1); return t; }, shines = (t, p) => !!starred(t, p) || glints(t, p);
const KINDS = {
  'ice tracker': [(g) => { const t = g.addWitch(AT(), 'star'); t.here = 1; t.next('gather', 0.05); return t; }, (t) => !!t.spell && !t.spell.back && t.spell.ready],
  'small witch’s icicles': [(g) => sun(g.addWitch(AT(), 'sun')), shines], 'winter sun’s icicles': [(g) => sun(g.addBigWitch(AT(), 'sun')), shines],
  'warrior’s ice ball': [(g) => { const t = g.addGiant(V(0, 0, 10), 0, true); g.player.reset(V(0, 46, 60), Math.PI); /* over the houses: a wall she bounces off changes everything */ t.yaw = Math.PI; t.alert = 100; t.tryAttack = () => false; t.throwBall(g.player); t.events.length = g.events.length = 0; return t; }, (t, p, g) => ballStar(g)],
  'valkyrie’s spear': [(g) => { const t = g.addValkyrie(AT()); t.next('cry', 0.3); return t; }, (t) => t.charging && !t.met && t.ready],
};
// Flies on as `way` says and slashes at step `press`, or never. Gives back the steps with the star on it, how often it tinged, and how it ended.
function play([add, lit], { speed, a, turn }, held, press) {
  const g = fresh(V(0, 150, 60)), p = g.player, t = add(g), on = []; let tings = 0, way = a; p.vel.set(Math.sin(a) * speed, 10, Math.cos(a) * speed);
  for (let i = 0; i < 260; i++) {
    g.grandIn = g.hexIn = g.gazeIn = g.rideIn = 1e9; if (turn && !p.stun) { way += turn * TICK; const s = Math.hypot(p.vel.x, p.vel.z); p.vel.x = Math.sin(way) * s; p.vel.z = Math.cos(way) * s; }
    g.tick(input(p, { look: dir(t.pos.clone().sub(p.pos)), slash: held && !(i >= press), slashTap: !held && i === press })); const all = g.events.splice(0).map((e) => e.type); tings += all.filter((e) => e === 'parryready').length;
    if (all.includes('parry')) return { on, tings, end: 'parry' }; if (all.includes('hurt') || all.includes('spellhit')) return { on, tings, end: 'hit' }; if (lit(t, p, g)) on.push(i + 1);
  }
  return { on, tings, end: null };
}
const WAYS = [{ speed: 0, a: 0 }, ...[10, 25, 40].flatMap((speed) => [0, Math.PI / 2, 2.4].flatMap((a) => [0, 1].map((turn) => ({ speed, a, turn }))))];
for (const [name, kind] of Object.entries(KINDS)) for (const held of [false, true]) test(`While the ${name} can be sent back it says so, and a slash then always does it, ${held ? 'with her axes drawn back' : 'from scratch'}`, () => {
  let met = 0; for (const way of WAYS) {
    const all = play(kind, way, held); if (all.end !== 'hit') continue; met++; const say = `${way.speed} m/s, ${way.a}, turning ${way.turn}`, on = all.on; assert.ok(on.length * TICK >= 0.1 && on.length * TICK < 0.45, `${say}: ${on.length * TICK} s`); assert.ok(all.tings >= 1 && all.tings <= (name.startsWith('winter') ? 2 : 1), `${say}: ${all.tings} tings`); // the big one's next wave has its own
    for (const k of [0, on.length >> 1, on.length - 2]) assert.equal(play(kind, way, held, on[k]).end, 'parry', `${say}, ${k} of ${on.length}`);
  } assert.ok(met >= 4, String(met));
});
// Mike, 2027-01-01: "the shotgun blast because it's like, it just comes out like instantly. So I think maybe we want to twinkle on that with the same kind of when you release it will parry thing". By ear that takes about a quarter of a second, and there's a fight going on.
for (const name of ['small witch’s icicles', 'winter sun’s icicles']) for (const held of [false, true]) test(`The ting for the ${name} leaves time to hear it and slash, from near and far, ${held ? 'with her axes drawn back' : 'from scratch'}`, () => {
  for (const back of [0, 25, 45]) { const far = [(g) => { const t = KINDS[name][0](g); g.player.pos.z += back; g.player.prevPos.copy(g.player.pos); return t; }, KINDS[name][1]], all = play(far, { speed: 0, a: 0 }, held); assert.equal(all.end, 'hit'); const late = all.on[0] + Math.round(0.3 / TICK); assert.equal(play(far, { speed: 0, a: 0 }, held, late).end, 'parry', `${60 + back} m off`); }
});
test('Frozen in the ice she can’t slash, so nothing gets a star', () => {
  const g = fresh(V(0, 150, 60)), p = g.player, t = g.addWitch(AT(), 'star'); t.here = 1; p.freeze(8); for (const due of [-0.1, 0, 0.1, 0.25]) assert.equal(answers(p, due), false); p.frozen = null; assert.equal(answers(p, 0.25), true); assert.ok(t);
});
test('An icicle that a wall stops before it gets to her has no star', () => {
  const g = fresh(V(0, 150, 60)), t = g.addBigWitch(AT(), 'sun'), p = g.player, s = { n: 0, told: true, pos: V(0, 150, 30), was: V(0, 150, 30), way: V(0, 0, 1), speed: 150, left: 100, age: 1 }; p.vel.set(0, 0, 0); t.shards = [s];
  assert.ok(nextShard(t, p), 'in the open it gets to her'); s.left = 20; assert.equal(nextShard(t, p), null);
});
// Mike, 2027-01-01: "we should have that twinkle for all of the little pieces of it, not just one of them."
for (const [kind, add, G] of [['winter sun’s', (g) => g.addBigWitch(AT(), 'sun'), MANY], ['small witch’s', (g) => g.addWitch(AT(), 'sun'), FEW]]) test(`Every icicle in the ${kind} blast has the twinkle, and it tings once`, () => {
  const g = fresh(V(0, 150, 60)), t = sun(add(g)), p = g.player, art = new Icicles(new THREE.Scene(), G), eye = V(0, 151, 66), seen = new Set(); let tings = 0;
  for (let i = 0; i < 200 && !p.stun; i++) { g.grandIn = g.hexIn = 1e9; p.vel.set(0, 0, 0); g.tick(input(p, { look: V(0, 0, -1) })); tings += g.events.splice(0).filter((e) => e.type === 'parryready').length; art.update(t, 1, TICK, eye); const [, white] = art.ready.parts, next = starred(t, t.prey); if (next) { assert.equal(white.visible, true); assert.equal(white.count, t.shards.filter((s) => s.n === next.n).length); seen.add('out'); } else if (glints(t, t.prey)) { assert.equal(white.count, G.fan.filter((_, k) => burstOf(k, G) === t.shot).length); seen.add('fan'); } else assert.equal(white.visible, false); if (t.shot) g.tinged = true; if (t.shot > 1) break; }
  assert.ok(seen.size, 'it did twinkle'); assert.ok(tings >= 1 && tings <= Math.max(1, t.shot + 1), `${tings} tings, ${t.shot} waves`);
});

// Mike, 2027-01-01: "You know how we have that thing with the shit only turns blue when your actual current charge state or whatever would end up hitting it? We should do the same thing for all the types of twinkles."
const plain = (g, armor) => { const t = g.addGiant(V(0, 0, 60), 0, true); t.alert = 100; t.angry = true; t.helmet = false; for (const k in t.armor) t.armor[k] = false; if (armor) t.armor.armL = t.armor.armR = true; return t; };
const HANDS = {
  'warrior’s bare hand': [(g) => plain(g, false)], 'warrior’s armored arm': [(g) => plain(g, true)],
  'big witch’s claws': [(g) => { const t = g.addBigWitch(V(0, 14, 80), 'dead'), p = g.player; t.here = 1; t.next('wait', 99); p.reset(V(p.pos.x, t.point('neckSpot').y, 168)); g.events.length = 0; return t; }], 'stone giant’s fist': [(g) => { const t = g.addStone(V(0, 0, 60), 0, 'crag'); t.alert = 100; t.angry = true; return t; }],
};
// Flies at his neck and slashes at step `press`, or never.
function comeAt([add], speed, x, held, press) {
  const g = fresh(V(x, 14, 10)), p = g.player, t = add(g), on = []; let ting = null, tings = 0;
  for (let i = 0; i < 260; i++) {
    g.grandIn = g.hexIn = g.gazeIn = g.rideIn = 1e9; const q = t.point('neckSpot', p.pos).clone().sub(p.pos), far = q.length(); q.normalize(); if (!p.stun && !p.grabbed && far > 2.2) p.vel.copy(q).multiplyScalar(speed); if (t.chops) on.push(i);
    g.tick(input(p, { look: q, slash: held && !(i >= press), slashTap: !held && i === press })); const all = g.events.splice(0).map((e) => e.type); if (all.includes('parryready')) { tings++; ting ??= i + 1; }
    if (all.some((e) => ['hurt', 'grabbed', 'stun'].includes(e))) return { on, ting, tings, end: 'hit' }; if (all.some((e) => ['parry', 'evade', 'chestcrack'].includes(e))) return { on, ting, tings, end: 'met' };
  }
  return { on, ting, tings, end: null };
}
for (const [name, kind] of Object.entries(HANDS)) for (const held of [false, true]) test(`The star on the ${name} is only there while a slash right now would meet it, ${held ? 'with her axes drawn back' : 'from scratch'}, and the ting comes with it`, () => {
  let met = 0; for (const speed of [20, 30, 45]) for (const x of [-4, 4]) {
    const all = comeAt(kind, speed, x, held), say = `${speed} m/s from ${x}`; if (all.end !== 'hit') continue; met++; const { on } = all; assert.ok(on.length * TICK >= 0.1 && on.length * TICK < 0.4, `${say}: ${on.length * TICK} s`); assert.equal(all.tings, 1, say); assert.ok(Math.abs(all.ting - on[0]) <= 1, `${say}: ting at ${all.ting}, star at ${on[0]}`);
    for (const k of [0, on.length >> 1, on.length - 1]) assert.equal(comeAt(kind, speed, x, held, on[k]).end, 'met', `${say}, ${k} of ${on.length}`);
  } assert.ok(met >= 4, String(met));
});
// Somebody new with a twinkle goes in KINDS or HANDS above, and here.
test('Every place in the game that tings goes by the same rule', async () => {
  const { readFileSync, readdirSync } = await import('node:fs'), at = new URL('../src/', import.meta.url), where = {}; for (const f of readdirSync(at).filter((n) => n.endsWith('.js') && !['moves.js', 'sound.js', 'scenes.js', 'gym.js'].includes(n))) for (const line of readFileSync(new URL(f, at), 'utf8').split('\n')) if (/emit\('parryready'/.test(line)) { where[f] = (where[f] || 0) + 1; assert.match(line, /answers\(|meetsHand\(/, `${f}: a twinkle that goes by something else`); }
  assert.deepEqual(where, { 'bigwitch.js': 1, 'game.js': 2, 'iceball.js': 1, 'icicles.js': 2, 'stone.js': 1, 'valkyrie.js': 1 });
});

// One slash sends back all of a wave, so you hear and feel it once. The widest icicles used to be out of its reach, and went back with a second one.
test('A slash on the ting of a blast is one parry, with nothing of the wave left over', () => {
  for (const id of ['grand-sun-back', 'grand-sun-crowd']) { const st = new Stage(city, SCENES.find((x) => x.id === id)), g = st.game, emit = g.emit.bind(g); let n = 0; g.emit = (type, d = {}) => { if (type === 'parry') { n++; assert.ok(g.giants.every((t) => (t.shards || []).every((s) => s.back)), `${id}: some were left`); } emit(type, d); }; for (let i = 0; i < 280; i++) st.tick(); assert.equal(n, 1, id); }
});
