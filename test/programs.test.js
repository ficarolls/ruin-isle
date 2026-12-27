import assert from 'node:assert/strict';
import test from 'node:test';
import { holdDeletes } from '../src/view/programs.js';

// Enough of a WebGL2 context to watch deleteProgram: each program says whether its parallel link is done.
function fakeGl({ parallel = true } = {}) {
  const deleted = [], gl = {
    lost: false, deleted,
    getExtension: name => name === 'KHR_parallel_shader_compile' && parallel ? {} : null,
    isContextLost: () => gl.lost,
    getProgramParameter: (program, name) => name === 0x91B1 ? program.done : null,
    deleteProgram: program => { deleted.push(program); }
  };
  return gl;
}

test('a program still linking is deleted only once its link is done; a linked one at once', () => {
  const gl = fakeGl(), soon = [], hold = holdDeletes(gl, fn => soon.push(fn));
  const linked = { done: true }, linking = { done: false };
  gl.deleteProgram(linked);
  assert.deepEqual(gl.deleted, [linked], 'a linked program goes at once');
  gl.deleteProgram(linking);
  assert.deepEqual(gl.deleted, [linked], 'a program still linking is not deleted yet');
  assert.equal(hold.waiting, 1);
  soon.shift()();
  assert.deepEqual(gl.deleted, [linked], 'still linking: it waits on');
  assert.equal(soon.length, 1, 'and is looked at again');
  linking.done = true;
  soon.shift()();
  assert.deepEqual(gl.deleted, [linked, linking], 'its link done, it is deleted');
  assert.equal(hold.waiting, 0);
  assert.equal(soon.length, 0, 'nothing more is asked for');
});

test('a lost context deletes what waits; a context without parallel links is left as it is', () => {
  const gl = fakeGl(), soon = [];
  holdDeletes(gl, fn => soon.push(fn));
  const linking = { done: false };
  gl.deleteProgram(linking);
  gl.lost = true;
  soon.shift()();
  assert.deepEqual(gl.deleted, [linking]);
  const plain = fakeGl({ parallel: false }), own = plain.deleteProgram;
  assert.equal(holdDeletes(plain), null);
  assert.equal(plain.deleteProgram, own, 'deleteProgram untouched');
});

test('the view holds the deletes of its renderer', async () => {
  const { readFile } = await import('node:fs/promises');
  const view = await readFile(new URL('../src/view/view.js', import.meta.url), 'utf8');
  assert.match(view, /holdDeletes\(renderer\.getContext\(\)\)/);
});
