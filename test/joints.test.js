// Mike: "We still have lots of problems with joints bending the wrong way and twisting the wrong way." Every scene in the Gallery with a giant in it, played through and measured on what's drawn. Limits: anatomy.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { THREE, V } from '../src/math.js';
import { MOVES } from '../src/moves.js';
import { GiantArt } from '../src/art/giant.js';
import { PlayerArt } from '../src/art/player.js';
import { StarerArt } from '../src/art/starer.js';
import { fresh } from './help.js';
import { measure, over } from './anatomy.js';

const FREE = { tortured: /^waistNod/ }; // he arches right back in his last half second
const bent = (s) => {
  const g = fresh(V(0, 1, 0)), arts = new Map(), out = new Map(); s.set(g, null);
  for (let f = 0; f < Math.min(s.time || 6, 16) * 50; f++) {
    g.tick({ eye: g.player.pos.clone().add(V(0, 1, 6)), ...(s.act ? s.act(g, {}) : {}) }); g.events.length = 0;
    for (const t of g.giants) {
      if (t.aloft || t.grand || !t.local?.kneeL || t.dead) continue; if (!arts.has(t)) arts.set(t, t.perched ? new StarerArt(new THREE.Scene(), t.id) : new GiantArt(new THREE.Scene(), t.kind ?? t.id, t.warrior));
      const a = arts.get(t); a.update(t, 1, 0.02); if (f % 3) continue; const turn = (b) => new THREE.Quaternion().setFromRotationMatrix(a.body.bones[b].matrix), palms = {};
      for (const q of ['L', 'R']) if (!(t.injured[q] > 0)) palms[q] = a.bind['palm' + q].out.clone().negate().applyQuaternion(turn('hand' + q));
      for (const [n, v, by] of over(measure(t.local, palms, { pelvis: turn('pelvis'), chest: turn('chest'), head: turn('head') }))) if (by > 3 && !FREE[s.id]?.test(n) && !(/^foot/.test(n) && t.footless[n.at(-1)]) /* it's off, and not drawn */) { const o = out.get(n) || { n: 0, v }; o.n++; if (Math.abs(v) > Math.abs(o.v)) o.v = v; o.at ??= (f * 0.02).toFixed(2); out.set(n, o); }
    }
  }
  return [...out].map(([n, o]) => `${n} at ${o.v.toFixed(0)} degrees from ${o.at} s, ${o.n} times`);
};
test('No giant bends or twists a joint further than a person can, in any scene', () => { const bad = []; for (const s of MOVES) { if (!s.act || /^(g-notice|g-noticechip|g-bitten)$/.test(s.id)) continue; const b = bent(s); if (b.length) bad.push(`${s.id}: ${b.join('; ')}`); } assert.deepEqual(bad, []); });
test('The laser giant looks where he shoots: the drawn face, the third eye and the beam all point at her', () => {
  for (const id of ['climb', 'laser-hit', 'laser-parry', 'laser-roof']) { const s = MOVES.find((m) => m.id === id), g = fresh(V(0, 1, 0)); s.set(g, null); let art = null, shots = 0; const eye = {};
    for (let f = 0; f < s.time * 50; f++) { g.tick({ eye: g.player.pos.clone().add(V(0, 1, 6)), ...s.act(g, {}) }); g.events.length = 0; const t = g.aimAt; if (!t || t.dead) continue; art ||= new StarerArt(new THREE.Scene(), t.id); art.update(t, 1, 0.02); if (!['hold', 'fire'].includes(t.stage) || !t.end) continue; shots++; art.group.updateMatrixWorld(true); void eye;
      const N = art.bind.neck, face = art.on('head', N.clone().add(V(0, 0, -1))).sub(art.on('head', N.clone())), beam = t.end.clone().sub(t.source), off = face.angleTo(beam) * 57.3; assert.ok(off < 30, `${id} ${(f * 0.02).toFixed(2)}: his face is ${off.toFixed(0)} degrees off the beam`); assert.ok(art.pupil.distanceTo(t.source) < 0.9, `${id}: the beam starts ${art.pupil.distanceTo(t.source).toFixed(1)} m from his eye`); }
    assert.ok(shots > 10, `${id}: he never shot`); }
});
// Her too, from the first moment of every scene to the last.
const hers = (s) => {
  const g = fresh(V(0, 1, 0)), a = new PlayerArt(new THREE.Scene()), out = new Map(); s.set(g, null);
  for (let f = 0; f < Math.min(s.time || 6, 8) * 50 && !g.player.dead; f++) {
    g.tick({ eye: g.player.pos.clone().add(V(0, 1, 6)), ...s.act(g, {}) }); g.events.length = 0; a.update(g.player, 1, 0.02); if (f < 10 || f % 2) continue;
    const turn = (b) => new THREE.Quaternion().setFromRotationMatrix(a.body.bones[b].matrix), j = { ...a.joints }, palms = {}; for (const q of ['L', 'R']) { j['fingers' + q] = j['knuckle' + q]; j['heel' + q] = j['ankle' + q]; const d = j['knuckle' + q].clone().sub(j['wrist' + q]).normalize(), t = j['thumb' + q]; palms[q] = (q === 'R' ? t.clone().cross(d) : d.clone().cross(t)).normalize(); }
    for (const [n, v, by] of over(measure(j, palms, { pelvis: turn('pelvis'), chest: turn('chest'), head: turn('head') }))) if (by > 5) { const o = out.get(n) || { n: 0, v, at: (f * 0.02).toFixed(2) }; o.n++; if (Math.abs(v) > Math.abs(o.v)) o.v = v; out.set(n, o); }
  }
  return [...out].filter(([, o]) => o.n > 1).map(([n, o]) => `${n} at ${o.v.toFixed(0)} degrees from ${o.at} s, ${o.n} times`);
};
for (const part of [0, 1, 2]) test(`Hilda never bends or twists a joint further than a person can, in any scene, part ${part + 1}`, () => { const bad = []; for (const s of MOVES.filter((m, i) => m.act && i % 3 === part)) { if (/^(g-notice|g-noticechip|g-bitten)$/.test(s.id)) continue; const b = hers(s); if (b.length) bad.push(`${s.id}: ${b.join('; ')}`); } assert.deepEqual(bad, []); });
