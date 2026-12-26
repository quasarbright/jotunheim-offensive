// The Clips board on the main menu: the clips you saved, then the best kill, the fastest and the longest streak that were kept, each with a button to watch it.
// Under them is a place to paste a clip somebody copied as text.
import { KINDS as NAMES } from '../src/clips.js';
import { icon } from '../src/icons.js';

const SAYS = { best: (v) => v.toLocaleString('en-US'), fast: (v) => `${v} m/s`, streak: (v) => `${v} kills` }, $ = (id) => document.getElementById(id);
const make = (tag, className, text = '', ...kids) => { const e = Object.assign(document.createElement(tag), { className, textContent: text }); e.append(...kids); return e; };
const day = (on, time) => new Date(on).toLocaleString('en-US', { month: 'short', day: 'numeric', ...(time ? { hour: 'numeric', minute: '2-digit' } : {}) }).replace(/ /g, '\u00a0');

export function clipsScreen({ watch, saved, drop, paste }) {
  const box = document.querySelector('.clips'), field = $('pasteClip'), says = $('pasteSays'); const say = (what) => { says.textContent = what; dispatchEvent(new Event('refit')); }; let gone = null; // gone: the clip that was just deleted, till you leave the board
  const row = (id, name, value, small, play, label = name) => {
    const b = make('button', 'plain watch', 'Watch'), r = make('div', 'clip-row', '', make('b', '', name), make('span', '', value), make('small', '', small), b); b.dataset.clip = id; b.setAttribute('aria-label', `Watch ${label}`);
    b.onclick = async () => { if (b.busy) return; b.busy = true; try { await play(id, b); } catch (e) { console.error(e); b.disabled = true; r.append(make('small', 'older', 'This version of the game can’t read this clip anymore')); dispatchEvent(new Event('refit')); } b.busy = false; }; return r;
  };
  const more = () => box.classList.toggle('more', box.scrollTop + box.clientHeight < box.scrollHeight - 4); box.addEventListener('scroll', more); addEventListener('resize', () => setTimeout(more)); // it fades at the bottom while there's more to see
  let draw = () => {};
  function mine(a) {
    const r = row(a.id, a.name, a.value ? a.value.toLocaleString('en-US') : `${a.seconds} seconds`, [a.says, day(a.on, true)].filter(Boolean).join('\n'), saved, `${a.name}, ${day(a.on, true)}`), b = make('button', 'plain bin', '', icon('trash')); b.dataset.tooltip = 'Delete'; b.setAttribute('aria-label', `Delete ${a.name}, ${day(a.on, true)}`);
    b.onclick = async () => { b.disabled = true; const at = [...box.querySelectorAll('.bin')].indexOf(b); gone = { a, at }; try { gone.back = await drop(a.id); draw(); const u = box.querySelector('.undo'); if (u) u.focus({ preventScroll: true }); } catch (e) { console.error(e); gone = null; draw(); } }; r.append(b); return r;
  }
  function undo({ a, back }) { const b = make('button', 'plain undo', 'Undo'); b.onclick = async () => { b.disabled = true; gone = null; try { await back(); } catch (e) { console.error(e); } const w = box.querySelector(`[data-clip="${a.id}"]`); if (w) w.focus({ preventScroll: true }); }; return make('div', 'clip-row gone', '', make('b', '', `Deleted ${a.name}`), b); }
  // Any way it gets there counts: Ctrl+V, a long press, or a keyboard's own paste.
  field.oninput = async () => {
    const text = field.value; if (text.length < 20) { say(text ? 'Paste the whole text of a clip' : ''); return; } field.disabled = true; say('Opening the clip'); await new Promise((r) => setTimeout(r, 40)); // drawn before the work starts
    let wrong = ''; try { wrong = await paste(text, field); } catch (e) { console.error(e); wrong = 'That clip didn’t open.'; } field.disabled = false; field.value = ''; say(wrong); if (wrong) field.focus({ preventScroll: true });
  };
  field.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  box.addEventListener('focusin', (e) => { const r = e.target.closest('.clip-row'); if (r && document.body.classList.contains('keyboard')) r.scrollIntoView({ block: 'nearest' }); });
  new MutationObserver(() => { more(); if (document.body.dataset.panel !== 'clips') { if (gone && gone.back) { gone = null; draw(); } if (document.body.dataset.screen !== 'clip' && !field.disabled) says.textContent = ''; } }).observe(document.body, { attributes: true, attributeFilter: ['data-panel'] });
  return ({ kept, saved: all }, tops = {}) => {
    draw = () => {
      const best = Object.keys(NAMES).filter((k) => kept[k]).map((k) => { const { value, says: what, on } = kept[k], r = row(k, NAMES[k], SAYS[k](value), [what, day(on)].filter(Boolean).join('\n'), watch); if (tops[k] > value) r.append(make('small', 'older', `Your record, ${SAYS[k](tops[k])}, has no clip`)); return r; });
      const own = all.map(mine); if (gone && gone.back) own.splice(gone.at, 0, undo(gone));
      if (!own.length) own.push(make('p', 'none', 'Pause, choose Clip That, then Save Clip, and it’s here.')); if (!best.length) best.push(make('p', 'none', 'Your best kill, fastest kill and longest streak get saved by themselves.'));
      const was = box.scrollTop; box.replaceChildren(make('h3', '', 'Saved'), ...own, make('h3', '', 'Records'), ...best); box.scrollTop = was; dispatchEvent(new Event('refit')); more();
    }; draw();
  };
}
