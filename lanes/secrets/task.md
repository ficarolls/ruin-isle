# Lane brief

- run: implement the OpenSpec change living-meadow (the author: "имплементируй теперь"), as three lanes and three PRs.
- lane: secrets; slice: the three secrets (thicket behind bushes, sea stones over water holes, lookout tower with the wide view), each with a named gift chest, the explorer bot, the density test, and the closing docs. One PR stacked on gifts: it needs gifts' bushes, offer(run, events, chest), secretChests and found.
- base: see below; PR target: game/meadow-gifts (the gifts lane's branch). Branch: game/meadow-secrets, start ref 56bda63c0945b650c0b82a62e9f91bfb7861a0a5; on go you get `restack onto <gifts head>` first.
- start: wait for `go`. Provision the worktree (npm ci), read the plan and the code, then end the turn on the state line ready. Write no code before go.
- design: openspec/changes/living-meadow tasks 5.*, 6.2, 6.5, 9.4 and spec meadow-secrets, with design.md decisions 5, 6, 9 — as corrected by the contract and the validation below. Notable: explicit stone surfaces and a logical fall height; stones big enough for keepSafe's .8 m margin; a bounded thicket pocket with one entrance; one ascending arc around the tower, its last segment facing the temple; chests open only grounded at their height; view ground returns null over water; enemies kept out of hole reach; explorer registered as a meadow travelling bot that reports chest names, fights fails when a seed misses one; a summit view added to quality selection; batched stones. Exact spots come from play.py look (task 5.1), around x -24 z 58, x 26 z 44, x 21 z 72.
- owned paths: src/levels/meadow/land.js (thicket, stones, tower, holes, secretChests filled, bush ids 100-199), src/levels/meadow/script.js (secret chest opening), src/lab/bots.js + src/lab/fights.js + tools/fights.mjs (explorer only), src/view/stages/meadow/secrets.js (new), src/view/stages/meadow/ruins.js (tower from stones), src/view/stages/meadow/land.js (null over water), src/view/stages/meadow/camera.js, src/camera.js (vista), test/sim-secrets.test.js (new), docs/testing.md (rows after "Падение в провал"), AGENTS.md (bot list), docs/decisions.md, docs/plan.md, tasks.md (your numbers). Shared: src/view/stages/meadow/index.js (your one-line hooks).
- other lanes: gifts (your base): everything in its owned list; life (parallel): src/view/stages/meadow/life.js, grass.js flower sample, birds/splash sounds.
- done proof: your tasks' tests pass; the three historical replays still identical end to end; npm ci && npm test && npm run fights (clean, explorer opens all three chests on all 20 seeds, walker's step lengths unchanged — quote both) && npm run build && npm run smoke; check.py; Live Test tier: full exercise with play.py on --device pc and --device phone: each secret reached by hand (cut in, jump across with one deliberate fall, walk up), each chest offers three gifts, the summit view shows ruins, temple and far islands, the camera returns after the descent, reload after each secret keeps it; no console errors. Readiness floor = the profile's Game row on your final head.
- new tests: the tests tasks.md names for 5.* (about 8) plus the validation's: thicket from both sides, stones both directions and a fall from every stone, ramp shortcut refused, chest not from below, save and retry after each secret. At most 16 new tests; more needs the driver's word.
- base: game/living-meadow at 56bda63c0945b650c0b82a62e9f91bfb7861a0a5 (PR #18: the OpenSpec plan plus fresh main)
- standing rules:
  - The plan is openspec/changes/living-meadow/ in your worktree (proposal, design, specs, tasks); docs are Russian, game text English. The author chose gifts-of-three over heart shards (20 Dec 2026). Follow the specs exactly; a spec you cannot meet goes to the driver, not into a silent change.
  - Tick in tasks.md only your own task numbers (see contract). Do not run `openspec archive`.
  - Never push to main. Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; the PR body ends with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`. PR title short, plain, English. Open the PR as a draft with `gh pr create --draft --repo ficarolls/ruin-isle --base <target>`, then call link_pull_request.
  - Sounds: code recipes only in your lane unless you are `life`; no Suno, no generated sounds. CC0 files only, each in CREDITS.md (life only).
  - Do not touch the author's phone or Mac. Bench on the Mac needs the author's word: not yours to run. `npm run bench` on this PC is the driver's (Performance gate); do not run it.
  - No new models from Blender/Meshy; bushes in code like trees; the tower from ruins.glb stones.
  - Combat fixes are out of scope (docs/known-issues.md item 1 stays).
  - Machine: at most 2 lanes build or run browsers at once; play.py and serve pick their own ports per worktree. Give play.py sessions and smoke a free port.
  - What you may not claim (AGENTS.md): an emulated phone size is not a phone; WebKit is not Safari; a screenshot is not a playtest; say what you did not check.
- counterpart: skill `codex` (C:/projects/my/AgentHub/private/claude-router/profile/skills/codex), `--model newest-sol`, `--effort high`; write handoffs `--sandbox workspace-write`, read-only for analysis; no `--network` needed (tests are local), add it only if `npm ci` must run inside the handoff.
- review engines: codex alone — `--model newest-sol --effort high --review`, read-only.
- runtime: T3 Code. Your worktree was cut at the start ref with your branch already: check `git rev-parse HEAD` equals the start ref; switch no branch.
- driver: T3 thread 09151a2b-a974-44b0-b111-a43cbab14cf2 (send state lines there with t3_thread_send, mode "auto"); driver PROJECT_ROOT C:/Users/ficac/.t3/worktrees/ruin-isle/t3-5985ed2f-eeacf9ce5cab0528; the shared contract is copied below — keep it.
- rules: read `C:/projects/my/AgentHub/private/claude-router/profile/skills/orchestrate/SKILL.md`, section "Running a lane", before anything else; then .agents/project-workflow.md, AGENTS.md, docs/architecture.md and docs/testing.md from your own worktree.

## Shared contract (all lanes)

# Shared contract between lanes (lm-1220)

Sim events (from src/sim.js, src/levels/**; each needs a SOUNDS entry, test/sound.test.js):
- `{ type: 'bushCut', id, x, z }` — a bush is cut. (lane gifts)
- `{ type: 'heartDrop', id, x, z }` — a heart appears on the ground. (gifts)
- `{ type: 'heartTake', x, z }` — the hero takes it; `heal` follows as today. (gifts)
- `{ type: 'ward', x, z }` — Ward Stone takes a hit. (gifts)

View cues (stage -> kit.cue(e) -> main.js -> sound.event):
- `{ type: 'seeker', x, z }` — Seeker's Chime rings. (gifts)
- `{ type: 'birds', x, z }`, `{ type: 'splash', x, z }`. (life)
- main.js line ~376 changes from `if (e.type === 'flash') sound.event(e, ear);` to exactly
  `if (Object.hasOwn(SOUNDS, e.type)) sound.event(e, ear);` with SOUNDS imported from './sound/effects.js'.
  BOTH gifts and life make this identical one-line change (identical hunks merge cleanly).

Sound names: the SOUNDS entry and the RECIPES / file name equal the event type
(`bushCut`, `heartDrop`, `heartTake`, `ward`, `seeker`, `birds`, `splash`).
- Each lane owns the recipe, the SOUNDS entry, the CC0 file in public/sound/, its CREDITS.md entry, its place in the sound queue priorities (src/sound/queue.js) and its name in the hardcoded cue list of test/sound.test.js for its own names: gifts the five (`bushCut`, `heartDrop`, `heartTake`, `ward`, `seeker`), life the two (`birds`, `splash`). test/sound.test.js rejects a file without a recipe, so a file never lands before its recipe.
- gifts writes its entries in their alphabetical spots; life writes after `flash` in SOUNDS and at the end of RECIPES. CREDITS.md: gifts under a new heading "Луг: кусты, сердца, подарки", life under "Луг: живность". The lane that merges second resolves the small textual conflicts (CREDITS.md end, the cue list line in test/sound.test.js, queue.js lists) by keeping both sides.
- Procedural recipes are checked with `npm run listen` before any file is added, then again with the files.

Meadow stage (src/view/stages/meadow/index.js) is edited by all three lanes. Keep each lane's edit to: one import, one constructor call, one `group.add(...)` argument, one call in `reset`, one in `event` (placed BEFORE the swing-only early return), one in `update`. Each lane's new view code lives in its own new file: gifts `bushes.js` (bushes + pickups + Seeker light hook), secrets `secrets.js` (tower, stones, secret chests), life `life.js`. Module shape: `{ group, reset(run, fresh), event(e, run), update(run, frame) }`. No cue is sent from synthetic runs (quality selection, `__lab.draws()`, the stage's `picture()` runs): only from live frames with dt > 0.

Rules data:
- `PLACES.bushes`: [{ id, x, z, r }] in src/levels/meadow/land.js. gifts uses ids 1-99 (roadside); ids 100-199 are reserved for secrets (thicket).
- `run.pickups`: [{ id, x, z, until }] generic in sim (gifts); ids are derived from the source (`bush:<id>`, `foe:<enemy id>`), never from `run.nextId`; reset in `resetEncounter`; a hero who is full, fallen, down or in the air does not take one.
- Gift pool option: `createRun({ gifts })` (default all ten ids; gifts lane names the exact option) — the three historical replays in test/sim-replay.test.js run with the six old gifts and must stay identical through the whole recording, in gifts AND in secrets.
- Chest state: `run.story.chests.small/big` stay the ruin-chest story state; `run.story.found` lists completed secret chests only; story progression (court gate, entering the court, waking the Warden) depends on the ruin chests, never on `run.cards.length`. `offerFrom` is cleared after a choice and on encounter reset.
- Fight loadouts: gifts adds deterministic 0-, 2- and 5-gift loadouts to src/lab/fights.js and tools/fights.mjs; secrets then adds the `explorer` bot there.
- meadow level field `secretChests`: [{ name, x, z, y }] — gifts exports it as [] and the Seeker's Chime view reads it; secrets fills it with thicket, stones, tower, and owns the opening condition (grounded, at the chest's height, reachable), using gifts' `offer(run, events, chest)`.
- Density test (secrets) counts bushes, secrets and their signs only, never birds (life places birds in the view, outside rules).
- Fish (life) stay away from the east coast between z 36 and z 56 (the sea stones).
- chest names: small, big, thicket, stones, tower; `offer(run, events, chest)`, `run.offerFrom`, `run.story.found` (gifts builds the mechanism; secrets adds the three chests).

Docs/test table rows (docs/testing.md, "Что чем проверено"):
- gifts: rows after "Сундуки и каждый подарок"; secrets: rows after "Падение в провал"; life: a row after "Звук после первого нажатия".
- tasks.md: each lane ticks only its own tasks (gifts 2.*, 3.*, 4.*, 6.1, 6.3, 6.4, 6.6; secrets 5.*, 6.2, 6.5, 9.4; life 7.*, 8.*). 1.1, 9.1-9.3 are the driver's.

## Design validation of your slice (Codex gpt-6.2-sol, effort high, read-only) — every finding is part of your design; where it conflicts with openspec design.md, the finding and the contract win, and you correct design.md in your PR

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