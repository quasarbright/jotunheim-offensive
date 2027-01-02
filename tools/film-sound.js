// The sound for tools/film.cjs, loaded into the page it films. A test browser draws too slowly to record live, so this writes down what the
// game asks its sounds to do on every drawn frame, then plays that through the game's own Sound class into a file, each thing at its frame.
import { Sound } from '../src/sound.js';

const FPS = 60, RATE = 48000, { play, update } = Sound.prototype;
const frames = [], shells = new Map(); let now = null;
// What the sounds read off the player, a giant or an event, as it was at that moment.
const you = (p) => ({ primed: p.primed, winds: [...p.winds], twoHanded: p.twoHanded, footfall: p.footfall, pos: p.pos.clone(), speed: p.speed, gas: p.gas, reeling: p.reeling, grounded: p.grounded, sliding: p.sliding, wallRun: p.wallRun && { kind: p.wallRun.kind, on: p.wallRun.on, braking: p.wallRun.braking }, lifting: p.lifting, skim: p.skim && { kind: p.skim.kind, giant: p.skim.giant }, wallSlide: p.wallSlide && { speed: p.wallSlide.speed, along: p.wallSlide.along }, input: p.input && p.input.look ? { look: p.input.look.clone() } : null });
const giant = (t) => { if (!shells.has(t)) shells.set(t, {}); const mouth = t.point && t.point('mouth').clone(); return { shell: shells.get(t), was: { pos: t.pos.clone(), dead: t.dead, rank: t.rank, pitch: t.pitch, point: () => mouth } }; };
const copy = (e) => Object.fromEntries(Object.entries(e).map(([k, v]) => [k, v && v.isVector3 ? v.clone() : v]));

// In slow motion a sound still starts on the frame that shows it. It runs longer and lower, up to an octave, and what comes later in it waits as long as the picture does. The layers of one hit, a few hundredths apart, stay together.
class Slowed extends Sound {
  slow = 1; made = 0;
  get drag() { return Math.min(2, Math.sqrt(this.slow)); }
  later(at) { return at * (this.drag + (this.slow - this.drag) * Math.min(1, at / 0.15) ** 2); }
  stretch({ at = 0, time, attack, ...o }) { this.made++; const d = this.drag; return { ...o, at: this.later(at), ...(time === undefined ? {} : { time: time * d }), ...(attack === undefined ? {} : { attack: attack * d }) }; }
  puff(o) { const d = this.drag; super.puff({ ...this.stretch(o), from: o.from / d, to: (o.to ?? o.from) / d }); }
  tone(o) { const d = this.drag; super.tone({ ...this.stretch(o), from: o.from / d, to: (o.to ?? o.from) / d }); }
  brewing(into, time) { this.made++; super.brewing(into, time); }
  playSong(name) { this.made++; super.playSong(name); }
  clip(name, o) { super.clip(name, { ...this.stretch(o), rate: (o.rate ?? 1) / this.drag }); }
}

export const film = {
  // Call once, before the game plays. The page itself goes silent.
  start() {
    Sound.prototype.play = function (e, p) { if (now) now.plays.push({ e: copy(e), t: e.giant && giant(e.giant), p: you(p) }); };
    Sound.prototype.update = function (p, dead) { if (now) { now.p = you(p); now.dead = dead; now.at = [...shells].map(([t, shell]) => [shell, t.pos.clone()]); } };
  },
  // Around each filmed frame. `slow` is how many times slower than the game it plays.
  open(slow) { now = { plays: [], slow }; }, close() { frames.push(now); now = null; },
  // Everything that made a sound, for checking a clip: the second it's heard, and what it was. Call it after wav.
  log: () => frames.flatMap((f, i) => f.plays.filter((x) => x.heard).map(({ e }) => ({ at: +(i / FPS).toFixed(3), type: e.type, slow: f.slow, ...(e.rank ? { rank: e.rank } : {}) }))),
  // The whole track as a 16 bit stereo WAV, in base64.
  async wav(volume = 0.7) {
    const seconds = frames.length / FPS, c = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE), real = window.AudioContext, s = new Slowed(volume);
    window.AudioContext = function () { return c; }; try { s.start(); } finally { window.AudioContext = real; } await s.ready; if (!s.clips.snap) console.log('ERR the recordings in audio/ did not load, so only the made sounds are in the clip');
    const step = (f) => { s.slow = f.slow; for (const x of f.plays) { if (x.t) x.e.giant = Object.assign(x.t.shell, x.t.was); const before = s.made; play.call(s, x.e, x.p); x.heard = s.made > before; } if (f.at) for (const [shell, pos] of f.at) shell.pos = pos; if (f.p) update.call(s, f.p, f.dead); };
    step(frames[0]); for (let i = 1; i < frames.length; i++) c.suspend(i / FPS).then(() => { try { step(frames[i]); } catch (err) { console.log('ERR', err.stack); } c.resume(); });
    const out = await c.startRendering(), l = out.getChannelData(0), r = out.getChannelData(1), n = l.length, fade = Math.min(n, RATE * 0.15); let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
    const k = peak > 0.7 ? 0.7 / peak : 1, v = new DataView(new ArrayBuffer(44 + n * 4)), word = (at, w) => [...w].forEach((ch, i) => v.setUint8(at + i, ch.charCodeAt(0)));
    word(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); word(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); word(36, 'data'); v.setUint32(40, n * 4, true);
    for (let i = 0; i < n; i++) { const g = k * Math.min(1, (n - i) / fade) * 32767; v.setInt16(44 + i * 4, l[i] * g, true); v.setInt16(46 + i * 4, r[i] * g, true); }
    const b = new Uint8Array(v.buffer); let text = ''; for (let i = 0; i < b.length; i += 32768) text += String.fromCharCode(...b.subarray(i, i + 32768)); return { wav: btoa(text), peak, seconds };
  },
};
