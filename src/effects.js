// What the screen itself does on a good hit: ice lettering, frost in the corners, a pop of color, and
// streaks at high speed. `calm` (Reduced Effects) keeps the words and drops the flashes and motion.
import { rng, clamp01 } from './math.js';
import { word } from './letters.js';
import { BURN } from './art/fire.js';

const $ = (id) => document.getElementById(id);
// What each cut says. These lines are settled: don't add more puns.
export const WORDS = { killed: 'Killed', melted: 'Melted', iced: 'Sliced and Iced', shattered: 'Shattered', pulverized: 'Pulverized', tortured: 'Tortured', unfocused: 'Unfocused', returned: 'Returned to Sender', friendly: 'Friendly Fire', oop: 'Alley-Oop', knee: 'Cold Feet', unhorse: 'Unhorsed', evade: 'Frostbite', sever: 'Frostbite', maim: 'Cold Paws', hanging: 'Left Him Hanging', belayed: 'Belayed', rocked: 'Rocked', heartbroken: 'Heartbroken', beat: 'Beat', silenced: 'Silenced', drumbreak: 'Not Quite My Tempo' };
// How a run ended, in a word: on the screen, in a replay and on the clips board.
export const diedAs = (how) => ({ stomped: 'Stomped', blasted: 'Blasted', beaten: 'Beaten', speared: 'Ran Through', frozen: 'Frozen' })[how] || 'Eaten';
// The small line under it. Mike's words for the leg, both legs and the hand.
export const SMALL = { knee: 'Having second thoughts about standing', sit: 'Sitting this one out', unhorse: 'She’ll have to walk', evade: 'Hand down! Hand down!', sever: 'Hand down! Hand down!', maim: 'He’s slower now', docktail: 'He turns wide now', hanging: 'Hand down! Hand down!', belayed: 'Hand down! Hand down!', drumbreak: '' };
// Kills in a run, each within five seconds of the last: what lands above the rank. From seven on it stays Mega Kill, with the count beside it.
export const MULTI = [null, null, 'Double Kill', 'Triple Kill', 'Quad Kill', 'Penta Kill', 'Hexa Kill', 'Mega Kill'];
export const multi = (n) => MULTI[Math.min(n, MULTI.length - 1)] || null;
// Flames standing behind a word, as flat leaves in three colors that lick up and down. More and taller once it burns blue.
function flames(blue) {
  const r = rng(7), n = blue ? 21 : 15, leaf = (x, w, h, c) => `<path class="${c}" d="M${x - w} 0C${x - w * 1.25} ${-h * 0.35} ${x - w * 0.2} ${-h * 0.55} ${x + w * 0.25} ${-h}C${x + w * 0.35} ${-h * 0.62} ${x + w * 1.3} ${-h * 0.42} ${x + w} 0Z"/>`;
  return `<svg class="flames" viewBox="0 -100 300 100" preserveAspectRatio="none">${Array.from({ length: n }, (_, i) => { const at = (i + 0.5) / n, x = 8 + at * 284, w = 300 / n * (0.75 + 0.35 * r()), h = (0.55 + 0.45 * r()) * 100 * (0.62 + 0.38 * Math.sin(Math.PI * at)); return `<g style="--d:${(0.26 + 0.24 * r()).toFixed(2)}s;--o:${(-r()).toFixed(2)}s">${leaf(x, w, h, 'rim')}${leaf(x, w * 0.7, h * 0.7, 'mid')}${leaf(x, w * 0.4, h * 0.42, 'hot')}</g>`; }).join('')}</svg>`;
}
const LENGTH = { killed: 1200, melted: 1500, iced: 1700, shattered: 2100, pulverized: 2900, cut: 1300 };
const READ = { drumbreak: 2400, knee: 2400, unhorse: 2400, evade: 1800, sever: 1800 }; // long enough to read the line under it
const FROST = { killed: 0.15, melted: 0.45, iced: 0.75, shattered: 1, pulverized: 1, cut: 0.25 };

// Ice crystals growing in from the edges and corners, as a few dozen flat shards.
function frost() {
  const r = rng(12); let out = '';
  for (let i = 0; i < 56; i++) {
    const side = i % 4, corner = r() < 0.7, along = corner ? (r() < 0.5 ? r() ** 2 * 26 : 100 - r() ** 2 * 26) : r() * 100, near = 1 - Math.min(along, 100 - along) / 50, len = (3 + r() * 9) * (0.35 + near * 1.25), w = 1.2 + r() * 3.2, lean = (50 - along) * 0.1 * r();
    const at = (a, b) => (side === 0 ? [a, b] : side === 1 ? [100 - b, a] : side === 2 ? [a, 100 - b] : [b, a]).map((n) => n.toFixed(2)).join(' ');
    out += `<path class="s${i % 3}" d="M${at(along - w, -1)}L${at(along + lean, len)}L${at(along + w, -1)}Z"/>`;
  }
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none">${out}</svg>`;
}

export class Effects {
  constructor() {
    this.calm = false; this.age = 9; this.away = false; $('frost').innerHTML = frost(); this.canvas = $('streaks'); this.pen = this.canvas.getContext('2d'); this.fast = 0; this.pop = 0; this.next = null;
    const r = rng(5); this.lines = Array.from({ length: 44 }, () => ({ a: r() * 6.283, d: r(), v: 0.7 + r() * 0.8, w: 0.6 + r() }));
    $('cutword').onanimationend = (e) => { if (e.target === $('cutword')) this.clear(); };
  }
  clear() { this.size = this.next = null; const e = $('cutword'); e.className = ''; e.innerHTML = ''; }
  reset() { this.clear(); this.fast = this.pop = 0; this.drain = null; for (const id of ['frost', 'pop']) $(id).getAnimations().forEach((a) => a.cancel()); this.pen.clearRect(0, 0, this.canvas.width, this.canvas.height); }
  // `size` is a kill's rank, or 'cut' for everything smaller. `great` is a very high score: the number itself becomes the show.
  // The words go up in `update`, later in the same frame, once for all the kills of that frame.
  hit(kind, size, ...more) { this.age = 0; this.away = false; this.size = size; this.next = [kind, size, ...more]; }
  put(kind, size, line, count = 0, great = false, bonuses = []) {
    const e = $('cutword'), many = size === 'cut' ? null : multi(count), fire = many && count >= BURN.blue ? 'blue' : many && count >= BURN.orange ? 'fire' : '', ms = (READ[kind] || LENGTH[size]) + (great ? 500 : 0) + (many ? 350 : 0); this.odd = !this.odd; this.read = Math.max(0.9, 0.00058 * (READ[kind] || 0)); e.innerHTML = word(WORDS[kind], { iced: 'sliced', shattered: 'broken', pulverized: 'broken' }[size]);
    const small = document.createElement('div'); small.className = 'under'; const said = document.createElement('span'); said.className = 'gain'; const at = /^[^+]/.test(line) ? line.indexOf('\u2003') : -1; if (at > 0) { const says = document.createElement('div'); says.className = 'says'; says.textContent = line.slice(0, at); small.append(says); } said.textContent = line.slice(at + 1); small.append(said); // a spoken line gets a line to itself, over the points
    if (many) { const top = document.createElement('div'); top.className = `multi ${fire}`; top.innerHTML = (fire ? flames(fire === 'blue') : '') + word(many); const x = document.createElement('b'); x.textContent = `×${count}`; top.append(x); e.prepend(top); } // the number is what your points are multiplied by
    if (great && !this.calm) for (let i = 0; i < 14; i++) { const c = document.createElement('i'); c.style.setProperty('--a', `${i * 25.7 + (i % 3) * 7}deg`); c.style.setProperty('--far', 1 + (i * 5 % 7) / 7); said.append(c); }
    e.append(small); if (bonuses.length) { const list = document.createElement('div'); list.className = 'bonuses'; bonuses.forEach(([name, n], i) => { const row = document.createElement('span'); row.style.setProperty('--i', i); if (n === undefined) row.className = /^New/.test(name) ? 'record' : ''; else if (n >= 400 && /hook/i.test(name)) row.className = 'big'; else if (name === 'Supercharged') row.className = 'big super'; row.append(name); if (n !== undefined) { const v = document.createElement('b'); v.textContent = `+${n.toLocaleString('en-US')}`; row.append(' ', v); } list.append(row); }); e.append(list); } e.style.setProperty('--ms', `${ms}ms`); e.className = `on ${size === 'pulverized' ? 'shattered pulverized' : size} ${kind}${great ? ' great' : ''}${this.calm ? ' calm' : ''}${this.odd ? ' odd' : ''}`; // `odd` starts its fade over without making the page work out the layout on the spot
    const k = FROST[size]; this.ran?.cancel(); // kept, because asking the page for it makes it work out every style on the spot
    this.ran = $('frost').animate(this.calm ? [{ opacity: 0 }, { opacity: 0.35 * k, offset: 0.2 }, { opacity: 0 }] : [{ opacity: 0, transform: 'scale(1.35)' }, { opacity: 0.9 * k, transform: `scale(${1.22 - 0.22 * k})`, offset: 0.12, easing: 'ease-out' }, { opacity: 0.8 * k, transform: `scale(${1.2 - 0.2 * k})`, offset: 0.5 }, { opacity: 0, transform: 'scale(1.12)' }], { duration: ms * 0.9 });
    if (this.calm) return;
    $('pop').animate([{ opacity: 0.75 * k }, { opacity: 0 }], { duration: 260 + 240 * k, easing: 'ease-out' });
    if (size !== 'cut') this.drain = { k, time: 0.38 + 0.32 * k, age: 0 }; // drawn with the picture itself (Glow.last): a filter over the whole page's picture costs the graphics card a second full screen every frame
  }
  // Whether a kill's words are still up.
  get killUp() { return !!this.size && this.size !== 'cut' && this.age * 1000 < LENGTH[this.size]; }
  // One more line on the report that's up, without starting it over.
  also(name, n) { this.flush(); const list = $('cutword').querySelector('.bonuses') || $('cutword').appendChild(Object.assign(document.createElement('div'), { className: 'bonuses' })), row = document.createElement('span'), v = document.createElement('b'); v.textContent = `+${n}`; row.append(name, ' ', v); list.append(row); }
  // Once you're winding up for the next cut the words get out of its way, but not before you've had time to read them, and they stay away.
  aside(ready) { this.away ||= ready && this.age > this.read; return this.away; }
  // Thin streaks rushing outward once you're really moving. They fade in slowly, so they never flicker.
  flush() { if (this.next) { const n = this.next; this.next = null; this.put(...n); } }
  update(speed, dt, on) {
    this.flush(); this.age += dt; const d = this.drain; if (d) { this.pop = d.k * Math.max(0, 1 - d.age / d.time) ** 1.7; if ((d.age += dt) > d.time) this.drain = null; } else this.pop = 0;
    const c = this.canvas, want = on && !this.calm ? clamp01((speed - 34) / 22) : 0, was = this.fast; this.fast += (want - this.fast) * Math.min(1, dt * 3); if (this.fast < 0.01) { if (was >= 0.01) this.pen.clearRect(0, 0, c.width, c.height); return; }
    const w = this.wide || innerWidth, h = innerHeight; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = this.pen, far = Math.hypot(w, h) / 2; g.clearRect(0, 0, w, h); g.fillStyle = '#f4faff';
    for (const l of this.lines) {
      l.d += dt * l.v * (0.5 + speed / 60); if (l.d > 1) { l.d = 0; l.a = (l.a + 2.4) % 6.283; }
      const from = 0.62 + l.d * 0.5, to = from + 0.12 + 0.14 * this.fast, x = Math.cos(l.a), y = Math.sin(l.a), s = l.w * 1.3; g.globalAlpha = 0.34 * this.fast * Math.sin(Math.PI * l.d);
      g.beginPath(); g.moveTo(w / 2 + x * far * from, h / 2 + y * far * from); g.lineTo(w / 2 + x * far * to - y * s, h / 2 + y * far * to + x * s); g.lineTo(w / 2 + x * far * to + y * s, h / 2 + y * far * to - x * s); g.fill();
    }
    g.globalAlpha = 1;
  }
}
