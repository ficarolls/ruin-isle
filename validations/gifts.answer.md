VERDICT: REFINE

1. **The replay acceptance criterion is impossible as written.** Two of the three recordings start at `court` and `warden`, with gifts already assigned. The Warden recording has no `offer` event at all. With the proposed ten-card pool, replay seed 3 starts with `seeker, ward` instead of `quick, storm`.
   Evidence: `test/meadow-replay.json:1`, `test/sim-replay.test.js:28-43`, `src/levels/meadow/script.js:48-54`.
   Proposed change: preserve the three existing recordings using the six-card pool from task 3.2. Pass that pool through run creation and chest offers. Add a separate recording for the new mechanics. Preserve the existing win assertions.

2. **Chest progression has two additional dependencies on card count.** Restoring the court gate and entering the court currently depend on `run.cards.length`. A secret gift could incorrectly enable story progression.
   Evidence: `src/levels/meadow/script.js:60,106-110,126-134`.
   Proposed change: derive both decisions from completion of the `small` chest. Explicitly test loading a checkpoint with two secret gifts and an unopened small chest.

3. **Checkpoint validation needs a more precise contract.** A chest becomes visually open before its gift is chosen. Existing checkpoints deliberately exclude such pending rewards. Current validation also prohibits all gifts before solving the puzzle.
   Evidence: `src/levels/meadow/script.js:71-85,94-99`, `test/sim-levels.test.js:62-69`, `src/main.js:251-261`.
   Proposed change: keep `story.chests` for ruin chests and `story.found` for completed secret chests. Count only completed chests in `keep` and `kept`. Clear `offerFrom` after choice and encounter reset. Retain existing story-stage constraints for ruin chests alone.

4. **The life lane cannot pass its tests independently under the current contract.** It owns all seven recorded sounds, but five corresponding recipes belong to gifts. Its standalone PR will fail the recorded-file-name test.
   Evidence: `.local/orchestrate/lm-1220/contract.md:16-20`, `test/sound.test.js:79-88`.
   Proposed change: transfer the five gift sound files and their credit entries to gifts, or make life depend on gifts.

5. **Bush collisions must update within the same simulation tick.** `contact` currently exits early whenever the puzzle is solved. Additionally, enemy hits immediately following `contact` use the existing `run.solids`.
   Evidence: `src/levels/meadow/script.js:189-192`, `src/sim.js:279-294,425-443`.
   Proposed change: process bushes independently of mirror conditions. Rebuild solids immediately after cutting. Check sword visibility against walls while excluding the target bush itself, since `clearRay` currently applies exclusions only to static colliders (`src/enemies.js:22-27`).

6. **Pickup handling needs explicit lifecycle and collision rules.** Retries clear enemies and projectiles but have no pickup reset. Movement and contact calculations are planar, and a fallen or defeated hero could accidentally collect a heart.
   Evidence: `src/sim.js:27-38,405-443`, `src/enemies.js:5`, `src/script.js:16-20`.
   Proposed change: initialize and clear `run.pickups` during encounter reset. Specify pickup radius, lifetime in ticks, ground contact, and collection eligibility. Define event behavior when a full-health hero touches a heart. Test expiry, retry, simultaneous lethal damage, and jumping over pickups.

7. **Ward Stone must preserve the enemy attack contract.** Returning `false` from `hurt` after absorbing a blow allows the same charging enemy to hit again. Incrementing `hitsTaken` without `hurt` fails the inspector.
   Evidence: `src/enemies.js:337-348`, `src/sim.js:369-382`, `src/lab/inspect.js:349-359`.
   Proposed change: a ward absorption consumes the cast by returning `true`, while leaving damage statistics intact. Specify immunity and knockback behavior. Apply the ward only where `rules.hearts` is enabled, leaving the scripted temple duel intact.

8. **The fight matrix cannot currently run specified gift counts.** `playFight` accepts only tuning, and debug story fights automatically receive gifts. `playLevel` exposes no loadout argument.
   Evidence: `src/lab/fights.js:17-32,84-89,119-121`, `tools/fights.mjs:60-79`.
   Proposed change: provide deterministic fight fixtures with explicitly selected 0-, 2-, and 5-card loadouts, initialized before hero stats are calculated. Keep the existing fight matrix and its coverage checks. Assign shared fight-runner changes to gifts before the secrets lane adds `explorer`.

9. **Existing tests require deliberate updates.** Tests call `deal` and `offer` without chest names, manually construct offers, use a separate frozen tuning object, and assume seed 2 grants Stone Heart. The checkpoint test also reuses the historical replay.
   Evidence: `test/sim.test.js:17-41,449-486`, `test/sim-levels.test.js:7-16,42-86,96-103`, `test/lab.test.js:89-96`.
   Proposed change: update every caller and fixture explicitly. Preserve the generic lab offer behavior for the temple. Use fixed reward fixtures where the test concerns a particular gift.

10. **Pickup identity can accidentally change combat determinism.** `nextId` is shared by enemies, attack marks and projectiles. Enemy IDs therefore already depend on encounter history.
    Evidence: `src/enemies.js:55,181-185`, `src/sim.js:311`, `test/sim-replay.test.js:12`.
    Proposed change: use distinct deterministic pickup identifiers derived from bush/enemy IDs, without consuming `nextId`. Clarify that enemy heart rolls are reproducible for identical inputs and assigned IDs.

11. **The secrets contract needs an opening condition beyond planar proximity.** A tower chest can be within horizontal reach from a lower ramp, and a sea chest might be nearby during a fall.
    Evidence: `.local/orchestrate/lm-1220/contract.md:25-26`, `src/levels/meadow/script.js:124-125,166-167`, `src/enemies.js:5`.
    Proposed change: gifts supplies the named offer mechanism; secrets owns chest accessibility checks for height, ground and approach. Define whether secret membership is stored exclusively in `found` before implementation.

12. **The visual design misses existing UI and rendering contracts.** New gift icons will be empty SVG references, and the Fleet Foot cooldown indicator will start partially filled.
    Evidence: `src/main.js:29,219-221,242-245,412,447`, `public/index.html:20-25`.
    Proposed change: add four SVG symbols and calculate the dash indicator using the effective cooldown. Check five owned gifts and the result screen on mobile.

13. **The current performance plan underestimates bush collision costs and visual updates.** Solids are rebuilt twice per tick. Collision settling can traverse every bush several times per movement step, and fight inspection scans them again.
    Evidence: `src/sim.js:425,443`, `src/geometry.js:34-79`, `src/lab/inspect.js:156-169`.
    Proposed change: reuse a derived solids list until its contents change. Render bushes and pickups with bounded, reusable mesh batches. Derive their visibility from run state so retries, reloads and benchmark scenes work. Keep Seeker targeting in the meadow stage and reuse shared effects for rendering. Measure both CPU and draw-call costs.

14. **Lab recordings have a separate compatibility concern.** Version 2 recordings restore complete historical run objects directly, including old tuning and missing pickup, ward and chest fields.
    Evidence: `src/lab/record.js:15,62-68,147-155`.
    Proposed change: explicitly version incompatible recording schemas and reject older versions cleanly. Test JSON round-trip with the new fields and expose pickups and ward readiness through the existing inspector.

Validation was read-only. Card-pool differences were verified by executing the proposed deal algorithm against existing seeds. Runtime fights, replay tests and frame-time measurements were outside this design review.