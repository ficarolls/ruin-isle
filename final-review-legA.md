## System Model

Reviewed `56bda63...d374cfc` and `d374cfc...36357e5`, including the two previously unread ranges.

The simulation owns combat, gifts, bush collisions, pickups and story progression, while the view reads simulation state and produces visual cues. Completed secrets are persisted in `story.found`, and ruin progression depends on `story.chests`.

Checkpoint validation correctly requires zero completed ruin chests at `grass`, zero or one at `puzzle`, one or two at `court`, and two at `warden` and `end`, with the gift count matching all completed chests. Checkpoints exclude unfinished offers, cut bushes and ground pickups, while retries preserve completed chests and gifts.

The sound forwarding and stage hooks match the shared contract for both reviewed lanes. Static inspection confirms that the secret geometry joins the existing stone batch, the three lids share one draw per pass, and the 25 intact bushes contribute 4,200 triangles in one batch across all quality tiers. The fifth quality-selection view includes the tower.

This was a read-only review. Runtime behavior, GPU measurements and the separate wildlife lane were not verified.

---

### 1. Explorer cannot resume from the tower when its exit route is filtered out

**Where**: `src/lab/bots.js:193–222`, `src/lab/places.js:26–33`, `src/lab/control.js:107–109`

**Evidence**: `secretOf()` assigns the tower's descent legs to `stones`. `resume()` excludes every leg associated with an already completed secret, except some offshore return legs. Each lab bot invocation creates fresh memory.

**Failing scenario**:

1. Collect the thicket and sea stones gifts manually.
2. Climb the tower and collect its gift.
3. Start `explorer` while still on the tower.

All three secrets are complete. `resume()` returns the end of the route, and the explorer falls back to the walker. The walker heads northwest toward the main path, while the tower's only exit begins to the south. The bot pushes against the tower boundary instead of descending.

The same problem can occur with the tower and stones completed while the thicket remains undiscovered.

**Issue**: The previously unread resume change leaves valid starting positions from which the explorer cannot complete its documented task.

**Root cause**: The route associates both travel and reward collection with chest completion. Completing a chest does not remove the need to navigate out of its location.

**Fix**: Select the exit route based on the hero's current location before filtering destinations by completed chests. Add a resume test from the tower with all three gifts already collected.

**Severity**: medium

---

### 2. The six-gift pool produces an invalid fifth offer

**Where**: `src/cards.js:29–32`, `src/script.js:33–38`, `src/sim.js:79–80`, `src/main.js:243–247`, `test/sim-meadow-life.test.js:201–211,251–262`

**Evidence**: `deal()` always removes three entries from the available pool, regardless of its remaining size.

**Failing scenario**: Create a run with `gifts: OLD_GIFTS`. Collect all three secret gifts and the small ruin chest. Opening the big chest now produces two valid gift IDs and `undefined`.

`choose(run, 2)` rejects that option. The offer renderer would throw when reading `card.name` for the missing ID.

**Issue**: The supported simulation pool option can violate the offer data contract. Existing historical replay tests avoid this path, and the normal ten-gift browser run has sufficient gifts.

**Fix**: Define the behavior for exhausted custom pools and ensure `deal()` returns only valid gift IDs. Preserve the three historical replays and the three-choice guarantee for the normal game.

**Severity**: low

---

### 3. Bushes briefly become opaque again when play resumes

**Where**: `src/view/stages/meadow/bushes.js:254–267`, `src/view/pace.js:85–89,283–288,313–314`, `src/main.js:125–129,684–687`, `src/view/view.js:559–560`

**Evidence**: Bush fading resets to full opacity whenever `frame.real` equals zero. The frame scheduler also produces a zero-time live frame after restarting its clock.

**Failing scenario**: Pause with the camera inside a bush after it has faded. Resume after the pause picture has settled. The first live frame can reset the bush to full opacity, after which it fades again over subsequent frames. Calling `__lab.draws()` while paused also resets the fade and redraws the actual picture.

**Issue**: The previously unread fading change can restore the obstruction it was designed to remove.

**Root cause**: Zero elapsed time is used to identify synthetic pictures, although it also occurs during ordinary live rendering.

**Fix**: Preserve existing fade values on zero-time live frames. Identify synthetic pictures separately when assigning their initial fade values.

**Severity**: low

---

### 4. The new stone surfaces produce grass or sand footsteps

**Where**: `src/main.js:608–617`, `src/view/stages/meadow/land.js:10–13`, `src/view/stages/meadow/effects.js:104–110`, `src/levels/meadow/land.js:215–227`

**Evidence**: Footstep sound selection treats every meadow position with `z > 3` as either grass or sand. The meadow's walking effects also emit grass leaves in that region. The new tower and sea stones are solid stone surfaces with their own standing heights.

**Failing scenario**: Walk across the tower's upper platform or along a sea stone. The hero produces grass or sand footsteps and emits leaf particles from the stone.

**Issue**: The new terrain is correctly represented in movement and rendering but is missing from the existing surface-dependent sound and particle systems.

**Fix**: Expose a shared visual surface classification that recognizes the tower and sea stones. Use it for footsteps and walking particles.

**Severity**: low

---

### 5. Recording documentation omits the incompatible version change

**Where**: `src/lab/record.js:66,147–155`, `docs/testing.md:42–48`

**Evidence**: Recordings now use version 3, and `replay()` explicitly rejects version 2. The documented replay workflow does not mention the version restriction.

**Failing scenario**: Save a lab recording before the gifts change and replay it using the new checkout. The command exits with `Unsupported recording version`, without reaching the documented comparison.

**Issue**: The documented replay behavior is incomplete following the deliberate recording-format change.

**Fix**: Document the version restriction and distinguish ordinary lab recordings from the three historical simulation regression fixtures. No compatibility layer is required.

**Severity**: low

VERDICT: 5 findings.