// Lettering and wood for every screen, drawn from one alphabet so menus match the logo and the words on a cut.
// Each letter is its width and its outlines on a grid 100 high, holes included. The same drawings make ui/cut.woff2.
export const SHAPES = {
  "0": [66, 'M20 0L46 0L66 20L66 80L46 100L20 100L0 80L0 20ZM25 31L25 69L30 75L36 75L41 69L41 31L36 25L30 25Z'],
  "1": [66, 'M22 0L48 0L48 100L22 100L22 32L6 38L6 16Z'],
  "2": [66, 'M0 18L18 0L50 0L66 16L66 44L34 76L66 76L60 100L0 100L0 74L40 36L40 28L36 24L28 24L24 34L0 34Z'],
  "3": [66, 'M4 0L50 0L66 14L66 40L57 49L66 59L66 84L50 100L0 100L6 76L36 76L40 72L40 64L36 60L18 60L18 39L36 39L40 35L40 28L36 24L4 24Z'],
  "4": [66, 'M26 0L54 0L54 58L66 58L66 80L54 80L54 100L29 100L29 80L0 80L0 58ZM29 58L29 26L18 58Z'],
  "5": [66, 'M2 0L62 0L56 24L27 24L27 37L50 37L66 53L66 82L48 100L0 100L6 76L36 76L40 71L40 64L36 60L2 60Z'],
  "6": [66, 'M20 0L58 0L52 24L31 24L25 30L25 38L50 38L66 54L66 82L48 100L18 100L0 82L0 20ZM25 58L25 72L29 77L37 77L41 73L41 62L37 58Z'],
  "7": [66, 'M0 0L66 0L66 22L40 100L12 100L38 25L0 25Z'],
  "8": [66, 'M16 0L50 0L64 14L64 38L56 48L66 58L66 84L50 100L16 100L0 84L0 58L10 48L2 38L2 14ZM26 22L26 36L40 36L40 22ZM25 60L25 74L29 78L37 78L41 74L41 60Z'],
  "9": [66, 'M18 0L48 0L66 18L66 80L46 100L8 100L14 76L35 76L41 70L41 62L16 62L0 46L0 18ZM25 28L25 38L29 42L41 42L41 28L37 23L29 23Z'],
  "A": [72, 'M0 100L0 22L22 0L50 0L72 22L72 100L46 100L46 74L26 74L26 100ZM26 31L26 53L46 53L46 31L40 25L32 25Z'],
  "B": [72, 'M0 0L58 0L70 12L70 40L62 49L72 59L72 88L60 100L0 100ZM26 22L26 40L45 40L45 22ZM26 60L26 78L46 78L46 60Z'],
  "C": [70, 'M20 0L70 0L64 26L34 26L26 34L26 66L34 74L70 74L64 100L20 100L0 80L0 20Z'],
  "D": [72, 'M0 0L50 0L72 22L72 78L50 100L0 100ZM26 25L26 75L39 75L46 68L46 32L39 25Z'],
  "E": [64, 'M0 0L64 0L58 24L26 24L26 38L54 38L48 61L26 61L26 76L64 76L58 100L0 100Z'],
  "F": [64, 'M0 0L64 0L58 24L26 24L26 41L54 41L48 65L26 65L26 100L0 100Z'],
  "H": [72, 'M0 0L26 0L26 37L46 37L46 0L72 0L72 100L46 100L46 62L26 62L26 100L0 100Z'],
  "I": [26, 'M0 0L26 0L26 92L18 100L0 100Z'],
  "L": [62, 'M0 0L26 0L26 75L62 75L56 100L0 100Z'],
  "M": [94, 'M0 100L0 0L24 0L47 34L70 0L94 0L94 100L68 100L68 46L47 76L26 46L26 100Z'],
  "N": [74, 'M0 100L0 0L24 0L48 48L48 0L74 0L74 100L50 100L26 52L26 100Z'],
  "O": [74, 'M22 0L52 0L74 22L74 78L52 100L22 100L0 78L0 22ZM26 33L26 67L33 75L41 75L48 67L48 33L41 25L33 25Z'],
  "R": [74, 'M0 0L56 0L72 16L72 46L61 58L74 100L47 100L36 65L26 65L26 100L0 100ZM26 24L26 42L46 42L46 24Z'],
  "S": [70, 'M18 0L68 0L62 25L32 25L26 31L26 36L55 39L70 54L70 82L52 100L0 100L6 75L39 75L45 69L45 65L15 61L0 46L0 18Z'],
  "T": [72, 'M0 0L72 0L66 26L49 26L49 100L23 100L23 26L6 26Z'],
  "G": [72, 'M20 0L70 0L64 26L34 26L26 34L26 66L34 74L46 74L46 62L36 62L42 42L72 42L72 100L20 100L0 80L0 20Z'],
  "J": [60, 'M34 0L60 0L60 82L42 100L6 100L0 76L27 76L34 69Z'],
  "K": [76, 'M0 0L26 0L26 36L46 0L75 0L50 44L76 100L48 100L32 64L26 74L26 100L0 100Z'],
  "P": [72, 'M0 0L56 0L72 16L72 52L56 68L26 68L26 100L0 100ZM26 24L26 45L46 45L46 24Z'],
  "Q": [76, 'M22 0L52 0L74 22L74 74L67 82L76 92L62 104L48 100L22 100L0 78L0 22ZM26 33L26 67L33 75L41 75L48 67L48 33L41 25L33 25Z'],
  "U": [72, 'M0 0L26 0L26 68L32 75L40 75L46 68L46 0L72 0L72 80L52 100L20 100L0 80Z'],
  "V": [76, 'M0 0L27 0L38 58L49 0L76 0L54 88L38 102L22 88Z'],
  "W": [104, 'M0 0L25 0L31 54L43 18L61 18L73 54L79 0L104 0L92 100L68 100L52 56L36 100L12 100Z'],
  "X": [78, 'M0 0L29 0L39 28L49 0L78 0L56 49L78 100L49 100L39 71L29 100L0 100L22 49Z'],
  "Y": [76, 'M0 0L28 0L38 34L48 0L76 0L51 60L51 92L42 100L25 100L25 60Z'],
  "Z": [68, 'M4 0L68 0L68 22L36 75L68 75L62 100L0 100L0 78L32 25L0 25Z'],
  ":": [26, 'M0 26L26 26L26 48L13 54L0 48ZM0 66L26 66L26 88L13 94L0 88Z'],
  ",": [26, 'M0 78L26 78L26 98L10 120L2 112L8 100L0 100Z'],
  ".": [26, 'M0 78L26 78L26 94L18 100L0 100Z'],
  "'": [24, 'M0 0L24 0L18 30L6 30Z'],
  "’": [24, 'M0 0L24 0L18 30L6 30Z'],
  "!": [28, 'M0 0L28 0L22 62L6 62ZM2 74L26 74L26 94L18 100L2 100Z'],
  "-": [40, 'M0 40L40 40L36 62L0 62Z'],
  "%": [92, 'M0 8L8 0L30 0L38 8L38 36L30 44L8 44L0 36ZM14 14L14 30L24 30L24 14ZM62 0L84 0L30 100L8 100ZM54 64L62 56L84 56L92 64L92 92L84 100L62 100L54 92ZM68 70L68 86L78 86L78 70Z'],
  "+": [56, 'M18 18L38 18L38 38L56 38L56 58L38 58L38 80L18 80L18 58L0 58L0 38L18 38Z'],
};
const N = '#14263d', RIM = '#dcecff';
const TINT = { ember: ['#fff1c9', '#ffb52e', '#ff7a1f'], ice: ['#ffffff', '#cfeefa', '#7fbfe2'] };
let made = 0;
const tips = (d) => d.split('Z').filter(Boolean).map((sub) => { const v = [...sub.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]), o = [], low = new Set(); v.forEach((a, i) => { const b = v[(i + 1) % v.length]; if (a[1] === 100 && b[1] === 100 && Math.abs(a[0] - b[0]) >= 17 && Math.abs(a[0] - b[0]) <= 30) { low.add(i); low.add((i + 1) % v.length); } }); v.forEach((a, i) => { const b = v[(i + 1) % v.length]; o.push([a[0], low.has(i) ? 95 : a[1]]); if (a[1] === 100 && b[1] === 100 && low.has(i) && Math.abs(a[0] - b[0]) >= 17 && Math.abs(a[0] - b[0]) <= 30) o.push([(a[0] + b[0]) / 2, 109]); }); return 'M' + o.map((p) => p.join(' ')).join('L') + 'Z'; }).join('');
// `cap` is the height of a capital in px. Returns an inline SVG whose left edge is the first letter's left edge.
export function carve(text, cap, tint = 'ice') {
  let x = 0, all = '', faces = ''; const id = `c${++made}`, [top, mid, low] = TINT[tint];
  for (const c of text.toUpperCase()) { if (c === ' ') { x += 40; continue; } const [w, d] = SHAPES[c]; all += `<path transform="translate(${x})" d="${tips(d)}"/>`; faces += `<path transform="translate(${x})" d="M-4-4H${w + 4}L${w * 0.8} 20L-4 32Z" fill="${top}"/><path transform="translate(${x})" d="M-4 76L${w * 0.6} 62L${w + 4} 72V114H-4Z" fill="${low}"/>`; x += w + 10; }
  const wide = x - 10, k = cap / 100, P = 22, shell = (c, s) => `<g fill="${c}" stroke="${c}" stroke-width="${s}" stroke-linejoin="round">${all}<g transform="translate(-3 8)">${all}</g></g>`;
  return `<svg class="carve" aria-hidden="true" width="${(wide * k).toFixed(1)}" height="${cap.toFixed(1)}" viewBox="0 0 ${wide} 100"><defs><clipPath id="${id}">${all.replace(/<path/g, '<path clip-rule="evenodd"')}</clipPath></defs>${shell(RIM, P + 9)}${shell(N, P)}<g clip-path="url(#${id})"><rect x="-4" y="-4" width="${wide + 8}" height="118" fill="${mid}"/>${faces}</g></svg>`;
}
const both = (d) => `<g stroke-linejoin="round"><path d="${d}" fill="${N}" stroke="${RIM}" stroke-width="12"/><path d="${d}" fill="${N}" stroke="${N}" stroke-width="7"/></g>`;
// The grappling hook that marks your choice, on a rope that comes from the left edge of the window. `w` is how far its
// tips reach. The head is a picture of the game's own hook (ui/hook.webp, drawn by tools/hook-picture.html), and it rolls as it flies.
export function hook(w, size = 0.24) {
  const h = 420 * size, y = h / 2, r = w - h * 0.73, line = (c, t) => `<path d="M0 ${y}H${r}" stroke="${c}" stroke-width="${t}"/>`; let twist = ''; for (let x = 6; x < r; x += 13) twist += `M${x} ${y + 3}l5-6`;
  return `<svg class="hook" aria-hidden="true" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${line(RIM, 16.5)}${line(N, 12.5)}${line('#e2492c', 6.5)}<path d="${twist}" stroke="#ff8a5a" stroke-width="2"/></svg><b class="hook-head" style="left:${w - h * 0.838}px;width:${h}px;height:${h}px"></b>`;
}
// The board behind settings, controls and results: one flat slab with chipped corners.
export function board(el) {
  const w = el.offsetWidth, h = el.offsetHeight, o = `M14 0H${w - 22}L${w} 18V${h - 12}L${w - 14} ${h}H20L0 ${h - 18}V12Z`, s = document.createElement('div'); s.className = 'slab';
  s.innerHTML = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${both(o)}<path d="${o}" fill="#4a3029"/><path d="M14 0H${w - 22}L${w - 14} 7H18L7 16L0 12Z" fill="#8a5a40"/><path d="M${w} 18V${h - 12}L${w - 14} ${h}H20L12 ${h - 7}H${w - 18}L${w - 7} ${h - 16}V24Z" fill="#33211f"/></svg>`; el.prepend(s);
}
// The burst bar: a splinter of ice.
export function shard(w, h, f, low) {
  const o = `M0 ${h * 0.5}L${h * 0.7} 0H${w - h * 1.6}L${w} ${h * 0.38}L${w - h * 1.1} ${h}H${h * 0.45}Z`, id = `s${++made}`, x = w * f, [a, b, c] = low ? ['#ffe2a0', '#ffb52e', '#ff7a1f'] : ['#f4faff', '#7fdcf5', '#3b9fd6'];
  return `<svg class="shard" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><clipPath id="${id}"><path d="${o}"/></clipPath></defs>${both(o)}${f ? `<g clip-path="url(#${id})"><path d="M0 0H${x}L${x - 7} ${h}H0Z" fill="${b}"/><path d="M0 0H${x}L${x - 3} ${h * 0.36}L0 ${h * 0.5}Z" fill="${a}"/><path d="M0 ${h}V${h * 0.8}L${x - 5} ${h * 0.68}L${x - 7} ${h}Z" fill="${c}"/></g>` : ''}</svg>`;
}
