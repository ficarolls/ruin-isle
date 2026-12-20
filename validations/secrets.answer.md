VERDICT: REFINE

1. **The sea crossing needs an explicit height model.** Adding `walk` and `hole` alone can let the hero walk across descending gaps or make the return jumps impossible. The existing terrain at `(26,44)` is 4.30 m high, while `(35,46)` is −1.84 m. Falling depends on height relative to the ground function.
   Evidence: `src/levels/meadow/land.js:99–124`, `src/sim.js:229–256`.
   Proposed change: define stone surfaces and a separate logical fall height. Test walking, jumping and returning in both directions.

2. **Small stones may never become safe recovery points.** `keepSafe` checks four points 0.8 m away from the hero. A successful landing on a narrow stone will therefore leave the previous safe position unchanged.
   Evidence: `src/sim.js:260–276`, `src/tuning.js:11`.
   Proposed change: size each landing area to accommodate this margin and test falling after landing on every stone.

3. **The thicket can potentially be bypassed.** Adding a circle to `walk` creates a walkable union with the existing meadow. Bushes across its nominal entrance do not guarantee that the sides are inaccessible.
   Evidence: `src/levels/meadow/land.js:58–87`, `src/geometry.js:34–69`.
   Proposed change: create a bounded pocket with one entrance. Test approaches from both sides, including jumping, dashing and attempting to open the chest through bushes.

4. **A tower ramp cannot overlap itself vertically.** The engine supports one height per horizontal coordinate. Grounded heroes immediately acquire that height.
   Evidence: `src/levels/meadow/land.js:60–73`, `src/sim.js:232–250`.
   Proposed change: use a single ascending arc around the tower, with an isolated corridor and summit. Reuse the ramp interpolation. Test ascent, descent and attempts to shortcut from the surrounding ground.

5. **Chest activation needs stronger conditions than proximity.** The existing chest checks use horizontal distance. `fallen` heroes remain in `play` until recovery, allowing a secret chest to open while falling or approaching from below.
   Evidence: `src/levels/meadow/script.js:119–126,165–168`, `src/enemies.js:5`, `src/sim.js:252–276`.
   Proposed change: require grounded, accessible contact at the chest's elevation. Return immediately after starting an offer. Reuse the gifts lane's named-chest mechanism.

6. **Coordinate the persistent chest state with gifts.** The contract specifies `found`, but existing gate progression and checkpoint validation also depend on card count. An early secret can invalidate a grass checkpoint or advance the court incorrectly.
   Evidence: `src/levels/meadow/script.js:58–85,126`, `contract.md:25–26`.
   Proposed change: retain `chests.small/big` as story state and `found` as collected secret names. Test save/load and retry after each secret, including before solving the mirrors.

7. **The view requires additional changes for elevation and water.** Chest models and opening effects currently use the ruins' fixed `FLOOR`. Meadow's visual ground always returns a height, even where the new rules would define a hole.
   Evidence: `src/view/stages/meadow/ruins.js:102–111`, `src/view/stages/meadow/effects.js:79`, `src/view/stages/meadow/land.js:8`, `src/view/stages/index.js:7–13`.
   Proposed change: use shared secret elevations, return `null` over water for visual ground, and keep a separate terrain-height function for rendering. Update chest lids from `found` and the pending `offerFrom`, including after reload.

8. **Explorer needs more than a new entry in `BOTS`.** `travel()` reconstructs every bot except `walker`. The fight runner does not return collected secrets, and its limits do not require explorer to finish.
   Evidence: `src/lab/bots.js:190–197`, `src/lab/fights.js:119–153`, `tools/fights.mjs:72–80,172`.
   Proposed change: register explorer as a meadow-specific travelling bot. Report its collected chest names and fail the command if any of the 20 seeds misses a secret or fails to finish.

9. **Enemies can enter the new holes.** Enemy movement uses `slide` without checking `hole`. The inspector explicitly reports enemies occupying holes.
   Evidence: `src/enemies.js:99–108`, `src/lab/inspect.js:335–338`, `src/levels/meadow/land.js:25`, `src/tuning.js:32`.
   Proposed change: keep the route outside enemy reach, including movement and separation margins. Preserve the existing enemy mechanics.

10. **Vista needs height-aware clipping and a deliberate final approach.** The camera's wall clipping uses a fixed 7.2 m threshold. Increasing distance and FOV also cannot guarantee that the camera faces north toward the temple. The proposed tower location is approximately 50° away from the starting heading.
    Evidence: `src/view/stages/meadow/camera.js:7–34`, `src/camera.js:27–35,70–97`, `src/levels/meadow/land.js:10`.
    Proposed change: align the final ramp segment toward the temple, handle tower-specific camera obstruction, and reset the vista interpolation on retry and level change. Check the starting and summit views in portrait and landscape.

11. **The existing replay acceptance condition is insufficient.** The three recordings start at grass, court and warden. Court and warden already receive automatically dealt gifts at initialization. The warden recording has no chest choice at all.
    Evidence: `test/meadow-replay.json`, `test/sim-replay.test.js:10–43`, `src/levels/meadow/script.js:48–54`.
    Proposed change: gifts owns the revised replay baseline. Establish it before secrets work, then require identical hashes for all three full recordings after adding secrets. Check that new terrain and static colliders do not change old movement.

12. **The performance gate misses the most expensive new view.** The existing benchmark follows the normal story, and quality selection uses four existing views. Neither exercises the summit panorama.
    Evidence: `src/lab/speed.js:14–23`, `src/view/stages/meadow/index.js:64–69`, `src/view/stages/meadow/ruins.js:125–130`.
    Proposed change: batch the tower and rocks using existing stone batching. Add a summit view to quality selection and measure its world and shadow draws separately.

13. **Clarify ownership of shared integration points.** The current contract omits stable bush ID ranges, secret chest vertical geometry, density-test inputs, and ownership of `src/lab/fights.js` and `tools/fights.mjs` changes required by tasks 4.6 and 5.6.
    Evidence: `contract.md:23–30`, `design.md:116–120`, `tasks.md:29,38–39`.
    Proposed change: define one shared pure geometry table, reserve thicket IDs, and use bushes/secrets to satisfy the density test independently of life. Keep existing `chest`, `offer`, `fell`, and `back` events, which already have sound decisions in `src/sound/effects.js:311–324`.

Read-only review completed. No files changed. Terrain values were checked against the current functions. Tests and visual playthroughs were not run.