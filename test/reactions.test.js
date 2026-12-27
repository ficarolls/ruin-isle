import assert from 'node:assert/strict';
import test from 'node:test';
import { PARTS } from '../src/colossus.js';
import { PLACES, PLACE_OF, SMALL, guardianReaction } from '../src/reactions.js';
import { WEAPONS } from '../src/arsenal.js';

test('every weapon has its answer on the small foes and on each of the guardian\'s five places', () => {
  for (const weapon of WEAPONS) assert.ok(SMALL[weapon], weapon);
  for (const part of Object.keys(PLACE_OF)) assert.ok(PARTS[part], `${part} is a part of the guardian`);
  assert.deepEqual([...new Set(Object.values(PLACE_OF))].sort(), [...PLACES].sort());
  for (const weapon of WEAPONS) for (const part of Object.keys(PLACE_OF)) {
    const r = guardianReaction(weapon, part);
    assert.ok(r && PLACES.includes(r.place) && typeof r.kind === 'string', `${weapon} on ${part}`);
  }
  // The other parts answer no weapon of their own (the rules still break them).
  for (const part of Object.keys(PARTS).filter(p => !PLACE_OF[p])) assert.equal(guardianReaction('hammer', part), null, part);
  // Each weapon reads apart on the same place.
  for (const place of PLACES) {
    const part = Object.keys(PLACE_OF).find(p => PLACE_OF[p] === place);
    assert.equal(new Set(WEAPONS.map(w => guardianReaction(w, part).kind)).size, 3, place);
  }
});
