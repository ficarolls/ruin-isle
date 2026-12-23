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
- keeper 3900494: closed cloak, burning sword fine; sent: restack onto 635cb5b, cloak wider with folds, Dawn in check.py, last review + live test + close.
- vigil-world 498f467 (local): first full frame good; Tripo statue 1 model used; sent art notes 1-7 (values, guardians, mountain, storm, wet floor, clouds, portrait).
- Other run: four-fires, driver thread 92e3e8c5-afb8-46e0-89c0-5489be49bd60, PR #50, stacked on game/keeper 934f01e, behind ?level=isle. Tell it: final heads of keeper, duels, story; changes of arsenal.js records, lines.js, save; any rewrite of game/keeper (old and new head). Shared gpu.lock and one Tripo write at a time over both runs.
- keeper CLOSED at f928518, PR #49, CI green, receipt comment 7951274547. four-fires told.
- vigil-duels: go sent, half one (rules, King) on f928518; half two needs the world's head. Also: round spots() for replays; first use of harm `crush`.
- vigil-world: must restack once from 635cb5b onto f928518 (tell it with the answer to its next sheet).
- vigil-duels 324d965, PR #52: rules of both duels in; guardian careful 20/20 24.9 s; King careful 20/20 73 s, skilled 5/100, idle 0/20; fix round running. Accepted: src/colossus.js, 1-2 lines in sim.js. For lane story: strike hint for the kneeling King in lessons.js; dropPresses keeps buffer.power (src/script.js).
- vigil-world b436039, PR #51, CI green, 30 draws / 404k tris / 37.5 MB in the third wave; picture not accepted (art notes had waited in the queue); next: restack onto f928518, values, new guardian, then the rest. duels half two waits for the guardian.
- vigil-world c01bccc: picture accepted in the main (sheet-2); Tripo statue 2 models used (limit reached). Sent: restack head first (duels half two waits), waking guardian same person (parts of the new statue on the rig), sky colour and spiral, stair edges, clouds, square, budget with Dawn, close.
- vigil-world 5ee88c9: polish reviewed (5ee88c9 itself unread), third wave 30 draws / 380k tris; two driver messages still queued (restack onto f928518; waking guardian, sky, square). King camera must frame the four pillars (NE of the square): tell duels.
- vigil-world 3328e12 on f928518, PR #51 -> game/keeper; guardian skeleton final. vigil-duels: half two go on 3328e12.
- vigil-world a62c776: sheet-3 with the Keeper; third wave 32 draws / 384k; now in the turn of the accepted-with-list message (waking guardian same person, sky, stair edges, clouds, square, Dawn budget).
- vigil-duels 31c062c: half one closed (Code Review), 263 tests; odds careful 20/20 73 s, skilled 5/100 56 s; half two starts from the queued message.
- vigil-world a62c776 pushed (descends from 3328e12, duels' base holds); now the statue's parts on the rig.
- vigil-world f1d8cba: waking guardian = same statue (guardian_body + guardian_legs); duels told to rebase onto it.
- vigil-duels 0eb67c8 on 3328e12: fixing faults on the new land; guardian rooted in its bay (flag rooted for the inspector), reaches over the balustrade as in scene-2; sheet follows.
- vigil-duels d3430bf: models of the vigil 6.95 MB > 6.5; decided: limit stays, quantize and thin shadow.glb, meshopt only if needed.
- vigil-duels 7a72872: faults on the world fixed (careful guardian 27 s, King 76 s, skilled 18/100); shadow.glb 0.71 MB (slim.py + meshopt, decoder in view.js); models within budget; pictures of both duels in work.
- gpu.lock was removed by another run about 18:11 local; speed numbers of 18:05-18:30 local count as void. From now: owner name in gpu.lock/owner, remove only your own.
- vigil-world 4b5a50b: CI green, live test passed, floor running; sheet of the new sky still to come at close.
- vigil-world CLOSED at 4b5a50b, PR #51, CI green, receipt comment 7961230099 (4b5a50b's fixes unread: Final Review). duels: restack onto it. story: go, half one (captions, lessons, shore, metrics) on 4b5a50b; half two after duels. Send four-fires the shape of lines.js when it stands.
- vigil-duels 55fcc88: early sheet judged: not there yet; direction notes 1-9 sent (low close camera, wake beats, ruin, entrance, catch, losses without cuts).
- story 2d111df: captions and lessons in; captions accepted; asked: line above the boss bar, larger in portrait, no ghost Keeper (hero.js flash). four-fires has the shape of lines.js.
- vigil-duels 6bfab41 on 4b5a50b; may add a general scene-pose hook in hero.js (used by story for the sacrifice too); second picture pass follows direction-1.md.
- story 486ce5e, PR #58: shore beats right, picture not; MUST: emblem like a known game on Tavi's tunic back (hero.glb texture) painted out, all models checked; sand-coloured mantle without cloak, Keeper's cloak mesh, morning light, temple outline, portrait. gpu.lock held by isle-toys since 18:22: asked four-fires.
- four-fires: author accepted there that Tavi keeps the shard after the shore; glimmer at the break wanted (told story). Tell four-fires the head with the clean hero.glb.
- vigil-duels second pass: catch, entrance, last blow, ruin better; third pass running with direction-1 (leaning guardian, leap, pillars). King in vigil: hp 1120, skilled 25/100.
- four-fires will widen captions.js after story closes: no conflict, leave the file as is. Known: makeSea shows a 1 px seam under software drawing (shore uses it); fix exists as seaGeometry in their 1cc0aba.
- vigil-duels 65aeb06: third pass in, review done, fix round (handoff-7) running; picture of pass 3 not yet judged by me.
- vigil-duels frames6 judged: finish, catch, ruin, last blow accepted; last list: guardian only leans (no legs), stomp -> two-handed blow, cracks inside, fire streams, dark door; then close.
- story 3955c0a: emblem out (all models checked), dawn, last shot accepted; asked: cloak on the shoulders, eye towards the sea, wake in profile, line in portrait; then close half one. four-fires has the head.
- vigil-duels: handoff-7 committed (King careful 100/100 78 s, skilled 26/100, guardian 27 s); handoff-8 running: pillars never cast when the King's body closes the way out, and the last picture list.
- story 378861c: half one closed, CI green; waits for duels' final head.
- quiet window for four-fires 22:45-23:00 local: duels told; story idle.
- vigil-duels: live test passed on 0cd4595, fixes in (292 tests, King careful 100/100, skilled 17/100, guardian 100/100), last small picture fix then close. For story (HUD): "F Dawn" over the guardian's finish; move hint back at step king; wide phone boss bar over heads; King overlaps the Keeper in `fall` after a won duel. New: hero.hover in sim.js.
- vigil-duels f1caaff: two camera fixes approved, then close. story half two: go on f1caaff (Tavi, lines, sacrifice, HUD in scenes, switch, removal of temple).
- story 641af27: Tavi, lines, first sacrifice, switch in; careful 183-216 s, idle 388 s. Decided: meshopt all models, limit 6.5 MB stays; sacrifice moves to the square's broken south edge, three shots, King's ribs as the light. four-fires must get the decoder with hero/keeper.glb: tell the head.
- vigil-duels f54979a: closed but for 4.5 (growing shadow of the leap, trembling pebbles), one commit on top; receipt comment 7973760056. Then story restacks from f1caaff onto it.
- story 4189920: sacrifice shot (b) accepted, (c) one more push; all models packed (first launch 5.97 MB); then restack onto duels' final head and all gates. four-fires has the head.
- story 8d14cb7 on f54979a: gates of half two running; sacrifice 13 s.
- vigil-duels CLOSED at e441aa5, PR #52, CI green. story: restack onto it with c2, then live test and close. Then Final Review of origin/main...game/last-keeper-story.
- story CLOSED at a6bc728 on e441aa5, PR #58, CI green, receipt comment 7978902448. Driver looks at the whole launch before the Final Review. Open: King's entrance behind the fallen guardian ~8 s (pc), square shows no goal, whole-blade shadow of the broken sword, AGENTS.md names --fight temple.
- Driver's film of the first launch on a6bc728 (.local/look/.local/film): back to story with four faults: old loading poster; 9 s dead pauses between waves (spec lower bound 180 -> 140 s, driver's decision, not a scope change); King's duel moves to the stair with an overhead eye -> he waits for the Keeper on the court, fire closes the stair, leaps to the square after 25 s; eye inside a brazier. Then Final Review.
- gpu.lock slip by isle-meadow in the half hour before 05:20 local (23 Dec): speed numbers of that time void; none of ours used so far (final bench still to come).
- story at 2a89fa1: four faults worked in, live test 4 running; its tester holds gpu.lock unsigned since 07:05 (told both). If it stands at 08:00 local, end it.
- story bb55110 (23 Dec 10:45): CI green, 299 tests, King careful 100/100, skilled 7/100; codex review4 = Changes requested (camera turns off the controls' direction; last blow on the stair; four smaller). Driver's decision: bowls leave the fighting ground, no camera swing, hide/fade what stands between; one live pass of 20 min, rest to the Final Review.
- story 5fdd53c: accepted; driver's film found the eye overhead at the rails and flames over the eye -> one commit on top. Final Review on 5fdd53c: COMPLETE, 0 critical, 0 high, 5 medium, 10 low (final-review/report.md). All medium and most low go back to story in one batch.
- final-review fixes sent to story (all medium; lows 1-6, 8, 9; rain out; leap shadow softened; low 10 kept). Next: its head, driver's film, re-check of the delta, quiet bench, PRs ready, author plays.
- story CLOSED at e7a38e6 (all Final Review mediums and lows fixed, 306 tests, King careful 100 / skilled 5, CI green). Driver's film on pc, phone, wide phone: whole launch, no errors, eye overhead only at the temple's face (open, waits for the author's impression). Unread by a second reader: dd6ffe4..e7a38e6 (38 lines; read by the driver). PRs 47,48,49,51,52,58 ready. Served for the author from .local/to-play at http://127.0.0.1:4210 (pid in server.pid; stop at closure). Bench waits for a quiet machine (asked four-fires).
- 23 Dec: the author plays e7a38e6 on his Mac (http://100.95.191.75:4210 over Tailscale, .local/to-play/start.cmd). Remark 1: running feels slow -> story: the Keeper's own speed (walk ~7, sprint ~11), visible speed, odds again.
- 23 Dec evening: lanes keeper-combos (keeper thread) and guardian-duel (vigil-duels thread) started from the author's play; story gets speed + the Dawn sign. Stack: story -> keeper-combos -> guardian-duel.
- 23 Dec: story-2 (story), vigil-picture (vigil-world thread) started too; King's part added to guardian-duel. Merge of the stack waits until the author likes it.
- metrics fault of e7a38e6 (king's result lost at fall, found by four-fires) sent to story as its own commit; tell four-fires the commit.
- vigil-picture: statues accepted (16k/6k/3k + baked maps); fault: bright patches on the right row. Story 6fffb69 (speed) is on the author's link.
- vigil-picture first push c46666cf, PR #60 (draft); right-row patches fixed; resolution next.
- keeper-combos: spear throw pushed 8d02e031, PR #61 (draft), 319 tests; stand-in pose; finishers next. Author gets the next joined build when throw has its pose and the pictures are sharp.
- guardian-duel plan accepted; body B (sculpt's head, mantle, arms + built torso, robe plates, legs), colossus proportions; pictures of B next. Voices: Qwen3-TTS (Apache-2.0) samples running in .local/voice.
- author's link: de4971c + vigil-picture c46666cf joined (0ddd27f1 local, not pushed). combos conflicts with story in main.js, tuning.js: they restack. Voice samples A/B given to the author.
- asked the author: one more Tripo model for a real standing colossus; stand-in body goes on for rules.
- story b1a2e86: life + fires as lives; storyboard and 33 lines accepted; next small push: camera on the square, Tavi nearer. Voices: cloning cast B, four takes a line, .local/voice/takes. Colossus: two front views by codex, then Tripo (my session has lost the Tripo connector; a lane with it must run it).
- author's link: e31efbd + vigil-picture e7ad0e8f joined locally (index.js conflict: hide + 48 m reach; picture lane must rebase).
- keeper-combos aeb33e11: all 11 blows play with stand-in clips; own poses next push, restack onto e31efbd, King hp base 2400.
- voices done: 33 lines in C:/projects/my/ruin-isle/.local/voice/lines, given to story; colossus Tripo try 1 good (duels). story 44f34ba: keep rule.
- author's link: keeper-combos cb2fb81d + story 44f34ba + vigil-picture e7ad0e8f (341 tests, all blows tried with keys). King hp 2900, deadline 110 s, skilled band 10-45.
- colossus body accepted (19.8k tris, 25 pieces, 710 KB); jaw cut, shoulders, seams to fix; then first playable.
- guardian-duel 1aedc539+ on combos cb2fb81d + picture ea66d120; body in guardian.glb; view run g5; clumsy 8/100 -> aim 80.
- vigil-picture done 1662cef5 (PR #60), bench at the end; story bad716db/98107c44: opening, voices, sacrifice in; check.py ftue+power red there -> story.
- author's link: combos 8615d755 + story 45bdb9f (picture merged): voices, opening, sacrifice, combos; 345 tests; 33 voices load. Story: Keeper's face in Tavi's shots, codex + tester answers open.
- guardian-duel first playable aa68874f, PR #62; g7 list sent (wake, blocks, sweep/smash bend, hunting pace, caught fist, weight). Author gets it after g7.
- story d862fae: codex fixed, tester 5/6 (lives not understood); list of six sent (four lives show, way up, skip button, shore eye...). Extra lines climb/getup/notyet recording.
- keeper-combos done 1230f085 (PR #61, CI green, tester 14 blows, receipt 8007221906); extra: Moves page in the pause. Extra voices climb/getup/notyet delivered.
- author's link: combos 6f838067 (Moves) + story 0517f587 (four lives), 351 tests, King filmed. Row of fires covers the hero in the middle -> story: upper middle.
- combos cebc7bb1 (story 0517f587 merged; careful 100, skilled 36). guardian: weight (a), g8 running, then author.
- story fb1f3338: tester 7/7; row up, spare 96 ticks; small: eyes in the door, Dawn loss flash; codex+check.py running.
- guardian 6b52d902 held back: giant covers the Keeper (clumsy 40/45), lens up to 125, whole-body flash, stays in its corner. Fix list sent; then merge story 071bf682 into it.
- story second round CLOSED at 071bf682 (PR #58): 321 tests, fights clean, check.py 23/23, CI green, tester 7/7 (on fb1f333), codex 11 findings fixed. Unread by a second reader: fb1f333..071bf682 -> final re-check of the delta. King odds to be re-measured on the joined branch (hp 2900 + spare + stance). Left: guardian-duel (cover, lens, flash, corner), merge of 071bf682 into it, author plays, delta review, quiet bench, merge on the author's word.
