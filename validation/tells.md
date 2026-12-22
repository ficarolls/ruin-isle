**The amendment is architecturally sound, but several combat contracts need clarification before implementation.** Keep the existing mark, cast and impact system. It already supports most of the proposed attacks.

I reviewed `origin/game/horde` at `a21a76a`. All source line references below refer to that revision.

## Findings

### 1. HIGH — `flurry` needs an explicit damage contract

**Evidence:** `src/enemies.js:250–266, 419–455`, `src/sim.js:401–407`, `src/tuning.js:2`, `src/lab/inspect.js:263–265`.

The engine supports multiple impacts in one cast. However, `castHit` permits damage only once per cast. The hero also becomes immune for 54 ticks after a hit.

A second claw strike 16 ticks later cannot damage the hero if the first succeeded.

**Smallest plan change:**

- Define `flurry` as one cast with `times: [48, 64]` and two distinct sector directions.
- Keep the existing one-damaging-hit-per-cast rule. Either swing can cause damage.
- Test both swings, including a miss followed by a hit.

The same contract can support the colossus's double stomp.

### 2. HIGH — Moving attacks need a fixed destination

**Evidence:** `src/enemies.js:47–52, 293, 332–345`, `src/shadow.js:40–92`, `src/lab/inspect.js:246–252, 346–356`.

Only the Shadow currently has explicit movement during its windup. `separateBodies` treats enemies in `tell` and `strike` as fixed.

A pouncing husk could land inside another attacking enemy. Both would remain fixed, causing an overlap that the inspector rejects. Updating the collision mark during the jump would also trigger an inspector fault.

**Smallest plan change:** Reuse the Shadow's `from`/`to` approach. Fix the mark and validate the destination when the cast begins. Define airborne collision, landing clearance and cancellation behavior. Keep thrust movement small unless a safe destination can be reserved.

Do not reuse `mark.travel` for this purpose. That field activates the tusker's specialized charge implementation.

### 3. HIGH — Existing attack selection cannot reach the new distance bands

**Evidence:** `src/tuning.js:17–18`, `src/enemies.js:141–164, 315–329`, `design.md:120–127`.

Husks currently request attacks within 1.9 m. Soldiers request them within 2.3 m. Pounce and thrust would never be selected through that logic.

Additionally, thrust lacks a width. Its 4.5 m length cannot reach a stationary hero at 5 m using the current 0.35 m hero radius.

**Smallest plan change:** Give each attack its own distance band and complete geometry. Select from eligible attacks using the run seed, enemy ID and a saved selection counter. Record the previous attack when its cast is accepted. Approach the hero if no attack qualifies.

Follow the spec's conditional repeat rule. Repetition is allowed when no other attack is eligible.

### 4. HIGH — The 44-tick claw conflicts with the crowd's escape rule

**Evidence:** `src/enemies.js:187–208`, `src/tuning.js:2, 17`, `src/lab/inspect.js:48–118`, `src/lab/dodge.js:1`.

Crowd escape requires 34 ticks of reaction time before walking away. A 44-tick claw leaves only 10 ticks of movement, or approximately 0.69 m from rest.

At minimum body separation, escaping the claw sideways requires approximately 0.92 m. The attack can therefore be rejected even on an empty square.

The inspector uses a 13-tick reaction allowance and ignores crowd bodies in its walking simulation. Passing inspection does not establish the stronger crowd escape requirement.

**Smallest plan change:** Tune claw timing against the existing 34-tick rule. Add an independent inspector check for crowd bodies, edges and every pending impact. Test point-blank attacks and the surrounded-hero case.

### 5. MEDIUM — Multi-impact casts weaken the spacing between attackers

**Evidence:** `src/enemies.js:243–266, 450`, `src/tuning.js:51`, `src/lab/inspect.js:308–312`.

The reservation and inspector primarily compare first impacts.

For example:

| Enemy | Impact ticks |
|---|---|
| Husk A, flurry | 48, 64 |
| Husk B, claw | 72 |

The first impacts satisfy the current 24-tick gap. The second and third impacts are only eight ticks apart.

**Smallest plan change:** Specify that the 24-tick gap applies between impacts from different crowd casts. The two swings of one flurry may remain 16 ticks apart. Check every pending deadline when reserving another cast.

### 6. HIGH — The harm rules are incomplete and partly contradictory

**Evidence:** `src/sim.js:401–427`, `src/levels/vigil/script.js:12–19, 33–40, 94`, `design.md:55, 128`, `specs/colossus/spec.md:11`.

`hurt()` currently applies one level-wide push distance. It supports neither attack-specific charge loss nor knockdown. The vigil stores charge from 0 to 1, while decision 17 expresses loss in units out of 14.

The colossus specification also says it removes half the charge, which could mean half the current charge. Decision 17 specifies a fixed loss of seven units.

**Smallest plan change:**

- Define charge loss as `1/14`, `2/14`, `4/14` or `7/14` of maximum charge, clamped at zero.
- Define movement interruption, knockdown duration and recovery.
- Apply loss only after an accepted hit.
- Set charge to exactly 1 when wave three starts.

Put this shared contract in task 1.6 because the arsenal implementation follows in group 2.

### 7. HIGH — Removing ground marks requires preserving special boss cues

**Evidence:** `src/shadow.js:58–71, 79–86`, `src/enemies.js:425–453`, `src/view/effects.js:502–539`, `src/view/shadow.js:480–509, 519–528`.

The King's final forced mark follows the hero and bypasses ordinary collision and immunity checks. The inspector explicitly permits this exception only for `shadow:last`.

The existing fire pillars produce their physical effects at impact. Their advance location warning currently depends on the ground-mark renderer.

**Smallest plan change:** Make `rules.tells: 'body'` disable only the geometric warning meshes. For each pending pillar or stomp mark, show the corresponding crack before its own impact. Preserve the low-wave effect and give the forced final attack an unmistakable body and sound cue.

Keep the existing forced-hit exception and the ordinary escape rules.

### 8. HIGH — Each impact needs its own animation and cue timing

**Evidence:** `src/view/horde.js:14–15, 100–110, 180–183`, `src/enemies.js:268, 428–434`, `src/sound/effects.js:352–358, 390–392`.

The crowd currently plays one `Strike` animation with one fixed impact point. It brightens all glowing regions together. Both enemy types share the same tell and strike sounds.

A single `tell` event cannot deliver the required cue 12 ticks before both flurry impacts or every fire pillar.

**Smallest plan change:** Define a clip and contact frame for each attack and each of its impacts. Schedule the flash and sound from each mark's `due - 12`. Cancel outstanding cues when the cast is released. Extend the existing instance shader to highlight the selected hand or weapon.

### 9. MEDIUM — Six attacks increase animation asset and texture costs

**Evidence:** `tools/husk.py:27–35`, `src/view/horde.js:22–59`, `test/horde-view.test.js:16–24`, `tasks.md:15–18`.

I inspected the actual branch asset:

| Current asset | Measured |
|---|---:|
| GLB size | 175,756 bytes |
| Bones | 22 |
| Animation clips | 6 |
| Baked texture | 283,008 bytes |

Replacing the single attack clip with six distinct clips requires 11 clips in total. Texture storage grows with the number of baked frames.

**Smallest plan change:** Extend the existing animation asset test to require every attack clip. Check the GLB and baked texture budgets. Repeat task 1.5's benchmark after 1.6, with the complete animation set and effects.

The existing instanced renderer remains a suitable architecture.

### 10. MEDIUM — The current tests cannot prove the new attack coverage or readability

**Evidence:** `src/lab/fights.js:36–46`, `src/lab/bots.js:43–51, 54–98`, `src/lab/look.js:54–84`, `tasks.md:18, 44`.

Fight coverage currently expects `husk:husk` and `soldier:soldier`. Bots read precise collision marks directly. Their results cannot establish whether a person recognizes a windup without ground warnings.

The bot also samples its initial detection delay repeatedly when a new cast contains multiple marks.

**Smallest plan change:**

- Require coverage of all six named attacks.
- Sample detection once per cast.
- Test individual impact timing, cancellation and JSON replay.
- Playtest completed attacks on desktop and phone-sized screens, including overlapping windups and attacks coming from behind.

## Validation

`openspec validate last-keeper --strict` passed. Runtime tests and visual playtests were not run. No files were edited.

**VERDICT: REFINE**