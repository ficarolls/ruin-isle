// A file of its own (dist/shadow-worker.js), run in a worker so the picture never waits for it: the lighter shadow
// bodies of src/view/shadows.js, made by src/view/lighter.js.
import { lighter } from './lighter.js';

self.onmessage = async ({ data }) => {
  const { id, positions, indices, share, error, keys } = data;
  try {
    const made = await lighter(positions, indices, share, error, keys);
    self.postMessage({ id, indices: made.indices, error: made.error }, [made.indices.buffer]);
  } catch (failure) {
    self.postMessage({ id, failed: String(failure) });
  }
};
