// The small witch's sisters: one wave of five icicles, and one of the dead at a time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, city, fresh, input, has } from './help.js';
import { FEW, MANY, waveOf } from '../src/icicles.js';
import { SISTERS, SmallSun, SmallQueen } from '../src/coven.js';
import { bury } from '../src/graves.js';
import { SisterArt } from '../src/art/smallhex.js';
import { Game } from '../src/game.js';
import { HEX, TETHER, TICK } from '../src/config.js';
import { THREE, dir } from '../src/math.js';

const AT = V(0, 20, 150);
const met = (guise, { dead = [], at = V(0, 22, 100) } = {}) => { const g = fresh(AT.clone()); for (const k of dead) { const t = { giant: () => g.addGiant(V(4, 0, 104), 0), ride: () => g.addValkyrie(V(-6, 20, 110)), big: () => g.addBigWitch(V(0, 14, 90), 'sun') }[k](); g.giants.pop(); bury(g, t); } const t = g.addWitch(at.clone(), guise); t.here = 1; t.away = 99; t.next('wait', 0.05); g.events.length = 0; return { g, t, p: g.player }; };
const play = ({ g, t, p }, secs, { slash = () => false, each = () => {}, at = AT } = {}) => { const log = []; for (let i = 0; i < secs / TICK; i++) { p.pos.copy(at); p.prevPos.copy(at); p.vel.set(0, 0, 0); p.stun = p.frozen = null; g.hearts = 3; if (slash(t, p)) { p.primed = false; p.slash = 0.05; p.cutHands = [true, false]; } g.tick(input(p, { look: dir(t.point('chest').sub(at)) })); each(i * TICK); log.push(...g.events.map((e) => ({ ...e, when: i * TICK }))); g.events.length = 0; } return log; };

test('The small winter sun fires one wave of five icicles after a buildup, and it costs a heart', () => {
  const m = met('sun'); let most = 0; const log = play(m, HEX.sun.build + 3, { each: () => { most = Math.max(most, m.t.shards.length); } }), fire = log.filter((e) => e.type === 'volley'); assert.ok(m.t instanceof SmallSun); assert.equal(fire.length, 1); assert.equal(most, waveOf(FEW)); assert.ok(waveOf(FEW) < waveOf(MANY) / 3); assert.ok(fire[0].when > HEX.sun.build * 0.9); assert.equal(log.filter((e) => e.type === 'hurt').length, 1); assert.ok(!has(log, 'throw') && !has(log, 'gather'));
  assert.equal(play(m, HEX.sun.grow + HEX.sun.rest + HEX.sun.build).filter((e) => e.type === 'volley').length, 1); // and again, once it has grown back
});
test('The ting comes before her wave gets to you, and a slash sends it back and kills her', () => {
  const m = met('sun'), { g, t, p } = m, log = []; let held = 0; for (let i = 0; i < 7 / TICK && !t.dead; i++) { p.pos.copy(AT); p.prevPos.copy(AT); p.vel.set(0, 0, 0); if (!held && g.spellMark().some((c) => c.now)) held = 12; g.tick(input(p, { look: dir(t.point('chest').sub(AT)), slash: held > 1 })); if (held) held--; log.push(...g.events); g.events.length = 0; }
  assert.ok(has(log, 'parryready') && has(log, 'kill') && t.dead, 'she lived'); assert.equal(t.rank, 'returned'); assert.ok(!has(log, 'hurt'));
});
test('The small queen gets one up at a time, the hardest first and never a big witch, and nobody else while he lives', () => {
  const m = met('dead', { dead: ['giant', 'big', 'ride'] }), log = play(m, 30), up = log.filter((e) => e.type === 'raised'); assert.ok(m.t instanceof SmallQueen); assert.equal(up.length, 1); assert.equal(up[0].what, 'ride'); const o = up[0].giant; assert.equal(o.by, m.t);
  m.g.killGiant(o, 30, 0); const next = play(m, TETHER.again + 0.5).filter((e) => e.type === 'raised'); assert.deepEqual(next.map((e) => e.what), ['ride']); // the same one, and nobody else
});
test('Kill the small queen and the one she raised falls to bits, and halfway through nobody gets up', () => {
  const m = met('dead', { dead: ['giant'] }), log = play(m, 20), o = log.find((e) => e.type === 'raised').giant; m.g.killGiant(m.t, 30, 0); const after = play(m, 4); assert.ok(o.dead && o.rank === 'crumbled' && has(after, 'crumble')); assert.equal(m.g.graves.length, 0);
  const n = met('dead', { dead: ['giant'], at: V(0, 22, 104) }); play(n, 2); assert.equal(n.t.stage, 'raise'); n.g.killGiant(n.t, 30, 0); assert.ok(!has(play(n, 10), 'raised'));
});
test('One slash anywhere kills either of them, like the small witch', () => {
  for (const guise of SISTERS) { const { g, t, p } = met(guise); t.next('wait', 99); let dead = false; for (let i = 0; i < 40 && !dead; i++) { const q = t.point('body', AT).add(V(0, 0, 1.6)); p.pos.copy(q); p.prevPos.copy(q); p.vel.set(0, 0, 0); if (i === 2) { p.primed = false; p.slash = 0.05; p.cutHands = [true, false]; } g.tick(input(p, { look: V(0, 0, -1) })); dead = t.dead; } assert.ok(dead, guise); }
});
test('The three take turns, no more of them than before, and the small queen only comes when somebody lies dead', () => {
  const g = new Game(city, { seed: 3 }); g.kills = 8; const came = []; for (let i = 0; i < 6; i++) { if (i === 4) g.graves.push({ at: V(0, 0, 100), yaw: 0, what: 'giant', kind: 0, left: 99, up: false }); g.hexIn = 0; g.conjure(); g.hexIn = 0; g.conjure(); assert.equal(g.giants.length, 1); came.push(g.giants.pop().guise || 'star'); } assert.deepEqual(came, ['star', 'sun', 'star', 'sun', 'dead', 'star']);
  for (const [meet, k] of [['witch', 'star'], ['smallsun', 'sun'], ['smallqueen', 'dead']]) { const o = new Game(city, { seed: 3 }); o.meets = meet; o.hexIn = 0; o.conjure(); assert.equal(o.giants[0].guise || 'star', k); assert.equal(o.graves.length > 0, k === 'dead'); }
});
test('Both are drawn through all they do, and come apart when they die', () => {
  for (const guise of ['sun', 'dead']) { const m = met(guise, { dead: ['giant'] }), art = Object.assign(new SisterArt(new THREE.Scene(), guise), { eye: AT.clone() }); play(m, 12, { each: () => art.update(m.t, 1, TICK) }); assert.ok(art.group.visible); let broke = 0; art.onBreak = () => broke++; m.t.kill(); art.end('cut', V(1, 0, 0), AT, V(0, 0, -5)); for (let i = 0; i < 100; i++) art.update(m.t, 1, TICK); assert.equal(broke, 1); art.dispose(); }
});
