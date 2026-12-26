// The tutorial: one thing at a time on the main street, each done once you've really done it. No drawing here.
// `line` is a list of words and keys: a string is text, { key } is an action whose key the player can change.
import { V } from './math.js';
import { OBSTACLE } from './world.js';
import { walksTo } from './giant.js';
import { BURST } from './config.js';

const START = V(0, 1.03, 188), PLACES = [V(0, 0, 70), V(0, 0, 112), V(0, 0, 28)]; // the giant stands down the street with its back to you, and another takes a free place if you kill it early
export const DONE = 'Giants never stop coming, so score all you can. Fast, clean cuts score more, and so do kills with no hook. Cutting a leg first halves the score. Watch out for their hands and mouths, and burst away in time.';
const HOLD = 1, HOOKS = 2, APART = 8, COAST = 0.4, RUN = 0.35, LOST = 55, READ = 1.5, CHEER = 2.8, LINGER = 1.1, REST = 1.6; // `REST` outlasts the wait between bursts, so the next lesson's first try always counts
const k = (key, says) => ({ key, says }); // `says` is for a button that says something else in that lesson

// Why a double tap didn't become a burst.
export const SLIPS = {
  slow: 'Too slow. Tap twice, fast.',
  ground: 'You can only burst in the air. Jump or hook something first.',
  empty: 'Out of runes. Land, run on a wall or cut a giant.',
};

const hold = () => ({ start(t) { t.held = 0; }, tick(t, g) { t.held = g.player.hooks.some((h) => h.state === 'attached') ? t.held + t.dt : 0; if (t.held > HOLD) t.done(); } });
// One weak spot.
const slash = (part, killed) => ({
  start(t, g) { g.player.favor = part === 'eyes' ? ['eyes'] : ['calfL', 'calfR']; },
  tick(t, g, input, events) {
    if (events.some((e) => e.type === part)) { t.done(CHEER); return; }
    if (events.some((e) => e.type === 'kill')) t.tell(killed, 4);
  },
});
// Says what to do when it hasn't reached for you in a while: you're behind it, or behind a house.
const waiting = (t, g, time, words) => { t.quiet = t.giant.state === 'attack' || g.player.grabbed ? 0 : t.quiet + t.dt; if (t.quiet > time) { t.quiet = time - 5; t.tell(t.giant.pos.distanceTo(g.player.pos) > 12 ? `It can’t get to you there. ${g.player.hooked ? 'Let go of the hook, and get' : 'Get'} to a wide street near it.` : words, 4); } t.come(g); };
// Between walls too close together to swing.
const tight = (g) => { const at = g.player.pos.clone().setY(3), far = (a) => g.city.world.raycast(at, V(Math.cos(a), 0, Math.sin(a)), 20, OBSTACLE)?.dist ?? 20; return [0, 1, 2, 3].some((i) => far(i * Math.PI / 4) + far((i + 4) * Math.PI / 4) < 9); };
// Stuck to a wall by a hook, instead of running on it.
const hanging = (t, p) => { t.hung = p.hooked && !p.grounded && !p.wallRun && !p.skim && p.speed < 4 ? t.hung + t.dt : 0; if (t.hung > 1) t.tell(`${p.hooks.some((h) => h.state === 'attached' && h.target.y < 1.2) ? 'You hooked the ground' : 'You’re hanging, not running'}. Let go, then hook a wall well ahead of you and hold ${t.touch ? 'the up arrow' : 'the forward key'} as you fly in.`, 4); };

export const BUTTONS = { hook: 'Hook', jump: 'Up', burstDown: 'Down', slash: 'Slice' }; // what the on-screen buttons say
// `thumb` is how a lesson goes on a touch screen, where it's different.
export const STEPS = [
  { id: 'hook', held: { line: ['Drag to look at a house. When a green mark shows, hold', k('hook'), 'for a second to hook it.'] }, thumb: { line: ['Drag to look at a house. When a green mark shows, tap', k('hook'), 'to shoot a hook there.'] }, line: ['Look at a house until a green mark shows, then hold', k('hook'), 'for a second to hook it'], ...hold() },
  { id: 'air', held: { line: ['Let go of', k('hook'), 'and hook another house down the street before you land. The arrows steer you in the air.'] }, thumb: { line: ['Tap', k('hook'), 'again to hook another house down the street before you land. The arrows steer you in the air.'] }, line: ['Hook a house down the street, let go, and hook another before you land.', k('forward'), k('left'), k('back'), k('right'), 'steer you in the air.'], of: HOOKS, count: 'hooks',
    start(t) { t.count = 0; t.last = null; },
    tick(t, g, input, events) { // each hook has to land somewhere new
      if (g.player.grounded) { if (t.count) t.tell('You landed, and roofs count too. Start again.', 3); t.count = 0; t.last = null; }
      for (const e of events) if (e.type === 'attach') { if (e.giant) t.tell('That was the giant. Hook a house.', 3); else if (t.last && t.last.distanceTo(e.point) < APART) t.tell('Too close to your last hook. Hook a house further on.', 3); else { t.count++; t.last = e.point.clone(); t.tell(null); } }
      if (t.count >= HOOKS) { t.count = HOOKS; t.done(); }
    } },
  { id: 'stop', held: { line: ['Hold', k('hook'), 'to be reeled in, and let go in the air to fly on'], start(t) { t.on = false; }, tick(t, g) { const p = g.player; if (t.on && !p.hooked && !p.grounded) t.done(); t.on = p.hooked && !p.grounded; } }, thumb: { line: ['The hook reels you in until you slice. Tap', k('slash'), 'to let go.'], start(t) { t.on = false; }, tick(t, g, input, events) { if (events.some((e) => e.type === 'slash')) { if (t.on) t.done(); else t.tell('Hook a house first'); } t.on = g.player.hooked; } }, line: ['The hook reels you in by itself. Hold', k('stop'), 'to stop reeling and swing.'],
    start(t) { t.coast = t.still = 0; t.looked = -9; },
    tick(t, g, input) {
      const p = g.player; if (p.grounded && !p.hooked && t.now - t.looked > 1) { t.looked = t.now; if (tight(g)) t.tell('It’s too tight to swing here. Hook a roof, then get back to a wide street.', 2); }
      if (!t.stopped(input)) { t.still = 0; return; }
      if (!p.hooked) t.tell('Hook a house first'); else if (p.grounded) t.tell('Let it pull you off the ground first');
      else if (!p.perched && !p.wallRun && p.speed > 4) { t.still = 0; if ((t.coast += t.dt) > COAST) t.done(); }
      else if ((t.still += t.dt) > 0.6) t.tell('You’re hanging still. Hook a house ahead of you, and hold it while you’re flying.', 3);
    } },
  { id: 'wallrun', thumb: { line: ['Hook a wall well ahead of you and keep holding the up arrow as you reach it to run on it'] }, line: ['Hook a wall well ahead of you and keep holding', k('forward'), 'as you reach it to run on it'],
    start(t) { t.ran = t.hung = 0; },
    tick(t, g) {
      const p = g.player; if ((p.wallRun || p.skim) && g.time - t.since > READ && (t.ran += t.dt) > RUN) t.done(0.8);
      hanging(t, p);
    } }, // short, so you can be told to jump while you're still up there
  { id: 'walljump', thumb: { line: ['While you’re running on a wall, tap', k('jump', 'Jump'), 'to jump off it'] }, line: ['While you’re running on a wall, press', k('jump'), 'to jump off it'],
    start(t) { t.hung = 0; },
    tick(t, g, input, events) {
      if (events.some((e) => e.type === 'walljump')) { t.done(); return; }
      if (events.some((e) => e.type === 'burst' && e.key === 'up')) t.tell('That was a burst. Jump while your feet are still running on the wall.', 4); else hanging(t, g.player);
    } },
  { id: 'burst', tap: 'right', thumb: { line: ['In the air, tap the right arrow twice, fast, to burst right. The other arrows work the same way.'] }, line: ['In the air, tap', k('right'), 'twice, fast, to burst right.', k('forward'), k('left'), k('back'), 'work the same way.'],
    start(t) { t.taps = 0; t.tapAt = -9; t.slip = t.slipAt = null; t.tried = false; },
    tick(t, g, input, events) {
      const now = g.time, late = BURST.doubleTap + 0.01, p = g.player;
      if (events.some((e) => e.type === 'burst' && e.key === 'd')) { t.taps = 2; t.slip = null; t.done(REST); return; }
      if (t.slip === 'ground' && !p.grounded || t.slip === 'empty' && p.tank >= BURST.cost - 0.01 || t.slip === 'slow' && now - t.slipAt > 2) t.slip = null; // no longer true
      for (const tap of input.taps || []) if (tap === 'd') {
        t.tried = true; // until then the keys play the rhythm by themselves
        const gap = now - t.tapAt; t.tapAt = now; t.slipAt = null;
        if (gap > late) { t.taps = 1; t.slip = gap < 1 ? 'slow' : null; } // late, but it still counts as a first tap
        else { t.taps = 0; t.slip = p.grounded ? 'ground' : p.tank < BURST.cost - 0.01 ? 'empty' : null; }
      }
      if (t.slip) t.slipAt ??= now; else t.slipAt = null;
      if (t.taps === 1 && now - t.tapAt > late) t.taps = 0;
    } },
  { id: 'gas', thumb: { line: ['Tap', k('jump', 'Jump'), 'and then', k('jump'), 'to burst up in the air.', k('burstDown'), 'bursts down. Each burst uses a rune. Runes light up again on the ground or a wall. Cutting a giant lights one, and a kill lights all three.'] }, line: ['In the air, press', k('jump'), 'again to burst up, and', k('burstDown'), 'to burst down. Each burst uses a rune. Runes light up again on the ground or a wall. Cutting a giant lights one, and a kill lights all three.'], of: 2, count: 'bursts',
    start(t) { t.count = 0; t.last = null; },
    tick(t, g, input, events) { for (const e of events) if (e.type === 'burst' && e.key === 's' && t.touch) t.tell('That arrow goes back. Use the Down button'); else if (e.type === 'burst' && ['up', 'down'].includes(e.key) && e.key !== t.last && t.count < 2) { t.last = e.key; if (++t.count === 2) t.done(REST); } } },
  { id: 'dodge', giant: true, awake: true, line: ['A giant has seen you. Fly up to it, and burst away when it reaches for you.'],
    start(t) { t.dodged = false; t.quiet = 0; },
    tick(t, g, input, events) { // a burst while it reaches, and then its hand closes on air
      const G = t.giant; waiting(t, g, 10, 'Fly in front of it, over the street');
      const reaching = G.state === 'attack' && G.swingTime <= 0.67; if (events.some((e) => e.type === 'burst')) { if (reaching) t.dodged = true; else if (!t.dodged && G.pos.distanceTo(g.player.pos) < 20) t.tell('Too early. Wait until its hand comes at you, then burst.', 3); }
      if (g.player.grabbed) t.dodged = false; else if (t.dodged && !reaching) t.done();
      for (const e of events) if (e.type === 'escape') { if (!e.dropped) t.broke = true; t.tell(e.dropped ? 'It caught you. Burst as its hand comes.' : 'You broke free. Now burst as its hand comes.', 4); }
    } },
  { id: 'cuthand', giant: true, awake: true, line: ['You can also cut the hand. Stay in front of it, hold', k('slash'), 'and let go just before its hand reaches you.'], fact: 'That hand can’t grab for a while, but the other one can',
    start(t) { t.quiet = 0; },
    tick(t, g, input, events) {
      waiting(t, g, 8, g.player.hooked ? 'Let go of the hook, and get right in front of it' : 'Get right in front of it');
      if (events.some((e) => e.type === 'evade')) { t.done(CHEER); return; }
      for (const e of events) if (e.type === 'escape') { if (!e.dropped) t.broke = true; t.tell(e.dropped ? 'It caught you. Let go a little sooner.' : 'You broke free. Now cut its hand before it grabs you.', 4); }
    } },
  { id: 'hand', giant: true, awake: true, line: ['Let it catch you this once, then tap', k('slash'), 'fast to break free'], fact: 'Breaking free cuts that hand too',
    start(t) { t.quiet = 0; t.giant.clock.attack = Math.min(t.giant.clock.attack, 0.3); },
    tick(t, g, input, events) {
      waiting(t, g, 5, g.player.hooked ? 'Let go of the hook, and get right in front of it' : 'Get right in front of it');
      for (const e of events) if (e.type === 'evade' || e.type === 'sever') t.done(CHEER); else if (e.type === 'escape' && e.dropped) t.tell('In a real run, it would have eaten you. Tap faster.', 4);
    } },
  { id: 'legs', giant: true, line: ['Now it has lost you. Get behind its legs and hold', k('slash'), 'until your axes glow. Let go when the ring on a leg turns red.'], fact: 'It’s down on one knee for a few seconds', ...slash('knee', 'That killed it. Cut the back of a leg this time') },
  { id: 'eyes', giant: true, line: ['Now its eyes. Hook its head from the front, let the hook pull you in, and cut the same way.'], fact: 'It’s blind. In a real run it goes wild, so get clear.', ...slash('eyes', 'That killed it. Cut its eyes this time') },
  { id: 'neck', giant: true, line: ['Cut its neck to kill it. In front of its mouth you get bitten. Hook it, fly in holding', k('slash'), 'until your axes glow, and let go when the ring turns red.'], start() {}, tick(t, g, input, events) { for (const e of events) if (e.type === 'chip') t.tell('That wasn’t fully charged, so it only chipped. Hold until your axes glow to cut all the way through', 5); if (events.some((e) => e.type === 'kill')) t.done(2.4); } },
];

export class Tutorial {
  // `stopped(input)` says whether the player is holding off the reel, whatever the controls call it.
  constructor(game, { stopped = (i) => i.stop ?? !i.reel, dt = 1 / 50, touch = false, held = false } = {}) {
    this.touch = touch; this.steps = touch ? STEPS.map((s) => ({ ...s, ...s.thumb, ...(held && s.held) })) : STEPS; // `held`: on a touch screen, the hook stays only while a finger is on it
    this.stopped = stopped; this.dt = dt; this.index = 0; this.finished = this.skipped = false; this.ending = null;
    game.spawning = false; game.giants.length = 0; game.player.reset(START);
    // You can be caught, but it always lets go, and nothing kills you.
    game.die = () => {}; this.addGiant(game); this.enter(game);
  }
  get step() { return this.steps[this.index]; }
  get number() { return this.index + 1; }
  get total() { return STEPS.length; }
  get passed() { return this.ending !== null && !this.jumped; } // for the moment between doing it and the next lesson
  tell(words, time = 2) { this.note = words; this.noteEnd = this.now + time; }
  addGiant(g) {
    const clear = (p) => Math.min(g.player.pos.distanceTo(p), ...g.giants.map((t) => t.pos.distanceTo(p))), at = PLACES.find((p) => clear(p) > 25) || PLACES[0];
    this.giant = g.addGiant(at.clone(), 0); if (this.step.awake) this.wake(); else this.calm();
  }
  // It stands still, never notices you and never strikes, even with its eyes or a heel cut. Told who to forget, it turns its back on them first.
  calm(player = null) {
    const t = this.giant, away = player ? t.facing(player.pos) + Math.PI : 0, by = Math.atan2(Math.sin(away), Math.cos(away)); let left = Math.abs(by);
    t.alert = 0; t.path = null; t.tryBite = t.tryAttack = () => false; t.feel = () => {}; t.tickFlail = () => { t.speed = 0; if (t.blind <= 0) t.settle(); };
    t.roam = (p, others, dt) => { t.speed = 0; const turn = Math.min(left, 1.2 * dt); left -= turn; t.yaw += Math.sign(by) * turn; };
  }
  // It knows where you are and comes for you, with its hands only. Hang too high or too far and it still reaches, so there's always a hand to dodge.
  wake() {
    const t = this.giant; delete t.roam; delete t.tryAttack; t.notice = () => { t.alert = 100; };
    t.tryAttack = (p) => {
      if (Object.getPrototypeOf(t).tryAttack.call(t, p)) { if (['kick', 'stomp'].includes(t.attack.kind)) t.attack.kind = 'low'; return true; }
      const at = t.in(p.pos); if (t.clock.attack > 0 || t.state === 'kneel' || p.grabbed || p.evade || p.stun || at.z > -1 || Math.hypot(at.x, at.z) > 10) return false;
      t.attack = { kind: 'grab', side: at.x < 0 ? 'L' : 'R', aim: at, hit: false, kneeling: false }; t.go('attack'); t.emit('attack', { kind: 'grab' }); return true;
    };
  }
  enter(g) {
    this.since = this.now = g.time; this.ending = null; this.jumped = false; this.lost = 0; this.note = null; g.grip = 0; g.player.favor = null;
    g.dropAt = this.step.id === 'hand' ? 4.4 : 2.5; // long enough to tap your way out
    if (this.step.giant && this.giant.dead) this.addGiant(g); else if (this.step.awake) this.wake(); else if (this.step.id === 'legs') this.calm(g.player);
    if (this.step.giant && !g.player.grabbed && (this.giant.pos.distanceTo(g.player.pos) > LOST - 10 || !this.sees(g, this.giant.pos.x, this.giant.pos.z))) { this.bring(g); this.note = null; }
    this.step.start(this, g);
  }
  done(wait = LINGER) { if (this.ending === null) this.ending = this.now + wait; }
  skip() { if (this.ending === null) { this.skipped = this.jumped = true; this.done(0); } else this.ending = this.now; } // a skipped tutorial leaves the usual hints on

  // Lost it across town, or it's behind a house as its lesson starts? It turns up on a street near you, where you can see it if there's such a place, and the arrow points to it.
  find(g) {
    const p = g.player, G = this.giant; this.lost = G.dead || p.grabbed || G.pos.distanceTo(p.pos) < LOST ? 0 : this.lost + this.dt; if (this.lost > 4) this.bring(g);
  }
  // Hunting you, but standing still because it can't walk to where you are? If there's a street it could come from, it comes from there.
  come(g) {
    const p = g.player, G = this.giant; this.stood = p.grounded && !p.grabbed && G.state === 'idle' && G.speed < 0.3 && G.pos.distanceTo(p.pos) > 9 ? (this.stood || 0) + this.dt : 0; if (this.stood < 3) return; this.stood = 0;
    const from = g.city.nodes.filter((n) => { const d = Math.hypot(n.x - p.pos.x, n.z - p.pos.z); return d > 14 && d < LOST - 10 && walksTo(g.city.world, V(n.x, 0, n.z), V(p.pos.x, 0, p.pos.z)); }); if (from.length) this.bring(g, from);
  }
  sees(g, x, z) { return !g.city.world.blocked(g.player.pos, V(x, 12, z)); }
  bring(g, from = g.city.nodes) {
    const p = g.player, G = this.giant, look = p.input && p.input.look, off = (n) => Math.hypot(n.x - p.pos.x, n.z - p.pos.z), ahead = (n) => !look || (n.x - p.pos.x) * look.x + (n.z - p.pos.z) * look.z > 0;
    const cost = (n) => off(n) + (this.sees(g, n.x, n.z) ? 0 : 200) + (ahead(n) ? 0 : 50), near = from.filter((n) => off(n) > (from === g.city.nodes ? 22 : 14) && off(n) < LOST - 10).sort((a, b) => cost(a) - cost(b))[0]; this.lost = 0; if (!near) return;
    g.giants.splice(g.giants.indexOf(G), 1); this.giant = g.addGiant(V(near.x, 0, near.z), Math.atan2(near.x - p.pos.x, near.z - p.pos.z) + (this.step.awake ? 0 : Math.PI)); if (this.step.awake) this.wake(); else this.calm();
    this.tell('The giant has moved closer. Follow the arrow.', 4);
  }

  // Call after each game step, with that step's input and events.
  tick(g, input, events) {
    if (this.finished) return; this.now = g.time;
    if (this.giant.dead && this.ending === null && this.giant.deadFor > 2) this.addGiant(g);
    if (this.note && g.time > this.noteEnd) this.note = null;
    if (this.step.giant && this.ending === null) this.find(g);
    if (this.ending === null) this.step.tick(this, g, input, events);
    if (this.step.awake && this.ending === null) { for (const s of ['L', 'R']) if (this.giant.severed[s] !== 'held') this.giant.injured[s] = 0; g.grip = 0; } // both hands stay good for another try, and breaking out stays easy
    if (this.ending === null || g.time < this.ending) return;
    if (this.index === STEPS.length - 1) this.finished = true; else { this.index++; if (this.step.id === 'hand' && this.broke && !this.jumped) this.index++; this.enter(g); }
  }
}
