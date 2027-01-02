// The last word on every giant's pose: no elbow, knee or wrist goes where a person's can't. Mike: "joints bending the wrong way and twisting the wrong way."
// Hands and feet stay where they were put. Only the way the elbow or knee points is turned, by as little as it takes. test/anatomy.js measures the same thing on what's drawn.
import { THREE, V, dir } from './math.js';
import { reach } from './giant.js';

const flat = (v, n) => v.clone().addScaledVector(n, -v.dot(n)), Q = new THREE.Quaternion(), DOWN = V(0, -1, 0);
const about = (n, a, b) => { const p = flat(a, n), q = flat(b, n); return Math.atan2(p.clone().cross(q).dot(n), p.dot(q)); };
const axes = (x, up) => { const y = dir(up), X = dir(flat(x, y)); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, y, X.clone().cross(y))).invert(); };
// How far (radians) an upper arm or thigh `u` is turned about itself, outward from hanging straight down, when the part under it goes along `f`. `side`: which way the hinge lies when it hangs.
const turned = (u, f, side, k) => { Q.setFromUnitVectors(DOWN, u); return k * about(u, V(side, 0, 0).applyQuaternion(Q), u.clone().cross(f)); };
const past = (a, lo, hi) => Math.max(0, lo - a, a - hi);
const LEG = { in: 0.87, out: 0.92, wide: 0.73 }, ARM = 1.66, WRIST = 1.52, FOOT = { down: 0.54, up: 2.2, lying: 0.75, round: 0.9 }, smooth = (u) => { const t = Math.min(1, Math.max(0, u)); return t * t * (3 - 2 * t); };
const high = (u) => 0.9 * smooth((u.y - 0.4) / 0.45); // with the arm up over the head the forearm can go nearly any way
const legOff = (t, c, k) => past(turned(t, c, -1, k), -LEG.in, LEG.out + LEG.wide * Math.max(0, t.x * k)), armOff = (u, f, k) => (u.y > 0.9 ? 0 : past(turned(u, f, 1, k), -ARM - high(u), ARM + high(u))) + Math.max(0, u.y < 0.5 ? u.z - 0.86 : 0) + Math.max(0, -u.x * k - 0.83);

// Turns the joint between `a` and `c` round the line through them until `off` says it's right, the short way.
function swing(a, b, c, frame, off, k) {
  const line = c.clone().sub(a), L = line.length(); if (L < 1e-3) return null; line.divideScalar(L); const out = flat(b.clone().sub(a), line); if (out.length() < 0.016 * (a.distanceTo(b) + b.distanceTo(c))) return null; const mid = a.clone().addScaledVector(line, b.clone().sub(a).dot(line));
  const at = (w) => mid.clone().add(out.clone().applyAxisAngle(line, w)), bad = (w) => { const m = at(w); return off(dir(m.clone().sub(a)).applyQuaternion(frame), dir(c.clone().sub(m)).applyQuaternion(frame), k); };
  let least = bad(0); if (least <= 0) return null; let best = 0; for (let w = 0.1; w <= 3.15; w += 0.1) for (const s of [w, -w]) { const b2 = bad(s); if (b2 < least - 0.02) { least = b2; best = s; } if (b2 <= 0) { let lo = s - 0.1 * Math.sign(s), hi = s; for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (bad(m) > 0) lo = m; else hi = m; } return at(hi); } }
  return best ? at(best) : null;
}
// A knee where a person's could be, for a leg whose hip and foot stay put. `null` when it's fine.
export const kneeFor = (hip, knee, ankle, frame, k) => swing(hip, knee, ankle, frame, legOff, k);
export { axes };
// A foot follows its shin: how far (radians) it has to turn about the ankle, and round what. `down`, `up` and `lying`: how far it points, how far it bends up, and how far when the shin lies back.
export function footFor(shin, foot, back, { down, up, lying }) { const a = shin.angleTo(foot), to = Math.min(Math.max(a, down), up - (up - lying) * smooth((back - 0.72) / 0.23)), n = shin.clone().cross(foot); return Math.abs(to - a) > 1e-3 && n.lengthSq() > 1e-6 * foot.lengthSq() ? [n.normalize(), to - a] : null; }
// And its toes point no more than so far away from where the knee does: how far they have to come round the shin.
export function toesFor(hip, knee, ankle, foot, round) { const c = dir(ankle.clone().sub(knee)), ahead = flat(c.clone().cross(dir(knee.clone().sub(hip))).cross(c), c), toe = flat(foot, c); if (ahead.length() < 0.4 || toe.length() < 0.6 * foot.length()) return null; const w = about(c, ahead, toe), much = (Math.abs(w) - round) * smooth((Math.PI - Math.abs(w)) / 0.7); return much > 0 ? [c, -Math.sign(w) * much] : null; }
export function sound(j) {
  const chest = axes(j.shoulderR.clone().sub(j.shoulderL), j.chest.clone().sub(j.pelvis)), hips = axes(j.hipR.clone().sub(j.hipL), j.waist.clone().sub(j.pelvis));
  for (const [s, k] of [['L', -1], ['R', 1]]) {
    const low0 = j['fingers' + s].y, sh = j['shoulder' + s], up = sh.distanceTo(j['elbow' + s]), low = j['elbow' + s].distanceTo(j['wrist' + s]), least = Math.sqrt(up * up + low * low - 2 * up * low * Math.cos(0.5)), way = j['wrist' + s].clone().sub(sh), near = way.length();
    if (near < least && near > 1e-3) { const by = way.multiplyScalar(least / near - 1); for (const n of ['wrist', 'fingers']) j[n + s] = j[n + s].clone().add(by); j['elbow' + s] = reach(sh, j['wrist' + s], up, low, j['elbow' + s].clone().sub(sh), 0).mid; j['hinge' + s] = dir(j['elbow' + s].clone().sub(sh).cross(j['wrist' + s].clone().sub(j['elbow' + s]))); } // an elbow only shuts so far
    const wr = j['wrist' + s], elbow = swing(sh, j['elbow' + s], wr, chest, armOff, k); if (elbow) { j['elbow' + s] = elbow; j['hinge' + s] = dir(elbow.clone().sub(sh).cross(wr.clone().sub(elbow))); }
    const fore = dir(wr.clone().sub(j['elbow' + s])), hand = j['fingers' + s].clone().sub(wr), a = fore.angleTo(hand); if (a > WRIST) { const n = fore.clone().cross(hand); if (n.lengthSq() > 1e-6) j['fingers' + s] = wr.clone().add(hand.applyAxisAngle(n.normalize(), WRIST - a)); } 
    const dip = Math.min(low0, 0.12) - j['fingers' + s].y; if (low0 > 0 && dip > 1e-3) { const e = j['elbow' + s], l = reach(sh, wr.clone().add(V(0, dip, 0)), up, low, e.clone().sub(sh.clone().add(wr).multiplyScalar(0.5)), 0); j['fingers' + s] = j['fingers' + s].clone().sub(wr).add(l.end); if (j['fingers' + s].y < 0.11) j['fingers' + s].y = 0.11; j['elbow' + s] = l.mid; j['wrist' + s] = l.end; j['hinge' + s] = dir(l.mid.clone().sub(sh).cross(l.end.clone().sub(l.mid))); } // and never down into the snow: the wrist comes up instead
    const knee = swing(j['hip' + s], j['knee' + s], j['ankle' + s], hips, legOff, k); if (knee) { j['calf' + s]?.add(knee.clone().sub(j['knee' + s]).multiplyScalar(0.3)); j['knee' + s] = knee; }
    // A foot follows its shin: bent up no further than it goes, and with the shin lying back, as when he kneels, it lies back too.
    // With the snow in the way the heel comes up instead, till his toes are out of it.
    if (j['toe' + s] && j['heel' + s]) {
      const hip = j['hip' + s], at = j['ankle' + s], low = Math.min(j['toe' + s].y, j['heel' + s].y, 0.12), long = [hip.distanceTo(j['knee' + s]), j['knee' + s].distanceTo(at)], c = dir(at.clone().sub(j['knee' + s])), t = j['toe' + s].clone().sub(at), h = j['heel' + s].clone().sub(at); let now = at, knee = j['knee' + s], was = c;
      const turn = (by) => { if (by) for (const v of [t, h]) v.applyAxisAngle(...by); }; turn(footFor(c, t.clone().sub(h), c.clone().applyQuaternion(hips).z, FOOT)); turn(toesFor(hip, knee, at, t.clone().sub(h), FOOT.round));
      if (low > -0.9) for (let i = 0; i < 10; i++) { const under = low - 2.5 * Math.max(0, -0.1 - low) /* less and less of it the deeper he put the foot himself, so nothing jumps on the way up */ - now.y - Math.min(t.y, h.y); if (under < 1e-3) break;
        const l = reach(hip, now.clone().add(V(0, under + 0.005, 0)), ...long, knee.clone().sub(hip.clone().add(now).multiplyScalar(0.5)), 0), c2 = dir(l.end.clone().sub(l.mid)), q = new THREE.Quaternion().setFromUnitVectors(was, c2); t.applyQuaternion(q); h.applyQuaternion(q); now = l.end; knee = l.mid; was = c2; } // the foot goes along with the shin
      if (now !== at) { j['calf' + s]?.add(knee.clone().sub(j['knee' + s]).multiplyScalar(0.3)).add(now.clone().sub(at).multiplyScalar(0.7)); j['knee' + s] = knee; j['ankle' + s] = now; }
      j['toe' + s] = t.add(now); j['heel' + s] = h.add(now);
    }
  }
  return j;
}
