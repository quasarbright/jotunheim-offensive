// Everything drawn flat over the game: crosshair and hook marks, readouts, messages and hints.
import { runeLook } from './runes.js';
import { dial, turnDial, shakeDial, whenDrawn } from './dial.js';
import { V, clamp, clamp01, lerp } from './math.js';
import { BURST, SCORE, RUSH, SLASH, HEARTS } from './config.js';
import { cutsNow, REACH } from './game.js';
import { closestOnSegment } from './world.js';
import { Effects, WORDS, SMALL, multi, diedAs } from './effects.js';
import { MARK, PRONGS, TARGET, drawingOf, drawn, spread, circleBy, clearOfDot, above, ringAt } from './marks.js';
import { SLIPS, BUTTONS } from './tutorial.js';
import { keyName, onKeys } from './keys.js';

const $ = (id) => document.getElementById(id);
const clock = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const K = (id) => `<kbd>${keyName(id).replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'))}</kbd>`;
const HINTS = [
  { id: 'run', text: () => `Hold ${K('forward')} to run off the wall` },
  { id: 'hook', text: () => `When green lines show around the dot, hold ${K('hook')} to shoot your hook there` },
  { id: 'stop', text: () => `While hooked, hold ${K('stop')} to stop reeling and swing` },
  { id: 'slash', text: () => `Reel in, holding ${K('slash')} until your axes glow, and let go when the skull’s circle turns red` },
];
// The same, by thumb.
const thumbs = () => document.body.classList.contains('touch'), byFinger = () => document.body.classList.contains('hold-hook'); // whether the hook stays only while a finger is on it
const BY_THUMB = {
  run: 'Hold the up arrow to run off the wall',
  hook: 'Drag to look around. When green lines show around the dot, tap Hook to shoot a hook there',
  stop: 'Tap Hook again to swing on, or tap Slice to let go',
  jump: 'Tap Jump to jump. In the air it says Up, and bursts you up',
  burst: 'Tap Up in the air to burst up',
  slash: 'Fly at its neck. Hold Slice until your axes glow, then let go when the skull’s circle turns red',
};
// Where the hook stays only while your finger is on it.
const HELD = {
  hook: 'Drag to look around. When green lines show around the dot, hold Hook to hang on to it',
  stop: 'Let go of Hook to fly on',
  slash: 'Fly at its neck holding Slice until your axes glow, then let go when the skull’s circle turns red',
};
export { clock };

// One of her hearts, red glass in bronze: the empty setting, and the jewel that sits in it.
const HEART = '<i class="heart"><canvas class="empty"></canvas><canvas class="gem"></canvas></i>';
// Each bonus worth naming.
const BONUS = { slide: 'Slide Jump', wall: 'Wall Jump', stunt: 'Stunt Jump', warrior: 'Warrior', stealth: 'Stealth', dash: 'Burst', jump: 'Focus Jump', followup: 'Focus Follow-Up', far: 'Long Shot', air: 'Pure Airtime', flown: 'Airtime', frenzy: 'Frenzied', speed: 'Speed', gaze: 'Laser Giant', unfocused: 'Third Eye', hex: 'Witch', parried: 'Her Own Spell', super: 'Supercharged', perfect: 'Berserk Attack', front: 'Head-On' };
const RANKS = ['killed', 'melted', 'iced', 'shattered', 'tortured', 'unfocused', 'returned', 'pulverized']; // from the lamest up
// The speed one says how fast it was, in m/s, the same number that's scored.
export const bonusLines = (b = {}, speed = 0) => Object.entries(b).map(([k, v]) => [k === 'speed' && speed ? `Speed ${Math.round(speed)} m/s` : BONUS[k], Math.round(v / 10) * 10, k]).filter(([name, v, k]) => name && v >= (k === 'front' ? SCORE.front.named : SCORE.show)).map(([name, v]) => [name, v]).sort((a, b) => b[1] - a[1]); // the biggest first, since a small screen only has room for two rows
// Hanging still on a giant with its neck out of reach.
export function stuckOn(p) { const h = p.hooks.find((k) => k.state === 'attached' && k.giant && !k.giant.dead); return !!h && !p.grounded && !p.grabbed && p.speed < 3 && h.giant.point('neckSpot', p.pos).distanceTo(p.pos) > REACH.neckSpot + 0.5 && h.giant.capsules().some((c) => closestOnSegment(p.pos, c.a, c.b).distanceTo(p.pos) < c.r + 3); }
// What a kill is called, the way the report says it: Shattered, Triple Kill.
export const killName = ({ rank, times, frenzy }) => [WORDS[frenzy && !['shattered', 'tortured', 'unfocused', 'returned', 'pulverized'].includes(rank) ? 'chilled' : rank], multi(times)].filter(Boolean).join(', ');
// One of the stones over the bottom of the screen, the very ones on her belt.
const STONE = '<i class="rune"><canvas></canvas><canvas class="part"></canvas><canvas class="lit"></canvas></i>';
const put = (canvas, picture) => { canvas.width = picture.width; canvas.height = picture.height; canvas.getContext('2d').drawImage(picture, 0, 0); };
// The mark for a spell on its way: how far out it sits, of the shorter side of the screen, and from how many meters off it grows.
const INCOMING = { ring: 0.38, near: 8, far: 90 };
const WARN = globalThis.location && new URLSearchParams(location.search).get('warn') || 'a', SHAPES = { a: '<path d="M0-96L78 40L34 62H-34L-78 40Z"/><path class="well" d="M38.8 22.1L16.1 44.8L-16.1 44.8L-38.8 22.1L-38.8 -10.1L-16.1 -32.8L16.1 -32.8L38.8 -10.1Z"/>', b: '<path d="M0-104L64-52L64-26L0-70L-64-26L-64-52Z"/><path d="M49.9 32.7L20.7 61.9L-20.7 61.9L-49.9 32.7L-49.9 -8.7L-20.7 -37.9L20.7 -37.9L49.9 -8.7Z"/><path class="well" d="M38.8 28.1L16.1 50.8L-16.1 50.8L-38.8 28.1L-38.8 -4.1L-16.1 -26.8L16.1 -26.8L38.8 -4.1Z"/>' }; SHAPES.c = SHAPES.b;
// Which way round the crosshair something is, 0 straight up and clockwise, from where the camera sees it. Behind you counts as down. When it's right ahead there's no way to tell, so it keeps the last one and moves off it slowly.
export function around(v, was) { const flat = Math.hypot(v.x, v.y, v.z) || 1, x = v.x / flat, y = (v.y - Math.max(0, v.z)) / flat, want = Math.atan2(x, y); if (was === null) return Math.hypot(x, y) < 0.02 ? 0 : want; const off = Math.atan2(Math.sin(want - was), Math.cos(want - was)); return was + off * clamp01(Math.hypot(x, y) * 4) * 0.35; }
// The jewel breaks into splinters that fly out of its setting.
const CUTS = [[0, 12], [24, 0], [50, 24], [76, 0], [100, 12], [100, 52], [50, 100], [0, 52]];
function shatter(e) {
  const gem = e.querySelector('.gem:not(.bit)'); if (!gem.width || !gem.animate) return;
  CUTS.forEach(([x, y], i) => { const [u, v] = CUTS[(i + 1) % CUTS.length], bit = gem.cloneNode(); put(bit, gem); bit.classList.add('bit'); bit.style.clipPath = `polygon(50% 45%, ${x}% ${y}%, ${u}% ${v}%)`; bit.style.transformOrigin = `${(50 + x + u) / 3}% ${(45 + y + v) / 3}%`; e.append(bit); const out = (x + u) / 2 - 50, wild = 0.6 + (i * 7 % 5) * 0.2, dx = (out * 0.42 + 5) * wild, dy = ((y + v) / 2 - 45) * 0.35 * wild, spin = (i % 2 ? -1 : 1) * (60 + i * 37 % 90);
    bit.animate([{ transform: 'none', filter: 'brightness(2.2)' }, { transform: `translate(${dx * 0.6}px, ${dy - 5 * wild}px) rotate(${spin * 0.35}deg)`, filter: 'brightness(1.3)', opacity: 1, offset: 0.3 }, { transform: `translate(${dx}px, ${dy + 34 + 14 * wild}px) rotate(${spin}deg) scale(.55)`, filter: 'none', opacity: 0 }], { duration: 480 + 60 * (i % 3), easing: 'ease-out', fill: 'forwards' }).onfinish = () => bit.remove(); });
}
export class Hud {
  constructor(remember = true) { $('hearts').innerHTML = HEART.repeat(HEARTS.full); $('gauge').innerHTML = dial('<span>Press</span> <kbd></kbd>'); $('gauge').insertAdjacentHTML('beforebegin', STONE.repeat(BURST.runes)); /* an arc over the bear */ this.stones = [...document.querySelectorAll('#burst .rune')]; this.glows = this.stones.map(() => 0); whenDrawn((P) => { for (const h of $('hearts').children) { put(h.firstElementChild, P.empty); put(h.lastElementChild, P.heart); } this.stones.forEach((r, i) => { put(r.firstElementChild, P.runes[i].dark); put(r.children[1], P.runes[i].part); put(r.lastElementChild, P.runes[i].lit); }); }); this.effects = new Effects(); $('shout').onanimationend = () => { if (!$('shout').classList.contains('held')) $('shout').className = ''; }; this.remember = remember; try { this.killed = +localStorage.getItem('jotunheim.killed') || 0; } catch { /* private mode */ } this.quiet = !remember; try { this.lets = 0; this.cracked = this.quiet ? 3 : +localStorage.getItem('jotunheim.cracked') || 0; this.slams = this.quiet ? 3 : +localStorage.getItem('jotunheim.slams') || 0; this.reds = this.quiet ? 3 : +localStorage.getItem('jotunheim.reds') || 0; this.keeps = this.quiet ? 2 : +localStorage.getItem('jotunheim.keeps') || 0; this.hexed = this.quiet ? 3 : +localStorage.getItem('jotunheim.hexed') || 0; this.bites = this.quiet ? 2 : +localStorage.getItem('jotunheim.bites') || 0; this.healing = this.quiet ? 1 : +localStorage.getItem('jotunheim.healing') || 0; this.stares = this.quiet ? 3 : +localStorage.getItem('jotunheim.stares') || 0; this.eyed = this.quiet ? 2 : +localStorage.getItem('jotunheim.eyed') || 0; this.crashes = this.quiet ? 2 : +localStorage.getItem('jotunheim.crashes') || 0; this.taught = +localStorage.getItem('jotunheim.kills') || 0; this.rushed = +localStorage.getItem('jotunheim.rushed') || 0; } catch { this.slams = this.taught = 0; } this.last = {}; this.hint = 0; this.reeled = this.ready = 0; try { this.hint = +localStorage.getItem('jotunheim.hint') || 0; this.jumped = +localStorage.getItem('jotunheim.jumped') || 0; } catch { /* private mode */ } if (this.quiet) this.hint = HINTS.length; try { $('burst').classList.toggle('known', !!localStorage.getItem('jotunheim.burst')); } catch { /* private mode */ } $('mark').innerHTML = PRONGS; $('targets').innerHTML = ''; this.targets = new Map(); this.v = V(); const caps = () => { const k = $('gauge').querySelector('kbd'); if (k) { k.textContent = keyName('rush'); k.parentNode.classList.toggle('long', k.textContent.length > 4); k.classList.toggle('one', k.textContent.length === 1); } document.querySelector('#burst em kbd').textContent = keyName('jump'); }; caps(); onKeys(() => { caps(); this.last.hint = this.shown = null; }); new MutationObserver(() => { if (this.byThumb !== thumbs()) { this.byThumb = thumbs(); this.last.hint = this.shown = null; } }).observe(document.body, { attributes: true, attributeFilter: ['class'] }); }
  text(id, v) { if (this.last[id] !== v) { this.last[id] = v; $(id).textContent = v; } }
  cls(id, name, on) { const k = id + name; if (this.last[k] !== on) { this.last[k] = on; $(id).classList.toggle(name, on); } }
  reset() { this.waiting = null; this.effects.reset(); $('shout').className = ''; $('note').className = ''; $('tip').className = ''; this.reeled = 0; }
  shout(big, small, kind) { this.effects.clear(); const e = $('shout'); e.innerHTML = ''; if (big) { const b = document.createElement('b'); b.textContent = big; e.append(b); } if (small) { const s = document.createElement('span'); s.textContent = small; e.append(s); } e.className = ''; void e.offsetWidth; e.className = 'on ' + kind; }
  // A tip never lands on a kill's words: `soon` is for one that would come up just as she cuts, and it waits for them to go.
  soon(t, time) { this.waiting = { t, time, left: 0.5 }; }
  wait(dt, p, over) { const w = this.waiting; if (over) this.waiting = null; else if (w && (w.left -= dt) <= 0 && !p.stun && !['cutword', 'shout'].some((k) => $(k).classList.contains('on'))) { this.waiting = null; this.tip(w.t, w.time); } }
  tip(t, time = 1.8) { const e = $('tip'); e.textContent = ''; for (const part of [t].flat()) { if (!part.key) { e.append(part); continue; } const k = document.createElement('kbd'); k.textContent = part.key; e.append(k); }  e.style.animationDuration = `${time}s`; e.className = ''; void e.offsetWidth; e.className = 'on'; $('hint').classList.add('covered'); clearTimeout(this.tipTimer); this.tipTimer = setTimeout(() => $('hint').classList.remove('covered'), time * 1000); }
  note(t) { const e = $('note'); e.textContent = t; e.className = ''; void e.offsetWidth; e.className = 'on'; }
  flash(id, name = 'flash') { const e = $(id); e.classList.remove('flash', name); void e.getBoundingClientRect(); e.classList.add(name); }
  react(e, game) {
    const cut = e.again ? null : e.type === 'chip' && e.giant?.aloft ? 'Not fully charged. One more cut kills her' : SMALL[e.type === 'knee' && e.giant?.downAs ? 'sit' : e.type]; if (cut && this.report && this.effects.killUp) { if (e.points) this.effects.also(WORDS[e.type], e.points); } /* a kill's words stay up, and a smaller cut only adds its line to them */ else if (cut || e.type === 'kill') { $('shout').className = ''; if (cut) this.report = null; if (cut) this.effects.hit(e.type, 'cut', e.points ? `${cut}  +${e.points}` : cut); else this.reportKill(e); } else if (e.type === 'escape' && !e.dropped) { $('grip').style.setProperty('--struggle', 1); this.shout('You Broke Free', '', 'fine'); } else if (e.type === 'frozen' && !e.last) this.shout('Frozen', '', 'bad held'); else if (e.type === 'icebreak') { if (e.how === 'out') $('grip').style.setProperty('--struggle', 1); if ($('shout').classList.contains('held')) $('shout').className = ''; } else if (e.type === 'grabbed') this.shout('Grabbed', '', 'bad'); else if (e.type === 'stun') { if (game.hearts > 0) this.shout('You’re Stunned', '', 'bad held'); } else if (e.type === 'up') { if ($('shout').classList.contains('held')) $('shout').className = ''; } else if (e.type === 'dead') this.shout(diedAs(e.how), '', 'bad');
    else if (e.type === 'slamlate') { if (!this.lesson && this.slams < 3) { this.slams = e.used ? 3 : this.slams + 1; this.keep('slams', this.slams); if (!e.used) this.tip(thumbs() ? 'Jump sooner, while the blue ghost shows, for a Focus Jump' : ['Press ', { key: keyName('jump') }, ' sooner, while the blue ghost shows, for a Focus Jump'], 3.5); } } // said once the chance is gone, for the next time
    else if (e.type === 'alerted') { const p = game.player.pos, was = this.warned; if (!was || Math.abs(game.time - was.at) > 0.6 || e.giant.pos.distanceTo(p) < was.giant.pos.distanceTo(p)) this.warned = { giant: e.giant, at: game.time }; } else if (['helmet', 'armor'].includes(e.type)) { if (!this.lesson && this.cracked < 3) { this.cracked++; this.keep('cracked', this.cracked); this.tip(e.type === 'helmet' ? 'His helmet is off. Now cut the neck' : 'His armor is off there. Cut it again', 2.6); } } else if (e.type === 'hurt') { this.flash('hearts', 'hit'); } else if (e.type === 'healed') this.flash('hearts', 'more'); else if (e.type === 'nohook') this.flash('cross', 'nothing'); else if (e.type === 'noburst') { this.flash('burst'); } else if (e.type === 'norush') { document.querySelectorAll('.dial').forEach(shakeDial); if (!this.quiet) this.tip(`${RUSH.name} isn’t full yet`); } else if (e.type === 'berserk') { if (this.ready < 0) $('tip').className = ''; if (!this.quiet && !this.rushed) { this.rushed = 1; this.keep('rushed', 1); } }
    if (e.type === 'burst' && e.key === 'up' && !this.quiet) { $('burst').classList.add('known'); try { localStorage.setItem('jotunheim.burst', 1); } catch { /* private mode */ } } // its keys show until you've used it
    if (this.lesson) return;
    const p = game.player; if (e.type === 'slash' && p.blue && !p.cutAuto && this.reds < 3) { this.reds = p.perfectCut ? 3 : this.reds + 1; this.keep('reds', this.reds); if (!p.perfectCut) this.soon('Let go the moment the lightning turns red, for a Berserk attack', 4); } // until she's done it once, or been told three times
    // The first few laser giants: what the light means, and after one of his beams, how to kill him.
    if (e.type === 'stare' && this.stares < 3) { this.stares++; this.keep('stares', this.stares); this.soon('The laser giant sees you: hide, or fly so fast that his light goes faint', 3.4); }
    if (['burned', 'dead', 'frozen'].includes(e.type)) { this.waiting = null; $('tip').className = ''; $('hint').classList.remove('covered'); } // the words for that need the room
    if (e.type === 'gather' && this.hexed < 3) { this.hexed++; this.keep('hexed', this.hexed); this.hexing = true; this.soon(['Hold ', thumbs() ? 'Slice' : { key: keyName('slash') }, ' until your axes glow blue, then let go to hit the witch’s spell back'], 5); } if (this.hexing && ['spellhit', 'spellbreak', 'parry', 'kill'].includes(e.type)) { this.hexing = false; this.waiting = null; $('tip').className = ''; $('hint').classList.remove('covered'); } if (e.type === 'parry') this.keep('hexed', this.hexed = 3);
    if (e.type === 'hurt' && e.left && this.healing < 1 && !this.waiting) { this.healing++; this.keep('healing', this.healing); this.soon('Every kill gives a heart back', 3); }
    if (e.type === 'alerted' && e.giant && !e.giant.perched && this.bites < 2 && !this.waiting && e.giant.pos.distanceTo(p.pos) < 45) { this.bites++; this.keep('bites', this.bites); this.soon('He sees you. Stay away from his mouth: one bite eats you, hearts or not', 4); }
    if (e.type === 'icebreak' && e.how === 'crash' && this.crashes < 2 && !game.over) { this.crashes++; this.keep('crashes', this.crashes); this.soon('A hard crash in the ice costs a heart. Tap out before you land', 3.6); }
    if (e.type === 'rested' && this.eyed < 2 && !game.over) { this.eyed++; this.keep('eyed', this.eyed); this.soon('Cut his third eye while it’s open', 3.6); }
    if (e.type === 'burst' && p.focusSaved && this.keeps < 2) { this.keeps++; this.keep('keeps', this.keeps); this.soon(['Blue outline: hold ', thumbs() ? 'Slice' : { key: keyName('slash') }, ' to go back into Focus'], 4); }
    if (e.type === 'kill' && !this.quiet && this.taught < 6) { this.taught = e.super ? 9 : this.taught + 1; this.keep('kills', this.taught); if (this.taught === 6) this.soon(['Hold ', thumbs() ? 'Slice' : { key: keyName('slash') }, ' longer with no hook out to supercharge it'], 4); } // on the sixth kill, unless they've found it
    if (e.type === 'release' && this.hint === 2 && (thumbs() || ++this.lets >= 4)) this.nextHint(); // read often enough by the fourth hook
    if (e.type === 'jump' && thumbs() && !this.jumped) { this.jumped = 1; if (this.remember) try { localStorage.setItem('jotunheim.jumped', 1); } catch { /* private mode */ } }
    if (e.type === 'attach' && this.hint === 1 && e.point.distanceTo(game.player.pos) > 3) this.nextHint(); if (e.type === 'slash' && this.hint === 3 && this.last.hint === 'slash') this.nextHint();
  }
  // Kills in one swing share a report: the best word, what each one paid, and their bonuses added up.
  reportKill(e) {
    const r = this.report = e.more && this.report || { gains: [], paid: 0, bonuses: {}, top: e, great: false, speed: 0, best: false, fast: false, long: false }; r.gains.push(`+${e.points.toLocaleString('en-US')}`); r.paid += e.points; r.great ||= e.great; r.speed = Math.max(r.speed, e.speed); r.best ||= e.best; r.fast ||= e.fast; r.long ||= e.long; for (const [k, v] of Object.entries(e.bonuses || {})) r.bonuses[k] = (r.bonuses[k] || 0) + v;
    if (RANKS.indexOf(e.rank) > RANKS.indexOf(r.top.rank)) r.top = e; const { rank, frenzy } = r.top;
    const chilled = frenzy && !['shattered', 'tortured', 'unfocused', 'returned', 'pulverized'].includes(rank), paid = thumbs() && r.gains.length > 2 ? `+${r.paid.toLocaleString('en-US')}` : r.gains.join('\u2003');
    this.effects.hit(chilled ? 'chilled' : rank, ['tortured', 'unfocused', 'returned'].includes(rank) ? 'shattered' : rank, chilled ? `${SMALL.chilled}\u2003${paid}` : paid, e.streak, r.great, [...(r.top.light ? [['Not Fully Charged']] : []), ...(r.best ? [['New Best Kill']] : []), ...(r.fast ? [['New Fastest Kill']] : []), ...(r.long ? [['New Longest Streak']] : []), ...bonusLines(r.bonuses, r.speed)]);
  }
  keep(k, v) { if (this.remember) try { localStorage.setItem('jotunheim.' + k, v); } catch { /* private mode */ } }
  nextHint() { this.hint++; if (this.remember) try { localStorage.setItem('jotunheim.hint', this.hint); } catch { /* private mode */ } }
  learned() { this.hint = HINTS.length; if (this.remember) try { localStorage.setItem('jotunheim.hint', this.hint); } catch { /* private mode */ } } // the tutorial covers these
  // The tutorial's line, and its two keys for a double tap. They play the rhythm by themselves until the player tries.
  teach(lesson) { this.lesson = lesson; this.shown = this.last.hint = this.slip = null; $('hint').classList.remove('on', 'passed'); $('taps').hidden = true; }
  lessonLine() {
    const l = this.lesson, s = l.step, more = l.note || (l.touch && l.slip && SLIPS[l.slip]) || (s.of ? `${l.count} of ${s.of} ${s.count}` : ''), id = [s.id, more, l.passed].join(); if (id === this.shown) return; this.shown = id;
    const e = $('hint'), words = document.createElement('div'), foot = document.createElement('small'), key = (name) => { const b = document.createElement('kbd'); b.textContent = name; return b; }; e.textContent = ''; e.classList.toggle('passed', l.passed); e.classList.toggle('on', !(l.passed && s.id === 'neck')); // the last kill has its own show
    if (l.passed) { words.textContent = '✓ Done'; e.append(words); if (s.fact) { const f = document.createElement('p'); f.textContent = s.fact; e.append(f); } return; }
    let keys = null; for (const part of s.line) { if (!part.key) { keys = null; words.append(part); continue; } if (!keys) { keys = document.createElement('span'); keys.className = 'together'; words.append(keys); } keys.append(key(l.touch ? part.says || BUTTONS[part.key] : keyName(part.key))); } // keys side by side stay on one line
    e.append(words); if (more) { const c = document.createElement('b'); c.textContent = more; e.append(c); }
    if (l.touch) document.querySelector('#touch .extra').textContent = `Skip Lesson ${l.number} of ${l.total}`; else { foot.append(`Lesson ${l.number} of ${l.total}. Press`, key('Enter'), 'to skip.'); e.append(foot); } // by thumb the button says it, to leave the view clear
  }
  // On a touch screen the arrow itself shows the rhythm, until you try.
  lessonArrow(key) { const l = this.lesson, beat = (l.now - l.since) % 1.4; for (const a of document.querySelectorAll('#touch [data-arrow]')) a.classList.toggle('show', a.dataset.arrow === key && !l.tried && !l.passed && (beat < 0.12 || beat > 0.24 && beat < 0.36)); }
  lessonKeys() {
    const l = this.lesson, e = $('taps'), key = l.step.tap; e.hidden = !key || l.touch; if (l.touch) return this.lessonArrow(key); if (!key) return; const [a, b, say] = e.children, name = keyName(key); a.textContent = b.textContent = name;
    const beat = (l.now - l.since) % 1.4, demo = beat < 0.12 ? 'one' : beat > 0.17 && beat < 0.45 ? 'done' : 'waiting';
    const state = l.taps === 2 ? 'done' : !l.tried ? demo : l.slip && l.now - l.slipAt < 0.5 ? 'late' : l.taps === 1 ? 'one' : 'waiting';
    if (e.dataset.state !== state) e.dataset.state = state; e.classList.toggle('demo', !l.tried && l.taps !== 2); const text = l.slip ? SLIPS[l.slip] : `Burst ${key}`; if (say.textContent !== text) { say.textContent = text; say.classList.toggle('slip', !!l.slip); }
  }
  place(el, p, cam, w, h) { const v = this.v.copy(p).project(cam); const on = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1; el.style.transform = `translate(${((v.x + 1) * w / 2).toFixed(1)}px,${((1 - v.y) * h / 2).toFixed(1)}px)`; return on; }
  // The marks on whatever a slash would cut, and the prongs where the hook will catch.
  aiming(game, p, cam, w, h, dt) {
    const k = w >= 1800 && h >= 1100 ? 1.4 : 1, list = game.over || p.grabbed || p.frozen ? [] : game.slashTargets(), spots = [], f = h / 2 / Math.tan(cam.fov * Math.PI / 360); // k: the size step in style.css
    if (list[0] && !p.primed && this.lesson && this.lesson.step.id === 'legs' && list[0].part[0] !== 'h') { const { giant } = list[0], [part, point] = ['calfL', 'calfR'].map((c) => [c, giant.point(c, p.pos)]).reduce((m, c) => (c[1].distanceTo(p.pos) < m[1].distanceTo(p.pos) ? c : m)); list[0] = { ...list[0], part, point, now: cutsNow({ giant, part, point }, p) }; } // that lesson is about legs, so it points one out from the start
    for (const [i, c] of list.entries()) if (!game.city.world.blocked(cam.position, c.point)) { const v = this.v.copy(c.point).project(cam), side = 1 - (MARK.ring[1] + 8) * 2 * k / w, coming = c.part[0] === 'h' && v.z < 1; if (coming) { v.x = clamp(v.x, -side, side); v.y = clamp(v.y, -0.9, 0.9); } /* a hand can come from outside the picture, so its mark waits at the edge */ if (v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1) spots.push({ ...c, key: i ? `${c.giant.id}${c.part}` : 'main', r: ringAt(cam.position.distanceTo(c.point), f, k), at: [(v.x + 1) * w / 2, (1 - v.y) * h / 2] }); }
    spread(spots.map((c) => c.at), k).forEach(([x, y], i) => Object.assign(spots[i], { x, y: thumbs() ? above(x, y, this.thumbs(w, h), k) : y })); this.marked = new Set(spots.map((c) => c.giant)); // on a phone they stay clear of the buttons
    const a = p.aim[0], m = $('mark'); let on = p.hooks[0].state === 'idle' && !p.grabbed && !p.frozen && !p.stun && !game.over && a.ok && a.inRange, x = w / 2, y = h / 2, by = null;
    if (on && a.snapped) { const v = this.v.copy(a.point).project(cam); if (v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1) { x = (v.x + 1) * w / 2; y = (1 - v.y) * h / 2; } else on = false; }
    if (on && a.giant) { by = circleBy(x, y, spots.filter((c) => c.giant === a.giant), this.around, k); if (by) ({ x, y } = by); else { this.apart = clearOfDot(x - w / 2, y - h / 2, this.apart, k); if (!this.apart) { x = w / 2; y = h / 2; } } }
    this.around = by && by.key; const where = !on ? null : by ? by.key : x === w / 2 && y === h / 2 ? 'dot' : 'spot'; // from one place to another they slide for a moment, then follow exactly
    if (where && this.where && where !== this.where) this.slide = { from: this.prongs, t: 0 }; else if (!where) this.slide = null; this.where = where; if (this.slide) { const u = (this.slide.t += dt) / 0.08; if (u >= 1) this.slide = null; else { x = lerp(this.slide.from[0], x, u); y = lerp(this.slide.from[1], y, u); } } this.prongs = [x, y];
    if (on) m.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; this.cls('mark', 'on', !!on); if (on) { this.cls('mark', 'flesh', !!a.giant); this.cls('mark', 'wide', !!by); }
    const charge = p.primed && !p.charged ? clamp01(p.wound / SLASH.charge) : p.primed || p.hot ? 1 : 0; const busy = charge > 0 && spots.length > 0; this.cls('mark', 'slashing', busy); this.cls('cross', 'wall', busy && !!on && !a.giant); this.cls('cross', 'flesh', busy && !!on && !!a.giant); // the slash's marks take over from the prongs
    this.cls('burst', 'aside', spots.some((c) => { const r = this.runesAt(w, h), m = (c.r + 4) * k; return c.x + m > r.left - 60 && c.x - m < r.right && c.y + m + 20 * k > r.top && c.y - m < r.bottom; })); // the runes fade while a circle or the drawing under it is on them
    const veil = (el, r) => this.cls(el, 'veiled', spots.some((c) => { const m = (c.r + 4) * k; return c.x + m > r.left && c.x - m < r.right && c.y + m + 20 * k > r.top && c.y - m < r.bottom; })); veil('stats', this.statsAt(w, h)); for (const id of ['hint', 'tip']) if ($(id).classList.contains('on')) veil(id, $(id).getBoundingClientRect()); // words and counts let a target show through too
    for (const c of spots) {
      let e = this.targets.get(c.key); if (!e) { $('targets').insertAdjacentHTML('beforeend', `<svg class="target" viewBox="-48 -48 96 96">${TARGET}</svg>`); this.targets.set(c.key, e = $('targets').lastElementChild); }
      const name = drawingOf(c.part), was = e.classList.contains('on'); if (e.dataset.what !== name) { e.lastElementChild.innerHTML = drawn(name); e.classList.remove('swap'); if (was) { void e.getBoundingClientRect(); e.classList.add('swap'); } e.dataset.what = name; }
      e.style.transform = `translate(${c.x.toFixed(1)}px,${c.y.toFixed(1)}px)`; e.style.setProperty('--charge', charge.toFixed(3)); if (charge || c.now) { const r = c.r.toFixed(1); if (e.dataset.r !== r) { e.dataset.r = r; e.style.setProperty('--r', `${r}px`); for (const o of e.firstElementChild.children) o.setAttribute('r', r); } }
      for (const [n, set] of [['on', true], ['now', c.now], ['charging', charge > 0], ['hooked', c.key === this.around && on && !charge && !c.now], ['behind', Math.hypot(c.x - w / 2, c.y - h / 2) < 15 * k]]) e.classList.toggle(n, !!set);
    }
    for (const [key, e] of this.targets) if (!spots.some((c) => c.key === key)) { if (key === 'main') e.classList.remove('on', 'swap'); else { e.remove(); this.targets.delete(key); } }
  }
  statsAt(w, h) { const at = `${w} ${h} ${document.body.className}`; if (this.statsWhen !== at) { this.statsWhen = at; this.statsBox = $('stats').getBoundingClientRect(); } return this.statsBox; }
  runesAt(w, h) { const at = `${w} ${h} ${document.body.className}`; if (this.runesWhen !== at) { this.runesWhen = at; this.runesBox = $('burst').getBoundingClientRect(); } return this.runesBox; }
  // Where the on-screen buttons are, measured again when the screen changes.
  thumbs(w, h) { const at = `${w} ${h}`; if (this.measured !== at || !this.pads?.length) { this.measured = at; this.pads = [...document.querySelectorAll('#touch .pad, #touch .acts .thumb')].map((e) => e.getBoundingClientRect()).filter((r) => r.width); } return this.pads; }
  update(game, view, dt) {
    const p = game.player, cam = view.camera, w = this.wide || innerWidth, h = innerHeight, alive = game.giants.filter((t) => !t.dead);
    if (this.last.hearts !== game.hearts) { this.last.hearts = game.hearts; [...$('hearts').children].forEach((e, i) => { const gone = i >= game.hearts; if (gone && !e.classList.contains('lost') && !this.effects.calm) shatter(e); e.classList.toggle('lost', gone); e.classList.toggle('new', i === game.hearts - 1); }); }
    this.text('time', clock(game.over ? game.over.time : game.time)); this.cls('hud', 'dead', !!game.over || !!p.frozen && !p.iced); this.cls('hud', 'ready', !!this.lesson && p.primed); this.text('giants', String(alive.length)); this.text('kills', String(game.kills)); this.text('score', game.score.toLocaleString('en-US'));
    const left = p.tank / BURST.cost; for (const [i, r] of this.stones.entries()) { const f = clamp01(left - i + 0.01); r.style.setProperty('--full', f); const look = runeLook(p, i); for (const [k, name] of [['out', 'blown'], ['back', 'pulled']]) { r.classList.toggle(name, look[k] !== null); if (look[k] !== null) r.style.setProperty('--at', (-look[k]).toFixed(3)); } r.classList.toggle('on', look.lit); this.glows[i] = look.lit ? 1 + 1.2 * look.fresh : look.out !== null ? 2.2 * (1 - look.out) ** 3 : 0; } /* how much each one lights the bear, with a flash as it goes and comes */ this.cls('burst', 'low', p.tank < BURST.cost - 0.01);
    this.effects.update(p.speed, dt, !game.over && !p.grabbed); $('cutword').classList.toggle('off', this.effects.aside(!!p.primed));
    this.wait(dt, p, game.over); cam.updateMatrixWorld();
    this.aiming(game, p, cam, w, h, dt);
    const { on } = game.rush; turnDial($('gauge'), game.rush, this.glows); this.cls('burst', 'endless', on); this.cls('tint', 'on', on); this.cls('low', 'on', game.hearts === 1 && !game.over); this.coming(alive, p, cam, w, h, game);
    this.finder(alive, p, cam, w, h, game); const held = !!p.grabbed && !p.grabbed.chop; this.cls('grip', 'on', held || p.iced); if (held || p.iced) { this.cls('grip', 'ice', p.iced); $('grip').style.setProperty('--struggle', (p.iced ? p.frozen.k : game.struggle).toFixed(3)); }
    if (this.lesson) { this.lessonLine(); this.lessonKeys(); return; }
    if (this.rushed || this.quiet || p.grabbed || game.over || game.rush.on || game.rush.left < 1) this.ready = 0; else if ((this.ready += dt) > 2.4) { this.ready = -20; this.tip([...(thumbs() ? ['Tap the bear'] : ['Press ', { key: keyName('rush') }]), ` to go ${RUSH.name}: ${RUSH.time} seconds of infinite runes and Supercharged slashes`], 5); } // once the kill's words have been up a while, and again now and then until they've used it
    if (game.kills && !this.killed) { this.killed = 1; if (this.remember) try { localStorage.setItem('jotunheim.killed', 1); } catch { /* private mode */ } }
    this.hung = !this.killed && !game.over && stuckOn(p) ? (this.hung || 0) + dt : Math.min(0, this.hung || 0); if (this.hung > 1.5) { this.hung = -6; this.tip('Only the neck kills it. Let go and swing at its neck.'); }
    if (p.hooked && !p.grounded && p.input && p.input.stop) { this.reeled += dt; if (this.hint === 2 && this.reeled > 0.6) this.nextHint(); }
    if (this.hint === 0 && p.pos.y < 49) this.nextHint();
    const reach = p.aim.some((a) => a.ok && a.inRange), ok = [true, !p.hooked && !p.grounded || reach && !p.hooked, p.hooked && p.speed > 2, !p.grounded && alive.length > 0][this.hint];
    const hint = HINTS[this.hint], spare = thumbs() && this.hint > 2 && !this.quiet && !p.grounded && !p.primed && !p.nearestGiant(); // nothing to cut, so there's time for the finer points, until you've done each once
    this.tethered = p.hooked && !p.grounded && !p.primed && p.hooks.some((h) => h.state === 'attached' && h.giant) ? (this.tethered || 0) + dt : 0; const stuck = thumbs() && !this.quiet && this.tethered > 3; // dangling from a giant, so the way off it shows again
    const more = stuck ? 'stop' : thumbs() && !this.jumped && !this.quiet && p.grounded && this.hint > 0 && !p.primed ? 'jump' : !spare ? '' : !p.hooked && p.tank >= BURST.cost && !$('burst').classList.contains('known') && !p.wouldJump ? 'burst' : '';
    const want = game.over || p.grabbed || p.frozen ? '' : more || (hint && ok ? hint.id : ''); if (this.last.hint !== want) { this.last.hint = want; if (want) $('hint').innerHTML = thumbs() ? byFinger() && HELD[want] || BY_THUMB[want] : hint.text(); $('hint').classList.toggle('on', !!want); }
  }
  // A red chevron for every spell on its way, well out from the crosshair, on the side it comes from. Straight behind you is straight down. Once it's inside that ring you can see it, so the chevron sits right over it and points at it. Mike: "a red projectile incoming type indicator", "kind of far away from the crosshairs", "a little chevron thing".
  coming(alive, p, cam, w, h, game) {
    const box = $('coming'), all = game.over || p.frozen || p.grabbed ? [] : alive.filter((t) => t.coming), marks = this.chevrons ||= new Map(), big = w >= 1800 && h >= 1100 ? 1.5 : 1, R = Math.min(w, h) * INCOMING.ring;
    const dt = clamp(game.time - (this.cameAt ?? game.time), 0, 0.1); this.cameAt = game.time; for (const [t, m] of marks) if (!all.includes(t) && (m.shown -= dt / 0.12) <= 0) { m.e.remove(); marks.delete(t); } else if (!all.includes(t)) m.e.style.opacity = m.shown;
    for (const t of all) {
      let m = marks.get(t); if (!m) { marks.set(t, m = { shown: 0, turn: null, e: document.createElement('div'), a: null, beat: 0, age: 0 }); m.e.className = 'warn ' + WARN; m.e.innerHTML = `${WARN === 'c' ? '<i></i>' : ''}<svg viewBox="-100 -100 200 200">${SHAPES[WARN]}</svg><canvas></canvas>`; whenDrawn((P) => put(m.e.querySelector('canvas'), P.spell)); box.append(m.e); }
      const far = t.spell.pos.distanceTo(p.pos), v = this.v.copy(t.spell.pos).applyMatrix4(cam.matrixWorldInverse), at = around(v, m.a), near = 1 - clamp01((far - INCOMING.near) / (INCOMING.far - INCOMING.near)); m.a = at; const s = this.v.copy(t.spell.pos).applyMatrix4(cam.matrixWorldInverse), ahead = s.z < 0; s.applyMatrix4(cam.projectionMatrix); const sx = s.x * w / 2, sy = -s.y * h / 2; m.in = ahead && Math.hypot(sx, sy) < R * (m.in ? 1.05 : 0.92);
      const want = m.in ? Math.PI : at; let x = m.in ? sx : Math.sin(at) * R, y = m.in ? sy - (62 + 50 * near) * big : -Math.cos(at) * R; const foot = this.runesAt(w, h), out = foot.width / 2 + 58 * big; if (foot.width && !thumbs() && !m.in && y > 0 && Math.abs(x) < out && y > foot.top - h / 2 - 58 * big) { m.side = Math.abs(x) > 40 || !m.side ? Math.sign(x) || 1 : m.side; x = m.side * out; } // beside the runes, never on them or in front of her
      if (m.turn === null) Object.assign(m, { x, y, turn: want }); const k = 1 - Math.exp(-dt * 22); m.x += (x - m.x) * k; m.y += (y - m.y) * k; m.turn += Math.atan2(Math.sin(want - m.turn), Math.cos(want - m.turn)) * k; m.shown = Math.min(1, m.shown + dt / 0.12); // it slides from one place to the other
      m.age += dt; m.beat += dt * (2.2 + 6.5 * near); const calm = this.effects.calm, beat = calm ? 0 : 0.5 - 0.5 * Math.cos(m.beat * Math.PI * 2), pop = calm ? 0 : 0.7 * Math.max(0, 1 - m.age / 0.2) ** 2; // it beats faster the closer the spell is
      m.e.style.opacity = m.shown.toFixed(2); m.e.style.transform = `translate(${(w / 2 + m.x).toFixed(1)}px,${(h / 2 + m.y).toFixed(1)}px) scale(${((0.85 + 0.35 * near) * (1 + 0.16 * beat + pop) * big).toFixed(3)})`; m.e.querySelector('svg').style.transform = `rotate(${m.turn.toFixed(3)}rad)`; { const out = { a: -4, b: -7, c: -7 }[WARN]; m.e.querySelector('canvas').style.transform = `translate(${(Math.sin(m.turn) * out).toFixed(1)}px,${(-Math.cos(m.turn) * out).toFixed(1)}px)`; } m.e.classList.add('on');
      if (WARN === 'c') { const i = m.e.firstElementChild, dx = Math.sin(at), dy = -Math.cos(at), rim = Math.min(w / 2 / Math.max(1e-3, Math.abs(dx)), h / 2 / Math.max(1e-3, Math.abs(dy))) - R; i.style.opacity = m.in ? 0 : (0.35 + 0.35 * near + 0.3 * beat).toFixed(2); i.style.transform = `translate(${(dx * rim).toFixed(0)}px,${(dy * rim).toFixed(0)}px)`; }
    }
  }
  // Points to the closest giant: above its head from a distance, at the edge of the screen when it's out of view.
  // Over one that has just noticed you, or was called by a warrior's roar, it's an exclamation point for a second. Mike: "when a giant is alerted to you, there should be an exclamation point over his head".
  finder(alive, p, cam, w, h, game) {
    const e = $('finder'), W = this.warned, warned = W && !W.giant.dead && game.time - W.at < 1.2 && game.time >= W.at ? W.giant : null; this.cls('finder', 'alert', !!warned); let best = null, bd = 1e9; for (const t of alive) { const d = t.pos.distanceTo(p.pos); if (d < bd) { bd = d; best = t; } }
    this.text('nearest', best ? `${Math.round(best.point('neckSpot').distanceTo(p.pos))} m` : '–'); const eyed = !warned && alive.reduce((a, t) => (!t.coming && t.danger > (a ? a.danger : 0) && !this.marked?.has(t) ? t : a), null); if (warned || eyed) { best = warned || eyed; /* a laser giant about to fire comes before whoever's nearest */ bd = best.pos.distanceTo(p.pos); } if (!best || p.grabbed || p.frozen || p.stun || game.over || this.lesson && !this.lesson.step.giant) { e.classList.remove('on'); return; }
    const v = this.v.copy(best.pos).setY(best.perched ? best.joints.eyes.y + 3.4 : 17.5).applyMatrix4(cam.matrixWorldInverse), behind = v.z > 0; v.applyMatrix4(cam.projectionMatrix); let x = v.x, y = v.y; if (behind) { x = -x; y = -Math.abs(y) - 0.2; }
    const m = Math.max(Math.abs(x) / Math.min(0.93, 1 - 52 / w), Math.abs(y) / 0.86), off = behind || m > 1; e.classList.toggle('edge', off); if (off) { x /= m || 1; y /= m || 1; }
    const seen = bd < 32 && ['headTop', 'chest', 'pelvis', 'kneeL', 'kneeR', 'ankleL', 'ankleR'].some((k) => { const q = V().copy(best.joints[k]).applyMatrix4(cam.matrixWorldInverse); if (q.z > 0) return false; q.applyMatrix4(cam.projectionMatrix); return Math.abs(q.x) < 1 && Math.abs(q.y) < 1; });
    if (!warned && (seen || this.marked?.has(best))) { e.classList.remove('on'); return; }
    if (thumbs() && (1 - Math.abs(x)) * w / 2 < 200) y = Math.max(y, 1 - 2 * (h - 225) / h); // above the on-screen buttons
    const low = 1 - 2 * (h - 120) / h, high = 1 - 2 * 200 / h, foot = this.runesAt(w, h); if (y < low && Math.abs(x) * w < 330) y = low; if (!thumbs() && Math.abs(x) * w < foot.width + 40) y = Math.max(y, 1 - 2 * (foot.top - 20) / h); if (y > high && (this.lesson || Math.abs(x) * w > w - 480)) y = high; // clear of the panels
    const room = 42 * (w >= 1800 && h >= 1100 ? 1.4 : 1); if (Math.abs(x) * w / 2 < room && Math.abs(y) * h / 2 < room) y = (y < 0 && !best.perched ? -1 : 1) * room * 2 / h; // never on top of the crosshair and hook marks
    if (warned) { const at = (x + 1) * w / 2, under = ['hint', 'shout', 'burst', 'tip'].filter((k) => k === 'burst' ? thumbs() : $(k).classList.contains('on')).map((k) => $(k === 'shout' ? 'shout' : k).getBoundingClientRect()).filter((b) => b.top < h / 2 && b.left < at + 20 && b.right > at - 20); y = Math.min(y, 1 - 2 * Math.max(62, ...under.map((b) => b.bottom + 48)) / h); } // all of it on the screen, and under whatever is written there
    const turn = off ? Math.atan2(x * w, y * h) + Math.PI : 0; e.style.setProperty('--turn', `${-turn}rad`); e.style.transform = `translate(${((x + 1) * w / 2).toFixed(1)}px,${((1 - y) * h / 2).toFixed(1)}px) rotate(${turn}rad)`; e.classList.add('on');
  }
}
