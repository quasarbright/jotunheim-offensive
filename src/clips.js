// The best kill, the fastest kill and the longest streak each keep their replay between visits. A better one takes the old one's place.
// The ones you save yourself stay till you delete them. What they're called is in one list (`saved`), so the board opens without reading any of them.
import { open } from './squeeze.js';
import { STEPS } from './film.js';

export const KINDS = { best: 'Best Kill', fast: 'Fastest Kill', streak: 'Longest Streak' };
export const newest = (a, b) => (b.played || b.on) - (a.played || a.on) || b.on - a.on; // the order on the board. One kill can set several records, so copies of them share a time
export const star = (k, clip, value) => { const by = { best: 'points', fast: 'speed' }[k]; return by && clip.marks.find((m) => m.what === 'kill' && m[by] === value) || null; }; // the kill a clip was kept for. A streak has no single one
export const kindOf = (a) => { const k = String(a.of || '').split('-')[0]; return KINDS[k] ? k : 'best'; }; // what a saved clip is a copy of. Any other one goes by its best kill
export const tail = (text) => String(text || '').trim().slice(-60); // enough of a copied clip to know it by
const BEFORE = 7 * STEPS, RUNUP = 4 * STEPS, AFTER = 3 * STEPS, OVER = 5.2 * STEPS; // how much a clip holds before the kill, before a streak's first one, and after. A streak is over once this long passes without a kill

// The browser's own store for bigger things. Without one (private mode), nothing is kept and nothing is said.
function shelf() {
  const db = new Promise((yes, no) => { const r = indexedDB.open('jotunheim', 1); r.onupgradeneeded = () => r.result.createObjectStore('clips'); r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
  const ask = (mode, does) => db.then((d) => new Promise((yes, no) => { const t = d.transaction('clips', mode), r = does(t.objectStore('clips')); t.oncomplete = () => yes(r.result); t.onerror = t.onabort = () => no(t.error); }));
  return { get: (k) => ask('readonly', (s) => s.get(k)), put: (k, v) => ask('readwrite', (s) => s.put(v, k)), both: (put, gone = []) => ask('readwrite', (s) => { for (const k of gone) s.delete(k); let r = null; for (const [k, v] of put) r = s.put(v, k); return r; }) }; // all of it or none
}

export class Clips {
  constructor(film, { changed = () => {}, store = null, press = null } = {}) {
    this.film = film; this.changed = changed; this.kept = {}; this.saved = []; this.due = {}; this.first = null; this.saving = Promise.resolve(); this.press = press || this.byWorker(); try { this.store = store || shelf(); } catch { this.store = null; }
    this.ready = Promise.all(Object.keys(KINDS).map(async (k) => { const c = this.store && await this.store.get(k); if (c) this.kept[k] = c.about; })).then(async () => { if (this.store) this.saved = await this.store.get('saved') || []; }).then(() => changed(), () => { this.store = null; changed(); });
  }
  byWorker() { let w = null, n = 0; const waiting = new Map(); return (job) => new Promise((yes, no) => { if (!w) { w = new Worker(new URL('./clip-worker.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data }) => { const [y, x] = waiting.get(data.id); waiting.delete(data.id); if (data.error) x(new Error(data.error)); else y(data); }; w.onerror = (e) => { for (const [, x] of waiting.values()) x(e); waiting.clear(); w = null; }; } const id = ++n; waiting.set(id, [yes, no]); w.postMessage({ id, ...job }, job.clip.steps.flatMap((s) => [s.kinds.buffer, s.nums.buffer])); }); }
  reset() { this.due = {}; this.first = null; this.film.hold = Infinity; }

  // A kill, in the step that's about to be kept. `says` is what it's called, `stands` how the run stands.
  kill(e, says) {
    const now = this.film.steps, best = (k) => this.due[k]?.about.value ?? this.kept[k]?.value ?? 0, note = (k, value, more, from, due = now + AFTER) => { if (value > best(k)) this.due[k] = { from: Math.max(0, from), to: now + AFTER, due, about: { kind: k, value, says: more, on: Date.now(), kill: now } }; };
    if (e.streak <= 1 || this.first === null) this.first = now; note('best', e.points, says, now - BEFORE); note('fast', Math.round(e.speed), says, now - BEFORE); if (e.streak > 1) note('streak', e.streak, '', this.first - RUNUP, now + OVER); this.lastKill = now; this.holdOn();
  }
  // The film keeps what a clip still needs.
  holdOn() { const all = Object.values(this.due).map((d) => d.from); if (this.first !== null && this.film.steps - this.lastKill < OVER) all.push(Math.max(0, this.first - RUNUP)); this.film.hold = Math.min(...all, Infinity); }
  // After every step: whatever has played out gets kept. `all`: the run stops here, so what there is of it. `maybe`: it's only paused, so it's kept again once it has played out.
  tick(about, all = false, maybe = false) { if (this.first === null) return; for (const [k, d] of Object.entries(this.due)) if (all || this.film.steps >= d.due) { if (!maybe) delete this.due[k]; this.keep(k, d, about()); } this.holdOn(); if (this.film.hold === Infinity) this.first = null; }
  keep(k, d, more) {
    if (!this.store) return; const clip = this.film.cut(d.from, d.to), about = { ...more.about, ...d.about, seconds: Math.floor(clip.length / STEPS + 1e-6) }, was = this.kept[k]; this.kept[k] = about;
    const said = { best: `${about.value.toLocaleString('en-US')} points`, fast: `${about.value} m/s`, streak: `${about.value} kills` }[k];
    this.saving = this.saving.then(async () => { about.pic = await about.pic || ''; delete about.kill; const { bytes, text } = await this.press({ clip: { ...clip }, about, end: null, line: `Midgard Offensive, ${KINDS[k].toLowerCase()}, ${said}` }); await this.store.put(k, { about, bytes, text }); }).then(() => this.changed(), (e) => { console.error(e); if (this.kept[k] === about) this.kept[k] = was; });
  }
  // A still of each kill that's about to be kept, taken a moment after it. Call it right after drawing: it only asks for one when it needs it.
  picture(take) { for (const d of Object.values(this.due)) if (!d.about.pic && this.film.steps - d.about.kill >= 8) d.about.pic = take(); }
  // Keeps a clip for good. `text` is it as text, `about.of` says what it's a copy of, so nobody saves the same one twice. `over`: in the place of the oldest.
  // Says why when it can't: 'full' or 'nowhere'.
  async save(clip, about, text, over = false) {
    await this.ready; if (!this.store) throw new Error('nowhere'); const id = `saved-${Date.now()}`, one = { played: Date.now(), ...about, tail: tail(text), id, on: Date.now(), seconds: Math.floor(Math.min(30 * STEPS, clip.length) / STEPS + 1e-6) }, old = over ? this.oldest : null;
    const copy = { ...clip, steps: clip.steps.map((s) => ({ kinds: s.kinds.slice(), nums: s.nums.slice(), exact: null })), star: null }, { bytes } = await this.press({ clip: copy, about: one, text }); // the worker takes what it's given, and this one is still playing
    await this.list((all) => [one, ...all.filter((a) => !old || a.id !== old.id)], [[id, { about: one, bytes, text }]], old ? [old.id] : []); return one;
  }
  get oldest() { return this.saved.reduce((x, a) => (x && x.on <= a.on ? x : a), null); }
  has(of) { return this.saved.some((a) => a.of === of || `text-${a.tail}` === of); }
  async list(change, put = [], gone = []) { const run = this.saving.then(async () => { const all = change(await this.store.get('saved') || []).sort(newest); try { await this.store.both([...put, ['saved', all]], gone); } catch (e) { throw /quota/i.test(`${e && e.name}`) ? new Error('full') : e; } this.saved = all; this.changed(); }); this.saving = run.catch(() => {}); return run; } // another tab may have saved some too
  // Gives back what puts it back where it was.
  async drop(id) { await this.saving; const c = await this.store.get(id); await this.list((all) => all.filter((a) => a.id !== id), [], [id]); return () => this.list((all) => [c.about, ...all], [[id, c]]); }
  async get(k) { await this.saving; const c = await this.store.get(k); return { clip: await open(c.bytes), text: c.text, about: c.about }; }
}
