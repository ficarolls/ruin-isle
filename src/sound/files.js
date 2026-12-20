// Recorded sounds in public/sound/, each named after the sound it plays: `stepGrass0.wav` takes the place
// of the stepGrass0 recipe, `stepGrass2.wav` adds a third grass step. build.mjs lists the folder, so a new
// file needs no code. A file that fails to load leaves the recipe of the same name, when there is one.
// Ogg Vorbis keeps every sample, so a loop stays seamless; a browser that cannot decode it keeps the recipe.
export const FORMATS = ['.wav', '.ogg', '.m4a', '.mp3'];
export const FILES = Object.fromEntries((globalThis.SOUND_FILES ?? []).map(file => [file.slice(0, file.lastIndexOf('.')), file]));
// Music in public/music/: one loop per track, cut into pieces of 8 s, `climb/0.ogg`, `climb/1.ogg` and on.
export const MUSIC_PIECE = /^([a-z]+)\/(\d+)\.ogg$/;
export const MUSIC = {};
for (const file of globalThis.MUSIC_FILES ?? []) {
  const [, name, index] = file.match(MUSIC_PIECE) ?? [];
  if (name) (MUSIC[name] ??= [])[Number(index)] = file;
}
// Footsteps are the one sound with any number of takes: `step` + surface + a number.
export const STEP = /^step(Grass|Stone|Sand)\d+$/;
