import { arm } from './arms.js';
import { Giant, BUILDS, restPose } from './giant.js';
export class Stone extends Giant {
  constructor(city, pos, yaw = 0, rand = Math.random) {
    super(city, pos, yaw, rand, false, 1); this.stone = true; this.build = BUILDS.kinds[4]; this.opened = false;
    const p = this.pose = { ...restPose(this.build), arms: { L: arm(), R: arm() } }, q = restPose(this.build); q.pitch = 0.05; this.slouch(q, 0, 0); for (const n in q) if (q[n].isVector3) p[n].copy(q[n]); else if (typeof q[n] === 'number') p[n] = q[n];
    for (let i = 0; i < 40; i++) this.animate(null, 0.02); this.prevLocal = this.local; this.refresh();
  }
}
