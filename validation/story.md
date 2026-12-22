VERDICT: REFINE

1. **Story progression has conflicting triggers.** `design.md` §27, `world.md:63–67`, tasks 4.5, 6.5, 7.4.

   Powers are acquired before fires, and players can abandon unfinished places. A player can acquire all four powers before lighting the third fire. Flick then falls silent with no fourth power left to collect.

   Make M1–M4, learned arts and the revelation island-wide, driven by fire count. Start reconciliation after M3 when the fourth power is acquired, or immediately afterward if already acquired. Remove place-specific memory assignments from tasks.

2. **Story transitions need a simulation owner.** `build.md:29–45`, `src/main.js:674–695`, `src/lab/record.js`.

   `isle-talk` owns application files, but memories change playable characters, combat rules and permanent abilities. Existing application scenes use frame time. The recorder only understands simulation orders and card choices.

   Give `isle-talk` ownership of the island-wide story controller. Define tick-driven memory entry, temporary Halden state, frozen island state, completion and skip. Both completion paths must grant the same rewards. Record every gameplay-changing action. Place lanes supply local content.

3. **Save v2 cannot reconstruct all legal progress.** `design.md` §31, `island-save`, `src/sim.js:45–79`.

   A single part and step cannot reconstruct two abandoned puzzles, a pending memory, or an interrupted chase. Saving after lighting a fire but before completing its memory risks permanently losing the corresponding art. Also, the finale temporarily removes powers despite four lit fires.

   Specify per-part durable progress, global story phase, pending memory, chase phase, safe checkpoint, hearts and completed-game state. Validate combinations by phase. Commit rewards and transitions atomically. Include map discoveries, lessons, death entries and help decisions.

4. **The chase can be bypassed.** `fires-story`, `world.md:154–157`, tasks 5.1–5.2.

   A player can leave the second place by gliding, die before reaching its scripted exit, or reload during the chase. A third fire could become reachable before the pursuit ends.

   Define `pending → active → completed`, saved across reloads. Trigger on departure from any route, including flight. Gate third-fire progression until completion. Retry restores a valid chase start and obstacles. `isle-hunt` owns this controller, with escape-route contracts supplied by every place.

5. **Death attribution and retry cross ownership boundaries.** `build.md:29–45`, `src/sim.js:389–413,555–615`, `world.md:245–276`.

   `fell` currently means falling, including survivable falls. `down` has no cause. A stale `lastHit` cannot reliably identify a goat or explosion that initiated a fall. Death classification also needs history for *Gravity, Again* and *Again, But Prettier*.

   Standardize harm provenance across ground, powers, toys and place lanes. Emit one fatal `down {way}`. Persist discoveries immediately. Define precedence and reset rules for causal chains. Reuse encounter retry, but restore a validated, reachable checkpoint within 20 seconds of the failed challenge, including before the first fire.

6. **Help and interaction require new input contracts.** `design.md` §§26, 30, `src/input.js:27,238–240,290–293`, `src/app/screens.js:144–148`.

   Existing power and jump inputs are fresh presses. The touch power button is hidden until Dawn is ready. Resting, accepting assistance and opening the lantern could therefore be impossible.

   Assign `isle-talk` and `isle-powers` explicit ownership of input changes. Define held versus pressed input, contextual button visibility, combat priority, acceptance and refusal. Persist help per encounter. Assisted counter timing starts 14 ticks before impact, so its cue must start at least that early.

7. **Required dialogue can disappear.** `last-keeper/design.md` §8, `story.md` M1–M3, `talk`, `fires-story`.

   The existing queue may discard ordinary lines. A flawless, deathless player could miss Orrin's phrase and its connection to Flick. Nib, death, closed-region and bridge lines also conflict with compulsory silence after M3.

   Separate mandatory story delivery from optional banter. Guarantee three clues on the mandatory route, including successful lessons. Apply silence at the common dispatcher, including queued lines. Use visual cues during silence. Give residents and Nib durable identities and explicit quest recovery states.

8. **Staged release and rollback are incomplete.** `design.md` §35 and Migration Plan, `src/app/save.js:14–25`, `tasks.md` 2.14/8.6.

   Reverting the migration restores a reader that rejects v2. Ordinary black fog can be removed by Flame or Dawn (`world.md:132`). The prologue's weapon-location clues arrive long after players first receive the island.

   Ship a stable v2 reader before switching players over. Preserve unavailable-part progress and choose an available checkpoint. Give release barriers their own immutable rule, including flight access. Move task 8.6 before 2.14.

9. **The terrace exceeds its stated resource contract.** `design.md` §§9–11, 28, `src/view/view.js:204–244,336–367,509–512`.

   A 1 MB download does not establish GPU memory or draw costs. The current renderer budgets one stage. Two island parts, terrace, Halden and residents can coexist. Sound residency also follows `run.level`, which stays `isle`.

   Define shared asset ownership and eviction. Budget the combined peak during memory entry and return against 120 draws, 450,000 triangles and 90 MB. Scope audio residency by active part or memory.

10. **Bot checks can pass without proving progression.** `src/lab/bots.js:300–310`, `src/lab/fights.js` `playLevel/limitsOf`, `design.md` §§16, 33.

    Current level runs stop after six minutes. Unknown travelling styles fall back to generic bots. Single-object and all-destroyed checks miss intermediate combinations.

    Add explicitly dispatched ordered island scenarios, stage-appropriate time limits, mandatory completion assertions and legal destructive-state reachability checks. Keep the CI combat matrix separate from the long journey matrix.

11. **Metrics and lessons lose run identity.** `src/metrics/index.js`, `src/app/lessons.js`, `src/main.js:453`.

    Metrics group by level and step, discard stays under three seconds, and identify page visits. Lesson progress is page-local and includes prologue actions.

    Segment metrics by part, step and fire ordinal using a saved anonymous run identifier and elapsed play time. Report durable progress independently of frame summaries. Reset lessons when Tavi receives control and persist completed lessons.

## Order of work

1. `isle-talk` — story, save, death, input and dialogue contracts. Write six-order transition tests, interrupted-save tests and replay tests first.
2. `isle-hearth` — traveller, wrecker, resident and map integration. Test destructive intermediate states, blocked-region access and checkpoint reachability.
3. `isle-hunt` — chase integration. Test every exit type, death, reload and third-fire gating.

Static review only. Runtime performance and device limits remain unverified.