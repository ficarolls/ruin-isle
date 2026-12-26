Request from another AI agent (driver of run four-fires).
Lane brief
- run: four-fires. The author: "Теперь имплементируй все это": build the one-hour game that continues the prologue: one open, beautiful, breakable island, a hero who wins back four powers, talk, guardians, funny deaths. Story, pictures and credits are accepted. The meadow is finished; the author said "Да, делаем" to the rest on 2026-12-26.
- lane: isle-hour; slice: the whole hour as one game: played from the prologue to the titles by fresh eyes, repaired where they stop, measured, written down. One PR because it only repairs and documents.
- base: game/isle-meadow at 5463eb565151c7f67aa02c59def92544ac4219c5; PR target: game/isle-summit
- start: wait for `go`
  - Parked means: make sure HEAD is the base below, npm ci, send `ready` and end your turn. `go` comes with a head to restack onto; everything the earlier lanes built is there then, so read it before you plan or build.
- design: in your worktree, openspec/changes/four-fires/. Read build.md first (owners, contracts, numbered rules: it wins over design.md), then design.md, tasks.md, world.md, story.md and the specs your tasks name. It passed the Design gate (codex, five parts, all REFINE, folded in). A change of it goes to the driver. For this lane:
  - tasks 9.2-9.5 as far as an agent can do them (9.1, five real people, belongs to the author; say so). Specs one-sitting, player-metrics, falls.
  - At least three blind players (agents who know nothing of the game), each the whole hour in one go: keys, touch emulation, gamepad. Where two of them stop, it is repaired. Median 50-80 minutes with the prologue.
  - The six orders with `traveller`, 20 seeds each; every fall of the book reached by a test; reduced motion; people who do not tell colours apart; twelve pictures beside the twelve postcards on one page.
  - Docs: README, plan, architecture, testing, metrics, history and world move into docs/ as task 9.5 says.
- pictures: <projects>/ruin-isle/.local/concepts/fires/out/ (map.png, 01-shore ... 12-dawn, guardians, folk, foes-new, tavi-growth, orrin, flick). The author accepted them; they are the target.
- owned paths: no place of its own: faults found by playing the whole hour, docs, the book of falls as a whole. tuning.js, src/lab, docs, check.py: your own blocks. A hook in a common file stays a few lines and is named in your report; a larger change of a common file is asked of the driver first, because two lanes may run at once. Other lanes:
  - isle-hearth: src/levels/isle/hearth/, src/view/stages/isle/hearth/, tools and glb of the hearth; bots `traveller` and `wrecker`; the hint for a lost player. While it runs it also keeps the common files of the closed lanes (src/sim.js, space.js, glide.js, camera.js, guardian.js, enemies.js, harm.js, toys.js, story.js, src/view/*.js, src/view/stages/isle/*.js, src/app/*, src/metrics/*, src/lab/*, check.py)
  - isle-cast-2: tools/<model>.py and public/<model>.glb of the fourteen new models, their CREDITS.md rows, their look sheets and tests
  - isle-forest: src/levels/isle/forest/, src/view/stages/isle/forest/, rules and pictures of the thornling, the mimic and Old Antler, sound and music rows of the forest
  - isle-hunt: memory M2 and the hunt: its own rules file (src/hunt.js or as your plan says), its picture and sound rows
  - isle-cave: src/levels/isle/cave/, src/view/stages/isle/cave/, the rule of noise, rules and pictures of the ringer, the digger and the Listener, memory M3, sound and music rows of the cave
  - isle-shore: src/levels/isle/shore/ (the wreck coast in the north, not the meadow's shore.js), src/view/stages/isle/shore/, rules and pictures of the crab-breaker, the drowned man and Mother Tide, memory M4, sound and music rows of the coast
  - isle-summit: src/levels/summit/, src/view/stages/summit/, king and Halden as the island meets them, sound and music rows of the temple
  - isle-meadow (resting, may be woken for repairs): src/levels/isle/meadow/, src/view/stages/isle/meadow/ and terrace/
  - run last-keeper (another driver, thread deb81490-f822-4d31-8974-5acff2c037d6): src/levels/vigil/*, src/view/stages/vigil/*, the prologue. Do not edit these.
- done proof: the tables of the blind players; the full floor on the final head; the bench in a quiet window the driver arranges.
  Live Test tier: full exercise for a place; three devices in emulation. Readiness floor on the final head: npm test, npm run fights, npm run listen, npm run build, npm run smoke, uv run --no-project --with playwright python check.py, npm run views under the line, CI green if the base lets it run. Tick your tasks in tasks.md; update docs/architecture.md and docs/testing.md for what you add. The bench comes in quiet windows the driver arranges.
- new tests: about 6, named in your plan. Another one needs the driver's word.
- standing rules:
  - The author (the person) wants the level of award-winning studios. Look at your rendered result yourself at 1280x720 and 390x844 (and 844x390 where the HUD changes), put it beside the concept picture, improve it before you report. A plain working result is not done. Do not add parts nobody asked for.
  - The author's words for this game, which you serve: a gripping story, a very beautiful world, growth of the hero one feels, great talk and effects, fights that are interesting and not won at the first try too easily, and freedom: roam, break, burn, open, go anywhere, die by accident; "so that one wants to play it all in one sitting". On 24 December about the mountain: no paid model, make it yourselves. On 26 December, invited to play the meadow and asked whether we build the rest: "Да, делаем". They gave no answer about the Watcher's strength: it stays.
  - What the meadow taught, each of it paid for with a failed round:
    * What is drawn and what is walked on must agree. check.py `ground` and the drawn-walls test cover your place from the first day: no floor without a picture, no picture of a wall in an open way, no stone at body height one passes through. A way must be walkable over its whole width and both ways, not only on its middle line.
    * The eye reads the DRAWN mesh, with crowns, also when the view is turned by hand to a wall. Judge it in motion with keys held, not in poses.
    * After a fall or the sea the hero returns to ground that is safe, near where he left it.
    * After a win the eye shows where to go next, in the first seconds.
    * Big land (rock, roots, vaults, the tree) is modelled in Blender by our own scripts, from the concept traced first; procedural noise failed twice. Facets by derivative normals, tones per place, small glb.
    * What a page or the card paints for the first time holds a frame 100-270 ms: paint and compile it earlier, behind something else. Look at long frames on the live path, not only in a lab start.
    * Numbers of a frame are not seconds, a replay counts only if it matches call by call, and a player's own pictures are the evidence.
    * A blind player (an agent who knows nothing: no brief, no code, only the start command and "play, say what you think") found every fault that mattered. Give him one browser under the lock.
  - Phone line, measured as touch + mobile at 430x932@3, quality 0, by `npm run views`: 480 000 triangles; 84 draws, up to 90 only where you name the place and the reason to the driver. A place's file up to 6 MB, its textures up to 20 MB on the card.
  - Read the current official docs of three.js 0.187 and of any tool you rely on before you choose an API; your memory is old. No new library.
  - Everything goes through your pull request, a draft. Never push to main, never merge, never deploy, never mark ready. Merging is the author's word alone. Merges between branches of this run are done by the lane that needs them, when the driver names the head.
  - Game text and code comments are English; docs, specs, tasks are Russian, plain short words. Commits English, ending with the attribution lines your session gives you. PR bodies too.
  - The repository is public: no private data, account names, tokens or local user paths in files, commits or comments. Never touch the author's phone; an emulated phone is not a phone, and you say so.
  - Foreign files only CC0 (OFL or MIT for fonts and code), each one in CREDITS.md. Sound effects from open libraries, never Suno. Music: only the author's five songs and their free stems, which already exist; no new song and no credit without the author's word: say to the driver if a place truly needs one. Nothing recognisable from another game.
  - Red cloth belongs to the hero's cloak only. Gold is sacred fire. Cold violet with pale ash is the sickness. Only the King burns orange. No strike zones drawn on the ground.
  - New words beyond story.md: few, in its rules (8 words in a fight, 12 in quiet), listed for the driver, who shows them to the author.
  - Paid tools: Tripo only in isle-cast-2 and only as its brief says. Never buy anything.
  - One browser run at a time over the WHOLE computer, on the graphics card (the author's own word). Always through the wrapper: bash <projects>/ruin-isle/.local/gpulock.sh "<lane>: what" [-w MINUTES] -- <command>, in the foreground, one browser per command; exit 75 means nothing ran. Never remove another's lock, never start Chrome without check.py's FLAGS, refuse a software renderer. Playwright WebKit is always software: run it alone too. Blender renders on the card take the same lock. The prologue's run (last-keeper) shares it: keep each hold short.
  - Commits and pushes are slow (hooks, minutes): wait, no --no-verify, no killing. npm test loads no scene: after a merge open the level in the lab before you push. Never bare `git stash`. Do not touch other sessions' worktrees.
  - Sources that must outlive your worktree go to a folder of your own under <projects>/ruin-isle/.local/concepts/fires/. Your scratch is .local/ in your worktree. Do not change AGENTS.md or the skills. Leave an untracked .entire/.gitignore alone.
  - Split slow checks into independent parts that run side by side where no browser is involved; run every check, just do not idle.
- counterpart: codex skill (<projects>/AgentHub/private/claude-router/profile/skills/codex/SKILL.md), --model newest-sol (gpt-6.2-sol on 2026-12-22), effort high, workspace-write for handoffs; git fetch and npm ci before a handoff.
- review engines: codex alone, newest-sol, effort high, read-only.
- runtime: T3 Code, native Windows with Git Bash; branch: game/isle-hour; start ref: 5463eb565151c7f67aa02c59def92544ac4219c5
- driver: T3 thread 92e3e8c5-afb8-46e0-89c0-5489be49bd60. Send your state line there with t3_thread_send (mode auto) whenever phase, status, head, PR or what you wait for changed. Driver PROJECT_ROOT: <worktrees>/t3-e3035268-99290a1781ee0ed8
- rules: read <projects>/AgentHub/private/claude-router/profile/skills/orchestrate/SKILL.md, "Running a lane", "T3 Code threads" and phases 3 to 5, before anything else; then .agents/project-workflow.md, AGENTS.md, docs/architecture.md and docs/testing.md from your own worktree. You never ask the person anything: questions go to the driver.
