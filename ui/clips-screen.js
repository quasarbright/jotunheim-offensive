// The Clips board on the main menu: the clips you saved, then the best kill, the fastest and the longest streak that were kept. Each row is a picture and a name, and choosing it plays it.
// "Paste a Clip" opens a place to put a clip somebody copied as text.
import { KINDS as NAMES, newest } from '../src/clips.js';
import { icon } from '../src/icons.js';

export const SAYS = { best: (v) => `${v.toLocaleString('en-US')} points`, fast: (v) => `${v} m/s`, streak: (v) => `${v} kills` };
const $ = (id) => document.getElementById(id);
const make = (tag, className, text = '', ...kids) => { const e = Object.assign(document.createElement(tag), { className, textContent: text }); e.append(...kids); return e; };
export const day = (on, time) => new Date(on).toLocaleString('en-US', { month: 'short', day: 'numeric', ...(time ? { hour: 'numeric', minute: '2-digit' } : {}) }).replace(/ /g, '\u00a0');

export function clipsScreen({ watch, saved, drop, paste, keep, has }) {
  const box = document.querySelector('.clips'), field = $('pasteClip'), says = $('pasteSays'), opens = $('pasteOpen'), refit = () => dispatchEvent(new Event('refit')); let gone = []; // gone: the clips you just deleted, each with a way back till you leave the board
  // `more` is only shown where there's room for it.
  const row = (id, a, { name, value, more, eaten, note }, play) => {
    const when = day(a.played || a.on, true), long = / Seconds$/.test(name) || !a.seconds ? '' : `0:${String(a.seconds).padStart(2, '0')}`, pic = make('i', 'pic', '', icon('play', true)), b = make('button', 'plain watch', '', pic, make('i', 'lines', '', make('b', '', a.title || name, ...(a.title ? [make('small', '', name.slice(a.title.length))] : [])), ...(value ? [make('span', '', '', value, a.title && long ? ` · ${long}` : '', more ? make('em', '', ` · ${more}`) : '')] : []), a.title ? '' : make('small', 'when', '', ...(note ? [note] : [when, long && eaten ? make('em', '', ` · ${long}`) : long && ` · ${long}`, eaten ? ` · ${eaten === true ? 'Eaten' : eaten}` : ''])))), r = make('div', 'clip-row', '', b); if (a.pic) pic.style.backgroundImage = `url("${a.pic}")`;
    b.dataset.clip = id; b.setAttribute('aria-label', `Watch ${[name, value, a.title ? '' : when].filter(Boolean).join(', ')}`);
    b.onclick = async () => { if (b.busy) return; b.busy = true; try { await play(id, b); } catch (e) { console.error(e); b.setAttribute('aria-disabled', 'true'); if (!r.querySelector('.older')) r.append(make('small', 'older', 'This version of the game can’t read this clip anymore')); refit(); } b.busy = false; }; return r;
  };
  const lists = () => [box, ...box.querySelectorAll('.list')], edges = () => { for (const l of lists()) { l.classList.toggle('below', l.scrollTop + l.clientHeight < l.scrollHeight - 4); l.classList.toggle('above', l.scrollTop > 4); } }; box.addEventListener('scroll', edges, true); addEventListener('resize', () => setTimeout(edges)); // it fades where there's more to see
  let draw = () => {};
  function mine(a) {
    const when = day(a.played || a.on, true), r = row(a.id, a, { name: a.name, value: a.line || (a.value ? SAYS.best(a.value) : ''), more: a.says, eaten: a.eaten }, saved), b = make('button', 'plain bin', '', icon('trash')); b.dataset.tooltip = 'Delete'; b.setAttribute('aria-label', `Delete ${a.name}${a.title ? '' : `, ${when}`}`);
    b.onclick = async () => { if (b.busy) return; b.busy = true; const g = { a, high: r.offsetHeight }; gone.push(g); try { g.back = await drop(a.id); draw(); const u = box.querySelector(`[data-back="${a.id}"]`); if (u) u.focus({ preventScroll: true }); } catch (e) { console.error(e); gone = gone.filter((x) => x !== g); draw(); } }; r.append(b); return r;
  }
  // A record's row can keep a copy, for when a better one takes its place.
  function record(k, r, a) {
    const b = make('button', 'plain bin keep'), hush = () => { for (const e of box.querySelectorAll('.wrong')) e.remove(); }, show = (done) => { b.replaceChildren(icon(done ? 'done' : 'save')); b.setAttribute('aria-disabled', String(done)); if (document.body.classList.contains('touch')) delete b.dataset.tooltip; else b.dataset.tooltip = done ? 'You have a copy in Saved' : 'Save a Copy'; b.setAttribute('aria-label', done ? `${NAMES[k]} is saved` : `Save a copy of ${NAMES[k]}`); }; b.dataset.keep = k; show(has(`${k}-${a.on}`)); r.append(b);
    b.onclick = async () => {
      if (b.getAttribute('aria-disabled') === 'true') return; hush(); show(true); let wrong = ''; try { await keep(k); } catch (e) { wrong = { full: 'There’s no room left in this browser.' + (box.querySelector('[data-clip^=saved]') ? ' Delete a saved clip first.' : ''), nowhere: 'This browser won’t keep anything here, as in a private window.' }[e.message] || 'That didn’t save. Try again.'; if (!['full', 'nowhere'].includes(e.message)) console.error(e); }
      const now = box.querySelector(`[data-keep="${k}"]`); if (now && document.activeElement === document.body) now.focus({ preventScroll: true }); if (wrong) { show(false); hush(); r.append(make('small', 'older wrong', wrong)); refit(); return; }
      const line = now && now.parentNode.querySelector('.when'); if (!line) return; const was = [...line.childNodes]; line.textContent = 'Copied to Saved'; line.classList.add('told'); setTimeout(() => { line.replaceChildren(...was); line.classList.remove('told'); }, 3000); // Saved may be out of sight
    }; return r;
  }
  // As tall as the clip was, so nothing slides under your hand.
  function undo(g) {
    const { a, back, high } = g, b = make('button', 'plain undo', 'Undo'), r = make('div', 'clip-row gone', '', make('b', '', a.title || a.name, make('small', '', 'Deleted')), b); r.style.height = `${high}px`; b.dataset.back = a.id;
    b.onclick = async () => { if (b.busy || !back) return; b.busy = true; gone = gone.filter((x) => x !== g); try { await back(); } catch (e) { console.error(e); gone.push(g); b.busy = false; draw(); return; } const w = box.querySelector(`[data-clip="${a.id}"]`); if (w) w.focus({ preventScroll: true }); }; return r;
  }
  // The list gives up the room it takes, so the board stays as it is.
  const paster = (on) => { const p = $('pasteBox'), high = box.offsetHeight; if (p.hidden === !on) return; p.hidden = !on; if (on) box.style.setProperty('--tall', `${Math.max(110, high - p.offsetHeight - parseFloat(getComputedStyle(p).marginBottom))}px`); else box.style.removeProperty('--tall'); opens.setAttribute('aria-expanded', String(on)); says.textContent = field.value = ''; refit(); };
  opens.onclick = () => { const on = $('pasteBox').hidden; paster(on); if (on) field.focus({ preventScroll: true }); };
  // Any way it gets there counts: Ctrl+V, a long press, or a keyboard's own paste.
  field.oninput = async () => {
    const text = field.value; if (text.length < 20) { says.textContent = text ? 'Paste the whole text of a clip' : ''; return; } field.disabled = true; says.textContent = 'Opening the clip'; await new Promise((r) => setTimeout(r, 40)); // drawn before the work starts
    let wrong = ''; try { wrong = await paste(text, opens); } catch (e) { console.error(e); wrong = 'That clip didn’t open.'; } field.disabled = false; field.value = ''; says.textContent = wrong; if (wrong) field.focus({ preventScroll: true });
  };
  field.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); paster(false); opens.focus({ preventScroll: true }); } }); field.addEventListener('focus', () => { for (const e of document.querySelectorAll('.in-clips .on')) e.classList.remove('on'); });
  box.addEventListener('focusin', (e) => { const r = e.target.closest('.clip-row'); if (r && document.body.classList.contains('keyboard')) r.scrollIntoView({ block: 'nearest' }); });
  new MutationObserver(() => { edges(); if (document.body.dataset.panel === 'clips') return; paster(false); if (document.body.dataset.screen !== 'clip') for (const l of lists()) l.scrollTop = 0; if (gone.length) { gone = []; draw(); } }).observe(document.body, { attributes: true, attributeFilter: ['data-panel'] });
  return ({ kept, saved: all, store }, tops = {}) => {
    draw = () => {
      gone = gone.filter((g) => !all.some((a) => a.of && a.of === g.a.of && a.id !== g.a.id)); // saved again since, so there's nothing to bring back
      const best = Object.keys(NAMES).filter((k) => kept[k]).map((k) => record(k, row(k, kept[k], { name: NAMES[k], value: SAYS[k](kept[k].value), more: kept[k].says, note: tops[k] > kept[k].value ? `Your record is ${SAYS[k](tops[k])}` : '' }, watch), kept[k]));
      const own = [...all.filter((a) => !gone.some((g) => g.a.id === a.id)).map((a) => ({ a })), ...gone].sort((x, y) => newest(x.a, y.a)).map((x) => (x.high ? undo(x) : mine(x.a)));
      if (!own.length) own.push(make('p', 'none', store === null ? 'This browser won’t keep clips, as in a private window. You can still paste one.' : `Choose Clip That when you pause or die, then Save Clip.${best.length ? ' You can save a record too.' : ''}`)); if (!best.length) best.push(make('p', 'none', store === null ? 'Your records’ clips can’t be kept here either.' : 'Your best kill, fastest kill and longest streak are saved automatically.'));
      const was = lists().map((l) => l.scrollTop); box.replaceChildren(make('section', '', '', make('h3', '', 'Saved'), make('div', 'list', '', ...own)), make('section', '', '', make('h3', '', 'Records'), make('div', 'list', '', ...best))); lists().forEach((l, i) => { l.scrollTop = was[i] || 0; }); refit(); edges();
    }; draw();
  };
}
