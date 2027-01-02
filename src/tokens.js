// Who may go for you right now. Everybody who shoots, casts or charges needs a token to begin, and gives it back when it's over: the shot fired, the spell gone, or they're dead, stunned or lost you. There are only so many of each kind (`TOKENS`), so a crowd can be huge and you can still read it.
// Mike, 2027-01-01, about Doom's demons sharing a limited number of attacks: "Yeah, let's try that." Hands have their own, `hands` below. Bites, kicks and claws need none.
import { HEX, RIDE, TICK, TOKENS, TURN, PACE, deep } from './config.js';
import { clamp01, dir } from './math.js';

const RESTS = ['rest', 'wait', 'ride']; // what a laser giant, a witch and a valkyrie call getting ready for the next one
export const kindOf = (t) => (t.king ? 'breath' : t.magic?.raises || !t.perched ? null : t.rides ? 'charge' : t.aloft || t.grand ? 'spell' : 'laser'); // the queens only raise the dead, and that's no attack
const at = (t) => (kindOf(t) === 'laser' ? t.stage !== 'rest' : t.casting); // also Beli, filling his lungs or blowing
// Rested, and with you in sight.
const ready = (t, p) => { if (t.atIt || t.left > 0) return false; if (t.king) return t.ready(p); if (t.rides) return t.mounted ? t.stage === 'ride' && t.due > 0 && t.seen > RIDE.sees : t.stage === 'hunt' && Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z) < RIDE.near && p.pos.y - t.pos.y < RIDE.tall; return t.due > 0 && (kindOf(t) === 'laser' || t.stage === 'wait'); };
export const allowed = (kind, kills) => (TOKENS[kind].most || TOKENS[kind]).filter(([k]) => k <= kills).pop()[1];
// How good a shot he has: where you're looking, and neither too near nor too far. Every second of waiting counts too, so whoever is behind you or far off gets a turn as well.
const shot = (t, p) => { const to = t.pos.clone().sub(p.pos), d = to.length(); return (dir(to).dot(p.input?.look || p.forward) > HEX.view ? TOKENS.seen : 0) + 1 - clamp01(Math.abs(d - TOKENS.best) / TOKENS.wide) + t.waited * TOKENS.waits; };

export function handOut(game) {
  const q = game.player; game.ease = q.helpless || q.grabbed ? TOKENS.eases : Math.max(0, (game.ease || 0) - TICK);
  hands(game); if (TOKENS.on) give(game); else inTurn(game);
  // She can't do a thing about it while she's stunned, in the ice or in a fist, so nobody begins, and not for a moment after either. They still come closer and line up, and waiting counts. Mike: "being stunned or frozen or whatever should reduce the number of tokens available to enemies, because it's kind of bullshit if you get hit by something when you're stunned".
  if (game.ease > 0) { for (const t of game.giants) if (kindOf(t)) t.heldOff = true; if (game.tokens) game.tokens.given = null; }
}
// Only so many hands go for you at once, and never two in the same moment, so a group of giants on the ground is something you can fight and not a wall. The stone giant's fist counts too. Who begins asks `mayReach`, and the others go on pressing in (`pressOn`, src/giant.js).
// Mike, 2027-01-01: "when you have too many giants in a group together, it's kind of impossible to do anything other than just deflect projectiles at them, because they're just all grabbing you. So maybe we should also have a token pool for grabs".
function hands(game) {
  const r = game.reach ||= { free: 0, calm: 0 }; r.calm = Math.max(0, r.calm - TICK); r.free = TOKENS.on ? allowed('hands', game.kills) : Infinity; if (!TOKENS.on) r.calm = 0;
  for (const t of game.giants) if (t.turns !== r) { if (t.begins) t.turns = r; } for (const t of game.giants) if (!t.dead && t.reachesOut) r.free--;
}
function give(game) {
  const p = game.player, T = game.tokens ||= { calm: 0, mix: 0, laser: 0, spell: 0, charge: 0, breath: 0, given: null }, all = game.giants.filter((t) => !t.dead && kindOf(t)), far = deep(game.kills), soon = (PACE.rests - 1) * far, out = { laser: 0, spell: 0, charge: 0, breath: 0 };
  for (const k in out) T[k] = Math.max(0, T[k] - TICK); T.calm = Math.max(0, T.calm - TICK);
  for (const t of all) {
    const kind = kindOf(t), on = at(t); if (on && !t.atIt) { T.mix = (T.mix + 0.618) % 1; if (kind !== 'breath') /* his takes so long to start that nobody has to wait for it */ T.calm = TURN * (1 - (1 - PACE.least) * far) * (0.9 + T.mix / 5); T[kind] = TOKENS.gap * (0.7 + 0.6 * T.mix) * Math.min(1, 2 / allowed(kind, game.kills)); /* never the same gap twice in a row, and without touching the game's own dice */ t.waited = t.kept = 0; if (T.given === t) T.given = null; } t.atIt = on; if (on) { out[kind]++; t.kept += TICK; }
    if (soon > 0 && !on && t.left > 0 && RESTS.includes(t.stage)) t.left -= TICK * soon; // deep into a run they rest less, too: fewer of them, each at it more often
    t.up = ready(t, p); t.waited = t.up ? (t.waited || 0) + TICK : Math.max(0, (t.waited || 0) - TICK); t.heldOff = true;
  }
  for (const t of all) if (t.atIt && t.magic?.throws && (t.kept < TOKENS.keeps || !all.some((o) => o.up && kindOf(o) === 'spell'))) t.heldOff = false; // the glacier goes on throwing with the same one, till somebody else has waited for it
  const g = T.given; if (g) { if (g.dead || !game.giants.includes(g) || (T.lasts -= TICK) <= 0) { T.given = null; g.waited = 0; g.left = Math.max(g.left, TOKENS.again); } else g.heldOff = false; return; } // he didn't get to it after all: the next one
  if (T.calm > 0 || p.dead) return; let best = null, most = -1; for (const t of all) { const kind = kindOf(t); if (T[kind] > 0 || out[kind] >= allowed(kind, game.kills) || !t.up) continue; const s = shot(t, p); if (s > most) { most = s; best = t; } }
  if (best) { T.given = best; T.lasts = TOKENS.lasts; best.heldOff = false; }
}

// How it was before the tokens (`TOKENS.on` false): whoever is ready goes, however many are at it already, only never two in the same moment.
function inTurn(game) {
  const all = game.giants.filter((t) => t.perched && !t.dead); game.calm = Math.max(0, (game.calm || 0) - TICK); for (const t of all) { const on = t.aloft || t.grand ? t.casting : t.stage !== 'rest'; if (on && !t.atIt) game.calm = TURN; t.atIt = on; }
  game.turn = ((game.turn || 0) + 1) % Math.max(1, all.length); const charging = all.some((t) => t.rides && t.casting); all.forEach((t, i) => { t.heldOff = game.calm > 0 || i !== game.turn || !!t.rides && charging; });
}
