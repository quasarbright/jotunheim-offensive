// Keys and mouse, turned into what the player is asking for. Which key does what is in keys.js.
import { codeOf, keyName, plain, MAC, ACTIONS, TRYING } from './keys.js';
import { BURST } from './config.js';

const MOVES = { forward: 'w', back: 's', left: 'a', right: 'd' }, OTHER = { w: 's', s: 'a', a: 'd', d: 'a' }, BOUNCE = 0.02; // a key that comes back this soon (s) after it was let go bounced, nobody pressed it
const SLASH = ['slash', 'slash2']; // either one does
// The controls lists are drawn from this.
export const controls = () => {
  const move = Object.keys(MOVES).map(keyName);
  return [
    { keys: move, does: 'Move, on the ground or in the air' },
    { keys: [keyName('hook')], does: 'Shoot your hook (hold). It reels you in' },
    { keys: [keyName('stop')], does: 'Stop reeling and swing (hold)' },
    { keys: [keyName('jump')], does: 'Jump. Press it again in the air to dash up' },
    { keys: [keyName('slash'), keyName('slash2')], does: 'Hold to ready your axes, let go to slash' },
    { keys: move, does: 'In the air, tap the same key twice, fast, to dash that way. Each one uses a rune' },
    ...(TRYING ? [{ keys: [keyName('spear')], does: 'Draw the spear, let go to throw. It uses 4 runes' }, { keys: [keyName('fire')], does: 'One big slash with the fire sword. It uses 3 runes' }] : []),
    { keys: ['Esc'], does: 'Pause or resume' },
  ];
};
const BUTTONS = [[1, 'Mouse0'], [2, 'Mouse2'], [4, 'Mouse1'], [8, 'Mouse3'], [16, 'Mouse4']];
const used = (code) => ['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code) || ACTIONS.some((a) => codeOf(a.id) === code);

// Keys, buttons and mouse moves wait in line with the time they happened, and each physics step takes the
// ones that came before it. So what you press lands on the same step at any refresh rate.
export class Input {
  constructor(el) {
    this.el = el; this.active = false; this.held = new Set(); this.drag = this.loose = false; this.line = []; this.moves = []; this.buttons = 0; this.old = new Set(); this.clear();
    const add = (e, code, on) => this.line.push({ t: e.timeStamp / 1000, code, on });
    addEventListener('keydown', (e) => {
      const code = plain(e.code); this.held.add(e.code);
      if (!e.repeat) this.old.delete(code); if (!this.active) return;
      if (used(code) && !e.metaKey && (!e.ctrlKey || MAC)) e.preventDefault(); // on a Mac Ctrl is a key of the game, and shortcuts use Command
      if (!e.metaKey) if (!this.old.has(code)) add(e, code, e.repeat ? 'again' : 'down'); // a repeat counts as held, so a key pressed just before play starts still works
    });
    addEventListener('keyup', (e) => { this.held.delete(e.code); this.old.delete(plain(e.code)); if (/^Meta/.test(e.code)) { for (const k of this.held) add(e, plain(k), 'up'); this.held.clear(); } /* a Mac says nothing about keys let go while Command is down */ add(e, plain(e.code), 'up'); }, true); // first in line, so a menu can't hide that a key was let go
    addEventListener('blur', () => this.held.clear());
    // Which buttons are down, by the list that comes with each event. With Ctrl held on a Mac, some browsers call the
    // left button the right one, but the list still says left.
    // On a Mac that list is what's down by the time the event is made, so a quick click, or one while another button changes, can be missing from it. Then the button it's about decides.
    const mouse = (e, on) => {
      const was = this.buttons, own = [1, 4, 2, 8, 16][e.button] || 0, seen = on ? e.buttons & ~was : was & ~e.buttons, bits = seen || (on || was & own ? own : 0); this.buttons = on ? was | bits : was & ~bits;
      for (const [bit, code] of BUTTONS) if (bits & bit) { if (!on || was & bit) add(e, code, 'up'); if (on && this.active) add(e, code, 'down'); }
    };
    addEventListener('mousedown', (e) => { mouse(e, true); if (this.active) e.preventDefault(); });
    addEventListener('mouseup', (e) => { mouse(e, false); if (this.active && e.button > 2) e.preventDefault(); });
    addEventListener('contextmenu', (e) => { if (this.active || e.target === el) e.preventDefault(); });
    let first = false; document.addEventListener?.('pointerlockchange', () => { first = document.pointerLockElement === el; });
    addEventListener('mousemove', (e) => {
      if (!this.active || !(this.drag || this.loose || document.pointerLockElement === el)) return;
      if (e.buttons & ~this.buttons) mouse({ timeStamp: e.timeStamp, buttons: e.buttons }, true); // a press nobody told us about
      if (first) { first = false; return; } // the first one after it's captured can carry the jump from where the mouse was
      if (Math.abs(e.movementX) > 500 || Math.abs(e.movementY) > 500) return; // some browsers report a jump when capture starts
      this.moves.push({ t: e.timeStamp / 1000, x: e.movementX, y: e.movementY });
    });
  }
  // What the on-screen controls press, by what it does. They also turn you.
  press(id, on, t) { this.line.push({ t, code: codeOf(id), on }); }
  aim(x, y, t) { this.moves.push({ t, x, y }); }
  clear() { this.down = new Set(); this.taps = []; this.last = {}; this.line.length = this.moves.length = 0; this.jumpPressed = this.slashTap = this.slashFresh = this.spear = this.fire = false; }
  // A new run starts with nothing held: a key still down from the last one counts once it's pressed again.
  forget() { this.old = new Set([...this.held].map(plain)); }
  // Held keys that count from the first moment when play starts.
  resume() { const hold = [...Object.keys(MOVES), 'stop'].map(codeOf); for (const k of this.held) if (hold.includes(plain(k)) && !this.old.has(plain(k))) this.down.add(plain(k)); }
  // How far the mouse moved up to a moment, taken once. `ahead` is what's left after that, for the picture.
  turn(at = Infinity) { let x = 0, y = 0; while (this.moves.length && this.moves[0].t <= at) { const m = this.moves.shift(); x += m.x; y += m.y; } return [x, y]; }
  ahead() { let x = 0, y = 0; for (const m of this.moves) { x += m.x; y += m.y; } return [x, y]; }
  apply({ code, on, t }) {
    if (on === 'up') { for (const id in MOVES) if (code === codeOf(id) && this.down.has(code)) { this.taps.push(MOVES[id].toUpperCase()); this.last.up = t; } if (SLASH.some((id) => code === codeOf(id)) && this.slashFresh && this.down.has(code)) this.slashTap = true; this.down.delete(code); return; }
    this.down.add(code); if (on === 'again') return;
    if (code === codeOf('jump')) this.jumpPressed = true;
    if (code === codeOf('spear')) this.spear = true; if (code === codeOf('fire')) this.fire = true; // only on the keyboard while they're being tried out (keys.js)
    if (SLASH.some((id) => code === codeOf(id))) this.slashFresh = true;
    for (const id in MOVES) if (code === codeOf(id)) {
      // Two presses are a dash only if they came quickly on the player's own clock. The game's stands still on a hit, so there two slow ones could look quick. Another direction in between starts the count over.
      const k = MOVES[id], w = this.last, back = t - w.up; if (w.k === k && (t - w.at > BURST.doubleTap + 0.01 || back > 0 && back < BOUNCE)) this.taps.push(OTHER[k]);
      this.last = { k, at: t, up: 9e9 }; this.taps.push(k);
    }
  }
  // What the player is asking for at a step's moment. Presses count once. Hooks reel unless `stop` is held.
  read(look, eye, at = Infinity) {
    while (this.line.length && this.line[0].t <= at) this.apply(this.line.shift());
    const k = (id) => this.down.has(codeOf(id)), stop = k('stop');
    const i = { x: k('right') - k('left'), y: k('forward') - k('back'), stop, reel: !stop, jumpPressed: this.jumpPressed, hooks: [k('hook')], snap: this.snap, vertical: 0, taps: this.taps, slash: SLASH.some(k), slashTap: this.slashTap, spear: this.spear, fire: this.fire, spearHeld: TRYING && k('spear'), look, eye };
    this.jumpPressed = false; this.slashTap = false; this.slashFresh = this.spear = this.fire = false; this.taps = []; return i;
  }
}
