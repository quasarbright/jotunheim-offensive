// A cut-off head keeps its face. Mike: "when you chop off their head, it should be frozen in the state that it was in right before they got you. Like, if his mouth is open or whatever".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { THREE, V } from '../src/math.js';
import { GiantArt } from '../src/art/giant.js';
import { StarerArt } from '../src/art/starer.js';
import { Slabs } from '../src/art/effects.js';
import { fresh } from './help.js';

const DT = 1 / 60, seen = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
// Every corner of the face as it's drawn, out in the world.
const faceOf = (a) => { const out = []; a.group.updateMatrixWorld(true); a.skull.traverse((o) => { if (!o.isMesh || !seen(o)) return; const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = g.attributes.position; for (let i = 0; i < p.count; i++) out.push(V().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)); }); return out; };
const cornersOf = (g) => { const out = []; g.updateMatrixWorld(true); g.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) out.push(V().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)); }); return out; };
const key = (v) => `${Math.round(v.x * 50)},${Math.round(v.y * 50)},${Math.round(v.z * 50)}`;
const near = (set, v) => { for (const x of [-0.01, 0.01]) for (const y of [-0.01, 0.01]) for (const z of [-0.01, 0.01]) if (set.has(key(V(v.x + x, v.y + y, v.z + z)))) return true; return false; };

const KINDS = [['bare 0', 0, false], ['bare 1', 1, false], ['bare 2', 2, false], ['warrior 0', 0, true], ['warrior 1', 1, true], ['warrior 2', 2, true], ['laser', 0, 'laser']];
const FACES = { shut: () => {}, 'mouth wide': (t) => { t.pose.jaw = 1; }, 'half open': (t) => { t.pose.jaw = 0.5; }, roaring: (t, a, i) => { if (i === 0) a.roar(); }, blinded: (t) => { t.blind = 3; t.pose.jaw = 0.4; } };
for (const [name, id, kind] of KINDS) test(`${name}: his head comes off with the face he had, and keeps it`, () => {
  for (const f in FACES) {
    const g = fresh(), t = g.addGiant(V(0, 0, 0), 0, !!kind), scene = new THREE.Scene(), a = kind === 'laser' ? new StarerArt(scene, id) : new GiantArt(scene, id, !!kind), slabs = new Slabs(scene, () => {});
    if (kind === 'laser') { t.eye = { open: 1, power: 0.6 }; t.time = 0; } t.helmet = false;
    for (let i = 0; i < 30; i++) { FACES[f](t, a, i); a.update(t, 1, DT); }
    const before = faceOf(a), mouth = a.gape; if (f === 'mouth wide') assert.ok(mouth > 0.9, `${mouth}`); if (f === 'roaring') assert.ok(mouth > 0.95, `a roar opens it all the way: ${mouth}`);
    if (kind === 'laser') t.eye.open = 0; t.dead = true; t.deadFor = 0; a.die('killed', t, V(0, 10, 20)); slabs.add(a.off, V(), 0);
    const own = slabs.list[0].g, all = new Set(cornersOf(own).map(key)), lost = before.filter((v) => !near(all, v)); assert.equal(lost.length, 0, `${f}: ${lost.length} of ${before.length} corners of his face moved`);
    // It never eases into another face while it flies or lies there, whatever the body does.
    const was = own.children.map((m) => m.geometry.attributes.position.array.slice()); t.pose.jaw = 0; for (let i = 0; i < 90; i++) { t.deadFor += DT; t.blind = 0; a.update(t, 1, DT); } own.children.forEach((m, i) => assert.deepEqual(m.geometry.attributes.position.array, was[i], f));
  }
});
