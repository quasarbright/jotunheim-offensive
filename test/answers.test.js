// The star and the dark blue on something she can send back: as long as they're there, a slash right now does it, with her axes drawn back already or not.
// Mike, 2027-01-01: "I slash at an ice tracker that turned dark blue for parry, and then it didn't actually parry."
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, fresh, input } from './help.js';
import { dir } from '../src/math.js';
import { TICK } from '../src/config.js';
import { answers } from '../src/parry.js';
import { FEW, MANY, burstOf, glints, nextShard, starred } from '../src/icicles.js';
import { Icicles } from '../src/art/bighex.js';
import { THREE } from '../src/math.js';

const AT = () => V(0, 150, 0), sun = (t) => { t.here = 1; t.next('shine', 1); return t; }, shines = (t, p) => !!starred(t, p) || glints(t, p);
const KINDS = {
  'ice tracker': [(g) => { const t = g.addWitch(AT(), 'star'); t.here = 1; t.next('gather', 0.05); return t; }, (t) => !!t.spell && !t.spell.back && t.spell.ready],
  'small witch’s icicles': [(g) => sun(g.addWitch(AT(), 'sun')), shines], 'winter sun’s icicles': [(g) => sun(g.addBigWitch(AT(), 'sun')), shines],
  'valkyrie’s spear': [(g) => { const t = g.addValkyrie(AT()); t.next('cry', 0.3); return t; }, (t) => t.charging && !t.met && t.ready],
};
// Flies on as `way` says and slashes at step `press`, or never. Gives back the steps with the star on it, how often it tinged, and how it ended.
function play([add, lit], { speed, a, turn }, held, press) {
  const g = fresh(V(0, 150, 60)), p = g.player, t = add(g), on = []; let tings = 0, way = a; p.vel.set(Math.sin(a) * speed, 10, Math.cos(a) * speed);
  for (let i = 0; i < 260; i++) {
    g.grandIn = g.hexIn = g.gazeIn = g.rideIn = 1e9; if (turn && !p.stun) { way += turn * TICK; const s = Math.hypot(p.vel.x, p.vel.z); p.vel.x = Math.sin(way) * s; p.vel.z = Math.cos(way) * s; }
    g.tick(input(p, { look: dir(t.pos.clone().sub(p.pos)), slash: held && !(i >= press), slashTap: !held && i === press })); const all = g.events.splice(0).map((e) => e.type); tings += all.filter((e) => e === 'parryready').length;
    if (all.includes('parry')) return { on, tings, end: 'parry' }; if (all.includes('hurt') || all.includes('spellhit')) return { on, tings, end: 'hit' }; if (lit(t, p)) on.push(i + 1);
  }
  return { on, tings, end: null };
}
const WAYS = [{ speed: 0, a: 0 }, ...[10, 25, 40].flatMap((speed) => [0, Math.PI / 2, 2.4].flatMap((a) => [0, 1].map((turn) => ({ speed, a, turn }))))];
for (const [name, kind] of Object.entries(KINDS)) for (const held of [false, true]) test(`While the ${name} can be sent back it says so, and a slash then always does it, ${held ? 'with her axes drawn back' : 'from scratch'}`, () => {
  let met = 0; for (const way of WAYS) {
    const all = play(kind, way, held); if (all.end !== 'hit') continue; met++; const say = `${way.speed} m/s, ${way.a}, turning ${way.turn}`, on = all.on; assert.ok(on.length * TICK >= 0.1 && on.length * TICK < 0.4, `${say}: ${on.length * TICK} s`); assert.ok(all.tings >= 1 && all.tings <= (name.startsWith('winter') ? 2 : 1), `${say}: ${all.tings} tings`); // the big one's next wave has its own
    for (const k of [0, on.length >> 1, on.length - 2]) assert.equal(play(kind, way, held, on[k]).end, 'parry', `${say}, ${k} of ${on.length}`);
  } assert.ok(met >= 4, String(met));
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
