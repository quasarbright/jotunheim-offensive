// The Clips board on the main menu: the best kill, the fastest and the longest streak that were kept, each with a button to watch it.
// Its place on the menu is there once there's something to watch.
import { KINDS as NAMES } from '../src/clips.js';
const SAYS = { best: (v) => v.toLocaleString('en-US'), fast: (v) => `${v} m/s`, streak: (v) => `${v} kills` };
const make = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text });
export function clipsScreen(kept, watch, tops = {}) {
  const box = document.querySelector('.clips'), all = Object.keys(NAMES).filter((k) => kept[k]); document.getElementById('clipsItem').hidden = !all.length;
  box.replaceChildren(...all.map((k) => {
    const { value, says, on } = kept[k], older = tops[k] > value ? `Your record is ${SAYS[k](tops[k])}, with no clip` : '', row = make('div', 'clip-row', ''), b = make('button', 'plain', 'Watch'), day = new Date(on).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).replace(' ', '\u00a0'); b.setAttribute('aria-label', `Watch ${NAMES[k]}`);
    b.onclick = async () => { if (b.busy) return; b.busy = true; try { await watch(k, b); } catch (e) { console.error(e); b.textContent = 'Can’t Play'; return; } b.busy = false; }; row.append(make('b', '', NAMES[k]), make('span', '', SAYS[k](value)), make('small', '', [says, day].filter(Boolean).join('\n')), b); if (older) row.append(make('small', 'older', older)); return row;
  })); dispatchEvent(new Event('refit'));
}
