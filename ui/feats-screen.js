// The Feats board on the main menu: every name under its enemy, the ones you've done lit, and how much of it you've done at the top.
// Nothing says how to get one. Mike: "they'll just be like little secrets".
import { GROUPS, FEATS, nameOf } from '../src/feats.js';
import { carve, shard } from './carve.js';

const make = (tag, className, text = '', ...kids) => { const e = Object.assign(document.createElement(tag), { className, textContent: text }); e.append(...kids); return e; };
// Only 100 when it's all of them.
export const percent = (n, of = FEATS.length) => Math.floor(n / of * 100);

const edges = () => { const l = document.querySelector('.feats'); l.classList.toggle('below', l.scrollTop + l.clientHeight < l.scrollHeight - 4); l.classList.toggle('above', l.scrollTop > 4); const bar = document.querySelector('.slider'), k = l.clientHeight / l.scrollHeight; bar.hidden = !(k < 0.99); bar.firstElementChild.style.cssText = `height: ${k * 100}%; top: ${l.scrollTop / l.scrollHeight * 100}%`; }; // it fades where there's more to see

let ready = false;
function start() {
  ready = true; const bar = document.querySelector('.slider'), to = (e) => { const r = bar.getBoundingClientRect(), l = document.querySelector('.feats'); l.scrollTop = (e.clientY - r.top) / r.height * l.scrollHeight - l.clientHeight / 2; }; bar.onpointerdown = (e) => { bar.setPointerCapture(e.pointerId); to(e); }; bar.onpointermove = (e) => { if (bar.hasPointerCapture(e.pointerId)) to(e); };
  addEventListener('resize', () => setTimeout(edges)); new MutationObserver(() => { if (document.body.dataset.panel === 'feats') { document.querySelector('.feats').scrollTop = 0; edges(); } }).observe(document.body, { attributes: true, attributeFilter: ['data-panel'] });
}

export function feats(done) {
  if (!ready) start();
  const n = FEATS.filter((id) => done.has(id)).length, much = document.getElementById('featsDone'), list = document.querySelector('.feats'); much.innerHTML = carve(`${percent(n)}%`, 46); much.setAttribute('aria-label', `${percent(n)}% done`);
  document.getElementById('featsBar').innerHTML = shard(780, 18, n / FEATS.length).replace('<svg', '<svg preserveAspectRatio="none"'); document.getElementById('featsCount').textContent = `${n} of ${FEATS.length}`;
  const row = (id) => { const li = make('li', done.has(id) ? 'done' : '', nameOf(id)); if (!done.has(id)) li.append(make('span', 'unseen', ', not done')); return li; };
  list.replaceChildren(...GROUPS.map(([enemy, ...lists]) => make('section', lists.length > 1 ? 'any' : '', '', make('h3', '', enemy), ...lists.map((ids) => make('ul', '', '', ...ids.map(row)))))); list.onscroll = edges; edges();
}
