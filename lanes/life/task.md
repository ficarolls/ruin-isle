# Lane brief

- run: implement the OpenSpec change living-meadow (the author: "имплементируй теперь"), as three lanes and three PRs.
- lane: life; slice: birds that take off and land again, butterflies over flowers, fish that jump with a splash, their two sounds with CC0 files. One PR: view and sound only, it ships alone and touches no rules.
- base: see below; PR target: game/living-meadow (PR #18). Branch: game/meadow-life, start ref 56bda63c0945b650c0b82a62e9f91bfb7861a0a5.
- start: now.
- design: openspec/changes/living-meadow tasks 7.*, 8.* (only birds and splash: the five other sounds are gifts') and spec ambient-life, with design.md decisions 7 and 8 — as corrected by the contract and the validation below. Notable: one opaque material per species, no shadow casting, droplets through effects.bits; a dedicated splash cue, never the sea event; no cues from synthetic runs; butterfly centres from a sample of placed flowers without changing the flower random sequence; landing sites checked against grass, height and colliders; fish west and south, not the east coast z 36-56; all three cue names reach sound through the one-line forward in main.js; queue priorities low for wildlife.
- owned paths: src/view/stages/meadow/life.js (new), src/view/stages/meadow/grass.js (flower sample only), src/main.js (the one-line cue forward only), src/sound/effects.js + src/sound/queue.js (birds, splash), public/sound/{birds,splash}*, CREDITS.md (your heading), test/sound.test.js (your two cue names), docs/testing.md (one row after "Звук после первого нажатия"), tasks.md (7.*, 8.*). Shared: src/view/stages/meadow/index.js (your one-line hooks).
- other lanes: gifts (parallel): rules, bushes.js, effects.js, screens, its five sounds; secrets (later): secrets.js, land, camera.
- done proof: npm ci && npm test && npm run listen (procedural first, then files) && npm run build && npm run smoke; check.py; replay of a play.py recording prints same; Live Test tier: full exercise with play.py on --device pc and --device phone at normal and lowest quality: a flock takes off on approach, on a dash and on a nearby strike, and lands again at least 10 m away; butterflies part and return; a fish jump seen and heard within about a minute at the shore; __lab.draws() during an active splash shows at most 4 draws for all life; no console errors. Readiness floor = the profile's Game row on your final head.
- new tests: the sound test's two names, plus at most 3 small node tests of pure placement logic if you split it out of three.js; more needs the driver's word.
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

1. **The life branch cannot pass tests independently.** It owns all seven recordings, while gifts owns five of their recipes. `test/sound.test.js:79-89` rejects recordings without matching recipes. This contradicts `.local/orchestrate/lm-1220/contract.md:18-20`.
   **Change:** Land the five gift recordings together with their recipes, or stack the recordings commit on gifts.

2. **Stage integration has unassigned shared edits.** All three lanes will need to modify stage construction, reset, event handling or updates in `src/view/stages/meadow/index.js:49-55,74-105`.
   **Change:** Specify the life module's `group`, `reset`, `event` and `update` interface in the shared contract. Preserve all three lanes' calls when integrating.

3. **Three meshes can exceed four draw calls.** Shadow passes are additional draws (`src/view/view.js:245-247,548-564`). The existing sea splash uses two meshes by itself (`src/view/effects.js:265-283`).
   **Change:** Use one opaque material per species, disable shadow casting, and reuse `effects.bits` for small water droplets. This also avoids changes to the shared effects module.

4. **Reusing the existing `sea` event for fish would have side effects.** It lowers the audio filter cutoff to 500 Hz (`src/sound/index.js:58`) and invokes the prologue's large splash, which relies on `stage.sea` (`src/view/effects.js:414-421`).
   **Change:** Keep the dedicated `splash` cue and use the meadow water height of zero (`src/view/stages/meadow/sky.js:58`).

5. **Rendering updates can trigger false wildlife cues.** Quality selection uses synthetic runs. Restoring quality advances 40 synthetic frames after selection ends. `__lab.draws()` also invokes an update with zero elapsed time (`src/view/view.js:303-314,534-538,559-560`).
   **Change:** Separate live animation advancement from inspection and quality preparation. Reset wildlife through `stage.reset`. Emit cues only on genuine live transitions.

6. **The density test crosses the life/secrets boundary.** Task 5.5 permits bird locations to satisfy the 25 m requirement, but their locations belong to life.
   **Change:** Agree on shared static coordinates if the test needs birds. Keep them in a dependency-free data module. Avoid duplicating coordinates in the test or importing Three.js into rule tests.

7. **New sounds may be missing on the first encounter.** The sound queue prioritizes an explicit list of meadow sounds (`src/sound/queue.js:11-12,64-72`). Playback silently skips buffers that are still loading (`src/sound/engine.js:207-209`).
   **Change:** Add all seven names to the appropriate queue priorities. Give wildlife low playback priority to preserve combat cues.

8. **The sound decision test does not discover view cues.** It scans rule files and supplements them with a hardcoded list (`test/sound.test.js:20-28`).
   **Change:** Add `birds`, `splash` and `seeker` to that list. Assign one lane ownership of this edit.

9. **Butterflies need actual flower locations.** Flowers are generated as randomized drifts and their positions remain inside `makeFlowers` (`src/view/stages/meadow/grass.js:471-489`).
   **Change:** Expose a small sample of successfully placed flower positions for butterfly centers. Preserve the existing vegetation random sequence.

10. **Wildlife placement must account for the secrets.** Birds need valid grassy landing sites, and fish must remain over water after the eastern stepping stones are added (`src/levels/meadow/land.js:76-87,117-125`).
    **Change:** Validate landing sites against grass coverage, terrain height and colliders. Recheck fish locations after secrets integration. Use a bounded search for landing sites.

11. **The event interfaces already support all required bird reactions.** Both `dash` and `swing` include position (`src/sim.js:217,285`). The stage receives events individually (`src/main.js:451-454`), including between rendered frames.
    **Change:** Handle these events before the stage's swing-only early return at `src/view/stages/meadow/index.js:78`. Use a local flock state to emit one cue per takeoff.

12. **Determinism is sound if wildlife stays entirely in the view.** The three historical replays hash normalized rules state and events (`test/sim-replay.test.js:17-43`). Browser recordings hash the full run and simulation events (`src/lab/record.js:15,24,49-55`).
    **Change:** Keep wildlife state, timers and RNG outside `run`, `TUNING`, checkpoints and simulation events. No changes to historical replay baselines, bots or inspector should be necessary for life.

13. **Recorded files can hide broken procedural fallbacks.** The audio queue prefers recordings (`src/sound/queue.js:48-57`), and `npm run listen` renders whichever source it loaded (`src/sound/listen.js:96-99,156-160`).
    **Change:** Verify procedural recipes before adding recordings, then verify the recordings. Current decoded PCM headroom is approximately 5.93 MiB under the existing 24 MiB limit.

14. **Acceptance checks miss several required scenarios.** Task 7.1 checks bird approach only. The specification also requires landing at least 10 m away, butterfly return and an audible fish jump within about a minute.
    **Change:** Check each scenario at normal and lowest quality. Count draws during an active splash and measure frame time with wildlife moving, including from the tower.

Read-only design validation completed. No files changed. Runtime tests and performance benchmarks were not run.