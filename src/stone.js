// The stone giant: Hrungnir's kin, whose head and heart are stone. Nothing cuts him anywhere but in his chest, which is cracked already. One hit there, or meeting his fist, and it breaks open for good, and the next one into his heart is the end of him.
// Mike, 2027-01-01: "crack his chest open by hitting it once, and then his heart is vulnerable", "a parry opening his chest. That's actually perfect", "we don't want to make it feel like you have to wait for him to attack", and "an unsatisfying sound when you hit his stone".
import { GIANT, SLASH, STONE } from './config.js';
import { arm } from './arms.js';
import { Giant, BUILDS, restPose, sweepDistance, trunk } from './giant.js';
import { V, clamp01, dir, flat, lerp } from './math.js';

export const LOOKS = ['crag', 'slab']; // the Mountain and the Runestone. Only their looks differ
const soft = (v) => { const c = clamp01(v); return c * c * (3 - 2 * c); };
export class Stone extends Giant {
  constructor(city, pos, yaw = 0, rand = Math.random, look = 'crag') {
    super(city, pos, yaw, rand, false, 1); this.stone = true; this.look = look; this.build = BUILDS.kinds[4]; this.opened = false;
    const p = this.pose = { ...restPose(this.build), arms: { L: arm(), R: arm() } }, q = restPose(this.build); q.pitch = 0.05; this.slouch(q, 0, 0); for (const n in q) if (q[n].isVector3) p[n].copy(q[n]); else if (typeof q[n] === 'number') p[n] = q[n];
    for (let i = 0; i < 40; i++) this.animate(null, 0.02); this.prevLocal = this.local; this.refresh();
  }
  // His one spot is in the middle of his chest, so that's what everything that goes for a neck goes for.
  get heart() { return trunk(this.pose).out(V(...STONE.heart[this.look])); }
  refresh() { super.refresh(); if (!this.look) return; this.joints.neckSpot = this.out(this.heart); for (const c of this.shape) c.r *= STONE.thick[c.bone.replace(/[LR]$/, '')] || 1.4; }
  // Whether the front of him is toward this place. From behind it's all rock.
  shows(from) { return this.in(from).z < this.heart.z + STONE.side; }
  covers(pos) { return !this.shows(pos); }
  // --- what he does: a punch at whoever comes in through the air, and his feet for whoever is down by them. He never grabs and never bites.
  meets(player) { const S = GIANT.strike; if (this.downAs || player.grounded) return null; const s = this.arrives(player); if (s === null || s > S.time) return null; const at = Math.max(S.least, s), p = this.in(this.predict(player, at, 0.5)); return p.y >= STONE.over && p.z < S.side + 6 && this.in(player.pos).z < S.side ? { s: at, p } : null; }
  get strikesOver() { return STONE.over; }
  tryBite() { return false; }
  tryAttack(player) {
    if (this.clock.attack > 0 || player.grabbed || player.evade) return false; if (this.strike(player)) return true;
    const now = this.in(player.pos), near = Math.hypot(now.x, now.z); if (now.y > 2.6 || near > 6.2 || !player.canStun || player.helpless) return false;
    const kind = now.z < -2.4 && Math.abs(now.x) < 2.6 ? 'kick' : near < 3.6 ? 'stomp' : null; if (!kind) return false;
    this.attack = { kind, side: now.x < 0 ? 'L' : 'R', aim: now, hit: false }; this.go('attack'); this.emit('attack', { kind }); return true;
  }
  feel() {}
  get chops() { return !!this.attack?.ready && this.state === 'attack'; } // the star on his fist
  // His fist goes back by his ribs, his whole side with it, and then straight out at her.
  animateAttack(q, rate, setRate) {
    const a = this.attack; if (!a.strike) return super.animateAttack(q, rate, setRate); const S = GIANT.strike, s = a.side, o = s === 'L' ? 'R' : 'L', x = s === 'L' ? -1 : 1, sh = this.local['shoulder' + s], go = a.strike - S.swing, u = (this.t + S.ahead - go) / S.swing, back = soft(this.t / 0.34), home = soft((this.t - a.strike - 0.3) / 0.45), out = 1 - home, k = clamp01(u), hit = k * k * (1.6 - 0.6 * k);
    setRate(u < 0 ? 0.13 : 0.32); q.curl = 1.1; q.twist = -x * lerp(0.7 * back, -0.6, hit) * out; q.pitch = 0.06 + lerp(-0.1 * back, 0.28, hit) * out; q.pelvisZ = lerp(0.7 * back, -1.7, hit) * out; q.pelvisY -= (0.3 * back + 0.35 * hit) * out; q.headPitch = -q.pitch * 0.5;
    q['foot' + s].z += (1.5 * back - 3 * soft(u * 1.2)) * out; q['foot' + s].y += u < 1 ? Math.sin(Math.PI * clamp01(u * 1.2)) : 0; q['foot' + o].z += 0.9 * soft(u) * out;
    q['hand' + o] = V(-x * 2.6, lerp(8.8, 7.6, hit), lerp(-3.6, -0.6, hit)); rate[o] = 0.16;
    const cocked = sh.clone().add(V(x * 1.3, -1.3, 2.3)), to = a.aim.clone().sub(sh), full = sh.clone().addScaledVector(dir(to), Math.min(STONE.long, to.length() + 0.5));
    q['hand' + s] = u <= 0 ? cocked : cocked.lerp(full, hit); rate[s] = u <= 0 ? lerp(0.05, 0.22, soft(this.t / 0.14)) : home ? 0.1 : 0.8; if (home) q['hand' + s].lerp(V(x * 2.9, 6.6, -1.4), home);
  }
  // --- what's done to him
  hurtHand() {} hurtKnee() { return false; } chip() { return false; } fallBack() { return false; }
  open() { if (this.opened) return false; this.opened = true; this.alert = 100; this.angry = true; this.attack = null; this.clock.attack = Math.max(this.clock.attack, STONE.reels); if (this.state === 'attack') this.settle(); return true; }
}

// Her axe broke his chest open. That slash ends there, and it throws her a little way back off him, so the heart is in front of her.
export function crackChest(game, t, how = null) {
  if (!t.opened && !how && t.attack?.told && t.strikeDue < STONE.meets.soonest) return meet(game, t, t.attack.side); // she slashed on the twinkle and got to his chest before his fist got to her, which is as good
  if (!t.open()) return false; const p = game.player, point = t.point('neckSpot'); (game.swing ? (game.swing.ended ||= new Set()) : new Set()).add(t); t.contact = 0; p.earnRunes();
  game.emit('chestcrack', { giant: t, point, dir: dir(p.slashVel || p.vel), parried: how === 'parry', points: how === 'sent' ? 0 : game.payCut(point, t) }); if (!how) throwBack(game, t, STONE.throws); return true;
}
function throwBack(game, t, T) { const p = game.player, v = Math.min(p.speed, T.top), way = flat(p.pos.clone().sub(t.joints.chest)), out = way.lengthSq() > 1 ? dir(way) : t.forward.clone(); p.rebound(out.multiplyScalar(T.out[0] + T.out[1] * v).setY(T.up[0] + T.up[1] * v), T.slack); }
// Steel on rock: nothing happens to him.
export function clank(game, t, point) {
  const p = game.player, heart = t.point('neckSpot'); if (t.shows(p.pos) && heart.distanceTo(p.pos) < 7 && p.slashFrames < STONE.waits) return false; // in front of his chest the same slash may still get there, past his arm
  game.emit('clank', { giant: t, point: point.clone(), dir: dir(p.vel) }); return true;
}

// Whether a slash right now, as she holds her axes, would be there when his fist is, `due` seconds from now. The star on his fist goes by this at every moment. Mike, 2027-01-01, about the blue that only shows when her next slash would really do it: "We should do the same thing for all the types of twinkles."
export const meetsFist = (p, due) => {
  const T = STONE.meets; if (p.frozen || due > T.soonest) return false; if (p.attacking) return due > -p.slash + T.early && due < GIANT.strike.chop - p.slash - T.late;
  const wind = p.primed ? p.windsUp : SLASH.windup; return p.canSlash !== false && due > wind + T.early && due < wind + GIANT.strike.chop - T.late;
};
// His fist. A slash on the twinkle meets it, and that breaks his chest open and leaves him reeling. Anything else and it sends her flying for a heart.
export function punched(game, t) {
  const p = game.player, a = t.attack, s = a.side, S = GIANT.strike; if (a.hit || a.spent) return false; a.ready = meetsFist(p, t.strikeDue); if (a.ready && !a.told) { a.told = true; game.emit('parryready', { giant: t, point: t.hand(s) }); }
  const line = [t.joints['elbow' + s].clone(), t.joints['wrist' + s].clone(), t.hand(s)], was = a.arm || line; a.arm = line; if (!t.activeHand || game.armGap(line, was) >= STONE.fist || game.axesDue) return false;
  if (p.attacking && p.slash <= S.chop && game.take(t, 'hand' + s)) return meet(game, t, s);
  if (p.safe || !p.canStun || p.iced) return false; a.hit = true; game.knock('swat', t, flat(p.pos.clone().sub(t.joints.chest)).normalize().addScaledVector(flat(p.vel).normalize(), 0.5)); p.vel.multiplyScalar(STONE.hard); return true;
}
function meet(game, t, s) {
  const p = game.player, S = GIANT.strike, at = t.hand(s); if (game.swing) { game.swing.hit = true; (game.swing.ended ||= new Set()).add(t); } for (const w of game.passes) if (w.t === t) w.used = true; p.aimSlice(at); p.earnRunes(); const shut = !t.opened; crackChest(game, t, 'parry'); t.clash(s); t.contact = 0;
  game.emit('parry', { giant: t, point: at, way: dir(at.clone().sub(p.pos)), arm: true }); if (!shut) game.payCut(at, t); throwBack(game, t, S.throws); return true;
}
