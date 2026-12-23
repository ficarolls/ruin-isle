## System Model

Ruin Isle separates deterministic game rules from rendering, sound, application flow and telemetry. The vigil script owns the prologue's progression, the King's power losses and the sacrifice. Enemy movement and attack impacts run through `enemies.js` and `shadow.js`, while `land.js` defines the terrain and its obstacles. The view consumes this state directly, including Tavi's position and the King's attack poses.

## Findings

### 1. Waiting on the stair skips three of the King's power-loss scenes

**Where:** `src/levels/vigil/script.js:251–299`, `168–174`.

**Evidence:** With seed 7, I ran the Keeper from the King's starting position to `z <= -32`, then stopped. The resulting events were:

| Tick | Event |
|---:|---|
| 1500 | King's entrance |
| 8100 | Hammer lost |
| 8100 | Final blow queued |
| 8161 | Spear, Dawn and fire lost together |

The deadline overrides the hammer-catching scene on the same tick that it starts. `endKing()` removes the remaining powers simultaneously. This violates the specified four-second minimum between losses.

**Fix:** Make the arena-wait and power-loss deadlines coherent. Reserve enough time for all four losses before triggering the final blow.

**Severity:** medium. Confirmed.

### 2. The King walks onto the destroyed bridge

**Where:** `src/enemies.js:127–159`, `src/shadow.js:48–56`, `src/levels/vigil/land.js:60–80`.

**Evidence:** Starting at the King step, run south until `z ≈ 16.99`, then stand still. Five of ten seeds produced the inspector fault `Enemy in a hole`.

For seed 1, at tick 2042:

- King: `(0.5575, 18.5016)`
- Attack: `rake`
- `ground.hole(...) === true`

The movement and attack-travel checks accept the original bridge's footprint even after its destruction.

**Fix:** Include the collapsed bridge boundary in the King's movement and attack-travel constraints. Cover both walking and travelling attacks in a regression test.

**Severity:** medium. Confirmed.

### 3. Tavi runs through empty air on his way to the court

**Where:** `src/levels/vigil/pupil.js:26–32, 65–72`, `src/view/stages/vigil/tavi.js:164–172`.

**Evidence:** During the guardian-to-King transition, Tavi runs directly from `HIDE` toward `STAIR_HEAD`. This crosses the gap between the square and the staircase.

Both `idle` and `careful`, seed 7, produced 284 ticks outside the walkable terrain. Tavi was up to **4.08 m outside the terrain**, for approximately 4.7 seconds. The view uses these positions directly.

**Fix:** Route Tavi through the staircase entrance before sending him toward its top. Test his complete route against `ground.walk()`.

**Severity:** medium. Confirmed by simulation.

### 4. Metrics attribute the next boss to the previous encounter

**Where:** `src/metrics/index.js:81–90`, `src/main.js:72–82`.

**Evidence:** On the transition from `horde` to `colossus`, the script creates the guardian before `metrics.frame()` runs. The new transition logic reads the guardian's health and then finishes the **horde** summary.

Consequently, a completed horde encounter reports `foe_left: 100` and `foe_beaten: false`, contrary to the field contract in `docs/metrics.md`.

**Fix:** Associate the boss snapshot with its encounter. Finalize that encounter using its own outcome before recording the next boss.

**Severity:** low. Confirmed by code trace.

## Verification

| Probe | Wins | Inspector faults |
|---|---:|---:|
| Standard duel, `careful`, 100 seeds | 100 | 0 |
| Standard duel, `skilled`, 100 seeds | 5 | 0 |
| Square duel, `careful`, 20 seeds | 20 | 0 |
| Square duel, `skilled`, 20 seeds | 1 | 0 |

Also tested stationary players, both arenas, stair waiting, court edges, corners, braziers and the bridge stub.

## Coverage

- Read the assigned commit ranges, relevant enclosing functions and their simulation, rendering and metrics consumers, along with the review guidance and relevant project specifications.
- The checkout was actually at `1ece136f`. I reviewed `5fdd53c1` directly from Git objects and executed its JavaScript modules through an in-memory loader.
- No file writes, Git mutations, browser, GPU or network access. Rendered visual quality, sound and the full test suite were not checked.