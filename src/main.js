// Ties it together: menus, the clock, and handing what happened to the picture, sound and HUD.
import './saves.js';
import { lerp } from './math.js';
import { FEEL, FEELS, RANK, TICK, LAND, CHAIN } from './config.js';
import { buildCity } from './city.js';
import { Game } from './game.js';
import { View } from './render.js';
import { ChaseCamera } from './camera.js';
import { Input, controls } from './input.js';
import { keyName, onKeys } from './keys.js';
import { Touch } from './touch.js';
import { Sound, quietFall } from './sound.js';
import { Hud, clock } from './hud.js';
import { Clock, LONGEST } from './clock.js';
import { Pace, levels } from './pace.js';
import { Recorder } from './record.js';
import { SCENES } from './scenes.js';
import { NEW } from './art/look.js';
import { ABOUT } from './moves.js';
import { MenuScene } from './menu-scene.js';
import { VictoryScene } from './victory-scene.js';
import { Finale } from './finale.js';
import { EndScene } from './end-scene.js';
import { Tutorial, DONE } from './tutorial.js';
import { startMenus, title } from '../ui/menus.js';
import { MenuSound } from '../ui/menu-sound.js';
import { keysScreen } from '../ui/keys-screen.js';

const $ = (id) => document.getElementById(id), canvas = $('view'), params = new URLSearchParams(location.search), scene = SCENES.find((s) => s.id === params.get('scene')), dev = params.has('dev') || !!scene;
const store = { get(k, d) { try { const v = localStorage.getItem('jotunheim.' + k); return v === null ? d : +v; } catch { return d; } }, set(k, v) { if (scene) return; try { localStorage.setItem('jotunheim.' + k, v); } catch { /* private mode */ } } };

// A scene opened from the gallery starts on its own name, and leads back to its place in the gallery.
if (scene) {
  const back = `gallery.html#${scene.id}`, name = { ...scene, ...ABOUT[scene.id] }.name; document.body.classList.add('staged');
  document.querySelector('.for-menu .goal').firstChild.replaceWith(name); document.querySelectorAll('.for-menu .goal br').forEach((e, i) => { e.nextSibling.remove(); if (i) e.remove(); else e.after('A scene from the gallery, with you at the controls.'); });
  $('tutorial').hidden = true; $('menu1').textContent = $('menu2').textContent = $('menu3').textContent = 'Gallery'; for (const b of [$('menu1'), $('menu2'), $('menu3'), document.querySelector('.for-menu [data-page]')]) b.dataset.page = back;
}
if (NEW !== null) for (const b of document.querySelectorAll('[data-page^="gallery.html"]')) b.dataset.page = b.dataset.page.replace('gallery.html', `gallery.html?look${NEW && '=' + NEW}`); // the gym in the new look too
keysScreen(); startMenus();

let stale = new Set(); // keys held since before this menu opened, which must not press its buttons
const steps = new Clock();
const pace = new Pace(levels(Math.min(devicePixelRatio || 1, 2), matchMedia('(pointer: coarse)').matches, NEW !== null)), fps = params.has('fps') ? document.createElement('output') : null; // ?fps shows how fast it's running
let screen = 'loading', last = 0, drawn = 0;
const settings = {};
let city, game, view, chase, input, touch, sound, hud, tape, front, end, victory, lesson = null; // `lesson` is the tutorial while it's running, front and end are the pictures behind the main menu and the death screen
const show = (name) => { screen = name; document.body.dataset.screen = name; if (input) { input.active = name === 'play'; if (input.active) input.resume(); } stale = new Set(input ? input.held : []); const go = document.querySelector(`.for-${name} .go`); if (go) go.focus({ preventScroll: true }); };
const fail = (msg, reload = false) => { $('failText').textContent = msg; $('reload').hidden = !reload; show('fail'); };

function boot() {
  city = buildCity(); game = new Game(city);
  try { view = new View(canvas, city); } catch (e) { console.error(e); return fail('This browser can’t draw 3D graphics (WebGL). Try another browser, or turn on hardware acceleration.'); }
  chase = new ChaseCamera(city.world); front = new MenuScene(city); end = new EndScene(city); victory = new VictoryScene(city); input = new Input(canvas); sound = new Sound(store.get('volume', 70) / 100); const clicks = new MenuSound(store.get('volume', 70) / 100); document.addEventListener('menu', (e) => clicks.play(e.detail)); view.timber.onBrush = () => sound.play({ type: 'shed', point: game.player.pos, size: 0.05 }, game.player); view.onShed = (o) => sound.play({ type: 'shed', point: o.a, size: o.r }, game.player); hud = new Hud(!scene); input.drag = params.has('drag'); touch = new Touch(input, () => pause());
  // Thumbs or a mouse: whichever you last used on a menu. A phone starts with thumbs.
  const useTouch = (on) => { if (on === touch.on) return; touch.use(on); input.drag = on || params.has('drag'); }; useTouch(matchMedia('(pointer: coarse)').matches);
  touch.button('Skip Lesson', () => { if (lesson && screen === 'play') lesson.skip(); });
  addEventListener('pointerdown', (e) => { const thumb = e.pointerType !== 'mouse'; if (screen !== 'play') useTouch(thumb); else if (thumb !== touch.on) pause(); }, true);
  for (const [key, name, min, max, d] of [['sens', 'Aim Sensitivity', 2, 60, 20], ['volume', 'Volume', 0, 100, 70]]) { // the same two sliders on the start and pause screens
    settings[key] = store.get(key, d); const all = []; const set = (v) => { settings[key] = +v; store.set(key, v); if (key === 'volume') { sound.setVolume(v / 100); clicks.setVolume(v / 100); } for (const [e, o] of all) { e.value = v; o.textContent = v; } };
    for (const box of document.querySelectorAll('.settings')) { const l = document.createElement('label'), e = document.createElement('input'), o = document.createElement('output'); Object.assign(e, { type: 'range', min, max, value: settings[key], className: key, oninput: () => set(e.value) }); o.textContent = settings[key]; l.append(name, e, o); box.append(l); all.push([e, o]); }
  }
  // Yes or no settings, on the start and pause screens. Reduce Motion means no flashes, shake or stopping, and starts on when the computer asks for less motion.
  for (const [key, name, note, d, use] of [['snap', 'Aim Assist', 'Hooks snap to giants', 1, (v) => { input.snap = v; }], ['autohook', 'Auto-Hold Hook', 'One tap keeps you hooked', 1, (v) => touch.auto(v)], ['calm', 'Reduce Motion', 'No shaking or flashing', matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0, (v) => { view.calm = chase.calm = hud.effects.calm = v; document.body.classList.toggle('calm', v); }]]) {
    const boxes = [], set = (v) => { settings[key] = v ? 1 : 0; store.set(key, settings[key]); use(!!v); for (const b of boxes) b.checked = !!v; };
    for (const box of document.querySelectorAll('.settings')) { const l = document.createElement('label'), b = document.createElement('input'), n = document.createElement('span'), more = document.createElement('small'); more.textContent = note; n.append(name, more); l.className = key === 'autohook' ? 'tick thumb-only' : 'tick'; b.type = 'checkbox'; b.onchange = () => set(b.checked); l.append(n, b); box.append(l); boxes.push(b); }
    set(store.get(key, d));
  }
  if (scene && scene.feel) feelPanel();
  addEventListener('resize', resize); resize(); toMenu();
  $('play').onclick = $('again').onclick = $('taughtPlay').onclick = () => begin(); $('tutorial').onclick = () => begin(true); $('restart').onclick = () => begin(!!lesson); $('resume').onclick = () => capture(() => show('play')); $('keepGoing').onclick = keepGoing; $('taughtMenu').onclick = toMenu; if (!scene) $('menu1').onclick = $('menu2').onclick = $('menu3').onclick = toMenu;
  $('taughtText').textContent = DONE.replace(/\. /g, '.\n');
  addEventListener('keydown', (e) => { if (e.code === 'Enter' && screen === 'play' && lesson && !e.repeat) lesson.skip(); });
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && screen === 'play' && !input.drag) pause(); });
  addEventListener('blur', () => { if (screen === 'play') pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && screen === 'play') pause(); });
  // Thumbs and clicks were still busy when the run ended, so they don't choose anything for a moment, and thumbs not until they've been still.
  let rested = 0, lifted = 0; const busy = () => ['over', 'won', 'taught'].includes(screen) && (performance.now() - overAt < 1100 || touch.on && rested < 500);
  addEventListener('pointerdown', () => { rested = performance.now() - lifted; }, true); for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { lifted = performance.now(); }, true);
  for (const type of ['mousemove', 'mousedown', 'mouseup', 'click']) addEventListener(type, (e) => { if (e.isTrusted && (touch.on || type === 'click') && busy()) { e.preventDefault(); e.stopPropagation(); } }, true);
  $('reload').onclick = () => location.reload();
  // Space is also the jump key, so for a moment after dying it doesn't press the buttons.
  addEventListener('keydown', (e) => { if (['over', 'won', 'taught'].includes(screen) && performance.now() - overAt < 1500 && !['Tab', 'F5'].includes(e.code) && !e.metaKey && !e.ctrlKey) { e.preventDefault(); stale.add(e.code); } }, true);
  for (const type of ['keydown', 'keyup']) addEventListener(type, (e) => { if (screen === 'play' || !stale.has(e.code)) return; e.preventDefault(); e.stopPropagation(); if (type === 'keyup') stale.delete(e.code); }, true);
  // Chrome may refuse to take the mouse back without a click. Then it just stays paused.
  addEventListener('keydown', (e) => { if (e.code !== 'Escape' || e.repeat) return; if (screen === 'play') { if (!document.pointerLockElement) pause(); } else if (screen === 'pause' && performance.now() - pausedAt > 250) capture(() => show('play'), true); });
  addEventListener('keydown', (e) => { if (e.code === 'Tab') document.body.classList.add('keyboard'); }); addEventListener('mousedown', () => document.body.classList.remove('keyboard'));
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail('The 3D view stopped working. Reload to keep playing.', true); });
  if (params.has('dev')) { $('devRow').hidden = false; $('copyRun').onclick = () => navigator.clipboard.writeText(tape ? tape.text(game) : '').then(() => { $('copyRun').textContent = 'Copied'; setTimeout(() => { $('copyRun').textContent = 'Copy State and Moves'; }, 1500); }); }
  if (dev) window.jotun = { get game() { return game; }, view, chase, input, hud, step: frame, city };
  if (fps) { fps.id = 'fps'; document.body.append(fps); }
  requestAnimationFrame(loop);
}
// The gym's feel page: sliders and three presets, on the start and pause screens, and keys 1 to 3 while flying.
function feelPanel() {
  document.body.classList.add('feeling');
  const parts = [], set = (f) => { Object.assign(FEEL, f); for (const p of parts) p(); };
  for (const box of document.querySelectorAll('.settings')) {
    const row = document.createElement('div'); row.className = 'feels';
    FEELS.forEach((f, i) => { const b = document.createElement('button'), k = document.createElement('kbd'); k.textContent = i + 1; b.append(k, ` ${f.name}`); b.onclick = () => set(f); row.append(b); parts.push(() => b.classList.toggle('picked', ['world', 'giant', 'across', 'spring'].every((k) => FEEL[k] === f[k]))); });
    box.append(row);
    for (const [key, name, min, max] of [['world', 'Terrain reel strength', 40, 160], ['across', 'Terrain reel sideways', 0, 100], ['spring', 'Terrain rope spring', 0, 100], ['giant', 'Giant reel strength', 40, 160], ['control', 'Air control', 0, 200]]) {
      const l = document.createElement('label'), e = document.createElement('input'), o = document.createElement('output'); Object.assign(e, { type: 'range', min, max, step: 5, className: 'feel-' + key, oninput: () => set({ [key]: e.value / 100 }) });
      parts.push(() => { e.value = Math.round(FEEL[key] * 100); o.textContent = e.value + '%'; }); l.append(name, e, o); box.append(l);
    }
  }
  addEventListener('keydown', (e) => { const f = FEELS[{ Digit1: 0, Digit2: 1, Digit3: 2 }[e.code]]; if (f && screen === 'play') { set(f); hud.tip(f.name); } }); set({});
}
function resize() { view.resize(innerWidth, innerHeight, pace.now.ratio); if (view.look) view.look.bloom = pace.now.bloom !== false; if (screen === 'pause' || screen === 'taught') view.render(); }

function toMenu() {
  if (document.pointerLockElement) document.exitPointerLock(); teach(null); end.leave(); victory.leave(); wrap(); game.reset(); view.reset(); hud.reset(); sound.hush(); show('menu');
}
// The browser can refuse the mouse for a second after Esc, so keep asking for a moment.
function capture(then, orStay = false) {
  sound.start(); input.clear(); if (input.drag) return then();
  let tries = 0; const ask = () => { let r; try { r = canvas.requestPointerLock({ unadjustedMovement: true }); } catch { r = null; } Promise.resolve(r).then(() => new Promise((ok, no) => setTimeout(() => (document.pointerLockElement ? ok() : no()), 60))).then(then).catch(() => { if (document.pointerLockElement) return then(); if (++tries < 7) setTimeout(() => { let q; try { q = canvas.requestPointerLock(); } catch { q = null; } Promise.resolve(q).then(() => setTimeout(() => (document.pointerLockElement ? then() : tries < 7 ? ask() : give()), 60)).catch(() => (tries < 7 ? setTimeout(ask, 200) : give())); }, 120); else give(); }); };
  const give = () => { if (orStay) { $('stuck').hidden = false; return; } input.drag = true; then(); hud.note('Your browser won’t hold the mouse, so turning stops at the window’s edge'); }; ask();
}
function teach(l) { lesson = l; hud.teach(l); document.body.classList.toggle('teaching', !!l); }
function taught() { input.clear(); sound.hush(); title($('taughtTitle'), lesson.skipped ? 'Time to|Play' : 'You’re|Ready'); if (!lesson.skipped) { store.set('taught', 1); hud.learned(); } teach(null); settle(); show('taught'); if (document.pointerLockElement) document.exitPointerLock(); }
function begin(tutorial = false) { input.forget(); capture(() => { sound.stopSong(); bestBefore = store.get('best3', 0); touch.start(); end.leave(); victory.leave(); wrap(); front.leave(view.camera); game = new Game(city); view.reset(); if (view.look) view.look.start(); pace.fresh(); hud.reset(); teach(tutorial ? new Tutorial(game, { touch: touch.on, held: !settings.autohook }) : null); chase.reset(game.player.pos, tutorial ? 0.35 : 0, tutorial ? 0.12 : -0.16); steps.reset(); tape = dev && !tutorial ? new Recorder(game.seed, scene && scene.id) : null; if (scene) { scene.set(game, chase); game.events.length = 0; } show('play'); }); }
const LINGER = 3; // seconds you stay on the scene after you die, before the runestone
let pausedAt = 0, bestBefore = 0, overAt = 0;
// You may still be clicking when a run ends: clicks and keys only count a moment after its screen is up.
function settle() { overAt = Infinity; requestAnimationFrame(() => requestAnimationFrame(() => { overAt = performance.now(); })); }
function pause() { if (screen !== 'play' || finale) return; pausedAt = performance.now(); keepBest(); input.clear(); game.player.primed = false; sound.pause(); if (document.pointerLockElement) document.exitPointerLock(); $('stuck').hidden = true; show(game.over ? 'over' : 'pause'); if (game.over) finish(); }
// Runs only end when you die, so a best score counts however you stop.
function keepBest() { const best = store.get('best3', 0); if (!lesson && game.score > best) store.set('best3', game.score); return best; }
const tapName = () => (document.body.classList.contains('touch') ? 'Slice' : keyName('slash')); // what frees you from a hand
let finale = null; // the slow motion and the white between the last cut and the victory scene
function wrap() { if (finale) finale.leave(); finale = null; document.body.classList.remove('last'); }
// Ymir is down (`game.win()`), and the white is about to lift: the song plays, and the words and buttons come in once the camera has pulled back.
function won() {
  input.clear(); game.player.primed = false; game.player.dropHooks(); const best = bestBefore; keepBest(); settle(); const fresh = game.score > best; $('wonName').textContent = fresh ? 'New best score' : 'Score'; $('wonBestRow').hidden = fresh || !best; $('wonBest').textContent = best.toLocaleString('en-US');
  for (const [id, v] of [['wonScore', game.score.toLocaleString('en-US')], ['wonKills', game.kills], ['wonTime', clock(game.won.time)]]) $(id).textContent = v;
  document.body.classList.remove('told'); document.querySelector('.for-won').inert = true; if (finale) finale.open(); victory.enter(view); sound.play({ type: 'victory' }, game.player); show('won'); if (document.pointerLockElement) document.exitPointerLock();
}
function told() { document.body.classList.add('told'); document.querySelector('.for-won').inert = false; stale = new Set(input.held); settle(); /* you may still be tapping */ const go = $('keepGoing'); if (!go.closest('.screen').contains(document.activeElement)) go.focus({ preventScroll: true }); }
function keepGoing() { capture(() => { sound.hush(true); sound.quietSong(); victory.leave(); wrap(); steps.reset(); game.boss = null; show('play'); }); }

function finish() {
  input.clear(); sound.hush(); title($('overTitle'), 'A Giant|Ate You'); settle();
  $('overTip').innerHTML = { bitten: 'It bites when you fly close to its mouth.', eaten: `Tap <kbd>${tapName().replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'))}</kbd> fast to break free,<br>or cut the hand before it grabs you.` }[game.over.by || game.over.how];
  for (const [id, v] of [['endScore', game.score.toLocaleString('en-US')], ['endKills', game.kills], ['endTime', clock(game.over.time)]]) $(id).textContent = v;
  const best = bestBefore; keepBest(); const fresh = game.score > best; $('endBest').textContent = best.toLocaleString('en-US'); $('bestRow').hidden = !best; $('bestName').textContent = fresh ? 'Old best' : 'Best score'; $('scoreName').textContent = fresh ? 'New best score' : 'Score';
  end.enter(view, [...document.querySelectorAll('#sums > div:not([hidden])')].map((d) => [d.firstElementChild.textContent, d.lastElementChild.textContent])); show('over'); if (document.pointerLockElement) document.exitPointerLock();
}

const quiet = { x: 0, y: 0, stop: false, reel: true, jumpPressed: false, hooks: [false], vertical: 0, taps: [], slash: false };
const calm = () => !!settings.calm;
function happened(e) {
  const p = game.player; if (finale && e.type !== 'won') return; // the last cut is all you see and hear
  if (e.type === 'won' && game.boss) { finale = new Finale(game, view, calm()); steps.reset(); document.body.classList.add('last'); }
  view.react(e, game); sound.play(e, p); hud.react(e, game);
  // A hit stops time for an instant and nudges the zoom. Your keys, speed and steering are left alone.
  const size = e.type === 'kill' ? e.rank : ['eyes', 'knee', 'evade', 'sever', 'chip'].includes(e.type) ? 'cut' : null;
  if (size && !calm()) { steps.hold(RANK.hold[size], e.type === 'kill'); chase.punch({ killed: 0.6, melted: 2, iced: 4, shattered: 7, cut: 1.5 }[size]); }
  if (e.type === 'burrow') { const d = e.point.distanceTo(p.pos); if (d < 60) chase.jolt((1 - d / 60) * [0.5, 0.7, 0.7, 1.6][e.dig]); }
  if (e.type === 'drop') { const d = e.giant.pos.distanceTo(p.pos); if (d < 70) chase.jolt((1 - d / 70) * 1.5 * e.k); }
  if (e.type === 'kill' && !e.more) steps.slow(CHAIN.slow, CHAIN.rate);
  if (e.type === 'burst') { steps.hurry(); chase.burst(e.dir); } else if (e.type === 'land' && e.hard && !calm()) { steps.hold(LAND.hold); chase.slam(Math.min(1.5, e.fall / 22)); } else if (e.type === 'sever') chase.jolt(1);
  if (e.type === 'bump' && e.hard && !calm()) chase.jolt(0.9);
  if (e.type === 'wallslam' && !calm()) { steps.hold(LAND.hold); chase.slam(0.8 + Math.min(0.5, e.speed / 80)); }
  if (e.type === 'vaultoff' && !calm()) { chase.punch(5); chase.jolt(0.6); } // the shove off her hand
  if (e.punch && !calm()) chase.leap(e.dir, e.punch);
  if (e.type === 'treehit') chase.jolt((e.big ? 0.7 : 0.4) * (e.by ? Math.max(0, 1 - e.point.distanceTo(p.pos) / 60) : 1)); else if (e.type === 'treelands' || e.type === 'treebreaks') chase.jolt(1.5 * Math.max(0, 1 - e.point.distanceTo(p.pos) / 60));
  if (e.type === 'step') { const d = e.giant.pos.distanceTo(p.pos); if (p.grounded && d < 70 && !quietFall(e)) chase.jolt((1 - d / 70) * (e.heavy ? 1.6 : 0.8)); } else if (e.type === 'grabbed' || e.type === 'stun') chase.jolt(1.4); else if (e.type === 'tug') chase.jolt(0.35);
}
// One screen frame: turn the view at once, then run the physics steps that have come due.
function frame(raw, now = Infinity) {
  const real = Math.min(LONGEST, raw), dt = finale && screen === 'play' ? finale.step(real) : real;
  const p = game.player, k = settings.sens * 0.005 * Math.PI / 180;
  if (screen === 'play') {
    steps.advance(dt, now, (at) => {
      let i = quiet;
      if (finale) i = { ...quiet, look: chase.look, eye: chase.eye || p.pos.clone(), ...(scene && scene.act ? scene.act(game, quiet) : {}), slash: false }; else if (screen === 'play') { const [x, y] = input.turn(at), look = chase.turn(x * k, y * k); i = input.read(look, chase.eye || p.pos.clone(), at); if (touch.on) touch.step(p, i, at, TICK); if (scene && scene.act) { Object.assign(i, scene.act(game, i)); if (i.follow) chase.comeTo(i.look); } if (tape) i = tape.keep(i); }
      game.tick(i); if (lesson && screen === 'play') lesson.tick(game, i, game.events); chase.tick(p, i.look); for (const e of game.events.splice(0)) happened(e);
    });
    if (screen === 'play' && !finale) { const [x, y] = input.ahead(); chase.peek(x * k, y * k); }
    const a = steps.part; chase.draw(p, p.prevPos.clone().lerp(p.pos, a), a, dt); view.update(game, chase, a, steps.moved(dt)); hud.update(game, view, dt); sound.update(p, !!game.over || !!finale); if (finale) finale.frame();
    if (lesson && lesson.finished) taught(); else if (game.won && !game.won.seen && (!finale || finale.done)) { game.won.seen = true; won(); } else if (game.over && screen === 'play' && game.time - game.over.time > LINGER) finish();
  } else if (screen === 'won') { victory.frame(view, dt, calm()); if (finale) { finale.time += dt; finale.fade(); if (finale.gone) wrap(); } if (victory.back >= 1 && !document.body.classList.contains('told')) told(); }
  else if (screen === 'over') end.frame(view, dt, calm());
  else if (screen === 'menu') front.frame(view);
}
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000 || 0; last = now; if (document.hidden) return;
  if (screen === 'play' && raw < 0.5 && !dev && pace.frame(raw)) resize(); // before drawing, because a new size wipes the picture
  if (!['pause', 'fail', 'taught'].includes(screen)) { frame(raw, now / 1000); const shadows = view.renderer.shadowMap; shadows.autoUpdate = pace.now.shadows === 1; if (drawn++ % pace.now.shadows === 0) shadows.needsUpdate = true; view.render(); }
  if (fps) fps.textContent = `${Math.round(1 / Math.max(pace.mean, 1e-3))} frames a second, sharpness ${pace.now.ratio.toFixed(1)}${view.look ? `, ${view.look.hour}, glow ${view.look.bloom ? 'on' : 'off'}` : ''}`;
}
requestAnimationFrame(() => setTimeout(boot, 30));
