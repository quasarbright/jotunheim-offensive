// Clip That: plays a clip back in the real drawing, sound and words, with a line to scrub along. The rules never run: every step is put back as it stood (film.js).
// It borrows the picture from the run you paused, and hands it back at the run's own last moment.
import { diedAs } from './effects.js';
import { V, clamp } from './math.js';
import { TICK } from './config.js';
import { ChaseCamera } from './camera.js';
import { Clock } from './clock.js';
import { Projector, towards } from './film.js';
import { put, viewed } from './shots.js';
import { Winder } from './wind.js';
import { SOLID, HOOKABLE } from './world.js';
import { icon } from './icons.js';
import { still } from './picture.js';
import { title } from '../ui/menus.js';

const off = (b, on) => b.setAttribute('aria-disabled', String(!!on)); // it keeps its place for the keyboard
const $ = (id) => document.getElementById(id), SPEEDS = [0.125, 0.25, 0.5, 1, 2], NAMES = { 0.125: '1/8×', 0.25: '1/4×', 0.5: '1/2×', 1: '1×', 2: '2×' };
const LONG = 30 / TICK, NEAR = 9, REST = 2500; // the most of a clip that's shown, how close (px) the line snaps to a mark, and how long the controls stay while it plays
const LEAD = 110, ROUGH = 6; // steps played unseen before a moment, so her pose, the camera and the bits in the air are what they were. Only a few while you drag
const at = (steps) => { const s = Math.max(0, steps) * TICK + 1e-6; return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };

// No hit holds the picture longer to the eye in slow motion, where it would look stuck.
class Reel extends Clock { hold(seconds, all) { super.hold(seconds * Math.min(1, this.speed || 1), all); } }

export class Replay {
  // `use` makes the page draw another game, camera and clock, and gives back the ones it had. `happened` is what the page does with each event.
  constructor({ view, hud, sound, city, use, happened, calm }) {
    Object.assign(this, { view, hud, sound, city, use, happened, calm, on: false, speed: 1 }); this.winder = new Winder($('view')); this.clock = new Reel(); this.chase = new ChaseCamera(city.world); this.controls();
  }
  // `text` gives the clip as text to paste, `save` keeps it (null when it's already kept), and `done` is what to do when you leave.
  open(clip, { name, text, done, live = null, save = null, oldest = null, note = '' }) {
    const { hud, view } = this; this.clip = clip; this.film = new Projector(this.city, clip); this.film.show(0); this.last = clip.length - 1; this.first = Math.max(0, clip.length - LONG); /* it can start up to a second early, on a whole reel */ this.done = done; this.live = live; this.text = null; this.said = ''; this.dragging = false; this.want = null; this.on = true;
    this.was = { hud: Object.fromEntries(['lesson'].map((k) => [k, hud[k]])), giants: this.city.world.giants, decks: this.city.world.decks }; Object.assign(hud, { lesson: null }); hud.reset(); $('hint').classList.remove('on'); $('taps').hidden = true;
    this.before = this.use(this.film.game, this.chase, this.clock); this.stand(this.film.game); this.chase.calm = view.still; this.sheds = [view.onShed, view.timber.onBrush, view.player.raven.onSound];
    /* what the buttons say, and the text to copy, come before the picture: if a step can't be drawn, the clip can still be copied and saved */
    $('clipCopy').hidden = !text; this.save = save; this.oldest = oldest; this.keeping(save ? '' : 'Saved'); this.note(note || (this.film.same ? '' : 'The town has changed since this was kept')); this.copied(''); if (text) text().then((t) => { if (this.clip === clip) this.text = t; }, (e) => { console.error(e); if (this.clip === clip) this.copied('Couldn’t Copy'); });
    this.name = name; title($('clipName'), name); $('clipSeek').min = this.first; $('clipSeek').max = this.last; $('clipEnd').textContent = at(clip.length - this.first); this.marks(); this.speed = 1; this.seek(this.first); this.pause(false); $('clipPlay').focus({ preventScroll: true });
  }
  close() {
    if (!this.on) return; const { view, hud, city } = this, { live } = this; this.playing = false;
    if (live) { this.seek(this.last); const all = [...live.game.giants, ...live.game.trees.cut]; view.adopt((o) => all.find((x) => (o.pose ? x.pose && x.id === o.id : x.c && x.i === o.i)) || o); } // the run's last moment, bits and all
    this.on = false; clearTimeout(this.resting); this.use(...this.before); city.world.giants = this.was.giants; city.world.decks = this.was.decks; Object.assign(hud, this.was.hud); hud.reset(); this.winder.cancel(); this.sound.hush(); this.sound.pace(1); this.sound.pause(); this.clip = this.film = null; this.done();
  }

  // --- time --------------------------------------------------------------------------------------
  step(quiet = false) {
    const i = this.i + 1; if (i > this.last) return false; const more = this.film.show(i), g = this.film.game, c = this.chase; this.i = i; this.since = 0; this.stand(g); this.hang(i, more); for (const e of more.events) this.happened(e, quiet); return true;
  }
  stand(g) { const { world } = this.city; world.giants = g.giants; world.decks = g.giants.filter((t) => !t.dead && !t.aloft && !t.buried && Math.hypot(t.pos.x - g.player.pos.x, t.pos.z - g.player.pos.z) < 14).flatMap((t) => t.decks()); } // his helmet and shoulders are in the camera's way, as in game.js
  // Hangs the camera where it was at step `i`. A clip kept before that was written down, or pasted, has it worked out again. `fresh`: nothing was shown just before.
  hang(i, more, fresh = false) {
    const c = this.chase, p = this.film.game.player, shot = this.clip.shots?.[i], aim = () => { c.aimYaw = c.yaw = more.yaw; c.aimPitch = c.pitch = more.pitch; }; if (fresh) { c.reset(p.pos, more.yaw, more.pitch); if (!shot) c.settle(p); } aim(); if (shot) { put(c, shot, fresh); c.mask = p.grabbed || p.dead ? SOLID : HOOKABLE; } else if (!fresh) { c.tick(p, c.look); aim(); }
  }
  // Her aim never waits for a step, not even while a hit holds the picture, so it goes on from this step's to where the mouse had it by the next one: `u` of the way.
  draw(dt, a = 1, u = 0) {
    const { chase: c, view, hud, clock } = this, g = this.film.game, p = g.player; Object.assign(c, viewed(this.clip, this.i, u));
    c.draw(p, p.prevPos.clone().lerp(p.pos, a), a, dt); view.update(g, c, a, clock.moved(dt)); hud.update(g, view, dt); this.winder.wind(this.time);
  }
  // Goes to a step. A little further on it just plays there, unseen. Anywhere else it starts from what stood a moment before.
  seek(to, rough = false) {
    to = clamp(Math.round(to), this.first, this.last); const { view, hud, clock, chase } = this, from = this.i, lead = rough ? ROUGH : LEAD; [view.onShed, view.timber.onBrush, view.player.raven.onSound] = [null, null, null]; clock.reset();
    if (from === undefined || this.jumped !== this.clip || to < from || to > from + 60 || this.loose && !rough) {
      const start = Math.max(0, to - lead), more = this.film.show(start), g = this.film.game, p = g.player; this.jumped = this.clip; this.i = start; this.time = start * TICK; this.stand(g); this.hang(start, more, true);
      hud.reset(); this.winder.cancel(); Object.assign(chase, viewed(this.clip, start)); chase.draw(p, p.pos, 1, 0); chase.apply(view.camera); view.moment(g, this.clip.marks.filter((m) => m.what === 'hole' && m.step <= start).map((m) => [{ id: m.id, pos: V(...m.at), yaw: m.yaw }, (start - m.step) * TICK])); this.draw(0);
    }
    this.loose = rough; let owed = 0; while (this.i < to) { this.step(true); this.time = this.i * TICK; if (++owed < 3 && this.i < to) continue; clock.still = 0; this.draw(owed * TICK); owed = 0; }
    clock.reset(); [view.onShed, view.timber.onBrush, view.player.raven.onSound] = this.sheds; this.line();
  }
  frame(raw) {
    if (this.want !== null) { const [to, rough] = this.want; this.want = null; this.seek(to, rough); }
    if (!this.playing) return; const { clock, sound } = this, dt = raw * this.speed; clock.speed = this.speed; this.time += dt; this.since = (this.since || 0) + dt; let ended = false; clock.advance(dt, 0, () => { ended = !this.step() || ended; this.since = clock.left; /* before a hit takes that time for itself */ });
    this.draw(dt, ended ? 1 : clock.part, ended ? 0 : towards(clock, this.since)); sound.update(this.film.game.player, !!this.film.game.over); sound.pace(Math.min(1, this.speed)); this.line(); if (ended || this.i >= this.last) this.pause(true);
  }
  pause(on = this.playing) {
    if (!on && this.i >= this.last) this.seek(this.first); this.playing = !on; const { sound } = this; if (on) { sound.hush(); sound.pause(); } else sound.start(); this.refresh(); this.wake();
  }
  // The controls go while it plays, and come back with any move, tap or key.
  wake() { clearTimeout(this.resting); $('clip').classList.remove('idle'); if (this.playing) this.resting = setTimeout(() => { if (!this.on || !this.playing || this.dragging) return; if (!document.body.classList.contains('touch') && document.querySelector('#clip :is(button, #clipUnder):hover')) return this.wake(); $('clip').classList.add('idle'); }, REST); }
  nudge(steps) { if (this.playing && Math.abs(steps) < 10) this.pause(true); this.want = [(this.want ? this.want[0] : this.i) + steps, false]; }
  faster(by) { this.speed = SPEEDS[clamp(SPEEDS.indexOf(this.speed) + by, 0, SPEEDS.length - 1)]; this.refresh(); }
  leave() { this.close(); }

  // --- the controls -------------------------------------------------------------------------------
  controls() {
    const press = (id, name, tip, does, solid) => { const b = $(id); if (name) b.replaceChildren(icon(name, solid)); if (tip) { b.dataset.tooltip = tip; b.setAttribute('aria-label', tip.replace(/ \(.*/, '')); } b.onclick = does; };
    press('clipLess', 'less', 'Back one second (←)', () => this.nudge(-50)); press('clipMore', 'more', 'Forward one second (→)', () => this.nudge(50)); press('clipPlay', 'pause', '', () => this.pause()); press('clipSlower', 'slower', '', () => this.faster(-1)); press('clipFaster', 'faster', '', () => this.faster(1)); press('clipCopy', '', 'Copy as text, to paste into a chat or back into Clips', () => this.copy()); press('clipSave', '', '', () => this.keep()); addEventListener('resize', () => { if (this.on) requestAnimationFrame(() => { if (this.on) this.marks(); }); }); press('clipBack', '', 'Back (Esc)', () => this.leave()); $('clipBack').prepend(icon('back'));
    const line = $('clipSeek'); line.oninput = () => { const wide = (line.clientWidth - 18) / Math.max(1, this.last - this.first), close = this.dragging && this.clip.marks.filter((m) => m.what !== 'hole').map((m) => m.step).sort((a, b) => Math.abs(a - line.value) - Math.abs(b - line.value))[0]; if (close && Math.abs(close - line.value) * wide < NEAR) line.value = close; this.want = [+line.value, this.dragging]; }; line.onpointerdown = () => { this.dragging = true; this.resume = this.playing; if (this.playing) this.pause(true); };
    line.onpointerup = line.onpointercancel = () => { if (!this.dragging) return; this.dragging = false; this.want = [+line.value, false]; line.blur(); if (this.resume) { const [to] = this.want; this.want = null; this.seek(to); this.pause(false); } };
    // First in line, so Esc leaves the clip and nothing more.
    addEventListener('keydown', (e) => {
      if (!this.on || e.metaKey || e.ctrlKey || e.altKey) return; const does = { Escape: () => this.leave(), ' ': () => this.pause(), ArrowLeft: () => this.nudge(e.shiftKey ? -1 : -50), ArrowRight: () => this.nudge(e.shiftKey ? 1 : 50), ',': () => this.nudge(-1), '.': () => this.nudge(1), '-': () => this.faster(-1), '=': () => this.faster(1), '+': () => this.faster(1), Home: () => { this.want = [this.first, false]; }, End: () => { this.want = [this.last, false]; }, s: () => this.keep(), S: () => this.keep() }[e.key];
      const here = document.activeElement; if (!does || e.key === ' ' && here && here.tagName === 'BUTTON' && here.id !== 'clipPlay' && document.body.classList.contains('keyboard')) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat && ['Escape', ' ', 's', 'S'].includes(e.key)) return; does();
    }, true);
    let hidden = false; for (const t of ['pointermove', 'pointerdown', 'keydown']) addEventListener(t, () => { if (!this.on) return; if (t === 'pointerdown') hidden = $('clip').classList.contains('idle'); this.wake(); }, true);
    $('view').addEventListener('click', () => { if (this.on && !(hidden && document.body.classList.contains('touch'))) this.pause(); }); // a click on the picture stops it or plays it. A thumb's first tap only brings the controls back
    const away = () => { if (this.on && this.playing) this.pause(true); }; addEventListener('blur', away); document.addEventListener('visibilitychange', () => { if (document.hidden) away(); });
  }
  // A named mark for each kill, and for the end of you. The kill a clip was kept for has its own name, and the rest are quieter. Names that would run into each other are left out.
  marks() {
    const box = $('clipMarks'), wide = box.clientWidth, { star } = this.clip, taken = []; box.textContent = '';
    for (const m of [...this.clip.marks].sort((a, b) => (b === star) - (a === star))) {
      if (m.what === 'hole' || m.step < this.first) continue; const x = (m.step - this.first) / Math.max(1, this.last - this.first), i = document.createElement('i'), t = document.createElement('span'); i.className = t.className = m.what + (star && m !== star && m.what === 'kill' ? ' other' : ''); i.style.left = `${x * 100}%`; t.textContent = m === star ? this.name : m.what === 'kill' ? 'Kill' : diedAs(m.how); box.append(i, t);
      const half = t.offsetWidth / 2, mid = clamp(x * wide, half - 8, wide - half + 8); if (taken.some(([a, b]) => mid + half + 6 > a && mid - half - 6 < b)) { t.remove(); continue; } taken.push([mid - half, mid + half]); t.style.left = `${mid}px`;
    }
  }
  // While it plays, the picture is on its way from the last step to this one, and so is the handle: it glides at any speed.
  line() {
    const s = $('clipSeek'), here = this.playing && this.i < this.last ? Math.max(this.first, this.i - 1 + this.clock.part) : this.i; if (!this.dragging) s.value = here; s.style.setProperty('--p', `${((this.dragging ? +s.value : here) - this.first) / Math.max(1, this.last - this.first) * 100}%`); const now = at(this.i + 1 - this.first); if ($('clipNow').textContent !== now) { $('clipNow').textContent = now; s.setAttribute('aria-valuetext', now); } const end = this.i >= this.last ? 1 : this.i <= this.first ? -1 : 0; if (end !== this.end) { this.end = end; this.refresh(); }
  }
  refresh() {
    const b = $('clipPlay'), what = this.playing ? 'Pause' : this.i >= this.last ? 'Play Again' : 'Play'; b.replaceChildren(icon({ Pause: 'pause', Play: 'play', 'Play Again': 'again' }[what], what === 'Play')); b.setAttribute('aria-label', what); off($('clipLess'), this.i <= this.first); off($('clipMore'), this.i >= this.last);
    $('clipSpeed').textContent = NAMES[this.speed]; const [slow, fast] = [$('clipSlower'), $('clipFaster')]; const least = this.speed === SPEEDS[0], most = this.speed === SPEEDS[SPEEDS.length - 1]; off(slow, least); off(fast, most); for (const [e, off, on, end] of [[slow, least, 'Half the speed (−)', 'As slow as it goes'], [fast, most, 'Twice the speed (+)', 'As fast as it goes']]) { e.dataset.tooltip = off ? end : on; e.setAttribute('aria-label', off ? end : on.slice(0, -4)); }
  }
  copied(what) { const b = $('clipCopy'); b.replaceChildren(icon(what === 'Copied' ? 'done' : 'copy')); clearTimeout(this.saidFor); if (what) { this.note({ Copied: 'Copied. Paste it in a chat, or in Clips on the main menu.' }[what] || what, 4); this.saidFor = setTimeout(() => this.copied(''), 1800); } }
  // A line over the bar, with a button in it if there's something to do about it.
  note(what, seconds = 0, act = null) { const n = $('clipNote'); n.textContent = what; if (act) n.append(Object.assign(document.createElement('button'), { textContent: act[0], onclick: act[1] })); clearTimeout(this.noteFor); if (seconds) this.noteFor = setTimeout(() => { n.textContent = ''; }, seconds * 1000); }
  // The button that keeps the clip: what it says now.
  keeping(what) { const b = $('clipSave'); this.busy = !!what; off(b, what); b.replaceChildren(icon(what === 'Saved' ? 'done' : 'save'), Object.assign(document.createElement('span'), { textContent: what || 'Save Clip' })); if (what) delete b.dataset.tooltip; else b.dataset.tooltip = 'Keep this clip in Clips, on the main menu (S)'; }
  // With no room left, the oldest clip can make way (`over`).
  async keep(over = false) {
    if (!this.save || this.busy) return; const { clip } = this, mine = () => this.clip === clip; this.keeping('Saving'); this.note('');
    try { await this.save(over); if (mine()) { this.save = null; this.keeping('Saved'); this.note('It’s in Clips, on the main menu.', 4); } }
    catch (e) {
      if (!['full', 'nowhere'].includes(e.message)) console.error(e); if (!mine()) return; this.keeping(''); const old = this.oldest && this.oldest(); if (e.message === 'full' && old && !over) { this.note(`There’s no room left in this browser. The one you’ve had longest is ${old}.`, 0, ['Replace It', () => { $('clipSave').focus({ preventScroll: true }); this.keep(true); }]); return; }
      this.note({ full: 'There’s no room left in this browser. You can still copy it as text.', nowhere: 'This browser won’t keep anything here, as in a private window. You can still copy it as text.' }[e.message] || 'That didn’t save. Try again.');
    }
  }
  // A still from this clip, a moment after step `i`. It goes there and back before anything is shown.
  picture(i) { const was = this.i, { view } = this; this.seek(Math.min(this.last, i + 9)); view.render(); const pic = still($('view')); this.seek(was); view.render(); return pic; }
  async copy() {
    const clip = this.clip; if (!this.text) { this.note('One moment, it’s still being written.', 2); return; } const [line, ...rest] = this.text.split('\n'), full = [`${line}, stopped at ${at(this.i)} of ${at(clip.length)}`, ...rest].join('\n'); // where you stopped says which moment you mean
    try { await navigator.clipboard.writeText(full); this.copied('Copied'); this.file(full); } catch { const t = Object.assign(document.createElement('textarea'), { value: full }); document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); this.copied(ok ? 'Copied' : 'Couldn’t Copy'); this.file(full); }
  }
  // With ?dev the same text is saved as a file too: a chat can change a long paste, but not a file.
  file(text) {
    if (!new URLSearchParams(location.search).has('dev')) return; const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'text/plain' })), download: `midgard-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.txt` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); this.note('Copied, and saved as a file you can drop in a chat.', 4);
  }
}
