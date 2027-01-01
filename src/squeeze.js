// Clips small enough to keep between visits, and moments small enough to paste into a chat.
// A kept clip holds every step as it was drawn, so it still plays after the rules change. A pasted one holds one exact step and the keys after it,
// so whoever gets it can play the real thing on from there (tools/replay.mjs).
import { Clip } from './clip.js';
import { SIZE } from './shots.js';

const through = async (bytes, how) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(how)).arrayBuffer());
const pack = (bytes) => through(bytes, new CompressionStream('deflate-raw')), unpack = (bytes) => through(bytes, new DecompressionStream('deflate-raw'));

// Whole numbers of any size and sign, small ones in one byte.
class Out {
  constructor() { this.b = new Uint8Array(1 << 16); this.at = 0; }
  room(n) { if (this.at + n <= this.b.length) return; const b = new Uint8Array(Math.max(this.b.length * 2, this.at + n)); b.set(this.b); this.b = b; }
  int(v) { this.room(10); let n = v < 0 ? -v * 2 - 1 : v * 2; while (n > 127) { this.b[this.at++] = n % 128 + 128; n = Math.floor(n / 128); } this.b[this.at++] = n; }
  bytes(a) { this.int(a.length); this.room(a.length); this.b.set(a, this.at); this.at += a.length; }
  json(o) { this.bytes(new TextEncoder().encode(JSON.stringify(o))); }
  get done() { return this.b.slice(0, this.at); }
}
class In {
  constructor(b) { this.b = b; this.at = 0; }
  int() { let n = 0, k = 1, c; do { if (this.at >= this.b.length) throw new Error('cut short'); c = this.b[this.at++]; n += (c % 128) * k; k *= 128; } while (c > 127); return n % 2 ? -(n + 1) / 2 : n / 2; }
  bytes() { const n = this.int(); if (n < 0 || this.at + n > this.b.length) throw new Error('cut short'); return this.b.slice(this.at, this.at += n); }
  json() { return JSON.parse(new TextDecoder().decode(this.bytes())); }
}
const alike = (a, b) => a && b && a.length === b.length && a.every((x, i) => x === b[i]);

const FINE = 4096, CLOSE = 65536; // numbers are kept to a quarter of a millimeter, and the camera closer than that, since it turns everything you see
export async function press(clip, about = {}) {
  const o = new Out(); o.json({ about, words: clip.words, shapes: clip.shapes, town: clip.town, marks: clip.marks, steps: clip.length, shots: clip.shots?.length || 0 }); let a = null, b = null, kinds = null;
  for (const s of clip.steps) { // each number as how far it is from where the last two were heading, which is hardly anything
    const n = Array.from(s.nums, (x) => Math.round(x * FINE)), same = alike(s.kinds, kinds); if (same) o.int(1); else { o.int(0); o.bytes(s.kinds); a = b = null; } kinds = s.kinds; o.int(n.length);
    for (let i = 0; i < n.length; i++) o.int(n[i] - (b ? 2 * a[i] - b[i] : a ? a[i] : 0)); b = a; a = n;
  }
  a = b = null; for (const s of clip.shots || []) { const n = s.map((x) => Math.round(x * CLOSE)); o.int(n.length); n.forEach((v, i) => { const own = i < SIZE, [p, q] = own ? [a && a[i], b && b[i]] : i < SIZE + 2 ? a ? [a[a.length - 2 + i - SIZE], null] : [null, null] : [n[i - 2], null]; o.int(v - (q != null ? 2 * p - q : p ?? 0)); }); b = a; a = n; } // each view from the one before it
  return pack(o.done);
}
export async function open(bytes) {
  const r = new In(await unpack(bytes)), h = r.json(), steps = []; let a = null, b = null, kinds = null;
  for (let k = 0; k < h.steps; k++) { if (!r.int()) { kinds = r.bytes(); a = b = null; } const n = new Array(r.int()), out = new Float32Array(n.length); for (let i = 0; i < n.length; i++) { n[i] = r.int() + (b ? 2 * a[i] - b[i] : a ? a[i] : 0); out[i] = n[i] / FINE; } b = a; a = n; steps.push({ kinds, nums: out }); }
  const shots = []; a = b = null; for (let k = 0; k < (h.shots || 0); k++) { const n = new Array(r.int()); for (let i = 0; i < n.length; i++) n[i] = r.int() + (i < SIZE ? b ? 2 * a[i] - b[i] : a ? a[i] : 0 : i < SIZE + 2 ? a ? a[a.length - 2 + i - SIZE] : 0 : n[i - 2]); b = a; a = n; shots.push(n.map((x) => x / CLOSE)); } // one kept before there were any has none
  return Object.assign(new Clip({ steps, words: h.words, shapes: h.shapes, town: h.town, marks: h.marks, shots }), { about: h.about });
}

const MARK = 'MO1:', NUMBERS = 12; // numbers in one step's keys, the same as in record.js
const to64 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }, from64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// After the text of a moment comes a check for every 64 letters, so a paste that lost or changed some says where, and one wrong letter in a stretch can be put right.
// It stands behind a full stop, where a game from before it stops reading.
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', BLOCK = 64;
const sum = (s, k, n) => { let h = 2166136261 ^ Math.imul(k + 1, 2654435769); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ h >>> 15, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); h ^= h >>> 16; let o = ''; for (let i = 0; i < n; i++, h >>>= 6) o += ABC[h & 63]; return o; };
export const checks = (s) => { let o = sum(s, -1, 5) + ABC[s.length % BLOCK]; for (let k = 0; k * BLOCK < s.length; k++) o += sum(s.slice(k * BLOCK, (k + 1) * BLOCK), k, 3); return o; };
// Gives back the text put right and how many places that took, or throws an error that says which letters are wrong.
export function mend(s, check) {
  const n = Math.ceil((check.length - 6) / 3), last = ABC.indexOf(check[5]) || BLOCK, size = (k) => k === n - 1 ? last : BLOCK, fits = (t, k) => sum(t, k, 3) === check.slice(6 + k * 3, 9 + k * 3), next = (at, k) => k === n - 1 ? at === s.length : fits(s.slice(at, at + size(k + 1)), k + 1);
  const wrong = [], ways = []; let at = 0, mended = 0;
  for (let k = 0; k < n; k++) {
    const L = size(k), here = s.slice(at, at + L); if (fits(here, k)) { ways.push([here]); at += L; continue; } mended++;
    const found = new Set(), by = [0, -1, 1].find((d) => next(at + L + d, k)), t = s.slice(at, at + L + (by || 0)), keep = (x) => { if (fits(x, k)) found.add(x); };
    if (by === 0) for (let i = 0; i < L; i++) { for (const c of ABC) keep(t.slice(0, i) + c + t.slice(i + 1)); if (i) keep(t.slice(0, i - 1) + t[i] + t[i - 1] + t.slice(i + 1)); }
    if (by === -1) for (let i = 0; i < L; i++) for (const c of ABC) keep(t.slice(0, i) + c + t.slice(i));
    if (by === 1) for (let i = 0; i <= L; i++) keep(t.slice(0, i) + t.slice(i + 1));
    if (by === 0 && [0, 1, 2].filter((i) => sum(t, k, 3)[i] === check[6 + k * 3 + i]).length === 2) found.add(t); // the check may be what's wrong
    let on = at + L + (by || 0); if (by === undefined && k < n - 1) for (let d = 2; d < 400; d++) { const to = [on - d, on + d].find((x) => x >= at && next(x, k)); if (to !== undefined) { on = to; break; } }
    if (!found.size) wrong.push({ from: at + 1, to: Math.min(on, s.length), length: L }); ways.push([...found]); at = on;
  }
  if (!wrong.length) { let all = ['']; for (const w of ways) { all = all.flatMap((a) => w.map((x) => a + x)); if (all.length > 4096) break; } const good = all.find((x) => sum(x, -1, 5) === check.slice(0, 5)), sure = ways.every((w, k) => w.length === 1 && fits(w[0], k)); if (good !== undefined || sure) { const text = good ?? all[0]; return { text, mended }; } }
  throw Object.assign(new Error(`This paste is broken${wrong.length ? `: ${wrong.map((w) => `characters ${w.from} to ${w.to} after ${MARK} should be ${w.length} letters and aren’t right (${s.slice(w.from - 1, w.to)})`).join('; ')}` : ''}.`), { wrong });
}
// `line` is for people: what this is, in words.
export async function write(clip, { about = {}, end = null } = {}, line = 'A clip') {
  const keys = clip.keys, s = clip.steps[0], o = new Out(), used = (all, pick) => Object.fromEntries(pick.map((i) => [i, all[i]])), { words, shapes } = clip.used(0); o.json({ about, end, town: clip.town, words: used(clip.words, words), shapes: used(clip.shapes, shapes) }); o.bytes(s.kinds);
  const f = new Float64Array(s.exact), raw = new Uint8Array(f.buffer), turned = new Uint8Array(raw.length); for (let k = 0; k < 8; k++) for (let i = 0; i < f.length; i++) turned[k * f.length + i] = raw[i * 8 + k]; o.bytes(turned); // like bytes side by side pack better
  o.int(keys.length); for (let c = 0; c < NUMBERS; c++) { let a = 0, b = 0; keys.forEach((q, i) => { const v = q[c]; o.int(c < 5 && i > 1 ? v - 2 * a + b : v - a); b = a; a = v; }); }
  const text = to64(await pack(o.done)); return `${line}\n${MARK}${text}.${checks(text.replace(/=+$/, ''))}.`;
}
// Finds a moment in whatever was pasted, however the chat broke its lines.
export async function read(text) {
  const at = text.indexOf(MARK); if (at < 0) return null; const [, said, check] = text.slice(at + MARK.length).replace(/\s+/g, '').match(/^([A-Za-z0-9+/]*)={0,2}(?:\.([A-Za-z0-9+/]*))?/), { text: whole, mended } = check ? mend(said, check) : { text: said, mended: 0 }; const r = new In(await unpack(from64(whole))), h = r.json(), kinds = r.bytes(), turned = r.bytes(), n = turned.length / 8, raw = new Uint8Array(turned.length); for (let k = 0; k < 8; k++) for (let i = 0; i < n; i++) raw[i * 8 + k] = turned[k * n + i];
  const count = r.int(), keys = Array.from({ length: count }, () => []); for (let c = 0; c < NUMBERS; c++) { let a = 0, b = 0; for (let i = 0; i < count; i++) { const v = r.int() + (c < 5 && i > 1 ? 2 * a - b : a); keys[i].push(v); b = a; a = v; } }
  const exact = new Float64Array(raw.buffer); return { clip: new Clip({ steps: [{ kinds, nums: new Float32Array(exact), exact }], words: h.words, shapes: h.shapes, town: h.town, keys }), keys, about: h.about, end: h.end, mended, checked: !!check };
}
