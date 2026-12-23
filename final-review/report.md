REVIEW COMPLETE — 15 verified findings (0 critical, 0 high, 5 medium, 10 low)

Nothing here blocks the story from start to finish. **Fix M1 before the author plays, and M2 before he plays on a phone.** Fix M3, M4 and M5 before this reaches `main`. The low findings can wait.

I did not save `final-review/report.md`: my role and the review skill forbid report files, so please save this text there. Logs and frames are in `C:/Users/ficac/.t3/worktrees/ruin-isle/t3-e4b39967-86b12960decf0ff8/.local/orchestrate/last-keeper/final-review/`.

## Scope
- **Range:** `origin/main` 95ab6574 … 5fdd53c1. The scope helper counts 172 changed paths (your 171 plus one rename).
- **Digest:** `0aff6329…e8618`, the same at the end as at the start. The remote-tracking branch still points at 5fdd53c1.
- **Checkout:** `.local/look` has no tracked changes. I rebuilt its ignored `dist/`.

## System model
The rules in `src/sim.js`, `src/enemies.js`, `src/shadow.js` and `src/levels/vigil/` own the night and write it into `run.story`. The view, sound, captions and metrics only read it. The new `vigil` place replaces `temple` as the first launch. The meadow shares the rules but keeps its own blows, and its three old recordings still match.

## Medium

**M1. Tavi runs through the air beside the stair, in every full playthrough** (confirmed, both legs)
- **Where:** `src/levels/vigil/pupil.js:65-67`
- **Evidence:** After the guardian falls he goes in a straight line from his lamp (-10.6, -7.6) to the stair head (-3.6, -50.4). With seed 7 he is off the stone for 292 ticks, up to 4.08 m out. `frames/tavi-zoom.jpg` shows him running in the air outside the rail.
- **Why it was missed:** A debug start at `king` puts him on the stair already.
- **Fix:** Send him first to the stair's mouth, about (-3.6, -14), then up. Add a test that `ground.walk(p.x, p.z) <= 0` for the whole run except `fall`.

**M2. The sacrifice breaks the phone triangle limit** (confirmed, both legs)
- **Where:** `src/view/stages/vigil/index.js:331-333` and `:454`; `src/view/stages/vigil/bridge.js:89-105`
- **Evidence:** 468,399 triangles against the 450,000 limit, in Chrome at 390×844, tier 0, tick 234. All guardians are drawn in full shape in the world and shadow passes. The fallen bridge is still sent to the card.
- **Fix:** Draw only the stub once the bridge is gone, and use full shapes only for guardians in the shot. Add a check of the frame's triangle count; today's tests only count model files.

**M3. "Reduce motion" does not stop the prologue's camera moves** (confirmed, both legs)
- **Where:** `src/view/stages/vigil/index.js:363`; `sacrifice.js:63`; `camera.js:270`, where `calm` is accepted and never used
- **Evidence:** With reduced motion on, the sacrifice's eye still glides from (-5.42, 2.63) to (-4.78, 2.87). The spec `vigil-world` says there must be no fly-bys.
- **Fix:** Hold one still frame per beat, as `shore.js:142` does. Drop the pillar pan and the shot blends.

**M4. The King stands in the air over the fallen bridge** (confirmed, both legs)
- **Where:** `src/enemies.js:127-159`; `src/shadow.js` `room()`
- **Evidence:** This needs the duel on the square and a Keeper who goes to the bridge stub. The King was over the void in 6 of 10 seeds, for up to 488 ticks, at z = 18.5 where the stone ends at about 18.46. The King's movement never asks `ground.hole`.
- **Fix:** Refuse a hole in `moveEnemy`, `room` and `travel` for the King. Add a fight that starts at the stub.

**M5. Metrics give the crowd the guardian's result** (confirmed by reading, both codex runs)
- **Where:** `src/metrics/index.js:80-83`; `src/main.js:72-83`
- **Evidence:** At a step change the code reads the boss after the change, so every finished `horde` reports `foe_left: 100, foe_beaten: false`. Separately, `fight_end: late` is documented but nothing ever sets it.
- **Fix:** Take the final reading only if the same boss was there on the previous frame. Set `late` at the deadline or remove it from the code and `docs/metrics.md`.

## Low
1. **Touch buttons are dead while the guardian wakes.** `src/main.js:225` hides them for 4.5 s, but the rules do not hold the Keeper, so keyboard players can still act. Hide them only while `hero.locked` holds. Confirmed in the browser.
2. **Waiting on the stair skips three losses.** After 110 s the hammer goes and the last blow is queued in one tick, then spear, Dawn and fire go together (`src/levels/vigil/script.js:269-297`). Start the losses earlier in that case. Confirmed.
3. **The Keeper can vanish during the automatic finish.** Fall off the stub about 2 ticks before it and he is hidden mid-scene (`script.js:119`, `src/view/hero.js:812`). Put him on safe stone when the finish starts. Confirmed.
4. **Smoke can follow the player to the meadow.** Skipping during the King's smoky rush leaves `shadowGlow.smoky` on (`src/view/shadow.js:449`, `src/view/effects.js:1043`). It is on in about 0.36 % of King ticks, and the bug is older than this range. Clear it on reset. Confirmed by reading.
5. **After a skip, prologue sounds keep playing until the meadow loads.** Sound follows `run.level`, not the new place (`src/main.js:659-672`). A stalled download can also block the meadow's sounds (`src/sound/queue.js:111-155`). The first part is confirmed by reading, the second is plausible.
6. **The bridge collapses without its own sound, and old prologue parts remain.** Nothing sends `crumble`, `bolt`, `dim` or `sea` any more. `story.flame`, the `hush` scene and the `terrace` music are also unused. `crumble.ogg` (59 KB) and `terrace/0.ogg` (149 KB) still count in the first launch. Send `crumble` from the bridge and delete the rest. Confirmed.
7. **Rain is heard but not seen.** The storm, fight and King scenes play rain at 0.7 (`src/sound/score.js:98-101`), while the stage says "No rain here". This needs the author's ear.
8. **Stale docs.** Confirmed:
   - `docs/metrics.md:56` filters by `temple`; line 99 still names the temple court.
   - `docs/ftue.md` says 9 s pauses (now 2.5 s), careful 183–216 s (now 168–187) and idle 388 s (now about 273).
   - `docs/decisions.md:19,28` keeps the old stair and lessons as current.
   - `design.md` decision 3 calls the Dawn the only hint.
   - `AGENTS.md` and `docs/testing.md` say `npm test` takes under 10 s; it took 40 s.
   - `AGENTS.md` does not list the `power` order.
   - `openspec/specs/player-metrics/spec.md:13` still says `temple/climb`.
9. **Credits gaps.** `CREDITS.md` has no line for `vigil.glb` or the three posters. The in-game credits claim "every sound" was made for this game, which the Freesound files contradict (older text). Confirmed.
10. **An interrupted New Game is forgotten when the tab closes.** The next visit opens the menu, because the mark lives only in session storage (`src/app/flow.js:76-79`). The spec can be read either way, so this is your decision. Confirmed by reading.

## Your questions
1. **Contracts between lanes:** they hold, apart from M1, M4, M5 and Low 3–5. The known lab-only gap (bowls stay dark after a same-stage restart) is still there and does not reach players.
2. **Old saves:** a returning player's meadow save loads. The `temple` resume mark opens the new prologue. A `temple` checkpoint is dropped safely, `?level=temple` opens the meadow, and an old `temple` recording is refused.
3. **The odds are a fair measure.** I ran 100 seeds with and without the bots' new knowledge:

| Bot | With | Without |
|---|---|---|
| careful | 100/100 | 99/100 |
| skilled | 5/100 | 6/100 |

   - The one lost fight (seed 17) is a Keeper walking into the King's visible flank at the stair corner and being pushed back.
   - That was the only one of 293 hits that followed a body shove.
   - This does not prove that a person reads the warnings as well as a bot.

4. **Strike zones (rule 17):** no red zones are drawn.
   - `076.jpg` is aftermath: the scorch of his roar.
   - `083.jpg` shows the fire-pillar cracks, which glow before the blow and fade for 1.5 s after it. The spec allows that.
   - The King's leap shadow ends as a fairly crisp disc of the blow's exact size. It is allowed as a leaper's shadow, but the author should look at it.
5. **No teaching:** matches the `lessons` spec: move keys, the Dawn key, and the sword only if the King kneels for over 2 s.
6. **Public repository:** no keys, local paths or new emails. The commit author's email is already in `main`. Two Tripo model ids sit in builder comments. New sounds are listed as CC0. In the frames I viewed, nothing looked taken from another game.
7. **Budgets:** first-launch models are 3.98 MB of 6.5. Draws peak at 52 of 120, and memory at about 69 MB of 90. Triangles stay at or below 431,509 in play, but the sacrifice fails (M2).
8. **Data sent:** I found no new destination. The new fields are the boss result and the powers taken, both on the privacy page.

**Known issues:** I kept your list as it is. One leg also saw the last blow pass through a bowl in a corner it could not show is reachable, so I dropped that.

## Checks run on 5fdd53c1
| Check | Result |
|---|---|
| `npm test` | 302/302 |
| `npm run fights`, 20 seeds | no faults, all limits held (known Warden note only) |
| `vigil-king`, 100 seeds | careful 100, skilled 5, all others 0 |
| `npm run build`, `listen`, `metrics` | exit 0 |
| `openspec validate last-keeper --strict` | valid |
| Phone-size measurement | 52 draws, 468,399 triangles at worst |

## Coverage
- **Lenses:** correctness, contracts, follow-through, design, platform and performance, documentation. The ranges no first-order pass had read also got a local-logic read. I skipped hygiene and readability because first-order passes ran.
- **Own leg:** this session's model (Opus 5.6, inherited). I read the vigil rules, King, guardian, arsenal, app flow, metrics, vigil stage and camera closely. I read `tools/*.py`, `src/view/colossus.js`, `src/view/horde.js` and the test files only in part or not at all.
- **Codex leg:** gpt-6.2-sol, high, read-only, four runs of 21–22 minutes, all complete: rules, picture, app and docs, unread ranges.
   - The first start of the rules run failed on a Windows file lock and was repeated.
   - Two runs saw the checkout's HEAD as 1ece136f and read 5fdd53c1 from Git objects instead. I checked every finding kept here against the real checkout.

**Not checked:** real phones, Safari, gamepad, sound by ear, frame rate, the final bench, `check.py` and `npm run smoke` (CI is green by your note).

**Skill feedback:** the codex helper should retry its receipt rename on Windows. A checkout nested inside another worktree can show the wrong HEAD to the sandboxed leg.
