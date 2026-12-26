import pathlib
R=pathlib.Path('.local/orchestrate/four-fires/lanes')
BASE='5463eb566'
import subprocess
FULL=subprocess.check_output(['git','rev-parse','5463eb56'],text=True).strip()
SKILLS='C:/projects/my/AgentHub/private/claude-router/profile/skills'
OWN={
'isle-hearth':'src/levels/isle/hearth/, src/view/stages/isle/hearth/, tools and glb of the hearth; bots `traveller` and `wrecker`; the hint for a lost player. While it runs it also keeps the common files of the closed lanes (src/sim.js, space.js, glide.js, camera.js, guardian.js, enemies.js, harm.js, toys.js, story.js, src/view/*.js, src/view/stages/isle/*.js, src/app/*, src/metrics/*, src/lab/*, check.py)',
'isle-cast-2':'tools/<model>.py and public/<model>.glb of the fourteen new models, their CREDITS.md rows, their look sheets and tests',
'isle-forest':'src/levels/isle/forest/, src/view/stages/isle/forest/, rules and pictures of the thornling, the mimic and Old Antler, sound and music rows of the forest',
'isle-hunt':'memory M2 and the hunt: its own rules file (src/hunt.js or as your plan says), its picture and sound rows',
'isle-cave':'src/levels/isle/cave/, src/view/stages/isle/cave/, the rule of noise, rules and pictures of the ringer, the digger and the Listener, memory M3, sound and music rows of the cave',
'isle-shore':'src/levels/isle/shore/ (the wreck coast in the north, not the meadow\'s shore.js), src/view/stages/isle/shore/, rules and pictures of the crab-breaker, the drowned man and Mother Tide, memory M4, sound and music rows of the coast',
'isle-summit':'src/levels/summit/, src/view/stages/summit/, king and Halden as the island meets them, sound and music rows of the temple',
'isle-hour':'no place of its own: faults found by playing the whole hour, docs, the book of falls as a whole',
}
L={}
L['isle-hearth']=dict(
branch='game/isle-hearth-life', target='game/isle-meadow', start='now',
slice='the Hearth as a home that wakes with every fire, and the tools that prove the island cannot be broken. One PR because every later place leans on both.',
design='''  - tasks 3.1, 3.3, 3.4 (3.2 is done); specs island-look, island-world, talk, falls, breakable-world; world.md 5 "Очаг"; build.md rules 1, 2, 8, 9, 21, 22, 26.
  - What stands today: the sleeping village (hearth.glb, village.js), box solids for the houses, a bench that rests and saves, five grey people, the folk's paths, the map in the pause, the book of falls in the rules. Read what is there before you add.
  - Four looks by the count of fires (1, 2, 3, 4): more windows lit, flags, smoke from chimneys, bread, washing, children running, music that gains instruments; after each fire the square must be worth coming back to. The island's map in the paving of the square, filled in as places are lit. The book of falls to be opened here. Two chests. Plinths with steps one can walk, a few doors that open onto a small room or a niche worth finding. Roofs one can land and walk on. No fight here, except that the hunt ends at the fire (lane isle-hunt needs the circle of light and four ways into the square: leave it a named place for each).
  - `traveller` walks the whole island with a given order of places, today meadow and Hearth, later places added by their lanes with one entry each. `wrecker` breaks and burns everything it can and looks for a place without a way out. A breakable door put on the road on purpose must make the check fail.
  - A person lost for 90 seconds gets a hint from the world and from Flick, never an arrow.
  - Step 0, before the new work, as commits of their own: merge game/isle-sea-eye (e1dcd2bc: the sea's shore fade, never looked at yet; look at it), then the named leftovers of the meadow: the arms and flags at 15 Hearth places where check.py ground still fails; the box patch and the straight edge of shallow water in the sunrise film's overhead shot; the arc's foot that fills the eye at one Hearth spot; the eye at the breach's jamb and in the court's corner. Two hours for these together; what stays gets a name and a place in tasks.md. The Watcher's strength stays as it is.
  - A second join with main comes later, by message: main already carries PR #71 (shader warm-up) and the prologue's second release is near. Do not touch warm-up code (src/view/stages/isle/warm.js) more than you must.''',
proof='npm run fights with both new bots; frames of the four looks beside map.png and the pictures; a blind player who lands on the square after the first fire and says what they want to do next; full exercise of the Hearth live.',
tests='about 12: the four looks by run.lit; no foe ever enters; chests open once; doors and plinths walkable both ways; the floor map shows no closed secret; traveller in two orders; wrecker on ten seeds; the planted breakable door fails; the 90 s hint with a circling bot, silent while Flick is silent; every roof has a safe way down')
L['isle-cast-2']=dict(
branch='game/isle-cast-2', target='game/isle-meadow', start='now',
slice='the fourteen other models of the island, ready for the game: rigged, moving, light, beautiful. One PR because they share one way of making and one look.',
design='''  - models.md, groups forest, cave, shore; world.md for how each moves and fights; story.md for who they are; specs wild-foes and guardians. tools/watcher.py, tools/slasher.py and the other scripts of the first ten show the proven way, and so do the notes ruin-isle-hero-pipeline.md, ruin-isle-watcher-pieces.md and ruin-isle-fire-crag.md under C:/projects/my/AgentHub/private/claude-router/profile/projects/C--projects-my-ruin-isle/memory/. The first cast lane's receipts are comments on PR #55, its log and sources lie in C:/projects/my/ruin-isle/.local/concepts/fires/cast/.
  - Order: FOREST FIRST, and in it Old Antler ALONE to the end; report him with his sheet, go on while the driver looks. Then thornling, mimic, Pip. Then the cave: the Listener, ringer, digger, Dorn. Then the coast: Mother Tide, crab-breaker, drowned man, Captain Mirel. Push after each place, so that the place lanes can merge what is ready.
  - Money: the author allowed Tripo for all 24 models, at most 2070 credits for the run. 540 are written down as spent (receipt on PR #55; check the task list of the account first and tell the driver if it says otherwise). This lane: at most 1200, expected 720; 60 a rigged model; at most one second try for a model, and a second try only after you have said what was wrong. One Tripo write at a time over all lanes. Write down every task and its cost.
  - The great tree and the ship are on the author's list, but on 24 December the author said of the mountain: no credits, you know how to make mountains. So build the tree and the ship in Blender, without credits, as the fire crag was built (trace the picture, true big forms first). If it fails twice, come to the driver; do not submit.
  - Old Antler is ground as well as a beast: the hero walks on his back. His back must stay close to one board while he walks (say how close, in metres), and you export the path of that board, of the three roots and of the antlers over each walking motion as plain numbers for the rules, so that nobody falls through a picture. Mother Tide swims inside walls of water and lifts the hero on her head: the same for the head. Tell the driver the form of these numbers before you make the second guardian.
  - The Watcher breaks by parts and heals; the prologue's guardian taught that cuts must be planar and closed, fresh stone inside, no gaps. Old Antler loses roots and burning bark, the Listener her plates, Mother Tide the ash on her scales: plan the pieces when you build the body, not after.
  - Motions: guardians as world.md lists their blows, each with a wind-up one reads as a silhouette, plus sleep, wake, walk, tired, knee, healed, rest. Foes: idle, move, two attacks, hurt, thrown, death into ash; the mimic also stands as a tree; the digger dives and comes up; the ringer flies and cries. Folk: grey and asleep as a statue, waking, idle, talk, two gestures of their own, Pip also hides and runs.
  - Captions need faces of Pip, Dorn, Mirel like those of the others (webp, 6-8 KB).''',
proof='every GLB in the game\'s own loader within limits: small foe 1 500 triangles, big 3 000, guardian 15 000, a person 8 000; guardian 1.6 MB, person 700 KB, foe 300 KB at most; every motion as a strip looked at in two sizes beside the concept, in the light of its own place. Live Test tier: a boot smoke that shows each model in the lab page.',
tests='about 7: weight and triangle limits; every motion a rule names exists; contact frames sit where the rules say; the back board of Old Antler and the head of Mother Tide stay within the promised distance; no hand through a body in the poses that matter; closed pieces; CREDITS rows')
L['isle-forest']=dict(
branch='game/isle-forest', target='game/isle-hearth-life', start='step A (the plan on paper: no build, no browser, no game code) now; the rest waits for `go` from the driver',
slice='the forest whole: ways below and above, the riddle of fire and moss, the flame of the sword, the thornling and the mimic, Old Antler, its fire, Pip, Nib, three chests. One PR because the author judges it by playing it from the edge to the fire.',
design='''  - tasks 4.1-4.5; world.md 2 "Лес", its foes, "Старый Рог"; story.md folk and Flick; specs guardians, wild-foes, breakable-world, returned-powers, chest-gifts, talk, falls; build.md rules 1-10, 14-17, 19-22, 25, 26.
  - The strangeness of the place: glades do not stand where they stood. It is Old Antler's back all along. The player must be able to suspect it and laugh later: breathing trunks, a glade that has turned, a torch that is suddenly on the other side. No trap in it: the road is never lost.
  - The big moment: the last torch of the glade is lit and the glade gets up, twenty metres, with the hero on it. This is the picture the author will remember (05-glade-rises). Give it the time it needs; control stays with the player or returns within 4 s.
  - The great tree: one sees it from everywhere, one can climb in it (06-great-tree), and from its top one can glide to the Hearth.
  - The forest may be the second, third or fourth place: whoever comes has the spear only, or more.''',
proof='tasks above with checks; limits of spec guardians on 100 seeds; the phone line in the fire; frames beside 05 and 06, the guardian beside guardian-2-antler.',
tests='about 20, named in your plan')
L['isle-hunt']=dict(
branch='game/isle-hunt', target='game/isle-forest', start='wait for `go`',
slice='the second memory ("Four winters", the plunge) and the hunt after it: noon goes dark, the king\'s hand comes out of the eye of the storm and chases the hero to the Hearth. One PR because the one follows the other and both must work from every place.',
design='''  - tasks 5.1, 5.2 and M2 of 6.5 (story.md M2; the terrace of M1 is the pattern); story.md scene 4; spec fires-story; build.md rules 23, 25, 27, 28. The hand is made from models that exist (the king of the prologue), no credits.
  - It begins from every place that stands when you build it, and a new place joins with one entry. In the air the hand beats him to the ground first. What one breaks behind oneself holds it up, and one must see that it does. It ends at the circle of light of the Hearth's fire.
  - It must be frightening and fair: who runs and breaks things gets away at the first or second try; who stands is caught and is running again within 3 s.
  - The third bowl does not take fire until it is over ("Not while he's looking.").''',
proof='tasks above; a blind player runs it twice from different places; a strip of a whole run; the phone line in the worst frame.',
tests='about 11: M2 with misses and with skip teaches the plunge; the bot gets away from every place; idle is caught and runs again under 3 s; once a game; survives a reload; starts in the air; three kinds of things broken behind him hold it up; the third bowl refuses; death by the hand is in the book; silence of banter')
L['isle-cave']=dict(
branch='game/isle-cave', target='game/isle-hunt', start='wait for `go`',
slice='the cave whole: dark, sound, crystals, the hammer, ringer and digger, the Listener, its fire, memory M3, the turn of the story, Dorn, Nib, three chests. One PR because the author judges it by playing it.',
design='''  - tasks 6.1-6.5; world.md 3 "Пещера", its foes, "Слушающий"; story.md M3 and the silence (M2 is isle-hunt's), Dorn; specs guardians, wild-foes, returned-powers, fires-story, chest-gifts, talk, falls; build.md rules 1-10, 14-18, 20-26.
  - Dark that one can play in: on a phone in daylight one sees the hero, the ground two steps ahead and whoever attacks. Dark is made of colour and rim light, not of black.
  - Sound is a rule and a toy: a step is quiet; run, blow and ring are loud; the blind go to the sound. The player must see where a sound went, because many play without sound.
  - Crystals have notes: one can play a tune by striking. The riddle leads a beam through the hall by turning and breaking them.
  - The big moment: the vault falls, a pillar of sun hits the floor, the blind beast turns its face to the warmth (08-sun-in-cave).
  - Memories go by the count of fires, never by the place. After M3 Flick is silent: not one line anywhere until all four powers are held and 90 s have passed.''',
proof='tasks above with checks; limits of spec guardians on 100 seeds; forest and cave in both orders; frames beside 07 and 08 and the guardian beside guardian-3-listener; phone frames judged for reading in the dark.',
tests='about 22, named in your plan')
L['isle-shore']=dict(
branch='game/isle-shore', target='game/isle-cave', start='wait for `go`',
slice='the wreck coast whole: ships, the tide the player rings away, cannons, the Dawn, crab-breaker and drowned man, Mother Tide between walls of water, its fire, memory M4 and the peace with Flick, Mirel, Nib, three chests. One PR because the author judges it by playing it.',
design='''  - tasks 7.1-7.4; world.md 4 "Берег", its foes, "Мать Приливов"; story.md M4, Mirel; specs guardians, wild-foes, returned-powers, breakable-world, fires-story, falls; build.md rules 1-10, 14-18, 20-26.
  - The sea that leaves for 75 s and comes back as a wall is the toy, the danger and the joke of the place. One must see and hear it coming in time, and run. It never leaves him stuck at any of the three levels.
  - Cannons are loaded: any flame fires them, the hero may sit inside.
  - The fight stands on the sea's floor between two walls of water, and she swims inside them: first a shadow, then she comes through. The walls must be beautiful and cheap at once: settle how they are drawn, and measure it on the phone line, before anything else of this place (10-serpent). No second render of the scene.
  - The big moment: both walls fall, and she carries the hero up on her head.''',
proof='tasks above with checks; limits of spec guardians on 100 seeds; all six orders of the three places, 20 seeds; frames beside 09 and 10 and the guardian beside guardian-4-tide; the phone line with the walls.',
tests='about 22, named in your plan')
L['isle-summit']=dict(
branch='game/isle-summit', target='game/isle-shore', start='wait for `go` (also needs the second join with main: the prologue\'s last king, Halden and weapons)',
slice='the end: the bridge of light, the last night\'s fire, the crowd with everyone who came, the king, the teacher, letting go, the dawn, titles and life after them. One PR because it is one piece of story from the first step on the bridge to the last line.',
design='''  - tasks 8.1-8.5 (8.6 is done in the meadow; check it still holds); world.md 6 and "Король и Учитель"; story.md scenes 5-9; specs temple-finale, guardians, fires-story, keeper-arsenal, falls; build.md rules 11, 12, 14, 17, 23, 31.
  - The temple is a level of its own that takes its picture from the prologue's `vigil`. The crowd is at most 2 draws.
  - The teacher fights with the very table the player used in the prologue; a test compares every tick and shape with arsenal.js.
  - Letting go: the player does it, four times, with the button of the power, one second each. Nobody can lose here and time does not run. Each power leaves the hands, the screen and the music.
  - No joke in the three great scenes. The end must hurt a little and then be warm.''',
proof='tasks above with checks; skilled wins against Halden 20-40 % on 100 seeds; passable without folk; frames beside 11 and 12; a blind player who has read nothing tells the story back.',
tests='about 20, named in your plan')
L['isle-hour']=dict(
branch='game/isle-hour', target='game/isle-summit', start='wait for `go`',
slice='the whole hour as one game: played from the prologue to the titles by fresh eyes, repaired where they stop, measured, written down. One PR because it only repairs and documents.',
design='''  - tasks 9.2-9.5 as far as an agent can do them (9.1, five real people, belongs to the author; say so). Specs one-sitting, player-metrics, falls.
  - At least three blind players (agents who know nothing of the game), each the whole hour in one go: keys, touch emulation, gamepad. Where two of them stop, it is repaired. Median 50-80 minutes with the prologue.
  - The six orders with `traveller`, 20 seeds each; every fall of the book reached by a test; reduced motion; people who do not tell colours apart; twelve pictures beside the twelve postcards on one page.
  - Docs: README, plan, architecture, testing, metrics, history and world move into docs/ as task 9.5 says.''',
proof='the tables of the blind players; the full floor on the final head; the bench in a quiet window the driver arranges.',
tests='about 6, named in your plan')
PLACE={'isle-forest','isle-cave','isle-shore','isle-summit','isle-hunt','isle-hearth'}
STEPS='''  - The steps of a place, in this order (each ends with a line to the driver):
    A. The plan on one or two pages, .local/orchestrate/<lane>/plan.md: the way through the place second by second for a new player (what he sees, does, learns, what surprises him, where he can die in a funny way), a sketch of the land with coordinates and heights, each view that opens every 15 s, foes and their groups by the count of fires, the riddle, what each foreign power opens, the guardian's blows with ticks and shapes and its three parts, words by their keys, numbers of draws and triangles per part of the picture, the list of new tests by name. Take in what the meadow taught (below). Then the Design gate for this plan: codex read-only; fold in; send it to the driver, who answers go or changes.
    B. The place in plain blocks with all rules, played through by the bot. Then YOU play it by hand with tools/play.py, and one blind player does. If it is not fun in blocks, change it now. The driver looks at the player's report and says go.
    C. The picture: big forms first, traced from the concept, then light, then small things and effects, then sound and music. Strips of frames to the driver at each of these, early, also ugly ones.
    D. Gates: Code Review, Live Test, floor, then a FRESH blind player from the Hearth to the lit fire. Fix what stops him, take a new one.
    E. The place's smoke opens for players, receipt on the PR, state line.
'''
SHARED='''  - The author (the person) wants the level of award-winning studios. Look at your rendered result yourself at 1280x720 and 390x844 (and 844x390 where the HUD changes), put it beside the concept picture, improve it before you report. A plain working result is not done. Do not add parts nobody asked for.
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
  - One browser run at a time over the WHOLE computer, on the graphics card (the author's own word). Always through the wrapper: bash C:/projects/my/ruin-isle/.local/gpulock.sh "<lane>: what" [-w MINUTES] -- <command>, in the foreground, one browser per command; exit 75 means nothing ran. Never remove another's lock, never start Chrome without check.py's FLAGS, refuse a software renderer. Playwright WebKit is always software: run it alone too. Blender renders on the card take the same lock. The prologue's run (last-keeper) shares it: at most 10-12 minutes in one piece.
  - Commits and pushes are slow (hooks, minutes): wait, no --no-verify, no killing. npm test loads no scene: after a merge open the level in the lab before you push. Never bare `git stash`. Do not touch other sessions' worktrees.
  - Sources that must outlive your worktree go to a folder of your own under C:/projects/my/ruin-isle/.local/concepts/fires/. Your scratch is .local/ in your worktree. Do not change AGENTS.md or the skills. Leave an untracked .entire/.gitignore alone.
  - Split slow checks into independent parts that run side by side where no browser is involved; run every check, just do not idle.
'''
def brief(n):
    l=L[n]
    others='\n'.join(f'  - {k}: {v}' for k,v in OWN.items() if k!=n)
    parked='' if l['start']=='now' else '\n  - Parked means: make sure HEAD is the base below, npm ci, send `ready` and end your turn'+(' after step A' if 'step A' in l['start'] else '')+'. `go` comes with a head to restack onto; everything the earlier lanes built is there then, so read it before you plan or build.'
    t=f'''Request from another AI agent (driver of run four-fires).
Lane brief
- run: four-fires. The author: "Теперь имплементируй все это": build the one-hour game that continues the prologue: one open, beautiful, breakable island, a hero who wins back four powers, talk, guardians, funny deaths. Story, pictures and credits are accepted. The meadow is finished; the author said "Да, делаем" to the rest on 2026-12-26.
- lane: {n}; slice: {l['slice']}
- base: game/isle-meadow at {FULL}; PR target: {l['target']}
- start: {l['start']}{parked}
- design: in your worktree, openspec/changes/four-fires/. Read build.md first (owners, contracts, numbered rules: it wins over design.md), then design.md, tasks.md, world.md, story.md and the specs your tasks name. It passed the Design gate (codex, five parts, all REFINE, folded in). A change of it goes to the driver. For this lane:
{l['design']}
{STEPS.replace('<lane>',n) if n in PLACE else ''}- pictures: C:/projects/my/ruin-isle/.local/concepts/fires/out/ (map.png, 01-shore ... 12-dawn, guardians, folk, foes-new, tavi-growth, orrin, flick). The author accepted them; they are the target.
- owned paths: {OWN[n]}. tuning.js, src/lab, docs, check.py: your own blocks. A hook in a common file stays a few lines and is named in your report; a larger change of a common file is asked of the driver first, because two lanes may run at once. Other lanes:
{others}
  - isle-meadow (resting, may be woken for repairs): src/levels/isle/meadow/, src/view/stages/isle/meadow/ and terrace/
  - run last-keeper (another driver, thread deb81490-f822-4d31-8974-5acff2c037d6): src/levels/vigil/*, src/view/stages/vigil/*, the prologue. Do not edit these.
- done proof: {l['proof']}
  Live Test tier: full exercise for a place; three devices in emulation. Readiness floor on the final head: npm test, npm run fights, npm run listen, npm run build, npm run smoke, uv run --no-project --with playwright python check.py, npm run views under the line, no GitHub CI (author, 2026-12-26: tests run on this computer; after ALL checks passed push and run gh signoff on exactly that commit). Tick your tasks in tasks.md; update docs/architecture.md and docs/testing.md for what you add. The bench comes in quiet windows the driver arranges.
- new tests: {l['tests']}. Another one needs the driver's word.
- standing rules:
{SHARED}- counterpart: codex skill ({SKILLS}/codex/SKILL.md), --model newest-sol (gpt-6.2-sol on 2026-12-22), effort high, workspace-write for handoffs; git fetch and npm ci before a handoff.
- review engines: codex alone, newest-sol, effort high, read-only.
- runtime: T3 Code, native Windows with Git Bash; branch: {l['branch']}; start ref: {FULL}
- driver: T3 thread 92e3e8c5-afb8-46e0-89c0-5489be49bd60. Send your state line there with t3_thread_send (mode auto) whenever phase, status, head, PR or what you wait for changed. Driver PROJECT_ROOT: C:/Users/ficac/.t3/worktrees/ruin-isle/t3-e3035268-99290a1781ee0ed8
- rules: read {SKILLS}/orchestrate/SKILL.md, "Running a lane", "T3 Code threads" and phases 3 to 5, before anything else; then .agents/project-workflow.md, AGENTS.md, docs/architecture.md and docs/testing.md from your own worktree. You never ask the person anything: questions go to the driver.
'''
    d=R/n; d.mkdir(parents=True,exist_ok=True); (d/'task.md').write_text(t,encoding='utf-8',newline='\n'); return len(t)
for n in L: print(n, brief(n), L[n]['branch'])
