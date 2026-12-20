VERDICT: REFINE

1. **The life branch cannot pass tests independently.** It owns all seven recordings, while gifts owns five of their recipes. `test/sound.test.js:79-89` rejects recordings without matching recipes. This contradicts `.local/orchestrate/lm-1220/contract.md:18-20`.
   **Change:** Land the five gift recordings together with their recipes, or stack the recordings commit on gifts.

2. **Stage integration has unassigned shared edits.** All three lanes will need to modify stage construction, reset, event handling or updates in `src/view/stages/meadow/index.js:49-55,74-105`.
   **Change:** Specify the life module's `group`, `reset`, `event` and `update` interface in the shared contract. Preserve all three lanes' calls when integrating.

3. **Three meshes can exceed four draw calls.** Shadow passes are additional draws (`src/view/view.js:245-247,548-564`). The existing sea splash uses two meshes by itself (`src/view/effects.js:265-283`).
   **Change:** Use one opaque material per species, disable shadow casting, and reuse `effects.bits` for small water droplets. This also avoids changes to the shared effects module.

4. **Reusing the existing `sea` event for fish would have side effects.** It lowers the audio filter cutoff to 500 Hz (`src/sound/index.js:58`) and invokes the prologue's large splash, which relies on `stage.sea` (`src/view/effects.js:414-421`).
   **Change:** Keep the dedicated `splash` cue and use the meadow water height of zero (`src/view/stages/meadow/sky.js:58`).

5. **Rendering updates can trigger false wildlife cues.** Quality selection uses synthetic runs. Restoring quality advances 40 synthetic frames after selection ends. `__lab.draws()` also invokes an update with zero elapsed time (`src/view/view.js:303-314,534-538,559-560`).
   **Change:** Separate live animation advancement from inspection and quality preparation. Reset wildlife through `stage.reset`. Emit cues only on genuine live transitions.

6. **The density test crosses the life/secrets boundary.** Task 5.5 permits bird locations to satisfy the 25 m requirement, but their locations belong to life.
   **Change:** Agree on shared static coordinates if the test needs birds. Keep them in a dependency-free data module. Avoid duplicating coordinates in the test or importing Three.js into rule tests.

7. **New sounds may be missing on the first encounter.** The sound queue prioritizes an explicit list of meadow sounds (`src/sound/queue.js:11-12,64-72`). Playback silently skips buffers that are still loading (`src/sound/engine.js:207-209`).
   **Change:** Add all seven names to the appropriate queue priorities. Give wildlife low playback priority to preserve combat cues.

8. **The sound decision test does not discover view cues.** It scans rule files and supplements them with a hardcoded list (`test/sound.test.js:20-28`).
   **Change:** Add `birds`, `splash` and `seeker` to that list. Assign one lane ownership of this edit.

9. **Butterflies need actual flower locations.** Flowers are generated as randomized drifts and their positions remain inside `makeFlowers` (`src/view/stages/meadow/grass.js:471-489`).
   **Change:** Expose a small sample of successfully placed flower positions for butterfly centers. Preserve the existing vegetation random sequence.

10. **Wildlife placement must account for the secrets.** Birds need valid grassy landing sites, and fish must remain over water after the eastern stepping stones are added (`src/levels/meadow/land.js:76-87,117-125`).
    **Change:** Validate landing sites against grass coverage, terrain height and colliders. Recheck fish locations after secrets integration. Use a bounded search for landing sites.

11. **The event interfaces already support all required bird reactions.** Both `dash` and `swing` include position (`src/sim.js:217,285`). The stage receives events individually (`src/main.js:451-454`), including between rendered frames.
    **Change:** Handle these events before the stage's swing-only early return at `src/view/stages/meadow/index.js:78`. Use a local flock state to emit one cue per takeoff.

12. **Determinism is sound if wildlife stays entirely in the view.** The three historical replays hash normalized rules state and events (`test/sim-replay.test.js:17-43`). Browser recordings hash the full run and simulation events (`src/lab/record.js:15,24,49-55`).
    **Change:** Keep wildlife state, timers and RNG outside `run`, `TUNING`, checkpoints and simulation events. No changes to historical replay baselines, bots or inspector should be necessary for life.

13. **Recorded files can hide broken procedural fallbacks.** The audio queue prefers recordings (`src/sound/queue.js:48-57`), and `npm run listen` renders whichever source it loaded (`src/sound/listen.js:96-99,156-160`).
    **Change:** Verify procedural recipes before adding recordings, then verify the recordings. Current decoded PCM headroom is approximately 5.93 MiB under the existing 24 MiB limit.

14. **Acceptance checks miss several required scenarios.** Task 7.1 checks bird approach only. The specification also requires landing at least 10 m away, butterfly return and an audible fish jump within about a minute.
    **Change:** Check each scenario at normal and lowest quality. Count draws during an active splash and measure frame time with wildlife moving, including from the tower.

Read-only design validation completed. No files changed. Runtime tests and performance benchmarks were not run.