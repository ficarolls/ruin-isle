The PR 1 architecture is sound in principle. A separate `vigil` level, reuse of the existing combat system, and one instanced crowd mesh fit this repository. Several contracts need to be defined before implementation.

## Blockers

### 1. The proposed debug URL does not exist

**Evidence**

- `openspec/changes/last-keeper/design.md:27`
- `src/main.js:28–31,45–49`
- `tools/play.py:235–243`
- `src/metrics/send.js:46,71–80`

`?at=vigil` is neither recognized as a level selector nor classified as a debug URL. The `--at` argument of `play.py` translates into `level` and `step` query parameters.

Adding support for `?at` independently could also bypass the existing save and metrics protections.

**Smallest fix:** Use `?level=vigil&step=horde&lab=1` throughout the plan. Register the level in `levels/index.js`, `levels/ground.js` and `view/stages/index.js`. Keep the default first launch in `temple`.

### 2. Registering an unfinished level breaks the fight suite

**Evidence**

- `openspec/changes/last-keeper/tasks.md:13–14`
- `tools/fights.mjs:41–44,86–93`
- `src/lab/fights.js:121–159`

`npm run fights` automatically runs every registered level. PR 1 introduces `vigil`, but its complete story arrives in PR 5. The suite requires `walker` and `careful` to finish the level.

**Smallest fix:** Give PR 1 dedicated `vigil-horde` fight scenarios with an explicit completion condition and time limit. Exclude the unfinished level from the full-level test matrix until PR 5. Keep its individual fights in the default suite.

### 3. `reserve` does not guarantee an escape from the crowd

**Evidence**

- `openspec/changes/last-keeper/design.md:7,56`
- `src/enemies.js:165–208`
- `src/enemies.js:263–305`
- `src/lab/inspect.js:46–115,238–242`

`reserve` correctly limits simultaneous attackers to two. However, `hasEscape` checks only the proposed attack. It ignores existing warnings, enemy bodies and holes in the ground.

The inspector considers combinations of warnings and holes, but its escape simulation also ignores enemy bodies. With 24 enemies, a clear path in the inspector's calculation may be physically blocked in the actual game.

**Smallest fix:** Reuse the existing reservation queue. Extend the horde's escape check and inspector to account for overlapping warnings, legal ground and body obstruction. Add targeted tests with the hero surrounded and against the arena boundary. Preserve the meadow's recorded behaviour.

### 4. The idle-player requirement has no mechanism in the design

**Evidence**

- `openspec/changes/last-keeper/specs/prologue-story/spec.md:32–37`
- `openspec/changes/last-keeper/design.md:29–37,55–56`
- `src/levels/temple/script.js:77–91`
- `src/sim.js:311–339`

The specification requires an idle player to reach the water within seven minutes. The existing wave pattern waits for enemies to die. An idle player never attacks them.

Invulnerability alone cannot advance the story.

**Smallest fix:** Define an explicit, bounded encounter-completion rule in the `vigil` script for the bridge and horde. Assign it to PR 1 and test it with `idle`. The rule can later connect to the accepted story.

### 5. The phone fallback contradicts the crowd specification

**Evidence**

- `openspec/changes/last-keeper/specs/shade-horde/spec.md:3–8`
- `openspec/changes/last-keeper/design.md:103`
- `src/view/tiers.js:29–38`
- `docs/architecture.md:43–52`

The specification requires 24 living enemies. The design proposes reducing this to 14 on phones if performance is insufficient.

Selecting gameplay rules from the rendering tier would make a run behave differently across devices and compromise deterministic replay.

**Smallest fix:** First reduce the visual cost while preserving 24 simulated enemies. If reducing the actual crowd becomes necessary, revise the specification with the author and define the variant as an explicit, recorded simulation parameter.

## Important findings

### 6. The two enemy types require explicit combat contracts

**Evidence**

- `src/tuning.js:12–20,41–42`
- `src/enemies.js:59–73,84–114,140–163`
- `src/sim.js:315–330`
- `src/lab/inspect.js:20–36`

The generic enemy implementation can support `husk` and `soldier`, but both need tuning entries and permitted state transitions. `flinch` currently recognizes only `blob`, `raider` and `shade`.

Existing flaming sword damage is 20, 20 and 40 per combo. The design says a soldier survives four hits, while the specification only guarantees at least two.

**Smallest fix:** Define HP, radius, speed, attack range, warning duration, reach, arc, recovery and flinch behaviour for both enemies. Specify the normal sword sequence used to measure soldier durability. In PR 1, test the existing flaming sword. PR 2 extends the tests to the new arsenal.

There is no need for a separate horde combat engine.

### 7. Crowd movement conflicts with the inspector's progress rule

**Evidence**

- `openspec/changes/last-keeper/specs/shade-horde/spec.md:10–15`
- `src/enemies.js:246–275`
- `src/lab/inspect.js:179–193,396–405`

An enemy close to the hero can stop moving while waiting for an attack reservation. Other enemies sidestep. The inspector requires net radial progress toward the hero within six seconds.

Correct circling can therefore produce a `busy` fault. Dense crowds may also trap enemies or the hero against the arena wall.

**Smallest fix:** Define a circling distance and how waiting enemies remain active. Teach the inspector to accept genuine circling while still detecting stationary, unreachable or starved attackers. Test fixed spawn positions, crowd compression and edge cases without relaxing the existing collision limits.

### 8. The crowd renderer needs to integrate with the existing foe owner

**Evidence**

- `src/view/foes.js:408–481`
- `src/view/view.js:229–249,290–315`
- `src/view/stages/index.js:2–10`
- `src/enemies.js:90–94,259`
- `src/tuning.js:42`

`makeFoes` currently creates and manages individual enemy objects. Unknown types fail when the function tries to create their visual body. Dead enemies also remain in the simulation for 40 ticks, so the number of visible bodies can temporarily exceed the living-enemy count.

**Smallest fix:** Add one batched horde visual inside `makeFoes`. It owns both enemy types, instance assignment, pose updates and reset. The level script owns wave composition and spawn positions. Define whether dead enemies immediately leave the mesh and become particles, or occupy slots until their death animation ends.

### 9. Instanced animation requires matching lighting and shadow shaders

**Evidence**

- `src/view/light.js:75–112,128–148`
- `src/view/view.js:218–219,246–248`
- `node_modules/three/src/renderers/webgl/WebGLPrograms.js:339`
- `node_modules/three/src/renderers/webgl/WebGLShadowMap.js:431–439`

The proposed technique is feasible. However, the installed Three.js enables standard bone animation for `SkinnedMesh`, not `InstancedMesh`.

The existing toon shader's vertex hook can change positions, but the stock shadow material will not automatically perform the same animation. Normals also require the correct bone transforms.

**Smallest fix:** Make PR 1 explicitly implement shared animation logic for the toon and custom depth materials. Use the same per-instance animation frame in both passes. Skin positions and normals. Validate a visibly animated pose and its matching shadow.

### 10. Two draws require a stricter asset contract

**Evidence**

- `openspec/changes/last-keeper/design.md:55`
- `src/view/foes.js:171–212`
- `src/view/foes.js:398–424`
- `node_modules/three/src/renderers/webgl/WebGLShadowMap.js:537–541`

One `InstancedMesh` alone does not guarantee one world draw. Multiple materials and geometry groups can produce multiple draws. Separate swords, masks and transparent wisps would also increase the count.

The current shade uses multiple meshes and explicitly disables shadow casting on its model. The design's comparison of existing shades with 24 individual skeletons underestimates their actual structure.

**Smallest fix:** Require one geometry, one material and one skeleton layout. Include the mask and weapon in the mesh. Distinguish soldiers through per-instance parameters and use the shared particle system for smoke and ash.

### 11. Bone textures need explicit memory, warm-up and disposal contracts

**Evidence**

- `src/view/view.js:16–32,35–53`
- `src/view/view.js:319–352,354–425`
- `src/view/light.js:95–98`
- `node_modules/three/src/objects/InstancedMesh.js:147–176,339`

The 300 KB model budget does not include the decoded animation texture. Textures introduced only inside `onBeforeCompile` may also escape the existing memory accounting.

Dynamic instances need valid bounds as they move. Otherwise, frustum culling may incorrectly hide the crowd.

**Smallest fix:** Bake the animation atlas once, define its maximum decoded size and expose it through the material's existing `userData.uniforms` structure. Let the current loader warm and dispose it. Initialize valid animation attributes for warm-up draws and use conservative arena bounds for the crowd.

Add a fully populated 24-enemy shot to `stage.views`, including a reset/reload check.

### 12. The current benchmark never visits `vigil`

**Evidence**

- `openspec/changes/last-keeper/tasks.md:9,17`
- `src/lab/speed.js:16–35,262–267`
- `tools/bench.py:264–280`

`npm run bench` follows a hard-coded route through `temple` and `meadow`. Its wave-completion helper recognizes the second wave as the last one outside the meadow. The baseline comparison also operates on the whole route and rejects changed route versions.

Running the current benchmark after PR 1 would provide no evidence about the crowd.

**Smallest fix:** Add a dedicated benchmark route containing the three horde waves and a reproducible full-crowd interval. Compare that interval directly with the original temple court measurements under the same device, viewport and quality settings.

### 13. The draw budget is plausible, but CPU and GPU costs remain unproven

**Evidence**

- `src/view/tiers.js:1–11,22–38`
- `src/view/view.js:105–106,489–498`
- `src/enemies.js:263–276`
- `src/sim.js:484,493`

At 1,500 triangles per enemy, 24 enemies produce 36,000 world triangles and up to another 36,000 in the shadow pass. That fits within the 450,000-triangle budget in isolation.

However, the simulation checks all 276 enemy pairs twice per tick. That is approximately 33,000 pair checks per second, before collision resolution and escape searches. The animation shader and particle effects add further costs.

The tier chooser does not enforce the draw-call or triangle budget, and tier 0 is selected even when its memory does not fit.

**Smallest fix:** Keep the simple pairwise separation initially. Measure live simulation time, GPU time, missed frames, draw calls, triangles and decoded texture memory. Avoid introducing a spatial partition unless measurements justify it.

PR 3 must repeat the full-frame measurements after adding the finished bridge, storm and statues.

### 14. Simultaneous kills need an effects and sound budget

**Evidence**

- `src/view/effects.js:15,57–60,404–419`
- `src/sound/effects.js:352–354,376–392`
- `openspec/changes/last-keeper/specs/keeper-arsenal/spec.md:28–33`

The current hit and kill handlers have special cases for `shade`, but no mappings for the new enemy types. Generic death effects emit 21 particles per enemy. Killing 22 husks together would exceed the shared pool of 420 particles from the kill events alone.

**Smallest fix:** Map both types to the existing shade sounds and ash effects in PR 1. Add a mass-kill visual test and ensure the effect burst stays within the shared particle budget.

### 15. Hidden-level flow and save migration need explicit ownership

**Evidence**

- `src/app/flow.js:15,41–44,146–149,190–208`
- `src/main.js:492`
- `src/app/save.js:9–11,55–65`
- `src/sim.js:48–57`
- `openspec/changes/last-keeper/design.md:111–113`

The hidden `vigil` run currently enters `playing`, and a `won` event from it would fall into the meadow's ending handler. `readCheckpoint` requires every registered level to provide `kept`.

The existing persistent save format can remain intact. The planned migration of the existing `temple` resume marker is not automatic, however.

**Smallest fix:** Define the hidden level's start and completion behaviour in PR 1, provide a valid `kept` implementation, and retain debug storage isolation. Assign the `temple` → `vigil` resume migration to PR 5 with an explicit test for existing saves and interrupted prologues.

## Minor finding

### 16. “All 24 visible” needs a reproducible camera test

`shade-horde/spec.md:6–8` requires all 24 enemies to be visible. The current camera follows the hero, so ordinary combat framing can place enemies outside the screen, especially in portrait orientation.

**Smallest fix:** Specify a reproducible third-wave camera shot for the visual check, while requiring all 24 enemies to remain active during normal play.

## Validation conclusion

Keep the overall design and the five-PR structure. The priority revisions are the hidden-level test integration, combined attack escapes, idle progression, shader and shadow contracts, and a benchmark that actually measures the horde.

All findings are based on read-only inspection of the repository and installed Three.js source. No files were edited, tests were executed or physical phones measured.

VERDICT: REFINE