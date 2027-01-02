// The Feats screen's list: every name a kill, a cut or a bonus can have, under the enemy it belongs to, and which ones you've done.
// Mike: "you should be able to see all of the names of them and then what enemy type they're associated with, but not what you have to do to get that".
// A name is a key of BONUS (hud.js), of WORDS or of MULTI (effects.js). test/feats.test.js fails when one of those is neither here nor in LEFT_OUT.
import { WORDS, MULTI } from './effects.js';
import { BONUS, calledFor, least } from './hud.js';

export const GROUPS = [
  ['Any Enemy', ['melted', 'iced', 'shattered', 'pulverized', 'parried', 'returned', 'friendly', 'collateral'], ['dash', 'jump', 'wall', 'slide', 'stunt', 'far', 'flown', 'air'], ['speed', 'front', 'stealth', 'camped', 'offwall', 'antiair', 'riposte'], ['multi2', 'multi3', 'multi4', 'multi5', 'multi6', 'multi7']], // four columns
  ['Giant', ['knee', 'evade', 'tortured']],
  ['Laser Giant', ['hanging', 'belayed', 'unfocused']],
  ['Stone Giant', ['rocked', 'heartbroken']],
  ['Drummer', ['drumbreak', 'beat', 'silenced']],
  ['Valkyrie', ['unhorse', 'oop']],
  ['Big Witch', ['risen']],
];
// Why a name isn't on the screen.
export const LEFT_OUT = {
  killed: 'nothing pays it any more', maim: 'a wolf dies from one cut (WOLF.oneHit)', wolf: 'no wolves in a run (WOLF.on)', sever: 'the same name as `evade`', unfocused: 'the bonus, Third Eye, always comes with the kill’s name',
  warrior: 'an enemy’s own name', gaze: 'an enemy’s own name', hex: 'an enemy’s own name', grand: 'an enemy’s own name', ride: 'an enemy’s own name', beli: 'an enemy’s own name',
};
export const nameOf = (id) => (/^multi/.test(id) ? MULTI[+id.slice(5)] : WORDS[id] || BONUS[id]);
export const FEATS = GROUPS.flatMap(([, ...lists]) => lists.flat());
const ALL = new Set(FEATS), SAME = { sever: 'evade' };
// Which feats one event of the game is worth: only the names the screen showed for it.
export function earned(e) {
  const most = MULTI.length - 1, ids = e.type !== 'kill' ? [e.named || SAME[e.type] || e.type] : [calledFor(e) || e.rank, ...(e.streak > 1 ? [`multi${Math.min(e.streak, most)}`] : []), ...Object.entries(e.bonuses || {}).filter(([k, v]) => Math.round(v / 10) * 10 >= least(k)).map(([k]) => k)];
  return ids.filter((id) => ALL.has(id));
}
// What's been done, kept in the browser as a list of ids. Names it doesn't know stay in it, so a feat that goes and comes back isn't lost. `streak`: the longest one from before there were feats, which is worth its names.
export function load(text, streak = 0) { let had = []; try { had = JSON.parse(text || '[]'); } catch { /* not ours */ } const done = new Set(Array.isArray(had) ? had : []); for (let n = 2; n <= Math.min(streak, MULTI.length - 1); n++) done.add(`multi${n}`); return done; }
