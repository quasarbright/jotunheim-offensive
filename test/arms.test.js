import test from 'node:test';
import assert from 'node:assert/strict';
import { THREE, V } from '../src/math.js';
import { RUNWALL } from '../src/config.js';
import { PlayerArt } from '../src/art/player.js';
import { tangles } from '../src/art/apart.js';
import { POSES, base, air, tick, inner, check, human } from './poses.js';

test('Arms never pass through the head or chest, or bend where a person’s can’t', () => {
  for (const [name, set] of Object.entries(POSES)) { const art = new PlayerArt(new THREE.Scene()), p = { ...base(), slashSide: 1 }; for (let i = 0; i < 20; i++) art.update(p, 1, 1 / 60); Object.assign(p, set); for (let i = 0; i < 150; i++) { tick(p); if (i === 60) p.slashSide = -1; if (i === 108) p.slashSide = 1; art.update(p, 1, 1 / 60); check(art, `${name} frame ${i}`); } }
});
test('Arms stay sound through a backflip and a jump off a side run', () => {
  for (const [name, start, move] of [['backflip', 'running up a wall', { flip: { t: 0, time: 0.7, n: V(0, 0, 1) } }], ['jump off the right', 'running along a wall on the right', { kick: { t: 0, time: 0.45, side: 1 } }], ['jump off the left', 'running along a wall on the left', { kick: { t: 0, time: 0.45, side: -1 } }]]) {
    const art = new PlayerArt(new THREE.Scene()), p = { ...base(), ...POSES[start] }; for (let i = 0; i < 60; i++) { tick(p); art.update(p, 1, 1 / 60); }
    Object.assign(p, { wall: 0, wallRun: null }, move); for (let i = 0; i < 80; i++) { for (const k of ['flip', 'kick']) if (p[k] && (p[k].t += 1 / 60) >= p[k].time) p[k] = null; tick(p); art.update(p, 1, 1 / 60); check(art, `${name} frame ${i}`); }
  }
});
test('Running on a wall keeps hands, feet and hatchets out of it', () => {
  for (const [name, to] of [['running along a wall on the right', V(1, 0, 0)], ['running along a wall on the left', V(-1, 0, 0)], ['running up a wall', V(0, 0, -1)]]) {
    const art = new PlayerArt(new THREE.Scene()), p = { ...base(), ...POSES[name] }, v = V(); for (let i = 0; i < 120; i++) { tick(p); art.update(p, 1, 1 / 60); if (i < 30) continue; art.group.updateMatrixWorld(true);
      for (const n of ['wristL', 'wristR', 'ankleL', 'ankleR']) { art.group.localToWorld(v.copy(art.joints[n])); assert.ok(v.dot(to) < RUNWALL.gap, `${name} frame ${i}: ${n} ${v.dot(to).toFixed(2)}`); }
      art.blades.forEach((b, k) => { for (let u = 0; u <= 1; u += 0.1) { b.localToWorld(v.set(0, 0, -u)); assert.ok(v.dot(to) < RUNWALL.gap, `${name} frame ${i}: hatchet ${k} ${v.dot(to).toFixed(2)}`); } }); }
  }
});
test('The cut is clean all the way through, from either side, in the air and on the ground', () => {
  for (const slashSide of [1, -1]) for (const [where, set] of [['air', air], ['standing', {}], ['running', { runSpeed: 10 }]]) {
    const art = new PlayerArt(new THREE.Scene()), p = { ...base(), ...set, slashSide, ...(where === 'air' ? { primed: true } : { heldSlash: true }) }, name = `${where}, side ${slashSide}`; for (let i = 0; i < 60; i++) art.update(p, 1, 1 / 60);
    p.primed = p.heldSlash = false; if (where === 'air') p.attacking = true; for (p.slash = 0; p.slash < 0.28; p.slash += 1 / 60) { art.update(p, 1, 1 / 60); check(art, `${name}: cut at ${p.slash.toFixed(2)}`); }
    p.attacking = false; for (let i = 0; i < 60; i++) { art.update(p, 1, 1 / 60); check(art, `${name}: after the cut ${i}`); }
  }
});
test('The cut is sideways, and the left one mirrors the right one', () => {
  const tips = [1, -1].map((slashSide) => { const art = new PlayerArt(new THREE.Scene()), p = { ...base(), ...air, primed: true, slashSide }, out = []; for (let i = 0; i < 90; i++) art.update(p, 1, 1 / 60); p.primed = false; p.attacking = true; for (p.slash = 0; p.slash < 0.2; p.slash += 1 / 60) { art.update(p, 1, 1 / 60); out.push(art.tips.map((t) => t.clone())); } return out; });
  tips[0].forEach(([l, r], i) => { const [L, R] = tips[1][i]; assert.ok(Math.abs(l.x + R.x) < 0.02 && Math.abs(l.y - R.y) < 0.02 && Math.abs(r.z - L.z) < 0.02, `frame ${i} isn't mirrored`); });
  for (const k of [0, 1]) { const xs = tips[0].map((t) => t[k].x), ys = tips[0].map((t) => t[k].y); assert.ok(xs[0] > 0.2 && xs[xs.length - 1] < -0.2, `blade ${k} goes ${xs[0].toFixed(2)} to ${xs[xs.length - 1].toFixed(2)}`); assert.ok(Math.max(...ys) - Math.min(...ys) < 1.2, `blade ${k} rises ${(Math.max(...ys) - Math.min(...ys)).toFixed(2)}`); }
});
test('The arms swing out wide in the cut, instead of folding up under the chin', () => {
  for (const slashSide of [1, -1]) for (const set of [air, {}]) { const art = new PlayerArt(new THREE.Scene()), p = { ...base(), ...set, slashSide, primed: set === air, heldSlash: true }; for (let i = 0; i < 60; i++) art.update(p, 1, 1 / 60); p.primed = p.heldSlash = false; p.attacking = set === air;
    for (let i = 0; i < 7; i++) { p.slash = i / 60; art.update(p, 1, 1 / 60); if (i < 2) continue; for (const s of ['L', 'R']) { const j = art.joints, reach = j['wrist' + s].distanceTo(j['shoulder' + s]); assert.ok(reach > 0.36, `side ${slashSide}, frame ${i}, ${s} hand is only ${reach.toFixed(2)} from the shoulder`); } } }
});
test('Changing sides never puts a blade through the head or snaps a wrist back', () => {
  for (const set of [{ ...air, primed: true }, { heldSlash: true }, { heldSlash: true, runSpeed: 10 }]) for (const first of [1, -1]) { const art = new PlayerArt(new THREE.Scene()), p = { ...base(), ...set, slashSide: first }; for (let i = 0; i < 110; i++) { if (i === 50) p.slashSide = -first; if (i === 56) p.slashSide = first; if (i === 80) p.slashSide = -first; art.update(p, 1, 1 / 60); if (i < 20) continue; const j = art.joints, skull = j.neck.clone().lerp(j.headTop, 0.53);
    ['L', 'R'].forEach((s, k) => { const d = art.pose['blade' + s].clone().normalize(), g = art.blades[k].position; for (let u = 0.1; u < 1; u += 0.04) assert.ok(g.clone().addScaledVector(d, u).distanceTo(skull) > 0.14, `frame ${i}: blade ${s} in the head`); const bend = j['wrist' + s].clone().sub(j['elbow' + s]).angleTo(d); assert.ok(bend < 1.75, `frame ${i}: wrist ${s} bent ${bend.toFixed(2)}`); }); } }
});

const grounded = ['standing', 'running', 'crouching', 'soft landing', 'hard landing', 'wound up standing', 'wound up running'];
test('On the ground a foot stays near the ground, and no foot goes above the hips', () => {
  for (const name of grounded) { const art = new PlayerArt(new THREE.Scene()), p = { ...base(), ...POSES[name] }; for (let i = 0; i < 120; i++) { tick(p); art.update(p, 1, 1 / 60); if (i < 30) continue; const j = art.joints, low = Math.min(j.ankleL.y, j.ankleR.y); for (const s of ['L', 'R']) assert.ok(j['ankle' + s].y < j['hip' + s].y - 0.15, `${name}: foot ${s} at ${j['ankle' + s].y.toFixed(2)}`); assert.ok(low < -0.6, `${name}: both feet up at ${low.toFixed(2)}`); } }
});
// Mike: "the slice should always go forward, never backward towards the camera."
test('Once it starts, a cut stays in front of the chest until the arms are back at rest', () => {
  for (const slashSide of [1, -1]) for (const [where, set] of [['air', air], ['standing', {}], ['running', { runSpeed: 10 }]]) { const art = new PlayerArt(new THREE.Scene()), p = { ...base(), ...set, slashSide, primed: true }; for (let i = 0; i < 60; i++) art.update(p, 1, 1 / 60); p.primed = false; p.attacking = true; p.slash = 0;
    for (let i = 0; i < 60; i++) { art.update(p, 1, 1 / 60); if (p.attacking && (p.slash += 1 / 60) > 0.32) p.attacking = false; if (i < 2) continue; art.tips.forEach((tip, k) => assert.ok(tip.z < art.joints.chest.z + 0.02, `${where}, side ${slashSide}, frame ${i}: axe ${k} is ${(tip.z - art.joints.chest.z).toFixed(2)} behind the chest`)); } }
});

// Every direction a slice can take: sideways, slanted, and the X cuts straight down and up, aimed level, up and down.
const SLICES = [-90, -68, -52, -35, -15, 0, 15, 35, 52, 68, 90].flatMap((tilt) => [-50, -25, 0, 25, 50].map((pitch) => ({ tilt, pitch }))), rad = Math.PI / 180;
const slicing = ({ tilt, pitch }, slashSide = 1, set = air) => ({ ...base(), ...set, slashSide, slice: { side: slashSide, tilt: tilt * rad * (set.grounded === false ? 1 : 0.4), pitch: pitch * rad, yaw: 0 }, primed: true });
const skullOf = (art) => art.joints.neck.clone().lerp(art.joints.headTop, 0.53), nearHead = (art, k) => { const d = V(0, 0, -1).applyQuaternion(art.blades[k].quaternion); let near = 9; for (let u = 0.1; u < 1; u += 0.04) near = Math.min(near, art.blades[k].position.clone().addScaledVector(d, u).distanceTo(skullOf(art))); return near; };
test('A slice in any direction keeps the arms sound, the axes out of the head, and goes forward', () => {
  for (const slashSide of [1, -1]) for (const [where, set] of [['air', air], ['standing', { grounded: true }]]) for (const s of SLICES) { const art = new PlayerArt(new THREE.Scene()), p = slicing(s, slashSide, set), name = `${where}, side ${slashSide}, tilt ${s.tilt}, pitch ${s.pitch}`;
    for (let i = 0; i < 40; i++) art.update(p, 1, 1 / 60); check(art, name); for (const k of [0, 1]) assert.ok(nearHead(art, k) > 0.13, `${name}: wound up, axe ${k} ${nearHead(art, k).toFixed(2)} from the head`); p.primed = false; p.attacking = true; p.slash = 0;
    for (let i = 0; i < 40; i++) { art.update(p, 1, 1 / 60); check(art, `${name}, frame ${i}`); if (p.attacking && (p.slash += 1 / 60) > 0.32) p.attacking = false; if (i < 2) continue; art.tips.forEach((tip, k) => { assert.ok(tip.z < art.joints.chest.z + 0.02, `${name}, frame ${i}: axe ${k} is ${(tip.z - art.joints.chest.z).toFixed(2)} behind the chest`); assert.ok(nearHead(art, k) > 0.13, `${name}, frame ${i}: axe ${k} ${nearHead(art, k).toFixed(2)} from the head`); }); } }
});
test('The blades travel the way the slice tilts, with the sharp side first', () => {
  for (const slashSide of [1, -1]) for (const tilt of [-90, -45, 0, 45, 90]) { const art = new PlayerArt(new THREE.Scene()), p = slicing({ tilt, pitch: 0 }, slashSide); for (let i = 0; i < 40; i++) art.update(p, 1, 1 / 60); p.primed = false; p.attacking = true; p.slash = 0; const go = V(), at = [];
    for (let i = 0; i < 7; i++) { art.update(p, 1, 1 / 60); p.slash += 1 / 60; at.push(art.tips.map((t) => t.clone())); if (i === 2) art.blades.forEach((b, k) => { const edge = V(0, -1, 0).applyQuaternion(b.quaternion), way = art.tips[k].clone().sub(at[1][k]).normalize(); assert.ok(edge.dot(way) > 0.6, `tilt ${tilt}, side ${slashSide}: axe ${k} leads with its edge by ${edge.dot(way).toFixed(2)}`); }); }
    for (const k of [0, 1]) go.add(at[6][k]).sub(at[1][k]); go.setZ(0).normalize(); assert.ok(go.dot(V(-slashSide * Math.cos(tilt * rad), Math.sin(tilt * rad), 0)) > 0.8, `tilt ${tilt}, side ${slashSide}: went ${go.toArray().map((n) => n.toFixed(2))}`); }
});
test('Held through a loop from diving to climbing and back, the wind-up moves without a jump', () => {
  for (const slashSide of [1, -1]) { const art = new PlayerArt(new THREE.Scene()), p = slicing({ tilt: -90, pitch: 0 }, slashSide); let last = null; for (let i = 0; i < 260; i++) { p.slice.tilt = -Math.cos(Math.max(0, i - 40) / 35) * Math.PI / 2; art.update(p, 1, 1 / 60); check(art, `side ${slashSide}, frame ${i}`, 0.045); if (i < 40) continue; if (last) art.tips.forEach((t, k) => assert.ok(t.distanceTo(last[k]) < 0.5, `side ${slashSide}, frame ${i}: axe ${k} jumped ${t.distanceTo(last[k]).toFixed(2)}`)); last = art.tips.map((t) => t.clone()); for (const k of [0, 1]) assert.ok(nearHead(art, k) > 0.12, `side ${slashSide}, frame ${i}: axe ${k} in the head`); } }
});

test('Every pose is one a person could hold, and so is every moment between poses', () => {
  for (const [name, set] of Object.entries(POSES)) for (const from of ['standing', 'falling', 'wound up']) { const art = new PlayerArt(new THREE.Scene()), p = { ...base(), ...POSES[from], slashSide: 1 }; for (let i = 0; i < 30; i++) { tick(p); art.update(p, 1, 1 / 60); } for (const k in POSES[from]) if (!(k in base())) delete p[k]; Object.assign(p, base(), set, { time: p.time }); for (let i = 0; i < 70; i++) { tick(p); art.update(p, 1, 1 / 60); human(art, `${from} to ${name}, frame ${i}`); } }
});
test('Every slant of a slice is wound up and swung the way a person would', () => {
  for (const slashSide of [1, -1]) for (let tilt = -90; tilt <= 90; tilt += 6) for (const pitch of [-50, -25, 0, 25, 50]) { const art = new PlayerArt(new THREE.Scene()), p = slicing({ tilt, pitch }, slashSide), name = `side ${slashSide}, tilt ${tilt}, pitch ${pitch}`; p.primed = false; for (let i = 0; i < 20; i++) art.update(p, 1, 1 / 60); p.primed = true;
    for (let i = 0; i < 40; i++) { art.update(p, 1, 1 / 60); human(art, `${name}, winding up ${i}`); } p.primed = false; p.attacking = true; p.slash = 0; for (let i = 0; i < 50; i++) { art.update(p, 1, 1 / 60); human(art, `${name}, frame ${i}`); if (p.attacking && (p.slash += 1 / 60) > 0.32) p.attacking = false; } }
});
// Mike, of the overhead X: "You wind up by moving your arms up, right, out, and then rotating everything to the back of your head. And then your axes are crossed ... your arms to be uncrossed during the swing, and then they cross on the way down."
// Of the rising X: "you want everything to be so your right palm is forward and to the right."
const wound = (set, slashSide = 1) => { const art = new PlayerArt(new THREE.Scene()), p = slicing(set, slashSide); for (let i = 0; i < 60; i++) art.update(p, 1, 1 / 60); return [art, p]; };
const swing = (art, p, each) => { p.primed = false; p.attacking = true; for (p.slash = 0; p.slash < 0.3; p.slash += 1 / 120) { art.update(p, 1, 1 / 120); each(p.slash); } };
test('Straight down, only the axes cross behind the head, and the arms cross on the way down', () => {
  for (const pitch of [-50, 0, 50]) { const [art, p] = wound({ tilt: -90, pitch }), at = (n) => inner(art, art.joints[n]); for (const [k, s] of [[-1, 'L'], [1, 'R']]) { const e = at('elbow' + s), w = at('wrist' + s), tip = inner(art, art.tips[k < 0 ? 0 : 1]); assert.ok(w.x * k > 0.2 && e.x * k > 0.25, `${s} arm isn't on its own side: ${w.x.toFixed(2)}`); assert.ok(w.y > 0.68 && w.z > e.z + 0.1, `${s} hand isn't up and back: ${w.toArray()}`); assert.ok(tip.x * k < -0.1 && tip.z > 0.45 && tip.y < w.y, `${s} axe isn't across behind the head: ${tip.toArray()}`); }
    let level = null; swing(art, p, () => { const j = art.joints; if (j.wristR.x < j.wristL.x && level === null) level = j.wristR.y; }); assert.ok(level !== null && level < 0.45, `the arms cross at ${level}`); }
});
test('Straight up, the arms reel back low with the palms forward and out, and cross on the way up', () => {
  const [art, p] = wound({ tilt: 90, pitch: 0 }), j = art.joints; for (const [k, s] of [[-1, 'L'], [1, 'R']]) { const fore = j['wrist' + s].clone().sub(j['elbow' + s]).normalize(), palm = j['thumb' + s].clone().cross(fore).multiplyScalar(k), w = inner(art, j['wrist' + s]); assert.ok(palm.z < -0.3 && palm.x * k > 0.2, `${s} palm faces ${palm.toArray().map((n) => n.toFixed(2))}`); assert.ok(w.y < 0.4 && w.z > 0.1 && w.x * k > 0.25, `${s} hand at ${w.toArray()}`); }
  let level = null; swing(art, p, () => { if (art.joints.wristR.x < art.joints.wristL.x && level === null) level = art.joints.wristR.y; }); assert.ok(level !== null && level > 0, `the arms cross at ${level}`);
});
// Mike, of the swoop: "Your right arm and right axe should be to the right of the left arm and left axe. And your forearms should be roughly coinciding in the plane of the slice."
test('On a slant both arms and axes lie in the plane of the slice, the right ones to the right', () => {
  for (const side of [1, -1]) for (const tilt of [-60, -50, -40, 40, 50, 60]) { const [art] = wound({ tilt, pitch: 0 }, side), j = art.joints, n = V(Math.sin(tilt * rad) * side, Math.cos(tilt * rad), 0), say = `side ${side}, tilt ${tilt}`, off = (a, b) => Math.asin(Math.abs(b.clone().sub(a).normalize().dot(n))) / rad;
    assert.ok(j.wristR.x > j.wristL.x + 0.05, `${say}: hands ${j.wristR.x.toFixed(2)} and ${j.wristL.x.toFixed(2)}`); assert.ok(art.tips[1].x > art.tips[0].x, `${say}: axes ${art.tips[1].x.toFixed(2)} and ${art.tips[0].x.toFixed(2)}`);
    for (const [k, s] of [[0, 'L'], [1, 'R']]) { assert.ok(off(j['grip' + s], art.tips[k]) < 28, `${say}: the ${s} axe is ${off(j['grip' + s], art.tips[k]).toFixed(0)} degrees out of the plane`); assert.ok(off(j['elbow' + s], j['wrist' + s]) < 45, `${say}: the ${s} forearm is ${off(j['elbow' + s], j['wrist' + s]).toFixed(0)} degrees out of the plane`); } }
});
// Mike: "Generally, when you're about to do a slice, the axe should face in the direction that it's about to rotate into."
const hang = () => [{ state: 'attached', target: V(12, 18, -12) }]; // her one hook, on the right arm, so only the left ever cuts alone
const every = (each) => { for (const side of [1, -1]) for (const free of [null, 0]) { for (let tilt = -90; tilt <= 90; tilt += 15) for (const pitch of [-25, 0, 25]) each({ ...slicing({ tilt, pitch }, side), height: 20 }, free, `side ${side}, ${free === null ? 'both hands' : 'LR'[free] + ' hand'}, tilt ${tilt}, pitch ${pitch}`);
  for (const cross of [0, 1]) for (const tilt of [-20, 0]) each({ ...base(), sliding: true, slide: 'front', runSpeed: 24, speed: 24, vel: V(0, 0, -24), slashSide: side, slice: { side, tilt: tilt * rad, pitch: 0, yaw: 0, cross }, primed: true }, free, `side ${side}, ${free === null ? 'both hands' : 'LR'[free] + ' hand'}, slide, cross ${cross}, tilt ${tilt}`); } };
const play = (p, free, each) => { const art = new PlayerArt(new THREE.Scene()); if (free !== null) { p.hooks = hang(); p.hooked = true; } p.primed = false; for (let i = 0; i < 30; i++) { p.time += 1 / 120; art.update(p, 1, 1 / 120); } p.primed = true; for (let i = 0; i < 70; i++) { p.time += 1 / 120; art.update(p, 1, 1 / 120); each(art, 'wind-up', i); } p.primed = false; p.attacking = true; p.slash = 0; p.cutHands = [free !== 1, free !== 0]; for (let i = 0; i < 70; i++) { const dt = i < 4 ? 1 / 480 : 1 / 120; p.time += dt; art.update(p, 1, dt); each(art, 'cut', i); if (p.attacking && (p.slash += dt) > 0.32) p.attacking = false; } }; // finer at the very start, where it turns fastest
test('The sharp side leads in every slice, from the moment before it starts', () => {
  every((p, free, say) => { const seen = []; play(p, free, (art, part, i) => { if (part === 'wind-up' && i === 69 || part === 'cut' && i < 10) seen.push([0, 1].map((k) => ({ tip: art.tips[k].clone(), edge: V(0, -1, 0).applyQuaternion(art.blades[k].quaternion).applyQuaternion(art.group.quaternion), haft: V(0, 0, -1).applyQuaternion(art.blades[k].quaternion).applyQuaternion(art.group.quaternion) }))); });
    for (const k of free === null ? [0, 1] : [free]) for (const [a, b] of [[0, 3], [3, 5], [5, 7]]) { const { tip, edge, haft } = seen[a][k], go = seen[b][k].tip.clone().sub(tip); go.addScaledVector(haft, -go.dot(haft)); if (go.length() < 0.03) continue; const lead = edge.dot(go.normalize()); assert.ok(lead > 0.7, `${say}: the ${'LR'[k]} axe leads with its edge by ${lead.toFixed(2)}, step ${a}`); } });
});
// Mike: "make sure shit can't pass through itself."
test('In every slice, arms and axes never pass through each other or through her', () => {
  every((p, free, say) => play(p, free, (art, part, i) => { for (const t of tangles(art.joints, art.blades.map((b, k) => (art.ropes[k].on ? null : b)))) { assert.ok(t.deep < 0.03, `${say}, ${part} ${i}: ${t.a} is ${t.deep.toFixed(3)} into ${t.b}`); } }));
});
test('Every wind-up is far from the way the axes hang when you just fly', () => { // Mike, of the rising X: "it looks a little bit too similar to the idle animation"
  for (const hooked of [false, true]) for (let tilt = -90; tilt <= 90; tilt += 10) { const make = (primed) => { const art = new PlayerArt(new THREE.Scene()), p = { ...slicing({ tilt, pitch: 0 }), hooked, primed }; for (let i = 0; i < 60; i++) art.update(p, 1, 1 / 60); return art; }, a = make(true), b = make(false), moved = [0, 1].map((k) => a.tips[k].distanceTo(b.tips[k])); assert.ok(Math.min(...moved) > 0.8 && Math.max(...moved) > 1.2, `tilt ${tilt}: the axes moved ${moved.map((n) => n.toFixed(2))}`); }
});

// Knee slides: a cross slice for what's ahead, a side slice for what's beside you, and anything between while one turns into the other.
const WAYS = [V(0, 0, -24), V(0, 0, 24), V(24, 0, 0), V(-24, 0, 0), V(17, 0, 17)]; // she can slide any way, whichever way she faces
const SLIDES = [0, 0.3, 0.6, 1].flatMap((cross) => [-0.47, -0.2, 0, 0.16].flatMap((tilt) => [-50, 0, 50].flatMap((pitch) => [1, -1].map((side) => ({ cross, tilt, pitch: pitch * rad, side }))))).concat(WAYS.slice(1).flatMap((go) => [0, 1].flatMap((cross) => [-0.47, 0].flatMap((tilt) => [1, -1].map((side) => ({ cross, tilt, pitch: 0, side, go }))))));
const slideSlice = (s, each) => { const art = new PlayerArt(new THREE.Scene()), p = { ...base(), sliding: true, slide: 'front', runSpeed: 24, speed: 24, vel: (s.go || WAYS[0]).clone(), slashSide: s.side, slice: { ...s, yaw: 0 } }; for (let i = 0; i < 40; i++) art.update(p, 1, 1 / 60); const legs = ['ankleL', 'ankleR', 'kneeL', 'kneeR'].map((n) => art.joints[n].clone()), lean = art.pose.pitch; p.primed = true;
  for (let i = 0; i < 110; i++) { if (i === 45) { p.primed = false; p.attacking = true; p.slash = 0; } art.update(p, 1, 1 / 60); each(art, i, legs, lean); if (p.attacking && (p.slash += 1 / 60) > 0.32) p.attacking = false; } };
test('In a slide every slice is one a person could make, and the axes and hands never touch the ground', () => {
  for (const s of SLIDES) { let last = null; slideSlice(s, (art, i) => { const name = `cross ${s.cross}, tilt ${s.tilt}, pitch ${s.pitch.toFixed(1)}, side ${s.side}, frame ${i}, sliding ${(s.go || WAYS[0]).toArray()}`; human(art, name); check(art, name, 0.045); art.group.updateMatrixWorld(true); const v = V(), tips = art.tips.map((t) => t.clone()); if (i > 62 && last) tips.forEach((t, k) => assert.ok(t.distanceTo(last[k]) < 0.45, `${name}: axe ${k} jumped ${t.distanceTo(last[k]).toFixed(2)} on its way back`)); last = tips; for (const k of [0, 1]) { assert.ok(nearHead(art, k) > 0.12, `${name}: axe ${k} in the head`); for (const [y, z] of [[0, -1], [-0.235, -0.98], [-0.235, -0.585]]) { art.blades[k].localToWorld(v.set(0, y, z)); assert.ok(v.y > -1.03, `${name}: axe ${k} is ${(-1.03 - v.y).toFixed(2)} into the ground`); } } }); }
});
test('She slides on both knees with the shins on the ground, any way she goes, and leans away from it', () => {
  for (const go of WAYS) slideSlice({ cross: 1, tilt: 0, pitch: 0, side: 1, go }, (art, i) => { const j = art.joints, name = `sliding ${go.toArray()}, frame ${i}`; for (const s of ['L', 'R']) for (const n of ['knee', 'ankle']) assert.ok(j[n + s].y > -1.0 && j[n + s].y < -0.86, `${name}: ${n}${s} at ${j[n + s].y.toFixed(2)}`); if (i === 0) { const lean = j.chest.clone().sub(j.pelvis); assert.ok(lean.dot(go) < -1, `${name}: leans ${lean.toArray().map((n) => n.toFixed(2))}`); } });
});
test('A slice in a slide keeps the legs where they were', () => { for (const s of SLIDES) slideSlice(s, (art, i, legs) => { if (i < 95) ['ankleL', 'ankleR', 'kneeL', 'kneeR'].forEach((n, k) => assert.ok(art.joints[n].distanceTo(legs[k]) < 0.3, `cross ${s.cross}, side ${s.side}, frame ${i}: ${n} moved ${art.joints[n].distanceTo(legs[k]).toFixed(2)}`)); }); });
test('The cross slice sends each axe to the other side, over the other', () => { slideSlice({ cross: 1, tilt: 0, pitch: 0, side: 1 }, (art, i) => { const [l, r] = art.tips; if (i === 44) assert.ok(l.x < -0.8 && r.x > 0.8 && Math.min(l.z, r.z) > 0, 'wound up wide open and back'); if (i === 58) assert.ok(l.x > 0.7 && r.x < -0.7, `${l.x} ${r.x}`); }); });
test('When a target ahead turns into one beside you, the axes go round in front, clear of the neck', () => {
  for (const side of [1, -1]) for (const to of [0, 1]) { const art = new PlayerArt(new THREE.Scene()), slice = { side, tilt: 0, pitch: 0, yaw: 0, cross: 1 - to }, p = { ...base(), sliding: true, slide: 'front', runSpeed: 24, speed: 24, vel: V(0, 0, -24), slashSide: side, primed: true, slice }; let last = null;
    for (let i = 0; i < 100; i++) { if (i > 40) slice.cross += (to - slice.cross) * 0.085; art.update(p, 1, 1 / 60); if (i < 40) continue; human(art, `side ${side}, to ${to}, frame ${i}`); art.blades.forEach((b, k) => { const d = V(0, 0, -1).applyQuaternion(b.quaternion); for (let u = 0; u < 1; u += 0.05) assert.ok(b.position.clone().addScaledVector(d, u).distanceTo(art.joints.neck) > 0.24, `side ${side}, to ${to}, frame ${i}: axe ${k} at the neck`); if (last) assert.ok(art.tips[k].distanceTo(last[k]) < 0.45, `side ${side}, to ${to}, frame ${i}: axe ${k} jumped ${art.tips[k].distanceTo(last[k]).toFixed(2)}`); }); last = art.tips.map((t) => t.clone()); } }
});

test('She can run any way on a wall, turning all the way round, with nothing in it and no jump', () => {
  const n = V(0, 0, 1), art = new PlayerArt(new THREE.Scene()), p = { ...base(), ...POSES['running up a wall'], wallNormal: n }, v = V(); let was = null;
  for (let i = 0; i < 400; i++) { const a = i < 40 ? 0 : (i - 40) / 45, way = V(Math.cos(a), Math.sin(a), 0); p.wallRun = { ...p.wallRun, kind: Math.abs(way.x) > 0.5 ? 'side' : 'up', way, steps: 0.5 + i * 0.06 }; tick(p); art.update(p, 1, 1 / 60); if (i < 30) continue; art.group.updateMatrixWorld(true); const say = `${Math.round(a * 57.3)} degrees`;
    for (const k of ['wristL', 'wristR', 'ankleL', 'ankleR', 'headTop']) { art.group.localToWorld(v.copy(art.joints[k])); assert.ok(-v.z < RUNWALL.gap + 0.02, `${say}: ${k} ${(-v.z).toFixed(2)}`); }
    art.blades.forEach((b, k) => { for (let u = 0; u <= 1; u += 0.1) { b.localToWorld(v.set(0, 0, -u)); assert.ok(-v.z < RUNWALL.gap + 0.02, `${say}: axe ${k} ${(-v.z).toFixed(2)}`); } });
    const q = art.group.quaternion.clone(); if (was) assert.ok(q.angleTo(was) < 0.16, `${say}: her body jumps by ${q.angleTo(was).toFixed(2)}`); was = q; }
});
// Mike: "your non wall elbow jerks back and forth when wallrunning". It flipped to the other side of the arm every step.
test('Running along a wall, the free elbow never snaps from one side of the arm to the other', () => {
  for (const name of ['running along a wall on the right', 'running along a wall on the left']) {
    const art = new PlayerArt(new THREE.Scene()), p = { ...base(), ...POSES[name] }, far = name.endsWith('right') ? 'L' : 'R'; let was = null, most = 0;
    for (let i = 0; i < 160; i++) { tick(p); art.update(p, 1, 1 / 60); const at = art.joints['elbow' + far].clone().sub(art.joints['shoulder' + far]); if (was && i > 40) most = Math.max(most, at.distanceTo(was) * 60); was = at; }
    assert.ok(most < 4, `${name}: ${most.toFixed(1)} m/s`);
  }
});
// The boards and logs stand out from the wall, up to 0.32, so clear of the wall itself isn't enough: the handle sank into them and the blade seemed to float.
test('Running along a wall, the near hand and axe stay clear of the boards that stand out from it', () => {
  for (const [name, to, hand, axe] of [['running along a wall on the right', V(1, 0, 0), 'wristR', 1], ['running along a wall on the left', V(-1, 0, 0), 'wristL', 0]]) {
    const art = new PlayerArt(new THREE.Scene()), p = { ...base(), ...POSES[name] }, v = V(); for (let i = 0; i < 120; i++) { tick(p); art.update(p, 1, 1 / 60); if (i < 30) continue; art.group.updateMatrixWorld(true);
      art.group.localToWorld(v.copy(art.joints[hand])); assert.ok(v.dot(to) < 0.32, `${name} frame ${i}: hand ${v.dot(to).toFixed(2)}`); for (let u = 0; u <= 0.9; u += 0.1) { art.blades[axe].localToWorld(v.set(0, 0, -u)); assert.ok(v.dot(to) < 0.32, `${name} frame ${i}: axe ${v.dot(to).toFixed(2)}`); } }
  }
});
