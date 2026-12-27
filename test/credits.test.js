import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';

// Every model and picture the game ships is named in CREDITS.md (the final review: faces.glb, guardian-body.glb and
// moves-keeper.webp were not). kit.glb and ruins.glb stand under its "Everything else ... tools/ruins.py" line.
const COVERED = { 'kit.glb': 'made by tools/ruins.py', 'ruins.glb': 'made by tools/ruins.py' };
test('every model and picture in public/ is named in CREDITS.md', () => {
  const credits = readFileSync(new URL('../CREDITS.md', import.meta.url), 'utf8');
  const shipped = readdirSync(new URL('../public/', import.meta.url)).filter(name => /\.(glb|webp|jpg|png)$/.test(name));
  assert.ok(shipped.length > 10);
  const missing = shipped.filter(name => !COVERED[name] && !credits.includes(`public/${name}`));
  assert.deepEqual(missing, []);
});
