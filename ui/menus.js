// The menus' behavior: draws the carved titles, buttons, hooks and boards, moves the choice with the mouse or arrow keys,
// opens the gym's page, opens Controls and Settings from the main menu and from Pause, and fits each screen to the window.
import { carve, hook, board, shard } from './carve.js';

const body = document.body, $$ = (q, at = document) => [...at.querySelectorAll(q)], shown = (e) => e.offsetParent !== null;
const FAR = 500; // how much rope there is to the left of an item, so it always comes from the window's edge

// A title drawn in ice. A screen reader gets the words, and `|` starts a new line.
export function title(el, text = el.textContent, cap = +el.dataset.carve) {
  el.setAttribute('aria-label', text.replace(/\|/g, ' ')); el.innerHTML = text.split('|').map((line) => `<span class="line">${carve(line.trim(), cap)}</span>`).join('');
}
// Every item has a hook waiting out of sight on the left. It shoots through the words of a button, and stops just short of a row on a board.
// Rows in a board's second column get theirs from the right edge, so no rope crosses the first column.
function hang(el, to, size, right) {
  const box = document.createElement('i'), rope = right ? 1500 : FAR; box.className = right ? 'rope right' : 'rope'; box.style.setProperty('--away', right ? `${-rope}px` : `${-(to + 140)}px`); box.style[right ? 'right' : 'left'] = `${-rope}px`; box.innerHTML = hook(rope + to, size); el.prepend(box);
}
function item(b) {
  const text = b.textContent.trim(), cap = 48; b.setAttribute('aria-label', text); b.innerHTML = `${carve(text, cap)}${carve(text, cap, 'ember')}`; b.children[0].classList.add('ice'); b.children[1].classList.add('ember');
  const w = parseFloat(b.children[0].getAttribute('width')); b.style.width = `${w + 62 + 116}px`; hang(b, 62 + w + 102, 0.29);
}
const rows = () => $$('.settings label, .settings .pick, .key:not(.fixed)').forEach((r) => { if (!r.querySelector('.rope')) hang(r, -10, 0.125, !narrow && r.dataset.side === 'right'); });
// A slider's track is a splinter of ice that fills up.
function track(input) {
  if (!input.closest('.track')) { const t = document.createElement('span'); t.className = 'track'; input.replaceWith(t); t.append(document.createElement('i'), input); }
  input.previousSibling.innerHTML = shard(224, 16, (input.value - input.min) / (input.max - input.min));
}
const tracks = () => { $$('.settings input[type=range]').forEach(track); rows(); };

const current = () => $$('.screen').find(shown), choices = (s) => $$('button, input', s).filter((e) => shown(e) && !e.disabled);
const ROW = '.item, .settings label, .settings .pick, .key:not(.fixed), .plain:not(.picks .plain)';
let moving = false; // by your own mouse or keys, not a screen that just opened
function pick(e) { const s = e.closest('.screen'), row = e.closest(ROW); if (moving && s && row && !row.classList.contains('on')) tell('move'); if (s && row) for (const b of $$(ROW, s)) b.classList.toggle('on', b === row); }
// Says what you did, for the sounds: 'move' onto another item, or 'choose' one.
const tell = (step) => document.dispatchEvent(new CustomEvent('menu', { detail: step }));
let from = null; // the button that opened Controls or Settings, to come back to
function open(name, by) { from = by; body.dataset.panel = name; const s = current(), back = s && s.querySelector('.back'); if (back) back.focus({ preventScroll: true }); }
function close() { delete body.dataset.panel; if (from && shown(from)) from.focus({ preventScroll: true }); from = null; }

// Bigger windows get bigger menus, and small ones shrink them until everything fits without scrolling.
let narrow = null;
function fit() {
  const s = current(); if (!s) return; const H = innerHeight, W = innerWidth, thin = W <= 760; s.style.zoom = 1;
  if (thin !== narrow) { narrow = thin; for (const k of $$('.key:not(.fixed)')) { const r = k.querySelector('.rope'); if (r) k.removeChild(r); } } tracks(); // one column of keys: every hook comes from the left
  for (const p of $$('.panel', s)) { const old = p.querySelector('.slab'); if (old) old.remove(); board(p); }
  const top = s.offsetTop, h = top + s.scrollHeight, w = s.offsetLeft + Math.max(...[...s.children].map((e) => (e.matches('h1, h2') ? e.offsetLeft + e.scrollWidth : e.offsetWidth))); s.style.zoom = Math.min(Math.max(1, Math.min(H / 900, W / 1440)), (H - 50) / h, W / (w + 24), body.dataset.screen === 'pause' || body.dataset.panel ? 9 : Math.max(0.68, W * 0.47 / 648)); s.style.setProperty('--zoom', s.style.zoom);
}

// Someone who has never played or finished the tutorial starts on it.
function first() {
  let fresh = false; try { fresh = !localStorage.getItem('jotunheim.taught') && !localStorage.getItem('jotunheim.best') && !localStorage.getItem('jotunheim.best2') && !localStorage.getItem('jotunheim.best3'); } catch { /* private mode */ }
  if (document.body.classList.contains('staged')) fresh = false; // a scene from the gym starts on Play
  let best = 0; try { best = +localStorage.getItem('jotunheim.best3') || 0; } catch { /* private mode */ }
  const line = document.getElementById('menuBest'); line.hidden = !best; line.textContent = `Your best score is ${best.toLocaleString('en-US')}.`;
  const play = document.getElementById('play'), tutorial = document.getElementById('tutorial'); play.classList.toggle('go', !fresh); tutorial.classList.toggle('go', fresh);
}
export function startMenus() {
  first();
  $$('[data-carve]').forEach((e) => { if (e.textContent.trim()) title(e); }); $$('.item').forEach(item); hang(document.getElementById('resetKeys'), -12, 0.125, true);
  for (const s of $$('.screen')) { const first = s.querySelector('.item.go') || s.querySelector('.item'); if (first) first.classList.add('on'); }
  document.addEventListener('focusin', (e) => pick(e.target));
  for (const type of ['mousemove', 'keydown']) addEventListener(type, (e) => { moving = body.dataset.screen !== 'play' && !body.classList.contains('touch') && (type === 'mousemove' || /^(Arrow|Tab)/.test(e.code)); if (moving) setTimeout(() => { moving = false; }); }, true);
  document.addEventListener('click', (e) => { moving = false; const b = e.target.closest('button, input[type=checkbox]'); if (b && b.closest('.screen') && !b.disabled) tell('choose'); }, true);
  document.addEventListener('change', (e) => { if (e.target.type === 'range') tell('move'); }); // a tick when you let go of a slider, so you hear a new volume
  // Only a mouse that moves chooses. One that was already resting there when a screen opened doesn't.
  let over = null, last = null;
  document.addEventListener('mousemove', (e) => {
    const spot = `${e.clientX},${e.clientY}`; if (last === spot) return; last = spot; const r = e.target.closest(ROW); if (r === over) return; over = r;
    const b = r && (r.matches('button') ? r : r.querySelector('input, [aria-checked=true], button:not([aria-checked])')); if (b && document.activeElement !== b && !body.dataset.asking) b.focus({ preventScroll: true });
  });
  document.addEventListener('mousedown', (e) => { if (body.dataset.screen !== 'play' && !e.target.closest('button, input, label, a')) e.preventDefault(); }); // a click on nothing keeps your place
  document.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.page) setTimeout(() => { location.href = b.dataset.page; }, 160); /* long enough to hear the choice */ else if (b.dataset.open) open(b.dataset.open, b); else if (b.classList.contains('back')) close(); tracks(); });
  document.addEventListener('input', tracks);
  // Esc goes back one screen before it does anything else.
  addEventListener('keydown', (e) => {
    if (body.dataset.panel && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) close(); return; }
    if (body.dataset.screen === 'play') return; if (/^Arrow/.test(e.code)) over = null; const here = document.activeElement;
    if (e.code === 'Enter' && here.type === 'checkbox') { e.preventDefault(); if (!e.repeat) here.click(); return; }
    if (/^Arrow(Left|Right)$/.test(e.code) && here.matches('.key') && !narrow) { // across to the other column
      const y = here.offsetTop, side = (k) => k.dataset.side || 'left', to = $$('.key:not(.fixed)').filter((k) => shown(k) && side(k) !== side(here)).sort((a, b) => Math.abs(a.offsetTop - y) - Math.abs(b.offsetTop - y))[0]; e.preventDefault(); to.focus({ preventScroll: true }); return;
    }
    if (/^Arrow(Left|Right)$/.test(e.code) && here.closest('.clip-row')) { const all = $$('button', here.closest('.clip-row')), to = all[all.indexOf(here) + (e.code === 'ArrowRight' ? 1 : -1)]; e.preventDefault(); if (to) to.focus({ preventScroll: true }); return; }
    if (/^Arrow(Left|Right)$/.test(e.code) && here.closest('.picks')) { const all = $$('button', here.closest('.picks')), to = all[all.indexOf(here) + (e.code === 'ArrowRight' ? 1 : -1)]; e.preventDefault(); if (to) { to.focus({ preventScroll: true }); to.click(); } return; }
    if (body.dataset.panel === 'feats') { const list = document.querySelector('.feats'), far = { ArrowDown: 60, ArrowUp: -60, PageDown: list.clientHeight * 0.9, PageUp: -list.clientHeight * 0.9, Home: -9999, End: 9999 }[e.code]; if (far) { e.preventDefault(); list.scrollBy({ top: far }); return; } } /* nothing to choose there but Back */ const by = { ArrowDown: 1, ArrowUp: -1 }[e.code]; if (!by) return;
    const s = current(); if (!s) return; const all = choices(s).filter((b) => b === here || !b.matches('.bin, .picks [aria-checked=false]')), at = all.indexOf(here), now = s.querySelector('.on'); if (!all.length) return;
    e.preventDefault(); body.classList.add('keyboard'); (at < 0 ? all.find((b) => now && now.contains(b)) || all[0] : all[(at + by + all.length) % all.length]).focus({ preventScroll: true });
  }, true);
  new MutationObserver(() => { over = null; first(); if (body.dataset.panel && !['menu', 'pause'].includes(body.dataset.screen)) delete body.dataset.panel; fit(); }).observe(body, { attributes: true, attributeFilter: ['data-screen', 'data-panel'] });
  for (const box of $$('.settings')) new MutationObserver(() => { if (box.querySelector('input[type=range]:not(.track input)')) fit(); }).observe(box, { childList: true });
  let still = 0; addEventListener('resize', () => { body.classList.add('fitting'); clearTimeout(still); still = setTimeout(() => body.classList.remove('fitting'), 60); fit(); }); addEventListener('refit', fit); if (document.fonts) document.fonts.ready.then(fit); fit();
}
