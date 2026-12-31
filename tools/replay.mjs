// Plays again what somebody copied, and says what happens in it: node tools/replay.mjs paste.txt
// It reads a clip ("Copy as Text" in Clip That) or a whole run ("Copy State and Moves" on the pause screen with ?dev).
import { readFileSync } from 'node:fs';
import { buildCity } from '../src/city.js';
import { Game } from '../src/game.js';
import { SCENES } from '../src/scenes.js';
import { unpack, stands } from '../src/record.js';
import { goOn, playOn } from '../src/film.js';
import { read } from '../src/squeeze.js';
export function replay(run, onEvent = () => {}) {
  const g = new Game(buildCity(), { seed: run.seed }), s = SCENES.find((x) => x.id === run.scene); if (s) { s.set(g); g.events.length = 0; }
  goOn(g, run.steps.map(unpack), (events) => { for (const e of events) onEvent(g, e); }); return g;
}
// A clip goes on from the exact step it starts with. Gives back null for anything that isn't one.
export async function replayClip(text, onEvent = () => {}) {
  const c = await read(text); if (!c) return null; const g = playOn(buildCity(), c.clip, 0); goOn(g, c.keys, (events) => { for (const e of events) onEvent(g, e); }); return { ...c, game: g };
}
if (process.argv[2] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const text = readFileSync(process.argv[2], 'utf8'), say = (x, e) => { if (e.type !== 'step') console.log(x.time.toFixed(2), e.type, e.why || e.label || e.rank || e.how || e.kind || '', 'at', x.player.pos.toArray().map((n) => n.toFixed(1)).join(', '), `${Math.round(x.player.speed)} m/s`); };
  const c = await replayClip(text, say); if (c) console.log(c.mended ? `Put right in ${c.mended} places.` : c.checked ? 'The text is whole.' : 'No check in this text: it may be broken without saying so.'); const run = c || JSON.parse(text), g = c ? c.game : replay(run, say), now = stands(g); if (c) console.log(text.split('\n')[0], JSON.stringify(c.about));
  console.log('Ends at', JSON.stringify(now)); if (run.end) console.log(JSON.stringify(now) === JSON.stringify(run.end) ? 'The same end as in the browser.' : `The browser had ${JSON.stringify(run.end)}. The rules or the town have changed since, the browser does its math a little differently (Safari, Firefox), or something isn't kept.`);
}
