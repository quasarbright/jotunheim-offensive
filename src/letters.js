// The big words on a cut: block capitals with chipped corners, drawn here so they match the ice.
// Each letter is its width and its outlines on a grid 100 high, holes included. Only the letters the words need.
const SHAPES = {
  A: [72, 'M0 100L0 22L22 0L50 0L72 22L72 100L46 100L46 74L26 74L26 100ZM26 31L26 53L46 53L46 31L40 25L32 25Z'],
  '-': [36, 'M4 38L36 38L32 62L0 62Z'],
  B: [72, 'M0 0L58 0L70 12L70 40L62 49L72 59L72 88L60 100L0 100ZM26 22L26 40L45 40L45 22ZM26 60L26 78L46 78L46 60Z'],
  C: [70, 'M20 0L70 0L64 26L34 26L26 34L26 66L34 74L70 74L64 100L20 100L0 80L0 20Z'],
  D: [72, 'M0 0L50 0L72 22L72 78L50 100L0 100ZM26 25L26 75L39 75L46 68L46 32L39 25Z'],
  E: [64, 'M0 0L64 0L58 24L26 24L26 38L54 38L48 61L26 61L26 76L64 76L58 100L0 100Z'],
  F: [64, 'M0 0L64 0L58 24L26 24L26 41L54 41L48 65L26 65L26 100L0 100Z'],
  G: [74, 'M22 0L70 0L64 25L34 25L26 33L26 67L33 75L46 75L46 62L36 62L40 42L74 42L74 100L22 100L0 78L0 22Z'],
  H: [72, 'M0 0L26 0L26 37L46 37L46 0L72 0L72 100L46 100L46 62L26 62L26 100L0 100Z'],
  I: [26, 'M0 0L26 0L26 92L18 100L0 100Z'],
  K: [76, 'M0 0L26 0L26 37L45 0L74 0L49 45L76 100L47 100L33 68L26 79L26 100L0 100Z'],
  L: [62, 'M0 0L26 0L26 75L62 75L56 100L0 100Z'],
  M: [94, 'M0 100L0 0L24 0L47 34L70 0L94 0L94 100L68 100L68 46L47 76L26 46L26 100Z'],
  N: [74, 'M0 100L0 0L24 0L48 48L48 0L74 0L74 100L50 100L26 52L26 100Z'],
  O: [74, 'M22 0L52 0L74 22L74 78L52 100L22 100L0 78L0 22ZM26 33L26 67L33 75L41 75L48 67L48 33L41 25L33 25Z'],
  P: [72, 'M0 0L56 0L72 16L72 50L57 66L26 66L26 100L0 100ZM26 24L26 43L46 43L46 24Z'],
  Q: [74, 'M22 0L52 0L74 22L74 74L84 90L68 106L56 100L22 100L0 78L0 22ZM26 33L26 67L33 75L41 75L48 67L48 33L41 25L33 25Z'],
  R: [74, 'M0 0L56 0L72 16L72 46L61 58L74 100L47 100L36 65L26 65L26 100L0 100ZM26 24L26 42L46 42L46 24Z'],
  W: [94, 'M0 0L26 0L26 54L47 24L68 54L68 0L94 0L94 100L70 100L47 66L24 100L0 100Z'],
  X: [80, 'M0 0L29 0L40 27L51 0L80 0L55 50L80 100L51 100L40 73L29 100L0 100L25 50Z'],
  S: [70, 'M18 0L68 0L62 25L32 25L26 31L26 36L55 39L70 54L70 82L52 100L0 100L6 75L39 75L45 69L45 65L15 61L0 46L0 18Z'],
  T: [72, 'M0 0L72 0L66 26L49 26L49 100L23 100L23 26L6 26Z'],
  U: [72, 'M0 0L26 0L26 68L33 75L39 75L46 68L46 0L72 0L72 78L50 100L22 100L0 78Z'],
  V: [78, 'M0 0L28 0L39 56L50 0L78 0L54 100L24 100Z'],
  Y: [78, 'M0 0L29 0L39 28L49 0L78 0L52 60L52 100L26 100L26 60Z'],
  Z: [70, 'M6 0L70 0L70 24L35 75L70 75L64 100L0 100L0 77L35 25L0 25Z'],
};
export const LETTERS = Object.keys(SHAPES);
const GAP = 10, SPACE = 34, PAD = 30, TOP = 58, END = 42; // the slice runs from TOP on the left to END on the right
const TUCK = { LT: -22, HA: -4, TT: -8, TE: -4 }; // pairs that would leave a hole between them
let made = 0;
// A letter's box broken into pieces round an off-center point, as outlines.
function pieces(w, i) {
  const s = (n) => ((Math.sin(i * 12.9 + n * 78.2) * 43758.5) % 1 + 1) % 1, a = -14, b = w + 14, c = [w * (0.35 + 0.3 * s(1)), 34 + 34 * s(2)];
  const rim = [[a, -14], [w * (0.3 + 0.4 * s(3)), -14], [b, -14], [b, 30 + 40 * s(4)], [b, 114], [w * (0.3 + 0.4 * s(5)), 114], [a, 114], [a, 30 + 40 * s(6)]];
  const cuts = [[0, 1, 2], [2, 3], [3, 4, 5], [5, 6, 7], [7, 0]].map((g, k, all) => [...g, all[(k + 1) % 5][0]]);
  return cuts.map((g) => { const at = [...new Set(g)].map((n) => rim[n]), x = at.reduce((t, p) => t + p[0], 0) / at.length - c[0], y = at.reduce((t, p) => t + p[1], 0) / at.length - c[1], l = Math.hypot(x, y); return { ring: [c, ...at], x: x / l, y: y / l }; });
}
// What's left of an outline inside a flat shape without dents, corner by corner. Letters are cut like this, once, instead of with clip paths, which the graphics card has to draw as a picture of their own for every piece, every frame.
const rings = (d) => d.split('Z').filter(Boolean).map((r) => r.slice(1).split('L').map((p) => p.trim().split(/ /).map(Number)));
function inside(list, shape) {
  const turn = Math.sign(shape.reduce((t, [x, y], i) => { const [a, b] = shape[(i + 1) % shape.length]; return t + x * b - a * y; }, 0));
  return list.map((ring) => shape.reduce((pts, [x, y], i) => {
    const [a, b] = shape[(i + 1) % shape.length], side = ([u, v]) => turn * ((a - x) * (v - y) - (b - y) * (u - x)), out = [];
    pts.forEach((p, k) => { const q = pts[(k + 1) % pts.length], s = side(p), t = side(q); if (s >= 0) out.push(p); if (s * t < 0) out.push([p[0] + (q[0] - p[0]) * s / (s - t), p[1] + (q[1] - p[1]) * s / (s - t)]); }); return out;
  }, ring)).filter((r) => r.length > 2);
}
const path = (name, list) => (list.length ? `<path class="${name}" fill-rule="evenodd" d="${list.map((r) => `M${r.map((p) => p.map((n) => +n.toFixed(1)).join(' ')).join('L')}Z`).join('')}"/>` : '');
const drawn = new Map(); // the same few words come again and again
// A word as SVG: a pale rim, a dark outline, then the ice. Every letter is its own group so it can fall off.
// `style` 'sliced' draws two halves that can slide apart along one slanted cut. 'broken' stands the letters on
// a thick dark block and cracks them into shards with ember light underneath.
export function word(text, style = '') { const key = `${style} ${text}`; return drawn.get(key) || drawn.set(key, build(text, style)).get(key); }
function build(text, style) {
  let x = 0, was = ''; const letters = [], broken = style === 'broken';
  for (const c of text.toUpperCase()) { if (c === ' ') { x += SPACE; was = ''; continue; } const [w, d] = SHAPES[c]; x += TUCK[was + c] || 0; letters.push({ x, w, d }); x += w + GAP; was = c; }
  const wide = x - GAP, id = `word${++made}`, at = (px) => TOP + (END - TOP) * px / wide, clips = [];
  const clip = (d, name = `${id}-${clips.length}`) => { clips.push(`<clipPath id="${name}"><path clip-rule="evenodd" d="${d}"/></clipPath>`); return `clip-path="url(#${name})"`; };
  const deep = broken ? [[-8, 16], [-6, 12], [-4, 8], [-2, 4], [0, 0]] : [[0, 0]];
  const layer = (name, draw) => `<g class="${name}">${letters.map((l, i) => `<g transform="translate(${l.x})"><g class="letter" style="--i:${i};--k:${((i * 7) % 5) - 2}">${draw(l, i)}</g></g>`).join('')}</g>`;
  const outline = (l) => deep.map(([a, b]) => `<path d="${l.d}" transform="translate(${a} ${b})"/>`).join('');
  const ice = (w, own) => path('ice', own) + path('mid', inside(own, [[w + 2, -2], [w + 2, 102], [w * 0.3, 102], [w * 0.62, 40]])) + path('deep', inside(own, [[-2, 80], [w + 2, 58], [w + 2, 102], [-2, 102]])) + path('lit', inside(own, [[-2, -2], [w + 2, -2], [w + 2, 16], [-2, 30]]));
  const face = ({ w, d }, i) => { const own = rings(d); return broken ? `<path class="glow" d="${d}"/>${pieces(w, i).map((p) => `<g class="shard" style="--x:${p.x.toFixed(2)};--y:${p.y.toFixed(2)}">${ice(w, inside(own, p.ring))}</g>`).join('')}` : ice(w, own); };
  const all = layer('rim', outline) + layer('edge', outline) + layer('face', face);
  const line = `<path class="cut" d="M-34 ${at(-34)}L${wide / 2} ${at(wide / 2) - 5}L${wide + 34} ${at(wide + 34)}L${wide / 2} ${at(wide / 2) + 5}Z"/>`;
  const half = (name, y) => `<g class="half ${name}"><g ${clip(`M-400 ${y}H${wide + 400}V${at(wide + 400)}L-400 ${at(-400)}Z`)}>${all}${line}</g></g>`;
  const body = style === 'sliced' ? half('low', 900) + half('up', -400) : all, w = wide + PAD * 2, h = 100 + PAD * 2;
  return `<svg class="word" viewBox="${-PAD} ${-PAD} ${w} ${h}" style="--wide:${(w / h).toFixed(3)}" role="img" aria-label="${text}"><defs>${clips.join('')}</defs><g class="lean">${body}</g></svg>`;
}
