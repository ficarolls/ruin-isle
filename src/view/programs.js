// With KHR_parallel_shader_compile a program links on the card's side while play goes on. Deleted before that link is
// done (a place dropped while its warm-up still waits on it, a texture painted once and its material thrown away), the
// card's process still asks about it afterwards and meets a dead name: Chrome logs "GL_INVALID_VALUE: glGetProgramiv:
// Program object expected", once for each thing it asks. So a delete waits until the program's link is done.
const COMPLETION_STATUS_KHR = 0x91B1;

/**
 * Makes `gl.deleteProgram` wait for the program's link where the context links in parallel. `later(fn)` calls `fn` again
 * soon (a test passes its own). Gives `{ waiting }`, how many deletes wait now; null where nothing needs to wait.
 */
export function holdDeletes(gl, later = fn => setTimeout(fn, 16)) {
  if (!gl?.getExtension?.('KHR_parallel_shader_compile')) return null;
  const waiting = new Set(), remove = gl.deleteProgram.bind(gl);
  const done = program => gl.isContextLost() || gl.getProgramParameter(program, COMPLETION_STATUS_KHR) !== false;
  const sweep = () => {
    for (const program of waiting) if (done(program)) { waiting.delete(program); remove(program); }
    if (waiting.size) later(sweep);
  };
  gl.deleteProgram = program => {
    if (!program || done(program)) return remove(program);
    if (!waiting.size) later(sweep);
    waiting.add(program);
  };
  return { get waiting() { return waiting.size; } };
}
