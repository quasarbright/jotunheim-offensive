// A warrior's swipe. Mike, 2027-01-01: "make their arms more of a threat, especially in the front. That way you can't just go in and chop their head off", "brings his arm out and then does, like, a big swipe with his hand", "you have to time the slash with his hand",
// "which hand he's going to use depends on what side you're on", "his arms are armored. I'm not going to be able to really stop his attacks. So let me go for his leg".
import test from 'node:test';
import assert from 'node:assert/strict';
import { GIANT } from '../src/config.js';
import { Game } from '../src/game.js';
import { V, city, input } from './help.js';

// Flies at his neck from the front, `curve` degrees off the straight line, closer in less. `when(t, far, tings)`: whether she slashes now. `dash`: this long before his hand is there she goes 16 m/s that way.
const fly = (speed, { x = 5, y = 17, curve = 0, worn = [], when = () => false, dash = null, seed = 1, part = 'neckSpot' } = {}) => {
  const g = new Game(city, { giants: false, seed }), p = g.player, t = g.addGiant(V(0, 0, 60), 0, true); for (const k in t.armor) t.armor[k] = worn.includes(k); t.alert = 100; t.angry = true; p.reset(V(x, y, 60 - Math.max(50, speed * 1.7)));
  const o = { log: [], side: null, hurt: false, killed: false, ting: null, hit: null, reach: 0, star: [] }; let over = 0, tapped = false, off = false;
  for (let i = 0; i < 280 && over < 40; i++) {
    const to = t.point(part, p.pos).sub(p.pos), far = to.length(), q = to.normalize(); if (far < 2.6) over = Math.max(over, 1);
    if (dash && !off && t.strikeDue <= dash[0]) { off = true; over = 1; p.vel.add(dash[1]); } else if (over || p.stun || p.grabbed) over++; else { const a = curve * Math.PI / 180 * Math.min(1, far / 20); p.vel.set(q.x * Math.cos(a) + q.z * Math.sin(a), q.y, q.z * Math.cos(a) - q.x * Math.sin(a)).multiplyScalar(speed); }
    const tap = !tapped && when(t, (far - 2.5) / speed, o.ting === null ? null : i - o.ting); tapped ||= tap; if (t.attack?.strike) o.side ??= t.attack.side;
    g.tick(input(p, { look: q, slashTap: tap })); if (t.chops) o.star.push(i); if (t.attack?.strike && t.strikeDue < 0.14) { const s = t.attack.side; o.reach = Math.max(o.reach, t.joints['wrist' + s].distanceTo(t.joints['shoulder' + s]) / (t.joints['elbow' + s].distanceTo(t.joints['shoulder' + s]) + t.joints['wrist' + s].distanceTo(t.joints['elbow' + s]))); }
    for (const e of g.events) { o.log.push(e.type); if (e.type === 'parryready') o.ting ??= i; if (['grabbed', 'stun', 'dead'].includes(e.type) && !o.killed) { o.hurt = true; o.hit ??= i; } if (e.type === 'kill') o.killed = true; } g.events.length = 0; if (o.hurt || o.killed) break;
  } return { ...o, t };
};
const SPEEDS = [25, 35, 45, 55], ontime = (t, far, since) => since === 9; // 0.18 s after the twinkle

test('Fly at a warrior’s neck from the front without a slash and he always gets her, straight or on a slight curve', () => { for (const speed of SPEEDS) for (const curve of [-12, 0, 12]) for (const x of [-5, 1, 5]) assert.ok(fly(speed, { curve, x }).hurt, `${speed} ${curve} ${x}`); });
test('A slash timed for his neck alone is too late for his hand', () => { for (const speed of SPEEDS) for (const x of [-5, 5]) { const o = fly(speed, { x, when: (t, far) => far <= 0.3 }); assert.ok(o.hurt && !o.killed, `${speed} ${x}: ${o.log}`); } });
test('Slash on the twinkle and his bare hand comes off, without a stop, and then his neck is open to her', () => { for (const speed of SPEEDS) for (const x of [-5, 5]) { const o = fly(speed, { x, when: ontime }); assert.ok(!o.hurt && o.log.includes('evade') && o.killed, `${speed} ${x}: ${o.log}`); } });
test('The twinkle comes about half a second before his hand does, at any speed, on a bare arm and an armored one', () => {
  for (const speed of SPEEDS) for (const worn of [[], ['armL', 'armR']]) { const o = fly(speed, { worn }), s = (o.hit - o.ting) / 50; assert.ok(o.ting !== null && s > 0.4 && s < 0.7, `${speed}: ${s}`); const n = o.star.length / 50; assert.ok(n > 0.2 && n < 0.32, `the star is on ${n} s`); }
});
test('A slash on any moment the star is on takes the hand', () => { for (const speed of SPEEDS) for (const since of [1, 5, 9, 11]) { const o = fly(speed, { when: (t, far, n) => n === since }); assert.ok(o.log.includes('evade') && !o.hurt, `${speed} ${since}: ${o.log}`); } });
test('He swings the arm on the side she comes from, stretched all the way out, and with no side given the one with armor on', () => {
  for (const speed of SPEEDS) { for (const [curve, side] of [[-12, 'L'], [12, 'R']]) { const o = fly(speed, { x: 0, curve }); assert.equal(o.side, side, `${speed} ${curve}`); assert.ok(o.reach > 0.9, `${o.reach} of his arm`); } for (const [arm, side] of [['armL', 'L'], ['armR', 'R']]) assert.equal(fly(speed, { x: 0, worn: [arm] }).side, side); }
});
// The clash. Mike: "If his hand was armored, that would make sense. Having a clash and then you end up getting knocked back, he maybe gets stunned a little bit. And then the armor breaks".
const ARMS = ['armL', 'armR'];
const ofKind = (g, at, kind) => { let t; do { g.giants.length = 0; t = g.addGiant(at.clone(), 0, true); } while (t.kind !== kind); return t; };
// Flies in, slashes on the twinkle, and after the clash does what `then(p, t, k, d)` says, `k` steps in.
const clash = (speed, { x = 5, seed = 1, then = () => ({}), at = V(0, 0, 60), from = null, hooked = false, kind } = {}) => {
  const g = new Game(city, { giants: false, seed }), p = g.player, t = kind === undefined ? g.addGiant(at.clone(), 0, true) : ofKind(g, at, kind); for (const k in t.armor) t.armor[k] = ARMS.includes(k); t.alert = 100; t.angry = true; p.reset(from || V(x, 17, 60 - Math.max(50, speed * 1.7))); const o = { g, t, log: [], far: 0, v: null, side: null, hearts: g.hearts, stood: 0 }; let ting = null, met = null, was = null;
  for (let i = 0; i < 400; i++) {
    const to = t.point('neckSpot', p.pos).sub(p.pos), d = to.length(), q = to.normalize(), k = met === null ? -1 : i - met; if (k < 0) p.vel.copy(q).multiplyScalar(speed); g.tick(input(p, { look: q.clone().add(V(0, 0.1, 0)).normalize(), slashTap: ting !== null && i - ting === 9, ...(hooked ? { hooks: [i > 4], snap: true } : {}), ...(k >= 0 ? then(p, t, k, d) : {}) }));
    for (const e of g.events) { if (e.type === 'parryready') ting ??= i; if (e.type === 'parry' && met === null) { met = i; o.v = p.vel.clone(); o.side = e.giant.stung; was = t.pos.clone(); } if (met !== null) o.log.push([e.type, (i - met) / 50, e]); } g.events.length = 0; if (k === 25) { o.far = t.point('neckSpot', p.pos).distanceTo(p.pos); o.at = t.in(p.pos); } if (was && t.state === 'stunned') o.stood = Math.max(o.stood, was.distanceTo(t.pos)); if (k > 200 || o.log.some(([e]) => ['kill', 'grabbed', 'stun', 'dead'].includes(e))) break;
  } o.has = (n) => o.log.find(([e]) => e === n); return o;
};
const dashIn = (after) => (p, t, k, d) => ({ y: 0, taps: k === after || k === after + 4 ? ['w'] : k === after + 2 ? ['W'] : [], slashTap: k > after + 4 && !p.attacking && !p.primed && d / Math.max(8, p.speed) < 0.42 });
test('A slash on the twinkle against an armored arm is a clash: the armor breaks, he’s stunned where he stands, and she’s thrown up and back off him, unhurt and free to act', () => {
  for (const speed of SPEEDS) for (const x of [-5, 5]) { const o = clash(speed, { x }), p = o.g.player; assert.ok(o.has('armor') && !o.t.armor['arm' + o.side] && !o.t.injured[o.side], `${speed}: ${o.log.map(([e]) => e)}`); assert.ok(o.v.y > 8 && o.v.z < -4, 'up and back'); assert.ok(o.far > 11, `${o.far} m from his neck half a second later`); assert.equal(o.g.hearts, o.hearts); assert.ok(o.stood < 0.01); assert.ok(!o.has('kill')); }
});
test('That slash never goes on into his neck or a leg, and another one on its own doesn’t get there', () => { for (const speed of SPEEDS) for (let wait = 1; wait < 30; wait += 7) { const o = clash(speed, { then: (p, t, k) => ({ slashTap: k === wait }) }); assert.ok(!o.has('kill') && !o.has('knee') && !o.has('evade'), `${speed} ${wait}`); } });
test('Dash back in while he’s stunned and one slash kills him', () => { for (const speed of SPEEDS) { const o = clash(speed, { then: dashIn(15) }), k = o.has('kill'); assert.ok(k && k[1] < 1.3 && o.g.hearts >= o.hearts, `${speed}: ${o.log.map(([e]) => e)}`); } });
test('Too slow, and his other arm is already back and waiting', () => { for (const speed of SPEEDS) { const o = clash(speed, { then: (p, t, k, d) => ({ ...dashIn(65)(p, t, k, d), slashTap: false }) }), a = o.has('attack'); assert.ok(a && a[1] > GIANT.strike.stuns - 0.05 && a[1] < GIANT.strike.stuns + 0.1); assert.ok(o.has('swipe') && o.has('swipe')[2].side !== o.side); assert.ok(o.has('grabbed') || o.has('stun'), `${speed}: ${o.log.map(([e]) => e)}`); } });
test('If she doesn’t come back he holds the other arm ready without a twinkle or a swing, and then lowers it', () => { for (const speed of SPEEDS) { const o = clash(speed), i = o.log.findIndex(([e]) => e === 'parry'), after = o.log.slice(i + 1).map(([e]) => e); assert.ok(after.includes('attack') && !after.includes('parryready') && !after.includes('swipe'), `${speed}: ${after}`); assert.ok(!o.t.attack || !o.t.attack.strike, `${speed}: still ${o.t.state}`); assert.equal(o.g.hearts, o.hearts); } });
test('A slash at the wrong moment against an armored arm and he gets her', () => { for (const speed of SPEEDS) for (const since of [-12, 22, 26]) { const o = fly(speed, { worn: [...ARMS, 'legL'], when: (t, far, n) => (since < 0 ? t.strikeDue < 0.56 - since / 50 : n === since) }); assert.ok(o.hurt && !o.killed && !o.log.includes('parry'), `${speed} ${since}: ${o.log}`); } });
test('Stunned, his arms, head and feet never jump from one step to the next, and he doesn’t bare his teeth at her', () => {
  for (const speed of [25, 45]) for (const x of [-5, 5]) for (const kind of [0, 1, 2]) { const was = {}; let worst = 0, feet = 0; const o = clash(speed, { x, kind, then: (p, t, k) => { if (t.state === 'stunned') for (const n of ['headTop', 'elbowL', 'elbowR', 'wristL', 'wristR', 'ankleL', 'ankleR']) { const j = t.local[n]; if (was[n] && k > 3) { const m = j.distanceTo(was[n]); if (n.startsWith('ankle')) feet = Math.max(feet, m); else worst = Math.max(worst, m); } was[n] = j.clone(); } return {}; } }); assert.ok(worst < 1.2, `${speed} ${x} ${kind}: ${worst} m`); assert.ok(feet < 0.4, `${speed} ${x} ${kind}: a foot ${feet} m`); assert.ok(!o.log.some(([e, at]) => e === 'gape' && at > 0.02 && at < GIANT.strike.stuns)); }
});
test('With a hook in him the whole way the rope gives, and she’s thrown just as far', () => { for (const speed of [25, 45]) { const o = clash(speed, { hooked: true }); assert.equal(o.g.player.hooks[0].state, 'attached'); assert.ok(o.far > 11, `${o.far}`); } });
test('Low down his legs are open, so a warrior with armored arms still goes down', () => { let n = 0; for (const speed of SPEEDS) for (const x of [-5, 5]) { const o = fly(speed, { x, y: 5, part: x < 0 ? 'calfR' : 'calfL', worn: ['armL', 'armR'], when: (t, far) => far <= 0.3 }); n += o.log.includes('knee') && !o.hurt; } assert.ok(n >= 7, `${n} of 8`); });
test('A dash up or to the side gets her clear while his arm is on its way, but not once it’s there', () => { for (const speed of SPEEDS) { assert.ok(!fly(speed, { dash: [0.32, V(0, 16, 0)] }).hurt, `up ${speed}`); assert.ok([-16, 16].some((v) => !fly(speed, { dash: [0.3, V(v, 0, 0)] }).hurt), `aside ${speed}`); assert.ok(fly(speed, { dash: [0.05, V(16, 0, 0)] }).hurt, `late ${speed}`); } });
test('`?meet=warrior` makes every giant a warrior', () => { const g = new Game(city, { seed: 2 }); g.meets = 'warrior'; for (let i = 0; i < 5; i++) g.tick(input(g.player)); assert.ok(g.giants.length && g.giants.every((t) => t.warrior && t.armor.armL && t.armor.armR)); });
