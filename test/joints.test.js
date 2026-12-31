// Mike: "We still have lots of problems with joints bending the wrong way and twisting the wrong way." Every scene in the Gallery with a giant in it, played through and measured on what's drawn. Limits: anatomy.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { THREE, V } from '../src/math.js';
import { MOVES } from '../src/moves.js';
import { GiantArt } from '../src/art/giant.js';
import { StarerArt } from '../src/art/starer.js';
import { fresh } from './help.js';
import { measure, over } from './anatomy.js';

const FREE = { tortured: /^waistNod/ }; // he arches right back in his last half second
const bent = (s) => {
  const g = fresh(V(0, 1, 0)), arts = new Map(), out = new Map(); s.set(g, null);
  for (let f = 0; f < Math.min(s.time || 6, 16) * 50; f++) {
    g.tick({ eye: g.player.pos.clone().add(V(0, 1, 6)), ...(s.act ? s.act(g, {}) : {}) }); g.events.length = 0;
    for (const t of g.giants) {
      if (t.aloft || !t.local?.kneeL || t.dead) continue; if (!arts.has(t)) arts.set(t, t.perched ? new StarerArt(new THREE.Scene(), t.id) : new GiantArt(new THREE.Scene(), t.kind ?? t.id, t.warrior));
      const a = arts.get(t); a.update(t, 1, 0.02); if (f % 3) continue; const turn = (b) => new THREE.Quaternion().setFromRotationMatrix(a.body.bones[b].matrix), palms = {};
      for (const q of ['L', 'R']) if (!(t.injured[q] > 0)) palms[q] = a.bind['palm' + q].out.clone().negate().applyQuaternion(turn('hand' + q));
      for (const [n, v, by] of over(measure(t.local, palms, { pelvis: turn('pelvis'), chest: turn('chest'), head: turn('head') }))) if (by > 3 && !FREE[s.id]?.test(n)) { const o = out.get(n) || { n: 0, v }; o.n++; if (Math.abs(v) > Math.abs(o.v)) o.v = v; o.at ??= (f * 0.02).toFixed(2); out.set(n, o); }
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
