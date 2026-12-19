// Recorded sounds in public/sound/, each named after the sound it plays: `stepGrass0.wav` takes the place
// of the stepGrass0 recipe, `stepGrass2.wav` adds a third grass step. build.mjs lists the folder, so a new
// file needs no code. A file that fails to load leaves the recipe of the same name, when there is one.
export const FORMATS = ['.wav', '.m4a', '.mp3'];
export const FILES = Object.fromEntries((globalThis.SOUND_FILES ?? []).map(file => [file.slice(0, file.lastIndexOf('.')), file]));
// Footsteps are the one sound with any number of takes: `step` + surface + a number.
export const STEP = /^step(Grass|Stone|Sand)\d+$/;
