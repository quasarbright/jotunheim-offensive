// The keys: what each one does, which one it is now, and what to call it. Changes are kept in this browser.
export const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '');
export const ACTIONS = [
  { id: 'forward', name: 'Move Forward', code: 'KeyW' },
  { id: 'back', name: 'Move Backward', code: 'KeyS' },
  { id: 'left', name: 'Move Left', code: 'KeyA' },
  { id: 'right', name: 'Move Right', code: 'KeyD' },
  { id: 'jump', name: 'Jump', code: 'Space' },
  { id: 'hook', name: 'Hook', code: 'Mouse2' },
  { id: 'slash', name: 'Slash', code: 'Mouse0' },
  { id: 'slash2', name: 'Slash (Alternate)', code: 'KeyF' },
  { id: 'stop', name: 'Stop Reeling', code: 'KeyC' },
];
// Being tried out, on this link only (powers.js).
export const TRYING = typeof location !== 'undefined' && /[?&]try=powers\b/.test(location.search || ''), TRIED = [{ id: 'spear', name: 'Throw Spear', code: 'KeyQ' }, { id: 'fire', name: 'Fire Sword', code: 'KeyE' }];
if (TRYING) ACTIONS.push(...TRIED);
const USUAL = 'jotunheim.keys', SAVED = TRYING ? 'jotunheim.keys.powers' : USUAL, now = new Map(), heard = new Set();
// The left and right Shift, Ctrl and Alt keys count as one.
export const plain = (code) => (code || '').replace(/^(Shift|Control|Alt)(Left|Right)$/, '$1');
function refuse(code) {
  if (!code || code === 'Unidentified') return 'The browser can’t tell which key that is.';
  if (code === 'Escape') return 'Esc always pauses.';
  if (/^(Numpad)?Enter$/.test(code)) return 'Enter skips lessons in the tutorial.';
  if (/^(Meta|OS)/.test(code)) return `The ${MAC ? 'Command' : 'Windows'} key belongs to your computer.`;
  if (code === 'Control' && !MAC) return 'Ctrl can’t be used here, because Ctrl+W closes the tab.';
  if (/^(F\d+|Tab|PrintScreen|ContextMenu|CapsLock|NumLock|ScrollLock|Fn.*)$/.test(code)) return 'Your browser or computer uses that key.';
  return null;
}
function reset() { for (const a of ACTIONS) now.set(a.id, a.code); }
function load() {
  reset(); let saved = null; try { saved = JSON.parse(localStorage.getItem(SAVED) ?? localStorage.getItem(USUAL)); } catch { /* private mode, or something else wrote there */ }
  if (!saved || typeof saved !== 'object') return;
  if (!saved.hook && (saved.hookL || saved.hookR)) saved = { ...saved, hook: saved.hookR, slash: 'Mouse0', slash2: saved.slash }; // from when there were two hooks. Your own slice key becomes the second one
  for (const a of ACTIONS) { const c = saved[a.id]; if (typeof c === 'string' && !refuse(c)) now.set(a.id, c); }
  if (TRYING) for (const a of TRIED) if ([...now].some(([id, c]) => id !== a.id && c === now.get(a.id))) now.set(a.id, ['KeyQ', 'KeyE', 'KeyR', 'KeyT', 'KeyV', 'KeyG', 'KeyB', 'KeyX', 'KeyZ', 'KeyH', 'KeyY'].find((c) => ![...now.values()].includes(c))); // you have something else on that key already, and that stays
  if (new Set(now.values()).size < ACTIONS.length) reset(); // two actions on one key can't have come from here
}
function changed() {
  try { if (isDefault()) localStorage.removeItem(SAVED); else localStorage.setItem(SAVED, JSON.stringify(Object.fromEntries(now))); } catch { /* private mode */ }
  for (const f of heard) f();
}
export const codeOf = (id) => now.get(id);
export const isDefault = () => ACTIONS.every((a) => now.get(a.id) === a.code);
// Gives an action a key, swapping if another action has it. Returns null, or why that key can't be used.
export function bind(id, raw) {
  const code = plain(raw), no = refuse(code); if (no || !now.has(id)) return no || 'There’s no such action.';
  const was = now.get(id); for (const [k, c] of now) if (c === code) now.set(k, was); now.set(id, code); changed(); return null;
}
export function resetKeys() { reset(); changed(); }
export function onKeys(fn) { heard.add(fn); return () => heard.delete(fn); }
const NAMES = { Mouse0: 'Left Mouse', Mouse1: 'Middle Mouse', Mouse2: 'Right Mouse', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', Control: 'Ctrl', Alt: MAC ? 'Option' : 'Alt', ArrowUp: 'Up Arrow', ArrowDown: 'Down Arrow', ArrowLeft: 'Left Arrow', ArrowRight: 'Right Arrow', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: '’', Backquote: '`', Backslash: '\\', Comma: ',', Period: '.', Slash: '/' };
// What to call a key on the screen.
export const label = (raw) => { const code = plain(raw); return NAMES[code] || code.replace(/^(Key|Digit)/, '').replace(/^Numpad(.+)/, 'Numpad $1').replace(/([a-z])([A-Z])/g, '$1 $2'); };
export const keyName = (id) => label(codeOf(id));
load();
