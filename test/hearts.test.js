// Four hearts, what takes them and what gives them back, and which giants come.
import test from 'node:test';
import assert from 'node:assert/strict';
import { V, charge, fresh, run } from './help.js';
import { SCENES } from '../src/scenes.js';
import { readFileSync } from 'node:fs';
import { diedAs } from '../src/effects.js';
import { HEARTS, SCORE, SPAWN } from '../src/config.js';

const hit = (g, kind, t = g.addGiant(V(0, 0, 60), 0)) => { t.roam = () => {}; g.player.stun = null; g.player.stunSafe = -9; g.knock(kind, t, V(0, 0, 1)); return t; };
const kill = (g, o = {}) => { const t = g.addGiant(V(0, 0, -90), 0, !!o.warrior); if (o.saw) t.alert = 100; g.swing = { full: true }; g.killGiant(t, 45, 0); return g.events.filter((e) => e.type === 'kill').pop(); };
test('A kick takes two hearts and a grab one, and every kill gives one back up to four', () => {
  const g = fresh(V(0, 40, 0)); assert.equal(g.hearts, 4); g.hurt(HEARTS.grab, null); assert.equal(g.hearts, 3); kill(g); assert.equal(g.hearts, 4); kill(g); assert.equal(g.hearts, HEARTS.full); hit(g, 'kick'); assert.equal(g.hearts, 2); assert.equal(g.over, null);
});
test('With no hearts left she flies from the blow, goes down and the run is over, and nothing gives them back', () => {
  const g = fresh(V(0, 6, 60)); g.hearts = 2; const t = hit(g, 'kick'); assert.equal(g.hearts, 0); assert.ok(!g.over, 'she still flies'); g.heal(); assert.equal(g.hearts, 0); const log = run(g, 200, () => ({})); assert.equal(g.over?.how, 'beaten'); assert.ok(log.some((e) => e.type === 'dead')); assert.ok(g.player.pos.y < 2 && g.player.dead); void t;
});
test('A grab takes one heart but never the last', () => {
  for (const [had, left] of [[4, 3], [3, 2], [2, 1], [1, 1]]) { const g = fresh(V(0, 1.03, 6)), t = g.addGiant(V(0, 0, 0), 0); t.alert = 100; g.hearts = had; for (let i = 0; i < 400 && !g.player.grabbed && !g.over; i++) { g.player.pos.set(...t.hand('R').toArray()); g.player.prevPos.copy(g.player.pos); t.contact = 0; Object.defineProperty(t, 'liveHands', { value: ['R'], configurable: true }); g.checkGiantHits(); } assert.ok(g.player.grabbed); assert.equal(g.hearts, left); }
});
test('Warriors come once you have killed a few, dealt out evenly', () => {
  const g = fresh(); const deal = (kills, n) => { g.kills = kills; let k = 0; for (let i = 0; i < n; i++) k += g.warriorNext(); return k; }; assert.equal(deal(0, 20), 0); const share = SPAWN.warriors.at(-1)[1]; assert.ok(Math.abs(deal(99, 30) - 30 * share) <= 1);
});
test('A warrior pays more, and so does a giant that never knew she was there', () => {
  const g = fresh(V(0, 40, 0)), own = (o) => { g.streak = 0; g.swing = null; return kill(g, o); }, plain = own({ saw: true }), sly = own({}), big = own({ saw: true, warrior: true }); assert.equal(sly.points - plain.points, SCORE.stealth); assert.equal(big.points - plain.points, SCORE.warrior); assert.equal(sly.bonuses.stealth, SCORE.stealth);
});
test('All four limbs off and then the neck is Tortured, on a giant and a warrior, and it takes all four', () => {
  for (const warrior of [false, true]) for (const left of [null, 'L', 'R', 'feet', 'foot']) {
    const g = fresh(V(0, 40, 0)), t = g.addGiant(V(0, 0, 60), 0, warrior); t.helmet = false; for (const k in t.armor) t.armor[k] = false; if (left !== 'feet') t.hurtKnee(left === 'foot' ? 'L' : 'both'); for (const s of ['L', 'R']) if (s !== left) t.hurtHand(s); run(g, 150); g.swing = { full: true }; g.passes = [];
    g.cut(t, 'neckSpot', 0, 20); const e = g.events.find((x) => x.type === 'kill'); assert.ok(e); assert.equal(e.rank === 'tortured', !left, `${left} left: ${e.rank}`); if (!left) { assert.equal(t.downAs, 'back'); assert.ok(e.points >= SCORE.tortured && !e.from); }
  }
});
test('Every way to die has its own word, and nothing on the screen gives tips', () => {
  assert.deepEqual(['eaten', 'stomped', 'beaten', 'frozen'].map(diedAs), ['Eaten', 'Stomped', 'Beaten', 'Frozen']); // Mike, of the tips there: "Get rid of that"
  assert.doesNotMatch(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /overTip|id="tip"/);
});
test('The Gallery’s timeline has a label for everything new a scene is about', () => {
  const gym = readFileSync(new URL('../src/gym.js', import.meta.url), 'utf8').match(/const MARKS = \{(.*)\}/)[1]; for (const s of SCENES) for (const e of s.events || []) if (['helmet', 'armor', 'hurt', 'healed', 'alerted', 'call', 'ropegrab', 'flat', 'propup', 'getup'].includes(e)) assert.match(gym, new RegExp(`[ ]${e}: '`), `${s.id}: ${e}`);
});
test('A giant can be killed or cut at any moment of its climb out of the snow', () => {
  for (const at of [0.9, 1.6, 2.4, 3.6]) for (const what of ['kill', 'knee', 'hand']) { const g = fresh(V(0, 40, 0)), t = g.addGiant(V(0, 0, 60), 0); t.climbOut(); run(g, Math.round(at * 50)); if (what === 'kill') g.killGiant(t, 30, 0); else if (what === 'knee') t.hurtKnee('L'); else t.hurtHand('L'); run(g, 400); assert.ok(Number.isFinite(t.pose.pelvisY), `${what} at ${at}`); if (what !== 'kill') assert.notEqual(t.downAs, 'snow', `${what} at ${at}`); }
});
// Mike: "Let's have a thing called spawn camped for when you kill someone that is still crawling out of the ground".
test('Killing one that is still climbing out of the ground pays Spawn Camped in place of Stealth, and it can be cut the whole way out', () => {
  let n = 0; for (let wait = 0; wait < 260; wait += 20) { const g = fresh(V(0, 40, 0)), t = g.addGiant(V(0, 0, 85), 0); t.climbOut(); run(g, wait); if (!t.climbing) break; if (t.buried) continue; n++; const at = t.point('neckSpot'); g.player.reset(at.clone().add(V(0, 0.6, 0.6)).setY(Math.max(at.y + 0.6, 0.6))); charge(g.player); assert.ok(g.partsInReach(t).some((c) => c.part === 'neckSpot') || t.covers(g.player.pos), `${wait}: can't reach its neck`); g.killGiant(t, 10, null); const e = g.events.find((q) => q.type === 'kill'); assert.equal(e.bonuses.camped, SCORE.camped); assert.ok(!e.bonuses.stealth); }
  assert.ok(n > 6, `${n}`); const g = fresh(V(0, 40, 0)), t = g.addGiant(V(0, 0, 85), 0); g.killGiant(t, 10, null); const e = g.events.find((q) => q.type === 'kill'); assert.ok(!e.bonuses.camped && e.bonuses.stealth);
});

// Mike: "When you die from damage, it should show beaten or whatever before you hit the ground."
test('The word is up the moment the last heart goes, whatever took it, and stays till she is down', async () => {
  const els = {}, el = () => { const c = new Set(), e = { style: { setProperty() {} }, dataset: {}, children: [], firstElementChild: {}, getAnimations: () => [], append(...k) { for (const x of k) e.textContent += x.textContent ?? x; }, addEventListener() {}, getBoundingClientRect() {}, animate: () => ({ cancel() {} }), textContent: '', classList: { contains: (n) => c.has(n), add: (...n) => n.forEach((x) => c.add(x)), remove: (...n) => n.forEach((x) => c.delete(x)), toggle: (n, on) => (on ? c.add(n) : c.delete(n)) } }; Object.defineProperty(e, 'className', { get: () => [...c].join(' '), set: (v) => { c.clear(); v.split(' ').filter(Boolean).forEach((x) => c.add(x)); } }); Object.defineProperty(e, 'innerHTML', { get: () => '', set: () => { e.textContent = ''; } }); return e; };
  const was = globalThis.document; globalThis.document = { getElementById: (id) => (els[id] ||= el()), createElement: el }; const { Hud } = await import('../src/hud.js');
  const see = (g, start) => { for (const k in els) delete els[k]; const hud = Object.create(Hud.prototype); Object.assign(hud, { effects: { clear() {}, hit() {}, also() {}, killUp: false }, last: {}, report: null }); const p = g.player, log = []; let up = null, off = null, gone = false; start(); for (let i = 0; i < 400 && !g.over; i++) { for (const e of g.events) { log.push(e.type); hud.react(e, g); } g.events.length = 0; const word = els.shout?.classList.contains('on') ? els.shout.textContent : ''; if (g.hearts <= 0 && up === null) { up = word; off = p.pos.y; } else if (up !== null && word !== up) gone = true; run(g, 1, () => ({})).forEach((e) => { log.push(e.type); hud.react(e, g); }); } return { up, off, gone, end: els.shout?.textContent, how: g.over?.how, log }; };
  try {
    for (const kind of ['kick', 'wolf']) { const g = fresh(V(0, 14, 60)); g.hearts = 1; const r = see(g, () => hit(g, kind)); assert.equal(r.up, 'Beaten', kind); assert.ok(r.off > 5, 'still in the air'); assert.ok(!r.gone, `${kind}: it went away`); assert.equal(r.how, 'beaten'); assert.equal(r.end, 'Beaten'); }
    { const g = fresh(V(0, 14, 60)); g.hearts = 1; const w = g.addWitch(V(0, 20, 20)); const r = see(g, () => { w.spell = { pos: g.player.pos.clone(), was: g.player.pos.clone(), vel: V(0, 0, 10), far: 0 }; w.touches = () => true; Object.defineProperty(w, 'coming', { value: true, configurable: true }); g.checkSpells(); Object.defineProperty(w, 'coming', { value: false, configurable: true }); }); assert.equal(r.up, 'Frozen'); assert.ok(!r.gone); assert.equal(r.how, 'frozen'); }
  } finally { globalThis.document = was; }
});
// Mike, 2027-01-01: "no 'frozen' or 'stunned' other than on death".
test('The screen only says Frozen when she dies of it, and never Stunned', async () => { const { readFileSync } = await import('node:fs'); for (const f of ['hud', 'main', 'tutorial', 'effects', 'replay']) { const said = readFileSync(new URL(`../src/${f}.js`, import.meta.url), 'utf8').match(/['"`](Frozen|Stunned)\b/g) || []; assert.equal(said.length, f === 'effects' ? 1 : 0, f); } });
