REVIEW COMPLETE — 6 verified findings (0 high, 0 medium, 6 low)

# Final Review, run lm-1220 (ficarolls/ruin-isle, living-meadow)

Saved verbatim by the driver from the review-orchestrator subagent's result (agent a9de9db564c3340cf, 817 s, 70 tool uses).

Nothing high or medium survived checking against the code. All six findings are low. Five are confirmed by reading the code, and two parts of them (findings 3 and 5) remain plausible because no one ran them. The shared contract between the lanes holds: event and sound names, the one-line cue forward in `main.js`, the stage hooks, bush id ranges, `run.pickups`, chest names and `story.found`, the six-gift replays, save checks and recording version 3. The life + secrets merge (dd8440d) is clean.

## Scope (fetched first; checked again at the end, unchanged; all three lane worktrees clean)

| Lane | Range | Paths changed | Snapshot digest | PR |
|---|---|---|---|---|
| gifts | `56bda63…d374cfc` | 38 | `a5222ccb267b8b5e…` | #23 |
| secrets | `d374cfc…36357e5` | 23 | `358f2c2e6f46e408…` | #27 (stacked on gifts) |
| life | `56bda63…4e110fe` | 14 | `b9bb0fe35ba3b0e6…` | #21 |

- **Merge read:** the local merge commit dd8440d (secrets head + life head). I read it through git only and ran nothing in that folder, because the bench is measuring there.
- **Ranges no earlier review had read:** `885389c..d374cfc`, `f2650f4..36357e5` and `651fd39..4e110fe`. Every leg also looked for plain logic bugs inside them.

**How the change fits together:** the rules own bushes, ground hearts, the four new gifts, the named chests and the secret chests. Saves carry `found`, and the ruin chests alone drive the story. The view adds three stage modules (`bushes.js`, `secrets.js`, `life.js`). Sound comes from rule events and from view cues, which `main.js` passes on for any name in `SOUNDS`.

## Checks

I reused results that are fresh for these exact heads, and ran nothing heavy because of the bench:
- **CI "Check Pull Request":** success on d374cfc, 36357e5 and 4e110fe. I matched the commit of each run with `gh run list`.
- **Lane receipts:**
  - gifts: 88/88 tests, fights clean, listen and build pass. Chromium smoke timed out locally in 2 of 3 runs; CI passed it.
  - secrets: 104/104 tests, fights clean with the explorer finding all secrets on 20/20 seeds, smoke and check.py pass.
  - life: 61 tests pass, fights, listen, build, smoke and check.py pass.
- **Merge:** the driver reports 107/107 tests at dd8440d. I did not re-run that.
- **Run by me:** `openspec validate living-meadow --strict` on the secrets and life heads reports "valid". Neither run changed any file.

## Lenses (all five, plus documentation)

- **correctness:** always on.
- **follow-through:** a gameplay feature spread over many steps.
- **contracts:** the shared contract, saves and recording version.
- **design:** three new stage modules and a contract between lanes.
- **platform/performance:** per-frame paths and phone draw calls.
- **documentation:** docs, `tasks.md`, `design.md` and AGENTS.md changed.

No borderline lens was skipped.

## Findings (most severe first)

### 1. Each module guesses differently whether a frame is live play, and two guesses are wrong — low, CONFIRMED

Owned by **gifts** (`bushes.js`) and **secrets** (`secrets.js`). Leg A found 1a, leg B found 1b; I joined them under one cause.

**1a. Bushes turn solid for a moment after every resume.**
- `bushes.js:260`: `const fade = frame.real > 0 ? ease(...) : 1`.
- `pace.restart()` (`main.js:684`, and `hidden()`) sets `previous = null`, so the first frame after a resume has `frame.real = 0` (`pace.js:313`).
- Result: a bush that had thinned near the camera snaps back fully solid, then thins again over about 0.3 s. That is the obstruction 8b5069f and d374cfc set out to remove.
- The ruin pillars (`ruins.js:244`) simply hold their fade when no time passes, so this snap is new.

**1b. Changing the picture setting resets the Seeker chime and drops a pending splash.**
- After the quality pictures, `view.js:535` calls `stage.reset(lastRun, false)`. `bushes.reset` then sets `nextChime = run.tick`, so the chime can ring again on the very next tick.
- During the quality pictures, `secrets.update(pictureRun)` clears `sinking` because the picture's hero is not falling (`secrets.js:118-135`). A fall into the sea that was under way loses its splash.
- `life.js` is unaffected: it checks `dt > 0 && time !== lastTime`.

**Cause and fix:** the contract rule "cues only from live frames" was built three ways (bushes: run identity, tick and `real`; life: dt and time; secrets: no check). Set an explicit `frame.live` in `view.js`: true only on the real render path, false in `shot()`, in the 40 restore frames and in `__lab.draws()`. Let all three modules use it. When no time passes, hold the bush fade the way the ruins do.

### 2. Footsteps and step effects on the tower and sea stones act as if on grass — low, CONFIRMED (leg A)

Owned by **secrets**.
- `main.js:616`: `air.surface = run.level === 'meadow' && hero.z > 3 ? (sandAt(...) ? 'sand' : 'grass') : 'stone'`. Both the tower (z 57.5) and the stones (z 44–46) have z > 3, and `sandAt` reads the land under them.
- `stages/meadow/effects.js:108` spawns grass leaves for steps wherever z > 3.
- `index.js:86` marks a swing as a grass swish from `grassAt`.
- Result: on the 12 m stone platform or on a sea stone the hero has grass or sand footsteps and kicks up leaves.
- **Fix:** one surface lookup in the view's `land.js` that knows the tower area and the stone tops, used by `listenToSteps`, the step effects and `e.cut`.

### 3. Lab bots cannot get down from the tower after the tower and the stones are found — low, PLAUSIBLE (leg A; lab tooling only)

Owned by **secrets**. This is in the unread range f2650f4..36357e5.
- `bots.js` `secretOf()` counts the tower's way down as a `stones` leg. `resume()` therefore skips it once `stones` is found.
- Scenario: `run explorer` started on the tower top with all three secrets found returns the end of the route and falls back to the walker. The walker aims north-west to `PATH`, while the only way off the top goes round. The same happens with the thicket still to find.
- A plain `run walker` started on the top has the same problem.
- I traced this in code but did not run it. The leg rated it medium; I rate it low because normal `fights` runs start at the level start and pass 20/20.
- **Fix:** choose the way off by where the hero is, before filtering out found chests; add a test that resumes from the tower top.

### 4. `deal()` can offer an empty slot when the gift pool runs low — low, CONFIRMED by reading (leg A)

Owned by **gifts**.
- `cards.js:29-32` always splices three gifts. With `createRun({ gifts: OLD_GIFTS })` and three secret chests plus the small chest found, the fifth offer is `[a, b, undefined]`.
- `choose()` refuses that slot, but `main.js:244-247` (`openCards`) would throw on `card.name`.
- Not reachable in the shipped game: there are 10 gifts and at most 4 are owned at any offer. The lab loadout fights don't reach it either.
- **Fix:** deal `min(3, available)` and let the offer UI show fewer cards, or reject a too-small pool in `createRun`.

### 5. The first birds take-off can be silent while sounds are still loading — low, PLAUSIBLE (leg B)

Owned by **life**.
- `queue.js` ranks `birds` and `splash` at 250, after all fight and gift sounds (200). `engine.play` drops a cue whose sound has not loaded yet, and the flock is already flying, so the sound is never retried.
- The spec says a take-off must be heard (`ambient-life/spec.md:9-14`), but `design.md` accepts this load order on purpose. The team may simply waive it.
- **Fix if wanted:** fetch the two small recordings while the stage loads.

### 6. Documentation has not caught up with the code — low, CONFIRMED

Owned by **secrets** and **life**; the driver can also fold this in at closure.
- **`docs/architecture.md` at dd8440d** describes `bushes.js` but leaves out: `secrets.js` and `life.js`; the cue forward in `main.js` (any name in `SOUNDS`); the level field `secretChests`; the camera frame's `vista` and `aim` and the stage's `surface`; the new test files.
- **`tasks.md` 7.1** is ticked but still says "три `InstancedMesh`". One was built, and `design.md` was corrected (leg B and my own pass).
- **`tasks.md` 5.5** says to add birds if the density test fails, but the test cannot count birds (leg B).
- **`docs/testing.md`'s replay steps** don't say that version 2 recordings are now refused (leg A).
- `test/sim-meadow-life.test.js` (the gifts rules) and `test/meadow-life.test.js` (the wildlife view) share the same "meadow life" name for two different things.

## Phone cost: risks for the bench, not findings

- **Draws added over 56bda63 (static count):** always: life +1, bush crowns +1, chest lids +1 world and +1 shadow; only at times: stumps, ground hearts and the ward flash; life stays at 1 draw on every quality tier.
- **The stone draw doubles:** the secrets are baked into the ruin's one stone draw, about 47k → 98k triangles in both the world and the shadow pass (secrets receipt). Its bounds now reach the tower and the nook, so it can be culled less often, the shadow pass on the path included.
- **The tower view helps set quality:** the fifth quality view (`onTop`) now takes part in choosing the tier for the whole game, because the tier is picked by the worst view (`view.js:445-458`).
- **CPU on the lowest tier:** life still simulates and uploads every animal each frame on the lowest tier. The fish's search for water to jump in uses a few thousand height lookups each time.
- **Not checked:** no agent measured any of this, and no iPhone was used.

## Legs

| Leg | Engine, model, effort (from receipt) | Scope | Result |
|---|---|---|---|
| Own pass | Orchestrator pass, inherited session model (Opus 5.5) and effort | All three lanes and dd8440d | done |
| Leg A | Codex gpt-6.2-sol (`newest-sol`), effort high, read-only | gifts + secrets, run in the secrets worktree at 36357e5 | DONE, 498 s, 5 candidates |
| Leg B | Codex gpt-6.2-sol (`newest-sol`), effort high, read-only | life plus the merge, run in the life worktree at 4e110fe | DONE, 477 s, 3 candidates |

- Not degraded: no cheaper model tier was used.
- Leg A: 4 of its 5 points stand (1a, 2, 3, 4, plus a note in 6); its replay-docs point folded into 6. Leg B: all three stand (1b, 5, 6).
- No job left running. Leg answers copied to final-review-legA.md and final-review-legB.md. Neither the orchestrator nor the legs ran tests, browsers, sound playback or benchmarks.
