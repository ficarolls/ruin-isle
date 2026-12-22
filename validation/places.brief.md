You validate a design before any code is written. Read only; change nothing; launch no agents.
Repository: this checkout (branch game/four-fires, on top of game/keeper: the prologue's crowd and Keeper are in it, its place 'vigil', duels and story lanes are still being built elsewhere).
Read first: AGENTS.md, .agents/project-workflow.md, docs/architecture.md, openspec/changes/four-fires/{proposal,design,world,story,tasks,models}.md and the specs named below, .local/orchestrate/four-fires/build.md (slices, owners, contracts), then the source files the part touches. Also openspec/changes/last-keeper/design.md for what the prologue brings.
The author accepted the story, the world and the wishes. Do not argue with taste. Judge whether the design will work in THIS code base.

PART: slices isle-meadow, isle-forest, isle-cave, isle-shore, isle-summit and their look: colour wave by one radius, six skies, twelve views, the forest beast one walks on, dark cave and hearing, tide with three water levels and walls of water, the bridge of light (design decisions 17-19 and world.md)
SPECS: island-look, island-world, guardians, one-sitting, meadow-secrets

Look for: a wrong owner; a contract missing between slices; a rule that contradicts existing code, another spec or itself; a simpler mechanism that already exists here; numbers that cannot hold (phone limits 120 draws, 450000 triangles, 90 MB; determinism and replay; save size; tick costs); states in which a player can be stuck; a task whose check does not prove it.
Answer in at most 900 words. First line: VERDICT: SOUND, REFINE or WRONG. Then findings, most serious first, each with: where (file:line or document), what breaks and in which case, and the concrete change to the design. End with "Order of work" for the slices in your part and which tests to write first. No praise, no summary of the design.
