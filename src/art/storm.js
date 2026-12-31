// Supercharged lightning: a thin zap or two when she swings, and on a kill a bolt comes down out of the sky into the cut and runs on down through the whole giant, lights the ice from inside and is gone.
import { THREE, V, UP, clamp01 } from '../math.js';

export const STORM = { sky: { from: 80, life: 0.34, w: 0.17, hold: 0.05, wide: 2.5, full: 0.1, thin: 0.12 }, run: 0.2, hold: 0.3, gone: 0.46, zap: 0.13, flick: 0.022 }; // in game seconds, and the kill plays in slow motion: how long it takes from the neck to the feet, when it starts to fade, when it's gone, how long a zap lasts, and how often every line changes its shape
const MOST = 1400, SEA = new THREE.Color(0.3, 0.58, 1.25), PALE = new THREE.Color(0.66, 0.95, 1.4), WHITE = new THREE.Color(1.25, 1.4, 1.55), CORE = new THREE.Color(0xeaf6ff), HALO = new THREE.Color(0x2f86ff), rand = () => V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
const COLORS = { blue: { SEA, PALE, WHITE, CORE, HALO, pool: 0x66b4ff }, red: { SEA: new THREE.Color(0.72, 0.02, 0.015), PALE: new THREE.Color(1.45, 0.17, 0.08), WHITE: new THREE.Color(1.7, 0.82, 0.62), CORE: new THREE.Color(0xffd8c8), HALO: new THREE.Color(0xff1f0c), pool: 0xff5a3c } };
// In Berserk it's the same bolt in red.

// A crooked line from a to b, in short pieces. `bow` is how far it strays.
function crooked(a, b, bow, piece = 0.45) {
  const n = Math.max(3, Math.min(20, Math.ceil(a.distanceTo(b) / piece))), out = [a.clone()]; let off = V();
  for (let i = 1; i < n; i++) { off = off.multiplyScalar(0.55).addScaledVector(rand(), bow); out.push(a.clone().lerp(b, i / n).addScaledVector(off, Math.sin(i / n * Math.PI) ** 0.5)); } out.push(b.clone()); return out;
}

export class Storm {
  constructor(scene) {
    const make = (across, more) => { const g = new THREE.BufferGeometry(), idx = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOST * across * 2 * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MOST * across * 2 * 4), 4)); for (let i = 0; i < MOST; i++) for (let j = 0; j < across - 1; j++) { const o = i * across * 2 + j; idx.push(o, o + 1, o + across, o + 1, o + across + 1, o + across); } g.setIndex(idx); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, ...more })); m.frustumCulled = false; m.visible = false; m.renderOrder = 4; scene.add(m); return m; };
    this.halo = make(3); this.core = make(2, { }); this.core.renderOrder = 5; this.bolts = []; this.hits = []; this.wait = 0; this.n = this.m = 0; this.flash = 0; this.strikes = []; this.ink = COLORS.blue; this.red = false;
    const d = new THREE.RingGeometry(0, 1, 32, 6).rotateX(-Math.PI / 2), at = d.attributes.position, c = new Float32Array(at.count * 4); for (let i = 0; i < at.count; i++) { const k = 1 - Math.min(1, Math.hypot(at.getX(i), at.getZ(i))); c.set([1, 1, 1, k ** 1.4], i * 4); } d.setAttribute('color', new THREE.BufferAttribute(c, 4));
    this.pool = new THREE.Mesh(d, new THREE.MeshBasicMaterial({ color: 0x66b4ff, vertexColors: true, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 })); this.pool.visible = false; scene.add(this.pool);
  }
  paint(red) { this.red = red; this.ink = red ? COLORS.red : COLORS.blue; this.pool.material.color.set(this.ink.pool); }
  clear() { this.bolts = []; this.strikes = []; this.flash = 0; for (const h of this.hits) h.art.zap(0, 0); this.hits = []; this.halo.visible = this.core.visible = this.pool.visible = false; }
  // One line between two places that may move. `w` is half its width.
  bolt(from, to, { life = STORM.zap, w = 0.03, bow = 0.35, late = 0, hot = 1, piece } = {}) { this.bolts.push({ from, to, life, w, bow, hot, piece, age: -late }); }
  // A swing that's supercharged: from the steel out to the edge of the cut, one off each axe.
  swing(tip, edge, red = false) { this.paint(red); this.bolt(() => tip(1), () => edge(1), { w: 0.022, bow: 0.3 }); this.bolt(() => tip(0), () => edge(0), { w: 0.018, bow: 0.3, late: 0.03 }); }
  // It jumps from one giant to the next: a thick crooked line between the two, just before the bolt comes down on that one.
  jump(from, to, red) { this.paint(red); for (const [w, bow, late] of [[0.22, 1.7, 0], [0.09, 2.8, 0.03], [0.07, 2.2, 0.06]]) this.bolt(() => from, () => to, { w, bow, late, life: 0.32, hot: 1.6 }); }
  // A giant killed by it. Two in one swing each get a great bolt of their own at the same instant: `more` is the second, and it starts as far along as the first one is.
  kill(art, giant, point, calm, more, red = false) {
    if (!more) this.paint(red);
    this.drawn = false; const first = more && this.strikes[this.strikes.length - 1]; if (first) first.slim = 0.66; this.strikes.push({ slim: (first ? 0.66 : 1) * (art.slim || 1), behind: art.behind, to: point.clone(), foot: giant.pos.clone().setY(0.6), age: first ? Math.min(first.age, 0.04) : 0, k: calm ? 0.5 : 1, calm, next: 0 });
    const h = { art, giant, t: -0.03, k: calm ? 0.4 : 1, calm }; this.hits.push(h);
    const on = (bone, name) => () => art.on(bone, art.bind[name]), lines = [[on('neck', 'neck'), on('chest', 'chest'), 0.09]];
    for (const s of ['L', 'R']) lines.push([on('chest', 'chest'), on('upperArm' + s, 'shoulder' + s), 0.07], [on('upperArm' + s, 'shoulder' + s), on('upperArm' + s, 'elbow' + s), 0.06], [on('foreArm' + s, 'elbow' + s), on('foreArm' + s, 'wrist' + s), 0.05], [on('chest', 'chest'), on('thigh' + s, 'hip' + s), 0.08], [on('thigh' + s, 'hip' + s), on('shin' + s, 'knee' + s), 0.07], [on('shin' + s, 'knee' + s), on('shin' + s, 'ankle' + s), 0.06]);
    h.lines = lines.filter(([a, b]) => { try { return a() && b(); } catch { return false; } }); h.top = art.on('neck', art.bind.neck);
  }
  // The great one: as wide as the giant, all the way from the sky through him to the snow. It's there at once, stays for a blink, then thins out to the bolt inside it, so the cut and she show again.
  // It stands just behind her, whatever is in front of her, so she's always dark against it.
  column(s, eye) {
    const t = (s.age - STORM.sky.full) / STORM.sky.thin, open = s.age < STORM.sky.full ? 1 : 1 - clamp01(t) ** 0.7; if (open <= 0.03) return; const { SEA, PALE, WHITE } = this.ink, W = STORM.sky.wide * s.slim * open * (s.calm ? 0.4 : 1), /* two side by side are a little slimmer, so there's a gap to see between them */ back = eye.clone().sub(s.to).setY(0).normalize(), right = V(back.z, 0, -back.x);
    if (!s.trunk || s.age >= s.turn) { s.turn = s.age + 0.045; const side = s.side || 1, jag = (n, bow) => { const out = []; for (let i = 0; i <= n; i++) { const y = STORM.sky.from * (1 - i / n) ** 1.5; out.push(s.foot.clone().add(V(0, y, 0)).addScaledVector(right, side * 12 * Math.max(0, y - 22) / STORM.sky.from + (i === n ? 0 : (i % 2 ? 0.5 : -0.5) * bow * (0.5 + 0.7 * Math.random())))); } return out; }; // zigzags, tighter the lower it is, and straight down over him
      s.trunk = jag(26, 1.1); s.wide = s.trunk.map((_, i) => (i % 2 ? 1.12 : 0.82) + (Math.random() - 0.5) * 0.35); s.ropes = [-1, 1, -0.3].map((k) => { const p = jag(34, 1.7); return p.map((v, i) => v.addScaledVector(right, k * STORM.sky.wide * s.slim * (0.85 + 0.3 * Math.sin(i * 0.55 + k * 3)))); });
      s.arms = (s.slim < 1 ? [6, 13] : [6, 10, 13, 16, 19]).map((i) => { const way = Math.random() < 0.5 ? -1 : 1, a = s.trunk[i], l = 7 + Math.random() * 6; return crooked(a, a.clone().addScaledVector(right, way * l).add(V(0, -l * (0.3 + Math.random() * 0.5), 0)), 1.5, 1.6); }); }
    const near = s.behind ? -2.2 : Math.max(-2.5, Math.min(2.6, this.her ? this.her.clone().sub(s.foot).setY(0).dot(back) - 0.8 : 2.6)), move = (path) => path.map((v) => v.clone().addScaledVector(back, near)), k = s.k * (s.calm ? 0.8 : 1), trunk = move(s.trunk);
    this.glow(trunk, s.wide.map((w) => w * W * 2.3), 0.85 * k); this.band(trunk, s.wide.map((w) => w * W), SEA, 0.92 * k); this.band(trunk, s.wide.map((w) => (1.9 - w) * W * 0.72), PALE, k); this.band(trunk, s.wide.map((w) => w * W * (this.red ? 0.3 : 0.4)), WHITE, k);
    for (const rope of s.ropes) this.band(move(rope), rope.map((_, i) => W * (i % 2 ? 0.05 : 0.1)), WHITE, k); for (const arm of s.arms) { const p = move(arm), w = p.map((_, i) => W * 0.12 * (1 - i / p.length)); this.glow(p, w.map((x) => x * 4), 0.6 * k); this.band(p, w, WHITE, k); }
  }
  // Two ways to draw a wide line whose width changes along it: one flat color, or light that fades out to its edges.
  sides(path, wide) { const N = path.length - 1; return path.map((p, i) => { const along = path[Math.min(N, i + 1)].clone().sub(path[Math.max(0, i - 1)]); return { p, side: along.cross(this.eye.clone().sub(p)).normalize().multiplyScalar(wide[i]) }; }); }
  band(path, wide, c, a) { const Q = this.core.geometry.attributes, rows = this.sides(path, wide); for (let i = 0; i < rows.length - 1 && this.n < MOST; i++, this.n++) for (let e = 0; e < 2; e++) for (let j = 0; j < 2; j++) { const { p, side } = rows[i + e], o = this.n * 4 + e * 2 + j, k = j * 2 - 1; Q.position.setXYZ(o, p.x + side.x * k, p.y + side.y * k, p.z + side.z * k); Q.color.setXYZW(o, c.r, c.g, c.b, a); } }
  glow(path, wide, a) { const { HALO } = this.ink, P = this.halo.geometry.attributes, rows = this.sides(path, wide); for (let i = 0; i < rows.length - 1 && this.m < MOST; i++, this.m++) for (let e = 0; e < 2; e++) for (let j = 0; j < 3; j++) { const { p, side } = rows[i + e], o = this.m * 6 + e * 3 + j, k = j - 1; P.position.setXYZ(o, p.x + side.x * k, p.y + side.y * k, p.z + side.z * k); P.color.setXYZW(o, HALO.r, HALO.g, HALO.b, j === 1 ? a : 0); } }
  // The bolt itself: high up it's one long crooked line, and it slants in past the head, on the side she's on, so you see it all the way down to the cut.
  strike(s, eye) {
    if (s.age >= s.next) { // it strikes along the same path for a moment, then along another
      s.next = s.age + STORM.sky.hold; const back = eye.clone().sub(s.to), right = V(back.z, 0, -back.x).normalize(), side = s.side ||= Math.random() < 0.5 ? -1 : 1, end = s.to.clone().addScaledVector(back.normalize(), 0.9);
      const low = end.clone().addScaledVector(right, side * 4.2).add(V(0, 11, 0)), high = s.high ||= low.clone().addScaledVector(right, side * 16).addScaledVector(back.setY(0).normalize(), -26).add(V(0, STORM.sky.from, 0)), top = crooked(high, low, 6, 6), main = [...top, ...crooked(low, end, 1.1, 0.9).slice(1)]; s.paths = [[main, 1]];
      for (let i = top.length - 5; i < main.length - 4; i += 2 + Math.floor(Math.random() * 2)) { const a = main[i], long = i < top.length ? 9 : 3.4, way = Math.random() < 0.5 ? -1 : 1; s.paths.push([crooked(a, a.clone().addScaledVector(right, way * long * (0.6 + Math.random() * 0.5)).add(V(0, -long * (0.5 + Math.random() * 0.5), 0)), long * 0.16, long / 7), 0.38]); }
    }
    const k = s.k * (1 - (s.age / STORM.sky.life) ** 2) * (s.calm ? 1 : 0.72 + 0.28 * Math.cos((s.age / STORM.sky.hold) * Math.PI * 2)); for (const [path, w] of s.paths) this.line(path, STORM.sky.w * w, k * (w < 1 ? 0.8 : 1), w < 1 ? 0.65 : 0.1, 2.2);
  }
  update(dt, eye, her) {
    this.her = her;
    this.strikes = this.strikes.filter((s) => (s.age += dt) < STORM.sky.life); this.flash = this.strikes.reduce((m, s) => Math.max(m, s.k * (1 - s.age / STORM.sky.life) ** 1.5), 0);
    this.eye = eye; this.wait -= dt; const fresh = this.wait <= 0 && dt > 0; if (fresh) this.wait = STORM.flick;
    this.bolts = this.bolts.filter((b) => (b.age += dt) < b.life); this.hits = this.hits.filter((h) => { h.t += dt; if (h.t < STORM.gone && !h.art.gone) return true; h.art.zap(0, 0); return false; });
    let lit = null; for (const h of this.hits) { h.strong = h.k * (1 - clamp01((h.t - STORM.hold) / (STORM.gone - STORM.hold))) * (h.calm ? 1 : 0.8 + 0.2 * Math.sin(h.t * 190)); h.art.zap(20 * clamp01(h.t / STORM.run), h.t > 0 ? h.strong : 0, this.red); h.drawn = h.strong; if (!lit || h.strong > lit.strong) lit = h; }
    this.pool.visible = !!lit; if (lit) { const f = this.flash; const p = lit.giant.pos, far = Math.max(8, lit.top.y); this.pool.position.set(p.x, 0.75, p.z); this.pool.scale.setScalar(far * (1.15 + 1.6 * f)); this.pool.material.opacity = Math.max(0.9 * f, 0.95 * lit.strong * clamp01(lit.t / STORM.run)); }
    const any = this.bolts.length || this.hits.length || this.strikes.length; this.halo.visible = this.core.visible = !!any; if (!any) return; if (!fresh && this.drawn) return; this.drawn = true;
    this.n = this.m = 0; for (const s of this.strikes) { this.column(s, eye); this.strike(s, eye); } for (const b of this.bolts) if (b.age >= 0) this.line(crooked(b.from(), b.to(), b.bow, b.piece), b.w, 1 - (b.age / b.life) ** 2, b.hot > 1 ? 0.1 : 0.65, b.hot);
    for (const h of this.hits) { const reach = 20 * clamp01(h.t / STORM.run); for (const [a, b, w] of h.lines) { const p = a(), q = b(); if (h.top.distanceTo(p) > reach) continue; const near = (v) => v.addScaledVector(eye.clone().sub(v).normalize(), 1.15), path = crooked(near(p), near(q), 0.75), seen = h.drawn * (1 - clamp01((h.giant.deadFor - 0.19) / 0.05) * clamp01((15 - Math.min(p.distanceTo(eye), q.distanceTo(eye))) / 3)); /* where the body melts out of the camera's way, its lines go first */ if (seen < 0.02 || h.t <= 0) continue; this.line(path, w, seen); // drawn just in front of the ice, so the body never hides it
      if (Math.random() < (h.calm ? 0.2 : 0.75)) { const s = path[1 + Math.floor(Math.random() * (path.length - 2))]; this.line(crooked(s, s.clone().addScaledVector(rand(), 2.6), 0.9, 0.3), w * 0.5, seen * 0.9); } } }
    for (const [m, across, n] of [[this.halo, 3, this.m], [this.core, 2, this.n]]) { m.geometry.setDrawRange(0, n * (across - 1) * 6); m.geometry.attributes.position.needsUpdate = m.geometry.attributes.color.needsUpdate = true; }
  }
  // Draws one line, facing the camera: a white core that thins out toward its end in a soft blue halo.
  line(path, w, strong, thin = 0.65, hot = 1) {
    const { HALO, CORE } = this.ink, P = this.halo.geometry.attributes, Q = this.core.geometry.attributes, N = path.length - 1, rows = path.map((p, i) => { const along = path[Math.min(N, i + 1)].clone().sub(path[Math.max(0, i - 1)]), side = along.cross(this.eye.clone().sub(p)).normalize(); return { p, side, w: w * Math.max(0.35, p.distanceTo(this.eye) / 11) * (1 - thin * i / N) }; });
    for (let i = 0; i < N && this.n < MOST && this.m < MOST; i++, this.n++, this.m++) for (const [e, row] of [rows[i], rows[i + 1]].entries()) {
      for (let j = 0; j < 3; j++) { const v = row.p.clone().addScaledVector(row.side, (j - 1) * row.w * 5.5), o = this.m * 6 + e * 3 + j; P.position.setXYZ(o, v.x, v.y, v.z); P.color.setXYZW(o, HALO.r, HALO.g, HALO.b, j === 1 ? 0.75 * strong : 0); }
      for (let j = 0; j < 2; j++) { const v = row.p.clone().addScaledVector(row.side, (j * 2 - 1) * row.w), o = this.n * 4 + e * 2 + j; Q.position.setXYZ(o, v.x, v.y, v.z); Q.color.setXYZW(o, CORE.r * hot, CORE.g * hot, CORE.b * hot, strong); } }
  }
}
