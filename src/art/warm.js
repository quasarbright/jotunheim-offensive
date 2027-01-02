// Gets every shader ready while the game loads. A graphics card builds a shader the first time something is drawn with it, which stops the picture for a moment, so the first kill, spell or beam of a run used to stutter.
// Everything a run can put on the screen is drawn once, out of sight: what's already there but hidden (sparks, fire, trails), one of each kind of giant, and the runestone.
// three.js throws a shader away with the last thing that used it, and builds it again for the next one, so what's drawn here is taken off the screen but never let go.
import { THREE, V } from '../math.js';
import { Game } from '../game.js';
import { SEATS } from '../starer.js';
import { Stare } from './starer.js';
import { FACE } from './halves.js'; import { IceBlock } from './hex.js';
import { LOOKS } from '../bigwitch.js'; import { SISTERS } from '../coven.js';
import { Remains } from './remains.js';

export function warm(view, city, end, meets) {
  const kept = new Set(), stay = () => {}, { scene, renderer: r, camera } = view, game = new Game(city, { seed: 1, giants: false });
  const once = () => {
    view.render(); const hid = [], culled = [];
    scene.traverse((o) => { for (const m of [o.material].flat()) if (m) { kept.add(m); m.dispose = stay; } if (o.isLight || !o.isObject3D) return; if (!o.visible) { hid.push(o); o.visible = true; } if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    const old = r.getRenderTarget(); if (view.look) { const g = view.look.glow; g.size(r, 64, 64); r.setRenderTarget(g.full); } // the same kind of picture the game draws into, or they would be other shaders, but tiny
    r.compile(scene, camera); r.shadowMap.needsUpdate = true; r.render(scene, camera); r.setRenderTarget(old);
    for (const o of hid) o.visible = false; for (const o of culled) o.frustumCulled = true;
  };
  view.reset(); for (let i = 0; i < 3; i++) game.addGiant(V(0, 0, 60)); /* the warriors are the same stuff, and still being carved */ for (const k of SISTERS) game.addWitch(V(0, 20, 60), k); game.addStarer(SEATS[0]); if (meets === 'drummer') { const d = game.addDrummer(V(0, 0, 60)); d.act = 'drum'; d.beats = 1; d.pulses = [0.3, 0.6]; } /* only where he can come, since his body takes a while to carve */ game.addStone(V(0, 0, 60), 0, 'crag'); game.addStone(V(0, 0, 60), 0, 'slab'); game.addWolf(V(0, 0, 60), 0); game.addValkyrie(V(0, 20, 60)); game.addValkyrie(V(0, 20, 60)); /* two at once is the most there are */ for (const k of LOOKS) game.addBigWitch(V(0, 20, 60), k); game.graves.push({ at: V(0, 0, 60), yaw: 0, kind: 0, left: 9 }); view.remains ||= new Remains(scene); view.remains.update(game, 1);
  for (const t of game.giants) view.giants.set(t, view.drawn(t)); for (const [t, a] of view.giants) if (a.cutOff && a.whole && !t.stone) { a.update(t, 1, 0); a.cutOff('hand', 'L'); } /* what's left of an arm, and a shadow without the rest */ const pieces = new THREE.Group(); for (const [t, a] of view.giants) if (!t.aloft && !t.beast && !t.grand) for (const s of a.slabs()) pieces.add(new THREE.Mesh(s.geometry, s.material)); for (const [t, a] of view.giants) if (t.beast || t.rides) for (const m of [FACE, ...new Set(Object.values(a.model.parts).flat().map((q) => q.material))]) { const q = new THREE.Mesh(new THREE.BoxGeometry(), m); q.geometry.setAttribute('color', q.geometry.attributes.position); q.castShadow = q.receiveShadow = true; pieces.add(q); } /* their halves have no bones, so they're other shaders */ for (const [t, a] of view.giants) if (t.grand) { const h = a.halved(V(0, 1, 0)); for (const s of [h.head, h.body]) { const q = new THREE.Mesh(s.geometry, s.material); q.castShadow = q.receiveShadow = true; pieces.add(q); } } for (const m of [view.wounds.rim, view.wounds.pool]) pieces.add(new THREE.Mesh(new THREE.CircleGeometry(1, 5), m)); scene.add(pieces); const beam = new Stare(scene); view.ice ||= new IceBlock(scene); if (view.player.body && !view.fire.rims) view.fire.outline(view.player); once(); beam.dispose(); scene.remove(pieces);
  if (end) { end.enter(view, [['Score', '0', ''], ['Kills', '0', ''], ['Time', '0:00', '']]); once(); end.leave(); }
  view.reset(); for (const m of kept) delete m.dispose;
}
