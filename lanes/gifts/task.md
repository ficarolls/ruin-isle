# Lane brief

- run: implement the OpenSpec change living-meadow (the author: "имплементируй теперь"), as three lanes and three PRs.
- lane: gifts; slice: bushes that the sword cuts, hearts on the ground, chests known by name, the four new gifts (Ward Stone, Fleet Foot, Green Luck, Seeker's Chime) with their look, icons and sounds. One PR: it ships alone (bushes and new gifts in the ruin chests work without the secrets) and reverts as one thing.
- base: see below; PR target: game/living-meadow (PR #18). Branch: game/meadow-gifts, start ref 56bda63c0945b650c0b82a62e9f91bfb7861a0a5.
- start: now.
- design: openspec/changes/living-meadow tasks 2.*, 3.*, 4.*, 6.1, 6.3, 6.4, 6.6 and specs cuttable-plants + chest-gifts, with design.md decisions 1-4, 8, 9 — as corrected by the contract and the validation below. Notable: keep the three historical replays identical with a six-gift pool option (task 4.5 becomes: they stay identical end to end; no re-recording); story progression from ruin chests only; Ward consumes the enemy cast (hurt returns true) and applies only where rules.hearts; pickups not from nextId; cached solids; SVG icons for the four gifts in public/index.html; dash indicator uses the effective cooldown; lab recording version bumped with a clean rejection of old ones; deterministic 0/2/5-gift fight loadouts. Seeker's Chime: light in src/view/effects.js or your bushes.js, chime as the view cue `seeker`, targets from the level's secretChests (empty in your PR: then nothing rings — test that with a fixture list).
- owned paths: src/sim.js, src/script.js, src/cards.js, src/tuning.js, src/enemies.js, src/levels/meadow/script.js, src/levels/meadow/land.js (bushes ids 1-99, secretChests: []), src/lab/** (except explorer, which is secrets'), tools/fights.mjs, src/view/stages/meadow/bushes.js (new), src/view/effects.js, src/view/hero.js if needed, src/app/screens.js, public/index.html, public/style.css, src/main.js (gift UI + the one-line cue forward), src/sound/effects.js + src/sound/queue.js (your five names), public/sound/{bushCut,heartDrop,heartTake,ward,seeker}*.wav|m4a|mp3, CREDITS.md (your heading), test/** except what life owns, docs/architecture.md, docs/testing.md (rows after "Сундуки и каждый подарок"), openspec/changes/living-meadow/design.md (corrections), tasks.md (your numbers). Shared with others under the contract: src/view/stages/meadow/index.js (your one-line hooks).
- other lanes: secrets (stacked on you, starts after your implementation): src/view/stages/meadow/secrets.js, the thicket/stones/tower geometry in land.js, explorer in src/lab/bots.js, src/view/stages/meadow/camera.js, src/camera.js. life (parallel): src/view/stages/meadow/life.js, src/view/stages/meadow/grass.js (flower sample only), its two sounds, its CREDITS heading.
- done proof: your tasks' tests pass; npm ci && npm test && npm run fights (clean; 0/2/5-gift loadout numbers written to .local/orchestrate/gifts/fights.md and quoted in the receipt) && npm run listen && npm run build && npm run smoke; uv run --no-project --with playwright python check.py; Live Test tier: full exercise (real risk: feel, UI, save/restore) with uv run tools/play.py on --device pc and --device phone: cut bushes wounded and full, take a heart, open both ruin chests and see three gifts each with icons, pick each new gift once across seeds (Ward takes a blow and the second blow in 5 s costs a heart; Fleet double dash; Green Luck drops; Seeker silent with no secret chests), reload after a chest and see the gift kept; no console errors. Readiness floor = the profile's Game row on your final head.
- new tests: the tests tasks.md names for your tasks (about 23) plus the regressions the validation names: checkpoint with secret gifts and an unopened small chest, pickup on retry / lethal hit / while jumping, ward consumes the cast, old lab recording rejected, replays identical with the six-gift pool. At most 30 new tests; more needs the driver's word.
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

1. **The replay acceptance criterion is impossible as written.** Two of the three recordings start at `court` and `warden`, with gifts already assigned. The Warden recording has no `offer` event at all. With the proposed ten-card pool, replay seed 3 starts with `seeker, ward` instead of `quick, storm`.
   Evidence: `test/meadow-replay.json:1`, `test/sim-replay.test.js:28-43`, `src/levels/meadow/script.js:48-54`.
   Proposed change: preserve the three existing recordings using the six-card pool from task 3.2. Pass that pool through run creation and chest offers. Add a separate recording for the new mechanics. Preserve the existing win assertions.

2. **Chest progression has two additional dependencies on card count.** Restoring the court gate and entering the court currently depend on `run.cards.length`. A secret gift could incorrectly enable story progression.
   Evidence: `src/levels/meadow/script.js:60,106-110,126-134`.
   Proposed change: derive both decisions from completion of the `small` chest. Explicitly test loading a checkpoint with two secret gifts and an unopened small chest.

3. **Checkpoint validation needs a more precise contract.** A chest becomes visually open before its gift is chosen. Existing checkpoints deliberately exclude such pending rewards. Current validation also prohibits all gifts before solving the puzzle.
   Evidence: `src/levels/meadow/script.js:71-85,94-99`, `test/sim-levels.test.js:62-69`, `src/main.js:251-261`.
   Proposed change: keep `story.chests` for ruin chests and `story.found` for completed secret chests. Count only completed chests in `keep` and `kept`. Clear `offerFrom` after choice and encounter reset. Retain existing story-stage constraints for ruin chests alone.

4. **The life lane cannot pass its tests independently under the current contract.** It owns all seven recorded sounds, but five corresponding recipes belong to gifts. Its standalone PR will fail the recorded-file-name test.
   Evidence: `.local/orchestrate/lm-1220/contract.md:16-20`, `test/sound.test.js:79-88`.
   Proposed change: transfer the five gift sound files and their credit entries to gifts, or make life depend on gifts.

5. **Bush collisions must update within the same simulation tick.** `contact` currently exits early whenever the puzzle is solved. Additionally, enemy hits immediately following `contact` use the existing `run.solids`.
   Evidence: `src/levels/meadow/script.js:189-192`, `src/sim.js:279-294,425-443`.
   Proposed change: process bushes independently of mirror conditions. Rebuild solids immediately after cutting. Check sword visibility against walls while excluding the target bush itself, since `clearRay` currently applies exclusions only to static colliders (`src/enemies.js:22-27`).

6. **Pickup handling needs explicit lifecycle and collision rules.** Retries clear enemies and projectiles but have no pickup reset. Movement and contact calculations are planar, and a fallen or defeated hero could accidentally collect a heart.
   Evidence: `src/sim.js:27-38,405-443`, `src/enemies.js:5`, `src/script.js:16-20`.
   Proposed change: initialize and clear `run.pickups` during encounter reset. Specify pickup radius, lifetime in ticks, ground contact, and collection eligibility. Define event behavior when a full-health hero touches a heart. Test expiry, retry, simultaneous lethal damage, and jumping over pickups.

7. **Ward Stone must preserve the enemy attack contract.** Returning `false` from `hurt` after absorbing a blow allows the same charging enemy to hit again. Incrementing `hitsTaken` without `hurt` fails the inspector.
   Evidence: `src/enemies.js:337-348`, `src/sim.js:369-382`, `src/lab/inspect.js:349-359`.
   Proposed change: a ward absorption consumes the cast by returning `true`, while leaving damage statistics intact. Specify immunity and knockback behavior. Apply the ward only where `rules.hearts` is enabled, leaving the scripted temple duel intact.

8. **The fight matrix cannot currently run specified gift counts.** `playFight` accepts only tuning, and debug story fights automatically receive gifts. `playLevel` exposes no loadout argument.
   Evidence: `src/lab/fights.js:17-32,84-89,119-121`, `tools/fights.mjs:60-79`.
   Proposed change: provide deterministic fight fixtures with explicitly selected 0-, 2-, and 5-card loadouts, initialized before hero stats are calculated. Keep the existing fight matrix and its coverage checks. Assign shared fight-runner changes to gifts before the secrets lane adds `explorer`.

9. **Existing tests require deliberate updates.** Tests call `deal` and `offer` without chest names, manually construct offers, use a separate frozen tuning object, and assume seed 2 grants Stone Heart. The checkpoint test also reuses the historical replay.
   Evidence: `test/sim.test.js:17-41,449-486`, `test/sim-levels.test.js:7-16,42-86,96-103`, `test/lab.test.js:89-96`.
   Proposed change: update every caller and fixture explicitly. Preserve the generic lab offer behavior for the temple. Use fixed reward fixtures where the test concerns a particular gift.

10. **Pickup identity can accidentally change combat determinism.** `nextId` is shared by enemies, attack marks and projectiles. Enemy IDs therefore already depend on encounter history.
    Evidence: `src/enemies.js:55,181-185`, `src/sim.js:311`, `test/sim-replay.test.js:12`.
    Proposed change: use distinct deterministic pickup identifiers derived from bush/enemy IDs, without consuming `nextId`. Clarify that enemy heart rolls are reproducible for identical inputs and assigned IDs.

11. **The secrets contract needs an opening condition beyond planar proximity.** A tower chest can be within horizontal reach from a lower ramp, and a sea chest might be nearby during a fall.
    Evidence: `.local/orchestrate/lm-1220/contract.md:25-26`, `src/levels/meadow/script.js:124-125,166-167`, `src/enemies.js:5`.
    Proposed change: gifts supplies the named offer mechanism; secrets owns chest accessibility checks for height, ground and approach. Define whether secret membership is stored exclusively in `found` before implementation.

12. **The visual design misses existing UI and rendering contracts.** New gift icons will be empty SVG references, and the Fleet Foot cooldown indicator will start partially filled.
    Evidence: `src/main.js:29,219-221,242-245,412,447`, `public/index.html:20-25`.
    Proposed change: add four SVG symbols and calculate the dash indicator using the effective cooldown. Check five owned gifts and the result screen on mobile.

13. **The current performance plan underestimates bush collision costs and visual updates.** Solids are rebuilt twice per tick. Collision settling can traverse every bush several times per movement step, and fight inspection scans them again.
    Evidence: `src/sim.js:425,443`, `src/geometry.js:34-79`, `src/lab/inspect.js:156-169`.
    Proposed change: reuse a derived solids list until its contents change. Render bushes and pickups with bounded, reusable mesh batches. Derive their visibility from run state so retries, reloads and benchmark scenes work. Keep Seeker targeting in the meadow stage and reuse shared effects for rendering. Measure both CPU and draw-call costs.

14. **Lab recordings have a separate compatibility concern.** Version 2 recordings restore complete historical run objects directly, including old tuning and missing pickup, ward and chest fields.
    Evidence: `src/lab/record.js:15,62-68,147-155`.
    Proposed change: explicitly version incompatible recording schemas and reject older versions cleanly. Test JSON round-trip with the new fields and expose pickups and ward readiness through the existing inspector.

Validation was read-only. Card-pool differences were verified by executing the proposed deal algorithm against existing seeds. Runtime fights, replay tests and frame-time measurements were outside this design review.