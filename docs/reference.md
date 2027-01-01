# How the movement compares with the reference

The reference is Roark's Attack on Titan Fan Game, v0.2.0. Its movement values and the order of its
physics step were read from the game itself. This table is what the game is tuned to. None of its
files or code are in this repository.

A changed value always has a reason. Units are meters, seconds and degrees.

## Movement

| What | Reference | Here | Why it's different |
|---|---|---|---|
| Physics step | 0.02 | 0.02 | |
| Gravity | 13 | 13 | |
| Top speed, level / vertical | 60 / 50 | 90 / 90. The hook’s pull and the keys still run out as they did at 60 | Mike: "raise to 90" (2026-12-26). `LIMIT.reel` |
| Run speed | 10 | 10 | |
| Jump speed, standing / running | 7 / 8 | 7 / 8 | |
| Jump windup, standing / running | 0.33 / 0.31 | 0.327 / 0.308 | |
| Hook range | 70, plus half your forward speed | same | |
| Hook flight speed | 250 | 250 | |
| Where a hook can go | ahead of the body | anywhere you aim, in range | |
| Reel pull from a standstill | 45 | 34, starting at 45% of that and all there after 0.3 | My note: reeling pulled too hard |
| Reeling | hold Space | by itself, hold C to stop | My ask |
| Reel multiplier, two hooks / one | 3.15 / 2.7 | one hook: 3.15 in a giant, 2.52 in anything else, and for the first half second only a fifth of the part that would drag her off her line | In the town a hook should swing her, and pull a tiny bit harder than one hook did (2026-12-26). A giant pulls her straight in. In the town the rope hangs loose until she's passing the hook, then goes taut and winds in, so she sweeps round a corner instead of into the wall (Mike: "feels too strong, hard to round corners", 2026-12-26). Swinging past a hook in the town keeps all your speed, turned toward it (`SWING`); flying away from it still stretches and springs back |
| Downward pull while reeling, two hooks / one | 4 / 6 | 4 in a giant, 6 in anything else | Same |
| Downward pull while hooked, not reeling | 15 | 15 | |
| W and S while gassing on a hook | nothing | W adds up to 11 of push where you look, S takes 30% off the pull and pushes back | My note: more control of my airspeed, but not much. The `feel` gym page changes both |
| A and D while gassing on a hook | bend the pull a little | bend it twice as much, and push that way too, with or without the reel | Same. Until 2026-12-25 the push was missing with A or D alone and went the wrong way with S |
| Sideways speed kept each step while reeling, two hooks / one | 0.92 / 0.97 | 0.92 in a giant, 0.97 in anything else | Same |
| Letting go of a hook | keeps your speed | keeps your speed | |
| Free air push | 25, uses gas | 25, but only adds speed up to 16 m/s after 1 second off a hook. No gas | Air movement is free, and it shouldn't be faster than hooking |
| Main gas tank | 1,000 units, no gauge, running out does nothing | none | It never mattered in play |
| Dash | a push of 35 over 0.3 s, turned toward the way you fly, that slows your other speed | one kick of 16, all of it up to 20 m/s and none from 40 (`BURST.push`). Forward goes where you look, back exactly away from there, and both keep `(1 + cos) / 2` of your speed, by the angle between the way you fly and the dash (`BURST.carry`): all of it straight on, half sideways, none straight back. Left, right and up only change the speed along their own line | Mike: "back right momentum and then a w dash should not give you all that momentum forward", "based on angle or dot product or trig" (2026-12-31) |
| Dash along the ground | none | the same kick, but she comes out of it at 27 or more, from standing too, and 0.3 more for each m/s she had (`BURST.ground`); past about 16 that is no more than in the air. She slides on her knees and is up and running again at 16 (`KNEE.dash`) | Mike: "when you W dash on the ground, you end up sliding very slowly, which is unsatisfying" (2027-01-01) |
| Dash up | rises for as long as you hold | one press, one kick | Mike's ask |
| Burst tank, use, refill, wait | 100, 110 a second, 75, 1.5 | six runes, one a dash. One comes back every 6 s wherever she is, none while a slash is held. A cut gives one, and so does a kill | Mike: "make runes more expensive", "2 runes for a kill, 1 rune for a cut, and you also get them slowly over time", "6 runes" (2026-12-26). Scripted players: at one per 4 s, dashing alone scored more than mixing in the hook. At 6 s the mix wins |
| Time between dashes | 0.75 | 0.25, and as long after a jump before the first | One dash can cancel another, but not by accident (2026-12-26) |
| Safe at the start of a dash | none | 0.2 s (`BURST.safe`): nothing hurts or grabs her, and she's see-through for just as long (src/art/thin.js) | Mike: "Let's get some iframes on the dash. Pretty brief" (2026-12-27) |
| Double tap window | 0.2 | 0.2 | |
| Hard landing starts at | 20 | 20 | |
| Field of view, slow to fast | 60 to 70 | 60 to 70 | |
| Camera distance at 10, 20, 40 and 60 m/s | 3, 6, 8, 10 | same | Ours stopped at 8.5 until my note that gassing felt different |
| Wall runs | speed only, no key needed, gas jumps off | a key held toward the wall, run along or up it, brought up to 25 or more sideways with a small boost (none from 34), losing about 4% of that a second, a slight pull toward a wall within 2.2 m, up to 50 degrees of looking away, a jump off that adds 13 (a dash adds 16), up speed kept (0.6 of gravity on the way up, then a slow sink), on along the next house over a step of 1.2 m or a gap of 7.6 m, on round a corner if you look or steer well round it, bent up or down by looking up or down (`RUNWALL.bend`), pulled along the wall toward a reeling hook, back too once she's past it (Mike: "reel should generally have influence on wallrun"), and a climb that keeps nine tenths of all your speed. Within 18 degrees of straight on at 16 or more, not steering along it, you slam and hold for most of a second, and a jump in the first 0.8 s is the big flip, with the speed you came in with (all of it) and a burst's surge on top, through the crosshair once you've turned away, and with your axes charged for 1.5 s. Any other touch in the air is a slide down it, which keys along it turn into a run | I wanted a parkour wall run (2026-12-25), faster, more forgiving and with a strong jump off (2026-12-26) |
| Reeling into a wall | stops you dead at the hook | W held carries your speed along or up it, and a hook you ran past lets go | Hitting a wall killed the flow. No key held still stops you |
| Hooks near a giant | go exactly where you aim | snap to a neck within 4 degrees, or a body within 3, unless you turn it off | I asked for a little snap (2026-12-25). Lines in `SNAP` |
| Climbing a wall | none | rising at 5 or more toward a wall runs you up it with that speed, a dash included. No key needed from 7 up. With a key held it never runs out: up is 75% of the speed along it. Facing the wall, the keys run her any way over it but back the way she came: up is as far round as they take her, and pressing back brakes her. Holding toward it from a slide runs her up. A hook ahead and above swings her round it over the wall, and she runs back the other way, which nothing but a hook does, with the camera coming round (`face`, `round`) | I wanted any upward speed into a wall to become a climb |
| Hooked against a wall | none | the rope pulls her exactly as in the air: she goes past the hook, stretches it and springs back. Her legs only add speed the way a key asks (`runRoped`), and Space jumps off it | Mike: "hook should have the same physics during wallrun. it's just that wallrun adds velocity" (2026-12-27) |
| Laser and his head | none | the beam leaves at most 30 degrees from where his head points (`STARE.eye`), his head comes round at 1.4 rad/s, and the light grows only while you're within reach of the eye | Mike: "a maximum angle that the eye can rotate along his head" (2026-12-27) |
| Laser and trees | none | a pine hides her from the laser giant, but his beam goes through it and takes it down (`burns` in trees.js) | Mike, 2026-12-27 |
| Sending shots back | none | any slash whose blades are sweeping (its first 0.16 s, `PARRY.sweep`, not the follow-through) at some moment of a 0.15 s window (`PARRY.window`), the same for both: from when the laser comes out of his eye, or up to when her spell gets to you. The picture stops for 0.2 s as they meet (`PARRY.freeze`), and nothing slow after it. The beam goes on from where she met it | Mike: "Laser parry window should be same size as other", "very short freeze frame no slow mo" (2026-12-28) |
| Laser and other enemies | none | his beam kills whoever else it touches, anywhere on the body, armor or not, and it counts as hers. Sent back it does the same to everyone in its way. Only the boss is spared: "Friendly Fire", +600 (`burnsOthers` in parry.js). It goes on through all of them, to her or to a wall, and two or more with one beam pay "Collateral" too, +400 for the second, +800 for the third (`SCORE.collateral`) | Mike: "you could trick him into lasering people" (2026-12-27), "lasers should go right through enemies and be able to collateral them" (2026-12-31) |
| Sliding over a roof | follows the ground | at 18 or more she flies on off the ridge the way she was going, slower she slides down the far side | A fast slide up a roof should carry on (2026-12-26) |
| Giants as walls | no | every wall move works on their legs, back and chest, and moves with them. Not on hands or head | I wanted to be able to wall run on giants (2026-12-26) |
| Knee slide | from 45 m/s down to 25 | from 19 m/s down to 11.5, whichever way you face, and you can steer it hard, brake it or stretch it | I wanted it on any fast landing, with more freedom in it |
| Camera lag in the air | a tenth of the way to where you were 0.6 seconds ago | same, but never through a wall | Same note. Ours only lagged 0.2 seconds |
| Camera and walls | not compared | a ball on an arm, never inside anything solid. Big still things shorten it after a quarter second of hiding her, and along a wall or roof it steps out from it instead. A giant does after 0.45 seconds. Thin things may pass in between. Nothing turns see-through | I asked for this (2026-12-26) |

## Slash

| What | Reference | Here | Why it's different |
|---|---|---|---|
| Control | press to slash | hold to ready, release to slash | My choice, from the reference's mod |
| Hooks or dashes while readied | cancel it | keep it ready | Readying should never cost you movement |
| Tapping | slashes | slashes | |
| Hooks on release | let go if a titan is within 30 along the aim, or right beside you | stay on. Only touch lets go of them | Mike: swinging shouldn't cancel the grapple (2026-12-25) |
| Hands | hooks come from the hips, both hands always free | one hook, which is the three-bladed axe on her wooden right arm. While it's out, her left axe cuts everything, necks too. Charging never lets go of the hook. A kill does, if it's in that giant | Mike: one grapple looks better (2026-12-25), and whether you're hooked makes no difference to a kill (2026-12-26) |
| Slashing | any slash kills | one slash, the same with one axe or two. It winds up for 0.3 s (`SLASH.windup`), then waits as long as it's held. A tap finishes the wind-up and swings. With the hook out she cuts with one axe, and when it's let go the other joins in. It reaches 1.2 times as far as the base. One slash counts once on the same thing. It cuts what the blades go through (`brush` in game.js) | Mike: "there's a bit of a startup time on all slashes", "making 1 and 2 handed the same makes sense" (2026-12-31) |
| One swing, several giants | one target | cuts one target on every giant it reaches | Mike, 2026-12-26 |
| Hook button still held after a slash | fires again | same | |
| Releasing during a dash | the burst cancels the slash | it cuts | A release should always cut |
| Side the slash comes from | the side the target is on | the side it will be on as you pass, and it only flips when that's clear | My ask, without flicker |
| Letting go early | up to 14 frames on the nape, 8 on a heel | up to 19 frames (0.32) on anything | My ask: spacing decides, not timing |
| Letting go late | misses | cuts up to 0.2 after the closest point | Same |
| Letting go when what she's going for is in reach | | always cuts, even if the giant shifts aside. Nothing on screen says what a slash would cut or when, and only the hook has a mark | Mike: "get rid of the whole thing that shows what you're about to chop and when it's good" (2026-12-31) |
| A wall jump with W held | | goes where she faces, up to 45 degrees off the wall, a little further with the key away from it, and within those 45 degrees as high or low as the crosshair, off a climb or a slide too (`aimJump`). Looking further off the wall it is the plain jump, a little up | Mike, 2026-12-27, "it sends me above where I’m looking" and "should only apply within that 45° cone", 2026-12-31 |
| A block of ice hitting something | | breaks only over 24 m/s and within 18 degrees of head-on, else slides on | Mike, 2026-12-27 |
| Nobody left in town | | the next one comes at once | Mike, 2026-12-27 |
| Angle of the slash | sideways | sideways flying level, up to straight up or down when you climb or dive | My ask |
| Slowest speed that cuts, nape / knee | 20 / 15 | none, and you can cut from the ground | My ask |
| Nape test | when you enter a trigger zone | swept path within 2.5 m, every step | The zone could be skipped at high speed, and I asked for more room |
| Refresh rate | some rules ran once per frame | every rule runs 50 times a second, and presses count from the moment they happened | My rule: physics never depend on refresh rate. Only a frame longer than 0.1 seconds slows the game down |

## Titans

| What | Reference | Here | Why it's different |
|---|---|---|---|
| Height | about 15 | about 15 | |
| Chase speed / wander speed | 8 / 6.7 | 6 / 5 | They're giants, so I made them 25% slower |
| Turns, arm swings, starting and stopping | full speed | 25 to 40% slower | Same reason |
| Reach | 7.1 | 7.1 | |
| Grab can catch you from / to | 0 / 0.67 after it starts | 0.7 / 1.19 | A slower, readable reach you can dash away from |
| Noticing you | builds up over a few seconds, slower from behind | same | |
| Big turn on the spot | at most every 2 seconds | same | |
| Hand follows you for | the whole swing | the first 0.55 | Flying straight gets you caught, a dash in the windup saves you |
| Bite at someone going for the front of its neck | none | once it has noticed you, unless you come faster than about 40. One that hasn't noticed you only does it within 16, so a fast dive still wins | My ask: going for the front should be a gamble |
| Bite | when you're within 3.9 of the mouth, once it has noticed you | within 3.4 even if it hasn't noticed you, with half a second of warning | My ask: going near its mouth should get you bitten |
| Bite and the face | none | only while its face is within 50 degrees of you, counting how far the head has turned (`faces`, `GIANT.gaze`) | Mike: "it would be better if he was facing me" (2026-12-27) |
| Coming straight at its face | often grabs first | keeps its hands down and times the bite | Same. The grab always won, so nobody got bitten in flight |
| Heel cut | falls to a knee for 30, still grabs in front | up again after 5, from the back of the knee down to the heel. Any slash cuts the ones it reaches. With both gone it sits down with its neck open from behind. The other heel while it's on a knee tips it over | Shorter keeps it exciting |
| Running on past the hook on a wall | | reeled right up to it and running on, the rope gives about 20 m and brings her back to it. It never lets go by itself (`back` in `RUNWALL`, `springBack` in src/wallrun.js) | Mike: "super stretchy", "the hook should never let go unless I let go" (2026-12-27) |
| Past the big wall | an invisible wall | she flies on out, and a wind off the plain turns her round and brings her back over it, harder the farther out she is (`EDGE`, `bounds` in src/city.js) | Mike: "you dash through him and then you hit the invisible wall" (2026-12-27) |
| Super Jump, after a wall slam or a hard landing | nothing | till she can move again, Space, and only Space, gives back all the speed she came in with and a dash's push on top. Nothing in the game slows time, and only a hit, a kill or a parry stops the picture for a moment. A Super Jump leaves right at the crosshair, and only at a neck a little over it, for the fall | Mike: "Let's keep super jump, but no slow-mo. And no blue aura." (2026-12-31) |
| Hand cut | release within 6 frames of the grab, 15 to heal | same, but not if you slashed in the last 0.5 | Mashing slash shouldn't work |
| Eye cut | none | holds its face for 0.8, then swings wild for 5 | My ask |
| Getting out of its hand | often impossible | tap F fast: 8 taps the first time, 22 the second, 40 the third, easing off over a minute each | My ask |
| Taps to get out of a grab | none | 8 with every heart, 16 with one gone, 24 on the last. The ice takes 8, or 11 with one gone (`STRUGGLE`). Grabbed in the ice, his clock waits till she's out of it, and the grab is as hard as before the spell | Mike: "the lower your health is, the harder it is to mash out of stuff" (2026-12-27) |
| Rest between grabs | 1.5 | 1.5 | |
| Cutting the neck from the front or side | the head blocks it | kills. Eyes can't be cut, so a slash at the face that doesn't reach the neck does nothing | The axes take what they go through |
| Time held before being eaten | 4.6 | 4.6 | |
| Kick, swinging arm and stomp | none | a kick or an arm throws and stuns you, for 2.6 in all, and it can pick you up while you are. A stomp kills | My ask, and "stomp should kill" (2026-12-26) |
| Hearts | none | three. A kick takes two, a swinging arm or a grab one, though a grab never takes the last. Every kill gives one back. Nothing else does (`HEARTS`) | Mike: "just health. botw-like hearts", "1 heart per kill" (2026-12-26) |
| Warriors | none | none for the first two kills, then a third of the giants, two thirds from 8 and nearly all from 15 (`SPAWN.warriors`). Armor mostly on one arm, either side, and the other hand bare; sometimes on neither, later now and then on both; on a leg more often the more you've killed, with one leg at least always bare (`SPAWN.armor`). From the front they swipe with the arm on the side of their body you're on as they start, left or right even by a little (`GIANT.strike`; their body trails their head by 8 degrees, so there is a side): a slash on the twinkle meets an armored arm in a clash, which breaks the armor, stuns him and throws her back, and takes a bare hand off. Down on one knee they do the same. One slash breaks a piece, the next cuts what was under it, and it never comes back. They see you almost at once from the front, 50 to 120 off, and hear you from behind a little later (`GIANT.wary`). They roar to call others | Mike's two kinds of giants (2026-12-26), "random which armor a warrior has, and each armor piece becomes more likely over time" (2026-12-31) |
| Stunned | none | one time for all of it, in the air and on the ground (`STUN`): 2.6 s, or 0.7 s for a wild arm. She bounces off walls, and the camera is left alone | Mike: "a concept of total stun time", "bounce off of walls", "Just don't fuck with the camera on stuns" (2026-12-27) |
| Standing on giants | none, she falls through | his head or helmet, shoulders and back are solid from above (`DECKS`, `giant.decks()`), and his arms and legs when he's down. She lands on them when she isn't slashing, hooked, dashing or going faster than 14 m/s along (`STAND.fast`), rides along, and a jerk faster than 14 m/s throws her off. His head is as big as it looks for flying into, and she glances off it, except with Slash held or in a Super Jump, when only its middle is in the way. Neck cuts land as often as before, measured from every side | Mike: "It's just geometry" |
| Laser giant | none | from five kills, one sits on top of the big wall, clear of the big rocks of ice in it, or, half the time, on the ridge of a house (`roofSeats`), two from 12, three from 20, four from 30 and six from 50 (`STARE.come`). His own eyes shut and a third one opens in his forehead, a thin light follows you, and after about 3 seconds the beam goes off and takes two hearts. It can't hit you behind something solid, or while you go faster than 40 m/s (`STARE.dodge`), when his light goes faint. Cut the open third eye and he blows up (Third Eye, 600 more; 500 for any laser giant). His neck and hands can be cut too (`STARE`, src/starer.js). Any slash as the beam comes out sends the beam straight where you aim, with a little help, and it kills whoever it hits | Mike: "either have to get to cover or we have to be moving super fast" (2026-12-26) |
| Witch | none | from eight kills, one spins and fades in up in the sky, two from 14, three from 22, four from 35 and five from 50 (`HEX.come`). She hardly moves, gathers a star of ice for about 2 seconds and throws it. The spell hunts you, and breaks on the first wall or house in its way or on a giant, who takes it like a slash. It goes 40 m/s all the way and turns 2.5 radians a second (0.7 till 2027-01-01), so swinging about at an ordinary speed doesn’t shake it, and a house in between, flying faster than it or a late turn at a wall does, for 9 seconds (`HUNT`; Mike: "just have constant projectile speed"), takes one heart and turns you into a block of ice. You keep your speed and tap out like out of a grab; left alone it melts in 5 seconds. A crash that takes 24 m/s off you in the ice breaks it and costs another heart (`FREEZE`). A giant can grab the ice: tap out of the ice, then out of his hand. On your last heart you freeze solid, fall and shatter. Any slash sends the spell off again at 320 m/s round anything in between, after whoever is nearest to your aim (within 25 degrees, else straight on). It hits like a slash with both axes there: a neck kills, her too, and a limb comes off (`PARRY`, src/parry.js). Any slash anywhere on her kills, with one axe or two. She has no hands or legs to cut and isn't solid. Hook her and you go to her; she stays put. She casts from behind you too, with a mark at the edge of the screen (`BEHIND`). Nobody who shoots or charges begins within 0.6 s of another (`TURN`). About every 15 seconds she fades out slowly and comes back somewhere else, and you can hit her while she does (src/witch.js, src/art/hex.js) | Mike: "seek you more aggressively and quickly", "a regular supercharge should parry", "it would freeze you if it kills you", "a slow teleport", "witches should die in one hit" (2026-12-31), "pull each other together a little bit" |
| How many at once | | grows with your kills, each kind by its own numbers (`come`): at 50 kills 6 laser giants, 5 small witches, 3 big ones, 3 valkyries, and 4 from 60. From 100 kills twice as many, and 2.5 times by 250 (`CROWD`); giants on the ground stop at 1.6 times. Whoever a necromancer raised never counts. Only a big necromancer raises big witches, and nobody raises another necromancer | Mike: "after like 100 kills... We can make the spawn limits go crazy", "Resurrection should not care about limits at all" (2027-01-01) |
| A climbing laser giant’s hand | | a slash that takes his hand or foot goes on into his neck if that is within reach at any moment of it, and his neck can be reached from 3 m farther than usual (`REACH.hangs`) | Mike: "I end up just chopping the hand instead of the neck" (2027-01-01) |
| How many go for you at once | | each needs a token to begin, and gives it back when the attack is over (`TOKENS`, src/tokens.js): one laser, one spell and one charge early on, 2, 2 and 1 from 12 kills, 5, 5 and 2 from 30, 9, 9 and 4 from 100, so from 30 kills it's as busy as without them (`TOKENS.on` false turns them off). The next one goes to whoever has the best shot, and waiting counts, so some still come from behind you. No two begin within half a second. Raised ones use the same tokens. Hands, bites and claws need none | Mike, about Doom’s demons doing this: "Yeah, let's try that" (2027-01-01) |
| Big witch’s claws | none | come close from the front and she claws at you with a bare hand, on a warrior’s swipe’s times: wind-up up to 0.75 s (`GRAND.claw`), and a star and a ting 0.56 s before it gets to you (`GIANT.strike.tells`). Slash while the star is on and the hand comes off, and the same slash goes on to her neck. Otherwise it knocks you away for a heart | Mike: "The witch hand attack should also have a twinkle for the parry thing, but it should be like a bare hand situation" (2027-01-01) |
| Witches’ heads | none | all of them, big and small, turn their heads to look at you, up to 66 degrees round (`GAZE` in src/art/witch.js) | Mike: "Witches should turn their head to look at you, especially the big ones" |
| Valkyrie on foot | none | from ten kills one drops out of the sky into a street now and then, without a horse, one at a time and at least 60 s apart (`RIDE.foot`). She doesn't count as one of those who fly. `?meet=valkyriefoot` | Mike: "maybe we could just have some Valkyrie spawn in on the ground directly, but very rare" (2027-01-01) |
| Wolf | none | none come since 2027-01-01 (`WOLF.on`; Mike: "wolves are just really boring"). `?meet=wolf` brings one: he hunts you over streets, walls and roofs as fast as you go, leaps at you every few seconds and snaps when he's next to you, a heart a bite (`WOLF`). He falls much harder than you do (`WOLF.pull`). Head on he bites first; in the leap his neck is open, so slip past beside his jaws and slash. A foot off drops him on his side, two keep him down. Ramming a wall stops him, but the fight doesn't need it |
| The hook on a flyer or a wolf | none | drawn on the nearest spot of the skin you see and stays there as it bends (src/art/stick.js); what pulls her is still the spot on the rules’ rods | Mike: "when you hook a Valkyrie, usually your hook ends up just floating. It should stick to the actual geometry" (2027-01-01) |
| Hanging around its body | nothing | after 3.5 it reaches back for you | My ask |
| Hitting a titan's body | halves your speed | halves your speed | |

## Score and pace

| | Reference | Ours | Why |
|---|---|---|---|
| Score for a kill | damage from speed | 100, up to 750 for speed, 400 out of a jump from a slide or off a wall with nothing else after it (Slide Jump, Wall Jump), 200 more when the slide jump left a slope or a roof (Stunt Jump), 300 straight out of a dash, 200 out of a Super Jump and nothing off the hook, 6 a meter up to 500 for how far away that dash or jump began (Long Shot, from 15 m), up to 300 for coming at his front (Head-On, `SCORE.front`). 300 for a warrior, 200 for one that never knew you were there (Stealth). Half on a kneeling giant, times how many you've killed within 5 seconds of each other. Up to 250 more for flying 2 to 5 seconds with no hook and no dash. A cut pays 30 and a quarter of the same bonuses | My ask |
| Kill ranks | none | by what the kill paid, streak and all: Melted under 700, Sliced and Iced from 700, Shattered from 1,200 (`RANK`). A plain hook kill pays about 930, a dash kill 1,400 to 1,800 | Mike: "a score threshold thing", "let streak contribute" (2026-12-26) |
| Score for other cuts | none | 30 for eyes, a leg or a hand, once each per giant | They should be worth something |
| Giants at the start | not compared | 2, far apart, and only one comes for you until your first kill or 75 seconds | New players died before they learned to fly |

## Controls

WASD is the reference's. Right mouse hooks and left mouse slashes, with F as a second slash key. Space jumps, and in the air it dashes
up. A double tap on a direction dashes that way, and C stops the reel. Reeling, hook spread and the
giants-only aim have no key. Every key can be changed under Controls, and the choice is saved (`src/keys.js`).
