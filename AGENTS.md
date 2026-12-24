# Ruin Isle for agents

A small 3D sword adventure in the browser: three.js, plain ES modules, esbuild. Game text is English, docs are Russian.

## Where the rules are

- `.agents/project-workflow.md`: branches, PRs, what to check for which change.
- `docs/architecture.md`: layers, the level interface, the run.
- `docs/decisions.md`: what the author decided. `docs/testing.md`: every check and what it covers.
- Never push to `main`. Work on a branch, open a pull request.

## Test a change

```
npm ci
npm test                 # rules, levels, pace, lab: about 40 s
npm run fights           # every bot against every fight and level; exit 1 on a fault
npm run listen           # every sound and scene to WAV in .local/listen/, with peak, loudness and silence; exit 1 on a fault
npm run build && npm run smoke
npm run metrics          # after a change in src/metrics/: what a player's device sends, and that nothing leaves when it must not
```

A change to enemies, levels or fights must keep `npm run fights` clean. A fault prints rule, seed and tick: repeat it with `node tools/fights.mjs --fight NAME --bot NAME --seeds N`. NAME can also be a level (`meadow` or `vigil`).

## Play by hand

The game stands still between commands, so think as long as you need.

```
uv run tools/play.py start [--device pc|phone|phone-wide|webkit|pad] [--at meadow:court] [--seed 7]
uv run tools/play.py look                     # picture path and the same in words
uv run tools/play.py do "forward 1.2, jump, left+strike 0.3, turn right 45, wait 0.5"
uv run tools/play.py press Escape | tap "Resume" | menu down | menu confirm
uv run tools/play.py run walker --until step=court --for 40
uv run tools/play.py save-recording NAME
node tools/replay.mjs .local/play/recordings/NAME.json
uv run tools/play.py state hero | events 30 | sound | errors   # sound: music scene and every cue heard
uv run tools/play.py stop
```

- Orders for `do`: `forward back left right` (two may join: `forward+left`), taps `strike dash jump` (join them to a direction: `left+dash`), `power` (the Dawn in the prologue: F, RB or the Dawn thumb; it works only while the Dawn is full), `run` (holds the fast run; join it: `forward+run 2`), `wait`, `turn left|right DEGREES`; each with seconds, default .3 s (.1 s for a tap alone).
- Numbers: the hero walks 5.5 m/s, a ground roll goes up to 3.6 m in .5 s (protected for .35 s), an air dash in .2 s; both are ready again after .9 s. Hold Shift to reach 8 m/s in .2 s; K or right click rolls. A jump goes about 3.7 m at a run, 5.3 m at the fast run, and up to a measured 9.8 m with full haste and an air dash. This skips one sea stone; the extended no-shortcut tests show no secret becomes reachable early. The sword reaches 2.2 m in front (the first two strikes 120°, the third 200°); the hero cannot walk while a strike winds up.
- Bots for `run`: `walker` (plays the level), `explorer` (the meadow only: opens the three secret chests, then plays on like `walker`), `careful`, `clumsy`, `masher`, `chaser`, `circler`, `dasher`, `idle`; `skilled` is a practised person, the measure of how hard the Shadow is. `--until` takes a state path, an operator and a value: `step=court`, `state=choosing`, `status=down`, `hero.hearts<3`, `story.wave=2`.
- `look` uses clock hours on the screen: 12 o'clock is where `forward` walks, also after a turn. "body faces" is where the hero looks, and where a strike goes.
- A warning says when it lands, whether you are in it, and the way out.
- Open the picture that `look` prints when the words are not enough.
- `errors` lists browser errors. Every answer says when there are new ones.
- `save-recording` saves the recent orders of the current run. Replay prints `same`, or between which calls it first differs, and any rule faults.

## Measure speed

`npm run bench` measures this computer in the sizes of `tools/devices.json`. Open `/?lab=bench` on any device for the same test by hand. `/?lab=bench&why` adds, per place, why pictures were missed: the pace drew nothing in a callback, the game's frame, other page work, the browser's work after the frame, a card slower than a slot, or the browser; and how long the browser's work after the frame and the card take, split into shadows, world, and glow and grade. `&quiet` measures without sound and `&bare` without the HUD over the picture. `/?lab=bench&card` draws two still places in several ways and says what the card spends its time on; `empty` shows whether the browser itself drops frames. On a phone a draw call costs far more than its pixels: in a `?lab` page, `__lab.draws()` lists every draw of one picture with its pass, object and triangles.

## What you may not claim

- An emulated phone size is not a phone. Playwright WebKit is not Safari.
- No iPhone has been measured by an agent. Do not touch the author's phone.
- A screenshot is not a playtest, and a passing node test is not a frame rate.
- Say what you did not check.
