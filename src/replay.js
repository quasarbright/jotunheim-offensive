// Clip That: plays a clip back in the real drawing, sound and words, with a line to scrub along. The rules never run: every step is put back as it stood (film.js).
// It borrows the picture from the run you paused, and hands it back at the run's own last moment.
import { V, clamp, lerp } from './math.js';
import { TICK } from './config.js';
import { ChaseCamera } from './camera.js';
import { Clock } from './clock.js';
import { Projector } from './film.js';
import { Winder } from './wind.js';
import { icon } from './icons.js';
import { title } from '../ui/menus.js';

const $ = (id) => document.getElementById(id), SPEEDS = [0.125, 0.25, 0.5, 1, 2], NAMES = { 0.125: '1/8×', 0.25: '1/4×', 0.5: '1/2×', 1: '1×', 2: '2×' };
const LEAD = 110, ROUGH = 6; // steps played unseen before a moment, so her pose, the camera and the bits in the air are what they were. Only a few while you drag
const at = (steps) => { const s = Math.max(0, steps) * TICK; return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };

// No hit holds the picture longer to the eye in slow motion, where it would look stuck.
class Reel extends Clock { hold(seconds, all) { super.hold(seconds * Math.min(1, this.speed || 1), all); } }

export class Replay {
  // `use` makes the page draw another game, camera and clock, and gives back the ones it had. `happened` is what the page does with each event.
  constructor({ view, hud, sound, city, use, happened, calm }) {
    Object.assign(this, { view, hud, sound, city, use, happened, calm, on: false, speed: 1 }); this.winder = new Winder($('view')); this.clock = new Reel(); this.chase = new ChaseCamera(city.world); this.controls();
  }
  // `text` gives the clip as text to paste, `done` is what to do when you leave.
  open(clip, { name, text, done, live = null }) {
    const { hud, view } = this; this.clip = clip; this.film = new Projector(this.city, clip); this.film.show(0); this.last = clip.length - 1; this.done = done; this.live = live; this.text = null; this.said = ''; this.dragging = false; this.want = null; this.on = true;
    this.was = { hud: Object.fromEntries(['slams', 'taught', 'hint', 'killed', 'hung', 'jumped', 'quiet', 'remember', 'lesson'].map((k) => [k, hud[k]])), giants: this.city.world.giants }; Object.assign(hud, { quiet: true, remember: false, lesson: null, hint: 99, slams: 3, taught: 9 }); hud.reset(); $('hint').classList.remove('on'); $('taps').hidden = true;
    this.before = this.use(this.film.game, this.chase, this.clock); this.city.world.giants = this.film.game.giants; this.chase.calm = view.still; this.sheds = [view.onShed, view.timber.onBrush];
    title($('clipName'), name); $('clipSeek').max = this.last; $('clipEnd').textContent = at(clip.length); this.marks(); this.speed = 1; this.seek(0); this.pause(false); $('clipPlay').focus({ preventScroll: true });
    $('clipCopy').hidden = !text; $('clipNote').textContent = this.film.same ? '' : 'The town has changed since this was kept'; this.copied(''); if (text) text().then((t) => { if (this.clip === clip) this.text = t; }, (e) => { console.error(e); if (this.clip === clip) this.copied('Couldn’t Copy'); });
  }
  close() {
    if (!this.on) return; const { view, hud, city } = this, { live } = this; this.playing = false;
    if (live) { this.seek(this.last); const all = [...live.game.giants, ...live.game.trees.cut]; view.adopt((o) => all.find((x) => (o.pose ? x.pose && x.id === o.id : x.c && x.i === o.i)) || o); } // the run's last moment, bits and all
    this.on = false; this.use(...this.before); city.world.giants = this.was.giants; Object.assign(hud, this.was.hud); hud.reset(); this.winder.cancel(); this.sound.hush(); this.sound.time({ pace: 1, slowed: 0, began: this.sound.began }); this.sound.pause(); this.clip = this.film = null; this.done();
  }

  // --- time --------------------------------------------------------------------------------------
  step(quiet = false) {
    const i = this.i + 1; if (i > this.last) return false; const more = this.film.show(i), g = this.film.game, c = this.chase; this.i = i; this.city.world.giants = g.giants; this.wasLook = this.look; this.look = { yaw: more.yaw, pitch: more.pitch };
    if (!this.wasLook) this.wasLook = this.look; c.aimYaw = more.yaw; c.aimPitch = more.pitch; c.yaw = more.yaw; c.pitch = more.pitch; c.tick(g.player, c.look); for (const e of more.events) this.happened(e, quiet); return true;
  }
  draw(dt, a = 1) {
    const { chase: c, view, hud, clock } = this, g = this.film.game, p = g.player, turn = this.look.yaw - this.wasLook.yaw; c.yaw = this.wasLook.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * a; c.pitch = lerp(this.wasLook.pitch, this.look.pitch, a);
    c.draw(p, p.prevPos.clone().lerp(p.pos, a), a, dt); view.update(g, c, a, clock.moved(dt)); hud.update(g, view, dt); this.winder.wind(this.time);
  }
  // Goes to a step. A little further on it just plays there, unseen. Anywhere else it starts from what stood a moment before.
  seek(to, rough = false) {
    to = clamp(Math.round(to), 0, this.last); const { view, hud, clock, chase } = this, from = this.i, lead = rough ? ROUGH : LEAD; [view.onShed, view.timber.onBrush] = [null, null]; clock.reset();
    if (from === undefined || this.jumped !== this.clip || to < from || to > from + 60 || this.loose && !rough) {
      const start = Math.max(0, to - lead), more = this.film.show(start), g = this.film.game, p = g.player; this.jumped = this.clip; this.i = start; this.time = start * TICK; this.look = this.wasLook = { yaw: more.yaw, pitch: more.pitch }; this.city.world.giants = g.giants;
      chase.reset(p.pos, more.yaw, more.pitch); hud.reset(); this.winder.cancel(); chase.apply(view.camera); view.moment(g, this.clip.marks.filter((m) => m.what === 'hole' && m.step <= start).map((m) => [{ id: m.id, pos: V(...m.at), yaw: m.yaw }, (start - m.step) * TICK])); this.draw(0);
    }
    this.loose = rough; let owed = 0; while (this.i < to) { this.step(true); this.time = this.i * TICK; if (++owed < 3 && this.i < to) continue; clock.still = 0; this.draw(owed * TICK); owed = 0; }
    clock.reset(); const slow = this.film.more.slow; if (slow && slow[0] > 0) clock.slow(...slow); clock.began = this.sound.began || 0; [view.onShed, view.timber.onBrush] = this.sheds; this.line();
  }
  frame(raw) {
    if (this.want !== null) { const [to, rough] = this.want; this.want = null; this.seek(to, rough); }
    if (!this.playing) return; const { clock, sound } = this, dt = raw * this.speed; clock.speed = this.speed; this.time += dt; let ended = false; clock.advance(dt, 0, () => { ended = !this.step() || ended; });
    this.draw(dt, ended ? 1 : clock.part); sound.update(this.film.game.player, !!this.film.game.over); sound.time({ pace: clock.pace * Math.min(1, this.speed), slowed: clock.slowed / this.speed, began: clock.began, aim: clock.aim }); this.line(); if (ended || this.i >= this.last) this.pause(true);
  }
  pause(on = this.playing) {
    if (!on && this.i >= this.last) this.seek(0); this.playing = !on; const { sound } = this; if (on) { sound.hush(); sound.pause(); } else sound.start(); this.refresh();
  }
  nudge(steps) { if (this.playing && Math.abs(steps) < 10) this.pause(true); this.want = [(this.want ? this.want[0] : this.i) + steps, false]; }
  faster(by) { this.speed = SPEEDS[clamp(SPEEDS.indexOf(this.speed) + by, 0, SPEEDS.length - 1)]; this.refresh(); }
  leave() { this.close(); }

  // --- the controls -------------------------------------------------------------------------------
  controls() {
    const press = (id, name, tip, does, solid) => { const b = $(id); if (name) b.replaceChildren(icon(name, solid)); if (tip) { b.dataset.tooltip = tip; b.setAttribute('aria-label', tip.replace(/ \(.*/, '')); } b.onclick = does; };
    press('clipLess', 'less', 'Back one second (←)', () => this.nudge(-50)); press('clipMore', 'more', 'Forward one second (→)', () => this.nudge(50)); press('clipPlay', 'pause', '', () => this.pause()); press('clipSlower', 'slower', '', () => this.faster(-1)); press('clipFaster', 'faster', '', () => this.faster(1)); press('clipCopy', '', '', () => this.copy()); press('clipBack', '', '', () => this.leave()); $('clipBack').prepend(icon('back'));
    const line = $('clipSeek'); line.oninput = () => { this.want = [+line.value, this.dragging]; }; line.onpointerdown = () => { this.dragging = true; this.resume = this.playing; if (this.playing) this.pause(true); };
    line.onpointerup = line.onpointercancel = () => { if (!this.dragging) return; this.dragging = false; this.want = [+line.value, false]; line.blur(); if (this.resume) { const [to] = this.want; this.want = null; this.seek(to); this.pause(false); } };
    // First in line, so Esc leaves the clip and nothing more.
    addEventListener('keydown', (e) => {
      if (!this.on || e.metaKey || e.ctrlKey || e.altKey) return; const does = { Escape: () => this.leave(), ' ': () => this.pause(), ArrowLeft: () => this.nudge(e.shiftKey ? -1 : -50), ArrowRight: () => this.nudge(e.shiftKey ? 1 : 50), ',': () => this.nudge(-1), '.': () => this.nudge(1), '-': () => this.faster(-1), '=': () => this.faster(1), '+': () => this.faster(1), Home: () => { this.want = [0, false]; }, End: () => { this.want = [this.last, false]; } }[e.key];
      const here = document.activeElement; if (!does || e.key === ' ' && here && here.tagName === 'BUTTON' && here.id !== 'clipPlay' && document.body.classList.contains('keyboard')) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat && ['Escape', ' '].includes(e.key)) return; does();
    }, true);
    const away = () => { if (this.on && this.playing) this.pause(true); }; addEventListener('blur', away); document.addEventListener('visibilitychange', () => { if (document.hidden) away(); });
  }
  // A mark for each kill, and one for the end of you.
  marks() { $('clipMarks').replaceChildren(...this.clip.marks.filter((m) => m.what !== 'hole').map((m) => { const i = document.createElement('i'); i.className = m.what; i.style.left = `${m.step / Math.max(1, this.last) * 100}%`; return i; })); }
  line() { const s = $('clipSeek'); if (!this.dragging) s.value = this.i; s.style.setProperty('--p', `${(this.dragging ? +s.value : this.i) / Math.max(1, this.last) * 100}%`); const now = at(this.i); if ($('clipNow').textContent !== now) $('clipNow').textContent = now; const over = this.i >= this.last; if (over !== this.over) { this.over = over; this.refresh(); } }
  refresh() {
    const b = $('clipPlay'), what = this.playing ? 'Pause' : this.i >= this.last ? 'Play Again' : 'Play'; b.replaceChildren(icon({ Pause: 'pause', Play: 'play', 'Play Again': 'again' }[what], what === 'Play')); b.setAttribute('aria-label', what); b.dataset.tooltip = `${what} (Space)`;
    $('clipSpeed').textContent = NAMES[this.speed]; const [slow, fast] = [$('clipSlower'), $('clipFaster')]; slow.disabled = this.speed === SPEEDS[0]; fast.disabled = this.speed === SPEEDS[SPEEDS.length - 1]; for (const [e, off, on, end] of [[slow, slow.disabled, 'Half the speed (−)', 'As slow as it goes'], [fast, fast.disabled, 'Twice the speed (+)', 'As fast as it goes']]) { e.dataset.tooltip = off ? end : on; e.setAttribute('aria-label', off ? end : on.slice(0, -4)); }
  }
  copied(what) { this.said = what; const b = $('clipCopy'); b.replaceChildren(icon(what === 'Copied' ? 'done' : 'copy'), Object.assign(document.createElement('span'), { textContent: what || 'Copy as Text' })); clearTimeout(this.saidFor); if (what) this.saidFor = setTimeout(() => this.copied(''), 1800); }
  async copy() {
    const clip = this.clip; if (!this.text) { this.copied('One Moment'); return; } const [line, ...rest] = this.text.split('\n'), full = [`${line}, stopped at ${at(this.i)} of ${at(clip.length)}`, ...rest].join('\n'); // where you stopped says which moment you mean
    try { await navigator.clipboard.writeText(full); this.copied('Copied'); } catch { const t = Object.assign(document.createElement('textarea'), { value: full }); document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); this.copied(ok ? 'Copied' : 'Couldn’t Copy'); }
  }
}
