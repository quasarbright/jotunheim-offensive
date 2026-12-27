// Small staged moments in the real game, one link each. gallery.html lists them, and a test opens every one.
import { Giant } from './giant.js';
import { plainWall } from './wallrun.js';
import { RING, INWARD } from './layout.js';
import { V, dir, clamp01 } from './math.js';
import { MOVES } from './moves.js';
import { KING, SLASH, TICK, RUSH } from './config.js';
import { Ymir } from './ymir.js';
import { startSiege } from './siege.js';
import { YmirShow, MOMENTS, BREAKING, UNHELMED } from './art/ymirpose.js';
const spot = (g, chase, pos, look = 0, pitch = 0) => { g.spawning = false; g.giants.length = 0; g.boss = null; g.player.reset(pos, look); if (chase) chase.reset(g.player.pos, look, pitch); };
const giant = (g, x, z, yaw = 0, alert = 0) => { const t = g.addGiant(V(x, 0, z), yaw); t.alert = alert; return t; };
// Where you float to watch each cut: behind the neck for kills, close to the wound for the rest.
const SEAT = { eyes: [V(1.6, 15, 76), Math.PI], knee: [V(-2.6, 4.5, 93), 0], sit: [V(-2.6, 4.5, 93), 0], evade: [V(0, 8.5, 94), 0] }, seat = (k) => SEAT[k] || [V(0, 14, 97), 0];
// Plays one cut every four seconds in front of you, so its effects can be judged on their own.
function showOff(g, kind) {
  const p = g.player; if (g.over) return; p.pos.copy(seat(kind)[0]); p.vel.set(0, 0.26, 0); let t = g.giants.find((x) => !x.dead); if (!t) { if (g.giants.length) return; t = giant(g, 0, 85); } t.roam = () => {}; t.alert = 0;
  g.demoAt ??= 1; if (g.time < g.demoAt) return; g.demoAt = g.time + 4; const dir = V(0, 0, -1);
  if (kind === 'eyes') { t.hurtEyes(); g.emit('eyes', { giant: t, point: t.point('eyes'), dir }); } else if (kind === 'knee') { t.hurtKnee('L'); g.emit('knee', { giant: t, point: t.point('calfL'), dir }); } else if (kind === 'sit') hurt(g, t, 'both'); else if (kind === 'evade') { t.hurtHand('R'); g.emit('evade', { giant: t, point: t.hand('R'), dir }); } else {
    g.streak = (g.streak % 4) + 1; t.kill(); t.rank = { great: 'shattered', chilled: 'iced', }[kind] || kind; g.emit('kill', { giant: t, light: kind === 'killed', points: { killed: 100, melted: 320, iced: 640, shattered: 860, great: 1040, chilled: 940 }[kind], frenzy: kind === 'chilled', great: kind === 'great', rank: t.rank, bonuses: { killed: {}, melted: { speed: 220 }, iced: { speed: 390 }, shattered: { speed: 510, super: 300 }, great: { warrior: 300, speed: 390 }, chilled: { frenzy: 300, speed: 390 } }[kind], streak: g.streak, point: t.point('neckSpot'), dir, speed: 35 }); }
}
// The wall run scenes use a long flat wall, wherever this town has one.
const plain = (g) => (g.city.plain ??= plainWall(g.city));
const facing = (d) => Math.atan2(-d.x, -d.z);
function atWall(g, chase, off, y, turn) { const w = plain(g), d = w.along.clone().multiplyScalar(turn).addScaledVector(w.out, -(1 - turn)); spot(g, chase, w.foot.clone().addScaledVector(w.out, off).addScaledVector(w.along, turn ? -9 : 0).setY(y), facing(d), 0.05); }
function start(g, chase, id) {
  const w = plain(g), p = g.player; g.drill = 0;
  if (id === 'wallside') { atWall(g, chase, 2.4, 4, 0.98); p.vel.copy(w.along).multiplyScalar(19).addScaledVector(w.out, -5).setY(4); } else if (id === 'knees') { atWall(g, chase, 5, 7, 1); p.vel.copy(w.along).multiplyScalar(34).setY(-6); } else { atWall(g, chase, 6, 2.5, 0); if (chase) chase.yaw = chase.aimYaw += 0.7; p.vel.copy(w.out).multiplyScalar(-15).setY(4); }
}
function drill(g, id) {
  const n = g.drill = (g.drill || 0) + 1; if (n > 210) start(g, null, id); const w = plain(g), jump = { wallside: 38, wallup: 34, wallflip: 34 }[id], look = id === 'knees' ? w.along : id === 'wallside' ? w.along.clone().addScaledVector(w.out, -0.2).normalize() : w.out.clone().negate(); // a wall run needs a key held a little into the wall
  return { y: id === 'wallflip' && n >= jump ? -1 : 1, x: 0, look: look.clone(), jumpPressed: n === jump };
}

// The big outer wall where the sun is on it, for runs that need the height.
function bigWall(g) { if (g.city.big) return g.city.big; const out = INWARD[5].clone(), m = V((RING[5][0] + RING[6][0]) / 2, 8, (RING[5][1] + RING[6][1]) / 2), hit = g.city.world.raycast(m.addScaledVector(out, 9), out.clone().negate(), 20, 1); return (g.city.big = { out, along: V(-out.z, 0, out.x), foot: hit.point.clone().setY(0) }); }
function atBig(g, chase, along, off, y, turn) { const w = bigWall(g); spot(g, chase, w.foot.clone().addScaledVector(w.out, off).addScaledVector(w.along, along).setY(y), facing(w.along.clone().multiplyScalar(turn).addScaledVector(w.out, -(1 - turn))), 0.05); return w; }
// A run along the wall, a hook ahead of her and above, round it on the rope, let go, and on back the other way. Over and over.
function wallTurn(g) {
  const w = bigWall(g), p = g.player; let r = g.run; if (!r || g.time - r.at > 4.6) { atBig(g, null, -20, 1.2, 6, 1); p.vel.copy(w.along).multiplyScalar(28).addScaledVector(w.out, -3).setY(3); r = g.run = { at: g.time }; }
  const n = g.time - r.at; if (n > 0.8) r.to ||= p.pos.clone().addScaledVector(w.along, 16).setY(p.pos.y + 7).addScaledVector(w.out, -3); if (r.to && p.vel.dot(w.along) < -0.93 * p.speed) r.off = true;
  const way = r.off ? w.along.clone().negate() : w.along; return { y: 1, look: r.to && !r.off ? r.to.clone().sub(p.pos).normalize() : way.clone().addScaledVector(w.out, -0.15).normalize(), hooks: [!!r.to && !r.off], reel: !!r.to && !r.off };
}
// Facing the wall, the keys take her any way over it: up, right, up again, and slanting between. Never back the way she came: that takes the hook.
function wallAnyWay(g) {
  const w = bigWall(g), p = g.player; let r = g.run; if (!r || g.time - r.at > 4.4) { atBig(g, null, 0, 2, 3, 0); p.vel.copy(w.out).multiplyScalar(-12).setY(6); r = g.run = { at: g.time }; }
  const n = g.time - r.at, [x, y] = n < 0.7 ? [0, 1] : n < 1.6 ? [1, 0] : n < 2.1 ? [0, 1] : n < 3.1 ? [1, 1] : [1, 0]; return { x, y, look: w.out.clone().negate() };
}

// One slice in each direction, over and over: a straight flight past a giant's neck, slash held on the way in and let go close by.
// [from the neck to where it passes, how it flies, seconds of flight before that, which way the camera looks (turn, up)]
const SLICE = { super: [V(-1.5, 0.2, 1.2), V(0, 1, -17), 2.6, [0, -0.08]], fast: [V(-1.5, 0.2, 1.2), V(0, 1, -30), 1.1, [0, -0.03]], rage: [V(-1.5, 0.2, 1.2), V(0, 1, -46), 0.95, [0, -0.05]], side: [V(-1.5, 0.2, 1.2), V(0, 1, -22), 0.9, [0, -0.08]], left: [V(1.5, 0.2, 1.2), V(0, 1, -22), 0.9, [0, -0.08]], slantup: [V(-1.3, 0, 1.4), V(3, 11, -15), 0.8, [0, 0.25]], slantdown: [V(-1.3, 0.4, 1.4), V(3, -13, -15), 0.9, [0, -0.5]], down: [V(0, 0.6, 1.7), V(0, -23, -3), 0.95, [0, -0.75]], up: [V(0, -0.4, 2), V(0, 15, -0.8), 0.72, [0, 0.35]] };
// A cut to one heel, or both, with everything that comes with it.
function hurt(g, t, side) { if (!t.hurtKnee(side)) return; for (const s of side === 'both' ? ['L', 'R'] : [side]) g.emit('knee', { giant: t, point: t.point('calf' + s), dir: V(0, 0, -1), side: s, both: side === 'both' }); }
function superRun(g, streak) { if (streak) { g.streak = streak; g.streakLeft = 5; } return sliceRun(g, 'super', 2.35); }
function sliceRun(g, id, hold = 0.56) {
  const p = g.player, [by, vel, lead, [turn, up]] = SLICE[id], look = V(-Math.sin(turn) * Math.cos(up), Math.sin(up), -Math.cos(turn) * Math.cos(up)); let r = g.run;
  if (!r || g.time - r.at > Math.max(3, lead + 2.4) + (r.t ? 3.9 : 0)) { g.giants.length = 0; const t = giant(g, 0, 4); t.roam = () => {}; r = g.run = { at: g.time, end: t.point('neckSpot').clone().add(by) }; p.reset(r.end.clone().addScaledVector(vel, -lead)); }
  const n = g.time - r.at; if (n < lead) { p.pos.copy(r.end).addScaledVector(vel, n - lead); p.vel.copy(vel); } return { look, slash: n > lead - 0.1 - hold && n < lead - 0.1 };
}
// The Follow-Up dash after a kill, aimed down through his chest.
function followRun(g) {
  const i = sliceRun(g, 'side', 0.7), r = g.run, t = g.giants.find((x) => x.dead); if (!t) { r.t0 = null; return i; } r.t0 ??= g.time;
  const n = Math.round((g.time - r.t0) * 50); if (n < 2) r.aim = dir(t.point('chest').add(V(0, -0.4, 0)).sub(g.player.pos)); return { look: r.aim, taps: n === 1 ? ['w'] : [], x: 0, y: 0 };
}
// A dead giant down the street and an ordinary dash straight through him, over and over.
const fell = (g, t) => { t.kill(); t.rank = 'iced'; g.emit('kill', { giant: t, points: 640, rank: 'iced', bonuses: [], more: true, point: t.point('neckSpot'), dir: V(0, 0, -1), speed: 30 }); };
function corpseRun(g) {
  const p = g.player; let r = g.run; if (!r || g.time - r.at > 3.4) { g.giants.length = 0; r = g.run = { at: g.time, one: giant(g, 0, 22) }; r.one.roam = () => {}; p.reset(V(1.5, 13, 62)); }
  const n = Math.round((g.time - r.at) * 50); if (n < 46) { p.pos.set(1.5, 13, 62 - 26 * n / 50); p.vel.set(0, 0.5, -26); } if (n === 30) fell(g, r.one); return { look: V(-0.04, 0, -1).normalize(), taps: { 43: ['w'], 44: ['W'], 46: ['w'] }[n] || [], x: 0, y: 1 };
}
// A knee slide past a giant's heels, over and over. `x` is how far to the side of its middle you go: between the legs, or past the outside of one.
function slideRun(g, x, every = 3.2, from = 33) {
  const p = g.player; let r = g.run; if (!r || g.time - r.at > every) { g.giants.length = 0; const t = giant(g, 0, 4); t.roam = () => {}; r = g.run = { at: g.time, t }; p.reset(V(x, 2.2, from)); p.vel.set(0, -5, -34); }
  const near = p.pos.z - r.t.point('calfL').z; if (near < (x ? 0.4 : 1.8)) r.let = true; return { x: 0, y: 1, look: V(0, -0.1, -0.995), slash: !r.let && g.time - r.at > 0.25 };
}

// Under it from the front, through both heels or the second one, round to face it, and a hook into the neck it's left open behind it.
function heelsAndNeck(g, second) {
  const p = g.player, x = second ? -3.2 : 0; let r = g.run;
  if (!r || g.time - r.at > 6.5) { g.giants.length = 0; const t = giant(g, 0, 4, Math.PI); t.roam = () => {}; t.tryAttack = t.tryBite = () => false; r = g.run = { at: g.time, t }; p.reset(V(x, 2.2, second ? 31 : 38)); p.vel.set(0, -5, -34); if (second) { t.hurtKnee('L'); t.injured.knee = 30; for (let i = 0; i < 100; i++) t.tick(null, []); t.events.length = 0; } }
  const n = g.time - r.at, t = r.t; if (!r.cut && t.downAs) r.cut = n; if (!r.let && p.pos.z - t.point('calfL').z < (second ? 0.2 : 1.2)) r.let = true;
  const k = { x: 0, y: 1, look: V(0, -0.1, -0.995), slash: !r.let && n > 0.2, follow: true }; if (!r.cut) return k;
  const m = n - r.cut, u = clamp01((m - 0.3) / 0.45), turn = Math.PI * u * u * (3 - 2 * u), to = t.point('neckSpot').sub(p.pos), d = to.length(); to.normalize(); if (t.dead) return { ...k, look: r.look || k.look, y: 0 };
  const look = u < 1 ? V(Math.sin(turn), -0.05, -Math.cos(turn)) : to; r.look = look.clone(); const go = u >= 1 && m > HEELS.go; if (go && d < HEELS.cut) r.done = true;
  return { ...k, look, y: u < 0.3 ? 1 : 0, reel: true, jumpPressed: go && !r.up && (r.up = true), hooks: [go && m > HEELS.go + 0.14 && !r.done], slash: m > HEELS.go - 0.35 && !r.done };
}
const HEELS = { go: 1.2, cut: 7 };

// Drifting along over the street, one burst every two and a half seconds.
function burstDrill(g, k) {
  const p = g.player, run = g.run ??= { n: 0 }, at = ++run.n % 125; // clearing g.run starts it over, which is how clips replay it
  if (at === 1) { p.reset(V(0, 24, 131)); p.vel.set(0, 4, -9); }
  const on = at === 45, tap = k !== 'up', w = k; if (k === 'down') k = 'w'; return { x: 0, y: 0, ...(w === 'down' && { look: V(0, -0.94, -0.34) }), vertical: !tap && on ? 1 : 0, taps: tap ? (at === 39 || on ? [k] : at === 42 ? [k.toUpperCase()] : []) : [] };
}

const king = (g, z, yaw = 0) => { const t = new Ymir(g.city, V(0, 0, z), yaw, g.rand); g.giants.push(t); t.refresh(); return t; };
// The end of the fight as it plays: he's worn down, on one knee, his helmet gone, and she flies past the back of his neck.
const LAST = { by: V(-2.5, 0.3, 2.4), vel: V(2, 1, -27), lead: 1 };
function lastRun(g, c, fresh) {
  const p = g.player; if (fresh) { spot(g, c, V(0, 14, 29)); const t = king(g, 40); for (const n in t.left) t.wear(n, 9); t.hurtKnee('L'); t.hurtHand('L'); t.hurtHand('R'); for (let i = 0; i < 150; i++) t.tick(null, [t]); t.events.length = 0; g.score = 18450; g.kills = 26; g.time = 1121; g.last = { at: g.time, end: t.point('neckSpot').clone().add(LAST.by) }; p.reset(g.last.end.clone().addScaledVector(LAST.vel, -LAST.lead)); if (c) c.reset(p.pos, 0, 0); return {}; }
  const n = g.time - g.last.at; if (g.won) return { look: V(0, 0, -1) }; if (n < LAST.lead) { p.pos.copy(g.last.end).addScaledVector(LAST.vel, n - LAST.lead); p.vel.copy(LAST.vel); } else g.win(g.giants[0], 27); return { look: V(0, 0, -1), slash: n > 0.4 && n < LAST.lead - 0.1 };
}
export const SCENES = [
  { id: 'unaware', name: 'Behind a giant that hasn’t noticed you', states: ['idle'], set(g, c) { spot(g, c, V(0, 14, 135), 0, 0); g.player.vel.set(0, 4, -20); giant(g, 0, 95); } },
  { id: 'feel', name: 'Try the reel and air control', feel: true, states: [], set(g, c) { c?.reset(g.player.pos, 0, -0.16); g.spawnIn = 1; } },
  { id: 'street', name: 'A plain street, no giants', states: [], set(g, c) { spot(g, c, V(0, 1.03, 160), 0, 0.1); } },
  { id: 'reach', name: 'Standing in front of an alert giant', states: ['attack'], set(g, c) { spot(g, c, V(0, 1.03, 72), Math.PI, 0.25); giant(g, 0, 87, 0, 100); } },
  { id: 'turn', name: 'An alert giant turns round', states: ['turn'], set(g, c) { spot(g, c, V(0, 1.03, 112), 0, 0.2); giant(g, 0, 87, 0, 100); } },
  { id: 'grab', name: 'A grab: tap out of it, easy', states: ['eat'], set(g, c) { spot(g, c, V(0, 1.03, -3), Math.PI, 0.3); giant(g, 0, 4, 0, 100); } },
  { id: 'grab2', name: 'A second grab: tap out of it, hard', states: ['eat'], set(g, c) { SCENES.find((s) => s.id === 'grab').set(g, c); g.grip = 1; } },
  { id: 'grab3', name: 'A third grab: close to impossible', states: ['eat'], events: ['dead'], set(g, c) { SCENES.find((s) => s.id === 'grab').set(g, c); g.grip = 2; } },
  { id: 'kick', name: 'A kick throws you, stuns you and takes two hearts', states: ['attack'], events: ['stun', 'hurt'], set(g, c) { spot(g, c, V(0.8, 1.03, -0.4), Math.PI, 0.3); const t = giant(g, 0, 4, 0, 100); t.only = 'kick'; } },
  { id: 'crush', name: 'A stomp kills you: the shadow of the foot, then the foot', states: ['attack'], events: ['dead'], set(g, c) { spot(g, c, V(2.6, 1.03, 4), Math.PI / 2, 0.05); const t = giant(g, 0, 4, 0, 100); t.only = 'stomp'; } },
  { id: 'back', name: 'Hanging by its back too long', states: ['attack'], events: ['grabbed'], set(g, c) { spot(g, c, V(0, 12, 6.6), 0, 0); giant(g, 0, 4); }, act(g, i) { const p = g.player; const t = g.giants[0]; if (t && !p.grabbed && !g.over && g.time < 9) { p.pos.copy(t.out(V(0, 12, 2.6))); p.vel.set(0, 0, 0); } return { slash: i.slash }; } },
  { id: 'backdrop', name: 'Dropping lower while it reaches behind', states: ['attack'], events: ['grabbed'], set(g, c) { spot(g, c, V(0, 12, 6.6), 0, 0); giant(g, 0, 4); }, act(g, i) { const p = g.player; const t = g.giants[0]; p.sank = Math.min(1, (g.time ? p.sank || 0 : 0) + (t && t.state === 'attack' && t.t > 0.7 ? 0.04 : 0)); if (t && !p.grabbed && !g.over && g.time < 9) { p.pos.copy(t.out(V(0, 12.2 - 4.4 * p.sank, 2.6))); p.vel.set(0, 0, 0); } return { slash: i.slash }; } },
  { id: 'stomp', name: 'Right at a giant’s feet', states: ['attack'], set(g, c) { spot(g, c, V(0.4, 1.03, 2), Math.PI, 0.5); giant(g, 0, 4, 0, 100); } },
  { id: 'knee', name: 'A cut heel: falls, kneels, gets up', states: ['fall', 'kneel', 'rise'], set(g, c) { spot(g, c, V(-9, 1.03, 24), -0.4, 0.15); const t = giant(g, 0, 4); t.hurtKnee('L'); t.injured.knee = 4; } },
  { id: 'hand', name: 'Two cut hands', states: ['idle'], set(g, c) { spot(g, c, V(0, 1.03, -13), Math.PI, 0.25); const t = giant(g, 0, 6); t.hurtHand('L'); t.hurtHand('R'); } },
  { id: 'bite', name: 'Hanging in front of its mouth', states: ['attack'], set(g, c) { spot(g, c, V(0, 12.6, -0.2), Math.PI, 0); giant(g, 0, 4, 0, 0); g.player.vel.set(0, 6.5, 0); } },
  { id: 'limbs', name: 'Both feet, then both hands: drops on its back, props itself up on the first hand back, and stands with all four', time: 26, states: ['fall', 'kneel'], events: ['drop', 'evade', 'flat'], set(g, c) { spot(g, c, V(-13, 1.03, 14), -1.2, 0.1); const t = giant(g, 0, 4, 0, 100); t.tryBite = () => false; hurt(g, t, 'both'); }, act(g) { const t = g.giants[0]; if (t) for (const [s, at] of [['L', 2.3], ['R', 3.1]]) if (g.time >= at && !t.severed[s] && !t.goneFlat) { g.cutHand(t, s); if (s === 'R') t.goneFlat = true; } return {}; } },
  { id: 'onback', name: 'On his back: his head follows her round, then one hand props him up, then all four and he stands', time: 17, states: ['fall', 'kneel'], events: ['flat'], set(g, c) { spot(g, c, V(-11, 1.03, 6), -1.2, 0.1); const t = giant(g, 0, 4, 0, 100); t.tryBite = () => false; t.hurtKnee('both'); }, act(g) { const t = g.giants[0]; if (t) { if (g.time > 2.2 && !g.first) { g.first = true; g.cutHand(t, 'L'); } if (g.time > 3.6 && !g.second) { g.second = true; g.cutHand(t, 'R'); t.injured.L = 5.2; t.injured.R = 8.6; } } const p = g.player, h = t ? t.point('mouth').setY(0) : V(), o = p.pos.clone().sub(h).setY(0), far = o.length(), way = V(o.z, 0, -o.x).normalize().addScaledVector(o, (9 - far) * 0.12 / (far || 1) * 9); return { x: 0, y: g.time > 5.2 && g.time < 9.4 ? 1 : 0, look: dir(way) }; } }, // she runs round his head, 9 m off, and it follows her
  { id: 'blind', name: 'Cut eyes: holds its face, then flails', states: ['clutch', 'flail', 'idle'], set(g, c) { spot(g, c, V(0, 1.03, -19), Math.PI, 0.2); giant(g, 0, 4, 0, 100).hurtEyes(); } },
  { id: 'blindhand', name: 'Blind with one hand cut', states: ['clutch', 'flail'], set(g, c) { spot(g, c, V(0, 1.03, -19), Math.PI, 0.2); const t = giant(g, 0, 4, 0, 100); t.hurtHand('L'); t.hurtEyes(); } },
  { id: 'bothheels', name: 'Both heels cut at once: drops on its backside, then up', states: ['fall', 'kneel', 'rise'], events: ['drop'], set(g, c) { spot(g, c, V(-13, 1.03, 14), -1.2, 0.1); const t = giant(g, 0, 4); hurt(g, t, 'both'); t.injured.knee = 4; } },
  { id: 'sit', name: 'The second heel cut while it kneels: tips over and sits, then up', states: ['fall', 'kneel', 'rise'], events: ['drop'], set(g, c) { spot(g, c, V(-13, 1.03, -8), -2.2, 0.1); const t = giant(g, 0, 4); hurt(g, t, 'L'); t.injured.knee = 4; }, act(g) { const t = g.giants[0]; if (t && t.state === 'kneel' && !t.downAs && t.t > 0.3) { hurt(g, t, 'R'); t.injured.knee = 4; } return {}; } },
  { id: 'blindknee', name: 'Blind and on its knee', states: ['fall', 'flail', 'kneel'], set(g, c) { spot(g, c, V(0, 1.03, -19), Math.PI, 0.2); const t = giant(g, 0, 4, 0, 100); t.hurtEyes(); t.blind = 5; t.hurtKnee('R'); } },
  { id: 'eyes', name: 'Cutting its eyes', states: ['clutch', 'flail'], events: ['eyes'], set(g, c) { spot(g, c, V(0, 12.5, -24), Math.PI, 0); g.player.vel.set(0, 6.5, 28); g.swung = false; giant(g, 0, 4); }, act(g, i) { const t = g.giants[0], p = g.player; if (g.time > 2 || !t || t.blind > 0) return { slash: i.slash }; const to = t.point('eyes').add(V(-0.8, 0.5, 0)).sub(p.pos), d = to.length(); if (d > 2) p.vel.copy(to.setLength(28)).setY(p.vel.y + 0.26); const wind = d < 15 && !g.swung; if (d <= 5) g.swung = true; return { slash: wind && d > 5, /* light, since a full charge would go for the neck */ look: t.point('eyes').sub(p.pos).normalize().setZ(1).normalize() }; } },
  { id: 'handcut', name: 'Cutting the hand that grabs you', states: ['attack'], events: ['evade'], set(g, c) { spot(g, c, V(0, 11, -3), Math.PI, 0); giant(g, 0, 4, 0, 100); }, act(g, i) { const t = g.giants[0], p = g.player; if (!t || t.injured.L > 0 || t.injured.R > 0 || g.time > 6) return { slash: i.slash }; p.pos.set(0, 11, -3); p.vel.set(0, 0, 0); const h = t.activeHand; return { slash: !(h && t.hand(h).distanceTo(p.pos) < 4.2) }; } },
  { id: 'throatbite', name: 'Going for the front of an alert giant’s neck', states: ['attack'], events: ['dead'], set(g, c) { spot(g, c, V(0, 13, -36), Math.PI, 0); giant(g, 0, 4, 0, 100); }, act(g, i) { const p = g.player, t = g.giants[0]; if (g.over || !t) return {}; const to = t.point('neckSpot').sub(p.pos); if (g.time < 3 && to.z > 1) p.vel.copy(to.setLength(22)).setY(p.vel.y + 0.26); return { slash: i.slash }; } },
  { id: 'facebite', name: 'Flying straight at an alert giant’s face', states: ['attack'], events: ['dead'], set(g, c) { spot(g, c, V(0, 13, -36), Math.PI, 0); giant(g, 0, 4, 0, 100); }, act(g, i) { const p = g.player, t = g.giants[0]; if (g.over || !t) return {}; const to = t.point('mouth').sub(p.pos); if (g.time < 3 && to.z > 1) p.vel.copy(to.setLength(22)).setY(p.vel.y + 0.26); return { slash: i.slash }; } },
  ...['shattered', 'pulverized'].map((rank) => ({ id: `kill-${rank}`, name: rank === 'pulverized' ? 'Pulverized: the kill above Shattered, with the next giant ahead' : 'The same kill, Shattered', time: 5.5, states: [], events: ['kill'], set(g, c) { spot(g, c, V(0, 14, 45), ...SLICE.fast[3]); sliceRun(g, 'fast'); const kill = g.killGiant; g.killGiant = function (t, ...a) { this.streak = 5; this.streakLeft = 5; const n = this.events.length; kill.call(this, t, ...a); t.rank = rank; for (const e of this.events.slice(n)) if (e.type === 'kill') Object.assign(e, { rank, points: rank === 'pulverized' ? 2150 : 1240 }); }; }, act(g) { if (g.giants.length === 1 && g.time < 0.5) giant(g, 9, -16, Math.PI).roam = () => {}; return g.time < 3.4 ? sliceRun(g, 'fast') : {}; } })),
  ...['killed', 'melted', 'iced', 'shattered', 'great', 'chilled', 'eyes', 'knee', 'sit', 'evade'].map((k) => ({ id: `fx-${k}`, name: { killed: 'Effect: Killed, two light slashes', melted: 'Effect: Melted', iced: 'Effect: Sliced and Iced', shattered: 'Effect: Shattered', great: 'Effect: A very high score', chilled: 'Effect: Chilled Out', eyes: 'Effect: Blinded', knee: 'Effect: Cold Feet', sit: 'Effect: Cold Feet, both legs', evade: 'Effect: Frostbite' }[k], states: [], events: [{ eyes: 'eyes', knee: 'knee', sit: 'knee', evade: 'evade' }[k] || 'kill'], set(g, c) { spot(g, c, seat(k)[0].clone(), seat(k)[1], -0.05); giant(g, 0, 85); }, act(g, i) { showOff(g, k); return { slash: i.slash }; } })),
  { id: 'dying', name: 'A giant dies', states: ['dead'], set(g, c) { spot(g, c, V(-10, 1.03, 27), -0.4, 0.15); giant(g, 0, 4).kill(); } },
  { id: 'six', name: 'Six giants at once', states: ['idle'], set(g, c) { spot(g, c, V(0, 40, 170), 0, -0.4); for (const [x, z] of [[-9, 120], [9, 112], [0, 100], [-9, 88], [9, 80], [0, 66]]) giant(g, x, z, x); } },
  // A forward burst goes the way you look, up and down too.
  { id: 'burst-aim', name: 'Forward bursts, aimed: steep up, up, level, down, steep down', states: [], events: ['burst'], set(g, c) { g.run = null; spot(g, c, V(0, 24, 131), 0, 0); }, act(g) {
    const run = g.run ??= { n: 0 }, at = run.n % 90, aim = [1.25, 0.65, 0, -0.65, -1.25][Math.floor(run.n++ / 90) % 5], look = V(0, Math.sin(aim), -Math.cos(aim)), p = g.player; if (at === 0) { p.reset(V(0, 24 - aim * 7, 131)); p.vel.set(0, 4, -9); p.tank = 1e3; }
    if (at === 40) { p.input = { ...p.input, look }; p.startBurst('w'); } return { look, follow: true }; } },
  ...[['w', 'forward'], ['s', 'backward'], ['a', 'left'], ['d', 'right'], ['up', 'up'], ['down', 'down, looking down']].map(([k, way]) => ({ id: `burst-${k}`, name: `Burst ${way}`, states: [], events: ['burst'], set(g, c) { spot(g, c, V(0, 24, 131), 0, -0.05); }, act(g) { return burstDrill(g, k); } })),
  { id: 'chop', name: 'Chopping free of a giant’s hand', states: ['eat'], events: ['sever'], set(g, c) { SCENES.find((s) => s.id === 'grab').set(g, c); }, act(g, i) { return g.player.grabbed && !g.player.grabbed.chop && g.grabTime > 0.9 ? { slashTap: Math.round(g.time * 50) % 5 === 0 } : { slash: i.slash }; } },
  { id: 'empty', name: 'An empty burst tank in the air', states: [], set(g, c) { spot(g, c, V(0, 45, 170), 0, 0); g.player.tank = 0; } },
  { id: 'gas', name: 'Over a street, to hook and burst', states: [], set(g, c) { spot(g, c, V(0, 22, 170), 0, 0.12); g.player.vel.set(0, 6, -12); } },
  { id: 'wall', name: 'Flying into a wall run', states: [], set(g, c) { atWall(g, c, 5, 5, 0.9); g.player.vel.addScaledVector(plain(g).along, 20).addScaledVector(plain(g).out, -8).setY(4); } },
  ...[['side', 'Slice: flying level, the neck on your right'], ['left', 'Slice: flying level, the neck on your left'], ['slantup', 'Slice: climbing at a slant'], ['slantdown', 'Slice: swooping down at a slant'], ['down', 'Slice: straight down, the overhead X'], ['up', 'Slice: straight up, the rising X']].map(([id, name]) => ({ id: `slice-${id}`, name, states: [], events: ['kill'], set(g, c) { spot(g, c, V(0, 14, 29), ...SLICE[id][3]); sliceRun(g, id); }, act(g) { return sliceRun(g, id); } })),
  // Hooked to its neck and winding up with the one axe she has free. The hook stays in through the cut.
  { id: 'hookkill', name: 'Hooked, a full charge with the free axe alone', group: 'Slices', states: [], events: ['attach', 'charged', 'kill'], set(g, c) { spot(g, c, V(0, 14, 29), ...SLICE.fast[3]); sliceRun(g, 'fast', 0.7); if (c) c.reset(g.player.pos, ...SLICE.fast[3]); }, act(g) {
    const k = sliceRun(g, 'fast', 0.7), t = g.giants[0], n = g.time - g.run.at, to = t.point('neckSpot').sub(g.player.pos).normalize(); return { ...k, look: n < 0.75 ? to : k.look, hooks: [n > 0.03 && n < 1.6], slash: n > 0.05 && n < 1 }; } },
  // A light cut chips the neck, she comes round, and the second cut kills. Light again is the lamest kill, a full charge counts like any other.
  ...[['chip-chip', 'Neck: a light cut chips it, a second one drops the head', false], ['chip-full', 'Neck: a light cut chips it, then a full charge', true]].map(([id, name, full]) => ({ id, name, states: [], events: ['chip', 'kill'], set(g, c) { spot(g, c, V(0, 14, 29), ...SLICE.side[3]); g.run = null; }, act(g) {
    const n = g.time % 7, back = n > 3, r = g.run; if (r && r.t && back && !r.again) { r.again = true; r.at = g.time; g.player.reset(r.end.clone().addScaledVector(SLICE.side[1], -SLICE.side[2])); } const k = sliceRun(g, 'side', back && full ? 0.7 : 0.3); g.run.t = g.giants[0]; if (g.time - g.run.at > 1.6 && !back) g.player.vel.y = Math.max(g.player.vel.y, 2); return k; } })),
  { id: 'supercharged', name: 'Supercharged: held past a full charge with no hook out, and both axes turn blue', states: [], events: ['charged', 'supercharged', 'kill'], set(g, c) { spot(g, c, V(0, 14, 45), ...SLICE.super[3]); superRun(g); }, act(g) { return superRun(g); } },
  { id: 'supercharged-two', name: 'Supercharged: two giants in one swing, and a bolt hits each at the same instant', states: [], events: ['supercharged', 'kill'], set(g, c) { spot(g, c, V(0, 14, 45), ...SLICE.super[3]); superRun(g); }, act(g) { const i = superRun(g); if (g.giants.length === 1) giant(g, -4.2, 4.6).roam = () => {}; return i; } },
  { id: 'supercharged-fire', name: 'Supercharged on a fifth kill: Penta Kill', states: [], events: ['charged', 'supercharged', 'kill'], set(g, c) { spot(g, c, V(0, 14, 45), ...SLICE.super[3]); superRun(g, 4); }, act(g) { return superRun(g, 4); } },
  { id: 'berserk', name: `${RUSH.name}: any slash is Supercharged, and its lightning jumps to two giants close by`, states: [], events: ['kill'], set(g, c) { spot(g, c, V(0, 14, 45), ...SLICE.rage[3]); sliceRun(g, 'rage', 0.2); Object.assign(g.rush, { left: 1, on: true }); }, act(g) { const i = sliceRun(g, 'rage', 0.2); while (g.giants.length < 4) giant(g, [0, -9, 8, 13][g.giants.length], [4, -5, -3, -14][g.giants.length]).roam = () => {}; return i; } },
  { id: 'beaten', name: 'A kick with too few hearts left: you fly, go down, and the run is over', states: ['attack'], events: ['hurt', 'stun', 'dead'], set(g, c) { SCENES.find((s) => s.id === 'kick').set(g, c); g.hearts = 2; } },
  { id: 'heartback', name: 'A kill gives a heart back', states: [], events: ['kill', 'healed'], set(g, c) { spot(g, c, V(0, 14, 45), ...SLICE.rage[3]); sliceRun(g, 'rage'); g.hearts = 1; }, act: (g) => { const was = g.run, i = sliceRun(g, 'rage'); if (g.run !== was) g.hearts = 1; return i; } },
  { id: 'stealth', name: 'Stealth: it never knew you were there', states: [], events: ['kill'], set(g, c) { spot(g, c, V(0, 14, 45), ...SLICE.rage[3]); sliceRun(g, 'rage'); }, act: (g) => sliceRun(g, 'rage') },
  { id: 'stunt', name: 'Stunt Jump: out of a slide off a roof, then a kill with nothing else', states: [], events: ['kill'], set(g, c) { spot(g, c, V(0, 14, 45), ...SLICE.rage[3]); sliceRun(g, 'rage'); g.player.carry('slide'); g.player.after.stunt = true; }, act: (g) => { const was = g.run, i = sliceRun(g, 'rage'); if (g.run !== was) { g.player.carry('slide'); g.player.after.stunt = true; } return i; } },
  { id: 'followup', name: 'Focus Follow-Up: the dash goes right through him, and every piece she touches shatters', states: [], events: ['kill', 'burst'], set(g, c) { spot(g, c, V(0, 14, 29), ...SLICE.side[3]); followRun(g); }, act(g) { return followRun(g); } },
  { id: 'blowaway', name: 'Any dash blows a dead giant apart', states: ['dead'], events: ['burst'], set(g, c) { corpseRun(g); g.player.look = V(0, 0, -1); }, act(g) { return corpseRun(g); } },
  { id: 'slice-charged', name: 'Slice: fully charged, one glowing pulse and a bigger cut', states: [], events: ['charged', 'kill'], set(g, c) { spot(g, c, V(0, 14, 29), ...SLICE.side[3]); sliceRun(g, 'side', 0.7); }, act(g) { return sliceRun(g, 'side', 0.7); } },
  ...[['cross', 'Slice: the cross slice in a knee slide', 0], ['beside', 'Slice: a side slice in a knee slide, the leg beside you', 3.1]].map(([id, name, x]) => ({ id: `slide-${id}`, name, states: [], events: ['slide', 'knee'], set(g, c) { spot(g, c, V(x, 2.2, 33), 0, -0.1); slideRun(g, x); }, act(g) { return slideRun(g, x); } })),
  { id: 'slide-both', name: 'Slice: a full charge in a knee slide takes both heels', states: ['fall', 'kneel', 'rise'], events: ['slide', 'charged', 'knee', 'drop'], set(g, c) { spot(g, c, V(0, 2.2, 45), 0, -0.1); g.run = null; slideRun(g, 0, 11, 45); }, act(g) { const k = slideRun(g, 0, 11, 45), t = g.run.t; if (t.injured.knee > 3.2) t.injured.knee = 3.2; return k; } },
  { id: 'slide-second', name: 'Slice: the other heel, while it is down on one knee', states: ['fall', 'kneel', 'rise'], events: ['slide', 'knee', 'drop'], set(g, c) { spot(g, c, V(3.4, 2.2, 33), 0, -0.1); g.run = null; slideRun(g, 3.4, 12); }, act(g) { const k = slideRun(g, 3.4, 12), t = g.run.t; if (!t.down && !t.once) { t.once = true; t.hurtKnee('L'); t.go('kneel'); t.injured.knee = 30; for (let i = 0; i < 100; i++) t.tick(null, []); t.events.length = 0; t.clock.attack = t.clock.bite = 99; } if (t.downAs && t.injured.knee > 3.2) t.injured.knee = 3.2; return k; } },
  // Her runes coming back from a cut, one of them, and from a kill, two.
  ...[['rune-hit', 'Runes: a light cut brings one back', 'side', 0.3, 'chip'], ['rune-kill', 'Runes: a kill brings two back', 'side', 0.56, 'kill']].map(([id, name, way, hold, e]) => ({ id, name, states: [], events: ['rune', e], set(g, c) { spot(g, c, V(0, 14, 29), ...SLICE[way][3]); g.run = null; }, act(g) { const k = sliceRun(g, way, hold); if (g.time - g.run.at < 0.05) g.player.tank = 0; return k; } })),
  ...[['heels-neck', 'Both heels, then the neck from behind', false], ['heel-neck', 'The second heel, then the neck from behind', true]].map(([id, name, second]) => ({ id, name, states: ['fall', 'kneel'], events: ['knee', 'drop', 'attach', 'kill'], set(g, c) { spot(g, c, V(0, 2.2, 38), 0, -0.1); g.run = null; heelsAndNeck(g, second); if (c) c.reset(g.player.pos, 0, -0.1); }, act(g) { return heelsAndNeck(g, second); } })),
  { id: 'slice-hold', name: 'Slice: held through a dive and a climb', states: [], set(g, c) { spot(g, c, V(0, 60, 150), 0, -0.1); }, act(g) { const p = g.player, a = Math.sin(g.time * 1.4) * 1.45; p.vel.set(0, Math.sin(a) * 14, -Math.cos(a) * 14); if (p.pos.z < -60) p.pos.set(0, 60, 150); return { look: V(0, -0.1, -0.995), slash: g.time % 4.5 < 4 }; } },
  // The fight with Ymir, by its real rules.
  { id: 'ymir-gate', name: 'Ymir breaks through the south gate', states: [], events: ['quake', 'gate'], set(g, c) { spot(g, c, V(0, 1.03, 92), Math.PI, 0.14); startSiege(g); }, act(g) { g.hearts = 3; return { look: V(0, 0.14, 1) }; } },
  { id: 'ymir-stomp', name: 'Ymir stomps, and a wave of snow runs out along the ground', states: [], events: ['shock'], set(g, c) { spot(g, c, V(3, 1.03, 66), Math.PI, 0.3); king(g, 100).clock.quake = 0.6; }, act(g) { g.hearts = 3; return { look: V(0, 0.3, 1) }; } },
  { id: 'ymir-plates', name: 'Ymir’s armor by the rules: it cracks, it breaks, and then the whole helmet', states: [], events: ['plate'], set(g, c) { spot(g, c, V(9, 26, 74), Math.PI, 0); king(g, 100).still = true; g.hits = [['foreL', 0.8], ['foreL', 1.8], ['helmF', 2.8], ['helmF', 3.8], ['helmB', 4.8], ['helmB', 5.8]]; }, act(g) { const p = g.player, t = g.giants[0]; p.pos.set(9, 26, 74); p.vel.set(0, 0, 0); p.stunSafe = 9; g.hearts = 3; if (g.hits[0] && g.time > g.hits[0][1]) { const [part] = g.hits.shift(); p.heavy = true; p.cutBlue = p.cutRed = false; g.plate(t, part.replace('fore', 'arm'), t.point(part, p.pos)); } return { look: V(-9, -4, 26) }; } },
  { id: 'ymir-fight', name: 'Fight Ymir, from the first quake', states: [], set(g, c) { spot(g, c, V(3, 1.03, 40), Math.PI, 0.12); g.giants.length = 0; g.kills = KING.kills; g.spawning = true; } },
  { id: 'lastcut', name: 'The last cut on Ymir, then the white, then the win', states: [], events: ['won'], set(g, c) { lastRun(g, c, true); }, act(g) { return lastRun(g); } },
  { id: 'victory', name: 'The win: standing on Ymir’s head', states: [], set(g) { g.score = 18450; g.kills = 26; }, act(g) { if (!g.won) { g.win(); g.won.time = 1122; } } },
  // Ymir's model on its own: nothing here can hurt you, and you can't hurt him yet.
  { id: 'ymir', name: 'Ymir: stands, walks, roars, grabs, kneels, falls', states: [], set(g, c) { spot(g, c, V(0, 1.03, 60), Math.PI, 0.35); g.boss = new YmirShow(V(0, 0, 125), 0, MOMENTS); }, act(g) { g.boss.tick(TICK); } },
  { id: 'ymir-armor', name: 'Ymir: his armor comes off plate by plate', states: [], set(g, c) { spot(g, c, V(0, 1.03, 72), Math.PI, 0.35); g.boss = new YmirShow(V(0, 0, 105), 0, BREAKING); }, act(g) { g.boss.tick(TICK); } },
  { id: 'ymir-helmet', name: 'Ymir: the two pieces along the top of his helmet break, and the rest comes off', states: [], set(g, c) { spot(g, c, V(0, 1.03, -26), Math.PI, 0.6); g.boss = new YmirShow(V(0, 0, 6), 0, UNHELMED); }, act(g) { g.boss.tick(TICK); } },
  // These four play themselves, over and over.
  ...[['wallside', 'Wall run along a wall, then jump off'], ['wallup', 'Wall run straight up, then leap up it, still holding W'], ['wallflip', 'Wall run straight up, then backflip away'], ['knees', 'Knee slide from a fast landing']].map(([id, name]) => ({ id, name, states: [], set(g, c) { start(g, c, id); }, act(g) { return drill(g, id); } })),
  { id: 'wallturn', name: 'Wall run, swing round on the hook, and back the other way', time: 4.5, on: 'hero', cam: [3.14, 0.06, 10], view: 'game', states: [], events: ['wallrun', 'attach', 'wallswing', 'release'], set(g, c) { atBig(g, c, -20, 1.2, 6, 0.9); g.run = null; }, act(g) { return wallTurn(g); } },
  { id: 'wallfree', name: 'Wall run any way: facing the wall, up, along and slanting', time: 4.3, on: 'hero', cam: [3.14, 0.08, 14], view: 'game', states: [], events: ['wallrun'], set(g, c) { atBig(g, c, 0, 2, 3, 0); g.run = null; }, act(g) { return wallAnyWay(g); } },
  ...MOVES, // the rest of the gym: every move, pose and effect, in src/moves.js
];
