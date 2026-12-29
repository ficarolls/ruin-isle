import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { tideJobs } from '../tools/tide-report.mjs';
import { openTide, saveTideRow, tidePlan } from '../tools/tide-resume.mjs';

const version = { sha: 'abc', node: process.version, lockfile: 'test' };
const jobs = tideJobs(false);
const plan = tidePlan('--sample', version, jobs);
const row = job => ({ ...job, tick: 190, seconds: 119, won: false, faults: [{ tick: 141 }], seen: {}, counters: 0 });
function scratch(t) {
  const local = fileURLToPath(new URL('../.local/', import.meta.url));
  mkdirSync(local, { recursive: true });
  const path = mkdtempSync(join(local, 'test-tide-'));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
}

test('Tide resume: 6000 distinct indexed jobs, missing slots only, including the last one', t => {
  const all = tideJobs(true), full = tidePlan('--full', version, all);
  assert.equal(all.length, 6000);
  assert.throws(() => tidePlan('--full', version, [...all, all[0]]), /Duplicate/);
  const dir = scratch(t), first = openTide(dir, full);
  assert.deepEqual(first.pending.map(p => p.job), all);
  for (const i of [5999, 0, 1234]) saveTideRow(first.target, i, row(all[i]));
  first.close();
  const back = openTide(dir, full);
  assert.deepEqual(back.pending.map(p => p.index), all.map((_, i) => i).filter(i => ![5999, 0, 1234].includes(i)));
  assert.throws(() => back.results(), /1\.json/);
  back.close();
});

test('Tide resume: keep failed fights once, restore job order and ignore unfinished temp files', t => {
  const dir = scratch(t), first = openTide(dir, plan);
  saveTideRow(first.target, 3, row(jobs[3]));
  assert.throws(() => saveTideRow(first.target, 3, row(jobs[4])), /EEXIST/);
  writeFileSync(join(dir, '2.json.dead.tmp'), '{');
  first.close();
  const back = openTide(dir, plan);
  assert.equal(back.pending.length, jobs.length - 1);
  for (const { job, index } of back.pending.reverse()) saveTideRow(back.target, index, row(job));
  assert.deepEqual(back.results(), jobs.map(row));
  back.close();
  const finished = openTide(dir, plan);
  assert.equal(finished.pending.length, 0);
  assert.deepEqual(finished.results(), jobs.map(row));
  finished.close();
});

test('Tide resume: never break a competing or stale lock, reject changed version, jobs and mode', t => {
  const dir = scratch(t), first = openTide(dir, plan), lock = join(dir, 'coordinator.lock');
  const owner = readFileSync(lock, 'utf8');
  assert.throws(() => openTide(dir, plan), /Locked.*pid/);
  assert.equal(readFileSync(lock, 'utf8'), owner);
  first.close();
  for (const other of [tidePlan('--sample', { ...version, sha: 'def' }, jobs), tidePlan('--full', version, jobs),
    tidePlan('--sample', version, [...jobs].reverse()), tidePlan('--sample', { ...version, node: 'different' }, jobs)]) {
    assert.throws(() => openTide(dir, other), /Incompatible/);
    assert.ok(!existsSync(lock));
  }
  writeFileSync(lock, 'stale');
  assert.throws(() => openTide(dir, plan), /Locked.*stale/);
  assert.equal(readFileSync(lock, 'utf8'), 'stale');
  assert.throws(() => openTide(join(dir, '..', '..', 'outside'), plan), /below .local/);
});

test('Tide resume: reject malformed, altered, misplaced, foreign, incomplete or duplicate results', t => {
  for (const problem of ['partial', 'damage', 'key', 'foreign', 'missing', 'duplicate']) {
    const dir = scratch(t), first = openTide(dir, plan), path = join(dir, '0.json');
    const target = problem === 'foreign' ? { ...first.target, id: 'other' } : first.target;
    saveTideRow(target, 0, problem === 'missing' ? jobs[0] : row(jobs[Number(problem === 'key')]));
    first.close();
    if (problem === 'partial') writeFileSync(path, '{');
    if (problem === 'damage') writeFileSync(path, readFileSync(path, 'utf8').replace('119', '120'));
    if (problem === 'duplicate') writeFileSync(join(dir, '00.json'), readFileSync(path));
    assert.throws(() => openTide(dir, plan), /Invalid Tide result|Unexpected Tide file/, problem);
  }
});

test('Tide CLI requires an explicit mode and a single valid lane count', () => {
  for (const args of [['--resume', '.local/test'], ['--sample', '--full'], ['--sample', '--resume'],
    ['--sample', '--lanes', '0'], ['--sample', '--lanes', '5'], ['--sample', '--lanes', '1', '--lanes', '2']]) {
    const result = spawnSync(process.execPath, ['tools/tide-limits.mjs', ...args], { encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Use --sample or --full/);
  }
});