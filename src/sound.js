import { GRAND, HEX, RANK, STARE, TETHER } from './config.js';
import { V, lerp } from './math.js';
import { onFoot } from './player.js';
import { RUNE } from './runes.js';
import { BURST } from './config.js';
import { BURN } from './art/fire.js';
import { WOLF } from './wolf-pose.js';
// Sounds are made here from noise and simple tones, except the hooks, the ice and the growls, which layer short real recordings
// (audio/CREDITS.md). If those don't load, the made parts still play.
const CLIPS = ['anvil', 'air', 'blast', 'snap', 'thump', 'line', 'drag', 'clank', 'clonk', 'latch', 'icebite', 'icecrack', 'icesnap', 'icesmash', 'icesmash2', 'icefall', 'icecrunch', 'icedeep', 'bear', 'beast', 'camel', 'chop1', 'chop2', 'treecreak', 'treecrack', 'treecrash', 'shing', 'chopice', 'stepsnow', 'stepwood', 'zap', 'thunderroll', 'battlecry', 'howl', 'snarl', 'axe1', 'axe2', 'wingflap', 'neigh', 'grunt1', 'grunt2', 'horn1', 'horn2', 'bigdrum', 'clang'];
// Which ice cut and which giant's voice play. The sound board has all of them.
const ICE = 'mix', VOICE = 'beast';
// Only a giant that was sliced in two lands with a crash. A melted one sinks and a shattered one is already in pieces.
export const quietFall = (e) => !!(e.heavy && e.giant.dead && (e.giant.shattered || e.giant.rank && e.giant.rank !== 'iced'));
const clampv = (x) => Math.max(0, Math.min(1, x));
// The menus: a dry tick of ice as the hook reaches another item, and the full charge with a hammer hitting an anvil on top as you choose it.
const MENU = {
  move: (s, r) => s.clip('icesnap', { gain: 0.38, rate: 0.62 * r, from: 0.055, low: 5200 }),
  choose: (s, r) => { s.charge(1.9); s.clip('anvil', { gain: 0.95, rate: r }); },
}, MENU_CLIPS = ['icesnap', 'anvil'];
// A clip played slowly slows its sounds: their speed is the clip's to the power of `pitch` (at 0.4 of its speed they run at 0.55, just under an octave down), a tape may be `late` s behind and still take a new sound, `most` it can fall behind, `ahead` how far ahead of now it's wound, `kept` before an old one is thrown away.
const SLOWED = { pitch: 0.65, late: 0.025, most: 1.5, ahead: 0.08, kept: 8 };

const STRUM = 0.045; // seconds between the notes of a strummed chord
// The sounds of something cut, and how they keep apart: at least `least` s and at most `most`, by how far apart they are at `blade` m/s. Nothing is heard more than `late` s after it happened.
const CUTS = ['kill', 'knee', 'evade', 'sever', 'maim', 'armor', 'armorhit', 'helmet', 'ward'], STAGGER = { least: 0.07, most: 0.14, blade: 30, late: 0.45 };
// How many sounds play at once. Past 200 kills there were over 200 parts going at a time, five times the work of a crowd of 30, and the sound could drop out until you paused.
// Once `some` parts sound, a crowd's small noises (QUIETER) wait their turn, and far ones already at half of it; past `most`, so does anything further off than `near` m. Your own sounds and the ones in VITAL always play.
const QUIETER = ['appear', 'fade', 'step', 'burrow', 'grip', 'seated', 'shed', 'raised', 'regrow', 'drop', 'gape', 'icetap', 'pop', 'hexbreak', 'roar', 'flap', 'shardbreak', 'spellbreak', 'getup', 'propup', 'croak', 'treeshakes', 'treelands', 'treebreaks', 'treeslides', 'crumble', 'wardup'];
const VITAL = ['parryready', 'parry', 'hurt', 'kill', 'death', 'dead', 'beam', 'stare', 'lock', 'brew', 'grabbed', 'stun', 'armor', 'horn', 'drumbreak'];
export const ROOM = { some: 70, most: 130, far: 45, near: 110, rings: 3, ring: 1.5 }; // and only `rings` of the witches' comings and goings in `ring` s
// Is the sound still alive? Looked at every `every` s of play. `slow`: its clock has fallen behind by this much; `tries`: how often in a row before it's started again, and then made anew.
export const ALIVE = { every: 1, slow: 0.7, nudge: 2, anew: 4, quiet: 3, most: 5 };
export class Sound {
  constructor(volume = 0.7, small = false) { this.volume = volume; this.small = small; this.ctx = null; this.clips = {}; this.files = typeof fetch === 'function' && typeof window !== 'undefined' ? (small ? MENU_CLIPS.map((n) => [n, `${n}.wav`]) : [...CLIPS.map((n) => [n, `${n}.wav`])]).map(([n, file]) => [n, fetch(new URL(`../audio/${file}`, import.meta.url)).then((q) => (q.ok ? q.arrayBuffer() : null)).catch(() => null)]) : []; }
  start() {
    this.paused = false; this.look = null; if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C(); this.main = c.createGain(); this.main.gain.value = this.volume; const comp = c.createDynamicsCompressor(), top = c.createWaveShaper(), bend = new Float32Array(4097); for (let i = 0; i < 4097; i++) { const x = i / 1024 - 2, a = Math.abs(x); bend[i] = Math.sign(x) * (a < 0.75 ? a : 0.75 + 0.23 * Math.tanh((a - 0.75) / 0.23)); } top.curve = bend; const half = c.createGain(); half.gain.value = 0.5; this.duck = c.createGain(); this.main.connect(this.duck).connect(comp).connect(half).connect(top).connect(c.destination); if (c.createAnalyser) { this.ear = c.createAnalyser(); this.ear.fftSize = 1024; top.connect(this.ear); } this.past = c.createGain(); this.past.gain.value = this.volume; this.past.connect(half); /* slices go past the compressor, which would flatten them */ /* the loudest moments round off instead of clipping, up to twice full */
    this.steady = []; this.tapes = []; this.tape = null; this.rate = 1; this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const decode = () => Promise.all(this.files.map(async ([n, f]) => { if (this.clips[n]) return; const data = await f; if (data) try { this.clips[n] = await c.decodeAudioData(data.slice(0)); } catch { /* the made parts still play */ } }));
    if (this.small) { this.ready = decode(); return; }
    { const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (O) this.pulled = this.backward(O).then((b) => { this.clips.pull = b; }, () => {}); } // the runes' blast, run backward, for one coming back
    const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(this.main); s.start(0, Math.random()); this.steady.push(s); return { b, g }; };
    this.wind = loop('lowpass', 160, 0.6); this.scrape = loop('bandpass', 900, 0.7); // a hand along a wall, or knees through snow
    // Reeling: rushing air over the low rumble of the drum, and a real reel running, which speeds up with you.
    this.blaze = loop('lowpass', 420, 0.5); // her fire, while a run of kills lasts
    this.rush = loop('bandpass', 1500, 0.4); this.drum = loop('lowpass', 210, 0.8);
    this.reel = c.createGain(); this.reel.gain.value = 0; this.reelTone = c.createBiquadFilter(); this.reelTone.type = 'lowpass'; this.reelTone.frequency.value = 3200; this.reelTone.connect(this.reel).connect(this.main);
     // the current in her axes while they're blue
    this.ready = Promise.all([decode(), this.pulled]).then(() => { const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!this.clips.drag) return; const q = this.reelRun = c.createBufferSource(); q.buffer = this.clips.drag; q.loop = true; q.connect(this.reelTone); q.start(); this.steady.push(q); });
    this.cable = [null, null]; this.voices = [];
    // An echo off the houses, for voices and the biggest breaks.
    this.room = c.createGain(); this.room.gain.value = 0.32; const soft = c.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 1500; for (const [d, v] of [[0.17, 1], [0.33, 0.55], [0.52, 0.28]]) { const l = c.createDelay(1), g = c.createGain(); l.delayTime.value = d; g.gain.value = v; this.room.connect(l).connect(g).connect(soft); } soft.connect(this.main);
  }
  setVolume(v) { this.volume = v; if (this.ctx) for (const o of [this.main, this.past]) o.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02); }
  pause() { this.paused = true; if (this.ctx) this.ctx.suspend(); }
  // Sound that dies in a run comes back by itself: first as a pause and back would do it, then with everything made anew. `now`: the real time (s).
  watch(now = performance.now() / 1000) {
    const c = this.ctx, was = this.look; if (this.paused || !c || c.startRendering) { this.look = null; return; }
    if (!was || now - was.now > 3 * ALIVE.every) { this.look = { now, at: c.currentTime, bad: 0, quiet: 0 }; return; } if (now - was.now < ALIVE.every) return;
    let broken = false, silent = false; if (this.ear) { const d = this.heardNow ||= new Float32Array(this.ear.fftSize); this.ear.getFloatTimeDomainData(d); broken = !d.every(Number.isFinite); silent = !broken && d.every((x) => x === 0) && this.sounding() > 9; }
    const slow = c.state !== 'running' || c.currentTime - was.at < ALIVE.slow * (now - was.now); this.look = { now, at: c.currentTime, bad: slow ? was.bad + 1 : 0, quiet: silent ? was.quiet + 1 : 0 };
    if ((broken || this.look.bad >= ALIVE.anew || this.look.quiet >= ALIVE.quiet) && (this.again || 0) < ALIVE.most) this.anew(); else if (this.look.bad >= ALIVE.nudge) { if (c.state === 'running') c.suspend().then(() => { if (!this.paused && this.ctx === c) c.resume(); }); else c.resume(); }
  }
  // All of it built again, on a clock that starts at nought. The recordings are kept.
  anew() {
    const old = this.ctx; this.again = (this.again || 0) + 1; this.ctx = null; try { old.close()?.catch?.(() => {}); } catch { /* it was gone already */ }
    for (const k of ['alarmed', 'groaned', 'killedAt', 'popped', 'sharded', 'shedAt', 'shotAt', 'smashAt', 'tapped', 'cutLast', 'casting', 'menus', 'reelRun', 'ends', 'rings', 'only', 'ear', 'blown']) this[k] = undefined; this.start();
  }
  // Every part that's made is noted here, by when it starts and ends.
  note(from, to) { (this.ends ||= []).push([from, to]); }
  sounding() { const t = this.ctx.currentTime; this.ends = (this.ends || []).filter((e) => e[1] > t); let n = 0; for (const e of this.ends) if (e[0] <= t + 0.05) n++; return n; }
  // Whether there's room for this one.
  fits(e, player) {
    if (VITAL.includes(e.type) || e.who === 'player') return true; const n = this.sounding(), less = QUIETER.includes(e.type), p = e.point || e.giant?.pos, d = p ? p.distanceTo(player.pos) : 0;
    if (less ? n >= (d > ROOM.far ? ROOM.some / 2 : ROOM.some) : n >= ROOM.most && d > ROOM.near) return false; if (e.type !== 'appear' && e.type !== 'fade') return true;
    const t = this.ctx.currentTime; this.rings = (this.rings || []).filter((x) => t - x < ROOM.ring); if (this.rings.length >= ROOM.rings) return false; this.rings.push(t); return true;
  }
  // The old blue charge's sound, on a parry. Mike: "On parry, play the old blue charge sound".
  supercharge() {
    const into = this.hits; this.dip(0.35, 0.06); this.clip('anvil', { gain: 0.75, rate: 1.75, time: 0.3, into }); this.clip('snap', { gain: 0.6, rate: 1.5, from: 0.018, high: 900, into }); this.puff({ from: 6500, to: 9000, time: 0.014, gain: 2.4, q: 0.4, attack: 0.0005, into });
    this.clink({ pitch: 2620, time: 0.6, gain: 0.28 }); this.clink({ pitch: 3930, time: 0.7, gain: 0.24, at: 0.045 }); this.puff({ from: 2600, to: 9000, time: 0.3, gain: 0.9, q: 1.6, attack: 0.02 }); this.tone({ from: 420, to: 170, time: 0.09, gain: 0.7 });
  }
  charge(k = 1) { this.clink({ pitch: 1750, time: 0.55, gain: 0.16 * k }); this.clink({ pitch: 2620, time: 0.5, gain: 0.12 * k, at: 0.05 }); this.puff({ from: 2200, to: 6000, time: 0.32, gain: 0.5 * k, q: 2, attack: 0.05 }); } // a held slash is at its strongest
  // The raven's croak: a low voice broken into rattles, through a throat and an open beak.
  // Everything the game plays goes out over a tape, which runs slow while a clip does: what's on it, sounds that had already started too, comes out longer and lower. Mike: "slow down sounds gamewide".
  // A sound reaching for `out`, `hits` or `echo` gets this by itself. The way it works is a delay that keeps growing, so once a tape is behind, the next sound gets a new one and starts on time.
  // Straight to `main` go the things that don't slow down: the menu.
  get out() { return this.only || this.line('main'); } set out(o) { this.only = o; } // set, it's where all sounds go for now, untaped
  get hits() { return this.line('past'); }
  get echo() { return this.line('room'); }
  line(to) {
    const c = this.ctx, now = c.currentTime; if (!this.tape || this.behind(this.tape, now) > SLOWED.late) { this.tape = { was: 0, from: now, late: 0, end: now, lines: {} }; this.tapes.push(this.tape); this.windOn(this.tape, now); }
    const all = this.tape; if (!all.lines[to]) { const l = all.lines[to] = c.createDelay(SLOWED.most); l.connect(this[to]); if (all.end > now) { l.delayTime.setValueAtTime(this.behind(all, now), now); l.delayTime.linearRampToValueAtTime(all.late, all.end); } } return all.lines[to];
  }
  // How far behind a tape is: from `was` at `from` to `late` at `end`, and it stays there till it's wound on.
  behind(t, now) { return now >= t.end ? t.late : t.was + (t.late - t.was) * (now - t.from) / (t.end - t.from); }
  // Winds a tape on to `ahead` from now. Only ever added to, since taking a ramp back clicks in Chrome.
  windOn(t, now) {
    const to = now + SLOWED.ahead, all = Object.values(t.lines); if (this.rate === 1 || to - t.end < SLOWED.ahead / 6) return; if (t.end < now) { for (const l of all) l.delayTime.setValueAtTime(t.late, now); t.end = now; }
    t.was = this.behind(t, now); t.from = now; const more = (1 - this.rate) * (to - t.end); t.late = Math.min(SLOWED.most - 0.01, t.late + more); t.end = to; for (const l of all) l.delayTime.linearRampToValueAtTime(t.late, to);
  }
  // How fast the tapes run, every frame.
  pace(k) {
    const now = this.ctx?.currentTime, was = this.rate; if (!this.ctx || !this.tapes) return; this.rate = k >= 1 ? 1 : k ** SLOWED.pitch; if (this.rate === 1 && was === 1) { if (this.tapes.length > 1) this.wipe(now); return; }
    for (const t of this.tapes) this.windOn(t, now); if (this.rate !== was) for (const s of this.steady) if (s.detune) s.detune.setTargetAtTime(1200 * Math.log2(this.rate), now, 0.02); // the steady ones only drop in pitch
  }
  // Tapes nothing is left on.
  wipe(now) { this.tapes = this.tapes.filter((t) => { if (t === this.tape || now - t.end < SLOWED.kept) return true; for (const l of Object.values(t.lines)) l.disconnect(); return false; }); }
  // A tick cuts off the tick before it, so running down a list never piles up. Choosing cuts off everything, and isn't cut off by moving on.
  menu(step) {
    const c = this.ctx, t = c.currentTime, g = c.createGain(), was = this.menus ||= {}; for (const k of step === 'move' ? ['move'] : ['move', 'choose']) if (was[k]) was[k].gain.setTargetAtTime(0, t, k === 'move' ? 0.006 : 0.03);
    was[step] = g; g.connect(this.main); this.out = g; try { MENU[step === 'move' ? 'move' : 'choose'](this, 0.96 + 0.08 * Math.random()); } finally { this.out = null; }
  }
  hush() { if (this.ctx) for (const l of [this.wind, this.blaze, this.scrape, this.rush, this.drum, { g: this.reel }]) l.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); }
  // A burst of filtered noise that sweeps from one pitch to another.
  puff({ from, to = from, time, gain, q = 1, type = 'bandpass', at = 0, attack = 0.004, into = this.out }) {
    const c = this.ctx, t = c.currentTime + at + (this.late || 0), s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(from, t); b.frequency.exponentialRampToValueAtTime(to, t + time);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(gain * 0.04, t + time); g.gain.linearRampToValueAtTime(0, t + time + 0.04); s.connect(b).connect(g).connect(into); s.start(t, Math.random()); s.stop(t + time + 0.05); this.note(t, t + time);
  }
  // Part of a recording. `low` cuts what's above it, `high` what's below. `into` lets a cable's sound be cut short.
  clip(name, { gain, rate = 1, at = 0, from = 0, time = 9, attack = 0.001, low = 16000, high = 20, bend = 1, hold = false, into = this.out }) {
    const buf = this.clips[name]; if (!buf) return; const c = this.ctx, t = c.currentTime + at + (this.late || 0), len = Math.min(time, (buf.duration - from) / rate), s = c.createBufferSource(), l = c.createBiquadFilter(), h = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; s.playbackRate.setValueAtTime(rate, t); if (bend !== 1) s.playbackRate.linearRampToValueAtTime(rate * bend, t + len); l.type = 'lowpass'; l.frequency.value = low; h.type = 'highpass'; h.frequency.value = high; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.setValueAtTime(gain, t + Math.max(attack, hold ? len - 0.004 : len * 0.35)); g.gain.linearRampToValueAtTime(0.0001, t + len);
    s.connect(l).connect(h).connect(g).connect(into); s.start(t, from); s.stop(t + len + 0.02); this.note(t, t + len);
  }
  // The raven's croak: a low voice broken into rattles, through a throat and an open beak.
  croak(r) {
    const c = this.ctx, t = c.currentTime + 0.03, T = 0.3, g = c.createGain(), chop = c.createGain(), o = c.createOscillator(), l = c.createOscillator(), depth = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(205 * r, t); o.frequency.linearRampToValueAtTime(250 * r, t + 0.07); o.frequency.linearRampToValueAtTime(172 * r, t + T);
    l.type = 'sawtooth'; l.frequency.setValueAtTime(46, t); l.frequency.linearRampToValueAtTime(34, t + T); chop.gain.value = 0.55; depth.gain.value = 0.45; l.connect(depth).connect(chop.gain); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + 0.03); g.gain.setValueAtTime(1, t + T * 0.55); g.gain.exponentialRampToValueAtTime(0.01, t + T); g.gain.linearRampToValueAtTime(0, t + T + 0.03);
    for (const [f, q, k] of [[640, 3, 0.5], [1240, 4, 1.1], [2150, 5, 0.5]]) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f * r; b.Q.value = q; const v = c.createGain(); v.gain.value = k * 0.75; chop.connect(b).connect(v).connect(g); } o.connect(chop); g.connect(this.out); for (const x of [o, l]) { x.start(t); x.stop(t + T + 0.05); }
    this.puff({ from: 1500 * r, to: 1000, time: 0.22, gain: 0.22, q: 1.6, at: 0.03, attack: 0.03 });
  }
  // Another kill in the run, a moment after the cut itself: each one hits harder and lower. It catches fire on the third with a whoosh, and on the fifth a bigger, deeper one.
  chain(n) {
    const k = Math.min(n, 6), at = 0.13, blue = n >= BURN.blue; this.clip('thump', { gain: 0.5 + 0.16 * k, rate: 1.02 - 0.075 * k, at, low: 1400 + 500 * k }); this.clip('icesnap', { gain: 0.25 + 0.07 * k, rate: 1.15 - 0.07 * k, at, time: 0.3 }); this.tone({ from: 150 - 10 * k, to: 58 - 4 * k, time: 0.16 + 0.05 * k, gain: 0.32 + 0.09 * k, at });
    if (n < BURN.orange) return; const first = n === BURN.orange || n === BURN.blue, loud = first ? 1 : 0.6;
    if (!blue) { this.puff({ from: 380, to: 1500, time: 0.5, gain: 1.5 * loud, q: 0.6, at, attack: 0.09 }); this.puff({ from: 240, to: 130, time: 0.6, gain: 1.1 * loud, q: 0.5, type: 'lowpass', at, attack: 0.05 }); return; }
    this.puff({ from: 190, to: 720, time: 0.85, gain: 2 * loud, q: 0.5, at, attack: 0.13 }); this.puff({ from: 230, to: 70, time: 1.1, gain: 2.2 * loud, q: 0.5, type: 'lowpass', at, attack: 0.07 }); this.tone({ from: 66, to: 31, time: 0.9, gain: 0.75 * loud, at: at + 0.03 });
  }
  // Where the cable's own sound goes, off to her right, where the hook is. Kept so the bite can cut it short.
  run(side) { const c = this.ctx, stop = c.createGain(), pan = c.createStereoPanner(); pan.pan.value = 0.35; stop.connect(pan).connect(this.out); this.cable[side || 0] = stop.gain; return stop; }
  // The shot: a snap and a push of compressed air at once, then a long airy tail while the cable runs out.
  shoot(side, r) {
    const now = this.ctx.currentTime, loud = 1.36 * (now - (this.shotAt ?? -9) < 0.06 ? 0.5 : 1), into = this.run(side), c = (name, o) => this.clip(name, { ...o, gain: o.gain * loud }); this.shotAt = now; // when both hooks fire at once the second is half as loud
    c('snap', { gain: 0.5, rate: 0.9 * r, from: 0.01 }); c('thump', { gain: 1, rate: 0.9 * r, from: 0.005 }); c('air', { gain: 1, rate: 0.85 * r, from: 0.1 }); c('blast', { gain: 0.3, rate: 0.62 * r, from: 0.03, low: 5200 });
    c('air', { gain: 0.3, rate: 0.55 * r, at: 0.1, attack: 0.08, into }); this.puff({ from: 420, to: 160, time: 0.28, gain: 1.4, q: 0.5, type: 'lowpass', attack: 0.002 });    c('latch', { gain: 0.55, rate: 1.6 * r, from: 0.104, time: 0.085, high: 900 }); // from just before its click: it has a tenth of a second of quiet first, and a second click after
  }
  // Her axe's blades sliding over each other. Opening (1) is part of the throw: two clicks so close they're one, right as it fires. Closing (-1) is one click, as they shut. More clicks than that sounded like an insect.
  blades(way, at) {
    if (way > 0) { for (const i of [0, 1]) this.clip('clank', { gain: 0.24, rate: 1.75 + i * 0.3, at: at + i * 0.016, from: 0.004, time: 0.07, high: 1400 }); this.puff({ from: 3600, to: 6200, time: 0.045, gain: 0.4, q: 1.5, at }); return; }
    this.clip('clank', { gain: 0.26, rate: 1.25, at, from: 0.004, time: 0.14, low: 5200 }); this.clip('latch', { gain: 0.5, rate: 1.25, at, from: 0.104, time: 0.12, low: 6000 });
  }
  // A struck splinter of ice: partials that don't line up, the high ones gone first.
  glass(f, time, gain, at = 0, into = this.out) { for (const [k, g, long] of [[1, 1, 1], [2.32, 0.55, 0.65], [4.25, 0.3, 0.45]]) this.tone({ from: f * k, time: time * long, gain: gain * g, at, into }); }
  // A great bell of ice, for the big witch: the spell's glass bells, far lower and longer, with a hum under the note and a small bright strike on top, so it's heard on any speaker.
  knell(f, time, gain, at = 0, into = this.out) { for (const [k, g, long] of [[0.5, 0.5, 1], [1, 1, 0.9], [1.19, 0.4, 0.7], [2, 0.9, 0.6], [2.98, 0.55, 0.45], [4.25, 0.4, 0.3], [6.8, 0.22, 0.16]]) this.tone({ from: f * k, to: f * k * 0.997, time: time * long, gain: gain * g, at, into }); this.puff({ from: 3400, to: 1500, time: 0.05, gain: gain * 1.2, q: 0.8, at, attack: 0.002, into }); }
  tone({ from, to = from, time, gain, type = 'sine', at = 0, into = this.out }) { const c = this.ctx, t = c.currentTime + at + (this.late || 0), o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + time); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + time); o.connect(g).connect(into); o.start(t); o.stop(t + time + 0.02); this.note(t, t + time); }
  // Somewhere out in the world: louder when near, off to its side, with a bit of echo.
  // `past`: a hit goes round the dip that it makes in everything else (this.hits).
  place(point, player, loud = 1, reach = 90, past = this.out, dry = false) {
    const c = this.ctx, g = c.createGain(), pan = c.createStereoPanner(), to = point ? point.clone().sub(player.pos) : V(), look = player.input ? player.input.look : V(0, 0, -1), d = to.length();
    g.gain.value = loud * (0.35 + 0.65 * clampv(1 - d / reach)); pan.pan.value = d > 2 ? 0.7 * (-look.z * to.x + look.x * to.z) / d / Math.max(0.2, Math.hypot(look.x, look.z)) : 0; pan.pan.value = Math.max(-0.7, Math.min(0.7, pan.pan.value)); g.connect(pan); pan.connect(past); if (!dry) pan.connect(this.echo); return g;
  }
  // Axes through ice: a quick sharp pass, then the bite, the crack and the pieces. `size` is a kill's rank or 'cut'.
  // A punchy jump: both boots driven off whatever it is, a burst's shove of air under it, and the air she tears into. `punch` is how hard.
  shove(e, r, player) {
    const n = e.n || player && player.wallNormal, k = e.punch ?? (e.kind === 'hop' ? 0.5 : 1), g = 0.35 + 0.65 * k, on = e.on || (e.giant ? 'ice' : n && n.y > 0.6 ? 'snow' : 'wood');
    this.tone({ from: 165 * r, to: 46, time: 0.2, gain: 1.1 * g }); this.clip('thump', { gain: 0.7 * g, rate: 1.05 * r, time: 0.22, low: 1400 });
    if (on === 'wood') { this.boot(2.4 * g, 0.8 * r); this.clip('chop2', { gain: 0.6 * g, rate: 0.8 * r, from: 0.012, time: 0.12, low: 2600 }); } else if (on === 'ice') { this.clip('icebite', { gain: 0.6 * g, rate: 0.75 * r, time: 0.18, low: 4500 }); this.clip('icecrunch', { gain: 0.5 * g, rate: 1.1 * r, time: 0.25 }); } else { this.clip('icecrunch', { gain: 0.45 * g, rate: 0.75 * r, time: 0.25, low: 2200 }); this.puff({ from: 1800, to: 500, time: 0.2, gain: 1.1 * g, q: 0.5, attack: 0.004 }); }
    this.puff({ from: 520, to: 2100, time: e.kind === 'flip' ? 0.5 : 0.3, gain: 1.3 * g, q: 0.6, attack: 0.03 }); this.puff({ from: 900 * r, to: 240, time: 0.13, gain: 1 * g, q: 0.7, attack: 0.002 }); this.puff({ from: 4200, to: 1500, time: 0.28, gain: 0.5 * g, q: 0.5, attack: 0.005 }); this.puff({ from: 320, to: 90, time: 0.36, gain: 0.8 * g, q: 0.4, type: 'lowpass', attack: 0.02 });
  }
  // One rune coming back: that same blast backward, so the air is sucked in and stops dead as the rune lights (RUNE.back later). Each is a little higher than the one before, and the last a little fuller.
  // Mike: "maybe the reverse of the blast sound". Small and thin, because it happens all the time.
  runeBack(n, quick, last) { const buf = this.clips.pull; if (!buf) return; const rate = 1.15 + 0.45 * n / (BURST.runes - 1), k = (last ? 1.25 : 1) * (quick ? 0.75 : 1); this.clip('pull', { gain: 0.62 * k, rate, from: Math.max(0, buf.duration - RUNE.back * rate), time: RUNE.back, attack: RUNE.back * 0.3, hold: true, high: last ? 130 : 210 }); }
  async backward(Offline) {
    const c = new Offline(1, Math.ceil(0.46 * this.ctx.sampleRate), this.ctx.sampleRate), s = Object.create(Sound.prototype); s.ctx = c; s.out = c.destination; s.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); s.noise.copyToChannel(this.noise.getChannelData(0), 0); s.blast(1);
    const b = await c.startRendering(), d = b.getChannelData(0); d.reverse(); const end = Math.floor(c.sampleRate * 0.004); for (let i = 0; i < end; i++) d[d.length - 1 - i] *= i / end; let top = 0; for (const v of d) top = Math.max(top, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] *= 0.8 / top; return b;
  }
  // The rune blast under a burst.
  blast(r) { this.tone({ from: 150 * r, to: 48, time: 0.16, gain: 0.7 }); this.puff({ from: 900 * r, to: 240, time: 0.13, gain: 1.2, q: 0.7, attack: 0.002 }); this.puff({ from: 4200, to: 1500, time: 0.3, gain: 0.55, q: 0.5, attack: 0.005 }); this.puff({ from: 320, to: 90, time: 0.38, gain: 0.7, q: 0.4, type: 'lowpass', attack: 0.03 }); }
  slice(kind, size, r, into, fast = 0.5) {
    const c = (name, o) => this.clip(name, { ...o, into }), big = size !== 'cut', k = 0.8 + 0.35 * fast, axe = kind !== 'crush', crush = kind !== 'axe', both = kind === 'mix' ? 0.75 : 1;
    this.puff({ from: 6800 * r, to: 2400, time: 0.085, gain: 1.5 * k, q: 0.9, attack: 0.012 });
    if (size === 'melted') { // wet and soft: a bite, a hiss and a drip away
      if (axe) c('icebite', { gain: 0.8 * k * both, rate: 0.8 * r, at: 0.02, low: 4500 }); if (crush) c('icecrunch', { gain: 0.8 * k * both, rate: 0.7 * r, at: 0.02, time: 0.5, low: 4500 });
      c('icecrack', { gain: 1.2, rate: 0.75 * r, at: 0.02 }); this.puff({ from: 3000, to: 700, time: 1, gain: 0.32, q: 0.5, at: 0.1, attack: 0.12 }); this.puff({ from: 500, to: 180, time: 0.9, gain: 0.7, q: 0.8, at: 0.3, attack: 0.25 }); return;
    }
    if (axe) { c('icebite', { gain: 1.5 * k * both, rate: (big ? 0.92 : 1.12) * r, at: 0.015 }); c('icesnap', { gain: 1.1 * both, rate: 0.9 * r, at: 0.03 }); if (big) c('icecrack', { gain: 1.1, rate: 0.72 * r, at: 0.09 }); }
    if (crush) { c('icesmash2', { gain: 1.15 * k * both * (big ? 1 : 0.62), rate: (big ? 0.85 : 1.25) * r, at: 0.02, time: big ? 9 : 0.5 }); c('icecrunch', { gain: 0.8 * both, rate: 0.9 * r, at: 0.06, time: big ? 0.9 : 0.35 }); }
    if (size === 'iced') { c('icecrack', { gain: 1.5, rate: 0.95 * r, at: 0.03, low: 5000 }); c('icesmash2', { gain: 0.9, rate: 1.1 * r, at: 0.04, time: 0.8, high: 300 }); c('icefall', { gain: 0.55, rate: r, at: 0.35, time: 1.2 }); }
    if (size === 'tortured') { // one crack after another, closer and higher as they run down him, and then all of him at once
      const end = RANK.torture; for (let i = 0, at = 0.16; at < end - 0.02; i++, at += 0.19 * 0.8 ** i + 0.02) { const u = at / end; c('icesnap', { gain: 0.55 + 0.5 * u, rate: 0.85 + 0.75 * u, at }); if (i % 2 === 0) c('icecrack', { gain: 0.5 + 0.4 * u, rate: 0.9 + 0.5 * u, at: at + 0.01, time: 0.25, high: 300 }); }
      c('icesmash', { gain: 1.9, rate: 0.72 * r, at: end }); c('icesmash', { gain: 1.5, rate: 1.25 * r, at: end, high: 400 }); c('icecrack', { gain: 1.7, rate: 0.7 * r, at: end, high: 300 }); c('icesmash2', { gain: 1.1, rate: 0.6 * r, at: end + 0.03 }); c('icefall', { gain: 0.9, rate: r, at: end + 0.35 }); c('icefall', { gain: 0.55, rate: 1.35 * r, at: end + 0.8 });
    }
    if (size === 'shattered' || size === 'pulverized') { // the cracks race for a fifth of a second, then the whole body goes
      const at = 0.22; c('icesnap', { gain: 0.9, rate: 1.2, at: 0.1 }); c('icesnap', { gain: 0.9, rate: 1.35, at: 0.15 }); c('icesnap', { gain: 1, rate: 1.5, at: 0.19 });
      c('icesmash', { gain: 1.9, rate: 0.72 * r, at }); c('icesmash', { gain: 1.6, rate: 1.25 * r, at, high: 400 }); c('icecrack', { gain: 1.8, rate: 0.7 * r, at, high: 300 }); c('icesmash2', { gain: 1.2, rate: 0.55 * r, at: at + 0.03 }); c('icefall', { gain: 1, rate: 0.9 * r, at: at + 0.3 }); c('icefall', { gain: 0.6, rate: 1.3 * r, at: at + 0.75 }); c('icecrunch', { gain: 0.6, rate: 0.7, at: at + 1.1 });
    }
  }
  // Everything else drops out for a moment, so a hit is the only thing you hear, and comes back.
  dip(to, wait, back = 0.12) { const g = this.duck.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(to, t); g.setValueAtTime(to, t + wait); g.linearRampToValueAtTime(1, t + wait + back); }
  // An edge going through, first thing on every cut: the bite, then steel ringing off it. Dry and bright, with nothing low under it. Mike picked it, and turned down a drum under the kill.
  cleave(r, k = 1) {
    const into = this.hits; this.dip(0.3, 0.09);
    this.puff({ from: 7000, to: 9000, time: 0.012, gain: 4 * k, q: 0.4, attack: 0.0005, into }); this.puff({ from: 11000 * r, to: 3200, time: 0.1, gain: 3.4 * k, q: 0.8, attack: 0.001, into });
    this.clip('chopice', { gain: 1.3 * k, rate: 1.2 * r, high: 700, into }); this.clip('shing', { gain: 1.1 * k, rate: 1.1 * r, high: 1800, into });
  }
  // The weight behind a kill: a thick block of ice breaking right under the edge. All at once with it, so it's one hit and not two. All of it is ice, with no note and no drum in it, since Mike turned a drum down.
  heft(r, k = 1) {
    const c = (n, o) => this.clip(n, { into: this.hits, ...o });
    c('icedeep', { gain: 1.9 * k, rate: 0.82 * r, time: 0.34, low: 2200 }); c('icesmash', { gain: 1.7 * k, rate: 0.62 * r, from: 0.06, time: 0.4, low: 1700 }); c('icecrunch', { gain: 1.1 * k, rate: 0.55 * r, time: 0.4, low: 2600 });
  }
  // A leg or a hand comes off: the sound of a kill, a little quieter. Mike, after nine takes of its own: "Just do the kill sound".
  sever(r) {
    const g = this.ctx.createGain(); g.gain.value = 0.72; g.connect(this.hits); this.cleave(r, 0.8); this.slice(ICE, 'iced', r, g);
  }
  // A giant comes down, on a knee or flat: his footstep, much bigger and longer, and the ground still shaking after it. Mike: "the stomping sound, like when they're walking, is good. Maybe just make it bigger and longer."
  thud(into, r) {
// Mike, of a take with loud sliding notes in it: "it's like an echoing bamboo thing". So nothing in it has a note you could hum: the blow is noise and a cannon's thump, once, over a drop too low to have a pitch. The snow is far under it, and late: "you pretty much just hear the snow sound. But I think the thud is good".
    const c = (n, o) => this.clip(n, { into, ...o }), puff = (o) => this.puff({ into, attack: 0.002, ...o });
    this.tone({ from: 96 * r, to: 27, time: 1, gain: 1.1, into }); c('thump', { gain: 2.1, rate: 0.6 * r, low: 1300 }); c('thump', { gain: 1.4, rate: 0.42 * r, at: 0.012, low: 700 });
    puff({ from: 900, to: 160, time: 0.14, gain: 1.5, q: 0.35 }); puff({ from: 420, to: 85, time: 0.55, gain: 2.6, q: 0.4 }); puff({ from: 210, to: 90, time: 1.3, gain: 1.3, q: 0.5, at: 0.1, attack: 0.12 }); c('icecrunch', { gain: 0.7, rate: 0.5 * r, at: 0.05, time: 0.5, low: 800 }); // the hit, the ground rumbling on, and his weight settling
    puff({ from: 1900, to: 700, time: 0.7, gain: 0.14, q: 0.5, at: 0.22, attack: 0.12 }); // snow thrown up
  }
  // A giant's voice, a little higher or lower for each of them. 'rope' is long and low, as he reaches for her rope. Hurt: 'evade' a short bark, 'knee' a groan that sinks as it drops. 'angry' is a long deep roar at you, and 'idle' a low groan to itself. Those two wait until nobody else is making a sound.
  // A giant has seen you: two hard, high notes on top of each other, short, the same wherever it is. Several at once are one sound.
  // A big skin drum: the pitch drops as the skin settles.
  warDrum(k, into) { this.tone({ from: 112, to: 50, time: 0.6, gain: 1.1 * k, into }); this.tone({ from: 194, to: 96, time: 0.22, gain: 0.5 * k, into }); this.tone({ from: 480, to: 300, time: 0.07, gain: 0.35 * k, into }); this.puff({ from: 700, to: 200, time: 0.08, gain: 1.2 * k, q: 0.6, attack: 0.002, into }); }
  // All his light going back into the eye: a whine that climbs and swells, rough at the edges, with air sucked in under it. It breaks off a hair before the beam, so you hear the moment itself.
  brewing(into, time) {
    const c = this.ctx, t = c.currentTime + (this.late || 0), end = t + time - 0.05, g = c.createGain(), low = c.createBiquadFilter(); low.type = 'lowpass'; low.frequency.setValueAtTime(900, t); low.frequency.exponentialRampToValueAtTime(6500, end); g.gain.setValueAtTime(0.02, t); g.gain.exponentialRampToValueAtTime(0.34, end); g.gain.linearRampToValueAtTime(0, end + 0.012); low.connect(g).connect(into);
    for (const [type, from, to, k] of [['sawtooth', 165, 990, 0.5], ['sawtooth', 167, 1004, 0.5], ['triangle', 660, 3960, 0.7]]) { const o = c.createOscillator(), v = c.createGain(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, end); v.gain.value = k; o.connect(v).connect(low); o.start(t); o.stop(end + 0.03); }
    const s = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain(); s.buffer = this.noise; b.type = 'bandpass'; b.Q.value = 1.2; b.frequency.setValueAtTime(400, t); b.frequency.exponentialRampToValueAtTime(5200, end); v.gain.setValueAtTime(0.03, t); v.gain.exponentialRampToValueAtTime(0.9, end); v.gain.linearRampToValueAtTime(0, end + 0.012); s.connect(b).connect(v).connect(into); s.start(t); s.stop(end + 0.03);
  }
  // The beam: a buzzing low note and a high one that drops on the attack, with ice breaking under it.
  laser(into, r) {
    const c = this.ctx, t = c.currentTime, long = STARE.fire, voice = (type, from, to, gain, drive) => { const o = c.createOscillator(), g = c.createGain(), low = c.createBiquadFilter(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + 0.22); low.type = 'lowpass'; low.frequency.value = drive; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(gain * 0.6, t + 0.4); g.gain.setValueAtTime(gain * 0.6, t + long - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + long); o.connect(low).connect(g).connect(into); o.start(t); o.stop(t + long + 0.05); return o; };
    voice('sawtooth', 138 * r, 78 * r, 0.55, 900); voice('square', 1930 * r, 430 * r, 0.16, 5200); const top = voice('sawtooth', 2900 * r, 648 * r, 0.1, 6000), w = c.createOscillator(), d = c.createGain(); w.frequency.value = 30; d.gain.value = 26; w.connect(d).connect(top.frequency); w.start(t); w.stop(t + long);
    this.puff({ from: 3600, to: 1600, time: long, gain: 0.8, q: 0.5, attack: 0.02, into }); this.clip('icesmash', { gain: 0.9, rate: 0.8 * r, at: 0.03, into }); this.clip('thunderroll', { gain: 0.7, rate: 0.9 * r, time: 1.6, into });
  }
  // Not right after a kill: his friends noticing then put a double beep on it. Mike: "a weird double beep sound after a kill sometimes".
  alarm(r) {
    const now = this.ctx.currentTime; if (now - (this.alarmed ?? -9) < 0.6 || now - (this.killedAt ?? -9) < 1.5) return; this.alarmed = now;
    for (const [f, at, g, t] of [[587, 0, 0.3, 0.09], [880, 0.075, 0.42, 0.24], [1320, 0.075, 0.14, 0.2]]) this.tone({ from: f * r, to: f * r, time: t, gain: g, type: 'triangle', at }); this.clip('shing', { gain: 0.35, rate: 1.5 * r, at: 0.07, time: 0.16, high: 1500 }); this.clip('icesnap', { gain: 0.4, rate: 1.3 * r, time: 0.08 });
  }
  growl(kind, hurt, r, giant, point, player) {
    const own = hurt === 'angry' || hurt === 'idle' || hurt === 'call'; r *= giant.pitch || 1; if (own && hurt !== 'call' && (this.voices.some((v) => v.until > this.ctx.currentTime) || hurt === 'idle' && this.ctx.currentTime - (this.groaned ?? -9) < 5)) return; this.groaned = this.ctx.currentTime; const d = point.distanceTo(player.pos);
    const c = this.ctx, now = c.currentTime; this.voices = this.voices.filter((v) => v.until > now); for (const v of this.voices) if (v.giant === giant) this.hushVoice(v); if (this.voices.filter((v) => v.giant !== giant).length > 1) return;
    const quiet = this.voices.some((v) => v.giant !== giant) ? 0.5 : 1, loud = own ? (hurt === 'idle' ? 0.34 : hurt === 'call' ? 1 : 0.72) * clampv(1.12 - d / 240) : hurt === 'rope' ? 0.62 : 0.34, g = this.place(point, player, loud * quiet, own ? 200 : 120), at = own || hurt === 'rope' ? 0.07 : 0.3, /* a leg or a hand: the cut is heard first, alone, and his groan comes after it, lower */ [time, pitch, sink] = { rope: [1.5, 1, 0.9], evade: [0.62, 1.16, 0.85], knee: [1.25, 0.9, 0.72], angry: [1.9, 0.78, 0.8], idle: [1.3, 0.66, 0.82], call: [2.3, 0.62, 0.9] }[hurt], low = own ? (hurt === 'idle' ? 1300 : 2600) * (1 - 0.65 * clampv(d / 200)) : 3200; // far off, only the low of it carries
    // A fast uneven flutter in the loudness, which is what makes a voice growl.
    const out = c.createGain(), flutter = c.createGain(); out.gain.value = 0.7; flutter.gain.value = 0.3; out.connect(g); for (const f of [27 * r, 43 * r]) { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(flutter); o.start(now); o.stop(now + 2); } flutter.connect(out.gain);
    const say = (name, o) => this.clip(name, { attack: own ? 0.16 : 0.05, low, ...o, rate: o.rate * pitch * r, bend: sink, time, at: at + (o.at || 0), into: out });
    if (kind === 'bear') { say('bear', { gain: 3, rate: 0.57, from: hurt === 'evade' ? 0.75 : 0.3 }); say('camel', { gain: 1, rate: 0.55, from: 0.2 }); say('beast', { gain: 0.9, rate: 0.8, from: 0.12 }); }
    else { say('beast', { gain: 1.8, rate: 0.86, from: 0.12 }); say('bear', { gain: 1.5, rate: 0.6, from: 0.75 }); }
    if (own) this.tone({ from: 74 * pitch * r, to: 74 * pitch * r * sink, time: time * 0.9, gain: 0.5, type: 'triangle', at: at + 0.1, into: out }); else this.clip('icecrack', { gain: 0.3, rate: 0.5, at: at + 0.15, into: out }); this.voices.push({ giant, g, until: now + at + time });
  }
  // The valkyrie's shout, right before she charges. Mike: "so you could hear it". So it carries from anywhere, over the wind at full speed, and everything else steps back for it.
  // One beat of her horse's wings, heavy and mostly air. The more of them there are about, the softer each is, so four don't rumble.
  flap({ point, hard = 1, flock = 1 }, player, r) {
    const d = point.distanceTo(player.pos), v = clampv(1 - d / 85) ** 1.5 / Math.sqrt(flock); if (v < 0.02) return; const at = this.place(point, player, v, 1e4), from = 0.5 * (this.wings = ((this.wings || 0) + 1) % 3), rate = (hard > 1 ? 0.95 : 0.76) * (1 + (r - 1) * 0.6);
    this.clip('wingflap', { gain: 1.5, rate, from, time: 0.42 / rate, attack: 0.01, into: at }); this.clip('wingflap', { gain: 1.3, rate: 0.55 * rate, from, time: 0.42, attack: 0.01, low: 420, into: at });
  }
  // Her horse screams as it breaks, and it's ice by the end of it.
  neigh(point, player, r) { const at = this.place(point, player, 1.1, 160); r = 1 + (r - 1) * 0.5; this.clip('neigh', { gain: 0.95, rate: 0.84 * r, time: 1.25, attack: 0.01, hold: false, bend: 0.92, into: at }); this.clip('icecrack', { gain: 0.7, rate: 0.8 * r, at: 1.02, into: at }); this.clip('icesnap', { gain: 0.6, rate: 0.9 * r, at: 1.1, into: at }); }
  battlecry(point, player, r) {
    const at = this.place(point, player, 1.5, 700, this.hits), c = (o) => this.clip('battlecry', { hold: true, attack: 0.01, into: at, ...o }); r = 1 + (r - 1) * 0.5; this.dip(0.45, 0.9);
    c({ gain: 0.7, rate: 0.96 * r }); c({ gain: 0.3, rate: 0.72 * r, at: 0.015, low: 3000 }); // herself, and something bigger under her
    c({ gain: 0.16, rate: 0.95 * r, at: 0.3, low: 2400 }); c({ gain: 0.07, rate: 0.95 * r, at: 0.62, low: 1500 }); // back off the houses
  }
  // Rises, holds and sinks while his mouth is open, then comes back off the houses. Heard all over town, since it calls the others.
  howl(point, player, r) {
    const at = this.place(point, player, 1.1, 500), c = (o) => this.clip('howl', { time: WOLF.howl.to + 0.15, attack: 0.03, into: at, ...o });
    c({ gain: 1.1, rate: 1.1 * r }); c({ gain: 0.45, rate: 0.55 * r, low: 1200 }); c({ gain: 0.18, rate: 1.1 * r, at: 0.3, low: 1400 }); c({ gain: 0.07, rate: 1.1 * r, at: 0.6, low: 900 });
  }
  // Three short ones with his nose to the snow, then two long ones with it up in the air: in through a big wet nose, louder up to the end and shut off.
  sniffs(point, player, r) {
    const at = this.place(point, player, 1, 70); for (const [t, long, k] of [[0.12, 0.13, 0.7], [0.36, 0.13, 0.8], [0.6, 0.15, 0.9], [1.15, 0.24, 1], [1.55, 0.3, 1.1]]) for (const [f, g, q] of [[420, 1.6, 1.2], [1150, 1.5, 2.2], [2700, 0.5, 1.6]]) this.puff({ from: f * r, to: f * 1.55 * r, time: long, attack: long * 0.8, gain: g * k, q, at: t, into: at });
  }
  // `k`: 2 before he jumps, a long growl that swells until he does. Mike: "it feels like it just comes out of nowhere". 1 as he goes for you, a bark that tears out of him at once with a deep one under it; about 0.5 while he only follows, low and slow. Mike: "very vicious and aggressive".
  snarl(point, player, r, k = 1) {
    const at = this.place(point, player, 0.55 + 0.45 * k, k > 1.5 ? 170 : 110); if (k > 1.5) { const T = WOLF.crouch.time, g = this.ctx.createGain(), t = this.ctx.currentTime; g.gain.setValueAtTime(0.45, t); g.gain.linearRampToValueAtTime(1.1, t + T * 0.9); g.connect(at); for (const [gain, rate, high] of [[1, 0.56, 40], [0.6, 0.85, 350]]) { this.clip('snarl', { gain, rate: rate * r, time: T * 0.62, attack: 0.03, high, into: g }); this.clip('snarl', { gain, rate: rate * 1.12 * r, at: T * 0.42, time: T * 0.6, attack: 0.06, high, hold: true, into: g }); } return; } if (k > 0.8) { this.clip('snarl', { gain: 1.35, rate: 1.15 * r, attack: 0.004, time: 0.5, high: 300, into: at }); this.clip('snarl', { gain: 0.7, rate: 0.62 * r, attack: 0.01, time: 0.6, into: at }); this.clip('beast', { gain: 0.36, rate: 1.7 * r, from: 0.12, time: 0.4, attack: 0.008, high: 300, into: at }); return; }
    this.clip('snarl', { gain: 1.2, rate: (0.5 + 0.08 * k) * r, attack: 0.05, hold: true, into: at }); this.clip('snarl', { gain: 0.8, rate: 0.34 * r, time: 1.1, attack: 0.08, low: 900, into: at });
  }
  // His teeth meeting, whether you were between them or not: two hard bits of ice, close and dry.
  jaws(point, player, r, k = 1) { const at = this.place(point, player, k, 90); this.clip('clonk', { gain: 1.1, rate: 1.25 * r, time: 0.09, into: at }); this.clip('icesnap', { gain: 1.3, rate: 0.85 * r, time: 0.12, into: at }); this.clip('chop1', { gain: 0.5, rate: 1.5 * r, time: 0.08, high: 500, at: 0.004, into: at }); }
  hushVoice(v) { v.g.gain.cancelScheduledValues(this.ctx.currentTime); v.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015); v.until = 0; }
  // A boot on timber: a dull thud with a short wooden knock in it. Anything that rings on sounds like metal.
  boot(k, r) { this.tone({ from: 130 * r, to: 62, time: 0.1, gain: 0.8 * k }); for (const [f, g, t] of [[236, 0.4, 0.05], [395, 0.2, 0.032]]) this.tone({ from: f * r, to: f * r * 0.86, time: t, gain: g * k }); this.clip('thump', { gain: 0.3 * k, rate: 1.25 * r, time: 0.1, low: 650 }); this.puff({ from: 420 * r, to: 190, time: 0.06, gain: 1.3 * k, q: 0.8, attack: 0.002 }); }
  // Struck metal: a few tones that don't agree with each other, dying fast.
  clink({ pitch, time, gain, at = 0 }) { for (const [k, v, l] of [[1, 1, 1], [1.53, 0.7, 0.7], [2.41, 0.5, 0.45], [3.87, 0.3, 0.3]]) this.tone({ from: pitch * k, time: time * l, gain: gain * v, at }); }
  cutCable(side) { const g = this.cable[side || 0]; if (g) { g.setTargetAtTime(0, this.ctx.currentTime, 0.02); this.cable[side || 0] = null; } }
  // His pieces go off, one after another: a boom deeper than the first burst, soft thumps for the smoke, and a long rumble that echoes.
  pulverized(r) {
    const g = this.ctx.createGain(); g.gain.value = 0.35; g.connect(this.hits); const all = { into: g }, c = (name, o) => this.clip(name, { ...all, ...o });
    this.tone({ from: 92, to: 24, time: 1.4, gain: 1.9, ...all }); c('thump', { gain: 1.9, rate: 0.42 }); c('blast', { gain: 1.4, rate: 0.42, low: 3000 }); c('icesmash', { gain: 1.4, rate: 0.5 * r, low: 5000 }); c('icesmash2', { gain: 1.2, rate: 0.42 * r, at: 0.05, low: 4000 });
    for (let i = 0; i < 7; i++) { const at = 0.02 + 0.026 * i + 0.012 * Math.random(); c('thump', { gain: 0.9 - 0.08 * i, rate: 0.7 + 0.08 * i, at, time: 0.35 }); this.puff({ from: 2600 - 200 * i, to: 300, time: 0.4, gain: 1.6, q: 0.5, at, attack: 0.004, ...all }); }
    this.puff({ from: 900, to: 120, time: 1.6, gain: 2, q: 0.5, at: 0.1, attack: 0.1, ...all }); c('thunderroll', { gain: 0.9, rate: 0.5, at: 0.12, time: 2.8, attack: 0.1, high: 30 });
    for (const [late, g] of [[0.62, 0.5], [1.2, 0.26]]) { this.clip('icesmash', { gain: 1.2 * g, rate: 0.45 * r, at: late, low: 1400, attack: 0.02, into: this.echo }); this.clip('thump', { gain: 1.6 * g, rate: 0.42, at: late, low: 900, into: this.echo }); }
  }
  // One white piece going off: a sharp crack, a knock under it and glassy bits flying. Never more than one in 25 ms, and each at its own pitch, so they crackle over the boom. The first is the loudest and each one after it is softer. Mike: "the pulverized ice chunk explosion sounds are too loud".
  pop(r, big = 1.5, hard = 1) {
    const now = this.ctx.currentTime; if (now - (this.popped ?? -9) < 0.025) return; this.pops = now - (this.popped ?? -9) < 0.6 ? (this.pops || 0) + 1 : 0; this.popped = now; const into = this.ctx.createGain(); into.gain.value = Math.max(0.08, 0.22 / (1 + 0.3 * this.pops)); into.connect(this.hits); const m = r * (0.8 + 0.5 * Math.random()) / (0.7 + 0.2 * big), k = 0.8 + 0.25 * hard;
    this.puff({ from: 7000, to: 900 * m, time: 0.06, gain: 3 * k, q: 0.4, attack: 0.001, into }); this.clip('icecrack', { gain: 1.3 * k, rate: 1.25 * m, time: 0.3, into }); this.clip('blast', { gain: 0.6 * k, rate: 1.1 * m, time: 0.4, high: 120, into }); this.clip('icefall', { gain: 0.4 * k, rate: 1.7 * m, at: 0.05, time: 0.6, high: 900, into });
  }
  // A witch comes apart: a deep smash, the crash of thick ice on top of it, and a drum under it for the weight. The heap that lands after it is all 'icetap'. Nothing in either rings or chimes: that's how a witch gathers and sends a spell, and Mike heard "another witch ... shooting you".
  hexbreak(e, player, r) {
    const k = { crumble: 0.6, cut: 1, bolt: 1.15, sent: 1.25 }[e.how], at = this.place(e.point, player, 1.6, 300), c = (n, o) => this.clip(n, { into: at, ...o, gain: o.gain * k }); if (e.how !== 'crumble') this.dip(0.45, 0.08);
    c('icesmash', { gain: 1.8, rate: 0.78 * r }); c('icecrack', { gain: 1.5, rate: 0.72 * r, high: 250 }); c('icesmash2', { gain: 1.1, rate: 0.62 * r, at: 0.02 }); if (e.big) c('icesmash', { gain: 1.3, rate: 1.25 * r, at: 0.01, high: 400 }); c('icefall', { gain: 0.8, rate: 0.95 * r, at: 0.16 }); c('icecrunch', { gain: 0.8, rate: 0.75 * r, at: 0.03, time: 0.5 });
    this.tone({ from: e.how === 'sent' ? 130 : 165, to: 44, time: e.how === 'sent' ? 0.6 : 0.36, gain: 1.1 * k, into: at });
  }
  // Notes she had still to play, when she's cut or dies: they stop there.
  silence(giant) { this.casting = (this.casting || []).filter((c) => { if (giant && c.giant !== giant) return true; c.at.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02); return false; }); }
  // Whatever is being gathered drops away for a moment, so the "ting" that says parry stands alone.
  makeWay() { const now = this.ctx.currentTime; for (const c of this.casting || []) { c.loud ??= c.at.gain.value; c.at.gain.setTargetAtTime(0.12 * c.loud, now, 0.01); c.at.gain.setTargetAtTime(c.loud, now + 0.3, 0.08); } }
  casts(giant, at) { (this.casting ||= []).push({ giant, at }); if (this.casting.length > 12) this.casting.shift(); return at; }
  // Ice gathering for a spell: a chord that swells, chimes over it, and two cracks. `time`: how long it takes (s). `strum`: how far apart the notes of a chord start (s), from the low one up. `after`: when it begins.
  gathering(at, r, { time = HEX.gather, strum = 0, after = 0 } = {}) {
    const n = Math.max(3, Math.round(6 * time / HEX.gather)), m = Math.max(4, Math.round(9 * time / HEX.gather)), long = time / HEX.gather, notes = [1175, 1397, 1568, 1865, 2093, 2349];
    [147, 220, 349, 523].forEach((f, i) => { for (let k = 0; k < n; k++) { const u = 5 * k / (n - 1); this.tone({ from: f * (1 + 0.008 * u), to: f * (1.008 + 0.008 * u), time: 0.62, gain: (0.05 + 0.035 * u) / (i + 1), at: after + 1.5 * long * k / (n - 1) + i * strum, into: at }); } });
    for (let i = 0; i < m; i++) { const u = 9 * i / m, t = after + long * (0.1 + 1.6 * (i / m) ** 0.8), g = 0.035 + 0.007 * u; for (let k = 0; k < (strum ? 3 : 1); k++) this.glass(notes[(i + k) % 6] * (1 + u / 22), 0.4, g, t + k * strum, at); }
    this.clip('icecrack', { gain: 0.3, rate: 1.5 * r, at: after + 0.1 * long, into: at }); this.clip('icecrack', { gain: 0.4, rate: 1.9 * r, at: after + 1.1 * long, into: at });
  }
  // And it's off: air, ice, and one clear note, or three when it's strummed.
  flung(at, r, strum = 0) { this.puff({ from: 600, to: 3600, time: 0.4, gain: 1.4, q: 0.6, attack: 0.06, into: at }); this.clip('icesmash2', { gain: 0.8, rate: 1.5 * r, into: at }); (strum ? [880, 1047, 1397] : [880]).forEach((f, i) => this.glass(f, 1, 0.35 - 0.07 * i, i * strum, at)); }
  // A lump of ice knocking on the snow or a wall: big ones thud, little ones tick, and the smallest make no sound.
  icetap(e, player) {
    const now = this.ctx.currentTime; if (e.big < 0.13 || now - (this.tapped ?? -9) < 0.05) return; this.tapped = now; const u = Math.min(1, e.big / 0.36), k = Math.min(1, 0.3 + e.hard / 12), into = this.place(e.point, player, 1, 60 + 60 * Math.max(0, e.big - 0.36)), q = 0.88 + 0.24 * Math.random();
    this.clip('icesnap', { gain: 0.42 * k * (0.4 + 0.6 * u), rate: (1.35 - 0.55 * u) * q, time: 0.16, low: 4200, into }); if (u > 0.4) this.clip('icecrunch', { gain: 0.42 * k * u, rate: 1.25 * q, time: 0.14, low: 3800, into });
  }
  limbbreak(e, player, r) { const c = (n, o) => this.clip(n, { into: at, ...o }), at = this.place(e.point, player, 0.8, 90); c('icesmash', { gain: 0.38, rate: 1.1 * r, from: 0.05, high: 220, time: 0.4 }); c('icecrunch', { gain: 0.3, rate: 0.95 * r, time: 0.25 }); c('icefall', { gain: 0.24, rate: 1.15 * r, at: 0.1 }); }
  // The rune blast under a burst.
  play(e, player) {
    if (!this.ctx) return;
    const far = (p, reach) => (p ? clampv(1 - p.distanceTo(player.pos) / reach) ** 2 : 1), r = 0.94 + Math.random() * 0.12; if (e.punch > 0) this.shove(e, r, player); // every punchy jump, whatever its event
    if (this.blown && e.giant === this.blown.giant && ['kill', 'knee', 'evade', 'drumbreak'].includes(e.type)) { const t = this.ctx.currentTime; for (const g of this.blown.at) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.03); } this.blown = null; } // the breath goes out of his horn
    if (e.type === 'kill') this.killedAt = this.ctx.currentTime;
    if (e.type === 'kill' && e.streak > 1) this.chain(e.streak);
    if (e.giant && ['kill', 'death'].includes(e.type)) this.silence(e.giant);
    if (!this.fits(e, player)) return;
    const cuts = CUTS.includes(e.type) && !e.clash, wait = cuts ? this.inTurn(e) : 0; if (wait === null) return; this.late = wait; try { this.sounds(e, player, r, far); } finally { this.late = 0; }
  }
  // Every part that comes off is heard, never two at once: the next one waits for as long as a blade takes from one to the other, and at least a moment. Mike: "when you slice two things at once ... it only plays one sound", "a minimum amount of staggering". How long this one waits (s), or null if a whole crowd goes at once and it would come too late.
  inTurn(e) {
    const now = this.ctx.currentTime, last = this.cutLast, at = last ? Math.max(now, last.at + Math.min(STAGGER.most, Math.max(STAGGER.least, last.point && e.point ? last.point.distanceTo(e.point) / STAGGER.blade : 0))) : now; if (at - now > STAGGER.late) return null;
    this.cutLast = { at, point: e.point?.clone() }; return at - now;
  }
  sounds(e, player, r, far) {
    switch (e.type) {
      // Hooks: a pop of air and a snap of metal, the cable running out until it bites, the bite, and the cable whipping back into its box.
      case 'fire': this.cutCable(e.side); this.shoot(e.side, r); break;
      // Her dash going through a piece of a dead giant: one crisp crunch each, never more than one every few hundredths, and every next one lighter.
      case 'smash': { const now = this.ctx.currentTime, since = now - (this.smashAt ?? -9); if (e.whole) { // the whole of him goes: one heavy crash, then bits raining down
          this.smashAt = now; this.smashes = 1; const c = (n, o) => this.clip(n, o); c('icesmash', { gain: 1.9, rate: 0.72 * r }); c('icesmash', { gain: 1.4, rate: 1.25 * r, high: 400 }); c('icecrack', { gain: 1.6, rate: 0.7 * r, high: 300 }); c('icesmash2', { gain: 1.2, rate: 0.55 * r, at: 0.03 }); c('icedeep', { gain: 1, rate: 0.95 }); c('thump', { gain: 1.2, rate: 0.75 }); this.tone({ from: 120, to: 36, time: 0.6, gain: 0.9 }); c('icefall', { gain: 0.9, rate: 0.9 * r, at: 0.25 }); c('icefall', { gain: 0.5, rate: 1.3 * r, at: 0.65 }); break; }
        if (since < 0.05) break; this.smashAt = now; const m = this.smashes = since > 0.6 ? 0 : this.smashes + 1, k = 0.8 ** m * (0.7 + 0.2 * Math.min(2, e.size || 1)), q = 1.05 + 0.09 * Math.min(4, m);
        this.clip('icesnap', { gain: 0.85 * k, rate: q * r, time: 0.18 }); this.clip('icecrunch', { gain: 0.9 * k, rate: 1.15 * q * r, time: 0.26, high: 200 }); this.puff({ from: 5200, to: 1900, time: 0.07, gain: 1.3 * k, q: 0.7 }); if (!m) { this.clip('icesmash', { gain: 0.6, rate: 1.25 * r, time: 0.6, high: 120 }); this.tone({ from: 130, to: 52, time: 0.12, gain: 0.6 }); } break; }
      case 'attach': { const v = 0.4 + 0.6 * far(e.point, 90); this.cutCable(e.side); if (e.giant) { // you've got one: the blades crunch into ice and a crack runs off through it, bright and quick, nothing like wood
          const w = 1.6 * (0.6 + 0.4 * far(e.point, 90)); this.clip('icebite', { gain: 1.9 * w, rate: 1.12 * r }); this.clip('chopice', { gain: 1.3 * w, rate: 0.95 * r }); this.clip('icesnap', { gain: 1.2 * w, rate: 1.3 * r, at: 0.015 }); this.clip('icecrack', { gain: 1.1 * w, rate: 1.5 * r, at: 0.05, high: 700 }); this.clip('icecrack', { gain: 0.5 * w, rate: 2 * r, at: 0.16, high: 1500 }); this.tone({ from: 190, to: 70, time: 0.11, gain: 1.2 * w }); } else { this.clip('clonk', { gain: 1.4 * v, rate: 0.72 * r }); this.clip('clank', { gain: 0.45 * v, rate: 0.8 * r, from: 0.1, time: 0.3 }); this.clip('thump', { gain: 0.6 * v, rate: 0.75 * r }); this.puff({ from: 1900 * r, to: 700, time: 0.12, gain: 1.3 * v, q: 0.6, attack: 0.002 }); this.puff({ from: 900, to: 400, time: 0.22, gain: 0.35 * v, at: 0.05, q: 0.6 }); } break; }
      case 'release': this.cutCable(e.side); this.clip('snap', { gain: 0.45, rate: 0.75 * r, from: 0.012, low: 4200 }); this.clip('thump', { gain: 0.35, rate: 1.3 * r, from: 0.006, low: 1200 }); this.puff({ from: 900, to: 380, time: 0.16, gain: 0.5, q: 0.5, attack: 0.004 }); break; // letting go: one short snap and a breath of air. The rope makes no sound of its own coming back, it rattled
      case 'reshape': this.blades(e.form === 'hook' ? 1 : -1, e.form === 'hook' ? 0 : player.attacking ? 0.04 : 0.1); break; // her right arm turns into the hook on its way out, or back into an axe
      case 'rune': this.runeBack(e.n, e.quick, e.last); break;
      case 'burst': this.blast(r); break; // a shove of air, with a soft low breath of the rune under it. Nothing in it rings
      case 'ready': this.puff({ from: 3200, to: 4600, time: 0.2, gain: 0.48, q: 3, attack: 0.09 }); break; // a breath as she winds up, and no ding
      case 'pulverized': this.pulverized(r); break; case 'pop': this.pop(r, e.big, e.hard || 1); break; case 'icetap': this.icetap(e, player); break; case 'hexbreak': this.hexbreak(e, player, r); break; case 'limbbreak': this.limbbreak(e, player, r); break;
      case 'croak': this.croak(r); break;
      case 'hurt': this.clip((this.grunts = !this.grunts) ? 'grunt1' : 'grunt2', { gain: 0.65, rate: 1.07 * (1 + (r - 1) * 0.6), attack: 0.004, hold: true, low: 5000 }); this.tone({ from: 95, to: 58, time: 0.16, gain: 0.9, at: 0.05 }); this.tone({ from: 82, to: 48, time: 0.22, gain: 0.8, at: 0.24 }); break; // she grunts (Mike: "It has to be like a female grunt"), and two heartbeats
      case 'propup': case 'getup': { const at = this.place(e.giant.point('chest'), player, 0.8), up = e.type === 'getup'; this.growl(VOICE, 'evade', (up ? 0.62 : 0.74) * r, e.giant, e.giant.point('mouth'), player); this.clip('icedeep', { gain: up ? 0.9 : 0.6, rate: 0.6 * r, attack: 0.2, time: up ? 1.8 : 1, into: at }); this.clip('icecrunch', { gain: 0.4, rate: 0.5 * r, at: 0.25, time: 0.8, low: 1600, into: at }); break; } // he heaves himself up: a groan, and all that ice creaking
      // An axe through the air is only air, one or two of them. The weight comes with a hit. Mike: "there's like a weird bass sound on every cut. Like even if you cut the air."
      case 'slash': this.puff({ from: 2000 * r, to: 950, time: 0.19, gain: 2.5, q: 1.1, attack: 0.07 }); this.puff({ from: 5200, to: 3200, time: 0.15, gain: 0.288, q: 0.8, attack: 0.06 }); break;
      case 'helmet': { const at = this.place(e.point, player, 0.8); this.clip('icebite', { gain: 0.9, rate: 0.9 * r, time: 0.2, into: at }); this.clip('chopice', { gain: 0.9, rate: 0.85 * r, into: at }); this.clip('icesmash', { gain: 0.8, rate: 1.15 * r, time: 0.8, into: at }); this.clip('icecrack', { gain: 0.8, rate: 1.1 * r, at: 0.03, into: at }); this.clip('icefall', { gain: 0.35, rate: 1.4 * r, at: 0.18, time: 0.9, into: at }); this.cleave(r, 0.8); break; } // a hard bite, the shell cracks all the way round, and the pieces rattle off
      // A hand or foot growing back out of its stump: ice creaking and ticking, faster and higher till it's there.
      case 'regrow': { const at = this.place(e.point, player, 0.7); this.clip('icecrunch', { gain: 0.5, rate: 0.7 * r, time: 0.7, into: at }); for (let i = 0, t = 0.1; i < 8; i++, t += 0.32 * 0.86 ** i) this.clip('icesnap', { gain: 0.25 + 0.05 * i, rate: (0.9 + 0.12 * i) * r, at: t, time: 0.14, into: at }); return; }
      case 'armorhit': { const at = this.place(e.point, player, 0.8); this.clip('chopice', { gain: 0.8, rate: 1.25 * r, into: at }); this.clip('icecrack', { gain: 0.7, rate: 1.6 * r, at: 0.02, time: 0.3, into: at }); this.cleave(r, 0.6); break; } // a crack in it, and it holds
      case 'armor': { if (e.clash) break; /* the parry's own sound is all of it. Mike: "When you clash with armor, it should have the same noise as when you parry the Valkyrie" */ const at = this.place(e.point, player, 0.8); this.clip('icebite', { gain: 0.9, rate: 1.05 * r, time: 0.18, into: at }); this.clip('chopice', { gain: 0.8, rate: 1.05 * r, into: at }); this.clip('icesmash', { gain: 0.55, rate: 1.4 * r, time: 0.5, into: at }); this.clip('icecrack', { gain: 0.6, rate: 1.35 * r, at: 0.02, into: at }); this.clip('icefall', { gain: 0.25, rate: 1.7 * r, at: 0.14, time: 0.6, into: at }); this.cleave(r, 0.8); break; } // the helmet's sound, smaller and higher
      case 'kill': if (e.giant?.stone) { for (const v of this.voices) if (v.giant === e.giant) this.hushVoice(v); if (e.streak > 1) this.chain(e.streak); const at = this.place(e.point, player, 1.5, 260, this.hits); this.cleave(r, 1); this.tone({ from: 110 * r, to: 34, time: 0.6, gain: 1.3, into: at }); this.puff({ from: 1500, to: 140, time: 0.4, gain: 1.8, q: 0.35, into: at }); this.clip('treecrack', { gain: 0.9, rate: 0.5 * r, time: 0.7, low: 2600, into: at }); for (let i = 0; i < 9; i++) { const s = 0.2 + 0.11 * i + 0.05 * Math.random(), g = 0.75 - 0.06 * i; this.tone({ from: (170 - 9 * i) * r, to: 52, time: 0.11, gain: g, at: s, into: at }); this.puff({ from: 900 - 50 * i, to: 220, time: 0.13, gain: g, q: 0.6, at: s, into: at }); } this.puff({ from: 700, to: 200, time: 1.4, gain: 0.5, q: 0.4, at: 0.25, attack: 0.15, into: at }); break; } // a wall coming down
        if (e.giant && e.giant.aloft) { const at = this.place(e.point, player, 1.1, 260, this.hits), c = (n, o) => this.clip(n, { into: at, ...o }); // only the hit: she comes apart a moment later, in 'hexbreak'
        if (e.sent) { this.dip(0.3, 0.12); c('icedeep', { gain: 1.3, rate: 1.1 * r, time: 0.9 }); c('icesmash2', { gain: 1.1, rate: 1.3 * r }); for (const [t, k] of [[0, 1], [0.07, 1.3], [0.15, 1.6], [0.26, 2]]) c('icecrack', { gain: 1, rate: 0.9 * k * r, at: t, time: 0.3 }); this.puff({ from: 5200, to: 1400, time: 0.6, gain: 0.9, q: 0.8, into: at }); this.glass(1175, 1, 0.2, 0, at); }
        else if (e.light) { this.cleave(r, 0.7); c('icecrack', { gain: 1.1, rate: 0.9 * r, at: 0.03 }); c('icesnap', { gain: 0.8, rate: 0.8 * r, at: 0.12 }); }
        else { this.cleave(r, 1.12); c('icecrack', { gain: 1.4, rate: 0.95 * r, at: 0.02 }); c('icebite', { gain: 1.2, rate: 1.05 * r, at: 0.02 }); if (e.giant.rides) { c('icesmash', { gain: 1.2, rate: 0.95 * r, at: 0.02 }); this.heft(r, 1); } else this.glass(1568, 0.9, 0.16, 0.03, at); c('icesnap', { gain: 0.8, rate: 1.2, at: 0.1 }); c('icesnap', { gain: 0.9, rate: 1.45, at: 0.16 }); }
        if (e.streak > 1) this.chain(e.streak); break; }
        if (e.rank === 'killed') { for (const v of this.voices) if (v.giant === e.giant) this.hushVoice(v); const at = this.place(e.point, player, 1); this.clip('icesnap', { gain: 0.8, rate: 0.68 * r, time: 0.35, low: 2400, into: at }); this.clip('thump', { gain: 0.9, rate: 0.62 * r, at: 1.12, low: 900, into: at }); this.tone({ from: 88, to: 40, time: 0.25, gain: 0.5, at: 1.12 }); break; } // it cracks off, and a moment later it thuds into the snow
        if (e.hands && e.hands[0] && e.hands[1]) this.puff({ from: 7600, to: 2600, time: 0.1, gain: 1.4, q: 0.9, at: 0.045, attack: 0.012 }); /* the second axe, right behind the first */ for (const v of this.voices) if (v.giant === e.giant) this.hushVoice(v); this.cleave(r, 1.12); this.heft(r, e.rank === 'melted' ? 0.85 : 1); this.slice(e.ice || ICE, e.rank || 'iced', r, this.place(e.point, player, e.rank === 'melted' ? 1.25 : 1.05), clampv(((e.speed || 35) - 17) / 33)); break; // a dying giant makes no sound of its own
      case 'knee': case 'evade': case 'sever': if (!e.ice) this.sever(r); else this.slice(e.ice || ICE, 'cut', r, this.place(e.point, player, 0.8), clampv((player.speed - 15) / 35)); if (e.voice !== null && !e.again) this.growl(e.voice || VOICE, e.type === 'sever' ? 'evade' : e.type, r, e.giant, e.point, player); break;
      case 'escape': this.puff({ from: 2300 * r, to: 480, time: 0.18, gain: 1.995, q: 0.8 }); this.clip('icecrack', { gain: 0.9, rate: 0.9 * r }); this.clip('icecrunch', { gain: 0.6, rate: r, time: 0.4 }); break;
      // Steel on rock: a dead, flat knock with a scrape of grit in it. It rings for no time at all, so it never sounds like a hit. Mike: "an unsatisfying sound when you hit his stone".
      case 'clank': { const o = { into: this.out }; this.clip('clonk', { gain: 0.75, rate: 0.8 * r, time: 0.11, low: 2600, ...o }); [[1130, 0.2], [1710, 0.13], [2540, 0.08]].forEach(([f, g]) => this.tone({ from: f * r, to: f * 0.97 * r, time: 0.055, gain: g, type: 'triangle' })); this.tone({ from: 170 * r, to: 95, time: 0.07, gain: 0.55 }); this.puff({ from: 3600, to: 1500, time: 0.09, gain: 0.4, q: 0.8 }); break; }
      // His chest breaks open: one deep crack, the slabs coming off, and grit running down after them.
      case 'chestcrack': { const at = this.place(e.point, player, 1.3, 120, this.hits); this.tone({ from: 130 * r, to: 42, time: 0.32, gain: 1.1, into: at }); this.puff({ from: 2400, to: 300, time: 0.16, gain: 1.5, q: 0.4, into: at }); this.clip('treecrack', { gain: 0.9, rate: 0.62 * r, time: 0.5, low: 3200, into: at }); [0.12, 0.21, 0.27, 0.38, 0.52].forEach((s, i) => { this.tone({ from: (210 - 22 * i) * r, to: 80, time: 0.07, gain: 0.5 - 0.07 * i, at: s, into: at }); this.puff({ from: 1300 - 120 * i, to: 380, time: 0.08, gain: 0.55 - 0.07 * i, q: 0.7, at: s, into: at }); }); this.puff({ from: 2600, to: 1100, time: 0.8, gain: 0.16, q: 0.5, at: 0.25, attack: 0.1, into: at }); break; }
      // The war drummer. Two horns a hair apart, blown low, and heard from anywhere in town. Cut short if he is.
      case 'horn': { const at = this.place(e.point, player, 1.5, 420), a = this.place(e.point, player, 0.7, 420, this.room, true); this.blown = { giant: e.giant, at: [at, a] }; for (const into of [at, a]) { this.clip('horn1', { gain: 0.95, rate: 0.43, attack: 0.05, hold: true, low: 5200, into }); this.clip('horn2', { gain: 0.8, rate: 0.424, attack: 0.09, hold: true, low: 4200, into }); } this.tone({ from: 62, to: 64, time: 2.2, gain: 0.3, at: 0.1, into: at }); break; }
      case 'drumup': { const at = this.place(e.point, player, 0.8, 140); this.clip('clonk', { gain: 0.7, rate: 0.6, into: at }); this.clip('bigdrum', { gain: 0.35, rate: 1.5, at: 0.62, time: 0.3, into: at }); break; } // it swings round and bumps against him
      case 'beat': { const at = this.place(e.point, player, 1.25, 170), k = e.side === 'L' ? 0.93 : 1; this.clip('bigdrum', { gain: 1.5, rate: 1.06 * k, into: at }); this.clip('thump', { gain: 0.5, rate: 0.7 * k, time: 0.2, low: 1600, into: at }); this.tone({ from: 92 * k, to: 50, time: 0.34, gain: 0.55, into: at }); this.puff({ from: 900, to: 380, time: 0.05, gain: 0.7, q: 0.6, attack: 0.001, into: at }); break; } // deep, with a slap of skin on top so it's heard on a phone
      case 'ward': { const at = this.place(e.point, player, e.sent ? 1 : 1.15, 120, this.hits), q = (e.giant?.aloft ? 1.12 : 0.9) * r; this.clip('clang', { gain: 1.15, rate: q, into: at }); this.clip('clang', { gain: 0.5, rate: 0.52 * q, at: 0.004, into: at }); this.clip('anvil', { gain: 0.35, rate: 0.62 * r, time: 0.5, into: at }); this.tone({ from: 190, to: 88, time: 0.12, gain: 0.7, into: at }); break; } // her axe on something that won't give: a hard clang, and nothing of ice in it
      case 'wardup': { const at = this.place(e.point, player, 0.8, 120); this.clip('clang', { gain: 0.3, rate: 0.42, attack: 0.12, into: at }); this.clip('icecrunch', { gain: 0.5, rate: 0.55, time: 0.7, low: 1800, into: at }); this.puff({ from: 240, to: 900, time: 0.4, gain: 0.7, q: 0.7, attack: 0.2, into: at }); break; } // it closes over them
      case 'wardbreak': { const at = this.place(e.point, player, e.all ? 1.1 : 0.6, 160); if (e.all) { this.clip('icesmash2', { gain: 1.2, rate: 0.8 * r, into: at }); this.clip('clang', { gain: 0.5, rate: 0.6, time: 0.6, into: at }); } this.clip('icesmash', { gain: 0.9, rate: 1.2 * r, time: 0.8, into: at }); this.clip('icefall', { gain: 0.8, rate: 1.1 * r, at: 0.12, into: at }); break; } // off all of them at once
      case 'drumbreak': { const at = this.place(e.point, player, 1.1, 160, this.hits); this.cleave(r, 0.8); this.clip('chop2', { gain: 1.1, rate: 0.7 * r, into: at }); this.clip('treecrack', { gain: 0.9, rate: 1.2 * r, time: 0.7, into: at }); this.clip('bigdrum', { gain: 1.3, rate: 1.45, time: 0.5, bend: 0.6, into: at }); this.clip('icesmash', { gain: 0.7, rate: 0.9 * r, time: 0.9, at: 0.03, into: at }); if (e.giant) this.growl(VOICE, 'evade', 0.9 * r, e.giant, e.point, player); break; }
      case 'dull': this.cleave(r, 0.75); break; // the edge hits him, and he doesn't care
      case 'miss': this.puff({ from: 800, to: 500, time: 0.12, gain: 2.6, q: 2 }); break;
      case 'nohook': this.tone({ from: 240, to: 170, time: 0.07, gain: 0.5, type: 'triangle' }); this.puff({ from: 700, to: 400, time: 0.05, gain: 1.6, q: 1.5 }); break;
      case 'noburst': this.puff({ from: 900, to: 500, time: 0.1, gain: 2.6, q: 1.5 }); break;
      case 'jump': this.puff({ from: 500, to: 900, time: 0.12, gain: 1.8 }); break;
      case 'land': if (e.hard) { const k = Math.min(1.3, e.fall / 26); this.tone({ from: 120, to: 36, time: 0.4, gain: 1.1 * k }); this.clip('thump', { gain: 0.9 * k, rate: 0.72 * r }); this.clip('icecrunch', { gain: 0.45 * k, rate: 0.62 * r, at: 0.02, time: 0.5, low: 2600 }); this.puff({ from: 900, to: 160, time: 0.45, gain: 1.1 * k, q: 0.5 }); }
        this.puff({ from: 420, to: 140, time: 0.13, gain: Math.min(3, 0.4 + e.fall * 0.08), q: 0.7 }); break;
      case 'gust': this.puff({ from: 240, to: 900, time: 0.9, gain: 1.6, q: 0.7 }); this.puff({ from: 700, to: 2200, time: 1.1, gain: 0.6, q: 1.2, at: 0.15 }); break;
      case 'bounce': this.clip('thump', { gain: 0.9, rate: 1.05 * r, low: 1800 }); this.boot(0.8, r); break;
      case 'bump': if (e.hard) { this.clip('thump', { gain: 1.1, rate: 0.8 * r, low: 1400 }); this.clip('icebite', { gain: 0.5, rate: 0.7 * r, time: 0.16 }); } this.puff({ from: 300, to: 120, time: 0.16, gain: 2, q: 0.8 }); break;
      // Boots on timber: a dull knock with a bit of wood in it. A jump off is a harder one with a push of air.
      case 'wallrun': this.puff({ from: 900, to: 300, time: 0.12, gain: 1.4, q: 0.7 }); this.boot(0.7, r); this.footstep(e.giant ? 'ice' : 'wood', 1.2); break;
      case 'wallstep': { const on = player.wallRun ? player.wallRun.on : player.skim; this.footstep(on && on.giant ? 'ice' : 'wood', 1); break; }
      case 'footstep': this.footstep(e.on, e.k); break;
      // Snow breaking off a ledge: a soft crumple, then a dull patter as it lands. Several at once count as one.
      case 'shed': { const now = this.ctx.currentTime; if (now - (this.shedAt ?? -9) < 0.09) break; this.shedAt = now; const k = 0.7 + Math.min(0.6, (e.size || 0.3) * 0.8); this.clip('icecrunch', { gain: 0.7 * k, rate: 0.62 * r, time: 0.3, attack: 0.012, low: 1700 }); this.puff({ from: 300, to: 120, time: 0.2, gain: 0.7 * k, q: 0.7, at: 0.22, attack: 0.03 }); break; }
      case 'launch': this.puff({ from: 420, to: 1300, time: 0.4, gain: 0.8, q: 0.6, attack: 0.06 }); break; // off a roof's ridge
      case 'menu': this.menu(e.step); break;
      case 'wallslam': { const k = 0.75 + 0.4 * Math.min(1, e.speed / 40); this.tone({ from: 125 * r, to: 38, time: 0.36, gain: 1.05 * k }); this.clip('thump', { gain: 1 * k, rate: 0.8 * r }); this.boot(2.2 * k, 0.72 * r); this.clip(e.giant ? 'icecrack' : 'icecrunch', { gain: 0.35 * k, rate: 0.7 * r, at: 0.015, time: 0.4, low: 2200 }); this.puff({ from: 800, to: 170, time: 0.38, gain: 1 * k, q: 0.5 }); break; } // the hard landing, into timber: a deep thud and a wooden knock
      case 'wallslide': this.puff({ from: 900, to: 300, time: 0.12, gain: 0.7, q: 0.7 }); break; // then the wall run's own scraping, with no boots in it
      case 'vault': { const k = 0.8 + 0.3 * Math.min(1, (e.speed || 20) / 35); this.clip('chop2', { gain: 0.8 * k, rate: 0.95 * r, from: 0.012, time: 0.1, low: 3200 }); this.clip('thump', { gain: 0.75 * k, rate: 1.35 * r, time: 0.2, low: 1600 }); this.tone({ from: 190 * r, to: 70, time: 0.12, gain: 0.55 * k }); this.puff({ from: 500, to: 1900, time: 0.34, gain: 1.1 * k, q: 0.6, at: 0.04, attack: 0.1 }); this.puff({ from: 5200, to: 2600, time: 0.16, gain: 0.28, q: 0.5, at: 0.02 }); break; } // a palm slapped on wood, snow brushed off, and the air as she swings through
      case 'wallflip': this.puff({ from: 420, to: 1700, time: 0.36, gain: 1.1, q: 0.6, attack: 0.05 }); break; // over the top, head first
      case 'fireout': this.puff({ from: 900, to: 260, time: 0.35, gain: 0.45, q: 0.6, attack: 0.02 }); break; // her fire going out
      case 'walljump': if (e.how === 'slam') this.blast(r); if (e.big || player.flip && player.flip.slam && !player.flip.t) { this.tone({ from: 95, to: 190, time: 0.3, gain: 0.35 }); this.puff({ from: 500, to: 2400, time: 0.4, gain: 0.9, q: 0.6, attack: 0.03 }); } if (!(e.punch > 0)) this.shove(e, r, player); break;
      case 'slide': this.puff({ from: 1500, to: 420, time: 0.4, gain: 1.2, q: 0.5, attack: 0.02 }); this.puff({ from: 260, to: 110, time: 0.18, gain: 1.6, q: 0.7 }); break;
      case 'charge': { const at = this.place(e.point, player, 1, 200); this.puff({ from: 260, to: 1900, time: 0.8, gain: 1.7, q: 0.6, attack: 0.3, into: at }); this.puff({ from: 160, to: 420, time: 0.7, gain: 1.4, q: 0.6, attack: 0.2, into: at }); break; } // air tearing past her, louder as she comes
      case 'unhorse': this.cleave(r, 1); this.hexbreak({ how: 'cut', big: true, point: e.point }, player, 0.85 * r); this.neigh(e.point, player, r); break;
      case 'flap': this.flap(e, player, r); break;
      case 'speared': { const at = this.place(e.point, player, 1); this.clip('icebite', { gain: 1.1, rate: 0.8 * r, into: at }); this.clip('thump', { gain: 1.2, rate: 0.8 * r, into: at }); this.clip('icesnap', { gain: 0.9, rate: 0.7 * r, at: 0.03, into: at }); break; }
      case 'thrown': { const at = this.place(e.point, player, 0.8); this.clip('thump', { gain: 1, rate: 0.75 * r, low: 1200, into: at }); this.clip('icecrunch', { gain: 0.8, rate: 0.7 * r, time: 0.5, low: 2400, into: at }); break; }
      case 'call': this.growl(VOICE, 'call', r, e.giant, e.giant.point('mouth'), player); break;
      case 'alerted': this.alarm(r); break;
      // The valkyrie and the wolf. Each wants e.point, where the mouth is.
      case 'battlecry': this.battlecry(e.point, player, r); break;
      case 'howl': this.howl(e.point, player, r); break;
      case 'sniff': this.sniffs(e.point, player, r); break;
      case 'snarl': this.snarl(e.point, player, r, e.k ?? 1); break;
      // His jaws shut on her, his skull meets a wall, he comes down off a roof, and a leg or his tail comes off.
      case 'jaws': this.jaws(e.point, player, r, 1); break;
      case 'wolfbite': this.jaws(e.point, player, r, 1.3); this.clip('icesnap', { gain: 1.2, rate: 0.6 * r, time: 0.25 }); this.snarl(e.point, player, 1.15 * r, 1); break;
      case 'ram': { const at = this.place(e.point, player, 1.2, 150); this.clip('thump', { gain: 1.4, rate: 0.6 * r, into: at }); this.clip('chop2', { gain: 1.2, rate: 0.5 * r, into: at }); this.clip('icecrack', { gain: 1, rate: 0.8 * r, at: 0.03, into: at }); this.tone({ from: 110, to: 36, time: 0.45, gain: 1, into: at }); this.clip('snarl', { gain: 0.5, rate: 1.05 * r, time: 0.5, at: 0.12, into: at }); break; }
      case 'pawland': { const at = this.place(e.point, player, 0.9, 110); this.clip('thump', { gain: 0.8, rate: 0.75 * r, low: 1100, into: at }); this.clip('icecrunch', { gain: 0.5, rate: 0.7 * r, time: 0.3, low: 2400, into: at }); break; }
      case 'maim': { this.sever(r); this.clip('snarl', { gain: 0.9, rate: 1.1 * r, time: 0.5, at: 0.05, into: this.place(e.point, player, 1) }); break; }
      // The laser giant: old ice creaking as his eye opens, a war drum with a beep on every beat that closes in, then the beam.
      case 'stare': { const at = this.place(e.giant && e.giant.source, player, 1, 260); this.clip('treecreak', { gain: 0.8, rate: 0.62 * r, time: 1.6, into: at }); this.clip('icecrack', { gain: 0.6, rate: 0.6 * r, at: 0.55, into: at }); break; }
      case 'lock': { const k = e.k, at = this.place(e.point, player, 1, 420); this.warDrum(0.7 + 0.3 * k, at); this.tone({ from: 620 + 330 * k, time: 0.12, gain: 0.2 + 0.12 * k, into: at }); break; }
      case 'brew': this.brewing(this.place(e.point, player, 1, 420), e.time || STARE.hold); break;
      case 'beam': this.laser(this.place(e.point, player, 1, 420), r); break;
      case 'beamback': this.laser(this.place(e.from, player, 1, 420), 1.25 * r); break;
      case 'burned': this.clip('icesmash', { gain: 1.3, rate: 1.1 * r }); this.clip('zap', { gain: 0.9, rate: 0.7 * r }); this.tone({ from: 190, to: 40, time: 0.5, gain: 1 }); break;
      // The witch: a whirl of snow with chimes in it as she comes or goes, a chord that swells while she gathers, the throw, and a chime that comes quicker and higher as her spell gets near.
      case 'appear': case 'fade': { const at = this.casts(e.giant, this.place(e.point, player, 1.1, 170)), up = e.type === 'appear', notes = [1175, 2093, 1397, 2349, 1568, 1865]; for (let i = 0; i < 5; i++) this.puff({ from: up ? 500 + 260 * i : 1500 - 230 * i, to: up ? 900 + 300 * i : 700 - 90 * i, time: 0.36, gain: 0.9 * Math.sin((i + 1) / 6 * 3.14), q: 0.7, at: i * 0.27, attack: 0.15, into: at }); for (let i = 0; i < 9; i++) this.glass(notes[(up ? i : 8 - i) % 6] * (i % 2 ? 1.5 : 1), 0.5, 0.05, 0.12 + 1.3 * (i / 9) ** 1.2, at); break; }
      case 'gather': this.gathering(this.casts(e.giant, this.place(e.point, player, 1.2, 190)), r, e.giant?.grand ? { time: GRAND.ice.gather } : {}); break;
      // The big witch raises the dead: a low chant that climbs for as long as it takes (GRAND.raise), ice grinding together and a growl coming back under it, with a few of the small witch's chimes over it. It stops the moment she does.
      // Mike, of the first take: "there's like an icy resurrection sound. I think that might be fine if it's just a little bit louder... Just throw like just a twinge of the... not giant witch sound". Its first seconds were the quiet part, so that's where most of it was added.
      case 'raise': {
        const at = this.casts(e.giant, this.place(e.point, player, e.giant?.aloft ? 1.5 : 1.9, 420)), T = e.giant?.aloft ? HEX.dead.raise : GRAND.raise; // the small one's is shorter and not as loud
        [73, 110, 147, 220, 349].forEach((f, i) => { for (let k = 0; k < 13; k++) this.tone({ from: f * (1 + 0.035 * k), to: f * (1.03 + 0.035 * k), time: 0.75, gain: (0.13 + 0.03 * k) / (1 + 0.5 * i), at: k * T / 13, type: i < 2 ? 'triangle' : 'sine', into: at }); });
        for (let k = 0; k < 10; k++) this.clip(k % 2 ? 'icecrack' : 'icecrunch', { gain: 0.62 + 0.05 * k, rate: (0.6 + 0.05 * k) * r, at: k * T / 10, into: at }); for (const [k, u] of [[0.6, 0.2], [0.9, 0.5], [1.2, 0.75]]) this.clip('bear', { gain: k, rate: 0.5, at: T * u, into: at });
        for (let k = 0; k < 10; k++) this.glass([1175, 1397, 1568, 1865, 2093, 2349][k % 6] * (1 + k / 24), 0.6, 0.07 + 0.008 * k, 0.05 + T * (k / 10) ** 0.85, at); break; }
      // The winter sun: what the ice tracker sounds like, as she gathers and as it flies, only strummed a little. Two rounds of bells of her own were turned down. Mike: "sound like you just unlocked something, not attack incoming", then "still not what i'm looking for. something similar to the ice tracker thing but just a little strummy might be fine".
      case 'shine': { const small = e.giant?.aloft; this.gathering(this.casts(e.giant, this.place(e.point, player, small ? 1.7 : 2.3, 320)), r, { time: (small ? HEX : GRAND).sun.build, strum: STRUM }); break; }
      case 'volley': this.flung(this.place(e.point, player, e.giant?.aloft ? 1.4 : 1.7, 320), r, STRUM); if (!e.giant?.aloft && e.n < GRAND.sun.bursts - 1) this.gathering(this.casts(e.giant, this.place(e.point, player, 1.7, 320)), r, { time: GRAND.sun.gap - 0.2, strum: STRUM, after: 0.2 }); break; // and the next wave is on its way
      case 'shinestop': { const at = this.place(e.point, player, 1.2, 260); this.silence(e.giant); this.clip('icecrack', { gain: 1, rate: 1.2 * r, into: at }); [1175, 880, 587].forEach((f, i) => this.glass(f, 0.3, 0.12, i * 0.05, at)); break; }
      // Nineteen of them can break in a moment, so only some are heard.
      case 'shardbreak': { const now = this.ctx.currentTime; if (!e.hit && now - (this.sharded ?? -9) < 0.09) return; this.sharded = now; const at = this.place(e.point, player, e.hit ? 1.3 : 0.9, 90); this.clip('icesmash2', { gain: e.hit ? 1 : 0.55, rate: (0.9 + 0.3 * Math.random()) * r, into: at }); break; }
      case 'dazzled': { const at = this.place(e.point, player, 1.2, 220); this.clip('icecrack', { gain: 1.2, rate: 0.8 * r, into: at }); this.clip('icesmash2', { gain: 0.7, rate: 1.2 * r, into: at }); this.glass(880, 0.8, 0.25, 0.04, at); break; }
      // Her claws: the fingers crack as they grow, and the air tears as they come round. The crack is the warning.
      case 'clawready': { const at = this.place(e.point, player, 1.3, 90); for (const [t, k] of [[0, 1], [0.07, 1.25], [0.13, 1.5], [0.2, 1.8]]) this.clip('icesnap', { gain: 0.8, rate: 0.8 * k * r, at: t, time: 0.16, into: at }); this.glass(622, 0.5, 0.2, 0, at); this.glass(740, 0.45, 0.2, 0.12, at); this.puff({ from: 500, to: 2600, time: 0.5, gain: 0.7, q: 1.4, attack: 0.3, into: at }); break; }
      case 'claw': { const at = this.place(e.point, player, 1.3, 90); for (let i = 0; i < 4; i++) this.puff({ from: (4200 - 500 * i) * r, to: 900, time: 0.2, gain: 1.1, q: 2.2, at: 0.018 * i, attack: 0.03, into: at }); break; }
      // One of hers is about to get up again: the heap cracks, faster and faster.
      case 'stirs': { const at = this.place(e.point, player, 1.3, 140); for (const [t, k] of [[0, 0.6], [0.3, 0.7], [0.52, 0.8], [0.68, 0.95], [0.8, 1.1]]) this.clip('icecrack', { gain: 0.9, rate: k * r, at: t * TETHER.stirs, into: at }); this.tone({ from: 46, to: 92, time: TETHER.stirs, gain: 0.6, into: at }); break; }
      case 'raisestop': { const at = this.place(e.point, player, 1.3, 260); this.silence(e.giant); this.clip('icecrack', { gain: 1.1, rate: 0.7 * r, into: at }); this.knell(139, 0.35, 0.4, 0, at); this.clip('icefall', { gain: 0.9, rate: 0.9 * r, at: 0.08, into: at }); break; } // the bell cracks, and what he was made of so far comes down
      // Her head's off: bells run down, and each of hers falls to it.
      case 'unraise': { const at = this.place(e.point, player, 1.9, 420); [277, 220, 175, 147, 104].forEach((f, i) => { this.knell(f, 0.9 + 0.35 * i, 0.3 + 0.03 * i, 0.1 + 0.13 * i, at); this.glass(f * 4, 0.5, 0.12, 0.13 + 0.13 * i, at); }); break; }
      case 'crumble': { const at = this.place(e.point, player, 1.4, 260); this.silence(e.giant); this.clip('icecrack', { gain: 0.9, rate: 0.8 * r, into: at }); this.clip('icefall', { gain: 1.2, rate: 0.75 * r, at: 0.05, into: at }); break; }
      case 'raised': if (e.nth) { this.clip('icesmash', { gain: 0.8, rate: 0.6 * r, at: 0.08 * e.nth, into: this.place(e.point, player, 1.3, 260) }); break; } else { const at = this.place(e.point, player, 1.6, 340); this.clip('icesmash', { gain: 1.1, rate: 0.7 * r, into: at }); this.tone({ from: 120, to: 36, time: 0.5, gain: 0.9, into: at }); [587, 880, 1175].forEach((f, i) => this.glass(f, 1.1, 0.13, 0.03 * i, at)); break; }
      case 'throw': this.flung(this.place(e.point, player, 1.3, 220), r); break;
      case 'seek': { const k = e.k, at = this.place(e.point, player, 1.2, 160); this.glass(760 + 640 * k ** 1.5, 0.22 - 0.08 * k, 0.12 + 0.24 * k, 0, at); this.puff({ from: 1600 + 1800 * k, to: 2600 + 2600 * k, time: 0.14, gain: 0.15 + 0.55 * k * k, q: 1.2, attack: 0.05, into: at }); break; }
      case 'parryready': this.makeWay(); [2637, 3951].forEach((f, i) => { this.tone({ from: f, time: 0.16, gain: 0.34 - 0.1 * i, at: 0.028 * i }); this.tone({ from: f * 2.76, time: 0.05, gain: 0.1, at: 0.028 * i }); }); break; // the twinkle on her ice: a tiny bright "ting", close by, since it's about your timing
      case 'parry': if (e.more) { this.clip('icesmash', { gain: 0.3, rate: 1.5 * r }); break; } /* it went back along with another one */ this.supercharge(); if (e.beam) { // her ring on top, and low under it his beam caught on steel, with a hum that bends up as it turns round, and out it goes again (beamback)
        this.clip('icesmash', { gain: 0.45, rate: 0.95 * r }); this.clip('zap', { gain: 0.5, rate: 0.75 * r }); this.tone({ from: 120, to: 38, time: 0.4, gain: 0.9 }); this.tone({ from: 160 * r, to: 1250 * r, time: 0.2, gain: 0.14, type: 'sawtooth' }); break; }
        this.clip('icesmash', { gain: 0.5, rate: 1.25 * r }); this.tone({ from: 150, to: 45, time: 0.35, gain: 0.8 }); this.puff({ from: 900, to: 4800, time: 0.7, gain: 0.45, q: 0.8, at: 0.4, attack: 0.05 }); break;
      case 'spellhit': this.clip('icesmash', { gain: 1, rate: 0.95 * r }); this.clip('icecrunch', { gain: 0.7, rate: 0.8 * r, at: 0.03 }); this.tone({ from: 170, to: 42, time: 0.4, gain: 0.9 }); this.glass(1175, 0.7, 0.2); break;
      case 'scorched': { const at = this.place(e.point, player, 1.2, 160); this.clip('zap', { gain: 1, rate: 0.8 * r, into: at }); this.clip('icesmash2', { gain: 0.6, rate: 1.1 * r, into: at }); break; }
      case 'spellbreak': { const at = this.place(e.point, player, 1, 120); this.clip('icesmash2', { gain: 0.8, rate: 1.25 * r, into: at }); this.clip('icefall', { gain: 0.35, rate: 1.3 * r, at: 0.08, time: 0.7, into: at }); this.glass(1397, 0.5, 0.12, 0, at); break; }
      case 'icebreak': this.clip('icesmash', { gain: e.how === 'out' ? 0.8 : 1.2, rate: (e.how === 'out' ? 1.25 : 1) * r, time: 1.1 }); this.clip('icecrack', { gain: 0.8, rate: 1.3 * r }); this.clip('icefall', { gain: 0.6, rate: 1.2 * r, at: 0.1 }); if (e.how !== 'out') this.tone({ from: 130, to: 42, time: 0.3, gain: 0.9 }); break;
      case 'frozen': this.clip('icedeep', { gain: 1.1, rate: 1.2 * r, time: 0.9 }); for (const [at, k] of [[0, 1], [0.09, 1.3], [0.2, 1.7]]) this.clip('icecrack', { gain: 0.8, rate: 0.9 * k * r, at, time: 0.3 }); this.puff({ from: 5200, to: 1400, time: 0.6, gain: 0.5, q: 0.8 }); break;
      case 'ropegrab': { const at = this.place(e.point, player, 1); this.clip('snap', { gain: 0.9, rate: 0.7 * r, time: 0.2, into: at }); this.clip('latch', { gain: 0.8, rate: 0.6 * r, into: at }); this.clip('treecreak', { gain: 0.8, rate: 1.5 * r, at: 0.1, time: 1.5, into: at }); this.growl(VOICE, 'evade', 0.8 * r, e.giant, e.giant.point('mouth'), player); break; } // his fist shuts on it, and the rope groans
      case 'roar': this.growl(VOICE, e.mood, r, e.giant, e.giant.point('mouth'), player); break;
      case 'step': { if (quietFall(e)) break; const v = far(e.giant.pos, 75) * (e.heavy ? 1 : 0.55); this.tread(e, r, player); if (e.heavy && e.giant.dead && v > 0.01) { this.thud(this.place(e.giant.pos, player, 1.15, 110, this.hits), r); this.clip('icesmash', { gain: 0.45 * v, rate: 0.6 * r, at: 0.05, low: 2600 }); } if (v > 0.01) { this.tone({ from: 86 * r, to: 34, time: 0.55, gain: 1.1 * v }); this.puff({ from: 320, to: 90, time: 0.3, gain: 0.9 * v, q: 0.6 }); this.puff({ from: 240, to: 150, time: 0.9, gain: 0.25 * v, q: 0.6, at: 0.1, attack: 0.08 }); } break; }
      // Out of the ground: a low rumble that builds under the snow, each fist breaking through, then the whole crust going and a deep growl.
      case 'burrow': { const v = far(e.point, 95); if (v < 0.01) break;
        if (!e.dig) { this.tone({ from: 38 * r, to: 52, time: 0.9, gain: 0.9 * v }); this.puff({ from: 90, to: 210, time: 0.85, gain: 1.7 * v, q: 0.5, type: 'lowpass', attack: 0.55 }); this.clip('icedeep', { gain: 0.8 * v, rate: 0.6 * r, attack: 0.3, time: 1.1 }); for (const [at, k] of [[0.18, 0.4], [0.36, 0.55], [0.5, 0.8]]) this.clip('icecrack', { gain: 0.5 * k * v, rate: 0.7 * r, at, time: 0.25, low: 3200 }); break; }
        const big = e.dig === 3; this.tone({ from: big ? 88 : 110 * r, to: 32, time: big ? 0.8 : 0.4, gain: (big ? 1.3 : 0.9) * v }); this.clip('icecrunch', { gain: (big ? 1 : 0.8) * v, rate: (big ? 0.55 : 0.8) * r, time: 0.6, low: 3000 }); this.clip('thump', { gain: 0.8 * v, rate: big ? 0.5 : 0.75 * r }); this.puff({ from: 1900, to: 300, time: big ? 0.9 : 0.4, gain: (big ? 1.1 : 0.8) * v, q: 0.4, attack: 0.003 });
        if (big) { this.clip('icefall', { gain: 0.6 * v, rate: 0.7 * r, at: 0.12 }); this.growl(VOICE, 'knee', 0.78 * r, e.giant, e.point, player); this.puff({ from: 700, to: 260, time: 1.7, gain: 0.5 * v, q: 0.4, at: 0.35, attack: 0.4 }); } break; }
      case 'grip': case 'seated': { const v = far(e.point, 90) * (e.k || 1.2); if (v > 0.01) { this.clip('thump', { gain: 1.1 * v, rate: 0.9 * r, low: 1400 }); this.clip('icecrunch', { gain: 0.7 * v, rate: 0.7 * r, time: 0.3, low: 2600 }); this.tone({ from: 150 * r, to: 60, time: 0.25, gain: 0.5 * v }); this.puff({ from: 1300, to: 500, time: 0.35, gain: 0.35 * v, q: 0.7, at: 0.05, attack: 0.03 }); } break; } // a big hand or foot takes hold of a wall
      case 'drop': { if (e.fall) { this.thud(this.place(e.points[0], player, e.knee ? 0.62 : 1.15, 110, this.hits), r); break; } /* one knee is softer: it comes right after the cut that did it, and the cut has to win */ const v = far(e.giant.pos, 80) * e.k; if (v > 0.01) { this.tone({ from: 92 * r, to: 30, time: 0.6, gain: 1.25 * v }); this.clip('thump', { gain: 0.9 * v, rate: 0.55 * r }); this.clip('icecrunch', { gain: 0.45 * v, rate: 0.6 * r, at: 0.01, time: 0.4, low: 1800 }); this.puff({ from: 420, to: 80, time: 0.42, gain: 1.2 * v, q: 0.5 }); this.puff({ from: 2600, to: 900, time: 0.5, gain: 0.35 * v, q: 0.4, at: 0.05, attack: 0.05 }); } break; } // knees, hands or its whole backside: tons of ice into packed snow
      case 'gape': { const v = far(e.giant.pos, 55); if (v > 0.01) { this.puff({ from: 300, to: 1500, time: 0.5, gain: 1.5 * v, q: 0.9, attack: 0.38 }); this.puff({ from: 150, to: 420, time: 0.55, gain: 1.2 * v, q: 1.6, attack: 0.3 }); this.clip('icesnap', { gain: 0.35 * v, rate: 0.6 * r, time: 0.2, into: this.place(e.giant.point('mouth'), player, 1) }); } break; } // the jaw cracks open and it draws breath
      case 'attack': { const v = far(e.giant.pos, 45); if (e.kind === 'rope') { this.growl(VOICE, 'rope', 0.72 * r, e.giant, e.giant.point('mouth'), player); for (const [at, g] of [[0.1, 0.5], [0.35, 0.7]]) this.clip('treecreak', { gain: g, rate: 1.9 * r, at, time: 0.3, into: this.place(e.giant.point('mouth'), player, 1) }); break; } /* a long low growl, and the rope creaks quicker as his hand comes: you hear it with your back turned */ if (e.kind === 'back') { this.growl(VOICE, 'evade', 0.9 * r, e.giant, e.giant.point('mouth'), player); break; } if (e.kind === 'stomp' && v > 0.01) { this.clip('treecreak', { gain: 0.9 * v, rate: 0.75 * r, time: 0.7 }); this.clip('icecrack', { gain: 0.45 * v, rate: 0.6 * r, at: 0.12 }); this.puff({ from: 260, to: 1100, time: 0.75, gain: 1.1 * v, q: 0.9, attack: 0.6, at: 0.1 }); break; } /* its leg creaks up over you, and the air rises till it lands */ if (e.kind === 'bite') { if (v > 0.01) { this.puff({ from: 240, to: 620, time: 0.5, gain: 0.85 * v, q: 1.4, attack: 0.35 }); this.tone({ from: 340, to: 120, time: 0.09, gain: 0.85 * v, type: 'triangle', at: 0.6 }); this.puff({ from: 2100, to: 700, time: 0.07, gain: 1.02 * v, q: 1.5, at: 0.6 }); } break; } if (e.kind === 'grab' && e.giant.warrior) this.growl(VOICE, 'evade', 0.8 * r, e.giant, e.giant.point('mouth'), player); /* at speed she's far off when his arm starts, so you hear him too */ if (e.strike) break; if (v > 0.01) this.puff({ from: 160, to: 420, time: 0.42, gain: 0.935 * v, q: 1.2, attack: 0.18 }); break; }
      case 'swipe': { const into = this.place(e.point, player, 2.2, 90); this.puff({ from: 190, to: 620, time: 0.4, gain: 1.3, q: 0.8, attack: 0.2, into }); this.puff({ from: 520, to: 1500, time: 0.26, gain: 0.75, q: 1.1, attack: 0.16, at: 0.1, into }); break; } // a whole arm of ice through the air
      case 'grabbed': this.tone({ from: 120, to: 48, time: 0.4, gain: 1.26 }); this.clip('icecrunch', { gain: 0.9, rate: 0.6 * r, time: 0.8 }); this.clip('icecrack', { gain: 0.5, rate: 0.5, at: 0.12 }); this.puff({ from: 1300, to: 220, time: 0.22, gain: 1.54, q: 0.7 }); this.puff({ from: 420, to: 260, time: 0.5, gain: 0.49, q: 1.5, at: 0.12, attack: 0.1 }); break;
      case 'tug': if (e.ice) { this.clip('icecrack', { gain: 0.55, rate: (1.15 + 0.5 * (e.k || 0)) * r, time: 0.16 }); this.puff({ from: 2600 * r, to: 1500, time: 0.05, gain: 0.5, q: 1.4 }); break; } this.clip('icecrunch', { gain: 0.5, rate: 1.15 * r, time: 0.16 }); this.puff({ from: 900 * r, to: 420, time: 0.07, gain: 1.1, q: 1.2 }); break;
      // Trees: the axe in the trunk, the creak and the cracks as it goes over, and the crash. The last one also covers a tree going to pieces on a giant.
      case 'treeshakes': { const g = this.place(e.point, player, 1); this.clip('icecrunch', { gain: 0.9, rate: 0.5 * r, time: 0.5, attack: 0.02, low: 1300, into: g }); break; } // all its snow coming down
      // Mike, 01-01: "a wood chop sound when you chop the tree. Right now, there's just like some weird bamboo echo thing." So a real axe in a log, the same one again slower for the weight of it, and no echo.
      case 'treehit': { const g = this.place(e.point, player, 1, 90, this.out, true), n = (this.chops = !this.chops) ? 'axe1' : 'axe2', k = e.big ? 0.82 : 0.95; this.clip(n, { gain: 2.5, rate: k * r, into: g }); this.clip(n, { gain: e.big ? 2.8 : 1.9, rate: 0.5 * k * r, time: 0.22, low: 900, into: g }); this.tone({ from: e.big ? 105 : 125, to: 55, time: 0.1, gain: e.big ? 0.7 : 0.4, into: g }); break; }
      case 'treegoes': { const g = this.place(e.point, player, 1); this.clip('treecreak', { gain: 0.8, rate: 0.85 * r, time: 1.4, attack: 0.05, into: g }); this.clip('treecrack', { gain: 0.95, rate: r, at: 0.25, from: 0.2, attack: 0.1, into: g }); break; }
      case 'treeslides': { const g = this.place(e.point, player, 1); this.clip('treecreak', { gain: 0.6, rate: 0.6 * r, time: 1.6, attack: 0.15, into: g }); this.puff({ from: 900, to: 500, time: 1.4, gain: 0.35, q: 0.6, attack: 0.3 }); break; }
      case 'treelands': { const g = this.place(e.point, player, 1.15, 130); this.clip('treecrash', { gain: 1.4, rate: 0.95 * r, into: g }); this.clip('thump', { gain: 0.9, rate: 0.45 * r, low: 900, into: g }); break; }
      case 'treebreaks': { const g = this.place(e.point, player, 1.1, 130); this.clip('treecrash', { gain: 1.1, rate: 1.2 * r, time: 1.3, into: g }); this.clip('treecrack', { gain: 0.9, rate: 1.3 * r, from: 1, time: 0.8, into: g }); this.clip('chop2', { gain: 1, rate: 0.6 * r, into: g }); break; }
      case 'stun': this.tone({ from: 130, to: 42, time: 0.4, gain: 1.2 }); this.puff({ from: 700, to: 120, time: 0.3, gain: 2.4, q: 0.6 }); if (e.kind === 'stomp') this.clip('thump', { gain: 1, rate: 0.6 * r }); break;
      case 'dead': if (e.how === 'frozen') { this.clip('icesmash', { gain: 1.4, rate: 0.8 * r }); this.clip('icesmash2', { gain: 1, rate: 0.65 * r, at: 0.03 }); this.clip('icefall', { gain: 0.9, rate: 0.9 * r, at: 0.12 }); this.tone({ from: 140, to: 36, time: 0.6, gain: 1.1 }); this.glass(1175, 0.9, 0.16, 0.05); break; }
        if (e.how === 'stomped') { // the foot, the snow packed hard under it, and the ice of its leg groaning as the weight comes on
        this.clip('thump', { gain: 1.4, rate: 0.62 * r }); this.clip('icecrunch', { gain: 1.2, rate: 0.6 * r, time: 0.7, low: 3500 }); this.puff({ from: 2400, to: 260, time: 0.55, gain: 1.6, q: 0.5 }); this.clip('icefall', { gain: 0.35, rate: 0.8 * r, at: 0.15, time: 0.8 }); this.clip('treecreak', { gain: 0.5, rate: 0.8 * r, at: 0.5, time: 0.9 }); }
        this.puff({ from: 900, to: 90, time: 0.6, gain: 0.9, q: 0.7 }); this.tone({ from: 120, to: 38, time: 0.7, gain: 0.6 }); break;
    }
  }
  // One boot coming down: snow that crunches, a snowy roof with the boards under it, a timber wall, or a giant's icy skin. Each recording holds six steps, and the same one never plays twice in a row. `k` is how hard.
  footstep(on, k = 1) {
    let i = Math.floor(Math.random() * 5); if (i >= (this.stepped ?? 5)) i++; this.stepped = i; const cut = { from: i * 0.3, time: 0.29, rate: 0.93 + 0.14 * Math.random() }, v = k * (0.85 + 0.3 * Math.random());
    if (on === 'ice') { this.clip('icebite', { gain: 0.3 * v, rate: 1.25 * cut.rate, time: 0.1, low: 5000 }); this.clip('stepwood', { ...cut, gain: 0.5 * v, low: 900 }); return; }
    if (on !== 'snow') this.clip('stepwood', { ...cut, gain: (on === 'roof' ? 0.75 : 1.15) * v }); if (on !== 'wood') this.clip('stepsnow', { ...cut, low: 1500, gain: (on === 'roof' ? 0.28 : 0.45) * v }); // pressed snow: the sharp crackle on top is taken off
  }
  // A giant's step from further off: a dull thud from where it is, softer and duller the further away. Close by, the full step covers it.
  tread(e, r, player) {
    const d = e.giant.pos.distanceTo(player.pos), k = clampv(1 - d / 230) * clampv((d - 15) / 45); if (k < 0.02) return; const g = this.place(e.giant.pos, player, (e.heavy ? 0.7 : 0.42) * k, 230), dull = 1 - 0.55 * clampv(d / 200);
    this.tone({ from: 82 * r, to: 38, time: 0.42, gain: 1, into: g }); this.clip('thump', { gain: 0.9, rate: 0.5 * r, low: 620 * dull, into: g }); this.puff({ from: 300 * dull, to: 90, time: 0.34, gain: 1.1, q: 0.6, into: g });
  }
  // The steady sounds follow what the player is doing.
  update(her, dead) {
    const p = onFoot(her);
    if (!this.ctx) return; this.watch(); if (her.footfall && her.footfall !== this.heard) { this.heard = her.footfall; if (!dead) this.footstep(her.footfall.on, her.footfall.k); } const t = this.ctx.currentTime, set = (n, v, k = 0.06) => n.setTargetAtTime(v, t, k), s = dead ? 0 : clampv((p.speed - 9) / 42);
    const fast = clampv((p.speed - 20) / 40), reel = !dead && p.reeling;
    set(this.wind.g.gain, 0.5 * s ** 1.3, 0.12); set(this.wind.b.frequency, (170 + 620 * fast) * this.rate, 0.12);
    const on = p.wallRun || p.skim, dug = on && on.braking, drag = !dead && (on && on.kind === 'side' || p.wallSlide), knees = !dead && p.grounded && p.sliding; set(this.scrape.g.gain, dug ? 0.3 + 0.35 * fast : drag ? 0.1 + 0.08 * fast : knees ? 0.2 + 0.22 * fast : 0, 0.04); set(this.scrape.b.frequency, (dug ? 700 + 900 * fast : drag ? 1500 + 900 * fast : 520 + 900 * fast) * this.rate, 0.08);
    if (this.lit && !dead && !(her.burning && her.burning.level)) this.play({ type: 'fireout' }, her); this.lit = !dead && !!(her.burning && her.burning.level);
    const fire = !dead && her.burning && her.burning.level ? her.burning : null; set(this.blaze.g.gain, fire ? (0.1 + 0.1 * (fire.level - 1)) * fire.k * (0.75 + 0.25 * Math.sin(t * 23) * Math.sin(t * 9.1)) * (1 + 0.8 * fire.flare) : 0, 0.05); set(this.blaze.b.frequency, fire && fire.level > 1 ? 300 : 520, 0.1);
    // It stops the moment you let go.
    set(this.reel.gain, reel ? 0.17 + 0.13 * fast : 0, 0.025); set(this.reelTone.frequency, 2600 + 2600 * fast); if (this.reelRun) set(this.reelRun.playbackRate, 0.62 + 0.6 * fast, 0.1);
    set(this.rush.g.gain, reel ? 0.07 + 0.07 * fast : 0, 0.03); set(this.rush.b.frequency, 1300 + 1300 * fast); set(this.drum.g.gain, reel ? 0.24 + 0.14 * fast : 0, 0.03); set(this.drum.b.frequency, 180 + 120 * fast);
  }
}

// One entry per sound, for the sound board: what it is and the event that plays it.
const at = (x = 0, z = -8) => ({ pos: V(x, 0, z), forward: V(0, 0, -1), point: () => V(x, 14, z) }), here = () => V(0, 0, -6);
const hurt = { giant: at(), point: here() }, ice = [['Mix', 'mix'], ['Axe', 'axe'], ['Crush', 'crush']], voices = [['Beast', 'beast'], ['Bear', 'bear']], kill = (rank, k) => ({ type: 'kill', rank, speed: { killed: 18, melted: 22, iced: 36, shattered: 48 }[rank], ice: k, ...hurt });
// The ones waiting on a pick.
export const PICK = [
  ['Cutting a Leg or a Hand', [...['Today’s', '1. Crunch', '2. Snap', '3. Crush'].map((n, take) => [n, { type: 'knee', take, voice: null, ...hurt }]), ['A Hit That Does Nothing (New)', { type: 'dull', ...hurt }], ['The Kill, to Compare', { type: 'kill', rank: 'iced', ...hurt }]]],
  ...ice.map(([n, k], i) => [`${i + 1}. ${n} Ice`, [['Melted', kill('melted', k)], ['Sliced and Iced', kill('iced', k)], ['Shattered', kill('shattered', k)], ['Small Cut', { type: 'evade', ice: k, voice: null, ...hurt }]]]),
  ...voices.map(([n, k], i) => [`${i + 4}. ${n} Growl`, [['Hand', { type: 'evade', voice: k, ...hurt }], ['Leg', { type: 'knee', voice: k, ...hurt }]]]),
];
export const BOARD = [
  ['Menu: Move', { type: 'menu', step: 'move' }], ['Menu: Choose', { type: 'menu', step: 'choose' }], ['Hook Fires', { type: 'fire', side: 0 }], ['Hook Bites a Wall', { type: 'attach', side: 0, point: here() }], ['Hook Bites a Giant', { type: 'attach', point: here(), giant: at() }], ['Hook Lets Go', { type: 'release' }], ['Arm Turns into a Hook', { type: 'reshape', form: 'hook' }], ['Arm Turns into an Axe', { type: 'reshape', form: 'axe' }], ['Hook Out of Reach', { type: 'nohook' }],
  ['Laser Giant: Takes Hold of a Wall', { type: 'grip' }], ['Laser Giant: Sits Down', { type: 'seated' }], ['Laser Giant: His Eye Opens', { type: 'stare' }], ['Laser Giant: Drum and Beep, Just Starting', { type: 'lock', k: 0 }], ['Laser Giant: Drum and Beep, About to Fire', { type: 'lock', k: 1 }], ['Laser Giant: His Light Runs Back In, Just Before the Beam', { type: 'brew' }], ['Laser Giant: the Beam', { type: 'beam' }], ['Parry: the Laser', { type: 'parry', beam: true }], ['Laser Giant: His Beam, Sent Back', { type: 'beamback' }], ['Laser Giant: the Beam Hits Another Enemy', { type: 'scorched', point: here() }], ['Laser Giant: the Beam Hits You', { type: 'burned' }],
  ['The Wind Past the Big Wall', { type: 'gust' }], ['Witch: She Spins In', { type: 'appear', point: here() }], ['Witch: She Fades Away', { type: 'fade', point: here() }], ['Big Witch: Raising the Dead', { type: 'raise', point: here() }], ['Big Witch: Stopped Halfway', { type: 'raisestop', point: here() }], ['Queen of the Dead: One of Hers Is About to Get Up Again', { type: 'stirs', point: here() }], ['Big Witch: Her Claws Come Out', { type: 'clawready', point: here() }], ['Big Witch: She Claws at You', { type: 'claw', point: here() }], ['Big Witch: a Star Stuns Her', { type: 'dazzled', point: here() }], ['Big Witch: She Lights Her Fan', { type: 'shine', point: here() }], ['Big Witch: Her Icicles Fly', { type: 'volley', n: 0, point: here() }], ['Big Witch: Her Fan Goes Dark', { type: 'shinestop', point: here() }], ['Big Witch: an Icicle Breaks', { type: 'shardbreak', point: here() }], ['Big Witch: They Get Up', { type: 'raised', point: here() }], ['Big Witch: They Fall With Her', { type: 'unraise', point: here() }], ['Big Witch: One of Hers Crumbles', { type: 'crumble', point: here() }], ['Witch: Gathering Her Spell', { type: 'gather', point: here() }], ['Witch: the Throw', { type: 'throw', point: here() }], ['Witch: Her Spell, Far Off', { type: 'seek', k: 0, point: here() }], ['Parry: a Slash Would Send It Back', { type: 'parryready' }], ['Witch: Her Spell, Nearly on You', { type: 'seek', k: 1, point: here() }], ['Parry: the Witch’s Spell', { type: 'parry' }], ['Witch: Her Spell Hits You', { type: 'spellhit' }], ['Witch: Her Spell Breaks', { type: 'spellbreak', point: here() }], ['Witch: You Turn to Ice', { type: 'frozen' }], ['Witch: You Fight the Ice', { type: 'tug', ice: true, k: 0.5 }], ['Witch: You Break Out of the Ice', { type: 'icebreak', how: 'out' }], ['Witch: You Crash in the Ice', { type: 'icebreak', how: 'crash' }], ['Witch: You Shatter', { type: 'dead', how: 'frozen' }], ['Witch: a Piece of You Lands', { type: 'icetap', big: 0.3, hard: 10, point: here() }], ['Witch: Both Axes Land', { type: 'kill', rank: 'iced', giant: { ...at(), aloft: true }, point: here() }], ['Witch: Second Axe Lands', { type: 'kill', rank: 'killed', light: true, giant: { ...at(), aloft: true }, point: here() }], ['Witch: Her Own Spell Freezes Her', { type: 'kill', rank: 'returned', sent: true, giant: { ...at(), aloft: true }, point: here() }], ['Witch: Cut in Two, She Breaks', { type: 'hexbreak', how: 'cut', big: false, point: here() }], ['Witch: She Crumbles', { type: 'hexbreak', how: 'crumble', big: false, point: here() }], ['Witch: Frozen, She Bursts', { type: 'hexbreak', how: 'sent', big: true, point: here() }],
  ['War Drummer: His Horn', { type: 'horn' }], ['War Drummer: Swings the Drum Round', { type: 'drumup' }], ['War Drummer: A Beat', { type: 'beat', side: 'R' }], ['War Drummer: The Other Hand', { type: 'beat', side: 'L' }], ['War Drummer: Black Closes Over Them', { type: 'wardup' }], ['War Drummer: Slash on Someone He Protects', { type: 'ward', ...hurt }], ['War Drummer: The Black Breaks Off Everybody', { type: 'wardbreak', all: true }], ['War Drummer: His Drum Breaks', { type: 'drumbreak', ...hurt }],
  ['Slash That Does Nothing to Him', { type: 'dull', ...hurt }], ['Pulverized, the Second Blast', { type: 'pulverized' }], ['Pulverized, One Piece Going Off', { type: 'pop', big: 1.6 }], ['You Lose a Heart', { type: 'hurt' }], ['Valkyrie: Her Horse’s Wings', { type: 'flap', point: here() }], ['The Valkyrie’s Battle Cry', { type: 'battlecry', ...hurt }], ['Valkyrie: the Charge', { type: 'charge', point: here() }], ['Valkyrie: Her Horse Breaks', { type: 'unhorse', point: here() }], ['Valkyrie: She Lands', { type: 'thrown', point: here() }], ['Valkyrie: Her Spear Hits You', { type: 'speared', point: here() }], ['The Wolf Howls', { type: 'howl', ...hurt }], ['The Wolf Sniffs', { type: 'sniff', ...hurt }], ['The Wolf Growls', { type: 'snarl', ...hurt }], ['The Wolf Snaps and Misses', { type: 'jaws', ...hurt }], ['The Wolf Bites You', { type: 'wolfbite', ...hurt }], ['The Wolf Runs Into a Wall', { type: 'ram', ...hurt }], ['The Wolf Lands', { type: 'pawland', ...hurt }], ['The Wolf Loses a Leg', { type: 'maim', ...hurt }], ['A Giant Props Itself Up', { type: 'propup', ...hurt }], ['A Giant Gets Up', { type: 'getup', ...hurt }], ['Limb Growing Back', { type: 'regrow', point: here() }], ['Dash', { type: 'burst' }], ['Dash Through a Dead Giant', { type: 'smash', size: 1.5, whole: true, point: here() }], ['Dash Through a Piece', { type: 'smash', size: 1.5, point: here() }], ['First Rune Comes Back', { type: 'rune', n: 0 }], ['Second Rune Comes Back', { type: 'rune', n: 1 }], ['Last Rune Comes Back', { type: 'rune', n: 5, last: true }], ['A Giant Notices You', { type: 'alerted' }], ['Warrior Calls the Others', { type: 'call', giant: hurt.giant }], ['Warrior Takes Your Rope', { type: 'ropegrab', ...hurt }], ['Warrior’s Helmet Breaks', { type: 'helmet', ...hurt }], ['Armor Takes One Axe', { type: 'armorhit', ...hurt }], ['Arm or Leg Armor Breaks', { type: 'armor', ...hurt }], ['Hand Chopped Off', { type: 'sever', ...hurt }], ['Double Kill', { ...kill('iced'), streak: 2 }], ['Triple Kill, Catching Fire', { ...kill('iced'), streak: 3 }], ['Quad Kill', { ...kill('iced'), streak: 4 }], ['Penta Kill, Blue Fire', { ...kill('iced'), streak: 5 }], ['Fire Goes Out', { type: 'fireout' }], ['Kill: Killed', kill('killed')], ['No Rune to Dash', { type: 'noburst' }], ['Axes Drawn Back', { type: 'ready' }], ['Slash', { type: 'slash' }], ['Kill: Melted', kill('melted')], ['Kill: Sliced and Iced', kill('iced')], ['Kill: Shattered', kill('shattered')], ['Heel Cut', { type: 'knee', ...hurt }], ['Hand Cut', { type: 'evade', ...hurt }], ['Break Free', { type: 'escape' }], ['Tug at the Hand', { type: 'tug' }], ['Kicked', { type: 'stun', kind: 'kick' }], ['Stomped', { type: 'stun', kind: 'stomp' }], ['Miss', { type: 'miss' }],
  ['Jump', { type: 'jump' }], ['Off the Top of a Roof', { type: 'launch' }], ['Front Flip off the Top of a Wall', { type: 'wallflip', punch: 0.8, on: 'wood' }], ['Soft Landing', { type: 'land', fall: 4 }], ['Hard Landing', { type: 'land', fall: 30, hard: true }], ['Hit a Giant', { type: 'bump' }], ['Bounce off a Wall, Stunned', { type: 'bounce' }], ['Onto a Wall', { type: 'wallrun', kind: 'side' }], ['Snow Breaking Off', { type: 'shed', size: 0.4 }], ['Step in the Snow', { type: 'footstep', on: 'snow', k: 1 }], ['Step on a Roof', { type: 'footstep', on: 'roof', k: 1 }], ['Step on a Wall', { type: 'wallstep' }], ['Step on Ice (a Giant)', { type: 'footstep', on: 'ice', k: 1 }], ['Slam into a Wall', { type: 'wallslam', speed: 30, point: here() }], ['Axe Bites to Slide down a Wall', { type: 'wallslide' }], ['Wall Jump', { type: 'walljump', kind: 'side' }], ['Big Flip off a Wall', { type: 'walljump', kind: 'flip', big: true }], ['Backflip off a Wall', { type: 'walljump', kind: 'flip' }], ['Leap up a Wall', { type: 'walljump', kind: 'hop' }], ['Jump out of a Slide', { type: 'jump', punch: 0.75, on: 'snow' }], ['Jump off a Giant', { type: 'walljump', punch: 1, on: 'ice' }], ['Knee Slide', { type: 'slide', speed: 30 }],
  ['Stone Giant: Steel on His Stone (New)', { type: 'clank', ...hurt }], ['Stone Giant: His Chest Breaks Open (New)', { type: 'chestcrack', ...hurt }], ['Stone Giant: He Goes to Pieces (New)', { type: 'kill', rank: 'shattered', point: here(), giant: { stone: true } }], ['Warrior: The Swipe', { type: 'swipe', side: 'L', point: here() }], ['Giant Step, Near', { type: 'step', giant: at() }], ['Giant Step, Far', { type: 'step', giant: at(0, -45) }], ['Giant Step, Very Far', { type: 'step', giant: at(60, -120) }], ['Giant Notices You', { type: 'roar', mood: 'angry', giant: at(0, -25) }], ['Giant Groans', { type: 'roar', mood: 'idle', giant: at(0, -25) }], ['Giant Groans, Far', { type: 'roar', mood: 'idle', giant: at(-60, -120) }], ['Snow Swells Over a Giant', { type: 'burrow', giant: at(), point: at().pos, dig: 0 }], ['Its Fist Breaks Through', { type: 'burrow', giant: at(), point: at().pos, dig: 1 }], ['It Breaks Out of the Snow', { type: 'burrow', giant: at(), point: at().pos, dig: 3 }], ['A Cut-Off Hand or Foot Breaks Up', { type: 'limbbreak', point: here() }], ['Giant Falls', { type: 'drop', giant: at(), points: [here()], k: 1, fall: true }], ['Giant Drops on Its Knees or Hands', { type: 'drop', giant: at(), k: 1.2 }], ['Giant Falls to a Knee', { type: 'step', giant: at(), heavy: true }], ['Sliced Giant Lands', { type: 'step', giant: { ...at(), dead: true, rank: 'iced' }, heavy: true }], ['Giant Opens Its Mouth at You', { type: 'gape', giant: at() }], ['Giant Reaches', { type: 'attack', kind: 'grab', giant: at() }], ['Giant Reaches Behind It', { type: 'attack', kind: 'back', giant: { ...at(), point: () => here() } }], ['Giant Bites', { type: 'attack', kind: 'bite', giant: at() }], ['Grabbed', { type: 'grabbed' }], ['Death', { type: 'dead' }], ['Vault Over an Edge', { type: 'vault', speed: 28 }],
  ['Snow Falling off a Tree', { type: 'treeshakes', point: here() }], ['Axe in a Tree', { type: 'treehit', point: here() }], ['Both Axes in a Tree', { type: 'treehit', big: true, point: here() }], ['Tree Tips Over', { type: 'treegoes', point: here() }], ['Tree Slides off a Roof', { type: 'treeslides', point: here() }], ['Tree Lands', { type: 'treelands', point: here() }], ['Tree Breaks on a Giant', { type: 'treebreaks', point: here() }],
];
