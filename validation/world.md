The architecture supports the new prologue. A separate `vigil` level is the right approach for staged delivery. Several contracts need to be defined before implementation, particularly where PRs 1–4 must work while the old prologue is still live.

## PR boundaries and integration

### 1. Blocker — The proposed debug URL does not exist

**Evidence**

- `design.md:27`, `tasks.md:3,13` specify `?at=vigil`.
- `src/main.js:28–30` accepts `?level=vigil&step=horde`.
- `tools/play.py:235–243` already translates `--at vigil:horde` into those URL parameters.
- `src/main.js:49` and `src/metrics/send.js:46,79–80` use the existing parameters to protect player saves and exclude debug sessions from metrics.

**Smallest change:** Use the existing `?level=vigil&step=horde` URL throughout the plan. Keep `--at vigil:horde` for `play.py`.

### 2. Blocker — Registering an unfinished level breaks the required fight checks

**Evidence**

- `tasks.md:13–17` adds an unfinished `vigil` in PR 1.
- `tools/fights.mjs:41–44` automatically includes every registered level.
- `src/lab/fights.js:121–159` requires complete level runs from `walker` and `careful`.
- `src/lab/places.js:52–74` only defines routes for `meadow` and `temple`.

The placeholder level can fail `npm run fights` before PR 3 begins. Adding the missing world geometry alone will leave bots without navigation targets.

**Smallest change:** In PR 1, explicitly register the horde encounter for fight tests and defer the full `vigil` route test until the route is complete. Add the `vigil` bot navigation targets in PR 3. Enable the full-level checks in PR 5.

### 3. Important — The intermediate prologue needs an application contract

**Evidence**

- `src/app/flow.js:41–44,192–194` classifies only `temple` as a prologue.
- `src/main.js:87,492` enables hold-to-skip only in the prologue state and sends only a temple victory to the water transition.
- `src/app/screens.js:73–81` uses the temple level name to select skip controls.

Opening `vigil` through a debug URL currently puts it into ordinary gameplay. Measurements of its controls, HUD and ending would therefore exercise different application behavior from the final prologue.

**Smallest change:** PR 1 should recognize both levels as prologues for explicit debug starts. PR 5 only needs to switch the default level, migrate resume handling and remove the old implementation.

## World and collision

### 4. Important — Define one authoritative layout

**Evidence**

- `src/levels/temple/land.js:4–55` owns positions, walkable areas, holes and colliders.
- `src/view/stages/temple/layout.js:5–13` repeats several dimensions for visual construction.
- `tools/temple.py:5,22` contains additional coordinates.
- `src/view/stages/temple/camera.js:11–17` contains manually matched architectural bounds.
- `test/temple-look.test.js:22–104` checks agreement by probing floors, edges, holes and gates against the rendered geometry.

The new bridge, plaza, statue bases and temple entrance create the same synchronization risk.

**Smallest change:** PR 3 should define authoritative dimensions and landmarks in `src/levels/vigil/land.js`. Visual placement and camera bounds should consume them. If Blender needs world coordinates, export them from that source or build reusable local meshes and position them in JavaScript.

Extend the existing temple raycast test approach to cover connected paths, bridge edges, gates, statue bases and the temple threshold.

### 5. Blocker — Bridge falling, collapse and recovery need explicit rules

**Evidence**

- `specs/prologue-story/spec.md:32–37` requires harmless falls and safe recovery.
- `specs/keeper-arsenal/spec.md:18–26` requires the spear rush to stop on the bridge.
- `src/geometry.js:58–65,73–83` confines movement to `walk` boundaries.
- `src/sim.js:264–308` handles actual falls through `hole()` and returns the hero to `hero.safe`.
- `src/levels/temple/script.js:69–75` explicitly repairs the recovery point when the stairs collapse.

An ordinary walkable boundary prevents walking off the bridge. A separate hole can cause a fall. If the collapse removes a saved recovery point, the hero can return to missing ground repeatedly.

**Smallest change:** Define which edges stop movement and which permit falls. Store bridge collapse in `run.story`. Specify how the level keeps `hero.safe` and `hero.dashSafe` on surviving ground. Test walking, jumping, rolling, spear rushes, enemy knockback and recovery before and after collapse.

### 6. Important — The statue must change both visual and collision state

**Evidence**

- `design.md:58` and `specs/colossus/spec.md:4–8` require an existing statue to become the enemy and leave its old position empty.
- `tasks.md:30,37` divide its construction and animation between PRs 3 and 4.
- `src/sim.js:40,483,506` already supports changing solid objects through the level’s `solids()` contract.
- `src/view/stages/index.js:8–10` requires scenes to reconstruct their appearance when a run starts at any step.

**Smallest change:** PR 3 owns one statue asset, its placement and its stationary collider. PR 4 owns its awakening state and animated enemy. The simulation state must determine when both the stationary instance and its collider disappear.

Add a direct-start test for `vigil:colossus` to catch duplicate statues and invisible colliders.

### 7. Important — Idle progression has no defined implementation

**Evidence**

- `specs/prologue-story/spec.md:35–37` requires an idle player to reach the water within seven minutes.
- `specs/colossus/spec.md:6–8` makes the giant awaken after the third wave dies.
- The current temple advances after enemies die or the hero reaches a position, as implemented in `src/levels/temple/script.js:77–91,208–217`.
- `tools/fights.mjs:8` excludes `idle` from the default full-level checks.

The proposed auto-finisher only helps after the giant reaches zero health. Nothing currently advances an idle player through the horde or an undefeated giant.

**Smallest change:** Define bounded fallback transitions for every combat step. Add an explicit idle scenario starting at each combat step, with a seven-minute limit measured through the water transition.

## Sky, camera and performance

### 8. Important — Preserve the inexpensive sky rendering path

**Evidence**

- `design.md:85` proposes a storm vortex, moon and cloud sea.
- `src/view/sky.js:84–106` paints detailed clouds into a texture during loading.
- `src/view/sky.js:115–133` samples that texture in the live frame and disposes its render target when the stage unloads.
- `src/view/stages/temple/storm.js:72–106` already scales rain by tier and reduces lightning effects under reduced motion.

A complex procedural vortex and a second expensive cloud shader evaluated over the screen could consume substantial GPU time despite using very few triangles.

**Smallest change:** Keep the pre-rendered cloud architecture. Add the vortex as part of the baked sky or through a cheap texture distortion. Render the moon using the existing sky disc. Reuse the tier-dependent storm and reduced-motion behavior.

Measure the sky and cloud sea using the existing `&card` and `&why` diagnostics.

### 9. Important — Camera acceptance is assigned too early

**Evidence**

- `specs/vigil-world/spec.md:4–12` requires the Keeper and Tavi in the actual first frame.
- `tasks.md:32` checks all five locations in PR 3. Tavi arrives in PR 5 and duel cinematics in PR 4.
- `src/camera.js:76–115` handles stage camera bounds and permits scripted shots to bypass clipping.
- `src/main.js:22,707,714` passes the operating system’s reduced-motion preference to the camera and scene.
- `src/app/settings.js:2,11–12` provides a camera-shake slider, with no separate reduced-motion setting.

**Smallest change:** PR 3 owns framing, portrait camera distances, movement limits and architectural clipping. PRs 4 and 5 verify their final characters and cinematics. Repeat the first-frame acceptance test after Tavi arrives.

Specify that “less motion” refers to `prefers-reduced-motion`, with fixed or cut-based cinematic framing. Test the actual opening frame before input, separately from staged screenshots.

### 10. Important — Phone budgets lack a final combined acceptance gate

**Evidence**

- `design.md:5`, `tasks.md:33` specify 120 draws, 450,000 triangles and a 90 MB graphics memory budget.
- `src/view/tiers.js:4–6` documents these limits. Draw and triangle limits are not enforced by the renderer.
- `src/view/view.js:105–106,334–351` measures graphics memory.
- `src/view/view.js:550–566` measures submitted draws and triangles, including instance counts and passes.
- `src/view/stages/index.js:6` requires two to four expensive representative views for shader warm-up and quality selection.

PR 1 measures the crowd in an empty plaza. PR 3 measures the environment before all bosses, weapon effects and cinematics exist. Either can pass individually while the final scene exceeds the budget.

**Smallest change:** Repeat the complete budget check after PRs 4 and 5. Include the third wave during Dawn, both boss fights and sacrifice. Record total world, shadow and post-processing draws, submitted triangles and `targets + textures` from the view's memory report.

Include the most expensive pictures in the stage’s `views` array.

### 11. Important — Reducing the crowd on phones contradicts the specification

**Evidence**

- `design.md:103` proposes reducing the crowd to 14 on phones if performance is insufficient.
- `specs/shade-horde/spec.md:4–8` requires 24 live, visible enemies.
- `src/view/view.js:213` detects phones in the rendering layer. The simulation currently has no device-dependent enemy count.

A device-dependent count affects combat, power charging, timing and deterministic replay.

**Smallest change:** Preserve the 24-enemy simulation and first optimize rendering. If 14 enemies becomes necessary, revise the requirements explicitly and define how that gameplay variant is selected and tested.

### 12. Important — Define exactly what the 6.5 MB asset limit counts

**Evidence**

- `specs/vigil-world/spec.md:29–33` limits all prologue models to 6.5 MB.
- `src/view/view.js:14,156–173,232` loads `hero.glb` and `kit.glb` alongside the stage-specific files.
- Current temple files total **3,933,196 bytes**, including the two common models.
- `test/temple-look.test.js:106–119` currently checks only `temple.glb`.
- `src/view/view.js:130–152,179–201` retains downloaded GLB bytes in its cache after disposing the scene.

**Smallest change:** Test the unique union of common and `vigil` GLBs against an explicit 6,500,000-byte limit. Count Tavi, Keeper, weapons, horde, giant and King. Repeat the check once all assets are present.

Measure memory through the transition to the meadow. Consider dropping cached `vigil`-only GLBs if the retained bytes materially affect phones.

## Sound

### 13. Blocker — Sound unloading is required before PR 2 adds weapon sounds

**Evidence**

- `design.md:9,89` states that only about 0.6 MiB remains and proposes unloading prologue sounds.
- `tasks.md:25` adds new sounds in PR 2. `tasks.md:48` introduces unloading in PR 5.
- `src/sound/queue.js:93–116` fetches all recorded sounds, queues all recipes and keeps each decoded buffer.
- `src/sound/engine.js:384–398` throws when retained sound buffers exceed 24 MiB.
- `src/sound/engine.js:310–326,433–436` can stop playback but exposes no buffer eviction API.
- `test/sound.test.js:63–83` sums essentially all sound recipes and recordings into one budget.

PR 2 can exceed the existing limit before PR 5 provides the lifecycle needed to reclaim memory.

**Smallest change:** Move the sound-bank lifecycle into PR 2, or keep PR 2's sound additions inside the existing limit.

The lifecycle must support shared sounds, prologue-only sounds, meadow-only sounds, cancellation of pending fetch/decode work, eviction and reloading on New Game. Stop voices that retain evicted buffers. Keep the existing fallback synthesis behavior.

Test retained PCM before and after `temple/vigil → meadow → New Game`, including a skip during decoding. Update `src/sound/listen.js:98`, whose current offline workflow drains the entire sound queue at once.

The 24 MiB limit applies to retained effect and score buffers. Recorded music has its own streaming memory policy, documented in `src/sound/engine.js:414–415`.

### 14. Important — New sound events and scenes need early registration

**Evidence**

- `src/sound/score.js:107–116` maps only existing temple steps onto prologue music.
- `src/sound/queue.js:18–29,141–145` prioritizes sounds using the old temple identifier.
- `test/sound.test.js:20–28` requires every simulation event to have an explicit sound decision.
- `design.md:53` introduces `power`, `lost` and `say`.

**Smallest change:** Register each new event in the PR that introduces it, including explicitly silent events. Map the new stages onto existing music immediately. Preserve old temple mappings until PR 5 removes the level.

## First launch, resume and saves

### 15. Important — The save migration is feasible but incomplete

**Evidence**

- `design.md:113` correctly describes persistent saves. `src/app/save.js:9–21` accepts only meadow checkpoints.
- `src/app/save.js:55–68` only recognizes `temple`, `meadow` and `shore` session-resume markers.
- `src/app/flow.js:6–10,72–74,202–208` uses the old marker for startup, New Game and lost-context recovery.
- `docs/architecture.md:110` explicitly states that an interrupted prologue restarts from its beginning.

**Smallest change:** Keep the existing save schema. Map the serialized `temple` resume marker onto the active prologue. Retaining that serialized marker also makes rollback straightforward.

Add regression scenarios for these cases:

- Fresh browser starts `vigil`.
- A completed introduction opens the menu on the next visit.
- An interrupted introduction restarts.
- An old temple resume marker starts `vigil`.
- Reload during water resumes on the shore.
- Existing meadow checkpoints survive.
- New Game clears the checkpoint and starts `vigil`.
- Debug starts leave browser storage intact.

Clarify that the “second launch opens the menu” requirement applies after completing or skipping the introduction.

## Benchmark and metrics

### 16. Blocker — The benchmark cannot currently measure the required horde

**Evidence**

- `src/lab/speed.js:16–27` defines a hard-coded temple route.
- `src/lab/speed.js:30–35` considers wave 2 the final wave of the prologue court.
- `src/lab/speed.js:454–465` permits an `untilClear` part to end on its time limit even if the fight remains unfinished.
- `tools/bench.py:264–280` rejects comparison across different route versions and compares aggregate results.

The required third-wave measurement could silently end before the 24-enemy wave. An aggregate comparison against the old route cannot establish that the new horde meets the old court’s missed-frame rate.

**Smallest change:** PR 1 must add a dedicated horde benchmark using an explicit third-wave condition and fail if the wave was never reached. Capture the old court baseline per part.

Update the full route, short smoke route, card-test scene selection, route version and timeout budget in PR 5. The acceptance comparison should use matching hardware, browser and emulated device settings.

### 17. Important — Metrics currently drop the new level identifier and miss the King duel

**Evidence**

- `src/metrics/send.js:4,15–25` accepts only `temple` and `meadow`.
- `src/metrics/index.js:56` attaches duel statistics only for step `shadow`.
- `src/main.js:65–69` provides the existing duel outcome.
- `tools/metrics.py:136–152` expects the old temple steps.
- `docs/metrics.md:54` defines prologue duration using `level = temple`.

**Smallest change:** Add `vigil` to the allowed values when it becomes public. Attach duel statistics to `king` and add a bounded lost-power count or four explicit flags. Update privacy documentation and metric tests, including the guarantees against debug traffic.

Use both historical level names in longitudinal prologue analysis.

## Final removal

### 18. Important — Temple removal needs a complete dependency checklist

Deleting its two directories will cause unresolved imports or obsolete assertions across the project.

Concrete references include:

| Area | Evidence |
|---|---|
| Level and stage registration | `src/levels/index.js:2–4`, `src/levels/ground.js:2–4`, `src/view/stages/index.js:15–17` |
| Hero ending behavior | `src/view/hero.js:533–544` |
| Bots and fight inspection | `src/lab/places.js:3,52–74`, `src/lab/fights.js:3,17–44` |
| Collision and rendering tests | `test/sim-jump.test.js:5,147`, `test/temple-look.test.js:6–13` |
| Browser playthroughs | `check.py:605,655,1035–1051` |
| Poster generation and crop | `tools/poster.py:40`, `public/style.css:104` |
| Obsolete stage asset | `tools/temple.py:4`, `build.mjs:11` |

The meadow also has its own distant temple built into `ruins.glb` by `tools/ruins.py:338–405` and consumed by `src/view/stages/meadow/ruins.js:142–179`.

**Smallest change:** Expand task 5.7 to migrate the listed consumers and replace the old tests with equivalent coverage. Remove `public/temple.glb` and its generator once they have no consumers. Preserve the meadow’s distant temple and check that its silhouette remains coherent with the new world.

---

This was a read-only source review. I verified the current GLB file sizes, but did not build, run tests, play the game or measure frame rates on a device. The accepted story requires no revision.

VERDICT: REFINE