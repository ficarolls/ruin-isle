# Credits

| What | File | Source | Licence |
|---|---|---|---|
| Hero: body, rig | `public/hero.glb` | Made for this game by the author in [Tripo Studio](https://studio.tripo3d.ai) on a paid (Pro) plan, from the author's own concept pictures | The author's |
| Hero: animations | `public/hero.glb` | [Universal Animation Library](https://quaternius.itch.io/universal-animation-library) and [Universal Animation Library 2](https://quaternius.itch.io/universal-animation-library-2), Standard, Quaternius | CC0 1.0 |
| The Shadow: body, rig | `public/shadow.glb` | Made for this game by the author in [Tripo Studio](https://studio.tripo3d.ai) on a paid (Pro) plan, from the game's own concept pictures | The author's |
| The Shadow: animations | `public/shadow.glb` | Made for this game in `tools/shadow.py` | The author's |
| Husk and soldier of the vigil: body, rig | `public/husk.glb` | Made for this game by the author in [Tripo Studio](https://studio.tripo3d.ai) on a paid (Pro) plan, from the game's own concept pictures | The author's |
| Husk and soldier: animations and the soldier's blade (blade made in `tools/husk.py`) | `public/husk.glb` | [Universal Animation Library](https://quaternius.itch.io/universal-animation-library) and [Universal Animation Library 2](https://quaternius.itch.io/universal-animation-library-2), Standard, Quaternius | CC0 1.0 |
| Raider: rig, body, animations | `public/raider.glb` | [KayKit Character Pack: Skeletons 1.0](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0), Kay Lousberg | CC0 1.0 |
| Title typeface Almendra | copied into `dist/` by the build | [Fontsource](https://fontsource.org/fonts/almendra), Ana Sanfelippo | SIL Open Font License 1.1 |
| Text typeface Alegreya Sans | copied into `dist/` by the build | [Fontsource](https://fontsource.org/fonts/alegreya-sans), Juan Pablo del Peral, Huerta Tipográfica | SIL Open Font License 1.1 |
| Footsteps on grass, stone and sand | `public/sound/step*.wav` | [Impact Sounds](https://kenney.nl/assets/impact-sounds), Kenney | CC0 1.0 |
| Stairs crumbling | `public/sound/crumble.ogg` | [Bricks/Stones/Rocks/Gravel Falling](https://freesound.org/people/iwanPlays/sounds/567249/), iwanPlays | CC0 1.0 |
| Storm rain | `public/sound/rain.ogg` | [Forest Rainstorm 02](https://freesound.org/people/rifualk/sounds/648475/), rifualk | CC0 1.0 |
| Wind | `public/sound/wind.ogg` | [Storm Boelo Heavy Wind Gusts 3](https://freesound.org/people/SignatureSoundsOrg/sounds/876000/), SignatureSoundsOrg | CC0 1.0 |
| Sea | `public/sound/sea.ogg` | [Ocean coast 04](https://freesound.org/people/YevgVerh/sounds/827530/), YevgVerh | CC0 1.0 |
| Shade winding up | `public/sound/shadeTell.ogg` | [Monster Growls Grunts 10](https://freesound.org/people/SignatureSoundsOrg/sounds/869056/), SignatureSoundsOrg | CC0 1.0 |
| Shade striking | `public/sound/shadeStrike.ogg` | [Spectral Ghost Whisper Breeze Whoosh](https://freesound.org/people/brktkrgll/sounds/856169/), brktkrgll | CC0 1.0 |
| Shade dying | `public/sound/shadeKill.ogg` | [dyingBeast](https://freesound.org/people/QuantumFellow/sounds/734841/), QuantumFellow | CC0 1.0 |
| The Shadow's voice, steps and fire | `public/sound/shadow*.ogg` | Laid together by `tools/sounds.py` from [Huge Monster Growl](https://freesound.org/s/609786/), Volvion; [Dinosaur Breath, Moan, and Roar](https://freesound.org/s/670510/), 2create; [Deep-throated growls of a big cat slowed down](https://freesound.org/s/675497/), craigsmith; [Monster screams](https://freesound.org/s/391552/), gpag1; [Dragon Sounds Heavy Breathing](https://freesound.org/s/547826/), Karma-Ron; [Dragon Roar](https://freesound.org/s/145729/), frasbr; [Dragon Breathing Fire](https://freesound.org/s/323496/), Spennnyyy; [Dragon Breathing Fire (Stereo)](https://freesound.org/s/770004/), marlarhouse; [Giant step](https://freesound.org/s/721601/), DasWaff | CC0 1.0 |
| Music: main theme, meadow, storm climb, terrace of fires, the Shadow | `public/music/` | Made by the author with [Suno](https://suno.com) on a paid (Pro) plan, which gives the author the songs | The author's |
| three.js | bundled | [threejs.org](https://threejs.org) | MIT |

`tools/shadow.py` poses every motion of the Shadow. `tools/hero.py` moves the Quaternius motions onto the hero's skeleton, `tools/husk.py` onto the husk's and gives the cape its own bones; `tools/characters.py` trims and recolours the raider. The game swings the cape, changes the raider's proportions and adds the blade and the mask.

Everything else was made for this prototype: the ruin, Warden, tusker, mirrors, chests and temple (`tools/ruins.py`, Blender), the land, grass, flowers, trees, sky and sea (code), the card signs and the other sounds (code).

`tools/music.py` cut each Suno song into a loop and levelled it. `tools/sounds.py` cut and levelled every recorded sound; the sand steps are the pack's snow steps, darker and softer, and rain, wind and sea are 16 s loops from the recordings.

## Луг: кусты, сердца, подарки

| What | File | Source | Licence |
|---|---|---|---|
| Sword cutting a bush | `public/sound/bushCut.wav` | [bushhit.wav](https://freesound.org/people/j1987/sounds/106113/), j1987 | CC0 1.0 |
| Heart appearing on the ground | `public/sound/heartDrop.wav` | [Wind Chimes Blip](https://freesound.org/people/mogalini/sounds/424248/), mogalini | CC0 1.0 |
| Heart taken | `public/sound/heartTake.wav` | [harp glissando](https://freesound.org/people/PhonosUPF/sounds/490831/), PhonosUPF | CC0 1.0 |
| Ward taking a blow | `public/sound/ward.wav` | [Stone.wav](https://freesound.org/people/danielpodlovics/sounds/530354/), danielpodlovics, with [Glockenspiel_33_c4_02](https://freesound.org/people/cabled_mess/sounds/348908/), cabled_mess | CC0 1.0 |
| Seeker chime near a hidden chest | `public/sound/seeker.wav` | [Music box note](https://freesound.org/people/thomasjaunism/sounds/218459/), thomasjaunism | CC0 1.0 |

These come from Freesound's high-quality previews, cut and levelled with the functions of `tools/sounds.py`: the bush cut is 0.45 s at -31 LUFS, the heart on the ground 0.56 s at -32 LUFS, the heart taken 0.6 s at -30 LUFS, the ward 0.5 s at -28 LUFS (the stone knock with the glockenspiel note laid under it, 8 dB below the knock's peak) and the seeker 1.3 s at -31 LUFS, the music-box note left to ring out.

## Луг: живность

| What | File | Source | Licence |
|---|---|---|---|
| A flock of birds taking off | `public/sound/birds.wav` | [121003 Pigeon flock fly away, wing flaps, Toronto](https://freesound.org/people/TRP/sounds/616623/), TRP | CC0 1.0 |
| A fish falling back into the water | `public/sound/splash.wav` | [Fish Jumping Splash 1](https://freesound.org/people/paulprit/sounds/507092/), paulprit | CC0 1.0 |

Both come from Freesound's high-quality previews, cut and levelled with the functions of `tools/sounds.py`: the flock from its first wingbeats, 2.4 s, to −34 LUFS; the splash, its loudest splash and 0.9 s after it, to −33 LUFS. The birds, butterflies and fish themselves are made in code (`src/view/stages/meadow/life.js`).
