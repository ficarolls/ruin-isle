# Build: slices, owners, contracts

For the people and agents who build this change. The product is in `story.md` and `world.md`, the reasons in `design.md`. Where this file and `design.md` differ, this file wins: it holds what the design review of 2026-12-22 changed (codex gpt-6.2-sol, five parts, all REFINE, none WRONG).

## Slices in stack order

| # | branch | delivers (tasks) | waits for |
|---|---|---|---|
| 1 | `game/isle-ground` | 1.1-1.4, 1.8 | - |
| 2 | `game/isle-powers` | 2.3, 2.4, the engine of 2.6, the fight harness | 1's contract commit |
| 3 | `game/isle-toys` | 1.5-1.7 | 2 |
| 4 | `game/isle-cast` | the ten models of the meadow and the heroes | - |
| 5 | `game/isle-talk` | 2.2, 2.10, 2.11, 3.2, the story controller | 3, the prologue's story |
| 6 | `game/isle-meadow` | 2.1, 2.5-2.9, 2.12, 2.14, 8.6 | 5, 4, the whole prologue |
| | **the author plays the meadow and says yes** | | |
| 7 | `game/isle-hearth` | group 3 without 3.2 | 6 |
| 8 | `game/isle-cast-2` | the fourteen other models | 6 |
| 9-12 | `game/isle-forest`, `-hunt`, `-cave`, `-shore` | groups 4-7 | 7, 8 |
| 13 | `game/isle-summit` | group 8 | 12 |
| 14 | `game/isle-hour` | group 9, what an agent can do | 13 |

## Owners

- **ground**: `src/geometry.js`, `src/space.js` (new: height overlap), `src/glide.js`, `src/levels/isle/index.js`, `src/levels/isle/yard/`, `src/levels/ground.js`, `src/levels/index.js`, moving, jumping, falling in `src/sim.js`, `src/input.js` and the recorder's inputs, `src/view/view.js` (streaming), `src/view/stages/index.js`, `src/view/stages/isle/` common parts (one sky, light, colour wave, plain terrain), `src/view/light.js`, `src/camera.js`, `tools/bench.py`, the part key of sound residency.
- **powers**: `src/arsenal.js`, `src/cards.js`, `src/guardian.js` (new), `src/shadow.js`, `src/enemies.js` with its height side, `src/harm.js` (new), striking in `src/sim.js`, glints and arms views, `src/lab/fights.js` harness.
- **toys**: `src/toys.js` (new), `toys.js` of a part, `src/view/toys.js`, the grass memory texture.
- **talk**: `src/story.js` (new, rules side), `src/app/`, `public/index.html`, `public/style.css`, `src/metrics/`, save.
- **cast**: `tools/<model>.py`, `public/*.glb`, their `CREDITS.md` rows.
- **place lanes**: `src/levels/isle/<part>/`, `src/view/stages/isle/<part>/`, their sound and music rows.
- `src/tuning.js`, `src/lab/`, `docs/`: each lane adds its own block. A lane that must change a file of another owner keeps it to a hook and names it in its report.

## The step

`input → moving supports carry their riders → hero moves → foes move → blows of the hero → toys (fire, falls, fuses) → blows of foes → harm settled → parts and story → autosave marks`. A thing that dies in a step still lands what it had already begun in it. Old places keep their present order.

## Contracts

```
run.level 'isle'   run.part 'meadow'|...            the part the hero stands or flies in
run.parts[part] = { step, stepTick, story, gates, anchor, done }     each part keeps its own; run.story is the current part's
run.powers { spear, flame, hammer, dawn }  run.lit [parts in order]  run.arts { counter, plunge, finish }  run.charge
run.world { fallen: { id: dir }, broken: [ids], cells, toys }        run.friends { odd, pip, dorn, mirel, nib }
run.tale { phase, memory: null|1..4, hunt: 'none'|'pending'|'active'|'done', quietUntil, over }
ground.floor(x, z, y, run) -> { y, id, move } | null                 highest support not above y + .5
body = { x, z, y, tall }   mark and solid have low and high          defaults make old places flat as before
input = { x, z, strike, dash, jump, run, power, jumpHeld, powerHeld }   held keys are recorded; old records lack them
harm(run, target, { amount, way, source, id, x, z, y })              the only door for hurt: blows, fire, falls, blasts
toys.hit(run, blow, events)  blow = { id, by, weapon, flame, power, dir, shape }   one blow touches one thing once
guardian = { name, hp, parts: [{ below, moves, enter }], moves: { id: { tell, hits: [{ at, shape }], near, far, glint, open } } }
events  break {id,kind} ignite {x,z} topple {id,dir} noise {x,z,y,r} light {part,n} power {name} art {name} say {line} down {way}
ids     meadow 1-999  hearth 1000-1999  forest 2000-2999  cave 3000-3999  shore 4000-4999  summit 5000-5999
```

### World

1. **Loading never touches the rules.** Rules of every part are always there. A part has two pictures: *plain* (its true ground, platforms and big shapes in few flat colours, always in memory) and *full*. Late or failed download: the hero walks on the plain picture. No updraft, no wait, no wall. Warm air is a fixed feature of the land.
2. **One full picture at a time.** Memories and the island are never full together. Passages of 40-60 m hide the change. Split of 120 phone draws: full part 56, all plain parts and the bridge 10, hero 6, foes 14, guardian 4, toys 10, effects 8, sky and water 6, spare 6. Phone textures of a part up to 20 MB in the card, shared atlases counted once. Peak while loading counts too.
3. **Leaving a part.** What is won stays (steps, gates, powers, chests). A fight not finished is forgotten and starts again at its beginning; foes never follow into another part. Fires, fuses and falls end on their own wherever the hero is.
4. **Height is real.** Two bodies touch only when they overlap in height too. A blow reaches from .5 m under the feet to 2.2 m above, a fire 1.5 m above its own floor. A thing under a bridge does not feel what is on it.
5. **Standing and falling.** Steps up to .5 m are walked; a lower drop up to .5 m is walked down; more is a fall. Landings are swept, so nobody passes through a floor. A moving support carries first, then the hero moves; pushed against a wall he is moved out, never crushed silently. The height of a fall runs from the highest point since the last support; 12 ticks of open cloak reset it. 9 m and 18 m exactly belong to the milder side.
6. **The safe place** is `{x, z, y, support}`, only on ground or on a thing that is fixed for good, and it is checked again before use. Each part gives an anchor at most 20 s of way apart.
7. **Edges.** Own will stops at an edge for foes, rolls and lunges; a blow throws over it. The hero's walk and run go over.
8. **Unfinished parts** stand behind a black wall at every height that no power opens, also for a flying hero; the wind turns him.
9. **Where one flies from.** The fire bowl of the meadow stands on a new crag of 46 m; range is height difference × 4.6. From it the Hearth is reached at once. A lit fire and the Hearth's camp fire have warm air up to 40 m: through them every part is reached. The old tower keeps its 12 m, its view and its chest.
10. **One sky.** One dome, one cloud texture tinted by the hour, stars in the shader. The colour wave has one radius per part, scaled to its farthest point, and is worked out from `run.lit` after loading, for plain pictures too.

### Fighting

11. **One path for every blow of the hero**, old and new: level contact (mirrors, bushes), foes, toys, gifts. Every old gift says what it does with each weapon. The meadow's mirrors turn as before.
12. **Blows are plain records**, the actor comes as an argument: Tavi, the Keeper and Halden use the same ones. A blow that is the body itself (`body: true` on the move: a dive, a roll, a charge) ends with the body: a foe killed before it lands does not land it; what has left the body (ore, needles, a wave) still lands (driver, 27.12).
13. **Counter.** A fresh press 1-8 ticks before the landing of a white blow that would hit the hero, looking within 60°, no strike press in the 24 ticks before, standing or in recovery. It replaces the strike, ends the whole attack (all its swings) and doubles his next hit on that foe within 60 ticks. Finish goes first, then counter, then plunge, then strike. The glint starts 4 ticks before the window: 12, with help 18 (window 14).
14. **Guardians never die.** Hurt stops at the border of each part of the fight; at zero he wakes. A falling thing is one heavy hit. The four guardians, king and Halden share the engine; the prologue's Shadow moves onto it only if its records stay the same.
15. **Things a fight needs** stand again whenever that fight starts, until the guardian is awake. A guardian may keep a won part (`keeps: N` in his data): a defeat after part N+1 has begun starts again there, his bar at its border; Old Antler keeps 1 (the ride is never played again in that visit), the Watcher keeps none.
16. **No missing key.** Any open flame lights the blade for 10 s, so forest and shore work without the flame power. The Stone Watcher throws the columns down himself; the hero lures him. The charge of the Dawn is full after rest and at the start of a guardian; pearls refill it in the last part of Mother Tide.
17. **Limits.** Up to 8 foes awake in a part, 24 on the bridge; a small foe up to 1 500 triangles, a big one 3 000 (the Tusker alone 6 000: at most two of him ever stand on the screen), a guardian 15 000.
18. **Hearts**: 5, one per fire, 2 from Stone Heart, 2 from help: 13 at most. An empty chest heals instead of offering nothing.

### Breaking and burning

19. **Fire spreads by rule, not by chance**: to every dry neighbour cell after 40 ticks (3 m/s, slower than a walk). A cell burns once until the next rest. Each fire carries the place where it began, also on a burning foe, and stops 30 m from it; only the player begins a new one. 48 cells burn at most; cells of a puzzle are never the ones put out. Dice only change the look.
20. **Fuses.** A gourd hisses 40 ticks, the next in a chain 30. Falls show 40 ticks before they hit.
21. **The road of the story is protected.** Each part names its road. What falls on it crumbles into rubble one can walk over. A test walks the real rules over many mixed sets of broken things, not only one and all.
22. **Kept for good**: `fallen` with its direction for trees and columns, `broken` for the rest. A half-done fall counts as done after loading.

### Story, death, save

23. **One story controller** in the rules (`src/story.js`), counted in ticks and recorded. Place lanes only send `light {part}`. It gives memory 1-4 by count, arts, hunt, silence. Skip and play give the same.
24. **Lighting saves at once** with the memory still owed; a reload plays it.
25. **Silence** after memory 3 ends when all four powers are held and at least 90 s of play have passed since. The filter sits in the one place that shows lines, also for lines already waiting. Closed parts, Nib and help speak by light then.
26. **Two kinds of lines**: story lines are always delivered, banter may be dropped. Every clue is on the main road, also for a player who never dies or fails.
27. **The hunt** is owed after memory 2 and begins when the hero leaves that part in any way; in the air the hand beats him to the ground first. The third bowl does not take fire until it is over (*"Not while he's looking."*). It survives a reload and starts again at its start.
28. **One cause of death**: `harm` carries `way` and its source through a shove and a fall; the first cause wins; it is forgotten after 3 s on firm ground.
29. **Save v2**: everything in the contracts that lasts, per part step and anchor, the tale, map, book, lessons, help. Checked as a whole by phase. Written at every lasting change, at most once a second, and when the page hides. The reader of v2 goes out before players are switched.
30. **Numbers for the author** carry part, step, count of fires, tries, minutes; no id of a run or person.
31. **After the end** `tale.over` keeps the sixth sky and gives the powers back.

## Checks a slice owes

Besides its tasks: records of the old places play the same; a run on the isle saved and restored in the middle of any hazard goes on the same; the same inputs give the same run whether pictures are there or not. Fights of guardians run to their end (no 42 s cut), with every legal set of powers. Bots react to what is seen, with the glint as their cue.
