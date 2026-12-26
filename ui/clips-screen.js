// The Clips board on the main menu: the clips you saved, then the best kill, the fastest and the longest streak that were kept. Each row is a picture and a name, and choosing it plays it.
// "Paste a Clip" opens a place to put a clip somebody copied as text.
import { KINDS as NAMES } from '../src/clips.js';
import { icon } from '../src/icons.js';

const SAYS = { best: (v) => `${v.toLocaleString('en-US')} points`, fast: (v) => `${v} m/s`, streak: (v) => `${v} kills` }, $ = (id) => document.getElementById(id);
const make = (tag, className, text = '', ...kids) => { const e = Object.assign(document.createElement(tag), { className, textContent: text }); e.append(...kids); return e; };
const day = (on, time) => new Date(on).toLocaleString('en-US', { month: 'short', day: 'numeric', ...(time ? { hour: 'numeric', minute: '2-digit' } : {}) }).replace(/ /g, '\u00a0');

export function clipsScreen({ watch, saved, drop, paste }) {
  const box = document.querySelector('.clips'), field = $('pasteClip'), says = $('pasteSays'), opens = $('pasteOpen'), refit = () => dispatchEvent(new Event('refit')); let gone = []; // gone: the clips you just deleted, each with a way back till you leave the board
  // `more` is only shown where there's room for it.
  const row = (id, a, { name, value, more, when, long, says: what }, play) => {
    const pic = make('i', 'pic', '', icon('play', true)), b = make('button', 'plain watch', '', pic, make('b', '', name), make('span', '', '', value, more ? make('em', '', ` · ${more}`) : ''), make('small', '', '', when, long ? make('em', '', ` · ${long}`) : '')), r = make('div', 'clip-row', '', b); if (a.pic) pic.style.backgroundImage = `url("${a.pic}")`; if (what) b.append(make('small', '', what));
    b.dataset.clip = id; b.setAttribute('aria-label', `Watch ${[name, value, when].filter(Boolean).join(', ')}`);
    b.onclick = async () => { if (b.busy) return; b.busy = true; try { await play(id, b); } catch (e) { console.error(e); b.setAttribute('aria-disabled', 'true'); if (!r.querySelector('.older')) r.append(make('small', 'older', 'This version of the game can’t read this clip anymore')); refit(); } b.busy = false; }; return r;
  };
  const edges = () => { box.classList.toggle('below', box.scrollTop + box.clientHeight < box.scrollHeight - 4); box.classList.toggle('above', box.scrollTop > 4); }; box.addEventListener('scroll', edges); addEventListener('resize', () => setTimeout(edges)); // it fades where there's more to see
  let draw = () => {};
  function mine(a) {
    const when = day(a.played || a.on, true), r = row(a.id, a, { name: a.name, value: a.value ? `${a.value.toLocaleString('en-US')} points` : '', more: a.says, when, long: / Seconds$/.test(a.name) ? '' : `0:${String(a.seconds).padStart(2, '0')}`, says: a.eaten ? 'Eaten at the end' : '' }, saved), b = make('button', 'plain bin', '', icon('trash')); b.dataset.tooltip = 'Delete'; b.setAttribute('aria-label', `Delete ${a.name}, ${when}`);
    b.onclick = async () => { if (b.busy) return; b.busy = true; const g = { a, high: r.offsetHeight }; gone.push(g); try { g.back = await drop(a.id); draw(); const u = box.querySelector(`[data-back="${a.id}"]`); if (u) u.focus({ preventScroll: true }); } catch (e) { console.error(e); gone = gone.filter((x) => x !== g); draw(); } }; r.append(b); return r;
  }
  // As tall as the clip was, so nothing slides under your hand.
  function undo(g) {
    const { a, back, high } = g, b = make('button', 'plain undo', 'Undo'), r = make('div', 'clip-row gone', '', make('b', '', `Deleted ${a.name}`), b); r.style.height = `${high}px`; b.dataset.back = a.id;
    b.onclick = async () => { if (b.busy || !back) return; b.busy = true; gone = gone.filter((x) => x !== g); try { await back(); } catch (e) { console.error(e); gone.push(g); b.busy = false; draw(); return; } const w = box.querySelector(`[data-clip="${a.id}"]`); if (w) w.focus({ preventScroll: true }); }; return r;
  }
  const paster = (on) => { if ($('pasteBox').hidden === !on) return; $('pasteBox').hidden = !on; opens.setAttribute('aria-expanded', String(on)); says.textContent = field.value = ''; refit(); };
  opens.onclick = () => { const on = $('pasteBox').hidden; paster(on); if (on) field.focus({ preventScroll: true }); };
  // Any way it gets there counts: Ctrl+V, a long press, or a keyboard's own paste.
  field.oninput = async () => {
    const text = field.value; if (text.length < 20) { says.textContent = text ? 'Paste the whole text of a clip' : ''; return; } field.disabled = true; says.textContent = 'Opening the clip'; await new Promise((r) => setTimeout(r, 40)); // drawn before the work starts
    let wrong = ''; try { wrong = await paste(text, opens); } catch (e) { console.error(e); wrong = 'That clip didn’t open.'; } field.disabled = false; field.value = ''; says.textContent = wrong; if (wrong) field.focus({ preventScroll: true });
  };
  field.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); }); field.addEventListener('focus', () => { for (const e of document.querySelectorAll('.in-clips .on')) e.classList.remove('on'); });
  box.addEventListener('focusin', (e) => { const r = e.target.closest('.clip-row'); if (r && document.body.classList.contains('keyboard')) r.scrollIntoView({ block: 'nearest' }); });
  new MutationObserver(() => { edges(); if (document.body.dataset.panel === 'clips') return; paster(false); if (gone.length) { gone = []; draw(); } }).observe(document.body, { attributes: true, attributeFilter: ['data-panel'] });
  return ({ kept, saved: all }, tops = {}) => {
    draw = () => {
      const best = Object.keys(NAMES).filter((k) => kept[k]).map((k) => row(k, kept[k], { name: NAMES[k], value: SAYS[k](kept[k].value), more: kept[k].says, when: day(kept[k].on), says: tops[k] > kept[k].value ? `Your record, ${SAYS[k](tops[k])}, has no clip` : '' }, watch));
      const own = [...all.filter((a) => !gone.some((g) => g.a.id === a.id)).map((a) => ({ a })), ...gone].sort((x, y) => y.a.on - x.a.on).map((x) => (x.high ? undo(x) : mine(x.a)));
      if (!own.length) own.push(make('p', 'none', 'Choose Clip That when you pause or die, then Save Clip.')); if (!best.length) best.push(make('p', 'none', 'Your best kill, fastest kill and longest streak are saved automatically.'));
      const was = box.scrollTop; box.replaceChildren(make('section', '', '', make('h3', '', 'Saved'), ...own), make('section', '', '', make('h3', '', 'Records'), ...best)); box.scrollTop = was; refit(); edges();
    }; draw();
  };
}
