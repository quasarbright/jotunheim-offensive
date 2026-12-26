// The Controls screen: every action with its key. Choose one, then press the new key. It also explains bursts.
import { ACTIONS, codeOf, label, bind, resetKeys, isDefault, onKeys } from '../src/keys.js';

const HOW = { hook: 'hold', jump: 'again in the air bursts up', slash: 'hold, then let go', stop: 'hold', focus: 'tap or hold' }; // how the key is used, where a tap isn't enough
const TOUCH = [['Arrows', 'Move. Tap one twice to burst that way.'], ['Hook', '<span class="auto">Shoot your hook. Tapping the screen does it too.</span><span class="by-finger">Hold to stay hooked. Let go to unhook.</span>'], ['Slice', 'Hold, then let go to cut.<span class="auto"> It also unhooks you.</span>'], ['Jump', 'Jump. In the air it says Up, and bursts you up.'], ['Focus', 'Tap to slow time until your next move, or hold to keep it slow. The bar runs down, and scoring fills it. One tap of an arrow is a burst then. After a kill, a hard landing or a slam into a wall, it’s free for a moment.'], ['Drag', 'Look around and aim, from anywhere but the arrows.']]; // src/touch.js
const body = document.body, $ = (q) => document.querySelector(q), cap = (code) => `<kbd>${label(code).replace(/[<&]/g, '')}</kbd>`;
export function keysScreen() {
  const list = $('.keys'), bursts = $('.bursts'), said = $('.said'), ASK = 'Click a key to change it.'; let asking = null, since = 0; said.textContent = ASK;
  const rows = ACTIONS.map((a, i) => { const b = document.createElement('button'), n = document.createElement('span'), k = document.createElement('kbd'); b.className = 'key'; if (i >= Math.ceil((ACTIONS.length + 1) / 2)) b.dataset.side = 'right'; n.textContent = a.name; if (HOW[a.id]) { const h = document.createElement('small'); h.textContent = HOW[a.id]; n.append(' ', h); } b.append(n, k); b.onclick = () => ask(a.id, k); list.append(b); return [a.id, k]; });
  const pause = document.createElement('div'); pause.className = 'key fixed'; pause.innerHTML = '<span>Pause</span><kbd>Esc</kbd>'; list.append(pause); const half = Math.ceil(list.children.length / 2);
  list.style.gridTemplateRows = `repeat(${half}, auto)`;
  const touch = document.createElement('dl'); touch.className = 'touches'; touch.innerHTML = TOUCH.map(([what, does]) => `<div><dt>${what}</dt><dd>${does}</dd></div>`).join('') + '<div><dt>Runes</dt><dd>One for each burst. They come back by themselves, slowly in the air, and not while you hold Slice. Every cut and kill lights one.</dd></div>'; list.after(touch);
  const draw = () => {
    $('#resetKeys').disabled = isDefault(); document.querySelectorAll('#burst kbd').forEach((k, i) => { k.textContent = label(codeOf(['focus', 'jump'][i])); });
    $('#grip kbd').textContent = body.classList.contains('touch') ? 'Slice' : label(codeOf('slash'));
    for (const [id, k] of rows) k.textContent = label(codeOf(id)); const run = ['forward', 'left', 'back', 'right'].map((id) => cap(codeOf(id)));
    bursts.innerHTML = `<b>Bursts</b><p>A burst throws you hard one way. Tap ${run[0]} twice, fast, to burst forward, in the air or on the ground. ${run[1]} ${run[2]} ${run[3]} work too.</p><p>In the air, ${cap(codeOf('jump'))} bursts straight up. Each burst uses a rune. Runes come back by themselves, slowly in the air, and not while you hold a slice. Every cut and every kill lights one.</p><b>Focus</b><p>Tap ${cap(codeOf('focus'))} to slow time until your next move, or hold it to keep time slow. One press of ${run[0]} ${run[1]} ${run[2]} or ${run[3]} is a burst then. It runs your Focus bar down, and scoring fills it. After a kill, a hard landing or a slam into a wall, it’s free for a moment. On a wall, one press jumps you off it.</p>`;
  };
  const refit = () => dispatchEvent(new Event('refit')); // ui/menus.js redraws the board round the new words
  const stop = () => { asking = null; delete body.dataset.asking; draw(); refit(); };
  function ask(id, k) { stop(); asking = id; since = performance.now(); body.dataset.asking = id; k.textContent = 'Press a key'; said.textContent = 'Press the new key or mouse button. Esc cancels.'; }
  function take(e, code) {
    if (!asking) return; e.preventDefault(); e.stopImmediatePropagation(); const id = asking;
    if (code === 'Escape') { said.textContent = ASK; return stop(); }
    const before = ACTIONS.map((a) => codeOf(a.id)), no = bind(id, code); if (no) { said.textContent = `${no}\nTry another key.`; return; }
    const other = ACTIONS.find((a, i) => a.id !== id && codeOf(a.id) !== before[i]); said.textContent = `${ACTIONS.find((a) => a.id === id).name.replace(/ \(hold\)/, '')} is now ${label(codeOf(id))}.${other ? `\n${other.name.replace(/ \(hold\)/, '')} is now ${label(codeOf(other.id))}.` : ''}`; stop();
    if (other) { const k = rows.find(([o]) => o === other.id)[1]; k.classList.remove('swapped'); void k.offsetWidth; k.classList.add('swapped'); k.onanimationend = () => k.classList.remove('swapped'); }
  }
  // First in line, so a key you're choosing does nothing else.
  addEventListener('keydown', (e) => { if (!e.repeat) take(e, e.code); else if (asking) e.stopImmediatePropagation(); }, true);
  let swallow = false; addEventListener('mousedown', (e) => {
    swallow = false; if (!asking) return; const b = e.target.closest('button');
    if (e.button === 0 && !(b && b.classList.contains('key') && b === document.activeElement)) { said.textContent = ASK; return stop(); } // you changed your mind: the click does what it says
    swallow = e.button === 0; if (swallow && performance.now() - since < 500) return; /* a double click */ take(e, 'Mouse' + e.button);
  }, true);
  addEventListener('click', (e) => { if (swallow) { swallow = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true); addEventListener('contextmenu', (e) => { if (body.dataset.panel) { swallow = false; e.preventDefault(); } }, true);
  $('#resetKeys').onclick = () => { resetKeys(); $('.in-controls .back').focus({ preventScroll: true }); said.textContent = 'Every key is back to its default.'; refit(); }; onKeys(draw); draw();
  let touching = null; new MutationObserver(() => { const now = body.classList.contains('touch'); if (now !== touching) { touching = now; draw(); } }).observe(body, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(() => { if (!body.dataset.panel) { said.textContent = ASK; if (asking) stop(); for (const k of document.querySelectorAll('.swapped')) k.classList.remove('swapped'); } }).observe(body, { attributes: true, attributeFilter: ['data-panel'] });
}
