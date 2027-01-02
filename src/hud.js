// Everything drawn flat over the game: crosshair and hook marks, readouts, messages and hints.
import { holding } from './throw.js';
import { ballAt, ballDue } from './iceball.js';
import { Witch } from './witch.js';
import { shardDue, comes } from './icicles.js';
import { runeLook } from './runes.js';
import { whenDrawn } from './art/display.js';
import { V, clamp, clamp01, lerp } from './math.js';
import { BEHIND, BURST, RIDE, SCORE, HEARTS } from './config.js';
import { Effects, WORDS, SMALL, multi, diedAs } from './effects.js';
import { PRONGS, clearOfDot } from './marks.js';
import { SLIPS, BUTTONS } from './tutorial.js';
import { keyName, onKeys } from './keys.js';

const $ = (id) => document.getElementById(id);
const clock = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const thumbs = () => document.body.classList.contains('touch');
export { clock };

// One of her hearts, red glass in bronze: the empty setting, and the jewel that sits in it.
const HEART = '<i class="heart"><canvas class="empty"></canvas><canvas class="gem"></canvas></i>';
// Each bonus worth naming.
export const BONUS = { slide: 'Slide Jump', wall: 'Wall Jump', stunt: 'Ski Jump', warrior: 'Warrior', stealth: 'Stealth', camped: 'Spawn Camped', dash: 'Dash', jump: 'Super Jump', far: 'Long Shot', air: 'Pure Airtime', flown: 'Airtime', speed: 'Speed', gaze: 'Laser Giant', unfocused: 'Third Eye', hex: 'Witch', wolf: 'Wolf', grand: 'Big Witch', beli: 'Beli', risen: 'Back to the Grave', ride: 'Valkyrie', parried: 'Deflected', friendly: 'Friendly Fire', oop: 'Alley-Oop', riposte: 'Riposte', collateral: 'Collateral', front: 'Head-On', offwall: 'On the Wall', antiair: 'Anti-Air' };
const RANKS = ['killed', 'melted', 'iced', 'shattered', 'tortured', 'unfocused', 'returned', 'pulverized']; // from the lamest up
// What a bonus has to pay before the report names it.
export const least = (k) => (k === 'front' ? SCORE.front.named : SCORE.show);
// The speed one says how fast it was, in m/s, the same number that's scored.
export const bonusLines = (b = {}, speed = 0) => Object.entries(b).map(([k, v]) => [k === 'speed' && speed ? `Speed ${Math.round(speed)} m/s` : BONUS[k], Math.round(v / 10) * 10, k]).filter(([name, v, k]) => name && v >= least(k)).map(([name, v]) => [name, v]).sort((a, b) => b[1] - a[1]); // the biggest first, since a small screen only has room for two rows
// What a kill is called, the way the report says it: Shattered, Triple Kill.
// What a kill is called instead of its rank, if anything.
export const calledFor = ({ called, friendly, oop, bonuses }) => called || (friendly || bonuses?.friendly ? 'friendly' : oop || bonuses?.oop ? 'oop' : null);
export const killName = ({ rank, times, ...e }) => [WORDS[calledFor(e) || rank], multi(times)].filter(Boolean).join(', ');
// One of the stones over the bottom of the screen, the very ones on her belt.
const STONE = '<i class="rune"><canvas></canvas><canvas class="part"></canvas><canvas class="lit"></canvas></i>';
const put = (canvas, picture) => { canvas.width = picture.width; canvas.height = picture.height; canvas.getContext('2d').drawImage(picture, 0, 0); };
// The mark for a spell on its way: how far out it sits, of the shorter side of the screen, and from how many meters off it grows.
const INCOMING = { ring: 0.38, near: 8, far: 90 };
// Whether a point is on the screen, from where the camera puts it. `was`: one that just was has to go a little past the edge, so nothing flickers there.
export const inView = (q, was) => q.z < 1 && Math.max(Math.abs(q.x), Math.abs(q.y)) < (was ? 1.08 : 1.02);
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
  constructor() { $('hearts').innerHTML = HEART.repeat(HEARTS.full); $('burst').innerHTML = STONE.repeat(BURST.runes); this.stones = [...document.querySelectorAll('#burst .rune')]; whenDrawn((P) => { for (const h of $('hearts').children) { put(h.firstElementChild, P.empty); put(h.lastElementChild, P.heart); } this.stones.forEach((r, i) => { put(r.firstElementChild, P.runes[i].dark); put(r.children[1], P.runes[i].part); put(r.lastElementChild, P.runes[i].lit); }); }); this.effects = new Effects(); $('shout').onanimationend = () => { if (!$('shout').classList.contains('held')) $('shout').className = ''; }; this.last = {}; $('mark').innerHTML = PRONGS; this.v = V(); onKeys(() => { this.shown = null; }); new MutationObserver(() => { if (this.byThumb !== thumbs()) { this.byThumb = thumbs(); this.shown = null; } }).observe(document.body, { attributes: true, attributeFilter: ['class'] }); }
  text(id, v) { if (this.last[id] !== v) { this.last[id] = v; $(id).textContent = v; } }
  cls(id, name, on) { const k = id + name; if (this.last[k] !== on) { this.last[k] = on; $(id).classList.toggle(name, on); } }
  reset() { for (const m of this.chevrons?.values() || []) m.e.remove(); this.chevrons?.clear(); this.effects.reset(); $('shout').className = ''; $('note').className = ''; }
  shout(big, small, kind) { this.effects.clear(); const e = $('shout'); e.innerHTML = ''; if (big) { const b = document.createElement('b'); b.textContent = big; e.append(b); } if (small) { const s = document.createElement('span'); s.textContent = small; e.append(s); } e.className = ''; void e.offsetWidth; e.className = 'on ' + kind; }
  note(t) { const e = $('note'); e.textContent = t; e.className = ''; void e.offsetWidth; e.className = 'on'; }
  flash(id, name = 'flash') { const e = $(id); e.classList.remove('flash', name); void e.getBoundingClientRect(); e.classList.add(name); }
  // Out of hearts, the word is up at once and stays till she's down, over anything else that happens meanwhile. Mike: "When you die from damage, it should show beaten or whatever before you hit the ground."
  react(e, game) {
    const over = $('shout').classList.contains('last'), ends = e.type === 'hurt' && !e.left && game.beaten ? game.endedBy : e.type === 'frozen' && e.last ? 'frozen' : null; if (ends && !over) { this.report = null; this.shout(diedAs(ends), '', 'bad held last'); } if (over) { if (e.type === 'dead') { if ($('shout').textContent === diedAs(e.said || e.how)) $('shout').className = 'on bad leaves'; else this.shout(diedAs(e.said || e.how), '', 'bad'); } return; }
    const kind = e.named || e.type, cut = e.again ? null : SMALL[kind === 'knee' && e.giant?.downAs && !e.giant.perched ? 'sit' : kind] ?? null, said = cut !== null; if (said && this.report && this.effects.killUp) { if (e.points) this.effects.also(WORDS[kind], e.points); } /* a kill's words stay up, and a smaller cut only adds its line to them */ else if (said || e.type === 'kill') { $('shout').className = ''; if (said) this.report = null; if (said) this.effects.hit(kind, 'cut', [cut, e.points && `+${e.points}`].filter(Boolean).join('  ')); else this.reportKill(e); } else if (e.type === 'escape' && !e.dropped) { $('grip').style.setProperty('--struggle', 1); this.shout('You Broke Free', '', 'fine'); } else if (e.type === 'frozen') { /* she's seen to be. Mike: "no 'frozen' or 'stunned' other than on death" */ } else if (e.type === 'icebreak') { if (e.how === 'out') $('grip').style.setProperty('--struggle', 1); if ($('shout').classList.contains('held')) $('shout').className = ''; } else if (e.type === 'grabbed') this.shout('Grabbed', '', 'bad'); else if (e.type === 'stun') { /* she's seen to be, so it isn't said. Mike: "Don’t say you are stunned. You generally over explain" */ } else if (e.type === 'up') { if ($('shout').classList.contains('held')) $('shout').className = ''; } else if (e.type === 'dead') this.shout(diedAs(e.said || e.how), '', 'bad');
    else if (e.type === 'alerted') { const p = game.player.pos, was = this.warned; if (!was || Math.abs(game.time - was.at) > 0.6 || e.giant.pos.distanceTo(p) < was.giant.pos.distanceTo(p)) this.warned = { giant: e.giant, at: game.time }; } else if (e.type === 'hurt') { this.flash('hearts', 'hit'); } else if (e.type === 'healed') this.flash('hearts', 'more'); else if (e.type === 'nohook') this.flash('cross', 'nothing'); else if (e.type === 'noburst') { const lit = Math.floor(game.player.tank / BURST.cost + 0.01); this.stones.forEach((r, i) => r.classList.toggle('short', i >= lit && i < (e.need || 99))); this.flash('burst'); } /* only the ones you're short of */
  }
  // Kills in one swing share a report: the best word, what each one paid, and their bonuses added up.
  reportKill(e) {
    const r = this.report = e.more && this.report || { gains: [], paid: 0, bonuses: {}, top: e, great: false, speed: 0, best: false, fast: false, long: false }; r.gains.push(`+${e.points.toLocaleString('en-US')}`); r.paid += e.points; r.great ||= e.great; r.speed = Math.max(r.speed, e.speed); r.best ||= e.best; r.fast ||= e.fast; r.long ||= e.long; for (const [k, v] of Object.entries(e.bonuses || {})) r.bonuses[k] = (r.bonuses[k] || 0) + v;
    if (RANKS.indexOf(e.rank) > RANKS.indexOf(r.top.rank)) r.top = e; const { rank } = r.top, named = calledFor(r.top); // Mike: "By friendly fire, I meant the kill should be called friendly fire, like instead of sliced and iced."
    const paid = r.gains.length > (thumbs() ? 2 : 4) ? `+${r.paid.toLocaleString('en-US')}` : r.gains.join('\u2003');
    this.effects.hit(named || rank, named && !r.top.called ? 'shattered' : ['tortured', 'unfocused', 'returned'].includes(rank) ? 'shattered' : rank, paid, e.streak, r.great, [...(r.best ? [['New Best Kill']] : []), ...(r.fast ? [['New Fastest Kill']] : []), ...(r.long ? [['New Longest Streak']] : []), ...bonusLines(named ? { ...r.bonuses, [named]: 0 } : r.bonuses, r.speed), ...(e.streak > 1 ? [[`Multikill ×${e.streak}`]] : [])]);
  }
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
    if (e.dataset.state !== state) e.dataset.state = state; e.classList.toggle('demo', !l.tried && l.taps !== 2); const text = l.slip ? SLIPS[l.slip] : `Dash ${key}`; if (say.textContent !== text) { say.textContent = text; say.classList.toggle('slip', !!l.slip); }
  }
  place(el, p, cam, w, h) { const v = this.v.copy(p).project(cam); const on = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1; el.style.transform = `translate(${((v.x + 1) * w / 2).toFixed(1)}px,${((1 - v.y) * h / 2).toFixed(1)}px)`; return on; }
  // The prongs where the hook will catch. Nothing says what a slash would cut, or when. Mike: "get rid of the whole thing that shows what you're about to chop and when it's good".
  aiming(game, p, cam, w, h, dt) {
    const k = w >= 1800 && h >= 1100 ? 1.4 : 1, a = p.aim[0]; let on = p.hooks[0].state === 'idle' && !p.grabbed && !p.frozen && !p.stun && !game.over && a.ok && a.inRange, x = w / 2, y = h / 2; // k: the size step in style.css
    if (on && a.snapped) { const v = this.v.copy(a.point).project(cam); if (v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1) { x = (v.x + 1) * w / 2; y = (1 - v.y) * h / 2; } else on = false; }
    if (on && a.giant) { this.apart = clearOfDot(x - w / 2, y - h / 2, this.apart, k); if (!this.apart) { x = w / 2; y = h / 2; } }
    const where = !on ? null : x === w / 2 && y === h / 2 ? 'dot' : 'spot'; // from one place to another they slide for a moment, then follow exactly
    if (where && this.where && where !== this.where) this.slide = { from: this.prongs, t: 0 }; else if (!where) this.slide = null; this.where = where; if (this.slide) { const u = (this.slide.t += dt) / 0.08; if (u >= 1) this.slide = null; else { x = lerp(this.slide.from[0], x, u); y = lerp(this.slide.from[1], y, u); } } this.prongs = [x, y];
    if (on) $('mark').style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; this.cls('mark', 'on', !!on); if (on) this.cls('mark', 'flesh', !!a.giant);
  }
  // Where a kill's words are: measured as they land and once more when they've settled.
  wordsAt() { const e = $('cutword'), fx = this.effects; if (!e.classList.contains('on') || e.classList.contains('off')) return []; const at = `${e.className} ${e.childElementCount} ${fx.age > 0.3} ${innerWidth}`; if (this.wordsWhen !== at || fx.age < 0.02) { this.wordsWhen = at; this.wordsBox = [...e.children].map((c) => c.getBoundingClientRect()); } return this.wordsBox; }
  statsAt(w, h) { const at = `${w} ${h} ${document.body.className}`; if (this.statsWhen !== at) { this.statsWhen = at; this.statsBox = $('stats').getBoundingClientRect(); } return this.statsBox; }
  // Where the on-screen buttons are, measured again when the screen changes.
  thumbs(w, h) { const at = `${w} ${h}`; if (this.measured !== at || !this.pads?.length) { this.measured = at; this.pads = [...document.querySelectorAll('#touch .pad, #touch .acts .thumb')].map((e) => e.getBoundingClientRect()).filter((r) => r.width); } return this.pads; }
  runesAt(w, h) { const at = `${w} ${h} ${document.body.className}`; if (this.runesWhen !== at) { this.runesWhen = at; this.runesBox = $('burst').getBoundingClientRect(); } return this.runesBox; }
  update(game, view, dt) {
    const p = game.player, cam = view.camera, w = this.wide || innerWidth, h = innerHeight, alive = game.giants.filter((t) => !t.dead && !(t.grand && t.buried)); // the big witch doesn't count while nobody can see her
    if (this.last.hearts !== game.hearts) { this.last.hearts = game.hearts; [...$('hearts').children].forEach((e, i) => { const gone = i >= game.hearts; if (gone && !e.classList.contains('lost') && !this.effects.calm) shatter(e); e.classList.toggle('lost', gone); e.classList.toggle('new', i === game.hearts - 1); }); }
    this.text('time', clock(game.over ? game.over.time : game.time)); this.cls('hud', 'dead', !!game.over || !!p.frozen && !p.iced); this.cls('hud', 'ready', !!this.lesson && p.primed); this.text('giants', String(alive.length)); this.text('kills', String(game.kills)); this.text('score', game.score.toLocaleString('en-US'));
    const left = p.tank / BURST.cost; for (const [i, r] of this.stones.entries()) { const f = clamp01(left - i + 0.01); r.style.setProperty('--full', f); const look = runeLook(p, i); for (const [k, name] of [['out', 'blown'], ['back', 'pulled']]) { r.classList.toggle(name, look[k] !== null); if (look[k] !== null) r.style.setProperty('--at', (-look[k]).toFixed(3)); } r.classList.toggle('on', look.lit); } this.cls('burst', 'low', p.tank < BURST.cost - 0.01);
    this.effects.update(p.speed, dt, !game.over && !p.grabbed); if (view?.look) view.look.pop = this.effects.pop; $('cutword').classList.toggle('off', this.effects.aside(!!p.primed));
    cam.updateMatrixWorld();
    this.aiming(game, p, cam, w, h, dt);
    this.cls('low', 'on', game.hearts === 1 && !game.over); this.coming(alive, p, cam, w, h, game);
    this.finder(alive, p, cam, w, h, game); const held = !!p.grabbed && !p.grabbed.chop; this.cls('grip', 'on', held || p.iced); if (held || p.iced) { this.cls('grip', 'ice', p.iced); $('grip').style.setProperty('--struggle', (p.iced ? p.frozen.k : game.struggle).toFixed(3)); }
    if (this.lesson) { this.lessonLine(); this.lessonKeys(); }
  }
  // A small star of ice with a red chevron outside it for every spell on its way that you can't see, well out from the crosshair, on the side it comes from. Straight behind you is straight down. Once the spell is on the screen there's nothing.
  // The valkyrie's charge has the same mark, with a spear point instead of the star, from her cry till it's over.
  // Mike: "I think we only need the warning thing when something is off screen", and the first one "takes up a lot of space... get rid of the red octagon around it and make the red chevron smaller".
  coming(alive, p, cam, w, h, game) {
    const box = $('coming'), marks = this.chevrons ||= new Map(), near = (at) => 1 - clamp01((at.distanceTo(p.pos) - INCOMING.near) / (INCOMING.far - INCOMING.near)), all = new Map(); // what's on its way and out of view: one mark for every star, or one for the witch or valkyrie herself
    const on = (t) => (t.threat ? [[t, t.threat]] : BEHIND.on && (t.stage === 'gather' || t.stage === 'throw') && !t.coming ? [[t, t.held]] /* one growing in her hand behind you */ : t.coming ? t.stars.filter((s) => !s.back && Witch.due(s, p) < (marks.has(s) ? 6 : 4)).map((s) => [s, s.pos]) /* not one that missed you and is flying off */ : []);
    if (!game.over && !p.frozen && !p.grabbed) for (const t of alive) for (const [id, at] of on(t)) { if (!inView(this.v.copy(at).project(cam), marks.get(id)?.seen)) all.set(id, { t, at }); else if (marks.has(id)) marks.get(id).seen = true; }
    const lump = !game.over && !p.frozen && !p.grabbed && ballAt(game); if (lump) { if (!inView(this.v.copy(lump).project(cam), marks.get('ball')?.seen)) all.set('ball', { t: game.ball ? game.ball.by : game.scooped.t, at: lump }); else if (marks.has('ball')) marks.get('ball').seen = true; } // the ice ball, from his hand till it's past her, whether he's still alive or not
    // The two that get to her first are marked at full strength, and the rest smaller and fainter, so a crowd doesn't bury the one to answer now.
    const soon = ({ t, at }, id) => (id === 'ball' ? Math.min(3, ballDue(game)) : id !== t ? Witch.due(id, p) : t.rides ? at.distanceTo(p.pos) / RIDE.close : t.shards?.length || t.tinged ? shardDue(t, p) : 1.5 + t.left), first = [...all].map(([id, o]) => [id, o, Math.min(99, soon(o, id)) - (marks.get(id)?.leads ? 0.25 : 0)]).sort((a, b) => a[2] - b[2]), now = ({ t }, id) => !!(id === 'ball' ? game.ballReady : id !== t ? id.ready : t.rides ? t.ready : t.tinged || t.shards?.length && comes(t, p)?.told);
    all.clear(); for (const [id, o] of first) { all.set(id, o); o.leads = all.size <= 2; if (id !== o.t && !marks.has(id) && marks.has(o.t) && !all.has(o.t)) { marks.set(id, marks.get(o.t)); marks.delete(o.t); } /* her throw keeps the mark that was on her hand */ }
    const big = w >= 1800 && h >= 1100 ? 1.5 : clamp(Math.min(w, h) / 700, 0.75, 1), R = Math.min(w, h) * INCOMING.ring, tall = w <= 760 && h > w, set = [];
    const dt = clamp(game.time - (this.cameAt ?? game.time), 0, 0.1); this.cameAt = game.time; for (const [id, m] of marks) if (!all.has(id)) { m.shown -= dt / 0.06; if (m.shown <= 0) { m.e.remove(); marks.delete(id); } else m.e.style.opacity = m.shown; }
    const walls = !all.size ? [] : [...(thumbs() ? this.thumbs(w, h) : []), this.runesAt(w, h), this.statsAt(w, h), ...($('hint').classList.contains('on') ? [$('hint').getBoundingClientRect()] : []), ...this.wordsAt()].filter((r) => r.width); // what it never sits on: buttons, runes, counts, tips, a kill's name and what it paid
    const her = !all.size ? [] : [[0.75, 0.42], [0.2, 0.42], [-0.45, 0.4]].map(([up, r]) => { const q = this.v.copy(p.pos), far = Math.max(1, q.distanceTo(cam.position)); q.y += up; q.project(cam); return q.z < 1 ? [q.x * w / 2, -q.y * h / 2, r * h / 2 / Math.tan(cam.fov * Math.PI / 360) / far] : null; }).filter(Boolean); // nor on her head and chest
    const arrow = $('finder').classList.contains('on') && this.found && ![...all.values()].some((o) => o.t === this.found.t) && this.found; if (arrow && all.size) her.push([arrow.x, arrow.y, 20 * Math.max(1, big)]); // nor on the arrow to the nearest giant
    for (const [id, o] of all) {
      const { t, at: where } = o;
      let m = marks.get(id); if (!m) { marks.set(id, m = { t, shown: 0, turn: null, e: document.createElement('div'), a: null, beat: 0, age: 0, dim: 0, lit: -9 }); m.e.className = 'warn'; m.e.innerHTML = '<canvas></canvas><canvas></canvas><i></i>'; whenDrawn((P) => { put(m.e.firstChild, P.warn.chevron); put(m.e.children[1], id === 'ball' ? P.warn.ball : t.rides ? P.warn.spear : t.magic?.shoots ? P.warn.shards : P.warn.star); }); box.append(m.e); }
      m.seen = false; const at = m.a = around(this.v.copy(where).applyMatrix4(cam.matrixWorldInverse), m.a), close = near(where), full = (0.72 + 0.2 * close) * big * (o.leads ? 1 : 0.62), told = now(o, id); m.leads = o.leads; m.dim += ((o.leads ? 0 : 1) - m.dim) * (1 - Math.exp(-dt * 10)); if (told && !m.told) m.lit = m.age; m.told = told; /* the ting: it flashes white, as the star does where you can see it */ let S = full * 1.1, x = Math.sin(at) * R, y = -Math.cos(at) * R;
      const edge = { l: 6 - w / 2, r: w / 2 - 6, t: (thumbs() ? (tall ? 122 : 46) : 6) - h / 2, b: (thumbs() && w <= 760 ? Math.min(...this.thumbs(w, h).map((r) => r.top)) - h / 2 : h / 2) - 6 }, rounds = [...set, ...her, [0, 0, 26 * Math.max(1, big)]], sn = Math.sin(at), cs = Math.cos(at);
      const free = (x, y, side) => { if (side && x * sn - y * cs < 0) return false; const pts = [[0, -68], [33, -46], [33, -27], [-33, -27], [-33, -46], [0, 33], [33, 0], [-33, 0]].map(([p, q]) => [x + (p * cs - q * sn) * S, y + (p * sn + q * cs) * S]), discs = [[x, y, 34 * S], [x + sn * 44 * S, y - cs * 44 * S, 34 * S]]; return pts.every(([u, v]) => u >= edge.l && u <= edge.r && v >= edge.t && v <= edge.b) && discs.every(([u, v, r]) => rounds.every(([a, b, c]) => Math.hypot(u - a, v - b) >= r + c) && walls.every((q) => Math.hypot(u - clamp(u, q.left - w / 2, q.right - w / 2), v - clamp(v, q.top - h / 2, q.bottom - h / 2)) >= r)); };
      const look = (side) => { if (free(x, y, side)) return [0, 0]; if (m.off && free(x + m.off[0], y + m.off[1], side)) return m.off; for (let d = 10; d < Math.max(w, h) / 2; d += 10) for (let i = 0; i < 24; i++) { const a = (i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI / 12, o = [Math.sin(a) * d, -Math.cos(a) * d]; if (free(x + o[0], y + o[1], side)) return o; } return null; };
      let off = null, fit = 1; for (const [tight, side] of [[1, true], [0.8, true], [0.8, false], [0.6, false]]) { S = full * 1.1 * (fit = tight); off = look(side); if (off) break; } m.off = off; // the nearest free place on the spell's side, upward first, and smaller where there's little room
      if (off) { x += off[0]; y += off[1]; } else { x = clamp(x, edge.l + 70 * S, edge.r - 70 * S); y = clamp(y, edge.t + 70 * S, edge.b - 70 * S); } set.push([x, y, 40 * S], [x + sn * 44 * S, y - cs * 44 * S, 36 * S]); // two at once stay apart
      if (m.turn === null) Object.assign(m, { x, y, turn: at, size: full * fit }); const k = 1 - Math.exp(-dt * 22); m.size += (full * fit - m.size) * (1 - Math.exp(-dt * 14)); m.x += (x - m.x) * k; m.y += (y - m.y) * k; m.turn += Math.atan2(Math.sin(at - m.turn), Math.cos(at - m.turn)) * k; m.shown = Math.min(1, m.shown + dt / 0.12); // it slides from one place to the other
      m.age += dt; m.beat += dt * (1.8 + 2.2 * close); const calm = this.effects.calm, beat = calm ? 0 : 0.5 - 0.5 * Math.cos(m.beat * Math.PI * 2), pop = calm ? 0 : 0.5 * Math.max(0, 1 - m.age / 0.2) ** 2; // it beats faster the closer the spell is
      const lit = clamp01(1 - (m.age - m.lit) / 0.45); m.e.lastChild.style.opacity = lit.toFixed(2); m.e.style.opacity = (m.shown * (1 - 0.5 * m.dim)).toFixed(2); m.e.style.transform = `translate(${(w / 2 + m.x).toFixed(1)}px,${(h / 2 + m.y).toFixed(1)}px) scale(${(m.size * (1 + 0.1 * beat + pop + (calm ? 0 : 0.35 * lit * lit))).toFixed(3)})`; m.e.firstChild.style.transform = `rotate(${m.turn.toFixed(3)}rad)`; m.e.classList.add('on');
    }
  }
  // Points to the closest giant: above its head from a distance, at the edge of the screen when it's out of view.
  // Over one that has just noticed you, or was called by a warrior's roar, it's an exclamation point for a second. Mike: "when a giant is alerted to you, there should be an exclamation point over his head".
  finder(alive, p, cam, w, h, game) {
    const e = $('finder'), W = this.warned, warned = W && !W.giant.dead && game.time - W.at < 1.2 && game.time >= W.at ? W.giant : null; this.cls('finder', 'alert', !!warned); let best = null, bd = 1e9; for (const t of alive) { const d = t.pos.distanceTo(p.pos); if (d < bd) { bd = d; best = t; } }
    this.text('nearest', best ? `${Math.round(best.point('neckSpot').distanceTo(p.pos))} m` : '–'); const raiser = alive.filter((t) => t.raising > 0 || t.magic?.raises && (t.own.length || t.down.length)).reduce((a, t) => (!a || t.pos.distanceTo(p.pos) < a.pos.distanceTo(p.pos) ? t : a), null); if (raiser) { best = raiser; bd = best.pos.distanceTo(p.pos); } /* a queen of the dead for as long as anybody is hers: that's who to stop */ if (warned) { best = warned; bd = best.pos.distanceTo(p.pos); } if (!best || game && !game.over && ballAt(game) && (game.ball ? game.ball.by : game.scooped?.t) === best /* the ball is what to look at, and the arrow would sit on it */ || this.chevrons?.get('ball')?.t === best || !warned && [...this.chevrons?.values() || []].some((m) => m.t === best) || p.grabbed || p.frozen || p.stun || game.over || this.lesson && !this.lesson.step.giant) { e.classList.remove('on'); return; }
    const v = this.v.copy(best.pos).setY(best.perched ? best.joints.eyes.y + (best.grand ? 8 : 3.4) : best.beast ? best.joints.head.y + 2.6 : 17.5 * (best.size || 1)).applyMatrix4(cam.matrixWorldInverse), behind = v.z > 0; v.applyMatrix4(cam.projectionMatrix); let x = v.x, y = v.y; if (behind) { x = -x; y = -Math.abs(y) - 0.2; }
    const m = Math.max(Math.abs(x) / Math.min(0.93, 1 - 52 / w), Math.abs(y) / 0.86), off = behind || m > 1; e.classList.toggle('edge', off); if (off) { x /= m || 1; y /= m || 1; }
    const seen = bd < 32 && ['headTop', 'chest', 'pelvis', 'kneeL', 'kneeR', 'ankleL', 'ankleR'].some((k) => { const q = V().copy(best.joints[k]).applyMatrix4(cam.matrixWorldInverse); if (q.z > 0) return false; q.applyMatrix4(cam.projectionMatrix); return Math.abs(q.x) < 1 && Math.abs(q.y) < 1; });
    if (!warned && seen || !off && holding(best)) { /* nor over the star on the ice in his hands */ e.classList.remove('on'); return; }
    if (thumbs() && (1 - Math.abs(x)) * w / 2 < 200) y = Math.max(y, 1 - 2 * (h - 225) / h); // above the on-screen buttons
    const low = 1 - 2 * (h - 120) / h, high = 1 - 2 * 200 / h, foot = this.runesAt(w, h); if (y < low && Math.abs(x) * w < 330) y = low; if (!thumbs() && Math.abs(x) * w < foot.width + 40) y = Math.max(y, 1 - 2 * (foot.top - 20) / h); if (y > high && (this.lesson || Math.abs(x) * w > w - 480)) y = high; // clear of the panels
    const room = 42 * (w >= 1800 && h >= 1100 ? 1.4 : 1); if (Math.abs(x) * w / 2 < room && Math.abs(y) * h / 2 < room) y = (y < 0 && !best.perched ? -1 : 1) * room * 2 / h; // never on top of the crosshair and hook marks
    if (warned) { const at = (x + 1) * w / 2, under = ['hint', 'shout', 'burst'].filter((k) => k === 'burst' ? thumbs() : $(k).classList.contains('on')).map((k) => $(k === 'shout' ? 'shout' : k).getBoundingClientRect()).filter((b) => b.top < h / 2 && b.left < at + 20 && b.right > at - 20); y = Math.min(y, 1 - 2 * Math.max(62, ...under.map((b) => b.bottom + 48)) / h); } // all of it on the screen, and under whatever is written there
    this.found = { t: best, x: x * w / 2, y: -y * h / 2 }; const turn = off ? Math.atan2(x * w, y * h) + Math.PI : 0; e.style.setProperty('--turn', `${-turn}rad`); e.style.transform = `translate(${((x + 1) * w / 2).toFixed(1)}px,${((1 - y) * h / 2).toFixed(1)}px) rotate(${turn}rad)`; e.classList.add('on');
  }
}
