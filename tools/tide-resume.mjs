// One coordinator owns the directory. Workers publish immutable rows, even for losses and faults.
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, linkSync, lstatSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const local = join(root, '.local');
const hash = text => createHash('sha256').update(text).digest('hex');
const read = path => readFileSync(path, 'utf8');

export function tideVersion() {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  if (git('status', '--porcelain', '-uall')) throw Error('--resume needs a clean checkout');
  return { sha: git('rev-parse', 'HEAD'), lockfile: hash(read(join(root, 'package-lock.json'))), node: process.version };
}

export function tidePlan(mode, version, jobs) {
  const keys = jobs.map(({ entry, bot, seed }) => [entry, bot, seed]);
  if (new Set(keys.map(k => JSON.stringify(k))).size !== jobs.length) throw Error('Duplicate Tide job');
  const manifest = JSON.stringify({ schema: 1, fight: 'tide-1', mode, ...version, keys });
  return { manifest, id: hash(manifest), jobs };
}

function directory(path) {
  const dir = resolve(path);
  if (!dir.startsWith(local + sep)) throw Error('Use a directory below .local for --resume');
  let at = root;
  for (const name of relative(root, dir).split(sep)) {
    at = join(at, name);
    mkdirSync(at, { recursive: true });
    if (!lstatSync(at).isDirectory()) throw Error('Expected a directory without links: ' + at);
  }
  return dir;
}

// The link is atomic and fails if another result already exists. A crash may leave a .tmp, never half a row.
function publish(path, text) {
  const temp = path + '.' + randomUUID() + '.tmp';
  writeFileSync(temp, text, { flag: 'wx', flush: true });
  try { linkSync(temp, path); } finally { unlinkSync(temp); }
}

const filename = index => index + '.json';
const digest = (id, index, row) => hash(JSON.stringify([id, index, row]));

export function saveTideRow({ dir, id }, index, row) {
  publish(join(dir, filename(index)), JSON.stringify({ row, digest: digest(id, index, row) }));
}

function loadRow(path, id, index, job) {
  try {
    if (!lstatSync(path).isFile()) throw Error('Not a regular file');
    const { row, digest: sum } = JSON.parse(read(path));
    if (sum !== digest(id, index, row)) throw Error('Checksum mismatch');
    if (row.entry !== job.entry || row.bot !== job.bot || row.seed !== job.seed) throw Error('Wrong job');
    if (typeof row.won !== 'boolean' || !Number.isFinite(row.seconds) || !Number.isSafeInteger(row.tick) ||
        !Array.isArray(row.faults) || !row.seen || typeof row.seen !== 'object' || !Number.isSafeInteger(row.counters)) {
      throw Error('Incomplete fight');
    }
    return row;
  } catch (error) {
    throw Error('Invalid Tide result ' + path + ': ' + error.message);
  }
}

export function openTide(path, { manifest, id, jobs }) {
  const dir = directory(path), lock = join(dir, 'coordinator.lock'), file = join(dir, 'manifest.json');
  const owner = JSON.stringify({ pid: process.pid, since: new Date().toISOString(), token: randomUUID() });
  try {
    writeFileSync(lock, owner, { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    throw Error('Locked: ' + lock + ' ' + read(lock) + '. Check the owner and workers before removing a stale lock manually.');
  }
  const close = () => {
    if (read(lock) !== owner) throw Error('Tide lock changed: ' + lock);
    unlinkSync(lock);
  };
  try {
    const names = readdirSync(dir).filter(n => n !== 'coordinator.lock' && !n.endsWith('.tmp'));
    if (!existsSync(file)) {
      if (names.length) throw Error('Missing Tide manifest in nonempty directory: ' + dir);
      publish(file, manifest);
    }
    if (!lstatSync(file).isFile() || read(file) !== manifest) throw Error('Incompatible Tide manifest: ' + file);
    const saved = new Set();
    for (const name of names) {
      if (name === 'manifest.json') continue;
      const index = Number(name.slice(0, -5));
      if (name !== filename(index) || !Object.hasOwn(jobs, index)) throw Error('Unexpected Tide file: ' + name);
      loadRow(join(dir, name), id, index, jobs[index]);
      saved.add(index);
    }
    const pending = jobs.map((job, index) => ({ job, index })).filter(({ index }) => !saved.has(index));
    return { target: { dir, id }, pending, close,
      results: () => jobs.map((job, i) => loadRow(join(dir, filename(i)), id, i, job)) };
  } catch (error) {
    close();
    throw error;
  }
}
