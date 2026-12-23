## System Model

The simulation owns the run, combat timing, positions and story state. The view translates these into poses, effects, lighting and camera shots, with stage-specific overrides for cinematics. Ordinary New Game transitions rebuild the stage, while laboratory restarts and picture-quality changes can reuse it. Several visual objects also survive stage changes for the lifetime of the page.

## Findings

### 1. Reduced-motion mode leaves the vigil's cinematic camera movement enabled

**Where** `src/view/stages/vigil/index.js:363`, `src/view/stages/vigil/sacrifice.js:63`, `src/view/stages/vigil/camera.js:270`, `src/camera.js:135`

**Evidence** `sacrificeShot()` receives no reduced-motion flag. `vigilShot()` receives `calm` but never uses it. The camera rig suppresses shake and recoil in calm mode, but still applies cinematic shots.

I ran the sacrifice at 390 × 844 through the actual camera rig with `calm=true`. The camera moved from `(-5.5, 2.6, 30.21)` at tick 0 to `(-4.78, 2.87, 30.21)` at tick 120. The catch shot also reached `shot.on=1` with calm enabled.

**Failing scenario** Enable reduced motion and complete the King's fight. The sacrifice still moves the camera through its cinematic sequence.

**Fix** Give the vigil the same reduced-motion treatment as the shore. Hold fixed compositions at each story beat and suppress cinematic camera movement and pillar pans.

**Severity** medium, confirmed.

### 2. Two required scenes exceed the phone triangle budget

**Where** `src/view/stages/vigil/bridge.js:41`, `src/view/stages/vigil/bridge.js:89`, `src/view/stages/vigil/index.js:331`, `src/view/view.js:519`

**Evidence** I constructed the actual stage from the GLBs in Node, stepped the simulation, and counted visible geometry through Three.js camera and directional-shadow frusta at 390 × 844.

| Scene | Estimated draws | Submitted triangles |
|---|---:|---:|
| Third wave, Dawn, tick 96 | 39 | 453,515 |
| Guardian waking | 42 | 387,308 |
| King with fire wall | 49 | 340,938 |
| Sacrifice, tick 232 | 35 | **479,355** |

The limit is 450,000 triangles. The bridge submits all 37,880 triangles throughout the sacrifice. Its shader collapses fallen triangles to a point, but they are still submitted. The sacrifice also forces ten full-resolution statues into the near pool, accounting for 119,980 triangles across the world and shadow passes.

**Failing scenario** Start the sacrifice and reach its close shot, or use Dawn in the third wave. Both exceed the specified phone budget.

**Fix** Separate the surviving bridge stub from the collapsible span. Cull bridge sections outside the relevant frusta and remove fallen sections after their animation. Include Dawn and the sacrifice in the frame-budget tests.

**Severity** medium. Confirmed by CPU geometry counts. Runtime renderer counters and frame rate remain unverified.

### 3. The Keeper disappears during an automatic Guardian finish

**Where** `src/levels/vigil/script.js:119`, `src/levels/vigil/script.js:125`, `src/sim.js:671`, `src/view/hero.js:812`, `src/view/hero.js:906`

**Evidence** The finish locks movement but allows gravity and normal fall recovery to continue. The view receives a valid cinematic hammer pose while the actual hero remains `fallen`. That state overrides the pose's visibility and limb animation.

Reproduced with seed 7, starting at `vigil:colossus`. Walk to half a metre before the collapsed bridge edge, wait near the automatic finish deadline, then sprint forward during the final 20 ticks.

- Tick 4440 emits both `fell` and `finish`.
- Tick 4457 has Guardian `finish` tick 17 and Keeper `fallen` tick 18. The hero mesh becomes invisible despite the active cinematic pose.
- Tick 4476 emits `back`, with the finish still running.

**Fix** Give the finish scene ownership of the Keeper's physical state. Resolve an existing fall to safe stone before starting the leap, hold vertical motion during the scripted arc, and restore the normal movement state at its landing.

**Severity** medium, confirmed.

### 4. Skipping the King during his rush leaves a permanent smoke emitter

**Where** `src/view/shadow.js:505`, `src/view/shadow.js:719`, `src/view/shadow.js:449`, `src/view/effects.js:595`, `src/view/effects.js:1043`, `src/view/view.js:198`

**Evidence** `shadowGlow.smoky` is module-level state. Neither the King's reset nor the shared effects reset clears it. The emitter runs whenever this flag is true, regardless of the current level.

I verified a reachable smoky rush with `careful`, seed 1, at run tick 3034, warning tick 37/46. I then reproduced the reset condition in Node with meadow effects. After reset, three consecutive frames contained 5, 10 and 15 particles respectively.

**Failing scenario** Pause during the smoky part of the King's rush and select Skip Intro. Smoke and embers continue spawning at the King's old coordinates in the meadow, consuming five slots per frame from the shared 420-particle pool.

**Fix** Make the smoke emitter follow the active King. Clear its state when parking the body, resetting effects or dropping the stage.

**Severity** medium, confirmed. This defect also exists in the base revision and survives the new stage lifecycle.

### 5. Guardian awakening disables touch actions while the rules accept them

**Where** `src/main.js:225`, `public/style.css:52`, `public/index.html:46`, `src/input.js:166`, `src/levels/vigil/script.js:96`

**Evidence** The HUD treats any Guardian `wake` state as a held scene. CSS hides the action buttons and disables pointer events, although the simulation does not lock the Keeper.

A direct Guardian start produced a 270-tick wake with `hero.locked` undefined. A jump on the first tick emitted `jump` and moved the hero to `y=0.121875`. A later sword press emitted `windup` while the Guardian was still waking.

**Failing scenario** During the 4.5-second awakening, a keyboard player can jump, roll and strike. A touch player cannot activate those buttons, including while the bridge starts collapsing.

**Fix** Keep touch controls available throughout the awakening while the rules permit their actions. Use the shared scene lock for HUD suppression.

**Severity** medium, confirmed.

### 6. Restarting the vigil in the same stage leaves fires extinguished

**Where** `src/view/stages/vigil/index.js:372`, `src/view/stages/vigil/index.js:454`, `src/view/stages/vigil/index.js:502`, `src/app/flow.js:195`

**Evidence** The sacrifice sets all 28 fire-instance life values to zero. A same-stage reset restores the pillars, ground glows and awakening Guardian's fire, but never restores the other bowl and court flames.

I built the real stage in Node, played the sacrifice, called `stage.reset()` with a fresh bridge run and updated the picture. Ten ordinary statue flames and both court flames remained at zero.

**Failing scenario** Restart at the bridge through the laboratory's same-stage start after viewing the sacrifice. The original bowls remain dark even though the new run has all its powers.

**Fix** Restore the complete fire-instance state in `stage.reset()`, then apply the new run's guardian and pillar state.

**Severity** low, confirmed.

## Remaining review coverage

- **Lifecycle.** Normal stage transitions dispose scene geometries, materials, skeletons, instance buffers, textures, shadow maps and sky render targets. The compressed GLB cache, renderer, shared effects objects, uniforms, message channel and context-loss listener have page lifetime. The vigil's cached GLB payload totals 3,978,872 bytes. Camera scene caches use weak keys. Tavi preserves the Keeper's shared fire uniform while updating his own model.
- **Ground warnings.** Vigil suppresses the ordinary ground markers. Pending Guardian impacts and King pillars use glowing cracks, the King's leap uses a soft landing shadow, and sweep uses a travelling flame wave. Scorches, impact rings and Guardian finish effects occur after contact. `uDoom` darkens the screen rather than drawing a ground zone.
- **Per-frame costs.** The crowd submits 69,408 triangles across two passes at 24 enemies. The stage sorts 11 lamp sources, updates four pillar shafts, and draws the King's wall using 11 separate shafts. The transferred cloak recomputes normals for 5,587 triangles when its pose changes. Estimated texture, shadow and render-target memory is 55.4 MB before the small skeleton textures.
- **Other reduced-motion behavior.** Camera shake and recoil are suppressed. Storm lightning and Dawn's screen effect are softened. CSS animations are disabled. Story pauses and slow motion remain active.

## Verification and limits

Read closely the current vigil stage, hero, foes, horde, Guardian, King, shared effects, lighting, camera, shore, scene-pose producers, stage lifecycle and changed UI rules. Traced their callers through `main.js`, the simulation and application flow.

Ran `vigil-world.test.js`, `horde-view.test.js` and `vigil-duels.test.js`. All **70 tests passed**. Additional inline Node reproductions established the findings above.

The deleted temple implementation received a targeted historical check for the smoke defect. I did not run a browser, GPU benchmark, shader compilation, full fight matrix or physical-device test. No files or Git state were changed.