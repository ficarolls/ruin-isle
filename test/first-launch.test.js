import assert from 'node:assert/strict';
import test from 'node:test';
import { readdir, stat } from 'node:fs/promises';
import { FIRST } from '../src/app/flow.js';
import { STAGES } from '../src/view/stages/index.js';
import { FORMATS } from '../src/sound/files.js';
import { belongs } from '../src/sound/places.js';

const publicFile = name => new URL(`../public/${name}`, import.meta.url);
const bytes = async names => (await Promise.all(names.map(async name => (await stat(publicFile(name))).size))).reduce((sum, size) => sum + size, 0);

test('the first launch loads less than 6.5 MB of models and sounds', async () => {
  const stage = STAGES[FIRST];
  // view.js fetchStage: the stage hero, common kit and every file requested by the stage.
  const models = [...new Set([stage.hero ?? 'hero', 'kit', ...stage.files])].map(name => `${name}.glb`);
  const sounds = (await readdir(publicFile('sound/'))).flatMap(file => {
    const format = FORMATS.find(ending => file.endsWith(ending));
    return format && belongs(file.slice(0, -format.length), FIRST) ? [`sound/${file}`] : [];
  });
  // music.js primes the first piece of every track when the player first presses a key.
  const tracks = await readdir(publicFile('music/'), { withFileTypes: true });
  const music = tracks.filter(track => track.isDirectory()).map(track => `music/${track.name}/0.ogg`);
  const modelBytes = await bytes([...models, ...(stage.pictures ?? [])]), soundBytes = await bytes([...sounds, ...music]);
  assert.ok(modelBytes + soundBytes < 6.5e6, `${modelBytes} bytes of models and pictures + ${soundBytes} bytes of recorded audio`);
});
