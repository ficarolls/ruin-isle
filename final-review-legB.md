## System Model

Reviewed the life lane at `4e110fe`, including the previously unread range `651fd39..4e110fe`, and the integrated tree at `dd8440d`.

The meadow simulation owns the hero, bushes, pickups, gifts and chest progression. The three new view modules consume simulation state and events. Wildlife has its own random generator and animation clock, while Seeker's Chime uses simulation ticks to schedule a visual and audio cue. The shared sound engine plays these cues according to their availability and priority.

The integration preserves the module boundaries and sound registrations. I found three issues involving presentation resets, sound readiness and documentation.

## Findings

### 1. Changing picture quality alters active gameplay effects

**Where:** `src/view/view.js:303–314, 522–538`, `src/view/stages/meadow/bushes.js:290–320`, `src/view/stages/meadow/secrets.js:118–135`.

**Evidence:** Quality selection renders synthetic runs and then calls `stage.reset(lastRun, false)` before restoring the actual picture. The bushes module resets `nextChime` to the current simulation tick. The secrets module clears its pending `sinking` state both during reset and when a synthetic run has a hero who is standing.

Two failing sequences follow:

- Obtain Seeker's Chime and approach an unopened chest. Immediately after hearing the chime, pause and change picture quality. Resume play. The next simulation tick triggers another chime, bypassing the four-second interval.
- Fall between the sea stones, then pause before the hero reaches the splash height of 1.5 m. Change picture quality and resume. The pending splash has been cleared. The simulation continues the fall without emitting another `fell` event, so the splash never appears.

The wildlife module already preserves its corresponding state during this operation through its clock check and `fresh` argument.

**Issue:** Changing a graphics setting can restart Seeker's Chime's cooldown and cancel a pending environmental effect.

**Root cause:** The stage reset interface serves both encounter resets and presentation restoration after synthetic rendering. These operations have different state-preservation requirements.

**Fix:** Distinguish picture restoration from an encounter reset. Preserve `nextChime` and `sinking` during picture restoration, and restrict changes to pending fall effects to updates of the actual run. Add regression coverage for both sequences.

**Severity:** low

### 2. New wildlife cues can be lost during audio startup

**Where:** `src/main.js:522–531`, `src/sound/index.js:34–40, 56–61, 94–95`, `src/sound/queue.js:44–59, 62–94`, `src/sound/engine.js:207–228`, `src/view/stages/meadow/life.js:235–241, 412–419`.

**Evidence:** Audio loading starts after the browser permits audio playback. The queue executes one job at a time, awaiting fetch, decoding or synthesis. Combat and gift sounds have rank 200. Wildlife sounds have rank 250.

A returning player can start the meadow while the queue is still working. For example, a slow download of `heartDrop.wav` delays both wildlife buffers. If the player approaches a flock before `birds` is ready, the flock takes off and sends its cue. `engine.play` returns immediately because the buffer is absent. The flock has already transitioned to flight, so that cue is never retried.

**Issue:** The first encounter with wildlife can be silent, despite the audible-takeoff requirement in `openspec/changes/living-meadow/specs/ambient-life/spec.md:9–14`.

**Root cause:** An existing limitation of the sequential audio loader now affects the new, deliberately low-priority environmental cues. Adding the gifts lane increases the work scheduled ahead of wildlife.

**Fix:** Prefetch the small recorded meadow sounds during stage loading and make their buffers available after audio unlock. Preserve combat priority when choosing voices.

**Severity:** low

### 3. Completed OpenSpec tasks contradict the implementation and the density test

**Where:** `openspec/changes/living-meadow/tasks.md:38, 53`, `openspec/changes/living-meadow/design.md:115, 130`, `src/view/stages/meadow/life.js:130–161`, `test/sim-secrets.test.js:254–265`.

**Evidence:**

- Completed task 7.1 requires three `InstancedMesh` objects. The implementation and revised design deliberately use one.
- Completed task 5.5 instructs maintainers to add bushes or birds if the density test fails. The test counts bushes, secret chests, stones and the tower. Adding birds cannot change its result.

**Issue:** A future maintainer following either completed task can make unnecessary rendering changes or attempt a density-test fix that has no effect.

**Fix:** Update task 7.1 to specify the single combined mesh. Update task 5.5 to match the actual density test and shared lane contract.

**Severity:** low

## Integration checks

**Stage lifecycle and event delivery**

`src/view/stages/meadow/index.js:57–61, 81–102` constructs, attaches, resets and updates all three modules. All receive events before the swing-only early return. Life receives both `dash` and `swing`, bushes receive `bushCut`, and secrets receive `fell`.

**Placement**

- Flock landing sites exclude all bushes in `PLACES.bushes`, including the five thicket bushes. Their centers belong to the path verge.
- Butterflies use the sampled flower locations. They do not depend on chest or bush state.
- Fish selection excludes the east coast. The permitted starting coordinates and maximum jump length also keep the fish away from the sea-stone crossing at z 36–56.
- The tower's camera supplies wildlife with the updated projection and camera position. Its broader view introduces no rule-state dependency.

Evidence is in `life.js:18–50, 164–198, 345–374`, `levels/meadow/land.js:25–47, 108–127` and `src/camera.js:99–121`.

**Sound delivery**

The merge retains all seven new sound mappings, recipes, queue entries and test registrations. `main.js:377` forwards registered view cues once. The simulation event dispatcher is separate from that path.

Quality-selection pictures use `dt = 0`. Wildlife also checks that view time advances, protecting the 40-frame restoration and `__lab.draws()` from emitting wildlife sounds. Seeker's Chime checks actual run identity and advancing simulation ticks, protecting it from synthetic cues. The reset and loading exceptions are described in findings 1 and 2.

**Phone rendering cost**

Static inspection permits the following counts for wildlife.

| Cost | Tier 0 | Tiers 1–3 |
|---|---:|---:|
| Visible birds | 12 | 24 |
| Visible butterflies | 10 | 20 |
| Maximum visible fish | 1 | 2 |
| Instanced draw calls | 1 | 1 |
| Submitted triangles | 1,518 | 1,518 |

The combined mesh submits 46 instances of the 33-triangle geometry at every tier. Hidden instances collapse to zero size. Both tiers update all flocks and butterflies, and `draw()` marks approximately 3.7 KB of matrix and animation data for upload per frame. The lower tier reduces visible geometry and rasterization, while CPU simulation and submitted vertex work stay largely constant.

Relative to `56bda63`, the ordinary integrated meadow adds four draw calls when bushes are visible and the ruin mesh was already visible.

- Wildlife adds one world draw.
- Bush crowns add one world draw.
- Secret chest lids add one world draw and one shadow draw.

Stumps, ground hearts, Ward Stone and the sea splash introduce conditional additional draws. The static secret structures join the existing baked ruin mesh, although expanding that mesh's bounds can change its culling behavior. Actual total draw counts therefore depend on the scene.

Evidence is in `life.js:78–152, 377–449`, `bushes.js:161–204, 223–251`, `secrets.js:85–107`, `ruins.js:131–133` and `src/view/batch.js:105–114`.

**Determinism and persistence**

Wildlife does not write into `run` or modify simulation events. Its view cues bypass the simulation event recorder. The integrated chest state remains keyed by chest name, completed secrets are persisted through `found`, and the historical replay tests use `OLD_GIFTS` while preserving their existing fingerprints. Lab recordings have an explicit version increment to 3.

I found no additional determinism, checkpoint or lane-merge defect in these paths.

`CREDITS.md` and the testing table retain contributions from all three lanes. The reviewed source establishes wiring and static costs only. No tests, builds, browsers, benchmarks or audio playback were executed during this read-only review.

VERDICT: 3 findings