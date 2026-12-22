# Lanes (base e3eeb65, all started 2026-12-22T06:38Z)
| lane | thread | branch | PR target | state | waits for |
|---|---|---|---|---|---|
| horde | mcp:launch:a181667a020ae080864a9fb7e6de6efb3c3bd8fa452d6f7fade1b02a2e5dcbf4 | game/horde | game/last-keeper | rules + place at 1355b0d, PR #48; husk model, instancing, phone test next | nothing |
| keeper | mcp:launch:4e9e0054574030a114b7705386af595ba6c5b924ee038eb34a1bdc9ba049e88b | game/keeper | game/horde | implementing; told to restack onto 1355b0d | nothing |
| vigil-world | mcp:launch:9e763c772f6d20ac9d68cd71d5d39d566d602606b2bbb22729c754b62c8fd911 | game/vigil-world | game/keeper | parked | go (a free slot + horde head) |
| vigil-duels | mcp:launch:af2c1c8bbf9055195eedac28b0780e915de36e9293ef46a97069ec5febfc1b95 | game/vigil-duels | game/vigil-world | parked | go (keeper + world heads) |
| story | mcp:launch:e2da874cd0c63fb5369bb3e88942798d18dd0f73670718758594d2e2f9b4f922 | game/last-keeper-story | game/vigil-duels | parked | go (duels head) |

Notes
- 2026-12-22: amendment "blows without ground zones" (last-keeper at 1ece136). horde: task 1.6 added, rebase onto 1ece136. keeper: told, small part. vigil-world, vigil-duels, story are parked: name the amendment (decision 17, task 4.5) in their `go`.
- keeper at 8a9e7ae, PR #49 (rules, model, button, sound done; view left); go to integrate on horde 345574d; one last restack onto horde's final head. For duels: arsenal.take(run, name, index, events) emits lost. Tripo used: husk 1 model + rig, Keeper 1 model + rig.
- horde at 345574d after its first review; next task 1.6.
- keeper restacked on 1355b0d, head 63ace1d, arsenal on in vigil; soldier hp 70 falls to the hammer; sent critique of smash and whirl strips.
- horde 5b62810: tasks 0.3, 1.1-1.5 and Code Review, Live Test passed; phone-size third wave 0 % missed at 60 fps, crowd 2 draws, frame 17 draws / 137k triangles (old court 35 / 387k). Now 1.6 in the same PR (answered by the queued message).
- horde 44ea844 on 1ece136: harm contract pushed (mark.harm light|medium|heavy|crush, hero.still, hero.floored, hurt.harm, glint event), ground marks gated, six blows in; tests, review, re-measure left. keeper gets the final head at horde's close.
- keeper a6892d9 on 345574d: gates passed, now reworking smash and whirl after the critique. NEXT message to keeper (with horde's final head): cloak close up is torn (glowing red slits between folds, the teal sash shows through the back, bridge-idle-zoom.png); the sword barely burns (scene-1/keeper-B want flame round the blade); re-run check.py on the final head.
- horde: husks shine like purple metal in the phone picture; foes.png and scene-1 want dull burnt wood: ask at close if still so.
- free slot when horde closes: vigil-world go.
- horde bf34e8a: 1.6 built; sent last round: form of the striker, dull wood, spin picture, review of 71e7b1b~1..HEAD, live test again (last was ambiguous), then final head for keeper and vigil-world.
- keeper f9121d6: blows v2 accepted; sent: own cloak mesh, burning sword, ring to 3.4 m, hammer flash, sink; review of a6892d9..HEAD; final restack still to come.
- horde CLOSED at 635cb5b, PR #48, CI green, receipt comment 7948424825; unread by a reviewer: 52f67d4, 635cb5b (small; Final Review takes them).
- vigil-world: go sent on base 635cb5b.
