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
test('The twinkle comes about half a second before his hand does, at any speed, and never for an armored arm', () => {
  for (const speed of SPEEDS) { const o = fly(speed), s = (o.hit - o.ting) / 50; assert.ok(o.ting !== null && s > 0.4 && s < 0.7, `${speed}: ${s}`); const no = fly(speed, { worn: ['armL', 'armR', 'legL'] }); assert.ok(no.ting === null && !no.star.length, 'no star'); const n = o.star.length / 50; assert.ok(n > 0.2 && n < 0.32, `the star is on ${n} s`); }
});
test('A slash on any moment the star is on takes the hand', () => { for (const speed of SPEEDS) for (const since of [1, 5, 9, 11]) { const o = fly(speed, { when: (t, far, n) => n === since }); assert.ok(o.log.includes('evade') && !o.hurt, `${speed} ${since}: ${o.log}`); } });
test('He swings the arm on the side she comes from, stretched all the way out, and with no side given the one with armor on', () => {
  for (const speed of SPEEDS) { for (const [curve, side] of [[-12, 'L'], [12, 'R']]) { const o = fly(speed, { x: 0, curve }); assert.equal(o.side, side, `${speed} ${curve}`); assert.ok(o.reach > 0.9, `${o.reach} of his arm`); } for (const [arm, side] of [['armL', 'L'], ['armR', 'R']]) assert.equal(fly(speed, { x: 0, worn: [arm] }).side, side); }
});
test('An armored arm can’t be stopped: it lands whenever she slashes, but a slash that meets it takes the armor off for next time', () => {
  for (const speed of SPEEDS) { let broke = 0; for (let late = 0.1; late < 0.8; late += 0.05) { const o = fly(speed, { worn: ['armL', 'armR', 'legL'], when: (t, far) => far <= late }); assert.ok(o.hurt && !o.killed, `${speed} ${late}: ${o.log}`); if (o.log.includes('armor')) { broke++; assert.ok(!o.t.armor['arm' + o.side]); } } assert.ok(broke >= 2, `${broke} at ${speed}`); }
});
test('Low down his legs are open, so a warrior with armored arms still goes down', () => { let n = 0; for (const speed of SPEEDS) for (const x of [-5, 5]) { const o = fly(speed, { x, y: 5, part: x < 0 ? 'calfR' : 'calfL', worn: ['armL', 'armR'], when: (t, far) => far <= 0.3 }); n += o.log.includes('knee') && !o.hurt; } assert.ok(n >= 7, `${n} of 8`); });
test('A dash up or to the side gets her clear while his arm is on its way, but not once it’s there', () => { for (const speed of SPEEDS) { assert.ok(!fly(speed, { dash: [0.32, V(0, 16, 0)] }).hurt, `up ${speed}`); assert.ok([-16, 16].some((v) => !fly(speed, { dash: [0.3, V(v, 0, 0)] }).hurt), `aside ${speed}`); assert.ok(fly(speed, { dash: [0.05, V(16, 0, 0)] }).hurt, `late ${speed}`); } });
