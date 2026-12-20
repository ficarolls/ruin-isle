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
