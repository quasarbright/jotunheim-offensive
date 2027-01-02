// Ties it together: menus, the clock, and handing what happened to the picture, sound and HUD.
import { warm } from './art/warm.js';
import './saves.js';
import { drawDisplay } from './art/display.js';
import { lerp } from './math.js';
import { FEEL, FEELS, RANK, TICK, LAND, PARRY, STARE } from './config.js';
import { buildCity } from './city.js';
import { Game } from './game.js';
import { View } from './render.js';
import { ChaseCamera } from './camera.js';
import { Input, controls } from './input.js';
import { keyName, onKeys, TRYING } from './keys.js';
import { callOff } from './powers.js';
import { Touch } from './touch.js';
import { Sound, quietFall } from './sound.js';
import { Capture } from './capture.js';
import { Hud, clock, killName } from './hud.js';
import { diedAs } from './effects.js';
import { still } from './picture.js';
import { Clock, LONGEST } from './clock.js';
import { Pace, Counter, Card, levels, QUALITY, TARGETS } from './pace.js';
import { Recorder, steady, stands } from './record.js';
import { Film, Projector, STEPS, acted } from './film.js';
import { Replay } from './replay.js';
import { Shots } from './shots.js';
import { Clips, KINDS, kindOf, star, tail } from './clips.js';
import { read, write } from './squeeze.js';
import { SCENES } from './scenes.js';
import { NEW, ASKED, RICH } from './art/look.js';
import { ahead } from './art/giant.js';
import { ABOUT } from './moves.js';
import { MenuScene } from './menu-scene.js';
import { EndScene } from './end-scene.js';
import { Tutorial, DONE } from './tutorial.js';
import { startMenus, title } from '../ui/menus.js';
import { MenuSound } from '../ui/menu-sound.js';
import { keysScreen } from '../ui/keys-screen.js';
import { feats } from '../ui/feats-screen.js';
import { earned, load } from './feats.js';
import { clipsScreen, SAYS, day } from '../ui/clips-screen.js';

const $ = (id) => document.getElementById(id), canvas = $('view'), params = new URLSearchParams(location.search), scene = SCENES.find((s) => s.id === params.get('scene')), dev = params.has('dev') || !!scene;
const store = { get(k, d) { try { const v = localStorage.getItem('jotunheim.' + k); return v === null ? d : +v; } catch { return d; } }, set(k, v) { if (scene) return; try { localStorage.setItem('jotunheim.' + k, v); } catch { /* private mode */ } } };

// A scene opened from the gallery starts on its own name, and leads back to its place in the gallery.
if (scene) {
  const back = `gallery.html#${scene.id}`, name = { ...scene, ...ABOUT[scene.id] }.name; document.body.classList.add('staged');
  document.querySelector('.for-menu .goal').firstChild.replaceWith(name); document.querySelectorAll('.for-menu .goal br').forEach((e, i) => { e.nextSibling.remove(); if (i) e.remove(); else e.after('A scene from the gallery, with you at the controls.'); });
  $('tutorial').hidden = true; $('menu1').textContent = $('menu2').textContent = 'Gallery'; for (const b of [$('menu1'), $('menu2'), document.querySelector('.for-menu [data-page]')]) b.dataset.page = back;
}
if (ASKED) for (const b of document.querySelectorAll('[data-page^="gallery.html"]')) b.dataset.page = b.dataset.page.replace('gallery.html', `gallery.html?look=${ASKED}`); // the gym in the same look
keysScreen(); startMenus();

let stale = new Set(); // keys held since before this menu opened, which must not press its buttons
let steps = new Clock();
const settings = {}, looks = () => levels(Math.min(devicePixelRatio || 1, 2), matchMedia('(pointer: coarse)').matches, NEW !== null, settings.quality), pace = new Pace(looks()), fps = params.has('fps') || params.has('dev') ? document.createElement('output') : null; // ?dev and ?fps show how fast it's running
const counter = new Counter(); let card = null;
let screen = 'loading', last = 0, drawn = 0;
let city, game, view, chase, input, hold, touch, sound, hud, tape, front, end, film, replay, clips, board, lesson = null; // `lesson` is the tutorial while it's running, front and end are the pictures behind the main menu and the death screen
const show = (name) => { if (name !== 'play' && hold) hold.cancel(); screen = name; document.body.dataset.screen = name; if (input) { input.active = name === 'play'; if (input.active) input.resume(); } stale = new Set(input ? input.held : []); const go = document.querySelector(`.for-${name} .go`); if (go) go.focus({ preventScroll: true }); };
const fail = (msg, reload = false) => { $('failText').textContent = msg; $('reload').hidden = !reload; show('fail'); };

function boot() {
  city = buildCity(); game = new Game(city);
  try { view = new View(canvas, city); } catch (e) { console.error(e); return fail('This browser can’t draw 3D graphics (WebGL). Try another browser, or turn on hardware acceleration.'); }
  chase = new ChaseCamera(city.world); front = new MenuScene(city); end = new EndScene(city); input = new Input(canvas); hold = new Capture(canvas); sound = new Sound(store.get('volume', 70) / 100); const clicks = new MenuSound(store.get('volume', 70) / 100); document.addEventListener('menu', (e) => clicks.play(e.detail)); view.player.raven.onSound = (e) => sound.play(e, game.player); view.timber.onBrush = () => sound.play({ type: 'shed', point: game.player.pos, size: 0.05 }, game.player); view.onShed = (o) => sound.play({ type: 'shed', point: o.a, size: o.r }, game.player); view.onSmash = (e) => { sound.play(e, game.player); chase.jolt(e.whole ? 1 : 0.45); }; hud = new Hud(!scene); drawDisplay(); input.drag = params.has('drag'); film = new Film(city); board = clipsScreen({ watch: watchKept, saved: watchSaved, drop: (id) => clips.drop(id), paste: watchText, keep: keepKept, has: (of) => clips.has(of) }); clips = new Clips(film, { changed: () => board(clips, { best: store.get('topkill', 0), fast: store.get('topspeed', 0), streak: store.get('topstreak', 0) }) }); board({ kept: {}, saved: [] }); replay = new Replay({ view, hud, sound, city, happened, use: (...to) => { const was = [game, chase, steps]; [game, chase, steps] = to; return was; } }); touch = new Touch(input, () => pause());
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
  graphics(); if (scene && scene.feel) feelPanel();
  addEventListener('resize', resize); resize();
  $('noGpu').hidden = !view.software || !!store.get('noGpuSeen', 0); $('noGpuOk').onclick = () => { store.set('noGpuSeen', 1); $('noGpu').hidden = true; };
  $('play').onclick = $('again').onclick = $('taughtPlay').onclick = () => begin(); $('tutorial').onclick = () => begin(true); $('restart').onclick = () => begin(!!lesson); $('resume').onclick = resume; $('clip1').onclick = $('clip2').onclick = clipThat; $('taughtMenu').onclick = toMenu; if (!scene) $('menu1').onclick = $('menu2').onclick = toMenu;
  $('taughtText').textContent = DONE.replace(/\. /g, '.\n');
  addEventListener('keydown', (e) => { if (e.code === 'Enter' && screen === 'play' && lesson && !e.repeat) lesson.skip(); });
  for (const t of ['keydown', 'mousedown']) addEventListener(t, (e) => { if (input.loose && screen === 'play' && e.code !== 'Escape' && !e.repeat && !hold.waiting) { sound.start(); hold.take(); } });
  let had = false; document.addEventListener('pointerlockchange', () => { const lost = had && !document.pointerLockElement; had = !!document.pointerLockElement; if (had) input.loose = false; if (lost && screen === 'play' && !input.drag) pause(); }); // a slow browser can also say it changed when it never held the mouse
  addEventListener('blur', () => { if (screen === 'play') pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && screen === 'play') pause(); });
  // Thumbs and clicks were still busy when the run ended, so they don't choose anything for a moment, and thumbs not until they've been still.
  let rested = 0, lifted = 0; const busy = () => ['over', 'taught'].includes(screen) && (performance.now() - overAt < 1100 || touch.on && rested < 500);
  addEventListener('pointerdown', () => { rested = performance.now() - lifted; }, true); for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { lifted = performance.now(); }, true);
  for (const type of ['mousemove', 'mousedown', 'mouseup', 'click']) addEventListener(type, (e) => { if (e.isTrusted && (touch.on || type === 'click') && busy()) { e.preventDefault(); e.stopPropagation(); } }, true);
  $('reload').onclick = () => location.reload();
  // Space is also the jump key, so for a moment after dying it doesn't press the buttons.
  addEventListener('keydown', (e) => { if (['over', 'taught'].includes(screen) && performance.now() - overAt < 1500 && !['Tab', 'F5'].includes(e.code) && !e.metaKey && !e.ctrlKey) { e.preventDefault(); stale.add(e.code); } }, true);
  for (const type of ['keydown', 'keyup']) addEventListener(type, (e) => { if (screen === 'play' || !stale.has(e.code)) return; e.preventDefault(); e.stopPropagation(); if (type === 'keyup') stale.delete(e.code); }, true);
  addEventListener('keydown', (e) => { if (e.code !== 'Escape' || e.repeat) return; if (screen === 'play') { if (!document.pointerLockElement) pause(); } else if (screen === 'pause' && performance.now() - pausedAt > 250) resume(); });
  addEventListener('keydown', (e) => { if (e.code === 'Tab') document.body.classList.add('keyboard'); }); addEventListener('mousedown', () => document.body.classList.remove('keyboard'));
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fail('The 3D view stopped working. Reload to keep playing.', true); });
  if (params.has('dev')) for (const row of document.querySelectorAll('.devRow')) { row.hidden = false; const b = row.firstElementChild, say = b.textContent; b.onclick = () => navigator.clipboard.writeText(tape ? tape.text(game) : '').then(() => 'Copied', () => 'The browser blocked it').then((t) => { b.textContent = t; setTimeout(() => { b.textContent = say; }, 1500); }); }
  const open = () => { try { if (view.software ? params.has('warm') : !params.has('cold')) warm(view, city, end, params.get('meet')); /* without a graphics card it would add ten seconds to the loading */ } catch (e) { console.warn('Some effects will be made ready as they come', e); view.reset(); } if (scene) begin(false, true); else toMenu(); if (dev) window.jotun = { get game() { return game; }, view, chase, input, hud, step: frame, city, film, clips, replay, watch: watchText }; requestAnimationFrame(loop); }; // `jotun.watch(text)` on the main menu shows what somebody copied
  card = new Card(view.renderer.getContext(), !!fps); if (fps) { fps.id = 'fps'; document.body.append(fps); }
  if (view.look && view.look.ready) view.look.wait(4000).then(open); else open();
}
// How good it looks at best, and whether it may look plainer to hold a frame rate. Mike: "Have presets like low, medium, high for quality, and make it so you could set a target frame rate, default to 60 for the auto, but the target frame rate thing is disabled when auto is disabled".
function graphics() {
  settings.quality = QUALITY[store.get('quality', 2)] || 'High'; settings.auto = !!store.get('auto', 1); settings.target = TARGETS.includes(store.get('target', 60)) ? store.get('target', 60) : 60;
  const parts = [], use = (change) => { Object.assign(settings, change); store.set('quality', QUALITY.indexOf(settings.quality)); store.set('auto', settings.auto ? 1 : 0); store.set('target', settings.target); apply(); }, apply = () => { pace.set({ list: looks(), auto: settings.auto, target: settings.target }); for (const p of parts) p(); resize(); };
  const make = (tag, props = {}, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e; }, named = (name, note) => make('span', {}, name, make('small', { textContent: note }));
  for (const box of document.querySelectorAll('.settings')) {
    const picks = QUALITY.map((q) => { const b = make('button', { type: 'button', className: 'plain', textContent: q, onclick: () => use({ quality: q }) }); b.setAttribute('role', 'radio'); parts.push(() => { b.setAttribute('aria-checked', settings.quality === q); b.tabIndex = settings.quality === q ? 0 : -1; }); return b; }), group = make('span', { className: 'picks' }, ...picks); group.setAttribute('role', 'radiogroup'); group.setAttribute('aria-label', 'Graphics Quality');
    const tick = make('input', { type: 'checkbox', onchange: () => use({ auto: tick.checked }) }), rate = make('input', { type: 'range', min: 0, max: TARGETS.length - 1, step: 1, oninput: () => use({ target: TARGETS[rate.value] }) }), said = make('output'), row = make('label', { className: 'tick' }, named('Target Frame Rate', 'For Auto-Optimize'), rate, said);
    parts.push(() => { tick.checked = settings.auto; rate.value = TARGETS.indexOf(settings.target); rate.setAttribute('aria-valuetext', `${settings.target} frames a second`); said.textContent = settings.target; rate.disabled = !settings.auto; row.querySelector('small').textContent = settings.auto ? 'For Auto-Optimize' : 'Needs Auto-Optimize'; row.classList.toggle('off', !settings.auto); });
    box.append(make('div', { className: 'pick' }, make('span', { textContent: 'Graphics Quality' }), group), make('label', { className: 'tick' }, named('Auto-Optimize', 'Lowers quality to stay smooth'), tick), row);
  }
  apply();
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
  addEventListener('keydown', (e) => { const f = FEELS[{ Digit1: 0, Digit2: 1, Digit3: 2 }[e.code]]; if (f && screen === 'play') { set(f); hud.note(f.name); } }); set({});
}
function resize() { view.resize(innerWidth, innerHeight, pace.now.ratio); RICH.value = pace.now.glass ? 1 : 0; if (view.look) { view.look.bloom = pace.now.bloom !== false; view.look.glow.samples = pace.now.samples; } if (screen === 'pause' || screen === 'taught') view.render(); }

function toMenu() {
  clips.tick(about, true); clips.reset(); film.reset(); shots.reset();   if (document.pointerLockElement) document.exitPointerLock(); teach(null); end.leave(); game.reset(); view.reset(); hud.reset(); sound.hush(); feats(done); show('menu');
}
// Every way into the game, new or resumed, comes through here. Esc doesn't count as asking for the mouse, so after it the browser says no till the next click or any other key.
// The game goes on at once all the same (`loose`): the mouse turns her as it is, and that next press holds it. Mike: "esc and click to resume differ".
async function capture(then, now = false) { // `now`: nobody has clicked here yet, so it starts without asking
  sound.start(); input.clear(); if (input.drag) return then(); if (now) { then(); input.loose = true; return; }
  const got = await hold.take(); if (got === 'cancelled') return; if (got === 'held') return then();
  if (got === 'never') { input.drag = true; then(); hud.note('Your browser won’t hold the mouse, so turning stops at the window’s edge'); return; }
  then(); input.loose = true;
}
const resume = () => capture(() => show('play'));
function teach(l) { lesson = l; hud.teach(l); document.body.classList.toggle('teaching', !!l); }
function taught() { input.clear(); sound.hush(); title($('taughtTitle'), lesson.skipped ? 'Time to|Play' : 'You’re|Ready'); if (!lesson.skipped) { store.set('taught', 1); } teach(null); settle(); show('taught'); if (document.pointerLockElement) document.exitPointerLock(); }
function begin(tutorial = false, now = false) { input.forget(); capture(() => { clips.tick(about, true); clips.reset(); film.reset(); shots.reset(); bestBefore = store.get('best3', 0); killBefore = store.get('topkill', 0); fastBefore = store.get('topspeed', 0); runBefore = store.get('topstreak', 0); touch.start(); end.leave(); front.leave(view.camera); game = new Game(city); if (!tutorial) { game.meets = params.get('meet'); game.powers = TRYING; } if (game.meets === 'wolf') game.wolfIn = 3; if (game.grandMeet) game.grandIn = 2; view.reset(); if (view.look) view.look.start(); pace.fresh(); hud.reset(); teach(tutorial ? new Tutorial(game, { touch: touch.on, held: !settings.autohook }) : null); chase.reset(game.player.pos, tutorial ? 0.72 : 0, tutorial ? 0.12 : -0.16); steps.reset(); tape = dev && !tutorial ? new Recorder(game.seed, scene && scene.id) : null; if (scene) { scene.set(game, chase); game.events.length = 0; } show('play'); }, now); }
const LINGER = 3; // seconds you stay on the scene after you die, before the runestone
let pausedAt = 0, bestBefore = 0, killBefore = 0, fastBefore = 0, runBefore = 0, overAt = 0;
// You may still be clicking when a run ends: clicks and keys only count a moment after its screen is up.
function settle() { overAt = Infinity; requestAnimationFrame(() => requestAnimationFrame(() => { overAt = performance.now(); })); }
function pause() { if (screen !== 'play') return; pausedAt = performance.now(); keepBest(); clips.tick(about, true, true); $('clip1').hidden = film.steps < STEPS; input.clear(); input.loose = false; game.player.primed = false; if (game.player.cast) callOff(game); sound.pause(); if (document.pointerLockElement) document.exitPointerLock(); show(game.over ? 'over' : 'pause'); if (game.over) finish(); }
// Runs only end when you die, so a best score counts however you stop.
// The best single kill, the fastest one and the most in a row ever, kept the moment they happen. The very first of each is only kept, nothing says it's a record.
function record(e) {
  if (e.type !== 'kill' || lesson || screen === 'clip') return; if (!scene) clips.kill(e, killName(e)); if (TRYING) return; /* a run with the spear and the fire sword never sets a record */ const fast = Math.round(e.speed), best = store.get('topkill', 0), top = store.get('topspeed', 0);
  if (e.points > best) { store.set('topkill', e.points); e.best = best > 0; } if (fast > top) { store.set('topspeed', fast); e.fast = top > 0; }
  const run = store.get('topstreak', 0); if (e.streak > 1 && e.streak > run) { store.set('topstreak', e.streak); e.long = run > 0; }
}
// The feats she's done, kept the moment they happen like the records: not in the tutorial, the gallery or a replay.
const done = (() => { let t = null; try { t = localStorage.getItem('jotunheim.feats'); } catch { /* private mode */ } return load(t, store.get('topstreak', 0)); })();
function feat(e) { if (lesson || scene || TRYING || screen === 'clip') return; const fresh = earned(e).filter((id) => !done.has(id)); if (!fresh.length) return; for (const id of fresh) done.add(id); try { localStorage.setItem('jotunheim.feats', JSON.stringify([...done])); } catch { /* private mode */ } }
function keepBest() { const best = store.get('best3', 0); if (!lesson && !TRYING && game.score > best) store.set('best3', game.score); return best; }

function finish() {
  clips.tick(about, true); input.clear(); sound.hush(); title($('overTitle'), game.over.by === 'wolf' ? 'A Wolf|Got You' : game.over.king ? `Beli|${{ stomped: 'Stepped on You', beaten: 'Beat You', frozen: 'Froze You' }[game.over.king] || 'Ate You'}` : { stomped: 'A Giant|Stepped on You', beaten: 'A Giant|Beat You', speared: 'A Valkyrie|Ran You Through', blasted: 'A Laser Giant|Blew You Up', frozen: 'A Witch|Froze You' }[game.over.by === 'speared' ? 'speared' : game.over.how] || 'A Giant|Ate You'); settle();
  for (const [id, v] of [['endScore', game.score.toLocaleString('en-US')], ['endKills', game.kills], ['endTime', clock(game.over.time)]]) $(id).textContent = v;
  const best = bestBefore; keepBest(); const fresh = !TRYING && best > 0 && game.score > best; $('scoreName').textContent = fresh ? 'New best score' : 'Score'; $('scoreNote').textContent = best ? `${fresh ? 'Old best' : 'Best'} ${best.toLocaleString('en-US')}` : '';
  const top = game.topKill, fast = game.topSpeed, one = killBefore > 0 && top.points > killBefore, two = fastBefore > 0 && fast > fastBefore; $('killRow').hidden = $('fastRow').hidden = !game.kills; const run = game.bestStreak, long = runBefore > 0 && run > runBefore; $('runRow').hidden = run < 2;
  $('runName').textContent = long ? 'New longest streak' : 'Longest streak'; $('endRun').textContent = `${run} kills`; $('runNote').textContent = runBefore ? long ? `Old best ${runBefore}` : `Best ${runBefore}` : '';
  $('killName').textContent = one ? 'New best kill' : 'Best kill'; $('endKill').textContent = top.points.toLocaleString('en-US'); $('killNote').textContent = killBefore && !one ? `Best ${killBefore.toLocaleString('en-US')}` : killName(top) + (killBefore ? `\nOld best ${killBefore.toLocaleString('en-US')}` : '');
  $('fastName').textContent = two ? 'New fastest kill' : 'Fastest kill'; $('endFast').textContent = `${fast} m/s`; $('fastNote').textContent = fastBefore ? two ? `Old best ${fastBefore} m/s` : `Best ${fastBefore} m/s` : '';
  stone(); show('over'); if (document.pointerLockElement) document.exitPointerLock();
}

const stone = () => end.enter(view, [...document.querySelectorAll('#sums > div:not([hidden])')].map((d) => [...d.children].map((c) => c.textContent)));

// Clip That: the last half minute again, from the pause or the death screen. The three kept ones open from the main menu.
const about = () => ({ about: { version: document.lastModified, seed: game.seed, scene: scene && scene.id, lesson: !!lesson } });
function clipThat() {
  const clip = film.cut(film.steps - 30 * STEPS, film.steps), dead = screen === 'over', s = Math.floor(Math.min(30 * STEPS, clip.length) / STEPS + 1e-6), more = { ...about(), end: stands(game) }, line = `Midgard Offensive, last ${s} seconds, score ${game.score.toLocaleString('en-US')}`; if (dead) end.leave(); show('clip');
  const said = write(clip, more, line), text = () => said; replay.open(clip, { name: `Last ${s} Seconds`, live: dead ? null : { game }, text, ...saver(clip, `${game.seed}-${film.steps}`, text), done: () => { if (dead) { stone(); show('over'); $('clip2').focus({ preventScroll: true }); return; } show('pause'); $('clip1').focus({ preventScroll: true }); view.update(game, chase, steps.part, 0); view.render(); } });
}
// What a clip is called: its best kill, or how it ended.
const topKill = (clip) => clip.marks.filter((m) => m.what === 'kill').sort((a, b) => b.points - a.points)[0];
function called(clip) {
  const top = topKill(clip), end = clip.marks.find((m) => m.what === 'dead'), eaten = !!end && diedAs(end.how), s = Math.floor(Math.min(30 * STEPS, clip.length) / STEPS + 1e-6); if (!top) return { name: eaten || `${s} Seconds`, value: 0, says: '', eaten: false };
  const names = killName({ times: 1, ...top }).split(', '); return { name: names[1] || names[0], value: top.points, says: names[1] ? names[0] : '', eaten };
}
// How the replay keeps a clip. `of` says which moment it is, so it opens on Saved the second time.
const saver = (clip, of, text, more = {}) => ({ save: clips.has(of) ? null : async (over) => {
  if (navigator.storage && navigator.storage.persist && !/Firefox/.test(navigator.userAgent)) navigator.storage.persist().catch(() => {}); // Firefox would ask
  const top = topKill(clip), end = clip.marks.find((m) => m.what === 'dead'), pic = await replay.picture(top ? top.step : end ? end.step - 20 : replay.i); await clips.save(clip, { ...called(clip), ...more, of, pic }, await text(), over);
}, oldest: () => { const a = clips.oldest; return a && (a.title ? a.name : `${a.name}, ${new Date(a.played || a.on).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`); } });
async function watchKept(k, by) { const { clip, text, about: a } = await clips.get(k); clip.star = star(k, clip, a.value); watch(clip, KINDS[k], async () => text, by, saver(clip, `${k}-${a.on}`, async () => text, copyOf(k, a))); }
// A record can be kept for good before a better one takes its place. The copy is called what the record is, and when it was.
const copyOf = (k, a) => ({ played: a.on, name: `${KINDS[k]} (${day(a.on, true)})`, title: KINDS[k], line: SAYS[k](a.value), says: a.says });
async function keepKept(k) { const { clip, text, about: a } = await clips.get(k); await clips.save(clip, { ...called(clip), ...copyOf(k, a), of: `${k}-${a.on}`, pic: a.pic || '' }, text); }
async function watchSaved(id, by) { const { clip, text, about: a } = await clips.get(id); clip.star = star(kindOf(a), clip, a.title ? +a.line.replace(/\D/g, '') : a.value); watch(clip, a.title || a.name, async () => text, by); }
// Plays what somebody copied. It's played out again by the rules, so it only goes the same way while they're the same. Gives back what's wrong, if anything.
async function watchText(text, by = null) {
  let c = null, clip = null; try { c = await read(text); } catch { return 'Part of that clip is missing. Copy it again.'; } if (!c) return 'That isn’t a clip. The button beside Save Clip copies one.';
  try { clip = acted(city, c); } catch (e) { console.error(e); return 'That clip is from another version of the game, and it can’t play in this one.'; } finally { game.reset(); }
  const p = new Projector(city, clip); p.show(clip.length - 1); const same = !c.end || p.game.score === c.end.score && p.game.kills === c.end.kills, own = async () => text.slice(Math.max(0, text.indexOf('Midgard'))); if (!same) console.warn('Goes differently here', c.about, c.end);
  watch(clip, 'Pasted Clip', own, by, { ...saver(clip, `text-${tail(text)}`, own), note: same ? '' : 'The game has changed since this was copied, so it goes differently now' }); return '';
}
function watch(clip, name, text, by = null, more = {}) { if (screen !== 'menu') return; front.leave(view.camera); view.reset(); const from = document.body.dataset.panel; delete document.body.dataset.panel; show('clip'); replay.open(clip, { name, text, ...more, done: () => { toMenu(); if (from) document.body.dataset.panel = from; const b = by && (by.isConnected ? by : document.querySelector(`[data-clip="${by.dataset.clip}"]`)); if (b) b.focus({ preventScroll: true }); } }); }

const shots = new Shots(); // what the camera did, for the replays
const quiet = { x: 0, y: 0, stop: false, reel: true, jumpPressed: false, hooks: [false], vertical: 0, taps: [], slash: false };
const calm = () => !!settings.calm;
function happened(e, unheard = false) {
  const p = game.player; record(e); feat(e); view.react(e, game); if (!unheard) sound.play(e, p); hud.react(e, game);
  // A hit stops time for an instant and nudges the zoom. Your keys, speed and steering are left alone.
  const size = e.type === 'kill' ? (['tortured', 'unfocused', 'returned'].includes(e.rank) ? 'shattered' : e.rank) : ['knee', 'evade', 'sever', 'helmet', 'armor'].includes(e.type) ? 'cut' : null;
  if (size && !calm()) { if (!e.sent && !e.afar) steps.hold(RANK.hold[size], e.type === 'kill'); if (e.type !== 'kill') chase.punch(1.5); else if (e.sent || e.afar) chase.punch(RANK.hit[size].zoom); else chase.hit(p, RANK.hit[size]); }
  if (e.type === 'burrow') { const d = e.point.distanceTo(p.pos); if (d < 60) chase.jolt((1 - d / 60) * [0.5, 0.7, 0.7, 1.6][e.dig]); }
  if (e.type === 'drop') { const d = e.giant.pos.distanceTo(p.pos); if (d < 70) chase.jolt((1 - d / 70) * 1.5 * e.k); }
  if (e.type === 'burst') chase.burst(e.dir); else if (e.type === 'land' && e.hard && !e.stunned && !calm()) { steps.hold(LAND.hold); chase.slam(Math.min(1.5, e.fall / 22)); } else if (e.type === 'sever') chase.jolt(1);
  if (e.type === 'bump' && e.hard && !calm()) chase.jolt(0.9); if (e.type === 'fireslash') chase.jolt(0.6); else if (e.type === 'spearthrow') chase.punch(2);
  if (e.type === 'parry' && !e.more && !calm()) { steps.hold(PARRY.freeze, true); chase.punch(5); } if (e.type === 'spellhit' || e.type === 'dead' && e.how === 'frozen') chase.jolt(1.1);
  if (e.type === 'wallslam' && !calm()) { steps.hold(LAND.hold); chase.slam(0.8 + Math.min(0.5, e.speed / 80)); }
  if (e.punch && !calm()) chase.leap(e.dir, e.punch);
  if (e.type === 'treehit') chase.jolt((e.big ? 0.7 : 0.4) * (e.by ? Math.max(0, 1 - e.point.distanceTo(p.pos) / 60) : 1)); else if (e.type === 'treelands' || e.type === 'treebreaks') chase.jolt(1.5 * Math.max(0, 1 - e.point.distanceTo(p.pos) / 60));
  if (e.type === 'step') { const d = e.giant.pos.distanceTo(p.pos); if (p.grounded && d < 70 && !quietFall(e)) chase.jolt((1 - d / 70) * (e.heavy ? 1.6 : e.king ? 1.2 : 0.8)); } else if (e.type === 'attack' && e.giant.king && ['stomp', 'kick'].includes(e.kind)) chase.jolt(0.7); else if (e.type === 'grabbed') chase.jolt(1.4); else if (e.type === 'tug') chase.jolt(0.35);
}
// One screen frame: turn the view at once, then run the physics steps that have come due.
function frame(raw, now = Infinity) {
  const dt = Math.min(LONGEST, raw);
  const p = game.player, k = settings.sens * 0.005 * Math.PI / 180;
  if (screen === 'play') {
    shots.frame(dt); steps.advance(dt, now, (at) => {
      let i = quiet;
      if (screen === 'play') { const [x, y] = input.turn(at), look = chase.turn(x * k, y * k); i = input.read(look, chase.eye || p.pos.clone(), at); if (touch.on) touch.step(p, i, at, TICK, game); if (scene && scene.act) { Object.assign(i, scene.act(game, i)); if (i.follow) chase.comeTo(i.look); } if (tape) i = tape.keep(i); }
      const { numbers, input: asked } = steady(i); i = asked; // what a copied clip can say again exactly
      game.tick(i); if (lesson && screen === 'play') lesson.tick(game, i, game.events); chase.tick(p, i.look); const events = game.events.splice(0); for (const e of events) happened(e);
      film.keep(game, { events, yaw: chase.aimYaw, pitch: chase.aimPitch }, numbers, shots.step(chase, steps.left, chase.turned(...input.ahead().map((x) => x * k)))); clips.tick(about);
    });
    if (screen === 'play') { const [x, y] = input.ahead(); chase.peek(x * k, y * k); }
    const a = steps.part; chase.draw(p, p.prevPos.clone().lerp(p.pos, a), a, dt); shots.drawn(chase); view.update(game, chase, a, steps.moved(dt)); hud.update(game, view, dt); sound.update(p, !!game.over);
    if (lesson && lesson.finished) taught(); else if (game.over && screen === 'play' && game.time - game.over.time > LINGER) finish();
  } else if (screen === 'over') end.frame(view, dt, calm());
  else if (screen === 'menu') front.frame(view); else if (screen === 'clip') replay.frame(dt);
}
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - last) / 1000 || 0; last = now; if (document.hidden) return; pace.see(raw); const done = card ? card.done() : 1;
  ahead(); if (screen === 'play' && raw < 0.5 && !scene && pace.frame(raw, done)) resize(); // before drawing, because a new size wipes the picture
  if (!['pause', 'fail', 'taught'].includes(screen)) { frame(raw, now / 1000); const shadows = view.renderer.shadowMap; shadows.autoUpdate = pace.now.shadows === 1; if (drawn++ % pace.now.shadows === 0) shadows.needsUpdate = true; if (card) card.start(); view.render(); if (card) card.end(); if (screen === 'play') clips.picture(() => still(canvas)); }
  if (drawn === 2) document.body.classList.add('seen'); // the first picture is up, so the loading one fades out
  if (fps && counter.frame(raw, done)) { if (card) card.read(); fps.textContent = `${counter.rate} frames a second, slowest ${counter.slowest} ms,${card && card.ms !== null ? ` graphics card ${card.ms.toFixed(1)} ms, at most ${card.most.toFixed(1)},` : ''} sharpness ${pace.now.ratio.toFixed(1)}, lighter look ${pace.now.glass ? 'off' : 'on'}${view.look ? `, ${view.look.hour}, glow ${view.look.bloom ? 'on' : 'off'}` : ''}`; }
}
requestAnimationFrame(() => setTimeout(boot, 30));
