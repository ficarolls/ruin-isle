## PR 2 — Keeper design review

The level-specific arsenal is a sound architectural direction. The existing simulation, rendering and input systems can support it, but the plan misses several contracts that must be addressed before implementation.

### Blockers

**1. The fourth strike breaks the existing three-strike contract.**

Evidence:

- `src/sim.js:106–145, 220–228, 311–346` — attack geometry, timing, damage, hit-stop and combo progression depend on three indexed attacks.
- `src/view/hero.js:410–415, 483–493` — the animation table contains exactly three entries. A fourth strike would access an undefined animation.
- `src/view/effects.js:268, 391–405` — the tilt table contains three entries, and index 2 means a heavy strike.
- `src/sound/effects.js:348–391` — sound selection also depends on the old indices.

**Smallest plan change:** Define one shared attack descriptor in `arsenal.js` containing attack identity, weapon, timing, shape, damage, hit-stop and whether it finishes a combo. Make all Keeper consumers read it. Preserve the old indices and event payloads for the meadow and temple.

---

**2. The spear charge needs actual movement and collision rules.**

Evidence:

- `src/sim.js:140–142` — the existing strike advances the hero only 0.3 m and checks for a hole at its destination.
- `src/sim.js:251–257` — ordinary strikes cannot move during their active phase.
- `src/enemies.js:279–303` — enemies physically block the hero except during a dash.
- `src/sim.js:181–199` — grounded dash movement already checks for holes along the path.
- `src/lab/inspect.js:343–354` — the inspector permits hero/enemy overlap only during an existing dash.

A seven-metre attack shape alone cannot satisfy the requirement that the Keeper passes through five enemies and stops at the bridge edge.

**Smallest plan change:** Specify the spear charge as a moving attack that reuses `groundDashStride`. Define its duration, swept hit area, body collision exception, protection and safe stopping position. Share the body collision rule with the inspector. Test a row of enemies, a wall, a hole and a surviving enemy at the destination.

---

**3. The hammer plunge and post-roll strike conflict with the existing input buffers.**

Evidence:

- `src/sim.js:94–104` — strike presses enter a Boolean buffer.
- `src/sim.js:239–250` — jump takes priority over dash, dash over strike, and strikes start only on the ground.
- `src/sim.js:247` — starting a grounded roll clears the pending strike.
- `src/sim.js:486–490` — a strike buffered in the air starts as the first ordinary sword strike upon landing.
- `src/sim.js:119, 231–235` — starting a strike clears sprint charge.

**Smallest plan change:** Define when a Keeper attack is selected, the duration of the post-roll attack window, what counts as sprinting, and priority when jump, roll and strike arrive together. Specify that the hammer plunge starts in the air and applies damage once on ground contact. Keep the current meadow buffer behavior.

---

**4. Dawn and the other powers cannot use the current damage rules as specified.**

Evidence:

- `src/enemies.js:84–101` — damage has special health limits for the Shadow.
- `src/enemies.js:103–114` — flinch works only against `blob`, `raider` and `shade`. It can also refuse an interruption.
- `src/enemies.js:75–80` — `release()` removes pending enemy attacks and their red warnings.
- `src/sim.js:315–326` — the fire damage multiplier comes from the static level flag `rules.fire`.
- `design.md:48–53` — Dawn interrupts large enemies and the King can remove the sword's fire.

**Smallest plan change:** Give Dawn an explicit enemy interruption rule and reuse the existing damage and warning cancellation paths. Define whether airborne or invulnerable enemies are affected. For `vigil`, derive fire damage and fire-related event fields from `run.story.powers.fire`. Preserve the original temple behavior until PR 5.

### Important findings

**5. Combo progression after losing a weapon is underspecified.**

`design.md:51` says removed weapons disappear from the combo. `src/sim.js:225–228` calculates the next attack by `(strikeIndex + 1) % 3`, and the combo restarts if a buffered press is absent when recovery ends.

The plan leaves open what happens if the King removes a weapon during its windup, active frames or recovery. It also has no defined fallback for an airborne strike after losing the hammer.

**Smallest plan change:** Specify the remaining combo sequence for every power combination, when an attack is committed, and what happens to an attack already in progress. Add tests for every loss during every attack phase.

---

**6. Dawn charge and power state need deterministic ownership.**

Evidence:

- `src/sim.js:60–77` — the level's `story()` initializes state before encounter setup.
- `src/script.js:10–14` — changing a step does not recreate the run.
- `src/sim.js:456–459` — presses are read during hit-stop.
- `src/sim.js:321–328` — each enemy is hit once per ordinary strike.

**Smallest plan change:** Make `vigil.story()` initialize powers, charge and pillars for every supported starting step. Let the arsenal update charge and spend Dawn during simulation ticks. Specify that charge counts successful contacts, including how multi-target attacks and Dawn itself affect it. Ensure pressing Dawn early cannot leave an activation waiting until the charge fills.

There is also a specification ambiguity in `design.md:34,50`. Dawn may be spent before the third wave, so its readiness by that wave cannot be guaranteed solely by counting 14 hits. State whether readiness at wave three is guaranteed or expected during ordinary play.

---

**7. Adding a button in `input.js` is insufficient.**

Evidence:

- `src/input.js:22–27` — an unrecognized action falls through to jump.
- `src/input.js:61–78, 163–174, 219–235` — keyboard, touch and gamepad actions have separate dispatch points.
- `src/input.js:186–201, 267–295` — clearing, arming, pending inputs and consumption have explicit action lists.
- `src/main.js:678–680` — the main loop explicitly constructs the simulation order.
- `src/script.js:24–26` — clearing buffered presses knows only strike, dash and jump.

**Smallest plan change:** Extend the entire input path with `power`, from F, RB (button 5) and the accessible touch button to `step()`. Include clearing, pause, release, input repetition, device switching and simulation-side eligibility. Add tests proving that pressing power cannot trigger jump or activate later after resuming.

---

**8. Phone control placement needs a landscape test.**

Evidence:

- `public/style.css:68–94` — pause, health bar, hints and three combat buttons already use dedicated screen regions.
- `public/style.css:111,197,217–224` — Skip Intro moves above the combat controls only below 640 px width. At 844 × 390 it remains in the lower-right region occupied by the combat buttons.
- `src/app/screens.js:4–19,126–138` — device-specific hints and control descriptions are owned by the screen layer.

**Smallest plan change:** Assign the Dawn button and its keyboard/gamepad hint explicit HUD positions. Verify ready, unavailable and lost-power states at both 390 × 844 and 844 × 390, including simultaneous movement and attack. Resolve the existing landscape Skip Intro overlap as part of this layout.

---

**9. Recordings currently discard the power action.**

Evidence:

- `src/lab/record.js:18–21` — the recording token encodes only `s`, `d`, `j`, `r`.
- `src/lab/record.js:71–75` — recording a cleared buffer checks only the old actions.
- `src/lab/record.js:86–105` — the decoder rejects additional flags.
- `src/lab/record.js:15,147–155` — version 4 hashes the complete run and restores its original serialized state.
- `test/sim-replay.test.js:11–26` — the three old meadow recordings compare only selected fields and events. They do not exercise version 4 recording compatibility.

**Smallest plan change:** Extend the recording grammar with an optional power flag and include it in buffer synchronization. Record and replay a Keeper fight with charge, Dawn and cancelled inputs. Keep new Keeper state level-specific so old meadow recordings retain their meaning. Explicitly address version 4 compatibility if its format changes.

---

**10. Bots will underuse the new arsenal, weakening the difficulty measurements.**

Evidence:

- `src/lab/bots.js:109–149` — bots use ordinary sword reach, assume index 2 is the finisher and avoid attacking in the air. None issue a power action.
- `src/lab/look.js:45–51,152` — the text inspector assumes ordinary sword timing and reach.
- `src/lab/fights.js:47–75` — fights are explicitly registered.
- `src/lab/orders.js:1–4` and `tools/play.py:59–64` — manual play commands cannot express a power press.

**Smallest plan change:** Add Keeper-aware behavior to the existing combat bots. Give `careful` and `skilled` explicit policies for Dawn and the contextual attacks before tuning the bosses in PR 4. Update `look`, manual play commands and fight fixtures in PR 2.

---

**11. The second hero model requires a stage-level loading contract.**

Evidence:

- `src/view/view.js:14,156–173` — `hero` and `kit` are fetched for every stage.
- `src/view/view.js:226–249` — every stage constructs the same player model with `makeHero(files.hero, parts.h_blade, ...)`.
- `src/view/hero.js:10–26,339–342,535–536` — height, body proportions and cloth collision radii are fixed for Tavi.
- `src/camera.js:32,59` — the camera uses a fixed 1.35 m target height.

**Smallest plan change:** Let the stage select its player model and pass model-specific height, grip, cloth and animation data to the shared hero renderer. Keep `hero.glb` for the existing stages. Give the Keeper's loaded assets and animations the same resource ownership and disposal path as current stage assets. Check framing and visible height against Tavi.

---

**12. Weapon switching and cape transfer require preparation in the model pipeline.**

Evidence:

- `src/view/hero.js:347–378` — the renderer creates one sword and attaches it to the right hand with a fixed grip.
- `src/view/hero.js:444–445,540–566` — the tip position, broken blade and fire lighting all assume that sword.
- `tools/hero.py:32–55` — the retargeter contains a fixed set of sword animations and sword-specific wrist corrections.
- `tools/hero.py:150–165,202–266,297–381` — cape extraction uses the existing apprentice's proportions, texture colors and geometry.
- `src/view/batch.js:11–36` — compatible skinned parts are merged.
- `proposal.md:10` and `specs/prologue-story/spec.md:39–50` — Tavi must appear without the red cape before receiving it.

**Smallest plan change:** Reuse the retargeting math, animation export and compression from `tools/hero.py`. Supply Keeper-specific cape geometry, animation mappings and weapon grips. Make cape visibility or removal an explicit asset requirement now. Select the visible weapon from simulation state every frame, with its own grip and effect attachment points.

This also allows direct starts and replays in the middle of an attack to show the correct weapon.

---

**13. Sound loading and phone budgets are assigned too late.**

Evidence:

- `design.md:9,89` — only about 0.6 MiB of sound memory remains, and the proposed solution is stage-specific loading.
- `tasks.md:26,48` — PR 2 adds weapon sounds, while PR 5 changes their memory ownership.
- `src/sound/queue.js:93–115` — the queue fetches all recorded sounds and prepares them globally.
- `src/sound/engine.js:310–327,384–398` — dropping sound stops playback but retains PCM buffers. `keep()` throws when the 24 MiB limit is exceeded.
- `test/sound.test.js:63–83` — the memory test sums all registered audio.
- `src/view/tiers.js:1–6` — the phone budget covers draw calls, triangles and graphics memory.

**Smallest plan change:** Move stage-specific sound ownership into PR 2, or require its new sounds to fit the current global budget until PR 5. Exercise the Keeper and third wave together in the phone-sized benchmark. Measure the Dawn effect at forced quality 0, where bloom is disabled.

---

**14. PR 2 has an undeclared dependency on PR 1 and an incorrect debug URL.**

Evidence:

- `design.md:93–99` — PR 1 owns `vigil`, but PR 2 declares no dependency on it.
- `src/levels/index.js:1–6`, `src/levels/ground.js:1–6`, `src/view/stages/index.js:14–17` — new levels and stages require registration.
- `src/main.js:28–31,45–49` — the debug URL uses `level` and `step`. `?at=vigil` is unrecognized and does not activate the storage protection.
- `tools/play.py:235–243` — `--at vigil:horde` correctly translates into `level=vigil&step=horde`.

**Smallest plan change:** Allow independent work on the arsenal and model assets, but make PR 2 integration depend on PR 1's stage. Use `?level=vigil&step=horde` in the plan. Verify that debug runs leave player saves intact.

The persistent checkpoint format itself is suitable. `src/app/save.js:9–12` already restricts saved checkpoints to the meadow.

---

**15. Existing OpenSpec requirements and tests need explicit scoping.**

Evidence:

- `openspec/specs/hero-look/spec.md:9–29,31–59,61–74` — the current hero is the apprentice, with three sword attacks and a fixed size.
- `openspec/specs/hero-moves/spec.md:43–45,51–59` — sprint strikes and airborne movement follow the existing behavior.
- `test/hero-body.test.js:12–32,67–110` — the current collision tests exercise the apprentice and a single blade, primarily during movement and rolling. They do not cover different weapons and attack animations.

**Smallest plan change:** Add deltas to `hero-look` and `hero-moves` that scope the existing constraints to Tavi and the old temple. Keep the Keeper-specific exceptions in `keeper-arsenal`. Extend the model collision tests to include the spear, hammer, plunge and weapon transitions.

### Minor finding

**16. The specified verification gate is incomplete.**

`tasks.md:21–25` mentions focused tests, screenshots and sound checks. `.agents/project-workflow.md:19–21` requires the broader game checks for simulation and rendering changes.

**Smallest plan change:** Add the full project verification gate to PR 2, including `npm run fights`, build, smoke, `check.py`, and comparative benchmark results.

## Validation status

Read-only inspection completed. No files edited. No runtime tests, model renders or performance measurements performed.

VERDICT: REFINE