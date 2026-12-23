# Lanes (base 98d4016, all started 2026-12-22T12:36Z)
| lane | thread | branch | PR target | state | waits for |
|---|---|---|---|---|---|
| isle-ground | mcp:launch:59c12efb3a7397aeb9e70ff2cca5e97974cd5575d3983a0225260629a2c24bd0 | game/isle-ground | game/four-fires | CLOSED 9a50b2b | nothing |
| isle-cast | mcp:launch:033ab556a95511236766fedde1d296bf42ea3fc55c4c2aa1c9af31f2cc37e078 | game/isle-cast | game/isle-ground | CLOSED ea174f9; now isle-crag on game/isle-crag | nothing |
| isle-powers | mcp:launch:bb3b5050049a8d5516d39c020a5a14ee768dd2f11b9bff44c7c9a566e06d6ce6 | game/isle-powers | game/isle-ground | CLOSED 7e32b37 | nothing |
| isle-toys | mcp:launch:93feb6ea2e63249e40582aa7bacc5e8d8322a2090ca6adb1f7c4538c128ae0d2 | game/isle-toys | game/isle-powers | CLOSED 4fa974a | nothing |
| isle-talk | mcp:launch:6bb580ffdb1b5f1547e2dd8ed85093f4a08bb7f74b8254a9996620160d6b4506 | game/isle-talk | game/isle-toys | PR #57, gates done | captions round after the prologue |
| isle-meadow | mcp:launch:269d224e21e1688e7cc673590c1619adf1f2d584e580eb0fb04c9ed616c8fb62 | game/isle-meadow | game/isle-talk | started on 295e402, A to D | the prologue for E |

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
- 2026-12-22T17:21Z isle-ground removed another owner's gpu.lock at ~18:11 local; toys and the prologue driver told; numbers of 18:05-18:30 void; rule: name in gpu.lock/owner.
- 2026-12-22T17:22Z correction: isle-ground removed nobody's lock (the owner had already done so); its bench only ran beside another capture. Numbers of 18:05-18:30 stay void.
- 2026-12-22T17:32Z isle-talk: concepts of book, map, death card accepted (Tavi's journal, ink and watercolour); isle-trial save key agreed; first six vignettes to be seen.
- 2026-12-22T17:34Z isle-cast 02d1bd0: Nib v2, Granny honey, lantern committed. Tripo 460/870.
- 2026-12-22T17:42Z isle-talk: six vignettes accepted, Gravity redrawn, gourd green as in the yard; 'Outnumbered' card without a page. Next: commit, PR, the table of Flick's lines to the driver.
- 2026-12-22T17:42Z last-keeper: vigil-world CLOSED 4b5a50b (PR #51, on keeper f928518). duels in work (enemies, shadow, sim, view: Meshopt decoder, compressed shadow.glb); story started (lines.js, lessons.js, shore). At the end: merge duels and story into the run's base before isle-meadow goes.
- 2026-12-22T17:45Z isle-toys b498ffd: film done, delta reads fixed 3af59c5, 342 tests; live test, bench, floor, receipt left.
- 2026-12-22T17:47Z isle-talk bcdc93f, PR #57: rules (story.js, save v2) and all words; the driver read every line, four changes asked. Vignettes 7-24 running. Toys film shown to the author.
- 2026-12-22T17:58Z prologue lines.js shape at 2d111df passed to isle-talk (union of data, one captions.js; KEEPER becomes HALDEN after memory 2). That lane also touches hero.js (hit flash, blink).
- 2026-12-22T18:07Z isle-cast 2de5c9a: Flick first look: shape right, must become living light, louder face, whole-body moods; six caption pictures for isle-talk. Slasher done, Nib closed. Tripo 520/870.
- 2026-12-22T18:13Z isle-talk 450918e: card, book, map, captions, hints, trial save on screen; 25 vignettes; 376 tests. Left: metrics, sounds, docs, review, live test.
- 2026-12-22T18:23Z thin vertical line in the canvas passed to isle-ground (suspect: wind layer). isle-talk: map to be redone as the drawn island with a wet-paint mask; metrics in.
- 2026-12-22T18:23Z prologue found a generated emblem on Tavi's back like a known game's; last-keeper-story fixes hero.glb/hero.py; isle-cast checks all its models. isle-toys told to release gpu.lock. Asked the prologue to leave the shard in his hand with a glimmer.
- 2026-12-22T18:44Z isle-cast 686af9d: Flick round 2: alive; last small round (Sad, Laugh, Proud outside, lantern on the belt); caption portraits from the accepted painting instead of renders. 520/870.
- 2026-12-22T19:03Z isle-ground 1cc0aba: the thin line was the sea's fan mesh under SwiftShader (makeSea), fixed with a grid; eye keeps the hero in a 40 m fall; 276 tests; slow-download bench left. isle-meadow: use the isle's grid sea, not makeSea of the old meadow.
- 2026-12-22T19:06Z isle-talk 69f6f78: all tasks built, 377 tests, isle part of check.py passes (back in 1.62 s); review and floor running. Asked: silhouettes in the phone grid, leather edge, map shots.
- 2026-12-22T19:26Z isle-toys 4fa974a: tests, fights, listen clean, CI green at b498ffd; waits for CPU < 30% for rules time and yard bench. Load is live checks (software-drawn Chromium takes 5-6 cores), no orphans.
- 2026-12-22T19:28Z isle-talk ae07227: codex 19 findings fixed, 381 tests, fights/build/smoke ok; told to merge toys 4fa974a, delta read, live test, receipt with the list of main-road clues for the place lanes.
- 2026-12-22T19:30Z isle-talk 96712c8: words.js in the prologue's shape; captions.js is widened by isle-talk after last-keeper-story closes (five changes + picture slot); prologue driver informed.
- 2026-12-22T19:50Z isle-talk d02bead: book, silhouettes, map accepted; floor ok but listen (toys, fixed there). Live test next.
- 2026-12-22T20:10Z prologue: hero.glb clean of the emblem at 3955c0a (lane open, more to come), mantle mask, GetUp clip, public/cloak.glb. Comes to the isle with the story lane's final head; until then no picture of Tavi's bare back goes public.
- 2026-12-22T20:43Z isle-talk 2d9c410: gates done (live test in 7 phases, 7 broken saves; back in 1.5 s; CI green). Next there: CC0 voices, merge toys; then captions round, faces.
- 2026-12-22T20:55Z isle-cast 954e668: ten models, emblem check clean, 540/870. Accepted all but Tusker (melted lump: second try or built of blocks) and Slasher (speckled). Flick's six faces to isle-talk. Lock removed at 21:13 by isle-cast: toys asked.
- 2026-12-22T21:02Z isle-toys: rules cost of the worst case mean 0.43 ms, longest 6.4 ms (limit 2 ms mean): ok. Bench still waits for quiet; I hold the lanes if none by 22:30 local.
- 2026-12-22T21:19Z isle-cast 53d387f: Slasher accepted; receipt comment 7968038031; Tusker once more from the first Tripo mesh as rigid parts, up to 6 000 triangles for him alone.
- 2026-12-22T21:23Z isle-talk c9b37d8: delta read 8 findings, 7 fixed (P3 kept: death and part change in one frame), 389 tests; map pans on the phone. Floor, then voices, faces, captions round.
- 2026-12-22T21:35Z quiet window called 22:45-23:00 local: toys yard bench 22:45-22:52, ground slow-download bench 22:52-23:00; talk, cast, prologue hold.
- 2026-12-22T21:38Z isle-talk c9b37d8: receipt comment 7968594165; clues for isle-meadow: m1Again, clueWe, clueRoad, clueFlame; smoke and check.py rerun after 23:00; voices being searched.
- 2026-12-22T21:47Z isle-toys CLOSED at 4fa974a, PR #56, receipt 7968915844: yard worst case phone size 60 fps, 0 % missed, longest 17 ms, 29 draws, 99k tris, 41 MB. Unread: 3af59c5..4fa974a (for the Final Review). CI rerun in flight. isle-talk d8283c4: Flick's faces beside his lines, accepted.
- 2026-12-22T22:09Z isle-ground 710b558: first launch with slow downloads still 83-100 ms once (limit 50), warm and normal fine. Closes as degraded; task 1.8 stays open and goes to isle-meadow with the shader disk cache off.
- 2026-12-22T22:42Z isle-cast 09e5da9: Tusker v3 accepted (rigid parts, 6 000 tris); ivory tusks, floor, then closed. Tripo 540/870 (540 of 2070).
- 2026-12-22T22:48Z isle-talk f2bbbbd: 28 CC0 voice takes (Orrin = Flick an octave lower), nobody has listened: the author is asked. smoke/check rerun.
- 2026-12-22T23:04Z isle-cast CLOSED at ea174f9, PR #55, receipt 7971026298. For isle-meadow: foes.js still draws the old foes; wire the GLBs, glows as in src/lab/cast.js (GLOW_VIOLET, GLOW_FLAME, GLOW_PANE). Voices sent to the author to hear.
- 2026-12-22T23:18Z isle-ground CLOSED at 9a50b2b, PR #53, receipt 7971498975; degraded: first launch with slow downloads (task 1.8 open, --cold-card test) and local smoke flaky under load, CI green. Unread 6a785c0..9a50b2b. isle-talk joins ground, powers 7e32b37, cast ea174f9; isle-meadow starts on that head for all that does not need the prologue.
- 2026-12-22T23:42Z joined head 295e402 on game/isle-talk (435 tests, fights 0). isle-meadow: go on it, order A land, B foes and Watcher, C the moment, D life, E after the prologue.
- 2026-12-22T23:52Z isle-meadow PR #59: registry of parts (makeIsle), yard becomes the lab level 'yard'; approved as a pure move with proof and a codex read. isle common files now belong to isle-meadow. ready:false parts give wall and horizon silhouette.
- 2026-12-23T00:06Z isle-talk 295e402: browser floor and CI green on the joined head. dist 25.6 MB of the planned 45 MB (24 MiB is decoded sound only).
- 2026-12-23T00:42Z vigil-duels nearly closed at f54979a (PR #52); isle-talk reads the diff and merges it on its closing head; heroPose/locked/hover hooks told to isle-meadow.
- 2026-12-23T00:44Z dry merge of duels f54979a into isle-talk: ten files clash, plan accepted (stairFloor, lowBlow === true, odds tables compared before/after).
- 2026-12-23T00:46Z isle-meadow 048c775: registry of parts done (f6a16d1 pure move with identical fights and trial; codex 22 findings, fixed or listed), 437 tests. Now the land.
- 2026-12-23T01:00Z prologue: packed hero.glb 0.67 MB, keeper.glb 0.71 MB at 4189920 (Meshopt, decoder line in view.js); recipe tools/slim.py + tools/finish_glb.py: pack our ten models the same way after the join. Story lane in its last picture fix and gates.
- 2026-12-23T01:24Z isle-meadow b8f8416: first pictures; path good, tower view murky, crag a silo. Asked in order: light and air, clean red, horizon silhouettes from map.png, crag form, path up.
- 2026-12-23T01:36Z isle-meadow 15b59fd: a2 pictures: light, storm, hero right; crag moved west of the ruin (bowl on the west cliff). Asked: one joined island with plain land of all parts, landmarks turned and larger, plaid pattern off, then the crag.
- 2026-12-23T01:54Z vigil-duels CLOSED e441aa5 (PR #52); isle-talk merges it, then reads last-keeper-story's diff.
- 2026-12-23T01:58Z isle-meadow d0d5c5a: one island body, landmarks turned, plaid gone; crag still chimneys. New slice isle-crag (thread of isle-cast, branch game/isle-crag, PR to game/isle-meadow): crag concept and Blender build, far.glb. isle-meadow: arms of the island, toys and road, then foes and Watcher.
- 2026-12-23T02:03Z isle-meadow 8b606c6: arms of the island, waterfall and pool; toys and road next. Way and eye points passed to isle-crag.
- 2026-12-23T02:06Z isle-crag: concepts crag-path, crag-climb accepted; build crag-path: tongue with the bowl at 46 m, back to 54 m, foot up to 70x50 m; grey block test from tower and path first.
- 2026-12-23T02:28Z isle-talk c81900f: duels merged (5fd51ce), 493 tests, 371 odds rows identical before/after; codex reads the conflict lines, browser floor running. isle-meadow takes it when that read is done.
- 2026-12-23T03:20Z isle-meadow 372df31: toys, road (62 sets, 0 cut), foes, spear, Watcher (careful 100 in 96 s, skilled 53, masher 0). Six points sent; next C the moment.
- 2026-12-23T03:28Z isle-crag: rules' flat tops forced chimneys; agreed: rock sculpted first after crag-path.png, way cut in second, heights sampled from the mesh, steeper than 45 deg slides.
- 2026-12-23T03:31Z isle-talk 5aa3af5: codex read of the join, 3 finds fixed, floor and CI green; isle-meadow told to merge it. isle-crag mass-1 leans, outline notes sent.
- 2026-12-23T03:33Z isle-meadow a5d2b83: six B points in (careful 112 s, skilled 19/40, masher 0/40), first fire works; scene sent as a 16 s shot list, fire colour, clear morning, greener grass; mp4 awaited.
- 2026-12-23T03:44Z isle-meadow 27c63e6: 17 s sunrise film; first 6 s right; asked: fire in frame, contrast, low flight with the ring, bridge span large in the middle, sound from the main theme; frames of 5, 9, 11, 14 s awaited.
- 2026-12-23T03:57Z isle-crag 3d1a7f4: way, grid heights, tests good; look refused (bunker): wider than high (110x60), backs 25-40 deg, facets, own rock shader, a third green; one picture from the path eye next. isle-meadow prepares bounds, sliding, grass mask.
- 2026-12-23T04:03Z isle-crag: procedural rock fails twice; proposes Tripo multiview for the rock body (40 credits). NOT covered by the author's word (24 models of models.md; it says rocks in Blender without credits): the author is asked, nothing submitted. Meanwhile four views by Codex, far.glb.
- 2026-12-23T04:06Z isle-meadow 3a83821: film frame 5 s accepted, 9/11 s nearly, 14 s waits for far.glb; next memory 1, first flight, D. 448 tests.
- 2026-12-23T04:08Z isle-crag 7949e81: four views of the rock ready and accepted; waits for the author's word on up to 80 credits; far.glb in work.
- 2026-12-23T04:11Z isle-meadow a1a195f: film 11 s accepted; 14 s bridge must be an arch of stones as in 11-bridge-night. Memory 1 in since 6dda609, four frames awaited.
- 2026-12-23T04:21Z isle-meadow 87dd4e7: memory 1 on the whole terrace, played as Halden; asked young look by switches, gold light, Orrin beside, bread. Lock slip told to the prologue driver.
- 2026-12-23T04:23Z last-keeper-story a6bc728 may be joined (more commits on top follow: poster, pauses, King off the stair, brazier eye). isle-talk joins it with captions round, clean hero.glb, packing of our ten models.
- 2026-12-23T04:29Z isle-crag 37d602b: far.glb first round (2 544 tris, 51 KB): one more round by outline: one mountain with a cut hole, tree in three storeys, temple in large forms, less haze.
- 2026-12-23T04:36Z isle-meadow ad8568d: first flight with title, reaches the Hearth in 19.6 s, 450 tests. Asked: the land one flies over and a sleeping Hearth square to land on (no life, no quests), soft smoke, crooked gorge; then D.
- 2026-12-23T04:46Z isle-crag 54250d1: far.glb accepted (3 543 tris, 150 KB); goes to isle-meadow without the rock. New for isle-crag: hearth.glb (sleeping square, houses, five figures), Blender only. Rock waits for the author.
- 2026-12-23T04:51Z isle-talk 6e2d559: story a6bc728 joined, players test, captions round; 491 tests, all odds rows equal; codex and packing running; eight unions for isle-meadow's later merge listed.
- 2026-12-23T04:57Z isle-crag 56e09d8: hearth.glb first forms good; five figures from own bodies posed in stone, roofs off the cloak's red, details, then game light. far.glb alone on game/isle-far 3e24ac8 for isle-meadow.
- 2026-12-23T05:16Z isle-crag 071da6b: sleeping Hearth accepted (21k tris, 690 KB) but the five figures; goes to isle-meadow on a branch without the rock; then the lane rests for the author's word.
- 2026-12-23T05:22Z isle-meadow d778c5a7: one island land, sleeping Hearth rules (bench rests and saves), soft smoke, far.glb in; 451 tests. Notes: take hearth.glb, less milk near, Hearth stays ash until its own fire; then waterline, isle-talk's head, D.
- 2026-12-23T05:33Z isle-meadow 205f1d16: crooked gorge, fallen blocks at the waterline, 451 tests, road 126 sets 0 cut; next D.
- 2026-12-23T05:34Z isle-crag: hearth.glb final on game/isle-hearth 981a64e5 for isle-meadow (Meshopt decoder comes with isle-talk's head, so 3 000 tris a figure possible later). Lane rests: waits for the author's word on the rock (up to 80 credits).
- 2026-12-23T05:56Z isle-meadow c2a51fd8: D part 1: Granny Odd, hive and bees, Nib, goat; hearth.glb in; 458 tests. Next chests, clue lines, sound and music, floor.
- 2026-12-23T06:17Z isle-meadow cfc191d4: D done but sounds; fights, listen, build, smoke clean, 459 tests. Order sent: notes, sound, join talk, checks, code review, bench window, E.
