# Credits

| What | File | Source | Licence |
|---|---|---|---|
| Hero: rig, body, animations | `public/hero.glb` | [KayKit Character Pack: Adventurers 1.0](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0), Kay Lousberg | CC0 1.0 |
| Raider: rig, body, animations | `public/raider.glb` | [KayKit Character Pack: Skeletons 1.0](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0), Kay Lousberg | CC0 1.0 |
| Title typeface Almendra | copied into `dist/` by the build | [Fontsource](https://fontsource.org/fonts/almendra), Ana Sanfelippo | SIL Open Font License 1.1 |
| Text typeface Alegreya Sans | copied into `dist/` by the build | [Fontsource](https://fontsource.org/fonts/alegreya-sans), Juan Pablo del Peral, Huerta Tipográfica | SIL Open Font License 1.1 |
| Footsteps on grass, stone and sand | `public/sound/step*.wav` | [Impact Sounds](https://kenney.nl/assets/impact-sounds), Kenney | CC0 1.0 |
| Stairs crumbling | `public/sound/crumble.wav` | [Bricks/Stones/Rocks/Gravel Falling](https://freesound.org/people/iwanPlays/sounds/567249/), iwanPlays | CC0 1.0 |
| Storm rain | `public/sound/rain.wav` | [Forest Rainstorm 02](https://freesound.org/people/rifualk/sounds/648475/), rifualk | CC0 1.0 |
| Wind | `public/sound/wind.wav` | [Storm Boelo Heavy Wind Gusts 3](https://freesound.org/people/SignatureSoundsOrg/sounds/876000/), SignatureSoundsOrg | CC0 1.0 |
| Sea | `public/sound/sea.wav` | [Ocean coast 04](https://freesound.org/people/YevgVerh/sounds/827530/), YevgVerh | CC0 1.0 |
| Shade winding up | `public/sound/shadeTell.wav` | [Monster Growls Grunts 10](https://freesound.org/people/SignatureSoundsOrg/sounds/869056/), SignatureSoundsOrg | CC0 1.0 |
| Shade striking | `public/sound/shadeStrike.wav` | [Spectral Ghost Whisper Breeze Whoosh](https://freesound.org/people/brktkrgll/sounds/856169/), brktkrgll | CC0 1.0 |
| Shade dying | `public/sound/shadeKill.wav` | [dyingBeast](https://freesound.org/people/QuantumFellow/sounds/734841/), QuantumFellow | CC0 1.0 |
| Music: main theme, meadow, storm climb, terrace of fires, the Shadow | `public/music/` | Made by the author with [Suno](https://suno.com) on a paid (Pro) plan, which gives the author the songs | The author's |
| three.js | bundled | [threejs.org](https://threejs.org) | MIT |

Both character files were trimmed and recoloured by `tools/characters.py`; the game changes their proportions and adds its own cape, scarf, blade and mask.

Everything else was made for this prototype: the ruin, Warden, tusker, mirrors, chests and temple (`tools/ruins.py`, Blender), the land, grass, flowers, trees, sky and sea (code), the card signs and the other sounds (code).

`tools/music.py` cut each Suno song into a loop and levelled it. `tools/sounds.py` cut and levelled every recorded sound; the sand steps are the pack's snow steps, darker and softer, and rain, wind and sea are 16 s loops from the recordings.

## Луг: живность

| What | File | Source | Licence |
|---|---|---|---|
| A flock of birds taking off | `public/sound/birds.wav` | [121003 Pigeon flock fly away, wing flaps, Toronto](https://freesound.org/people/TRP/sounds/616623/), TRP | CC0 1.0 |
| A fish falling back into the water | `public/sound/splash.wav` | [Fish Jumping Splash 1](https://freesound.org/people/paulprit/sounds/507092/), paulprit | CC0 1.0 |

Both come from Freesound's high-quality previews, cut and levelled with the functions of `tools/sounds.py`: the flock from its first wingbeats, 2.4 s, to −34 LUFS; the splash, its loudest splash and 0.9 s after it, to −33 LUFS. The birds, butterflies and fish themselves are made in code (`src/view/stages/meadow/life.js`).
