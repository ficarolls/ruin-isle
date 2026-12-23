## System Model

The vigil is a deterministic simulation driven by a level-specific story. The shared simulation owns movement, damage and buffered input, while the vigil script owns progression, power losses and cinematic sequences. The view reads that state and renders attack warnings without the meadow's ground markings. The laboratory bots read the simulation's precise attack geometry and produce player inputs.

## Finding

### The King's final blow can pass through a court brazier

- **Where:** `src/shadow.js:120–134`, `src/enemies.js:675–678`, `src/levels/vigil/land.js:86`
- **Evidence:** In a seed-1 King encounter, placing the Keeper at the valid settled position `(-12.6, -62.6)` produces the last strike at tick 6662. Immediately before impact, the King is 4.40 m away and `clearRay` returns `false`. The corresponding eastern corner produces a 4.29 m gap.
- **Failing scenario:** A Keeper waiting in the corner behind the brazier receives the scripted finishing blow through the bowl. This is distinct from the known stair issue.
- **Fix:** Account for obstructed corner positions when staging the scripted final blow, preserving its guaranteed outcome and deadline.
- **Severity:** low
- **Confidence:** plausible. Confirmed in the simulation with legal settled coordinates. I could not establish whether normal movement can reach that isolated corner.

## King fairness experiment

I ran seeds 1–100 with the current bots and again with their new King-specific body and landing knowledge disabled in memory. All game rules remained identical.

| Bot | Current wins | Without new knowledge |
|---|---:|---:|
| Careful | 100/100 | 99/100 |
| Skilled | 5/100 | 6/100 |

Non-final hits received:

| Move | Careful current | Careful without | Skilled current | Skilled without |
|---|---:|---:|---:|---:|
| Back | 10 | 3 | 53 | 64 |
| Rake | 0 | 0 | 61 | 53 |
| Pillars | 0 | 0 | 38 | 33 |
| Breath | 0 | 1 | 31 | 31 |
| Leap | 0 | 0 | 39 | 40 |
| Sweep | 0 | 0 | 38 | 37 |
| Crush | 0 | 0 | 21 | 21 |
| Rush | 0 | 0 | 10 | 10 |

Without the new knowledge, Careful loses seed 17. Skilled remains within the specified difficulty range in both versions.

Every ordinary King attack has a coded warning. The pillars have advance cracks, the leap has a growing landing shadow, and the sweep has a visible fire wave. The bot knows exact mark geometry and the King's future landing position before his body travels there. These results establish that the current difficulty targets hold, but they cannot establish that a human can read those warnings equally well.

## Other verification

- **Deadlines:** Tested 15 stationary scenarios covering bridge, waves, guardian, court corners, stairs, collapsed bridge and direct sacrifice starts. Every scenario reached `status: won`. The complete idle prologue finished in 303.47 seconds.
- **Story and locks:** Traced initialization, power losses, the encounter transitions, cinematic locks, hovering, falling and skip. No additional actionable defect found.
- **Meadow:** All three historical replay fixtures still match. The simulation, gifts, jumping, secrets and checkpoint tests passed.
- **Tests:** 133 of 134 passed. The remaining test failed because the sandbox prevented esbuild from reading its inputs.

## Coverage

Read closely: simulation, arsenal, vigil story and land, pupil and sacrifice, enemy attack scheduling and impacts, King and guardian rules, bots, inspector, fight runner, recording, input changes, and relevant King warning rendering paths.

Read selectively: lab control, look, app flow, meadow changes, and the relevant OpenSpec requirements and tests.

Did not complete the dedicated duel and world test run because the command runner stopped launching processes. No browser, GPU, network or device testing was performed. No repository files were changed.