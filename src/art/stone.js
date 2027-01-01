// How the stone giant looks: Hrungnir's kin, whose head and heart are stone. All of him is gray rock that nothing cuts, but for his chest: it's cracked, the light of his heart shows through,
// and once it's broken open the heart itself is there to hit. His rules are in ../stone.js.
import { THREE, V, clamp01, dir, rng, lerp } from '../math.js';
import { GiantArt, BONES, bindPose } from './giant.js';
import { BUILDS, solvePose } from '../giant.js';
import { ice, spotColor, beatNow, beatHeld } from './look.js';
import { Skin } from './body.js';
import { shaper, wholeBody } from './whole.js';

const C = (h) => new THREE.Color(h), SNOW = C(0xeef3f8), HOLLOW = C(0x0b0d11), GLOW = (k = 1) => spotColor('neckSpot', k);
// Gray, so the ice's own shader leaves it alone; only its light from behind and its shine are taken out, since stone has neither.
function stoneMaterial() {
  const m = ice(false), was = m.onBeforeCompile, heart = m.userData.heart = { value: 1 }; m.onBeforeCompile = (s) => { was(s); s.uniforms.uHeart = heart; const a = 'outgoingLight += diffuseColor.rgb * (edge * 0.55 + through * 0.9) * vec3(0.7, 1.0, 1.1) + glint * 0.35;'; if (!s.fragmentShader.includes(a)) throw new Error('the ice shader changed'); s.fragmentShader = s.fragmentShader.replace(a, 'outgoingLight += diffuseColor.rgb * edge * 0.2;');
    const b = '* mix(1.0, vColor.g, 0.7) * (1.0 - red)'; if (!s.fragmentShader.includes(b)) throw new Error('the glow shader changed'); s.fragmentShader = 'uniform float uHeart;\n' + s.fragmentShader.replace(b, b + ' * (vColor.b < 8.5 ? uHeart : 1.0)'); }; // how bright his heart and the cracks over it are, past white so the light spills out
  m.userData.plain = m.onBeforeCompile; m.userData.kind = 'stone'; return m;
}

// A boulder: an egg cut to flats that are never the same twice.
function rocks(S, seed) {
  const rand = rng(seed), G = 2.39996;
  const rock = (c, r, w, s = 0.15, n = 15) => { const turn = rand() * 6.28, N = Array.from({ length: n }, (_, i) => { const y = 1 - 2 * (i + 0.5) / n, a = turn + i * G, q = Math.sqrt(1 - y * y), d = V(Math.cos(a) * q + (rand() - 0.5) * 0.3, y + (rand() - 0.5) * 0.3, Math.sin(a) * q + (rand() - 0.5) * 0.3).normalize(), m = V(d.x / r[0], d.y / r[1], d.z / r[2]); m.k = 1 / m.length(); m.far = (0.84 + 0.16 * rand()) * m.k; return m; }); S.E(c, r, w, s); Object.assign(S.list[S.list.length - 1], { n: N, r: V(...r).multiplyScalar(1.25) }); };
  return { rand, rock };
}
const hole = (S, c, r) => { S.E(c, r, {}, 0.1); S.list[S.list.length - 1].hole = true; };
// Arms and legs. `k` scales: upper arm, forearm, thigh, shin, foot.
function limbs(S, j, rock, { up, fore, thigh, shin, foot, pile }) {
  for (const s of ['L', 'R']) {
    const k = s === 'L' ? -1 : 1, w = (n) => ({ [n + s]: 1 }), J = (n) => j[n + s], at = (a, b, t, x = 0, z = 0) => a.clone().lerp(b, t).add(V(x * k, 0, z)), sh = J('shoulder'), el = J('elbow'), wr = J('wrist'), hip = J('hip'), kn = J('knee'), an = J('ankle'), U = w('upperArm'), F = w('foreArm'), T = w('thigh'), B = w('shin'), X = w('foot');
    S.R(at(sh, el, -0.05), el, up * 0.8, up * 0.62, U, 0.2); rock(at(sh, el, 0.5, 0.05), [up * 0.95, 1.05, up * 0.95], U, 0.12);
    S.R(el, at(el, wr, 1.02), up * 0.6, fore * 0.72, F, 0.15); rock(at(el, wr, 0.62, 0.05), [fore, 1.25, fore * 1.05], F, 0.14); if (pile) rock(at(el, wr, 0.15, 0.25, 0.3), [fore * 0.75, 0.75, fore * 0.7], F, 0.08);
    S.R(at(hip, kn, 0.02), kn, thigh, thigh * 0.72, T, 0.2); rock(at(hip, kn, 0.42, 0.12, -0.1), [thigh * 1.12, 1.45, thigh * 1.12], T, 0.14); rock(at(kn, an, -0.02, 0, -0.3), [shin * 0.72, 0.62, shin * 0.62], { ['thigh' + s]: 0.45, ['shin' + s]: 0.55 }, 0.1);
    S.R(kn, an, shin * 0.72, shin * 0.62, B, 0.15); rock(at(kn, an, 0.5, 0.05, 0.08), [shin * 1.02, 1.5, shin * 1.05], B, 0.14);
    const f = (x, y, z) => an.clone().add(V(x * k, y, z)); rock(f(0.05, -0.1, -0.25), [foot, 0.72, foot * 1.35], X, 0.2); rock(f(-foot * 0.35, -0.38, -foot * 1.35), [foot * 0.5, 0.42, 0.6], X, 0.08); rock(f(foot * 0.5, -0.4, -foot * 1.25), [foot * 0.48, 0.38, 0.55], X, 0.08);
    rock(at(wr, J('fingers'), 0.32), [fore * 0.62, 0.75, fore * 0.8], w('hand'), 0.12);
  }
}
// Three thick fingers and a thumb of broken rock, on the bones that curl them into a fist.
function fingers(skin, j, size, colors, rand) {
  for (const s of ['L', 'R']) {
    const k = s === 'L' ? -1 : 1, wr = j['wrist' + s], d = dir(j['fingers' + s].clone().sub(wr)), out = dir(d.clone().cross(V(0, 0, -1))); if (out.x * k < 0) out.negate(); const g = size, q = (x, y, z) => wr.clone().addScaledVector(d, x).addScaledVector(out, y).add(V(0, 0, -z)); j['palm' + s] = { d, out, g };
    const seg = (a, b, n, t, col) => { const al = dir(b.clone().sub(a)), f = dir(V(0, 0, -1).addScaledVector(al, al.z)), e = al.clone().cross(f), turn = rand(); skin.loft([[-0.12, 0.86], [0.12, 1.06], [0.72, 1], [1.02, 0.78]].map(([u, m]) => ({ w: { [n]: 1 }, pts: Array.from({ length: 6 }, (_, i) => { const r = t * m * (0.9 + 0.2 * rand()), a2 = (i + 0.5 * turn) / 6 * 6.283; return a.clone().lerp(b, u).addScaledVector(e, Math.cos(a2) * r).addScaledVector(f, Math.sin(a2) * r); }) })), (i, m) => colors[(i + m) % colors.length]); };
    const digit = (i, a, b, c, t) => { const n = `digit${s}${i}`; Object.assign(j, { [n + 'a']: a, [n + 'aEnd']: b, [n + 'b']: b, [n + 'bEnd']: c }); seg(a, b, n + 'a', t, 0); seg(b, c, n + 'b', t * 0.96, 0); };
    for (let i = 0; i < 3; i++) { const c = (0.42 - i * 0.42) * g, l = (i === 1 ? 0.56 : 0.5) * g; digit(i, q(0.78 * g, 0, c), q(0.78 * g + l, 0, c * 1.08), q(0.78 * g + l * 1.9, 0, c * 1.1), 0.235 * g); }
    digit(3, q(0.2 * g, -0.03, 0.42 * g), q(0.52 * g, -0.1, 0.8 * g), q(0.95 * g, -0.12, 1.0 * g), 0.245 * g);
  }
}

// His looks. `chest`: the middle of the broken part, and half its width and height. `colors`: fold, deep, mid, pale.
export const STONES = {
  // A piece of a mountain that got up: a great back of layered rock with snow on it, a small head low in front, and boulders for fists.
  crag: { chest: [0, 2.45, 1.4, 1.2], fist: 1.8, strata: 1, colors: [0x27292d, 0x50545a, 0x7b7f84, 0xa6a7a5], eyes: [0.46, 5.9, 0.3, 0.13],
    shapes(j) {
      const S = shaper(j), { P, E, R, plate, chest, hips, mid } = S, { rock } = rocks(S, 12), W = { head: 1 };
      E(P(0, -0.3, 0), [1.95, 1.0, 1.25], hips); E(P(0, 1.1, 0.1), [2.5, 1.75, 1.5], mid(0.45), 0.4); rock(P(0, 2.5, 0.1), [3.4, 2.1, 1.85], chest, 0.3, 17); plate(P(-0.5, 0.95, -0.85), [1.45, 0.8, 0.75], -6, -4, mid(0.4), 0.12, 0.3, -6); plate(P(1.25, 0.75, -0.6), [0.95, 0.95, 0.75], -18, -4, mid(0.35), 0.1, 0.28, 8); plate(P(0.12, -0.75, -0.72), [1.55, 0.95, 0.62], 4, 6, hips, 0.15, 0.3, 3); plate(P(0.1, -1.75, -0.66), [0.95, 0.75, 0.5], 4, 4, hips, 0.15, 0.24, -4); plate(P(-0.1, -0.85, 0.75), [1.7, 1.15, 0.62], -3, 4, hips, 0.15, 0.3, -3); 
      // The back: crags set up on end, each higher than the last toward the middle.
      plate(P(-0.55, 4.9, 1.25), [1.15, 2.0, 0.85], 8, -14, chest, 0.1, 0.3, 9); plate(P(0.95, 4.5, 1.2), [0.95, 1.8, 0.8], -10, -12, chest, 0.08, 0.3, -12); plate(P(-2.0, 4.2, 0.95), [0.85, 1.55, 0.85], 14, -10, chest, 0.08, 0.28, 20); plate(P(2.3, 4.0, 0.9), [0.9, 1.45, 0.85], -16, -8, chest, 0.08, 0.28, -24); rock(P(0, 3.4, 1.3), [2.6, 1.5, 1.1], chest, 0.15);
      plate(P(-2.05, 3.0, -0.7), [1.35, 1.25, 0.85], 18, 5, chest, 0.15, 0.36, 6); plate(P(2.05, 2.95, -0.7), [1.35, 1.2, 0.85], -18, 5, chest, 0.15, 0.36, -8); plate(P(0, 2.5, -0.95), [1.7, 1.45, 0.85], 0, 4, chest, 0.25, 0.4);
      R(P(0, 3.7, 0.1), P(0, 4.9, -0.35), 1.5, 1.15, { chest: 0.4, neck: 0.6 }, 0.25);
      plate(P(0, 5.75, -0.55), [1.12, 1.15, 1.02], 0, 4, W, 0.15, 0.36); plate(P(0, 6.33, -1.42), [1.12, 0.24, 0.42], 0, -18, W, 0.05, 0.12, 2); plate(P(0, 5.02, -0.92), [0.72, 0.5, 0.72], 0, 10, W, 0.15, 0.22); plate(P(0, 5.72, -1.62), [0.2, 0.52, 0.3], 0, -12, W, 0.04, 0.09); for (const k of [-1, 1]) plate(P(k * 0.72, 5.5, -1.1), [0.34, 0.42, 0.42], -k * 26, 8, W, 0.1, 0.14); plate(P(0.15, 6.95, -0.4), [0.85, 0.55, 0.85], 14, -6, W, 0.1, 0.3, 10);
      for (const k of [-1, 1]) hole(S, P(k * 0.47, 5.93, -1.62), [0.36, 0.22, 0.3]); hole(S, P(0, 5.16, -1.75), [0.5, 0.05, 0.35]);
      for (const s of ['L', 'R']) { const k = s === 'L' ? -1 : 1, sh = j['shoulder' + s]; rock(sh.clone().add(V(k * 0.35, k > 0 ? 0.55 : 0.2, 0)), [1.65, k > 0 ? 1.65 : 1.3, 1.55], { chest: 0.4, ['upperArm' + s]: 0.6 }, 0.1); }
      limbs(S, j, rock, { up: 1.25, fore: 1.65, thigh: 1.4, shin: 1.32, foot: 1.3 }); return S.list;
    } },
  // Standing stones that walk. Tall slabs with rounded tops, as on Gotland. Mike: "The stone guy doesn't need red on his chest."
  slab: { chest: [0, 2.75, 1.3, 1.35], fist: 1.4, colors: [0x26221f, 0x4f4b47, 0x7c7770, 0xa8a196], eyes: [0.64, 6.25, 0.42, 0.1],
    shapes(j) {
      const S = shaper(j), { P, E, R, plate, chest, hips, mid } = S, { rock } = rocks(S, 31), W = { head: 1 };
      E(P(0, -0.3, 0), [1.45, 0.9, 0.95], hips); E(P(0, 0.9, 0), [2.2, 1.7, 1.2], mid(0.35), 0.4); plate(P(-0.7, 0.75, -0.62), [1.25, 0.75, 0.55], -4, -3, mid(0.4), 0.12, 0.26, -7); plate(P(1.0, 0.6, -0.55), [1.0, 0.85, 0.55], -10, -3, mid(0.35), 0.12, 0.26, 9); plate(P(0.12, -0.75, -0.72), [1.55, 0.95, 0.62], 4, 6, hips, 0.15, 0.3, 3); plate(P(0.1, -1.75, -0.66), [0.95, 0.75, 0.5], 4, 4, hips, 0.15, 0.24, -4); plate(P(-0.1, -0.85, 0.75), [1.7, 1.15, 0.62], -3, 4, hips, 0.15, 0.3, -3); 
      plate(P(0, 2.95, -0.15), [2.5, 1.75, 1.0], 0, 2, chest, 0.2, 0.3); plate(P(-0.9, 1.35, -0.2), [1.45, 0.75, 0.95], 0, 2, mid(0.7), 0.1, 0.24, -9); plate(P(1.15, 1.5, -0.2), [1.2, 0.8, 0.95], 0, 2, mid(0.7), 0.1, 0.24, 12);  plate(P(0, 2.2, 0.85), [1.7, 1.9, 0.5], 0, 4, chest, 0.1, 0.3);
      // One stone from hips to crown, a little narrower the higher it goes, with a face cut near the top. There's no neck to see, so nobody looks for one.
      plate(P(0, 4.75, -0.1), [1.95, 1.2, 0.98], 0, 2, { chest: 0.7, neck: 0.3 }, 0.3, 0.34); plate(P(0, 6.3, -0.15), [1.62, 1.35, 0.92], 0, 2, W, 0.3, 0.34); plate(P(-0.35, 7.3, -0.15), [1.1, 0.75, 0.86], 0, 2, W, 0.15, 0.34, 16); plate(P(0.55, 7.0, -0.1), [0.95, 0.7, 0.84], 0, 2, W, 0.12, 0.3, -22);
      plate(P(0, 6.62, -1.12), [1.42, 0.2, 0.3], 0, -12, W, 0.06, 0.09); plate(P(0, 5.95, -1.15), [0.22, 0.6, 0.26], 0, -8, W, 0.04, 0.08); for (const k of [-1, 1]) hole(S, P(k * 0.66, 6.27, -1.26), [0.48, 0.2, 0.3]); hole(S, P(0, 5.12, -1.2), [0.72, 0.06, 0.35]);
      for (const s of ['L', 'R']) { const k = s === 'L' ? -1 : 1, sh = j['shoulder' + s], el = j['elbow' + s], wr = j['wrist' + s]; R(P(k * 1.9, 3.3, 0), sh, 1.05, 1.0, { chest: 0.75, ['upperArm' + s]: 0.25 }, 0.3); plate(sh.clone().add(V(k * 0.3, 0.25, 0)), [0.98, k > 0 ? 1.45 : 1.15, 1.3], -k * 6, 0, { chest: 0.35, ['upperArm' + s]: 0.65 }, 0.08, 0.26, -k * 9); plate(el.clone().lerp(wr, 0.55).add(V(k * 0.35, 0, 0)), [0.6, 1.6, 1.1], 0, 0, { ['foreArm' + s]: 1 }, 0.08, 0.24, k * 8); plate(j['knee' + s].clone().lerp(j['ankle' + s], 0.42).add(V(0, 0, -0.5)), [0.85, 1.6, 0.45], -k * 6, 0, { ['shin' + s]: 1 }, 0.08, 0.2); }
      limbs(S, j, rock, { up: 1.05, fore: 1.15, thigh: 1.2, shin: 1.12, foot: 1.15 }); return S.list;
    } },
};

// Where the cracks run from the middle of his chest to its edge: each spoke's angle (degrees), how far it goes on past the edge, and the kinks in it.
const SPOKES = [[108, 1.6, 0.3], [14, 1.5, -0.34], [-38, 1.8, 0.28], [-112, 1.35, -0.3], [176, 1.75, 0.32]];
const hit = V(0.12, 0.1, 0); // the cracks don't meet quite in the middle
function chestOf(body, j, look) {
  const [cx, cy, w, h] = look.chest, o = j.pelvis, lid = [], veins = new Skin(['a']), sheet = new Skin(['a']), a1 = { a: 1 }, colors = look.colors.map(C), q = V();
  const front = (x, y) => { let z = -3.2; for (; z < 0.4 && body.solid(q.set(o.x + cx + x, o.y + cy + y, o.z + z)) > 0; z += 0.04); return z; };
  const on = (x, y, d = 0) => V(x, y, front(x, y) + d), line = SPOKES.map(([a, far, bend]) => { const t = a * Math.PI / 180, e = [Math.cos(t), Math.sin(t)], p = (u) => { const b = bend * Math.sin(u * 5) * 0.9; return [lerp(hit.x, 0, Math.min(1, u)) + e[0] * w * u - e[1] * b, lerp(hit.y, 0, Math.min(1, u)) + e[1] * h * u + e[0] * b]; }; return { p, far }; });
  const at = V(cx, cy, 0).add(o);
  line.forEach((l, i) => { // the slabs between the cracks, each pulled in a little from its neighbors
    const m = line[(i + 1) % line.length], us = [0.06, 0.38, 0.7, 1.03], [t0, t1] = [l, m].map(({ p }) => { const [x, y] = p(1.03); return Math.atan2(y / h, x / w); }), turn = ((t1 - t0) % 6.2832 - 6.2832) % 6.2832, rim = [1, 2].map((n) => { const a = t0 + turn * n / 3, k = 1.08 + 0.05 * ((i * 2 + n) % 3); return [Math.cos(a) * w * k, Math.sin(a) * h * k]; });
    const edge = [...us.map((u) => l.p(u)), ...rim, ...[...us].reverse().map((u) => m.p(u))], mid = edge.reduce((a, [x, y]) => [a[0] + x / edge.length, a[1] + y / edge.length], [0, 0]), c = V(mid[0], mid[1], front(...mid)), [gx, gy] = [[0.45, 0], [0, 0.45]].map(([x, y]) => clampTo((front(mid[0] + x, mid[1] + y) - front(mid[0] - x, mid[1] - y)) / 0.9, 0.45)); // each slab is one flat piece, a little askew
    const pts = edge.map(([x, y], n) => { const r = Math.hypot(x - mid[0], y - mid[1]) || 1, u = n < 4 ? us[n] : n < 6 ? 2 : us[9 - n], gap = u > 1 ? (u > 1.5 ? 0 : 0.05) : 0.16 - 0.06 * u; return [x + (mid[0] - x) * gap / r - mid[0], y + (mid[1] - y) * gap / r - mid[1]]; }), s = new Skin(['a']), ring = (d, k) => ({ w: a1, pts: pts.map(([x, y]) => V(x * k, y * k, (x * gx + y * gy) * k + d)) });
    s.loft([ring(0.5, 0.97), ring(0.06, 1), ring(-0.03, 0.95)], (a, b) => (a === 0 ? colors[0] : colors[2]).clone().multiplyScalar(0.9 + 0.05 * ((i * 3) % 4))); lid.push({ geometry: s.geometry(), at: at.clone().add(c), way: dir(V(mid[0], mid[1] + 0.3, -1.2)) });
    // And on past the edge, thinner, over whole rock.
    const steps = [0.96, 1.12, 1.28, 1.44, 1.6, 1.76].filter((u) => u <= l.far + 0.05); for (let n = 1; n < steps.length; n++) { const [a, b] = [l.p(steps[n - 1]), l.p(steps[n])], t = (u) => 0.1 * (1 - (u - 0.96) / (l.far - 0.9)), side = dir(V(a[1] - b[1], b[0] - a[0], 0)), e = (p, k) => on(p[0] + side.x * k, p[1] + side.y * k, -0.08); veins.patch([e(a, t(steps[n - 1])), e(b, t(steps[n])), e(b, -t(steps[n])), e(a, -t(steps[n - 1]))], a1, GLOW(0.9), V(0, 0, 2)); }
  });
  const rim = line.map((l) => on(...l.p(0.99), 0.2)); rim.forEach((p, i) => sheet.tri(on(hit.x, hit.y, 0.2), p, rim[(i + 1) % rim.length], a1, a1, a1, GLOW(1), V(0, 0, 3)));
  // The heart: a stone with three horns, as the old tale has it.
  const heart = new Skin(['a']), ring = (z, r, n) => Array.from({ length: 9 }, (_, i) => { const a = (i * 40 + 90) * Math.PI / 180, q = r * [1.12, 0.74, 0.7][i % 3] * (1 + 0.06 * (((i * 5 + n) % 4) - 1.5)); return V(Math.cos(a) * q, Math.sin(a) * q, z + 0.05 * ((i * 7 + n) % 3 - 1)); });
  heart.loft([[-0.62, 0.3, 0], [-0.42, 0.72, 1], [0.02, 1, 2], [0.45, 0.7, 3]].map(([z, q, n]) => ({ w: a1, pts: ring(z, q, n) })), (i, m) => (i && (m * 4 + i * 3) % 7 < 2 ? colors[1] : GLOW([0.9, 0.4, 0.15][i] * [1, 0.35, 0.65][(m * 2 + i) % 3]))); // stone over it here and there, with the light coming through
  return { lid, veins: veins.geometry(), sheet: sheet.geometry(), heart: heart.geometry(), at, deep: front(0, 0) };
}

const clampTo = (x, m) => Math.max(-m, Math.min(m, x));

const made = {};
const nothing = () => { const s = new Skin(['a']); s.tri(V(), V(0, 0.001, 0), V(0, 0, 0.001), { a: 1 }, { a: 1 }, { a: 1 }, HOLLOW, V(1, 0, 0)); return s.geometry(); };
function build(name) {
  if (made[name]) return made[name]; const look = STONES[name], j = solvePose(bindPose(BUILDS.kinds[5])), skin = new Skin(BONES.map((q) => q[0])), colors = look.colors.map(C), [cx, cy, w, h] = look.chest, rand = rng(7), P = (x, y, z) => j.pelvis.clone().add(V(x, y, z)), mid = P(cx, cy, 0);
  // Darker low down and in the grooves, pale where it faces the sky, and snow on whatever is flat enough to hold it.
  const tone = (v, n, dark, jj, solid) => { if (solid(v) < -0.16) return HOLLOW;
    if (n.y > 0.8 && v.y > 10.8 && Math.abs(v.x) + Math.abs(v.z) > 0.3) return SNOW; const up = n.y * 0.5 + 0.5, lit = clamp01(0.18 + 0.045 * v.y + 0.35 * (up - 0.4)), c = colors[1].clone().lerp(colors[2], clamp01(lit * 1.6)).lerp(colors[3], clamp01(lit * 1.5 - 0.75));
    if (look.strata) { const l = Math.sin((v.y + v.x * 0.22 + v.z * 0.1) * 2.6); if (l > 0.55 && Math.abs(n.y) < 0.6) c.lerp(colors[1], 0.45); } return c.lerp(colors[0], Math.min(0.8, dark * 1.2)); };
  const shapes = (jj) => { const list = look.shapes(jj), S = { list, E: null }; const K = shaper(jj); K.E(P(cx, cy, -1.55), [w * 0.96, h * 0.96, 1.25], {}, 0.1); for (const [a] of SPOKES) { const t = a * Math.PI / 180, e = V(Math.cos(t) * w, Math.sin(t) * h, 0), at = P(cx, cy, -1.5); K.R(at.clone().addScaledVector(e, 0.7), at.clone().addScaledVector(e, 0.97), 0.42, 0.1, {}, 0.1); } for (const q of K.list) { q.hole = true; list.push(q); } return list; };
  const body = wholeBody(skin, j, null, { shapes, tone, cell: 0.28, wide: 8, deep: [-3.4, 3.4], tall: 18.5, soft: Math.cos(0.3) }, 'stone-' + name);
  fingers(skin, j, look.fist, [colors[2], colors[1].clone().lerp(colors[2], 0.5), colors[2].clone().lerp(colors[3], 0.4)], rand);
  const eyes = new Skin(['a']); { const [x, y, ew, eh] = look.eyes, z = (px) => { let d = -3; const q = V(); for (; d < 0 && body.field(q.set(j.pelvis.x + px, j.pelvis.y + y, j.pelvis.z + d)) > 0; d += 0.03); return d - 0.05; }; for (const k of [-1, 1]) eyes.patch([[-1, -0.9], [-0.9, 0.3], [0.2, 0.9], [1, 1.25], [0.75, -0.3], [0, -0.95]].map(([a, b]) => P(k * (x + a * ew * 0.8), y + b * eh, z(k * x))), { a: 1 }, spotColor('eyes'), P(k * x, y, 1)); }
  const empty = nothing(); return (made[name] = { look: { name, neck: 1.1, head: [1, 1, 1.5], arm: 1, fist: 1, leg: 1 }, geometry: skin.geometry(), bind: j, plain: true, material: stoneMaterial, at: { neckSpot: P(0, 4.62, 0.11), calfL: j.kneeL.clone(), calfR: j.kneeR.clone() }, jaw: { low: empty, up: empty, hole: empty }, eyes: empty, face: eyes.geometry(), chest: chestOf(body, j, look), colors });
}

export const ROCK = [0x7b7f84, 0x565a60, 0xa6a7a5]; // what flies off him
const boulders = new Map();
function boulder(n, colors) {
  const key = n + colors.map((c) => c.getHex()).join(); if (boulders.has(key)) return boulders.get(key); const rand = rng(40 + n), g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, far = new Map(), col = [], v = V();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = [v.x, v.y, v.z].map((x) => Math.round(x * 100)).join(); if (!far.has(k)) far.set(k, 0.78 + 0.34 * rand()); v.multiplyScalar(far.get(k)); p.setXYZ(i, v.x, v.y, v.z); }
  for (let i = 0; i < p.count; i += 3) { const c = colors[1].clone().lerp(rand() < 0.5 ? colors[2] : colors[3], 0.35 + 0.5 * rand()); for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.deleteAttribute('uv'); g.computeVertexNormals(); g.computeBoundingSphere(); boulders.set(key, g); return g;
}
// His heart's light: a slow, soft swell every so many seconds, never a flash, so it can't be taken for the star on his fist. Mike, 2027-01-01: "needs to glow more, and maybe do a little bit of pulsation on the glow". Each pair is dimmest and brightest, behind the cracks and laid open.
const HEART = { every: 1.5, still: 0.6, light: { shut: [1.5, 4.5], open: [2, 7] }, halo: { shut: [0.4, 0.95], open: [0.5, 1.15] }, wide: { shut: 7, open: 8.5 }, out: 2.4 };
export class StoneArt extends GiantArt {
  constructor(scene, id = 0, name = 'crag') {
    const m = build(name); super(scene, id, true, m); const c = m.chest, on = (g, bone, at) => { const q = this.body.attach(bone, new THREE.Mesh(g, this.material), at); q.castShadow = q.receiveShadow = true; return q; };
    this.face3 = on(m.face, 'head', V()); this.lid = c.lid.map((p) => on(p.geometry, 'chest', p.at)); this.ways = c.lid.map((p) => p.way); this.veins = on(c.veins, 'chest', c.at); this.sheet = on(c.sheet, 'chest', c.at); this.heart = on(c.heart, 'chest', c.at.clone().add(V(0, 0, c.deep + 0.6))); this.heart.scale.setScalar(Math.min(...m.chest.size || [1.15])); this.beat = 0;
  }
  // What he falls apart into: whole rocks, where each part of him was.
  slabs() {
    if (!this.last) return super.slabs(); const out = [], colors = this.model.colors, rand = rng(5 + (this.last.id || 0));
    for (const c of this.last.capsules()) { const l = c.a.distanceTo(c.b), n = Math.max(1, Math.round(l / (c.r * 1.3))) * (c.r > 1.9 ? 2 : 1), r = Math.min(1.9, c.r * 0.95); for (let i = 0; i < n; i++) {
      const at = c.a.clone().lerp(c.b, (i + 0.5) / n).add(V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(c.r > 1.9 ? 1.8 : 0.4)), s = r * (0.75 + 0.35 * rand()), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6));
      out.push({ bone: c.bone, geometry: boulder(Math.floor(rand() * 4), colors), material: this.material, matrix: new THREE.Matrix4().compose(at, q, V(s, s * (0.75 + 0.3 * rand()), s)), center: at, r: s, tones: ROCK, drop: 34 }); } }
    return out;
  }
  // The slabs over his heart, each with the way it flies.
  breakOpen() { this.group.updateMatrixWorld(true); return this.lid.map((m, i) => { const g = m.geometry; g.boundingSphere || g.computeBoundingSphere(); return { geometry: g, material: this.material, matrix: m.matrixWorld.clone(), center: g.boundingSphere.center.clone().applyMatrix4(m.matrixWorld), r: g.boundingSphere.radius * 0.6, way: this.ways[i].clone().transformDirection(m.matrixWorld) }; }); }
  // His light goes out.
  goOut() { this.dark = true; }
  update(t, alpha, dt = 1 / 60) {
    super.update(t, alpha, dt); this.last = t; const open = !!t.opened; if (this.dark) { this.face3.visible = this.veins.visible = this.sheet.visible = this.heart.visible = false; this.lid.forEach((m) => { m.visible = false; }); this.halos.set('neckSpot', this.now.neckSpot, null, 0, 0); this.halos.set('eyes', this.now.eyes, null, 0, 0); return; } this.lid.forEach((m) => { m.visible = !open; }); this.sheet.visible = !open; this.heart.visible = open; this.beat += dt;
    const how = open ? 'open' : 'shut', s = beatHeld() ? HEART.still : 0.5 - 0.5 * Math.cos(this.beat / HEART.every * 2 * Math.PI), from = ([a, b]) => lerp(a, b, s); this.material.userData.heart.value = from(HEART.light[how]); this.heart.scale.setScalar(0.95 + 0.07 * s); for (const n of ['handL', 'handR', 'calfL', 'calfR']) this.halos.set(n, this.now[n], null, 0, 0);
    const at = this.heart.getWorldPosition(V()); const front = this.world(V(0, 0, -1)); this.halos.set('neckSpot', at.clone().addScaledVector(front, HEART.out) /* in front of his chest, or the rock round it cuts the glow off on one side */, front, HEART.wide[how], from(HEART.halo[how]) / (0.3 + 0.7 * beatNow()) * this.lit); this.now.neckSpot = at;
  }
}
