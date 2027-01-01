// The witches have two legs under the skirt, and however they move, the skirt hides them from the side.
// Mike, 2027-01-01: "the big witch's legs are just like a stump, which does not look good. It's just like one big stump at the center of the dress."
import test from 'node:test';
import assert from 'node:assert/strict';
import { THREE, V } from '../src/math.js';
import { HexArt } from '../src/art/hex.js';
import { SisterArt } from '../src/art/smallhex.js';
import { BigHexArt } from '../src/art/bighex.js';
import { WitchArt } from '../src/art/witch.js';
import { LOOKS } from '../src/bigwitch.js';

const scene = () => new THREE.Scene(), ALL = { ...Object.fromEntries(['star', 'sun', 'dead'].map((k) => ['small ' + k, () => (k === 'star' ? new HexArt(scene()) : new SisterArt(scene(), k))])), ...Object.fromEntries(LOOKS.map((k) => ['big ' + k, () => new BigHexArt(scene(), k)])) };
const MOVES = { still: {}, forward: { vel: V(0, 0, -16) }, back: { vel: V(0, 0, 12) }, sideways: { vel: V(14, 0, 0) }, rising: { vel: V(0, 12, 0) }, spinning: { spin: 14 }, turning: { rate: 3 }, 'starting and stopping': { vel: V(0, 0, -16), stops: 0.7 } };
const pose = { L: 'drift', R: 'drift' }, EYE = V(0, 0, 40), DT = 1 / 60;
// How many spots on her legs, down to the foot, have no skirt beside them, looked at level from eight sides. The sun's skirt is petals with room between them near the hem, so a foot shows there, as it should.
function bare(art) {
  const { mesh } = art.body, G = mesh.geometry, n = G.attributes.position.count, si = G.attributes.skinIndex, names = art.plan.bones.map((b) => b[0]), P = [], leg = [], cloth = [], M = mesh.skeleton.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrix, mesh.skeleton.boneInverses[i])), sw = G.attributes.skinWeight, v = V();
  for (let i = 0; i < n; i++) { const p = V(); v.fromBufferAttribute(G.attributes.position, i); for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w) p.addScaledVector(v.clone().applyMatrix4(M[si.getComponent(i, k)]), w); } P.push(p); }
  for (let i = 0; i < n; i += 3) { const name = names[si.getX(i)]; if (/^leg/.test(name)) { if (!/_2$/.test(name)) leg.push(P[i]); } else if (/^(skirt|pelvis)/.test(name)) cloth.push([P[i], P[i + 1], P[i + 2]]); }
  let out = 0; for (let k = 0; k < leg.length; k += 5) for (let a = 0; a < 8; a++) { const p = leg[k], x = Math.cos(a * 0.785 + 0.2), z = Math.sin(a * 0.785 + 0.2); let hit = false; for (const t of cloth) { const q = t.map((c) => ({ u: (c.x - p.x) * z - (c.z - p.z) * x, y: c.y - p.y, d: (c.x - p.x) * x + (c.z - p.z) * z })); if (q[0].d < 0 && q[1].d < 0 && q[2].d < 0) continue; const s = [0, 1, 2].map((i) => { const A = q[i], B = q[(i + 1) % 3]; return A.u * B.y - A.y * B.u; }), sum = s[0] + s[1] + s[2]; if (Math.abs(sum) < 1e-9 || !(s.every((w) => w >= 0) || s.every((w) => w <= 0))) continue; if ((s[1] * q[0].d + s[2] * q[1].d + s[0] * q[2].d) / sum > 0) { hit = true; break; } } if (!hit) out++; }
  return { out, of: Math.ceil(leg.length / 5) * 8 };
}
for (const [name, draw] of Object.entries(ALL)) test(`The ${name} witch has two legs that stay under her skirt`, () => {
  for (const [how, m] of Object.entries(MOVES)) {
    const art = draw(); let yaw = 0, worst = 0; for (let i = 0; i < 90; i++) { yaw += (m.rate || 0) * DT; const vel = m.stops && i * DT > m.stops ? V() : m.vel || V(); WitchArt.prototype.update.call(art, DT, { pos: V(0, 30, 0), yaw, vel, pose, spin: m.spin || 0 }, EYE); if (i % 15 === 14) { const { out, of } = bare(art); assert.ok(of > 100); worst = Math.max(worst, out / of); } }
    assert.ok(worst < (m.spin ? 0.15 : 0.03) /* a spin throws the skirt out, and then you see them */, `${how}: ${(worst * 100).toFixed(1)}% shows through`);
    const at = (s, k) => art.j[`leg${s}_${k}`]; for (const s of ['L', 'R']) assert.ok(at(s, 0).y > at(s, 1).y && at(s, 1).y > at(s, 2).y && at(s, 2).y > at(s, 3).y, `${how}: her legs hang down, toes last`); assert.ok(at('R', 1).x - at('L', 1).x > 0.05, `${how}: one beside the other`);
  }
});
