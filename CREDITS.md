# Credits

| What | File | Source | Licence |
|---|---|---|---|
| Hero: body, rig | `public/hero.glb` | Made for this game by the author in [Tripo Studio](https://studio.tripo3d.ai) on a paid (Pro) plan, from the author's own concept pictures | The author's |
| Hero: animations | `public/hero.glb` | [Universal Animation Library](https://quaternius.itch.io/universal-animation-library) and [Universal Animation Library 2](https://quaternius.itch.io/universal-animation-library-2), Standard, Quaternius | CC0 1.0 |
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
| Music: main theme, meadow, storm climb, terrace of fires, the Shadow | `public/music/` | Made by the author with [Suno](https://suno.com) on a paid (Pro) plan, which gives the author the songs | The author's |
| three.js | bundled | [threejs.org](https://threejs.org) | MIT |

`tools/hero.py` moves the Quaternius motions onto the hero's skeleton and gives the cape its own bones; `tools/characters.py` trims and recolours the raider. The game swings the cape, changes the raider's proportions and adds the blade and the mask.

Everything else was made for this prototype: the ruin, Warden, tusker, mirrors, chests and temple (`tools/ruins.py`, Blender), the land, grass, flowers, trees, sky and sea (code), the card signs and the other sounds (code).

`tools/music.py` cut each Suno song into a loop and levelled it. `tools/sounds.py` cut and levelled every recorded sound; the sand steps are the pack's snow steps, darker and softer, and rain, wind and sea are 16 s loops from the recordings.
