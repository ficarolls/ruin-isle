import assert from 'node:assert/strict';
import test from 'node:test';
import { readdir, stat } from 'node:fs/promises';
import { FIRST } from '../src/app/flow.js';
import { STAGES } from '../src/view/stages/index.js';
import { FORMATS } from '../src/sound/files.js';
import { belongs } from '../src/sound/places.js';
import { primeTracks } from '../src/sound/music.js';

const publicFile = name => new URL(`../public/${name}`, import.meta.url);
const bytes = async names => (await Promise.all(names.map(async name => (await stat(publicFile(name))).size))).reduce((sum, size) => sum + size, 0);

test('the first launch loads less than 6.35 MB of models and sounds', async () => {
  const stage = STAGES[FIRST];
  // view.js fetchStage: the stage hero, common kit and every file requested by the stage.
  const models = [...new Set([stage.hero ?? 'hero', 'kit', ...stage.files])].map(name => `${name}.glb`);
  // view.js starts the colossus maps after the first picture, at either desktop or phone size.
  // The stage's later files (the moving guardian) come behind the first picture too.
  const late = ['colossus-normal.jpg', 'colossus-occlusion.jpg', 'colossus-normal-512.jpg', 'colossus-occlusion-256.jpg',
    ...(stage.later ?? []).map(name => `${name}.glb`)];
  const first = [...models, ...(stage.pictures ?? [])];
  assert.ok(late.every(name => !first.includes(name)));
  await bytes(late); // All must ship, but none counts toward first launch.
  const sounds = (await readdir(publicFile('sound/'))).flatMap(file => {
    const format = FORMATS.find(ending => file.endsWith(ending));
    return format && belongs(file.slice(0, -format.length), FIRST) ? [`sound/${file}`] : [];
  });
  // music.js primes the first piece of the upcoming tracks on the player's first press.
  // The giving's layers are no loop: the summit loads them itself (src/sound/layers.js).
  const tracks = await readdir(publicFile('music/'), { withFileTypes: true });
  const music = primeTracks(tracks.filter(track => track.isDirectory() && track.name !== 'giving').map(track => track.name), FIRST).map(name => `music/${name}/0.ogg`);
  const modelBytes = await bytes(first), soundBytes = await bytes([...sounds, ...music]);
  assert.ok(modelBytes + soundBytes < 6.35e6, `${modelBytes} bytes of models and pictures + ${soundBytes} bytes of recorded audio`);
});
