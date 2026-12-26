// Playing by thumb: arrows at the bottom left, Hook, Slice, Jump (or Up, when that's what it does) and the infinite runes at the bottom right, and the rest of the screen
// to aim, where a tap also shoots the hook. Presses go into the same line as keys, with the moment they happened.
import { TOUCH, Tether, Pairs, Label, arrows, aimGain } from './touch-rules.js';
import { RUSH } from './config.js';
import { carve } from '../ui/carve.js';

// A shard of dark ice with a bright rim, and a lit edge along its top.
const shard = (d, lit) => `<path class="rim" d="${d}"/><path class="well" d="${d}"/>${lit ? `<path class="lit" d="${lit}"/>` : ''}`;
const ARROW = 'M0-82L30-52L24-32L0-24L-24-32L-30-52Z', TIP = 'M0-74L18-52H9V-39H-9V-52H-18Z';
const EIGHT = (r, k = 0.42) => { const a = r, b = r * k; return `M${-b} ${-a}H${b}L${a} ${-b}V${b}L${b} ${a}H${-b}L${-a} ${b}V${-b}Z`; };
const word = (t, cap, r) => `<svg viewBox="${-r - 6} ${-r - 6} ${2 * r + 12} ${2 * r + 12}">${shard(EIGHT(r))}</svg>${carve(t, cap)}`;

export class Touch {
  constructor(input, pause) {
    this.input = input; this.on = false; this.tether = new Tether(); this.pairs = new Pairs(); this.label = new Label(); this.fingers = new Map(); this.dirs = new Set();
    const e = this.el = document.createElement('div'); e.id = 'touch';
    e.innerHTML = `<div class="pad"><svg viewBox="-86 -86 172 172">${[['forward', 0], ['right', 90], ['back', 180], ['left', 270]].map(([id, a]) => `<g data-arrow="${id}" transform="rotate(${a})">${shard(ARROW)}<path class="tip" d="${TIP}"/></g>`).join('')}</svg></div><div class="acts"><div class="thumb grapple">${word('Hook', 16, 44)}</div><div class="thumb slice">${word('Slice', 15.5, 44)}</div><div class="thumb jump jumps"><div class="up">${word('Up', 19, 44)}</div><div class="leap">${word('Jump', 15.5, 44)}</div></div><div class="thumb drop">${word(RUSH.name, 11.5, 44)}</div></div><button class="thumb stop" aria-label="Pause"><svg viewBox="-30 -30 60 60">${shard(EIGHT(24))}<path class="bars" d="M-9-11H-3V11H-9ZM3-11H9V11H3Z"/></svg></button>`;
    document.body.insertBefore(e, document.getElementById('menus')); const $ = (q) => e.querySelector(q);
    this.pad = $('.pad'); this.keys = { hook: $('.grapple'), jump: $('.jump'), drop: $('.drop'), slice: $('.slice'), stop: $('.stop') }; this.arrows = [...e.querySelectorAll('[data-arrow]')];
    this.pause = pause;
    for (const [type, f] of [['pointerdown', this.down], ['pointermove', this.move], ['pointerup', this.up], ['pointercancel', this.up]]) e.addEventListener(type, (ev) => { if (ev.pointerType === 'mouse') return; ev.preventDefault(); f.call(this, ev, ev.timeStamp / 1000); });
    // No scrolling, zooming, text selection or press-and-hold menu, and no pretend mouse afterwards.
    for (const type of ['touchstart', 'touchmove', 'touchend']) e.addEventListener(type, (ev) => ev.preventDefault(), { passive: false });
    e.addEventListener('contextmenu', (ev) => ev.preventDefault());
    $('.stop').addEventListener('click', () => pause()); // for a keyboard or a screen reader
    new MutationObserver(() => { if (document.body.dataset.screen !== 'play') this.clear(); }).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
  }
  // One more button, for the tutorial. It keeps its touches to itself, so they never aim or hook.
  button(name, press) { const b = document.createElement('button'); b.className = 'extra'; b.textContent = name; for (const t of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'touchend']) b.addEventListener(t, (e) => { e.stopPropagation(); if (t === 'touchend') e.preventDefault(); }, { passive: false }); const over = (e) => { const r = b.getBoundingClientRect(); return e.clientX > r.left - 10 && e.clientX < r.right + 10 && e.clientY > r.top - 10 && e.clientY < r.bottom + 10; }; // slide off it to change your mind
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) b.addEventListener(t, (e) => { b.classList.toggle('on', (t === 'pointerdown' || t === 'pointermove') && over(e)); if (t === 'pointerup' && over(e)) press(); }); b.addEventListener('click', (e) => { if (!e.detail) press(); }); this.el.append(b); }
  // Whether one tap keeps you hooked, or only a finger on Hook.
  auto(on) { this.tether.auto = on; this.tether.reset(); document.body.classList.toggle('hold-hook', !on); }
  use(on) { this.on = on; document.body.classList.toggle('touch', on); this.start(); }
  start() { this.clear(); this.tether.reset(); }
  clear() { this.fingers.clear(); this.dirs.clear(); this.lost = false; this.tether.pause(); this.pairs = new Pairs(); this.draw(); }
  // Fills in the hook for a step. In a giant's hand only Slice does anything, so it calls for you and the rest fades.
  step(p, i, at, dt, game = null) {
    if (game) { const { left, on } = game.rush, is = on ? 'raging' : left >= 1 ? 'full' : 'filling'; if (this.rush !== is) { this.rush = is; this.keys.drop.classList.remove('raging', 'full', 'filling'); this.keys.drop.classList.add(is); } const at = left.toFixed(2); if (this.filled !== at) { this.filled = at; this.keys.drop.style.setProperty('--left', at); } } // dim until it's full, then it beats, and lit for as long as they run
    if (this.lost && !i.slash) { this.lost = i.slashTap = p.primed = this.tether.slash = false; } // the phone took the finger off Slice, so that's no cut
    this.tether.step(p, i, at, dt); if (this.tether.missed) { const c = document.getElementById('cross'); c.classList.remove('nothing'); void c.getBoundingClientRect(); c.classList.add('nothing'); }
    if (this.label.step(p.wouldJump, at)) this.keys.jump.classList.toggle('jumps', this.label.on);
    if (this.held !== !!p.grabbed) { this.held = !!p.grabbed; this.el.classList.toggle('held', this.held); }
  }
  press(id, on, t) { this.input.press(id, on, t); }

  // The control nearest the finger, with some room around each. Anywhere else is for aiming.
  under(x, y) {
    let best = null, near = 1; const at = (el) => { const r = el.getBoundingClientRect(); return [x - r.left - r.width / 2, y - r.top - r.height / 2, r.width / 2]; };
    for (const id in this.keys) { const [dx, dy, r] = at(this.keys[id]), d = Math.hypot(dx, dy) / (r + 10); if (d < near) { near = d; best = id; } }
    const [dx, dy, r] = at(this.pad); if (Math.hypot(dx, dy) < r + 16) best = 'arrow';
    return best || 'aim';
  }
  around(x, y) { const r = this.pad.getBoundingClientRect(); return arrows(x - r.left - r.width / 2, y - r.top - r.height / 2, TOUCH.dead); }

  down(e, t) {
    if (!this.input.active) return; const kind = this.under(e.clientX, e.clientY), f = { kind, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at: t, seen: t, far: 0, pace: 0, dirs: [] }; this.fingers.set(e.pointerId, f);
    try { this.el.setPointerCapture(e.pointerId); } catch { /* already gone */ }
    if (kind === 'arrow') {
      f.dirs = this.around(e.clientX, e.clientY); const id = f.dirs[0]; this.steer(t, id); if (id && this.pairs.down(id, t) === 'slow') { this.press(id, 'up', t); this.press(id, 'down', t); }
    } else if (kind === 'jump') { this.press('jump', 'down', t); this.press('jump', 'up', t); }
    else if (kind === 'hook') { if (this.tether.auto) this.tether.tap(t); else this.tether.hold(true, t); }
    else if (kind === 'drop') { this.press('rush', 'down', t); this.press('rush', 'up', t); }
    else if (kind === 'slice') this.press('slash', 'down', t);
    this.draw();
  }
  move(e, t) {
    const f = this.fingers.get(e.pointerId); if (!f) return;
    if (f.kind === 'arrow') { const d = this.around(e.clientX, e.clientY); if (d.length) { f.dirs = d; this.steer(t); this.draw(); } return; } // crossing the middle keeps you going
    if (f.kind === 'stop') return; // any other thumb can aim, also one that began on a button
    const dx = e.clientX - f.x, dy = e.clientY - f.y; f.far = Math.max(f.far, Math.hypot(e.clientX - f.x0, e.clientY - f.y0));
    if (f.far < TOUCH.slop * (f.kind === 'aim' ? 1 : 2)) return; f.x = e.clientX; f.y = e.clientY;
    if (!f.aiming) { f.aiming = true; f.seen = t; return; } // what it took to begin doesn't count, so nothing jumps
    f.pace += (Math.hypot(dx, dy) / Math.max(4, (t - f.seen) * 1000) - f.pace) * 0.5; f.seen = t; const k = aimGain(f.pace); this.input.aim(dx * k, dy * k, t);
  }
  up(e, t) {
    const f = this.fingers.get(e.pointerId); if (!f) return; this.fingers.delete(e.pointerId); const gone = e.type === 'pointercancel';
    if (f.kind === 'arrow') { this.pairs.up(t); this.steer(t); }
    if (f.kind === 'hook' && !this.tether.auto && ![...this.fingers.values()].some((o) => o.kind === 'hook')) this.tether.hold(false, t);
    if (f.kind === 'slice') { this.press('slash', 'up', t); this.lost = gone; }
    if (f.kind === 'aim' && !gone && this.tether.auto && t - f.at <= TOUCH.tapTime && f.far <= TOUCH.tapMove) this.tether.tap(t);
    if (f.kind === 'stop' && !gone && this.under(e.clientX, e.clientY) === 'stop') this.pause();
    this.draw();
  }
  // Holds the arrows under every thumb on the pad. Only the one you `tapped` counts as a tap, never one you slid onto.
  steer(t, tapped) {
    const now = new Set([...this.fingers.values()].flatMap((f) => f.dirs));
    for (const id of this.dirs) if (!now.has(id)) this.press(id, 'up', t);
    for (const id of now) if (!this.dirs.has(id)) this.press(id, id === tapped ? 'down' : 'again', t);
    this.dirs = now;
  }
  draw() {
    const held = new Set([...this.fingers.values()].map((f) => f.kind)); for (const a of this.arrows) a.classList.toggle('on', this.dirs.has(a.dataset.arrow)); for (const id in this.keys) this.keys[id].classList.toggle('on', held.has(id));
  }
}
