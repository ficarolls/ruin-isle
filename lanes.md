# Lanes (base 98d4016, all started 2026-12-22T12:36Z)
| lane | thread | branch | PR target | state | waits for |
|---|---|---|---|---|---|
| isle-ground | mcp:launch:59c12efb3a7397aeb9e70ff2cca5e97974cd5575d3983a0225260629a2c24bd0 | game/isle-ground | game/four-fires | PR #53, gates next | nothing |
| isle-cast | mcp:launch:033ab556a95511236766fedde1d296bf42ea3fc55c4c2aa1c9af31f2cc37e078 | game/isle-cast | game/isle-ground | PR #55, Watcher done, nine to go | nothing |
| isle-powers | mcp:launch:bb3b5050049a8d5516d39c020a5a14ee768dd2f11b9bff44c7c9a566e06d6ce6 | game/isle-powers | game/isle-ground | CLOSED 7e32b37 | nothing |
| isle-toys | mcp:launch:93feb6ea2e63249e40582aa7bacc5e8d8322a2090ca6adb1f7c4538c128ae0d2 | game/isle-toys | game/isle-powers | PR #56, film and closing | nothing |
| isle-talk | mcp:launch:6bb580ffdb1b5f1547e2dd8ed85093f4a08bb7f74b8254a9996620160d6b4506 | game/isle-talk | game/isle-toys | started on 22cd36e | nothing |
| isle-meadow | mcp:launch:269d224e21e1688e7cc673590c1619adf1f2d584e580eb0fb04c9ed616c8fb62 | game/isle-meadow | game/isle-talk | parked | go: slices 1-5 and the whole prologue |

After the author's yes to the meadow: isle-hearth, isle-cast-2, isle-forest, isle-hunt, isle-cave, isle-shore, isle-summit, isle-hour.

Notes
- 2026-12-22T12:36Z design gate: ran: codex newest-sol high, five parts, all REFINE; folded into openspec/changes/four-fires/build.md.
- When the Stone Watcher's sheet comes: show it to the author.
- Tripo of this run so far: 0 credits; cap 2070, isle-cast 870.
- 2026-12-22T12:39Z last-keeper driver agreed: sends final heads of keeper, duels, story and warns before changes of arsenal records, lines.js, save or a rewrite of game/keeper. keeper is NOT final at 934f01e: restack game/four-fires when its final head comes.
- 2026-12-22T12:43Z keeper final f928518 merged into game/four-fires at 6b8f64f. Lanes take it at their next restack (98d4016 is its ancestor, a plain rebase). vigil-duels now edits shadow.js, enemies.js: isle-powers leaves shadow.js alone until duels closes and keeps enemies.js edits small and separate. isle-meadow, -powers, -toys, -talk: ready, parked.
- 2026-12-22T12:43Z isle-ground contract 90bce54 accepted; isle-powers: go on 90bce54. isle-ground told to merge 6b8f64f and to report the yard's sha early.
- 2026-12-22T12:48Z isle-cast: Watcher views and Tripo model done, rig running; Tripo 60/870 (60 of 2070 for the run).
- 2026-12-22T13:01Z isle-powers 8bb581f: rules core in (blows, harm, guardian, footing, trial guardian: careful 20/20, masher 0/20, skilled 9/20). For duels: enemies.js edits alone in 7eb2cef; boolean mark.low is now read by lowBlow().
- 2026-12-22T13:29Z isle-ground d4cd362, PR #53, 263 tests, fights clean; told to merge 6b8f64f, then gates; bench border still open. isle-powers told to restack onto d4cd362 and to name a head for toys.
- 2026-12-22T13:31Z isle-powers 861a927, PR #54, rules+gifts+sounds+harness, 27 tests. Asked: why skilled went 9/20 -> 60/60, tune the bot's misses, show a guardian tuned to 45-70 %. isle-toys starts when ground has closed (free slot) on the head powers names.
- 2026-12-22T13:38Z isle-powers a2a9647 on d4cd362, 290 tests. Settled: footing.js owns foes standing/falling, powers deletes ground's foesFall, routes fall harm through harm(), sets rules.tells body on the isle.
- 2026-12-22T14:01Z isle-ground 052a16f: Code Review ran: 3 native + codex; border bench Steady, longest 17.7 ms, 20 draws, 64.6k tris, 39 MB. Live Test next. Four height findings passed to isle-powers.
- 2026-12-22T14:04Z isle-powers 52a66d2 in gates. Driver's critique of the look sent: counter flash hides the moment, sword hidden from behind, hard halo, spear through the cloak.
- 2026-12-22T14:12Z isle-cast 245a9b6, PR #55: Stone Watcher end to end (18 clips, 14 780 tris, 1.26 MB, 60 credits). Shown to the author. Asked: stone colour, round sad eyes, 5.4 m, fluted column. Goes on with the other nine. Task 2.0 added at 8543a15.
- 2026-12-22T14:16Z isle-toys: go on ed1d5f4 (powers rules+views). isle-ground 435e7b2 merged 6b8f64f, waits for browser slots for bench and live test. isle-powers ed1d5f4 in gates; open: difficulty of the trial, look round.
- 2026-12-22T14:39Z isle-cast 65b3d54: Watcher v2 accepted by the driver (5.4 m, pale stone, round eyes). For isle-meadow: reach Fist 3.5, Sweep 3.65, clubs a line 4-7.5 m; tuning.warden slam 2.4 and sweep 3 are too short. foes-meadow.png shown to the author.
- 2026-12-22T14:42Z isle-ground 90161d1: Live Test pass (pc, phone touch, pad), border bench Steady cold and with failed downloads. Rules final; one round on the look of the glide asked (wing 1.8x, eye closer, wind ribbons, two camera faults). isle-powers told to merge 90161d1.
- 2026-12-22T14:54Z isle-powers f5e0fd2: Codex review 19 findings fixed; trial skilled 54/100, careful 100/100, masher 0/100; wind-up is the lever, later guardians ~x0.75. Open: masher with ten gifts 8-14/40 (asked for a rule), tells body, look. isle-ground: asked to end the run.story alias. Later place lanes: tune wind-up by lit count.
- 2026-12-22T15:22Z isle-toys 7b36c25: rules core done, 27 tests, table and hooks accepted, tools/road.mjs for the place lanes; now the picture. isle-powers cef59aa: ground's four height findings closed, footing.js sole owner.
- 2026-12-22T15:25Z isle-powers 9a94cf2: look accepted (counter star, carried sword, halo, back weapons). Told to merge isle-ground 0ed8d92 and close. isle-ground 0ed8d92: glide round pushed, to be judged; run.story commit still to come.
- 2026-12-22T15:28Z isle-ground glide accepted at 0ed8d92; left: hero higher in the desk frame, run.story, slow-download bench, delta review, floor, receipt.
- 2026-12-22T15:34Z isle-ground: run.story alias already gone since 3e5d81f, pinned by f48d5ee. Desk framing and delta-review fixes coming, then final head.
- 2026-12-22T15:35Z isle-powers 86242b0 (ground 90161d1 merged, 298 tests); floor and live test running. isle-toys told to merge it.
- 2026-12-22T15:47Z isle-ground 6a785c0: glide round reviewed and fixed, 273 tests; floor and benches running, receipt next.
- 2026-12-22T16:10Z isle-powers 9b3e203: shrug against mashing (ten gifts: masher 0-3/100), live test pass but dive from the open cloak unconfirmed. To close: merge 6a785c0, dive, delta review from f5e0fd2, floor, receipt. For place lanes: tune late guardians against real gift loadouts (skilled 100/100 with ten gifts on the trial).
- 2026-12-22T16:38Z isle-toys 96f76fc, PR #56: picture done, codex review running, film rendering. isle-powers 5e5b8fb merged 0ed8d92, 303 tests.
- 2026-12-22T16:51Z isle-toys: strips judged: fall, grass fire, gourd swelling good; asked: burning tree without spots and bare after, burst as a ball of fire not a flare; merge 5e5b8fb. Codex 17 findings in work.
- 2026-12-22T17:12Z isle-cast c49a9fe: Granny Odd, Orrin accepted; Nib to be rounder, eyes readable, wave high. Lantern made in Blender without credits. Tripo 400/870. Next: Tusker, Slasher, Blot, goat, Flick.
- 2026-12-22T17:17Z isle-toys 22cd36e: 17 codex findings fixed (13 in part), 339 tests, three look changes done, film rendering. For isle-talk: the hint 'roll out of the red' must not show on the isle.
- 2026-12-22T17:20Z isle-powers CLOSED at 7e32b37, PR #54, receipt comment 7960533455, CI green. Unread: 5fae4bc, 7e32b37 (for the Final Review). Fault for isle-ground: the eye loses Tavi at the lower edge in a fall out of the glide.
- 2026-12-22T17:21Z isle-talk: go on 22cd36e (rules, save, death, book, map, words; lines.js of the prologue later). isle-ground still on: 350 ms pause with slow downloads, eye in a fall.
