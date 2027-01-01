// The queens of the dead, big and small: what ties one to everybody she raised. She never goes away while anyone is hers. She keeps in the middle of them, and they keep near her.
// Mike: "Maybe the witch should try to stay in the middle of everybody... if somebody goes after me, then that will pull the center mass away, and the witch will try to seek that". Nobody is ever held back at an edge ("he's just going to have to retreat. That's kind of lame").
// Kill one of hers and it gets up again where it fell (graves.js), till she's dead, and then they all go with her: "when you kill the necromancer, all of her threaded enemies should just shatter".
import { V, dir, flat } from './math.js';
import { GRAND, TETHER as T } from './config.js';
import { OBSTACLE } from './world.js';

export const flatGap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const mostOf = (q) => (q.grand ? GRAND.most : 1);
// Whether she can still get anybody up: the big one needs a hand for it.
export const able = (q) => !q.dead && (!q.grand || !!q.caster);
// Who's hers: those who walk (`own`), and those who lie there till they get up again (`down`).
export function mind(q, others) { q.own = others.filter((o) => o.by === q && !o.dead); q.down = q.graves.filter((g) => g.by === q); }
export const roomOf = (q) => mostOf(q) - q.own.length - q.down.length;

// Those in the air who are only keeping near her just now. They'd hold her where she is, so they don't count for the middle.
const trailing = (o) => (o.rides ? o.circles : o.aloft || o.grand);
// Where she's heading: the middle of hers. With nobody yet, the nearest of the dead, or else an enemy she could wait for.
function middle(q, p, others) {
  const all = [...q.own.filter((o) => !trailing(o)).map((o) => o.pos), ...q.down.map((g) => g.at), ...q.group.map((g) => g.at)], near = (list, at) => list.reduce((a, o) => (!a || flatGap(at(o), q.pos) < flatGap(at(a), q.pos) ? o : a), null);
  if (q.own.length + all.length) { if (p && !q.down.length && !q.group.length && q.own.every((o) => o.aloft || o.grand) && flatGap(p.pos, q.pos) > T.reach) return p.pos; /* those who fly all come along after you */ if (!all.length) return q.pos; return all.reduce((a, o) => a.add(o), V()).divideScalar(all.length); }
  const g = near(q.graves.filter((o) => !o.up), (o) => o.at); if (g) return g.at; return near(others.filter((o) => o !== q && !o.dead && !o.perched), (o) => o.pos)?.pos || q.pos;
}
// One step of her flight. She follows the middle as it was over the last few seconds (`smooth`), never fast, and doesn't stir for anything within `off` of her, so a valkyrie who darts out and back hardly moves her. Mike: "Valkyries move pretty fast, so we don't want that to cause a lot of tugging".
export function steer(q, p, others, dt, off) {
  const goal = middle(q, p, others); q.mid = q.mid ? q.mid.lerp(goal, 1 - Math.exp(-dt / T.smooth)) : goal.clone();
  const late = p && q.own.every((o) => o.aloft || o.grand) ? Math.min(T.chases, Math.max(0, flatGap(p.pos, q.pos) - T.reach) * 0.3) : 0; /* with nobody on foot to leave behind, she keeps up with you */ const to = flat(q.mid.clone().sub(q.pos)), far = to.length(), want = far > 1e-3 ? to.divideScalar(far).multiplyScalar(far > off ? Math.min(T.pace + late, (far - off) * 0.5) : far < off * 0.6 ? -3 * (1 - far / (off * 0.6)) : 0) : V(3, 0, 0);
  if ((q.peek = (q.peek || 0) - dt) <= 0) { q.peek = 0.2; const on = dir(want), wide = off * 0.35, all = [[wide, wide], [wide, -wide], [-wide, wide], [-wide, -wide]]; for (let d = 0; d <= Math.min(off * 1.4, far - off + (q.grand ? 8 : 5)); d += 1.4) all.push([on.x * d, on.z * d]); /* close together, or a beam over the street slips through between them. No farther than she's going, or she'd climb over a gate she never gets to */ q.floor = Math.max(...all.map(([x, z]) => { const hit = q.world.raycast(V(q.pos.x + x, 95, q.pos.z + z), V(0, -1, 0), 95, OBSTACLE); return hit ? hit.point.y : 0; })); } // over the roofs, and high enough to be seen from anywhere
  const up = Math.max(T.low, q.floor + T.over + (q.grand ? 5 : 0)); if (q.pos.y < up - 3) want.multiplyScalar(0.3); // first up, then over
  want.y = Math.max(-T.climbs, Math.min(T.climbs, up - q.pos.y)); q.vel.lerp(want.add(V(Math.sin(q.t * 0.5), 0.6 * Math.sin(q.t * 0.8), Math.cos(q.t * 0.37)).multiplyScalar(0.7)), 1 - Math.exp(-dt * T.eases)); q.pos.addScaledVector(q.vel, dt);
}
// Where one of hers that hangs in the air keeps to, `wide` from her, each on its own side.
export function beside(o, wide) { const q = o.by, n = Math.max(0, q.own?.indexOf(o) ?? 0), a = 1 + n * 2.1 + q.t * 0.12; return V(q.pos.x + Math.cos(a) * wide, q.pos.y, q.pos.z + Math.sin(a) * wide); }
export function follows(o, wide, dt) { const gap = beside(o, wide).sub(o.pos), d = gap.length(); o.vel.lerp(gap.multiplyScalar(Math.min(1, (T.pace + 4) / Math.max(d, 1e-3), 0.7)).addScaledVector(o.by.vel, 0.6), 1 - Math.exp(-dt * 1.5)); o.pos.addScaledVector(o.vel, dt); }
