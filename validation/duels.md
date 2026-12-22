## Design review — PRs 4 and 5

The proposed architecture is viable. Reusing the existing king, adding `vigil` alongside `temple`, and switching the first-launch flow in the final PR are sound decisions.

The combat rules and progression need refinement before implementation. There are several cases where the proposed requirements cannot all be satisfied without explicit additional rules.

References to `design.md`, `tasks.md` and capability specifications below are relative to `openspec/changes/last-keeper/`.

## PR 4 — Colossus and king

### 1. Blocker — Power losses can be skipped by dealing damage too quickly

**Evidence**

- `specs/shadow-boss/spec.md:10–22` requires losses at 80%, 60%, 40% and 20% health, at least four seconds apart.
- `src/enemies.js:84–101` currently clamps the king’s health at 50% during phase one and at 1 HP during phase two.
- `src/levels/temple/script.js:162–176` implements the roar and kneeling transitions.
- `src/sim.js:490–501` processes player damage and enemy impacts before the level script.

Damage could cross multiple thresholds inside four seconds. A powerful combo could consequently bring the king to his knees with powers still available. The requirement that all four powers are gone by 20% health would fail.

**Smallest plan change:** Assign each power its corresponding health threshold. While that power remains, clamp health at its threshold until the four-second interval permits the loss. Retain the existing 50% phase transition. Make the level script own the loss schedule and specify the order when damage, a received hit and a timeout occur on the same tick.

### 2. Blocker — Reusing the existing final attack would make skilled victory impossible

**Evidence**

- `design.md:60–62` requires the player to continue fighting with a plain sword after losing all four powers.
- `src/levels/temple/script.js:157–160` schedules `enemy.next = 'last'` when the final flame is extinguished.
- `src/shadow.js:71–86` makes the final attack unavoidable and follows the hero.
- `src/enemies.js:383–384` resolves forced attacks regardless of ordinary avoidance.

If the fourth power loss reused the existing flame-depletion behavior, even a perfect player would receive an unavoidable finishing attack at 20% king health.

**Smallest plan change:** Losing the fourth power enables the defeat condition. A subsequent successful ordinary hit triggers the defeat sequence. Reserve the existing forced attack for the fight deadline or expired kneeling window. Specify which ending takes precedence if the hero and king receive their decisive hits on the same tick.

### 3. Blocker — The proposed deadlines do not guarantee progression

**Evidence**

- `design.md:31–37` allocates approximately 25 seconds to the bridge, 50 to the horde, 45 to the colossus, 80 to the king and 25 to the sacrifice.
- `specs/prologue-story/spec.md:26–37` requires 180–270 seconds for `careful`, and completion within 420 seconds when idle during combat.
- `specs/colossus/spec.md:18–29` provides automatic finishing only after the colossus reaches zero health.
- `specs/shadow-boss/spec.md:10,34` provides a power-loss timer and a 150-second duel limit.
- `src/levels/temple/script.js:77–91` demonstrates that existing waves advance only when enemies die.

An idle player never reduces the colossus’s health to zero. The same issue applies to the bridge enemies and horde. Four 25-second timers remove all king powers within 100 seconds, but a player can continue avoiding hits indefinitely.

The nominal maximum of 25 + 50 + 50 + 150 + 25 is already 300 seconds, before any additional travel or finishing time.

**Smallest plan change:** Define explicit per-stage fallback deadlines for combat inactivity. Each fallback must produce a deterministic progression event. Document separate timing budgets for the normal `careful` route and the inactivity route. Specify whether the 150-second king deadline includes his entrance, kneeling wait and final attack, and start the forced ending sufficiently early to meet it.

Also define the measured endpoint. The specification says arrival at water, while the scene order continues through the shore and menu.

### 4. Important — The timers need one defined clock

**Evidence**

- `src/sim.js:452–460` does not advance `run.tick` during hit freeze.
- `src/main.js:673–685` advances simulation time according to `run.pace`.
- `src/lab/fights.js:77–79,98–103` measures elapsed play time using `1 / (60 * run.pace)`.
- `src/tuning.js:34` gives the final attack a pace of 0.35.

Four seconds of simulation ticks can therefore represent substantially more than four seconds for the player.

**Smallest plan change:** Define the 4-second and 25-second power rules in simulation time, and the 150-, 270- and 420-second limits in active elapsed play time. Exclude pauses and loading explicitly. Use the existing bot time accounting for acceptance limits.

### 5. Important — Power removal needs to affect combat, equipment and presentation atomically

**Evidence**

- `design.md:39–53` establishes the arsenal and shared power state.
- `src/sim.js:311–327` currently obtains fire damage from the static level rule.
- `src/view/hero.js:448,540–565` also uses that rule and the former `story.flame` field.
- `src/sound/effects.js:359,376` uses sword combo indices to select hits and fire sounds.
- `src/app/screens.js:12–17` contains device-specific lesson labels.

Removing a flag from `story.powers` will not automatically extinguish sword damage, cancel an already buffered hammer attack, hide a charged Dawn button or stop its visual and sound effects.

The “king catches the hammer” animation also needs a valid presentation when the loss is triggered by a timer while the hero is holding a sword.

**Smallest plan change:** Define power availability as the authoritative input to arsenal selection, damage, animation, equipment and HUD. Specify whether an attack already underway completes or is interrupted. Clear invalid buffered actions when a power is lost. Make the hammer-catching scene independent of the player’s currently selected attack.

### 6. Blocker — The colossus cannot use the ordinary enemy death path

**Evidence**

- `specs/colossus/spec.md:18–22` requires a persistent kneeling colossus and a separate finishing blow.
- `src/enemies.js:84–99` immediately releases an ordinary enemy’s attack, marks it dead and emits `kill` at zero HP.
- `src/enemies.js:259` removes its body after the corpse lifetime.
- `src/enemies.js:47–52` provides special kneeling behavior already used by the king.
- `src/lab/fights.js:28–33` treats an enemy roster with zero HP as a completed fight.

With ordinary damage handling, the colossus dies before the required interaction can occur, and the existing fight harness may report victory before the finishing animation starts.

**Smallest plan change:** Reuse the king’s separation between combat defeat and scripted completion. Keep the colossus alive in a `kneel` state, cancel its pending attacks and allow a finishing hit after the kneeling animation begins. Its four-second fallback and 2.5-second finishing scene belong to the `vigil` script. Define victory as completion of that scene.

### 7. Important — Reuse the existing warning system with its actual restrictions

**Evidence**

- `design.md:58` proposes a fist, low sweep and two-ring stomp.
- `specs/colossus/spec.md:11–15` states that a hero in a jump avoids the sweep.
- `src/enemies.js:33–45` supports circles, sectors and lines.
- `src/enemies.js:357–384` clears a low attack only when the hero is more than `tuning.jump.low` above the ground.
- `src/tuning.js:10` sets that clearance to 0.35 metres.
- `src/view/effects.js:515–524` already draws low-wave warnings.

The beginning and end of a jump do not currently avoid low attacks. True annular hit areas also do not exist.

**Smallest plan change:** Specify that the sweep uses the current 0.35 m jump clearance. Represent the stomp as two timed circular marks if those produce the desired effect. If the intended mechanic is a jumpable ring with a safe interior, explicitly include annular collision, warning and bot support in PR 4.

### 8. Important — Statue ownership and collision need an explicit handover

**Evidence**

- `design.md:58` requires the colossus to be the statue previously seen on the bridge.
- `src/enemies.js:219–221` removes solids named `statue` when a waking enemy finishes waking.
- `src/sim.js:483,506` rebuilds dynamic solids from the level.
- `src/levels/meadow/script.js:20–31` owns the existing Warden statue collider.
- `src/view/stages/index.js:8–10` requires scenes to reconstruct their appearance from run state.

The existing special case assumes one statue. `vigil` contains multiple statues, only one of which comes alive.

**Smallest plan change:** PR 3 assigns a stable identity and collider to the statue that awakens. PR 4 transfers that specific identity to the colossus. Its collider, static instance and animated body must agree at every stage, including direct starts at `colossus` or `king`.

### 9. Important — Two reserved attackers does not guarantee a combined escape

**Evidence**

- `design.md:7` claims `reserve` already guarantees both conditions.
- `src/enemies.js:182–206` limits reservations to two, but `hasEscape` checks the newly proposed attack alone.
- `src/lab/inspect.js:238–254` independently checks combined live warnings and enforces the two-owner limit.

The two-attacker claim is correct. The combined escape guarantee is stronger than the code provides.

**Smallest plan change:** Keep the shared reservation system. Add focused checks for simultaneous warnings, including the transition from horde to colossus and colossus to king. When necessary, approve a new reservation against both existing and proposed pending marks.

### 10. Important — Bot acceptance checks need new semantics and coverage

**Evidence**

- `tasks.md:37–39` requires colossus performance and king difficulty checks.
- `src/lab/fights.js:35–44` constructs the existing king exercise at `temple:shadow` with a 200-second simulation limit.
- `src/lab/fights.js:117–118` already distinguishes reaching the story ending (`won`) from actually beating the king (`beaten`).
- `tools/fights.mjs:185–188` specifically attaches the difficulty check to `story-shadow`.
- `src/lab/bots.js:110–149,270–285` uses ordinary sword reach and has no Dawn input.
- `src/lab/fights.js:9–10` limits a full level run to six minutes.
- `tools/fights.mjs:8,44` excludes `idle` from default full-level runs.
- `src/lab/places.js:71–74` has no route for `vigil`.

I measured the existing king using the current harness.

| Bot | Actual victories | Median time to ending |
|---|---:|---:|
| `careful` | 20/20 | 104.2 s |
| `skilled` | 17/100 | 83.7 s |
| `idle` | 0/20 | 25.7 s |

All three runs passed their existing limits. This is a useful baseline, but the new arsenal changes the balance.

**Smallest plan change:**

- Add isolated colossus and king exercises, and a complete `vigil` route.
- Preserve the distinction between beating the king and finishing the prologue.
- Extend bot decisions to the arsenal while preserving the existing reaction and missed-warning model.
- Add explicit timing assertions. A loop limit alone does not establish a time requirement.
- Define an inactivity bot that travels between encounters and provides no input during combat. Keep a separate stationary `idle` test.
- Use a consistent seed-count contract. The spec requires a victory within 100 seeds, while the task tests 200. A win on seed 170 alone would pass the task and fail the spec.

### 11. Minor — The existing king’s size requirement conflicts with the larger Keeper

**Evidence**

- `specs/keeper-arsenal/spec.md:8` requires the Keeper to be at least one-third taller than Tavi.
- The pending base specification at `openspec/changes/shadow-boss/specs/shadow-boss/spec.md:3–8` requires the king to be at least three times taller than the playable hero.
- `src/view/hero.js:10` sets Tavi's height to 1.65 m.
- `src/view/shadow.js:8,325` establishes the king’s height as 5.7 m.

A Keeper of at least 2.2 m makes the unchanged king less than 2.6 times his height.

**Smallest plan change:** Modify the inherited relative-height requirement to match the accepted character proportions. Keep the king’s existing model and combat dimensions.

## PR 5 — Story, lessons and first-launch flow

### 12. Important — Captions require a defined lifecycle, clock and layout

**Evidence**

- `design.md:53,64–83` specifies `say` events, a caption queue and speaker names.
- `specs/prologue-story/spec.md:11–19` requires at least 1.2 seconds of visibility while allowing immediate interruption by important lines.
- `src/sim.js:76` calls initial setup with an empty event array whose contents are discarded.
- `public/style.css:72–94,111,195–198` positions the boss bar, lesson, touch buttons and skip button.
- `src/app/screens.js:75–82` hides the HUD in the shore state.

Mandatory starting dialogue emitted during level setup will be lost. An ordinary caption interrupted immediately by an important caption also cannot satisfy the minimum display time.

A fixed bottom-center caption is likely to collide with the boss bar on desktop or touch controls in landscape. The beach caption would be hidden if implemented inside the existing HUD.

**Smallest plan change:** Emit initial dialogue during the first active tick. Keep caption text and priorities in `app/lines.js`, and queue presentation in the app layer. Give mandatory narrative lines explicit protection from expiry. Specify that important interruptions are exceptions to the minimum display time.

Advance reading time during active play and scripted shore scenes. Reset queued dialogue on skip, retry and new run. Add layout assertions for both phone orientations with a full boss bar, Dawn button and lesson visible.

### 13. Blocker — The companion and sacrifice have no shared actor-state contract

**Evidence**

- `tasks.md:45–46` covers Tavi and the sacrifice without defining their state.
- `src/view/view.js:232–244,291–292` creates and updates a single playable hero instance.
- `src/levels/temple/script.js:25–32,129–137,179–205` handles the old ending by holding and physically throwing `run.hero`.
- `src/sim.js:213–215,401–403,480–501` holds the hero while enemy processing and the level script continue.
- `src/view/hero.js:533` contains a direct dependency on the old temple fall timing.

Tavi is now the character thrown into the sea, while the Keeper must remain with the king. The existing fall routine cannot simply change models or names. Reusing one hero-rendering instance for both actors would also create animation and shared-light ownership conflicts.

**Smallest plan change:** Give `vigil` a simple serializable companion state containing position, facing, pose and possession of the cloak and sword fragment. The level script owns the companion's movement and the common sacrifice sequence.

Tavi can remain outside `run.enemies` and collision processing. The stage draws him from companion state. At the end of either duel outcome, hold the Keeper, cancel and release combat attacks, place both actors for the scene, transfer the objects, and animate Tavi’s fall. Emit the prologue-completion event only after this sequence reaches water.

### 14. Important — The current shore scene only implies the cloak transfer visually

**Evidence**

- `src/view/stages/meadow/shore.js:15–30,40–63` creates a separate piece of cloth.
- `src/view/stages/meadow/shore.js:73–104` removes that cloth during a camera transition while automatically walking the hero.
- `tools/hero.py:154–157` describes Tavi’s cape as part of the skin.
- `src/view/hero.js:326–338` assigns a shared material and joins compatible skinned meshes.
- `src/view/hero.js:540–548` displays a broken sword only under the old fire rule.

The current scene hides the instant at which the hero appears to take the cloak. Tavi's character model remains caped, and there is no independent wear/remove state.

**Smallest plan change:** Make the cloak independently visible on both character models. PR 2 must supply that model contract because PR 5 depends on it. Keep `shore.js` as the owner of the shore presentation, and expose explicit timed poses and equipment visibility.

Skip and scene completion must both leave Tavi wearing the cloak and holding the intended fragment. This should be true after a reload during the shore scene as well.

### 15. Blocker — Moving lesson display alone will not move the tutorial correctly

**Evidence**

- `src/main.js:350–356` enables `run.teach` only for a new temple run.
- `src/main.js:435–453` resets the teacher through `run.teach`, but the `keep` path returns before doing so.
- `src/app/lessons.js:26–55` collects movement and combat progress without restricting it to the meadow.
- `src/main.js:672–684` also feeds automatically scripted shore walking into the teacher.
- `src/app/flow.js:84–90` can hand the same fresh shore run to the player when Continue is selected.
- `src/sim.js:60–67` explicitly disables `teach` when loading a checkpoint.

If PR 5 only changes which hints appear, the teacher will still learn movements performed by the Keeper. Even resetting the teacher when loading the meadow can allow the automatic shore walk to satisfy the walking lesson before the player moves.

**Smallest plan change:** Start a fresh meadow teaching session when control passes to Tavi, including the `keep` path. Count only player-controlled meadow movements toward learned actions. Keep telemetry counters separate from lesson-completion state. Enable `run.teach` for a fresh meadow game and retain `teach: false` for checkpoint restoration.

### 16. Important — The lesson specifications contain three contradictory instructions

**Evidence**

- `specs/lessons/spec.md:21–26` allows only movement and Dawn prompts in the prologue.
- `specs/shadow-boss/spec.md:40–42` requires a sword prompt after the king kneels.
- `specs/lessons/spec.md:29` forbids showing a movement already performed on the meadow.
- `specs/lessons/spec.md:35–40` mandates a roll hint on the first warning even if the player has already rolled.
- The unchanged requirement at `openspec/specs/lessons/spec.md:49–54` requires a repeated roll hint after two consecutive hits.

**Smallest plan change:** Define the kneeling-king prompt as an interaction prompt or a Tavi caption. Explicitly allow the contextual roll reminder as an exception to learned-movement suppression. State whether the first-warning slowdown still happens if the player already knows how to roll.

The meadow slowdown must also be cleared when its exact cast is cancelled, its enemy dies, or the player enters a retry. The existing implementation already handles cancellation in `src/levels/temple/script.js:94–109`, so its logic is a suitable starting point.

### 17. Blocker — The first-launch switch requires more than registering a level

**Evidence**

- `design.md:27` and `tasks.md:50` specify the level switch and removal of `temple`.
- `src/app/flow.js:6–15,38–59,72–80,123–131,191–208` hardcodes the old prologue level for loading, completion, skip and reload.
- `src/main.js:28–31,49` currently recognizes `?level=...&step=...`. It does not recognize `?at=vigil`.
- `src/app/screens.js:73` shows the pause-menu skip option only for `temple`.
- `src/app/save.js:55–65` accepts only `temple`, `meadow` and `shore` resume markers.

Merely adding `vigil` to `LEVELS` makes an explicit debug start enter the `playing` state. It would lack the correct prologue skip and completion paths.

Simply replacing the old level everywhere would also break the stated migration for existing `temple` resume markers.

**Smallest plan change:** Establish prologue identity separately from the active level name. Preserve the existing `?level=vigil&step=king` debug convention. Apply the full prologue state machine to debug starts before PR 5, while keeping storage and metrics disabled for debug links.

In PR 5, map an old `temple` resume marker to `vigil` and preserve the existing meadow checkpoint format. Exercise skip, natural completion, New Game, second launch, and reload during prologue and shore.

### 18. Important — Shore skip behavior needs to be reconciled with the new specification

**Evidence**

- `specs/prologue-story/spec.md:46–58` requires the cloak scene before the menu and a one-second hold to skip the prologue.
- `src/main.js:529–556` currently skips the shore on a single pointer release.
- `src/app/flow.js:158–161` also allows pause to exit the shore scene.
- `src/main.js:338–341` currently completes the final shore camera pose when leaving that state.

**Smallest plan change:** Distinguish skipping the introductory combat from skipping the shore scene. Preserve the current shore skip behavior if intended, and require every skip path to apply the final equipment and actor state. Add a test where a player skips before the cloak is worn.

### 19. Important — The sound memory change needs a real resource-lifecycle implementation

**Evidence**

- `design.md:89` and `tasks.md:48` promise that prologue sounds are released when leaving the level.
- `src/sound/engine.js:4,384–398` retains decoded buffers and only increments the byte counter.
- `src/sound/queue.js:10–29,60–77` prioritizes sounds by area and fetches recorded sounds through a shared cache.
- `src/sound/score.js:107–119` knows only old temple step names and reads `story.fires`.

The current architecture has no decoded-buffer unloading mechanism. Leaving new sounds in the existing buffer map will eventually exceed the existing budget.

**Smallest plan change:** Make PR 5 explicitly implement scene-scoped audio loading and disposal. Stop active sources before eviction, update the byte count, cancel stale queued work, and reload sounds on New Game. Map `vigil` steps and power losses to existing music scenes initially. Test the memory limit over prologue → meadow → New Game.

### 20. Important — The final phone and regression gates need to cover the assembled scene

**Evidence**

- `tasks.md:40,46,50` requires screenshots and a final benchmark.
- `src/view/tiers.js:4–9` establishes the mobile frame budget.
- `src/view/stages/index.js:3–10` requires preallocated bodies and warmup views representing expensive frames.
- `src/main.js:204–228` currently recognizes only the Warden and `shadow:shadow` as bosses.
- `src/lab/speed.js:17–21` still benchmarks the old temple route.

The colossus, king, Tavi, their props and the live particle effects can materially increase the cost of frames that were inside budget after PR 3. The new boss bars and four visible distant pillars also need to work inside the portrait and landscape camera bounds.

**Smallest plan change:** Make the following explicit PR 5 acceptance cases.

- Inspect draw calls, triangle count and actual frame pacing during both duels and the sacrifice.
- Include Tavi in the expensive warmup views.
- Test boss readability, attack warnings and captions simultaneously in both phone orientations.
- Verify that reduced motion preserves all story beats using the existing calm camera path.
- Replace obsolete temple benchmark and browser-check routes.
- Keep the three existing meadow replays identical.

PR 5 should also migrate the metrics routing. `src/metrics/send.js:4,13–25` excludes `vigil`, and `src/metrics/index.js:56` attaches duel results only to the `shadow` step. The existing task to update metrics is appropriate and needs these concrete checks.

## Verification performed

- Read the required repository instructions, architecture, decisions, proposal, design, tasks and all seven proposed specification files.
- Inspected the corresponding combat, simulation, view, lesson, flow, save and test code.
- Ran the existing king against 100 `skilled`, 20 `careful` and 20 `idle` seeds. All existing checks passed.
- Confirmed that the base `shadow-boss` archive remains pending, as acknowledged in task 0.2.
- Made no file changes. Physical phone performance and the proposed scenes remain unverified because their implementation does not exist yet.

The accepted story can remain intact. The refinements concern deterministic combat progression, actor ownership, lesson boundaries, timing contracts and testable first-launch transitions.

VERDICT: REFINE