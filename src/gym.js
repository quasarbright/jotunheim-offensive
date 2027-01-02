// The gallery page (gallery.html, once the gym): plays any staged scene through the real rules and the real drawing, from any side and at any speed.
// main.js runs a whole game; this runs one scene over and over. `happened` and `draw` do what main.js does with each step.
import './saves.js';
import { drawDisplay } from './art/display.js';
import { V, clamp, lerp } from './math.js';
import { PARRY, RANK, TICK, LAND } from './config.js';
import { buildCity } from './city.js';
import { View } from './render.js';
import { Clock } from './clock.js';
import { Winder } from './wind.js';
import { Sound, quietFall } from './sound.js';
import { MenuSound } from '../ui/menu-sound.js';
import { Stage } from './stage.js';
import { SCENES } from './scenes.js';
import { ALSO, listed } from './moves.js';
import { ANGLES, Orbit } from './orbit.js';
import { keyName } from './keys.js';
import { ASKED } from './art/look.js';
const keep = (to) => { const u = new URL(to, location.href); if (ASKED) u.searchParams.set('look', ASKED); return u.href; }; // the look you asked for stays on between the gym and the game

const $ = (id) => document.getElementById(id), make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const ICONS = { prev: 'M19 5v14L9 12zM5 5v14', next: 'M5 5v14l10-7zM19 5v14', back: 'M15 6l-6 6 6 6', on: 'M9 6l6 6-6 6', play: 'M7 4l13 8-13 8z', pause: 'M8 5v14M16 5v14', again: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5', slower: 'M5 12h14', faster: 'M5 12h14M12 5v14', loud: 'M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14', quiet: 'M11 5L6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6', close: 'M6 6l12 12M18 6L6 18', list: 'M4 6h16M4 12h16M4 18h16', out: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6' };
const icon = (name, solid = false) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', solid ? 'i solid' : 'i'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONS[name]); s.append(p); return s; };
const button = (label, tip, onclick, ...kids) => { const b = make('button', { type: 'button', onclick }, ...kids); b.setAttribute('aria-label', label); if (tip) b.dataset.tooltip = tip; return b; };
const touch = matchMedia('(hover: none)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// --- the page --------------------------------------------------------------------------------------
const groups = listed(SCENES), scenes = groups.flatMap((g) => g.scenes).filter((s) => !s.play);
const SPEEDS = [0.0625, 0.125, 0.25, 0.5, 1, 2], NAMES = { 0.0625: '1/16×', 0.125: '1/8×', 0.25: '1/4×', 0.5: '1/2×', 1: '1×', 2: '2×' };
const MARKS = { firedraw: 'Draws the sword', fireslash: 'Fire slash', firehit: 'It burns him', spearup: 'Raises the spear', spearthrow: 'Throws', spearhit: 'Spear hits', spearstick: 'Sticks', inhale: 'Breathes in', exhale: 'Blows', plate: 'Armor breaks', sniff: 'He sniffs', horn: 'Blows his horn', drumup: 'Swings the drum round', beat: 'Beat', wardup: 'They turn black', ward: 'Rings off', wardbreak: 'The black flies off', drumbreak: 'Drum breaks', swipe: 'He swipes', scoop: 'Scoops up ice', hurl: 'Throws it', ballbreak: 'It breaks', howl: 'He howls', wolfbite: 'He bites', ram: 'Hits the wall', maim: 'Leg off', appear: 'She appears', fade: 'She fades', gather: 'She gathers', throw: 'She throws', parry: 'Sent back', spellhit: 'Spell hits', spellbreak: 'Spell breaks', frozen: 'Turns to ice', gust: 'Wind turns her back', icebreak: 'Ice breaks', jump: 'Jump', land: 'Lands', slide: 'Slides', wallswing: 'Swings round', fire: 'Fires', attach: 'Catches', release: 'Lets go', burst: 'Dash', noburst: 'No runes', nohook: 'No hook', wallrun: 'On the wall', walljump: 'Jumps off', wallslam: 'Slams', vault: 'Over the edge', wallflip: 'Front flip', gape: 'Mouth opens', wallslide: 'Slides down', launch: 'Off the top', treeshakes: 'Snow falls', slash: 'Swings', armorhit: 'Armor cracks', kill: 'Kill', eyes: 'Eyes cut', knee: 'Leg cut', evade: 'Hand cut', sever: 'Hand chopped off', grabbed: 'Grabbed', escape: 'Breaks free', tug: 'Tugs', dead: 'Dead', helmet: 'Helmet breaks', armor: 'Armor breaks', hurt: 'Loses hearts', healed: 'A heart back', alerted: 'Notices her', call: 'Roars', ropegrab: 'Has the rope', flat: 'On his back', propup: 'Props himself up', getup: 'Gets up', stun: 'Stunned', bump: 'Hits the body', spawn: 'Arrives', attack: 'Attacks', miss: 'Misses', treehit: 'Chop', treegoes: 'Tips over', treelands: 'Crashes down', treeslides: 'Slides', treebreaks: 'Breaks on a giant' };
let city, view, hud, stage, scene, sound = null, info = null, playing = true, speed = 1, clockTime = 0, angle = 'Default', chosen = null, side = 0, follow = null, dirty = true, last = 0, wantTick = null, ratio = Math.min(devicePixelRatio || 1, 2), slow = 0;
const clock = new Clock(), orbit = new Orbit(), ui = {};

// A side you picked stays picked from scene to scene. Otherwise each scene opens on its own best angle.
function open(s) {
  scene = s; info = Stage.log(city, s); stage = new Stage(city, s); angle = s.view === 'game' ? 'Game' : chosen || 'Default'; follow = null;
  history.replaceState(null, '', '#' + s.id); $('title').textContent = s.name; $('open').firstChild.textContent = s.name;
  for (const [x, b] of ui.items) { const on = x === s; b.toggleAttribute('aria-current', on); if (on) { b.setAttribute('aria-current', 'true'); const d = b.closest('details'); if (!d.open) d.open = true; b.scrollIntoView({ block: 'nearest' }); } }
  $('seek').max = lastTick(); drawMarks(); restart(); aim(); centerPicture(); if (playing) refresh(); else pause(false);
}
function restart() { stage.reset(); view.reset(); hud.reset(); clock.reset(); clockTime = 0; if (sound) sound.hush(); winder.cancel(); dirty = true; }
// The main moments, written over the line where they happen, as many as fit.
function drawMarks() {
  const box = $('marks'), wide = box.clientWidth, n = scene.time * 50; box.textContent = ''; const was = {};
  const rank = (e) => (['kill', 'treeslides'].includes(e.type) ? -1 : ['knee', 'evade', 'sever', 'grabbed', 'escape', 'dead', 'stun', 'treehit', 'treegoes', 'treelands', 'treebreaks', 'launch', 'treeshakes'].includes(e.type) ? 0 : ['fire', 'release', 'attack', 'bump'].includes(e.type) ? 2 : 1), all = info.log.filter((e) => MARKS[e.type] && !(e.type === 'land' && e.tick < 5) && (e.tick - (was[e.type] ?? -99) > 6 && (was[e.type] = e.tick, true)));
  const placed = []; for (const e of all.sort((a, b) => rank(a) - rank(b) || a.tick - b.tick)) { const x = e.tick / n * wide, t = make('span', { textContent: e.type === 'treehit' && e.by ? 'Knocks it' : e.type === 'plate' && !e.broken ? 'Armor cracks' : MARKS[e.type] }); box.append(t); const half = t.offsetWidth / 2, at = clamp(x, half - 8, wide - half + 8); if (placed.some((p) => Math.abs(p.at - at) < p.half + half + 8)) { t.remove(); continue; } placed.push({ at, half }); t.style.left = at + 'px'; const i = make('i'); i.style.left = x + 'px'; box.append(i); }
}

// --- the picture -------------------------------------------------------------------------------------
const inGame = () => angle === 'Game';
const giants = () => info.stage.game.giants.length || info.states.size, target = () => follow || (scene.on === 'hero' ? 'hero' : scene.on);
// Turns the camera to the picked side, or to the scene's own angle.
function aim() { const w = innerWidth - side; orbit.aim(stage, info, { on: target(), angle, aspect: w / innerHeight }); spots = null; dirty = true; }
// Spots on a giant only move once a step, so the camera goes from the last one to the next, and slow motion stays smooth.
let spots = null;
const looks = () => { const t = stage.game.giants[0]; return !t ? 0 : scene.faces === 'body' ? t.yaw : t.yaw + t.pose.twist + t.pose.headYaw; };
function focusOn(dt) {
  const on = target(); if (!spots || spots.tick > stage.ticks || spots.tick < stage.ticks - 1) { const now = Orbit.at(stage, info, on).clone(); spots = { was: now, now, turn: looks(), turned: looks(), tick: stage.ticks }; } else if (spots.tick < stage.ticks) spots = { was: spots.now, now: Orbit.at(stage, info, on).clone(), turned: spots.turn, turn: looks(), tick: stage.ticks };
  const part = playing ? clock.part : 1; if (scene.faces && angle === 'Default') { const by = spots.turn - spots.turned; orbit.face = spots.turned + Math.atan2(Math.sin(by), Math.cos(by)) * part; }
  orbit.follow(on === 'hero' ? Orbit.at(stage, info, on, part) : spots.was.clone().lerp(spots.now, part), on, dt);
}
// The words and frost run on the page's own animations. They follow the scene's clock, so they pause, slow and wind back with it.
// Plain fades (transitions) are left alone: they only follow what's showing.
const winder = new Winder($('view')), windAnimations = () => winder.wind(clockTime);
function happened(e, quiet) {
  const g = stage.game, p = g.player, chase = stage.chase; view.react(e, g); hud.react(e, g); if (sound && !quiet) sound.play(e, p);
  const size = e.type === 'kill' ? (['tortured', 'unfocused', 'returned'].includes(e.rank) ? 'shattered' : e.rank) : ['knee', 'evade', 'sever', 'helmet', 'armor'].includes(e.type) ? 'cut' : null;
  if (size && !calm) { if (!quiet && !e.sent && !e.afar) clock.hold((RANK.hold[size]) * Math.min(1, speed), e.type === 'kill'); /* no longer to the eye in slow motion, where it would look stuck */ if (e.type !== 'kill') chase.punch(1.5); else if (e.sent || e.afar) chase.punch(RANK.hit[size].zoom); else chase.hit(p, RANK.hit[size]); }
  if (e.type === 'burst') chase.burst(e.dir); else if (e.type === 'land' && e.hard && !calm) { if (!quiet) clock.hold(LAND.hold * Math.min(1, speed)); chase.slam(Math.min(1.5, e.fall / 22)); } else if (e.type === 'sever') chase.jolt(1);
  if (e.type === 'bump' && e.hard && !calm) chase.jolt(0.9);
  if (e.type === 'parry' && !e.more && !calm) { if (!quiet) clock.hold(PARRY.freeze * Math.min(1, speed), true); chase.punch(5); }
  if (e.type === 'wallslam' && !calm) { if (!quiet) clock.hold(LAND.hold * Math.min(1, speed)); chase.slam(0.8 + Math.min(0.5, e.speed / 80)); }
  if (e.punch && !calm) chase.leap(e.dir, e.punch);
  if (e.type === 'treehit') chase.jolt((e.big ? 0.7 : 0.4) * (e.by ? Math.max(0, 1 - e.point.distanceTo(p.pos) / 60) : 1)); else if (e.type === 'treelands' || e.type === 'treebreaks') chase.jolt(1.5 * Math.max(0, 1 - e.point.distanceTo(p.pos) / 60));
  if (e.type === 'drop') { const d = e.giant.pos.distanceTo(p.pos); if (d < 70) chase.jolt((1 - d / 70) * 1.5 * e.k); }
  if (e.type === 'step') { const d = e.giant.pos.distanceTo(p.pos); if (p.grounded && d < 70 && !quietFall(e)) chase.jolt((1 - d / 70) * (e.heavy ? 1.6 : 0.8)); } else if (e.type === 'grabbed') chase.jolt(1.4); else if (e.type === 'tug') chase.jolt(0.35);
}
function step(quiet = false) { for (const e of stage.tick()) happened(e, quiet); }
const lastTick = () => Math.round(scene.time * 50);
// Shows one moment. `dt` is how much of the scene's own time has passed since the picture before.
function draw(dt, real) {
  const g = stage.game, p = g.player, chase = stage.chase, a = playing ? clock.part : 1, game = inGame(), cam = view.camera; document.body.classList.toggle('ingame', game); document.body.classList.toggle('over', !!g.over); document.body.dataset.screen = game ? 'play' : 'gym';
  chase.draw(p, p.prevPos.clone().lerp(p.pos, a), a, dt); if (!game) focusOn(real); else if (cam.near !== 0.2) { cam.near = 0.2; cam.updateProjectionMatrix(); }
  view.update(g, game ? chase : orbit, a, playing ? clock.moved(dt) : dt); hud.update(g, view, dt); windAnimations(); if (sound) { if (playing) { sound.update(p, !!g.over); } else sound.hush(); } view.render(); $('seek').value = stage.ticks; $('seek').style.setProperty('--p', stage.ticks / lastTick() * 100 + '%');
}
// The subject sits a little above the middle, clear of the controls. The game's camera keeps to the middle, where its crosshair is.
function centerPicture() { const cam = view.camera, w = innerWidth - side, h = innerHeight, up = orbit.lift = inGame() ? 0 : w > 700 && h > 600 ? 45 : 30; if (up) cam.setViewOffset(w, h, 0, up, w, h); else cam.clearViewOffset(); }
// Goes to a moment. Going back means playing it again from the start, without the sound.
function seek(tick) {
  tick = clamp(tick, 0, lastTick()); if (tick < stage.ticks) restart(); clock.reset(); const from = stage.ticks;
  let owed = 0; while (stage.ticks < tick) { clockTime = (stage.ticks + 1) * TICK; step(true); if (++owed < 3 && stage.ticks < tick) continue; const dt = owed * TICK; owed = 0; focusOn(dt); stage.chase.draw(stage.game.player, stage.game.player.pos, 1, dt); view.update(stage.game, inGame() ? stage.chase : orbit, 1, dt); windAnimations(); } // the last few ticks too, or a small step would leave her pose behind
  clockTime = stage.ticks * TICK; dirty = true;
}
function loop(now) {
  requestAnimationFrame(loop); const raw = Math.min(0.1, (now - last) / 1000 || 0); last = now; if (document.hidden) return;
  if (wantTick !== null) { const to = wantTick; wantTick = null; seek(to); }
  if (playing) {
    const dt = raw * speed; clockTime += dt; clock.advance(dt, now / 1000, () => { if (stage.ticks < lastTick()) step(); });
    if (stage.ticks >= lastTick()) { restart(); orbit.jump = true; }
    draw(dt, raw);
    if (raw < 0.09 && raw > 0) { slow = lerp(slow, raw > 1 / 40 ? 1 : 0, 0.02); if (slow > 0.7 && ratio > 0.75) { ratio = Math.max(0.75, ratio * 0.8); slow = 0; resize(); } } // fewer pixels on a machine that can't keep up
  } else if (dirty) draw(0, 1);
  dirty = false;
}
function resize() { side = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--side')) || 0; hud.wide = hud.effects.wide = innerWidth - side; view.resize(innerWidth - side, innerHeight, ratio); if (!scene) return; centerPicture(); drawMarks(); dirty = true; }

// --- the controls ----------------------------------------------------------------------------------------
const pause = (on = playing) => { playing = !on; if (sound) { if (playing) sound.start(); else sound.pause(); } refresh(); };
const nudge = (by) => { if (playing) pause(true); wantTick = (wantTick ?? stage.ticks) + by; };
const go = (by) => open(scenes[(scenes.indexOf(scene) + by + scenes.length) % scenes.length]);
const faster = (by) => { speed = SPEEDS[clamp(SPEEDS.indexOf(speed) + by, 0, SPEEDS.length - 1)]; refresh(); };
const pick = (name) => { if (name === 'Default' && scene.view === 'game') { chosen = null; name = 'Game'; } angle = name; chosen = name === 'Default' || scene.view === 'game' ? null : name; aim(); centerPicture(); refresh(); };
function setSound() { if (woke) return; if (!sound) { sound = new Sound(0.7); sound.start(); if (!playing) sound.pause(); } else { sound.hush(); sound.pause(); sound = null; } refresh(); }
// Sound is on from the start. A browser keeps a page silent until the first click or key, so that starts it, and if it's the sound button or M it only does that. Mike: "in the gallery, have sound on by default".
let woke = false;
function wakeSound() {
  setSound(); const live = () => sound && sound.ctx && sound.ctx.state === 'running', wake = (e) => { if (!e.isTrusted) return; const asked = e.type === 'keydown' ? e.key === 'm' : ui.sound.contains(e.target), was = live(); if (sound && !was && playing) { sound.start(); woke = asked; setTimeout(() => { woke = false; }, 400); } removeEventListener('pointerup', wake, true); removeEventListener('keydown', wake, true); };
  addEventListener('pointerup', wake, true); addEventListener('keydown', wake, true);
}
function refresh() {
  for (const [name, b] of Object.entries(ui.angles)) b.setAttribute('aria-pressed', String(name === angle)); ui.angles.Default.disabled = scene.view === 'game'; ui.angles.Default.dataset.tooltip = scene.view === 'game' ? 'This scene is about what you see while playing' : 'This scene’s own angle (0)';
  ui.play.replaceChildren(icon(playing ? 'pause' : 'play', !playing)); ui.play.setAttribute('aria-label', playing ? 'Pause' : 'Play'); ui.play.dataset.tooltip = playing ? 'Pause (Space)' : 'Play (Space)';
  $('speed').textContent = NAMES[speed]; ui.slower.disabled = speed === SPEEDS[0]; ui.faster.disabled = speed === SPEEDS[SPEEDS.length - 1]; ui.slower.dataset.tooltip = ui.slower.disabled ? 'As slow as it goes' : 'Half the speed (−)'; ui.faster.dataset.tooltip = ui.faster.disabled ? 'As fast as it goes' : 'Twice the speed (+)';
  ui.sound.replaceChildren(icon(sound ? 'loud' : 'quiet')); ui.sound.setAttribute('aria-pressed', String(!!sound)); ui.sound.dataset.tooltip = sound ? 'Turn sound off (M)' : 'Turn sound on (M)'; ui.sound.setAttribute('aria-label', 'Sound');
  const both = giants() && scene.on !== 'lineup' && scene.on !== 'hook'; ui.who.hidden = !both || inGame(); const hero = target() === 'hero'; ui.hero.setAttribute('aria-pressed', String(hero)); ui.giant.setAttribute('aria-pressed', String(!hero));
  ui.own.hidden = !!scene.act; ui.own.href = `index.html?scene=${scene.id}`;
}
function controls() {
  const bar = (...kids) => make('div', { className: 'bar' }, ...kids), views = bar(); views.id = 'views'; ui.angles = {};
  for (const [name, tip] of [['Default', 'This scene’s own angle (0)'], ['Game', 'What you see while playing (G)'], ['Front', 'From the front (1)'], ['Behind', 'From behind (2)'], ['Left', 'From its left (3)'], ['Right', 'From its right (4)'], ['Above', 'From above (5)']]) views.append(ui.angles[name] = button(name, tip, () => pick(name), name));
  ui.hero = button('Follow the hero', 'Keep the hero in the middle', () => { follow = 'hero'; aim(); refresh(); }, 'Hero'); ui.giant = button('Follow the giant', 'Keep the giant in the middle', () => { follow = scene.on === 'hero' ? 'giant' : scene.on; aim(); refresh(); }, 'Giant'); ui.who = bar(ui.hero, ui.giant); ui.who.id = 'who';
  ui.own = make('a', { className: 'link bar', id: 'own' }, 'Play It Yourself', icon('out')); ui.own.dataset.tooltip = 'Play this scene in the real game'; $('angles').append(views, ui.who, ui.own);
  // On a phone held sideways the angles stay away until asked for.
  ui.look = button('Angle', '', () => document.body.classList.toggle('angling'), 'Angle'); ui.look.id = 'look'; $('angles').before(ui.look); views.addEventListener('click', () => document.body.classList.remove('angling'));
  ui.play = button('Play', '', () => pause()); ui.play.id = 'go'; ui.slower = button('Slower', 'Half the speed (−)', () => faster(-1), icon('slower')); ui.faster = button('Faster', 'Twice the speed (+)', () => faster(1), icon('faster')); ui.sound = button('Sound', '', setSound);
  const near = bar(button('Previous scene', 'Previous scene (↑)', () => go(-1), icon('prev', true)), button('Next scene', 'Next scene (↓)', () => go(1), icon('next', true))); near.id = 'near'; $('title').before(near);
  $('run').append(bar(button('Back one step', 'Back one step (←)', () => nudge(-1), icon('back')), ui.play, button('Forward one step', 'Forward one step (→)', () => nudge(1), icon('on'))), bar(ui.slower, make('output', { id: 'speed' }), ui.faster), bar(ui.sound));
  for (const a of document.querySelectorAll('.menu')) { a.append(icon('back'), make('span', { textContent: 'Main Menu' })); a.dataset.tooltip = 'Back to the main menu (Esc)'; }
  $('open').append(icon('list')); $('open').onclick = () => { document.body.classList.add('listing'); const on = document.querySelector('[aria-current=true]'); if (on) on.scrollIntoView({ block: 'center' }); }; $('close').append(icon('close')); $('close').onclick = () => document.body.classList.remove('listing');
  const line = $('seek'); let was = false; line.oninput = () => { wantTick = +line.value; }; line.onpointerdown = () => { was = playing; if (playing) pause(true); }; line.onpointerup = line.onpointercancel = () => { line.blur(); if (was) pause(false); was = false; };
  // The list, one group open at a time.
  ui.items = [];
  for (const { group, scenes: list } of groups) {
    const box = make('div', { className: 'moves' }), own = !!list[0].play; if (own) box.append(make('p', { textContent: 'These open the real game, with you at the controls.' }));
    for (const s of list) { const e = own ? make('a', { href: `index.html?scene=${s.id}` }, s.name, icon('out')) : make('button', { type: 'button', textContent: s.name, onclick: () => { open(s); document.body.classList.remove('listing'); } }); box.append(e); if (!own) ui.items.push([s, e]); }
    const d = make('details', { name: 'groups' }, make('summary', {}, make('span', { textContent: group }), make('small', { textContent: list.length }), icon('on')), box); $('groups').append(d);
  }
  listSounds(); const none = make('p', { id: 'none', textContent: 'No scene has those words.', hidden: true }); $('groups').append(none);
  // Typing in the box narrows the list to the scenes with every word in their name or their group's.
  const box = $('find'), all = [...document.querySelectorAll('#groups details')]; box.oninput = () => {
    const words = box.value.toLowerCase().split(/\s+/).filter(Boolean); let found = 0;
    for (const d of all) { const group = d.querySelector('summary span').textContent; let n = 0; for (const b of d.querySelectorAll('.moves > :is(button, a)')) { const has = words.every((w) => [w, ALSO[w] || w].some((x) => `${b.textContent} ${group}`.toLowerCase().includes(x))); b.hidden = !has; n += has; } d.hidden = !n; found += n; d.querySelector('small').textContent = n; if (words.length) d.removeAttribute('name'); d.open = words.length ? n > 0 : !!d.querySelector('[aria-current=true]'); }
    if (!words.length) for (const d of all) d.name = 'groups'; none.hidden = found > 0; $('groups').scrollTop = 0;
  };
  box.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') { if (box.value) { box.value = ''; box.oninput(); } else { box.blur(); document.body.classList.remove('listing'); } } else if (e.key === 'Enter' && box.value.trim()) { const b = $('groups').querySelector('details:not([hidden]) .moves > :is(button, a):not([hidden])'); if (b) { b.click(); box.blur(); } } };
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === 'Escape') { if (document.body.classList.contains('listing')) document.body.classList.remove('listing'); else if (!e.repeat) location.href = keep('index.html'); return; }
    const on = document.activeElement, does = { ' ': () => pause(), ArrowLeft: () => nudge(-1), ArrowRight: () => nudge(1), ArrowUp: () => go(-1), ArrowDown: () => go(1), '-': () => faster(-1), '=': () => faster(1), '+': () => faster(1), m: setSound, g: () => pick('Game'), 0: () => pick('Default'), 1: () => pick('Front'), 2: () => pick('Behind'), 3: () => pick('Left'), 4: () => pick('Right'), 5: () => pick('Above') }[e.key];
    if (!does || e.repeat && e.key === ' ' || (e.key === ' ' && on && /^(BUTTON|A|SUMMARY)$/.test(on.tagName) && document.body.classList.contains('tabbing'))) return; e.preventDefault(); does();
  });
  addEventListener('keydown', (e) => { if (e.key === 'Tab') document.body.classList.add('tabbing'); }); addEventListener('pointerdown', () => document.body.classList.remove('tabbing'));
  setTimeout(() => $('tell').classList.add('gone'), 7000); hold($('view')); $('tell').textContent = touch ? 'Drag to look around, pinch to zoom' : 'Drag to look around, pinch or use the wheel to zoom';
}
// The list and links sound like the game's menus, unless the sound is off.
function listSounds() {
  const clicks = new MenuSound(0.7), row = (e) => e.target.closest && e.target.closest('#list :is(a, button, summary), #top a, #own'); let over = null;
  addEventListener('pointerover', (e) => { const r = row(e); if (sound && r && r !== over && e.pointerType === 'mouse') clicks.play('move'); over = r; });
  addEventListener('click', (e) => {
    const r = row(e); if (r && r.href && ASKED) r.href = keep(r.href); if (!sound || !r) return; clicks.play('choose');
    if (r.href && !r.target && !e.button && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); setTimeout(() => { location.href = r.href; }, 160); } // long enough to hear it
  }, true);
}
// Drag to turn around the subject, scroll or pinch to come closer. From the game's camera, a drag takes over from where it is.
function hold(el) {
  const down = new Map(); let gap = 0;
  const take = () => {
    $('tell').classList.add('gone'); if (angle === 'Free') return; const from = inGame(); angle = 'Free'; chosen = null;
    if (from) { const c = stage.chase; follow = 'hero'; aim(); orbit.turn = c.yaw - Math.PI - orbit.face; orbit.tilt = -c.pitch; orbit.far = Math.max(4, c.dist + 2); centerPicture(); } refresh();
  };
  const zoom = (k) => { orbit.far = clamp(orbit.far * k, 1.8, 90); dirty = true; };
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); down.set(e.pointerId, e); gap = 0; document.body.classList.add('turning'); });
  el.addEventListener('pointermove', (e) => {
    const was = down.get(e.pointerId); if (!was) return; const dx = e.clientX - was.clientX, dy = e.clientY - was.clientY; if (!dx && !dy) return; take(); down.set(e.pointerId, e);
    if (down.size === 1) { orbit.turn -= dx * 0.007; orbit.tilt = clamp(orbit.tilt + dy * 0.006, -0.9, 1.5); } else { const [a, b] = [...down.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (gap) zoom(gap / d); gap = d; } dirty = true;
  });
  const up = (e) => { down.delete(e.pointerId); gap = 0; if (!down.size) document.body.classList.remove('turning'); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  // A mouse wheel or a trackpad pinch zooms. Two fingers on a trackpad turn the camera, like a drag.
  el.addEventListener('wheel', (e) => {
    e.preventDefault(); const wheel = e.deltaMode || !e.deltaX && e.wheelDeltaY && Math.abs(e.wheelDeltaY) % 120 === 0; if (!e.deltaX && !e.deltaY) return; take();
    if (e.ctrlKey || wheel) return zoom(Math.exp(clamp(e.deltaY, -120, 120) * (e.ctrlKey && !wheel ? 0.01 : 0.0016))); orbit.turn += e.deltaX * 0.004; orbit.tilt = clamp(orbit.tilt + e.deltaY * 0.003, -0.9, 1.5); dirty = true;
  }, { passive: false });
}

// Back from playing a scene: the list is open where you left it.
function returned(row) { row.closest('details').open = true; document.body.classList.add('listing'); row.scrollIntoView({ block: 'center' }); row.focus({ preventScroll: true }); }
const wait = (text) => { $('wait').hidden = !text; $('wait').textContent = text; };
async function boot() {
  // The game's own words, frost and marks, from the game's own page, so they can't drift apart from it.
  const page = new DOMParser().parseFromString(await (await fetch('index.html')).text(), 'text/html'); $('view').after(document.adoptNode(page.getElementById('hud'))); document.querySelector('#grip kbd').textContent = touch ? 'Slash' : keyName('slash');
  city = buildCity(); try { view = new View($('view'), city); view.player.raven.onSound = (e) => { if (sound && playing) sound.play(e, stage.game.player); }; view.timber.onBrush = () => { if (sound && playing) sound.play({ type: 'shed', point: stage.game.player.pos, size: 0.05 }, stage.game.player); }; view.onSmash = (e) => { if (sound && playing) sound.play(e, stage.game.player); stage.chase.jolt(e.whole ? 1 : 0.45); }; view.onShed = (o) => { if (sound && playing) sound.play({ type: 'shed', point: o.a, size: o.r }, stage.game.player); }; } catch (e) { console.error(e); return wait('This browser can’t draw 3D graphics (WebGL). Try another browser, or turn on hardware acceleration.'); }
  if (view.look && view.look.ready) await view.look.wait(4000);
  const { Hud } = await import('./hud.js'); hud = new Hud(false); drawDisplay(); view.calm = hud.effects.calm = calm; controls(); resize(); addEventListener('resize', resize);
  const back = document.querySelector(`#groups a[href$="scene=${CSS.escape(location.hash.slice(1))}"]`), find = () => scenes.find((s) => s.id === location.hash.slice(1)); open(find() || scenes.find((s) => s.id === 'kill')); if (back) returned(back); addEventListener('hashchange', () => { const s = find(); if (s && s.id !== scene.id) open(s); });
  $('view').addEventListener('webglcontextlost', (e) => { e.preventDefault(); playing = false; wait('The 3D view stopped working. Reload the page to carry on.'); });
  window.gym = { events: () => info.log.filter((e) => MARKS[e.type] && e.tick > 5).map((e) => e.tick * TICK), get stage() { return stage; }, get scene() { return scene; }, view, orbit, seek: (t) => seek(Math.round(t * 50)), open: (id) => open(scenes.find((s) => s.id === id)), pick, pause, draw: () => { draw(0, 1); dirty = false; }, scenes }; // for checks
  wakeSound(); wait(''); requestAnimationFrame(loop);
}
requestAnimationFrame(() => setTimeout(() => boot().catch((e) => { console.error(e); wait('The gallery couldn’t start. Reload the page to try again.'); }), 30));
