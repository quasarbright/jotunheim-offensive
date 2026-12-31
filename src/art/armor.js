// A warrior's arm and leg armor, in the same black ice as his helmet: a sleeve on each forearm with a plate over the hand, and a
// guard on each shin with a cap over the knee. The first hit cracks it (`whole` in cracks.js), the next breaks the whole of one limb's armor, and it never comes back.
import { V, dir, lerp, rng } from '../math.js';
import { Skin } from './body.js';
import { BLACK, CRACKS, smith } from './cracks.js';

// Each part hangs on one bone: its geometry is measured from the joint `at` that bone starts from.
export function armor(look, j, seed = 1) {
  const out = {}, a = look.arm / 0.75, r = look.fist / 1.15, l = look.leg / 0.8;
  const make = (bone, at, build, more) => { const pieces = [], all = new Skin(['a']), rand = rng(seed * 13 + bone.charCodeAt(0) + bone.charCodeAt(bone.length - 1)); build(smith(rand, pieces, all).plate); if (more) more(all); return { bone, at: at.clone(), geometry: all.geometry(), pieces }; };
  // A place on a tube from p to q, `u` of the way round from the front and `t` along: rx and rz are how far out it is to the side and to the front.
  const tube = (o, p, q, front) => { const al = dir(q.clone().sub(p)), f = dir(front.clone().addScaledVector(al, -front.dot(al))), s = al.clone().cross(f); return (t, u, rx, rz, df = 0) => p.clone().lerp(q, t).addScaledVector(s, Math.sin(u) * rx).addScaledVector(f, Math.cos(u) * rz + df).sub(o); };
  const track = (rows) => (t) => { let i = 1; while (i < rows.length - 1 && rows[i][0] < t) i++; const [A, B] = [rows[i - 1], rows[i]], u = (t - A[0]) / (B[0] - A[0]); return [1, 2].map((n) => lerp(A[n], B[n], u)); };
  const own = { horns: 0, spike: 1, bare: 2 }[look.top]; for (const s of ['L', 'R']) { const n = s === 'L' ? 0 : 1;
    const el = j['elbow' + s], wr = j['wrist' + s], kn = j['knee' + s], an = j['ankle' + s], { d, out: side, g } = j['palm' + s];
    // The sleeve flares toward the elbow, closes in over the muscle and flares again over the wrist.
    const arm = tube(el, el, wr, V(0, 0, -1)), wide = track([[0.1, a * 1.2, a * 1.2], [0.26, a * 1.1, a * 1.1], [0.5, a * 1.02, a * 1.02], [0.78, r * 1.1, r * 1.1], [1.02, r * 1.22, r * 1.24]]);
    // The plate over the hand is a cuff as far as the knuckles; the fingers under it are black too while it's on (look.js).
    const palm = tube(wr, wr, wr.clone().add(d), V(0, 0, -1)), hand = track([[-0.12, 0.44 * g, 0.6 * g], [0.3, 0.52 * g, 0.74 * g], [0.95, 0.46 * g, 0.76 * g]]);
    out['arm' + s] = [make('foreArm' + s, el, (plate) => plate((u, w, up) => { const t = lerp(0.1, 1.02, w / 4) + (w === 0 ? 0.05 * Math.sin(u * 6.283 / 3) : 0), [x, z] = wide(t); return arm(t, u / 6 * 6.283, x + 0.05 + up, z + 0.05 + up); }, 6, 4, CRACKS.sleeve[(own + n * 2) % 4], { closed: true, bits: 9 }),
        // Black in the wrist too, or a hand bent far over shows down the open end of the sleeve.
        (all) => all.loft([[0.8, 0.95], [0.94, 1.02], [1.06, 0.9], [1.16, 0.55]].map(([t, k]) => ({ w: { a: 1 }, pts: Array.from({ length: 7 }, (_, i) => arm(t, i / 7 * 6.283, r * k, r * k)) })), () => BLACK[0])),
      make('hand' + s, wr, (plate) => plate((u, w, up) => { const t = lerp(-0.12, 0.95, w / 3) * g, [x, z] = hand(t / g); return palm(t, u / 5 * 6.283 + 0.3, x + 0.03 + up, z + 0.03 + up); }, 5, 3, CRACKS.hand[(own + n) % 3], { closed: true, bits: 6 }))];
    // The guard goes all the way round the shin, so it covers the back of the leg, and the cap stands up over the knee.
    const leg = tube(kn, kn, an, V(0, 0, -1)), thick = track([[0.04, l * 1.0, l * 1.12], [0.26, l * 1.04, l * 1.12], [0.44, l * 1.04, l * 1.12], [0.66, l * 0.9, l * 0.98], [0.86, l * 0.82, l * 0.88], [0.98, l * 0.86, l * 0.94]]);
    out['leg' + s] = [make('shin' + s, kn, (plate) => {
      plate((u, w, up) => { const t = lerp(0.05, 0.97, w / 5) + (w === 0 ? 0.03 * Math.cos(u * 6.283 / 3.5) : 0), [x, z] = thick(t); return leg(t, (u + 0.5) / 7 * 6.283, x + 0.07 + up, z + 0.17 + up, -0.1); }, 7, 5, CRACKS.shin[(own + n * 2) % 4], { closed: true, bits: 10 });
      plate((u, w, up) => { const v = w / 3, q = lerp(-1.15, 1.15, u / 3), bow = Math.sin(v * Math.PI) * 0.14; return leg(lerp(-0.2, 0.2, v) - 0.05 * Math.cos(q) * (1 - v), q, l * 1.04 + 0.14 + bow + up, l * 1.2 + 0.16 + bow + up, 0.02); }, 3, 3, CRACKS.knee[(own + n) % 3], { bits: 4 });
    })];
  }
  return out;
}
export const ARMOR = ['armL', 'armR', 'legL', 'legR'];
