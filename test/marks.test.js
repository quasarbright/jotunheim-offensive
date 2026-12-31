import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MARK, PRONGS, clearOfDot } from '../src/marks.js';
import { SLASH } from '../src/config.js';
import { V, fresh, run, has, charge, FORWARD } from './help.js';

// How the marks are laid out.
test('The prongs are three, clear of the dot in the middle', () => { assert.equal(PRONGS.match(/rotate\(/g).length, 3); assert.ok(MARK.prong[0] > 5.6); });
test('Prongs near the dot stay right around it until there’s room, and don’t flicker', () => { assert.equal(clearOfDot(12, 9), false); assert.equal(clearOfDot(23, 0), false); assert.equal(clearOfDot(23, 0, true), true); assert.equal(clearOfDot(26, 0), true); assert.ok(MARK.dot[0] >= MARK.prong[1] + 5.6); });
// Mike, 12-31: "get rid of the whole thing that shows what you're about to chop and when it's good."
test('Nothing on the screen says what a slash would cut, or when', () => { for (const f of ['src/hud.js', 'src/tutorial.js', 'index.html', 'style.css', 'touch.css', 'tutorial.css']) assert.doesNotMatch(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), /slashTargets|spellMark|turns red|id="targets"|\.target\.on/, f); });

// What `slashTargets` says is what a slash cuts. Nothing draws it. Each run lets go on some frame, and the list from just before is held against what happened.
const parts = (log) => log.flatMap((e) => (e.type === 'kill' ? [`${e.giant.id}neckSpot`] : e.type === 'eyes' ? [`${e.giant.id}eyes`] : e.type === 'knee' ? [`${e.giant.id}calf${e.side}`] : e.type === 'evade' ? [`${e.giant.id}hand`] : [])).sort();
const still = (t) => { t.roam = () => {}; t.tryAttack = t.tryBite = () => false; return t; };
const names = (list, now = true) => list.filter((c) => c.now || !now).map((c) => c.giant.id + c.part.replace(/^hand.$/, 'hand')).sort();
function letGo(set, z) { // flies on with the slash held, lets go at `z`
  const { g, look = FORWARD } = set(), p = g.player; for (let i = 0; i < 200 && p.pos.z > z; i++) run(g, 1, () => ({ slash: true, y: 1, look: look.clone() })); const list = g.slashTargets(), log = run(g, 30, () => ({ y: 1, look: look.clone() })); return { list, log, g };
}
const necks = (w) => () => { const g = fresh(V(0, 15.5, 115)); for (const x of [-w, w]) still(g.addGiant(V(x, 0, 85), 0)); g.player.vel.set(0, 2, -30); return { g }; };
const heels = (x, fast = -34) => () => { const g = fresh(V(x, 1.3, 130)); still(g.addGiant(V(0, 0, 85), 0)); g.player.vel.set(0, 0, fast); return { g }; };
for (const [what, set, zs] of [['two necks', necks(2.4), [90, 89, 88, 87, 86]], ['two necks further apart', necks(2.55), [90, 88, 87.5, 87, 86.5, 86]], ['both heels', heels(0), [92, 90, 89, 88, 87.5, 87, 86.5]], ['one heel in reach', heels(3), [92, 90, 89, 88, 87.5, 87]], ['one heel, then the other', heels(1.5), [92, 90, 89, 88, 87.5, 87]]])
  test(`A full charge cuts everything with a red circle: ${what}`, () => { let two = 0; for (const z of zs) { const { list, log } = letGo(set, z), red = names(list), cut = parts(log); if (log.some((e) => e.type === 'kill' && e.red)) continue; /* a red one kills him, whatever it was marked on */ two = Math.max(two, red.length); assert.ok(red.every((n) => cut.includes(n)), `at ${z}: red on ${red}, cut ${cut}`); } assert.equal(two, what === 'one heel in reach' ? 1 : 2, `at most ${two} red`); });
test('Until an axe is ready there is one mark, whatever is near', () => { const { g } = necks(1.2)(), p = g.player; let most = 0; for (let i = 0; i < 80; i++) { run(g, 1, () => ({ slash: p.pos.z < 95 })); if (!p.ready) most = Math.max(most, g.slashTargets().length); } assert.equal(most, 1); });
test('Something out of reach has no second mark, and one she’s flying into gets it white first', () => {
  const { g } = necks(2.4)(), p = g.player, seen = []; for (let i = 0; i < 60 && p.pos.z > 86; i++) { run(g, 1, () => ({ slash: true, y: 1 })); const b = g.slashTargets()[1]; seen.push(!b ? '-' : b.now ? 'red' : 'white'); } assert.equal(seen.filter((s, i) => s !== seen[i - 1]).join(' '), '- white red');
  const far = letGo(necks(9), 87); assert.equal(far.list.length, 1);
});
test('Reading the marks changes nothing in the game', () => { const go = (look) => { const { g } = necks(2.4)(); for (let i = 0; i < 70; i++) { run(g, 1, () => ({ slash: i < 40, y: 1 })); if (look) g.slashTargets(); } return JSON.stringify([g.player.pos, g.player.vel, g.score, g.giants.map((t) => t.dead)]); }; assert.equal(go(true), go(false)); });
// A hand on its way to her.
const reach = (press) => { const g = fresh(), t = g.addGiant(V(0, 0, 4), 0), p = g.player; p.reset(V(0, 11, -3), Math.PI); let red = null, marked = 0; for (let i = 0; i < 300; i++) { const list = g.slashTargets(), h = list.find((c) => c.part.startsWith('hand')); if (h) marked++; if (h?.now) red ??= i; const log = run(g, 1, () => { p.pos.set(0, 11, -3); p.vel.set(0, 0, 0); return { look: V(0, 0, 1), ...press(red !== null, i) }; }); if (has(log, 'evade')) return { cut: true, marked, t }; if (p.grabbed) return { cut: false, marked, red }; } return { marked }; };
test('A hand reaching for her gets a mark, and slashing once it’s red cuts it, held or fresh', () => {
  const held = reach((red, i) => ({ slash: !red && i > 40 })); assert.ok(held.cut, 'held'); assert.ok(held.marked > 10); const tap = reach((red) => ({ slashTap: red, slash: false })); assert.ok(tap.cut, 'a fresh press');
});
// Mike: "my crosshair said skull, but I ended up hitting the eyes".
test('A slash let go while the mark shows the skull never cuts the eyes, from anywhere in front', () => {
  let cut = 0; for (const full of [true, false]) for (const x of [-3, -1.5, 0, 1.5, 3]) for (const y of [-1, 1, 3]) for (const at of [4, 6, 8]) { const g = fresh(), t = g.addGiant(V(0, 0, 85), 0), p = g.player; t.roam = () => {}; t.tryBite = t.tryAttack = () => false; const e = t.point('eyes'), from = e.clone().add(V(x * 3, y * 2, -16)), way = e.clone().sub(from).normalize(); p.reset(from); p.vel.copy(way).multiplyScalar(28); if (full) charge(p); let shown = null, go = false;
    const log = run(g, 70, () => { if (!go) { shown = g.slashTargets()[0]?.part; go = p.pos.distanceTo(e) < at; } return { look: way, slash: !go }; }); if (shown === 'neckSpot') { cut += log.some((k) => k.type === 'kill'); assert.ok(!log.some((k) => k.type === 'eyes'), `${full} ${x} ${y} ${at}`); } }
  assert.ok(cut > 5, `${cut}`);
});
// Mike, 2026-12-27: "I had a red crosshair on the skull, but then I released my mouse and then it missed." In Focus her swing was over in a third of the time she needed to get there.
test('In Focus a red circle keeps its word from as far as it shows, also on a giant that moves a little', () => {
  let reds = 0; for (const speed of [30, 58, 80]) for (const move of [0, 3]) for (const from of [30, 24, 18, 14, 10, 7, 5, 3]) {
    const g = fresh(V(0, 15.5, 85 + from)), t = still(g.addGiant(V(1.5, 0, 85), 0)), p = g.player; g.world.gravity = 0; p.vel.set(0, 0, -speed); p.slowed = 1.2; charge(p); run(g, 1, () => ({ slash: true, y: 1, look: FORWARD.clone() }));
    const red = g.slashTargets().some((c) => c.part === 'neckSpot' && c.now), log = run(g, 40, () => { t.pos.x += move * 0.02; return { y: 1, look: FORWARD.clone() }; }); if (red) { reds++; assert.ok(has(log, 'kill'), `${speed} m/s, ${from} m away, he moves at ${move}`); }
  }
  assert.ok(reds > 15, `red ${reds} times`);
});
