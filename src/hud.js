// Everything drawn flat over the game: crosshair and hook marks, readouts, messages and hints.
import { RUNES, runeLook } from './runes.js';
import { V, clamp, clamp01 } from './math.js';
import { BURST, SCORE, RUSH } from './config.js';
import { cutsNow, REACH } from './game.js';
import { closestOnSegment } from './world.js';
import { Effects, WORDS, SMALL, multi } from './effects.js';
import { overCross } from './marks.js';
import { SLIPS, BUTTONS } from './tutorial.js';
import { keyName, onKeys } from './keys.js';

const $ = (id) => document.getElementById(id);
const clock = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const K = (id) => `<kbd>${keyName(id).replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'))}</kbd>`;
const HINTS = [
  { id: 'run', text: () => `Hold ${K('forward')} to run off the wall` },
  { id: 'hook', text: () => `When a green mark shows, hold ${K('hook')} to shoot your hook there` },
  { id: 'stop', text: () => `While hooked, hold ${K('stop')} to stop reeling and swing` },
  { id: 'slash', text: () => `Reel in, holding ${K('slash')} until your axes glow, and let go when the ring on the neck turns red` },
];
// The same, by thumb.
const thumbs = () => document.body.classList.contains('touch'), byFinger = () => document.body.classList.contains('hold-hook'); // whether the hook stays only while a finger is on it
const BY_THUMB = {
  run: 'Hold the up arrow to run off the wall',
  hook: 'Drag to look around. When a green mark shows, tap Hook to shoot a hook there',
  stop: 'Tap Hook again to swing on, or tap Slice to let go',
  jump: 'Tap Jump to jump. In the air it says Up, and bursts you up',
  burst: 'Tap Up in the air to burst up',
  slash: 'Fly at its neck. Hold Slice until your axes glow, then let go when the ring turns red',
};
// Where the hook stays only while your finger is on it.
const HELD = {
  hook: 'Drag to look around. When a green mark shows, hold Hook to hang on to it',
  stop: 'Let go of Hook to fly on',
  slash: 'Fly at its neck holding Slice until your axes glow, then let go when the ring turns red',
};
export { clock };

// Each bonus worth naming.
const BONUS = { dash: 'Burst', jump: 'Focus Jump', followup: 'Focus Follow-Up', far: 'Long Shot', air: 'Pure Airtime', flown: 'Airtime', frenzy: 'Frenzied', speed: 'Speed', kept: 'Speed Kept', super: 'Supercharged', front: 'Head-On' };
const RANKS = ['killed', 'melted', 'iced', 'shattered']; // from the lamest up
// The speed one says how fast it was, in m/s, the same number that's scored.
export const bonusLines = (b = {}, speed = 0) => Object.entries(b).map(([k, v]) => [k === 'speed' && speed ? `Speed ${Math.round(speed)} m/s` : BONUS[k], Math.round(v / 10) * 10, k]).filter(([, v, k]) => v >= (k === 'front' ? SCORE.front.named : SCORE.show)).map(([name, v]) => [name, v]).sort((a, b) => b[1] - a[1]); // the biggest first, since a small screen only has room for two rows
// Hanging still on a giant with its neck out of reach.
export function stuckOn(p) { const h = p.hooks.find((k) => k.state === 'attached' && k.giant && !k.giant.dead); return !!h && !p.grounded && !p.grabbed && p.speed < 3 && h.giant.point('neckSpot', p.pos).distanceTo(p.pos) > REACH.neckSpot + 0.5 && h.giant.capsules().some((c) => closestOnSegment(p.pos, c.a, c.b).distanceTo(p.pos) < c.r + 3); }
// What a kill is called, the way the report says it: Shattered, Triple Kill.
export const killName = ({ rank, times, frenzy }) => [WORDS[frenzy && rank !== 'shattered' ? 'chilled' : rank], multi(times)].filter(Boolean).join(', ');
// One of the stones over the bottom of the screen, like the ones on her belt.
const stone = (lines) => { const edge = 'M-10-24H10L24-10V10L10 24H-10L-24 10V-10Z', sign = `<path class="sign" d="${lines.map((l) => 'M' + l.map(([x, y]) => `${(x * 13).toFixed(1)} ${(-y * 13).toFixed(1)}`).join('L')).join('')}"/>`; return `<i class="rune"><svg viewBox="-30 -30 60 60"><path class="rim" d="${edge}"/><path class="well" d="${edge}"/>${sign}</svg><svg class="lit" viewBox="-30 -30 60 60">${sign}</svg></i>`; };
export class Hud {
  constructor(remember = true) { $('gauge').firstChild.textContent = RUSH.name; for (const [side, from] of [['beforebegin', 0], ['afterend', BURST.runes / 2]]) $('gauge').insertAdjacentHTML(side, RUNES.slice(from, from + BURST.runes / 2).map(stone).join('')); /* half of them on each side of the circle */ this.stones = [...document.querySelectorAll('#burst .rune')]; this.effects = new Effects(); $('shout').onanimationend = () => { if (!$('shout').classList.contains('held')) $('shout').className = ''; }; this.remember = remember; try { this.killed = +localStorage.getItem('jotunheim.killed') || 0; } catch { /* private mode */ } this.quiet = !remember; try { this.slams = this.quiet ? 3 : +localStorage.getItem('jotunheim.slams') || 0; this.taught = +localStorage.getItem('jotunheim.kills') || 0; this.rushed = +localStorage.getItem('jotunheim.rushed') || 0; } catch { this.slams = this.taught = 0; } this.last = {}; this.hint = 0; this.reeled = this.ready = 0; try { this.hint = +localStorage.getItem('jotunheim.hint') || 0; this.jumped = +localStorage.getItem('jotunheim.jumped') || 0; } catch { /* private mode */ } if (this.quiet) this.hint = HINTS.length; try { $('burst').classList.toggle('known', !!localStorage.getItem('jotunheim.burst')); $('gauge').classList.toggle('known', !!this.focused); } catch { /* private mode */ } this.marks = [$('mark')]; this.v = V(); onKeys(() => { this.last.hint = this.shown = null; }); new MutationObserver(() => { if (this.byThumb !== thumbs()) { this.byThumb = thumbs(); this.last.hint = this.shown = null; } }).observe(document.body, { attributes: true, attributeFilter: ['class'] }); }
  text(id, v) { if (this.last[id] !== v) { this.last[id] = v; $(id).textContent = v; } }
  cls(id, name, on) { const k = id + name; if (this.last[k] !== on) { this.last[k] = on; $(id).classList.toggle(name, on); } }
  reset() { this.effects.reset(); $('shout').className = ''; $('note').className = ''; $('tip').className = ''; this.reeled = 0; }
  shout(big, small, kind) { this.effects.clear(); const e = $('shout'); e.innerHTML = ''; if (big) { const b = document.createElement('b'); b.textContent = big; e.append(b); } if (small) { const s = document.createElement('span'); s.textContent = small; e.append(s); } e.className = ''; void e.offsetWidth; e.className = 'on ' + kind; }
  tip(t, time = 1.8) { const e = $('tip'); e.textContent = ''; for (const part of [t].flat()) { if (!part.key) { e.append(part); continue; } const k = document.createElement('kbd'); k.textContent = part.key; e.append(k); }  e.style.animationDuration = `${time}s`; e.className = ''; void e.offsetWidth; e.className = 'on'; $('hint').classList.add('covered'); clearTimeout(this.tipTimer); this.tipTimer = setTimeout(() => $('hint').classList.remove('covered'), time * 1000); }
  note(t) { const e = $('note'); e.textContent = t; e.className = ''; void e.offsetWidth; e.className = 'on'; }
  flash(id, name = 'flash') { const e = $(id); e.classList.remove('flash', name); void e.getBoundingClientRect(); e.classList.add(name); }
  react(e, game) {
    const cut = e.again ? null : SMALL[e.type === 'knee' && e.giant?.downAs ? 'sit' : e.type]; if (cut && this.report && this.effects.killUp) { if (e.points) this.effects.also(WORDS[e.type], e.points); } /* a kill's words stay up, and a smaller cut only adds its line to them */ else if (cut || e.type === 'kill') { $('shout').className = ''; if (cut) this.report = null; if (cut) this.effects.hit(e.type, 'cut', e.points ? `${cut}  +${e.points}` : cut); else this.reportKill(e); } else if (e.type === 'escape' && !e.dropped) this.shout('You Broke Free', '', 'fine'); else if (e.type === 'grabbed') this.shout('Grabbed', '', 'bad'); else if (e.type === 'stun') this.shout('You’re Stunned', '', 'bad held'); else if (e.type === 'up') { if ($('shout').classList.contains('held')) $('shout').className = ''; } else if (e.type === 'dead') this.shout('Eaten', '', 'bad');
    else if (e.type === 'slamlate') { if (!this.lesson && this.slams < 3) { this.slams = e.used ? 3 : this.slams + 1; this.keep('slams', this.slams); if (!e.used) this.tip(thumbs() ? 'Jump sooner, while the blue ghost shows, for a Focus Jump' : `Press ${keyName('jump')} sooner, while the blue ghost shows, for a Focus Jump`, 3.5); } } // said once the chance is gone, for the next time
    else if (e.type === 'nohook') this.flash('mark'); else if (e.type === 'noburst') { this.flash('burst'); } else if (e.type === 'norush') this.flash('gauge'); else if (e.type === 'berserk' && !this.quiet && !this.rushed) { this.rushed = 1; this.keep('rushed', 1); }
    if (e.type === 'burst' && e.key === 'up' && !this.quiet) { $('burst').classList.add('known'); try { localStorage.setItem('jotunheim.burst', 1); } catch { /* private mode */ } } // its keys show until you've used it
    if (this.lesson) return;
    if (e.type === 'kill' && !this.quiet && this.taught < 6) { this.taught = e.super ? 9 : this.taught + 1; this.keep('kills', this.taught); if (this.taught === 6) setTimeout(() => this.tip(`Hold ${thumbs() ? 'Slice' : keyName('slash')} longer with no hook out to supercharge it`, 4), 2600); } // on the sixth kill, unless they've found it
    if (e.type === 'release' && this.hint === 2 && thumbs()) this.nextHint();
    if (e.type === 'jump' && thumbs() && !this.jumped) { this.jumped = 1; if (this.remember) try { localStorage.setItem('jotunheim.jumped', 1); } catch { /* private mode */ } }
    if (e.type === 'attach' && this.hint === 1 && e.point.distanceTo(game.player.pos) > 3) this.nextHint(); if (e.type === 'slash' && this.hint === 3 && this.last.hint === 'slash') this.nextHint();
  }
  // Kills in one swing share a report: the best word, what each one paid, and their bonuses added up.
  reportKill(e) {
    const r = this.report = e.more && this.report || { gains: [], paid: 0, bonuses: {}, top: e, great: false, speed: 0, best: false, fast: false, long: false }; r.gains.push(`+${e.points.toLocaleString('en-US')}`); r.paid += e.points; r.great ||= e.great; r.speed = Math.max(r.speed, e.speed); r.best ||= e.best; r.fast ||= e.fast; r.long ||= e.long; for (const [k, v] of Object.entries(e.bonuses || {})) r.bonuses[k] = (r.bonuses[k] || 0) + v;
    if (RANKS.indexOf(e.rank) > RANKS.indexOf(r.top.rank)) r.top = e; const { rank, frenzy } = r.top;
    const chilled = frenzy && rank !== 'shattered', paid = thumbs() && r.gains.length > 2 ? `+${r.paid.toLocaleString('en-US')}` : r.gains.join('\u2003');
    this.effects.hit(chilled ? 'chilled' : rank, rank, chilled ? `${SMALL.chilled}\u2003${paid}` : paid, e.streak, r.great, [...(r.top.light ? [['Not Fully Charged']] : []), ...(r.best ? [['New Best Kill']] : []), ...(r.fast ? [['New Fastest Kill']] : []), ...(r.long ? [['New Longest Streak']] : []), ...bonusLines(r.bonuses, r.speed)]);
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
  update(game, view, dt) {
    const p = game.player, cam = view.camera, w = this.wide || innerWidth, h = innerHeight, alive = game.giants.filter((t) => !t.dead);
    this.text('time', clock(game.over ? game.over.time : game.time)); this.cls('hud', 'dead', !!game.over); this.cls('hud', 'ready', !!this.lesson && p.primed); this.text('giants', String(alive.length)); this.text('kills', String(game.kills)); this.text('score', game.score.toLocaleString('en-US'));
    const left = p.tank / BURST.cost; for (const [i, r] of this.stones.entries()) { const f = clamp01(left - i + 0.01); r.style.setProperty('--full', f); const look = runeLook(p, i); for (const [k, name] of [['out', 'blown'], ['back', 'pulled']]) { r.classList.toggle(name, look[k] !== null); if (look[k] !== null) r.style.setProperty('--at', (-look[k]).toFixed(3)); } r.classList.toggle('on', look.lit); } this.cls('burst', 'low', p.tank < BURST.cost - 0.01);
    this.effects.update(p.speed, dt, !game.over && !p.grabbed); $('cutword').classList.toggle('off', this.effects.aside(!!p.primed));
    cam.updateMatrixWorld();
    const goal = game.over || p.grabbed ? null : p.nearestGiant(), neck = goal && goal.part === 'neckSpot' && p.primed && !(p.input && p.input.cutDrops) && goal.point.distanceTo(p.pos) < 14; // about to cut a neck
    // Where the hook would land: a pair of green brackets when it will reach (gold on a giant), small crosses when it won't.
    let under = false; const k = w >= 1800 && h >= 1100 ? 1.4 : 1; // the size step in style.css
    this.marks.forEach((m, i) => {
      const a = p.aim[i], idle = p.hooks[i].state === 'idle' && !neck && !p.grabbed && !p.stun && !game.over, wide = !!a.giant && a.point.distanceTo(a.giant.point('neckSpot')) < 1.3; let on = idle && a.ok; // on a neck the brackets open up around the ring
      if (on && !a.snapped) m.style.transform = `translate(${w / 2}px,${h / 2}px)`; else if (on && (on = this.place(m, a.point, cam, w, h))) under = under || overCross(this.v.x * w / 2, -this.v.y * h / 2, wide, k);
      m.classList.toggle('on', !!on); m.classList.toggle('far', !a.inRange); m.classList.toggle('flesh', !!a.giant); m.classList.toggle('wide', wide);
    });
    this.cls('cross', 'under', under);
    // The ring on the neck is red while letting go would cut. Heels and eyes only show while your axes are ready.
    let near = game.over || p.grabbed || p.attacking ? null : p.nearestGiant(); if (near && !p.primed && this.lesson && this.lesson.step.id === 'legs') { const [part, point] = ['calfL', 'calfR'].map((c) => [c, near.giant.point(c, p.pos)]).reduce((m, c) => (c[1].distanceTo(p.pos) < m[1].distanceTo(p.pos) ? c : m)); near = { ...near, part, point }; } else if (near && near.part !== 'neckSpot' && !p.primed) near = { ...near, part: 'neckSpot', point: near.giant.point('neckSpot', p.pos) }; const knee = near && near.part !== 'neckSpot';
    const spot = near && near.point, show = near && !game.city.world.blocked(cam.position, spot) && this.place($('neckSpot'), spot, cam, w, h); this.cls('neckSpot', 'on', !!show); if (show) { this.cls('neckSpot', 'knee', !!knee); this.cls('neckSpot', 'no-r', !knee && p.primed && !p.charged); } if (show) { this.cls('neckSpot', 'fast', true); this.cls('neckSpot', 'now', !p.attacking && cutsNow(near, p)); }
    const { left: full, on } = game.rush; $('gauge').style.setProperty('--left', full.toFixed(3)); this.text('gaugeAt', on ? `${Math.ceil(full * RUSH.time)}` : full >= 1 ? '' : `${Math.floor(full * 100)}`); this.cls('gauge', 'on', on); this.cls('gauge', 'full', !on && full >= 1); this.cls('burst', 'endless', on); this.cls('tint', 'on', on);
    this.finder(alive, p, cam, w, h, game); this.cls('grip', 'on', !!p.grabbed && !p.grabbed.chop); if (p.grabbed) $('grip').style.setProperty('--struggle', game.struggle.toFixed(3));
    if (this.lesson) { this.lessonLine(); this.lessonKeys(); return; }
    if (this.rushed || this.quiet || p.grabbed || game.over || game.rush.on || game.rush.left < 1) this.ready = 0; else if ((this.ready += dt) > 2.4) { this.ready = -20; this.tip([...(thumbs() ? [`Tap ${RUSH.name}`] : ['Press ', { key: keyName('rush') }]), ` for ${RUSH.time} seconds of infinite runes and Supercharged slashes`], 5); } // once the kill's words have been up a while, and again now and then until they've used it
    if (game.kills && !this.killed) { this.killed = 1; if (this.remember) try { localStorage.setItem('jotunheim.killed', 1); } catch { /* private mode */ } }
    this.hung = !this.killed && !game.over && stuckOn(p) ? (this.hung || 0) + dt : Math.min(0, this.hung || 0); if (this.hung > 1.5) { this.hung = -6; this.tip('Only the neck kills it. Let go and swing at its neck.'); }
    if (p.hooked && !p.grounded && p.input && p.input.stop) { this.reeled += dt; if (this.hint === 2 && this.reeled > 0.6) this.nextHint(); }
    if (this.hint === 0 && p.pos.y < 49) this.nextHint();
    const reach = p.aim.some((a) => a.ok && a.inRange), ok = [true, !p.hooked && !p.grounded || reach && !p.hooked, p.hooked && p.speed > 2, !p.grounded && alive.length > 0][this.hint];
    const hint = HINTS[this.hint], spare = thumbs() && this.hint > 2 && !this.quiet && !p.grounded && !p.primed && !p.nearestGiant(); // nothing to cut, so there's time for the finer points, until you've done each once
    this.tethered = p.hooked && !p.grounded && !p.primed && p.hooks.some((h) => h.state === 'attached' && h.giant) ? (this.tethered || 0) + dt : 0; const stuck = thumbs() && !this.quiet && this.tethered > 3; // dangling from a giant, so the way off it shows again
    const more = stuck ? 'stop' : thumbs() && !this.jumped && !this.quiet && p.grounded && this.hint > 0 && !p.primed ? 'jump' : !spare ? '' : !p.hooked && p.tank >= BURST.cost && !$('burst').classList.contains('known') && !p.wouldJump ? 'burst' : '';
    const want = game.over || p.grabbed ? '' : more || (hint && ok ? hint.id : ''); if (this.last.hint !== want) { this.last.hint = want; if (want) $('hint').innerHTML = thumbs() ? byFinger() && HELD[want] || BY_THUMB[want] : hint.text(); $('hint').classList.toggle('on', !!want); }
  }
  // Points to the closest giant: above its head from a distance, at the edge of the screen when it's out of view.
  finder(alive, p, cam, w, h, game) {
    const e = $('finder'); let best = null, bd = 1e9; for (const t of alive) { const d = t.pos.distanceTo(p.pos); if (d < bd) { bd = d; best = t; } }
    this.text('nearest', best ? `${Math.round(best.point('neckSpot').distanceTo(p.pos))} m` : '–'); if (!best || p.grabbed || game.over || this.lesson && !this.lesson.step.giant) { e.classList.remove('on'); return; }
    const v = this.v.copy(best.pos).setY(17.5).applyMatrix4(cam.matrixWorldInverse), behind = v.z > 0; v.applyMatrix4(cam.projectionMatrix); let x = v.x, y = v.y; if (behind) { x = -x; y = -Math.abs(y) - 0.2; }
    const m = Math.max(Math.abs(x) / Math.min(0.93, 1 - 52 / w), Math.abs(y) / 0.86), off = behind || m > 1; e.classList.toggle('edge', off); if (off) { x /= m || 1; y /= m || 1; }
    const seen = bd < 32 && ['headTop', 'chest', 'pelvis', 'kneeL', 'kneeR', 'ankleL', 'ankleR'].some((k) => { const q = V().copy(best.joints[k]).applyMatrix4(cam.matrixWorldInverse); if (q.z > 0) return false; q.applyMatrix4(cam.projectionMatrix); return Math.abs(q.x) < 1 && Math.abs(q.y) < 1; });
    if (seen) { e.classList.remove('on'); return; }
    if (thumbs() && (1 - Math.abs(x)) * w / 2 < 200) y = Math.max(y, 1 - 2 * (h - 225) / h); // above the on-screen buttons
    const low = 1 - 2 * (h - 120) / h, high = 1 - 2 * 170 / h; if (y < low && Math.abs(x) * w < 330) y = low; if (y > high && (this.lesson || Math.abs(x) * w > w - 480)) y = high; // clear of the panels
    const room = 42 * (w >= 1800 && h >= 1100 ? 1.4 : 1); if (Math.abs(x) * w / 2 < room && Math.abs(y) * h / 2 < room) y = (y < 0 ? -1 : 1) * room * 2 / h; // never on top of the crosshair and hook marks
    e.style.transform = `translate(${((x + 1) * w / 2).toFixed(1)}px,${((1 - y) * h / 2).toFixed(1)}px) rotate(${off ? Math.atan2(x * w, y * h) + Math.PI : 0}rad)`; e.classList.add('on');
  }
}
