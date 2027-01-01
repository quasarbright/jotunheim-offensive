// Every number that decides how the game feels. The values come from the reference game
// (docs/reference.md lists them side by side). Units are meters, seconds and degrees.

export const TICK = 1 / 50;          // physics step
export const FRAME = 60;             // frame rate assumed for the reference's per-frame rules
export const GRAVITY = 13;

export const SPEED = {
  run: 10, idleJump: 7, runJump: 8,
  reelGravBrake: 15, // downward pull while hooked and not reeling
};

export const LIMIT = {
  horizontal: 90, vertical: 90, freeGas: 25, // nothing takes you past these (m/s), but for a burst's surge
  reel: 60, // where the hook's pull and the keys run out, as Mike likes it. It isn't a cap: speed from elsewhere stays
  hookRange: 70, burstCooldown: 0.25, takeOffHeight: 1,
};

export const REEL_CURVE = { max: 45, quadratic: 3, linear: 0.25 };

// How a hook reels her in. `pull` multiplies the acceleration curve, `sink` is the downward pull, and `keep` is the sideways speed she keeps
// each step (level, and up or down), which is what makes a swing. In the town it pulls as one hook did when she had two, and a tenth harder.
// In a giant it pulls as hard as those two did together, straight to it.
export const PULL = { world: { pull: 2.97, sink: 6, keep: [0.97, 0.97] }, giant: { pull: 3.15, sink: 4, keep: [0.92, 0.925] } };
// Touching a giant's body: you keep this share of your speed as you glance off it. Straighter in than `straight` (45 degrees) you lose half, unless you're cutting it: from readying the slash to `after` seconds past it, or this `near` (m) the neck.
export const BUMP = { keep: 0.97, straight: 0.7, after: 0.5, near: 6, dead: 0.8, broken: 0.22 };
// Swinging past a hook in the town: the angles off the hook (degrees) between which the rope goes taut and starts to turn her, the time on the reel (s) over which that looseness winds in, so you still get to the hook, and how much it tightens then (1/s), the nearest it counts as (m), and the angle where she's flying away and it only stretches.
export const SWING = { taut: [70, 110], winds: [0.5, 1], tighten: 1, least: 4, away: 125 };
// The gym's feel page changes these while you fly. `world` and `giant` are how strong each reel is: stronger also swings and sinks less. For terrain only: `across` is how much of the reel is left where it would drag her
// sideways off her line, `spring` how loose the rope hangs until she's passing the hook, and `tighten` a steady extra turn toward it (1/s).
// `Before` is how it was until 2026-12-26 06:00, when Mike found it "too strong, hard to round corners". `Old` swung past a hook wearing her speed off, and `all` makes everything pull as a giant does. Only the tests of the old numbers use those two.
export const OLD = { name: 'Old', world: 1, giant: 1, all: false, swing: 0, across: 1, spring: 0, tighten: 0.6 };
export const FEELS = [{ ...OLD, name: 'Before', swing: 1 }, { name: 'Now', world: 0.85, giant: 1, all: false, swing: 1, across: 0.2, spring: 1, tighten: 0 }, { name: 'Softer', world: 0.65, giant: 1, all: false, swing: 1, across: 0, spring: 1, tighten: 0 }];
export const FEEL = { reel: 0.75, control: 1, ...FEELS[1] };
export const EASE = { time: 0.3, from: 0.45 };  // a softer reel also starts gently: this share of the pull at first, all of it after `time`
export const AIR = { push: 11, brake: 0.3, steer: 1, free: 0.5, bend: 45, top: 16, after: 1 }; // keys while gassing on a hook: extra push, how much of the pull S takes off, how much wider A and D bend the path, the share of the push without a hook or while you hold the reel, and how many degrees a second the keys turn your path in free air. Keys alone only take you up to `top`, except for `after` seconds off a hook. With a full charge in your arms they do `charged` of all this, so you line up first and fill the charge last

// Wall running, wall jumps and the knee slide. These are ours: the reference has only a plain wall slide.
export const RUNWALL = {
  start: 8, along: 4, stop: 5, reach: 1, gap: 0.5, minHeight: 1.6, away: 0.35, hold: 0.77, // how fast to catch a wall, how much of it must already go along it to run that way with all of it, how far off it you may steer as you catch it (20 degrees), and how far once you're running along it (50)
  draw: { reach: 2.2, pull: 16, most: 3.5 }, // how near a wall draws you in (m), how hard (m/s each second), and the most speed toward it that gives you
  brake: { slow: 35, look: 0.5 }, // running along a wall and pressing back the way she came, she loses this much speed a second (m/s) until she only slides. Turning just the camera round, with the same keys held, does nothing for the first `look` seconds
  slam: { speed: 16, straight: 0.95, steer: 0.5, fall: 0.6, time: 1.1, aimed: { plain: 0.33, from: -0.1, out: 0.12, range: 90, most: 3, wide: 0.09, beside: 1.3, over: 0.8 }, gap: 0.6, hardest: 45, most: 90, spin: 0.94 }, // `aimed`: with no key held the big one goes straight off the wall, `plain` radians up. With one, looking along the wall or off it (`from`), the big one goes where the crosshair is, at least `out` of it off the wall, and within `most` m or `wide` (radians) of a neck up to `range` m away it passes `beside` that and a little `over` it. The rest: hitting a wall this fast, within 18 degrees of straight on, not steering more than `steer` along it, and falling no steeper than `fall` of that speed, you slam into it and hold on for `time`. A jump within `window` is the big flip, later it's the plain one. The big one gives back all the speed she came in with, up to `most`, and a burst's surge on top. Within 20 degrees of straight off the wall or the ground (a cosine over `spin`) she spins round her own length instead of flipping. Slower than a burst, there's no big one
  edge: { up: 1.3, in: 1.9 }, over: 7, clear: 1.5, // the edge of a roof over a slanting run: how far over her it can be, and how far in the roof goes on. At the top of a climb she flies on up off it, and rising at `over` or more she goes into a front flip, moving in at `clear`, just enough not to catch on the edge
  bend: { none: 0.17, more: 1.4, most: 1.22, turn: 3, along: 0.7, beside: 0.55, level: 0.3, wait: 0.1 }, // along a wall, looking up or down by more than `none` (10 degrees) bends her path that way, by `more` of the rest and at most `most` (70 degrees), turning `turn` radians a second. So does a hook that's reeling, once it's more than `level` (17 degrees) above or below her. A climb turns into a run along the wall when she looks at least `along` of the way along it and no higher than `level` for `wait` seconds, or a reeling hook is at least `beside` of the way along it
  face: { on: 0.94, off: 0.75, wait: 0.25, along: 0.34, slow: 0.25, ease: 0.8, climb: 0.87, level: 0.8 }, // facing the wall (the cosine of how far off it she looks, to start and to stop, after `wait` seconds), the keys take her any way over it. Straight up she's `slow` slower than along it, and that comes and goes by `ease` a second. `climb` and `level`: how steep (sine) counts as a climb.
  round: { turns: 1.5, free: 0.35, slow: 1.5, tires: 6 }, // on a wall the rope swings her round as it does in the air. Turning faster than `turns` (rad/s) counts as a swing, for how she leans and for the camera. Let go, and for `free` seconds no key changes her way. Swung round and back again, she comes to rest at `tires` a second
  slide: { wait: 0.2, climb: 70, touch: 0.75, down: 5, fall: 0.6, ease: 2.2, steer: 22, drag: 1.2, tilt: 0.35 }, // against a wall in any other way you slide down it: how near counts, the speed it settles at, the gravity until then, how fast a faster fall eases off, how hard the keys push you along it, and how fast that dies. A slam coming down at more than `tilt` of its speed into the wall goes straight into this. Held toward the wall for `wait` seconds, she speeds up it by `climb` (m/s each second) until it's a run
  corner: { ahead: 0.9, lean: 0.2, look: 0.8, free: 0.5 }, // running off an outside corner while leaning this much round it, you carry on along the next wall, and needn't look that way for `free` seconds
  next: { step: 1.2, gap: 1, time: 0.5, ahead: 0.24 }, // another wall further on that faces the same way, at most `step` m further in or out and `gap` m (or `time` seconds) beyond the end of this one: the run carries on along it. A step out starts `ahead` seconds before it
  graze: { most: 1.1, ends: 3, soon: 0.25, straight: 0.94, short: 0.4, held: 0.9 }, // a trunk, a post or the end of a wall that a step aside of at most `most` m clears, and that's over within `ends` m or `soon` seconds, is no wall to run on: she passes it, going the way she was. Hit within 20 degrees of straight on it still counts. A run cut off sooner than `short` with the keys still pointing the way she came also ends that way
  above: 0.35, lip: { ahead: 0.2, most: 10, speed: 20, dive: 14 }, // a hook this far above her (the sine of the angle) pulls her up a wall she reaches, key or no key, and out round anything that sticks out of it by up to `most` m
  early: 0.12, // Space this long before you touch a wall still jumps off it
  kick: { speed: 13, clear: 0.3, out: [0.75, 0.88], faced: { off: 1, most: Math.PI / 4, ends: [0.35, 0.26], more: 0.21, back: [Math.PI / 2, Math.PI * 0.75] } }, // a jump off a side run: a burst gives 16. `clear`: aimed along the wall, a backflip still goes this much off it. `out` is how much of it goes away from the wall, more the further you look away. `faced`: with W held it goes where you face, up to `most` from the wall (radians), and `more` with the key away from the wall as well. Only between along the wall and `most` it follows the crosshair up and down too, fading out over the first of `ends` toward the wall and the second further out. For `off` seconds after it she only catches that wall again if she steers into it
  straight: 3, // head-on enough to run up from level flight: this much more into the wall than along it, about 18 degrees off
  steep: 1.2, // the same when a hook hauls you in, or you're too slow to run along it. Or you run up when you hit it more head-on than this, along it otherwise
  keep: 0.97, fall: 0.6, drag: 0.99946, least: 25, boost: 4, fades: [20, 34], gain: 30, pop: 2.5, rise: 0.6, sink: 0.3, even: 3.5, // along: nearly all of your speed kept (`drag`, about 4% gone a second, none below `least`), falling speed partly too (`fall`), and you're brought up to at least `least`, or `boost` more than you had, less of it the faster you are (none past the second of `fades`), `gain` m/s each second. You keep the speed you came up with, against `rise` of gravity, then sink with `sink` of it, and falling speed eases off at `even`
  gone: 1.5, // the keys never take her over the top and back the way she came, only a hook does. That holds on the same wall for this long (s) after the run ends, so a hop up it or braking into a slide isn't a way round
  climbs: 2.5, // moving up this fast into a wall, you run up it with that speed
  clip: { speed: 12, ahead: 0.05, feel: [-0.95, -0.6, -0.2, 0.2], top: 0.6, on: 0.4, up: 2, time: 0.36 }, // flying at `speed` or more into the edge of a roof no higher than `top` over her middle, she vaults it. `on`: how squarely she has to hit it, `up`: how fast she leaves it upward at least
  sway: { push: 7, back: 3.4, drag: 0.5, long: 1.17, most: 1, throw: 2, up: 6 }, // hanging free at a hook the keys swing her: `push` along the key and back (m/s²), swinging `back` that many radians a second, out to `most` m, on an arm this `long`. Letting go or jumping throws her with `throw` times the speed she has
  hang: { reach: 2.2, speed: 3, leg: 1.3, feet: [-0.6, -0.85] }, // hanging at a hook: how near it, how slow, and how far a foot reaches
  lift: 0.45, hop: 7, climb: 18, carry: 0.9, most: 34, climbGravity: 0.7, vault: 5, // up: your speed turned into height, at least as much as `lift` gives and `carry` of all you came with when you were rising already, then it runs out
  body: { steep: 0.55, throw: 25, fling: 12, away: 0.4, again: 0.5 }, // on a giant: how far a part may lean and still be a wall, how fast (m/s) it can move before it throws you off, and the most of that speed you take along. You leave a leg as you come round it (`away`), and it can't catch you `again` for a moment
  skim: { reach: 0.62, keep: 0.85, slow: 4 }, // hooked and up against a wall: how near it you start and stop running on it, and how slow is too slow
  topJump: 42, // a wall jump only adds speed up to here, so bouncing between two walls never beats the hooks
  peel: { away: 0.4, time: 0.12 }, slack: 0.3, // a rope pulling this much away from the wall (the sine of the angle, 24 degrees) for this long takes you off it. A jump off a wall keeps the hook, and its rope hangs loose for `slack` seconds so the kick isn't lost
  whips: 0.4, // how long (s) the way off the wall still counts while she's swung round. Then it's only the hook
  whip: 5, // when it goes taut and she's flying away from the hook, it swings her round this fast (radians a second) with all her speed
  touch: 0.4, towLift: 0.8, towClimb: 36, tow: 16, towTop: 34, // reeling into a wall: how close counts as touching it, how much speed turns upward, and how much the cable adds
  stick: 0.28, // how long you stay on a wall you're climbing or sliding down after you let go of the key or pull back
  grace: 0.3, up: 8, hopUp: 11, hopOut: 3, leap: 18, leapMore: 7, leapTop: 26, leapOut: 9, flipOut: 14, flipNear: 11, flipUp: 8.5, slamOut: 16, slamUp: 15, flipTime: 0.5,
  pace: { side: [4.8, 2.6, 3.8], up: [3.6, 2, 4.2] }, // steps: meters each, and the fewest and most a second
};
export const KNEE = { start: 19, end: 11.5, steer: 85, drag: 0.012, brake: 5, coast: 0.8, ramp: 20 }; // over a roof's ridge at `ramp` or more you fly on the way you were going, and slower you slide down the far side. landing this fast slides you on your knees down to a run. Keys turn it up to `steer` degrees a second, `drag` is what the snow takes (0.0275 until 2026-12-26, 0.0165 until 12-31. Mike: "too much friction on slide"), holding back brakes, holding on along it goes a little further

// Every jump but the plain one off the ground is a punchy jump: all its speed on the first step, the camera left behind and opened up, a shake, a blast off whatever she jumped from. This is how hard each one is, with the wall jump as 1.
export const PUNCH = { side: 1, flip: 1, slam: 1.3, leap: 0.85, hop: 0.85, slide: 0.75, over: 0.8 };
// A jump out of a knee slide, on the ground or a roof: `up` more than a plain jump (m/s), and this much more speed the way she's going, less of it from the first of `fades` and none past the second. It comes back `again` seconds after the last one, so sliding and jumping over and over doesn't beat the hooks.
export const SLIDEJUMP = { speed: 10, up: 1.5, fades: [22, 40], again: [1, 3.5] };

// Reeled along the ground: how low counts (m), to start and to stop, how slow is only hanging there, and how fast she can rise and still be on her feet.
export const DRAG = { near: 1.15, lose: 1.35, slow: 3, up: 2 };

// A corner she'd clear by moving out at most `most` m doesn't stop her: she moves round it, starting `ahead` seconds before and done `clear` m short of it. `body` is how wide she is, `speed` the least she must be flying at.
export const CORNER = { most: 0.65, ahead: 0.2, clear: 1.6, body: 0.32, speed: 8 };

export const SWINGS = { gold: false }; // axes and their trails shine gold in a swing, and only then: nothing shows that one is ready. `gold: false` leaves plain steel and one thin white streak of air an axe
export const HOOK = { speed: 250, back: 0.5, sweep: { gap: 0.12, at: 30, most: 40, seen: 0.75 } }; // It never goes for anything more than `back` meters behind her, seen from the camera, and a sweep only for what's still within the picture (`seen`, the cosine). `sweep`: held with nothing caught yet, the crosshair is checked every `gap` meters of the way it went since the last step, a turn counted at `at` meters off, in no more than `most` places
// Reeled all the way in you come to rest: feet on the wall, hips this far `out` from it and this far `down` from the hook and to the `side` of it, so it's never by her head. Where there's no wall for either foot she hangs under the hook by a straight arm instead (`free`), or this far `under` a beam.
// `pull` is how firmly (1/s). It takes hold at the distance it needs to stop you, never further than `reach`, and with a key held or on a giant only when you're `slow` and `near`.
// A hook in flat ground (its normal points up at least this much) lets go once you're standing this near (m) to it.
export const FLAT_HOOK = { up: 0.7, near: 1.8 };
export const REST = { out: 0.78, down: 0.86, side: 0.6, free: { out: 0.78, down: 1.12, side: 0.31 }, under: 1.69, pull: 14, reach: 4.5, near: 1.4, body: 0.9, slow: 6, after: 2, late: 15, turn: 14 };
// Hooks snap a little: to the neck, or else to any part of a giant, when you aim this many degrees off it, and no more than this many meters. With a building in reach under the crosshair, the `wall` pair is used for the body. `keep` holds on a bit longer so it doesn't flicker.
export const SNAP = { neck: 4, neckMost: 2.2, body: 3, bodyMost: 1.5, wall: 1.5, wallMost: 0.5, keep: 1.35 };

// A dash is one kick. `carry` is the share of her speed that a W or S dash takes along, by the angle (radians) between the way she flies and the way she dashes: ((1 + cos) / 2) ** `turn`, so all of it straight ahead, 85% at 45 degrees, half at 90, 15% at 135 and none straight back. A higher `turn` keeps less.
// `out` is what the dash adds on top, all of it up to the first speed of `fades` and none past the second, counted from the speed she keeps that way, so a dash back the way she came still sends her off. `surge` is more for a moment, gone again within `time` seconds.
// Mike: "We definitely need to nerf dashes", "something based on angle or dot product".
// The pose is held for `hold` seconds and over after `show`. LIMIT.burstCooldown is the gap before another one can cancel it, and before the first one after a jump.
// `back`: how fast the runes come back by themselves, out of `tank` a second: one every 6 s, wherever she is. None while she holds a slash. `cut` and `kill`: how many a hit gives.
// `runes`: how many she has. The game as it is gives her all six, three on the back of her belt and three in front. The full game is to start with the three on the back. A full `tank` is all of them, and each costs `cost`.
export const BURST = { runes: 6, get tank() { return this.runes * this.cost; }, cost: 100 / 3, off: 0.045, back: 100 / 18, cut: 1, kill: 1, quickTap: 0.2, doubleTap: 0.28, out: { level: 16, up: 16 }, surge: 16, through: 0.6, fades: [20, 40], turn: 1, aim: 5, time: 0.2, safe: 0.2, hold: 0.45, show: 0.65,
  carry(cos) { return ((1 + cos) / 2) ** this.turn; },
  push(kept, key) { const [from, to] = this.fades; return (this.out[key] ?? this.out.level) * Math.min(1, Math.max(0, (to - kept) / (to - from))); } }; // `off`: how far up a dash from the ground has to point (its rise, about 2.5 degrees) to leave it instead of skimming into a slide. `safe`: nothing can hurt or grab her for this long after a dash starts, and she's drawn see-through for just as long (src/art/thin.js)
// Breaking out of a hand: up onto its open palm in `rise` seconds, the axe through the wrist at `hit`, and away (out and up, m/s) at `leave`.
// She stands `back` from the wrist and `over` it to swing. The swing is over `after` seconds past `hit`.
export const CHOP = { rise: 0.22, hit: 0.36, leave: 0.44, after: 0.4, back: 0.8, over: 1.25, out: 13, up: 10 };

export const JUMP = { idleTime: 0.42, runTime: 0.82 };

// Coming down into a slide she keeps her speed along the ground, and this much of what falling added to it.
export const SLIDEIN = 0.6;
export const LAND = { soft: 0.36, hard: 1.2, hardSpeed: 20, fallSpeed: 35, down: 0.8, rise: 1.2, hold: 0.05, jump: { rise: 0.64, low: 0.17, straight: 0.42, top: 24 } }; // `jump`: Space this soon after a hard landing is the same big flip as off a wall slam: where you look, or the way S, A or D say, never flatter than `rise` (40 degrees) by the keys, or `low` by the crosshair, with as much of the speed she landed with as that one gives and a burst's surge, and never more than `top` m/s of it upward, about 30 m. `straight`: how long she flies stretched out before she whips over. `hold`: how long the picture stops as a hard one hits (s)

// Her right arm is wood and ends in a three-bladed axe. The right mouse button throws it: the blades open into a hook, and it's gone from her arm until she lets go. The left axe cuts legs and hands meanwhile. Hooked, she cuts with that one alone.
export const HANDS = {
  hook: 1,     // by hand, 0 left and 1 right
  busy: 0.12,  // in the middle of a two-handed swing the hook only goes out this long after it began
};

// How near she must come to a part for a plain slash to cut it, and other reaches (m).
// Standing on giants. `fast`: how fast along (m/s) she can come down on one and still land. `shakes`: a part that moves faster than this throws her off. Boxes on his bones, in meters from the middle of each: how far to the sides `x`, front and back `z`, and up to `top`.
export const STAND = { fast: 14, shakes: 14 };
export const DECKS = { head: { x: 1.15, z: 1.2, from: 0.6, top: 2.75, helmet: [3.6, 3.2, 3.1] }, stare: { x: 1.25, z: 1.35, from: 0.6, top: 3.4 }, shoulder: { in: 1.15, out: 2.4, z: 0.9, top: 3.45 }, trunk: { x: 2, z: 1.15, top: 2.4 }, limbs: [['thigh', 0.72], ['shin', 0.5], ['upperArm', 0.5]] };
export const REACH = { neckSpot: 2.5, body: 1.6, calf: 1.6, eyes: 1.9, /* the laser giant's third eye, the only one that can be cut */ sure: 4.2, hand: 1.35, back: 2, mouth: 1.2, foot: 1.9, kick: 2, step: 2.4 };
export const SLASH = {
  dull: 4, // this many frames (a 60th of a second) into a swing that reaches nothing to cut, the steel meets the rest of him, if he's that close (REACH.body)
  releaseTime: 0.32,       // how long the cut itself lasts
  windup: 0.3, // every slash winds up this long, one axe or two, and then waits as long as it's held. A tap finishes the wind-up and swings. Mike: "there's a bit of a startup time on all slashes"
  reach: 1.2, // how much further than REACH a slash cuts, with one axe or both
  blade: 1.6, thick: 1.4, across: 0.12, // what the axes go through (`brush` in game.js): how far out they reach from her middle (m, measured on the figure), how far off the plane of the swing still counts, and how long (s) they take to cross in front of her
  late: 0.2, lateReach: 16, // a cut lands if you're in reach at any moment of it, or were this long before, and no further than this from it now
  sees: [0.1, 0.8],        // a full charge marks another giant this long (s) before it's in reach: red with the first, white with the second
  evadeFrames: 6, evadeGap: 0.75, // no hand cut if you slashed just before (a wind-up and a swing take 0.5), so mashing doesn't work
  slideTurn: 45, slideSide: 1.5, // sliding on your knees the body turns no further than this, and a target you'll pass this far to the side of (m) gets a side slice instead of the cross slice
  near: 12, turnIn: 0.2, swingIn: 0.45, yaw: 80, pitch: 55, free: 60, // with a target this close the body turns to it (share per step), never further than this from where you look
  lands: 0.04,             // what a cut hits is settled when you let go, and it breaks this much later, as the blades get there
  range: 30,
  ahead: 0.7, look: 0.1,   // a full charge goes for the neck if her flight comes close enough to it within this long (s), checked this often
  tilt: [6, 62], tiltSpeed: [4, 13], steepest: 1.4, follow: 0.2, // flying steeper than this (degrees) starts to tilt the slice, until it's straight up or down. Below these speeds (m/s) the target's height decides instead. `follow` is how fast it keeps up, share per step
};
// Chopping a pine, which takes one slash: how far from its bark a swing reaches. `low` is the lowest cut, just over the
// drift round its foot, and `under` how far below you your arms get. It falls by `pull` / its height, from a first `push`. One lying across a street sinks after `lies` seconds.
export const TREE = { reach: 2.1, low: 1.3, under: 1.3, push: 0.09, pull: 95, lies: 9, sinks: 2.5,
  slide: { wait: 0.3, grip: 0.3, pull: 0.5, top: 0.22 }, // leaning on a slope steeper than `grip` it slides off after `wait` seconds, turning round its foot no faster than `top` (rad/s)
  knock: { shake: 3, hit: 7, fall: 5, push: 0.45 }, burn: { from: 0.5, wide: 0.3 } }; // how fast (m/s) a part of a giant has to go to knock one over, when it's striking or falling down dead, and how fast the tree starts to tip
// Hit by a foot: thrown (out, up, in m/s) or flattened, then stunned for a while (s), a kick for as long as a stomp. `safe` is how long after it nothing can knock you down again.
export const STUN = { out: 14, up: 6, kick: 2.6, beam: 2.6, stomp: 2.6, wolf: 0.9, swat: 0.9, spear: 1.2, safe: 1.5, longest: 6, wall: { from: 2, back: 0.6, least: 5 } }; // `wall`: going into one faster than `from` she comes off it with `back` of that speed, and never less than `least`. The time is for all of it, in the air and on the ground

// The Super Jump: after a hard landing or a wall slam, till she can move again and at least `time` seconds, longer from `speed`, Space is a big jump that gives back all her speed. Time runs on as ever. Mike: "Let's keep super jump, but no slow-mo. And no blue aura."
// How long (s) she has for it, by how fast she came in (m/s): the first up to the first speed, the second from the second.
export const SUPER = { time: [0.6, 0.85], speed: [40, 70], lasts(speed) { return this.time[0] + (this.time[1] - this.time[0]) * Math.min(1, Math.max(0, (speed - this.speed[0]) / (this.speed[1] - this.speed[0]))); } };
// Slashes that a warrior's armor takes, each piece for itself. One breaks it, and the next cuts what was under it. Mike: "Armor should get killed in one hit. We could save cracked armor for" Beli. A giant with `plates` takes that many instead, and shows cracks until then.
export const ARMOR = { hits: 1 };

// What a neck kill is worth: (base + speed + bonuses) × leg × streak. That sets the rank.
export const SCORE = { tortured: 860, /* all four limbs and then the neck: at least this, about what a clean hook kill pays */
  base: 100, streak: 5, fire: 3, blaze: 5, // kills this close together (seconds) make a Double Kill, a Triple Kill and so on, and that count multiplies the points. From `fire` in a row she burns, and from `blaze` she burns blue. When the time runs out blue drops to `fire`, and that to nothing
  speed: { from: 30, to: 45, top: 60, points: 600, bend: 0.4, extra: 150 }, // the speed you had: nothing up to `from`, which is what a sprint, a jump and a burst give, all the points at `to`, and `extra` on top at `top`
  air: { from: 2, points: 50, most: 250, burst: 0.5 }, // `burst`: this much of it, called just Airtime, when bursts helped. The better of the two counts
  // Pure Airtime: this many points a second for flying with no hook and no burst, once it's lasted `from` seconds
  shove: { speed: 5, top: 85 }, // a kill throws you on this much faster (m/s) the way you're going, up to `top`
  move: { slide: 400, wall: 400, dash: 300, jump: 200 }, // for the move that carried her into it, the last one only: a jump out of a slide or off a wall with nothing else after it, a dash or a Super Jump. Mike on the first two: "probably want that higher score than dashes and stuff". With the hook it's nothing. Mike: "a regular dash should be worth more", "Grapple hook kill worth less than all those"
  far: { from: 15, points: 6, most: 500, off: 12 }, // Long Shot: this many points a meter for a kill that far down the line of the dash or Super Jump that took her there, with nothing in between, and the neck within `off` degrees of the way she set out
  stunt: { points: 200, from: 2.5 }, // Stunt Jump: on top of the slide's, when it left a slope or something higher than `from` meters
  hanging: 200, belayed: 300, offwall: 300, riposte: 400, /* the valkyrie killed while she still reels from a parry, or half a second after */ oop: 500, /* the valkyrie killed as she falls off her broken horse, before she touches the ground */ // the laser giant on a wall: a hand off so he hangs from the other, both so he falls, and any kill up there, or while she is on a wall herself. Mike: "left him hanging", "belayed for fall, off the wall for wall kill"
  friendly: 600, // for getting the laser giant to burn another enemy. Mike: "you could trick him into lasering people"
  collateral: 400, // for one beam that goes through several enemies: this much for the second, twice that for the third, and so on. Mike: "lasers should go right through enemies and be able to collateral them"
  risen: 200, // for each one the big witch raised that falls with her. They aren't kills, so letting her raise them doesn't farm points
  wolf: 400, grand: 800, hex: 400, ride: 400, parried: 600, // for a witch, and on top of that for killing her with her own spell
  gaze: 500, unfocused: 600, // for a laser giant, and on top of that for cutting his third eye while it's open. Mike: "worth more than a decapitation"
  warrior: 300, stealth: 200, camped: 200, // `camped`: still climbing out of the ground, in place of stealth. Mike: "spawn camped". The others are for a warrior, and for a giant that never knew you were there. Mike: "worth more points", "stealth bonus for enemy that didn't see you"
  front: { most: 300, below: 0.5, named: 200 }, // Head-On: the more she flies against the way his body faces, up and down too. Nothing from straight behind, half from the side or from above, all of it straight at his front. Coming up at him from below she gets as little as `below` of that. Named on screen from `named` points. Mike: "it's more dangerous and difficult"
  leg: 0.5, // a kneeling giant is easier, so it pays less. A cut hand changes nothing
  cut: 30, share: 0.25, // a leg and a hand, each time, and how much of a kill's bonuses for the way she got there they pay too
  show: 100, great: 700, // a bonus this big is named on screen, and a total this big, without the streak and `giant`, turns the number gold
};
export const RANK = { iced: 700, shattered: 1200, pulverized: 5000, // by what the kill paid in the end, the streak counted in. Mike: "melted versus sliced versus shattered should just be a score threshold thing", "let streak contribute". Measured: a plain hook kill pays 750 to 1,100, a fast dash kill about 1,800
  // How hard a kill hits the camera: `zoom` in degrees, `yank` how far it's dragged along with the axes, `shake`. Mike: "Kills feel a little bit unsatisfying". Every kill gets a real one, since without the old charge's points most hooked kills are Melted.
  hit: { killed: { zoom: 3, yank: 1.4, shake: 0.6 }, melted: { zoom: 5, yank: 2, shake: 0.9 }, iced: { zoom: 6, yank: 2.3, shake: 1.1 }, shattered: { zoom: 8, yank: 2.6, shake: 1.3 }, pulverized: { zoom: 9, yank: 2.6, shake: 1.4 } },
  hold: { killed: 0, melted: 0.06, iced: 0.1, shattered: 0.14, pulverized: 0.16, cut: 0.025 }, fuse: 0.46, /* Pulverized: how long his pieces fly and glow white before they go off, in game time, which is slow just then */ blasts: 2, /* how many pieces go off, and his head with them. Every piece was too much. Mike: "the pulverized effect where you have the million explosions was too much" */ pop: 2, /* how hard they go off: 1 is strong, 2 is the wilder one, which Mike picked */ torture: 0.95 }; // torture: seconds the cracks take to run from his eyes to the ends of him
// Breaking out of a hand: taps of the slash key, more with each time you've done it. That fades a level in `fade` seconds.
export const STRUGGLE = { after: 0.5, taps: (level) => 8 + 8 * level, ice: (level) => 8 + 3 * level }; // `level`: how many hearts were gone when it got her. Mike: "the lower your health is, the harder it is to mash out of stuff"

export const CAMERA = {
  fov: 60, fovExtra: 10, near: 3, far: 8, trail: 0.58, offsetX: 0.55, offsetY: 0.4, pitchMax: 80,
  sideways: 52, tallest: 92, // on a narrow screen, see at least this many degrees from side to side, and never more than `tallest` up and down
  degreesPerPixel: 0.1, burst: { fov: 11, back: 1.1, roll: 0.09 }, // the kick of a burst: how much wider, how far it's left behind, and how it tips on a sideways one
  rumble: { from: [48, 62], most: 0.28 }, // flying this fast the picture starts to shake, and shakes this much at the second speed. Plain swinging tops 48 about a tenth of the time
};

// How a giant watches you. Its head can only turn so fast (radians a second), and only so far. Its mouth comes open when you fly at its head from in front.
// How a giant's head follows her. Mike: "Giants should be able to tilt their neck like from their left shoulder to their right shoulder"; "There should be like a reasonable and slow maximum rotation velocity".
// All in radians. `turn`, `nod` and `roll` are the fastest it goes each way, a second, and `start` how quickly it gets there. `far`: how far round it turns; `up` and `down`; `tilt`: how far its ear goes to its shoulder, which carries the face on past where the turn stops.
export const HEAD = { turn: 1.75, nod: 1.4, roll: 1.2, start: 11, far: 1.25, up: 1.05, down: 0.75, tilt: 0.62, lean: 0.16 };
export const WATCH = { sees: 38, view: 1.15, speed: 8, path: 4, keep: 6, ahead: 2.2, wide: 0.95 };
// Her hearts. Mike: "botw-like hearts". What each blow takes, and what each kill gives back. A grab never takes the last one, since being eaten is what kills you there. A bite and a stomp kill at once.
export const HEARTS = { full: 3, kick: 2, beam: 2, spell: 1, crash: 1, wolf: 1, grab: 1, swat: 1, spear: 1, kill: 1 };
export const GIANT = {
  reach: 7.1, nearEnough: 5.5, chaseSpeed: 6, wanderSpeed: 5,
  pace: 0.75, turnTime: 1.16, // everything a giant does with its body runs at this much of the reference's speed: they're giants
  windup: 0.3, commit: 0.55, // an extra moment to see it coming; then the hand goes for one place, so a late dodge beats it
  attackCooldown: 1.5, eager: 2, /* a warrior is ready for his next attack this many times sooner */ turnCooldown: 2, walkCooldown: 2, sooner: [0.85, 0.95, 1.05], late: 0.72, /* a warrior goes for wherever she'll be in reach first of these (s after it begins), along the way she's curving, and follows her this long */ lead: 0.85, // aims at where you'll be this long after the reach begins
  // How a warrior notices her: in front of him (further round than `wide`, a cosine, is behind) or behind. He does when she's within this many seconds of him, but at least and at most this far off (m), and it takes this long (s). `turns`: how many times quicker than an ordinary giant he turns to her.
  wary: { wide: -0.2, sees: [2.2, 50, 120, 0.25], hears: [1.6, 20, 80, 0.25], turns: 2 },
  alertLimit: 50, forgetHidden: 3.3, forgetBlocked: 4.2, // how it notices and forgets you
  forGood: { hands: true, legs: true }, // what stays cut. Mike: "I actually think limbs maybe shouldn't grow back". Set one to false and it heals in the times below, as it did
  handHeals: 15, kneeHeals: 5, footGrows: 1.1, buds: 1.8, backBite: 3.6, // buds: how long before a hand or foot is back you can see it growing. backBite: flat on its back with no hands or feet, how near its face it can still bite you
 
  eatTime: 5.417 * 0.85,
  gaze: { wide: 0.87, near: 0.6 }, // it only bites who its face is turned to: within `wide` (50 degrees) of straight ahead of it, or right at its face, `near` m from the middle of its head
  handed: { warrior: 1, plain: 0.5 }, // how often it reaches for you as you come at its face or neck, instead of waiting to bite
  biteWindup: 0.5, biteCooldown: 1.5, bitePath: 2, biteSees: 24, biteFeels: 16, throat: 2.5, biteLunge: 4.5, biteLow: 3.2, // head back and mouth open, then it snaps
  roarGap: 6, groan: [14, 32], // it roars when it notices you or you slip out of a grab, never again within this long, and groans now and then in between, this many seconds apart
  // A warrior's strike: he draws his arm back, steps in and puts his hand where she'll be `time` s later, before her blades can get to his neck. Sooner if she's near already, but never under `least`.
  // `reach`: how far from his chest he can meet her. `over`: only who comes in higher than this (m), so his legs are open to her. `side`: how far behind the line of his shoulders she can be.
  // `swing`: how long the arm sweeps till it gets to her, `from` straight out to his side and a little back (radians from straight ahead) and on till `past` the other way, and `ahead`: how much sooner it's told, since an arm lags, and `lock`: how long before it gets there it stops following her, so a dash right then beats it. `live`: how long before and after that moment it can hit, and `wide` how near (m) is a hit. `tells`: the hand twinkles this long before it's there, and then a slash at once or up to a quarter of a second later meets it: one that began up to `chop` s before he's there, or begins within `waits` s. He swings the arm on her side: `round` is how much going round him counts (m for each radian) next to where she'll pass him, and `recalls` how long he remembers it (s). Dead straight at him, within `middle` (m), it's either arm. The armor makes no difference to it. `late`: with less than this left a slash is too late, so the star goes out. `rest`: what he takes after it. `toward`: she's coming at him if this much of her speed is straight at him, and `longest`: how long he waits for her with his arm back.
  strike: { time: 0.9, least: 0.55, reach: 8.2, over: 5.5, side: 1, swing: 0.32, from: 1.75, past: 1.3, ahead: 0.05, lock: 0.1, live: [0.12, 0.12], wide: 1.5, tells: 0.56, chop: 0.28, waits: 0.02, late: 0.3, after: 0.75, rest: 1.4, round: 6, recalls: 1.5, middle: 0.15, toward: 0.85, longest: 1.3,
    // Her slash meets an armored arm: a clash. The armor breaks, and it throws her up and back off him, unhurt and in control: `up` and `out` (m/s, and that much more for each m/s she came at, up to `top`), and her rope gives for `slack` s. He stays where he is, stunned for `stuns` s with his neck bare.
    // Mike: "If his hand was armored, that would make sense. Having a clash and then you end up getting knocked back, he maybe gets stunned a little bit. And then the armor breaks". `across`: with one hand gone the other comes this far past his middle (m). `near`: still this near (m) as he comes round, and he draws the other arm back at once. `hurries`: the least time (s) from when she comes at that arm till it's there.
    throws: { up: [9, 0.15], out: [6, 0.1], top: 55, slack: 0.35 }, stuns: 1.4, across: 7, near: 26, hurries: 0.5 },
  holds: 40, // faster than this (m/s) and a warrior's hand can't close on her: it knocks her off her line for one heart instead (GAME's number)
  rope: { on: false, /* Mike: "The grab the hook thing usually doesn't actually do anything. I think we could disable that for now." */ after: 0.5, close: 0.5, late: 0.5, again: 1, grip: 1.4, haul: 1.7, dangle: 2.4, bite: 5.2 }, // a warrior who has seen you: a hook in him this long and he reaches for the rope, no build-up. Mike: "if he's aware of you and then you hook him and the hook is on for like half a second, then he should reach for it". His hand gets there at `close` (or up to `late` after, and then he waits `again` seconds before he tries once more), and he hauls you to his mouth over `haul`, where you dangle this far off his hand, and he eats you from this close
  ouch: { time: 0.65, leg: 0.9, arm: 0.12, attack: 0.25 }, // arm or leg armor breaks: how long it flinches, how fast the arm jerks back, and how soon after that it can come for you again
  cover: { often: 0.25, again: 8, across: 4, first: 1.6, on: 1.6, rest: 1.5, off: 2.6, near: 34, soon: 1, hand: 2.4, wide: 1.55, react: 0.7, away: 3 }, // `often`: how often he guards at all when he could, and if not he thinks again after `again` seconds and fights with both arms meanwhile (Mike: "It's more interesting if they're aggressive with their arms instead of defensive, but sometimes defensive"). A warrior with a bare neck keeps a hand over the side she's on: straight after the helmet breaks, then on and off while she's within `near` m or `soon` seconds of him, so it's up in time however fast she comes, longer off after a cut. A cut that passes within `wide` m of the hand on its way to the neck takes the hand. He sees that she's gone round every `react` seconds. The other hand fights on meanwhile, and reaches `across` m past his middle to get at her on the guarded side
  call: { far: 55, at: 0.55, time: 1.6 }, // a warrior who sees you roars, and every giant this near has seen you too
  chipGap: 0.3, stiff: 0.45, // after a chip this long before the neck can be hit again. A chipped giant bites no further off straight ahead than this (radians), since its head can't turn
  kickWindup: 0.95, kickEnd: 1.19, grabInstead: 0.35, // the foot drawn back, the kick, and how often it reaches down for you instead of kicking or stomping
  close: 3, closeFor: 3.5, closeFree: 5, back: 2, backGrab: [0.6, 0.75], // hang this near its body this long and it reaches back for you, over `back` seconds, catching you in this part of them
};

// The laser giant (src/starer.js), on top of the wall or on a roof. In seconds: `first` before he first looks for you, `wake` while his own eyes shut and the third one opens, `aim` for the thin light to grow while it follows you, `hold` for the quiet just before, `fire` for the beam, `rest` between two. `hurt`: how long he rests after a cut.
// `dodge`: at this speed (m/s) and over, the beam never gets you. It was 48, where the picture starts to shake; Mike: "the laser should miss you when you're going a little bit slower" (2026-12-27). `hunt`, `swing`: how quickly it closes in on you, and swings round to your other side. `sweep`: how fast the beam comes after you, a little over `dodge`, and `track` how fast the thin light does before it (m/s), `miss` how far from you it burns past, `width` how near is a hit.
// `blink`: hidden for this long the light starts to fade, `fades` times as fast as it grew. `far`, `wide`: how far he sees, and how far round to each side (radians). `eye`: how far his eye turns in his head, 30 degrees, and `turn` how fast his head comes round (radians a second).
// `come`: how many at once, by how many giants you've killed. `soon`: how long the first takes then, `every`: how long till the next one after that. `seat`: how far from you he sits, and `apart` how far from each other.
export const STARE = { first: 1.5, wake: 1.4, aim: 2.6, hold: 0.45, fire: 1.3, rest: 5, hurt: 5, dodge: 40, sweep: 44, track: 100, hunt: 26, swing: 8, miss: 3.6, width: 1.7, blink: 0.35, fades: 1.6, far: 260, wide: 1.35, round: 2.3, /* on a wall he can look over his shoulder this far round, and never straight behind */ eye: 0.52, turn: 1.4, near: 34, minds: 1.2, /* stay this near him on a wall for this long, where he can see you, and he turns to you */
  come: [[0, 0], [5, 1], [14, 2], [28, 3]], every: 25, soon: 6, seat: [50, 200], apart: 70, roof: 0.5,
  tip: { to: 1.32, pull: 5, thud: 0.8, lies: 15, up: 1.7 } }; // `roof`: how often he sits on a house instead of the wall. `tip`: over on his side with a hand gone: how far (rad), how hard he's pulled over, the thud, how long he lies there with one hand left, and how long (s) he takes to sit up again

// The witch (src/witch.js), in the sky. In seconds: `fade` to spin in or out of sight, `first` before she starts, `gather` for the star of ice between her hands to grow, `throw` for the throw, `rest` after a spell is gone, `hop` between two slow teleports.
// `size`: how much bigger than a person she is, so you can make her out against the sky. `at`: how far from you she turns up, `up` how high, `far` how far you can get before she comes after you. `drift`, `pull`: how fast she moves, and how fast with your hook in her (m/s). `hit`: how near is a hit. `parry`: a Supercharged slash sends her spell back from this far, at any moment of the swing.
// `come`: how many at once, by how many giants you've killed. `soon`: how long the first takes then, `every`: how long till the next one after that.
// `hold`: how far from her body you hang on it. `arm`: how close a cut on her carries you in, at `lunge` m/s.
// The frost wolf (src/wolf.js). Meters, seconds, m/s, radians.
// `eyes`, `view`: how far he sees and how wide (a cosine), `keeps`: how far once he's after you, `nose`: how near he smells you, unless you're `high` over him. `again`: how long till he sniffs again when you got away, `forgets`: how long he hunts without seeing or smelling you, `calls`: how far his howl wakes giants.
// `prowl`: his trot. Hunting he goes as fast as you, and `gains` faster for each meter past `near`, between `least` and `top`, with `legs` of that when that many are off. `turn`, over 1 + speed / `stiff`: how fast he turns.
// `leaps`: from how near and how far he jumps at you, at `flies` m/s and at most `hop` upward, and in the air he can still bend his way by `homes` m/s2. `pull`: his own gravity, much more than hers, so he's heavy: a leap is flat, fast and over in `time` seconds. Mike: "Wolves feel way too floaty". Within `round` he turns by `spins`. Past you, or off an edge, he's slowed by `drags`, bending toward you by `bends`, so he lands near and is on you again. `bites`: near enough to snap instead, lunging at `snaps`, `jaws`: how near his teeth have to get, `rest`: till the next one, `fed`: till the next one when he got you.
// `face`: this near to where his nose points (radians), an aware wolf's teeth meet your slash and you get bitten. `meets`: from how far he snaps at someone flying at his face, so his jaws shut as you get there.
// `ram`: into a wall this fast while you're more than `fooled` off to the side and within `juked`, and he's stunned and thrown `back`. `nosed`: how near a wall he goes up it.
export const WOLF = { oneHit: true, /* one slash anywhere kills him, like the witch (Mike, 12-31, "maybe"). false: only his neck does, and a leg comes off and drops him on his side, "Cold Paws" */ eyes: 75, view: 0.45, keeps: 200, nose: 34, high: 15, again: 5, forgets: 20, calls: 90, prowl: 9, near: 4, gains: 1, least: 18, top: 58, /* Mike: "The wolf runs a little bit too fast" (was 74) */ legs: [1, 0.75, 0, 0, 0], spurt: 40, brakes: 30, plants: 60, tumbles: 80, turn: 5, pull: 48, between: 4.5, /* once he's down from a leap he chases and bites on foot this long (s), and up to a third longer, before the next. Mike: "he jumps and then he lands and he jumps again. It's too much" */ leaps: [5, 42], flies: 72, time: [0.2, 0.62], hop: 65, round: 14, looks: 3, drags: 2.2, stands: [14, 30], ahead: 0.6, lazy: 1.2, sticks: 1.5, strays: 30, winded: 0.8, bites: 6.5, snaps: 26, jaws: [2.6, 1.7], plows: { from: 14, near: 3, wide: 0.9 }, /* at this speed (m/s) or more his front hurts whoever is this near his chest and this little off his way */ face: [1.05, 0.4], meets: 5, rest: 0.22, fed: 2.2, ram: 26, skids: 90, fooled: 0.7, juked: 40, back: 16, nosed: { ram: 4.6, climb: 3.2, turn: 1.4 },
  soon: 45, every: 30, come: [[0, 0], [2, 1], [10, 2]] }; // the first comes this long into a run at the soonest and after this many kills, and the next this long after
export const HEX = { size: 2.2, room: 3.7, middles: [0, 1, 1.9], fade: 1.6, first: 2, gather: 1.9, throw: 0.55, rest: 6, view: 0.35, lost: 5, hop: 15, at: [38, 68], up: [20, 32], far: 130, drift: 3, arm: 1.7, hold: 2.2, lunge: 36, hit: 1.4, come: [[0, 0], [8, 1], [20, 2]], every: 30, soon: 5,
  // Her sisters (coven.js), smaller versions of the two other big ones. `sun`: one wave of five icicles, by the same rules as GRAND.sun. `dead`: how long she takes to get somebody up (s), how near to him she has to be, how long she rests after, and how far from you she turns up (m).
  sun: { build: 1.4, bursts: 1, gap: 0, grow: 4, rest: 2, speed: 130, tells: 0.62, bends: 10, back: 160, reach: 40, rings: [[8, 4]], range: 150, long: 3.4, hit: 1.6 }, dead: { raise: 5, near: 26, rest: 3, off: 20 } };
// The ice valkyrie (src/valkyrie.js). `size`: how much bigger than a person she and her horse are (m a unit). `come`, `soon`, `every`: as for the witch. `appears`: how far off (m) she turns up in the sky, at `high`.
// On the horse she keeps `at` meters in front of where you look, `off` to one side (rad) and `above` you, never under `low`, and flies up to `speed` m/s faster than you to get there. A charge starts from between `from` meters off, with you looking her way (`view`) for `sees` seconds.
// `first`: how long she waits before the first charge, `rest`: between two. `cry`: how long the battle cry gives you before she comes. `close`: how fast the spear closes in, on top of your own speed (m/s), `most`: how much of yours she can match. `towed`: how fast she goes with your hook in her. `follow` (lining up), `trails` and `turn` (charging in the sky), `turns` (on foot): how well she keeps up with a change of course, till the last `lock` seconds, when she can't turn at all. `hit`: how near the spear has to come (m).
// `toss`: how hard she's thrown up when the horse goes, `downed`: how long she lies there (s), `her`: how much nearer (m) the horse has to be than she is before a slash goes for it. After a parry she reels for `reel` seconds, thrown `back` from you (m/s) and going `along` at that much of your own speed, which dies by `settles` a second.
// On foot: `run` and `rush` are her speeds, `near` and `tall` how far and how high up you can be for her to charge, `yell` the shorter cry, `rushes` how long she keeps it up, `tired` how long till the next.
// `between`: from the end of one charge to the next cry, whoever's they are (s; it was 5.3 for one alone, and nothing at all with two about). Till `gathers` seconds before it she wheels about in front of you, `wide` meters round at `wheels` rad/s, no faster than `glides`, so you can go after her, unless she's more than `loses` meters behind.
export const RIDE = { size: 3.4, come: [[0, 0], [3, 1], [25, 2]], soon: 4, every: 25, appears: 120, high: 45, at: 38, off: 0.32, above: 12, low: 18, speed: 55, from: [30, 72], view: 0.6, sees: 0.5, first: 1.5, rest: 4, away: 1.3, lift: 60, towed: 16, cry: 0.9, close: 52, most: 80, follow: 9, trails: 5, turn: 1.3, turns: 2.2, lock: 0.32, lasts: 2.2, hit: 1.7, toss: 14, downed: 1, her: 1, reel: 1.5, riposte: 0.5, back: 8, along: 0.7, settles: 0.6, run: 15, rush: 30, near: 32, tall: 9, yell: 0.85, rushes: 1.4, tired: 3.2, between: 10.6, gathers: 2, wheels: 0.9, wide: 16, glides: 34, loses: 70 };
// The big witch (src/bigwitch.js). `size`, `come`, `every`: as for the small one, and `wait` is her `soon`. `room`, `middles`: the spheres that have to be clear for her to fit somewhere. `fade`: how long she takes to spin in or out (s), `first`: how long till she may move on, `rest`: between two things she does, `hop`: how long she stays anywhere, `far`: or till you're this far off (m), `fed`: or till you've been this near for so long (s).
// `raise`: how long raising one of the dead takes (s). `lies`: how long after his death he still can be (s), `keeps`: how many of the dead are remembered, 
// Her claws (`claw`): she winds up for `wind` seconds, long enough before you get within `from` meters of her neck that they come round as you arrive, sweeps for `sweep`, and is done after `done`. `rest`: till the next one. `hit`: how near her hand has to pass (m). `front`: how far behind her you have to be for her not to reach (a cosine). `long`: how far she reaches from the shoulder, in her own measure.
// `most`: how many one chant raises, and `alike` how many of them can be of one hard kind while there's somebody else. `patience`: how long she waits for that many to lie dead (s) before she makes do with fewer. `stirs`: how long a valkyrie who got up waits before she charges (s). `before`, `after`: how long she hangs there before the chant and once it's over (s).
// `near`: this close for `fed` seconds and she moves on. `daze`: how long a star that hits her stuns her (s).
// What ties a queen of the dead to everybody she raised (src/tether.js). `close`: how near each other the dead have to lie for her to raise them together, and `near`: how near to her (m). `again`: how long one of hers lies there before it gets up once more (s). `reach`: farther from you than this (m) those who fly come after you together, she with them, and nobody charges.
// `smooth`: over how long she follows the middle of them (s), `pace`: her top speed (m/s), `eases`: how softly she picks it up, `low`, `over`: how high she keeps, over the street and over a roof (m), `climbs`: how fast she goes up (m/s). `ring`: how far from her a valkyrie circles between charges (m), and `beside`, `besideBig`: a witch keeps.
// `stirs`: for so long before one of hers gets up again the heap cracks and shakes (s), and `dizzy`: how long a giant who just got up waits before he goes for you (s).
export const TETHER = { close: 40, near: 45, again: 4, stirs: 1, dizzy: 1.4, reach: 80, smooth: 3.5, pace: 12, eases: 1.2, low: 15, over: 8, climbs: 9, ring: 22, beside: 14, besideBig: 30 };
export const GRAND = { size: 8.4, come: [[0, 0], [15, 1]], wait: 4, every: 45, room: [[-3.8, 5.6], [0, 4.8], [4.5, 4], [8.5, 3.2], [12, 3.2], [15, 3.2]], low: [10, 14, 19, 26], fade: 1.8, first: 6, rest: 3, hop: 16, far: 130, fed: 6, raise: 6.5, before: 2.2, after: 4, lies: 120, keeps: 6, most: 3, alike: 2, patience: 14, stirs: 3.5, near: 16, off: 24, daze: 2, ice: { gather: 0.9, throw: 0.3, rest: 0.6, out: 3, thaw: 1.5 }, /* the glacier's stars: one every 1.8 s (`gather`, `throw` and `rest` together), however many are still out. Mike: "should fire like twice as often", and "should be able to shoot another while the first one is still out". `out`: the most that can be after you at once. `thaw`: she leaves you alone this long after you break out of the ice (s) */ sun: { build: 1.7, /* was 3.2. Mike: "the build up to it, could be faster" */ bursts: 3, gap: 1.1, grow: 5, rest: 1.5, speed: 130, tells: 0.62, bends: 14, back: 160, reach: 40, rings: [[6, 3.4], [12, 6.8], [18, 10.2]], range: 170, long: 7, hit: 1.8 }, /* the winter sun's icicles. `build`: how long she lights them (s), `gap`: between bursts (s), `grow`: how long till her fan is back, and she can't do a thing meanwhile (s), `rings`: how many icicles are in each ring of a burst, and how far out it is when it gets to you (m), with no gap between them big enough to slip through. `speed`: how fast they fly (m/s), and `tells`: the ting comes this long before they get to you (s), so a slash from then till 0.3 s before sends them back. `bends`: at most this far (m) is added for the turn you're in */ claw: { from: 6, wind: 0.55, sweep: 0.2, done: 0.45, rest: 0.9, hit: 1.5, front: -0.35, long: 0.68 }, turn: 1.1, quick: 9 };
// How her spell hunts. One speed all the way. It heads straight for her, never for where she's going (Mike: "the ice tracker should always just get launched right at you, regardless of distance"), and turns slowly (`turn`, radians a second): fly at a wall, turn away late, and it smashes into the wall. Mike: "it can't turn that fast, so it just hits the wall". `back`: once it's sent back to her.
// `view`: she only starts a spell when you're looking her way (the cosine of how far off), and after `lost` seconds of not being seen she turns up where you are looking.
// She and the laser giants take turns, so "hide or go fast" and "stand and hit it back" never come at once. `turn`: how long one kind waits before the other kind holds off for it.
export const TURN = 4;
// For its first `fresh` seconds it turns up to `quick` faster.
export const HUNT = { speed: 40, turn: 0.7, quick: 7, fresh: 0.6, life: 9, back: { speed: 320, turn: 26 } };
// Sending things back (src/parry.js). Her spell goes after whoever is within `off` degrees of her aim, up to `far` meters off. The beam goes straight, to a part within `off` degrees or `near` meters of her aim. `neck`: the neck counts as this much nearer to her aim than it is.
// `reach`: how near his beam has to be (m), `late`: how long after the slash it still counts, `lasts`: how long the beam then goes on at least (s). `hits`: how near the spell has to get (m), `tires`: when it stops missing him (s), `gone`: when one with nobody to chase is over (s).
// `window`: a slash has to be going at some moment of this long (s), from when the laser comes out of his eye, or up to when her spell gets to you. The same for both and for every slash. Mike: "Laser parry window should be same size as other. All windows same size". `meets`: at most this long for a spell to reach the blades, `blade` meters out. `strike`: how far into a slash (s) her axes are out in front, so that's when they meet it. `after`: how long after that the beam goes back out. `freeze`: how long the picture stops as they meet, and nothing runs slow after it. Mike: "parry should have a very short freeze frame no slow mo".
export const PARRY = { spell: { off: 25, far: 260 }, beam: { off: 5, near: 2.2, far: 400 }, neck: 0.6, reach: 4.5, close: 7, /* met this near the witch (m), her spell was never seen flying, so it's an ordinary kill and not `returned` */ window: 0.15, sweep: 0.16, /* how much of a slash (s) parries, from its start: half of `SLASH.releaseTime` */ meets: 0.06, blade: 2.2, strike: 0.05, after: 0.04, freeze: 0.45, lasts: 0.7, hits: 1.8, others: { neck: 1.5, limb: 1.2, body: 0.4 }, tires: 2.5, gone: 4 };
// Out of hearts to it, you're a block of ice: `stand` till it breaks standing still, `most` in the air, `slide` along the ground. `knock`: losing this much speed at once shatters you (m/s).
// A block of ice she can tap her way out of takes `STRUGGLE.ice` taps, fewer than a hand, because she's falling meanwhile. It melts by itself after `melts` seconds. `crash`: a hit that takes more speed than this (m/s) breaks it and costs `HEARTS.crash`.
// In a giant's hand the ice comes first, and his clock runs at `held` of its speed meanwhile. `safe`: a moment after breaking out when nothing gets her.
// `crash`, `headOn`: in the ice she breaks on a surface she hits faster than this straight into it (m/s), and within this many degrees of head-on, which is the same line as between a slam and a wall run. Any flatter and the ice slides along it. Mike: "high velocity and almost normal to the surface".
export const FREEZE = { stand: 0.9, most: 4, slide: 0.8, knock: 6, melts: 5, crash: 24, headOn: 18,  held: 0, safe: 0.5 };

// Past the outer edge of the big wall: over `from` m/s she flies on out, and the wind brings her back, `pull` (1/s2) times how far out she is and at least `least` (m/s2), up to `home` m/s.
export const EDGE = { from: 9, slip: 0.4, pull: 5.5, least: 14, most: 220, home: 34, over: 4, lift: 280 };

// Giants come faster the longer you last. Each list is [seconds into the run, value], straight lines between.
export const SPAWN = {
  warriors: [[0, 0], [2, 0.34], [10, 0.5], [25, 0.67]], // the share of new giants that are warriors, by how many you've killed, dealt out evenly rather than by luck
  armor: { from: 2, to: 30, bare: [0.3, 0.1], both: [0, 0.2], legs: [0, 0.8] }, // what a new warrior wears, at `from` kills and at `to`, in a straight line between: how often both arms are `bare` or `both` armored, else it's one of them, either side, and how likely armor is on each leg. One leg at least is always bare. Mike: "Let's allow a bare hand", "Don't do both hands always armored"
  group: [[0, 1], [6, 2], [16, 3]], near: 45, // how many come together, by how many you've killed, and how close the others are to the first. Mike: "spawn in groups" as time goes on
  start: 2, from: 90, apart: 100, // how many are in town when you begin, how near the first is, and the room between them
  alone: 75, most: [[0, 2], [75, 3], [150, 4]], // a gentle start: until your first kill, or this long, only the nearest one comes for you, and there are never more than `most` alive, or one more than you've killed
  wait: [[0, 18], [360, 7], [720, 4]], alive: [[0, 4], [360, 8], [600, 10]],
  cripples: 4, // this many that can't come after you any more don't count toward `alive`, so cutting them down and leaving them never empties the town
  few: [[0, 1], [120, 2], [300, 3]], soon: 2.5, // with fewer than this many left to fight, the next is never further off than `soon`
  rest: { from: 90, every: 90, time: 20 }, // breathers, when nobody arrives
  ring: [60, 110], clear: 60, inView: 0.5, // they climb out of the snow this far from you, and the rest of a group never closer than `clear`
};
