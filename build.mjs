import * as esbuild from 'esbuild';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { FORMATS, MUSIC_PIECE } from './src/sound/files.js';

// `--lab` adds the controls of tools/play.py and builds next to the game, never into it: dist/ stays what a player gets.
const lab = process.argv.includes('--lab'), dist = lab ? 'dist-lab' : 'dist';
const root = new URL('./', import.meta.url), path = name => new URL(name, root);
await rm(path(`${dist}/`), { recursive: true, force: true });
await mkdir(path(`${dist}/`), { recursive: true });
await cp(path('public/'), path(`${dist}/`), { recursive: true });
for (const [pack, font] of [
  ['@fontsource/almendra', 'almendra-latin-700-normal.woff2'],
  ['@fontsource/alegreya-sans', 'alegreya-sans-latin-500-normal.woff2'],
  ['@fontsource/alegreya-sans', 'alegreya-sans-latin-700-normal.woff2'],
  // Tavi's hand in his journal: the Book of Falls, the map, the card of a fall.
  ['@fontsource/caveat', 'caveat-latin-600-normal.woff2']
]) await cp(path(`node_modules/${pack}/files/${font}`), path(`${dist}/${font}`));
// Fonts and three.js may be shared only together with their licence texts.
await mkdir(path(`${dist}/licenses/`));
for (const [pack, file, from = 'LICENSE'] of [['three', 'three.txt'], ['posthog-js', 'posthog.txt'], ['meshoptimizer', 'meshoptimizer.txt', 'LICENSE.md'], ['@fontsource/almendra', 'almendra.txt'], ['@fontsource/alegreya-sans', 'alegreya-sans.txt'], ['@fontsource/caveat', 'caveat.txt']]) await cp(path(`node_modules/${pack}/${from}`), path(`${dist}/licenses/${file}`));
await cp(path('CREDITS.md'), path(`${dist}/licenses/credits.txt`));
const options = {
  absWorkingDir: new URL('.', root).pathname.replace(/^\/(\w:)/, '$1'), bundle: true, minify: true, format: 'esm', target: 'es2022',
  outdir: dist, define: { LAB: String(lab), VERSION: JSON.stringify(version()), 'globalThis.SOUND_FILES': JSON.stringify(await soundFiles()),
    'globalThis.MUSIC_FILES': JSON.stringify(await musicFiles()),
    'globalThis.VILLAGER_FILES': JSON.stringify((await readdir(path('public/')))
      .filter(file => /^villager-(warmer|heart|child)\.glb$/.test(file)).map(file => file.slice(0, -4))) }
};
// Which game a player had: the commit it was built from.
function version() {
  try { return execFileSync('git', ['rev-parse', '--short=8', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(); } catch { return 'unknown'; }
}
// Recorded sounds the game may load, so that dropping a file into public/sound/ is enough.
async function soundFiles() {
  const files = await readdir(path('public/sound/')).catch(() => []);
  return files.filter(file => FORMATS.some(format => file.endsWith(format))).sort();
}
// The pieces of the music loops in public/music/, the same way.
async function musicFiles() {
  const files = await readdir(path('public/music/'), { recursive: true }).catch(() => []);
  return files.map(file => file.replaceAll('\\', '/')).filter(file => MUSIC_PIECE.test(file)).sort();
}
await esbuild.build({ ...options, entryPoints: ['src/main.js'] });
// PostHog, for the players' numbers (src/metrics/): it comes after the first place, so nothing waits for it.
await esbuild.build({ ...options, entryPoints: { stats: 'src/metrics/posthog.js' } });
// The worker that makes the lighter shadow bodies (src/view/shadows.js): a file of its own, it holds the simplifier.
await esbuild.build({ ...options, entryPoints: { 'shadow-worker': 'src/view/shadow-worker.js' } });
// Files of their own that main.js asks for by name, so a normal visit neither waits for them nor loads them.
const entries = ['speed.js'];
if (lab) entries.push('control.js', 'bots.js', 'hour.js');
await esbuild.build({ ...options, entryPoints: entries.map(file => `src/lab/${file}`) });
// What this build is of, for the checks (tools/build_stamp.py): the commit, whether the game's files differed from it,
// and when it was made. A check judges only the build of the commit it runs at.
await writeFile(path(`${dist}/build.json`), JSON.stringify(stamp(), null, 1) + '\n');
function stamp() {
  const git = args => { try { return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trimEnd(); } catch { return ''; } };
  const changed = git(['status', '--porcelain', '--', 'src', 'public', 'build.mjs']).split('\n').filter(Boolean).map(line => line.slice(3));
  return { commit: git(['rev-parse', 'HEAD']) || 'unknown', changed, at: new Date().toISOString() };
}
