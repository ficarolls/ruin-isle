## System Model

`main.js` connects the simulation, application state, rendering, audio and telemetry. The new `vigil` prologue replaces `temple`, while the meadow retains its existing checkpoint format. The application controls transitions between places, and the simulation controls transitions between encounters. Audio and telemetry consume those transitions independently, making their timing and ownership important.

I reviewed commit `5fdd53c1` directly through Git objects because the actual checkout HEAD was `1ece136f`.

## Findings

### 1. Boss telemetry records the wrong encounter and misclassifies timeouts

**Where** — `src/metrics/index.js:80–90`, `src/main.js:74–83`, `src/levels/vigil/script.js:91–102, 159–164, 262–263, 295–297`.

**Evidence** — I ran the target simulation and the exact `duel()` callback in memory with seed 1 and no input.

| Transition | Tick | Reported boss state |
|---|---:|---|
| Horde → Guardian | 10050 | 100% health, unbeaten |
| Guardian → King | 14640 | 0% health, beaten |
| King → Fall | 17334 | 100% health, lost |

When an encounter changes, metrics reads the simulation after the transition and assigns the result to the preceding encounter. The horde consequently receives the newly spawned Guardian's health.

Additionally, the King's deadline queues the last blow, whose completion always calls `endKing(..., 'lost', ...)`. The documented `late` outcome cannot be produced by this path. The Guardian similarly receives full victory credit after its automatic timeout finish.

**Failing scenario** — A player waits through the three waves and lets the Guardian's deadline expire. The resulting statistics attribute a boss to the horde and credit the player with beating the Guardian.

**Fix** — Capture each encounter's final outcome before `changeStep()`, including whether the deadline caused its ending. Give metrics that encounter-specific result.

**Severity** — medium, confirmed.

### 2. Skipping retains the previous place's sounds during loading

**Where** — `src/main.js:439–448, 659–672`, `src/sound/index.js:41–49`, `src/sound/engine.js:314–331`, `src/app/flow.js:59–63`.

**Evidence** — `crossWater()` immediately changes the flow's level to `meadow`, but `syncSoundScene()` passes the previous simulation's `run.level` to audio until the meadow finishes loading. Entering the silence scene cancels pending sounds but allows active one-shots to continue. The existing sound-memory tests pass the destination level directly and therefore miss this integration path.

**Failing scenario** — Skip during a King's roar on a connection where meadow assets take several seconds to load. The dark-water transition begins while the vigil's sound buffers remain resident and its already-started roar continues playing.

**Fix** — Change audio ownership when the application transitions places, using the destination stage. Stop outgoing place-specific sounds at that point.

**Severity** — medium, confirmed by code trace.

### 3. An abandoned sound download can block all subsequent sound preparation

**Where** — `src/sound/queue.js:67–83, 111–155`.

**Evidence** — The queue awaits one download or decode at a time. Leaving a place removes queued jobs and cached fetch promises, but the work currently being awaited continues to hold `running` true. The tests at `test/sound-memory.test.js:146–174` explicitly release the pending decoder.

**Failing scenario** — A vigil sound request remains pending during a network interruption. The player skips to the meadow. No meadow sound preparation can proceed until that obsolete request settles.

**Fix** — Cancel obsolete downloads on place changes and bound the lifetime of outstanding audio-loading operations. Discard late results using the existing ownership check.

**Severity** — medium, plausible. The blocking control flow is established, but I did not execute a stalled-download test.

### 4. An interrupted New Game loses its prologue restart across fresh browser sessions

**Where** — `src/app/flow.js:10–15, 76–79`, `src/app/save.js:50–70`, `openspec/changes/last-keeper/specs/prologue-story/spec.md:54`.

**Evidence** — New Game clears the checkpoint, preserves the persistent `seen` flag and records the prologue restart only in session storage.

**Failing scenario** — Finish the introduction, select New Game, close the tab during the bridge, then open the game in a fresh tab without restored session storage. The game opens the meadow menu. Continue bypasses the interrupted prologue.

**Fix** — Persist the pending prologue restart until completion or skip, if the interrupted-prologue requirement applies to New Game as well as the first-ever launch.

**Severity** — low, confirmed behavior. The intended fresh-session policy needs clarification.

### 5. Documentation still directs agents and metrics users toward the removed prologue

**Where** —

- `docs/metrics.md:56` — instructs users to filter prologue statistics by `level = temple`, while new events use `vigil`.
- `docs/metrics.md:99` — places the dodge lesson in the former temple encounter.
- `docs/ftue.md:22` — specifies nine-second pauses between waves. `src/tuning.js:73` sets 150 ticks, or 2.5 seconds.
- `docs/decisions.md:31` — still states that the old introduction is active.
- `openspec/changes/last-keeper/design.md:52` — calls Dawn the only prologue hint, contradicting the three hints specified in `lessons/spec.md:22`.
- `AGENTS.md:41–42` — omits the supported `power` order and describes the meadow's sword reach without identifying its scope.

**Failing scenario** — An agent following the metrics instructions obtains no prologue data for new players. An agent following the FTUE timings expects substantially longer pauses than the implemented game provides.

**Fix** — Update the current instructions and mark superseded decisions as historical.

**Severity** — low, confirmed.

### 6. New visual assets lack explicit credits

**Where** — `CREDITS.md:3–32`.

**Evidence** — The added armour, character, cloak and 13 sound files have corresponding credits. The following added assets lack an explicit source and licence entry.

- `public/vigil.glb`
- `public/poster-tall.webp`
- `public/poster-wide.webp`

The updated `public/poster.webp` also lacks an explicit entry.

**Failing scenario** — A maintainer auditing the public game's assets cannot establish their provenance from the credits table.

**Fix** — Credit `tools/vigil.py` for the authored geometry and `tools/poster.py` for the three game-rendered posters.

**Severity** — low, confirmed.

## Other requested checks

### Launches and compatibility

| Entry point | Result |
|---|---|
| First launch | Vigil bridge, then water, shore and menu |
| Second launch after completion | Meadow menu |
| After skip | Water, then meadow menu |
| Reload during any vigil encounter | Restarts at bridge |
| Reload during water or shore after ordinary completion | Restarts shore scene |
| Reload during meadow play | Restores checkpoint if one exists |
| New Game | Clears checkpoint and starts vigil |
| Continue with valid old meadow save | Restores meadow checkpoint without the dodge slow-motion lesson |
| Old `temple` resume mark | Opens vigil |
| Old `temple` checkpoint | Discarded as invalid |
| Old `temple` recording | Rejected as `Malformed recording` |
| `?level=temple` | Falls back to meadow debug play |

The deliberate `temple` session-storage alias supports rollback. The remaining architectural temple references describe actual buildings, including the meadow's distant temple. The old audio `hush` scene and `firesOf()` logic also remain, although the vigil no longer selects that scene.

### Captions, lessons and audio

The caption queue enforces eight-word lines, named speakers, display duration and important-line preemption. The handover to Tavi resets lesson progress. Meadow dodge slow motion is gated by the first stored warning and ends on a ground roll, its strike or its cancellation.

My simulated vigil run reached water and produced no event type missing from `SOUNDS`. The sound queue has recorded-file failure fallbacks and per-place PCM accounting. I did not independently execute the PCM budget tests.

### Privacy and repository contents

- New telemetry fields are limited to boss health, victory state, fight outcome and number of powers taken.
- Runtime requests visible in the source target same-origin game assets and PostHog. The statistics gates cover debug links, automated browsers, DNT, GPC and statistics settings.
- The existing sender retains campaign parameters and permits SDK-generated `$` properties. The exact SDK-generated payload was not independently verified.
- I searched the added textual lines across the commit history and commit messages. No newly exposed credential or private filesystem path was identified. Two Tripo model UUIDs are present in builder comments. I could not establish whether those identifiers confer access.
- The commit-author email is also present in the base commit.

## Coverage

**Read closely** — Application flow, saves, lessons, captions, screens, launch integration in `main.js`, audio queue, engine, place ownership, score and music, telemetry event construction, recording validation, relevant tests, migration design and story/lesson specifications, credits, and relevant documentation.

**Not fully verified** — Python tooling and CI paths, every individual sound variant, the full test suite, actual browser telemetry payloads, visual layout, hardware measurements and audio playback. No browser, GPU, network, file writes or Git mutations were used.